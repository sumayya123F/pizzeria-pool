// Your lunchbox (game/schoolDay.ts): a portion of what you cook at home goes in, and you eat it at school.
import { useSyncExternalStore } from 'react';
import { RECIPE_BY } from '../game/recipes';
import { eaten, loadLunch, packed } from '../game/schoolDay';
import { lsGet, lsSet } from '../lib/storage';

export const LUNCH_KEY = 'pp-lunchbox';
const subs = new Set<() => void>();
let raw: string | null | undefined, box: string[] = [];
export function getLunch(): string[] {
  const r = lsGet(LUNCH_KEY);
  if (r !== raw) { raw = r; box = loadLunch(r, (id) => !!RECIPE_BY[id]); }
  return box;
}
const put = (b: string[]) => { lsSet(LUNCH_KEY, JSON.stringify(b)); subs.forEach((f) => f()); };
export const packLunch = (id: string) => put(packed(getLunch(), id));
export const eatLunch = (i: number) => put(eaten(getLunch(), i));
export const useLunch = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getLunch, getLunch);
