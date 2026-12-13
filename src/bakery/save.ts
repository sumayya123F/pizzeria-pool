// Bakery Bay's own progress, kept apart from the pizzeria's: its day, best scores, upgrades and regulars.
// Only the money is shared (the store's wallet). Small so the title screen can read it.
// v2 (levels, stickers, the book, challenges, pantry and decorations) reads v1 saves and keeps their progress.
import { PANTRY_IDS, PANTRY_MAX, fullPantry, levelOf, xpFromDays, type Pantry, type Review } from './progress';

/** The storage key never changes: the version lives inside the save. */
export const SAVE_KEY = 'bb-save-v1';
export const SAVE_VERSION = 2;

export interface BakerySave {
  v: 2;
  /** the next day to play */
  day: number;
  /** best day's takings and stars */
  bestDay: number;
  bestStars: number;
  /** everything Bakery Bay has earned */
  earned: number;
  upgrades: string[];
  /** regulars' loyalty hearts (0–5) */
  hearts: Record<string, number>;
  /** regulars whose usual you know */
  known: string[];
  /** the last day someone ordered a birthday cake */
  lastBirthday: number;
  birthdays: number;
  /** Rosa's tips you've already seen */
  tips: string[];
  /* ----- v2 ----- */
  xp: number;
  /** the level you've seen the popup for */
  seenLevel: number;
  stickers: string[];
  /** everything you've made, by product (and seasonal dish) */
  made: Record<string, number>;
  /** how many times each regular has visited (their story so far) */
  visits: Record<string, number>;
  reviews: Review[];
  decor: { owned: string[]; placed: Record<string, string> };
  pantry: Pantry;
  /** best score and stars per challenge */
  challenges: Record<string, { best: number; stars: number }>;
  /** daily challenges played: date → stars */
  daily: Record<string, number>;
}

export const freshSave = (): BakerySave => ({
  v: 2, day: 1, bestDay: 0, bestStars: 0, earned: 0, upgrades: [], hearts: {}, known: [], lastBirthday: 0, birthdays: 0, tips: [],
  xp: 0, seenLevel: 1, stickers: [], made: {}, visits: {}, reviews: [], decor: { owned: ['aw-rasp'], placed: { awning: 'aw-rasp' } }, pantry: fullPantry(), challenges: {}, daily: {},
});

const num = (x: unknown, min = 0, max = 1e7) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : min);
const strs = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string' && s.length < 40))].slice(0, 100) : []);

/** Reads a save, ignoring anything broken or odd. */
export function parseSave(raw: string | null | undefined): BakerySave {
  const base = freshSave();
  if (!raw) return base;
  let o: Record<string, unknown>;
  try { o = JSON.parse(raw); } catch { return base; }
  if (!o || typeof o !== 'object') return base;
  const hearts: Record<string, number> = {};
  if (o.hearts && typeof o.hearts === 'object') for (const [k, v] of Object.entries(o.hearts as object)) if (typeof v === 'number' && k.length < 40) hearts[k] = Math.round(num(v, 0, 5));
  const v1 = o.v !== 2;
  const day = Math.floor(num(o.day, 1, 9999));
  const earned = Math.round(num(o.earned) * 100) / 100;
  // v1 → v2: the days you've played become XP, the pantry starts full
  const xp = v1 ? xpFromDays(day, earned) : Math.floor(num(o.xp, 0, 1e7));
  const pantry = fullPantry();
  if (!v1 && o.pantry && typeof o.pantry === 'object') for (const i of PANTRY_IDS) pantry[i] = Math.floor(num((o.pantry as Record<string, unknown>)[i], 0, PANTRY_MAX));
  const decorO = (o.decor && typeof o.decor === 'object' ? o.decor : {}) as Record<string, unknown>;
  const owned = [...new Set(['aw-rasp', ...strs(decorO.owned)])];
  const placed = numMap(decorO.placed, (x) => (typeof x === 'string' && owned.includes(x) ? x : undefined));
  return {
    v: 2,
    day: Math.floor(num(o.day, 1, 9999)),
    bestDay: Math.round(num(o.bestDay) * 100) / 100,
    bestStars: Math.floor(num(o.bestStars, 0, 999)),
    earned: Math.round(num(o.earned) * 100) / 100,
    upgrades: strs(o.upgrades),
    hearts,
    known: strs(o.known),
    lastBirthday: Math.floor(num(o.lastBirthday, 0, 9999)),
    birthdays: Math.floor(num(o.birthdays, 0, 9999)),
    tips: strs(o.tips),
    xp,
    seenLevel: v1 ? levelOf(xp) : Math.floor(num(o.seenLevel, 1, 99)),
    stickers: strs(o.stickers),
    made: numMap(o.made, (x) => (typeof x === 'number' ? Math.floor(num(x, 0, 1e6)) : undefined)),
    visits: numMap(o.visits, (x) => (typeof x === 'number' ? Math.floor(num(x, 0, 1e4)) : undefined)),
    reviews: Array.isArray(o.reviews) ? (o.reviews as Record<string, unknown>[]).filter((r) => r && typeof r.text === 'string' && typeof r.name === 'string').slice(0, 12)
      .map((r) => ({ name: String(r.name).slice(0, 40), text: String(r.text).slice(0, 160), stars: Math.floor(num(r.stars, 0, 3)), day: Math.floor(num(r.day, 0, 9999)), critic: r.critic === true || undefined })) : [],
    decor: { owned, placed: { awning: 'aw-rasp', ...placed } },
    pantry,
    challenges: numMap(o.challenges, (x) => (x && typeof x === 'object' ? { best: num((x as Record<string, unknown>).best, -1e6, 1e6), stars: Math.floor(num((x as Record<string, unknown>).stars, 0, 3)) } : undefined)),
    daily: numMap(o.daily, (x) => (typeof x === 'number' ? Math.floor(num(x, 0, 3)) : undefined)),
  };
}

function numMap<T>(x: unknown, f: (v: unknown) => T | undefined): Record<string, T> {
  const out: Record<string, T> = {};
  if (!x || typeof x !== 'object' || Array.isArray(x)) return out;
  for (const [k, v] of Object.entries(x as object).slice(0, 200)) { if (k.length > 40) continue; const y = f(v); if (y !== undefined) out[k] = y; }
  return out;
}

export function loadSave(): BakerySave {
  try { return parseSave(window.localStorage.getItem(SAVE_KEY)); } catch { return freshSave(); }
}
export function writeSave(s: BakerySave) {
  try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}

/** The day is over: on to the next one, keeping the bests, the regulars and what you learned. */
export function endDay(s: BakerySave, r: { total: number; stars: number; birthday: boolean; hearts: Record<string, number>; known: string[] }): BakerySave & { newBest: boolean } {
  const newBest = r.total > s.bestDay;
  return {
    ...s,
    day: s.day + 1,
    bestDay: Math.max(s.bestDay, Math.round(r.total * 100) / 100),
    bestStars: Math.max(s.bestStars, r.stars),
    earned: Math.round((s.earned + r.total) * 100) / 100,
    hearts: { ...r.hearts },
    known: [...new Set([...s.known, ...r.known])],
    lastBirthday: r.birthday ? s.day : s.lastBirthday,
    birthdays: s.birthdays + (r.birthday ? 1 : 0),
    newBest,
  };
}

/** Buy an upgrade, if you have the money and don't own it. Returns the new save, or null. */
export function buyUpgrade(s: BakerySave, id: string, price: number, wallet: number): BakerySave | null {
  if (s.upgrades.includes(id) || price > wallet) return null;
  return { ...s, upgrades: [...s.upgrades, id] };
}
