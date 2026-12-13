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

/* ---------- the trophy cabinet ---------- */

export const CHALLENGE_IDS = ['bake', 'toss', 'taste', 'dash', 'basket', 'blind'] as const;
export type ChallengeId = (typeof CHALLENGE_IDS)[number];
export interface Cabinet { wins: Partial<Record<ChallengeId, number>>; played: Partial<Record<ChallengeId, number>>; best: Partial<Record<ChallengeId, number>> }

/** Reads a saved cabinet from any older (or damaged) save: unknown games and junk numbers are dropped, missing games just start at zero. */
export function sanitizeCabinet(raw: unknown): Cabinet {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const table = (v: unknown): Partial<Record<ChallengeId, number>> => {
    const out: Partial<Record<ChallengeId, number>> = {};
    if (!v || typeof v !== 'object') return out;
    for (const id of CHALLENGE_IDS) {
      const n = (v as Record<string, unknown>)[id];
      if (typeof n === 'number' && Number.isFinite(n) && n >= 0) out[id] = Math.round(n);
    }
    return out;
  };
  return { wins: table(src.wins), played: table(src.played), best: table(src.best) };
}

/* ---------- Mystery Basket ---------- */

export const MYSTERY_SIZE = 3;
export const PANTRY_PICKS = 2;
export const PANTRY_BUDGET = 4;
/** The host supplies the same good dough, sauce and cheese to every chef: only the toppings and the bake differ. */
export const HOUSE_GOODS: Basket['goods'] = { flour: 'flour-2', salt: 'salt-2', yeast: 'yeast-1', tomatoes: 'tomatoes-2', cheese: 'cheese-1' };

/** The taste each topping is mostly about. */
export const mainTaste = (id: string): Taste => {
  const t = Object.entries(EXTRA_BY[id].tastes) as [Taste, number][];
  return t.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
};

const tkey = (a: string, b: string) => (a < b ? `${a}+${b}` : `${b}+${a}`);
/** How two tastes get on: +2 dream team, 0 fine, -2 they fight. */
const TASTE_MATCH: Record<string, [number, string]> = {
  [tkey('cheesy', 'cheesy')]: [0.5, 'Extra cheesy'],
  [tkey('cheesy', 'spicy')]: [1.5, 'Cheese cools the heat'],
  [tkey('cheesy', 'fresh')]: [1.5, 'Creamy and fresh'],
  [tkey('cheesy', 'sweet')]: [0.5, 'Sweet and cheesy'],
  [tkey('spicy', 'spicy')]: [-1, 'Too much fire!'],
  [tkey('spicy', 'fresh')]: [0.5, 'Fresh with a kick'],
  [tkey('spicy', 'sweet')]: [1.5, 'Sweet heat'],
  [tkey('fresh', 'fresh')]: [1, 'Straight from the garden'],
  [tkey('fresh', 'sweet')]: [-1, 'Fresh and sweet clash'],
  [tkey('sweet', 'sweet')]: [-1, 'Way too sweet'],
};
/** Famous pairings and famous disasters that beat the general rule. */
const PAIR_MATCH: Record<string, [number, string]> = {
  [tkey('pineapple', 'jalapenos')]: [2, 'Sweet heat, a famous combo'],
  [tkey('pineapple', 'basil')]: [-2, 'Basil and pineapple fight'],
  [tkey('pineapple', 'black-olives')]: [-2, 'Briny olives sour the pineapple'],
  [tkey('pineapple', 'mushrooms')]: [-1.5, 'Earthy meets tropical: odd'],
  [tkey('basil', 'parmesan')]: [2, 'A true Italian classic'],
  [tkey('mushrooms', 'sausage')]: [2, 'Earthy and meaty'],
  [tkey('pepperoni', 'mushrooms')]: [1.5, 'A pizzeria classic'],
  [tkey('black-olives', 'parmesan')]: [1.5, 'Salty and nutty'],
  [tkey('corn', 'jalapenos')]: [1.5, 'Little pops of sweet heat'],
  [tkey('pepperoni', 'sausage')]: [-0.5, 'Meat on meat, a bit heavy'],
};

