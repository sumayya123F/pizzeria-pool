// Someone else at the wheel: the police officer taking you to the prison, the taxi driver taking you across town.
// The car follows a road route (directions.ts) by itself: it pulls away, slows for the corners, swings round them
// smoothly and stops at the end. World units, seconds, radians (as in drive.ts).

import type { CarState, Pt } from './drive';

export interface Autopilot {
  pts: Pt[];
  /** each point's distance along the way */
  at: number[];
  len: number;
  /** how far along, and how fast */
  s: number;
  v: number;
  top: number;
  /** got there (and stopped) */
  done: boolean;
}

const ACCEL = 70, BRAKE = 110, CORNER = 46, TURN_RATE = 3.2;

export function startAutopilot(pts: readonly Pt[], top = 150): Autopilot {
  const clean: Pt[] = [];
  for (const p of pts) if (!clean.length || Math.hypot(p.x - clean[clean.length - 1].x, p.y - clean[clean.length - 1].y) > 0.5) clean.push({ x: p.x, y: p.y });
  if (clean.length === 1) clean.push({ ...clean[0] });
  const at = [0];
  for (let i = 1; i < clean.length; i++) at.push(at[i - 1] + Math.hypot(clean[i].x - clean[i - 1].x, clean[i].y - clean[i - 1].y));
  return { pts: clean, at, len: at[at.length - 1], s: 0, v: 0, top, done: false };
}

/** The point and the road's heading distance s along. */
export function autopilotAt(ap: Autopilot, s: number): { x: number; y: number; a: number } {
  const { pts, at } = ap;
  const x = Math.max(0, Math.min(ap.len, s));
  let i = 1;
  while (i < pts.length - 1 && at[i] < x) i++;
  const a = pts[i - 1], b = pts[i], seg = at[i] - at[i - 1];
  const t = seg > 0 ? (x - at[i - 1]) / seg : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
}

const wrap = (d: number) => Math.atan2(Math.sin(d), Math.cos(d));

/** The sharpest turn in the next `ahead` units (radians). */
function turnAhead(ap: Autopilot, ahead: number): number {
  const h0 = autopilotAt(ap, ap.s + 1).a;
  let worst = 0;
  for (let d = 12; d <= ahead; d += 12) worst = Math.max(worst, Math.abs(wrap(autopilotAt(ap, ap.s + d).a - h0)));
  return worst;
}

/** One step: moves the car (position, heading, velocity). True once it has arrived. */
export function stepAutopilot(ap: Autopilot, car: CarState, dt: number): boolean {
  if (ap.done) { car.vx = 0; car.vy = 0; return true; }
  const left = ap.len - ap.s;
  // brake for the end, and for sharp corners coming up
  const corner = turnAhead(ap, Math.max(40, ap.v * 0.8)) > 0.5 ? CORNER : ap.top;
  const want = Math.min(ap.top, corner, Math.sqrt(2 * BRAKE * Math.max(0, left)) + 6);
  ap.v = want > ap.v ? Math.min(want, ap.v + ACCEL * dt) : Math.max(want, ap.v - BRAKE * dt);
  ap.s = Math.min(ap.len, ap.s + ap.v * dt);
  const p = autopilotAt(ap, ap.s);
  // the nose swings round the corner instead of snapping
  const aim = autopilotAt(ap, ap.s + 14);
  const head = ap.s >= ap.len - 0.5 ? car.a : Math.atan2(aim.y - p.y, aim.x - p.x);
  const d = wrap(head - car.a);
  const turn = Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, d));
  car.a = wrap(car.a + turn);
  car.steer = Math.max(-1, Math.min(1, d * 2));
  car.vx = Math.cos(car.a) * ap.v; car.vy = Math.sin(car.a) * ap.v;
  car.x = p.x; car.y = p.y;
  if (ap.s >= ap.len - 0.5) { ap.done = true; car.vx = 0; car.vy = 0; car.steer = 0; }
  return ap.done;
}
