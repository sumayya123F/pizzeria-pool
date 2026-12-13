// The recipe book on the kitchen cupboard at home: things to cook with the groceries you bought at Green Basket
// Market. Which recipes are in it depends on the shop you run (a pizza chef's book has pizza bread and pasta, a
// baker's has banana bread and scones…), plus a few everyday ones everyone has.

import { GROCERY_BY } from './grocery';

/** What each step asks you to do (the cooking screen draws a button and a little animation for it). */
export type StepKind = 'add' | 'chop' | 'crack' | 'mix' | 'knead' | 'roll' | 'pour' | 'blend' | 'heat' | 'bake' | 'chill' | 'top' | 'serve';
export interface Step { kind: StepKind; text: string; emoji: string }
export interface Recipe {
  id: string;
  name: string;
  emoji: string;
  /** 'all', or the business id it belongs to (pizzeria, bakery, icecream, cafe, salon) */
  shop: string;
  /** grocery id → how many it uses up */
  needs: Record<string, number>;
  steps: Step[];
  /** a line under the title */
  blurb: string;
}

const s = (kind: StepKind, text: string, emoji: string): Step => ({ kind, text, emoji });

export const RECIPES: Recipe[] = [
  // everyone
  {
    id: 'toast-jam', name: 'Toast and jam', emoji: '🍞', shop: 'all', blurb: 'The easiest breakfast in town.',
    needs: { 'white-loaf': 1, jam: 1, butter: 1 },
    steps: [s('add', 'Put two slices in the toaster', '🍞'), s('heat', 'Toast them golden', '🔥'), s('top', 'Spread butter and jam', '🧈'), s('serve', 'Onto a plate!', '🍽️')],
  },
  {
    id: 'fruit-salad', name: 'Rainbow fruit salad', emoji: '🥗', shop: 'all', blurb: 'Every colour of the fruit stand in one bowl.',
    needs: { apples: 1, bananas: 1, strawberries: 1, grapes: 1 },
    steps: [s('chop', 'Chop the apples', '🍎'), s('chop', 'Slice the bananas', '🍌'), s('chop', 'Halve the strawberries', '🍓'), s('add', 'Add the grapes', '🍇'), s('mix', 'Toss it all together', '🥄'), s('serve', 'Into a big bowl', '🥣')],
  },
  {
    id: 'pasta', name: 'Spaghetti with tomato sauce', emoji: '🍝', shop: 'all', blurb: 'A big warm bowl of pasta.',
    needs: { spaghetti: 1, 'pasta-sauce': 1, cheddar: 1 },
    steps: [s('pour', 'Fill a pan with water', '💧'), s('heat', 'Bring it to the boil', '🔥'), s('add', 'Add the spaghetti', '🍝'), s('heat', 'Cook for ten minutes', '⏲️'), s('pour', 'Pour over the sauce', '🥫'), s('top', 'Grate cheese on top', '🧀'), s('serve', 'Twirl it onto a plate', '🍽️')],
  },
  // Pizzeria Pool
  {
    id: 'pizza-bread', name: 'Cheesy garlic pizza bread', emoji: '🧄', shop: 'pizzeria', blurb: 'What pizza chefs make for themselves at home.',
    needs: { flour: 1, yeast: 1, garlic: 1, cheddar: 1, 'olive-oil': 1 },
    steps: [s('add', 'Flour and yeast in a bowl', '🌾'), s('pour', 'Add warm water and oil', '💧'), s('knead', 'Knead the dough', '👐'), s('roll', 'Roll it out flat', '🫓'), s('chop', 'Chop the garlic', '🧄'), s('top', 'Garlic and cheese on top', '🧀'), s('bake', 'Bake until bubbly', '♨️'), s('serve', 'Cut into strips', '🍽️')],
  },
  {
    id: 'calzone', name: 'Pepper and onion calzone', emoji: '🥟', shop: 'pizzeria', blurb: 'A pizza folded in half, like a big pocket.',
    needs: { flour: 1, yeast: 1, 'tomato-tin': 1, 'red-peppers': 1, onions: 1, cheddar: 1 },
    steps: [s('knead', 'Make and knead the dough', '👐'), s('roll', 'Roll a big circle', '🫓'), s('chop', 'Slice the peppers and onions', '🫑'), s('top', 'Sauce and filling on one half', '🥫'), s('roll', 'Fold it over and pinch shut', '🥟'), s('bake', 'Bake until golden', '♨️'), s('serve', 'Careful, it’s hot!', '🍽️')],
  },
  {
    id: 'bruschetta', name: 'Tomato bruschetta', emoji: '🍅', shop: 'pizzeria', blurb: 'Crunchy toast piled with tomatoes.',
    needs: { baguette: 1, 'tomato-tin': 1, garlic: 1, 'olive-oil': 1 },
    steps: [s('chop', 'Slice the baguette', '🥖'), s('heat', 'Toast the slices', '🔥'), s('chop', 'Rub with garlic', '🧄'), s('top', 'Spoon on the tomatoes', '🍅'), s('pour', 'A drizzle of olive oil', '🫒'), s('serve', 'Onto a board', '🍽️')],
  },
  // Bakery Bay
  {
    id: 'banana-bread', name: 'Banana bread', emoji: '🍌', shop: 'bakery', blurb: 'The best thing to do with spotty bananas.',
    needs: { bananas: 1, flour: 1, eggs: 1, butter: 1, sugar: 1 },
    steps: [s('chop', 'Mash the bananas', '🍌'), s('crack', 'Crack in the eggs', '🥚'), s('add', 'Butter and sugar', '🧈'), s('add', 'Fold in the flour', '🌾'), s('mix', 'Mix it smooth', '🥄'), s('pour', 'Into the loaf tin', '🍞'), s('bake', 'Bake for an hour', '♨️'), s('serve', 'Slice it warm', '🍽️')],
  },
  {
    id: 'scones-home', name: 'Jam scones', emoji: '🫖', shop: 'bakery', blurb: 'Light and crumbly, with jam and cream.',
    needs: { flour: 1, butter: 1, milk: 1, jam: 1, cream: 1 },
    steps: [s('add', 'Rub butter into the flour', '🧈'), s('pour', 'Add the milk', '🥛'), s('knead', 'Bring the dough together', '👐'), s('roll', 'Cut out circles', '⭕'), s('bake', 'Bake them tall', '♨️'), s('top', 'Jam, then cream', '🍓'), s('serve', 'Pour the tea!', '🫖')],
  },
  {
    id: 'choc-cookies', name: 'Chocolate chip cookies', emoji: '🍪', shop: 'bakery', blurb: 'Chewy in the middle, crispy at the edge.',
    needs: { flour: 1, butter: 1, sugar: 1, eggs: 1, 'choc-chips': 1 },
    steps: [s('mix', 'Beat butter and sugar', '🥄'), s('crack', 'Add an egg', '🥚'), s('add', 'Stir in the flour', '🌾'), s('add', 'Lots of chocolate chips', '🍫'), s('roll', 'Roll into balls', '⚪'), s('bake', 'Bake for twelve minutes', '♨️'), s('serve', 'Cool on a rack', '🍪')],
  },
  // Sundae Shore
  {
    id: 'banana-split', name: 'Banana split', emoji: '🍨', shop: 'icecream', blurb: 'A whole banana, three scoops and a cherry.',
    needs: { bananas: 1, 'ice-cream': 1, 'choc-ice-cream': 1, cherries: 1, sprinkles: 1 },
    steps: [s('chop', 'Split the banana long ways', '🍌'), s('add', 'A scoop of vanilla', '🍦'), s('add', 'A scoop of chocolate', '🍫'), s('top', 'Sprinkles everywhere', '✨'), s('top', 'A cherry on top', '🍒'), s('serve', 'Quick, before it melts!', '🍨')],
  },
  {
    id: 'berry-lollies', name: 'Berry yogurt lollies', emoji: '🍡', shop: 'icecream', blurb: 'Home-made ice lollies for a hot day.',
    needs: { 'frozen-berries': 1, 'greek-yogurt': 1, honey: 1 },
    steps: [s('blend', 'Whizz the berries', '🫐'), s('mix', 'Swirl into the yogurt with honey', '🍯'), s('pour', 'Pour into lolly moulds', '🍡'), s('chill', 'Freeze them hard', '❄️'), s('serve', 'Pop them out', '🍡')],
  },
  {
    id: 'milkshake', name: 'Strawberry milkshake', emoji: '🥤', shop: 'icecream', blurb: 'Thick, pink and very cold.',
    needs: { strawberries: 1, milk: 1, 'ice-cream': 1 },
    steps: [s('chop', 'Hull the strawberries', '🍓'), s('add', 'Into the blender with ice cream', '🍦'), s('pour', 'Pour in the milk', '🥛'), s('blend', 'Blend until thick', '🌀'), s('serve', 'A tall glass and a straw', '🥤')],
  },
  // Latte Lagoon
  {
    id: 'pancakes', name: 'Fluffy pancakes', emoji: '🥞', shop: 'cafe', blurb: 'A tall stack with maple syrup.',
    needs: { 'pancake-mix': 1, eggs: 1, milk: 1, maple: 1, blueberries: 1 },
    steps: [s('crack', 'Crack the eggs into the mix', '🥚'), s('pour', 'Whisk in the milk', '🥛'), s('mix', 'Beat out the lumps', '🥄'), s('heat', 'Fry them one by one', '🍳'), s('top', 'Blueberries and syrup', '🫐'), s('serve', 'Stack them high', '🥞')],
  },
  {
    id: 'hot-choc', name: 'Hot chocolate with marshmallows', emoji: '☕', shop: 'cafe', blurb: 'For a cold evening.',
    needs: { 'hot-choc': 1, milk: 1, marshmallows: 1 },
    steps: [s('pour', 'Warm the milk in a pan', '🥛'), s('heat', 'Don’t let it boil over!', '🔥'), s('add', 'Stir in the chocolate', '🍫'), s('top', 'Marshmallows on top', '☁️'), s('serve', 'Into your biggest mug', '☕')],
  },
  {
    id: 'avo-toast', name: 'Avocado toast', emoji: '🥑', shop: 'cafe', blurb: 'The café favourite, at home.',
    needs: { 'brown-loaf': 1, avocados: 1, limes: 1, eggs: 1 },
    steps: [s('heat', 'Toast the bread', '🍞'), s('chop', 'Mash the avocado with lime', '🥑'), s('heat', 'Fry an egg', '🍳'), s('top', 'Pile it all up', '🍽️'), s('serve', 'Breakfast is served', '☀️')],
  },
  // Snip Lagoon
  {
    id: 'cucumber-water', name: 'Spa cucumber water', emoji: '🥒', shop: 'salon', blurb: 'What the salon gives its customers, made at home.',
    needs: { cucumber: 1, limes: 1, water: 1, 'herb-pot': 1 },
    steps: [s('chop', 'Slice the cucumber thin', '🥒'), s('chop', 'Slice the lime', '🍋'), s('add', 'A few mint leaves', '🌿'), s('pour', 'Fill the jug with water', '💧'), s('chill', 'Chill in the fridge', '❄️'), s('serve', 'So refreshing', '🥂')],
  },
  {
    id: 'smoothie-bowl', name: 'Mango smoothie bowl', emoji: '🥭', shop: 'salon', blurb: 'Bright, cold and full of fruit.',
    needs: { mangoes: 1, bananas: 1, 'greek-yogurt': 1, blueberries: 1 },
    steps: [s('chop', 'Chop the mango', '🥭'), s('blend', 'Blend with banana and yogurt', '🌀'), s('pour', 'Into a bowl', '🥣'), s('top', 'Blueberries in a line', '🫐'), s('serve', 'Eat it with a spoon', '🥄')],
  },
];
export const RECIPE_BY: Record<string, Recipe> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

/** The recipes in your book: everyday ones, then your shop's. */
export function recipesFor(shop: string): Recipe[] {
  return [...RECIPES.filter((r) => r.shop === shop), ...RECIPES.filter((r) => r.shop === 'all')];
}

/** What's missing from your pantry for a recipe (grocery id → how many more), empty if you can cook it. */
export function missingFor(r: Recipe, pantry: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(r.needs)) if ((pantry[id] ?? 0) < n) out[id] = n - (pantry[id] ?? 0);
  return out;
}

/** The pantry after cooking (null if something's missing). */
export function cookFrom(r: Recipe, pantry: Record<string, number>): Record<string, number> | null {
  if (Object.keys(missingFor(r, pantry)).length) return null;
  const out = { ...pantry };
  for (const [id, n] of Object.entries(r.needs)) { out[id] -= n; if (out[id] <= 0) delete out[id]; }
  return out;
}

/** Chef points for cooking it: more the first time. */
export const COOK_FIRST = 10, COOK_AGAIN = 2;

export const groceryName = (id: string) => GROCERY_BY[id]?.name ?? id;
