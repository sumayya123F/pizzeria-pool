// Chef challenges: pure game logic (no React). Who will win?
import type { Look } from '../game/shop';
import type { Rnd } from '../lib/svg';

export type Taste = 'cheesy' | 'spicy' | 'fresh' | 'sweet' | 'crispy';

export const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const pick = <T,>(list: readonly T[], rnd: Rnd): T => list[Math.floor(rnd() * list.length)];
export const shuffle = <T,>(list: readonly T[], rnd: Rnd): T[] => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/* ---------- the chefs ---------- */

export interface Rival {
  id: string;
  name: string;
  title: string;
  look: Look;
  /** 0..1: how good this chef is at everything */
  skill: number;
  /** what this chef likes to cook with */
  fav: Taste[];
}

export const RIVALS: Rival[] = [
  { id: 'marco', name: 'Papa Marco', title: 'Old-school Napoletano', look: { skin: '#E8B48F', hair: '#6B6B6B', hairStyle: 0, shirt: '#C42F20' }, skill: 0.66, fav: ['cheesy', 'fresh'] },
  { id: 'yuki', name: 'Yuki', title: 'Precision perfectionist', look: { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 3, shirt: '#2A8C88' }, skill: 0.6, fav: ['fresh', 'crispy'] },
  { id: 'bruno', name: 'Big Bruno', title: 'Loves it hot & meaty', look: { skin: '#A06A42', hair: '#2B2118', hairStyle: 2, shirt: '#E08A1E' }, skill: 0.5, fav: ['spicy', 'cheesy'] },
];

export const PLAYER_LOOK: Look = { skin: '#E8B48F', hair: '#2B2118', hairStyle: 0, shirt: '#FFFFFF' };
export const PLAYER_ID = 'you';

/* ---------- the baking challenge: market ---------- */

export const BUDGET = 24;

export type Slot = 'flour' | 'salt' | 'yeast' | 'tomatoes' | 'cheese';
export interface Good { id: string; slot: Slot; name: string; price: number; tier: 1 | 2; note: string }

export const SLOTS: { id: Slot; label: string; emoji: string }[] = [
  { id: 'flour', label: 'Flour', emoji: '🌾' },
  { id: 'salt', label: 'Salt', emoji: '🧂' },
  { id: 'yeast', label: 'Yeast', emoji: '🫧' },
  { id: 'tomatoes', label: 'Tomatoes', emoji: '🍅' },
  { id: 'cheese', label: 'Cheese', emoji: '🧀' },
];

export const GOODS: Good[] = [
  { id: 'flour-1', slot: 'flour', name: 'All-purpose flour', price: 2, tier: 1, note: 'Does the job' },
  { id: 'flour-2', slot: 'flour', name: '“00” pizza flour', price: 4, tier: 2, note: 'Soft, stretchy dough' },
  { id: 'salt-1', slot: 'salt', name: 'Table salt', price: 1, tier: 1, note: 'Plain and salty' },
  { id: 'salt-2', slot: 'salt', name: 'Sea salt', price: 2, tier: 2, note: 'Rounder flavour' },
  { id: 'yeast-1', slot: 'yeast', name: 'Dry yeast', price: 1, tier: 1, note: 'Slow to rise' },
  { id: 'yeast-2', slot: 'yeast', name: 'Fresh yeast', price: 2, tier: 2, note: 'Light, airy crust' },
  { id: 'tomatoes-1', slot: 'tomatoes', name: 'Canned tomatoes', price: 2, tier: 1, note: 'A bit watery' },
  { id: 'tomatoes-2', slot: 'tomatoes', name: 'San Marzano tomatoes', price: 4, tier: 2, note: 'Sweet and rich' },
  { id: 'cheese-1', slot: 'cheese', name: 'Shredded mozzarella', price: 3, tier: 1, note: 'Melts okay' },
  { id: 'cheese-2', slot: 'cheese', name: 'Fresh fior di latte', price: 6, tier: 2, note: 'Creamy and stretchy' },
];
export const GOOD_BY: Record<string, Good> = Object.fromEntries(GOODS.map((g) => [g.id, g]));

