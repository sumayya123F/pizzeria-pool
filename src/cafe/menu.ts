// Latte Lagoon, the seaside café: the menu, levels and what each unlocks, regulars and their stories, events,
// seasons, daily specials and how customers order. Pure logic only (no React).
import type { Look } from '../game/shop';
import type { Rnd } from '../lib/svg';

export type DrinkId = 'espresso' | 'latte' | 'cappuccino' | 'hotchoc' | 'iced' | 'tea' | 'smoothie';
export type Size = 'S' | 'M' | 'L';
export type Milk = 'whole' | 'oat' | 'none';
export type SyrupId = 'vanilla' | 'caramel' | 'hazelnut' | 'peppermint' | 'honey' | 'coconut' | 'pumpkin';
export type Topping = 'cocoa' | 'cinnamon' | 'cream' | 'marshmallows' | 'drizzle';
export type ArtId = 'heart' | 'leaf' | 'tulip';
export type TeaId = 'breakfast' | 'mint' | 'chamomile';
export type Fruit = 'strawberry' | 'banana' | 'mango' | 'blueberry';
export type FoodId = 'toastie' | 'croissant' | 'muffin' | 'cookie' | 'swirl';
export type Filling = 'cheese' | 'ham' | 'tomato';
export type StepId = 'cup' | 'grind' | 'shot' | 'milk' | 'art' | 'tea' | 'blend' | 'extras' | 'finish' | 'food';
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';

export interface Drink {
  name: string; emoji: string; price: number; level: number; steps: StepId[];
  /** how milk goes in: steamed, poured cold over ice, or a splash */
  milk: 'steam' | 'cold' | 'splash' | null;
  /** milk temperature (°C) and foam (0..1) it wants */
  temp?: [number, number]; foam?: [number, number];
  colour: string;
}
const ESP: StepId[] = ['cup', 'grind', 'shot'];
export const DRINKS: Record<DrinkId, Drink> = {
  espresso: { name: 'Espresso', emoji: '☕', price: 2.5, level: 1, steps: [...ESP, 'extras', 'finish'], milk: null, colour: '#4A2A17' },
  latte: { name: 'Latte', emoji: '🥛', price: 3.5, level: 1, steps: [...ESP, 'milk', 'art', 'extras', 'finish'], milk: 'steam', temp: [55, 65], foam: [0.12, 0.42], colour: '#C79A6B' },
  tea: { name: 'Tea', emoji: '🫖', price: 2, level: 1, steps: ['cup', 'tea', 'milk', 'extras', 'finish'], milk: 'splash', colour: '#B5652B' },
  cappuccino: { name: 'Cappuccino', emoji: '☁️', price: 3.5, level: 2, steps: [...ESP, 'milk', 'art', 'extras', 'finish'], milk: 'steam', temp: [55, 65], foam: [0.55, 0.88], colour: '#B98A5C' },
  hotchoc: { name: 'Hot chocolate', emoji: '🍫', price: 3, level: 2, steps: ['cup', 'milk', 'extras', 'finish'], milk: 'steam', temp: [48, 60], colour: '#7A4428' },
  iced: { name: 'Iced coffee', emoji: '🧊', price: 3.5, level: 3, steps: [...ESP, 'milk', 'extras', 'finish'], milk: 'cold', colour: '#9C6B45' },
  smoothie: { name: 'Smoothie', emoji: '🥤', price: 4, level: 4, steps: ['cup', 'blend', 'finish'], milk: null, colour: '#F08AA8' },
};
export const DRINK_IDS = Object.keys(DRINKS) as DrinkId[];

