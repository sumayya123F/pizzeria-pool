// A day at Bakery Bay: early prep, the morning rush, a calmer afternoon, then close.
// Everything here is pure: the component keeps a DayState and calls these to change it.
import type { Look } from '../game/shop';
import {
  FLAVOURS, FROSTINGS, PRODUCTS, TOPPINGS, ovenSlots, productsOn,
  type Flavour, type FrostId, type ProductId, type TempId, type ToppingId,
} from './recipes';
import { BURNT, COLLAPSE, GOLDEN, PROVED, avg, bakeScore, bakeState, bakeWord, batchQuality, heatRate, proofScore, proofWord, tempPenalty } from './skills';
import { TEMPS } from './recipes';
import {
  SEASONS, SEASON_BONUS, SPECIAL_BONUS, WASTE, XP, benchMax, difficulty, extraOven, has, patienceAt, proofSlots,
  type EventId, type Pantry, type Season, missingFor, usePantry,
} from './progress';

type Rnd = () => number;
const r2 = (n: number) => Math.round(n * 100) / 100;
const pick = <T,>(xs: readonly T[], rnd: Rnd): T => xs[Math.floor(rnd() * xs.length) % xs.length];

/* ---------- the clock (minutes after midnight) ---------- */

export const PREP_START = 5 * 60 + 30;
export const OPEN = 7 * 60;
export const RUSH_END = 9 * 60 + 30;
export const CLOSE = 14 * 60;
/** Real seconds per minute on the bakery clock: a whole day is about six minutes. */
export const SECS_PER_MIN = 0.72;
export const MAX_QUEUE = 5;
/** Out of the oven this recently (minutes) counts as fresh: it sells for a bonus. */
export const FRESH_MINS = 45;
export const FRESH_BONUS = 0.25;
export const DELIVERY_FEE = 3;

export const clockText = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = Math.floor(m % 60);
  return `${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')}${h < 12 ? 'am' : 'pm'}`;
};
export const isRush = (clock: number) => clock >= OPEN && clock < RUSH_END;
export const freshFor = (upgrades: readonly string[]) => (upgrades.includes('dome') ? 80 : FRESH_MINS);
export const isFresh = (item: CaseItem, clock: number, upgrades: readonly string[]) => clock - item.at <= freshFor(upgrades);
export const priceOf = (p: ProductId, upgrades: readonly string[]) => r2(PRODUCTS[p].price + (p === 'cookie' && upgrades.includes('cutters') ? 0.4 : 0));
/** Today's price: the daily special, the season's dish and the gold-leaf finish all pay more. */
export function unitPrice(d: Pick<DayState, 'upgrades' | 'special' | 'season' | 'level'>, p: ProductId): number {
  const decorated = PRODUCTS[p].steps.includes('decorate') || PRODUCTS[p].steps.includes('glaze');
  return r2(priceOf(p, d.upgrades) * (d.special === p ? 1 + SPECIAL_BONUS : 1) * (d.season && SEASONS[d.season].product === p ? 1 + SEASON_BONUS : 1) * (decorated && has(d.level ?? 1, 'fancy') ? 1.1 : 1));
}
/** The name it sells under today (the season renames one thing). */
export const nameToday = (d: Pick<DayState, 'season'>, p: ProductId) => (d.season && SEASONS[d.season].product === p ? SEASONS[d.season].dish : PRODUCTS[p].name);

/* ---------- people ---------- */

export interface CaseItem { q: number; at: number; tint?: string }
export type Stock = Record<ProductId, CaseItem[]>;
export interface Want { product: ProductId; n: number }
export interface CakeSpec { flavour: Flavour; layers: number; frosting: FrostId; topping: ToppingId; candles: number; name: string }
export interface CakeMade { flavour?: Flavour; layers: number; frosting?: FrostId; toppings: ToppingId[]; candles: number; name: string }

export type ShopperKind = 'walkin' | 'regular' | 'birthday' | 'pickup';
export interface Shopper {
  id: string; name: string; look: Look; kind: ShopperKind;
  wants: Want[];
  /** seconds they will wait, and how many are left */
  patience: number; left: number;
  /** they asked for something warm from the oven */
  fresh: boolean;
  regular?: string;
  /** a birthday order (kind 'birthday') or the cake they've come to collect (kind 'pickup') */
  orderId?: string;
  /** what they say at the counter */
  line: string;
  /** a family or group: the others with them */
  group?: Look[];
  /** the food critic: writes a review */
  critic?: boolean;
  /** fussy: short patience, big tips */
  picky?: boolean;
}
export interface Special {
  id: string; kind: 'birthday' | 'delivery' | 'wedding'; name: string; look: Look;
  /** pickup or delivery time on the clock */
  due: number;
  /** a delivery's basket */
  wants: Want[];
  cake?: CakeSpec;
  houseId?: string;
  /** waiting: the birthday customer hasn't ordered yet; open: to make; packed: in the van; ready: the cake is done */
  status: 'waiting' | 'open' | 'packed' | 'ready' | 'done' | 'missed';
  made?: CakeMade & { q: number };
  packed?: { product: ProductId; item: CaseItem }[];
  /** the birthday customer has come back for the cake */
  arrived?: boolean;
  /** a wedding cake: how many tiers, and the ones finished */
  tiers?: number;
  tiersMade?: (CakeMade & { q: number })[];
}
export interface Arrival { at: number; shopper?: Shopper; phone?: Special }

/* ---------- regulars ---------- */

export interface BakeryRegular { id: string; name: string; look: Look; usual: Want[]; hello: string; when: 'morning' | 'afternoon'; from: number }
const L = (skin: string, hair: string, hairStyle: 0 | 1 | 2 | 3, shirt: string): Look => ({ skin, hair, hairStyle, shirt });
export const REGULARS: BakeryRegular[] = [
  { id: 'finn', name: 'Fisherman Finn', look: L('#C98E62', '#8A8A8A', 0, '#F2C230'), usual: [{ product: 'loaf', n: 1 }], hello: 'Morning! Before the boats go out…', when: 'morning', from: 1 },
  { id: 'marisol', name: 'Marisol', look: L('#A06A42', '#2B2118', 3, '#E0403A'), usual: [{ product: 'croissant', n: 2 }], hello: 'Hi! Off to the lifeguard tower.', when: 'morning', from: 1 },
  { id: 'pia', name: 'Little Pia', look: L('#F5D0B0', '#D9A441', 1, '#5BC0EB'), usual: [{ product: 'cookie', n: 3 }], hello: 'Hiii! I brought my shell money!', when: 'afternoon', from: 1 },
  { id: 'ike', name: 'Harbourmaster Ike', look: L('#7A4B2C', '#2B2118', 2, '#1F4E79'), usual: [{ product: 'doughnut', n: 2 }, { product: 'croissant', n: 1 }], hello: 'Ahoy! The tide waits for no one.', when: 'morning', from: 3 },
  { id: 'gulliver', name: 'Mrs. Gulliver', look: L('#E8B48F', '#C9C9C9', 2, '#8E4FA3'), usual: [{ product: 'eclair', n: 1 }, { product: 'cupcake', n: 1 }], hello: 'Good afternoon, dear.', when: 'afternoon', from: 4 },
];
export const REGULAR_BY: Record<string, BakeryRegular> = Object.fromEntries(REGULARS.map((r) => [r.id, r]));

