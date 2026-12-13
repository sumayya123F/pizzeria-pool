// Sundae Shore: what makes each day different and the hard work of running the parlour. The daily special,
// weekly events (kids' party, heatwave, sundae tower day), heatwave weeks, seasons, the rush hour, supplies,
// melting, chores (spilt sprinkles, a jammed scoop, a broken freezer), decorations and reviews. Pure logic.
import type { Rnd } from '../lib/svg';
import { FLAVOURS, type Flavour } from './data';
import type { Menu, Order, OrderItem, SundaeLayer } from './orders';
import { NAMES, pick, randomLook } from './orders';
import { clamp01 } from './mechanics';

/* ---------- daily special ---------- */

/** Extra pay for every item with today's special flavour in it (served with 2+ stars). */
export const SPECIAL_BONUS = 1.5;
/** Today's special: one of the built-in flavours on the board, a different one each day. */
export function dailySpecial(day: number, flavours: readonly Flavour[]): string {
  const list = flavours.filter((f) => !f.invented);
  if (!list.length) return 'vanilla';
  return list[(Math.max(1, day) * 7 + 3) % list.length].id;
}
/** Does an item have this flavour in it? */
export function itemHas(it: OrderItem, flavour: string): boolean {
  switch (it.kind) {
    case 'scoop': return it.scoops.includes(flavour);
    case 'sauce': case 'shake': return it.flavour === flavour;
    case 'sundae': return it.layers.some((l) => l.t === 'scoop' && l.id === flavour);
    default: return false;
  }
}
/** The flavours in an item (for the collection). */
export function flavoursIn(it: OrderItem): string[] {
  switch (it.kind) {
    case 'scoop': return it.scoops;
    case 'sauce': case 'shake': return [it.flavour];
    case 'sundae': return it.layers.filter((l) => l.t === 'scoop').map((l) => l.id);
    default: return [];
  }
}

/* ---------- weekly events and heatwave weeks ---------- */

export type EventId = 'none' | 'party' | 'heatwave' | 'tower';
export interface IceEvent { id: EventId; title: string; emoji: string; blurb: string }
export const EVENTS: Record<EventId, IceEvent> = {
  none: { id: 'none', title: 'A sunny day', emoji: '☀️', blurb: '' },
  party: { id: 'party', title: 'Kids’ party day', emoji: '🎈', blurb: 'A birthday party is coming: twelve cones in one order!' },
  heatwave: { id: 'heatwave', title: 'Heatwave', emoji: '🥵', blurb: 'Scorching! More customers and bigger tips, but everything melts fast.' },
  tower: { id: 'tower', title: 'Sundae tower day', emoji: '🗼', blurb: 'Everyone wants a towering sundae. Sundaes pay 50% more.' },
};
/** The week a day is in (days 1–7 are week 1). */
export const weekOf = (day: number) => Math.floor((Math.max(1, day) - 1) / 7) + 1;
/** Every fourth week, starting with week 3, is a heatwave week: every day is scorching. */
export const heatwaveWeek = (day: number) => weekOf(day) % 4 === 3;
/** The event on a day: day 3 of each week is a kids' party, day 5 a heatwave, day 6 sundae tower day. */
export function eventFor(day: number): IceEvent {
  if (heatwaveWeek(day)) return EVENTS.heatwave;
  const d = ((Math.max(1, day) - 1) % 7) + 1;
  return EVENTS[d === 3 ? 'party' : d === 5 ? 'heatwave' : d === 6 ? 'tower' : 'none'];
}
export const eventPerks = (id: EventId) => ({
  extraCustomers: id === 'heatwave' ? 3 : 0,
  meltMult: id === 'heatwave' ? 1.6 : 1,
  tipMult: id === 'heatwave' ? 1.25 : 1,
  sundaeMult: id === 'tower' ? 1.5 : 1,
  towers: id === 'tower' ? 2 : 0,
  party: id === 'party',
});

/* ---------- seasons ---------- */