export interface PairNote { a: string; b: string; score: number; note: string }
/** One pair of toppings: the famous-pair table first, then the general taste rule. */
export function pairMatch(a: string, b: string): PairNote {
  const [score, note] = PAIR_MATCH[tkey(a, b)] ?? TASTE_MATCH[tkey(mainTaste(a), mainTaste(b))];
  return { a, b, score, note };
}
/** A cheesy topping (parmesan) smooths over clashes: bad pairs count half. */
export const hasGlue = (ids: readonly string[]) => ids.some((id) => (EXTRA_BY[id].tastes.cheesy ?? 0) >= 0.4);

/** Every pair on the pizza, best first, with clashes softened if there is cheese to glue them. */
export function pairNotes(ids: readonly string[]): PairNote[] {
  const glue = hasGlue(ids);
  const out: PairNote[] = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const p = pairMatch(ids[i], ids[j]);
    out.push(glue && p.score < 0 ? { ...p, score: p.score / 2 } : p);
  }
  return out.sort((x, y) => y.score - x.score);
}

/** 0..100: how well the toppings get on. Three random ones average about 55; great picks reach the 80s. */
export function mysteryHarmony(ids: readonly string[]): number {
  const pairs = pairNotes(ids);
  if (!pairs.length) return 40;
  const avg = pairs.reduce((s, p) => s + p.score, 0) / pairs.length;
  const size = [0, 0, 0, 0, 4, 2][Math.min(ids.length, 5)];
  return clamp(Math.round(55 + avg * 22 + size));
}

/** Three different toppings everyone has to use. */
export const pickMysteryBasket = (rnd: Rnd): string[] => shuffle(EXTRAS, rnd).slice(0, MYSTERY_SIZE).map((e) => e.id);
export const pantryFor = (basket: readonly string[]): Extra[] => EXTRAS.filter((e) => !basket.includes(e.id));
export const pantryCost = (picks: readonly string[]) => picks.reduce((s, id) => s + EXTRA_BY[id].price, 0);
export const canAddPantry = (picks: readonly string[], id: string) =>
  !picks.includes(id) && picks.length < PANTRY_PICKS && pantryCost(picks) + EXTRA_BY[id].price <= PANTRY_BUDGET;

/** Every legal set of pantry picks (none, one or two within budget). */
export function pantryOptions(basket: readonly string[]): string[][] {
  const p = pantryFor(basket).map((e) => e.id);
  const out: string[][] = [[]];
  for (let i = 0; i < p.length; i++) {
    if (canAddPantry([], p[i])) out.push([p[i]]);
    for (let j = i + 1; j < p.length; j++) if (canAddPantry([p[i]], p[j])) out.push([p[i], p[j]]);
  }
  return out;
}
/** The pantry picks with the best harmony: shown after the contest as a chef's tip. */
export function bestPantry(basket: readonly string[]): { picks: string[]; harmony: number } {
  return pantryOptions(basket)
    .map((picks) => ({ picks, harmony: mysteryHarmony([...basket, ...picks]) }))
    .reduce((a, b) => (b.harmony > a.harmony ? b : a));
}

/** The whole pizza: harmony matters most here, then the bake. */
export function makeMysteryBake(chefId: string, name: string, basket: readonly string[], picks: readonly string[], oven: number): Bake {
  const extras = [...basket, ...picks];
  const harmony = mysteryHarmony(extras);
  const b = makeBake(chefId, name, { goods: HOUSE_GOODS, extras }, 100, oven);
  return { ...b, harmony, q: Math.round(harmony * 0.6 + oven * 0.4) };
}

/** A rival raids the pantry: better chefs judge the pairings better and bake more steadily. */
export function rivalMystery(r: Rival, basket: readonly string[], rnd: Rnd): Bake {
  const noise = (1 - r.skill) * 70;
  const picks = pantryOptions(basket)
    .map((p) => ({ p, v: mysteryHarmony([...basket, ...p]) + (rnd() - 0.5) * noise + (p.some((id) => r.fav.includes(mainTaste(id))) ? 4 : 0) }))
    .reduce((a, b) => (b.v > a.v ? b : a)).p;
  const oven = clamp(Math.round(40 + r.skill * 60 + (rnd() - 0.5) * 38));
  return makeMysteryBake(r.id, r.name, basket, picks, oven);
}

