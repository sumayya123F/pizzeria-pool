// Your books: the ones you bought (or got free) at Willow Lane Library, kept on the shelf in your room at home.
// Saved on this device and with your account (it's one of the account's save keys).
//
// Your library card comes with one free book of your choice. It's for everyone, and a welcome for players who
// bought books at the old bookshop: those were never kept, so they can't be given back.
import { useSyncExternalStore } from 'react';
import { BOOK_BY } from '../game/books';
import { lsGet, lsSet } from '../lib/storage';
import { account } from './account';

export const BOOKS_KEY = 'pp-my-books';

export interface BookShelf {
  v: 1;
  /** book ids, in the order you got them */
  owned: string[];
  /** books you've read to the end at least once */
  read: string[];
  /** you've used your library card's free book */
  card: boolean;
}

export const freshShelf = (): BookShelf => ({ v: 1, owned: [], read: [], card: false });

/** Reads a save, dropping anything odd (books that aren't in the library, repeats). */
export function loadShelf(raw: string | null): BookShelf {
  let x: Partial<BookShelf> | null = null;
  try { x = raw ? JSON.parse(raw) : null; } catch { x = null; }
  if (!x || typeof x !== 'object') return freshShelf();
  const ids = (v: unknown) => [...new Set(Array.isArray(v) ? v.filter((id): id is string => typeof id === 'string' && !!BOOK_BY[id]) : [])];
  const owned = ids(x.owned);
  return { v: 1, owned, read: ids(x.read).filter((id) => owned.includes(id)), card: !!x.card };
}

export const hasBook = (s: BookShelf, id: string) => s.owned.includes(id);

export type BuyResult =
  | { ok: true; shelf: BookShelf; cost: number; free: 'card' | 'price' | null }
  | { ok: false; why: 'unknown' | 'have' | 'money'; need?: number };

/**
 * Buying a book: what it costs (nothing with your library card's free book, or for a book that's free anyway) and the shelf with it on.
 * You can't have the same book twice, or buy one you can't afford. Paying is up to the caller (the wallet).
 */
export function buyBook(s: BookShelf, id: string, wallet: number, useCard = false): BuyResult {
  const b = BOOK_BY[id];
  if (!b) return { ok: false, why: 'unknown' };
  if (hasBook(s, id)) return { ok: false, why: 'have' };
  const card = useCard && !s.card && b.price > 0; // a free book doesn't use up the card
  const cost = card ? 0 : b.price;
  if (cost > wallet) return { ok: false, why: 'money', need: Math.round((cost - wallet) * 100) / 100 };
  return { ok: true, cost, free: card ? 'card' : cost === 0 ? 'price' : null, shelf: { ...s, owned: [...s.owned, id], card: s.card || card } };
}

/** You read a book to the end: true the first time (that earns the chef points). */
export function finishBook(s: BookShelf, id: string): { shelf: BookShelf; first: boolean } {
  if (!hasBook(s, id) || s.read.includes(id)) return { shelf: s, first: false };
  return { shelf: { ...s, read: [...s.read, id] }, first: true };
}

/* ---------- the saved shelf, for the game ---------- */

const subs = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cache: BookShelf = freshShelf();

export function getShelf(): BookShelf {
  const raw = lsGet(BOOKS_KEY);
  if (raw !== cacheRaw) { cacheRaw = raw; cache = loadShelf(raw); }
  return cache;
}
export function saveShelf(s: BookShelf) {
  const raw = JSON.stringify(s);
  lsSet(BOOKS_KEY, raw);
  cacheRaw = raw;
  cache = s;
  subs.forEach((f) => f());
}

function subscribe(f: () => void) {
  subs.add(f);
  const off = account.subscribe(f);
  return () => { subs.delete(f); off(); };
}
export const useShelf = (): BookShelf => useSyncExternalStore(subscribe, getShelf, getShelf);
