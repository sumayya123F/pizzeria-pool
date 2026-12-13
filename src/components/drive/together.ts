// Driving together (multiplayer): what DeliveryDrive needs from the room to show other players' cars, bump
// into them, follow one with the guide arrow and send its own car. The room side (networking and smoothing)
// is src/mp/drivers.ts; the drawing is three/remoteCars.ts and others2d.ts.

import type { ReactNode } from 'react';
import { HOUSES, PIZZERIA_STOP, SHOP_STOPS, TOWN, collide, leaveFrom, type CarState, type House, type Npc, type Pt } from '../../game/drive';
import type { OtherCar } from './driveView';

export interface DriveTogether {
  /** Other players' cars for this frame (already smoothed). */
  cars(): readonly OtherCar[];
  /** My car, every frame (the room sends it on about 8 times a second). */
  report(car: CarState): void;
  /** I honked. */
  honk(): void;
  /** Players at home right now: their houses, with names (pins on the minimap). */
  homes?(): { name: string; x: number; y: number }[];
  /** The friend the guide arrow points at (when following one). */
  follow(): (Pt & { id: string }) | null;
  /** Shown over the drive: who else is driving, how far away, "Follow". */
  hud?: ReactNode;
}

/**
 * Where a free drive round town "goes": nowhere. A stand-in stop far outside the town, so the drive never
 * counts as arriving, and the house markers are out of sight. Use with purpose="roam".
 */
export const ROAM_STOP: House = (() => {
  const far = -50_000;
  return {
    ...PIZZERIA_STOP, id: 'roam', label: 'Around town', num: 0,
    x: far, y: far, cx: far, cy: far, door: { x: far, y: far }, curb: { x: far, y: far }, lot: { x: far, y: far, w: 1, h: 1 }, edge: -1,
  };
})();

/** Where to start a free drive: outside the pizzeria, or the nearest kerb nobody else is parked on. */
export function roamStart(others: readonly Pt[]): { x: number; y: number; a: number } {
  const s = TOWN.start;
  const free = (p: Pt) => others.every((o) => Math.hypot(o.x - p.x, o.y - p.y) > 110);
  if (free(s)) return s;
  const spots = [...SHOP_STOPS, ...HOUSES].map(leaveFrom).sort((a, b) => Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y));
  return spots.find(free) ?? s;
}

/** Other players' cars as obstacles (collide() reads only where they are and which way they point). */
export function asSolid(cars: readonly OtherCar[]): Npc[] {
  return cars.map((c, i) => ({
    id: -1 - i, x: c.x, y: c.y, a: c.a, v: c.v, color: c.color, model: 0, cruise: 0, pts: [], from: 0, to: 0, edge: -1, stuck: 0, ghost: 0,
  }));
}

/**
 * Soft bumps: push my car out of anyone else's (and keep it on the road). Only my car moves, and it doesn't
 * count as a bump or dent it. Returns how hard we met (0: no contact).
 */
export function bumpOthers(car: CarState, cars: readonly OtherCar[]): number {
  // someone parked outside a shop they went into isn't in the way: you can still pull into that bay and go in too
  const close = cars.filter((c) => !c.place && Math.abs(c.x - car.x) < 60 && Math.abs(c.y - car.y) < 60);
  return close.length ? collide(car, TOWN, asSolid(close)) : 0;
}
