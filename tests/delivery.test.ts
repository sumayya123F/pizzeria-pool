import { describe, expect, it } from 'vitest';
import { DELIVERY_FEE, FREE_OVER, MAX_EACH, RIDE_MS, TAKEAWAY, arrivals, basketCount, bump, emptyBasket, feeFor, loadOrders, makeOrder, missingFor, rideProgress, subtotal } from '../src/game/delivery';
import { GROCERY_BY } from '../src/game/grocery';
import { RECIPE_BY } from '../src/game/recipes';

const price = (id: string) => GROCERY_BY[id]?.price ?? 0;

describe('delivery', () => {
  it('charges the rider’s fee on small orders only', () => {
    expect(feeFor(0)).toBe(0);
    expect(feeFor(5)).toBe(DELIVERY_FEE);
    expect(feeFor(FREE_OVER)).toBe(0);
  });
  it('fills a basket, one at a time, up to the limit', () => {
    let b = emptyBasket();
    b = bump(b, 'groc', 'apples', 1);
    b = bump(b, 'groc', 'apples', 1);
    b = bump(b, 'food', TAKEAWAY[0].id, 1);
    expect(basketCount(b)).toBe(3);
    expect(subtotal(b, price)).toBeCloseTo(2 * price('apples') + TAKEAWAY[0].price, 2);
    b = bump(b, 'groc', 'apples', -5);
    expect(b.groc.apples).toBeUndefined();
    for (let i = 0; i < 20; i++) b = bump(b, 'groc', 'bananas', 1);
    expect(b.groc.bananas).toBe(MAX_EACH);
  });
  it('takeaway is real food from the town’s shops', () => {
    expect(TAKEAWAY.length).toBeGreaterThan(5);
    for (const t of TAKEAWAY) { expect(RECIPE_BY[t.id]).toBeTruthy(); expect(t.price).toBeGreaterThan(0); }
    expect(TAKEAWAY.some((t) => t.shop === 'salon')).toBe(false);
  });
  it('knows what a recipe still needs', () => {
    const need = missingFor('toast-jam', {});
    expect(need).toEqual(RECIPE_BY['toast-jam'].needs);
    const have = Object.fromEntries(Object.entries(RECIPE_BY['toast-jam'].needs).map(([k, n]) => [k, n]));
    expect(missingFor('toast-jam', have)).toEqual({});
  });
  it('the rider arrives after the ride', () => {
    const b = bump(bump(emptyBasket(), 'groc', 'apples', 2), 'food', TAKEAWAY[0].id, 2);
    const o = makeOrder(b, 10, 1000);
    expect(o.food).toEqual([TAKEAWAY[0].id, TAKEAWAY[0].id]);
    expect(arrivals([o], 1000 + RIDE_MS - 1).here).toHaveLength(0);
    expect(arrivals([o], 1000 + RIDE_MS).here).toHaveLength(1);
    expect(rideProgress(o, 1000 + RIDE_MS / 2)).toBeCloseTo(0.5);
    expect(loadOrders(JSON.stringify([o]))).toEqual([o]);
  });
  it('ignores junk saves', () => {
    expect(loadOrders('nope')).toEqual([]);
    expect(loadOrders(JSON.stringify([{ id: 'x' }, { id: 'y', at: 1, arrives: 2, groc: { apples: -1 }, food: [], paid: 1 }]))).toEqual([]);
    const [o] = loadOrders(JSON.stringify([{ id: 'z', at: 1, arrives: 2, groc: { apples: 1, dragons: 2 }, food: ['pasta', TAKEAWAY[0].id], paid: 3 }]));
    expect(o.groc).toEqual({ apples: 1 });
    expect(o.food).toEqual([TAKEAWAY[0].id]);
  });
});
