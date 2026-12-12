// The player's saved progress for the shop game: reputation, stats, stickers, recipe book,
// regulars' loyalty and how the shop is decorated. Kept in localStorage, read defensively.
import { lsGet, lsSet } from '../lib/storage';
import { emptyStats, MAX_HEARTS, type Season, type Stats } from './kitchen';
import { sanitizeMenu, sanitizeReviews, type MenuPizza, type Review } from './menu';

export const PROFILE_KEY = 'pp-profile';

export interface Profile {
  /** reputation: every star ever earned in the shop */
  rep: number;
  stats: Stats;
  /** achievement id → when it was earned (ms) */
  achievements: Record<string, number>;
  /** recipe book entries found ('combo:aloha', 'pizza:margherita') */
  recipes: string[];
  /** regular id → loyalty hearts (0–5) */
  hearts: Record<string, number>;
  /** regular id → times they've visited */
  visits: Record<string, number>;
  /** shop theme; 'auto' follows the calendar */
  season: Season | 'auto';
  /** owned decorations the player chose to hide */
  hidden: string[];
  /** the order of the toys and flowers on the counter */
  counterOrder: string[];
  /** sound effects on/off; null = not chosen yet */
  sound: boolean | null;
  /** your own pizzas on the menu board */
  menu: MenuPizza[];
  /** what customers said about their visit, newest last */
  reviews: Review[];
}

export const emptyProfile = (): Profile => ({
  rep: 0, stats: emptyStats(), achievements: {}, recipes: [], hearts: {}, visits: {}, season: 'auto', hidden: [], counterOrder: [], sound: null, menu: [], reviews: [],
});

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 200) : []);
const nums = (v: unknown, max = Infinity) => {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object') for (const [k, n] of Object.entries(v)) if (typeof n === 'number' && Number.isFinite(n)) out[k] = Math.max(0, Math.min(max, n));
  return out;
};

/** Reads the saved profile, filling in anything missing or broken with defaults. */
export function loadProfile(): Profile {
  const base = emptyProfile();
  let raw: Record<string, unknown> = {};
  try { raw = JSON.parse(lsGet(PROFILE_KEY) || '{}') ?? {}; } catch { return base; }
  if (!raw || typeof raw !== 'object') return base;
  const st = (raw.stats && typeof raw.stats === 'object' ? raw.stats : {}) as Record<string, unknown>;
  const stats = { ...base.stats };
  for (const k of Object.keys(stats) as (keyof Stats)[]) stats[k] = Math.max(0, num(st[k]));
  const season = raw.season;
  return {
    rep: Math.max(0, num(raw.rep)),
    stats,
    achievements: nums(raw.achievements),
    recipes: strs(raw.recipes),
    hearts: nums(raw.hearts, MAX_HEARTS),
    visits: nums(raw.visits),
    season: season === 'none' || season === 'winter' || season === 'spring' || season === 'summer' || season === 'halloween' ? season : 'auto',
    hidden: strs(raw.hidden),
    counterOrder: strs(raw.counterOrder),
    sound: typeof raw.sound === 'boolean' ? raw.sound : null,
    menu: sanitizeMenu(raw.menu),
    reviews: sanitizeReviews(raw.reviews),
  };
}

export const saveProfile = (p: Profile) => lsSet(PROFILE_KEY, JSON.stringify(p));
