// Sundae Shore: the save (days, best scores, tubs, inventions, upgrades), what's unlocked, and the day itself:
// customers arriving, waiting, being served or walking out. Pure logic; the React side only calls these.
import {
  ADD_BY, CRUNCH, FLAVOURS, JUICES, LAB_COLORS, MIXIN_BY, SAUCES, SERVE_STATIONS, SHAKE_TOPS, SHELLS, SOFT_MIXES, STATIONS, STATION_BY, SWIRL_BY, SYRUPS, avail,
  type Flavour, type ServeStation, type StationId,
} from './data';
import type { ChurnTexture } from './mechanics';
import type { Menu, Order } from './orders';
import { awardStickers, emptyStats, levelOf, type IceStats } from './progress';
import { DECOR_BY, SEASON_BY, START_SUPPLIES, SUPPLIES, type Review, type Season, type Supplies } from './shopdays';

export const SAVE_KEY = 'ss-sundae-shore-v1';
export const INVENT_MAX = 6;
export const INVENT_NAME_MAX = 24;
export const INVENT_MIXINS_MAX = 3;

export interface Tub { n: number; tex: ChurnTexture }

export interface Upgrade { id: string; name: string; emoji: string; price: number; blurb: string }
export const UPGRADES: Upgrade[] = [
  { id: 'parasols', name: 'Beach parasols', emoji: '⛱️', price: 20, blurb: 'Shade by the counter: customers wait 15% longer.' },
  { id: 'tipjar', name: 'Seashell tip jar', emoji: '🐚', price: 15, blurb: 'Tips are 25% bigger.' },
  { id: 'paddle', name: 'Pro churn paddle', emoji: '🥄', price: 25, blurb: 'A wider sweet spot when you churn.' },
  { id: 'bigtubs', name: 'Big tubs', emoji: '🪣', price: 30, blurb: 'Every tub holds 4 more servings.' },
  { id: 'radio', name: 'Beach radio', emoji: '📻', price: 35, blurb: 'Music draws a crowd: 2 more customers a day.' },
];
export const UPGRADE_BY = Object.fromEntries(UPGRADES.map((u) => [u.id, u])) as Record<string, Upgrade>;

export interface DayRecord { day: number; earned: number; tips: number; served: number; perfect: number; walked: number; stars: number }

export interface ChallengeBest { best: number; stars: number }
/** The save version: 1 was the first parlour; 2 added levels, stickers, supplies, decor and challenges. */
export const SAVE_V = 2;

export interface IceSave {
  v: 2;
  /** the day you're on (the next one to play) */
  day: number;
  best: number;
  earned: number;
  served: number;
  perfect: number;
  upgrades: string[];
  /** stations opened early with money */
  early: StationId[];
  inventions: Flavour[];
  visits: Record<string, number>;
  tubs: Record<string, Tub>;
  /** how many times each invention has been sold */
  sold: Record<string, number>;
  last: DayRecord | null;
  /* ---------- v2 ---------- */
  xp: number;
  stats: IceStats;
  /** sticker id → when it was earned */
  stickers: Record<string, number>;
  /** collection keys: 'f:flavour', 'k:station', 'x:special' */
  collection: string[];
  /** regular id → hearts (0–5) */
  hearts: Record<string, number>;
  reviews: Review[];
  /** decorations owned */
  decor: string[];
  /** decorations owned but put away */
  hidden: string[];
  theme: string;
  /** the season theme: 'auto' follows the calendar */
  season: 'auto' | Season;
  supplies: Supplies;
  challenges: Record<string, ChallengeBest>;
  /** the daily challenge played on `date` */
  daily: { date: string; best: number; stars: number } | null;
}

