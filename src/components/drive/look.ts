// Looking round from the driver's seat (the cartoon town's 'driver' camera): swipe, drag or press Q / E to turn
// your head to the side windows, the back seat, or (in the ice cream van) the serving hatch, and the view snaps
// to the nearest of those "look stops". Pure: no React, no three.js. DeliveryDrive keeps a LookState, steps it
// every frame and hands `yaw` to the renderer (DriveFrame.look), which places the camera (three/scene.ts).
//
// Angles are radians, measured from straight ahead, + to the LEFT (turning the head anticlockwise seen from above:
// the same way three.js turns a car about +Y, since a car faces +Z and its left is +X).

export type LookStopId = 'front' | 'left' | 'back' | 'right' | 'hatch';

export interface LookStop {
  id: LookStopId;
  /** Where the head turns to (radians, + left). */
  yaw: number;
  /** What you see there, for the indicator ("Left window"). */
  label: string;
}

const TAU = Math.PI * 2;

/** A car: ahead, the left window, over the shoulder to the back seat, the right window. */
export const CAR_STOPS: readonly LookStop[] = [
  { id: 'front', yaw: 0, label: 'Ahead' },
  { id: 'left', yaw: 1.22, label: 'Left window' },
  { id: 'back', yaw: Math.PI, label: 'Back seat' },
  { id: 'right', yaw: -1.22, label: 'Right window' },
];

/**
 * The ice cream van: the serving hatch is on the van's right, behind the cab, and the queue lines up from it
 * towards the back. So one step right from ahead is the hatch (you get up and stand at it, looking out and a
 * little back along the queue), and turning all the way round shows the inside of the van.
 */
export const VAN_STOPS: readonly LookStop[] = [
  { id: 'front', yaw: 0, label: 'Ahead' },
  { id: 'left', yaw: 1.22, label: 'Left window' },
  { id: 'back', yaw: Math.PI, label: 'Inside the van' },
  { id: 'hatch', yaw: -2.0, label: 'Serving hatch' },
];

export const stopsFor = (van: boolean): readonly LookStop[] => (van ? VAN_STOPS : CAR_STOPS);

