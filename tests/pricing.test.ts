import { describe, expect, it } from 'vitest';
import { calculateTotals, drinkLines, portionsOf, type PricingInput } from '../src/lib/pricing';
import type { PlacedPiece } from '../src/lib/types';

const mk = (o: Partial<PricingInput> = {}): PricingInput => ({ size: 'M', crust: 'classic', cheese: 'regular', pieces: [], quantity: 1, ...o });
const pc = (ingredientId: string, portionId: string): PlacedPiece => ({ id: ingredientId + portionId + Math.random(), ingredientId, portionId, x: 0, y: 0, rotation: 0, scale: 1 });

describe('calculateTotals', () => {
  it('prices a plain medium with delivery', () => {
    expect(calculateTotals(mk(), 'delivery')).toEqual({ unit: 11, toppings: 0, drinks: 0, sides: 0, subtotal: 11, delivery: 2.99, total: 13.99 });
  });

  it('adds crust and cheese upgrades', () => {
    expect(calculateTotals(mk({ size: 'L', crust: 'stuffed', cheese: 'extra' }), 'delivery').total).toBe(20.49);
    expect(calculateTotals(mk({ size: 'S', crust: 'gluten-free' }), 'delivery').total).toBe(13.49);
  });

  it('charges per portion, not per piece', () => {
    const pieces = [pc('pepperoni', 'a'), pc('pepperoni', 'a'), pc('pepperoni', 'b'), pc('basil', 'c')];
    const t = calculateTotals(mk({ pieces }), 'delivery');
    expect(t.toppings).toBe(3.5);
    expect(t.total).toBe(17.49);
  });

  it('multiplies by quantity and makes delivery free over $30', () => {
    const t = calculateTotals(mk({ quantity: 3 }), 'delivery');
    expect(t.subtotal).toBe(33);
    expect(t.delivery).toBe(0);
    expect(t.total).toBe(33);
  });

  it('keeps the $2.99 fee at exactly $30 (free only when over)', () => {
    // Large (14) + 2 basil portions (1.00) = 15, ×2 = 30.00
    const thirty = calculateTotals(mk({ size: 'L', pieces: [pc('basil', 'a'), pc('basil', 'b')], quantity: 2 }), 'delivery');
    expect(thirty.subtotal).toBe(30);
    expect(thirty.delivery).toBe(2.99);
    // Large (14) + bacon (1.75) = 15.75, ×2 = 31.50
    const over = calculateTotals(mk({ size: 'L', pieces: [pc('bacon', 'a')], quantity: 2 }), 'delivery');
    expect(over.subtotal).toBe(31.5);
    expect(over.delivery).toBe(0);
  });

  it('never charges delivery for pickup', () => {
    expect(calculateTotals(mk(), 'pickup').total).toBe(11);
  });

  it('ignores unknown ids instead of throwing', () => {
    expect(calculateTotals(mk({ size: 'XL', crust: 'nope' }), 'pickup').total).toBe(0);
  });
});

describe('drinks', () => {
  it('adds drinks once, not once per pizza', () => {
    // 2 mediums (22) + 2 colas (4) + 1 water (1.5) = 27.50, plus delivery
    const t = calculateTotals(mk({ quantity: 2, drinks: { cola: 2, water: 1 } }), 'delivery');
    expect(t.drinks).toBe(5.5);
    expect(t.subtotal).toBe(27.5);
    expect(t.total).toBe(30.49);
  });

  it('counts drinks toward free delivery', () => {
    // 2 mediums (22) + 4 lemonades (11) = 33 → free delivery
    const t = calculateTotals(mk({ quantity: 2, drinks: { lemonade: 4 } }), 'delivery');
    expect(t.subtotal).toBe(33);
    expect(t.delivery).toBe(0);
  });

  it('ignores unknown drinks', () => {
    expect(calculateTotals(mk({ drinks: { 'mystery-juice': 3 } }), 'pickup').total).toBe(11);
  });

  it('lists drinks in menu order and skips zero counts', () => {
    expect(drinkLines({ 'apple-juice': 1, water: 2, cola: 0 }).map((l) => [l.drink.id, l.count, l.price])).toEqual([
      ['water', 2, 3],
      ['apple-juice', 1, 2.75],
    ]);
  });
});

describe('portionsOf', () => {
  it('groups pieces into portions in first-added order', () => {
    const out = portionsOf([pc('ham', '1'), pc('pineapple', '2'), pc('ham', '1'), pc('ham', '3')]);
    expect(out.map((p) => [p.id, p.count])).toEqual([['ham', 2], ['pineapple', 1]]);
  });
});
