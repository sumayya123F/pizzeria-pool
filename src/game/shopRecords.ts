// Reviews and challenge scores from every shop you run, read from each shop's own save, for the board and the
// trophy shelf at home (components/room). Pizzeria Pool keeps its own (the profile and Chef Challenges); the
// others are here. Loaded only when you look (it pulls in each shop's save code).

import { lsGet } from '../lib/storage';
import { SAVE_KEY as BAKERY_KEY, parseSave as parseBakery } from '../bakery/save';
import { CHALLENGES as BAKERY_CH } from '../bakery/challenges';
import { SAVE_KEY as ICE_KEY, loadSave as loadIce } from '../icecream/parlour';
import { CHALLENGES as ICE_CH } from '../icecream/challenges';
import { SALON_KEY } from '../salon/look';
import { levelOf as salonLevel, loadSalon } from '../salon/progress';
import { CHALLENGES as SALON_CH } from '../salon/challenges';
import { CAFE_KEY, loadCafe } from '../cafe/save';
import { CHALLENGES as CAFE_CH } from '../cafe/day';

/** One review, the same shape for every shop (stars out of 3). */
export interface ShopReview { name: string; stars: number; text: string; day: number; critic?: boolean }
/** One challenge and your best go at it. */
export interface ShopChallenge {
  id: string; name: string; emoji: string; blurb: string; unit: string;
  /** your best score, null if you haven't played it */
  best: number | null;
  stars: number;
  /** why you can't play it yet */
  locked?: string;
}
export interface ShopRecords { reviews: ShopReview[]; challenges: ShopChallenge[] }

const stars3 = (n: unknown) => Math.max(0, Math.min(3, Math.round(Number(n) || 0)));

/** The reviews and challenges for one of your shops (not the pizzeria, which keeps its own). */
export function shopRecords(biz: string): ShopRecords {
  switch (biz) {
    case 'bakery': {
      const s = parseBakery(lsGet(BAKERY_KEY));
      return {
        reviews: s.reviews.map((r) => ({ name: r.name, stars: stars3(r.stars), text: r.text, day: r.day, critic: r.critic })),
        challenges: BAKERY_CH.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, blurb: c.goal, unit: c.unit, best: s.challenges[c.id]?.best ?? null, stars: s.challenges[c.id]?.stars ?? 0 })),
      };
    }
    case 'icecream': {
      const s = loadIce(lsGet(ICE_KEY));
      return {
        reviews: s.reviews.map((r) => ({ name: r.name, stars: stars3(r.stars), text: r.text, day: r.day, critic: r.critic })),
        challenges: ICE_CH.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, blurb: c.blurb, unit: c.unit, best: s.challenges[c.id]?.best ?? null, stars: s.challenges[c.id]?.stars ?? 0 })),
      };
    }
    case 'salon': {
      const s = loadSalon(lsGet(SALON_KEY));
      const lv = salonLevel(s.xp).n;
      return {
        reviews: s.reviews.map((r) => ({ name: r.who, stars: stars3(r.stars), text: r.text, day: r.day, critic: r.critic })),
        challenges: SALON_CH.map((c) => ({
          id: c.id, name: c.title, emoji: c.emoji, blurb: c.blurb, unit: c.unit,
          best: c.id in s.challengeBest ? s.challengeBest[c.id] : null, stars: s.challengeStars[c.id] ?? 0,
          ...(lv < c.level ? { locked: `Opens at salon level ${c.level}` } : {}),
        })),
      };
    }
    case 'cafe': {
      const s = loadCafe(lsGet(CAFE_KEY));
      return {
        reviews: s.reviews.map((r) => ({ name: r.who, stars: stars3(r.stars), text: r.text, day: r.day, critic: r.critic })),
        challenges: CAFE_CH.map((c) => ({ id: c.id, name: c.name, emoji: c.emoji, blurb: c.blurb, unit: c.unit, best: s.challenges[c.id]?.best ?? null, stars: s.challenges[c.id]?.stars ?? 0 })),
      };
    }
    default:
      return { reviews: [], challenges: [] };
  }
}
