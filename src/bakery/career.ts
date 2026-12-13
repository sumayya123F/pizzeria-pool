// Where a day (or a challenge) meets the long game: XP, stickers, reviews, regulars' visits and what you've made.
// Pure functions over the save and a finished DayState.
import type { Rnd } from '../lib/svg';
import { REGULARS, summary, type DayState, type DaySummary } from './day';
import { SEASONS, XP, careBonus, dayStars, keepReviews, levelOf, newStickers, reviewText, type Review, type Sticker, type StickerCtx } from './progress';
import { PRODUCTS, type ProductId } from './recipes';
import { endDay, type BakerySave } from './save';

/** Everything the sticker rules look at, from a day (if any) and the save. */
export function stickerCtx(s: BakerySave, d?: DayState | null, extraXp = 0): StickerCtx {
  const st = d?.stats;
  const sum = d ? summary(d) : null;
  const ch = Object.values(s.challenges);
  return {
    perfects: st?.perfects ?? 0, bestCombo: st?.bestCombo ?? 0, served: sum?.served ?? 0, walkouts: sum?.walkouts ?? 0, rushServed: st?.rushServed ?? 0, rushWalkouts: st?.rushWalkouts ?? 0,
    golden: st?.golden ?? 0, burnt: d?.burnt ?? 0, takings: sum?.total ?? 0, birthdays3: st?.birthdays3 ?? 0, wedding3: st?.wedding3 ?? 0, critic3: d?.critic === 3 ? 1 : 0,
    deliveries: sum?.deliveries ?? 0, chores: st?.chores ?? 0, choresNeeded: st?.choresNeeded ?? 0, fixes: st?.fixes ?? 0, remembered: st?.remembered ?? 0, families: st?.families ?? 0,
    seasonal: st?.seasonal ?? 0, specials: st?.specials ?? 0,
    level: levelOf(s.xp + (d?.xp ?? 0) + extraXp), made: mergeMade(s.made, d), hearts: d?.hearts ?? s.hearts, known: d?.known ?? s.known, decor: s.decor.owned.length - 1,
    challenges3: ch.filter((c) => c.stars >= 3).length, dailyDone: Object.keys(s.daily).length, days: s.day - 1,
  };
}
/** What you made, added to the all-time collection (seasonal dishes counted under their own name too). */
export function mergeMade(made: Record<string, number>, d?: DayState | null): Record<string, number> {
  if (!d) return made;
  const out = { ...made };
  for (const [p, n] of Object.entries(d.baked) as [ProductId, number][]) {
    out[p] = (out[p] ?? 0) + n;
    if (d.season && SEASONS[d.season].product === p) out['season:' + d.season] = (out['season:' + d.season] ?? 0) + n;
  }
  if (d.specials.some((x) => x.kind === 'wedding' && x.status === 'done')) out.wedding = (out.wedding ?? 0) + 1;
  return out;
}
/** Today's reviews: a few customers, and the critic if they came. */
export function dayReviews(d: DayState, rnd: Rnd): Review[] {
  const out: Review[] = [];
  const critic = d.sales.find((x) => x.critic);
  if (critic) out.push({ name: 'The Bay Gazette', stars: Math.max(1, critic.stars), text: reviewText(critic.stars, rnd, true), day: d.day, critic: true });
  const rest = d.sales.filter((x) => !x.critic && !x.sorry).sort(() => rnd() - 0.5).slice(0, 2);
  for (const x of rest) out.push({ name: x.name, stars: x.walked ? 1 : Math.max(1, x.stars), text: x.walked ? reviewText(0, rnd) : reviewText(x.stars, rnd), day: d.day });
  return out;
}

export interface DayEnd {
  save: BakerySave; sum: DaySummary; newBest: boolean; stars: 0 | 1 | 2 | 3; care: number; stickers: Sticker[]; reviews: Review[]; xp: number; levelFrom: number; levelTo: number;
}
/** Closing time: bests, XP, the collection, regulars' visits, reviews, stickers and the pantry, all saved. */
export function finishDay(s: BakerySave, d: DayState, rnd: Rnd): DayEnd {
  const sum = summary(d);
  const base = endDay(s, { total: sum.total, stars: sum.stars, birthday: d.specials.some((x) => x.kind === 'birthday'), hearts: d.hearts, known: d.known });
  const { newBest, ...after } = base;
  const stars = dayStars(sum.avgStars, sum.walkouts, sum.served);
  // the bonus can't be more than a share of what you took: no bonus for a day with no customers
  const care = Math.min(careBonus(sum.avgStars, d.stats.chores, d.stats.choresNeeded, sum.burnt, sum.walkouts), Math.round(sum.total * 30) / 100);
  const visits = { ...s.visits };
  for (const x of d.sales) { const r = REGULARS.find((g) => g.name === x.name); if (r && x.kind === 'regular' && !x.walked) visits[r.id] = (visits[r.id] ?? 0) + 1; }
  const reviews = dayReviews(d, rnd);
  const xp = d.xp + stars * 10;
  let next: BakerySave = { ...after, xp: s.xp + xp, made: mergeMade(s.made, d), visits, reviews: keepReviews(s.reviews, reviews), pantry: d.pantry ?? s.pantry };
  const got = newStickers(s.stickers, stickerCtx(next, { ...d, xp: 0 }));
  next = { ...next, stickers: [...next.stickers, ...got.map((x) => x.id)], xp: next.xp + got.length * XP.sticker };
  return { save: next, sum, newBest, stars, care, stickers: got, reviews, xp: xp + got.length * XP.sticker, levelFrom: levelOf(s.xp), levelTo: levelOf(next.xp) };
}

/** Product names for the book's collection, seasonal dishes included. */
export const COLLECTION: { id: string; name: string; product: ProductId }[] = [
  ...(Object.keys(PRODUCTS) as ProductId[]).map((p) => ({ id: p, name: PRODUCTS[p].name, product: p })),
  ...(Object.keys(SEASONS) as (keyof typeof SEASONS)[]).map((k) => ({ id: 'season:' + k, name: SEASONS[k].dish, product: SEASONS[k].product })),
  { id: 'wedding', name: 'Wedding cake', product: 'cake' as ProductId },
];
