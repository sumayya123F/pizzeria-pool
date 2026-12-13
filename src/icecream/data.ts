// Sundae Shore: everything on the shelves. Stations, flavours, sauces, toppings, shells and juices.
// Pure data, no React. Days say when a thing first shows up in the parlour.

export type StationId = 'churn' | 'lab' | 'scoop' | 'swirl' | 'sauce' | 'dip' | 'sundae' | 'shake' | 'lolly';
/** Stations that make something a customer ordered. */
export type ServeStation = Exclude<StationId, 'churn' | 'lab'>;

export interface StationDef {
  id: StationId;
  name: string;
  emoji: string;
  blurb: string;
  /** first day it's open */
  day: number;
  /** price to open it early from the upgrades shelf (0: never locked) */
  price: number;
}

export const STATIONS: StationDef[] = [
  { id: 'churn', name: 'Churn Room', emoji: '❄️', blurb: 'Pour the base, add the flavour and churn a fresh tub.', day: 1, price: 0 },
  { id: 'lab', name: 'Flavour Lab', emoji: '🧪', blurb: 'Invent your own ice cream and put it on the board.', day: 1, price: 0 },
  { id: 'scoop', name: 'Scoop Bar', emoji: '🍨', blurb: 'Hold to scoop. Stack the flavours in the order asked.', day: 1, price: 0 },
  { id: 'swirl', name: 'Swirl Tap', emoji: '🍦', blurb: 'Pull the lever and turn the cone in circles for a neat twist.', day: 1, price: 0 },
  { id: 'sauce', name: 'Sauce Spinner', emoji: '🌀', blurb: 'The dish spins. Drizzle spirals, zig-zags and rings.', day: 1, price: 0 },
  { id: 'sundae', name: 'Sundae Glass', emoji: '🍧', blurb: 'Layer it up, then cream and a cherry on top.', day: 2, price: 30 },
  { id: 'dip', name: 'Dip & Roll', emoji: '🍫', blurb: 'Dip a cone in a shell, then roll it in crunchy bits.', day: 2, price: 30 },
  { id: 'shake', name: 'Blender Bay', emoji: '🥤', blurb: 'Blend until smooth. Too long and it goes thin!', day: 3, price: 40 },
  { id: 'lolly', name: 'Lolly Moulds', emoji: '🍭', blurb: 'Pour juice stripes, freeze, add the stick and pop it out.', day: 3, price: 40 },
];
export const STATION_BY = Object.fromEntries(STATIONS.map((s) => [s.id, s])) as Record<StationId, StationDef>;
export const SERVE_STATIONS = STATIONS.filter((s) => s.id !== 'churn' && s.id !== 'lab').map((s) => s.id as ServeStation);

/* ---------- things you add in the churn and the lab ---------- */

export type BitShape = 'pod' | 'powder' | 'berry' | 'leaf' | 'chip' | 'nut' | 'drop' | 'chunk' | 'sprinkle' | 'puff' | 'cube' | 'slice';
export interface Bit { id: string; name: string; color: string; shape: BitShape }

/** Flavourings that go in the churn with the base. */
export const ADDS: Bit[] = [
  { id: 'vanilla-pod', name: 'Vanilla pod', color: '#5B3A1E', shape: 'pod' },
  { id: 'cocoa', name: 'Cocoa', color: '#6B3E23', shape: 'powder' },
  { id: 'strawberries', name: 'Strawberries', color: '#E8475F', shape: 'berry' },
  { id: 'mint', name: 'Mint leaves', color: '#3FAF6A', shape: 'leaf' },
  { id: 'choc-chips', name: 'Choc chips', color: '#3E2416', shape: 'chip' },
  { id: 'caramel', name: 'Caramel', color: '#C98A3A', shape: 'drop' },
  { id: 'sea-salt', name: 'Sea salt', color: '#BFD8E8', shape: 'powder' },
  { id: 'pistachios', name: 'Pistachios', color: '#8DB34A', shape: 'nut' },
  { id: 'mango', name: 'Mango', color: '#FFB52E', shape: 'cube' },
  { id: 'blueberries', name: 'Blueberries', color: '#4F5FC9', shape: 'berry' },
  { id: 'bubblegum', name: 'Bubblegum', color: '#FF8CCB', shape: 'puff' },
  { id: 'banana', name: 'Banana', color: '#FFE27A', shape: 'slice' },
];
export const ADD_BY = Object.fromEntries(ADDS.map((a) => [a.id, a])) as Record<string, Bit>;