export const freshSave = (): IceSave => ({
  v: 2, day: 1, best: 0, earned: 0, served: 0, perfect: 0, upgrades: [], early: [], inventions: [], visits: {}, tubs: {}, sold: {}, last: null,
  xp: 0, stats: emptyStats(), stickers: {}, collection: [], hearts: {}, reviews: [], decor: ['theme-candy'], hidden: [], theme: 'theme-candy', season: 'auto',
  supplies: { ...START_SUPPLIES }, challenges: {}, daily: null,
});

const num = (x: unknown, lo = 0, hi = 1e7) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : lo);
const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const isColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

/** One invention from untrusted saved data, or null if it's broken. */
export function sanitizeInvention(x: unknown): Flavour | null {
  if (!x || typeof x !== 'object') return null;
  const f = x as Record<string, unknown>;
  const id = clean(f.id, 40);
  const name = clean(f.name, INVENT_NAME_MAX);
  const base = FLAVOURS.find((b) => b.id === f.base);
  if (!id.startsWith('inv-') || !name || !base) return null;
  const bits = Array.isArray(f.bits) ? f.bits.filter((b): b is string => typeof b === 'string' && !!MIXIN_BY[b]).slice(0, INVENT_MIXINS_MAX) : [];
  const ribbon = isColor(f.ribbon) ? f.ribbon : undefined;
  return makeInvention({ id, name, base: base.id, color: isColor(f.color) ? f.color : base.color, bits, ribbon, created: num(f.created) });
}

/** Builds an invention: its churn recipe is the base flavour's plus the mix-ins. */
export function makeInvention(o: { id: string; name: string; base: string; color: string; bits: string[]; ribbon?: string; created?: number }): Flavour {
  const base = FLAVOURS.find((b) => b.id === o.base) ?? FLAVOURS[0];
  const adds = [...base.adds, ...o.bits.map((b) => (ADD_BY[b] ? b : 'mix:' + b))].filter((a, i, all) => all.indexOf(a) === i);
  return { id: o.id, name: o.name, color: o.color, adds, day: 1, bits: o.bits, ...(o.ribbon ? { ribbon: o.ribbon } : {}), invented: true, base: base.id, created: o.created ?? Date.now() };
}

/** Is this a name you can give an invention? '' if fine, otherwise why not. */
export function nameProblem(name: string, others: readonly Flavour[], selfId = ''): string {
  const n = clean(name, 100);
  if (n.length < 2) return 'Give it a name (at least 2 letters).';
  if (n.length > INVENT_NAME_MAX) return `Keep it to ${INVENT_NAME_MAX} letters.`;
  const lower = n.toLowerCase();
  if ([...FLAVOURS, ...others].some((f) => f.id !== selfId && f.name.toLowerCase() === lower)) return 'There’s already a flavour with that name.';
  return '';
}

const NAME_A = ['Sea Foam', 'Sunset', 'Pier', 'Seashell', 'Lighthouse', 'Mermaid', 'Sandcastle', 'Rock Pool', 'Beach Hut', 'Tide'];
const NAME_B = ['Dream', 'Splash', 'Crunch', 'Swirl', 'Delight', 'Ripple', 'Wonder', 'Twist', 'Treasure', 'Breeze'];
/** A seaside name idea. */
export const nameIdea = (rnd: () => number = Math.random) => `${NAME_A[Math.floor(rnd() * NAME_A.length)]} ${NAME_B[Math.floor(rnd() * NAME_B.length)]}`;

