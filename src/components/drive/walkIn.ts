// Getting out of the car and walking into a shop: one timeline that both renderers (3D and 2D) draw.
// The drive sends a `walkIn` event (a spot on the pavement by the car's door, and the shop's door), freezes the
// car and waits WALK_IN_SECONDS. Here: where the little person is at each moment, how far the car door and
// the shop door are open. Map units (10 cm), like the car.

import { CAR_HL, CAR_HW, TOWN } from '../../game/drive';
import type { Look } from '../../game/shop';
import { lsGet } from '../../lib/storage';
import { WALK_IN_SECONDS } from './driveView';

type Pt = { x: number; y: number };

const COLOR_RE = /^#[0-9a-f]{6}$/i;
const DEFAULT_LOOK: Look = { skin: '#E8B48F', hair: '#5B3A1E', hairStyle: 0, shirt: '#C42F20' };

/** Your look from the rooms (saved as 'pp-mp-look'), or a friendly default. */
export function playerLook(): Look {
  try {
    const l = JSON.parse(lsGet('pp-mp-look') || 'null');
    if (l && COLOR_RE.test(l.skin) && COLOR_RE.test(l.hair) && COLOR_RE.test(l.shirt)) {
      return { skin: l.skin, hair: l.hair, shirt: l.shirt, hairStyle: [0, 1, 2, 3].includes(l.hairStyle) ? l.hairStyle : 0 };
    }
  } catch { /* the default below */ }
  return DEFAULT_LOOK;
}

export interface WalkPose {
  /** Where the person is (map units) and which way they face (map heading). */
  x: number; y: number; a: number;
  visible: boolean;
  /** Distance walked in strides (legs swing with it). */
  step: number;
  /** 0..1: just stepped out (pops in), 1 walking, falling to 0 as they go through the door. */
  size: number;
  /** 0..1 how far open the car door and the shop door are. */
  carDoor: number;
  shopDoor: number;
}

const smooth = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
const ramp = (u: number, a: number, b: number) => smooth((u - a) / (b - a));

// the timeline, as parts of WALK_IN_SECONDS
const DOOR_OPEN = [0, 0.17], DOOR_SHUT = [0.42, 0.56];
const WALK = [0.08, 0.8], ENTER = [0.8, 0.95], SHOP_OPEN = [0.5, 0.72];
const STRIDE = 5.5;

/** One walk into a shop, from the car's door to the shop's door. */
export class WalkIn {
  readonly T = WALK_IN_SECONDS;
  /** Outward from the shop front (towards the road), and along it. */
  readonly n: Pt;
  readonly along: Pt;
  /** The car's side the person gets out of: +1 is the car's left (map heading + 90°), -1 its right. */
  readonly side: 1 | -1;
  /** The building's half depth (map units), when it's one of the town's buildings. */
  readonly depth: number;
  readonly path: Pt[];
  private cum: number[];
  readonly car: { x: number; y: number; a: number };
  elapsed = 0;

  constructor(readonly from: Pt, readonly door: Pt, car: { x: number; y: number; a: number }) {
    this.car = { x: car.x, y: car.y, a: car.a };
    // which building's door is it? its front faces the road
    const fronts = [...TOWN.shops, ...TOWN.houses, { ...TOWN.pizzeria }];
    let best: (typeof fronts)[number] | null = null, bd = 30;
    for (const b of fronts) { const d = Math.hypot(b.door.x - door.x, b.door.y - door.y); if (d < bd) { bd = d; best = b; } }
    const dx = from.x - door.x, dy = from.y - door.y, dl = Math.hypot(dx, dy) || 1;
    this.n = best ? { x: Math.cos(best.facing), y: Math.sin(best.facing) } : { x: dx / dl, y: dy / dl };
    this.along = { x: -this.n.y, y: this.n.x };
    this.depth = best?.hd ?? 0;
    const fx = Math.cos(car.a), fy = Math.sin(car.a), lx = -fy, ly = fx;
    this.side = (from.x - car.x) * lx + (from.y - car.y) * ly >= 0 ? 1 : -1;
    const sx = lx * this.side, sy = ly * this.side;
    const at = (f: number, s: number): Pt => ({ x: car.x + fx * f + sx * s, y: car.y + fy * f + sy * s });
    const n = this.n;
    this.path = [
      at(-1, CAR_HW * 0.7),                                 // in the doorway
      at(-4, CAR_HW + 6),                                   // just out of the door
      { x: from.x, y: from.y },                             // on the pavement
      { x: door.x + n.x * 5, y: door.y + n.y * 5 },         // on the doorstep
      { x: door.x - n.x * 9, y: door.y - n.y * 9 },         // inside
    ];
    this.cum = [0];
    for (let i = 1; i < this.path.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(this.path[i].x - this.path[i - 1].x, this.path[i].y - this.path[i - 1].y));
  }

  /** The car has driven off (or never stopped): the walk is over. */
  carMoved(c: Pt) { return Math.hypot(c.x - this.car.x, c.y - this.car.y) > CAR_HL * 0.5; }
  get done() { return this.elapsed >= this.T; }

  /** Where along the path (map units) at u (0..1 of the walk). */
  private s(u: number) {
    const walkEnd = this.cum[3], end = this.cum[4];
    if (u < WALK[0]) return 0;
    if (u < WALK[1]) {
      // a quick start, an even trot, a little slow-down at the door
      const k = (u - WALK[0]) / (WALK[1] - WALK[0]);
      const p = 0.12, q = 0.1, v = 1 / (1 - p / 2 - q / 2);
      const e = k < p ? (v * k * k) / (2 * p) : k < 1 - q ? v * (p / 2 + k - p) : 1 - (v * (1 - k) * (1 - k)) / (2 * q);
      return walkEnd * Math.max(0, Math.min(1, e));
    }
    return walkEnd + (end - walkEnd) * Math.min(1, (u - ENTER[0]) / (ENTER[1] - ENTER[0]));
  }

  pose(): WalkPose {
    const u = Math.min(1, this.elapsed / this.T);
    const s = this.s(u);
    let k = 1;
    while (k < this.cum.length - 1 && this.cum[k] < s) k++;
    const a = this.path[k - 1], b = this.path[k], l = this.cum[k] - this.cum[k - 1] || 1, t = Math.max(0, Math.min(1, (s - this.cum[k - 1]) / l));
    // face where you're going (straight at the door once on the step)
    const ahead = k >= 4 ? { x: -this.n.x, y: -this.n.y } : { x: b.x - a.x, y: b.y - a.y };
    const carDoor = ramp(u, DOOR_OPEN[0], DOOR_OPEN[1]) * (1 - ramp(u, DOOR_SHUT[0], DOOR_SHUT[1]));
    return {
      x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(ahead.y, ahead.x),
      visible: u >= WALK[0] && u < ENTER[1],
      step: s / STRIDE,
      size: Math.min(ramp(u, WALK[0], WALK[0] + 0.08) * 0.3 + 0.7, 1 - ramp(u, ENTER[0] + 0.05, ENTER[1]) * 0.35),
      carDoor,
      shopDoor: ramp(u, SHOP_OPEN[0], SHOP_OPEN[1]),
    };
  }
}
