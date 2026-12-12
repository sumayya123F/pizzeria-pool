// Shop game: customers line up at your counter (or phone in a pickup or delivery
// order), ask for a pizza, and you build it and hand it over. Pure logic only.
import { DRINK_BY, DRINKS, drinkIn } from '../data/drinks';
import { SIDE_BY, SIDES } from '../data/sides';
import { CHEESE_BY, CRUST_BY, ING, ING_BY, NEW_PIZZA, SAUCE_BY, SIZE_BY, type CheeseId, type CrustId, type Preset, type SauceId, type SizeId } from '../data/ingredients';
import { calculateTotals, portionsOf } from '../lib/pricing';
import { r2, type Rnd } from '../lib/svg';
import { REGULAR_BY, type Regular, type SliceCount } from './kitchen';
import type { Pizza } from '../lib/types';
import type { MenuPizza } from './menu';
import { converse, type TalkContext, type TalkEffect } from './talk';

export { applyEffects, effectNote, type TalkContext, type TalkEffect } from './talk';

export type OrderKind = 'counter' | 'pickup' | 'delivery';

export interface Look { skin: string; hair: string; hairStyle: 0 | 1 | 2 | 3; shirt: string }

export interface Ticket {
  id: string;
  /** order number, given when they come in (you call it when the order is ready) */
  no?: number;
  name: string;
  kind: OrderKind;
  size: SizeId;
  crust: CrustId;
  sauce: SauceId;
  cheese: CheeseId;
  /** ingredient id → portions wanted */
  toppings: Record<string, number>;
  /** drink id → how many wanted */
  drinks: Record<string, number>;
  /** side id → how many wanted (wedges, garlic bread, extra sauces…) */
  sides: Record<string, number>;
  /** a first-time customer: give them the Pizzeria Pool mini gift bag */
  firstVisit: boolean;
  /** ordered the new pizza off the chalkboard by name */
  special?: string;
  /** seconds the customer will wait */
  patience: number;
  look: Look;
  /** details the customer leaves out until you ask */
  vague: Question[];
  pays: 'cash' | 'card';
  /** how many slices to cut it into */
  slices: SliceCount;
  /** today's special off the specials board (pays a bonus) */
  daily?: boolean;
  /** a regular customer (id from REGULARS) */
  regular?: string;
  /** the regular just says "the usual" */
  usual?: boolean;
  /** delivery orders: the house to drive to */
  houseId?: string;
  /** ordered one of your own menu pizzas (MenuPizza id); `special` holds its name */
  menuItem?: string;
  /** family or friends who came along (counter orders): they sit down with the customer */
  party?: Look[];
}

/** Options for a day's tickets. */
export interface TicketOpts {
  /** today's special (customers order it by name) */
  special?: Preset;
  /** share of orders that are deliveries (more on rainy days) */
  deliveryShare?: number;
  /** picks a delivery address */
  house?: (rnd: Rnd) => string;
  /** your own menu pizzas; some customers order them by name */
  menu?: readonly MenuPizza[];
}

/** A sensible number of slices for a size: little pizzas get 4 or 6, big ones 8. */
export function slicesFor(size: SizeId, rnd: Rnd): SliceCount {
  if (size === 'S') return rnd() < 0.6 ? 4 : 6;
  if (size === 'M') return rnd() < 0.5 ? 6 : 8;
  return rnd() < 0.8 ? 8 : 6;
}

/** A regular customer's ticket: always the same order. */
export function regularTicket(r: Regular, id: string, visits: number, patience: number, house?: string): Ticket {
  const u = r.usual;
  return {
    id, name: r.name, kind: r.kind, size: u.size, crust: u.crust, sauce: u.sauce, cheese: u.cheese, toppings: { ...u.toppings }, drinks: { ...u.drinks }, sides: { ...u.sides },
    firstVisit: false, patience, look: r.look, vague: [], pays: r.pays, slices: u.slices, regular: r.id, usual: visits > 0,
    ...(r.kind === 'delivery' && house ? { houseId: house } : {}),
  };
}

/** Things you can ask a customer. */
export type Question = 'size' | 'crust' | 'drinks';
export const QUESTIONS: { id: Question | 'repeat'; label: string }[] = [
  { id: 'size', label: 'What size?' },
  { id: 'crust', label: 'Which crust?' },
  { id: 'drinks', label: 'Anything to drink?' },
  { id: 'repeat', label: 'Say that again?' },
];
/** Patience (seconds) each question costs; repeating yourself is free. */
export const ASK_COST = 3;