const NAMES = ['Coral', 'Wade', 'Marina', 'Skip', 'Pearl', 'Reef', 'Sandy', 'Kai', 'Nell', 'Otis', 'Shelly', 'Gus', 'Ivy', 'Bo', 'Wren', 'Juno', 'Moss', 'Ada', 'Nico', 'Lola', 'Dot', 'Rex', 'Mae', 'Tad'];
const SKIN = ['#F5D0B0', '#E8B48F', '#C98E62', '#A06A42', '#7A4B2C', '#5A3A22'];
const HAIR = ['#2B2118', '#5A3A22', '#B23A2A', '#D9A441', '#8A8A8A', '#1E1E1E', '#C9C9C9'];
const SHIRT = ['#3B6FB6', '#E08A1E', '#2A8C88', '#C42F20', '#8E4FA3', '#5BA35A', '#F4A6B8', '#F2C230', '#6FB7E8'];
const randomLook = (rnd: Rnd): Look => L(pick(SKIN, rnd), pick(HAIR, rnd), Math.floor(rnd() * 4) as 0 | 1 | 2 | 3, pick(SHIRT, rnd));

const NUM = ['no', 'a', 'two', 'three', 'four', 'five', 'six'];
export const wantWords = (w: Want) => {
  const p = PRODUCTS[w.product];
  return w.n === 1 ? (/^[aeiouÉé]/i.test(p.name) ? 'an ' : 'a ') + p.name.toLowerCase() : `${NUM[w.n] ?? w.n} ${p.plural}`;
};
export const listJoin = (xs: string[]) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
export const wantsText = (ws: Want[]) => listJoin(ws.map(wantWords));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const MORNING = ['Quick, my bus is coming!', 'Morning! It smells amazing in here.', 'Busy morning, huh?', 'Breakfast on the pier today!'];
const AFTERNOON = ['Something sweet for the beach.', 'What a lovely afternoon!', 'A little treat for later.', 'The kids are building sandcastles.'];

/** What someone wants: rush hour is bread and croissants; the afternoon is cakes and treats. */
export function makeWants(menu: readonly ProductId[], rush: boolean, day: number, rnd: Rnd, bias: Partial<Record<ProductId, number>> = {}, combo?: number): Want[] {
  const weight = (id: ProductId) => {
    const t = PRODUCTS[id].time;
    if (id === 'cake') return rush ? 0 : 0.7;
    return (rush ? (t === 'morning' ? 5 : t === 'any' ? 1.5 : 0.3) : t === 'afternoon' ? 3 : t === 'any' ? 2.5 : 0.8) * (bias[id] ?? 1);
  };
  const pool = menu.filter((id) => weight(id) > 0);
  const choose = (not: ProductId[]) => {
    const xs = pool.filter((x) => !not.includes(x));
    const total = xs.reduce((a, x) => a + weight(x), 0);
    let r = rnd() * total;
    for (const x of xs) { r -= weight(x); if (r <= 0) return x; }
    return xs[xs.length - 1];
  };
  const kinds = pool.length > 1 && rnd() < (combo ?? (day === 1 ? 0.2 : 0.38)) ? 2 : 1;
  const out: Want[] = [];
  for (let i = 0; i < kinds; i++) {
    const id = choose(out.map((w) => w.product));
    if (!id) break;
    const n = id === 'cake' ? 1 : id === 'cookie' ? 2 + Math.floor(rnd() * 3) : 1 + (rnd() < (kinds === 1 ? 0.45 : 0.2) ? 1 : 0);
    out.push({ product: id, n });
  }
  return out;
}

export interface Crowd { bias?: Partial<Record<ProductId, number>>; combo?: number; patience?: number }
export function makeShopper(id: string, at: number, menu: readonly ProductId[], day: number, rnd: Rnd, upgrades: readonly string[] = [], crowd: Crowd = {}): Shopper {
  const rush = at < RUSH_END;
  const wants = makeWants(menu, rush, day, rnd, crowd.bias, crowd.combo);
  const fresh = rnd() < 0.22;
  const base = rush ? 48 + rnd() * 14 : 72 + rnd() * 24;
  const patience = Math.round(base * (day === 1 ? 1.2 : 1) * (upgrades.includes('chime') ? 1.15 : 1) * (crowd.patience ?? 1) * patienceAt(at, OPEN, CLOSE));
  const chat = pick(rush ? MORNING : AFTERNOON, rnd);
  const line = fresh ? `Anything warm from the oven? ${cap(wantsText(wants))}, please!` : `${chat} ${cap(wantsText(wants))}, please!`;
  return { id, name: pick(NAMES, rnd), look: randomLook(rnd), kind: 'walkin', wants, patience, left: patience, fresh, line };
}

export function regularShopper(r: BakeryRegular, id: string, upgrades: readonly string[] = []): Shopper {
  const patience = Math.round(80 * (upgrades.includes('chime') ? 1.15 : 1));
  return { id, name: r.name, look: r.look, kind: 'regular', wants: r.usual.map((w) => ({ ...w })), patience, left: patience, fresh: false, regular: r.id, line: `${r.hello} The usual, please!` };
}

const KID_NAMES = ['Milo', 'Poppy', 'Ruby', 'Leo', 'Isla', 'Finn', 'Zara', 'Ollie', 'Mia', 'Sam', 'Ava', 'Theo', 'Luna', 'Ben', 'Ella', 'Max'];
export function makeCakeSpec(rnd: Rnd, upgrades: readonly string[] = []): CakeSpec {
  const tops = (Object.keys(TOPPINGS) as ToppingId[]).filter((t) => !TOPPINGS[t].needs || upgrades.includes(TOPPINGS[t].needs!));
  return {
    flavour: pick(Object.keys(FLAVOURS) as Flavour[], rnd),
    layers: 1 + Math.floor(rnd() * 3),
    frosting: pick(Object.keys(FROSTINGS) as FrostId[], rnd),
    topping: pick(tops, rnd),
    candles: 3 + Math.floor(rnd() * 7),
    name: pick(KID_NAMES, rnd),
  };
}
export const cakeSpecText = (c: CakeSpec) =>
  `a ${c.layers}-layer ${FLAVOURS[c.flavour].name.toLowerCase()} cake with ${FROSTINGS[c.frosting].name.toLowerCase()} frosting, ${TOPPINGS[c.topping].name.toLowerCase()} on top, ${c.candles} candles and “${c.name}” written on it`;

/* ---------- the day ---------- */

export interface Batch {
  id: string; product: ProductId;
  /** index of the next station in the product's steps */
  step: number;
  scores: number[];
  /** in the oven: doneness (1 is golden), seconds baked, and the wrong-temperature tally */
  heat: number; baked: number; off: number; hot: number;
  /** in the proving cupboard: how far it has risen (1 is doubled) */
  rise: number;
  flavour?: Flavour;
  layers?: number;
  made?: CakeMade;
  tint?: string;
  orderId?: string;
  /** the last station's word ("Golden brown!"), shown on the bench */
  note?: string;
}
export interface Sale { id: string; name: string; kind: ShopperKind | 'delivery' | 'wedding'; stars: number; pay: number; tip: number; walked?: boolean; sorry?: boolean; note: string; look: Look; critic?: boolean; group?: boolean }
export interface DayState {
  day: number;
  clock: number;
  phase: 'prep' | 'open' | 'closed';
  arrivals: Arrival[];
  queue: Shopper[];
  /** what you've put in the paper bag for the customer at the front */
  bag: { product: ProductId; item: CaseItem }[];
  stock: Stock;
  batches: Batch[];
  oven: (string | null)[];
  temp: TempId;
  proof: (string | null)[];
  specials: Special[];
  sales: Sale[];
  baked: Partial<Record<ProductId, number>>;
  sold: Partial<Record<ProductId, number>>;
  burnt: number;
  upgrades: string[];
  hearts: Record<string, number>;
  /** regulars whose usual you know */
  known: string[];
  menu: ProductId[];
  nextId: number;
  /** the progress level you play at, today's special, the season and the event */
  level: number;
  special?: ProductId;
  season?: Season;
  event?: EventId | null;
  /** when the doors close (a challenge closes early) */
  close: number;
  /** upkeep: flour on the floor, how grimy the oven is, the mixer jammed */
  chores: { spill: boolean; grime: number; jam: boolean };
  chorePlan: { at: number; kind: 'spill' | 'jam' }[];
  /** ingredients left (null: unlimited, in challenges) */
  pantry: Pantry | null;
  /** money lost on wasted ingredients */
  losses: number;
  /** regulars you asked for their usual today */
  asked: string[];
  /** XP earned today */
  xp: number;
  stats: DayStats;
  /** the critic's stars, once served */
  critic?: number;
}
export interface DayStats {
  perfects: number; combo: number; bestCombo: number; golden: number; rushServed: number; rushWalkouts: number; remembered: number; families: number;
  seasonal: number; specials: number; chores: number; choresNeeded: number; fixes: number; birthdays3: number; wedding3: number; mistakes: number;
}
export const emptyStats = (): DayStats => ({ perfects: 0, combo: 0, bestCombo: 0, golden: 0, rushServed: 0, rushWalkouts: 0, remembered: 0, families: 0, seasonal: 0, specials: 0, chores: 0, choresNeeded: 0, fixes: 0, birthdays3: 0, wedding3: 0, mistakes: 0 });
/** The oven gets grimy with every tray; past this it bakes unevenly until cleaned. */
export const GRIMY = 6;

