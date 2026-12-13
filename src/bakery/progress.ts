// Bakery Bay's long game: levels and what they unlock, stickers, seasons, weekly events, the daily special,
// the pantry, decorations, regulars' stories and reviews. Pure data and functions, no React.
import { seeded, type Rnd } from '../lib/svg';
import { PRODUCTS, PRODUCT_IDS, type IngId, type ProductId } from './recipes';

const r2 = (n: number) => Math.round(n * 100) / 100;

/* ---------- levels ---------- */

/** XP to go from level `l` to `l + 1`. */
export const xpStep = (l: number) => 80 + 70 * (l - 1);
/** Total XP needed to reach level `l`. */
export const xpFor = (l: number) => { let t = 0; for (let i = 1; i < l; i++) t += xpStep(i); return t; };
export const MAX_LEVEL = 10;
export function levelOf(xp: number): number {
  let l = 1;
  while (l < MAX_LEVEL && xp >= xpFor(l + 1)) l++;
  return l;
}
/** Progress through the current level, 0–1 (1 at the top level). */
export function levelProgress(xp: number): { level: number; into: number; need: number; frac: number } {
  const level = levelOf(xp);
  if (level >= MAX_LEVEL) return { level, into: 0, need: 0, frac: 1 };
  const into = xp - xpFor(level);
  const need = xpStep(level);
  return { level, into, need, frac: Math.max(0, Math.min(1, into / need)) };
}

export type Perk = 'bench' | 'proof3' | 'families' | 'wedding' | 'dawn' | 'critic' | 'fancy' | 'oven' | 'picky' | 'master';
export interface LevelUnlock { level: number; perk: Perk; title: string; emoji: string; desc: string }
/** What each level unlocks. Every one changes how a day plays. */
export const LEVELS: LevelUnlock[] = [
  { level: 2, perk: 'bench', title: 'A longer bench', emoji: '🪵', desc: 'Room for 7 batches on the bench instead of 6. The decoration shop opens too.' },
  { level: 3, perk: 'families', title: 'Families and groups', emoji: '👨‍👩‍👧', desc: 'Families come in together with big orders and pay a group bonus.' },
  { level: 4, perk: 'wedding', title: 'Wedding cakes', emoji: '💒', desc: 'Three-tier wedding cakes on event days. Ordered at dawn, collected after lunch.' },
  { level: 5, perk: 'proof3', title: 'Third proving shelf', emoji: '🫧', desc: 'Prove three doughs at once.' },
  { level: 6, perk: 'critic', title: 'The food critic', emoji: '🧐', desc: 'A picky critic visits and writes a review everyone reads.' },
  { level: 7, perk: 'fancy', title: 'Gold-leaf finish', emoji: '✨', desc: 'Glazed and decorated bakes sell for 10% more.' },
  { level: 8, perk: 'oven', title: 'Extra oven shelf', emoji: '🔥', desc: 'One more shelf in the oven.' },
  { level: 9, perk: 'picky', title: 'Picky customers', emoji: '🎩', desc: 'Fussy folk with short patience who tip twice as much.' },
  { level: 10, perk: 'master', title: 'Master Baker', emoji: '👑', desc: 'The golden awning and Rosa’s own rolling pin. Tips +10%.' },
];
export const has = (level: number, perk: Perk) => LEVELS.some((u) => u.perk === perk && u.level <= level);
export const unlocksAt = (level: number) => LEVELS.filter((u) => u.level === level);
export const nextUnlock = (level: number) => LEVELS.find((u) => u.level > level) ?? null;
export const benchMax = (level: number) => (has(level, 'bench') ? 7 : 6);
export const proofSlots = (level: number) => (has(level, 'proof3') ? 3 : 2);
export const extraOven = (level: number) => (has(level, 'oven') ? 1 : 0);

/** XP for things you do. */
export const XP = {
  sale: (stars: number) => [0, 2, 5, 9][Math.max(0, Math.min(3, stars))],
  batch: (q: number) => 2 + Math.round(Math.max(0, Math.min(1, q)) * 6),
  chore: 6,
  fix: 8,
  remembered: 3,
  cake: (stars: number) => stars * 8,
  wedding: (stars: number) => stars * 15,
  challenge: (stars: number) => stars * 12,
  sticker: 15,
};

