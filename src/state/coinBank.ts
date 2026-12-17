// The Golden Coin Bank keeps your savings on this device, not in your account. Signing out, signing in to
// another account, taking the account's game instead of this device's, or losing the account altogether
// leaves the money in the bank here: it's still there when you play with no account at all. (It doesn't
// travel to other devices, and anyone playing on this device can take it out.)
//
// Savings used to live in the town life, which is part of the account's save. They're moved in here the
// first time the game sees them, and an exact copy already moved (an old account save put back on this
// device) isn't counted twice.
import { useSyncExternalStore } from 'react';
import { lsGet, lsSet } from '../lib/storage';
import { INTEREST, getLife, saveLife } from './townlife';

/** Not one of the account's SAVE_KEYS, on purpose: nothing an account does may replace or remove it. */
export const BANK_KEY = 'pp-coin-bank-device';

export interface CoinBank {
  v: 1;
  /** money in the bank */
  coins: number;
  /** when interest was last added (ms) */
  interestAt: number;
  /** old savings already moved in, as "amount@interestAt", so the same ones aren't moved in twice */
  moved: string[];
}

const DAY = 24 * 3600 * 1000;
const r2 = (n: number) => Math.round(n * 100) / 100;
const MOVED_MAX = 20;

export const freshBank = (now = Date.now()): CoinBank => ({ v: 1, coins: 0, interestAt: now, moved: [] });

export function loadBank(raw: string | null, now = Date.now()): CoinBank | null {
  let x: Partial<CoinBank> | null = null;
  try { x = raw ? JSON.parse(raw) : null; } catch { x = null; }
  if (!x || typeof x !== 'object') return null;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0);
  return {
    v: 1,
    coins: r2(n(x.coins)),
    interestAt: n(x.interestAt) || now,
    moved: Array.isArray(x.moved) ? x.moved.filter((m): m is string => typeof m === 'string').slice(-MOVED_MAX) : [],
  };
}

/** Add the bank's interest for every whole day since it was last added (at most 30 days). */
export function bankInterest(b: CoinBank, now = Date.now()): { b: CoinBank; gained: number } {
  const days = Math.floor((now - b.interestAt) / DAY);
  if (days <= 0) return { b, gained: 0 };
  const coins = r2(b.coins * (1 + INTEREST) ** Math.min(30, days));
  return { b: { ...b, coins, interestAt: b.interestAt + days * DAY }, gained: r2(coins - b.coins) };
}

/**
 * Old savings (in the town life) moved into the bank. Returns the bank and how much came in; the caller sets
 * the town life's savings to 0. A copy already moved in before comes back as 0.
 */
export function moveOldSavings(bank: CoinBank | null, savings: number, interestAt: number, now = Date.now()): { b: CoinBank; added: number } {
  const b = bank ?? freshBank(now);
  if (!(savings > 0)) return { b, added: 0 };
  const tag = `${r2(savings)}@${interestAt}`;
  if (b.moved.includes(tag)) return { b, added: 0 };
  const coins = r2(b.coins + savings);
  // a first bank carries on the old interest clock
  const at = bank ? b.interestAt : Math.min(interestAt || now, now);
  return { b: { ...b, coins, interestAt: at, moved: [...b.moved, tag].slice(-MOVED_MAX) }, added: r2(savings) };
}

export const deposit = (b: CoinBank, amount: number): CoinBank => ({ ...b, coins: r2(b.coins + Math.max(0, amount)) });
/** Take out up to `amount`; returns how much actually came out. */
export function withdraw(b: CoinBank, amount: number): { b: CoinBank; out: number } {
  const out = r2(Math.min(Math.max(0, amount), b.coins));
  return { b: { ...b, coins: r2(b.coins - out) }, out };
}

/* ---------- the bank on this device, for the game ---------- */

const subs = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cache: CoinBank = freshBank();

export function getBank(): CoinBank {
  const raw = lsGet(BANK_KEY);
  if (raw !== cacheRaw) { cacheRaw = raw; cache = loadBank(raw) ?? freshBank(); }
  return cache;
}
export function saveBank(b: CoinBank) {
  const raw = JSON.stringify(b);
  lsSet(BANK_KEY, raw);
  cacheRaw = raw;
  cache = b;
  subs.forEach((f) => f());
}
export const updateBank = (f: (b: CoinBank) => CoinBank) => saveBank(f(getBank()));

/** Move savings from the town life (an old save, or an account's game put on this device) into the bank. */
export function absorbOldSavings(now = Date.now()): number {
  const life = getLife();
  if (!(life.savings > 0)) return 0;
  const { b, added } = moveOldSavings(loadBank(lsGet(BANK_KEY), now), life.savings, life.interestAt, now);
  saveBank(b);
  saveLife({ ...life, savings: 0 });
  return added;
}

function subscribe(f: () => void) {
  subs.add(f);
  return () => { subs.delete(f); };
}
export const useBank = (): CoinBank => useSyncExternalStore(subscribe, getBank, getBank);
