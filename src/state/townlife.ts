// Life in town outside your shops: the places you can't work at but are sometimes a customer of.
// Now and then, after a drive, something happens: you catch a cold (see the doctor at the hospital), a parcel
// arrives (collect it at the post office) or a company in the office tower wants to meet you (go and sign).
// The bank keeps your savings and adds a little each day; the Town Hall gives out driving licences.
import { useSyncExternalStore } from 'react';
import { lsGet, lsSet } from '../lib/storage';
import { account } from './account';
import type { Rnd } from '../lib/svg';

export const LIFE_KEY = 'pp-town-life';

export type Illness = 'cold' | 'tummy' | 'sprain';
export const ILLNESS: Record<Illness, { name: string; emoji: string; cure: string; cureEmoji: string; says: string }> = {
  cold: { name: 'a cold', emoji: '🤧', cure: 'cough syrup', cureEmoji: '🧴', says: 'Achoo! You’ve caught a cold.' },
  tummy: { name: 'a tummy ache', emoji: '🤢', cure: 'tummy medicine', cureEmoji: '💊', says: 'Ooh, your tummy hurts. Too much tasting?' },
  sprain: { name: 'a sore wrist', emoji: '🤕', cure: 'a bandage', cureEmoji: '🩹', says: 'Ouch! You’ve hurt your wrist.' },
};

export type Gift = { kind: 'cash'; n: number } | { kind: 'candies'; n: number } | { kind: 'rep'; n: number };
export interface Parcel { id: number; from: string; label: string; emoji: string; gift: Gift }
export interface Meeting { id: number; company: string; floor: number; what: string; pay: number }

export interface Life {
  v: 1;
  sick: Illness | null;
  /** money in the bank */
  savings: number;
  /** when interest was last added (ms) */
  interestAt: number;
  parcels: Parcel[];
  meeting: Meeting | null;
  licence: boolean;
  /** postcards sent (some friends write back) */
  postcards: number;
  /** the mayor's medal */
  medal: boolean;
  /** how many check-ups you've had */
  checkups: number;
  nextId: number;
}

/** Interest a day on savings in the bank. */
export const INTEREST = 0.02;
const DAY = 24 * 3600 * 1000;
const r2 = (n: number) => Math.round(n * 100) / 100;

export const freshLife = (now = Date.now()): Life => ({ v: 1, sick: null, savings: 0, interestAt: now, parcels: [], meeting: null, licence: false, postcards: 0, medal: false, checkups: 0, nextId: 1 });

export function loadLife(raw: string | null, now = Date.now()): Life {
  let x: Partial<Life> | null = null;
  try { x = raw ? JSON.parse(raw) : null; } catch { x = null; }
  if (!x || typeof x !== 'object') return freshLife(now);
  const n = (v: unknown, lo = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, v) : lo);
  const parcels = Array.isArray(x.parcels) ? x.parcels.filter((p): p is Parcel => !!p && typeof p.label === 'string' && !!p.gift).slice(0, 5) : [];
  const m = x.meeting;
  return {
    v: 1,
    sick: x.sick && x.sick in ILLNESS ? x.sick : null,
    savings: r2(n(x.savings)),
    interestAt: n(x.interestAt) || now,
    parcels,
    meeting: m && typeof m.company === 'string' && typeof m.pay === 'number' ? m : null,
    licence: !!x.licence,
    postcards: Math.floor(n(x.postcards)),
    medal: !!x.medal,
    checkups: Math.floor(n(x.checkups)),
    nextId: Math.max(1, Math.floor(n(x.nextId, 1))),
  };
}

/* ---------- things that happen ---------- */

const SENDERS = ['Grandma Pip', 'Uncle Rafi', 'Your penfriend Lou', 'Slice Street News', 'The Pizza Fan Club', 'Aunt Meg'];
const PARCELS: { label: string; emoji: string; gift: Gift }[] = [
  { label: 'a box of sweets', emoji: '🍬', gift: { kind: 'candies', n: 5 } },
  { label: 'a birthday card with money in it', emoji: '💌', gift: { kind: 'cash', n: 10 } },
  { label: 'a cookbook', emoji: '📘', gift: { kind: 'rep', n: 8 } },
  { label: 'a lucky coin', emoji: '🪙', gift: { kind: 'cash', n: 5 } },
  { label: 'a jar of lollipops', emoji: '🍭', gift: { kind: 'candies', n: 8 } },
  { label: 'a thank-you letter from a customer', emoji: '✉️', gift: { kind: 'rep', n: 5 } },
];
export const COMPANIES = [
  { company: 'Slice Street News', floor: 2, what: 'write a story about your shop' },
  { company: 'Pixel Pals Studio', floor: 4, what: 'make a TV advert for your shop' },
  { company: 'Sunny Days Travel', floor: 6, what: 'put your shop in the town guidebook' },
  { company: 'Bright Spark Energy', floor: 8, what: 'give your shop a free energy check' },
];

export const pick = <T,>(r: Rnd, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];