export interface Extra { id: string; name: string; price: number; tastes: Partial<Record<Taste, number>> }
/** Toppings at the market. `id` matches the pizza builder's ingredient art. */
export const EXTRAS: Extra[] = [
  { id: 'pepperoni', name: 'Pepperoni', price: 3, tastes: { spicy: 0.5, cheesy: 0.1 } },
  { id: 'mushrooms', name: 'Mushrooms', price: 2, tastes: { fresh: 0.4 } },
  { id: 'black-olives', name: 'Black olives', price: 2, tastes: { fresh: 0.3 } },
  { id: 'basil', name: 'Fresh basil', price: 1, tastes: { fresh: 0.4 } },
  { id: 'jalapenos', name: 'Jalapeños', price: 2, tastes: { spicy: 0.5 } },
  { id: 'chili-flakes', name: 'Chili flakes', price: 1, tastes: { spicy: 0.35 } },
  { id: 'pineapple', name: 'Pineapple', price: 2, tastes: { sweet: 0.6 } },
  { id: 'corn', name: 'Sweet corn', price: 1, tastes: { sweet: 0.35 } },
  { id: 'parmesan', name: 'Parmesan', price: 3, tastes: { cheesy: 0.4 } },
  { id: 'sausage', name: 'Italian sausage', price: 3, tastes: { spicy: 0.3, cheesy: 0.1 } },
];
export const EXTRA_BY: Record<string, Extra> = Object.fromEntries(EXTRAS.map((e) => [e.id, e]));
export const MAX_TOPPINGS = 5;

export interface Basket {
  /** slot → chosen good id */
  goods: Partial<Record<Slot, string>>;
  /** extra ids */
  extras: string[];
}
export const emptyBasket = (): Basket => ({ goods: {}, extras: [] });

export function spent(b: Basket): number {
  const g = Object.values(b.goods).reduce((s, id) => s + (id ? GOOD_BY[id].price : 0), 0);
  const e = b.extras.reduce((s, id) => s + EXTRA_BY[id].price, 0);
  return Math.round((g + e) * 100) / 100;
}
export const missing = (b: Basket): Slot[] => SLOTS.map((s) => s.id).filter((s) => !b.goods[s]);

/** 0..100: how good the essentials are. All basic = 45, all premium = 100. */
export function ingredientScore(goods: Basket['goods']): number {
  const sum = SLOTS.reduce((s, sl) => s + (goods[sl.id] ? GOOD_BY[goods[sl.id]!].tier : 1), 0);
  return 45 + (sum - 5) * 11;
}

/** 0..100: a pizza with a few well-chosen toppings is best; plain or crowded is worse. */
export function harmonyScore(extras: readonly string[]): number {
  const n = extras.length;
  const base = [35, 62, 78, 88, 80, 66][Math.min(n, 5)];
  const kinds = new Set<Taste>();
  for (const id of extras) for (const t of Object.keys(EXTRA_BY[id].tastes) as Taste[]) kinds.add(t);
  const sweetHeat = kinds.has('sweet') && kinds.has('spicy') ? 8 : 0; // hot honey logic
  const balanced = kinds.size >= 2 ? 6 : 0;
  return clamp(base + balanced + sweetHeat);
}

/* ---------- the baking challenge: craft ---------- */

/** Timing: 100 on target, falling to 0 at `tol` away. */
export const timingScore = (offset: number, tol: number) => clamp(Math.round(100 * (1 - Math.abs(offset) / tol)));

/** Oven: take the pizza out when the heat bar is in the golden zone. */
export const OVEN_GOLD = 79;
export const ovenScore = (heat: number) => (heat >= 100 ? 8 : clamp(Math.round(100 - Math.abs(heat - OVEN_GOLD) * 4.2)));
export const ovenVerdict = (heat: number) => (heat >= 100 ? 'Burnt to a crisp!' : heat < OVEN_GOLD - 14 ? 'Still pale and doughy' : heat < OVEN_GOLD - 4 ? 'Almost there' : heat <= OVEN_GOLD + 4 ? 'Perfect golden crust!' : heat <= OVEN_GOLD + 12 ? 'A little dark' : 'Quite burnt');