/** Old saves: the days you've played count for XP, so nobody starts back at level 1. */
export const xpFromDays = (day: number, earned: number) => Math.min(xpFor(7), xpFor(Math.max(1, Math.min(7, day))) + Math.floor(Math.min(earned, 400) / 10));

/* ---------- difficulty ---------- */

export interface Difficulty {
  /** customers arrive this much faster (1 = normal) */
  pace: number;
  /** patience multiplier */
  patience: number;
  /** chance an order has two kinds of thing */
  combo: number;
  /** how many customers walk in together in the rush */
  clump: number;
}
/** Harder over the days and as you level up, with a gentle start. */
export function difficulty(day: number, level: number): Difficulty {
  const k = Math.max(0, Math.min(1, ((day - 1) * 0.6 + (level - 1)) / 14));
  return { pace: 1 + k * 0.35, patience: 1 - k * 0.22, combo: 0.2 + k * 0.35, clump: day <= 1 ? 1 : 1 + Math.round(k * 2 + 0.4) };
}
/** Through the day: 0 at opening, 1 at closing. Later customers are hungrier and less patient. */
export const ramp = (clock: number, open: number, close: number) => Math.max(0, Math.min(1, (clock - open) / Math.max(1, close - open)));
export const patienceAt = (clock: number, open: number, close: number) => 1 - ramp(clock, open, close) * 0.18;

/* ---------- seasons, weekly events and the daily special ---------- */

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: Record<Season, { name: string; emoji: string; product: ProductId; dish: string; desc: string }> = {
  spring: { name: 'Spring', emoji: '🌸', product: 'loaf', dish: 'Hot cross buns', desc: 'Spiced buns with a cross on top. The loaf sells as hot cross buns.' },
  summer: { name: 'Summer', emoji: '☀️', product: 'cookie', dish: 'Seashell shortbread', desc: 'Beach-day cookies, crisp and buttery.' },
  autumn: { name: 'Autumn', emoji: '🍂', product: 'cupcake', dish: 'Pumpkin-pie cupcakes', desc: 'Cupcakes with spiced pumpkin-pie filling.' },
  winter: { name: 'Winter', emoji: '❄️', product: 'cookie', dish: 'Gingerbread folk', desc: 'Cookies become gingerbread folk with icing buttons.' },
};
export const SEASON_ORDER: Season[] = ['spring', 'summer', 'autumn', 'winter'];
/** A season lasts a week of bakery days. */
export const seasonOf = (day: number): Season => SEASON_ORDER[Math.floor((Math.max(1, day) - 1) / 7) % 4];
export const SEASON_BONUS = 0.3;

export type EventId = 'dawn' | 'wedding' | 'school' | 'fete';
export interface WeeklyEvent { id: EventId; name: string; emoji: string; desc: string }
export const EVENTS: Record<EventId, WeeklyEvent> = {
  dawn: { id: 'dawn', name: 'Fishermen’s Dawn', emoji: '⛵', desc: 'The whole fleet sails at sunrise: a huge bread rush the moment the doors open.' },
  wedding: { id: 'wedding', name: 'Wedding Day', emoji: '💒', desc: 'A couple orders a three-tier wedding cake at dawn. Collected after lunch!' },
  school: { id: 'school', name: 'School Trip', emoji: '🎒', desc: 'Families and class groups all afternoon, wanting cookies and cupcakes.' },
  fete: { id: 'fete', name: 'Beach Fête', emoji: '🎡', desc: 'Everyone’s in a good mood: tips are doubled, but the queue never stops.' },
};
const EVENT_CYCLE: EventId[] = ['dawn', 'wedding', 'school', 'fete'];
/** One event day a week: the 3rd day of each week (day 3, 10, 17…). Wedding days wait until you can make wedding cakes. */
export function eventOn(day: number, level: number): WeeklyEvent | null {
  if (day % 7 !== 3) return null;
  let id = EVENT_CYCLE[Math.floor(day / 7) % EVENT_CYCLE.length];
  if (id === 'wedding' && !has(level, 'wedding')) id = 'fete';
  return EVENTS[id];
}

