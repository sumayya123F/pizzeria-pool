import { circ, ring, rrect, r2, seeded, wobble } from '../lib/svg';

export type CategoryId = 'meats' | 'veggies' | 'fruit' | 'cheese' | 'finishing';
export type SizeId = 'S' | 'M' | 'L';
export type CrustId = 'classic' | 'thin' | 'stuffed' | 'gluten-free';
export type SauceId = 'tomato' | 'bbq' | 'white-garlic' | 'pesto' | 'none';
export type CheeseId = 'none' | 'light' | 'regular' | 'extra';

export interface Ingredient {
  id: string;
  name: string;
  cat: CategoryId;
  price: number;
  /** pieces per portion */
  n: number;
  /** z-order layer: 3 meats, 4 veggies, 5 cheese, 6 finishing */
  layer: number;
  /** minimum spacing between pieces, in normalized units */
  minD: number;
}

/** Normalized radius 1 == 68 SVG units; keeps every piece inside the smallest sauce disc. */
export const RT = 68;

type Layer = [d: string, fill: string, stroke?: string];
interface Shape { r: number; a: Layer; b?: Layer }

export const SHAPES: Record<string, Shape> = {
  pepperoni: { r: 9, a: [circ(9), '#B3302A'], b: [circ(1.6, -3, -2) + circ(1.3, 3, 1) + circ(1.2, -1, 4.2) + circ(1.1, 4, -4.2), '#86211A'] },
  sausage: { r: 6.5, a: ['M-6 -3C-5 -7 3 -8 6 -4C8 0 6 6 1 6C-4 7 -8 2 -6 -3Z', '#8B4A2C'], b: [circ(1, -2, -1) + circ(0.9, 2, 2) + circ(0.8, 1, -3), '#D9A77A'] },
  ham: { r: 7, a: [rrect(13, 11, 2), '#EE9A9A'], b: [rrect(9, 1.6, 0.8, 0, -1.8) + rrect(7, 1.6, 0.8, 0, 2), '#F8C6C6'] },
  bacon: { r: 10, a: ['M-10 -2Q-5 -5 0 -2T10 -2L10 2Q5 -1 0 2T-10 2Z', '#B44E39'], b: ['M-10 -0.5Q-5 -3.5 0 -0.5T10 -0.5L10 0.7Q5 -2.3 0 0.7T-10 0.7Z', '#F2C6B0'] },
  chicken: { r: 7, a: [rrect(13, 8, 3), '#E2B97C'], b: [rrect(1.2, 6, 0.6, -3.2, 0) + rrect(1.2, 6, 0.6, 0, 0) + rrect(1.2, 6, 0.6, 3.2, 0), '#94622D'] },
  mushrooms: { r: 7, a: ['M-7 0C-7 -6.5 7 -6.5 7 0L2.6 0L2.6 5.5L-2.6 5.5L-2.6 0Z', '#DCC6A6'], b: ['M-5.5 -1.2L5.5 -1.2L5.5 0L-5.5 0Z', '#9A7853'] },
  'green-peppers': { r: 7, a: [ring(7, 2.2), '#3B9A3B'] },
  'red-onion': { r: 8, a: [ring(8, 1.5) + ring(5.2, 1.4), '#A44C9C'] },
  'black-olives': { r: 4.5, a: [ring(4.5, 2.6), '#26211F'] },
  tomato: { r: 8, a: [circ(8), '#DE4436'], b: [circ(1.7, -3, -2) + circ(1.7, 3, -2) + circ(1.7, 0, 3.2), '#F6B87C'] },
  jalapenos: { r: 5.5, a: [ring(5.5, 2), '#3E8A2A'], b: [circ(3.5), '#B8DD86'] },
  spinach: { r: 8, a: ['M-8 0C-4 -7 5 -6 8 0C5 6 -4 7 -8 0Z', '#2D6A33'], b: ['M-7 -0.4L7 -0.4L7 0.4L-7 0.4Z', '#58985E'] },
  corn: { r: 2.6, a: [circ(2.6), '#F3C632'], b: [circ(0.9, -0.8, -0.8), '#FFE58A'] },
  pineapple: { r: 6, a: ['M-6 -4L6 -4L4 5L-4 5Z', '#F5D35A'], b: ['M-6 -4L6 -4L5.6 -2.4L-5.6 -2.4Z', '#DFA52C'] },
  mozzarella: { r: 8, a: ['M-7 -2C-6 -7 2 -8 6 -4C9 -1 7 5 2 6C-3 8 -8 4 -7 -2Z', '#FFF7DE', '#EAD9A8'], b: [circ(1.6, 2, -1), '#FBE4A6'] },
  parmesan: { r: 2.5, a: ['M-2 -1L2 -2L2.5 1L-1.5 2Z', '#EEDCA6'] },
  feta: { r: 2.5, a: [rrect(4.6, 4.6, 0.8), '#FCFBF3', '#CFC8B4'] },
  basil: { r: 7, a: ['M-7 0C-3 -6 4 -5 7 0C4 5 -3 6 -7 0Z', '#2F8F46'], b: ['M-6 -0.35L6 -0.35L6 0.35L-6 0.35Z', '#6CC07D'] },
  'chili-flakes': { r: 1.6, a: ['M-1.5 -0.8L1.6 -0.5L1 1L-1.4 0.7Z', '#C42B1C'] },
  oregano: { r: 1.5, a: [circ(1) + circ(0.8, 1.5, 0.6), '#5E7A2A'] },
};

