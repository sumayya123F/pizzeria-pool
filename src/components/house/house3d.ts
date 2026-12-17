// Your house in 3D: you arrive on the path outside, open the front door and walk in as your chef. Rooms with low
// walls so you can see in (like a doll's house), the furniture of every room, stairs up to the first floor in the
// bigger houses, and anyone else who's here (a friend visiting). The plans are in game/home.ts.

import * as THREE from 'three';
import { floorOf, footprint, roomAt, spotAt, standAt, tableSeats, tableSeatsLocal, type Furn, type Plan, type Room, type RoundStairs, type SpotId } from '../../game/home';
import type { HouseStyle } from '../../game/houseStyle';
import { DEFAULTS, FURN_BY, type FurnCat } from '../../game/furniture';
import { drawBought, extras } from './bought3d';
import type { Box, P2 } from '../../game/walkgrid';
import type { Look } from '../../game/shop';
import type { TownWalker } from '../../mp/town';
import { Merge, SHAPES, mix, rng, softDot, textSprite, toon } from '../drive/three/kit';
import { buildYou } from '../drive/three/walker';
import { FEED_SECONDS, createPetPack } from '../pets/pet3d';
import { bubble, createOthers } from '../walk/others3d';
import type { StepKind } from '../../game/recipes';
import type { ChannelId } from '../../game/tv';
import { TV_H, TV_W, drawTv, type TvInfo } from './tvDraw';
import { createCookKit, stationFor } from './cookKit';
import { umbrellaUp, type GearId } from '../../game/gear';
import type { WeatherId } from '../../game/today';

/** How high each floor is. */
export const FLOOR_H = 2.8;
const SPEED = 2.4;
/** How far apart two people stand at least, coming in through the front door (metres). */
const SPACE = 0.8;

export interface HouseNear { floor: number; outside: boolean; spot: Furn | null; room: Room | undefined; walking: boolean; busy: boolean }

export interface HouseLink {
  report(floor: number, p: { x: number; z: number; yaw: number; moving: boolean }): void;
  people(floor: number): readonly TownWalker[];
  said(): ReadonlyMap<string, string>;
}

export interface HouseScene {
  setMove(x: number, z: number): void;
  tap(clientX: number, clientY: number): void;
  /** Walk to the nearest furniture that does this (it reports `arrived` there). */
  walkToSpot(spot: SpotId): boolean;
  /** Outside: open the front door and go in. */
  goIn(): void;
  /** Up or down the stairs (you must be standing at them). */
  climb(): void;
  /** Sit in the armchair / lie on the bed you're at, or stand up. */
  pose(p: 'sit' | 'lie' | null): void;
  /** How you see the house: from above (like a doll's house) or through your own eyes. */
  view(v: 'over' | 'eyes'): void;
  /** Looking round through your eyes: turn by this much (radians). */
  turn(by: number): void;
  /** Feed pet i (in the `pets` order): you crouch, put a bowl down, and it comes and eats. False if it can't now. */
  feedPet(i: number): boolean;
  /** Sitting at the table: a plate of this in front of you (`left` of it, 1 down to 0), or none. */
  meal(food: string | null, left?: number): void;
  /** Sitting on the sofa: the TV in front of it on this channel (what's being said along the bottom), or off. */
  tv(show: (TvInfo & { ch: ChannelId }) | null): void;
  /** Cooking: go to the right place in the kitchen for this step and do it (null: finished). `wait`: it's cooking
   *  (in the oven, in the fridge, in the blender). */
  cook(step: StepKind | null, wait?: boolean): void;
  /** Wear this for the weather (taken from the drawer in your bedroom). */
  wear(gear: readonly GearId[]): void;
  /** The bottom drawer of the wardrobe you're at: pulled open (showing what's still in it), or shut. */
  drawer(open: boolean): void;
  where(): { floor: number; x: number; z: number; outside: boolean };
  resize(): void;
  dispose(): void;
}

export interface HouseOptions {
  plan: Plan;
  /** the house's colours and address (for the outside) */
  wall: string; roof: string; label: string; car: string;
  /** how this house looks (every house is a bit different): see game/houseStyle.ts */
  style: HouseStyle;
  /** your furniture from Snug Harbour Homes (your own house only): one thing of each kind */
  decor?: Partial<Record<FurnCat, string>>;
  look: Look;
  reduced: boolean;
  lowPower: boolean;
  /** start on the path outside, or somewhere inside (back from a page) */
  start: 'outside' | { floor: number; x: number; z: number };
  onNear(n: HouseNear): void;
  onArrive(f: Furn | null): void;
  /** in the lift up to a flat: the floor you're passing (null once you're out) */
  onLift?(floor: number | null): void;
  link?: HouseLink;
  /** your pets that walk about with you (from Paws & Whiskers): a puppy, a kitten or a bunny, and its name */
  pets?: { kind: string; name: string }[];
  /** what you're wearing for the weather, and the weather (the umbrella goes up outside when it rains) */
  gear?: readonly GearId[];
  weather?: WeatherId;
}


/* ---------- colours ---------- */

/** The floor of each kind of room, in this house's colours. */
function floorsOf(st: HouseStyle): Record<Room['kind'], [string, string, 'planks' | 'tiles' | 'carpet']> {
  const [w1, w2] = st.wood, [c1, c2] = st.carpet, [t1, t2] = st.tiles;
  const dark = (c: string) => mix(c, '#3A2614', 0.3);
  return {
    hall: [w1, w2, 'planks'], landing: [w1, w2, 'planks'], kitchen: [t1, t2, 'tiles'],
    bathroom: [mix(t1, '#D3ECF5', 0.6), mix(t2, '#B3D6E4', 0.6), 'tiles'], living: [w1, w2, 'planks'], bedroom: [c1, c2, 'carpet'],
    library: [dark(w1), dark(w2), 'planks'], games: [mix(c1, '#9ED3B0', 0.6), mix(c2, '#94CBA7', 0.6), 'carpet'], guest: [mix(c1, '#F2C9B8', 0.6), mix(c2, '#EDC0AE', 0.6), 'carpet'],
    kids: [mix(c1, '#BFD9F7', 0.6), mix(c2, '#B3CFF0', 0.6), 'carpet'], parents: [mix(c1, '#E8D3F2', 0.5), mix(c2, '#DFC8EC', 0.5), 'carpet'],
    balcony: ['#C9B49A', '#BBA488', 'planks'],
  };
}
const BOOKS = ['#C8321F', '#3B6FB6', '#2F8F46', '#E0A02A', '#7D3F98', '#2B2E33', '#E0508A', '#3BA7C9', '#8C6A3F'];

/** Rectangles covering a room's floor, leaving out a hole (the stairwell). */
function minus(r: { x0: number; z0: number; x1: number; z1: number }, h?: { x0: number; z0: number; x1: number; z1: number }) {
  if (!h || h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) return [r];
  const out = [];
  if (h.z0 > r.z0) out.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: h.z0 });
  if (h.z1 < r.z1) out.push({ x0: r.x0, z0: h.z1, x1: r.x1, z1: r.z1 });
  const z0 = Math.max(r.z0, h.z0), z1 = Math.min(r.z1, h.z1);
  if (h.x0 > r.x0) out.push({ x0: r.x0, z0, x1: h.x0, z1 });
  if (h.x1 < r.x1) out.push({ x0: h.x1, z0, x1: r.x1, z1 });
  return out;
}

/** A round staircase: wedge steps round a pole going up to the floor above, a rail along the outside; upstairs, a
 *  round railing round the stairwell with a gap where you come up. */
function roundStairs(m: Merge, rs: RoundStairs, y0: number, floor0: boolean) {
  const { x: cx, z: cz, r, from, turn } = rs;
  const at = (a: number, d: number) => [cx + Math.sin(a) * d, cz + Math.cos(a) * d] as const;
  if (floor0) {
    const n = 14, tread = (Math.abs(turn) * (r * 0.6)) / n + 0.12;
    m.add(SHAPES.cyl12, cx, y0, cz, 0.22, FLOOR_H + 1.0, 0.22, '#8B5A2B');
    for (let i = 0; i < n; i++) {
      const a = from + (turn * (i + 0.5)) / n, y = y0 + ((i + 1) * FLOOR_H) / n;
      const [x, z] = at(a, (r + 0.1) / 2);
      // each step is a wedge-ish board turned towards the pole, on a little riser
      m.add(SHAPES.box, x, y - 0.07, z, tread, 0.07, r - 0.08, i % 2 ? '#B07A45' : '#C28A52', a);
      m.add(SHAPES.box, x, y - 0.22, z, tread * 0.7, 0.15, r - 0.25, '#8B5A2B', a);
      const [px, pz] = at(a, r - 0.06);
      m.add(SHAPES.box, px, y, pz, 0.04, 0.9, 0.04, '#FFF6E6');
    }
    // the rail: beads along the outside, following the steps up
    for (let k = 0; k <= n * 3; k++) {
      const a = from + (turn * k) / (n * 3), [x, z] = at(a, r - 0.06);
      m.add(SHAPES.ballLo, x, y0 + (k / (n * 3)) * FLOOR_H + 0.9, z, 0.05, 0.05, 0.05, '#8B5A2B');
    }
  } else {
    const end = from + turn;
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const off = Math.atan2(Math.sin(a - end), Math.cos(a - end));
      if (Math.abs(off) < 0.55) continue;     // the way up
      const [x, z] = at(a, r + 0.05);
      m.add(SHAPES.ballLo, x, y0 + 0.9, z, 0.06, 0.06, 0.06, '#8B5A2B');
      if (k % 3 === 0) m.add(SHAPES.box, x, y0, z, 0.04, 0.9, 0.04, '#FFF6E6');
    }
  }
}

/** The floor round a round stairwell (the square hole, less a circle), in strips. */
function roundHoleFill(hole: Box, rs: RoundStairs, fill: (x0: number, z0: number, x1: number, z1: number) => void) {
  const S = 0.2;
  for (let z = hole.z0; z < hole.z1 - 1e-6; z += S) {
    const z1 = Math.min(hole.z1, z + S);
    // the narrowest chord in this strip, so no gap shows
    const half = Math.min(...[z, z1].map((q) => { const dz = q - rs.z; return Math.sqrt(Math.max(0, rs.r * rs.r - dz * dz)); }));
    if (half <= 0) { fill(hole.x0, z, hole.x1, z1); continue; }
    if (rs.x - half > hole.x0) fill(hole.x0, z, rs.x - half, z1);
    if (rs.x + half < hole.x1) fill(rs.x + half, z, hole.x1, z1);
  }
}

/** Add shapes in a piece of furniture's own frame (front +z, centred, base at its floor). */
function local(m: Merge, f: Furn, y0: number) {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return (g: THREE.BufferGeometry, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, color: string, rot = 0, rx = 0, rz = 0) =>
    m.add(g, f.x + lx * c + lz * s, y0 + f.y + ly, f.z - lx * s + lz * c, sx, sy, sz, color, f.yaw + rot, rx, rz);
}