/** The three base pours, in order, and where each one fills the churn bowl to. */
export const BASE_POURS = [
  { id: 'milk', name: 'Milk', color: '#F4F8FF', line: 0.4 },
  { id: 'cream', name: 'Cream', color: '#FFF6DE', line: 0.7 },
  { id: 'sugar', name: 'Sugar', color: '#FFFFFF', line: 0.85 },
] as const;

/** Mix-ins for inventions: they show as bits in the scoop. */
export const MIXINS: Bit[] = [
  { id: 'cookie', name: 'Cookie bits', color: '#8A5A33', shape: 'chunk' },
  { id: 'brownie', name: 'Brownie', color: '#4A2A18', shape: 'cube' },
  { id: 'marshmallow', name: 'Marshmallows', color: '#FFF1F6', shape: 'puff' },
  { id: 'honeycomb', name: 'Honeycomb', color: '#F2B233', shape: 'chunk' },
  { id: 'rainbow', name: 'Rainbow bits', color: '#FF6FB0', shape: 'sprinkle' },
  { id: 'choc-chips', name: 'Choc chips', color: '#3E2416', shape: 'chip' },
  { id: 'berries', name: 'Berry bits', color: '#C2345A', shape: 'berry' },
  { id: 'nuts', name: 'Toasted nuts', color: '#B07A3E', shape: 'nut' },
];
export const MIXIN_BY = Object.fromEntries(MIXINS.map((a) => [a.id, a])) as Record<string, Bit>;

export interface Swirl { id: string; name: string; color: string }
/** Ribbons folded through an invention. */
export const SWIRLS: Swirl[] = [
  { id: 'fudge', name: 'Fudge ribbon', color: '#4A2A18' },
  { id: 'caramel', name: 'Caramel ribbon', color: '#C98A3A' },
  { id: 'berry', name: 'Berry ribbon', color: '#D23A63' },
  { id: 'lemon', name: 'Lemon curd', color: '#F5D33B' },
  { id: 'blue', name: 'Blue raspberry', color: '#3F8FE0' },
];
export const SWIRL_BY = Object.fromEntries(SWIRLS.map((a) => [a.id, a])) as Record<string, Swirl>;

/** Pastel colours an invention can be. */
export const LAB_COLORS = ['#FFF1C9', '#F7A1B5', '#BDEBD3', '#B9D7FF', '#D8C2F5', '#FFD3A8', '#FFF39A', '#9FE0E8', '#FF9AD5', '#C5D98A', '#E0A35A', '#7B4A2E'];

/* ---------- flavours ---------- */

export interface Flavour {
  id: string;
  name: string;
  /** scoop colour */
  color: string;
  /** what goes in the churn with the base */
  adds: string[];
  /** first day on the board (built-in flavours) */
  day: number;
  /** bits you can see in the scoop */
  bits?: string[];
  /** a ribbon you can see in the scoop */
  ribbon?: string;
  /** the player's own invention */
  invented?: boolean;
  /** inventions: the flavour it's built on */
  base?: string;
  created?: number;
  /** unlocked by a parlour level instead of a day */
  level?: number;
  /** only on the board in this season */
  season?: string;
}

