// The kitchen steps after building a pizza (oven, slicing, side prep), plus the things that make
// each day different: the daily special, weekly events, regular customers, shop levels,
// achievements and the recipe book. Pure logic only, so it can be unit-tested.
import { PRESETS, type Preset } from '../data/ingredients';
import { BADGES } from '../lib/combos';
import type { Look, OrderKind } from './shop';

/* ---------- oven ---------- */

/** Heat (0–100) where the crust is perfectly golden. */
export const OVEN_GOLD = 72;
/** Seconds the oven takes to go from cold to burnt (before event and upgrade changes). */
export const OVEN_SECONDS = 6.5;

export interface BakeResult { heat: number; verdict: string; penalty: 0 | 1 | 2; perfect: boolean }

/** How a pizza taken out at `heat` turned out. `zone` widens the golden window (the pizza peel upgrade). */
export function bakeResult(heat: number, zone = 0): BakeResult {
  const h = Math.max(0, Math.min(100, heat));
  const off = h - OVEN_GOLD;
  const gold = 7 + zone;
  if (h >= 99) return { heat: h, verdict: 'Burnt to a crisp!', penalty: 2, perfect: false };
  if (Math.abs(off) <= gold) return { heat: h, verdict: 'Perfect golden crust!', penalty: 0, perfect: true };
  if (off < -gold - 16) return { heat: h, verdict: 'Still raw and doughy!', penalty: 2, perfect: false };
  if (off < 0) return { heat: h, verdict: 'A little pale', penalty: 1, perfect: false };
  if (off <= gold + 12) return { heat: h, verdict: 'A little too dark', penalty: 1, perfect: false };
  return { heat: h, verdict: 'Quite burnt', penalty: 2, perfect: false };
}

/** Colour of the baked crust and cheese for a heat, for drawing the pizza after the oven. */
export function bakeTint(heat: number): { color: string; opacity: number } {
  if (heat < 40) return { color: '#FFF4D6', opacity: 0.18 };
  if (heat < OVEN_GOLD - 7) return { color: '#F3D58E', opacity: 0.12 };
  if (heat <= OVEN_GOLD + 7) return { color: '#C77D2A', opacity: 0.16 };
  if (heat <= OVEN_GOLD + 19) return { color: '#7A4010', opacity: 0.3 };
  return { color: '#2B1608', opacity: 0.55 };
}

/* ---------- slicing ---------- */

export type SliceCount = 4 | 6 | 8;
export interface SliceResult { count: number; evenness: number; penalty: 0 | 1 | 2; verdict: string; perfect: boolean }

/** Normalises a cut's angle to 0–180° (a cut through the middle is the same line either way). */
export const cutAngle = (deg: number) => ((deg % 180) + 180) % 180;

/** How even the slices are, 0–1: 1 = every cut exactly evenly spaced. */
export function evenness(angles: readonly number[]): number {
  const k = angles.length;
  if (k <= 1) return 1;
  const a = angles.map(cutAngle).sort((x, y) => x - y);
  const ideal = 180 / k;
  let worst = 0;
  for (let i = 0; i < k; i++) {
    const gap = i === k - 1 ? a[0] + 180 - a[i] : a[i + 1] - a[i];
    worst = Math.max(worst, Math.abs(gap - ideal));
  }
  return Math.max(0, Math.round((1 - worst / ideal) * 100) / 100);
}

/** Grades the cuts against the slices the customer asked for. `assist` (the pizza wheel upgrade) forgives a little. */
export function sliceResult(angles: readonly number[], wanted: SliceCount, assist = 0): SliceResult {
  const count = angles.length * 2;
  const even = Math.min(1, evenness(angles) + assist);
  if (!angles.length) return { count: 0, evenness: 0, penalty: 2, verdict: 'You forgot to slice it!', perfect: false };
  if (count !== wanted) return { count, evenness: even, penalty: 1, verdict: `I asked for ${wanted} slices, not ${count}!`, perfect: false };
  if (even >= 0.7) return { count, evenness: even, penalty: 0, verdict: 'Perfect slices!', perfect: true };
  if (even >= 0.35) return { count, evenness: even, penalty: 0, verdict: 'Nicely sliced', perfect: false };
  return { count, evenness: even, penalty: 1, verdict: 'Some slices are huge and some are tiny!', perfect: false };
}

