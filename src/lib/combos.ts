import { CRUST_BY, ING_BY, SAUCE_BY, SIZE_BY, type CategoryId } from '../data/ingredients';
import { portionsOf } from './pricing';
import type { Pizza, PlacedPiece } from './types';

type Has = Record<string, boolean>;
type Counts = Record<CategoryId, number>;

export interface Badge { id: string; label: string; test: (h: Has, c: Counts) => boolean }

export const BADGES: Badge[] = [
  { id: 'classic', label: '🏆 Classic Combo!', test: (h) => !!(h.pepperoni && h.mushrooms && h['black-olives']) },
  { id: 'aloha', label: '🌴 Aloha Mode!', test: (h) => !!(h.ham && h.pineapple) },
  { id: 'fire', label: '🔥 Fire Starter!', test: (h) => !!(h.jalapenos && h['chili-flakes']) },
  { id: 'garden', label: '🥬 Garden Hero!', test: (_h, c) => c.veggies >= 5 && !c.meats },
  { id: 'carnivore', label: '🥩 Carnivore!', test: (_h, c) => c.meats >= 4 },
];

export function badgesOf(pieces: PlacedPiece[]): Badge[] {
  const h: Has = {};
  const c: Counts = { meats: 0, veggies: 0, fruit: 0, cheese: 0, finishing: 0 };
  for (const p of portionsOf(pieces)) {
    h[p.id] = true;
    c[ING_BY[p.id].cat]++;
  }
  return BADGES.filter((b) => b.test(h, c));
}

/** Playful auto-generated name, e.g. "The Spicy Garden Inferno". */
export function genName(pieces: PlacedPiece[]): string {
  const ids = portionsOf(pieces).map((p) => p.id);
  if (!ids.length) return 'The Blank Canvas';
  const has = (id: string) => ids.includes(id);
  const cat = (c: CategoryId) => ids.filter((id) => ING_BY[id].cat === c).length;
  const spicy = has('jalapenos') || has('chili-flakes');
  const meats = cat('meats');
  const veg = cat('veggies');
  const ch = cat('cheese');
  const herbs = cat('finishing');
  const adj = spicy ? 'Spicy' : has('pineapple') ? 'Tropical' : meats >= 3 ? 'Smoky' : ch >= 2 ? 'Cheesy' : herbs ? 'Herby' : 'Golden';
  const noun = veg >= 3 ? 'Garden' : meats >= 2 ? 'Butcher’s' : has('pineapple') ? 'Island' : ch ? 'Dairy' : 'Hearth';
  const tail = spicy && veg >= 2 ? 'Inferno' : meats >= 4 ? 'Feast' : spicy ? 'Blaze' : herbs ? 'Bouquet' : veg >= 3 ? 'Harvest' : 'Classic';
  return `The ${adj} ${noun} ${tail}`;
}

/** Text alternative for the pizza canvas. */
export function describe(p: Pizza): string {
  const size = SIZE_BY[p.size].name;
  const crust = CRUST_BY[p.crust].label.toLowerCase();
  const sauce = p.sauce === 'none' ? 'no sauce' : SAUCE_BY[p.sauce].label.toLowerCase() + ' sauce';
  const tops = portionsOf(p.pieces).map((x) => ING_BY[x.id].name.toLowerCase() + (x.count > 1 ? ' ×' + x.count : ''));
  return `${size} ${crust}-crust pizza with ${sauce}${p.cheese === 'none' ? ', no cheese' : ', ' + p.cheese + ' cheese'}${tops.length ? ', ' + tops.join(', ') : ', no toppings'}`;
}