export const CUSTOMERS_PER_SHIFT = 5;

const NAMES = ['Rosa', 'Milo', 'Juniper', 'Ari', 'Noor', 'Theo', 'Lena', 'Kai', 'Sami', 'Ines', 'Omar', 'Bea', 'Yuki', 'Dev', 'Mara', 'Leo', 'Zara', 'Hugo', 'Nia', 'Pablo'];
const SKIN = ['#F5D0B0', '#E8B48F', '#C98E62', '#A06A42', '#7A4B2C', '#5A3520'];
const HAIR = ['#2B2118', '#5A3A22', '#A0652A', '#D9A441', '#B23A2A', '#6B6B6B'];
const SHIRT = ['#3B6FB6', '#C42F20', '#6E7F21', '#8E4FA3', '#E08A1E', '#2A8C88', '#2B2118'];

const pick = <T,>(list: readonly T[], rnd: Rnd): T => list[Math.floor(rnd() * list.length)];

/** Makes a customer's order. Later days ask for more toppings and wait less. */
export function generateTicket(day: number, rnd: Rnd, id: string, opts: TicketOpts = {}): Ticket {
  const k = rnd();
  const ds = opts.deliveryShare ?? 0.2;
  const kind: OrderKind = k < ds ? 'delivery' : k < ds + (1 - ds) * 0.25 ? 'pickup' : 'counter';
  let t = makeTicket(day, rnd, id, kind, opts);
  if (kind === 'delivery' && opts.house) t = { ...t, houseId: opts.house(rnd) };
  // families and friends: about a third of counter customers bring 1–3 people who sit down with them
  if (kind === 'counter' && rnd() < 0.35) {
    const n = 1 + Math.floor(rnd() * 3);
    t = { ...t, party: Array.from({ length: n }, () => randomLook(rnd)) };
  }
  return t;
}

/** A random customer look. */
export function randomLook(rnd: Rnd): Look {
  return { skin: pick(SKIN, rnd), hair: pick(HAIR, rnd), hairStyle: Math.floor(rnd() * 4) as Look['hairStyle'], shirt: pick(SHIRT, rnd) };
}

/** A ticket for one of your own menu pizzas, ordered by name. */
function menuTicket(m: MenuPizza, base: Omit<Ticket, 'size' | 'crust' | 'sauce' | 'cheese' | 'toppings' | 'slices'>, rnd: Rnd): Ticket {
  return { ...base, size: m.size, crust: m.crust, sauce: m.sauce, cheese: m.cheese, toppings: { ...m.toppings }, slices: slicesFor(m.size, rnd), special: m.name, menuItem: m.id };
}