const RAW: Omit<Ingredient, 'minD'>[] = [
  { id: 'pepperoni', name: 'Pepperoni', cat: 'meats', price: 1.5, n: 8, layer: 3 },
  { id: 'sausage', name: 'Italian Sausage', cat: 'meats', price: 1.5, n: 10, layer: 3 },
  { id: 'ham', name: 'Ham', cat: 'meats', price: 1.25, n: 8, layer: 3 },
  { id: 'bacon', name: 'Bacon', cat: 'meats', price: 1.75, n: 7, layer: 3 },
  { id: 'chicken', name: 'Grilled Chicken', cat: 'meats', price: 1.75, n: 8, layer: 3 },
  { id: 'mushrooms', name: 'Mushrooms', cat: 'veggies', price: 1, n: 9, layer: 4 },
  { id: 'green-peppers', name: 'Green Peppers', cat: 'veggies', price: 0.75, n: 8, layer: 4 },
  { id: 'red-onion', name: 'Red Onion', cat: 'veggies', price: 0.75, n: 7, layer: 4 },
  { id: 'black-olives', name: 'Black Olives', cat: 'veggies', price: 1, n: 11, layer: 4 },
  { id: 'tomato', name: 'Tomato Slices', cat: 'veggies', price: 0.75, n: 6, layer: 4 },
  { id: 'jalapenos', name: 'Jalapeños', cat: 'veggies', price: 0.75, n: 9, layer: 4 },
  { id: 'spinach', name: 'Spinach', cat: 'veggies', price: 1, n: 8, layer: 4 },
  { id: 'corn', name: 'Sweet Corn', cat: 'veggies', price: 0.75, n: 18, layer: 4 },
  { id: 'pineapple', name: 'Pineapple', cat: 'fruit', price: 1, n: 8, layer: 4 },
  { id: 'mozzarella', name: 'Extra Mozzarella', cat: 'cheese', price: 1.5, n: 7, layer: 5 },
  { id: 'parmesan', name: 'Parmesan', cat: 'cheese', price: 1.25, n: 18, layer: 5 },
  { id: 'feta', name: 'Feta', cat: 'cheese', price: 1.25, n: 12, layer: 5 },
  { id: 'basil', name: 'Fresh Basil', cat: 'finishing', price: 0.5, n: 6, layer: 6 },
  { id: 'chili-flakes', name: 'Chili Flakes', cat: 'finishing', price: 0.25, n: 24, layer: 6 },
  { id: 'oregano', name: 'Oregano', cat: 'finishing', price: 0.25, n: 24, layer: 6 },
];

export const ING: Ingredient[] = RAW.map((i) => ({ ...i, minD: (SHAPES[i.id].r * 1.7) / RT }));
export const ING_BY: Record<string, Ingredient> = Object.fromEntries(ING.map((i) => [i.id, i]));

export const CATS: { id: CategoryId; label: string }[] = [
  { id: 'meats', label: 'Meats' },
  { id: 'veggies', label: 'Veggies' },
  { id: 'fruit', label: 'Fruit' },
  { id: 'cheese', label: 'Cheese' },
  { id: 'finishing', label: 'Finishing' },
];

/** Render-ready description of one ingredient piece. */
export interface ShapeVM { tf: string; ad: string; af: string; as: string; bd: string; bf: string }

