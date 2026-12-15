import type { SupplyId } from './market';
import type { Look } from './shop';

// The rest of Slice Street. Park outside on a drive and go in: Bakery Bay has its own little website where you can
// shop for things that help the pizzeria; the ice cream parlour, the salon and the café are yours to run; and the town's
// buildings (hospital, bank, post office, town hall, office tower, garage, gas station) you visit as a customer.

export type TownEffect =
  | { kind: 'candies'; n: number }
  | { kind: 'supply'; id: SupplyId; n: number }
  | { kind: 'stock'; id: string; n: number }
  /** a market item (counter toy, decoration, upgrade): yours for good */
  | { kind: 'own'; id: string }
  /** chef points (reputation) */
  | { kind: 'rep'; n: number };

export interface TownGood { id: string; name: string; price: number; desc: string; effect: TownEffect }

export interface TownShop {
  kind: string;
  /** who works there */
  keeper: { name: string; look: Look };
  /** what they say when you come in */
  hello: string;
  goods: TownGood[];
  /** colours of the inside: wall and shelves */
  wall: string;
  shelf: string;
}

const L = (skin: string, hair: string, hairStyle: 0 | 1 | 2 | 3, shirt: string): Look => ({ skin, hair, hairStyle, shirt });

export const TOWN_SHOPS: Record<string, TownShop> = {
  Bakery: {
    kind: 'Bakery', keeper: { name: 'Rosa', look: L('#E8B48F', '#5A3A22', 3, '#F2E3C6') }, hello: 'Welcome to Bakery Bay! Everything’s fresh out of the oven, and the sea air is free.',
    goods: [
      { id: 'brownie-tray', name: 'Brownie tray', price: 5, desc: '8 mini brownies for welcome gift bags.', effect: { kind: 'supply', id: 'brownies', n: 8 } },
      { id: 'cinnamon-twists', name: 'Cinnamon twists', price: 3, desc: '4 sweet treats to give waiting customers.', effect: { kind: 'candies', n: 4 } },
      { id: 'swiss-rolls', name: 'Swiss roll box', price: 4, desc: '6 mini Swiss rolls for welcome gift bags.', effect: { kind: 'supply', id: 'brownies', n: 6 } },
    ],
    wall: '#F6E2C4', shelf: '#B8783A',
  },
};

/** Goods that only make sense once per trip (chef points, things you keep). */
export const oncePerTrip = (g: TownGood) => g.effect.kind === 'rep' || g.effect.kind === 'own';

/** The town's buildings you go into as a customer (src/components/places). */
export type PlaceKind = 'Hospital' | 'Bank' | 'PostOffice' | 'TownHall' | 'Office' | 'Garage' | 'Gas' | 'Library' | 'Homes' | 'School' | 'Beach' | 'Taxi' | 'Pets';
export const PLACE_KINDS: PlaceKind[] = ['Hospital', 'Bank', 'PostOffice', 'TownHall', 'Office', 'Garage', 'Gas', 'Library', 'Homes', 'School', 'Beach', 'Taxi', 'Pets'];
export const isPlace = (kind: string): kind is PlaceKind => (PLACE_KINDS as string[]).includes(kind);

/** Shops on the high street that are businesses you run yourself: their kind → the business id (src/businesses.ts). */
export const OWN_SHOPS: Record<string, string> = { Bakery: 'bakery', IceCream: 'icecream', Salon: 'salon', Cafe: 'cafe' };

/** Can you park outside this kind of building and go in? */
export const canVisit = (kind: string) => !!TOWN_SHOPS[kind] || isPlace(kind) || kind in OWN_SHOPS;

/** A stop's shop kind from its id ('shop:Bakery' → 'Bakery'). */
export const kindOfStop = (id: string) => (id.startsWith('shop:') ? id.slice(5) : '');