function makeTicket(day: number, rnd: Rnd, id: string, kind: OrderKind, opts: TicketOpts): Ticket {
  const maxTops = Math.min(5, 2 + Math.floor(day / 2));
  const nTops = 1 + Math.floor(rnd() * maxTops);
  const pool = ING.map((i) => i.id).sort(() => rnd() - 0.5);
  const toppings: Record<string, number> = {};
  for (const id of pool.slice(0, nTops)) toppings[id] = day >= 2 && rnd() < 0.25 ? 2 : 1;
  const drinks: Record<string, number> = {};
  if (rnd() < 0.55) drinks[pick(DRINKS, rnd).id] = rnd() < 0.2 ? 2 : 1;
  const sides: Record<string, number> = {};
  if (rnd() < 0.4) {
    const n = rnd() < 0.3 ? 2 : 1;
    for (const d of SIDES.slice().sort(() => rnd() - 0.5).slice(0, n)) sides[d.id] = 1;
  }
  const firstVisit = rnd() < 0.3;
  const base = { counter: 80, pickup: 95, delivery: 105 }[kind];
  // From day 1 some customers forget to say things; later days, more of them do.
  const vague = (['size', 'crust', 'drinks'] as const).filter(() => rnd() < Math.min(0.55, 0.3 + day * 0.05));
  // about 1 in 5 customers points at the chalkboard and orders the new pizza by name, and about 1 in 4 asks for today's special
  const roll = rnd();
  // your own menu pizzas are popular: about 1 in 4 customers orders one when you have some
  if (opts.menu?.length && rnd() < 0.25) {
    const m = pick(opts.menu, rnd);
    return menuTicket(m, {
      vague: vague.filter((q) => q === 'drinks'), pays: rnd() < 0.5 ? 'cash' : 'card', id, name: pick(NAMES, rnd), kind, drinks, sides, firstVisit,
      patience: Math.max(45, base - (day - 1) * 6 + 18), look: randomLook(rnd),
    }, rnd);
  }
  const named = roll < 0.2 ? NEW_PIZZA : roll < 0.45 && opts.special ? opts.special : null;
  if (named) {
    const tops: Record<string, number> = {};
    for (const id of named.tops) tops[id] = (tops[id] ?? 0) + 1;
    return {
      vague: vague.filter((q) => q === 'drinks'), pays: rnd() < 0.5 ? 'cash' : 'card', id, name: pick(NAMES, rnd), kind,
      ...named.base, toppings: tops, drinks, sides, firstVisit, special: named.name, daily: named !== NEW_PIZZA, slices: slicesFor(named.base.size, rnd),
      patience: Math.max(45, base - (day - 1) * 6 + 18),
      look: { skin: pick(SKIN, rnd), hair: pick(HAIR, rnd), hairStyle: Math.floor(rnd() * 4) as Look['hairStyle'], shirt: pick(SHIRT, rnd) },
    };
  }
  const size = pick(['S', 'M', 'M', 'L'] as const, rnd);
  return {
    vague,
    slices: slicesFor(size, rnd),
    pays: rnd() < 0.5 ? 'cash' : 'card',
    id,
    name: pick(NAMES, rnd),
    kind,
    size,
    crust: pick(['classic', 'classic', 'thin', 'stuffed', 'gluten-free'] as const, rnd),
    sauce: pick(['tomato', 'tomato', 'bbq', 'white-garlic', 'pesto'] as const, rnd),
    cheese: pick(['regular', 'regular', 'light', 'extra', 'none'] as const, rnd),
    toppings,
    drinks,
    sides,
    firstVisit,
    patience: Math.max(45, base - (day - 1) * 6 + nTops * 6),
    look: { skin: pick(SKIN, rnd), hair: pick(HAIR, rnd), hairStyle: Math.floor(rnd() * 4) as Look['hairStyle'], shirt: pick(SHIRT, rnd) },
  };
}

export const lower = (s: string) => s.toLowerCase().replace(/\bbbq\b/, 'BBQ');
export const listJoin = (xs: string[]) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);

export const sizeWords = (t: Ticket) => lower(SIZE_BY[t.size].name);
export const crustWords = (t: Ticket) => (t.crust === 'classic' ? 'classic' : `${lower(CRUST_BY[t.crust].label)}${t.crust === 'stuffed' ? '' : ' crust'}`);
export const sideWords = (t: Ticket) => Object.entries(t.sides).map(([id, n]) => {
  const name = lower(SIDE_BY[id].name);
  return n > 1 ? `${n} ${name}` : SIDE_BY[id].kind !== 'dip' ? name : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
});
const sliceWords = (t: Ticket) => (t.slices === 4 ? 'Cut it in 4 big slices!' : `Cut into ${t.slices} slices, please.`);
export const drinkWords = (t: Ticket) => Object.entries(t.drinks).map(([id, n]) => (n > 1 ? `${n} ${lower(DRINK_BY[id].name)}s` : `a ${lower(DRINK_BY[id].name)}`));

/** Has the player got this detail yet (said up front, or asked about)? */
export const knows = (t: Ticket, q: Question, asked: readonly Question[]) => !t.vague.includes(q) || asked.includes(q);