export type DayEvent =
  | { kind: 'open' | 'rush-over' | 'closing' | 'closed' }
  | { kind: 'arrive' | 'walkout' | 'pickup'; name: string; regular?: boolean }
  | { kind: 'phone'; special: Special }
  | { kind: 'golden' | 'dark' | 'burnt' | 'proved' | 'collapsed'; batch: string; product: ProductId }
  | { kind: 'missed'; special: Special }
  | { kind: 'spill' | 'jam' | 'grimy' };

export const emptyStock = (): Stock => ({ loaf: [], croissant: [], cookie: [], cake: [], cupcake: [], doughnut: [], eclair: [] });

export interface DayOpts {
  upgrades?: string[];
  hearts?: Record<string, number>;
  known?: string[];
  /** a birthday cake order today */
  birthday?: boolean;
  /** how many deliveries are phoned in */
  deliveries?: number;
  /** picks a house to deliver to */
  house?: (rnd: Rnd) => string;
  /** every recipe, whatever the day (dev) */
  all?: boolean;
  /** progress level (unlocks bench space, families, critics…) */
  level?: number;
  special?: ProductId;
  season?: Season;
  event?: EventId | null;
  /** decorations on show (the waiting bench helps patience) */
  decor?: string[];
  pantry?: Pantry | null;
  /** chores happen today (default yes) */
  chores?: boolean;
}

/** Will someone order a birthday cake today? Rare: never on day 1, about one day in five, and never more than five days apart. */
export function birthdayToday(day: number, lastBirthday: number, rnd: Rnd): boolean {
  if (day < 2) return false;
  if (day - Math.max(1, lastBirthday) >= 5) return true;
  return rnd() < 0.2;
}
export const deliveriesToday = (day: number, rnd: Rnd) => (day === 1 ? 1 : 1 + (rnd() < 0.5 ? 1 : 0));

/** Families come in together: two or three more faces and a bigger order. */
export function familyOf(s: Shopper, menu: readonly ProductId[], rnd: Rnd): Shopper {
  const n = 2 + (rnd() < 0.4 ? 1 : 0);
  const pool = menu.filter((p) => p !== 'cake' && p !== 'loaf');
  const wants: Want[] = [];
  for (const p of pool.slice().sort(() => rnd() - 0.5).slice(0, Math.min(pool.length, 2 + (rnd() < 0.3 ? 1 : 0)))) wants.push({ product: p, n: p === 'cookie' ? n + 1 : Math.max(1, n - 1) });
  const patience = Math.round(s.patience * 1.4);
  return { ...s, wants: wants.length ? wants : s.wants, patience, left: patience, fresh: false, group: Array.from({ length: n }, () => randomLook(rnd)), line: `We’re a family of ${n + 1}! ${cap(wantsText(wants.length ? wants : s.wants))}, please!` };
}
export function criticOf(s: Shopper): Shopper {
  const patience = Math.round(s.patience * 0.8);
  return { ...s, name: 'Mx. Crumb', look: L('#E8B48F', '#1E1E1E', 2, '#2B2B3A'), critic: true, fresh: true, patience, left: patience, line: `I write for the Bay Gazette. ${cap(wantsText(s.wants))}. Warm, if you please.` };
}
export function pickyOf(s: Shopper): Shopper {
  const patience = Math.round(s.patience * 0.7);
  return { ...s, picky: true, patience, left: patience, line: `Quickly now, I haven’t got all day. ${cap(wantsText(s.wants))}.` };
}
export const weddingSpec = (rnd: Rnd): CakeSpec => ({ flavour: pick(['vanilla', 'lemon', 'strawberry'] as Flavour[], rnd), layers: 2, frosting: 'white', topping: pick(['berries', 'cherries'] as ToppingId[], rnd), candles: 0, name: 'LOVE' });
export const WEDDING_TIERS = 3;

