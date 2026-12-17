// What you're wearing for the weather (game/gear.ts), saved on this device and with your account.
import { useSyncExternalStore } from 'react';
import { GEAR, readGear, type GearId } from '../game/gear';
import { lsGet, lsSet } from '../lib/storage';

export const GEAR_KEY = 'pp-gear';
const subs = new Set<() => void>();
let cache: { raw: string | null; gear: GearId[] } | null = null;

export function getGear(): GearId[] {
  const raw = lsGet(GEAR_KEY);
  if (!cache || cache.raw !== raw) cache = { raw, gear: readGear(raw) };
  return cache.gear;
}
export function setGear(gear: readonly GearId[]) {
  lsSet(GEAR_KEY, JSON.stringify(GEAR.map((g) => g.id).filter((id) => gear.includes(id))));
  subs.forEach((f) => f());
}
/** Take it from the drawer, or put it back. */
export const toggleGear = (id: GearId) => { const g = getGear(); setGear(g.includes(id) ? g.filter((x) => x !== id) : [...g, id]); };
export function useGear(): GearId[] {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getGear, getGear);
}