/** What the customer says out loud. Details they leave out are only said once you ask. */
export function ticketSpeech(t: Ticket, asked: readonly Question[] = []): string {
  const size = knows(t, 'size', asked) ? `${sizeWords(t)} ` : '';
  const crust = knows(t, 'crust', asked) && t.crust !== 'classic' ? `${crustWords(t)} ` : '';
  const sauce = t.sauce === 'none' ? 'no sauce' : `${lower(SAUCE_BY[t.sauce].label)} sauce`;
  const cheese = t.cheese === 'regular' ? '' : t.cheese === 'none' ? ' and no cheese' : ` and ${t.cheese} cheese`;
  const tops = Object.entries(t.toppings).map(([id, n]) => (n > 1 ? `double ${lower(ING_BY[id].name)}` : lower(ING_BY[id].name)));
  const extras = [...(knows(t, 'drinks', asked) ? drinkWords(t) : []), ...sideWords(t)];
  const opener = { counter: 'Hi! Can I get', pickup: 'Phone order for pickup:', delivery: 'Delivery order, please:' }[t.kind];
  const first = t.firstVisit ? (t.kind === 'counter' ? ' It’s my first time here!' : ' It’s my first time ordering from you!') : '';
  const cut = ` ${sliceWords(t)}`;
  if (t.usual) {
    const hi = t.regular ? `${REGULAR_BY[t.regular]?.hello ?? 'Hi!'} ` : '';
    return `${hi}${{ counter: 'The usual, please!', pickup: 'It’s me! The usual, for pickup.', delivery: 'It’s me again! The usual, delivered please.' }[t.kind]}`;
  }
  if (t.special) {
    const plus = extras.length ? ` Plus ${listJoin(extras)}.` : '';
    const ask = t.menuItem ? {
      counter: `Hi! I saw ${t.special} on your menu board. One of those, please!`,
      pickup: `Phone order for pickup: ${t.special} from your menu, please.`,
      delivery: `Delivery order, please: ${t.special}, from your menu.`,
    }[t.kind] : t.daily ? {
      counter: `Hi! Is today’s special still on? I’ll have ${t.special}!`,
      pickup: `Phone order for pickup: today’s special, ${t.special}, please.`,
      delivery: `Delivery order, please: today’s special, ${t.special}.`,
    }[t.kind] : {
      counter: `Hi! Can I get ${t.special}, that new one on the chalkboard?`,
      pickup: `Phone order for pickup: ${t.special}, the new one on your menu, please.`,
      delivery: `Delivery order, please: ${t.special}, the new one on your menu.`,
    }[t.kind];
    return `${ask}${cut}${plus}${first}${tableWords(t)}`;
  }
  const intro = t.regular ? `${REGULAR_BY[t.regular]?.hello ?? ''} I’m new around here, but I’ll be back! ` : '';
  return `${intro}${opener} a ${size}${crust}pizza with ${sauce}${cheese}, ${tops.length ? `topped with ${listJoin(tops)}` : 'no toppings'}${extras.length ? `, plus ${listJoin(extras)}` : ''}.${cut}${first}${tableWords(t)}`;
}

/** Families say how many of them there are. */
const tableWords = (t: Ticket) => (t.party?.length ? ` We’re a table for ${t.party.length + 1}!` : '');

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The customer's reply to a question. `already` = they told you before. */
export function answerFor(t: Ticket, q: Question | 'repeat', already: boolean): string {
  if (q === 'repeat') return `Sure! ${ticketSpeech(t)}`;
  const said = already ? 'Like I said, ' : '';
  if (q === 'size') return `${said}${already ? '' : 'Oh, '}${sizeWords(t)}, please${t.size === 'L' ? ', I’m starving!' : '.'}`;
  if (q === 'crust') return cap(`${said}${crustWords(t)}${t.crust === 'classic' ? ', nothing fancy.' : ', please.'}`);
  const d = listJoin(drinkWords(t));
  if (!d) return already ? 'Like I said, no drinks, thanks.' : 'No drinks, thanks.';
  return already ? `Like I said, ${d}, please.` : `Yes! ${d[0].toUpperCase()}${d.slice(1)}, please.`;
}

/* ---------- typed conversation ---------- */

const SIZE_WORDS: Record<string, SizeId> = { small: 'S', '10': 'S', medium: 'M', regular: 'M', '12': 'M', large: 'L', big: 'L', '14': 'L' };
const CRUST_WORDS: Record<string, CrustId> = { thin: 'thin', classic: 'classic', normal: 'classic', thick: 'classic', stuffed: 'stuffed', gluten: 'gluten-free' };

const has = (text: string, re: RegExp) => re.test(text);
/** Words for each kind of side (dips are matched by their sauce name). */
export const SIDE_WORDS: Record<string, RegExp> = {
  wedges: /\b(wedges?|potato(es)?|fries|chips)\b/, bread: /\bgarlic bread\b/, wings: /\bwings?\b/, sticks: /\b(mozzarella )?sticks?\b/,
  knots: /\b(garlic )?knots?\b/, salad: /\b(caesar )?salad\b/, cannoli: /\bcannolis?\b/, tiramisu: /\btiramisu\b/,
};

