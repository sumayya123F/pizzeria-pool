// Trouble on the roads. Every junction with traffic lights has a camera: drive through on red and it flashes, and
// the police come after you. A police car with its lights going follows the way you drove (so it stays on the roads)
// until it's right behind you, then you must pull over and stop. Stop and you get a ticket (a fine); keep going, or
// run another red while they're after you, and you're arrested and taken to the Town Prison.

import { PARK_SPEED, type Pt } from './drive';

/** The camera calls it in: the police car sets off from the junction this long after you went through. */
export const CHASE_DELAY = 1.2;
/** The police car is at least this fast, and always a bit faster than you (units/s). */
export const POLICE_MIN_SPEED = 150;
export const POLICE_FASTER = 1.3;
/** Close enough (along the road behind you) to pull you over. */
export const CATCH = 130;
/** Where they wait behind you while you stop (behind the chase camera, so they never block your view). */
export const BEHIND = 92;
/** Seconds you get to stop once they're behind you, and how long you must stay stopped. */
export const PULL_SECONDS = 9;
export const STOPPED_SECONDS = 1.2;
/** Holding the brake, this slow counts as stopped. */
export const STOP_CREEP = 45;
/** A ticket for running a red light. */
export const FINE = 25;
/** Bail: pay this to leave prison straight away. */
export const BAIL = 60;
/** Time in prison (seconds), if you don't pay bail. */
export const PRISON_SECONDS = 45;

export type ChaseEvent = 'pullover' | 'fine' | 'arrest';

export interface Chase {
  phase: 'coming' | 'pullover';
  /** The way you drove since the camera saw you: the police car drives along it. */
  trail: Pt[];
  /** How far along the trail the police car is (it starts before the beginning, waiting for the call). */
  s: number;
  x: number; y: number; a: number; v: number;
  /** Seconds since being told to pull over, and how long you've been stopped since. */
  t: number;
  still: number;
  /** Red lights run while this chase was on. */
  strikes: number;
}

const lenOf = (t: Pt[]) => { let l = 0; for (let i = 1; i < t.length; i++) l += Math.hypot(t[i].x - t[i - 1].x, t[i].y - t[i - 1].y); return l; };

/** Where along a polyline distance s is, and which way it's heading there. */
function along(t: Pt[], s: number): { x: number; y: number; a: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < t.length; i++) {
    const a = t[i - 1], b = t[i], l = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= l || i === t.length - 1) {
      const k = l > 0 ? Math.min(1, left / l) : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, a: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    left -= l;
  }
  return { x: t[0].x, y: t[0].y, a: 0 };
}

/** A camera saw you run a red at `at` (the stop line); you're now at `car`. */
export function startChase(at: Pt, car: Pt & { a: number }): Chase {
  const trail = [{ x: at.x, y: at.y }, { x: car.x, y: car.y }];
  return { phase: 'coming', trail, s: -CHASE_DELAY * POLICE_MIN_SPEED, x: at.x, y: at.y, a: car.a, v: 0, t: 0, still: 0, strikes: 1 };
}

/** You ran another red with the police after you: arrested if they've already told you to stop, or on the second. */
export function chaseOffence(c: Chase): ChaseEvent | null {
  c.strikes++;
  return c.phase === 'pullover' || c.strikes >= 3 ? 'arrest' : null;
}

/**
 * One step of the chase. `speed` is how fast you're going; `braking`: you're holding the brake (held at a stop the
 * car starts to back up, which still counts as pulling over). Returns what happened, if anything.
 */
export function stepChase(c: Chase, car: Pt, speed: number, dt: number, braking = false): ChaseEvent | null {
  // follow your tracks
  const last = c.trail[c.trail.length - 1];
  if (Math.hypot(car.x - last.x, car.y - last.y) > 3) c.trail.push({ x: car.x, y: car.y });
  // forget the trail behind the police car (keep it short)
  while (c.trail.length > 2 && c.s > 0) {
    const l = Math.hypot(c.trail[1].x - c.trail[0].x, c.trail[1].y - c.trail[0].y);
    if (l >= c.s) break;
    c.s -= l;
    c.trail.shift();
  }
  const L = lenOf(c.trail) + Math.hypot(car.x - c.trail[c.trail.length - 1].x, car.y - c.trail[c.trail.length - 1].y);
  const was = c.s;
  let ev: ChaseEvent | null = null;
  if (c.phase === 'coming') {
    const v = Math.max(POLICE_MIN_SPEED, speed * POLICE_FASTER);
    c.s = Math.min(c.s + v * dt, L - BEHIND);
    if (L - c.s <= CATCH && c.s >= 0) { c.phase = 'pullover'; c.t = 0; ev = 'pullover'; }
  } else {
    c.t += dt;
    const v = Math.max(speed * 1.15, 40);
    c.s = Math.min(c.s + v * dt, L - BEHIND);
    c.still = speed < PARK_SPEED || (braking && speed < STOP_CREEP) ? c.still + dt : 0;
    if (c.still >= STOPPED_SECONDS) ev = 'fine';
    else if (c.t >= PULL_SECONDS) ev = 'arrest';
  }
  const p = along([...c.trail, { x: car.x, y: car.y }], c.s);
  c.v = dt > 0 ? Math.max(0, (c.s - was) / dt) : 0;
  if (c.s >= 0) { c.x = p.x; c.y = p.y; if (c.v > 1) c.a = p.a; }
  return ev;
}

/** Is the police car out on the road yet (it waits at the junction for the call)? */
export const policeOut = (c: Chase) => c.s >= 0;

/* ---------- what the rest of the game hears (the store pays fines and keeps your record) ---------- */

export type PoliceNews = { kind: 'fine'; amount: number } | { kind: 'arrest' } | { kind: 'released' };
const subs = new Set<(n: PoliceNews) => void>();
export function onPolice(cb: (n: PoliceNews) => void): () => void { subs.add(cb); return () => { subs.delete(cb); }; }
export function policeNews(n: PoliceNews) { subs.forEach((f) => f(n)); }
