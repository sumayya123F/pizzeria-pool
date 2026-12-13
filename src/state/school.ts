// Your school report card (game/school.ts), saved with your account.
import { useSyncExternalStore } from 'react';
import { loadSchool, type SchoolSave } from '../game/school';
import { lsGet, lsSet } from '../lib/storage';
import { account } from './account';

export const SCHOOL_KEY = 'pp-school';

const subs = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cache: SchoolSave = loadSchool(null);

export function getSchool(): SchoolSave {
  const raw = lsGet(SCHOOL_KEY);
  if (raw !== cacheRaw) { cacheRaw = raw; cache = loadSchool(raw); }
  return cache;
}
export function saveSchool(s: SchoolSave) {
  const raw = JSON.stringify(s);
  lsSet(SCHOOL_KEY, raw);
  cacheRaw = raw;
  cache = s;
  subs.forEach((f) => f());
}
function subscribe(f: () => void) {
  subs.add(f);
  const off = account.subscribe(f);
  return () => { subs.delete(f); off(); };
}
export const useSchool = (): SchoolSave => useSyncExternalStore(subscribe, getSchool, getSchool);