function furnInto(m: Merge, f: Furn, y0: number, r: () => number, trim: string, st: HouseStyle, dec: Record<FurnCat, string>, stairs?: { floor0: boolean; round?: RoundStairs }) {
  const a = local(m, f, y0), B = SHAPES.box, C = SHAPES.cyl12, O = SHAPES.ball;
  const { w, d, h } = f;
  // your own furniture from the home store, in place of what the house came with
  const cat: FurnCat | null = f.kind === 'bed' ? (f.room.startsWith('guest') ? null : 'bed') : f.kind === 'sofa' || f.kind === 'armchair' || f.kind === 'rug' || f.kind === 'tv' || f.kind === 'plant' ? f.kind : null;
  extras(a, f, dec);
  if (cat && dec[cat] !== DEFAULTS[cat] && drawBought(a, f, dec[cat])) return;
  switch (f.kind) {
    case 'frontdoor':
      a(B, -w / 2 - 0.05, 0, 0, 0.1, h + 0.1, 0.16, '#FFFFFF'); a(B, w / 2 + 0.05, 0, 0, 0.1, h + 0.1, 0.16, '#FFFFFF');
      a(B, 0, h, 0, w + 0.2, 0.1, 0.16, '#FFFFFF');
      a(B, 0, 0, 0.35, 0.9, 0.02, 0.6, '#8C3A2A'); // the doormat
      break;
    case 'stairs': {
      const n = 10, sx = f.flip ? -1 : 1;   // the open side (a mirrored house has it the other way)
      if (stairs?.round) { roundStairs(m, stairs.round, y0, !!stairs.floor0); break; }
      if (stairs?.floor0) {
        for (let i = 0; i < n; i++) a(B, 0, 0, d / 2 - (i + 0.5) * (d / n), w, (i + 1) * (FLOOR_H / n), d / n + 0.01, i % 2 ? '#B07A45' : '#C28A52');
        a(B, sx * (w / 2 + 0.03), 0, 0, 0.05, FLOOR_H + 0.9, d, '#FFF6E6');
      } else {
        // the top: a railing round the stairwell
        for (const lx of [-w / 2, w / 2]) a(B, lx, 0, 0, 0.05, 0.9, d, '#8B5A2B');
        a(B, 0, 0, -d / 2, w, 0.9, 0.05, '#8B5A2B');
        for (let i = 0; i < 7; i++) a(B, sx * w / 2, 0, -d / 2 + (i + 0.5) * (d / 7), 0.04, 0.9, 0.04, '#FFF6E6');
      }
      break;
    }
    case 'stove':
      a(B, 0, 0, 0, w, h, d, '#F4F4F4'); a(B, 0, h, 0, w, 0.03, d, '#2B2E33');
      for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) a(C, x, h + 0.03, z, 0.22, 0.015, 0.22, '#55575C');
      a(B, 0, 0.12, d / 2, w * 0.8, 0.5, 0.02, '#2B2E33'); a(B, 0, 0.66, d / 2 + 0.02, w * 0.6, 0.04, 0.04, '#B9C2CC');
      a(C, 0.2, h + 0.05, -0.15, 0.3, 0.12, 0.3, '#C8321F'); a(B, 0.42, h + 0.12, -0.15, 0.22, 0.03, 0.04, '#2B2E33');
      break;
    case 'cupboard':
      a(B, 0, 0, 0, w, h, d, '#E8D8B8'); a(B, 0, h, 0, w + 0.04, 0.04, d + 0.04, trim);
      a(B, 0, 0.9, d / 2, w, 0.02, 0.02, '#C9B48F'); a(B, 0, 0, d / 2, 0.02, h, 0.02, '#C9B48F');
      for (const x of [-0.08, 0.08]) for (const y of [0.5, 1.4]) a(O, x, y, d / 2 + 0.02, 0.025, 0.025, 0.025, '#8B5A2B');
      // the recipe book, on top
      a(B, -0.1, h + 0.04, 0.02, 0.36, 0.08, 0.26, '#C8321F', 0.2); a(B, -0.1, h + 0.05, 0.02, 0.34, 0.06, 0.27, '#FFF4E0', 0.2);
      a(B, 0.25, h + 0.04, 0, 0.12, 0.25, 0.12, '#3E9A3E');
      break;
    case 'fridge':
      a(B, 0, 0, 0, w, h, d, '#F7F9FB'); a(B, 0, h * 0.62, d / 2, w, 0.02, 0.02, '#C9CED3');
      a(B, w / 2 - 0.1, 0.8, d / 2 + 0.03, 0.04, 0.5, 0.04, '#9AA0A6'); a(B, w / 2 - 0.1, 1.45, d / 2 + 0.03, 0.04, 0.3, 0.04, '#9AA0A6');
      for (let i = 0; i < 5; i++) a(B, -0.25 + (i % 3) * 0.18, 1.3 + Math.floor(i / 3) * 0.25, d / 2 + 0.01, 0.12, 0.14, 0.01, ['#F7A6C8', '#FFE29A', '#BFE3F2', '#C9F2D0', '#FFFFFF'][i]);
      break;
    case 'counter':
      a(B, 0, 0, 0, w, h - 0.04, d, '#F2EDE4'); a(B, 0, h - 0.04, 0, w + 0.03, 0.05, d + 0.03, '#8C6A4A');
      a(B, 0.2, h, -0.02, 0.6, 0.02, 0.4, '#C9CED3'); a(C, 0.2, h, -0.25, 0.04, 0.28, 0.04, '#B9C2CC');
      for (let i = 0; i < 3; i++) a(B, -w / 2 + 0.25 + i * 0.25, h + 0.01, -0.15, 0.12, 0.2, 0.12, ['#C8321F', '#FFE29A', '#3B6FB6'][i]);
      break;
    case 'table': {
      a(B, 0, h - 0.05, 0, w, 0.05, d, '#B07A45');
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) a(B, x, 0, z, 0.06, h - 0.05, 0.06, '#8B5A2B');
      a(C, 0, h, 0, 0.28, 0.04, 0.28, '#FFFFFF'); a(O, 0, h + 0.08, 0, 0.08, 0.06, 0.08, '#F28C1E');
      // chairs: one each side, or (a long table) a row along each side and one at each end, with a place laid at each
      for (const { x, z, yaw: t } of tableSeatsLocal(w, d)) {
        a(B, x, 0.42, z, 0.4, 0.05, 0.38, '#C28A52');
        for (const lx of [-0.16, 0.16]) for (const lz of [-0.15, 0.15]) a(B, x + lx, 0, z + lz, 0.04, 0.42, 0.04, '#8B5A2B');
        a(B, x - Math.sin(t) * 0.17, 0.45, z - Math.cos(t) * 0.17, Math.abs(Math.cos(t)) > 0.5 ? 0.4 : 0.05, 0.45, Math.abs(Math.cos(t)) > 0.5 ? 0.05 : 0.38, '#C28A52');
        if (w > 1.8) a(C, Math.max(-w / 2 + 0.2, Math.min(w / 2 - 0.2, x)), h, Math.max(-d / 2 + 0.18, Math.min(d / 2 - 0.18, z)), 0.22, 0.015, 0.22, '#FFFFFF');
      }
      break;
    }
    case 'bunkbed': {
      // two beds, one on top of the other, with a ladder up
      const wood = '#B07A45', post = '#8B5A2B';
      for (const lx of [-w / 2, w / 2]) for (const lz of [-d / 2 + 0.04, d / 2 - 0.04]) a(B, lx, 0, lz, 0.07, h, 0.07, post);
      for (const y of [0.25, 1.2]) {
        a(B, 0, y, 0, w, 0.12, d, wood);
        a(B, 0, y + 0.12, 0.02, w - 0.06, 0.14, d - 0.1, '#FFFFFF');
        a(B, 0, y + 0.26, 0.22, w - 0.02, 0.06, d * 0.62, y > 1 ? '#7BB8E8' : '#F2A65A');
        a(B, 0, y + 0.26, -d / 2 + 0.28, 0.5, 0.12, 0.3, '#F4F4F4');
      }
      a(B, 0, h - 0.25, d / 2 - 0.04, w, 0.06, 0.05, post); a(B, 0, h - 0.4, 0.35, w, 0.05, 0.05, post);
      // the ladder at the foot
      for (const lx of [-0.18, 0.18]) a(B, w / 2 + 0.04 + lx * 0, 0, d / 2 - 0.25 + lx, 0.04, 1.45, 0.04, post);
      for (let k = 1; k < 5; k++) a(B, w / 2 + 0.04, k * 0.29, d / 2 - 0.25, 0.04, 0.03, 0.36, wood);
      break;
    }
    case 'toybox':
      a(B, 0, 0, 0, w, h * 0.85, d, '#E0508A'); a(B, 0, h * 0.85, -d / 2 + 0.03, w, 0.04, d, '#C23A72', 0, -0.6);
      a(O, -0.22, h * 0.85, 0.02, 0.14, 0.14, 0.14, '#FFC94A'); a(O, 0.05, h * 0.9, -0.05, 0.11, 0.11, 0.11, '#3B6FB6');
      a(B, 0.25, h * 0.8, 0.05, 0.18, 0.18, 0.18, '#2F8F46', 0.4);
      a(O, -w / 2 - 0.25, 0.12, 0.2, 0.12, 0.12, 0.12, '#E0302B');
      break;
    case 'sofa': {
      const col = st.sofa;
      a(B, 0, 0, 0, w, 0.42, d, col); a(B, 0, 0.42, -d / 2 + 0.12, w, 0.42, 0.24, col);
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) a(B, x, 0.42, 0, 0.2, 0.22, d, col);
      for (const x of [-w / 4, w / 4]) a(B, x, 0.42, 0.05, w / 2 - 0.25, 0.1, d - 0.3, mix(col, '#FFFFFF', 0.2));
      a(B, -w / 4, 0.52, -d / 2 + 0.3, 0.35, 0.3, 0.12, '#FFE29A', 0.2);
      break;
    }
    case 'tv':
      a(B, 0, 0, 0, w, 0.5, d, '#6B4A3A'); a(B, 0, 0.5, -0.05, w * 0.9, 0.62, 0.06, '#1E1E24');
      a(B, 0, 0.55, -0.01, w * 0.82, 0.52, 0.02, '#3BA7C9'); a(O, -0.15, 0.82, 0.01, 0.12, 0.12, 0.01, '#FFE29A'); a(O, 0.18, 0.72, 0.01, 0.1, 0.1, 0.01, '#F26B5B');
      a(B, 0.35, 0.5, 0.08, 0.3, 0.05, 0.18, '#F4F4F4'); a(B, -0.4, 0.5, 0.12, 0.18, 0.04, 0.1, '#3B3B44');
      break;
    case 'corkboard':
      a(B, 0, 0, 0, w + 0.08, h + 0.08, d, '#8B5A2B'); a(B, 0, 0.04, 0.02, w, h, d, '#C99A5E');
      for (let i = 0; i < 6; i++) a(B, -w / 2 + 0.18 + (i % 3) * (w / 3), 0.15 + Math.floor(i / 3) * 0.4, 0.05, 0.22, 0.22, 0.01, ['#FFFDF2', '#FFF0A8', '#FFD6E0', '#D9F0FF', '#E3F6D3', '#FFE3C2'][i], (r() - 0.5) * 0.3);
      break;
    case 'chalkboard':
      a(B, 0, 0, 0, w + 0.08, h + 0.08, d, '#A0652A'); a(B, 0, 0.04, 0.02, w, h, d, '#2F3B33');
      for (let i = 0; i < 4; i++) a(B, -0.1 + (i % 2) * 0.1, 0.15 + i * 0.15, 0.05, 0.5 - (i % 2) * 0.2, 0.03, 0.01, '#F3EEDD');
      a(O, 0.32, 0.55, 0.05, 0.1, 0.1, 0.01, '#FFC94A');
      break;
    case 'photowall':
      for (let i = 0; i < 3; i++) { a(B, -w / 2 + 0.2 + i * (w / 3), (i % 2) * 0.2, 0, 0.32, 0.4, d, '#2B2118'); a(B, -w / 2 + 0.2 + i * (w / 3), (i % 2) * 0.2 + 0.04, 0.02, 0.25, 0.32, d, ['#8EC9E8', '#F7C8DC', '#C9F2D0'][i]); }
      break;
    case 'trophies':
      a(B, 0, 0, 0.05, w, 0.04, 0.22, '#8B5A2B');
      for (let i = 0; i < 3; i++) { const x = -w / 2 + 0.2 + i * (w / 3); a(C, x, 0.04, 0.08, 0.12, 0.06, 0.12, '#8B5A2B'); a(C, x, 0.1, 0.08, 0.05, 0.1, 0.05, '#E0A02A'); a(O, x, 0.26, 0.08, 0.09, 0.08, 0.09, i === 1 ? '#C9CED3' : '#FFC94A'); }
      break;
    case 'sidetable':
      a(B, 0, h - 0.04, 0, w, 0.04, d, '#B07A45'); a(C, 0, 0, 0, 0.08, h - 0.04, 0.08, '#8B5A2B');
      a(B, -0.1, h, 0, 0.16, 0.03, 0.26, '#2B2118'); a(B, -0.1, h + 0.03, 0, 0.12, 0.005, 0.2, '#3BA7C9');
      a(C, 0.15, h, -0.05, 0.12, 0.22, 0.12, '#FFE29A'); a(SHAPES.cone16, 0.15, h + 0.22, -0.05, 0.26, 0.2, 0.26, '#FFF4E0');
      break;
    case 'bed': {
      a(B, 0, 0, 0, w + 0.06, 0.3, d, '#8B5A2B'); a(B, 0, 0, -d / 2 + 0.04, w + 0.06, 0.95, 0.08, '#8B5A2B');
      a(B, 0, 0.3, 0.02, w - 0.04, 0.2, d - 0.1, '#FFFFFF');
      a(B, 0, 0.5, 0.25, w, 0.08, d * 0.65, f.room.startsWith('guest') ? mix(st.bedding, '#F2B05A', 0.6) : st.bedding);
      for (const x of (w > 1.5 ? [-w / 4, w / 4] : [0])) a(B, x, 0.5, -d / 2 + 0.3, 0.55, 0.14, 0.32, '#F4F4F4');
      break;
    }
    case 'desk':
      a(B, 0, h - 0.04, 0, w, 0.04, d, '#C28A52');
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) a(B, x, 0, 0, 0.05, h - 0.04, d - 0.05, '#8B5A2B');
      a(B, -0.1, h, 0, 0.36, 0.03, 0.26, '#E0A02A', 0.15); a(B, -0.1, h + 0.03, 0, 0.32, 0.01, 0.24, '#FFF4E0', 0.15);
      a(C, w / 2 - 0.18, h, -0.1, 0.12, 0.3, 0.12, '#2B2E33'); a(SHAPES.cone16, w / 2 - 0.18, h + 0.3, -0.1, 0.22, 0.16, 0.22, '#E0302B');
      a(B, 0, 0.45, d / 2 + 0.25, 0.42, 0.05, 0.4, '#3B6FB6'); a(B, 0, 0.45, d / 2 + 0.43, 0.42, 0.45, 0.05, '#3B6FB6');
      for (const lx of [-0.18, 0.18]) a(B, lx, 0, d / 2 + 0.25, 0.04, 0.45, 0.04, '#2B2E33');
      break;
    case 'easel':
      for (const lx of [-0.25, 0.25]) a(B, lx, 0, 0, 0.05, h, 0.05, '#A0652A', 0, -0.12);
      a(B, 0, 0, -0.25, 0.05, h * 0.9, 0.05, '#A0652A', 0, 0.25);
      a(B, 0, 0.55, 0.06, 0.6, 0.7, 0.03, '#FFFFFF');
      for (let i = 0; i < 4; i++) a(O, -0.15 + (i % 2) * 0.3, 0.75 + Math.floor(i / 2) * 0.3, 0.09, 0.08, 0.08, 0.01, ['#E0302B', '#3B6FB6', '#F2C230', '#2F8F46'][i]);
      break;
    case 'radio':
      a(B, 0, 0, 0, w, h - 0.2, d, '#B07A45');
      a(B, 0, h - 0.2, 0, 0.36, 0.2, 0.16, '#C8321F'); a(C, -0.07, h - 0.17, 0.08, 0.12, 0.01, 0.12, '#2B2118', 0, Math.PI / 2);
      a(B, 0.1, h - 0.1, 0.081, 0.1, 0.04, 0.01, '#FFE29A'); a(B, -0.1, h, -0.05, 0.01, 0.25, 0.01, '#9AA0A6', 0, 0, 0.4);
      break;
    case 'bookcase':
      // an open case: back, sides, top, and five shelves of books
      a(B, 0, 0, -d / 2 + 0.02, w, h, 0.04, '#5C3D22');
      for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) a(B, x, 0, 0, 0.06, h, d, '#7A5230');
      a(B, 0, h - 0.04, 0, w, 0.05, d, '#7A5230');
      for (let s = 0; s < 5; s++) {
        const y = 0.05 + s * (h - 0.12) / 5;
        a(B, 0, y, 0, w - 0.08, 0.04, d - 0.02, '#7A5230');
        let x = -w / 2 + 0.07;
        while (x < w / 2 - 0.1) {
          const bw = 0.04 + r() * 0.04, bh = 0.22 + r() * 0.12;
          if (r() < 0.9) a(B, x + bw / 2, y + 0.04, 0.02, bw, bh, d - 0.1, BOOKS[Math.floor(r() * BOOKS.length)]);
          x += bw + 0.005;
        }
      }
      break;
    case 'armchair':
      a(B, 0, 0, 0, w, 0.4, d, '#2F8F46'); a(B, 0, 0.4, -d / 2 + 0.1, w, 0.5, 0.2, '#2F8F46');
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) a(B, x, 0.4, 0, 0.16, 0.2, d, '#2F8F46');
      a(B, 0, 0.4, 0.05, w - 0.3, 0.1, d - 0.3, '#3E9A4E');
      a(C, w / 2 + 0.3, 0, -0.1, 0.06, 1.4, 0.06, '#2B2E33'); a(SHAPES.cone16, w / 2 + 0.3, 1.3, -0.1, 0.4, 0.3, 0.4, '#FFE29A');
      break;
    case 'bath':
      a(B, 0, 0, 0, w, h, d, '#FFFFFF'); a(B, 0, h - 0.12, 0, w - 0.14, 0.13, d - 0.14, '#BFE3F2');
      a(C, -w / 2 + 0.12, h, -d / 2 + 0.1, 0.05, 0.25, 0.05, '#B9C2CC'); a(O, w / 4, h + 0.02, 0, 0.12, 0.05, 0.1, '#F7F0A0');
      break;
    case 'toilet':
      a(C, 0, 0, 0.05, 0.36, 0.4, 0.4, '#FFFFFF'); a(C, 0, 0.4, 0.05, 0.42, 0.04, 0.46, '#F4F4F4'); a(B, 0, 0.4, -d / 2 + 0.1, w, 0.4, 0.18, '#FFFFFF');
      break;
    case 'basin':
      a(C, 0, 0, 0, 0.14, h - 0.1, 0.14, '#FFFFFF'); a(C, 0, h - 0.12, 0, w, 0.14, d, '#FFFFFF'); a(C, 0, h - 0.02, 0, w - 0.1, 0.03, d - 0.1, '#BFE3F2');
      a(B, 0, 1.15, -d / 2 + 0.02, 0.5, 0.65, 0.03, '#BFE3F2'); a(B, 0, 1.12, -d / 2 + 0.005, 0.56, 0.71, 0.02, '#FFFFFF');
      break;
    case 'bistro':
      // a little round table and two folding chairs, out on the balcony
      a(SHAPES.cyl24, 0, h - 0.03, 0, w, 0.03, d, '#F2F2F2'); a(C, 0, 0, 0, 0.05, h - 0.03, 0.05, '#3A3A3A'); a(C, 0, 0, 0, 0.3, 0.02, 0.3, '#3A3A3A');
      for (const sd of [-1, 1]) {
        a(C, sd * 0.42, 0.42, 0, 0.34, 0.03, 0.34, '#2F7FC1');
        for (const lx of [-0.1, 0.1]) a(B, sd * 0.42 + lx, 0, 0, 0.03, 0.42, 0.03, '#3A3A3A');
        a(B, sd * 0.58, 0.45, 0, 0.03, 0.42, 0.3, '#2F7FC1');
      }
      a(C, 0.08, h, 0.05, 0.08, 0.1, 0.08, '#FFFFFF'); a(O, -0.1, h, -0.05, 0.1, 0.1, 0.1, '#E0302B');
      break;
    case 'flowerbox':
      a(B, 0, 0, 0, w, h * 0.7, d, '#8B5A2B');
      for (let i = 0; i < 6; i++) a(O, -w / 2 + 0.12 + i * ((w - 0.24) / 5), h * 0.7, 0, 0.16, 0.14, 0.14, i % 2 ? st.flowers[i % st.flowers.length] : '#3E9A4E');
      break;
    case 'plant':
      a(C, 0, 0, 0, 0.36, 0.35, 0.36, '#B5552E');
      for (let i = 0; i < 5; i++) a(O, (r() - 0.5) * 0.3, 0.5 + r() * (h - 0.6), (r() - 0.5) * 0.3, 0.18, 0.2, 0.18, i % 2 ? '#2F8F46' : '#3E9A4E');
      break;
    case 'coats':
      a(B, 0, 1.55, -0.1, w, 0.06, 0.06, '#8B5A2B');
      for (let i = 0; i < 3; i++) a(O, -w / 2 + 0.15 + i * (w / 3), 1.2, 0, 0.13, 0.35, 0.1, ['#C8321F', '#3B6FB6', '#E0A02A'][i]);
      for (let i = 0; i < 2; i++) a(B, -0.12 + i * 0.22, 0, 0.05, 0.12, 0.08, 0.26, '#2B2118');
      break;
    case 'wardrobe':
      a(B, 0, 0, 0, w, h, d, '#B07A45'); a(B, 0, h, 0, w + 0.04, 0.05, d + 0.04, '#8B5A2B');
      // two doors on top, and two drawers underneath (the bottom one is where your umbrella, sunglasses, hat and
      // scarf live)
      a(B, 0, 0.62, d / 2, 0.02, h - 0.72, 0.02, '#8B5A2B');
      for (const x of [-0.06, 0.06]) a(O, x, 1.15, d / 2 + 0.02, 0.03, 0.03, 0.03, '#E0A02A');
      for (const y of [0.06, 0.33]) {
        a(B, 0, y, d / 2, w - 0.08, 0.25, 0.025, '#C28B55');
        a(O, 0, y + 0.11, d / 2 + 0.025, 0.06, 0.015, 0.015, '#E0A02A');
      }
      a(B, 0, 0.6, d / 2, w, 0.02, 0.025, '#8B5A2B');
      break;
    case 'arcade':
      a(B, 0, 0, 0, w, h, d, '#3B6FB6'); a(B, 0, 0.95, d / 2 - 0.15, w - 0.1, 0.5, 0.05, '#1E1E24', 0, -0.25);
      a(B, 0, 1.0, d / 2 - 0.12, w - 0.2, 0.38, 0.02, '#7BD394', 0, -0.25); a(B, 0, 0.85, d / 2, w, 0.06, 0.2, '#2B2E33');
      a(O, -0.15, 0.95, d / 2 + 0.03, 0.04, 0.06, 0.04, '#E0302B'); a(O, 0.12, 0.93, d / 2 + 0.03, 0.04, 0.03, 0.04, '#F2C230');
      a(B, 0, h - 0.25, d / 2 + 0.01, w, 0.2, 0.02, '#F26B5B');
      break;
    case 'rug':
      a(B, 0, 0, 0, w, 0.02, d, st.rug[0]); a(B, 0, 0.005, 0, w - 0.2, 0.02, d - 0.2, st.rug[1]);
      break;
  }
}