export const SIZES: Record<Size, { name: string; add: number }> = { S: { name: 'small', add: 0 }, M: { name: 'medium', add: 0.5 }, L: { name: 'large', add: 1 } };
export const MILKS: Record<Milk, { name: string; emoji: string }> = { whole: { name: 'whole milk', emoji: '🥛' }, oat: { name: 'oat milk', emoji: '🌾' }, none: { name: 'no milk', emoji: '🚫' } };
export const SYRUPS: Record<SyrupId, { name: string; colour: string; season?: Season; upgrade?: string }> = {
  vanilla: { name: 'vanilla', colour: '#F3E3A8' }, caramel: { name: 'caramel', colour: '#D08A3A' },
  hazelnut: { name: 'hazelnut', colour: '#A0703F', upgrade: 'syrups' },
  peppermint: { name: 'peppermint', colour: '#9BE3C9', season: 'winter' }, honey: { name: 'honey', colour: '#F2B33D', season: 'spring' },
  coconut: { name: 'coconut', colour: '#FFF7EA', season: 'summer' }, pumpkin: { name: 'pumpkin spice', colour: '#E07A2E', season: 'autumn' },
};
export const TOPPINGS: Record<Topping, { name: string; emoji: string; level: number }> = {
  cocoa: { name: 'cocoa dust', emoji: '🟤', level: 2 }, cinnamon: { name: 'cinnamon', emoji: '🪵', level: 2 }, cream: { name: 'whipped cream', emoji: '🍦', level: 2 },
  marshmallows: { name: 'marshmallows', emoji: '☁️', level: 2 }, drizzle: { name: 'caramel drizzle', emoji: '🍯', level: 4 },
};
export const ARTS: Record<ArtId, { name: string; emoji: string; level: number }> = {
  heart: { name: 'a heart', emoji: '❤️', level: 2 }, leaf: { name: 'a leaf', emoji: '🌿', level: 3 }, tulip: { name: 'a tulip', emoji: '🌷', level: 4 },
};
export const TEAS: Record<TeaId, { name: string; steep: [number, number]; level: number; colour: string }> = {
  breakfast: { name: 'breakfast tea', steep: [3, 4], level: 1, colour: '#9A4F1E' }, mint: { name: 'mint tea', steep: [3, 5], level: 1, colour: '#9DBF5A' },
  chamomile: { name: 'chamomile tea', steep: [4, 6], level: 3, colour: '#E3B94B' },
};
export const FRUITS: Record<Fruit, { name: string; emoji: string; colour: string }> = {
  strawberry: { name: 'strawberry', emoji: '🍓', colour: '#F0597A' }, banana: { name: 'banana', emoji: '🍌', colour: '#F6DB6B' },
  mango: { name: 'mango', emoji: '🥭', colour: '#F6A53A' }, blueberry: { name: 'blueberry', emoji: '🫐', colour: '#5B5FC7' },
};
export const FOODS: Record<FoodId, { name: string; emoji: string; price: number; supply: 'bread' | 'pastries' }> = {
  toastie: { name: 'toastie', emoji: '🥪', price: 4, supply: 'bread' }, croissant: { name: 'croissant', emoji: '🥐', price: 2.5, supply: 'pastries' },
  muffin: { name: 'blueberry muffin', emoji: '🧁', price: 2.5, supply: 'pastries' }, cookie: { name: 'choc chip cookie', emoji: '🍪', price: 1.5, supply: 'pastries' },
  swirl: { name: 'cinnamon swirl', emoji: '🌀', price: 2.8, supply: 'pastries' },
};
export const FILLINGS: Record<Filling, string> = { cheese: 'cheese', ham: 'ham and cheese', tomato: 'tomato and cheese' };
export const PASTRIES: FoodId[] = ['croissant', 'muffin', 'cookie', 'swirl'];

/* ---------- levels ---------- */

export interface Level { n: number; name: string; at: number; unlock: string }
export const LEVELS: Level[] = [
  { n: 1, name: 'Beach kiosk', at: 0, unlock: 'Espresso, lattes and tea. Three seats in the queue.' },
  { n: 2, name: 'Harbour hut', at: 15, unlock: 'Cappuccinos, hot chocolate, heart latte art and toppings. Regulars start coming by.' },
  { n: 3, name: 'Boardwalk café', at: 45, unlock: 'Iced coffee, syrups, leaf art, chamomile and names on cups. A fourth seat in the queue.' },
  { n: 4, name: 'Lagoon favourite', at: 90, unlock: 'Smoothies, toasties, tulip art and caramel drizzle.' },
  { n: 5, name: 'Sea-view café', at: 150, unlock: 'The food critic visits! Bigger families, and tips 10% bigger. A fifth seat.' },
  { n: 6, name: 'Coffee lighthouse', at: 230, unlock: 'Fussier customers with less patience, and tips 20% bigger.' },
  { n: 7, name: 'Legend of the Lagoon', at: 330, unlock: 'The golden cup! You made it, barista.' },
];
export function levelOf(xp: number): Level {
  let l = LEVELS[0];
  for (const x of LEVELS) if (xp >= x.at) l = x;
  return l;
}
export const nextLevel = (xp: number): Level | null => LEVELS.find((l) => l.at > xp) ?? null;
/** How far you are to the next level, 0..1 (1 at the top). */
export function levelProgress(xp: number): number {
  const l = levelOf(xp), n = nextLevel(xp);
  return n ? (xp - l.at) / (n.at - l.at) : 1;
}
export const levelPerks = (n: number) => ({
  queue: 3 + (n >= 3 ? 1 : 0) + (n >= 5 ? 1 : 0),
  customers: 4 + Math.min(4, Math.floor(n / 2) + (n >= 4 ? 1 : 0)),
  regulars: n >= 2,
  critic: n >= 5,
  names: n >= 3,
  tipMult: 1 + (n >= 5 ? 0.1 : 0) + (n >= 6 ? 0.1 : 0),
  patience: n >= 6 ? 0.85 : 1,
});