export interface Reply {
  text: string;
  /** details the player now knows */
  learned: Question[];
  /** patience it cost the customer (seconds) */
  cost: number;
  /** changes to the order (or the customer's patience) from what was said; apply with `applyEffects` */
  effects?: TalkEffect[];
}

/**
 * Reads what the player typed and answers like a customer would. Understands
 * questions about the order (size, crust, drinks, sauce, cheese, toppings, sides,
 * slices…), small talk, offers of another pizza and "sorry, X is sold out".
 * Pure: the same ticket, text and context always give the same answer.
 */
export function replyTo(t: Ticket, raw: string, asked: readonly Question[], ctx: TalkContext = {}): Reply {
  return converse(t, raw, asked, ctx);
}

/** What the order-question part of a message said. */
export interface OrderAnswer {
  parts: string[];
  learned: Question[];
  /** order questions asked (each costs a little patience) */
  questions: number;
  greet: boolean;
  thanks: boolean;
  /** asked to hear the order again (or asked what they want) */
  repeat: boolean;
}

/**
 * Answers the order questions in a message: size, crust, drinks, sauce, cheese and
 * toppings (including yes/no ones like "Do you want a large?"), sides, slices,
 * pickup or delivery. Greetings, thanks and "say that again" are only flagged.
 */