/** Stars after the oven and the knife: a great pizza can still be ruined by burning it. */
export function finalStars(stars: number, bake: BakeResult | null, slice: SliceResult | null): 0 | 1 | 2 | 3 {
  const s = stars - (bake ? bake.penalty : 2) - (slice ? slice.penalty : 1);
  return Math.max(0, Math.min(3, s)) as 0 | 1 | 2 | 3;
}

/* ---------- side prep ---------- */

export type PrepQuality = 'perfect' | 'good' | 'messy';
/** Turns a prep mini-game score (0–100) into a quality. */
export const prepQuality = (score: number): PrepQuality => (score >= 80 ? 'perfect' : score >= 45 ? 'good' : 'messy');
/** Extra tip for each perfectly made side. */
export const PREP_TIP = 0.5;

/* ---------- daily special ---------- */

/** The bonus paid on top of the price when a customer orders today's special. */
export const SPECIAL_BONUS = 3;
/** Today's special: a different menu pizza every day (never the chalkboard's new pizza). */
export function dailySpecial(day: number): Preset {
  const list = PRESETS.filter((p) => !p.isNew);
  return list[(Math.max(1, day) - 1) % list.length];
}

/* ---------- weekly events ---------- */

export type EventId = 'none' | 'rain' | 'festival' | 'outage';
export interface ShopEvent { id: EventId; title: string; emoji: string; blurb: string }
export const EVENTS: Record<EventId, ShopEvent> = {
  none: { id: 'none', title: 'A normal day', emoji: '☀️', blurb: '' },
  rain: { id: 'rain', title: 'Rainy day', emoji: '🌧️', blurb: 'Nobody wants to go out: lots of delivery orders, and the roads are slippery.' },
  festival: { id: 'festival', title: 'Pizza festival', emoji: '🎉', blurb: 'The whole town is hungry! More customers, and tips are 50% bigger.' },
  outage: { id: 'outage', title: 'Power cut', emoji: '🕯️', blurb: 'The lights are out! The oven heats slowly, and deliveries happen in the dark.' },
};
/** Every week has a rainy day (day 3), a festival (day 5) and a power cut (day 6). */
export function eventFor(day: number): ShopEvent {
  const d = ((Math.max(1, day) - 1) % 7) + 1;
  return EVENTS[d === 3 ? 'rain' : d === 5 ? 'festival' : d === 6 ? 'outage' : 'none'];
}
export const eventPerks = (id: EventId) => ({
  extraCustomers: id === 'festival' ? 2 : 0,
  tipMult: id === 'festival' ? 1.5 : 1,
  deliveryShare: id === 'rain' ? 0.55 : 0.2,
  ovenSlow: id === 'outage' ? 1.35 : 1,
  weather: (id === 'rain' ? 'rain' : id === 'outage' ? 'night' : 'clear') as 'clear' | 'rain' | 'night',
});

/* ---------- seasons ---------- */

export type Season = 'none' | 'winter' | 'spring' | 'summer' | 'halloween';
export const SEASONS: { id: Season; label: string; emoji: string }[] = [
  { id: 'none', label: 'No theme', emoji: '🏠' },
  { id: 'winter', label: 'Winter holidays', emoji: '❄️' },
  { id: 'spring', label: 'Spring blossoms', emoji: '🌸' },
  { id: 'summer', label: 'Summer by the pool', emoji: '🏖️' },
  { id: 'halloween', label: 'Halloween', emoji: '🎃' },
];
/** The theme that fits the calendar: Halloween in October, winter in December–February. */
export function seasonOf(date: Date): Season {
  const m = date.getMonth();
  if (m === 9) return 'halloween';
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'none';
}

/* ---------- regular customers ---------- */

export interface Usual {
  size: 'S' | 'M' | 'L'; crust: 'classic' | 'thin' | 'stuffed' | 'gluten-free'; sauce: 'tomato' | 'bbq' | 'white-garlic' | 'pesto' | 'none';
  cheese: 'none' | 'light' | 'regular' | 'extra'; toppings: Record<string, number>; drinks: Record<string, number>; sides: Record<string, number>; slices: SliceCount;
}
export interface Regular { id: string; name: string; look: Look; kind: OrderKind; pays: 'cash' | 'card'; usual: Usual; quirk: string; hello: string }