/* ---------- upgrades, decorations, supplies ---------- */

export const UPGRADES: { id: string; name: string; emoji: string; price: number; what: string }[] = [
  { id: 'grinder', name: 'Burr grinder', emoji: '⚙️', price: 30, what: 'Grinds slower and steadier, and a wider sweet spot for the dose and the tamp.' },
  { id: 'wand', name: 'Second steam wand', emoji: '♨️', price: 35, what: 'Milk steams and froths 60% faster.' },
  { id: 'syrups', name: 'Syrup shelf', emoji: '🍯', price: 25, what: 'Hazelnut syrup joins the menu (it costs a little more).' },
  { id: 'pastry', name: 'Pastry case', emoji: '🥐', price: 40, what: 'Croissants, muffins, cookies and cinnamon swirls with drinks.' },
  { id: 'stools', name: 'Sea-view stools', emoji: '🪑', price: 20, what: 'Customers wait 20% longer.' },
  { id: 'jar', name: 'Seashell tip jar', emoji: '🐚', price: 15, what: 'Tips are 25% bigger.' },
  { id: 'service', name: 'Machine service plan', emoji: '🧰', price: 30, what: 'The machine breaks down half as often.' },
];
export const DECOR: { id: string; name: string; emoji: string; price: number }[] = [
  { id: 'plants', name: 'Potted palms', emoji: '🌴', price: 12 },
  { id: 'lights', name: 'Fairy lights', emoji: '✨', price: 10 },
  { id: 'surfboard', name: 'Surfboard on the wall', emoji: '🏄', price: 18 },
  { id: 'chime', name: 'Shell wind chime', emoji: '🐚', price: 8 },
  { id: 'tank', name: 'Fish tank', emoji: '🐠', price: 25 },
  { id: 'records', name: 'Record player', emoji: '🎶', price: 20 },
  { id: 'lifebuoy', name: 'Lifebuoy', emoji: '🛟', price: 9 },
];
export const THEMES: { id: string; name: string; wall: string; trim: string; price: number }[] = [
  { id: 'lagoon', name: 'Lagoon teal', wall: '#BFE6E0', trim: '#1F8A8A', price: 0 },
  { id: 'sunset', name: 'Sunset coral', wall: '#FFD5C2', trim: '#E0674F', price: 15 },
  { id: 'sand', name: 'Sandy beige', wall: '#F3E3C3', trim: '#A9773F', price: 15 },
  { id: 'night', name: 'Midnight harbour', wall: '#2E3F5C', trim: '#F2C14E', price: 20 },
];
export const SUPPLIES: Record<string, { name: string; emoji: string; pack: number; price: number }> = {
  beans: { name: 'Coffee beans', emoji: '🫘', pack: 10, price: 4 },
  milk: { name: 'Whole milk', emoji: '🥛', pack: 8, price: 3 },
  oat: { name: 'Oat milk', emoji: '🌾', pack: 6, price: 3 },
  cups: { name: 'To-go cups and lids', emoji: '🥤', pack: 10, price: 2 },
  choc: { name: 'Chocolate', emoji: '🍫', pack: 6, price: 3 },
  tea: { name: 'Tea bags', emoji: '🫖', pack: 10, price: 2 },
  fruit: { name: 'Fresh fruit', emoji: '🍓', pack: 10, price: 4 },
  bread: { name: 'Toastie bread', emoji: '🍞', pack: 6, price: 3 },
  pastries: { name: 'Pastries', emoji: '🥐', pack: 6, price: 5 },
};

/* ---------- seasons, events, specials ---------- */

export function seasonOf(d: Date): Season {
  const m = d.getMonth();
  return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
}
export const SEASONS: Record<Season, { name: string; emoji: string; syrup: SyrupId; drink: string }> = {
  winter: { name: 'Winter', emoji: '❄️', syrup: 'peppermint', drink: 'Peppermint hot chocolate' },
  spring: { name: 'Spring', emoji: '🌸', syrup: 'honey', drink: 'Honey latte' },
  summer: { name: 'Summer', emoji: '☀️', syrup: 'coconut', drink: 'Coconut iced coffee' },
  autumn: { name: 'Autumn', emoji: '🍂', syrup: 'pumpkin', drink: 'Pumpkin spice latte' },
};