/** After a drive: maybe something happens. Returns the new life and what to tell you (or ''). */
export function afterDrive(l: Life, r: Rnd): { l: Life; news: string } {
  if (!l.sick && r() < 0.07) {
    const sick = pick(r, Object.keys(ILLNESS) as Illness[]);
    return { l: { ...l, sick }, news: `${ILLNESS[sick].emoji} ${ILLNESS[sick].says} Drive to the hospital to see the doctor.` };
  }
  if (l.parcels.length < 3 && r() < 0.12) {
    const p = pick(r, PARCELS);
    const parcel: Parcel = { id: l.nextId, from: pick(r, SENDERS), ...p };
    return { l: { ...l, parcels: [...l.parcels, parcel], nextId: l.nextId + 1 }, news: `📦 A parcel from ${parcel.from} is waiting for you at the post office!` };
  }
  if (!l.meeting && r() < 0.08) {
    const c = pick(r, COMPANIES);
    const meeting: Meeting = { id: l.nextId, ...c, pay: 8 + Math.floor(r() * 3) * 3 };
    return { l: { ...l, meeting, nextId: l.nextId + 1 }, news: `📞 ${c.company} called: they want to ${c.what}! Go to the office tower to sign.` };
  }
  return { l, news: '' };
}

/** Add the bank's interest for every whole day since it was last added (at most 30 days). */
export function addInterest(l: Life, now = Date.now()): { l: Life; gained: number } {
  const days = Math.floor((now - l.interestAt) / DAY);
  if (days <= 0) return { l, gained: 0 };
  const savings = r2(l.savings * (1 + INTEREST) ** Math.min(30, days));
  return { l: { ...l, savings, interestAt: l.interestAt + days * DAY }, gained: r2(savings - l.savings) };
}

/** A postcard to a friend: every third one, someone writes back with a parcel. */
export function sentPostcard(l: Life, to: string): Life {
  const postcards = l.postcards + 1;
  if (postcards % 3 !== 0 || l.parcels.length >= 5) return { ...l, postcards };
  const parcel: Parcel = { id: l.nextId, from: to, label: 'a postcard back, with a little present', emoji: '🎁', gift: { kind: 'candies', n: 4 } };
  return { ...l, postcards, parcels: [...l.parcels, parcel], nextId: l.nextId + 1 };
}

/* ---------- the driving test ---------- */

export interface Question { q: string; a: string[]; right: number }
export const DRIVING_TEST: Question[] = [
  { q: 'Which side of the road do cars drive on in Slice Street?', a: ['The left', 'The right', 'The middle'], right: 1 },
  { q: 'A traffic light turns red. What do you do?', a: ['Speed up', 'Stop', 'Honk'], right: 1 },
  { q: 'Someone is crossing the road in front of you. What do you do?', a: ['Wait for them', 'Beep at them', 'Drive round them'], right: 0 },
  { q: 'Going round a roundabout, who goes first?', a: ['Whoever is fastest', 'Cars already on the roundabout', 'The biggest car'], right: 1 },
  { q: 'Your fuel light comes on. Where do you go?', a: ['The bank', 'The gas station', 'The hospital'], right: 1 },
  { q: 'What should everyone in the car wear?', a: ['A seat belt', 'A hat', 'Sunglasses'], right: 0 },
  { q: 'It’s raining hard. How should you drive?', a: ['Faster, to get home sooner', 'Slower and more carefully', 'With the lights off'], right: 1 },
  { q: 'What does a yellow light mean?', a: ['Get ready to stop', 'Go faster', 'Park here'], right: 0 },
];
/** Three questions for a test, different each time. */
export function testQuestions(r: Rnd): Question[] {
  const pool = [...DRIVING_TEST];
  const out: Question[] = [];
  while (out.length < 3) out.push(pool.splice(Math.floor(r() * pool.length) % pool.length, 1)[0]);
  return out;
}

/* ---------- the saved life, for the game ---------- */

const subs = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cache: Life = freshLife();

export function getLife(): Life {
  const raw = lsGet(LIFE_KEY);
  if (raw !== cacheRaw) { cacheRaw = raw; cache = loadLife(raw); }
  return cache;
}
export function saveLife(l: Life) {
  const raw = JSON.stringify(l);
  lsSet(LIFE_KEY, raw);
  cacheRaw = raw;
  cache = l;
  subs.forEach((f) => f());
}
export const updateLife = (f: (l: Life) => Life) => saveLife(f(getLife()));

function subscribe(f: () => void) {
  subs.add(f);
  const off = account.subscribe(f);
  return () => { subs.delete(f); off(); };
}
export const useLife = (): Life => useSyncExternalStore(subscribe, getLife, getLife);

/* ---------- news: something happened after a drive ---------- */

const newsSubs = new Set<(news: string) => void>();
/** Listen for town news (a toast in the game). Returns a way to stop listening. */
export function onTownNews(f: (news: string) => void) { newsSubs.add(f); return () => { newsSubs.delete(f); }; }
/** A drive just finished: maybe something happens in town. */
export function recordDrive(r: Rnd = Math.random) {
  const { l, news } = afterDrive(getLife(), r);
  if (!news) return;
  saveLife(l);
  newsSubs.forEach((f) => f(news));
}

/** Things waiting for you in town, for a reminder list. */
export function errands(l: Life): { stop: string; text: string }[] {
  const out: { stop: string; text: string }[] = [];
  if (l.sick) out.push({ stop: 'shop:Hospital', text: `${ILLNESS[l.sick].emoji} See the doctor about ${ILLNESS[l.sick].name}` });
  if (l.parcels.length) out.push({ stop: 'shop:PostOffice', text: `📦 Collect ${l.parcels.length === 1 ? 'a parcel' : `${l.parcels.length} parcels`} at the post office` });
  if (l.meeting) out.push({ stop: 'shop:Office', text: `📝 Sign with ${l.meeting.company} at the office tower` });
  return out;
}