/* ---------- Blind Taste Test ---------- */

export const BLIND_ROUNDS = 5;
export const BLIND_SECONDS = 15;
export const BLIND_OPTIONS = 4;
/** Options must taste clearly different from the answer (sum of bar differences). */
export const BLIND_MIN_GAP = 0.3;
export const TASTES: Taste[] = ['cheesy', 'spicy', 'fresh', 'sweet', 'crispy'];
const BLIND_GOODS: Basket['goods'] = { flour: 'flour-1', salt: 'salt-1', yeast: 'yeast-1', tomatoes: 'tomatoes-1', cheese: 'cheese-1' };
const BLIND_OVEN = 80;

/** What you notice when you bite into each topping. */
export const SENSES: Record<string, string> = {
  pepperoni: 'little curled cups of smoky spice',
  mushrooms: 'something soft and earthy',
  'black-olives': 'a salty, briny bite',
  basil: 'a leafy, fragrant whiff',
  jalapenos: 'juicy green rings of fire',
  'chili-flakes': 'tiny red sparks on the tongue',
  pineapple: 'a burst of tropical juice',
  corn: 'little golden pops',
  parmesan: 'a nutty, sharp tang',
  sausage: 'herby, meaty crumbles',
};

export const blindProfile = (combo: readonly string[]) => profileOf(BLIND_GOODS, combo, BLIND_OVEN);
export const tasteGap = (a: Record<Taste, number>, b: Record<Taste, number>) => TASTES.reduce((s, t) => s + Math.abs(a[t] - b[t]), 0);

export interface BlindRound { options: string[][]; answer: number; profile: Record<Taste, number>; hint: string }

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
const randomCombo = (n: number, rnd: Rnd, must?: string) => {
  const rest = shuffle(EXTRAS.map((e) => e.id).filter((id) => id !== must), rnd);
  return must ? [must, ...rest.slice(0, n - 1)] : rest.slice(0, n);
};

/** One covered slice: the real combo, three combos that taste clearly different, and a hint that two of the decoys share. */
export function makeBlindRound(round: number, rnd: Rnd): BlindRound {
  const n = round < 2 ? 2 : 3;
  const real = randomCombo(n, rnd);
  const profile = blindProfile(real);
  const hinted = real[Math.floor(rnd() * real.length)];
  const decoys: string[][] = [];
  for (let tries = 0; decoys.length < BLIND_OPTIONS - 1 && tries < 400; tries++) {
    // the first two decoys also contain the hinted topping, so the hint alone does not give it away
    const c = randomCombo(n, rnd, decoys.length < 2 && tries < 300 ? hinted : undefined);
    if (tasteGap(blindProfile(c), profile) < BLIND_MIN_GAP) continue;
    if ([real, ...decoys].some((d) => sameSet(d, c))) continue;
    decoys.push(c);
  }
  const options = shuffle([real, ...decoys], rnd);
  return { options, answer: options.findIndex((o) => o === real), profile, hint: `You notice ${SENSES[hinted]}.` };
}
export const makeBlindTest = (rnd: Rnd): BlindRound[] => Array.from({ length: BLIND_ROUNDS }, (_, i) => makeBlindRound(i, rnd));

/** Right answer: 14 points plus up to 6 for speed; five rounds top out at 100. */
export function blindPoints(correct: boolean, secondsUsed: number): number {
  if (!correct) return 0;
  const speed = clamp(1 - (secondsUsed - 2) / (BLIND_SECONDS - 4), 0, 1);
  return (100 / BLIND_ROUNDS) * (0.7 + 0.3 * speed);
}