export interface CafeEvent { id: string; name: string; emoji: string; blurb: string; drinks: DrinkId[]; extra: number; tipMult: number; groups: number; looks: string[] }
export const EVENTS: CafeEvent[] = [
  { id: 'surf', name: 'Surf contest', emoji: '🏄', blurb: 'Surfers pile in after their heats: iced coffees and smoothies, and big tips.', drinks: ['iced', 'smoothie', 'latte'], extra: 2, tipMult: 1.5, groups: 0.2, looks: ['#1E5FD8', '#111111', '#2F8F46'] },
  { id: 'bookclub', name: 'Book club morning', emoji: '📚', blurb: 'The lagoon book club comes in groups: teas, cappuccinos and something to nibble.', drinks: ['tea', 'cappuccino', 'latte'], extra: 1, tipMult: 1.2, groups: 0.6, looks: ['#8E4FA3', '#6C4BB4'] },
  { id: 'regatta', name: 'Regatta day', emoji: '⛵', blurb: 'The boats are racing! Sailors want espressos fast, and there are lots of them.', drinks: ['espresso', 'cappuccino', 'hotchoc'], extra: 3, tipMult: 1.3, groups: 0.25, looks: ['#FFFFFF', '#3B6FB6'] },
  { id: 'pyjama', name: 'Pyjama morning', emoji: '🧸', blurb: 'Families in pyjamas: hot chocolates with all the toppings.', drinks: ['hotchoc', 'smoothie', 'tea'], extra: 2, tipMult: 1.2, groups: 0.5, looks: ['#F28DB2', '#7FC4F5'] },
];
/** One event day each week (days 5, 12, 19…), taking turns. */
export function eventOn(day: number): CafeEvent | null {
  return day % 7 === 5 ? EVENTS[Math.floor(day / 7) % EVENTS.length] : null;
}
/** Today's special off the chalkboard: one of the drinks you can make, half as much again. */
export function specialOn(day: number, level: number): DrinkId {
  const open = DRINK_IDS.filter((d) => DRINKS[d].level <= level);
  return open[(day * 7 + 3) % open.length];
}
export const SPECIAL_BONUS = 0.5;

/* ---------- regulars ---------- */