export const REGULARS: Regular[] = [
  { id: 'nonna', name: 'Nonna Gina', look: { skin: '#E8B48F', hair: '#C9C9C9', hairStyle: 2, shirt: '#8E4FA3' }, kind: 'counter', pays: 'cash', quirk: 'Light on the cheese, always pays in cash.', hello: 'Ciao, bello!',
    usual: { size: 'M', crust: 'thin', sauce: 'tomato', cheese: 'light', toppings: { tomato: 1, basil: 1, oregano: 1 }, drinks: { sparkling: 1 }, sides: {}, slices: 8 } },
  { id: 'pip', name: 'Little Pip', look: { skin: '#F5D0B0', hair: '#D9A441', hairStyle: 1, shirt: '#E08A1E' }, kind: 'counter', pays: 'cash', quirk: 'A kid! Wants 4 big slices and a milkshake.', hello: 'Hiii! I saved my pocket money!',
    usual: { size: 'S', crust: 'classic', sauce: 'tomato', cheese: 'regular', toppings: { pepperoni: 1 }, drinks: { 'shake-strawberry': 1 }, sides: {}, slices: 4 } },
  { id: 'max', name: 'Big Max', look: { skin: '#A06A42', hair: '#2B2118', hairStyle: 0, shirt: '#C42F20' }, kind: 'pickup', pays: 'card', quirk: 'Meat, meat and more meat. Picks up after the gym.', hello: 'Yo chef! Feed me!',
    usual: { size: 'L', crust: 'stuffed', sauce: 'bbq', cheese: 'extra', toppings: { pepperoni: 1, sausage: 1, bacon: 1, chicken: 1 }, drinks: { cola: 2 }, sides: { wings: 1 }, slices: 8 } },
  { id: 'luna', name: 'Luna', look: { skin: '#7A4B2C', hair: '#5A3A22', hairStyle: 3, shirt: '#2A8C88' }, kind: 'delivery', pays: 'card', quirk: 'Veggie, pesto, 6 slices. Orders from home while she paints.', hello: 'Hi! It’s Luna, from the blue house.',
    usual: { size: 'M', crust: 'gluten-free', sauce: 'pesto', cheese: 'regular', toppings: { mushrooms: 1, spinach: 1, 'green-peppers': 1, feta: 1 }, drinks: { 'iced-tea': 1 }, sides: { salad: 1 }, slices: 6 } },
  { id: 'theo', name: 'Captain Theo', look: { skin: '#C98E62', hair: '#6B6B6B', hairStyle: 0, shirt: '#3B6FB6' }, kind: 'counter', pays: 'card', quirk: 'An old sailor. Loves pineapple and a cannoli for after.', hello: 'Ahoy, chef!',
    usual: { size: 'L', crust: 'classic', sauce: 'tomato', cheese: 'regular', toppings: { ham: 1, pineapple: 2 }, drinks: { lemonade: 1 }, sides: { cannoli: 1 }, slices: 8 } },
];
export const REGULAR_BY: Record<string, Regular> = Object.fromEntries(REGULARS.map((r) => [r.id, r]));
export const MAX_HEARTS = 5;
/** Loyalty after a visit: a 3-star pizza wins a heart, a bad one (or walking out) loses one. */
export const nextHearts = (hearts: number, stars: number, walkedOut: boolean) =>
  Math.max(0, Math.min(MAX_HEARTS, hearts + (walkedOut || stars <= 1 ? -1 : stars === 3 ? 1 : 0)));
/** Each loyalty heart makes a regular tip 10% more. */
export const loyaltyTipMult = (hearts: number) => 1 + hearts * 0.1;

/* ---------- shop levels ---------- */

