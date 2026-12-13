// Bakery Bay: what you bake, how you make it, and what you can buy for the bakery.
// Pure data, no React.

export type ProductId = 'loaf' | 'croissant' | 'cookie' | 'cake' | 'cupcake' | 'doughnut' | 'eclair';
/** The stations in the kitchen, in the order a batch can visit them. */
export type StationId = 'mix' | 'shape' | 'proof' | 'oven' | 'decorate' | 'glaze' | 'fill';
/** How the dough is shaped at the shaping bench. */
export type ShapeKind = 'plait' | 'twist' | 'cut' | 'ring' | 'pipe' | 'tin' | 'eclair';
export type IngId = 'flour' | 'sugar' | 'milk' | 'eggs' | 'butter' | 'yeast';
export type TempId = 'warm' | 'mid' | 'hot';
export type Flavour = 'vanilla' | 'chocolate' | 'strawberry' | 'lemon';
export type FrostId = 'white' | 'pink' | 'choc' | 'mint' | 'blue';
export type ToppingId = 'sprinkles' | 'berries' | 'cherries' | 'stars';
export type GlazeId = 'choc' | 'pink' | 'lemon';

export interface Ingredient {
  id: IngId; name: string; emoji: string;
  /** 'pour': hold to pour, measured on the scale; 'count': tap to add one at a time */
  how: 'pour' | 'count';
  unit: string;
  /** pour speed per second at full flow (pour), or the most you can add (count) */
  rate: number;
  color: string;
}

export const INGREDIENTS: Record<IngId, Ingredient> = {
  flour: { id: 'flour', name: 'Flour', emoji: '🌾', how: 'pour', unit: 'g', rate: 260, color: '#F4ECDD' },
  sugar: { id: 'sugar', name: 'Sugar', emoji: '🍬', how: 'pour', unit: 'g', rate: 150, color: '#FFFFFF' },
  milk: { id: 'milk', name: 'Milk', emoji: '🥛', how: 'pour', unit: 'ml', rate: 200, color: '#FAFAF5' },
  eggs: { id: 'eggs', name: 'Eggs', emoji: '🥚', how: 'count', unit: '', rate: 6, color: '#FFD45C' },
  butter: { id: 'butter', name: 'Butter', emoji: '🧈', how: 'count', unit: 'cubes', rate: 6, color: '#FFE38A' },
  yeast: { id: 'yeast', name: 'Yeast', emoji: '🫙', how: 'count', unit: 'spoons', rate: 4, color: '#C9A46A' },
};

export interface Product {
  id: ProductId;
  name: string;
  plural: string;
  /** price of one at the counter */
  price: number;
  /** how many one batch makes */
  yield: number;
  steps: StationId[];
  shape: ShapeKind;
  /** the oven temperature it bakes best at */
  temp: TempId;
  /** seconds in the oven at the right temperature until golden */
  bake: number;
  /** seconds in the proving cupboard until it has doubled */
  proof?: number;
  recipe: Partial<Record<IngId, number>>;
  /** knead (bread doughs, long) or mix (batters, short): the smooth zone on the gauge, 0–100 */
  knead: { verb: 'Knead' | 'Mix' | 'Whisk'; zone: [number, number] };
  /** the day Rosa teaches it */
  unlock: number;
  /** when people want it most */
  time: 'morning' | 'afternoon' | 'any';
  /** raw dough, golden and decoration colours for the drawings */
  dough: string;
  baked: string;
  blurb: string;
}

const P = (x: Product) => x;