export interface Regular { id: string; name: string; level: number; look: Look; kid?: boolean; usual: Omit<CafeOrder, 'id' | 'name' | 'look' | 'kid' | 'says' | 'patience' | 'maxPatience'>; story: string[] }
export const REGULARS: Regular[] = [
  { id: 'marlow', name: 'Captain Marlow', level: 1, look: { skin: '#C98E62', hair: '#E8E8E8', hairStyle: 0, shirt: '#1F3B66' },
    usual: { drink: { kind: 'espresso', size: 'S', milk: 'none', shots: 2, syrup: null, toppings: [], art: null }, food: null, toGo: false, nameOnCup: false },
    story: [
      'Ahoy! Captain Marlow. I’ve sailed every sea and never found a decent espresso. A double, in a mug. Let’s see what you’ve got.',
      'Back again! My boat, the Salty Biscuit, sprang a leak. Nothing a double espresso can’t fix.',
      'I’m teaching a seagull to fetch. He fetches chips. Never mine.',
      'I painted the Salty Biscuit teal. Like your café, matey!',
      'I’m sailing round the lagoon tomorrow, flying a flag with your coffee cup on it. Best café on the coast!',
    ] },
  { id: 'finn', name: 'Little Finn', level: 2, kid: true, look: { skin: '#F5D0B0', hair: '#E07A2E', hairStyle: 1, shirt: '#F2C230' },
    usual: { drink: { kind: 'hotchoc', size: 'S', milk: 'whole', shots: 0, syrup: null, toppings: ['cream', 'marshmallows'], art: null }, food: null, toGo: false, nameOnCup: false },
    story: [
      'Hi! I’m Finn! I’m building the BIGGEST sandcastle. I need hot chocolate with cream and marshmallows. Small, please!',
      'My sandcastle has a moat now. A crab moved in. His name is Gerald.',
      'The tide knocked down a tower. Gerald was fine. He’s brave.',
      'I made a flag for the castle. It’s got a marshmallow on it!',
      'My sandcastle won a ribbon at the beach show! I told them about your hot chocolate.',
    ] },
  { id: 'pearl', name: 'Pearl', level: 3, look: { skin: '#7A4B2C', hair: '#2B2118', hairStyle: 3, shirt: '#2E9E8A' },
    usual: { drink: { kind: 'latte', size: 'M', milk: 'oat', shots: 1, syrup: 'vanilla', toppings: [], art: 'heart' }, food: null, toGo: true, nameOnCup: true },
    story: [
      'Hi, I’m Pearl. I’m training to swim across the lagoon! Medium oat latte, vanilla, a heart on top, to go.',
      'I swam to the red buoy today. Halfway!',
      'A seal swam next to me this morning. I think it was racing me.',
      'Race day is next week. My legs are jelly just thinking about it.',
      'I did it! All the way across! I had your latte at the finish line.',
    ] },
  { id: 'sandy', name: 'Sandy', level: 3, look: { skin: '#E8B48F', hair: '#F2D37A', hairStyle: 3, shirt: '#E0674F' },
    usual: { drink: { kind: 'iced', size: 'L', milk: 'oat', shots: 1, syrup: 'caramel', toppings: [], art: null }, food: null, toGo: true, nameOnCup: true },
    story: [
      'Hey dude, Sandy. I teach surfing down the beach. Large iced coffee, oat milk, caramel, to go!',
      'Waves were tiny today. Taught a dog to surf instead. True story.',
      'The dog surfs better than me now. His name is Biscuit.',
      'Biscuit has fans. People come to watch him!',
      'Biscuit and me won the tandem contest! Free surf lessons for you any time.',
    ] },
  { id: 'opal', name: 'Nana Opal', level: 4, look: { skin: '#F5D0B0', hair: '#C9CED6', hairStyle: 2, shirt: '#8E4FA3' },
    usual: { drink: { kind: 'tea', size: 'M', milk: 'whole', shots: 0, syrup: null, toppings: [], art: null, tea: 'breakfast' }, food: { item: 'toastie', filling: 'cheese' }, toGo: false, nameOnCup: false },
    story: [
      'Hello dear, I’m Opal. A pot of breakfast tea with milk, and a cheese toastie, if you please.',
      'I’m knitting a scarf for the lighthouse keeper. He gets chilly up there.',
      'The scarf is twelve metres long now. He’ll need a longer neck.',
      'I finished it! It goes all the way round the lighthouse.',
      'The lighthouse keeper brought me flowers. I told him to come and try your toasties.',
    ] },
];
export const REGULAR_BY: Record<string, Regular> = Object.fromEntries(REGULARS.map((r) => [r.id, r]));
export const MAX_HEARTS = 5;
export const nextHearts = (h: number, stars: number, left: boolean) => Math.max(0, Math.min(MAX_HEARTS, h + (left || stars <= 1 ? -1 : stars === 3 ? 1 : 0)));

/* ---------- orders ---------- */

export interface DrinkOrder {
  kind: DrinkId; size: Size; milk: Milk;
  /** espresso shots (2 = an extra shot) */
  shots: number;
  syrup: SyrupId | null; toppings: Topping[]; art: ArtId | null;
  tea?: TeaId; fruits?: Fruit[];
}
export interface FoodOrder { item: FoodId; filling?: Filling }
export interface CafeOrder {
  id: number; name: string; look: Look; kid: boolean;
  drink: DrinkOrder; food: FoodOrder | null;
  toGo: boolean; nameOnCup: boolean;
  says: string;
  /** seconds they'll wait in the queue */
  patience: number; maxPatience: number;
  regular?: string;
  /** a regular who just says "the usual" */
  usual?: boolean;
  critic?: boolean;
  /** families and friends arrive together and share a number */
  group?: number;
  event?: string;
}

/** Everything the day's customers can ask for. */
export interface OrderCtx {
  level: number; upgrades: string[]; season: Season; special: DrinkId | null; event: CafeEvent | null;
  /** 0..1 through the day: orders get trickier */
  progress: number; day: number;
}
export function openFor(ctx: Pick<OrderCtx, 'level' | 'upgrades' | 'season'>) {
  const L = ctx.level;
  return {
    drinks: DRINK_IDS.filter((d) => DRINKS[d].level <= L),
    syrups: L >= 3 ? (Object.keys(SYRUPS) as SyrupId[]).filter((s) => { const x = SYRUPS[s]; return (!x.upgrade || ctx.upgrades.includes(x.upgrade)) && (!x.season || x.season === ctx.season); }) : [],
    toppings: (Object.keys(TOPPINGS) as Topping[]).filter((t) => TOPPINGS[t].level <= L),
    arts: (Object.keys(ARTS) as ArtId[]).filter((a) => ARTS[a].level <= L),
    teas: (Object.keys(TEAS) as TeaId[]).filter((t) => TEAS[t].level <= L),
    foods: [...(L >= 4 ? ['toastie' as FoodId] : []), ...(ctx.upgrades.includes('pastry') ? PASTRIES : [])],
    names: L >= 3,
  };
}