export const FLAVOURS: Flavour[] = [
  { id: 'vanilla', name: 'Vanilla', color: '#FFF1C9', adds: ['vanilla-pod'], day: 1 },
  { id: 'chocolate', name: 'Chocolate', color: '#8A5233', adds: ['cocoa'], day: 1 },
  { id: 'strawberry', name: 'Strawberry', color: '#F7A1B5', adds: ['strawberries'], day: 1 },
  { id: 'mint', name: 'Mint Chip', color: '#BDEBD3', adds: ['mint', 'choc-chips'], bits: ['choc-chips'], day: 2 },
  { id: 'caramel', name: 'Salted Caramel', color: '#E8B26E', adds: ['caramel', 'sea-salt'], ribbon: '#A8652A', day: 3 },
  { id: 'pistachio', name: 'Pistachio', color: '#C9DC8E', adds: ['pistachios'], bits: ['nuts'], day: 4 },
  { id: 'mango', name: 'Mango Sorbet', color: '#FFC94B', adds: ['mango'], day: 5 },
  { id: 'blueberry', name: 'Blueberry Wave', color: '#A9B8F2', adds: ['blueberries'], ribbon: '#4F5FC9', day: 6 },
  { id: 'bubblegum', name: 'Bubblegum', color: '#FF9AD5', adds: ['bubblegum'], bits: ['rainbow'], day: 7 },
  { id: 'banana', name: 'Banana Boat', color: '#FFE89A', adds: ['banana', 'caramel'], day: 8 },
  // level unlocks (day 999: never by the calendar)
  { id: 'honeycomb', name: 'Honeycomb Crunch', color: '#F7D27A', adds: ['vanilla-pod', 'mix:honeycomb'], bits: ['honeycomb'], day: 999, level: 2 },
  { id: 'cookiedough', name: 'Cookie Dough', color: '#F3E3C3', adds: ['vanilla-pod', 'mix:cookie'], bits: ['cookie'], day: 999, level: 5 },
  { id: 'lighthouse', name: 'Lighthouse Swirl', color: '#FFFFFF', adds: ['vanilla-pod', 'strawberries'], ribbon: '#E8475F', day: 999, level: 7 },
  // seasonal flavours
  { id: 'gingerbread', name: 'Gingerbread', color: '#C98A5A', adds: ['caramel', 'mix:cookie'], bits: ['cookie'], day: 999, season: 'winter' },
  { id: 'blossom', name: 'Cherry Blossom', color: '#FFC6D9', adds: ['strawberries', 'vanilla-pod'], day: 999, season: 'spring' },
  { id: 'watermelon', name: 'Watermelon Splash', color: '#FF8A98', adds: ['strawberries', 'choc-chips'], bits: ['choc-chips'], day: 999, season: 'summer' },
  { id: 'pumpkin', name: 'Pumpkin Spice', color: '#F0A050', adds: ['caramel', 'mango'], day: 999, season: 'autumn' },
];
export const FLAVOUR_BY = Object.fromEntries(FLAVOURS.map((f) => [f.id, f])) as Record<string, Flavour>;

/* ---------- sauces, toppings, shells, syrups, juices ---------- */

export interface Thing { id: string; name: string; color: string; day: number }

export const SAUCES: Thing[] = [
  { id: 'chocolate', name: 'Chocolate', color: '#5A3220', day: 1 },
  { id: 'caramel', name: 'Caramel', color: '#C98A3A', day: 1 },
  { id: 'strawberry', name: 'Strawberry', color: '#E8486A', day: 1 },
  { id: 'blueberry', name: 'Blueberry', color: '#5B6FD6', day: 3 },
  { id: 'mango', name: 'Mango', color: '#FFA92E', day: 5 },
  { id: 'marshmallow', name: 'Marshmallow', color: '#FFF4F8', day: 6 },
];
export const SAUCE_BY = Object.fromEntries(SAUCES.map((x) => [x.id, x])) as Record<string, Thing>;

/** Crunchy bits for rolling, layering and topping. */
export const CRUNCH: Thing[] = [
  { id: 'sprinkles', name: 'Rainbow sprinkles', color: '#FF6FB0', day: 1 },
  { id: 'nuts', name: 'Chopped nuts', color: '#B07A3E', day: 1 },
  { id: 'cookie', name: 'Cookie crumbs', color: '#8A5A33', day: 2 },
  { id: 'coconut', name: 'Coconut', color: '#FFFFFF', day: 3 },
  { id: 'brownie', name: 'Brownie bits', color: '#4A2A18', day: 4 },
  { id: 'stars', name: 'Sugar stars', color: '#FFD23F', day: 5 },
];
export const CRUNCH_BY = Object.fromEntries(CRUNCH.map((x) => [x.id, x])) as Record<string, Thing>;