export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export const SEASONS: { id: Season; label: string; emoji: string; flavour: string }[] = [
  { id: 'winter', label: 'Winter by the sea', emoji: '❄️', flavour: 'gingerbread' },
  { id: 'spring', label: 'Spring blossom', emoji: '🌸', flavour: 'blossom' },
  { id: 'summer', label: 'High summer', emoji: '🏖️', flavour: 'watermelon' },
  { id: 'autumn', label: 'Autumn tides', emoji: '🎃', flavour: 'pumpkin' },
];
export const SEASON_BY = Object.fromEntries(SEASONS.map((s) => [s.id, s])) as Record<Season, (typeof SEASONS)[number]>;
/** The season from the calendar: December–February winter, March–May spring, June–August summer. */
export function seasonOf(date: Date): Season {
  const m = date.getMonth();
  return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}
/** The seasonal flavour on the board. */
export const seasonFlavour = (s: Season): Flavour | undefined => FLAVOURS.find((f) => f.id === SEASON_BY[s].flavour);

/* ---------- the rush hour ---------- */

/** Customers [start, end) of the day come in a rush: quickly, and the queue can get longer. */
export function rushWindow(count: number): [number, number] {
  if (count < 5) return [count, count];
  const start = Math.floor(count * 0.5);
  return [start, Math.min(count, start + Math.max(3, Math.ceil(count * 0.3)))];
}

/* ---------- special orders: kids' party, sundae towers, the critic ---------- */

/** A tall sundae: six layers or more, cream and a cherry. */
export function towerItem(m: Menu, rnd: Rnd, id: string, layers = 6): OrderItem {
  const sc = m.flavours.filter((f) => !f.invented);
  const out: SundaeLayer[] = [];
  for (let i = 0; i < layers; i++) {
    const t = i % 2 === 0 ? 'scoop' : i % 4 === 1 ? 'sauce' : 'crunch';
    out.push(t === 'scoop' ? { t, id: pick(sc, rnd).id } : t === 'sauce' ? { t, id: pick(m.sauces, rnd).id } : { t, id: pick(m.crunch, rnd).id });
  }
  return { id, kind: 'sundae', style: 'sundae', layers: out, cream: true, cherry: true };
}
/** The birthday party: twelve single-scoop cones. */
export function partyOrder(m: Menu, rnd: Rnd, id: string, cones = 12): Order {
  const sc = m.flavours.filter((f) => !f.invented).slice(0, 5);
  const items: OrderItem[] = Array.from({ length: cones }, (_, i) => ({ id: `${id}-${i}`, kind: 'scoop', vessel: 'sugar', scoops: [pick(sc, rnd).id] }));
  return {
    id, name: 'Birthday party', look: randomLook(rnd), who: 'family', items, big: 'party',
    patience: 60 + cones * 26, party: Array.from({ length: 4 }, () => ({ ...randomLook(rnd) })),
  };
}
export const CRITIC_NAME = 'Percy Plume';
export const CRITIC_LOOK = { skin: '#E8B48F', hair: '#3A2A3F', hairStyle: 0 as const, shirt: '#3A3A4A' };
/** Does the food critic visit today? From level 3, every third day. */
export const criticDay = (day: number, level: number) => level >= 3 && day % 3 === 0;

export interface DressOpts { day: number; menu: Menu; special: string; event: EventId; level: number }
/**
 * Adds today's colour to a planned day: some orders lean to the special, the party order on party day,
 * sundae towers on tower day (and now and then from level 4), and the critic on critic days.
 */
