// Latte Lagoon's own progress, kept apart from the other shops: its day, XP, upgrades, supplies, decorations,
// stickers, regulars, reviews, challenge bests and what you've made. Only money is shared (the wallet).
// Small and dependency-free so the title screen can read the day without loading the café.

export const CAFE_KEY = 'pp-cafe';
export const SAVE_VERSION = 2;

export const SUPPLY_IDS = ['beans', 'milk', 'oat', 'cups', 'choc', 'tea', 'fruit', 'bread', 'pastries'] as const;
export type SupplyId = (typeof SUPPLY_IDS)[number];

export interface Review { who: string; stars: number; text: string; day: number; critic?: boolean }
export interface RegularSave { visits: number; hearts: number }
export interface ChallengeBest { best: number; stars: number }

/** Running totals for stickers and the book. */
export interface CafeStats {
  served: number; perfect: number; streak: number; bestStreak: number; walkouts: number; perfectShots: number;
  rushes: number; chores: number; fixes: number; remembered: number; families: number; criticStars: number;
  events: number; bestDayTotal: number; challengeStars: number; dailies: number; artBest: number;
}
export const emptyStats = (): CafeStats => ({
  served: 0, perfect: 0, streak: 0, bestStreak: 0, walkouts: 0, perfectShots: 0, rushes: 0, chores: 0, fixes: 0, remembered: 0,
  families: 0, criticStars: 0, events: 0, bestDayTotal: 0, challengeStars: 0, dailies: 0, artBest: 0,
});

export interface CafeSave {
  v: 2;
  /** the next day to play */
  day: number;
  xp: number;
  best: number;
  earned: number;
  upgrades: string[];
  decor: string[];
  /** the wall theme */
  theme: string;
  /** 'auto' follows the calendar */
  season: string;
  stickers: string[];
  regulars: Record<string, RegularSave>;
  reviews: Review[];
  supplies: Record<SupplyId, number>;
  /** 'drink:latte', 'art:heart', 'food:toastie' → how many */
  made: Record<string, number>;
  challenges: Record<string, ChallengeBest>;
  /** the daily challenge: date (yyyy-mm-dd) → best */
  daily: Record<string, ChallengeBest>;
  stats: CafeStats;
}

/** What a new café starts with in the cupboard. */
export const START_SUPPLIES: Record<SupplyId, number> = { beans: 14, milk: 10, oat: 6, cups: 10, choc: 5, tea: 6, fruit: 8, bread: 4, pastries: 6 };

export const freshCafe = (): CafeSave => ({
  v: 2, day: 1, xp: 0, best: 0, earned: 0, upgrades: [], decor: [], theme: 'lagoon', season: 'auto', stickers: [], regulars: {}, reviews: [],
  supplies: { ...START_SUPPLIES }, made: {}, challenges: {}, daily: {}, stats: emptyStats(),
});

const num = (x: unknown, min = 0, max = 1e7) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, x)) : min);
const strs = (x: unknown) => (Array.isArray(x) ? [...new Set(x.filter((s): s is string => typeof s === 'string' && s.length < 40))].slice(0, 100) : []);
const str = (x: unknown, d: string) => (typeof x === 'string' && x.length < 40 ? x : d);
const obj = (x: unknown): Record<string, unknown> => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const bests = (x: unknown) => {
  const out: Record<string, ChallengeBest> = {};
  for (const [k, v] of Object.entries(obj(x)).slice(0, 400)) if (k.length < 40) out[k] = { best: num(obj(v).best), stars: Math.floor(num(obj(v).stars, 0, 3)) };
  return out;
};

/**
 * Reads a save, fixing anything odd. Version 1 saves (the first café: just the day, best day, earnings, perfect
 * drinks and upgrades) are brought over: their XP comes from the perfect drinks and days played, and the cupboard is full.
 */
export function loadCafe(raw: string | null | undefined): CafeSave {
  const base = freshCafe();
  if (!raw) return base;
  let o: Record<string, unknown>;
  try { o = obj(JSON.parse(raw)); } catch { return base; }
  const day = Math.floor(num(o.day, 1, 9999));
  const stats = { ...emptyStats() };
  for (const k of Object.keys(stats) as (keyof CafeStats)[]) stats[k] = num(obj(o.stats)[k]);
  if (o.v !== 2) {
    // version 1: { day, best, earned, perfect, served?, upgrades?, regulars?: { id: visits } }
    stats.perfect = Math.floor(num(o.perfect));
    stats.served = Math.floor(num(o.served, stats.perfect));
    const regs: Record<string, RegularSave> = {};
    for (const [k, v] of Object.entries(obj(o.regulars))) if (k.length < 40 && typeof v === 'number') regs[k] = { visits: Math.floor(num(v, 0, 999)), hearts: Math.min(5, Math.floor(num(v, 0, 999) / 2)) };
    return { ...base, day, best: num(o.best), earned: Math.round(num(o.earned) * 100) / 100, upgrades: strs(o.upgrades), regulars: regs, xp: stats.perfect * 3 + (day - 1) * 6, stats };
  }
  const supplies = { ...START_SUPPLIES };
  for (const id of SUPPLY_IDS) if (typeof obj(o.supplies)[id] === 'number') supplies[id] = Math.floor(num(obj(o.supplies)[id], 0, 999));
  const regulars: Record<string, RegularSave> = {};
  for (const [k, v] of Object.entries(obj(o.regulars))) if (k.length < 40) regulars[k] = { visits: Math.floor(num(obj(v).visits, 0, 9999)), hearts: Math.floor(num(obj(v).hearts, 0, 5)) };
  const made: Record<string, number> = {};
  for (const [k, v] of Object.entries(obj(o.made)).slice(0, 200)) if (k.length < 40) made[k] = Math.floor(num(v));
  const reviews: Review[] = (Array.isArray(o.reviews) ? o.reviews : []).slice(0, 12).map((r) => obj(r)).filter((r) => typeof r.text === 'string')
    .map((r) => ({ who: str(r.who, 'Someone'), stars: Math.floor(num(r.stars, 0, 3)), text: String(r.text).slice(0, 160), day: Math.floor(num(r.day, 1)), ...(r.critic ? { critic: true } : {}) }));
  return {
    v: 2, day, xp: Math.floor(num(o.xp)), best: num(o.best), earned: Math.round(num(o.earned) * 100) / 100, upgrades: strs(o.upgrades), decor: strs(o.decor),
    theme: str(o.theme, 'lagoon'), season: str(o.season, 'auto'), stickers: strs(o.stickers), regulars, reviews, supplies, made,
    challenges: bests(o.challenges), daily: bests(o.daily), stats,
  };
}

/** The day you're on, for the title screen. */
export const cafeDay = (raw: string | null | undefined) => loadCafe(raw).day;