const NAMES = ['Ava', 'Leo', 'Mia', 'Noah', 'Zara', 'Ollie', 'Priya', 'Sam', 'Ivy', 'Kofi', 'Luna', 'Ben', 'Aisha', 'Tom', 'Rosa', 'Kai', 'Nell', 'Jude', 'Maya', 'Finley', 'Ruby', 'Omar', 'Lily', 'Theo', 'Isla', 'Arlo'];
const SKINS = ['#F5D0B0', '#E8B48F', '#C68B5E', '#A86F4C', '#7A4B2C', '#5A3820'];
const HAIRS = ['#2B2118', '#6B4226', '#9A3F2A', '#F2D37A', '#E07A2E', '#C9CED6'];
const SHIRTS = ['#3B6FB6', '#E08A1E', '#2F8F46', '#C42F20', '#8E4FA3', '#F28DB2', '#2E9E8A'];
const pick = <T,>(r: Rnd, a: readonly T[]): T => a[Math.floor(r() * a.length) % a.length];
export const randomName = (r: Rnd) => pick(r, NAMES);
export const otherNames = (name: string, r: Rnd, n = 2) => { const out: string[] = []; while (out.length < n) { const x = pick(r, NAMES); if (x !== name && !out.includes(x)) out.push(x); } return out; };

/** How hard an order is: more extras later in the day, at higher levels and on later days. */
export const complexity = (ctx: Pick<OrderCtx, 'level' | 'progress' | 'day'>) => Math.min(0.9, 0.2 + ctx.level * 0.07 + ctx.progress * 0.2 + Math.min(0.15, ctx.day * 0.01));
/** How long people wait: less as the day gets busier and the levels go up. */
export const patienceFor = (ctx: Pick<OrderCtx, 'level' | 'progress' | 'day'>, r: Rnd, mult = 1) =>
  Math.round((62 + r() * 28 - Math.min(16, ctx.day * 1.5) - ctx.progress * 10) * levelPerks(ctx.level).patience * mult);

/** A new drink for this day. */
export function makeDrink(ctx: OrderCtx, r: Rnd, kid = false): DrinkOrder {
  const o = openFor(ctx);
  const cx = complexity(ctx);
  let pool = [...o.drinks];
  if (kid) pool = pool.filter((d) => d === 'hotchoc' || d === 'smoothie' || d === 'tea').concat(pool.length ? [] : ['tea']);
  if (!pool.length) pool = ['tea'];
  if (ctx.event) for (const d of ctx.event.drinks) if (pool.includes(d)) pool.push(d, d, d);
  if (ctx.special && pool.includes(ctx.special)) pool.push(ctx.special, ctx.special);
  const kind = pick(r, pool);
  const d: DrinkOrder = { kind, size: pick(r, ['S', 'M', 'M', 'L'] as Size[]), milk: 'none', shots: 0, syrup: null, toppings: [], art: null };
  const D = DRINKS[kind];
  if (kind === 'espresso') { d.size = 'S'; d.shots = r() < 0.3 + cx * 0.3 ? 2 : 1; }
  if (kind === 'latte' || kind === 'cappuccino' || kind === 'iced') d.shots = ctx.level >= 2 && r() < cx * 0.4 ? 2 : 1;
  if (D.milk === 'steam') d.milk = r() < 0.3 ? 'oat' : 'whole';
  if (D.milk === 'cold') d.milk = pick(r, ['whole', 'oat', 'none'] as Milk[]);
  if (kind === 'tea') {
    d.tea = pick(r, o.teas);
    d.milk = d.tea === 'breakfast' ? pick(r, ['whole', 'whole', 'oat', 'none'] as Milk[]) : 'none';
  }
  if (kind === 'smoothie') {
    const n = r() < 0.5 ? 1 : 2;
    const f: Fruit[] = [];
    while (f.length < n) { const x = pick(r, Object.keys(FRUITS) as Fruit[]); if (!f.includes(x)) f.push(x); }
    d.fruits = f; d.size = r() < 0.5 ? 'M' : 'L';
  }
  if ((kind === 'latte' || kind === 'cappuccino') && o.arts.length && r() < 0.35 + cx * 0.5) d.art = pick(r, o.arts);
  if (kind !== 'smoothie' && o.syrups.length && r() < cx * 0.6) d.syrup = pick(r, o.syrups);
  if (o.toppings.length && kind !== 'smoothie' && kind !== 'tea') {
    const fit: Topping[] = kind === 'hotchoc' ? ['cream', 'marshmallows', 'cocoa', 'cinnamon', 'drizzle'] : kind === 'cappuccino' ? ['cocoa', 'cinnamon'] : kind === 'iced' ? ['cream', 'drizzle'] : ['cinnamon', 'drizzle'];
    const ok = fit.filter((t) => o.toppings.includes(t));
    const chance = kind === 'hotchoc' ? 0.75 : cx * 0.5;
    if (ok.length && r() < chance) {
      d.toppings = [pick(r, ok)];
      if (r() < cx * 0.5) { const t = pick(r, ok); if (!d.toppings.includes(t)) d.toppings.push(t); }
    }
  }
  return d;
}