/** Plans the day's customers, phone orders and (maybe) the birthday order. */
export function startDay(day: number, rnd: Rnd, o: DayOpts = {}): DayState {
  const upgrades = o.upgrades ?? [];
  const level = o.level ?? 1;
  const menu = productsOn(day, o.all);
  const event = o.event ?? null;
  const diff = difficulty(day, level);
  const bias: Partial<Record<ProductId, number>> = {};
  if (o.special) bias[o.special] = 2;
  if (o.season && menu.includes(SEASONS[o.season].product)) bias[SEASONS[o.season].product] = (bias[SEASONS[o.season].product] ?? 1) * 1.5;
  const crowd: Crowd = { bias, combo: day === 1 ? 0.2 : diff.combo, patience: diff.patience * (o.decor?.includes('floor-bench') ? 1.08 : 1) };
  let n = 0;
  const id = (p: string) => `${p}${++n}`;
  const arrivals: Arrival[] = [];
  const pace = (day === 1 ? 1.25 : Math.max(0.78, 1 - (day - 2) * 0.04)) / diff.pace * (event === 'fete' ? 0.8 : 1);
  for (let t = OPEN + 2; t < CLOSE - 12;) {
    // in the rush, people come in twos and threes
    const clump = t < RUSH_END && diff.clump > 1 ? 1 + Math.floor(rnd() * diff.clump) : 1;
    for (let k = 0; k < clump; k++) arrivals.push({ at: Math.round(t), shopper: makeShopper(id('c'), t, menu, day, rnd, upgrades, crowd) });
    t += (t < RUSH_END ? 8 + rnd() * 6 : 15 + rnd() * 11) * pace * clump * (clump > 1 ? 0.75 : 1);
  }
  // Fishermen's Dawn: the whole fleet wants bread at opening time
  if (event === 'dawn') for (let k = 0; k < 7; k++) arrivals.push({ at: OPEN + 1 + k * 3, shopper: { ...makeShopper(id('c'), OPEN, menu, day, rnd, upgrades, crowd), wants: [{ product: 'loaf', n: 1 + (rnd() < 0.3 ? 1 : 0) }], line: 'Bread for the boat, quick as you like!' } });
  // families and groups (and a whole school trip)
  const fam = has(level, 'families') || event === 'school';
  arrivals.forEach((a, i) => {
    const s = a.shopper;
    if (!s || s.kind !== 'walkin' || a.at < RUSH_END) return;
    if (fam && rnd() < (event === 'school' ? 0.4 : 0.12)) arrivals[i] = { ...a, shopper: familyOf(s, menu, rnd) };
    else if (has(level, 'picky') && rnd() < 0.15) arrivals[i] = { ...a, shopper: pickyOf(s) };
  });
  if (has(level, 'critic') && rnd() < 0.5) {
    const slots = arrivals.map((a, i) => ({ a, i })).filter(({ a }) => a.shopper?.kind === 'walkin' && !a.shopper.group);
    if (slots.length) { const { a, i } = pick(slots, rnd); arrivals[i] = { ...a, shopper: criticOf(a.shopper!) }; }
  }
  // a regular or two drop by at their usual time
  const regs = REGULARS.filter((r) => r.from <= day || o.all).filter((r) => r.usual.every((w) => menu.includes(w.product)));
  const who = regs.slice().sort(() => rnd() - 0.5).slice(0, Math.min(regs.length, rnd() < 0.5 ? 1 : 2));
  for (const r of who) {
    const slots = arrivals.map((a, i) => ({ a, i })).filter(({ a }) => (r.when === 'morning' ? a.at < RUSH_END : a.at >= RUSH_END) && a.shopper?.kind === 'walkin' && !a.shopper.group && !a.shopper.critic);
    if (!slots.length) continue;
    const { a, i } = pick(slots, rnd);
    arrivals[i] = { at: a.at, shopper: regularShopper(r, id('r'), upgrades) };
  }
  // the birthday order: they come in mid-morning and collect it after lunch
  if (o.birthday) {
    const at = OPEN + 40 + Math.floor(rnd() * 40);
    const cake = makeCakeSpec(rnd, upgrades);
    const sp: Special = { id: id('b'), kind: 'birthday', name: pick(['Mrs. Shore', 'Mr. Kelp', 'Auntie Bea', 'Grandpa Joe', 'Ms. Tide'], rnd), look: randomLook(rnd), due: 12 * 60 + 30 + Math.floor(rnd() * 4) * 15, wants: [{ product: 'cake', n: 1 }], cake, status: 'waiting' };
    const shopper: Shopper = {
      id: id('c'), name: sp.name, look: sp.look, kind: 'birthday', wants: [], patience: 110, left: 110, fresh: false, orderId: sp.id,
      line: `It’s ${cake.name}’s birthday! Could you make ${cakeSpecText(cake)}? I’ll collect it at ${clockText(sp.due)}.`,
    };
    arrivals.push({ at, shopper, phone: sp });
  }
  // deliveries are phoned in: a bread basket in the morning, a cake box in the afternoon
  const nDel = o.deliveries ?? 0;
  for (let k = 0; k < nDel; k++) {
    const at = (k === 0 && day > 1 ? 9 * 60 + 10 : 10 * 60 + 20) + Math.floor(rnd() * 50) + k * 70;
    const morning = at < 10 * 60 + 30 || !menu.some((p) => PRODUCTS[p].time === 'afternoon' && p !== 'cake');
    const wants: Want[] = morning
      ? [{ product: 'loaf', n: 1 + (rnd() < 0.5 ? 1 : 0) }, { product: 'croissant', n: 2 + Math.floor(rnd() * 2) }]
      : [{ product: pick(menu.filter((p) => p !== 'loaf' && p !== 'croissant' && p !== 'cake'), rnd) ?? 'cookie', n: 3 + Math.floor(rnd() * 2) }, { product: pick(menu.filter((p) => PRODUCTS[p].time !== 'morning' && p !== 'cake'), rnd) ?? 'cookie', n: 2 }];
    const merged = wants.reduce<Want[]>((xs, w) => { const f = xs.find((x) => x.product === w.product); if (f) f.n += w.n; else xs.push({ ...w }); return xs; }, []);
    const sp: Special = { id: id('d'), kind: 'delivery', name: pick(NAMES, rnd), look: randomLook(rnd), due: at + 80 + Math.floor(rnd() * 25), wants: merged, houseId: o.house?.(rnd) ?? '', status: 'open' };
    arrivals.push({ at, phone: sp });
  }
  arrivals.sort((a, b) => a.at - b.at);
  // a wedding cake: ordered before dawn, collected after lunch
  const specials: Special[] = [];
  if (event === 'wedding') {
    const couple = pick([['Ada', 'Kai'], ['Nell', 'Otis'], ['Juno', 'Wren'], ['Mae', 'Reef']], rnd);
    specials.push({ id: id('w'), kind: 'wedding', name: `${couple[0]} & ${couple[1]}`, look: randomLook(rnd), due: 13 * 60 + 15, wants: [{ product: 'cake', n: WEDDING_TIERS }], cake: weddingSpec(rnd), status: 'open', tiers: WEDDING_TIERS, tiersMade: [] });
  }
  // upkeep: a flour spill and (from day 2) the mixer jamming, at some point in the day
  const chorePlan: DayState['chorePlan'] = [];
  if (o.chores !== false) {
    chorePlan.push({ at: OPEN + 30 + Math.floor(rnd() * 180), kind: 'spill' });
    if (day > 1 || level > 1) chorePlan.push({ at: PREP_START + 30 + Math.floor(rnd() * 200), kind: 'jam' });
    chorePlan.sort((a, b) => a.at - b.at);
  }
  // Rosa baked the first trays before dawn
  const stock = emptyStock();
  const starter: Want[] = [{ product: 'loaf', n: 3 }, { product: 'croissant', n: 6 }, ...(day === 1 ? [{ product: 'cookie' as ProductId, n: 8 }] : [])];
  for (const w of starter) stock[w.product] = Array.from({ length: w.n }, () => ({ q: 0.75, at: PREP_START - 60 }));
  return {
    day, clock: PREP_START, phase: 'prep', arrivals, queue: [], bag: [], stock, batches: [], oven: Array(ovenSlots(upgrades) + extraOven(level)).fill(null), temp: 'mid', proof: Array(proofSlots(level)).fill(null),
    specials, sales: [], baked: {}, sold: {}, burnt: 0, upgrades, hearts: { ...(o.hearts ?? {}) }, known: [...(o.known ?? [])], menu, nextId: n + 1,
    level, special: o.special, season: o.season, event, close: CLOSE, chores: { spill: false, grime: 0, jam: false }, chorePlan, pantry: o.pantry ?? null, losses: 0, asked: [], xp: 0, stats: emptyStats(),
  };
}

const newId = (d: DayState, p: string): [string, number] => [`${p}${d.nextId}`, d.nextId + 1];
const returnToStock = (stock: Stock, bag: DayState['bag']): Stock => {
  if (!bag.length) return stock;
  const s = { ...stock };
  for (const b of bag) s[b.product] = [...s[b.product], b.item];
  return s;
};