/** Reads the save (from localStorage text), fixing or dropping anything broken. */
export function loadSave(raw: string | null): IceSave {
  const s = freshSave();
  if (!raw) return s;
  let x: Record<string, unknown>;
  try { x = JSON.parse(raw); } catch { return s; }
  if (!x || typeof x !== 'object') return s;
  s.day = Math.floor(num(x.day, 1, 9999));
  s.best = num(x.best);
  s.earned = num(x.earned);
  s.served = Math.floor(num(x.served));
  s.perfect = Math.floor(num(x.perfect));
  s.upgrades = Array.isArray(x.upgrades) ? x.upgrades.filter((u): u is string => typeof u === 'string' && !!UPGRADE_BY[u]) : [];
  s.early = Array.isArray(x.early) ? x.early.filter((u): u is StationId => typeof u === 'string' && !!STATION_BY[u as StationId]) : [];
  s.inventions = (Array.isArray(x.inventions) ? x.inventions : []).map(sanitizeInvention).filter((f): f is Flavour => !!f).slice(0, INVENT_MAX);
  const v = x.visits && typeof x.visits === 'object' ? x.visits as Record<string, unknown> : {};
  for (const [k, n] of Object.entries(v)) s.visits[clean(k, 20)] = Math.floor(num(n, 0, 9999));
  const sold = x.sold && typeof x.sold === 'object' ? x.sold as Record<string, unknown> : {};
  for (const [k, n] of Object.entries(sold)) s.sold[clean(k, 40)] = Math.floor(num(n, 0, 99999));
  const ids = new Set([...FLAVOURS.map((f) => f.id), ...s.inventions.map((f) => f.id)]);
  const tubs = x.tubs && typeof x.tubs === 'object' ? x.tubs as Record<string, unknown> : {};
  for (const [k, t] of Object.entries(tubs)) {
    if (!ids.has(k) || !t || typeof t !== 'object') continue;
    const tt = t as Record<string, unknown>;
    const tex = tt.tex === 'runny' || tt.tex === 'icy' ? tt.tex : 'creamy';
    const n = Math.floor(num(tt.n, 0, 99));
    if (n > 0) s.tubs[k] = { n, tex };
  }
  if (x.v === 2) readV2(s, x);
  else migrateV1(s);
  return s;
}

const obj = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {});
/** v1 saves: turn what you'd done into XP, stats, hearts and stickers, and stock the shelves. */
function migrateV1(s: IceSave) {
  s.xp = Math.round(s.served * 5 + s.perfect * 3 + (s.day - 1) * 10);
  s.stats = { ...emptyStats(), served: s.served, perfect: s.perfect, days: s.day - 1, earned: s.earned };
  for (const [k, n] of Object.entries(s.visits)) s.hearts[k] = Math.min(3, n);
  if (s.inventions.length) s.collection = s.inventions.map((f) => 'f:' + f.id);
  s.stickers = awardStickers(s, 0).save.stickers;
}
function readV2(s: IceSave, x: Record<string, unknown>) {
  s.xp = Math.floor(num(x.xp));
  const st = obj(x.stats);
  s.stats = Object.fromEntries(Object.keys(emptyStats()).map((k) => [k, num(st[k])])) as unknown as IceStats;
  for (const [k, t] of Object.entries(obj(x.stickers))) s.stickers[clean(k, 30)] = num(t, 0, 1e14);
  s.collection = Array.isArray(x.collection) ? [...new Set(x.collection.filter((c): c is string => typeof c === 'string').map((c) => clean(c, 50)))].slice(0, 400) : [];
  for (const [k, h] of Object.entries(obj(x.hearts))) s.hearts[clean(k, 20)] = Math.floor(num(h, 0, 5));
  s.reviews = (Array.isArray(x.reviews) ? x.reviews : []).slice(0, 16).map(obj).filter((r) => typeof r.text === 'string')
    .map((r) => ({ name: clean(r.name, 30) || 'Someone', stars: Math.floor(num(r.stars, 0, 3)), text: clean(r.text, 120), day: Math.floor(num(r.day, 1, 9999)), ...(r.critic ? { critic: true } : {}) }));
  const decor = Array.isArray(x.decor) ? x.decor.filter((d): d is string => typeof d === 'string' && !!DECOR_BY[d]) : [];
  s.decor = [...new Set(['theme-candy', ...decor])];
  s.hidden = Array.isArray(x.hidden) ? x.hidden.filter((d): d is string => typeof d === 'string' && s.decor.includes(d)) : [];
  s.theme = typeof x.theme === 'string' && s.decor.includes(x.theme) && DECOR_BY[x.theme].slot === 'theme' ? x.theme : 'theme-candy';
  s.season = typeof x.season === 'string' && (x.season === 'auto' || SEASON_BY[x.season as Season]) ? x.season as IceSave['season'] : 'auto';
  const sup = obj(x.supplies);
  for (const u of SUPPLIES) s.supplies[u.id] = Math.floor(num(sup[u.id] ?? START_SUPPLIES[u.id], 0, 999));
  for (const [k, c] of Object.entries(obj(x.challenges))) { const cc = obj(c); s.challenges[clean(k, 20)] = { best: num(cc.best), stars: Math.floor(num(cc.stars, 0, 3)) }; }
  const d = obj(x.daily);
  s.daily = typeof d.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? { date: d.date, best: num(d.best), stars: Math.floor(num(d.stars, 0, 3)) } : null;
}