/** Today's special: one thing on the menu pays 50% more. The same for everyone on the same day. */
export const SPECIAL_BONUS = 0.5;
export function dailySpecial(day: number, menu: readonly ProductId[]): ProductId {
  // never the season's own dish: that already sells for more
  const xs = menu.filter((p) => p !== 'cake' && p !== SEASONS[seasonOf(day)].product);
  const pool = xs.length ? xs : [...menu];
  return pool[Math.floor(seeded(day * 7919 + 13)() * pool.length) % pool.length];
}

/* ---------- the pantry ---------- */

export const PANTRY_MAX = 12;
export const PANTRY_PRICE: Record<IngId, number> = { flour: 0.5, sugar: 0.35, milk: 0.35, eggs: 0.5, butter: 0.7, yeast: 0.25 };
export const PANTRY_IDS = Object.keys(PANTRY_PRICE) as IngId[];
export type Pantry = Record<IngId, number>;
export const fullPantry = (): Pantry => ({ flour: PANTRY_MAX, sugar: PANTRY_MAX, milk: PANTRY_MAX, eggs: PANTRY_MAX, butter: PANTRY_MAX, yeast: PANTRY_MAX });
/** A batch uses one scoop of each thing in its recipe. */
export const uses = (p: ProductId): IngId[] => Object.keys(PRODUCTS[p].recipe) as IngId[];
export const missingFor = (pantry: Pantry, p: ProductId): IngId[] => uses(p).filter((i) => (pantry[i] ?? 0) < 1);
export function usePantry(pantry: Pantry, p: ProductId): Pantry | null {
  if (missingFor(pantry, p).length) return null;
  const next = { ...pantry };
  for (const i of uses(p)) next[i] -= 1;
  return next;
}
export const restockCost = (pantry: Pantry, id?: IngId) => r2((id ? [id] : PANTRY_IDS).reduce((t, i) => t + Math.max(0, PANTRY_MAX - (pantry[i] ?? 0)) * PANTRY_PRICE[i], 0));
export const restock = (pantry: Pantry, id?: IngId): Pantry => {
  const next = { ...pantry };
  for (const i of id ? [id] : PANTRY_IDS) next[i] = PANTRY_MAX;
  return next;
};

/* ---------- decorations ---------- */

