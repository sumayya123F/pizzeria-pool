import { DRINKS } from '../data/drinks';

// The market: spend what you earned in the shop on upgrades, decorations and your car.

export type MarketCat = 'Kitchen upgrades' | 'Decorations' | 'Your car' | 'Sweets & snacks' | 'Toys & gifts' | 'Flowers' | 'Kitchen supplies';

/** Things the kitchen uses up while serving: potatoes for wedges, mozzarella for sticks, soda for cans, brownies for gift bags. */
export type SupplyId = 'potatoes' | 'mozzarella' | 'soda' | 'brownies';

export interface MarketItem {
  id: string;
  name: string;
  desc: string;
  price: number;
  cat: MarketCat;
  /** sweets: how many candies you get (you can buy these again and again) */
  candies?: number;
  /** supplies: how many portions you get (you can buy these again and again) */
  supply?: { id: SupplyId; qty: number };
  /** shop level needed before it shows up for sale */
  level?: number;
}

export const MARKET: MarketItem[] = [
  { id: 'brick-oven', name: 'Brick oven', desc: 'Pizzas smell amazing. Every customer waits 15% longer.', price: 60, cat: 'Kitchen upgrades' },
  { id: 'bench', name: 'Comfy bench', desc: 'Counter customers can sit down: +10 seconds of patience.', price: 35, cat: 'Kitchen upgrades' },
  { id: 'tip-jar', name: 'Tip jar', desc: 'A jar on the counter. Tips are 50% bigger.', price: 40, cat: 'Kitchen upgrades' },
  { id: 'scooter', name: 'Speedy scooter', desc: 'Hot deliveries: every delivery order pays $2 extra.', price: 80, cat: 'Kitchen upgrades' },
  { id: 'pizza-peel', name: 'Pizza peel', desc: 'A long wooden paddle: the golden window in the oven is wider.', price: 45, cat: 'Kitchen upgrades', level: 2 },
  { id: 'pizza-wheel', name: 'Pizza wheel', desc: 'A sharp rolling cutter: your slices come out more even.', price: 35, cat: 'Kitchen upgrades', level: 3 },
  { id: 'plants', name: 'Basil plants', desc: 'Two pots of fresh basil by the counter.', price: 15, cat: 'Decorations' },
  { id: 'lights', name: 'Fairy lights', desc: 'Warm little lights along the awning.', price: 25, cat: 'Decorations' },
  { id: 'green-awning', name: 'Green awning', desc: 'Swap the red stripes for basil green.', price: 20, cat: 'Decorations' },
  { id: 'neon', name: 'Neon pizza sign', desc: 'A glowing slice in the window.', price: 50, cat: 'Decorations' },
  { id: 'disco-ball', name: 'Disco ball', desc: 'Sparkles over the counter. Customers dance while they wait.', price: 40, cat: 'Decorations', level: 5 },
  { id: 'car-yellow', name: 'Sunny yellow paint', desc: 'Repaint your car a cheerful yellow.', price: 25, cat: 'Your car' },
  { id: 'car-roof', name: 'Pizza roof sign', desc: 'A big pizza on your car roof, so everyone knows.', price: 30, cat: 'Your car' },
  { id: 'sports-car', name: 'Sports engine', desc: 'Your delivery car goes much faster.', price: 90, cat: 'Your car', level: 4 },
  { id: 'lollipop', name: 'Lollipop', desc: '1 candy to give a waiting customer.', price: 1, cat: 'Sweets & snacks', candies: 1 },
  { id: 'gummies', name: 'Gummy bears', desc: 'A bag of 5 candies for customers.', price: 4, cat: 'Sweets & snacks', candies: 5 },
  { id: 'chocolate', name: 'Chocolate bars', desc: '3 bars to keep customers sweet.', price: 3, cat: 'Sweets & snacks', candies: 3 },
  { id: 'cotton-candy', name: 'Cotton candy', desc: '2 fluffy clouds of sugar.', price: 3, cat: 'Sweets & snacks', candies: 2 },
  { id: 'candy-jar', name: 'Giant candy jar', desc: 'A big jar of 12 candies.', price: 9, cat: 'Sweets & snacks', candies: 12 },
  { id: 'potato-sack', name: 'Potato sack', desc: 'Potatoes for 5 orders of wedges.', price: 4, cat: 'Kitchen supplies', supply: { id: 'potatoes', qty: 5 } },
  { id: 'mozz-block', name: 'Mozzarella block', desc: 'Mozzarella for 5 orders of mozzarella sticks.', price: 5, cat: 'Kitchen supplies', supply: { id: 'mozzarella', qty: 5 } },
  { id: 'soda-crate', name: 'Soda crate', desc: '6 cans of soda for your drinks fridge.', price: 5, cat: 'Kitchen supplies', supply: { id: 'soda', qty: 6 } },
  { id: 'brownie-box', name: 'Brownie box', desc: '6 mini brownies for welcome gift bags.', price: 4, cat: 'Kitchen supplies', supply: { id: 'brownies', qty: 6 } },
  { id: 'teddy', name: 'Teddy bear', desc: 'Sits on your counter and waves at customers.', price: 12, cat: 'Toys & gifts' },
  { id: 'plushie', name: 'Pizza plushie', desc: 'A soft, smiling slice for the counter.', price: 15, cat: 'Toys & gifts' },
  { id: 'toy-car', name: 'Toy delivery car', desc: 'A tiny copy of your car.', price: 9, cat: 'Toys & gifts' },
  { id: 'balloons', name: 'Balloons', desc: 'A bunch of balloons for the counter.', price: 6, cat: 'Toys & gifts' },
  { id: 'sunflowers', name: 'Sunflowers', desc: 'A sunny vase for the counter.', price: 7, cat: 'Flowers' },
  { id: 'roses', name: 'Red roses', desc: 'A little vase of roses.', price: 10, cat: 'Flowers' },
];