export function dressDay(orders: Order[], o: DressOpts, rnd: Rnd): Order[] {
  const out = orders.map((x) => ({ ...x, items: x.items.map((it) => {
    if (rnd() > 0.3 || x.regular || x.fan) return it;
    if (it.kind === 'scoop') return { ...it, scoops: [o.special, ...it.scoops.slice(1)] };
    if (it.kind === 'sauce' || it.kind === 'shake') return { ...it, flavour: o.special };
    return it;
  }) }));
  const free = (i: number) => i >= 0 && i < out.length && !out[i].regular && !out[i].fan && !out[i].big;
  const towers = eventPerks(o.event).towers + (o.level >= 4 && o.event !== 'tower' && rnd() < 0.5 ? 1 : 0);
  if (o.menu.stations.includes('sundae')) {
    for (let k = 0; k < towers; k++) {
      const at = Math.min(out.length - 1, 3 + k * 4);
      if (!free(at)) continue;
      out[at] = { ...out[at], who: 'adult', items: [towerItem(o.menu, rnd, `${out[at].id}-tw`, k ? 5 : 6)], big: 'tower', patience: 160, party: undefined };
    }
  }
  if (eventPerks(o.event).party && out.length > 2) out.splice(Math.min(out.length, 2), 0, partyOrder(o.menu, rnd, `party${o.day}`));
  if (criticDay(o.day, o.level) && out.length > 4) {
    let at = out.length - 3;
    while (at > 0 && !free(at)) at--;
    if (free(at)) {
      const items = out[at].items.length >= 2 ? out[at].items.slice(0, 2) : [...out[at].items, ...orders[(at + 1) % orders.length].items.slice(0, 1).map((it) => ({ ...it, id: it.id + 'c' }))];
      out[at] = { ...out[at], name: CRITIC_NAME, look: CRITIC_LOOK, who: 'adult', items, critic: true, patience: Math.round(out[at].patience * 0.85), party: undefined };
    }
  }
  return out;
}
/** A few ordinary names for the challenges. */
export const someName = (rnd: Rnd) => pick(NAMES, rnd);

/* ---------- supplies ---------- */

export type SupplyId = 'cones' | 'cups' | 'toppings' | 'milk' | 'sticks';
export interface Supply { id: SupplyId; name: string; emoji: string; pack: number; price: number }
export const SUPPLIES: Supply[] = [
  { id: 'cones', name: 'Cones', emoji: '🍦', pack: 12, price: 3 },
  { id: 'cups', name: 'Cups', emoji: '🥤', pack: 12, price: 2 },
  { id: 'toppings', name: 'Toppings', emoji: '🍫', pack: 10, price: 3 },
  { id: 'milk', name: 'Milk', emoji: '🥛', pack: 8, price: 3 },
  { id: 'sticks', name: 'Lolly sticks', emoji: '🍭', pack: 10, price: 1 },
];
export const SUPPLY_BY = Object.fromEntries(SUPPLIES.map((x) => [x.id, x])) as Record<SupplyId, Supply>;
export type Supplies = Record<SupplyId, number>;
export const START_SUPPLIES: Supplies = { cones: 18, cups: 14, toppings: 12, milk: 8, sticks: 8 };
/** A quick restock in the middle of the day costs double. */
export const RUSH_RESTOCK_MULT = 2;

/** What making an item uses up. */
export function suppliesFor(it: OrderItem): Partial<Supplies> {
  switch (it.kind) {
    case 'scoop': return it.vessel === 'cup' ? { cups: 1 } : { cones: 1 };
    case 'swirl': return it.vessel === 'cup' ? { cups: 1, milk: 1 } : { cones: 1, milk: 1 };
    case 'sauce': return { cups: 1, toppings: 1 };
    case 'dip': return { cones: 1, toppings: 1, milk: 1 };
    case 'sundae': return { toppings: 1 };
    case 'shake': return { cups: 1, milk: 1 };
    case 'lolly': return { sticks: 1 };
  }
}
/** The first supply that's run out for this item, or null if you can make it. */
export function missingFor(s: Supplies, it: OrderItem): SupplyId | null {
  for (const [k, n] of Object.entries(suppliesFor(it)) as [SupplyId, number][]) if ((s[k] ?? 0) < n) return k;
  return null;
}
export function spendSupplies(s: Supplies, it: OrderItem): Supplies {
  const out = { ...s };
  for (const [k, n] of Object.entries(suppliesFor(it)) as [SupplyId, number][]) out[k] = Math.max(0, (out[k] ?? 0) - n);
  return out;
}
export const lowSupplies = (s: Supplies) => SUPPLIES.filter((x) => (s[x.id] ?? 0) <= 3).map((x) => x.id);

/* ---------- melting ---------- */

/** Seconds until a made item is dripping. */
export const MELT_SECS: Record<OrderItem['kind'], number> = { scoop: 32, swirl: 28, sauce: 36, dip: 34, sundae: 38, shake: 70, lolly: 55 };
/** How melted an item is (0 fresh, 1 dripping) after `secs`; `mult` > 1 melts faster. */
export const meltOf = (kind: OrderItem['kind'], secs: number, mult = 1) => clamp01((Math.max(0, secs) * mult) / MELT_SECS[kind]);
/** What melting takes off an item's score: nothing at first, up to 0.4 when it's dripping. */
export const meltPenalty = (m: number) => (m <= 0.4 ? 0 : Math.round(((Math.min(1, m) - 0.4) / 0.6) * 0.4 * 100) / 100);