export interface Bake {
  chefId: string;
  name: string;
  goods: Basket['goods'];
  extras: string[];
  ingr: number;
  knead: number;
  oven: number;
  harmony: number;
  /** overall quality 0..100 */
  q: number;
  profile: Record<Taste, number>;
}

export const quality = (ingr: number, knead: number, oven: number, harmony: number) =>
  Math.round(ingr * 0.3 + knead * 0.22 + oven * 0.3 + harmony * 0.18);

export function profileOf(goods: Basket['goods'], extras: readonly string[], oven: number): Record<Taste, number> {
  const p: Record<Taste, number> = { cheesy: goods.cheese === 'cheese-2' ? 0.6 : 0.35, spicy: 0, fresh: goods.tomatoes === 'tomatoes-2' ? 0.25 : 0.1, sweet: goods.tomatoes === 'tomatoes-2' ? 0.1 : 0, crispy: oven / 110 };
  for (const id of extras) for (const [t, v] of Object.entries(EXTRA_BY[id].tastes) as [Taste, number][]) p[t] = p[t] + v;
  for (const t of Object.keys(p) as Taste[]) p[t] = Math.min(1, p[t]);
  return p;
}

export function makeBake(chefId: string, name: string, b: Basket, knead: number, oven: number): Bake {
  const ingr = ingredientScore(b.goods);
  const harmony = harmonyScore(b.extras);
  return { chefId, name, goods: b.goods, extras: b.extras, ingr, knead, oven, harmony, q: quality(ingr, knead, oven, harmony), profile: profileOf(b.goods, b.extras, oven) };
}

/** What an AI chef buys and bakes. Better chefs choose premium goods more often and bake more steadily. */
export function rivalBake(r: Rival, rnd: Rnd): Bake {
  const goods: Basket['goods'] = {};
  for (const s of SLOTS) {
    const tier = rnd() < 0.3 + r.skill * 0.45 ? 2 : 1;
    goods[s.id] = GOODS.find((g) => g.slot === s.id && g.tier === tier)!.id;
  }
  // pick toppings that fit what this chef likes
  const liked = EXTRAS.filter((e) => r.fav.some((t) => (e.tastes[t] ?? 0) > 0));
  const n = 2 + Math.floor(rnd() * 2);
  const extras = shuffle(liked, rnd).slice(0, n).map((e) => e.id);
  const knead = clamp(Math.round(r.skill * 100 + (rnd() - 0.5) * 34));
  const oven = clamp(Math.round(r.skill * 100 + (rnd() - 0.5) * 38));
  return makeBake(r.id, r.name, { goods, extras }, knead, oven);
}

/* ---------- the customers ---------- */

export interface Diner { id: string; name: string; look: Look; likes: Taste }
const DINERS: Diner[] = [
  { id: 'd1', name: 'Rosa', look: { skin: '#F5D0B0', hair: '#B23A2A', hairStyle: 3, shirt: '#8E4FA3' }, likes: 'cheesy' },
  { id: 'd2', name: 'Milo', look: { skin: '#7A4B2C', hair: '#2B2118', hairStyle: 2, shirt: '#3B6FB6' }, likes: 'spicy' },
  { id: 'd3', name: 'Juniper', look: { skin: '#E8B48F', hair: '#D9A441', hairStyle: 1, shirt: '#6E7F21' }, likes: 'fresh' },
  { id: 'd4', name: 'Ari', look: { skin: '#C98E62', hair: '#5A3A22', hairStyle: 0, shirt: '#C42F20' }, likes: 'crispy' },
  { id: 'd5', name: 'Noor', look: { skin: '#A06A42', hair: '#2B2118', hairStyle: 3, shirt: '#E08A1E' }, likes: 'sweet' },
  { id: 'd6', name: 'Theo', look: { skin: '#F5D0B0', hair: '#6B6B6B', hairStyle: 0, shirt: '#2A8C88' }, likes: 'cheesy' },
  { id: 'd7', name: 'Lena', look: { skin: '#E8B48F', hair: '#2B2118', hairStyle: 1, shirt: '#8E4FA3' }, likes: 'spicy' },
  { id: 'd8', name: 'Kai', look: { skin: '#5A3520', hair: '#2B2118', hairStyle: 2, shirt: '#E08A1E' }, likes: 'fresh' },
  { id: 'd9', name: 'Ines', look: { skin: '#F5D0B0', hair: '#A0652A', hairStyle: 3, shirt: '#3B6FB6' }, likes: 'crispy' },
  { id: 'd10', name: 'Omar', look: { skin: '#C98E62', hair: '#2B2118', hairStyle: 0, shirt: '#6E7F21' }, likes: 'sweet' },
];
export const VOTERS = 7;
export const pickDiners = (rnd: Rnd): Diner[] => shuffle(DINERS, rnd).slice(0, VOTERS);

