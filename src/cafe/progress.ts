// Latte Lagoon: XP, stickers, the collection and regulars' loyalty: what one served order adds to your save.
import { DRINK_IDS, levelOf, nextHearts, type CafeOrder } from './menu';
import { reviewText, type Grade } from './grade';
import type { CafeSave } from './save';

/** XP for one order: stars, plus a bit for art, remembering a regular and pleasing the critic. */
export function xpFor(o: CafeOrder, g: Grade, remembered = false): number {
  return g.stars * 2 + (g.stars === 3 ? 1 : 0) + ((g.art ?? 0) >= 0.85 ? 1 : 0) + (remembered && g.stars >= 2 ? 2 : 0) + (o.critic && g.stars === 3 ? 5 : 0);
}

export interface Sticker { id: string; name: string; emoji: string; how: string; test: (s: CafeSave) => boolean }
const madeAll = (s: CafeSave) => DRINK_IDS.every((d) => (s.made['drink:' + d] ?? 0) > 0);
export const STICKERS: Sticker[] = [
  { id: 'first-cup', name: 'First cup', emoji: '☕', how: 'Serve your first customer.', test: (s) => s.stats.served >= 1 },
  { id: 'first-perfect', name: 'Perfect pour', emoji: '⭐', how: 'Make a 3-star order.', test: (s) => s.stats.perfect >= 1 },
  { id: 'perfect-10', name: 'Ten out of ten', emoji: '🔟', how: 'Make 10 three-star orders.', test: (s) => s.stats.perfect >= 10 },
  { id: 'perfect-50', name: 'Barista star', emoji: '🌟', how: 'Make 50 three-star orders.', test: (s) => s.stats.perfect >= 50 },
  { id: 'streak-5', name: 'On a roll', emoji: '🔥', how: '5 three-star orders in a row.', test: (s) => s.stats.bestStreak >= 5 },
  { id: 'streak-10', name: 'Unstoppable', emoji: '🚀', how: '10 three-star orders in a row.', test: (s) => s.stats.bestStreak >= 10 },
  { id: 'golden-shot', name: 'Golden shots', emoji: '🥇', how: 'Pull 10 perfect espresso shots.', test: (s) => s.stats.perfectShots >= 10 },
  { id: 'heart-art', name: 'Heart artist', emoji: '❤️', how: 'Pour a beautiful heart.', test: (s) => (s.made['artgood:heart'] ?? 0) > 0 },
  { id: 'leaf-art', name: 'Leaf artist', emoji: '🌿', how: 'Pour a beautiful leaf.', test: (s) => (s.made['artgood:leaf'] ?? 0) > 0 },
  { id: 'tulip-art', name: 'Tulip artist', emoji: '🌷', how: 'Pour a beautiful tulip.', test: (s) => (s.made['artgood:tulip'] ?? 0) > 0 },
  { id: 'full-menu', name: 'Full menu', emoji: '📋', how: 'Make every drink on the menu.', test: madeAll },
  { id: 'rush', name: 'Rush survivor', emoji: '🌊', how: 'Get through a rush hour with nobody walking out.', test: (s) => s.stats.rushes >= 1 },
  { id: 'tidy', name: 'Squeaky clean', emoji: '🧽', how: 'Do 5 chores.', test: (s) => s.stats.chores >= 5 },
  { id: 'fixer', name: 'Fix-it barista', emoji: '🔧', how: 'Fix the coffee machine.', test: (s) => s.stats.fixes >= 1 },
  { id: 'remember', name: 'Good memory', emoji: '🧠', how: 'Make a regular’s usual without peeking.', test: (s) => s.stats.remembered >= 1 },
  { id: 'bff', name: 'Best friends', emoji: '💛', how: 'Fill a regular’s five hearts.', test: (s) => Object.values(s.regulars).some((r) => r.hearts >= 5) },
  { id: 'critic', name: 'Rave review', emoji: '📰', how: 'Get 3 stars from the food critic.', test: (s) => s.stats.criticStars >= 1 },
  { id: 'family', name: 'Family table', emoji: '👨‍👩‍👧', how: 'Serve a whole family or group well.', test: (s) => s.stats.families >= 1 },
  { id: 'event', name: 'Party café', emoji: '🎉', how: 'Finish an event day.', test: (s) => s.stats.events >= 1 },
  { id: 'big-day', name: 'Big day', emoji: '💰', how: 'Take $60 in one day.', test: (s) => s.stats.bestDayTotal >= 60 },
  { id: 'rich', name: 'Coffee tycoon', emoji: '🏦', how: 'Earn $300 at the café.', test: (s) => s.earned >= 300 },
  { id: 'decorator', name: 'Interior designer', emoji: '🎨', how: 'Buy 3 decorations.', test: (s) => s.decor.length >= 3 },
  { id: 'challenger', name: 'Challenge champ', emoji: '🏆', how: 'Get 3 stars in a challenge.', test: (s) => Object.values(s.challenges).some((c) => c.stars >= 3) },
  { id: 'daily', name: 'Daily grind', emoji: '📅', how: 'Play a daily challenge.', test: (s) => s.stats.dailies >= 1 },
  { id: 'legend', name: 'Legend of the Lagoon', emoji: '👑', how: 'Reach level 7.', test: (s) => levelOf(s.xp).n >= 7 },
];
export const STICKER_BY = Object.fromEntries(STICKERS.map((s) => [s.id, s])) as Record<string, Sticker>;