export const PRODUCTS: Record<ProductId, Product> = {
  loaf: P({
    id: 'loaf', name: 'Seaside loaf', plural: 'seaside loaves', price: 3.5, yield: 3, steps: ['mix', 'shape', 'proof', 'oven'], shape: 'plait', temp: 'hot', bake: 18, proof: 15,
    recipe: { flour: 500, milk: 300, yeast: 2, butter: 1 }, knead: { verb: 'Knead', zone: [62, 82] }, unlock: 1, time: 'morning',
    dough: '#F2E3C4', baked: '#C98A3E', blurb: 'A plaited white loaf. Fishermen buy them before the boats go out.',
  }),
  croissant: P({
    id: 'croissant', name: 'Croissant', plural: 'croissants', price: 2.2, yield: 6, steps: ['mix', 'shape', 'proof', 'oven'], shape: 'twist', temp: 'hot', bake: 15, proof: 13,
    recipe: { flour: 300, butter: 4, milk: 150, sugar: 50, yeast: 1 }, knead: { verb: 'Knead', zone: [55, 75] }, unlock: 1, time: 'morning',
    dough: '#F6E6C8', baked: '#D9963F', blurb: 'Buttery, flaky and rolled up from a triangle.',
  }),
  cookie: P({
    id: 'cookie', name: 'Sugar cookie', plural: 'sugar cookies', price: 1.2, yield: 8, steps: ['mix', 'shape', 'oven'], shape: 'cut', temp: 'mid', bake: 12,
    recipe: { flour: 200, butter: 2, sugar: 100, eggs: 1 }, knead: { verb: 'Mix', zone: [40, 62] }, unlock: 1, time: 'any',
    dough: '#F5E1BC', baked: '#E0A955', blurb: 'Rolled flat and cut out with cutters.',
  }),
  cake: P({
    id: 'cake', name: 'Party cake', plural: 'party cakes', price: 14, yield: 1, steps: ['mix', 'shape', 'oven', 'decorate'], shape: 'tin', temp: 'mid', bake: 20,
    recipe: { flour: 250, sugar: 200, eggs: 3, butter: 2, milk: 100 }, knead: { verb: 'Whisk', zone: [38, 58] }, unlock: 1, time: 'afternoon',
    dough: '#F7E7B5', baked: '#E2B45E', blurb: 'Sponge layers, frosting, piping and toppings. Birthday cakes start here.',
  }),
  cupcake: P({
    id: 'cupcake', name: 'Cupcake', plural: 'cupcakes', price: 2, yield: 6, steps: ['mix', 'shape', 'oven', 'decorate'], shape: 'pipe', temp: 'mid', bake: 13,
    recipe: { flour: 150, sugar: 120, eggs: 2, butter: 2, milk: 80 }, knead: { verb: 'Whisk', zone: [38, 58] }, unlock: 2, time: 'afternoon',
    dough: '#F7E7B5', baked: '#E2B45E', blurb: 'Batter piped into paper cases, then a tall swirl on top.',
  }),
  doughnut: P({
    id: 'doughnut', name: 'Doughnut', plural: 'doughnuts', price: 1.8, yield: 6, steps: ['mix', 'shape', 'proof', 'oven', 'glaze'], shape: 'ring', temp: 'mid', bake: 12, proof: 12,
    recipe: { flour: 300, sugar: 60, milk: 150, eggs: 1, yeast: 1 }, knead: { verb: 'Knead', zone: [50, 70] }, unlock: 3, time: 'any',
    dough: '#F4E0BC', baked: '#D99B4E', blurb: 'Baked rings, dipped in glaze. Sprinkles are not optional.',
  }),
  eclair: P({
    id: 'eclair', name: 'Éclair', plural: 'éclairs', price: 2.8, yield: 4, steps: ['mix', 'shape', 'oven', 'fill', 'glaze'], shape: 'eclair', temp: 'hot', bake: 16,
    recipe: { flour: 120, butter: 2, eggs: 3, milk: 120 }, knead: { verb: 'Mix', zone: [45, 65] }, unlock: 4, time: 'afternoon',
    dough: '#F6E4C0', baked: '#C98A3E', blurb: 'Piped choux fingers, filled with cream and dipped in chocolate.',
  }),
};

export const PRODUCT_IDS = Object.keys(PRODUCTS) as ProductId[];
export const productsOn = (day: number, all = false): ProductId[] => PRODUCT_IDS.filter((id) => all || PRODUCTS[id].unlock <= day);
export const newOn = (day: number): ProductId[] => PRODUCT_IDS.filter((id) => PRODUCTS[id].unlock === day);
/** Every station a set of recipes uses. */
export const stationsFor = (ids: readonly ProductId[]): StationId[] => [...new Set(ids.flatMap((id) => PRODUCTS[id].steps))];

