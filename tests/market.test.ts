import { describe, expect, it } from 'vitest';
import { MARKET, perks, supplyUse } from '../src/game/market';
import { coinsFor, type Ticket } from '../src/game/shop';

const ticket = (o: Partial<Ticket> = {}): Ticket => ({
  id: 't1', name: 'Rosa', kind: 'counter', size: 'L', crust: 'thin', sauce: 'bbq', cheese: 'regular',
  toppings: { chicken: 1, 'red-onion': 1 }, drinks: { cola: 1 }, patience: 80,
  look: { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 0, shirt: '#3B6FB6' }, vague: [], pays: 'cash', sides: {}, firstVisit: false, slices: 8, ...o,
});

describe('market', () => {
  it('has unique items with prices', () => {
    expect(new Set(MARKET.map((m) => m.id)).size).toBe(MARKET.length);
    for (const m of MARKET) expect(m.price).toBeGreaterThan(0);
  });

  it('upgrades change the game only once bought', () => {
    expect(perks([])).toEqual({ patienceMult: 1, counterBonus: 0, tipMult: 1, deliveryBonus: 0, fastCar: false });
    expect(perks(['brick-oven', 'bench', 'tip-jar', 'scooter', 'plants'])).toEqual({ patienceMult: 1.15, counterBonus: 10, tipMult: 1.5, deliveryBonus: 2, fastCar: false });
  });

  it('tip jar makes tips bigger and the scooter pays extra on deliveries', () => {
    const boost = perks(['tip-jar', 'scooter']);
    expect(coinsFor(ticket(), 3, 0.5, boost)).toEqual({ pay: 18.5, tip: 3.47 });
    expect(coinsFor(ticket({ kind: 'delivery' }), 3, 0, boost)).toEqual({ pay: 20.5, tip: 0 });
    expect(coinsFor(ticket({ kind: 'delivery' }), 0, 1, boost)).toEqual({ pay: 0, tip: 0 });
  });
});

describe('trolley', () => {
  it('adds up packs and items', async () => {
    const { cartTotal, packPrice } = await import('../src/game/market');
    const prices: Record<string, number> = { 'ing:pepperoni': packPrice(1.5), 'item:plants': 15 };
    expect(packPrice(1.5)).toBe(3.6);
    expect(cartTotal({ 'ing:pepperoni': 2, 'item:plants': 1 }, (k) => prices[k])).toBe(22.2);
  });
});

describe('kitchen supplies', () => {
  it('sells potatoes, mozzarella, soda and brownies in the market', () => {
    const ids = MARKET.filter((m) => m.supply).map((m) => m.supply!.id).sort();
    expect(ids).toEqual(['brownies', 'mozzarella', 'potatoes', 'soda']);
  });
  it('uses potatoes for wedges, mozzarella for sticks and soda for cans only', () => {
    const use = supplyUse({ wedges: 2, 'mozz-sticks': 3, wings: 4 }, { cola: 1, 'orange-soda': 2, water: 5 });
    expect(use).toEqual({ potatoes: 2, mozzarella: 3, soda: 3, brownies: 0 });
  });
});
