// Delivery: order from your phone instead of driving. Groceries from Green Basket Market go in your cupboards at
// home, and takeaway from the town's shops goes in your lunchbox. A rider on a scooter brings it to your house.
import { RECIPES, RECIPE_BY } from './recipes';
import { GROCERY_BY } from './grocery';

/** The rider's fee, free on bigger orders. */
export const DELIVERY_FEE = 2;
export const FREE_OVER = 25;
/** How long the rider takes (real time). */
export const RIDE_MS = 40_000;
/** At most this many of one thing in a basket. */
export const MAX_EACH = 9;

export const feeFor = (subtotal: number) => (subtotal <= 0 || subtotal >= FREE_OVER ? 0 : DELIVERY_FEE);

/** Takeaway: food from the town's shops, delivered hot (one portion each, for your lunchbox). */
export interface Takeaway { id: string; shop: string; price: number }
const PRICE: Record<string, number> = { pizzeria: 5, bakery: 3.5, icecream: 4, cafe: 4 };
export const TAKEAWAY: Takeaway[] = RECIPES.filter((r) => PRICE[r.shop] !== undefined).map((r) => ({ id: r.id, shop: r.shop, price: PRICE[r.shop] }));
export const TAKEAWAY_BY = Object.fromEntries(TAKEAWAY.map((t) => [t.id, t])) as Record<string, Takeaway>;

export interface Basket { groc: Record<string, number>; food: Record<string, number> }
export const emptyBasket = (): Basket => ({ groc: {}, food: {} });
export const basketCount = (b: Basket) => Object.values(b.groc).reduce((s, n) => s + n, 0) + Object.values(b.food).reduce((s, n) => s + n, 0);
export function bump(b: Basket, kind: keyof Basket, id: string, by: number): Basket {
  const n = Math.max(0, Math.min(MAX_EACH, (b[kind][id] ?? 0) + by));
  const next = { ...b[kind] };
  if (n) next[id] = n; else delete next[id];
  return { ...b, [kind]: next };
}
/** The basket's cost: groceries at today's market price, takeaway at the shop's price. */
export function subtotal(b: Basket, grocPrice: (id: string) => number): number {
  let s = 0;
  for (const [id, n] of Object.entries(b.groc)) s += grocPrice(id) * n;
  for (const [id, n] of Object.entries(b.food)) s += (TAKEAWAY_BY[id]?.price ?? 0) * n;
  return Math.round(s * 100) / 100;
}
/** What a recipe still needs from the shop, given what's in your cupboards. */
export function missingFor(recipeId: string, pantry: Record<string, number>): Record<string, number> {
  const r = RECIPE_BY[recipeId];
  const out: Record<string, number> = {};
  if (!r) return out;
  for (const [id, n] of Object.entries(r.needs)) { const short = n - (pantry[id] ?? 0); if (short > 0 && GROCERY_BY[id]) out[id] = short; }
  return out;
}

/** An order on its way. */
export interface DeliveryOrder { id: string; at: number; arrives: number; groc: Record<string, number>; food: string[]; paid: number }
const isCounts = (o: unknown): o is Record<string, number> =>
  !!o && typeof o === 'object' && Object.values(o as object).every((n) => typeof n === 'number' && n > 0 && n <= 99);
export function loadOrders(raw: string | null): DeliveryOrder[] {
  try {
    const a = JSON.parse(raw ?? '[]');
    if (!Array.isArray(a)) return [];
    return a.filter((o): o is DeliveryOrder => !!o && typeof o.id === 'string' && Number.isFinite(o.at) && Number.isFinite(o.arrives) && isCounts(o.groc)
      && Array.isArray(o.food) && o.food.every((f: unknown) => typeof f === 'string') && Number.isFinite(o.paid)).slice(0, 10)
      .map((o) => ({ ...o, groc: Object.fromEntries(Object.entries(o.groc).filter(([id]) => GROCERY_BY[id])), food: o.food.filter((f) => TAKEAWAY_BY[f]) }));
  } catch { return []; }
}
export function makeOrder(b: Basket, paid: number, now: number): DeliveryOrder {
  const food = Object.entries(b.food).flatMap(([id, n]) => Array.from({ length: n }, () => id));
  return { id: now.toString(36), at: now, arrives: now + RIDE_MS, groc: { ...b.groc }, food, paid };
}
/** Orders that have arrived by now, and those still on the way. */
export function arrivals(orders: readonly DeliveryOrder[], now: number): { here: DeliveryOrder[]; coming: DeliveryOrder[] } {
  return { here: orders.filter((o) => o.arrives <= now), coming: orders.filter((o) => o.arrives > now) };
}
/** 0 at the shop … 1 at your door. */
export const rideProgress = (o: DeliveryOrder, now: number) => Math.max(0, Math.min(1, (now - o.at) / Math.max(1, o.arrives - o.at)));
