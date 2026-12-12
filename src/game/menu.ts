// Your own pizzas: the player writes them in the back room, they go up on the menu board on the counter,
// and customers order them by name. Pure data helpers, no React.
import { CHEESE_BY, CRUST_BY, ING_BY, SAUCE_BY, SIZE_BY, type CheeseId, type CrustId, type SauceId, type SizeId } from '../data/ingredients';
import type { Look } from './shop';

export interface MenuPizza {
  id: string;
  /** what customers call it, e.g. "Pizza on the Go" */
  name: string;
  size: SizeId;
  crust: CrustId;
  sauce: SauceId;
  cheese: CheeseId;
  /** ingredient id → portions */
  toppings: Record<string, number>;
  /** price on the board, in dollars */
  price: number;
  /** ms when it was written */
  created: number;
}

/** Most pizzas you can have on your own menu. */
export const MENU_MAX = 8;
export const MENU_NAME_MAX = 28;
export const MENU_TOPPINGS_MAX = 6;
export const MENU_PRICE_MIN = 5;
export const MENU_PRICE_MAX = 40;

/** A customer's short review after their visit, shown in the back room. */
export interface Review {
  at: number;
  name: string;
  look: Look;
  /** 0–3 stars from the order grade */
  stars: number;
  text: string;
  day: number;
}
export const REVIEWS_MAX = 40;

const clean = (s: unknown, max: number) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** A fair board price for a pizza: the base size price plus toppings, rounded to 50¢. */
export function suggestedPrice(m: Pick<MenuPizza, 'size' | 'crust' | 'cheese' | 'toppings'>): number {
  let p = SIZE_BY[m.size].price + CRUST_BY[m.crust].price + CHEESE_BY[m.cheese].price;
  for (const [id, n] of Object.entries(m.toppings)) p += (ING_BY[id]?.price ?? 0) * n;
  return Math.round(p * 2) / 2;
}

/** Menu pizzas from untrusted saved data; drops anything broken. */
export function sanitizeMenu(x: unknown): MenuPizza[] {
  if (!Array.isArray(x)) return [];
  const out: MenuPizza[] = [];
  for (const raw of x) {
    if (!raw || typeof raw !== 'object') continue;
    const m = raw as Record<string, unknown>;
    const name = clean(m.name, MENU_NAME_MAX);
    const id = clean(m.id, 40);
    if (!name || !id || out.some((o) => o.id === id)) continue;
    if (!SIZE_BY[m.size as string] || !CRUST_BY[m.crust as string] || !SAUCE_BY[m.sauce as string] || !CHEESE_BY[m.cheese as string]) continue;
    const toppings: Record<string, number> = {};
    if (m.toppings && typeof m.toppings === 'object') {
      for (const [k, v] of Object.entries(m.toppings)) {
        if (ING_BY[k] && typeof v === 'number' && v >= 1 && Object.keys(toppings).length < MENU_TOPPINGS_MAX) toppings[k] = Math.min(3, Math.floor(v));
      }
    }
    const price = typeof m.price === 'number' && Number.isFinite(m.price) ? Math.min(MENU_PRICE_MAX, Math.max(MENU_PRICE_MIN, Math.round(m.price * 2) / 2)) : 0;
    const base = { size: m.size as SizeId, crust: m.crust as CrustId, sauce: m.sauce as SauceId, cheese: m.cheese as CheeseId, toppings };
    out.push({ id, name, ...base, price: price || suggestedPrice(base), created: typeof m.created === 'number' ? m.created : 0 });
    if (out.length >= MENU_MAX) break;
  }
  return out;
}

/** Saved reviews, newest last, broken ones dropped. */
export function sanitizeReviews(x: unknown): Review[] {
  if (!Array.isArray(x)) return [];
  const out: Review[] = [];
  for (const raw of x.slice(-REVIEWS_MAX)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const l = (r.look && typeof r.look === 'object' ? r.look : null) as Look | null;
    if (!l || typeof l.skin !== 'string') continue;
    out.push({
      at: typeof r.at === 'number' ? r.at : 0, name: clean(r.name, 24) || 'Customer', look: l,
      stars: typeof r.stars === 'number' ? Math.max(0, Math.min(3, Math.round(r.stars))) : 0,
      text: clean(r.text, 200), day: typeof r.day === 'number' ? Math.max(1, Math.floor(r.day)) : 1,
    });
  }
  return out;
}