/* ---------- chores ---------- */

export type ChoreId = 'spill' | 'jam' | 'freezer';
export const CHORES: Record<ChoreId, { name: string; emoji: string; alert: string; fix: string }> = {
  spill: { name: 'Sweep the sprinkles', emoji: '🧹', alert: 'Oops! A jar of sprinkles spilled. Customers hate a sticky floor!', fix: 'Sparkling clean!' },
  jam: { name: 'Unjam the scooper', emoji: '🔧', alert: 'The scooper is jammed! No scoops until you fix it.', fix: 'The scooper works again!' },
  freezer: { name: 'Fix the freezer', emoji: '❄️', alert: 'The freezer is beeping: it’s warming up! Fix it before the tubs go runny.', fix: 'The freezer hums happily again.' },
};
/** Seconds a broken freezer lasts before the tubs go runny. */
export const FREEZER_GRACE = 30;
/** Patience drains this much faster while sprinkles are on the floor. */
export const SPILL_DRAIN = 1.35;
/** When chores happen: after this many customers have been served. Busier days, more trouble. */
export function planChores(day: number, count: number, rnd: Rnd): { at: number; id: ChoreId }[] {
  const out: { at: number; id: ChoreId }[] = [{ at: Math.min(2, Math.max(1, count - 2)), id: 'spill' }];
  if (day >= 2) out.push({ at: Math.max(1, Math.floor(count * (0.3 + rnd() * 0.25))), id: 'jam' });
  if (day >= 3 && rnd() < 0.75) out.push({ at: Math.max(2, Math.floor(count * (0.55 + rnd() * 0.2))), id: 'freezer' });
  if (day >= 5 && rnd() < 0.5) out.push({ at: Math.max(3, count - 2), id: 'spill' });
  return out.sort((a, b) => a.at - b.at);
}

/** The jammed scooper: wiggle it left and right, in turn, this many times. */
export const JAM_WIGGLES = 6;
/** A wiggle counts only if it's the other way from the last one. */
export const wiggle = (last: 'l' | 'r' | null, dir: 'l' | 'r') => last !== dir;
/** The freezer dial: a needle swings; stop it in the blue zone three times. Where the needle is at time t (0–1). */
export const dialAt = (t: number, speed = 0.9) => (Math.sin(t * speed * Math.PI) + 1) / 2;
export const DIAL_ZONE: [number, number] = [0.42, 0.58];
export const inZone = (v: number, zone: readonly [number, number] = DIAL_ZONE) => v >= zone[0] && v <= zone[1];

/* ---------- pay that rewards care ---------- */

/** Every remake throws away ice cream: it comes off that customer's pay. */
export const REMAKE_COST = 0.5;
/** A tidy-shop bonus at the end of a day: chores done quickly and nobody walked out. */
export function careBonus(o: { walked: number; choresLeft: number; slowChores: number; perfect: number }): number {
  if (o.walked > 0 || o.choresLeft > 0) return 0;
  return Math.max(0, 3 - o.slowChores) + Math.min(5, Math.floor(o.perfect / 2));
}

/* ---------- decorations ---------- */