export type DecorSlot = 'awning' | 'window' | 'wall' | 'floor' | 'ceiling';
export interface Decor { id: string; slot: DecorSlot; name: string; emoji: string; price: number; level: number; color?: string; desc: string }
export const DECOR: Decor[] = [
  { id: 'aw-rasp', slot: 'awning', name: 'Raspberry stripes', emoji: '🍓', price: 0, level: 1, color: '#E5617F', desc: 'The classic Bakery Bay awning.' },
  { id: 'aw-mint', slot: 'awning', name: 'Mint stripes', emoji: '🌿', price: 12, level: 1, color: '#4FB892', desc: 'Cool and fresh, like a sea breeze.' },
  { id: 'aw-lemon', slot: 'awning', name: 'Lemon stripes', emoji: '🍋', price: 14, level: 2, color: '#F2B93B', desc: 'Sunny yellow, for summer every day.' },
  { id: 'aw-navy', slot: 'awning', name: 'Sailor navy', emoji: '⚓', price: 18, level: 4, color: '#2F5D8C', desc: 'Smart navy for a harbour bakery.' },
  { id: 'aw-gold', slot: 'awning', name: 'Golden awning', emoji: '👑', price: 40, level: 10, color: '#D9A520', desc: 'For Master Bakers only.' },
  { id: 'win-flowers', slot: 'window', name: 'Window-box flowers', emoji: '🌷', price: 8, level: 1, desc: 'Tulips in a little wooden box.' },
  { id: 'win-shells', slot: 'window', name: 'Shell garland', emoji: '🐚', price: 10, level: 2, desc: 'Shells strung along the window.' },
  { id: 'wall-lighthouse', slot: 'wall', name: 'Lighthouse painting', emoji: '🗼', price: 15, level: 2, desc: 'A painting of the Bay lighthouse.' },
  { id: 'wall-clock', slot: 'wall', name: 'Ship’s-wheel clock', emoji: '🕰️', price: 18, level: 3, desc: 'Tells the time, nautically.' },
  { id: 'floor-palm', slot: 'floor', name: 'Potted palm', emoji: '🌴', price: 12, level: 2, desc: 'A little holiday in a pot.' },
  { id: 'floor-bench', slot: 'floor', name: 'Bench for waiting', emoji: '🪑', price: 20, level: 3, desc: 'Waiting customers sit down: everyone waits 8% longer.' },
  { id: 'ceil-bunting', slot: 'ceiling', name: 'Bunting', emoji: '🎏', price: 9, level: 1, desc: 'Flags all along the ceiling.' },
  { id: 'ceil-lights', slot: 'ceiling', name: 'Fairy lights', emoji: '✨', price: 16, level: 3, desc: 'Twinkly lights. Cosy!' },
];
export const DECOR_BY: Record<string, Decor> = Object.fromEntries(DECOR.map((d) => [d.id, d]));
/** Wear one thing per slot. */
export function placeDecor(placed: Record<string, string>, id: string): Record<string, string> {
  const d = DECOR_BY[id];
  if (!d) return placed;
  if (placed[d.slot] === id) { const { [d.slot]: _, ...rest } = placed; void _; return d.slot === 'awning' ? { ...rest, awning: 'aw-rasp' } : rest; }
  return { ...placed, [d.slot]: id };
}
export const awningColor = (placed: Record<string, string>) => DECOR_BY[placed.awning ?? 'aw-rasp']?.color ?? '#E5617F';

/* ---------- regulars' stories ---------- */

/** What each regular tells you, one line a visit. */
export const STORIES: Record<string, string[]> = {
  finn: ['My boat’s called the Crusty Gull. Named after your loaves, you know.', 'Caught nothing but seaweed yesterday. The bread was the best part.', 'My grandson wants to be a baker now. Blame Rosa.', 'Storm’s coming. Save me two loaves tomorrow?', 'Fifty years at sea, and this is still my favourite smell.'],
  marisol: ['I did three rescues before lunch on Tuesday!', 'The croissants are my reward for swimming to the buoy and back.', 'I’m training for the Bay Swim. Wish me luck!', 'I came second in the Bay Swim! Croissant power.', 'I told the whole lifeguard team about you.'],
  pia: ['I found a shell shaped like a cookie!', 'My sandcastle had four towers today.', 'When I grow up I’ll have a bakery AND a boat.', 'I lost a tooth on a cookie. Worth it.', 'I drew you a picture. It’s you and Rosa and a giant cupcake.'],
  ike: ['Forty-two boats in the harbour this morning.', 'The lighthouse keeper sends her regards. And wants doughnuts.', 'A whale came into the bay! Well, a big seal.', 'I’m retiring next year. I’ll still come here every day.', 'They’re naming the new pier after me. Doughnuts at the opening?'],
  gulliver: ['I used to bake for the old pier hotel, dear.', 'My husband proposed with an éclair, you know.', 'My granddaughter is visiting next week.', 'Your éclairs are nearly as good as mine were. Nearly.', 'I’ve left you my old recipe book in my will. Don’t tell Rosa.'],
};
export const storyLine = (id: string, visits: number) => {
  const xs = STORIES[id] ?? [];
  return xs.length ? xs[Math.min(xs.length - 1, Math.max(0, visits))] : '';
};

/* ---------- reviews ---------- */