export interface Guess { id: string; pick: number; correct: boolean; seconds: number; points: number }
/** A rival tastes the slice: skill decides how often they are right and how quickly they answer. */
export function rivalGuess(r: Rival, round: BlindRound, rnd: Rnd): Guess {
  const correct = rnd() < 0.3 + r.skill * 0.5;
  const wrong = round.options.map((_, i) => i).filter((i) => i !== round.answer);
  const pick = correct ? round.answer : wrong[Math.floor(rnd() * wrong.length)];
  const seconds = Math.round(Math.min(BLIND_SECONDS, BLIND_SECONDS * (0.3 + rnd() * 0.5) * (1.3 - r.skill * 0.6)) * 10) / 10;
  return { id: r.id, pick, correct, seconds, points: blindPoints(correct, seconds) };
}

/** Totals after the last round, best first; a tie goes to the player. */
export function blindStandings(player: { name: string; score: number; right: number }, rivals: { r: Rival; score: number; right: number }[]): Standing[] {
  return [{ id: PLAYER_ID, name: player.name, score: Math.round(player.score), extra: `${player.right}/${BLIND_ROUNDS} right` },
    ...rivals.map(({ r, score, right }) => ({ id: r.id, name: r.name, score: Math.round(score), extra: `${right}/${BLIND_ROUNDS} right` }))]
    .sort((a, b) => b.score - a.score || (a.id === PLAYER_ID ? -1 : b.id === PLAYER_ID ? 1 : 0));
}

/* ---------- playing with friends ---------- */

/** What a chef made, as sent to friends (each device rebuilds the pizza from it, so it's judged the same way). */
export interface BakeWire { g?: Record<string, string>; x?: string[]; k?: number; o?: number }
export interface PartyEntry { id: string; name: string; score: number; extra?: string; bk?: BakeWire }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v)) : 0);

/** A friend's pizza from what they sent, checked against the rules (budget, toppings, the shared basket). */
export function readBake(game: ChallengeId, seed: number, id: string, name: string, bk: BakeWire | undefined): Bake | null {
  if (!bk || typeof bk !== 'object') return null;
  const xs = Array.isArray(bk.x) ? [...new Set(bk.x.filter((x): x is string => typeof x === 'string' && !!EXTRA_BY[x]))] : [];
  if (game === 'basket') {
    const basket = pickMysteryBasket(seeded01(seed));
    const picks: string[] = [];
    for (const x of xs) if (!basket.includes(x) && canAddPantry(picks, x)) picks.push(x);
    return makeMysteryBake(id, name, basket, picks, num(bk.o));
  }
  if (game !== 'bake') return null;
  const goods: Basket['goods'] = {};
  for (const s of SLOTS) {
    const gid = bk.g?.[s.id];
    if (typeof gid !== 'string' || GOOD_BY[gid]?.slot !== s.id) return null;
    goods[s.id] = gid;
  }
  const basket: Basket = { goods, extras: xs.slice(0, MAX_TOPPINGS) };
  if (spent(basket) > BUDGET) return null;
  return makeBake(id, name, basket, num(bk.k), num(bk.o));
}

/** The shared random numbers of a round: the same seed gives every friend the same quiz, road or basket. */
export function seeded01(seed: number): Rnd {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Final standings for friends: judges vote on the pizzas in the baking games, the best score wins the others. */
export function partyResults(game: ChallengeId, seed: number, entries: PartyEntry[]): { list: Standing[]; votes: Vote[] } {
  const sorted = [...entries].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (game === 'bake' || game === 'basket') {
    const bakes = sorted.map((e) => readBake(game, seed, e.id, e.name, e.bk)).filter((b): b is Bake => !!b);
    if (!bakes.length) return { list: [], votes: [] };
    const rnd = seeded01(seed ^ 0x2f6b1d);
    const votes = castVotes(bakes, pickDiners(rnd), rnd);
    return { list: tally(votes, bakes), votes };
  }
  const list = sorted.map((e) => ({ id: e.id, name: e.name, score: clamp(Math.round(e.score)), ...(e.extra ? { extra: e.extra } : {}) }))
    .sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1));
  return { list, votes: [] };
}