export interface Level { n: number; name: string; at: number; perk: string }
export const LEVELS: Level[] = [
  { n: 1, name: 'Corner kiosk', at: 0, perk: 'About 5 customers a day.' },
  { n: 2, name: 'Neighbourhood spot', at: 12, perk: 'Regular customers start coming by. The pizza peel is in the market.' },
  { n: 3, name: 'Local favourite', at: 30, perk: 'About 6 customers a day. The pizza wheel is in the market.' },
  { n: 4, name: 'Town gem', at: 60, perk: 'Tips are 10% bigger. The sports car is in the market.' },
  { n: 5, name: 'Famous pizzeria', at: 100, perk: 'About 7 customers a day. The disco ball is in the market.' },
  { n: 6, name: 'Pizza legend', at: 150, perk: 'Tips are 20% bigger.' },
  { n: 7, name: 'Pizza royalty', at: 220, perk: 'About 8 customers a day. You made it, chef!' },
];
/** Your level from your reputation (every star you've earned). */
export function levelOf(rep: number): Level {
  let l = LEVELS[0];
  for (const x of LEVELS) if (rep >= x.at) l = x;
  return l;
}
export const nextLevel = (rep: number): Level | null => LEVELS.find((l) => l.at > rep) ?? null;
export const levelPerks = (n: number) => ({
  customers: 5 + (n >= 3 ? 1 : 0) + (n >= 5 ? 1 : 0) + (n >= 7 ? 1 : 0),
  regulars: n >= 2,
  tipMult: 1 + (n >= 4 ? 0.1 : 0) + (n >= 6 ? 0.1 : 0),
});

/* ---------- stats, achievements and the recipe book ---------- */

export interface Stats {
  served: number; perfect: number; streak: number; bestStreak: number; goldenBakes: number; burnt: number; perfectSlices: number;
  deliveries: number; fastDeliveries: number; regularsServed: number; specials: number; days: number; bestDay: number; earned: number;
  festivalDays: number; outageDays: number; rainDeliveries: number; shakes: number; desserts: number; perfectPreps: number; photos: number;
  mpServed: number; mpOrders: number; noQuestionDays: number;
}
export const emptyStats = (): Stats => ({
  served: 0, perfect: 0, streak: 0, bestStreak: 0, goldenBakes: 0, burnt: 0, perfectSlices: 0, deliveries: 0, fastDeliveries: 0, regularsServed: 0,
  specials: 0, days: 0, bestDay: 0, earned: 0, festivalDays: 0, outageDays: 0, rainDeliveries: 0, shakes: 0, desserts: 0, perfectPreps: 0, photos: 0,
  mpServed: 0, mpOrders: 0, noQuestionDays: 0,
});