/** The clock moves on `dt` real seconds: people arrive, wait and give up; trays bake; dough rises. */
export function tick(d: DayState, dt: number): { d: DayState; ev: DayEvent[] } {
  if (d.phase === 'closed' || dt <= 0) return { d, ev: [] };
  const ev: DayEvent[] = [];
  const close = d.close ?? CLOSE;
  const clock = Math.min(close, d.clock + dt / SECS_PER_MIN);
  let phase = d.phase;
  if (phase === 'prep' && clock >= OPEN) { phase = 'open'; ev.push({ kind: 'open' }); }
  if (d.clock < RUSH_END && clock >= RUSH_END && close > RUSH_END) ev.push({ kind: 'rush-over' });
  if (d.clock < close - 30 && clock >= close - 30) ev.push({ kind: 'closing' });
  let { arrivals, queue, specials, sales, bag, stock, hearts, chores, chorePlan, stats, losses } = d;
  // upkeep: a flour spill, the mixer jamming
  if (chorePlan?.length && chorePlan[0].at <= clock) {
    const now = chorePlan.filter((c) => c.at <= clock);
    chorePlan = chorePlan.filter((c) => c.at > clock);
    for (const c of now) {
      if (c.kind === 'spill' && !chores.spill) { chores = { ...chores, spill: true }; losses = r2(losses + WASTE.spill); stats = { ...stats, choresNeeded: stats.choresNeeded + 1 }; ev.push({ kind: 'spill' }); }
      if (c.kind === 'jam' && !chores.jam) { chores = { ...chores, jam: true }; stats = { ...stats, choresNeeded: stats.choresNeeded + 1 }; ev.push({ kind: 'jam' }); }
    }
  }
  queue = [...queue];
  specials = [...specials];
  if (phase === 'open') {
    // phone orders always get through; walk-ins wait outside while the shop is full
    const due = arrivals.filter((a) => a.at <= clock);
    if (due.length) {
      const wait: Arrival[] = [];
      for (const a of due) {
        if (a.shopper && queue.length >= MAX_QUEUE) { wait.push(a); continue; }
        if (a.shopper) {
          queue.push(a.shopper);
          ev.push({ kind: 'arrive', name: a.shopper.name, regular: a.shopper.kind === 'regular' });
        }
        if (a.phone) {
          specials.push(a.phone);
          if (a.phone.kind === 'delivery') ev.push({ kind: 'phone', special: a.phone });
        }
      }
      arrivals = [...wait, ...arrivals.filter((a) => a.at > clock)];
    }
    // the birthday customer comes back for the cake
    specials = specials.map((sp) => {
      if ((sp.kind !== 'birthday' && sp.kind !== 'wedding') || sp.arrived || (sp.status !== 'open' && sp.status !== 'ready') || clock < sp.due) return sp;
      const pt = sp.kind === 'wedding' ? 120 : 150;
      const line = sp.kind === 'wedding' ? `We’re ${sp.name}! We’ve come for our wedding cake!` : `Hello again! I’m here for ${sp.cake?.name}’s birthday cake!`;
      queue.splice(Math.min(1, queue.length), 0, { id: sp.id + 'p', name: sp.name, look: sp.look, kind: 'pickup', wants: [], patience: pt, left: pt, fresh: false, orderId: sp.id, line });
      ev.push({ kind: 'pickup', name: sp.name });
      return { ...sp, arrived: true };
    });
  }
  // waiting: the one at the counter loses patience fastest
  const gone: Shopper[] = [];
  const drain = chores.spill ? 1.3 : 1;
  queue = queue.map((s, i) => ({ ...s, left: s.left - dt * drain * (i === 0 ? 1 : 0.55) })).filter((s) => (s.left > 0 ? true : (gone.push(s), false)));
  for (const s of gone) {
    if (d.queue[0]?.id === s.id) { stock = returnToStock(stock, bag); bag = []; }
    sales = [...sales, { id: s.id, name: s.name, kind: s.kind, stars: 0, pay: 0, tip: 0, walked: true, note: 'Got tired of waiting', look: s.look }];
    if (s.regular) hearts = { ...hearts, [s.regular]: Math.max(0, (hearts[s.regular] ?? 0) - 1) };
    if (s.kind === 'pickup' || s.kind === 'birthday') specials = specials.map((sp) => (sp.id === s.orderId ? { ...sp, status: 'missed' } : sp));
    stats = { ...stats, combo: 0, mistakes: stats.mistakes + 1, rushWalkouts: stats.rushWalkouts + (clock < RUSH_END ? 1 : 0) };
    ev.push({ kind: 'walkout', name: s.name });
  }
  // the oven and the proving cupboard
  const t = d.temp;
  const batches = d.batches.map((b) => {
    const p = PRODUCTS[b.product];
    if (d.oven.includes(b.id)) {
      const heat = b.heat + dt * heatRate(p, t);
      const was = b.heat;
      if (was < GOLDEN[0] && heat >= GOLDEN[0]) ev.push({ kind: 'golden', batch: b.id, product: b.product });
      if (was <= GOLDEN[1] && heat > GOLDEN[1]) ev.push({ kind: 'dark', batch: b.id, product: b.product });
      if (was < BURNT && heat >= BURNT) ev.push({ kind: 'burnt', batch: b.id, product: b.product });
      return { ...b, heat, baked: b.baked + dt, off: b.off + dt * (tempPenalty(t, p) + (chores.grime >= GRIMY ? 0.12 : 0)), hot: b.hot + dt * Math.sign(TEMPS[t].c - TEMPS[p.temp].c) };
    }
    if (d.proof.includes(b.id)) {
      const rise = b.rise + dt / (p.proof ?? 8);
      if (b.rise < PROVED[0] && rise >= PROVED[0]) ev.push({ kind: 'proved', batch: b.id, product: b.product });
      if (b.rise < COLLAPSE && rise >= COLLAPSE) ev.push({ kind: 'collapsed', batch: b.id, product: b.product });
      return { ...b, rise };
    }
    return b;
  });
  let next: DayState = { ...d, clock, phase, arrivals, queue, specials, sales, bag, stock, hearts, batches, chores, chorePlan, stats, losses };
  if (clock >= close) {
    // closing time: Rosa sees the last few out, and anything not done is missed
    next = { ...next, phase: 'closed', stock: returnToStock(next.stock, next.bag), bag: [], queue: [], arrivals: [] };
    next.specials = next.specials.map((sp) => {
      if (sp.status === 'done' || sp.status === 'missed') return sp;
      ev.push({ kind: 'missed', special: sp });
      return { ...sp, status: 'missed' };
    });
    ev.push({ kind: 'closed' });
  }
  return { d: next, ev };
}

/* ---------- baking ---------- */

export const benchOf = (d: DayState) => d.batches.filter((b) => !d.oven.includes(b.id) && !d.proof.includes(b.id));
export const nextStation = (b: Batch) => PRODUCTS[b.product].steps[b.step];

/** Start a new batch at the mixing bowl. Null when the bench is full. */
/** Why a batch can't start: the bench is full, the mixer is jammed or the pantry is out of something. */
export function cantStart(d: DayState, product: ProductId): string | null {
  if (!d.menu.includes(product)) return 'Not on the menu yet.';
  if (d.chores?.jam) return 'The mixer is jammed! Fix it first.';
  if (benchOf(d).length >= benchMax(d.level ?? 1)) return 'The bench is full! Finish a batch first.';
  const miss = d.pantry ? missingFor(d.pantry, product) : [];
  if (miss.length) return `Out of ${miss.join(' and ')}! Restock the pantry after closing.`;
  return null;
}
/** Start a new batch at the mixing bowl. Null when it can't start (see cantStart). */
export function startBatch(d: DayState, product: ProductId, orderId?: string): { d: DayState; id: string } | null {
  if (cantStart(d, product)) return null;
  const [id, nextId] = newId(d, 'b');
  const b: Batch = { id, product, step: 0, scores: [], heat: 0, baked: 0, off: 0, hot: 0, rise: 0, orderId };
  return { d: { ...d, nextId, batches: [...d.batches, b], pantry: d.pantry ? usePantry(d.pantry, product) : null }, id };
}

/* ---------- upkeep ---------- */

export type Chore = 'spill' | 'grime' | 'jam';
/** Does a chore that's needed: sweep the flour, scrub the oven or fix the mixer. */
export function doChore(d: DayState, c: Chore): DayState {
  const ch = d.chores;
  if (c === 'spill' && ch.spill) return { ...d, chores: { ...ch, spill: false }, xp: d.xp + XP.chore, stats: { ...d.stats, chores: d.stats.chores + 1 } };
  if (c === 'grime' && ch.grime >= GRIMY) return { ...d, chores: { ...ch, grime: 0 }, xp: d.xp + XP.chore, stats: { ...d.stats, chores: d.stats.chores + 1 } };
  if (c === 'jam' && ch.jam) return { ...d, chores: { ...ch, jam: false }, xp: d.xp + XP.fix, stats: { ...d.stats, chores: d.stats.chores + 1, fixes: d.stats.fixes + 1 } };
  return d;
}

