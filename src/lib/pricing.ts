import { DRINK_BY, DRINKS } from '../data/drinks';
import { SIDE_BY, SIDES } from '../data/sides';
import { CHEESE_BY, CRUST_BY, ING_BY, SIZE_BY } from '../data/ingredients';
import { r2 } from './svg';
import type { Fulfillment, PlacedPiece } from './types';

export const DELIVERY_FEE = 2.99;
export const FREE_DELIVERY_OVER = 30;

export interface Portion { id: string; count: number; portionIds: string[] }

/** Groups placed pieces into portions per ingredient, in the order they were first added. */
export function portionsOf(pieces: PlacedPiece[]): Portion[] {
  const map = new Map<string, string[]>();
  for (const p of pieces) {
    const list = map.get(p.ingredientId) ?? [];
    if (!list.includes(p.portionId)) list.push(p.portionId);
    map.set(p.ingredientId, list);
  }
  return [...map].map(([id, portionIds]) => ({ id, count: portionIds.length, portionIds }));
}

export interface PricingInput {
  size: string;
  crust: string;
  cheese: string;
  pieces: PlacedPiece[];
  quantity: number;
  /** drink id → how many; drinks are not multiplied by the pizza quantity */
  drinks?: Record<string, number>;
  /** sides and extra sauces; also not multiplied by the pizza quantity */
  sides?: Record<string, number>;
}

export interface Totals { unit: number; toppings: number; drinks: number; sides: number; subtotal: number; delivery: number; total: number }

/** Drinks in the order as rows, in menu order, skipping anything with a zero count. */
export function drinkLines(drinks: Record<string, number> = {}) {
  return DRINKS.filter((d) => (drinks[d.id] ?? 0) > 0).map((d) => ({ drink: d, count: drinks[d.id], price: r2(drinks[d.id] * d.price) }));
}

/** Sides and extra sauces in the order as rows, in menu order. */
export function sideLines(sides: Record<string, number> = {}) {
  return SIDES.filter((d) => (sides[d.id] ?? 0) > 0).map((d) => ({ side: d, count: sides[d.id], price: r2(sides[d.id] * d.price) }));
}

/** Pure price calculation. Delivery is free over $30 and always free for pickup. */
export function calculateTotals(p: PricingInput, fulfillment: Fulfillment): Totals {
  const size = SIZE_BY[p.size]?.price ?? 0;
  const crust = CRUST_BY[p.crust]?.price ?? 0;
  const cheese = CHEESE_BY[p.cheese]?.price ?? 0;
  const toppings = portionsOf(p.pieces).reduce((s, x) => s + x.count * (ING_BY[x.id]?.price ?? 0), 0);
  const unit = r2(size + crust + cheese + toppings);
  const drinks = r2(Object.entries(p.drinks ?? {}).reduce((s, [id, n]) => s + (DRINK_BY[id]?.price ?? 0) * Math.max(0, n), 0));
  const sides = r2(Object.entries(p.sides ?? {}).reduce((s, [id, n]) => s + (SIDE_BY[id]?.price ?? 0) * Math.max(0, n), 0));
  const subtotal = r2(unit * p.quantity + drinks + sides);
  const delivery = fulfillment === 'pickup' ? 0 : subtotal > FREE_DELIVERY_OVER ? 0 : DELIVERY_FEE;
  return { unit, toppings: r2(toppings), drinks, sides, subtotal, delivery, total: r2(subtotal + delivery) };
}