export interface Vote { diner: Diner; winner: string; appeals: Record<string, number>; line: string }

const PRAISE: Record<Taste, string[]> = {
  cheesy: ['So gooey and cheesy!', 'That cheese pull!', 'Melty perfection!'],
  spicy: ['I love that kick!', 'Hot, hot, hot, in the best way!', 'The heat is just right!'],
  fresh: ['So fresh and bright!', 'You can taste the garden!', 'Every topping sings!'],
  sweet: ['A little sweet, so good!', 'That sweetness is genius!', 'Sweet and savoury magic!'],
  crispy: ['Wow, that crunchy crust!', 'Golden and crispy!', 'The crust is perfect!'],
};

/** How much a diner likes a pizza: mostly how well it was made, plus whether it suits their taste. */
export function appeal(bake: Bake, diner: Diner, rnd: Rnd): number {
  return bake.q * 0.7 + bake.profile[diner.likes] * 100 * 0.3 + (rnd() - 0.5) * 12;
}

export function castVotes(bakes: Bake[], diners: Diner[], rnd: Rnd): Vote[] {
  return diners.map((diner) => {
    const appeals: Record<string, number> = {};
    for (const b of bakes) appeals[b.chefId] = appeal(b, diner, rnd);
    const winner = bakes.reduce((best, b) => (appeals[b.chefId] > appeals[best.chefId] ? b : best)).chefId;
    const line = `${pick(PRAISE[diner.likes], rnd)} You’re the best baking chef!`;
    return { diner, winner, appeals, line };
  });
}

export interface Standing { id: string; name: string; score: number; extra?: string }

/** Votes decide it; a tie goes to the better-made pizza. */
export function tally(votes: Vote[], bakes: Bake[]): Standing[] {
  const count: Record<string, number> = Object.fromEntries(bakes.map((b) => [b.chefId, 0]));
  for (const v of votes) count[v.winner]++;
  return bakes
    .map((b) => ({ id: b.chefId, name: b.name, score: count[b.chefId], extra: `Quality ${b.q}`, q: b.q }))
    .sort((a, b) => b.score - a.score || b.q - a.q)
    .map(({ id, name, score, extra }) => ({ id, name, score, extra }));
}

/* ---------- other challenges: scoring the rivals ---------- */

/** A rival's score in a skill challenge: their skill with some good-day / bad-day luck. */
export const rivalScore = (r: Rival, rnd: Rnd, spread = 26): number => clamp(Math.round(r.skill * 88 + (rnd() - 0.5) * spread));

export function rank(player: { name: string; score: number }, rivals: Rival[], rnd: Rnd, spread?: number): Standing[] {
  return [{ id: PLAYER_ID, name: player.name, score: clamp(Math.round(player.score)) },
    ...rivals.map((r) => ({ id: r.id, name: r.name, score: rivalScore(r, rnd, spread) }))]
    .sort((a, b) => b.score - a.score || (a.id === PLAYER_ID ? -1 : 1));
}

/* ---------- Taste Detective quiz ---------- */