/* ---------- what's open ---------- */

export const hasUpgrade = (s: IceSave, id: string) => s.upgrades.includes(id);
export const stationOpen = (s: IceSave, id: StationId) => STATION_BY[id].day <= s.day || s.early.includes(id);
export const openStations = (s: IceSave): StationId[] => STATIONS.filter((x) => stationOpen(s, x.id)).map((x) => x.id);

/** Today's menu: open stations, flavours on the board (built-ins plus inventions) and the extras unlocked so far. */
export function menuFor(s: IceSave, season?: Season): Menu {
  const d = s.day;
  const lv = levelOf(s.xp ?? 0).n;
  return {
    stations: SERVE_STATIONS.filter((id) => stationOpen(s, id)) as ServeStation[],
    flavours: [...avail(FLAVOURS, d), ...FLAVOURS.filter((f) => (f.level && f.level <= lv) || (season && f.season === season)), ...s.inventions],
    sauces: avail(SAUCES, d), crunch: avail(CRUNCH, d), shells: avail(SHELLS, d), syrups: avail(SYRUPS, d), juices: avail(JUICES, d), soft: avail(SOFT_MIXES, d), shakeTops: avail(SHAKE_TOPS, d),
  };
}

/* ---------- tubs ---------- */

export const servingsLeft = (s: IceSave, f: string) => s.tubs[f]?.n ?? 0;
/** A fresh tub replaces whatever was left of the old one (the old bit gets mixed in). */
export function fillTub(s: IceSave, f: string, n: number, tex: ChurnTexture): IceSave {
  return { ...s, tubs: { ...s.tubs, [f]: { n: servingsLeft(s, f) + n, tex } } };
}
/** Take servings from a tub; null if there aren't enough. */
export function takeFromTub(s: IceSave, f: string, k = 1): IceSave | null {
  const t = s.tubs[f];
  if (!t || t.n < k) return null;
  const tubs = { ...s.tubs };
  if (t.n - k > 0) tubs[f] = { ...t, n: t.n - k };
  else delete tubs[f];
  return { ...s, tubs };
}

/* ---------- inventing ---------- */

export function saveInvention(s: IceSave, f: Flavour): IceSave | null {
  const exists = s.inventions.some((x) => x.id === f.id);
  if (!exists && s.inventions.length >= INVENT_MAX) return null;
  if (nameProblem(f.name, s.inventions, f.id)) return null;
  return { ...s, inventions: exists ? s.inventions.map((x) => (x.id === f.id ? f : x)) : [...s.inventions, f] };
}
export function dropInvention(s: IceSave, id: string): IceSave {
  const tubs = { ...s.tubs };
  delete tubs[id];
  return { ...s, inventions: s.inventions.filter((x) => x.id !== id), tubs };
}
export const randomColor = (rnd: () => number = Math.random) => LAB_COLORS[Math.floor(rnd() * LAB_COLORS.length)];
export const swirlColor = (id: string | null) => (id ? SWIRL_BY[id]?.color : undefined);

