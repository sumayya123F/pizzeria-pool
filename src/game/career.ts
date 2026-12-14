// Your job ladder: in every shop you climb from Trainee to Manager as the shop levels up (its own levels decide
// what opens: recipes, tools, customers). Each new rank comes with a promotion bonus to collect, once.
// Loaded only when you look (it reads every shop's save).

import { lsGet } from '../lib/storage';
import { LEVELS as PIZZA_LEVELS, levelOf as pizzaLevel } from './kitchen';
import { SAVE_KEY as BAKERY_KEY, parseSave as parseBakery } from '../bakery/save';
import { LEVELS as BAKERY_UNLOCKS, MAX_LEVEL as BAKERY_MAX, levelOf as bakeryLevel, levelProgress as bakeryProgress } from '../bakery/progress';
import { SAVE_KEY as ICE_KEY, loadSave as loadIce } from '../icecream/parlour';
import { LEVELS as ICE_LEVELS, levelOf as iceLevel, levelProgress as iceProgress } from '../icecream/progress';
import { SALON_KEY } from '../salon/look';
import { LEVELS as SALON_LEVELS, levelOf as salonLevel, levelProgress as salonProgress, loadSalon } from '../salon/progress';
import { CAFE_KEY, loadCafe } from '../cafe/save';
import { LEVELS as CAFE_LEVELS, levelOf as cafeLevel, levelProgress as cafeProgress } from '../cafe/menu';

export const RANKS = [
  { name: 'Trainee', emoji: '🧢' },
  { name: 'Helper', emoji: '🙋' },
  { name: 'Junior', emoji: '⭐' },
  { name: 'Senior', emoji: '🌟' },
  { name: 'Supervisor', emoji: '📋' },
  { name: 'Manager', emoji: '👑' },
] as const;

/** Your rank (0 Trainee … 5 Manager) from a shop's level out of its top level. */
export function rankOf(level: number, max: number): number {
  if (level >= max) return RANKS.length - 1;
  return Math.max(0, Math.min(RANKS.length - 2, Math.floor(((level - 1) / Math.max(1, max - 1)) * (RANKS.length - 1))));
}
/** The promotion bonus for reaching a rank. */
export const promotionPay = (rank: number) => ({ cash: rank * 5, rep: rank * 2 });

export interface CareerLine {
  biz: string;
  level: number; max: number;
  /** 0–1 of the way to the next level */
  frac: number;
  /** the level's name in the shop (e.g. "Pier Kiosk") */
  title: string;
  rank: number;
  /** what the next level opens, if there is one */
  next: string | null;
}

const line = (biz: string, level: number, max: number, frac: number, title: string, next: string | null): CareerLine => ({ biz, level, max, frac: Math.max(0, Math.min(1, frac)), title, rank: rankOf(level, max), next });

/** Where you are in every shop. Pizzeria Pool's level comes from your chef points. */
export function career(pizzaRep: number): CareerLine[] {
  const p = pizzaLevel(pizzaRep), pn = PIZZA_LEVELS.find((l) => l.at > pizzaRep) ?? null;
  const out = [line('pizzeria', p.n, PIZZA_LEVELS.length, pn ? (pizzaRep - p.at) / (pn.at - p.at) : 1, p.name, pn ? pn.perk : null)];

  const b = parseBakery(lsGet(BAKERY_KEY)), bl = bakeryLevel(b.xp), bu = BAKERY_UNLOCKS.find((u) => u.level === bl + 1);
  out.push(line('bakery', bl, BAKERY_MAX, bakeryProgress(b.xp).frac, `Level ${bl}`, bu ? `${bu.emoji} ${bu.title}: ${bu.desc}` : null));

  const i = loadIce(lsGet(ICE_KEY)), il = iceLevel(i.xp), inx = ICE_LEVELS.find((l) => l.n === il.n + 1);
  out.push(line('icecream', il.n, ICE_LEVELS.length, iceProgress(i.xp), il.name, inx ? inx.unlock : null));

  const s = loadSalon(lsGet(SALON_KEY)), sl = salonLevel(s.xp), snx = SALON_LEVELS.find((l) => l.n === sl.n + 1);
  out.push(line('salon', sl.n, SALON_LEVELS.length, salonProgress(s.xp), sl.name, snx ? snx.unlock : null));

  const c = loadCafe(lsGet(CAFE_KEY)), cl = cafeLevel(c.xp), cnx = CAFE_LEVELS.find((l) => l.n === cl.n + 1);
  out.push(line('cafe', cl.n, CAFE_LEVELS.length, cafeProgress(c.xp), cl.name, cnx ? cnx.unlock : null));
  return out;
}