/** A new customer for this day: who they are, what they'd like and how they say it. */
export function makeOrder(ctx: OrderCtx, id: number, r: Rnd, extra: { patienceMult?: number; critic?: boolean; group?: number; kid?: boolean } = {}): CafeOrder {
  const kid = extra.kid ?? (!extra.critic && r() < 0.2);
  const o = openFor(ctx);
  const drink = makeDrink(ctx, r, kid);
  const cx = complexity(ctx);
  const food: FoodOrder | null = o.foods.length && r() < 0.2 + cx * 0.3 ? (() => { const item = pick(r, o.foods); return item === 'toastie' ? { item, filling: pick(r, ['cheese', 'ham', 'tomato'] as Filling[]) } : { item }; })() : null;
  const toGo = drink.kind === 'smoothie' || drink.kind === 'iced' ? true : r() < 0.45;
  const name = extra.critic ? 'Ms. Crema' : pick(r, NAMES);
  const shirtPool = ctx.event ? ctx.event.looks : SHIRTS;
  const look: Look = extra.critic ? { skin: '#E8B48F', hair: '#2B2118', hairStyle: 2, shirt: '#2F2433' } : { skin: pick(r, SKINS), hair: pick(r, HAIRS), hairStyle: pick(r, [0, 1, 2, 3] as const), shirt: pick(r, shirtPool) };
  const nameOnCup = toGo && o.names;
  const patience = patienceFor(ctx, r, (extra.patienceMult ?? 1) * (extra.critic ? 0.8 : 1));
  const order: CafeOrder = { id, name, look, kid, drink, food, toGo, nameOnCup, says: '', patience, maxPatience: patience, ...(extra.critic ? { critic: true } : {}), ...(extra.group ? { group: extra.group } : {}), ...(ctx.event ? { event: ctx.event.id } : {}) };
  order.says = speech(order, r);
  return order;
}

/** A regular's visit: their usual, said in full the first time, then just "the usual" (if you know them). */
export function regularOrder(reg: Regular, visits: number, id: number, _r: Rnd, patience = 90): CafeOrder {
  const u = reg.usual;
  const o: CafeOrder = { id, name: reg.name, look: reg.look, kid: !!reg.kid, ...structuredCloneish(u), says: '', patience, maxPatience: patience, regular: reg.id, usual: visits > 0 };
  const story = reg.story[Math.min(visits, reg.story.length - 1)];
  o.says = visits > 0 ? `${story} The usual, please!` : story;
  return o;
}
const structuredCloneish = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export const sizeWord = (s: Size) => SIZES[s].name;
/** The order in short pieces, for the ticket. */
export function orderBits(o: Pick<CafeOrder, 'drink' | 'food' | 'toGo' | 'nameOnCup' | 'name'>): string[] {
  const d = o.drink, D = DRINKS[d.kind];
  const bits = [`${D.emoji} ${d.kind === 'espresso' ? (d.shots === 2 ? 'Double espresso' : 'Espresso') : `${SIZES[d.size].name[0].toUpperCase()}${SIZES[d.size].name.slice(1)} ${d.kind === 'tea' && d.tea ? TEAS[d.tea].name : D.name.toLowerCase()}`}`];
  if (d.kind !== 'espresso' && d.shots === 2) bits.push('➕ Extra shot');
  if (d.milk !== 'none' && D.milk) bits.push(`${MILKS[d.milk].emoji} ${MILKS[d.milk].name[0].toUpperCase() + MILKS[d.milk].name.slice(1)}`);
  if (d.milk === 'none' && (D.milk === 'cold' || D.milk === 'splash')) bits.push('🚫 No milk');
  if (d.fruits) bits.push(d.fruits.map((f) => FRUITS[f].emoji + ' ' + FRUITS[f].name).join(' + '));
  if (d.syrup) bits.push(`🍯 ${SYRUPS[d.syrup].name} syrup`);
  for (const t of d.toppings) bits.push(`${TOPPINGS[t].emoji} ${TOPPINGS[t].name}`);
  if (d.art) bits.push(`${ARTS[d.art].emoji} ${ARTS[d.art].name.replace(/^a /, '')} art`);
  if (o.food) bits.push(`${FOODS[o.food.item].emoji} ${o.food.item === 'toastie' && o.food.filling ? FILLINGS[o.food.filling] + ' toastie' : FOODS[o.food.item].name}`);
  bits.push(o.toGo ? `🥡 To go${o.nameOnCup ? `: “${o.name}”` : ''}` : '🍽️ For here');
  return bits;
}

