// Going into one of the town's shops as a customer: the same shop you work in, from the other side of the counter.
// You queue, order from the shop's own menu, watch it being made, pay at the till, then eat it (or, at the salon,
// look in the mirror). The prices and what gets made are worked out here; the pictures are in components/shop/counter.

import { PRODUCTS, type ProductId } from '../bakery/recipes';
import { DRINKS, SIZES, type DrinkId, type Size } from '../cafe/menu';
import { FLAVOURS } from '../icecream/data';
import { COLOURS, type ColourId, type HairLook, type HairStyle } from '../salon/look';

const r2 = (n: number) => Math.round(n * 100) / 100;

/* ---------- the queue ---------- */

/** People in front of you when you come in (0–2), different each visit. */
export const aheadOf = (rnd: () => number = Math.random) => Math.floor(rnd() * 3);
/** Seconds each of them takes at the counter. */
export const SERVE_SECS = 2.5;

/* ---------- Bakery Bay: the display case ---------- */

/** What's in the case for customers (the party cake is for orders). */
export const CASE: ProductId[] = ['croissant', 'loaf', 'cookie', 'cupcake', 'doughnut', 'eclair'];
export const MAX_BAG = 6;
export const bagTotal = (bag: readonly ProductId[]) => r2(bag.reduce((s, id) => s + PRODUCTS[id].price, 0));

/* ---------- Sundae Shore: build your own ---------- */

export type Holder = 'cone' | 'waffle' | 'cup';
export const HOLDERS: Record<Holder, { name: string; price: number; emoji: string }> = {
  cone: { name: 'Sugar cone', price: 0.5, emoji: '🍦' },
  waffle: { name: 'Waffle cone', price: 1, emoji: '🧇' },
  cup: { name: 'Cup', price: 0.5, emoji: '🥣' },
};
export const SCOOP_PRICE = 1.25;
export const MAX_SCOOPS = 3;
export const TOPS = { sprinkles: { name: 'Sprinkles', emoji: '🌈', price: 0.5 }, sauce: { name: 'Chocolate sauce', emoji: '🍫', price: 0.5 }, cherry: { name: 'A cherry', emoji: '🍒', price: 0.25 } } as const;
export type TopId = keyof typeof TOPS;
/** The everyday flavours in the freezer (not the level or seasonal ones). */
export const SCOOP_FLAVOURS = FLAVOURS.filter((f) => f.day <= 8);
export interface Cone { holder: Holder; scoops: string[]; tops: TopId[] }
export const conePrice = (c: Cone) => r2(HOLDERS[c.holder].price + c.scoops.length * SCOOP_PRICE + c.tops.reduce((s, t) => s + TOPS[t].price, 0));

/* ---------- Latte Lagoon: the chalkboard ---------- */

export type Art = 'heart' | 'leaf' | 'none';
export interface Cup { drink: DrinkId; size: Size; art: Art }
/** Latte art only goes on steamed-milk coffee. */
export const canArt = (d: DrinkId) => d === 'latte' || d === 'cappuccino';
export const cupPrice = (c: Cup) => r2(DRINKS[c.drink].price + SIZES[c.size].add);
/** What the barista does, in order (what you watch while you wait). */
export function cupSteps(c: Cup): string[] {
  const d = DRINKS[c.drink];
  const out = ['Grab a cup'];
  if (d.steps.includes('shot')) out.push('Grind the beans', 'Pull the shot');
  if (d.steps.includes('tea')) out.push('Brew the tea');
  if (d.steps.includes('blend')) out.push('Blend the fruit');
  if (d.milk === 'steam') out.push('Steam the milk');
  else if (d.milk) out.push('Pour the milk');
  if (canArt(c.drink) && c.art !== 'none') out.push(c.art === 'heart' ? 'Pour a heart' : 'Pour a leaf');
  out.push('Here you go!');
  return out;
}

/* ---------- Snip Lagoon: the chair ---------- */

export type Job = 'wash' | 'trim' | 'style' | 'colour' | 'streak';
export const JOBS: Record<Job, { name: string; emoji: string; price: number }> = {
  wash: { name: 'Wash and blow-dry', emoji: '🫧', price: 4 },
  trim: { name: 'Trim', emoji: '✂️', price: 5 },
  style: { name: 'New style', emoji: '💁', price: 5 },
  colour: { name: 'New colour', emoji: '🎨', price: 8 },
  streak: { name: 'Rainbow streak', emoji: '🌈', price: 6 },
};
export interface HairOrder { jobs: Job[]; style: HairStyle; colour: ColourId; streak: ColourId }
export const hairPrice = (o: HairOrder) => r2(o.jobs.reduce((s, j) => s + JOBS[j].price, 0));

/** The nearest salon colour to a hex colour (your character's hair). */
export function nearestColour(hex: string): ColourId {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, b] = rgb(/^#[0-9a-f]{6}$/i.test(hex) ? hex : '#5B3A1E');
  let best: ColourId = 'brown', d = Infinity;
  for (const [id, c] of Object.entries(COLOURS)) {
    if (id === 'mud') continue;
    const [r2_, g2, b2] = rgb(c.hex);
    const e = (r - r2_) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (e < d) { d = e; best = id as ColourId; }
  }
  return best;
}
/** Your hair before: a bit long and messy. */
export function hairBefore(colour: ColourId, length = 5.5): HairLook {
  return { length, fringe: true, colour, streaks: null, style: 'loose', dirty: 0.4, messy: 0.5, wet: 0, lather: 0, acc: [], nails: null, nailArt: null };
}
/** Your hair after each job, step by step (what you see in the mirror while it's being done). */
export function hairSteps(before: HairLook, o: HairOrder): { say: string; h: HairLook }[] {
  let h = { ...before };
  const out: { say: string; h: HairLook }[] = [];
  const step = (say: string, ch: Partial<HairLook>) => { h = { ...h, ...ch }; out.push({ say, h }); };
  if (o.jobs.includes('wash')) {
    step('Lovely warm water… and shampoo!', { lather: 1, wet: 1, dirty: 0 });
    step('Rinse it all out.', { lather: 0 });
    step('And a big blow-dry!', { wet: 0, messy: 0 });
  } else step('A quick brush first.', { messy: 0, dirty: 0 });
  if (o.jobs.includes('trim')) step('Snip snip! A neat trim.', { length: Math.max(1, h.length - 1.5) });
  if (o.jobs.includes('colour')) step(`Now the ${COLOURS[o.colour].name.toLowerCase()} colour…`, { colour: o.colour });
  if (o.jobs.includes('streak')) step(`And a ${COLOURS[o.streak].name.toLowerCase()} streak!`, { streaks: o.streak });
  if (o.jobs.includes('style')) {
    const len = o.style === 'spikes' ? Math.min(h.length, 2.5) : Math.max(h.length, o.style === 'braid' || o.style === 'bun' ? 5 : 3);
    step('Time to style it…', { style: o.style, length: len });
  }
  return out;
}

/* ---------- after you've paid ---------- */

/** Chef points for the first thing you buy in a shop each visit (a nice treat lifts your mood). */
export const repFor = (total: number) => (total >= 6 ? 2 : total > 0 ? 1 : 0);
/** Bites (or sips, or licks) until it's all gone. */
export const BITES = 3;