/** Stickers earned now that weren't before; they're added to the save. */
export function awardStickers(s: CafeSave): { save: CafeSave; got: Sticker[] } {
  const got = STICKERS.filter((x) => !s.stickers.includes(x.id) && x.test(s));
  return got.length ? { save: { ...s, stickers: [...s.stickers, ...got.map((x) => x.id)] }, got } : { save: s, got };
}

const bump = (m: Record<string, number>, k: string, n = 1) => ({ ...m, [k]: (m[k] ?? 0) + n });

/** One order served: XP, stats, the collection, a regular's hearts and maybe a review. */
export function recordServe(s: CafeSave, o: CafeOrder, g: Grade, x: { remembered?: boolean; day?: number; review?: boolean } = {}): { save: CafeSave; xp: number; levelUp: boolean; got: Sticker[] } {
  const xp = xpFor(o, g, x.remembered);
  const before = levelOf(s.xp).n;
  const streak = g.stars === 3 ? s.stats.streak + 1 : 0;
  let made = bump(s.made, 'drink:' + o.drink.kind);
  if (o.food) made = bump(made, 'food:' + o.food.item);
  if (o.drink.art && g.art != null) { made = bump(made, 'art:' + o.drink.art); if (g.art >= 0.8) made = bump(made, 'artgood:' + o.drink.art); }
  const stats = {
    ...s.stats, served: s.stats.served + 1, perfect: s.stats.perfect + (g.stars === 3 ? 1 : 0), streak, bestStreak: Math.max(s.stats.bestStreak, streak),
    perfectShots: s.stats.perfectShots + g.perfectShots, remembered: s.stats.remembered + (x.remembered && g.stars >= 2 ? 1 : 0),
    criticStars: s.stats.criticStars + (o.critic && g.stars === 3 ? 1 : 0), artBest: Math.max(s.stats.artBest, g.art ?? 0),
  };
  let regulars = s.regulars;
  if (o.regular) { const r = s.regulars[o.regular] ?? { visits: 0, hearts: 0 }; regulars = { ...s.regulars, [o.regular]: { visits: r.visits + 1, hearts: nextHearts(r.hearts, g.stars, false) } }; }
  const reviews = o.critic || x.review ? [{ who: o.critic ? 'Ms. Crema, Lagoon Gazette' : o.name, stars: g.stars, text: reviewText(o, g), day: x.day ?? s.day, ...(o.critic ? { critic: true } : {}) }, ...s.reviews].slice(0, 12) : s.reviews;
  const next = { ...s, xp: s.xp + xp, made, stats, regulars, reviews };
  const { save, got } = awardStickers(next);
  return { save, xp, levelUp: levelOf(save.xp).n > before, got };
}

/** Someone walked out: the streak breaks and a regular loses a heart. */
export function recordWalkout(s: CafeSave, o: CafeOrder): CafeSave {
  let regulars = s.regulars;
  if (o.regular) { const r = s.regulars[o.regular] ?? { visits: 0, hearts: 0 }; regulars = { ...s.regulars, [o.regular]: { visits: r.visits, hearts: nextHearts(r.hearts, 0, true) } }; }
  return { ...s, regulars, stats: { ...s.stats, streak: 0, walkouts: s.stats.walkouts + 1 } };
}