export function orderReply(t: Ticket, raw: string, asked: readonly Question[]): OrderAnswer {
  const text = ` ${raw.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9?\s-]/g, ' ')} `;
  const parts: string[] = [];
  const learned: Question[] = [];
  let questions = 0;

  const greet = has(text, /\b(hi|hello|hey|welcome|good (morning|afternoon|evening)|howdy)\b/);
  const thanks = has(text, /\b(thanks|thank you|cheers|grazie)\b/);
  const repeat = has(text, /\b(again|repeat|pardon|come again|didnt (hear|catch)|what was (your|the) order|whats your order|your order|which pizza|what (kind of )?pizza (do|would) you|what (would|do) you (want|like)|what can i (get|make) (for )?you|how can i help|ready to order|take your order)\b/);

  // "small or large?" offers a choice: answer it plainly instead of yes/no
  const choice = has(text, /\bor\b/);

  // size
  const sizesSaid = Object.keys(SIZE_WORDS).filter((w) => has(text, new RegExp(`\\b${w}\\b`)));
  const sizeSaid = sizesSaid.length === 1 && !choice ? sizesSaid[0] : undefined;
  if (has(text, /\b(size|how big|inch|inches)\b/) || (sizesSaid.length && !has(text, /\b(cheese)\b/))) {
    questions++;
    const already = knows(t, 'size', asked);
    if (!sizeSaid && sizesSaid.length) parts.push(`A ${sizeWords(t)}, please.`);
    else if (sizeSaid && SIZE_WORDS[sizeSaid] !== t.size) parts.push(`No, ${already ? 'I said ' : ''}a ${sizeWords(t)}, please.`);
    else if (sizeSaid) parts.push(`Yes, a ${sizeWords(t)}!`);
    else parts.push(answerFor(t, 'size', already));
    learned.push('size');
  }

  // crust
  const crustsSaid = Object.keys(CRUST_WORDS).filter((w) => has(text, new RegExp(`\\b${w}\\b`)));
  const crustSaid = crustsSaid.length === 1 && !choice ? crustsSaid[0] : undefined;
  if (has(text, /\b(crust|base|dough)\b/) || crustsSaid.length) {
    questions++;
    const already = knows(t, 'crust', asked);
    if (!crustSaid && crustsSaid.length) parts.push(`${cap(crustWords(t))}, please.`);
    else if (crustSaid && CRUST_WORDS[crustSaid] !== t.crust) parts.push(`No, ${crustWords(t)}, please.`);
    else if (crustSaid) parts.push(`Yes, ${crustWords(t)}!`);
    else parts.push(answerFor(t, 'crust', already));
    learned.push('crust');
  }

  // drinks
  const drinkSaid = drinkIn(text);
  if (has(text, /\b(drink|drinks|thirsty|beverage|soda|pop|shake|milkshake)\b/) || drinkSaid) {
    questions++;
    const already = knows(t, 'drinks', asked);
    const wants = Object.keys(t.drinks);
    if (drinkSaid && !wants.length) parts.push(`No ${lower(drinkSaid.name)}, thanks. No drinks for me.`);
    else if (drinkSaid && !t.drinks[drinkSaid.id]) parts.push(`No, ${listJoin(drinkWords(t))}, please.`);
    else if (drinkSaid) parts.push(`Yes! ${cap(listJoin(drinkWords(t)))}, please.`);
    else parts.push(answerFor(t, 'drinks', already));
    learned.push('drinks');
  }

  // sides and extra sauces (said up front)
  const sideSaid = SIDES.find((d) => {
    if (d.kind === 'dip') return has(text, new RegExp(`\\b(extra|dip|dipping|side of)\\b.*\\b${d.name.toLowerCase().split(' ')[1]}\\b|\\b${d.name.toLowerCase().split(' ')[1]} (dip|dipping)\\b`));
    return has(text, SIDE_WORDS[d.kind]);
  });
  const askSides = has(text, /\b(sides?|snacks?|extra sauces?|dips?|dipping|starters?|appetizers?|desserts?|sweets?)\b/) || !!sideSaid;
  if (askSides) {
    questions++;
    const words = sideWords(t);
    if (sideSaid && t.sides[sideSaid.id]) parts.push(`Yes, ${lower(sideSaid.name)}, please!`);
    else if (sideSaid) parts.push(words.length ? `No ${lower(sideSaid.name)}, thanks. Just ${listJoin(words)}.` : `No ${lower(sideSaid.name)}, thanks.`);
    else parts.push(words.length ? `${cap(listJoin(words))}, please.` : 'No sides for me, thanks.');
  }
  // things they already said: sauce, cheese, toppings
  if (!askSides && has(text, /\b(sauce|tomato sauce|bbq|pesto|garlic)\b/)) {
    questions++;
    parts.push(t.sauce === 'none' ? 'No sauce at all, please.' : `${cap(lower(SAUCE_BY[t.sauce].label))} sauce, please.`);
  }
  if (has(text, /\bcheese\b/) && !has(text, /\bstuffed\b/)) {
    questions++;
    parts.push(t.cheese === 'none' ? 'No cheese for me.' : `${cap(t.cheese)} cheese, please.`);
  }
  const topSaid = ING.find((i) => has(text, new RegExp(`\\b${i.name.toLowerCase().split(' ').pop()!.replace(/s$/, '')}s?\\b`)));
  if (has(text, /\b(topping|toppings|on it|on top|meat|veggie|vegetable)\b/) || topSaid) {
    questions++;
    if (topSaid && !t.toppings[topSaid.id]) parts.push(`No ${lower(topSaid.name)}, thanks!`);
    else if (topSaid) parts.push(`Yes, ${t.toppings[topSaid.id] > 1 ? 'double ' : ''}${lower(topSaid.name)}!`);
    else {
      const tops = Object.entries(t.toppings).map(([id, n]) => (n > 1 ? `double ${lower(ING_BY[id].name)}` : lower(ING_BY[id].name)));
      parts.push(`${cap(listJoin(tops))}, please.`);
    }
  }
  if (has(text, /\b(slices?|slice it|cut|pieces)\b/)) {
    questions++;
    parts.push(t.slices === 4 ? 'Four big slices, please!' : `${t.slices} slices, please.`);
  }
  if (t.usual && has(text, /\b(usual|remind|what was it|whats the usual)\b/)) {
    questions++;
    parts.push(`You don’t remember? ${ticketSpeech({ ...t, usual: false, regular: undefined })}`);
  }
  if (has(text, /\b(anything else|something else|is that all|thats all|all good)\b/)) {
    questions++;
    parts.push(knows(t, 'drinks', asked) || !Object.keys(t.drinks).length ? 'That’s all, thanks!' : `Oh! ${cap(listJoin(drinkWords(t)))} too, please.`);
    if (!knows(t, 'drinks', asked)) learned.push('drinks');
  }
  if (has(text, /\b(pickup|pick up|delivery|deliver|eat here|take away|takeaway|to go)\b/)) {
    questions++;
    parts.push({ counter: 'I’ll take it right here, thanks.', pickup: 'I’ll pick it up.', delivery: 'Delivery, please!' }[t.kind]);
  }
  return { parts, learned: [...new Set(learned)], questions, greet, thanks, repeat };
}