export interface Question { clue: string; options: string[]; answer: string }
export const QUIZ: Question[] = [
  { clue: 'Sweet, peppery leaves that crown a Margherita.', options: ['Basil', 'Spinach', 'Parsley', 'Mint'], answer: 'Basil' },
  { clue: 'Which soft white cheese melts on a classic Margherita?', options: ['Mozzarella', 'Blue cheese', 'Cheddar', 'Brie'], answer: 'Mozzarella' },
  { clue: 'Where was pizza first made, in Naples?', options: ['Italy', 'France', 'Greece', 'Mexico'], answer: 'Italy' },
  { clue: 'What makes dough rise and get puffy?', options: ['Yeast', 'Sugar', 'Pepper', 'Vinegar'], answer: 'Yeast' },
  { clue: 'Salty, crumbly white cheese from Greece.', options: ['Feta', 'Mozzarella', 'Parmesan', 'Ricotta'], answer: 'Feta' },
  { clue: 'Thin slices of spicy cured sausage, America’s favourite topping.', options: ['Pepperoni', 'Ham', 'Bacon', 'Salami'], answer: 'Pepperoni' },
  { clue: 'A small green pepper that brings the fire.', options: ['Jalapeño', 'Cucumber', 'Pea', 'Lime'], answer: 'Jalapeño' },
  { clue: 'The fruit that sparks the biggest pizza arguments.', options: ['Pineapple', 'Banana', 'Apple', 'Mango'], answer: 'Pineapple' },
  { clue: 'The red, green and white pizza honours which flag?', options: ['Italy', 'Spain', 'Hungary', 'Mexico'], answer: 'Italy' },
  { clue: 'Which flour makes soft, stretchy Neapolitan dough?', options: ['“00” flour', 'Corn flour', 'Rice flour', 'Almond flour'], answer: '“00” flour' },
  { clue: 'A real Neapolitan pizza bakes in a…', options: ['Wood-fired oven', 'Microwave', 'Steamer', 'Toaster'], answer: 'Wood-fired oven' },
  { clue: 'Hard, nutty Italian cheese grated over pasta and pizza.', options: ['Parmesan', 'Cream cheese', 'Halloumi', 'Gouda'], answer: 'Parmesan' },
];
export const QUESTIONS_PER_GAME = 6;
export const QUESTION_SECONDS = 12;
export const pickQuiz = (rnd: Rnd): Question[] => shuffle(QUIZ, rnd).slice(0, QUESTIONS_PER_GAME).map((q) => ({ ...q, options: shuffle(q.options, rnd) }));

/** Right answer: 12 points plus up to 4.67 for speed; the six questions top out at 100. */
export function quizPoints(correct: boolean, secondsUsed: number): number {
  if (!correct) return 0;
  const speed = clamp(1 - (secondsUsed - 2) / 8, 0, 1);
  return 100 / QUESTIONS_PER_GAME * (0.72 + 0.28 * speed);
}

/* ---------- Dough Toss ---------- */

export const TOSSES = 5;
/** The dough is flat (a full circle) at 0° and 180°; edge-on at 90°. Score by how close to flat you catch it. */
export function tossScore(angleDeg: number): number {
  const m = ((angleDeg % 180) + 180) % 180;
  const off = Math.min(m, 180 - m);
  return clamp(Math.round(100 * (1 - off / 55)));
}
export const tossSpeed = (round: number) => 260 + round * 70; // degrees per second

/* ---------- Delivery Dash ---------- */

export const DASH_SECONDS = 24;
export const LANES = 3;
export interface Thing { id: number; lane: number; at: number; kind: 'box' | 'cone' }

/** Everything on the road, as the time (seconds) it reaches the scooter. */
export function dashRoad(rnd: Rnd): Thing[] {
  const out: Thing[] = [];
  let id = 0;
  for (let t = 1.6; t < DASH_SECONDS - 0.5; t += 0.62) {
    const r = rnd();
    const lane = Math.floor(rnd() * LANES);
    if (r < 0.5) out.push({ id: id++, lane, at: t, kind: 'cone' });
    else if (r < 0.88) out.push({ id: id++, lane, at: t, kind: 'box' });
    // sometimes block a second lane so you must steer
    if (r < 0.28) out.push({ id: id++, lane: (lane + 1 + Math.floor(rnd() * 2)) % LANES, at: t, kind: 'cone' });
  }
  return out;
}
export const dashScore = (boxes: number, survived: number) => clamp(Math.round(boxes * 6 + (survived / DASH_SECONDS) * 40));
export const LIVES = 3;