/* ---------- the scene ---------- */

export function createHouse(canvas: HTMLCanvasElement, o: HouseOptions): HouseScene {
  const { plan } = o;
  const dec = { ...DEFAULTS, ...o.decor } as Record<FurnCat, string>;
  // your own wallpaper and floors, if you bought some
  const st: HouseStyle = {
    ...o.style,
    ...(dec.wallpaper !== DEFAULTS.wallpaper ? { wallpaper: FURN_BY[dec.wallpaper].color, stripe: '' } : {}),
    ...(dec.floor !== DEFAULTS.floor ? { wood: [FURN_BY[dec.floor].color, mix(FURN_BY[dec.floor].color, '#000000', 0.08)] as [string, string] } : {}),
  };
  const FLOORS = floorsOf(st);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !o.lowPower, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.lowPower ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#BFE3F2');
  const camera = new THREE.PerspectiveCamera(46, 1, 0.2, 140);
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#B8A88A', 1.6));
  const sun = new THREE.DirectionalLight('#FFF4DE', 1.4);
  sun.position.set(-5, 12, 8);
  scene.add(sun);
  const mat = toon();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [mat];
  const texs: THREE.Texture[] = [];
  const r = rng(plan.furn.length * 97 + plan.rooms.length);
  const B = plan.bounds;
  const W = B.x1 - B.x0;
  // a flat: the block of flats round it, the corridor in front of its door, and the street (far below, up high)
  const flat = plan.flat;
  const CORR = 2.4;                                   // how deep the corridor is
  const groundY = flat ? -flat.level * FLOOR_H : 0;   // where the street is
  const FZ = flat ? B.z1 + CORR : B.z1;               // the front of the building, on the street side
  const doorZ = plan.frontZ;
  const LX = B.x1 + 1.6, LZ = B.z1 - 1.25;            // the middle of the lift
  const corrX0 = B.x0 - 3, corrX1 = LX + 1.2;         // the corridor runs along the front of the flats

  /* the garden outside (a paved square in front of a block of flats) */
  const yard = new Merge();
  yard.box(0, -0.06, 0, 80, 0.05, 80, '#8FBF6A');
  const pz0 = flat ? FZ : doorZ, pLen = FZ + 6.4 - pz0, pMid = pz0 + pLen / 2;
  if (flat) {
    yard.box(0, -0.04, FZ + 3.2, W + 15, 0.05, 6.4, '#D6D0C4');
    for (let x = -W / 2 - 7; x <= W / 2 + 7; x += 1.25) yard.box(x, -0.03, FZ + 3.2, 0.03, 0.02, 6.4, '#C2BBAE');
    for (const sd of [-1, 1]) {
      yard.box(sd * 3.4, 0, FZ + 2.4, 1.8, 0.5, 1.8, '#9A8C78');
      yard.add(SHAPES.ball, sd * 3.4, 0.75, FZ + 2.4, 0.75, 0.55, 0.75, '#4A9A56');
    }
    // a bike rack
    for (let i = 0; i < 4; i++) for (const dz of [-0.25, 0.25]) yard.add(SHAPES.cyl8, -6.4 + i * 0.7, 0, FZ + 1.4 + dz, 0.06, 0.75, 0.06, '#9AA0A6');
    for (let i = 0; i < 4; i++) yard.box(-6.4 + i * 0.7, 0.72, FZ + 1.4, 0.06, 0.06, 0.56, '#9AA0A6');
  } else if (st.path === 'stones') {
    yard.box(0, -0.04, pMid, 1.6, 0.05, pLen, '#D9CFC0');
    for (let z = pz0 + 0.8, i = 0; z < FZ + 6.2; z += 1.05, i++) yard.box(0, -0.02, z, 1.4, 0.03, 0.9, i % 2 ? '#CFC4B2' : '#E2D8C6');
  } else if (st.path === 'bricks') {
    yard.box(0, -0.04, pMid, 1.6, 0.05, pLen, '#9A4A32');
    for (let i = 0; pz0 + 0.3 + i * 0.4 < FZ + 6.3; i++) for (let j = 0; j < 3; j++) yard.box(-0.52 + j * 0.52 + (i % 2) * 0.13 - 0.06, -0.02, pz0 + 0.3 + i * 0.4, 0.46, 0.03, 0.34, i % 3 ? '#C2603E' : '#B5553C');
  } else {
    yard.box(0, -0.035, pMid, 1.7, 0.05, pLen, '#E3D9C6');
    for (let i = 0; i < Math.round(40 * pLen / 6.4); i++) yard.add(SHAPES.ball, (r() - 0.5) * 1.5, -0.02, pz0 + 0.2 + r() * (pLen - 0.4), 0.08, 0.05, 0.08, r() < 0.5 ? '#CFC4B2' : '#BDB2A0');
    for (const s2 of [-1, 1]) yard.box(s2 * 0.9, -0.03, pMid, 0.1, 0.08, pLen, '#9A8C78');
  }
  yard.box(0, -0.05, FZ + 8.5, 80, 0.05, 3.5, '#C9C4BA');              // the pavement
  yard.box(0, -0.055, FZ + 13, 80, 0.05, 6, '#5A5E66');                // the road
  for (let x = -30; x <= 30; x += 4) yard.box(x, -0.03, FZ + 13, 2, 0.02, 0.15, '#FFFFFF');
  // along the front of the garden, with a gap for the path: a hedge, a picket fence, a low stone wall, or nothing
  const fz = FZ + 6.6, fx0 = 1.4, fx1 = Math.max(-B.x0, B.x1) + 1.0;
  if (!flat) for (const sd of [-1, 1]) {
    const cx = sd * (fx0 + fx1) / 2, len = fx1 - fx0;
    if (st.fence === 'hedge') {
      yard.add(SHAPES.box, cx, 0, fz, len, 0.7, 0.6, '#3E8A4A');
      for (let x = fx0 + 0.3; x < fx1; x += 0.7) yard.add(SHAPES.ball, sd * x, 0.68, fz, 0.36, 0.2, 0.32, '#4A9A56');
    } else if (st.fence === 'picket') {
      for (let x = fx0; x <= fx1 + 1e-6; x += 0.3) {
        yard.box(sd * x, 0, fz, 0.09, 0.8, 0.05, st.fenceColor);
        yard.add(SHAPES.cone6, sd * x, 0.8, fz, 0.12, 0.12, 0.06, st.fenceColor);
      }
      for (const y of [0.22, 0.58]) yard.box(cx, y, fz - 0.05, len, 0.07, 0.04, mix(st.fenceColor, '#000000', 0.08));
      yard.box(sd * fx0, 0, fz, 0.16, 1.0, 0.16, st.fenceColor);
    } else if (st.fence === 'stone') {
      yard.box(cx, 0, fz, len, 0.55, 0.45, '#B9B3A8');
      yard.box(cx, 0.55, fz, len + 0.06, 0.08, 0.52, '#D6D0C4');
      for (let x = fx0 + 0.25, k = 0; x < fx1; x += 0.55, k++) yard.box(sd * x, 0.08 + (k % 2) * 0.22, fz + 0.226, 0.02, 0.2, 0.01, '#9C968B');
      yard.box(sd * fx0, 0, fz, 0.4, 0.8, 0.5, '#C9C3B8');
      yard.add(SHAPES.ball, sd * fx0, 0.85, fz, 0.2, 0.16, 0.2, '#D6D0C4');
    }
  }
  // flowers along the front of the house
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) yard.add(SHAPES.ball, sd * (1.6 + i * 0.9) + (flat ? sd * 3 : 0), 0.25, FZ + 1.2, 0.3, 0.3, 0.3, st.flowers[i % st.flowers.length]);
  // a U-shaped house: a round pond with a fountain in the courtyard, by the path
  if (!flat && doorZ < B.z1 - 1.5) for (const sd of [-1, 1]) {
    const cx = sd * 1.55, cz = (doorZ + B.z1) / 2 + 0.3;
    yard.add(SHAPES.cyl24, cx, 0, cz, 1.3, 0.35, 1.3, '#C9C3B8'); yard.add(SHAPES.cyl24, cx, 0.02, cz, 1.05, 0.36, 1.05, '#8EC9E8');
    yard.add(SHAPES.cyl12, cx, 0.3, cz, 0.16, 0.5, 0.16, '#C9C3B8'); yard.add(SHAPES.ballLo, cx, 0.85, cz, 0.16, 0.2, 0.16, '#BFE3F2');
  }
  // trees in the garden
  for (const t of st.trees) {
    const edge = t.x < 0 ? (flat ? -W / 2 - 3 : B.x0 - 0.6) : (flat ? W / 2 + 3 : B.x1 + 0.6);
    const tx = edge + Math.sign(t.x) * Math.abs(t.x) * 1.4, tz = FZ + 3.4 + Math.abs(t.x) * 1.2;
    yard.add(SHAPES.cyl8, tx, 0, tz, 0.3, t.kind === 'pine' ? 1.0 : 1.7, 0.3, '#7A5230');
    if (t.kind === 'pine') {
      for (let k = 0; k < 3; k++) yard.add(SHAPES.cone16, tx, 0.9 + k * 0.85, tz, 2.2 - k * 0.55, 1.4, 2.2 - k * 0.55, k % 2 ? '#2F7A44' : '#2A6E3D');
    } else {
      const c = t.kind === 'blossom' ? ['#F7C8DC', '#F2A6C4', '#FFE3EE'] : ['#4A9A56', '#3E8A4A', '#5AAE5E'];
      yard.add(SHAPES.ball, tx, 2.4, tz, 1.15, 1.0, 1.15, c[0]);
      yard.add(SHAPES.ball, tx - 0.55, 2.9, tz + 0.2, 0.75, 0.65, 0.75, c[1]);
      yard.add(SHAPES.ball, tx + 0.5, 3.1, tz - 0.2, 0.7, 0.6, 0.7, c[2]);
    }
  }
  // the post box with the house number, and your car at the kerb
  yard.box(1.6, 0, FZ + 6.2, 0.1, 1, 0.1, '#5A3A22'); yard.box(1.6, 1, FZ + 6.2, 0.4, 0.3, 0.5, st.postbox);
  const carX = 3.4, carZ = FZ + 11.2;
  yard.add(SHAPES.box, carX, 0.25, carZ, 3.6, 0.6, 1.6, o.car); yard.add(SHAPES.box, carX - 0.2, 0.85, carZ, 2, 0.5, 1.45, o.car);
  yard.add(SHAPES.box, carX - 0.2, 0.9, carZ, 2.02, 0.35, 1.47, '#BFE3F2');
  for (const dx of [-1.1, 1.1]) for (const dz of [-0.8, 0.8]) yard.add(SHAPES.cyl12, carX + dx, 0.32, carZ + dz, 0.62, 0.22, 0.62, '#2B2118', 0, Math.PI / 2);
  const yardGeo = yard.build(); geos.push(yardGeo);
  const yardMesh = new THREE.Mesh(yardGeo, mat);
  yardMesh.position.y = groundY;
  scene.add(yardMesh);
  const num = textSprite(o.label, { bg: '#FFFDF2', fg: '#2B2118', stroke: '#2B2118', height: 0.32, px: 44, depthTest: true });
  num.position.set(1.6, groundY + 1.65, FZ + 6.2);
  scene.add(num);
  texs.push((num.material as THREE.SpriteMaterial).map!); mats.push(num.material);

  /* each floor: its floors, walls, furniture and room names */
  const floorGroups: THREE.Group[] = [];
  /** per floor: the cut-down walls you see over from above, the full-height walls and ceilings you see through your eyes */
  const cutWalls: THREE.Mesh[] = [], tallWalls: THREE.Mesh[] = [];
  const roomLabels: THREE.Sprite[] = [];
  const hole = plan.stairs?.box, round = plan.stairs?.round;
  for (let fl = 0; fl < plan.floors; fl++) {
    const g = new THREE.Group();
    const y0 = fl * FLOOR_H;
    const m = new Merge(), cut = new Merge(), tall = new Merge();
    // under-floor slab (the ceiling of the floor below), under each room
    for (const room of plan.rooms.filter((q) => q.floor === fl)) for (const rect of minus(room, fl ? hole : undefined)) m.box((rect.x0 + rect.x1) / 2, y0 - (fl ? 0.2 : 0.06), (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0, fl ? 0.2 : 0.06, rect.z1 - rect.z0, '#E8DCC8');
    for (const room of plan.rooms.filter((q) => q.floor === fl)) {
      const [c1, c2, kind] = FLOORS[room.kind];
      const tile = kind === 'tiles' ? 0.5 : kind === 'planks' ? 0.25 : 0;
      for (const rect of minus(room, fl ? hole : undefined)) {
        if (!tile) { m.box((rect.x0 + rect.x1) / 2, y0, (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0, 0.02, rect.z1 - rect.z0, c1); continue; }
        if (kind === 'planks') {
          for (let z = rect.z0, k = 0; z < rect.z1 - 1e-6; z += tile, k++) m.box((rect.x0 + rect.x1) / 2, y0, z + Math.min(tile, rect.z1 - z) / 2, rect.x1 - rect.x0, 0.02, Math.min(tile, rect.z1 - z) - 0.01, k % 2 ? c1 : c2);
        } else {
          for (let x = rect.x0, i = 0; x < rect.x1 - 1e-6; x += tile, i++) for (let z = rect.z0, j = 0; z < rect.z1 - 1e-6; z += tile, j++) {
            const tw = Math.min(tile, rect.x1 - x), td = Math.min(tile, rect.z1 - z);
            m.box(x + tw / 2, y0, z + td / 2, tw, 0.02, td, (i + j) % 2 ? c1 : c2);
          }
        }
      }
    }
    // a round stairwell: the floor comes in round it
    if (fl && hole && round) {
      const room = plan.rooms.find((q) => q.floor === fl && round.x >= q.x0 && round.x <= q.x1 && round.z >= q.z0 && round.z <= q.z1);
      const col = room ? FLOORS[room.kind][0] : '#E8DCC8';
      roundHoleFill(hole, round, (x0, z0, x1, z1) => {
        m.box((x0 + x1) / 2, y0 - 0.2, (z0 + z1) / 2, x1 - x0, 0.2, z1 - z0, '#E8DCC8');
        m.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, 0.02, z1 - z0, col);
      });
    }
    // walls: tall at the back, lower at the sides, low inside and at the front so you can see in
    for (const w of plan.walls.filter((x) => x.floor === fl)) {
      const along = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0);
      if (w.low) {
        // a balcony's railing: posts and a rail on top
        const len = along ? w.x1 - w.x0 : w.z1 - w.z0, n = Math.max(2, Math.round(len / 0.14));
        for (let i = 0; i <= n; i++) {
          const t = i / n, px = w.x0 + (w.x1 - w.x0) * t, pz = w.z0 + (w.z1 - w.z0) * t;
          m.box(px, y0, pz, i % n ? 0.03 : 0.07, 1, i % n ? 0.03 : 0.07, '#3A3A3A');
        }
        m.box((w.x0 + w.x1) / 2, y0 + 0.97, (w.z0 + w.z1) / 2, along ? len + 0.08 : 0.08, 0.06, along ? 0.08 : len + 0.08, '#FFFFFF');
        m.box((w.x0 + w.x1) / 2, y0 + 0.08, (w.z0 + w.z1) / 2, along ? len : 0.05, 0.04, along ? 0.05 : len, '#3A3A3A');
        continue;
      }
      const back = w.outer && w.face === 'n';
      const front = w.outer && w.face === 's';
      const h = back ? 2.6 : w.outer ? (front ? 0.5 : 1.5) : 1.15;
      const len = along ? w.x1 - w.x0 : w.z1 - w.z0;
      const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2;
      // through your eyes every wall is full height, papered inside
      tall.add(SHAPES.box, cx, y0, cz, along ? len + 0.14 : 0.14, 2.6, along ? 0.14 : len + 0.14, st.wallpaper);
      if (w.outer) {
        const run = along ? w.x1 - w.x0 : w.z1 - w.z0;
        for (let t = 1.1; t < run - 0.6; t += 2.4) {
          const wx = along ? w.x0 + t : cx, wz = along ? cz : w.z0 + t, inX = w.face === 'w' ? 0.08 : w.face === 'e' ? -0.08 : 0, inZ = w.face === 's' ? -0.08 : w.face === 'n' ? 0.08 : 0;
          tall.box(wx + inX, y0 + 0.95, wz + inZ, along ? 1 : 0.03, 1.1, along ? 0.03 : 1, '#BFE3F2');
          tall.box(wx + inX * 1.1, y0 + 2.04, wz + inZ * 1.1, along ? 1.04 : 0.03, 0.05, along ? 0.03 : 1.04, '#FFFFFF');
        }
      }
      cut.add(SHAPES.box, cx, y0, cz, along ? len + 0.14 : 0.14, h, along ? 0.14 : len + 0.14, w.outer ? o.wall : st.wallpaper);
      // wallpaper you bought goes on the inside of the outside walls too
      if (w.outer && dec.wallpaper !== DEFAULTS.wallpaper) {
        const inX = w.face === 'w' ? 0.075 : w.face === 'e' ? -0.075 : 0, inZ = w.face === 'n' ? 0.075 : w.face === 's' ? -0.075 : 0;
        cut.add(SHAPES.box, cx + inX, y0 + 0.01, cz + inZ, along ? len - 0.02 : 0.01, h - 0.02, along ? 0.01 : len - 0.02, st.wallpaper);
      }
      // a painted band along the inside walls, in some houses
      if (st.stripe && !w.outer) cut.add(SHAPES.box, cx, y0 + 0.7, cz, along ? len + 0.15 : 0.16, 0.16, along ? 0.16 : len + 0.15, st.stripe);
      cut.add(SHAPES.box, cx, y0 + h, cz, along ? len + 0.16 : 0.17, 0.05, along ? 0.17 : len + 0.16, o.roof);
      if (back && dec.lamp === 'lamp-fairy') for (let x = w.x0 + 0.2, k = 0; x < w.x1 - 0.1; x += 0.3, k++) cut.add(SHAPES.ball, x, y0 + 2.35 - Math.abs(Math.sin(k * 0.6)) * 0.18, w.z0 + 0.12, 0.05, 0.05, 0.05, ['#F7A6C8', '#FFE29A', '#8EC9E8', '#C9F2D0', '#E8304A'][k % 5]);
      if (back) for (let x = w.x0 + 1; x < w.x1 - 0.6; x += 2.2) { cut.box(x + 0.5, y0 + 1, w.z0 + 0.08, 1, 1.1, 0.03, '#BFE3F2'); cut.box(x + 0.5, y0 + 1.53, w.z0 + 0.09, 1.04, 0.05, 0.03, '#FFFFFF'); cut.box(x + 0.5, y0 + 1, w.z0 + 0.09, 0.05, 1.1, 0.03, '#FFFFFF'); }
    }
    for (const f of plan.furn.filter((x) => x.floor === fl)) furnInto(m, f, y0, r, o.roof, st, dec, { floor0: fl === 0, round });
    // ceilings, through your eyes (not over the stairwell, and the balcony's open to the sky)
    for (const room of plan.rooms.filter((q) => q.floor === fl && q.kind !== 'balcony')) for (const rect of minus(room, fl + 1 < plan.floors ? hole : undefined)) tall.box((rect.x0 + rect.x1) / 2, y0 + 2.6, (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0, 0.04, rect.z1 - rect.z0, '#FBF7EE');
    const geo = m.build();
    geos.push(geo);
    g.add(new THREE.Mesh(geo, mat));
    for (const [mm, list] of [[cut, cutWalls], [tall, tallWalls]] as const) {
      const wg = mm.build();
      geos.push(wg);
      const mesh = new THREE.Mesh(wg, mat);
      g.add(mesh); list.push(mesh);
    }
    tallWalls[fl].visible = false;
    for (const room of plan.rooms.filter((q) => q.floor === fl)) {
      const sp = textSprite(room.name, { bg: 'rgba(43,33,24,.75)', fg: '#FFFFFF', stroke: 'rgba(0,0,0,0)', height: 0.3, px: 40, depthTest: true });
      sp.position.set((room.x0 + room.x1) / 2, y0 + 1.7, (room.z0 + room.z1) / 2);
      g.add(sp); roomLabels.push(sp);
      texs.push((sp.material as THREE.SpriteMaterial).map!); mats.push(sp.material);
    }
    floorGroups.push(g);
    scene.add(g);
  }

  /* a flat: the lobby downstairs, the lift, and the corridor outside your front door */
  const lobby = new THREE.Group(), corridor = new THREE.Group(), passing: THREE.Mesh[] = [];
  const car = new THREE.Group();
  const carDoors: THREE.Mesh[] = [];
  if (flat) {
    const strip = (m: Merge, y: number, col: string) => {
      m.box((corrX0 + corrX1) / 2, y - 0.2, (B.z1 + FZ) / 2, corrX1 - corrX0, 0.2, FZ - B.z1, '#E8DCC8');
      for (let x = corrX0, i = 0; x < corrX1 - 1e-6; x += 0.6, i++) m.box(Math.min(x + 0.3, corrX1 - 0.3), y, (B.z1 + FZ) / 2, Math.min(0.6, corrX1 - x) - 0.01, 0.02, FZ - B.z1, i % 2 ? col : mix(col, '#FFFFFF', 0.25));
      // in front of the lift
      m.box(LX, y - 0.2, B.z1 - 0.2, 2, 0.2, 0.4, '#E8DCC8'); m.box(LX, y, B.z1 - 0.2, 2, 0.02, 0.4, col);
    };
    const walls = (m: Merge, y: number, ground: boolean) => {
      const wc = o.wall, inner = st.wallpaper;
      // the front of the block: low so you can see in, with the way in on the ground floor
      if (ground) {
        m.box((corrX0 - 0.9) / 2, y, FZ, -0.9 - corrX0, 0.5, 0.16, wc); m.box((corrX1 + 0.9) / 2, y, FZ, corrX1 - 0.9, 0.5, 0.16, wc);
        for (const sd of [-1, 1]) m.box(sd * 0.95, y, FZ, 0.12, 2.4, 0.2, '#9AA0A6');
      } else m.box((corrX0 + corrX1) / 2, y, FZ, corrX1 - corrX0, 0.5, 0.16, wc);
      for (const x of [corrX0, corrX1]) m.box(x, y, (B.z1 + FZ) / 2, 0.16, 1.5, FZ - B.z1 + 0.16, wc);
      // the back of the corridor: the next-door flat's door, then the wall up to the lift
      m.box((corrX0 + B.x0) / 2, y, B.z1, B.x0 - corrX0, 1.15, 0.14, inner);
      m.box((B.x1 + LX - 0.95) / 2, y, B.z1, LX - 0.95 - B.x1, 1.15, 0.14, inner);
      if (ground && flat.level) m.box((B.x0 + B.x1) / 2, y, B.z1, W, 1.15, 0.14, inner);
      m.box(corrX0 + 1.5, y, B.z1 + 0.09, 1.0, 2.05, 0.05, mix(st.door, '#FFFFFF', 0.3));
      m.add(SHAPES.ball, corrX0 + 1.85, y + 1.0, B.z1 + 0.13, 0.05, 0.05, 0.05, '#E0A02A');
      m.box(corrX0 + 1.5, y, B.z1 + 0.45, 0.8, 0.02, 0.5, '#8C3A2A');
      if (ground && flat.level) {
        // the letterboxes and a plant in the lobby
        for (let i = 0; i < 6; i++) m.box(-1.5 + (i % 3) * 0.5, y + 0.9 + Math.floor(i / 3) * 0.4, B.z1 + 0.1, 0.44, 0.34, 0.1, i === 1 ? st.postbox : '#B9C2CC');
        m.add(SHAPES.cyl12, 2.2, y, B.z1 + 0.4, 0.45, 0.45, 0.45, '#B5553C'); m.add(SHAPES.ball, 2.2, y + 0.85, B.z1 + 0.4, 0.4, 0.5, 0.4, '#3E8A4A');
        m.box(0, y, FZ - 0.6, 1.6, 0.02, 0.9, '#8C3A2A');
      }
      // the lift's doorway: grey round the door, and the button
      m.box(LX - 0.95, y, B.z1 - 0.3, 0.14, 2.3, 0.14, '#9AA0A6'); m.box(LX + 0.95, y, B.z1 - 0.3, 0.14, 2.3, 0.14, '#9AA0A6');
      m.box(LX, y + 2.2, B.z1 - 0.3, 2.04, 0.14, 0.14, '#9AA0A6');
      m.box(LX + 1.15, y + 1.1, B.z1 - 0.2, 0.14, 0.24, 0.04, '#2B2E33'); m.add(SHAPES.ballLo, LX + 1.15, y + 1.22, B.z1 - 0.17, 0.04, 0.04, 0.02, '#FFC94A');
    };
    // the lobby on the ground floor (or, on the ground floor, the corridor is the lobby)
    {
      const m = new Merge();
      strip(m, groundY, '#D9D4CA');
      walls(m, groundY, true);
      // the lift shaft: its back wall and corners all the way up
      const top = groundY + flat.storeys * FLOOR_H;
      m.box(LX, groundY, LZ - 0.95, 1.9, top - groundY, 0.12, '#C9CED3');
      for (const sx of [-1, 1]) m.box(LX + sx * 0.95, groundY, LZ, 0.12, top - groundY, 1.9, '#B9C2CC');
      const geo = m.build(); geos.push(geo);
      lobby.add(new THREE.Mesh(geo, mat));
    }
    // the floors in between, that the lift goes past
    for (let k = 1; k < flat.level; k++) {
      const m = new Merge();
      strip(m, groundY + k * FLOOR_H, '#CFC9BE');
      walls(m, groundY + k * FLOOR_H, false);
      const geo = m.build(); geos.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.y = groundY + k * FLOOR_H;
      passing.push(mesh); lobby.add(mesh);
    }
    if (flat.level) {
      const m = new Merge();
      strip(m, 0, '#D9D4CA');
      walls(m, 0, false);
      const geo = m.build(); geos.push(geo);
      corridor.add(new THREE.Mesh(geo, mat));
    }
    scene.add(lobby, corridor);
    // the lift car: walls, a rail, buttons, and two doors that slide open
    {
      const m = new Merge();
      m.box(0, -0.1, 0, 1.76, 0.1, 1.76, '#9AA0A6'); m.box(0, 0, 0, 1.7, 0.02, 1.7, '#5A5E66');
      m.box(0, 0, -0.85, 1.76, 2.3, 0.06, '#D6DCE2');
      for (const sx of [-1, 1]) m.box(sx * 0.85, 0, 0, 0.06, 2.3, 1.76, '#CDD4DB');
      m.box(0, 0.95, -0.79, 1.4, 0.05, 0.05, '#B9C2CC');
      m.box(0.78, 1.0, 0.45, 0.04, 0.5, 0.22, '#2B2E33');
      for (let i = 0; i < 4; i++) m.add(SHAPES.ballLo, 0.76, 1.08 + i * 0.1, 0.45, 0.02, 0.035, 0.035, '#FFC94A');
      m.box(0, 0.2, -0.8, 0.8, 1.2, 0.02, '#BFE3F2');      // a mirror
      const geo = m.build(); geos.push(geo);
      car.add(new THREE.Mesh(geo, mat));
      const dg = new THREE.BoxGeometry(0.86, 2.2, 0.05).translate(0, 1.1, 0); geos.push(dg);
      const dm = new THREE.MeshLambertMaterial({ color: '#B9C2CC' }); mats.push(dm);
      for (const sx of [-1, 1]) { const d = new THREE.Mesh(dg, dm); d.position.set(sx * 0.43, 0, 0.86); carDoors.push(d); car.add(d); }
    }
    car.position.set(LX, o.start === 'outside' ? groundY : 0, LZ);
    scene.add(car);
  }
  let liftOpen = 1, liftWant = 1, liftShown: number | null = null;

  /* the outside of the house (only while you're outside) and the front door */
  const facade = new THREE.Group();
  {
    const m = new Merge();
    const V = (x: number, y: number, zz: number) => new THREE.Vector3(x, y, zz);
    const roofC = o.roof, roofD = mix(o.roof, '#000000', 0.15);
    const ww = st.window === 'tall' ? 0.8 : 1.15, wh = st.window === 'tall' ? 1.55 : 1.2;
    const addWindow = (x: number, y: number, z: number, box: boolean) => {
      m.box(x, y - 0.06, z + 0.09, ww + 0.15, wh + 0.12, 0.03, '#FFFFFF');
      m.box(x, y, z + 0.11, ww, wh, 0.02, '#BFE3F2');
      if (st.window === 'arched') {
        m.add(SHAPES.cyl24, x, y + wh, z + 0.09, ww + 0.15, 0.03, ww + 0.15, '#FFFFFF', 0, Math.PI / 2);
        m.add(SHAPES.cyl24, x, y + wh, z + 0.11, ww, 0.02, ww, '#BFE3F2', 0, Math.PI / 2);
      }
      m.box(x, y, z + 0.12, 0.05, wh, 0.02, '#FFFFFF'); m.box(x, y + wh / 2 - 0.02, z + 0.12, ww, 0.05, 0.02, '#FFFFFF');
      if (st.shutters) for (const sd of [-1, 1]) {
        const sx = x + sd * (ww / 2 + 0.28);
        m.box(sx, y - 0.02, z + 0.1, 0.4, wh + 0.04, 0.05, st.shutters);
        for (let k = 1; k < 6; k++) m.box(sx, y + (k * wh) / 6, z + 0.13, 0.32, 0.03, 0.01, mix(st.shutters, '#000000', 0.2));
      }
      if (box) {
        m.box(x, y - 0.12, z + 0.2, ww + 0.15, 0.12, 0.2, '#8B5A2B');
        for (let i = 0; i < 4; i++) m.add(SHAPES.ball, x - ww * 0.39 + i * ww * 0.26, y + 0.02, z + 0.22, 0.12, 0.1, 0.1, st.flowers[i % st.flowers.length]);
      } else m.box(x, y - 0.1, z + 0.12, ww + 0.25, 0.06, 0.12, '#FFFFFF');
    };
    if (flat) {
      // a block of flats: floors of windows, some with balconies, a flat roof, and the way in at the bottom
      const bx0 = corrX0 - 4, bx1 = corrX1 + 4, bz0 = B.z0 - 0.3, top = groundY + flat.storeys * FLOOR_H + 0.3, Hb = top - groundY;
      const band = mix(o.wall, '#000000', 0.12);
      m.box((bx0 - 0.95) / 2, groundY, FZ, -0.95 - bx0, Hb, 0.2, o.wall);
      m.box((bx1 + 0.95) / 2, groundY, FZ, bx1 - 0.95, Hb, 0.2, o.wall);
      m.box(0, groundY + 2.5, FZ, 1.9, Hb - 2.5, 0.2, o.wall);
      for (const x of [bx0, bx1]) m.box(x, groundY, (bz0 + FZ) / 2, 0.2, Hb, FZ - bz0, o.wall);
      m.box((bx0 + bx1) / 2, groundY, bz0, bx1 - bx0, Hb, 0.2, o.wall);
      m.box((bx0 + bx1) / 2, top, (bz0 + FZ) / 2, bx1 - bx0 + 0.4, 0.3, FZ - bz0 + 0.4, roofD);
      m.box((bx0 + bx1) / 2, top + 0.3, FZ + 0.1, bx1 - bx0 + 0.4, 0.5, 0.2, roofC);
      m.box(LX, top + 0.3, LZ, 2.2, 1.2, 2.2, '#C9CED3');   // the lift's motor room on the roof
      // the way in: glass doors under a canopy, and the number
      for (const sx of [-1, 1]) m.box(sx * 0.45, groundY, FZ + 0.05, 0.86, 2.4, 0.05, '#BFE3F2');
      m.box(0, groundY + 2.4, FZ + 0.06, 1.9, 0.1, 0.06, '#9AA0A6');
      m.box(0, groundY + 2.55, FZ + 0.8, 2.8, 0.14, 1.6, roofC);
      m.box(0, groundY, FZ + 0.5, 2.2, 0.1, 1.0, '#C9C4BA');
      for (let k = 0; k < flat.storeys; k++) {
        const y = groundY + k * FLOOR_H;
        if (k) m.box((bx0 + bx1) / 2, y - 0.12, FZ + 0.12, bx1 - bx0, 0.18, 0.06, band);
        for (let x = bx0 + 1.6, i = 0; x < bx1 - 1.2; x += 2.6, i++) {
          if (!k && Math.abs(x) < 2.2) continue;
          const mine = k === flat.level && x > B.x0 && x < B.x1;
          addWindow(x, y + 0.9, FZ + 0.02, mine || (st.windowBoxes && (i + k) % 4 === 0));
          if (k && !mine && (i * 7 + k * 3) % 5 === 0) {
            // a balcony with a railing
            m.box(x, y - 0.05, FZ + 0.65, 2.2, 0.12, 1.1, '#C9C4BA');
            m.box(x, y + 0.07, FZ + 1.18, 2.2, 0.85, 0.04, '#BFE3F2');
            m.box(x, y + 0.92, FZ + 1.18, 2.24, 0.06, 0.08, '#9AA0A6');
            for (const sx of [-1, 1]) m.box(x + sx * 1.1, y + 0.07, FZ + 0.65, 0.05, 0.9, 1.1, '#9AA0A6');
          }
        }
      }
    } else {
      let first = true;
      const balcony = plan.balcony?.face === 's' ? plan.balcony : undefined;
      const balDoor = balcony ? plan.doors.find((d) => d.floor === balcony.floor && Math.abs(d.z - balcony.box.z0) < 1e-6) : undefined;
      for (const wing of plan.wings) {
        const bx = wing.box, wx0 = bx.x0, wx1 = bx.x1, WW = wx1 - wx0, xc = (wx0 + wx1) / 2, z = bx.z1;
        const H = wing.floors * FLOOR_H + 0.2;
        const door = Math.abs(z - doorZ) < 1e-6 && wx0 < 0 && wx1 > 0;
        if (door) {
          m.box((wx0 - 0.6) / 2, 0, z, -0.6 - wx0, H, 0.16, o.wall);
          m.box((wx1 + 0.6) / 2, 0, z, wx1 - 0.6, H, 0.16, o.wall);
          m.box(0, 2.1, z, 1.2, H - 2.1, 0.16, o.wall);
          m.box(0, 2.1, z + 0.1, 1.5, 0.12, 0.1, '#FFFFFF');
        } else m.box(xc, 0, z, WW, H, 0.16, o.wall);
        // an L or a U shows the sides of its wings
        if (plan.wings.length > 1) for (const x of [wx0, wx1]) m.box(x, 0, (bx.z0 + z) / 2, 0.16, H, z - bx.z0, o.wall);
        // boards or bricks across the front
        if (st.siding !== 'plain') {
          const line = mix(o.wall, '#5A3A22', st.siding === 'bricks' ? 0.3 : 0.16), step = st.siding === 'boards' ? 0.3 : 0.24;
          for (let y = step, k = 0; y < H - 0.05; y += step, k++) {
            for (const [x0, x1] of door && y < 2.2 ? [[wx0, -0.6], [0.6, wx1]] : [[wx0, wx1]]) {
              m.box((x0 + x1) / 2, y, z + 0.085, x1 - x0, 0.03, 0.01, line);
              if (st.siding === 'bricks') for (let x = x0 + (k % 2 ? 0.25 : 0.5); x < x1 - 0.1; x += 0.5) m.box(x, y - step, z + 0.085, 0.03, step, 0.01, line);
            }
          }
        }
        // windows across the front, on every floor
        const xs = WW >= 9 ? [-WW / 2 + WW / 6, -WW / 4 - 0.4, WW / 4 + 0.4, WW / 2 - WW / 6] : [-WW / 4, WW / 4];
        for (let fl = 0; fl < wing.floors; fl++) for (const dx of xs) {
          const x = xc + dx;
          if (door && Math.abs(x) < (fl ? 1.2 : WW < 7 ? 1.9 : 1.2)) continue;
          if (balDoor && fl === balcony!.floor && Math.abs(z - balDoor.z) < 1e-6 && Math.abs(x - balDoor.x) < 1.25) continue;
          addWindow(x, fl * FLOOR_H + (st.window === 'tall' ? 0.7 : 0.9), z, st.windowBoxes);
        }
        // the roof: a pointed gable, a sloping hip roof, two gables side by side, or flat with plants on top
        const yR = H, rise = Math.min(3, WW * 0.25), zf = z + 0.6, zb = bx.z0 - 0.4, xa = wx0 - 0.4, xb = wx1 + 0.4;
        const inside = V(xc, yR, (zf + zb) / 2);
        let chimneyTop = yR + rise;
        if (st.roof === 'flat') {
          m.box(xc, yR, (zf + zb) / 2, xb - xa, 0.25, zf - zb, roofD);
          for (const [cx, cz, w2, d2] of [[xc, zf, xb - xa, 0.2], [xc, zb, xb - xa, 0.2], [xa, (zf + zb) / 2, 0.2, zf - zb], [xb, (zf + zb) / 2, 0.2, zf - zb]] as const) m.box(cx, yR, cz, w2, 0.6, d2, roofC);
          for (let i = 0; i < 4; i++) m.add(SHAPES.ball, xa + 1.2 + i * ((xb - xa - 2.4) / 3), yR + 0.45, zf - 1.1, 0.38, 0.32, 0.38, i % 2 ? '#4A9A56' : '#3E8A4A');
          if (first) m.box(xa + 1.0, yR + 0.25, (zf + zb) / 2, 0.9, 0.5, 0.9, '#C9CED3');
          chimneyTop = yR + 0.6;
        } else if (st.roof === 'twin') {
          for (const [x0, x1] of [[xa, xc], [xc, xb]]) {
            const xm = (x0 + x1) / 2, r2 = rise * 0.75, inner = V(xm, yR, (zf + zb) / 2);
            m.poly([V(x0, yR, z + 0.1), V(x1, yR, z + 0.1), V(xm, yR + r2, z + 0.1)], roofC, V(xm, yR, z - 1));
            m.poly([V(x0, yR, zf), V(xm, yR + r2, zf), V(xm, yR + r2, zb), V(x0, yR, zb)], roofD, inner);
            m.poly([V(x1, yR, zf), V(xm, yR + r2, zf), V(xm, yR + r2, zb), V(x1, yR, zb)], roofC, inner);
          }
          chimneyTop = yR + rise * 0.75;
        } else if (st.roof === 'hip') {
          const i = Math.min((xb - xa) / 2, (zf - zb) / 2) * 0.8;
          const pf = V(xc, yR + rise, zf - i), pb = V(xc, yR + rise, zb + i);
          m.poly([V(xa, yR, zf), V(xb, yR, zf), pf], roofC, inside);
          m.poly([V(xa, yR, zb), V(xb, yR, zb), pb], roofD, inside);
          m.poly([V(xa, yR, zf), pf, pb, V(xa, yR, zb)], roofD, inside);
          m.poly([V(xb, yR, zf), pf, pb, V(xb, yR, zb)], roofC, inside);
        } else {
          m.tri({ x: xa, y: yR, z: z + 0.1 }, { x: xb, y: yR, z: z + 0.1 }, { x: xc, y: yR + rise, z: z + 0.1 }, roofC);
          m.poly([V(xa, yR, zf), V(xc, yR + rise, zf), V(xc, yR + rise, zb), V(xa, yR, zb)], roofD, inside);
          m.poly([V(xb, yR, zf), V(xc, yR + rise, zf), V(xc, yR + rise, zb), V(xb, yR, zb)], roofC, inside);
          // a round attic window in the gable
          m.add(SHAPES.cyl24, xc, yR + rise * 0.38, z + 0.1, 0.85, 0.04, 0.85, '#FFFFFF', 0, Math.PI / 2);
          m.add(SHAPES.cyl24, xc, yR + rise * 0.38, z + 0.13, 0.65, 0.03, 0.65, '#BFE3F2', 0, Math.PI / 2);
        }
        // gutters along the front
        if (st.roof !== 'flat') m.box(xc, yR - 0.08, zf, xb - xa, 0.1, 0.12, '#FFFFFF');
        if (st.chimney && first) {
          const cx = xc + WW * 0.28 * st.chimneySide, cz = (zf + zb) / 2 - 0.4;
          m.box(cx, yR - 0.2, cz, 0.7, chimneyTop - yR + 0.9, 0.7, '#B5553C');
          m.box(cx, chimneyTop + 0.7, cz, 0.85, 0.15, 0.85, '#8C8C8C');
          for (let k = 1; k < 5; k++) m.box(cx, yR - 0.2 + k * 0.25 * (chimneyTop - yR + 0.9) / 1.25, cz + 0.36, 0.7, 0.03, 0.01, '#8E3E28');
        }
        first = false;
      }
      if (balcony && balDoor) {
        // the balcony upstairs: its floor, a glass door out to it, a railing and flowers hanging over the edge
        const { x0, z0, x1, z1 } = balcony.box, y = balcony.floor * FLOOR_H;
        m.box((x0 + x1) / 2, y - 0.2, (z0 + z1) / 2, x1 - x0, 0.22, z1 - z0, '#D8D2C6');
        m.box((x0 + x1) / 2, y - 0.26, z1, x1 - x0 + 0.06, 0.1, 0.08, '#FFFFFF');
        m.box(balDoor.x, y, z0 + 0.1, balDoor.w + 0.14, 2.2, 0.04, '#FFFFFF');
        m.box(balDoor.x, y + 0.05, z0 + 0.12, balDoor.w, 2.05, 0.03, '#BFE3F2');
        m.box(balDoor.x, y + 0.05, z0 + 0.14, 0.05, 2.05, 0.02, '#FFFFFF');
        for (const [ax, az, bx2, bz] of [[x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]] as const) {
          // (the ends are seen side on from the street: fewer posts there)
          const len = Math.hypot(bx2 - ax, bz - az), n = Math.max(2, Math.round(len / (az === bz ? 0.14 : 0.45)));
          for (let i = 0; i <= n; i++) m.box(ax + ((bx2 - ax) * i) / n, y, az + ((bz - az) * i) / n, 0.03, 1, 0.03, '#3A3A3A');
          m.box((ax + bx2) / 2, y + 0.97, (az + bz) / 2, Math.abs(bx2 - ax) + 0.08, 0.06, Math.abs(bz - az) + 0.08, '#FFFFFF');
        }
        const fx = (x0 + x1) / 2;
        m.box(fx, y + 0.75, z1 + 0.12, 1.2, 0.2, 0.2, '#8B5A2B');
        for (let i = 0; i < 6; i++) m.add(SHAPES.ball, fx - 0.5 + i * 0.2, y + 0.95, z1 + 0.12, 0.16, 0.14, 0.14, i % 2 ? st.flowers[i % st.flowers.length] : '#3E9A4E');
        for (const f of plan.furn.filter((q) => q.room === 'balcony' && q.kind !== 'flowerbox')) furnInto(m, f, y, r, o.roof, st, dec);
      }
      const z = doorZ;
      const balOverDoor = balcony && balcony.box.x0 < 1.5 && balcony.box.x1 > -1.5;
      if (st.porch && !balOverDoor) {
        // a little roof over the front door, on two white posts
        for (const sd of [-1, 1]) m.add(SHAPES.cyl12, sd * 1.15, 0, z + 1.35, 0.16, 2.5, 0.16, '#FFFFFF');
        const pz0 = z + 0.1, pz1 = z + 1.55, py = 2.5, pr = 0.65;
        m.box(0, py - 0.1, (pz0 + pz1) / 2, 2.7, 0.12, pz1 - pz0, '#FFFFFF');
        const pin = V(0, py, (pz0 + pz1) / 2 - 0.3);
        m.poly([V(-1.45, py, pz1), V(1.45, py, pz1), V(0, py + pr, pz1)], '#FFFFFF', V(0, py, pz0));
        m.poly([V(-1.5, py, pz1 + 0.05), V(0, py + pr, pz1 + 0.05), V(0, py + pr, pz0), V(-1.5, py, pz0)], roofD, pin);
        m.poly([V(1.5, py, pz1 + 0.05), V(0, py + pr, pz1 + 0.05), V(0, py + pr, pz0), V(1.5, py, pz0)], roofC, pin);
      }
      m.box(0, 0, z + 0.4, 2, 0.12, 0.8, '#C9C4BA'); // the doorstep
      m.box(0.95, 1.6, z + 0.12, 0.16, 0.2, 0.04, '#E0A02A'); // the bell
    }
    const geo = m.build();
    geos.push(geo);
    facade.add(new THREE.Mesh(geo, mat));
    scene.add(facade);
  }
  const doorPivot = new THREE.Group();
  {
    const m = new Merge();
    m.box(0.6, 0, 0, 1.18, 2.08, 0.07, st.door);
    for (const [y, hh] of [[0.25, 0.7], [1.1, 0.75]]) m.box(0.6, y, 0.04, 0.9, hh, 0.02, mix(st.door, '#000000', 0.15));
    m.add(SHAPES.ball, 1.05, 1.0, 0.07, 0.05, 0.05, 0.05, '#E0A02A');
    m.box(0.6, 1.5, 0.045, 0.3, 0.08, 0.01, '#E0A02A');
    const geo = m.build(); geos.push(geo);
    doorPivot.add(new THREE.Mesh(geo, mat));
    doorPivot.position.set(-0.6, 0, doorZ);
    scene.add(doorPivot);
  }

  /* shadows, you, other people */
  const shadowTex = softDot(64, 0.1); texs.push(shadowTex);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }); mats.push(shadowMat);
  const shadowGeo = new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2); geos.push(shadowGeo);
  let gear: readonly GearId[] = o.gear ?? [];
  const weather: WeatherId = o.weather ?? 'cloudy';
  const me = buildYou(o.look, mat, { gear, open: umbrellaUp(gear, o.start === 'outside', weather) });
  geos.push(...me.geos);
  const myShadow = new THREE.Mesh(shadowGeo, shadowMat); myShadow.position.y = 0.01;
  me.group.add(myShadow);
  scene.add(me.group);
  // your pets, trotting along behind you (and eating out of their bowl when you feed them)
  const pets = createPetPack(o.pets ?? [], mat);
  scene.add(pets.group);
  const others = createOthers(mat);
  scene.add(others.group);
  let myBubble: THREE.Sprite | null = null, mySaid = '';

  /* state */
  let outside = o.start === 'outside';
  let floor = o.start === 'outside' ? 0 : Math.min(plan.floors - 1, o.start.floor);
  let pos: P2 = outside ? { x: 0, z: FZ + 1.6 } : floorOf(plan, floor).nearestWalkable({ x: (o.start as { x: number }).x, z: (o.start as { z: number }).z });
  let yaw = Math.PI;
  let y = outside ? groundY : floor * FLOOR_H;
  let riding = false;
  let move = { x: 0, z: 0 };
  let path: P2[] = [];
  let goal: Furn | null | undefined;
  let walkT = 0;
  /** how long you've been walking into a wall */
  let stuck = 0;
  let doorOpen = 0, doorWant = 0;
  /** a scripted walk: through the front door, or up and down the stairs */
  let script: { pts: { x: number; y: number; z: number }[]; t: number; dur: number; done: () => void } | null = null;
  let pose: 'sit' | 'lie' | null = null, poseAt: Furn | null = null;
  /** seeing through your own eyes (inside), not from above; where you're looking (turning your head when sitting) */
  let eyes = false, camYaw = 0, headTurn = 0;
  /** sitting on one of the chairs at a table (not in an armchair) */
  let seat: { x: number; z: number; yaw: number } | null = null;
  const plate = new THREE.Group();
  plate.visible = false;
  scene.add(plate);
  let plateFood: { g: THREE.BufferGeometry; m: THREE.Material } | null = null;
  // the TV: a screen in front of the TV's own, drawn on a canvas, showing whatever channel is on
  const tvCv = document.createElement('canvas');
  tvCv.width = TV_W; tvCv.height = TV_H;
  const tvCtx = tvCv.getContext('2d');
  const tvTex = new THREE.CanvasTexture(tvCv); tvTex.colorSpace = THREE.SRGBColorSpace; texs.push(tvTex);
  const tvMat = new THREE.MeshBasicMaterial({ map: tvTex, toneMapped: false }); mats.push(tvMat);
  const tvGeo = new THREE.PlaneGeometry(1, 1); geos.push(tvGeo);
  const tvScreen = new THREE.Mesh(tvGeo, tvMat);
  tvScreen.visible = false;
  scene.add(tvScreen);
  let tvShow: (TvInfo & { ch: ChannelId }) | null = null, tvT = 0, tvDrawn = -1, tvFloor = 0;
  // the wardrobe's bottom drawer, pulled out: a dark gap where it was, the drawer, and what's still in it
  const drawerBox = new THREE.Group(), drawerSlide = new THREE.Group();
  drawerBox.add(drawerSlide); drawerBox.visible = false; scene.add(drawerBox);
  let drawerGeos: THREE.BufferGeometry[] = [], drawerK = 0, drawerWant = 0, drawerAt: Furn | null = null;
  const fillDrawer = () => {
    for (const c of [...drawerBox.children, ...drawerSlide.children]) if (c !== drawerSlide) c.removeFromParent();
    for (const g of drawerGeos) g.dispose();
    drawerGeos = [];
    const f = drawerAt;
    if (!f) return;
    const B = SHAPES.box, dw = f.w - 0.08, dd = Math.min(0.42, f.d - 0.1);
    const gap = new Merge();
    gap.add(B, 0, 0.06, f.d / 2 + 0.004, dw, 0.25, 0.02, '#2A1E14');
    const m = new Merge();
    // the front (with its handle), the sides, the back and the bottom: it slides out towards you
    m.add(B, 0, 0, 0, dw, 0.25, 0.025, '#C28B55');
    m.add(SHAPES.ball, 0, 0.11, 0.025, 0.06, 0.015, 0.015, '#E0A02A');
    for (const x of [-dw / 2 + 0.015, dw / 2 - 0.015]) m.add(B, x, 0.02, -dd / 2, 0.02, 0.17, dd, '#B07A45');
    m.add(B, 0, 0.02, -dd, dw, 0.17, 0.02, '#B07A45');
    m.add(B, 0, 0.02, -dd / 2, dw, 0.015, dd, '#9A6A3C');
    // what you haven't taken: the folded umbrella, the sunglasses, the woolly hat, the scarf
    const z = -dd / 2, step = dw / 4.4, at = (i: number) => -dw / 2 + step * (i + 0.7);
    if (!gear.includes('umbrella')) { m.add(SHAPES.cyl12, at(0), 0.075, -dd * 0.9, 0.07, dd * 0.8, 0.07, '#9B6BD3', 0, Math.PI / 2); }
    if (!gear.includes('sunglasses')) for (const x of [-0.045, 0.045]) m.add(SHAPES.cyl16, at(1) + x, 0.04, z, 0.075, 0.015, 0.065, '#1F2233');
    if (!gear.includes('hat')) { m.add(SHAPES.ball, at(2), 0.06, z, 0.075, 0.05, 0.075, '#3B6FB6'); m.add(SHAPES.ball, at(2), 0.12, z, 0.025, 0.025, 0.025, '#F2F0EA'); }
    if (!gear.includes('scarf')) { m.add(B, at(3), 0.03, z, 0.14, 0.05, dd * 0.7, '#D6453A'); m.add(B, at(3), 0.035, z + dd * 0.25, 0.145, 0.05, 0.03, '#F2F0EA'); }
    const gg = gap.build(), mg = m.build();
    drawerGeos = [gg, mg];
    drawerBox.add(new THREE.Mesh(gg, mat));
    drawerSlide.add(new THREE.Mesh(mg, mat));
    drawerBox.position.set(f.x, f.floor * FLOOR_H + f.y, f.z);
    drawerBox.rotation.set(0, f.yaw, 0);
  };
  // cooking: the pans, the bowl, the oven door…, and where you're doing this step
  const kit = createCookKit(mat);
  scene.add(kit.group);
  me.arms[1].add(kit.hand);
  let cookStep: StepKind | null = null, cookWait = false, cookAt: Furn | null = null, cookT = 0, cookSide = 1;
  /** seeing through your eyes now (not outside, and not while cooking: then you see yourself at it) */
  const eyesOn = () => eyes && !outside && !cookStep && !drawerWant;
  let last = '';
  /** walking to something on the other floor: up (or down) the stairs first, then on to this */
  let pending: SpotId | null = null;

  const showFloors = () => {
    // through your eyes the floor above is your ceiling (and you see up the stairs)
    floorGroups.forEach((g, i) => { g.visible = i <= floor || (script !== null && i === floor + 1) || (eyesOn() && i === floor + 1); });
    facade.visible = outside;
    const inEyes = eyesOn();
    cutWalls.forEach((m) => { m.visible = !inEyes; });
    tallWalls.forEach((m) => { m.visible = inEyes; });
    roomLabels.forEach((l) => { l.visible = !inEyes && !tvShow && !cookStep; });
  };
  showFloors();

  const walkTo = (p: P2, f?: Furn | null) => {
    if (outside || script) return false;
    const ps = floorOf(plan, floor).pathTo(pos, p);
    if (!ps.length) return false;
    path = ps; goal = f === undefined ? undefined : f;
    if (pose) setPose(null);
    return true;
  };

  const runScript = (pts: { x: number; y: number; z: number }[], speed: number, done: () => void) => {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    script = { pts, t: 0, dur: Math.max(0.3, len / speed), done };
    path = []; goal = undefined;
    showFloors();
  };

  const setPose = (p: 'sit' | 'lie' | null) => {
    if (p && !poseAt) return;
    pose = p;
    headTurn = 0;
    me.group.rotation.set(0, yaw, 0);
    if (!p) {
      if (seat) { pos = floorOf(plan, floor).nearestWalkable({ x: seat.x - Math.sin(seat.yaw) * 0.4, z: seat.z - Math.cos(seat.yaw) * 0.4 }); yaw = seat.yaw + Math.PI; seat = null; poseAt = null; plate.visible = false; return; }
      if (poseAt) { pos = standAt(plan, poseAt); poseAt = null; }
      return;
    }
  };

  /* camera */
  const cam = { x: pos.x, y, z: pos.z };
  let aspect = 1;
  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.fov = eyesOn() ? (aspect < 0.8 ? 80 : 68) : aspect < 0.8 ? 58 : 46;
    camera.near = eyesOn() ? 0.08 : 0.2;
    camera.updateProjectionMatrix();
  };
  resize();

  const shot = new THREE.Vector3();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), box3 = new THREE.Box3(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  let raf = 0, lastT = performance.now(), t = 0, dead = false;
  const frame = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    t += dt;

    let vx = 0, vz = 0;
    if (script) {
      script.t += dt;
      const k = Math.max(0, Math.min(1, script.t / script.dur));
      // along the polyline by length
      const P = script.pts;
      let total = 0;
      const seg: number[] = [];
      for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z); seg.push(l); total += l; }
      let want = k * total, i = 0;
      while (i < seg.length - 1 && want > seg[i]) { want -= seg[i]; i++; }
      const u = seg[i] ? want / seg[i] : 1;
      const a = P[i], b = P[i + 1] ?? P[i];
      const nx = a.x + (b.x - a.x) * u, nz = a.z + (b.z - a.z) * u;
      if (Math.hypot(nx - pos.x, nz - pos.z) > 1e-4) yaw = Math.atan2(nx - pos.x, nz - pos.z);
      pos = { x: nx, z: nz }; y = a.y + (b.y - a.y) * u;
      walkT += dt * 9;
      if (k >= 1) { const done = script.done; script = null; done(); showFloors(); }
    } else if (!outside && !pose) {
      if (move.x || move.z) {
        path = []; goal = undefined; pending = null;
        if (eyes) {
          // through your eyes: left and right turn you, up and down walk you forwards and back
          yaw -= move.x * 2.2 * dt;
          const fwd = -move.z;
          vx = Math.sin(yaw) * fwd * SPEED * 0.8; vz = Math.cos(yaw) * fwd * SPEED * 0.8;
        } else { vx = move.x * SPEED; vz = move.z * SPEED; }
      }
      else if (path.length) {
        const p = path[0], dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz);
        // there, or as close as the walls let you get (a spot right up against a wall)
        if (d < 0.06 || (stuck > 0.3 && d < 0.7)) {
          path.shift(); stuck = 0;
          if (!path.length) {
            if (goal) { const n = { x: goal.x - pos.x, z: goal.z - pos.z }; if (goal.kind !== 'frontdoor') yaw = Math.atan2(n.x, n.z); }
            const g = goal;
            goal = undefined;
            if (g && g.kind === 'stairs' && pending) api.climb();
            else if (g !== undefined) o.onArrive(g);
          }
        } else { const s = Math.min(SPEED, d / dt); vx = (dx / d) * s; vz = (dz / d) * s; }
      }
    } else if (pose && (move.x || move.z)) setPose(null);
    const moving = Math.hypot(vx, vz) > 0.05;
    // cooking: face the worktop (the stove, the fridge) you're at
    const atStation = !!cookStep && !!cookAt && !moving && !script && !path.length && !pose;
    if (atStation) { const want = Math.atan2(cookAt!.x - pos.x, cookAt!.z - pos.z); yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * (o.reduced ? 1 : Math.min(1, dt * 8)); }
    if (moving) {
      const was = pos;
      pos = floorOf(plan, floor).collide({ x: pos.x + vx * dt, z: pos.z + vz * dt });
      // walking into a wall: hardly getting anywhere
      stuck = Math.hypot(pos.x - was.x, pos.z - was.z) < Math.hypot(vx, vz) * dt * 0.3 ? stuck + dt : 0;
      const wantYaw = Math.atan2(vx, vz);
      if (!(eyes && (move.x || move.z))) yaw += Math.atan2(Math.sin(wantYaw - yaw), Math.cos(wantYaw - yaw)) * Math.min(1, dt * 12);
      walkT += dt * 9;
    } else if (!script) walkT = 0;

    // you (sitting, lying down, or on your feet)
    if (pose === 'sit' && seat) {
      // on a chair at the table, facing it
      me.group.position.set(seat.x - Math.sin(seat.yaw) * 0.04, floor * FLOOR_H + 0.07, seat.z - Math.cos(seat.yaw) * 0.04);
      me.group.rotation.set(0, seat.yaw, 0, 'YXZ');
      for (const l of me.legs) l.rotation.x = -1.45;
      for (const a of me.arms) a.rotation.x = -1.1;
    } else if (pose && poseAt) {
      const fy = poseAt.yaw;
      me.group.position.set(poseAt.x + Math.sin(fy) * (pose === 'sit' ? 0.05 : 0), floor * FLOOR_H + (pose === 'sit' ? 0.02 : 0.58), poseAt.z + Math.cos(fy) * (pose === 'sit' ? 0.05 : 0));
      me.group.rotation.set(pose === 'lie' ? -Math.PI / 2 : 0, fy + (pose === 'lie' ? Math.PI : 0), 0, 'YXZ');
      if (pose === 'lie') me.group.position.y = floor * FLOOR_H + 0.62;
      for (const l of me.legs) l.rotation.x = pose === 'sit' ? -1.4 : 0;
      for (const a of me.arms) a.rotation.x = pose === 'sit' ? -0.9 : 0;
    } else if (atStation) {
      // cooking: right up at the worktop, doing this step (chopping, stirring, crouching at the oven…)
      cookT += dt;
      const r = kit.update(cookT, me, o.reduced), c = r.crouch;
      me.group.position.set(pos.x + Math.sin(yaw) * 0.2, y - 0.4 * c, pos.z + Math.cos(yaw) * 0.2);
      me.group.rotation.set(r.lean + 0.25 * c, yaw, 0, 'YXZ');
      if (c) { me.legs[0].rotation.x = -1.5 * c; me.legs[1].rotation.x = -0.9 * c; }
    } else if (pets.feeding > 0 && !moving && !script) {
      // feeding a pet: crouch down and put the bowl on the floor, then stay down to watch it eat
      const left = pets.feeding, done = FEED_SECONDS - left;
      const k = Math.min(1, done / 0.45, left / 0.5);
      const ease = k * k * (3 - 2 * k);
      me.group.position.set(pos.x, y - 0.4 * ease, pos.z);
      me.group.rotation.set(0.3 * ease, yaw, 0, 'YXZ');
      me.legs[0].rotation.x = -1.5 * ease; me.legs[1].rotation.x = -0.9 * ease;
      me.arms[0].rotation.x = -0.6 * ease;
      // the hand goes down with the bowl, then rests on your knee while you watch
      me.arms[1].rotation.x = -(done < 1.1 ? 1.1 : 0.5) * ease;
    } else {
      me.group.position.set(pos.x, y, pos.z);
      me.group.rotation.set(0, yaw, 0);
      const swing = o.reduced ? 0 : Math.sin(walkT) * 0.55;
      me.legs[0].rotation.x = swing; me.legs[1].rotation.x = -swing;
      me.arms[0].rotation.x = -swing * 0.8; me.arms[1].rotation.x = swing * 0.8;
      me.arms[0].rotation.z = me.arms[1].rotation.z = 0;
    }

    // the TV, if it's on: a new picture now and then
    tvScreen.visible = !!tvShow && tvFloor <= floor && !outside;
    drawerK += (drawerWant - drawerK) * (o.reduced ? 1 : Math.min(1, dt * 7));
    drawerBox.visible = !!drawerAt && drawerK > 0.01 && !outside;
    if (drawerAt) drawerSlide.position.set(0, 0.06, drawerAt.d / 2 + 0.03 + 0.34 * drawerK);
    if (tvShow && tvCtx) {
      tvT += dt;
      const fr = o.reduced ? 0 : Math.floor(tvT * 15);
      if (fr !== tvDrawn) { tvDrawn = fr; drawTv(tvCtx, tvShow.ch, o.reduced ? 0 : tvT, tvShow); tvTex.needsUpdate = true; }
    }
    if (!script) y = outside ? groundY : floor * FLOOR_H;

    // the pets: a little way behind you (each a bit further back), hopping along when they move
    pets.step(dt, { x: pos.x, z: pos.z, yaw }, y, { reduced: o.reduced, speed: SPEED, hidden: outside && !script, snap: !!script, collide: (q) => floorOf(plan, floor).collide(q) });

    // the front of the house goes once you're through the door (the block of flats, once you're in the lobby)
    facade.visible = outside && !(script && pos.z < (flat ? FZ : doorZ) - 0.2);
    // the front door swings
    doorOpen += (doorWant - doorOpen) * Math.min(1, dt * (o.reduced ? 30 : 5));
    doorPivot.rotation.y = doorOpen * 1.45;
    doorPivot.visible = flat ? outside : facade.visible;
    if (flat) {
      // the lift: its doors slide, and it carries you up; below your floor, the floors above are out of the way
      liftOpen += (liftWant - liftOpen) * Math.min(1, dt * (o.reduced ? 30 : 4));
      carDoors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * (0.43 + 0.4 * liftOpen); });
      if (riding) car.position.y = y;
      const low = y < -0.4;
      floorGroups[0].visible = !low;
      corridor.visible = !low;
      for (const pm of passing) pm.visible = pm.userData.y <= y + 0.3;
      const at = riding ? Math.round((y - groundY) / FLOOR_H) : null;
      if (at !== liftShown) { liftShown = at; o.onLift?.(at); }
    }

    // friends here, and you for them
    if (o.link) {
      if (!outside) o.link.report(floor, { x: pos.x, z: pos.z, yaw, moving: moving || !!script });
      const said = o.link.said();
      others.update(outside ? [] : o.link.people(floor), said, dt, o.reduced);
      others.group.position.y = floor * FLOOR_H;
      const text = said.get('me') ?? '';
      if (text !== mySaid) {
        if (myBubble) { me.group.remove(myBubble); (myBubble.material as THREE.SpriteMaterial).map?.dispose(); myBubble.material.dispose(); myBubble = null; }
        if (text) { myBubble = bubble(text); myBubble.position.y = 2.45; me.group.add(myBubble); }
        mySaid = text;
      }
    }

    // the camera
    const k = o.reduced ? 1 : Math.min(1, dt * 5);
    cam.x += (pos.x - cam.x) * k; cam.z += (pos.z - cam.z) * k; cam.y += (y - cam.y) * k;
    me.group.visible = !(eyesOn() && !facade.visible);
    if (drawerWant && drawerAt && !script && !outside) {
      // at the drawer: from in front of the wardrobe and a little to the side, so you see yourself and what's in it
      const f = drawerAt, fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
      const sideOk = (sg: number) => { const q = floorOf(plan, floor).collide({ x: f.x + fx * 1.6 + fz * sg * 1.6, z: f.z + fz * 1.6 - fx * sg * 1.6 }); return Math.hypot(q.x - f.x, q.z - f.z); };
      const sg = sideOk(1) >= sideOk(-1) ? 1 : -1;
      shot.set(f.x + fx * 2.1 + fz * sg * 2.1, y + 2.6, f.z + fz * 2.1 - fx * sg * 2.1);
      camera.position.lerp(shot, k);
      camera.lookAt(f.x + fx * 0.55 + fz * sg * 0.2, y + 0.7, f.z + fz * 0.55 - fx * sg * 0.2);
    } else if (cookStep && !script && !outside) {
      // cooking: from the side, a little behind you, so you see yourself at it (in either view)
      const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = fz * cookSide, sz = -fx * cookSide;
      shot.set(pos.x - fx * 0.7 + sx * 2.5, y + 2.6, pos.z - fz * 0.7 + sz * 2.5);
      camera.position.lerp(shot, k);
      camera.lookAt(pos.x + fx * 0.45, y + 0.85, pos.z + fz * 0.45);
    } else if (tvShow && pose === 'sit' && poseAt?.kind === 'sofa' && !eyes) {
      // watching TV, seen from above: over the back of the sofa, at the screen
      const f = poseAt, fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
      shot.set(f.x - fx * 1.5 + fz * 1.1, floor * FLOOR_H + 2.7, f.z - fz * 1.5 - fx * 1.1);
      camera.position.lerp(shot, k);
      camera.lookAt(tvScreen.position.x, tvScreen.position.y - 0.25, tvScreen.position.z);
    } else if (eyesOn() && !facade.visible) {
      // through your eyes: where your head is, looking where you face (sitting: at the table; lying: up at the ceiling)
      let ex = pos.x, ez = pos.z, ey = y + 1.55, look = yaw, down = 0.28;
      if (pose === 'sit' && seat) { ex = seat.x - Math.sin(seat.yaw) * 0.22; ez = seat.z - Math.cos(seat.yaw) * 0.22; ey = floor * FLOOR_H + 1.25; look = seat.yaw; down = 0.6; }
      else if (pose && poseAt) {
        ex = poseAt.x + Math.sin(poseAt.yaw) * (pose === 'lie' ? -0.6 : 0.05); ez = poseAt.z + Math.cos(poseAt.yaw) * (pose === 'lie' ? -0.6 : 0.05);
        ey = floor * FLOOR_H + (pose === 'lie' ? 0.95 : 1.15); look = poseAt.yaw; down = pose === 'lie' ? -1.4 : poseAt.kind === 'sofa' ? (aspect < 0.8 ? 0.55 : 0.12) : 0.35;
      }
      if (pose) look += headTurn;
      // watching TV on a wide screen: the TV a little left of the middle, clear of the remote on the right
      if (pose === 'sit' && poseAt?.kind === 'sofa' && tvShow && aspect > 1.1) look -= 0.14;
      camYaw += Math.atan2(Math.sin(look - camYaw), Math.cos(look - camYaw)) * (o.reduced ? 1 : Math.min(1, dt * 10));
      camera.position.set(ex, ey, ez);
      camera.lookAt(ex + Math.sin(camYaw) * 2, ey - down, ez + Math.cos(camYaw) * 2);
    } else if (facade.visible) {
      const floors = flat ? flat.storeys : plan.floors, lookX = flat ? 0 : (B.x0 + B.x1) / 4;
      const far = (aspect < 0.8 ? 15 : 10) + floors * 2 + (flat ? W + 14 : W) * 0.25;
      camera.position.set(cam.x * 0.3 + 1.2 + lookX, groundY + 1.6 + floors * 1.2, FZ + far);
      camera.lookAt(lookX, groundY + 1.2 + floors * 1.1, FZ);
    } else {
      const up = aspect < 0.8 ? 8.6 : 6.9, back = aspect < 0.8 ? 6.0 : 5.6;
      camera.position.set(cam.x + 0.8, cam.y + up, cam.z + back);
      camera.lookAt(cam.x + 0.1, cam.y + 0.5, cam.z - (aspect < 0.8 ? 2 : 1.3));
    }

    // what's here
    const spot = outside || moving || script || path.length ? null : spotAt(plan, floor, pos);
    const room = outside ? undefined : roomAt(plan, floor, pos);
    const walking = moving || path.length > 0;
    const sig = `${floor}|${outside}|${spot?.id ?? ''}|${room?.id ?? ''}|${walking}|${!!script}`;
    if (sig !== last) { last = sig; o.onNear({ floor, outside, spot, room, walking, busy: !!script }); }

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);
  const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else if (!dead) { lastT = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', onVis);

  const furnAt = (cx: number, cy: number) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let best: Furn | null = null, bd = Infinity;
    const at = new THREE.Vector3();
    for (const f of plan.furn) {
      if (f.floor !== floor || !f.spot) continue;
      const b = footprint(f), y0 = floor * FLOOR_H + f.y;
      box3.min.set(b.x0 - 0.05, y0, b.z0 - 0.05); box3.max.set(b.x1 + 0.05, y0 + Math.max(0.3, f.h), b.z1 + 0.05);
      if (ray.ray.intersectBox(box3, at)) { const d = at.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = f; } }
    }
    plane.constant = -floor * FLOOR_H;
    const floorHit = ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
    return { furn: best, floor: floorHit };
  };

  /**
   * Where you stop coming in through the front door: the hall, or a free spot beside whoever is already standing
   * there (a friend visiting, or the friend you're visiting), so you don't end up inside each other.
   */
  const arrivalSpot = (hall: { x: number; z: number }): { x: number; z: number } => {
    const others = o.link ? o.link.people(0) : [];
    const clear = (p: { x: number; z: number }) => others.every((w) => Math.hypot(w.x - p.x, w.z - p.z) > SPACE);
    if (clear(hall)) return hall;
    const fl = floorOf(plan, 0);
    for (const r of [1.0, 1.6, 2.2]) {
      for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI, (3 * Math.PI) / 4, (-3 * Math.PI) / 4, Math.PI / 4, -Math.PI / 4]) {
        const want = { x: hall.x + Math.sin(a) * r, z: hall.z + Math.cos(a) * r };
        const p = fl.nearestWalkable(want);
        // pushed somewhere else (a wall in the way): not this one
        if (Math.hypot(p.x - want.x, p.z - want.z) > 0.25) continue;
        if (clear(p)) return p;
      }
    }
    return hall;
  };

  const api: HouseScene = {
    setMove(x, z) { const l = Math.hypot(x, z); move = l > 1 ? { x: x / l, z: z / l } : { x, z }; },
    tap(cx, cy) {
      if (script) return;
      if (outside) { api.goIn(); return; }
      pending = null;
      const { furn, floor: p } = furnAt(cx, cy);
      if (furn) { walkTo(standAt(plan, furn), furn); return; }
      if (p) walkTo(floorOf(plan, floor).nearestWalkable(p));
    },
    walkToSpot(spot) {
      if (outside) return false;
      const all = plan.furn.filter((f) => f.spot === spot);
      const here = all.filter((f) => f.floor === floor);
      pending = null;
      if (!here.length && all.length && plan.stairs) {
        // it's on the other floor: walk to the stairs, up (or down) them, and on from there
        const st = plan.furn.find((f) => f.kind === 'stairs' && f.floor === floor);
        if (!st) return false;
        const d = standAt(plan, st);
        if (Math.hypot(d.x - pos.x, d.z - pos.z) < 0.2) { pending = spot; api.climb(); return true; }
        if (!walkTo(d, st)) return false;
        pending = spot;
        return true;
      }
      let best: Furn | null = null, bd = Infinity;
      for (const f of here) { const s = standAt(plan, f), d = Math.hypot(s.x - pos.x, s.z - pos.z); if (d < bd) { bd = d; best = f; } }
      return !!best && walkTo(standAt(plan, best), best);
    },
    goIn() {
      if (!outside || script) return;
      const inside = plan.inside;
      const inDoor = (from: { x: number; y: number; z: number }[]) => {
        doorWant = 1;
        const hall = { x: inside.x, z: inside.z - 0.4 }, at = arrivalSpot(hall);
        const last = at === hall ? [] : [{ x: at.x, y: 0, z: at.z }];
        runScript([...from, { x: 0, y: 0, z: doorZ + 0.6 }, { x: 0, y: 0, z: doorZ - 0.4 }, { x: hall.x, y: 0, z: hall.z }, ...last], 1.6, () => {
          outside = false; yaw = Math.PI; doorWant = 0;
          me.dress(gear, false);
          pos = floorOf(plan, 0).nearestWalkable(at);
        });
        // the door opens first, then in you go
        script!.t = o.reduced ? 0 : -0.5;
      };
      if (!flat) { inDoor([{ x: pos.x, y: 0, z: pos.z }]); return; }
      const g = groundY, door = { x: 0, y: g, z: FZ + 0.6 }, lobby = { x: 0, y: g, z: B.z1 + 1.2 };
      if (!flat.level) { inDoor([{ x: pos.x, y: g, z: pos.z }, door, lobby]); return; }
      // in at the bottom of the block, across the lobby to the lift, up in the lift, and along the corridor to your door
      liftWant = 1;
      runScript([{ x: pos.x, y: g, z: pos.z }, door, lobby, { x: LX, y: g, z: B.z1 + 1.2 }, { x: LX, y: g, z: B.z1 }, { x: LX, y: g, z: LZ }], 1.6, () => {
        yaw = 0; liftWant = 0; riding = true;
        runScript([{ x: LX, y: g, z: LZ + 0.01 }, { x: LX, y: 0, z: LZ + 0.01 }], Math.max(1.4, -g / 6), () => {
          riding = false; car.position.y = 0; liftWant = 1;
          runScript([{ x: LX, y: 0, z: LZ }, { x: LX, y: 0, z: B.z1 + 1.2 }], 1.6, () => {
            inDoor([{ x: LX, y: 0, z: B.z1 + 1.2 }, { x: 0, y: 0, z: B.z1 + 1.2 }]);
          });
          script!.t = o.reduced ? 0 : -0.7;
        });
        // the doors close, then up you go
        script!.t = o.reduced ? 0 : -0.9;
      });
    },
    climb() {
      const st = plan.stairs;
      if (!st || script) return;
      const cx = (st.box.x0 + st.box.x1) / 2;
      if (pose) setPose(null);
      const then = () => { const p = pending; pending = null; if (p) setTimeout(() => { if (!dead) api.walkToSpot(p); }, 0); };
      if (st.round) {
        // round and round, up (or down) the round staircase
        const { x: rx, z: rz, r: rr, from, turn } = st.round, N = 18;
        const helix = Array.from({ length: N + 1 }, (_, k) => ({ x: rx + Math.sin(from + (turn * k) / N) * rr * 0.62, y: (FLOOR_H * k) / N, z: rz + Math.cos(from + (turn * k) / N) * rr * 0.62 }));
        if (floor === 0) runScript([{ x: pos.x, y: 0, z: pos.z }, ...helix, { x: st.top.x, y: FLOOR_H, z: st.top.z }], 1.6, () => { floor = 1; pos = st.top; then(); });
        else { floor = 1; runScript([{ x: pos.x, y: FLOOR_H, z: pos.z }, ...helix.reverse(), { x: st.bottom.x, y: 0, z: st.bottom.z }], 1.6, () => { floor = 0; pos = st.bottom; yaw = 0; then(); }); }
        return;
      }
      if (floor === 0) {
        runScript([{ x: pos.x, y: 0, z: pos.z }, { x: cx, y: 0, z: st.box.z1 + 0.1 }, { x: cx, y: FLOOR_H, z: st.box.z0 - 0.05 }, { x: st.top.x, y: FLOOR_H, z: st.top.z }], 1.8, () => { floor = 1; pos = st.top; yaw = Math.PI; then(); });
      } else {
        floor = 1;
        runScript([{ x: pos.x, y: FLOOR_H, z: pos.z }, { x: cx, y: FLOOR_H, z: st.box.z0 - 0.05 }, { x: cx, y: 0, z: st.box.z1 + 0.1 }, { x: st.bottom.x, y: 0, z: st.bottom.z }], 1.8, () => { floor = 0; pos = st.bottom; yaw = 0; then(); });
      }
    },
    pose(p) {
      if (p) {
        const f = spotAt(plan, floor, pos);
        if (!f) return;
        poseAt = f;
        // at a table: sit on the nearest chair
        if (f.kind === 'table') {
          const seats = tableSeats(plan, f);
          seat = seats.sort((u, v) => Math.hypot(u.x - pos.x, u.z - pos.z) - Math.hypot(v.x - pos.x, v.z - pos.z))[0] ?? null;
          if (seat) { pos = { x: seat.x, z: seat.z }; yaw = seat.yaw; }
        }
      }
      setPose(p);
    },
    view(v) {
      eyes = v === 'eyes'; camYaw = yaw; headTurn = 0;
      showFloors(); resize();
    },
    turn(by) {
      if (pose) headTurn = Math.max(-1.3, Math.min(1.3, headTurn + by));
      else if (!script) yaw += by;
    },
    meal(food, left = 1) {
      plate.clear();
      if (plateFood) { plateFood.g.dispose(); plateFood.m.dispose(); plateFood = null; }
      if (!food || !seat || !poseAt) { plate.visible = false; return; }
      // a plate on the table in front of your chair, with a mound of food that gets smaller bite by bite
      const t = poseAt, reach = Math.min(0.3, (Math.abs(Math.cos(seat.yaw - t.yaw)) > 0.5 ? t.d : t.w) / 2 - 0.12);
      plate.position.set(seat.x + Math.sin(seat.yaw) * (0.22 + reach), floor * FLOOR_H + t.h + 0.01, seat.z + Math.cos(seat.yaw) * (0.22 + reach));
      const pg = new THREE.CylinderGeometry(0.16, 0.13, 0.02, 24), pm = new THREE.MeshLambertMaterial({ color: '#FFFFFF' });
      geos.push(pg); mats.push(pm);
      plate.add(new THREE.Mesh(pg, pm));
      if (left > 0) {
        let h = 0;
        for (let i = 0; i < food.length; i++) h = (h * 31 + food.charCodeAt(i)) >>> 0;
        const g = new THREE.SphereGeometry(0.11, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), m = new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL((h % 360) / 360, 0.55, 0.6) });
        plateFood = { g, m };
        const mesh = new THREE.Mesh(g, m), k = 0.45 + left * 0.55;
        mesh.scale.set(k, k * 0.8, k);
        mesh.position.y = 0.01;
        plate.add(mesh);
      }
      plate.visible = true;
    },
    tv(show) {
      const was = !!tvShow;
      tvShow = show; tvDrawn = -1;
      if (was !== !!show) showFloors();
      if (!show) { tvScreen.visible = false; tvT = 0; return; }
      // the TV in the room you're sitting in, or the living-room one (on from the remote, wherever you are)
      const tvs = plan.furn.filter((f) => f.kind === 'tv');
      const f = tvs.find((v) => v.room === poseAt?.room && v.floor === floor) ?? tvs.find((v) => v.spot === 'tv') ?? tvs[0];
      if (!f) { tvShow = null; return; }
      // its screen, on whichever TV you have (the giant one, the old wooden one, or the flat one it came with)
      const [lx, ly, lz, sw, sh] = dec.tv === 'tv-big' ? [0, 0.875, 0.006, f.w * 1.08, 0.75] : dec.tv === 'tv-retro' ? [0.05, 0.8, 0.208, 0.56, 0.44] : [0, 0.81, 0.025, f.w * 0.82, 0.52];
      const c = Math.cos(f.yaw), sn = Math.sin(f.yaw);
      tvScreen.position.set(f.x + lx * c + lz * sn, f.floor * FLOOR_H + f.y + ly, f.z - lx * sn + lz * c);
      tvFloor = f.floor;
      tvScreen.rotation.set(0, f.yaw, 0);
      tvScreen.scale.set(sw, sh, 1);
      tvScreen.visible = true;
    },
    wear(g) {
      gear = [...g];
      me.dress(gear, umbrellaUp(gear, outside, weather));
      if (cookStep) me.hideUmbrella(true);
      if (drawerWant) fillDrawer();
    },
    drawer(open) {
      if (!open) { if (drawerWant) { drawerWant = 0; showFloors(); } return; }
      const here = plan.furn.filter((f) => f.spot === 'drawer' && f.floor === floor);
      drawerAt = here.sort((u, v) => Math.hypot(u.x - pos.x, u.z - pos.z) - Math.hypot(v.x - pos.x, v.z - pos.z))[0] ?? null;
      drawerWant = drawerAt ? 1 : 0;
      fillDrawer();
      showFloors();
    },
    cook(step, wait = false) {
      if (!step) {
        if (!cookStep) return;
        cookStep = null; cookAt = null; cookWait = false;
        kit.set(null, null, 0, false);
        me.hideUmbrella(false);
        for (const a of me.arms) a.rotation.set(0, 0, 0);
        showFloors(); resize();
        return;
      }
      if (outside) return;
      if (pose) setPose(null);
      const was = cookStep;
      cookStep = step; cookWait = wait;
      me.hideUmbrella(true);
      // the right place in the kitchen for this step: the worktop by the stove, the stove, or the fridge
      const kitchen = plan.furn.filter((f) => f.floor === floor && plan.rooms.find((r) => r.id === f.room)?.kind === 'kitchen');
      const stove = kitchen.find((f) => f.kind === 'stove');
      const from = stove ?? { x: pos.x, z: pos.z };
      const want = stationFor(step);
      const st = kitchen.filter((f) => f.kind === want).sort((u, v) => Math.hypot(u.x - from.x, u.z - from.z) - Math.hypot(v.x - from.x, v.z - from.z))[0] ?? stove ?? null;
      if (st !== cookAt) {
        cookAt = st;
        if (st) {
          const p = standAt(plan, st);
          if (Math.hypot(p.x - pos.x, p.z - pos.z) > 0.12) walkTo(p, st);
          // see it from whichever side has more room
          const fy = st.yaw + Math.PI, sx = Math.cos(fy), sz = -Math.sin(fy);
          const room = (sg: number) => { const q = floorOf(plan, floor).collide({ x: p.x + sx * sg * 1.4, z: p.z + sz * sg * 1.4 }); return Math.hypot(q.x - p.x, q.z - p.z); };
          cookSide = room(1) >= room(-1) ? 1 : -1;
        }
      }
      kit.set(step, cookAt, floor * FLOOR_H, cookWait);
      if (!was) { cookT = 0; showFloors(); resize(); }
    },
    where: () => ({ floor, x: pos.x, z: pos.z, outside }),
    feedPet(i) {
      if (outside || script || pets.feeding > 0) return false;
      if (pose) setPose(null);
      path = []; goal = undefined; pending = null;
      // put the bowl down where there's room in front of you; from above, turn towards the camera first so you
      // can watch (behind you, your back would hide the bowl and the pet)
      const tries = eyes ? [yaw, yaw + Math.PI / 2, yaw - Math.PI / 2, yaw + Math.PI] : [0, Math.PI / 2, -Math.PI / 2, Math.PI];
      const room = (a: number) => { const q = floorOf(plan, floor).collide({ x: pos.x + Math.sin(a) * 1.0, z: pos.z + Math.cos(a) * 1.0 }); return Math.hypot(q.x - pos.x, q.z - pos.z); };
      yaw = tries.find((a) => room(a) > 0.9) ?? tries.reduce((b, a) => (room(a) > room(b) ? a : b));
      return pets.feed(i, { x: pos.x, z: pos.z, yaw });
    },
    resize,
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      others.dispose();
      pets.dispose();
      kit.dispose();
      me.dispose();
      for (const g of drawerGeos) g.dispose();
      if (myBubble) { (myBubble.material as THREE.SpriteMaterial).map?.dispose(); myBubble.material.dispose(); }
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
      renderer.dispose();
    },
  };
  return api;
}

