// Your home's save: what you paid for your house, and the furniture you've bought at Snug Harbour Homes (and which
// of it is in the house). Saved with your account. The rules are in game/furniture.ts and game/realestate.ts.
import { useSyncExternalStore } from 'react';
import { boughtItem, loadHome, usedItem, type HomeSave } from '../game/furniture';
import { lsGet, lsSet } from '../lib/storage';
import { account } from './account';

export const HOME_KEY = 'pp-home';

const subs = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cache: HomeSave = loadHome(null);

export function getHome(): HomeSave {
  const raw = lsGet(HOME_KEY);
  if (raw !== cacheRaw) { cacheRaw = raw; cache = loadHome(raw); }
  return cache;
}
export function saveHome(h: HomeSave) {
  const raw = JSON.stringify(h);
  lsSet(HOME_KEY, raw);
  cacheRaw = raw;
  cache = h;
  subs.forEach((f) => f());
}
export const updateHome = (f: (h: HomeSave) => HomeSave) => saveHome(f(getHome()));
export const buyFurniture = (id: string) => updateHome((h) => boughtItem(h, id));
export const putInHouse = (id: string) => updateHome((h) => usedItem(h, id));
/** Moved into a house you paid this much for. */
export const paidForHouse = (price: number) => updateHome((h) => ({ ...h, paid: Math.max(0, price) }));

function subscribe(f: () => void) {
  subs.add(f);
  const off = account.subscribe(f);
  return () => { subs.delete(f); off(); };
}
export const useHome = (): HomeSave => useSyncExternalStore(subscribe, getHome, getHome);