export function shapeVM(id: string, tf: string): ShapeVM {
  const sh = SHAPES[id];
  return { tf, ad: sh.a[0], af: sh.a[1], as: sh.a[2] || 'none', bd: sh.b ? sh.b[0] : '', bf: sh.b ? sh.b[1] : 'none' };
}

/** Tray icons: small ingredients show as a little cluster, big ones as a single piece. */
export const ICONS: Record<string, ShapeVM[]> = Object.fromEntries(
  ING.map((i) => {
    const sh = SHAPES[i.id];
    if (sh.r < 4) {
      const s = Math.min(1.9, 4.2 / sh.r);
      const spots: [number, number, number][] = [[0, 0, 10], [-6.5, -4, 70], [6, -4.5, 140], [-4.5, 6, 200], [5.5, 5.5, 300]];
      return [i.id, spots.map(([x, y, rot]) => shapeVM(i.id, `translate(${x} ${y}) rotate(${rot}) scale(${r2(s)})`))];
    }
    return [i.id, [shapeVM(i.id, `rotate(-12) scale(${r2(Math.min(1.6, 11.5 / sh.r))})`)]];
  }),
);

export interface Size { id: SizeId; label: string; name: string; price: number; width: number }
export interface Crust { id: CrustId; label: string; price: number; r: number; edge: string; fill: string; sauceR: number; spk: number; spkFill: string }
export interface Sauce { id: SauceId; label: string; color: string }
export interface Cheese { id: CheeseId; label: string; price: number; op: number; blobs: number }

export const SIZES: Size[] = [
  { id: 'S', label: 'Small 10"', name: 'Small', price: 8, width: 82 },
  { id: 'M', label: 'Medium 12"', name: 'Medium', price: 11, width: 91 },
  { id: 'L', label: 'Large 14"', name: 'Large', price: 14, width: 100 },
];
export const CRUSTS: Crust[] = [
  { id: 'classic', label: 'Classic', price: 0, r: 96, edge: '#C4883F', fill: '#D9A066', sauceR: 84, spk: 18, spkFill: 'rgba(120,66,20,0.30)' },
  { id: 'thin', label: 'Thin', price: 0, r: 95, edge: '#D09A55', fill: '#E6B97F', sauceR: 89, spk: 10, spkFill: 'rgba(120,66,20,0.22)' },
  { id: 'stuffed', label: 'Stuffed Cheese', price: 2, r: 98, edge: '#B9783A', fill: '#D49352', sauceR: 79, spk: 14, spkFill: 'rgba(110,58,16,0.30)' },
  { id: 'gluten-free', label: 'Gluten-Free', price: 2.5, r: 95, edge: '#B48C5C', fill: '#CFA978', sauceR: 85, spk: 34, spkFill: 'rgba(80,52,24,0.42)' },
];
export const SAUCES: Sauce[] = [
  { id: 'tomato', label: 'Tomato', color: '#C8321F' },
  { id: 'bbq', label: 'BBQ', color: '#6B2A15' },
  { id: 'white-garlic', label: 'White Garlic', color: '#F1E2C2' },
  { id: 'pesto', label: 'Pesto', color: '#5D8E2F' },
  { id: 'none', label: 'No Sauce', color: '#EFCB91' },
];
export const CHEESES: Cheese[] = [
  { id: 'none', label: 'None', price: 0, op: 0, blobs: 0 },
  { id: 'light', label: 'Light', price: 0, op: 0.35, blobs: 6 },
  { id: 'regular', label: 'Regular', price: 0, op: 0.6, blobs: 11 },
  { id: 'extra', label: 'Extra', price: 1.5, op: 0.85, blobs: 16 },
];

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x])) as Record<string, T>;
export const SIZE_BY = byId(SIZES);
export const CRUST_BY = byId(CRUSTS);
export const SAUCE_BY = byId(SAUCES);
export const CHEESE_BY = byId(CHEESES);

interface PathItem { d: string; fill?: string }
export interface CrustArt { speckles: PathItem[]; stuffed: PathItem[]; highlight: string; sauceD: string; cheeseD: string }