export const SHELLS: Thing[] = [
  { id: 'choc', name: 'Chocolate shell', color: '#4A2A18', day: 1 },
  { id: 'white', name: 'White choc shell', color: '#FFF3DC', day: 1 },
  { id: 'pink', name: 'Pink berry shell', color: '#FF8FB8', day: 1 },
  { id: 'blue', name: 'Blue sky shell', color: '#7FC4F5', day: 3 },
  { id: 'mint', name: 'Mint shell', color: '#8EE0B5', day: 5 },
];
export const SHELL_BY = Object.fromEntries(SHELLS.map((x) => [x.id, x])) as Record<string, Thing>;

export const SYRUPS: Thing[] = [
  { id: 'chocolate', name: 'Chocolate syrup', color: '#5A3220', day: 1 },
  { id: 'strawberry', name: 'Strawberry syrup', color: '#E8486A', day: 1 },
  { id: 'banana', name: 'Banana syrup', color: '#FFE27A', day: 1 },
  { id: 'caramel', name: 'Caramel syrup', color: '#C98A3A', day: 4 },
];
export const SYRUP_BY = Object.fromEntries(SYRUPS.map((x) => [x.id, x])) as Record<string, Thing>;

/** What can go on top of a shake. */
export const SHAKE_TOPS: Thing[] = [
  { id: 'cream', name: 'Whipped cream', color: '#FFFDF7', day: 1 },
  { id: 'cherry', name: 'Cherry', color: '#D9233A', day: 1 },
  { id: 'sprinkles', name: 'Sprinkles', color: '#FF6FB0', day: 1 },
  { id: 'wafer', name: 'Wafer', color: '#E9B872', day: 1 },
  { id: 'straw', name: 'Stripy straw', color: '#3F8FE0', day: 1 },
];
export const SHAKE_TOP_BY = Object.fromEntries(SHAKE_TOPS.map((x) => [x.id, x])) as Record<string, Thing>;

export const JUICES: Thing[] = [
  { id: 'orange', name: 'Orange', color: '#FFA53B', day: 1 },
  { id: 'lemon', name: 'Lemon', color: '#FFE45C', day: 1 },
  { id: 'cherry', name: 'Cherry', color: '#E8475F', day: 1 },
  { id: 'lime', name: 'Lime', color: '#9BE36B', day: 1 },
  { id: 'berry', name: 'Blueberry', color: '#6E7DE6', day: 5 },
  { id: 'watermelon', name: 'Watermelon', color: '#FF7A8A', day: 6 },
];
export const JUICE_BY = Object.fromEntries(JUICES.map((x) => [x.id, x])) as Record<string, Thing>;

/* ---------- soft serve ---------- */

export const SOFT_MIXES: Thing[] = [
  { id: 'vanilla', name: 'Vanilla', color: '#FFF6DC', day: 1 },
  { id: 'chocolate', name: 'Chocolate', color: '#8A5233', day: 1 },
  { id: 'twist', name: 'Twist', color: '#C9A27E', day: 1 },
  { id: 'strawberry', name: 'Strawberry', color: '#F7A1B5', day: 3 },
];
export const SOFT_BY = Object.fromEntries(SOFT_MIXES.map((x) => [x.id, x])) as Record<string, Thing>;

/* ---------- vessels ---------- */

export type Vessel = 'waffle' | 'sugar' | 'cup';
export const VESSELS: { id: Vessel; name: string }[] = [
  { id: 'waffle', name: 'Waffle cone' },
  { id: 'sugar', name: 'Sugar cone' },
  { id: 'cup', name: 'Cup' },
];
export const VESSEL_NAME: Record<Vessel, string> = { waffle: 'waffle cone', sugar: 'sugar cone', cup: 'cup' };

/** The things that have a "day" and unlock as the days go by, for the results screen. */
export function newOn(day: number): { stations: StationDef[]; flavours: Flavour[]; extras: Thing[] } {
  return {
    stations: STATIONS.filter((s) => s.day === day),
    flavours: FLAVOURS.filter((f) => f.day === day),
    extras: [...SAUCES, ...CRUNCH, ...SHELLS, ...SYRUPS, ...JUICES, ...SOFT_MIXES].filter((x) => x.day === day && day > 1),
  };
}

export const avail = <T extends { day: number }>(list: readonly T[], day: number): T[] => list.filter((x) => x.day <= day);
