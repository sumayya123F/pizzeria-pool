// Traffic lights at the town's busy junctions: the big crossroads, the ends of the slip roads off the Coast Road
// and along the High Street. Each junction lets one way through at a time (two phases: one road, then the
// other), with an amber and a moment of all-red in between. The lights run on the real clock, so everyone driving
// in town together sees the same colours.

import { LANE, TOWN, pointAt, type Pt, type Town } from './drive';

export type Light = 'green' | 'amber' | 'red';

/** One way into a junction. */
export interface Approach {
  edge: number;
  /** Which of the junction's two phases lets it go. */
  phase: 0 | 1;
  /** The stop line's middle, on the road's centre line. */
  x: number; y: number;
  /** The way you drive in (a unit vector). */
  ux: number; uy: number;
  /** Half the road's width. */
  hw: number;
  /** The middle of the lane coming in, at the stop line. */
  lane: Pt;
  /** The pole on the kerb to your right, and the way its lights face (towards you). */
  pole: Pt;
  face: number;
}
export interface Signal { node: number; x: number; y: number; /** seconds: so the junctions don't all change together */ offset: number; approaches: Approach[] }

export const GREEN = 9;
export const AMBER = 2.5;
export const ALL_RED = 1.5;
export const CYCLE = 2 * (GREEN + AMBER + ALL_RED);

/** The shared clock the lights run on (seconds). */
export const lightClock = (now = Date.now()) => now / 1000;

/** The colour one phase of a junction shows at time t. */
export function lightAt(sig: Signal, phase: 0 | 1, t: number): Light {
  const half = CYCLE / 2;
  const k = ((t + sig.offset + (phase ? half : 0)) % CYCLE + CYCLE) % CYCLE;
  return k < GREEN ? 'green' : k < GREEN + AMBER ? 'amber' : 'red';
}

/** Seconds until this phase changes colour (for the little countdown in a browser check, and tests). */
export function lightLeft(sig: Signal, phase: 0 | 1, t: number): number {
  const k = ((t + sig.offset + (phase ? CYCLE / 2 : 0)) % CYCLE + CYCLE) % CYCLE;
  return k < GREEN ? GREEN - k : k < GREEN + AMBER ? GREEN + AMBER - k : CYCLE - k;
}

/** Junctions that get lights: crossroads, the slip-road ends and the High Street. Never roundabouts or the highway. */
function busy(town: Town, v: number): boolean {
  const n = town.nodes[v];
  if (n.ring !== undefined || n.adj.length < 3) return false;
  const es = n.adj.map((a) => town.edges[a.edge]);
  if (es.some((e) => e.kind === 'highway' || e.kind === 'ring' || e.oneway)) return false;
  return n.adj.length >= 4 || es.some((e) => e.kind === 'ramp' || e.name === 'High Street');
}

const CACHE = new WeakMap<Town, Signal[]>();

export function signalsOf(town: Town = TOWN): Signal[] {
  let out = CACHE.get(town);
  if (out) return out;
  out = [];
  for (const n of town.nodes) {
    if (!busy(town, n.id)) continue;
    const es = n.adj.map((a) => town.edges[a.edge]);
    // the stop lines sit back from the middle, clear of the crossing roads
    const back = Math.min(Math.max(...es.map((e) => e.hw)) + 10, 0.4 * Math.min(...es.map((e) => e.len)));
    let first: number | null = null;
    const approaches: Approach[] = [];
    for (const e of es) {
      const pts = e.a === n.id ? e.pts : [...e.pts].reverse();
      const p = pointAt(pts, back);
      const ux = -p.dx, uy = -p.dy;
      const ang = Math.atan2(uy, ux);
      if (first === null) first = ang;
      // roads in line with the first one go together
      const phase: 0 | 1 = Math.abs(Math.sin(ang - first)) < 0.6 ? 0 : 1;
      // your right, driving in
      const rx = -uy, ry = ux;
      approaches.push({
        edge: e.id, phase, x: p.x, y: p.y, ux, uy, hw: e.hw,
        lane: { x: p.x + rx * LANE, y: p.y + ry * LANE },
        pole: { x: p.x + rx * (e.hw + 7), y: p.y + ry * (e.hw + 7) },
        face: Math.atan2(-uy, -ux),
      });
    }
    // a junction with every road in line (can't happen in town, but just in case) gets one phase each
    if (approaches.every((a) => a.phase === 0)) approaches.forEach((a, i) => { a.phase = (i % 2) as 0 | 1; });
    out.push({ node: n.id, x: n.x, y: n.y, offset: (n.id * 7.3) % CYCLE, approaches });
  }
  CACHE.set(town, out);
  return out;
}

const NEAR = 260;

/**
 * For a car in traffic: how far its front bumper is from a stop line it must stop at (red, or an amber it has room
 * to stop for), or Infinity. Only lines ahead in its own lane count.
 */
export function stopAhead(car: { x: number; y: number; a: number }, halfLen: number, t: number, sigs: readonly Signal[] = signalsOf()): number {
  const fx = Math.cos(car.a), fy = Math.sin(car.a);
  let best = Infinity;
  for (const s of sigs) {
    if (Math.abs(s.x - car.x) > NEAR || Math.abs(s.y - car.y) > NEAR) continue;
    for (const ap of s.approaches) {
      if (fx * ap.ux + fy * ap.uy < 0.7) continue;
      const dx = ap.lane.x - car.x, dy = ap.lane.y - car.y;
      const along = dx * ap.ux + dy * ap.uy - halfLen;
      const lat = -dx * ap.uy + dy * ap.ux;
      if (Math.abs(lat) > 14 || along < -6 || along > 220) continue;
      const l = lightAt(s, ap.phase, t);
      if (l === 'green') continue;
      // on amber, keep going if it's too late to stop
      if (l === 'amber' && along < 22) continue;
      best = Math.min(best, Math.max(0, along));
    }
  }
  return best;
}

/** Did a car driving from `a` to `b` just cross a stop line on red? Returns the junction's approach, or null. */
export function ranRed(a: Pt, b: Pt, t: number, sigs: readonly Signal[] = signalsOf()): Approach | null {
  const mx = b.x - a.x, my = b.y - a.y;
  if (Math.hypot(mx, my) < 1e-3) return null;
  for (const s of sigs) {
    if (Math.abs(s.x - b.x) > NEAR || Math.abs(s.y - b.y) > NEAR) continue;
    for (const ap of s.approaches) {
      if (mx * ap.ux + my * ap.uy <= 0) continue;
      const before = (ap.x - a.x) * ap.ux + (ap.y - a.y) * ap.uy;
      const after = (ap.x - b.x) * ap.ux + (ap.y - b.y) * ap.uy;
      if (!(before > 0 && after <= 0)) continue;
      const lat = -(ap.x - b.x) * ap.uy + (ap.y - b.y) * ap.ux;
      if (Math.abs(lat) > ap.hw) continue;
      if (lightAt(s, ap.phase, t) === 'red') return ap;
    }
  }
  return null;
}