export const MARKET_BY: Record<string, MarketItem> = Object.fromEntries(MARKET.map((m) => [m.id, m]));
export const MARKET_CATS: MarketCat[] = ['Kitchen upgrades', 'Decorations', 'Your car', 'Sweets & snacks', 'Toys & gifts', 'Flowers', 'Kitchen supplies'];
/** Items that sit on the shop counter once you own them. */
export const COUNTER_THINGS = ['teddy', 'plushie', 'toy-car', 'balloons', 'sunflowers', 'roses'];

/** The market's aisles, in the order you walk them. */
export const AISLES: { id: string; sign: string; color: string; cats: (MarketCat | 'Toppings')[] }[] = [
  { id: 'fresh', sign: 'Fresh toppings', color: '#2F8F46', cats: ['Toppings'] },
  { id: 'pantry', sign: 'Pantry & drinks', color: '#B5552E', cats: ['Kitchen supplies'] },
  { id: 'sweets', sign: 'Sweets & snacks', color: '#E0508A', cats: ['Sweets & snacks'] },
  { id: 'toys', sign: 'Toys, gifts & flowers', color: '#3B6FB6', cats: ['Toys & gifts', 'Flowers'] },
  { id: 'home', sign: 'Home & kitchen', color: '#C98A00', cats: ['Kitchen upgrades', 'Decorations'] },
  { id: 'garage', sign: 'Garage', color: '#5A5A64', cats: ['Your car'] },
];

/** Candy you give a customer: extra seconds of patience and a bigger tip. */
export const CANDY_PATIENCE = 15;
export const CANDY_TIP = 1;
/** Extra tip from a first-time customer who got the mini gift bag. */
export const GIFT_TIP = 2;

/* ---------- ingredients and the trolley ---------- */

/** Portions of each topping a new shop starts with, and how many come in a market pack. */
export const START_STOCK = 4;
export const PACK_SIZE = 5;

/** Portions of each supply a new shop starts with. */
export const START_SUPPLY = 4;
export const SUPPLY_IDS: SupplyId[] = ['potatoes', 'mozzarella', 'soda', 'brownies'];
/** Which supply an order line uses up (wedges, sticks and soda cans), and how many it takes. */
export function sideSupply(sideId: string): SupplyId | null {
  return sideId === 'wedges' ? 'potatoes' : sideId === 'mozz-sticks' ? 'mozzarella' : null;
}
const SODA_IDS = DRINKS.filter((d) => d.kind === 'can').map((d) => d.id);
/** How much of each supply a pizza order's sides and drinks use. */
export function supplyUse(sides: Record<string, number>, drinks: Record<string, number>): Record<SupplyId, number> {
  const use: Record<SupplyId, number> = { potatoes: 0, mozzarella: 0, soda: 0, brownies: 0 };
  for (const [id, n] of Object.entries(sides)) { const k = sideSupply(id); if (k) use[k] += n; }
  for (const [id, n] of Object.entries(drinks)) if (SODA_IDS.includes(id)) use.soda += n;
  return use;
}

/** A pack of 5 portions costs a bit over twice one portion's menu price. */
export const packPrice = (ingPrice: number) => Math.round(ingPrice * 2.4 * 100) / 100;

/** Trolley keys: `ing:<ingredient id>` for a pack of toppings, `item:<market id>` for an upgrade or decoration. */
export type Cart = Record<string, number>;

export function cartTotal(cart: Cart, priceOf: (key: string) => number): number {
  return Math.round(Object.entries(cart).reduce((s, [k, n]) => s + priceOf(k) * n, 0) * 100) / 100;
}

/** How the upgrades you own change the game. */
export function perks(owned: readonly string[]) {
  const has = (id: string) => owned.includes(id);
  return {
    patienceMult: has('brick-oven') ? 1.15 : 1,
    counterBonus: has('bench') ? 10 : 0,
    tipMult: has('tip-jar') ? 1.5 : 1,
    deliveryBonus: has('scooter') ? 2 : 0,
    fastCar: has('sports-car'),
  };
}
