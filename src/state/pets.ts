// Your pets (game/pets.ts), saved on this device.
import { useSyncExternalStore } from 'react';
import { PET_KINDS, fed, treat, walked, type Pet, type PetKind } from '../game/pets';
import { dayKey } from '../game/today';
import { lsGet, lsSet } from '../lib/storage';

export const PETS_KEY = 'pp-pets';
const subs = new Set<() => void>();
let raw: string | null | undefined, list: Pet[] = [];
export function getPets(): Pet[] {
  const r = lsGet(PETS_KEY);
  if (r !== raw) {
    raw = r;
    try {
      const o = JSON.parse(r ?? '[]');
      list = Array.isArray(o) ? o.filter((p): p is Pet => !!p && PET_KINDS.includes(p.kind) && typeof p.name === 'string').slice(0, 12) : [];
    } catch { list = []; }
  }
  return list;
}
const put = (l: Pet[]) => { lsSet(PETS_KEY, JSON.stringify(l)); subs.forEach((f) => f()); };
export const adoptPet = (kind: PetKind, name: string) => put([...getPets(), { id: `${kind}-${Date.now().toString(36)}`, kind, name: name.trim().slice(0, 16) || 'Buddy', joy: 3, day: dayKey() }]);
export const treatPet = (id: string, n: number) => put(getPets().map((p) => (p.id === id ? treat(p, n, dayKey()) : p)));
export const usePets = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, getPets, getPets);
export const feedPet = (id: string) => put(getPets().map((p) => (p.id === id ? fed(p, dayKey()) : p)));
/** Back from a walk in town with these pets (ids). */
export const walkedPets = (ids: readonly string[]) => put(getPets().map((p) => (ids.includes(p.id) ? walked(p, dayKey()) : p)));