export interface Review { name: string; stars: number; text: string; day: number; critic?: boolean }
const GOOD = ['Warm, golden and friendly. Best bakery on the coast!', 'The croissants flake like sea foam.', 'Fast, kind and delicious.', 'I’ll be back tomorrow. And the day after.'];
const OK = ['Tasty, but I waited a while.', 'Nice, though not quite what I asked for.', 'Good bread, busy shop.'];
const BAD = ['I gave up waiting.', 'Not what I ordered at all.', 'A bit of a mess today.'];
export function reviewText(stars: number, rnd: Rnd, critic = false): string {
  if (critic) return stars >= 3 ? '★★★ “A seaside triumph. Rosa’s apprentice has a gift.” — The Bay Gazette' : stars === 2 ? '★★ “Pleasant, if uneven. Promising.” — The Bay Gazette' : '★ “The gulls ate better than I did.” — The Bay Gazette';
  const xs = stars >= 3 ? GOOD : stars === 2 ? OK : BAD;
  return xs[Math.floor(rnd() * xs.length) % xs.length];
}
export const keepReviews = (old: Review[], add: Review[], max = 12) => [...add, ...old].slice(0, max);

/* ---------- stickers ---------- */

export interface StickerCtx {
  /** today */
  perfects: number; bestCombo: number; served: number; walkouts: number; rushServed: number; rushWalkouts: number; golden: number; burnt: number;
  takings: number; birthdays3: number; wedding3: number; critic3: number; deliveries: number; chores: number; choresNeeded: number; fixes: number;
  remembered: number; families: number; seasonal: number; specials: number;
  /** all time */
  level: number; made: Record<string, number>; hearts: Record<string, number>; known: string[]; decor: number; challenges3: number; dailyDone: number; days: number;
}
export interface Sticker { id: string; name: string; emoji: string; desc: string; test: (c: StickerCtx) => boolean }
export const STICKERS: Sticker[] = [
  { id: 'first-perfect', name: 'First Perfect', emoji: '🌟', desc: 'A three-star sale.', test: (c) => c.perfects >= 1 },
  { id: 'combo10', name: 'Ten in a Row', emoji: '🔥', desc: '10 three-star sales in a row.', test: (c) => c.bestCombo >= 10 },
  { id: 'rush', name: 'Rush Survivor', emoji: '🌅', desc: 'Serve 8 in the morning rush with nobody walking out.', test: (c) => c.rushServed >= 8 && c.rushWalkouts === 0 },
  { id: 'golden10', name: 'Golden Touch', emoji: '🥐', desc: '10 golden trays in one day.', test: (c) => c.golden >= 10 },
  { id: 'noburn', name: 'Never Burnt', emoji: '🧯', desc: 'A whole day with 6+ trays and nothing burnt.', test: (c) => c.burnt === 0 && c.golden >= 6 },
  { id: 'every', name: 'Every Bake', emoji: '📖', desc: 'Make every recipe at least once.', test: (c) => PRODUCT_IDS.every((p) => (c.made[p] ?? 0) > 0) },
  { id: 'hundred', name: 'Hundred-Bake Club', emoji: '💯', desc: 'Make 100 bakes in all.', test: (c) => Object.values(c.made).reduce((a, b) => a + b, 0) >= 100 },
  { id: 'birthday', name: 'Birthday Magic', emoji: '🎂', desc: 'A three-star birthday cake.', test: (c) => c.birthdays3 >= 1 },
  { id: 'wedding', name: 'Wedding Bells', emoji: '💒', desc: 'A three-star wedding cake.', test: (c) => c.wedding3 >= 1 },
  { id: 'critic', name: 'Critic’s Choice', emoji: '🧐', desc: 'Three stars from the food critic.', test: (c) => c.critic3 >= 1 },
  { id: 'bestie', name: 'Best Friends', emoji: '💖', desc: 'A regular with five hearts.', test: (c) => Object.values(c.hearts).some((h) => h >= 5) },
  { id: 'usuals', name: 'Remembers Everyone', emoji: '🧠', desc: 'Know every regular’s usual.', test: (c) => c.known.length >= 5 },
  { id: 'remember', name: 'The Usual?', emoji: '😉', desc: 'Serve a regular their usual without asking.', test: (c) => c.remembered >= 1 },
  { id: 'mechanic', name: 'Mixer Mechanic', emoji: '🔧', desc: 'Fix a jammed mixer.', test: (c) => c.fixes >= 1 },
  { id: 'spotless', name: 'Spotless', emoji: '🧽', desc: 'Do every chore in a day.', test: (c) => c.choresNeeded > 0 && c.chores >= c.choresNeeded },
  { id: 'driver', name: 'Delivery Van', emoji: '🚐', desc: 'Deliver an order.', test: (c) => c.deliveries >= 1 },
  { id: 'family', name: 'Family Feast', emoji: '👨‍👩‍👧', desc: 'Serve a family.', test: (c) => c.families >= 1 },
  { id: 'seasonal', name: 'Taste of the Season', emoji: '🍂', desc: 'Sell a seasonal special.', test: (c) => c.seasonal >= 1 },
  { id: 'special', name: 'Chalkboard Star', emoji: '🖍️', desc: 'Sell 5 of the daily special in a day.', test: (c) => c.specials >= 5 },
  { id: 'big-day', name: 'Big Day', emoji: '💰', desc: 'Take $80 in one day.', test: (c) => c.takings >= 80 },
  { id: 'decor', name: 'Interior Designer', emoji: '🎨', desc: 'Own 3 decorations.', test: (c) => c.decor >= 3 },
  { id: 'challenger', name: 'Challenger', emoji: '🏅', desc: 'Three stars in 3 challenges.', test: (c) => c.challenges3 >= 3 },
  { id: 'daily', name: 'Daily Baker', emoji: '📅', desc: 'Finish a daily challenge.', test: (c) => c.dailyDone >= 1 },
  { id: 'level5', name: 'Head Baker', emoji: '🎖️', desc: 'Reach level 5.', test: (c) => c.level >= 5 },
  { id: 'level10', name: 'Master Baker', emoji: '👑', desc: 'Reach level 10.', test: (c) => c.level >= 10 },
  { id: 'week', name: 'A Week by the Sea', emoji: '📆', desc: 'Finish 7 days.', test: (c) => c.days >= 7 },
];
export const STICKER_BY: Record<string, Sticker> = Object.fromEntries(STICKERS.map((s) => [s.id, s]));
/** Stickers earned now that weren't already. */
export const newStickers = (have: readonly string[], c: StickerCtx): Sticker[] => STICKERS.filter((s) => !have.includes(s.id) && s.test(c));
export const emptyCtx = (): StickerCtx => ({
  perfects: 0, bestCombo: 0, served: 0, walkouts: 0, rushServed: 0, rushWalkouts: 0, golden: 0, burnt: 0, takings: 0, birthdays3: 0, wedding3: 0, critic3: 0, deliveries: 0,
  chores: 0, choresNeeded: 0, fixes: 0, remembered: 0, families: 0, seasonal: 0, specials: 0, level: 1, made: {}, hearts: {}, known: [], decor: 0, challenges3: 0, dailyDone: 0, days: 0,
});

/* ---------- the end of the day ---------- */

/** Rosa pays a bonus for a careful day: good stars, chores done, nothing wasted. */
export function careBonus(avgStars: number, chores: number, choresNeeded: number, burnt: number, walkouts: number): number {
  const stars = Math.max(0, avgStars - 1.5) * 4;
  const tidy = choresNeeded ? (chores / choresNeeded) * 3 : 3;
  return r2(Math.max(0, stars + tidy - burnt * 1 - walkouts * 0.5));
}
/** A day's rating out of three stars. */
export const dayStars = (avgStars: number, walkouts: number, served: number): 0 | 1 | 2 | 3 => {
  if (!served) return 0;
  const wr = walkouts / Math.max(1, served + walkouts);
  return avgStars >= 2.5 && wr <= 0.1 ? 3 : avgStars >= 1.8 && wr <= 0.25 ? 2 : 1;
};
/** The cost of ingredients wasted. */
export const WASTE = { burnt: 2, binned: 1, spill: 1.5 };