export type DecorSlot = 'theme' | 'sky' | 'left' | 'right' | 'counter';
export interface Decor { id: string; name: string; emoji: string; price: number; slot: DecorSlot; level: number; set?: 'pier'; blurb: string }
export const DECOR: Decor[] = [
  { id: 'theme-candy', name: 'Candy stripes', emoji: '🍬', price: 0, slot: 'theme', level: 1, blurb: 'The classic pink-and-white awning.' },
  { id: 'theme-mint', name: 'Mint choc awning', emoji: '🌿', price: 12, slot: 'theme', level: 1, blurb: 'Cool mint stripes with a choc trim.' },
  { id: 'theme-sunset', name: 'Sunset awning', emoji: '🌅', price: 15, slot: 'theme', level: 2, blurb: 'Orange and gold, like the evening sky.' },
  { id: 'theme-lantern', name: 'Night lanterns', emoji: '🏮', price: 20, slot: 'theme', level: 7, blurb: 'Deep blue stripes and glowing lanterns.' },
  { id: 'theme-gold', name: 'Golden awning', emoji: '👑', price: 40, slot: 'theme', level: 8, blurb: 'For a true Sundae Legend.' },
  { id: 'bunting', name: 'Bunting', emoji: '🎏', price: 8, slot: 'sky', level: 1, blurb: 'Little flags flapping over the counter.' },
  { id: 'kite', name: 'Fish kite', emoji: '🪁', price: 6, slot: 'sky', level: 1, blurb: 'A fish-shaped kite on the sea breeze.' },
  { id: 'palm', name: 'Potted palm', emoji: '🌴', price: 10, slot: 'left', level: 1, blurb: 'A little bit of the tropics.' },
  { id: 'surfboard', name: 'Surfboard', emoji: '🏄', price: 9, slot: 'right', level: 1, blurb: 'Leaning by the door, Surfer Jo approves.' },
  { id: 'shells', name: 'Seashell garland', emoji: '🐚', price: 6, slot: 'counter', level: 1, blurb: 'Shells strung along the counter.' },
  { id: 'lights', name: 'Fairy lights', emoji: '✨', price: 9, slot: 'sky', level: 2, blurb: 'Twinkly lights for the evening.' },
  { id: 'pier-sign', name: 'Pier sign', emoji: '🪧', price: 10, slot: 'left', level: 3, set: 'pier', blurb: 'A painted wooden sign: “Sundae Shore, end of the pier”.' },
  { id: 'lifebuoy', name: 'Lifebuoy', emoji: '🛟', price: 8, slot: 'right', level: 3, set: 'pier', blurb: 'Red and white, hung on the wall.' },
  { id: 'ropes', name: 'Rope posts', emoji: '🪢', price: 7, slot: 'counter', level: 3, set: 'pier', blurb: 'Thick rope looped between wooden posts.' },
  { id: 'lighthouse', name: 'Lighthouse', emoji: '🗼', price: 14, slot: 'sky', level: 3, set: 'pier', blurb: 'A lighthouse on the far rocks, blinking.' },
];
export const DECOR_BY = Object.fromEntries(DECOR.map((d) => [d.id, d])) as Record<string, Decor>;
export const PIER_SET = DECOR.filter((d) => d.set === 'pier').map((d) => d.id);

/* ---------- reviews ---------- */

export interface Review { name: string; stars: number; text: string; day: number; critic?: boolean }
const REVIEW_TEXT: Record<number, string[]> = {
  3: ['Best ice cream on the whole coast!', 'Perfect every time. Five shells out of five!', 'The scoops were round as the moon.', 'I came for one cone and stayed for three.'],
  2: ['Lovely treat, I’ll be back.', 'Tasty! A little wobbly, but tasty.', 'Nice view, nice ice cream.'],
  1: ['It was a bit of a mess.', 'Not quite what I ordered.', 'My cone was dripping everywhere.'],
  0: ['I waited and waited… and gave up.', 'Wrong order, no thanks.'],
};
const CRITIC_TEXT: Record<number, string> = {
  3: '“A triumph. Sundae Shore is the jewel of the pier.” ★★★',
  2: '“Charming, if not quite flawless. Worth the walk.” ★★',
  1: '“Promising, but the details melted away.” ★',
  0: '“I shall not be returning.”',
};
export function makeReview(o: { name: string; stars: number; day: number; critic?: boolean; seed: number }): Review {
  const st = Math.max(0, Math.min(3, Math.round(o.stars)));
  const list = REVIEW_TEXT[st];
  return { name: o.name, stars: st, day: o.day, text: o.critic ? CRITIC_TEXT[st] : list[Math.abs(o.seed) % list.length], ...(o.critic ? { critic: true } : {}) };
}
export const REVIEWS_MAX = 12;
/** Newest first; critic reviews stay. */
export function addReview(list: readonly Review[], r: Review): Review[] {
  const all = [r, ...list];
  const critics = all.filter((x) => x.critic).slice(0, 4);
  const rest = all.filter((x) => !x.critic).slice(0, REVIEWS_MAX - critics.length);
  return all.filter((x) => critics.includes(x) || rest.includes(x));
}