/** A station is done with a batch: record its score and move it on. The last step puts it in the case. */
export function finishStep(d: DayState, id: string, score: number, extra: Partial<Pick<Batch, 'flavour' | 'layers' | 'made' | 'tint' | 'note'>> = {}): DayState {
  const b = d.batches.find((x) => x.id === id);
  if (!b) return d;
  const nb: Batch = { ...b, ...extra, scores: [...b.scores, Math.max(0, Math.min(1, score))], step: b.step + 1, heat: 0, rise: 0, baked: 0, off: 0, hot: 0 };
  const batches = d.batches.map((x) => (x.id === id ? nb : x));
  const next = { ...d, batches };
  return nb.step >= PRODUCTS[nb.product].steps.length ? complete(next, nb) : next;
}

function complete(d0: DayState, b: Batch): DayState {
  const q = batchQuality(b.scores);
  const d = { ...d0, xp: (d0.xp ?? 0) + XP.batch(q) };
  const batches = d.batches.filter((x) => x.id !== b.id);
  const baked = { ...d.baked, [b.product]: (d.baked[b.product] ?? 0) + PRODUCTS[b.product].yield };
  const wed = b.orderId ? d.specials.find((x) => x.id === b.orderId && x.kind === 'wedding') : undefined;
  if (wed) {
    const tier = { ...(b.made ?? { toppings: [], candles: 0, name: '', layers: 1 }), flavour: b.flavour, layers: b.layers ?? 1, q };
    const tiersMade = [...(wed.tiersMade ?? []), tier];
    const done = tiersMade.length >= (wed.tiers ?? WEDDING_TIERS);
    return { ...d, batches, baked, specials: d.specials.map((x) => (x.id === wed.id ? { ...x, tiersMade, status: done ? 'ready' as const : x.status, made: done ? tier : x.made } : x)) };
  }
  if (b.orderId) {
    const specials = d.specials.map((sp) => (sp.id === b.orderId ? { ...sp, status: 'ready' as const, made: { ...(b.made ?? { toppings: [], candles: 0, name: '', layers: 1 }), flavour: b.flavour, layers: b.layers ?? 1, q } } : sp));
    return { ...d, batches, specials, baked };
  }
  const items = Array.from({ length: PRODUCTS[b.product].yield }, () => ({ q, at: d.clock, tint: b.tint }));
  return { ...d, batches, baked, stock: { ...d.stock, [b.product]: [...d.stock[b.product], ...items] } };
}

export function binBatch(d: DayState, id: string): DayState {
  return { ...d, losses: r2((d.losses ?? 0) + WASTE.binned), batches: d.batches.filter((b) => b.id !== id), oven: d.oven.map((x) => (x === id ? null : x)), proof: d.proof.map((x) => (x === id ? null : x)) };
}

export function setTemp(d: DayState, temp: TempId): DayState { return { ...d, temp }; }

export function ovenIn(d: DayState, id: string, slot = d.oven.indexOf(null)): DayState {
  const b = d.batches.find((x) => x.id === id);
  if (!b || nextStation(b) !== 'oven' || slot < 0 || d.oven[slot] !== null || d.oven.includes(id)) return d;
  return { ...d, oven: d.oven.map((x, i) => (i === slot ? id : x)), batches: d.batches.map((x) => (x.id === id ? { ...x, heat: 0, baked: 0, off: 0, hot: 0 } : x)) };
}

/** Take a tray out. Burnt trays go in the bin. */
export function ovenOut(d: DayState, slot: number): { d: DayState; word: string; score: number; burnt: boolean } | null {
  const id = d.oven[slot];
  const b = id && d.batches.find((x) => x.id === id);
  if (!b) return null;
  const p = PRODUCTS[b.product];
  const penalty = b.baked > 0 ? b.off / b.baked : 0;
  const score = bakeScore(b.heat, penalty);
  const word = bakeWord(b.heat, penalty, b.hot);
  const oven = d.oven.map((x, i) => (i === slot ? null : x));
  const grime = (d.chores?.grime ?? 0) + 1;
  const chores = { ...d.chores, grime };
  const stats = { ...d.stats, golden: d.stats.golden + (bakeState(b.heat) === 'golden' ? 1 : 0), choresNeeded: d.stats.choresNeeded + (grime === GRIMY ? 1 : 0) };
  if (bakeState(b.heat) === 'burnt') return { d: { ...d, oven, chores, stats, losses: r2((d.losses ?? 0) + WASTE.burnt), burnt: d.burnt + 1, batches: d.batches.filter((x) => x.id !== b.id) }, word, score: 0, burnt: true };
  void p;
  return { d: finishStep({ ...d, oven, chores, stats }, b.id, score, { note: word }), word, score, burnt: false };
}

export function proofIn(d: DayState, id: string, slot = d.proof.indexOf(null)): DayState {
  const b = d.batches.find((x) => x.id === id);
  if (!b || nextStation(b) !== 'proof' || slot < 0 || d.proof[slot] !== null || d.proof.includes(id)) return d;
  return { ...d, proof: d.proof.map((x, i) => (i === slot ? id : x)), batches: d.batches.map((x) => (x.id === id ? { ...x, rise: 0 } : x)) };
}
export function proofOut(d: DayState, slot: number): { d: DayState; word: string; score: number } | null {
  const id = d.proof[slot];
  const b = id && d.batches.find((x) => x.id === id);
  if (!b) return null;
  const score = proofScore(b.rise);
  const word = proofWord(b.rise);
  return { d: finishStep({ ...d, proof: d.proof.map((x, i) => (i === slot ? null : x)) }, b.id, score, { note: word }), word, score };
}

/* ---------- the counter ---------- */

/** Put one from the case in the bag: the freshest first. */
export function bagAdd(d: DayState, product: ProductId): DayState {
  const xs = d.stock[product];
  if (!xs.length || !d.queue.length) return d;
  let best = 0;
  xs.forEach((x, i) => { if (x.at > xs[best].at || (x.at === xs[best].at && x.q > xs[best].q)) best = i; });
  return { ...d, stock: { ...d.stock, [product]: xs.filter((_, i) => i !== best) }, bag: [...d.bag, { product, item: xs[best] }] };
}
export function bagRemove(d: DayState, i: number): DayState {
  const b = d.bag[i];
  if (!b) return d;
  return { ...d, bag: d.bag.filter((_, k) => k !== i), stock: { ...d.stock, [b.product]: [...d.stock[b.product], b.item] } };
}

export interface Served { d: DayState; sale: Sale; text: string; mood: 'happy' | 'ok' | 'upset'; fresh: number }