/** An angle folded into (-π, π]. */
export function wrapAngle(a: number): number {
  let r = ((a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  if (r <= -Math.PI) r += TAU;
  return r;
}

/** How far (radians, ≥ 0) you turn from `from` to `to` going in direction `dir` (+1 left, -1 right). */
function turnBy(from: number, to: number, dir: 1 | -1): number {
  return ((dir * (to - from)) % TAU + TAU) % TAU;
}

/** The stop nearest a head angle (its index in `stops`). */
export function nearestStop(stops: readonly LookStop[], yaw: number): number {
  let best = 0, bd = Infinity;
  stops.forEach((s, i) => {
    const d = Math.abs(wrapAngle(s.yaw - yaw));
    if (d < bd - 1e-9) { bd = d; best = i; }
  });
  return best;
}

/** The next stop from `yaw` going `dir` (+1 left, -1 right), skipping one you're already at (within `tol`). */
export function nextStop(stops: readonly LookStop[], yaw: number, dir: 1 | -1, tol = 0.08): number {
  let best = 0, bd = Infinity;
  stops.forEach((s, i) => {
    const d = turnBy(yaw, s.yaw, dir);
    if (d > tol && d < TAU - tol && d < bd) { bd = d; best = i; }
  });
  return best;
}

/** Above this turning speed (rad/s) letting go counts as a flick: carry on to the next stop that way. */
export const FLICK = 2.2;

/**
 * Letting go of a swipe: the stop to settle on. A flick goes on to the next stop in its direction, anything slower
 * settles on the nearest. `vel` is how fast the head was turning (rad/s, + left).
 */
export function snapStop(stops: readonly LookStop[], yaw: number, vel: number): number {
  if (Math.abs(vel) >= FLICK) return nextStop(stops, yaw, vel > 0 ? 1 : -1, 0.25);
  return nearestStop(stops, yaw);
}

/** The head angle to turn to for a stop, the short way round from `yaw` (so a turn never spins the long way). */
export function towards(yaw: number, stopYaw: number): number {
  return yaw + wrapAngle(stopYaw - yaw);
}

/** Like `towards`, but always turning in direction `dir` (a key press or a flick goes the way it was asked). */
export function towardsDir(yaw: number, stopYaw: number, dir: 1 | -1): number {
  return yaw + dir * turnBy(yaw, stopYaw, dir);
}

/**
 * Where a head angle sits between two neighbouring stops: indices `a` and `b` and how far (0..1) from a to b.
 * The renderer blends the eye position and tilt of the two (the van's hatch stop moves the eye into the back).
 */
export function between(stops: readonly LookStop[], yaw: number): { a: number; b: number; t: number } {
  const y = wrapAngle(yaw);
  const a = nextStop(stops, y, -1, -1e-9);   // the nearest stop at or to the right of the head (going right, 0 counts)
  const b = nextStop(stops, y, 1, 1e-9);     // and the nearest strictly to its left
  const span = turnBy(stops[a].yaw, stops[b].yaw, 1) || TAU;
  const t = Math.max(0, Math.min(1, turnBy(stops[a].yaw, y, 1) / span));
  return { a, b, t };
}

// ---------------------------------------------------------------------------------------------------------------
// Turning back to the road

/** Faster than this (m/s, a brisk walk) counts as driving off. */
export const WALK_SPEED = 1.6;

/**
 * How long (s) you may drive while looking away before the view turns back to the road: about two seconds at a
 * crawl, under a second at speed. Reversing while looking back (over your shoulder, or out of the van's hatch side)
 * is how you reverse, so that is allowed for longer.
 */
export function graceFor(speed: number, yaw: number): number {
  const back = Math.abs(wrapAngle(yaw)) > 1.9;
  if (speed < -WALK_SPEED && back) return 6;
  return Math.max(0.7, 2 - Math.abs(speed) * 0.1);
}

/** Whether to turn back to the road this frame, given seconds `away` spent driving while looking away. */
export function shouldEaseBack(o: { yaw: number; speed: number; away: number; holding: boolean }): boolean {
  if (o.holding || Math.abs(wrapAngle(o.yaw)) < 0.2 || Math.abs(o.speed) <= WALK_SPEED) return false;
  return o.away >= graceFor(o.speed, o.yaw);
}

// ---------------------------------------------------------------------------------------------------------------
// The head itself

export interface LookState {
  /** Where the head points now (unwrapped while turning; wrapped again whenever it settles). */
  yaw: number;
  /** Where it's turning to. */
  target: number;
  /** A finger or the mouse is dragging the view round. */
  holding: boolean;
  /** Seconds spent driving (above walking pace) while looking away from the road. */
  away: number;
}

export const newLook = (): LookState => ({ yaw: 0, target: 0, holding: false, away: 0 });

/** How quickly the head turns to a stop (1/s): most of the way in about a third of a second. */
const TURN_RATE = 9;

/**
 * One frame. `speed`: forward speed (m/s, negative reversing). Returns the new state and whether the view just
 * turned back to the road by itself (to announce it).
 */
export function stepLook(L: LookState, dt: number, o: { speed: number; reduced: boolean; stops: readonly LookStop[] }): { look: LookState; eased: boolean } {
  let { yaw, target, away } = L;
  let eased = false;
  const lookingAway = Math.abs(wrapAngle(L.holding ? yaw : target)) >= 0.2;
  away = !L.holding && lookingAway && Math.abs(o.speed) > WALK_SPEED ? away + dt : 0;
  if (shouldEaseBack({ yaw: target, speed: o.speed, away, holding: L.holding })) {
    target = towards(yaw, o.stops[0].yaw);
    away = 0;
    eased = true;
  }
  if (!L.holding) {
    if (o.reduced) yaw = target;
    else {
      yaw += (target - yaw) * (1 - Math.exp(-TURN_RATE * dt));
      if (Math.abs(target - yaw) < 0.002) yaw = target;
    }
    // settled: fold both back into (-π, π] so the numbers never wind up
    if (yaw === target && Math.abs(yaw) > Math.PI) { yaw = wrapAngle(yaw); target = yaw; }
  }
  return { look: { yaw, target, holding: L.holding, away }, eased };
}

/** Radians of head turn per pixel of drag across a stage `width` px wide (a full-width swipe is about 160°). */
export const radPerPx = (width: number) => 2.8 / Math.max(320, Math.min(1100, width));