export interface Check { key: string; label: string; ok: boolean }

/** The order ticket as the player sees it: things not asked about yet show as "?". */
export function ticketLines(p: Pizza, t: Ticket, asked: readonly Question[]): (Check & { unknown?: boolean })[] {
  const g = gradeOrder(p, t, asked).checks;
  const out: (Check & { unknown?: boolean })[] = [];
  let drinksShown = false;
  for (const c of g) {
    if (c.key === 'size' && !knows(t, 'size', asked)) out.push({ key: 'size', label: 'Size: ?', ok: false, unknown: true });
    else if (c.key === 'crust' && !knows(t, 'crust', asked)) out.push({ key: 'crust', label: 'Crust: ?', ok: false, unknown: true });
    else if (c.key.startsWith('d-') && !knows(t, 'drinks', asked)) {
      if (!drinksShown) out.push({ key: 'drinks', label: 'Drinks: ?', ok: false, unknown: true });
      drinksShown = true;
    } else if (c.key === 'extra' && !knows(t, 'drinks', asked) && !drinksShown) {
      out.push({ key: 'drinks', label: 'Drinks: ?', ok: false, unknown: true }, c);
      drinksShown = true;
    } else out.push(c);
  }
  return out;
}
export interface Grade { checks: Check[]; correct: number; stars: 0 | 1 | 2 | 3; mistake: string }

/** Compares what you built with what was ordered. Used live (ticks on the ticket) and when you serve. */
export function gradeOrder(p: Pizza, t: Ticket, asked: readonly Question[] = ['size', 'crust', 'drinks']): Grade {
  const have: Record<string, number> = {};
  for (const x of portionsOf(p.pieces)) have[x.id] = x.count;
  const checks: Check[] = [
    { key: 'size', label: SIZE_BY[t.size].label, ok: p.size === t.size },
    { key: 'crust', label: `${CRUST_BY[t.crust].label} crust`, ok: p.crust === t.crust },
    { key: 'sauce', label: t.sauce === 'none' ? 'No sauce' : `${SAUCE_BY[t.sauce].label} sauce`, ok: p.sauce === t.sauce },
    { key: 'cheese', label: t.cheese === 'none' ? 'No cheese' : `${CHEESE_BY[t.cheese].label} cheese`, ok: p.cheese === t.cheese },
    ...Object.entries(t.toppings).map(([id, n]) => ({ key: 't-' + id, label: `${ING_BY[id].name}${n > 1 ? ' ×' + n : ''}`, ok: (have[id] ?? 0) === n })),
    ...Object.entries(t.sides).map(([id, n]) => ({ key: 's-' + id, label: `${SIDE_BY[id].name}${n > 1 ? ' ×' + n : ''}`, ok: (p.sides?.[id] ?? 0) === n })),
    ...Object.entries(t.drinks).map(([id, n]) => ({ key: 'd-' + id, label: `${DRINK_BY[id].name}${n > 1 ? ' ×' + n : ''}`, ok: (p.drinks[id] ?? 0) === n })),
  ];
  const extraTops = Object.keys(have).filter((id) => !t.toppings[id]);
  const extraDrinks = Object.keys(p.drinks).filter((id) => p.drinks[id] > 0 && !t.drinks[id]);
  const extraSides = Object.keys(p.sides ?? {}).filter((id) => p.sides[id] > 0 && !t.sides[id]);
  checks.push({ key: 'extra', label: 'Nothing extra', ok: !extraTops.length && !extraDrinks.length && !extraSides.length });

  const correct = checks.filter((c) => c.ok).length;
  const ratio = correct / checks.length;
  const stars = ratio === 1 ? 3 : ratio >= 0.75 ? 2 : ratio >= 0.5 ? 1 : 0;

  let mistake = '';
  const miss = checks.find((c) => !c.ok && c.key !== 'extra');
  const unasked = (q: Question) => !knows(t, q, asked);
  if (miss) {
    if (miss.key === 'size' && unasked('size')) mistake = `You never asked! I wanted a ${sizeWords(t)}.`;
    else if (miss.key === 'crust' && unasked('crust')) mistake = `You never asked! I wanted ${crustWords(t)}.`;
    else if (miss.key.startsWith('d-') && unasked('drinks')) mistake = `You didn’t ask if I wanted a drink!`;
    else if (miss.key.startsWith('t-')) {
      const id = miss.key.slice(2);
      mistake = (have[id] ?? 0) === 0 ? `You forgot the ${lower(ING_BY[id].name)}.` : `Wrong amount of ${lower(ING_BY[id].name)}.`;
    } else if (miss.key.startsWith('s-')) mistake = `Where ${SIDE_BY[miss.key.slice(2)].kind === 'dip' || SIDE_BY[miss.key.slice(2)].kind === 'bread' ? 'is my' : 'are my'} ${lower(SIDE_BY[miss.key.slice(2)].name)}?`;
    else if (miss.key.startsWith('d-')) mistake = `Where’s my ${lower(DRINK_BY[miss.key.slice(2)].name)}?`;
    else mistake = `I asked for ${lower(miss.label)}.`;
  } else if (extraTops.length) mistake = `I didn’t order ${lower(ING_BY[extraTops[0]].name)}.`;
  else if (extraDrinks.length) mistake = `I didn’t order a ${lower(DRINK_BY[extraDrinks[0]].name)}.`;
  else if (extraSides.length) mistake = `I didn’t order ${lower(SIDE_BY[extraSides[0]].name)}.`;

  return { checks, correct, stars, mistake };
}