/* ---------- buying ---------- */

/** What it costs to buy something ('up:' upgrade or 'st:' station), or 0 if it can't be bought. */
export function priceOf(s: IceSave, what: string): number {
  if (what.startsWith('up:')) { const u = UPGRADE_BY[what.slice(3)]; return u && !hasUpgrade(s, u.id) ? u.price : 0; }
  if (what.startsWith('st:')) { const st = STATION_BY[what.slice(3) as StationId]; return st && !stationOpen(s, st.id) ? st.price : 0; }
  return 0;
}
export function applyPurchase(s: IceSave, what: string): IceSave {
  if (what.startsWith('up:')) return { ...s, upgrades: [...s.upgrades, what.slice(3)] };
  if (what.startsWith('st:')) return { ...s, early: [...s.early, what.slice(3) as StationId] };
  return s;
}

/* ---------- the day ---------- */

export type GuestState = 'coming' | 'waiting' | 'done' | 'left';
export interface Guest { order: Order; state: GuestState; /** patience left (seconds) */ left: number }
export interface Served { order: Order; stars: number; score: number; pay: number; tip: number; walked: boolean; secs: number }
export interface DayState {
  day: number;
  guests: Guest[];
  /** seconds until the next customer walks in */
  nextIn: number;
  served: Served[];
  clock: number;
  over: boolean;
  /** customers [start, end) come in a rush */
  rush?: [number, number];
  /** how many can queue (3 by default; 2 more in the rush) */
  cap?: number;
  /** a fixed gap between customers (challenges) */
  gap?: number;
}
export const MAX_WAITING = 3;
/** Seconds between customers: busier later in the day. */
export const arrivalGap = (i: number, rnd: () => number = Math.random) => Math.max(6, 16 - i * 0.6) + rnd() * 6;

export function startDay(day: number, orders: Order[], o: { rush?: [number, number]; cap?: number; gap?: number } = {}): DayState {
  return { day, guests: orders.map((order) => ({ order, state: 'coming', left: order.patience })), nextIn: 2, served: [], clock: 0, over: !orders.length, ...o };
}
/** Is the rush on (the next customer to come is in the rush window, or rush customers are queuing)? */
export function inRush(d: DayState): boolean {
  if (!d.rush || d.rush[0] >= d.rush[1]) return false;
  const coming = d.guests.findIndex((g) => g.state === 'coming');
  const queued = d.guests.some((g, i) => g.state === 'waiting' && i >= d.rush![0] && i < d.rush![1]);
  return queued || (coming >= d.rush[0] && coming < d.rush[1] && coming > 0 && d.guests[d.rush[0] - 1]?.state !== 'coming');
}
export const waiting = (d: DayState) => d.guests.filter((g) => g.state === 'waiting');
export const front = (d: DayState) => waiting(d)[0];

export interface TickEvent { type: 'arrive' | 'leave'; guest: Guest }
/**
 * Time passes: the next customer may come in (if there's room) and everyone waiting loses patience
 * (the one at the front, who you're serving, a bit faster). Anyone out of patience walks out.
 */