/** How the customer asks for it, in their own words. */
export function speech(o: CafeOrder, r: Rnd = Math.random): string {
  const d = o.drink, D = DRINKS[d.kind];
  let drink: string;
  if (d.kind === 'espresso') drink = d.shots === 2 ? 'a double espresso' : 'an espresso';
  else if (d.kind === 'tea') drink = `a ${sizeWord(d.size)} ${TEAS[d.tea ?? 'breakfast'].name}${d.milk !== 'none' ? ` with ${MILKS[d.milk].name}` : ''}`;
  else if (d.kind === 'smoothie') drink = `a ${sizeWord(d.size)} ${(d.fruits ?? []).map((f) => FRUITS[f].name).join(' and ')} smoothie`;
  else drink = `a ${sizeWord(d.size)} ${d.milk === 'oat' ? 'oat ' : ''}${D.name.toLowerCase()}${d.kind === 'iced' && d.milk === 'none' ? ', black' : ''}`;
  const extras: string[] = [];
  if (d.shots === 2 && d.kind !== 'espresso') extras.push('an extra shot');
  if (d.syrup) extras.push(`a pump of ${SYRUPS[d.syrup].name}`);
  if (d.toppings.length) extras.push(d.toppings.map((t) => TOPPINGS[t].name).join(' and '));
  if (d.art) extras.push(`${ARTS[d.art].name} on top`);
  const food = o.food ? (o.food.item === 'toastie' ? ` And a ${FILLINGS[o.food.filling ?? 'cheese']} toastie.` : ` Oh, and a ${FOODS[o.food.item].name}.`) : '';
  const where = o.toGo ? ' to go' : ', for here';
  const hello = o.critic ? 'Good day. I write for the Lagoon Gazette.' : o.kid ? pick(r, ['Hiya!', 'Hello!!', 'Guess what? It’s my turn!']) : pick(r, ['Hi there!', 'Morning!', 'Hello!', 'Hey!']);
  const name = o.nameOnCup ? ` Name’s ${o.name}.` : '';
  const list = extras.length ? ` with ${extras.length === 1 ? extras[0] : `${extras.slice(0, -1).join(', ')} and ${extras[extras.length - 1]}`}` : '';
  return `${hello} Can I get ${drink}${list}${where}?${food}${name}${o.critic ? ' I shall be taking notes.' : ''}`;
}

/** What an order costs. */
export function priceOf(o: Pick<CafeOrder, 'drink' | 'food'>, special: DrinkId | null = null): number {
  const d = o.drink;
  let p = DRINKS[d.kind].price + (d.kind === 'espresso' ? 0 : SIZES[d.size].add) + (d.shots === 2 && d.kind !== 'espresso' ? 0.6 : 0) + (d.shots === 2 && d.kind === 'espresso' ? 1 : 0)
    + (d.syrup ? (d.syrup === 'hazelnut' ? 0.8 : 0.5) : 0) + (d.milk === 'oat' ? 0.4 : 0) + d.toppings.length * 0.3;
  if (special === d.kind) p *= 1 + SPECIAL_BONUS;
  if (o.food) p += FOODS[o.food.item].price;
  return Math.round(p * 100) / 100;
}

/** The steps for making an order. */
export function stepsFor(o: Pick<CafeOrder, 'drink' | 'food'>): StepId[] {
  const s = [...DRINKS[o.drink.kind].steps];
  if (o.food) s.splice(s.length - 1, 0, 'food');
  return s;
}
