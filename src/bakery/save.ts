// Bakery Bay's own progress, kept apart from the pizzeria's: its day, best scores, upgrades and regulars.
// Only the money is shared (the store's wallet). Small and dependency-free so the title screen can read it.

export const SAVE_KEY = 'bb-save-v1';

export interface BakerySave {
  v: 1;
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
}

export const freshSave = (): BakerySave => ({ v: 1, day: 1, bestDay: 0, bestStars: 0, earned: 0, upgrades: [], hearts: {}, known: [], lastBirthday: 0, birthdays: 0, tips: [] });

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
  return {
    v: 1,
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
  };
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