export function tickDay(d: DayState, dt: number, rnd: () => number = Math.random, drain = 1): { d: DayState; events: TickEvent[] } {
  if (d.over || dt <= 0) return { d, events: [] };
  const events: TickEvent[] = [];
  let guests = d.guests;
  let nextIn = d.nextIn - dt;
  const inLine = guests.filter((g) => g.state === 'waiting').length;
  const comingAt = guests.findIndex((g) => g.state === 'coming');
  const rushing = !!d.rush && comingAt >= d.rush[0] && comingAt < d.rush[1];
  const cap = (d.cap ?? MAX_WAITING) + (rushing ? 2 : 0);
  if (nextIn <= 0 && comingAt >= 0 && inLine < cap) {
    guests = guests.map((g, i) => (i === comingAt ? { ...g, state: 'waiting' } : g));
    events.push({ type: 'arrive', guest: guests[comingAt] });
    const nextRush = !!d.rush && comingAt + 1 >= d.rush[0] && comingAt + 1 < d.rush[1];
    nextIn = d.gap ?? (nextRush ? 1.5 + rnd() * 2 : arrivalGap(comingAt, rnd));
  } else if (nextIn <= 0 && inLine === 0 && comingAt >= 0) nextIn = 0;
  let firstSeen = false;
  const served = d.served.slice();
  guests = guests.map((g) => {
    if (g.state !== 'waiting') return g;
    const rate = firstSeen ? 0.7 : 1;
    firstSeen = true;
    const left = g.left - dt * rate * drain;
    if (left > 0) return { ...g, left };
    const out: Guest = { ...g, state: 'left', left: 0 };
    events.push({ type: 'leave', guest: out });
    served.push({ order: g.order, stars: 0, score: 0, pay: 0, tip: 0, walked: true, secs: Math.round(g.order.patience) });
    return out;
  });
  const over = guests.every((g) => g.state === 'done' || g.state === 'left');
  return { d: { ...d, guests, nextIn: Math.max(0, nextIn), served, clock: d.clock + dt, over }, events };
}

/** You handed over an order. */
export function serveGuest(d: DayState, orderId: string, res: Omit<Served, 'order' | 'walked' | 'secs'>): DayState {
  const g = d.guests.find((x) => x.order.id === orderId);
  if (!g || g.state !== 'waiting') return d;
  const guests = d.guests.map((x) => (x === g ? { ...x, state: 'done' as const } : x));
  const served = [...d.served, { ...res, order: g.order, walked: false, secs: Math.round(g.order.patience - g.left) }];
  // the next customer doesn't keep you waiting long when the shop is empty
  const nextIn = guests.some((x) => x.state === 'waiting') ? d.nextIn : Math.min(d.nextIn, 2);
  return { ...d, guests, served, nextIn, over: guests.every((x) => x.state === 'done' || x.state === 'left') };
}

/** Close early: everyone still waiting or on their way goes home. */
export function closeDay(d: DayState): DayState {
  return { ...d, guests: d.guests.map((g) => (g.state === 'waiting' || g.state === 'coming' ? { ...g, state: 'left' } : g)), over: true };
}

export function dayRecord(d: DayState): DayRecord {
  const real = d.served.filter((x) => !x.walked);
  const earned = Math.round(d.served.reduce((a, x) => a + x.pay + x.tip, 0) * 100) / 100;
  const tips = Math.round(d.served.reduce((a, x) => a + x.tip, 0) * 100) / 100;
  const avg = d.served.length ? d.served.reduce((a, x) => a + x.stars, 0) / d.served.length : 0;
  return { day: d.day, earned, tips, served: real.length, perfect: real.filter((x) => x.stars === 3).length, walked: d.served.length - real.length, stars: Math.round(avg) };
}

/** After the day: totals, best, regulars' visits, inventions sold, and on to the next day. */
export function endDay(s: IceSave, d: DayState): IceSave {
  const r = dayRecord(d);
  const visits = { ...s.visits };
  const sold = { ...s.sold };
  for (const x of d.served) {
    if (x.walked) continue;
    if (x.order.regular) visits[x.order.regular] = (visits[x.order.regular] ?? 0) + 1;
    for (const f of s.inventions) if (JSON.stringify(x.order.items).includes(`"${f.id}"`)) sold[f.id] = (sold[f.id] ?? 0) + 1;
  }
  return {
    ...s, day: s.day + 1, best: Math.max(s.best, r.earned), earned: Math.round((s.earned + r.earned) * 100) / 100,
    served: s.served + r.served, perfect: s.perfect + r.perfect, visits, sold, last: r,
  };
}
