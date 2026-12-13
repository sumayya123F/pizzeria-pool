// The businesses you can run, picked on the title screen. Pizzeria Pool is built into the app shell; every
// other one is its own lazy-loaded game with its own days, progress and bests. Only the wallet is shared.
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { lsGet, lsSet } from './lib/storage';
import { parseSave, SAVE_KEY as BAKERY_SAVE } from './bakery/save';

export interface BusinessProps {
  /** back to the title screen */
  onExit: () => void;
}

export interface Business {
  id: string;
  name: string;
  tagline: string;
  /** an emoji for the picker */
  icon: string;
  /** the game, loaded when you open it. None for Pizzeria Pool: it is the app shell's own shop. */
  Component?: LazyExoticComponent<ComponentType<BusinessProps>>;
  /** the next day to play and the best day's takings, from its own save */
  progress: () => { day: number; best: number };
}

export const BUSINESSES: Business[] = [
  {
    id: 'pizzeria', name: 'Pizzeria Pool', icon: '🍕', tagline: 'Build pizzas, bake, slice and deliver.',
    progress: () => ({ day: Math.max(1, Number(lsGet('pp-shop-day')) || 1), best: Number(lsGet('pp-shop-best')) || 0 }),
  },
  {
    id: 'bakery', name: 'Bakery Bay', icon: '🥐', tagline: 'Knead, bake and decorate by the sea, with Rosa.',
    Component: lazy(() => import('./bakery/BakeryBay')),
    progress: () => { const s = parseSave(lsGet(BAKERY_SAVE)); return { day: s.day, best: s.bestDay }; },
  },
];

export const BUSINESS_KEY = 'ss-business';
export const businessById = (id: string | null | undefined): Business => BUSINESSES.find((b) => b.id === id) ?? BUSINESSES[0];
/** The business picked last time (Pizzeria Pool at first). */
export const lastBusiness = () => businessById(lsGet(BUSINESS_KEY));
export const rememberBusiness = (id: string) => lsSet(BUSINESS_KEY, id);