/** Everything the profile knows when checking achievements. */
export interface ProgressView { stats: Stats; rep: number; recipes: readonly string[]; hearts: Record<string, number>; owned: readonly string[] }
export interface Achievement { id: string; emoji: string; title: string; desc: string; test: (p: ProgressView) => boolean }

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'first-pizza', emoji: '🍕', title: 'First slice', desc: 'Serve your first pizza.', test: (p) => p.stats.served >= 1 },
  { id: 'perfect-10', emoji: '⭐', title: 'Perfect ten', desc: 'Serve 10 perfect 3-star pizzas.', test: (p) => p.stats.perfect >= 10 },
  { id: 'perfect-50', emoji: '🌟', title: 'Star chef', desc: 'Serve 50 perfect pizzas.', test: (p) => p.stats.perfect >= 50 },
  { id: 'streak-5', emoji: '🔥', title: 'On fire', desc: '5 perfect pizzas in a row.', test: (p) => p.stats.bestStreak >= 5 },
  { id: 'golden-10', emoji: '🥖', title: 'Golden touch', desc: 'Take 10 pizzas out of the oven perfectly golden.', test: (p) => p.stats.goldenBakes >= 10 },
  { id: 'burnt', emoji: '🧯', title: 'Oops, charcoal', desc: 'Burn a pizza. It happens to everyone!', test: (p) => p.stats.burnt >= 1 },
  { id: 'slicer', emoji: '🔪', title: 'Slice master', desc: 'Cut 10 pizzas into perfect slices.', test: (p) => p.stats.perfectSlices >= 10 },
  { id: 'driver', emoji: '🚗', title: 'Road trip', desc: 'Drive 5 deliveries.', test: (p) => p.stats.deliveries >= 5 },
  { id: 'speedy', emoji: '🏁', title: 'Speedy delivery', desc: 'Make 5 deliveries with 3 stars.', test: (p) => p.stats.fastDeliveries >= 5 },
  { id: 'rain', emoji: '☔', title: 'Rain or shine', desc: 'Deliver a pizza on a rainy day.', test: (p) => p.stats.rainDeliveries >= 1 },
  { id: 'regular', emoji: '👋', title: 'The usual', desc: 'Serve a regular customer.', test: (p) => p.stats.regularsServed >= 1 },
  { id: 'best-friends', emoji: '💖', title: 'Best friends', desc: 'Get a regular to 5 hearts.', test: (p) => Object.values(p.hearts).some((h) => h >= MAX_HEARTS) },
  { id: 'special', emoji: '📋', title: 'Today’s special', desc: 'Serve 5 daily specials.', test: (p) => p.stats.specials >= 5 },
  { id: 'festival', emoji: '🎉', title: 'Party time', desc: 'Work a pizza festival.', test: (p) => p.stats.festivalDays >= 1 },
  { id: 'outage', emoji: '🕯️', title: 'Candlelight dinner', desc: 'Get through a power cut.', test: (p) => p.stats.outageDays >= 1 },
  { id: 'week', emoji: '📅', title: 'One whole week', desc: 'Play 7 days.', test: (p) => p.stats.days >= 7 },
  { id: 'rich', emoji: '💰', title: 'Money maker', desc: 'Earn $500 in the shop.', test: (p) => p.stats.earned >= 500 },
  { id: 'level-3', emoji: '🏅', title: 'Local favourite', desc: 'Reach shop level 3.', test: (p) => levelOf(p.rep).n >= 3 },
  { id: 'level-5', emoji: '🏆', title: 'Famous', desc: 'Reach shop level 5.', test: (p) => levelOf(p.rep).n >= 5 },
  { id: 'combos', emoji: '📖', title: 'Combo collector', desc: 'Find every combo in the recipe book.', test: (p) => BADGES.every((b) => p.recipes.includes('combo:' + b.id)) },
  { id: 'menu', emoji: '👩‍🍳', title: 'Whole menu', desc: 'Serve every menu pizza perfectly.', test: (p) => PRESETS.every((x) => p.recipes.includes('pizza:' + x.id)) },
  { id: 'shakes', emoji: '🥤', title: 'Shake it up', desc: 'Serve 5 milkshakes.', test: (p) => p.stats.shakes >= 5 },
  { id: 'desserts', emoji: '🍰', title: 'Sweet tooth', desc: 'Serve 5 desserts.', test: (p) => p.stats.desserts >= 5 },
  { id: 'prep', emoji: '🥗', title: 'Prep pro', desc: 'Make 10 sides perfectly.', test: (p) => p.stats.perfectPreps >= 10 },
  { id: 'photo', emoji: '📸', title: 'Food photographer', desc: 'Take a photo of a pizza.', test: (p) => p.stats.photos >= 1 },
  { id: 'listener', emoji: '👂', title: 'Good listener', desc: 'Finish a day without asking a single question.', test: (p) => p.stats.noQuestionDays >= 1 },
  { id: 'decorator', emoji: '🎨', title: 'Interior designer', desc: 'Own 4 decorations.', test: (p) => ['plants', 'lights', 'green-awning', 'neon', 'disco-ball'].filter((id) => p.owned.includes(id)).length >= 4 },
  { id: 'team-chef', emoji: '🤝', title: 'Team kitchen', desc: 'Serve a pizza in a multiplayer kitchen.', test: (p) => p.stats.mpServed >= 1 },
  { id: 'team-customer', emoji: '🙋', title: 'Hungry friend', desc: 'Order a pizza from a friend’s kitchen.', test: (p) => p.stats.mpOrders >= 1 },
];

/** Achievements newly earned (not in `have`). */
export const newAchievements = (p: ProgressView, have: readonly string[]) => ACHIEVEMENTS.filter((a) => !have.includes(a.id) && a.test(p));

/** Recipe book entries: every combo badge and every menu pizza. */
export interface RecipeEntry { id: string; kind: 'combo' | 'pizza'; title: string; hint: string; preset?: Preset }
export const RECIPES: RecipeEntry[] = [
  ...PRESETS.map((p) => ({ id: 'pizza:' + p.id, kind: 'pizza' as const, title: p.name, hint: 'Serve it perfectly to a customer who orders it.', preset: p })),
  ...BADGES.map((b) => ({ id: 'combo:' + b.id, kind: 'combo' as const, title: b.label, hint: comboHint(b.id) })),
];
function comboHint(id: string): string {
  return {
    classic: 'Pepperoni, mushrooms and olives.',
    aloha: 'Something salty and something tropical…',
    fire: 'Two spicy things together.',
    garden: 'Five veggies, no meat.',
    carnivore: 'Four meats on one pizza.',
  }[id] ?? 'Keep experimenting!';
}
