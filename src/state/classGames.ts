// Your class games (game/classGames.ts): bests saved with your account; your art gallery stays on this device
// (pictures are too big for the account save).
import { useSyncExternalStore } from 'react';
import { GALLERY_MAX, loadClass, recordGame, type ClassSave, type GameId } from '../game/classGames';
import { lsGet, lsSet } from '../lib/storage';
import { didDeed } from './today';

export const CLASS_KEY = 'pp-class-games';
export const GALLERY_KEY = 'pp-art-gallery';

export interface Art { id: string; prompt: string; emoji: string; stars: number; img: string; at: number; fav?: boolean }

const subs = new Set<() => void>();
const ping = () => subs.forEach((f) => f());
let cRaw: string | null | undefined, cSave: ClassSave = loadClass(null);
let gRaw: string | null | undefined, gList: Art[] = [];

export function getClass(): ClassSave {
  const raw = lsGet(CLASS_KEY);
  if (raw !== cRaw) { cRaw = raw; cSave = loadClass(raw); }
  return cSave;
}
/** A game's over: save the best, count it for the jobs board. Returns true for a new best. */
export function finishGame(id: GameId, score: number, won = false): boolean {
  const { save, best } = recordGame(getClass(), id, score, won);
  lsSet(CLASS_KEY, JSON.stringify(save));
  didDeed({ kind: 'game', game: id });
  ping();
  return best;
}

export function getGallery(): Art[] {
  const raw = lsGet(GALLERY_KEY);
  if (raw !== gRaw) {
    gRaw = raw;
    try {
      const a = JSON.parse(raw ?? '[]');
      gList = Array.isArray(a) ? a.filter((x) => x && typeof x.img === 'string' && x.img.startsWith('data:image/') && typeof x.id === 'string').slice(0, GALLERY_MAX) : [];
    } catch { gList = []; }
  }
  return gList;
}
function putGallery(list: Art[]): boolean {
  try { window.localStorage.setItem(GALLERY_KEY, JSON.stringify(list)); } catch { return false; }
  ping();
  return true;
}
/** Hang a new picture (newest first). When the gallery's full, the oldest that isn't your best one goes. */
export function hangArt(a: Omit<Art, 'id' | 'at'>): boolean {
  let list = [{ ...a, id: 'art' + Date.now().toString(36), at: Date.now() }, ...getGallery()];
  while (list.length > GALLERY_MAX) {
    const i = list.map((x, k) => (x.fav ? -1 : k)).filter((k) => k > 0).pop();
    if (i === undefined) break;
    list = list.filter((_, k) => k !== i);
  }
  // a full device: drop old ones until it fits
  while (!putGallery(list) && list.length > 1) list = list.slice(0, -1);
  return true;
}
export const setBestArt = (id: string) => putGallery(getGallery().map((x) => ({ ...x, fav: x.id === id ? !x.fav : false })));
export const dropArt = (id: string) => putGallery(getGallery().filter((x) => x.id !== id));

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useClass = () => useSyncExternalStore(subscribe, getClass, getClass);
export const useGallery = () => useSyncExternalStore(subscribe, getGallery, getGallery);