export const STATION_NAMES: Record<StationId, { name: string; emoji: string; verb: string }> = {
  mix: { name: 'Mixing bowl', emoji: '🥣', verb: 'Mix' },
  shape: { name: 'Shaping bench', emoji: '🪵', verb: 'Shape' },
  proof: { name: 'Proving cupboard', emoji: '🫧', verb: 'Prove' },
  oven: { name: 'Oven', emoji: '🔥', verb: 'Bake' },
  decorate: { name: 'Turntable', emoji: '🎂', verb: 'Decorate' },
  glaze: { name: 'Glaze pots', emoji: '🍯', verb: 'Glaze' },
  fill: { name: 'Piping bag', emoji: '🧁', verb: 'Fill' },
};

export const TEMPS: Record<TempId, { label: string; c: number; speed: number }> = {
  warm: { label: 'Warm', c: 160, speed: 0.75 },
  mid: { label: 'Medium', c: 180, speed: 1 },
  hot: { label: 'Hot', c: 220, speed: 1.3 },
};

export const FLAVOURS: Record<Flavour, { name: string; sponge: string }> = {
  vanilla: { name: 'Vanilla', sponge: '#F6DFA0' },
  chocolate: { name: 'Chocolate', sponge: '#7A4A2A' },
  strawberry: { name: 'Strawberry', sponge: '#F4A7B9' },
  lemon: { name: 'Lemon', sponge: '#F6E27A' },
};
export const FROSTINGS: Record<FrostId, { name: string; color: string }> = {
  white: { name: 'White', color: '#FFFDF6' },
  pink: { name: 'Pink', color: '#FF9EC4' },
  choc: { name: 'Chocolate', color: '#6A3F22' },
  mint: { name: 'Mint', color: '#9FE0C3' },
  blue: { name: 'Sky blue', color: '#9CC8F2' },
};
export const TOPPINGS: Record<ToppingId, { name: string; emoji: string; color: string; needs?: string }> = {
  sprinkles: { name: 'Sprinkles', emoji: '✨', color: '#FF6FA8' },
  berries: { name: 'Strawberries', emoji: '🍓', color: '#E8414E' },
  cherries: { name: 'Cherries', emoji: '🍒', color: '#D7263D' },
  stars: { name: 'Sugar stars', emoji: '⭐', color: '#FFD24A', needs: 'sprinkles' },
};
export const GLAZES: Record<GlazeId, { name: string; color: string }> = {
  choc: { name: 'Chocolate', color: '#5A341C' },
  pink: { name: 'Strawberry', color: '#FF8DB8' },
  lemon: { name: 'Lemon', color: '#FFE36E' },
};

/* ---------- upgrades, bought with money from your wallet ---------- */

export interface Upgrade { id: string; name: string; emoji: string; price: number; desc: string; from: number }
export const UPGRADES: Upgrade[] = [
  { id: 'mixer', name: 'Stand mixer', emoji: '🌀', price: 16, desc: 'A wider smooth zone when you knead and whisk.', from: 1 },
  { id: 'chime', name: 'Seashell door chime', emoji: '🐚', price: 12, desc: 'Customers are in a better mood: they wait 15% longer.', from: 1 },
  { id: 'cutters', name: 'Seaside cutters', emoji: '🐟', price: 14, desc: 'Fish, star and shell cookie cutters. Cookies sell for 40¢ more.', from: 2 },
  { id: 'dome', name: 'Glass dome case', emoji: '🔔', price: 18, desc: 'Things stay “fresh from the oven” for longer.', from: 2 },
  { id: 'sprinkles', name: 'Sugar-star sprinkles', emoji: '⭐', price: 10, desc: 'A new topping: sugar stars. Decorated things tip more.', from: 2 },
  { id: 'oven4', name: 'Fourth oven shelf', emoji: '🔥', price: 30, desc: 'Bake four trays at once.', from: 3 },
];
export const UPGRADE_BY: Record<string, Upgrade> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

export const ovenSlots = (upgrades: readonly string[]) => (upgrades.includes('oven4') ? 4 : 3);
export const PROOF_SLOTS = 2;
/** The longest a batch can wait on the bench. */
export const BENCH_MAX = 6;