/** Hand the bag to the customer at the front. They pay for what they asked for and give back anything else. */
export function serveFront(d: DayState): Served | null {
  const s = d.queue[0];
  if (!s || (s.kind !== 'walkin' && s.kind !== 'regular') || !d.bag.length) return null;
  const left = [...d.bag];
  const got: DayState['bag'] = [];
  let wanted = 0;
  for (const w of s.wants) {
    wanted += w.n;
    for (let k = 0; k < w.n; k++) {
      const i = left.findIndex((x) => x.product === w.product);
      if (i < 0) break;
      got.push(left[i]);
      left.splice(i, 1);
    }
  }
  const stock = returnToStock(d.stock, left);
  const q = avg(got.map((g) => g.item.q));
  const fresh = got.filter((g) => isFresh(g.item, d.clock, d.upgrades)).length;
  let stars = !got.length ? 0 : got.length < wanted ? (got.length * 2 >= wanted ? 1 : 0) : q >= 0.8 ? 3 : q >= 0.55 ? 2 : 1;
  if (left.length && stars > 1) stars--;
  const pay = r2(got.reduce((t, g) => t + unitPrice(d, g.product) * (isFresh(g.item, d.clock, d.upgrades) ? 1 + FRESH_BONUS : 1), 0) * (s.group ? 1.15 : 1));
  const hearts0 = s.regular ? d.hearts[s.regular] ?? 0 : 0;
  const speed = Math.max(0, s.left / s.patience);
  const decorated = got.some((g) => PRODUCTS[g.product].steps.includes('decorate') || PRODUCTS[g.product].steps.includes('glaze'));
  const lvl = d.level ?? 1;
  const tipMult = (1 + hearts0 * 0.1) * (s.fresh && fresh === got.length && got.length ? 1.6 : 1) * (decorated && d.upgrades.includes('sprinkles') ? 1.15 : 1)
    * (s.picky ? 2 : 1) * (d.event === 'fete' ? 2 : 1) * (has(lvl, 'master') ? 1.1 : 1);
  // remembering a regular's usual (without asking today) earns a bonus
  const remembered = !!s.regular && stars >= 2 && d.known.includes(s.regular) && !(d.asked ?? []).includes(s.regular);
  const tip = stars ? r2(pay * (0.08 + 0.22 * speed) * (stars / 3) * tipMult + (remembered ? 1 : 0)) : 0;
  const missing = s.wants.map((w) => ({ ...w, n: w.n - got.filter((g) => g.product === w.product).length })).filter((w) => w.n > 0);
  const text = stars === 3 ? (fresh && s.fresh ? 'Ooh, still warm! Perfect, thank you!' : fresh ? 'Fresh from the oven! Thank you!' : 'Perfect, thank you!')
    : stars === 2 ? (left.length ? 'Lovely! But I didn’t ask for the extra, you can keep it.' : 'Lovely, thanks!')
    : stars === 1 ? (missing.length ? `Hmm, I wanted ${wantsText(missing)} too.` : 'Hmm, a bit wonky, but okay.')
    : missing.length ? `That’s not what I asked for! I wanted ${wantsText(missing)}.` : 'Oh dear. No thank you.';
  const hearts = s.regular ? { ...d.hearts, [s.regular]: Math.max(0, Math.min(5, hearts0 + (stars === 3 ? 1 : stars <= 1 ? -1 : 0))) } : d.hearts;
  const known = s.regular && !d.known.includes(s.regular) ? [...d.known, s.regular] : d.known;
  const sold = { ...d.sold };
  for (const g of got) sold[g.product] = (sold[g.product] ?? 0) + 1;
  const sale: Sale = { id: s.id, name: s.name, kind: s.kind, stars, pay: stars ? pay : 0, tip, note: remembered ? `${text} You remembered my usual!` : text, look: s.look, critic: s.critic, group: !!s.group };
  const st = d.stats ?? emptyStats();
  const combo = stars === 3 ? st.combo + 1 : 0;
  const seasonP = d.season ? SEASONS[d.season].product : undefined;
  const stats: DayStats = {
    ...st, combo, bestCombo: Math.max(st.bestCombo, combo), perfects: st.perfects + (stars === 3 ? 1 : 0), mistakes: st.mistakes + (stars < 3 ? 1 : 0),
    rushServed: st.rushServed + (d.clock < RUSH_END && stars > 0 ? 1 : 0), remembered: st.remembered + (remembered ? 1 : 0), families: st.families + (s.group && stars > 0 ? 1 : 0),
    seasonal: st.seasonal + (stars ? got.filter((g) => g.product === seasonP).length : 0), specials: st.specials + (stars ? got.filter((g) => g.product === d.special).length : 0),
  };
  const xp = (d.xp ?? 0) + XP.sale(stars) + (remembered ? XP.remembered : 0) + (s.group && stars ? 3 : 0);
  return { d: { ...d, queue: d.queue.slice(1), bag: [], stock, sales: [...d.sales, sale], hearts, known, sold, stats, xp, critic: s.critic ? stars : d.critic }, sale, text: sale.note, mood: stars >= 2 ? 'happy' : stars === 1 ? 'ok' : 'upset', fresh };
}

/** "Sorry, it's all gone": the customer at the front leaves without buying, a little disappointed. */
export function sorry(d: DayState): DayState {
  const s = d.queue[0];
  if (!s || s.kind === 'pickup' || s.kind === 'birthday') return d;
  const sale: Sale = { id: s.id, name: s.name, kind: s.kind, stars: 0, pay: 0, tip: 0, sorry: true, note: 'Aww, tomorrow then!', look: s.look };
  return { ...d, queue: d.queue.slice(1), stock: returnToStock(d.stock, d.bag), bag: [], sales: [...d.sales, sale], stats: d.stats ? { ...d.stats, combo: 0, mistakes: d.stats.mistakes + 1 } : d.stats };
}

/** Ask a regular what their usual is: they tell you, but it takes a moment. */
export function askUsual(d: DayState): DayState {
  const s = d.queue[0];
  if (!s?.regular || d.known.includes(s.regular)) return d;
  return { ...d, known: [...d.known, s.regular], asked: [...(d.asked ?? []), s.regular], queue: [{ ...s, left: Math.max(1, s.left - 4) }, ...d.queue.slice(1)] };
}

/* ---------- birthday cakes ---------- */

/** Write down the birthday order: the customer leaves and comes back for it later. */
export function takeOrder(d: DayState): DayState {
  const s = d.queue[0];
  if (!s || s.kind !== 'birthday') return d;
  const known = d.specials.some((sp) => sp.id === s.orderId);
  return { ...d, queue: d.queue.slice(1), specials: known ? d.specials.map((sp) => (sp.id === s.orderId ? { ...sp, status: 'open' as const } : sp)) : d.specials };
}

export interface CakeCheck { label: string; ok: boolean }
export function gradeCake(spec: CakeSpec, made: CakeMade & { q: number }): { checks: CakeCheck[]; stars: 0 | 1 | 2 | 3; pay: number; tip: number } {
  const checks: CakeCheck[] = [
    { label: `${FLAVOURS[spec.flavour].name} sponge`, ok: made.flavour === spec.flavour },
    { label: `${spec.layers} layer${spec.layers > 1 ? 's' : ''}`, ok: made.layers === spec.layers },
    { label: `${FROSTINGS[spec.frosting].name} frosting`, ok: made.frosting === spec.frosting },
    { label: `“${spec.name}”`, ok: made.name.trim().toUpperCase() === spec.name.toUpperCase() },
    { label: TOPPINGS[spec.topping].name, ok: made.toppings.filter((t) => t === spec.topping).length >= 3 },
    { label: `${spec.candles} candles`, ok: made.candles === spec.candles },
  ];
  const ok = checks.filter((c) => c.ok).length;
  const stars = ok === 6 && made.q >= 0.75 ? 3 : ok >= 5 && made.q >= 0.45 ? 2 : ok >= 3 ? 1 : 0;
  const pay = stars ? 22 + spec.layers * 4 : 0;
  return { checks, stars, pay, tip: r2(pay * [0, 0.1, 0.25, 0.5][stars]) };
}

