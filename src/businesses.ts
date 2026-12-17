// The businesses you can run, for the shop picker on the title screen. Pizzeria Pool is built in; the others
// load only when you open them (React.lazy), so the first download stays small. Add a business here.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { Sfx } from './lib/sound';
import { lsGet, lsSet } from './lib/storage';
import { DAY_KEY } from './state/store';
import { parseSave, SAVE_KEY as BAKERY_SAVE } from './bakery/save';
import { CAFE_KEY, cafeDay } from './cafe/save';

/** What a business gets from the game: the shared wallet, sounds and a way back to the title screen. */
export interface BusinessBridge {
  wallet: number;
  /** money earned goes into the shared wallet */
  earn: (amount: number) => void;
  /** pay from the shared wallet; false if there isn't enough */
  spend: (amount: number, what: string) => boolean;
  sfx: (s: Sfx) => void;
  soundOn: boolean;
  reduced: boolean;
  onExit: () => void;
  /** load the ice cream van with this stock and drive it round town (you come back here after) */
  van?: (stock: Record<string, number>, flavours: { id: string; name: string; color: string }[]) => void;
  /** open on this screen instead of the morning (the trophy shelf at home: "Play" a challenge) */
  start?: 'challenges';
}

export interface Business {
  id: string;
  name: string;
  tagline: string;
  /** the day you're on in this business */
  day: () => number;
  /** the business itself; none for the built-in pizzeria */
  component?: LazyExoticComponent<ComponentType<BusinessBridge>>;
}

const savedDay = (key: string) => {
  try { return Math.max(1, Number(JSON.parse(lsGet(key) || '{}')?.day) || 1); } catch { return 1; }
};

export const BUSINESSES: Business[] = [
  { id: 'pizzeria', name: 'Pizzeria Pool', tagline: 'Build pizzas to order', day: () => Math.max(1, Number(lsGet(DAY_KEY)) || 1) },
  { id: 'icecream', name: 'Sundae Shore', tagline: 'Churn, scoop & swirl by the sea', day: () => savedDay('ss-sundae-shore-v1'), component: lazy(() => import('./icecream/SundaeShore')) },
  { id: 'bakery', name: 'Bakery Bay', tagline: 'Knead, bake and decorate by the sea', day: () => parseSave(lsGet(BAKERY_SAVE)).day, component: lazy(() => import('./bakery/BakeryBay')) },
  { id: 'salon', name: 'Snip Lagoon', tagline: 'Wash, cut, colour & style', day: () => savedDay('pp-salon'), component: lazy(() => import('./salon/Salon')) },
  { id: 'cafe', name: 'Latte Lagoon', tagline: 'Pull shots, steam milk & pour latte art', day: () => cafeDay(lsGet(CAFE_KEY)), component: lazy(() => import('./cafe/Cafe')) },
];
export const BUSINESS_BY = Object.fromEntries(BUSINESSES.map((b) => [b.id, b])) as Record<string, Business>;

const PICK_KEY = 'slice-street-business';
/** The business picked last time (Pizzeria Pool for returning players who never picked). */
export const lastBusiness = (): string => { const v = lsGet(PICK_KEY); return v && BUSINESS_BY[v] ? v : 'pizzeria'; };
export const rememberBusiness = (id: string) => lsSet(PICK_KEY, id);
/** "None": you don't run a shop (you can still explore town, go to school and visit friends). */
export const NO_WORK = 'none';
export const hasNoWork = () => lsGet(PICK_KEY) === NO_WORK;
/** "Taxi driver": you work at Seagull Cabs, driving a yellow cab round town and picking up fares. */
export const TAXI_JOB = 'taxi';
export const isTaxiJob = () => lsGet(PICK_KEY) === TAXI_JOB;