/** What the order is worth on the menu. */
export function ticketPrice(t: Ticket): number {
  const pieces = Object.entries(t.toppings).flatMap(([id, n]) =>
    Array.from({ length: n }, (_, i) => ({ id: `${id}${i}`, ingredientId: id, portionId: `${id}-${i}`, x: 0, y: 0, rotation: 0, scale: 1 })),
  );
  return calculateTotals({ size: t.size, crust: t.crust, cheese: t.cheese, pieces, quantity: 1, drinks: t.drinks, sides: t.sides }, 'pickup').subtotal;
}

/** Coins earned: nothing for a bad pizza, part price for a so-so one, full price plus a speed tip for a perfect one. */
export function coinsFor(
  t: Ticket, stars: number, patienceLeftFraction: number,
  boost: { tipMult?: number; deliveryBonus?: number } = {},
): { pay: number; tip: number } {
  const price = ticketPrice(t);
  const pay = stars === 0 ? 0 : r2(price * [0, 0.5, 0.8, 1][stars] + (t.kind === 'delivery' ? boost.deliveryBonus ?? 0 : 0));
  const tip = stars === 3 ? r2(price * 0.25 * Math.max(0, Math.min(1, patienceLeftFraction)) * (boost.tipMult ?? 1)) : 0;
  return { pay, tip };
}

/* ---------- customers coming in ---------- */

/** At most this many customers are in the shop at once (in line or at the counter). */
export const MAX_IN_SHOP = 4;

/** How many customers come today: it changes from day to day, around the shop's usual number. */
export function customersToday(usual: number, rnd: () => number = Math.random): number {
  const swing = [-2, -1, -1, 0, 0, 1, 1, 2][Math.floor(rnd() * 8)];
  return Math.max(3, usual + swing);
}

/** How many walk in together: usually one, sometimes two friends at once. */
export function arrivalGroup(left: number, rnd: () => number = Math.random): number {
  return Math.max(0, Math.min(left, rnd() < 0.35 ? 2 : 1));
}

/** Seconds until the next customer comes in. Quick when nobody is here, slower when the shop is busy. */
export function arrivalGap(inShop: number, rnd: () => number = Math.random): number {
  if (inShop <= 0) return 1.5 + rnd() * 2.5;
  if (inShop >= MAX_IN_SHOP) return 16 + rnd() * 10;
  return 5 + rnd() * 13;
}

/** Order numbers run from 1 to 99 and then start again. */
export const nextOrderNo = (n: number) => (n >= 99 || n < 1 ? 1 : n + 1);

/** Did the player call out this order number? ("Number 26!", "#26", "26 please", "order twenty-six" is not understood) */
export function calledNumber(text: string): number | null {
  const m = /(?:^|\b)(?:number|no\.?|order|#)\s*#?\s*(\d{1,3})\b|^\s*#?(\d{1,3})\s*[!.]*\s*$/i.exec(text.trim());
  if (!m) return null;
  return Number(m[1] ?? m[2]);
}