/** Hand over the finished birthday cake to the customer who came to collect it. */
export function handCake(d: DayState): (Served & { checks: CakeCheck[] }) | null {
  const s = d.queue[0];
  const sp = s?.kind === 'pickup' ? d.specials.find((x) => x.id === s.orderId) : undefined;
  if (!s || !sp || sp.status !== 'ready' || !sp.cake || !sp.made) return null;
  if (sp.kind === 'wedding') return handWedding(d, s, sp);
  const g = gradeCake(sp.cake, sp.made);
  const text = g.stars === 3 ? `It’s perfect! ${sp.cake.name} is going to love it!` : g.stars === 2 ? 'Oh, it’s lovely! Not quite what I asked for, but lovely.' : g.stars === 1 ? 'Hmm. That’s not really the cake I ordered…' : 'That’s not the cake I ordered at all!';
  const sale: Sale = { id: s.id, name: s.name, kind: 'birthday', stars: g.stars, pay: g.pay, tip: g.tip, note: text, look: s.look };
  return {
    d: { ...d, queue: d.queue.slice(1), specials: d.specials.map((x) => (x.id === sp.id ? { ...x, status: 'done' as const } : x)), sales: [...d.sales, sale], sold: { ...d.sold, cake: (d.sold.cake ?? 0) + 1 },
      xp: (d.xp ?? 0) + XP.cake(g.stars), stats: { ...d.stats, birthdays3: d.stats.birthdays3 + (g.stars === 3 ? 1 : 0) } },
    sale, text, mood: g.stars >= 2 ? 'happy' : g.stars === 1 ? 'ok' : 'upset', fresh: 0, checks: g.checks,
  };
}

/** A wedding cake: every tier is graded; the couple pays handsomely for a good one. */
export function gradeWedding(spec: CakeSpec, tiers: (CakeMade & { q: number })[], want = WEDDING_TIERS): { stars: 0 | 1 | 2 | 3; pay: number; tip: number; checks: CakeCheck[] } {
  const gs = tiers.map((t) => gradeCake(spec, t));
  const sum = gs.reduce((a, g) => a + g.stars, 0);
  const stars = (tiers.length < want ? 0 : Math.round(sum / Math.max(1, gs.length))) as 0 | 1 | 2 | 3;
  const pay = stars ? 50 + stars * 15 : 0;
  const checks = gs[0]?.checks.map((c, i) => ({ ...c, ok: gs.every((g) => g.checks[i].ok) })) ?? [];
  return { stars, pay, tip: r2(pay * [0, 0.05, 0.15, 0.3][stars]), checks };
}
function handWedding(d: DayState, s: Shopper, sp: Special): Served & { checks: CakeCheck[] } {
  const g = gradeWedding(sp.cake!, sp.tiersMade ?? [], sp.tiers);
  const text = g.stars === 3 ? 'It’s the most beautiful cake we’ve ever seen!' : g.stars === 2 ? 'It’s lovely! Thank you so much.' : g.stars === 1 ? 'Oh… it’s a bit wonky. Never mind.' : 'That’s… not our wedding cake.';
  const sale: Sale = { id: s.id, name: s.name, kind: 'wedding', stars: g.stars, pay: g.pay, tip: g.tip, note: text, look: s.look };
  return {
    d: { ...d, queue: d.queue.slice(1), specials: d.specials.map((x) => (x.id === sp.id ? { ...x, status: 'done' as const } : x)), sales: [...d.sales, sale], sold: { ...d.sold, cake: (d.sold.cake ?? 0) + (sp.tiers ?? WEDDING_TIERS) },
      xp: (d.xp ?? 0) + XP.wedding(g.stars), stats: { ...d.stats, wedding3: d.stats.wedding3 + (g.stars === 3 ? 1 : 0) } },
    sale, text, mood: g.stars >= 2 ? 'happy' : g.stars === 1 ? 'ok' : 'upset', fresh: 0, checks: g.checks,
  };
}

/* ---------- deliveries ---------- */

export const canPack = (d: DayState, sp: Special) => sp.status === 'open' && sp.kind === 'delivery' && sp.wants.every((w) => d.stock[w.product].length >= w.n);

/** Pack a delivery basket from the case. */
export function pack(d: DayState, id: string): DayState {
  const sp = d.specials.find((x) => x.id === id);
  if (!sp || !canPack(d, sp)) return d;
  let next = d;
  const packed: NonNullable<Special['packed']> = [];
  for (const w of sp.wants) {
    for (let k = 0; k < w.n; k++) {
      const xs = next.stock[w.product];
      let best = 0;
      xs.forEach((x, i) => { if (x.at > xs[best].at) best = i; });
      packed.push({ product: w.product, item: xs[best] });
      next = { ...next, stock: { ...next.stock, [w.product]: xs.filter((_, i) => i !== best) } };
    }
  }
  return { ...next, specials: next.specials.map((x) => (x.id === id ? { ...x, status: 'packed' as const, packed } : x)) };
}

/** Back from the drive: paid for the basket, a delivery fee and a tip for a quick, careful drive. */
export function deliver(d: DayState, id: string, drive: { stars: number; tipMult: number; skipped: boolean }): { d: DayState; sale: Sale; late: boolean } | null {
  const sp = d.specials.find((x) => x.id === id);
  if (!sp || sp.status !== 'packed' || !sp.packed) return null;
  const late = d.clock > sp.due;
  const q = avg(sp.packed.map((p) => p.item.q));
  const goods = sp.packed.reduce((t, p) => t + priceOf(p.product, d.upgrades), 0);
  const pay = r2(goods + DELIVERY_FEE);
  const qs = q >= 0.8 ? 3 : q >= 0.55 ? 2 : 1;
  const stars = Math.max(1, Math.min(qs, drive.skipped ? 2 : drive.stars) - (late ? 1 : 0));
  const tip = r2(pay * 0.2 * Math.max(0.3, drive.tipMult) * (stars / 3) * (late ? 0.4 : 1));
  const note = late ? 'A bit late, but thank you!' : stars === 3 ? 'Right on time, and it smells wonderful!' : 'Thank you for bringing it!';
  const sale: Sale = { id: sp.id, name: sp.name, kind: 'delivery', stars, pay, tip, note, look: sp.look };
  const sold = { ...d.sold };
  for (const p of sp.packed) sold[p.product] = (sold[p.product] ?? 0) + 1;
  return { d: { ...d, specials: d.specials.map((x) => (x.id === id ? { ...x, status: 'done' as const } : x)), sales: [...d.sales, sale], sold, xp: (d.xp ?? 0) + 4 + stars * 3 }, sale, late };
}

/* ---------- the end of the day ---------- */

export interface DaySummary {
  day: number; served: number; walkouts: number; sorry: number; stars: number; maxStars: number; avgStars: number;
  takings: number; tips: number; total: number; best: ProductId | null; birthdays: number; deliveries: number; burnt: number; baked: number;
  /** wasted ingredients (burnt and binned trays, spills) */
  losses: number; weddings: number;
}
export function summary(d: DayState): DaySummary {
  const real = d.sales.filter((s) => !s.walked && !s.sorry);
  const takings = r2(real.reduce((t, s) => t + s.pay, 0));
  const tips = r2(real.reduce((t, s) => t + s.tip, 0));
  const stars = d.sales.reduce((t, s) => t + s.stars, 0);
  const counted = d.sales.filter((s) => !s.sorry).length;
  const best = (Object.entries(d.sold) as [ProductId, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    day: d.day, served: real.length, walkouts: d.sales.filter((s) => s.walked).length, sorry: d.sales.filter((s) => s.sorry).length,
    stars, maxStars: counted * 3, avgStars: counted ? Math.round((stars / counted) * 10) / 10 : 0,
    takings, tips, total: r2(takings + tips), best, birthdays: d.sales.filter((s) => s.kind === 'birthday' && s.stars > 0).length,
    deliveries: d.sales.filter((s) => s.kind === 'delivery').length, burnt: d.burnt, baked: Object.values(d.baked).reduce((a, b) => a + (b ?? 0), 0),
    losses: r2(d.losses ?? 0), weddings: d.sales.filter((s) => s.kind === 'wedding' && s.stars > 0).length,
  };
}