/** Pre-built decorative art for each crust type. */
export const CRUST_ART: Record<string, CrustArt> = Object.fromEntries(
  CRUSTS.map((c, ci) => {
    const rnd = seeded(31 + ci);
    const speckles: PathItem[] = [];
    const stuffed: PathItem[] = [];
    for (let i = 0; i < c.spk; i++) {
      const a = (i / c.spk) * Math.PI * 2 + rnd() * 0.3;
      const rr = (c.r - 4 + c.sauceR) / 2 + (rnd() - 0.5) * (c.r - c.sauceR - 6);
      speckles.push({ d: circ(r2(0.8 + rnd() * 1.3), r2(Math.cos(a) * rr), r2(Math.sin(a) * rr)), fill: c.spkFill });
    }
    if (c.id === 'stuffed') {
      for (let j = 0; j < 18; j++) {
        const b = (j / 18) * Math.PI * 2;
        stuffed.push({ d: wobble(r2(Math.cos(b) * (c.sauceR + 8)), r2(Math.sin(b) * (c.sauceR + 8)), 3.6, 0.8, 50 + j, 14) });
      }
    }
    return [c.id, { speckles, stuffed, highlight: ring(c.r - 5, 2.4), sauceD: wobble(0, 0, c.sauceR, 2.2, 9 + ci, 48), cheeseD: wobble(0, 0, c.sauceR - 6, 2.5, 19 + ci, 40) }];
  }),
);

export const BLOBS_REG: { d: string }[] = [];
export const BLOBS_XL: { d: string }[] = [];
{
  const rnd = seeded(7);
  for (let i = 0; i < 16; i++) {
    const r = Math.sqrt((i + 0.5) / 16) * 58;
    const t = i * 2.39996;
    const R = 9 + rnd() * 5;
    BLOBS_REG.push({ d: wobble(r2(Math.cos(t) * r), r2(Math.sin(t) * r), R, 2.4, 100 + i, 18) });
    BLOBS_XL.push({ d: wobble(r2(Math.cos(t) * r), r2(Math.sin(t) * r), R * 1.25, 2.8, 200 + i, 18) });
  }
}

export interface Preset {
  id: string;
  name: string;
  desc: string;
  base: { size: SizeId; crust: CrustId; sauce: SauceId; cheese: CheeseId };
  tops: string[];
  /** shows a NEW sticker; the pizza on the shop's chalkboard */
  isNew?: boolean;
}

export const PRESETS: Preset[] = [
  { id: 'pool-party', name: 'The Pool Party', desc: 'Our newest pizza: a thin crust with pesto, mozzarella, juicy tomato, spinach, crumbly feta and a pinch of chili.', base: { size: 'L', crust: 'thin', sauce: 'pesto', cheese: 'regular' }, tops: ['tomato', 'spinach', 'feta', 'chili-flakes'], isNew: true },
  { id: 'margherita', name: 'Margherita', desc: 'Tomato sauce, extra mozzarella, juicy tomato slices and fresh basil. The one that started it all.', base: { size: 'M', crust: 'thin', sauce: 'tomato', cheese: 'extra' }, tops: ['tomato', 'mozzarella', 'basil'] },
  { id: 'pepperoni', name: 'Pepperoni Classic', desc: 'A double layer of crispy-edged pepperoni with a pinch of oregano.', base: { size: 'M', crust: 'classic', sauce: 'tomato', cheese: 'regular' }, tops: ['pepperoni', 'pepperoni', 'oregano'] },
  { id: 'bbq', name: 'BBQ Chicken', desc: 'Smoky BBQ base, grilled chicken, red onion and sweet corn.', base: { size: 'M', crust: 'classic', sauce: 'bbq', cheese: 'regular' }, tops: ['chicken', 'chicken', 'red-onion', 'corn'] },
  { id: 'veggie', name: 'Veggie Garden', desc: 'Mushrooms, green peppers, red onion, olives, tomato and spinach. Earns you a badge, too.', base: { size: 'M', crust: 'thin', sauce: 'tomato', cheese: 'light' }, tops: ['mushrooms', 'green-peppers', 'red-onion', 'black-olives', 'tomato', 'spinach'] },
  { id: 'hawaiian', name: 'Hawaiian', desc: 'Ham and sweet pineapple. Yes, really. Aloha mode: on.', base: { size: 'M', crust: 'classic', sauce: 'tomato', cheese: 'regular' }, tops: ['ham', 'pineapple'] },
  { id: 'meat', name: 'Meat Lovers', desc: 'Pepperoni, Italian sausage, ham and bacon stacked on a stuffed-cheese crust.', base: { size: 'L', crust: 'stuffed', sauce: 'tomato', cheese: 'regular' }, tops: ['pepperoni', 'sausage', 'ham', 'bacon'] },
];

/** The new pizza on the chalkboard menu. */
export const NEW_PIZZA = PRESETS.find((p) => p.isNew)!;
