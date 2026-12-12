import { describe, expect, it } from 'vitest';
import { sanitizeMenu, sanitizeReviews, suggestedPrice, MENU_MAX, type MenuPizza } from '../src/game/menu';
import { generateTicket, ticketSpeech } from '../src/game/shop';
import { seeded } from '../src/lib/svg';

const onTheGo: MenuPizza = { id: 'm1', name: 'Pizza on the Go', size: 'M', crust: 'thin', sauce: 'pesto', cheese: 'regular', toppings: { pepperoni: 1, spinach: 2 }, price: 15, created: 1 };

describe('your own menu', () => {
  it('keeps good menu pizzas and drops broken ones', () => {
    const got = sanitizeMenu([onTheGo, { ...onTheGo, id: 'm2', size: 'XXL' }, { ...onTheGo, id: 'm1' }, null, { ...onTheGo, id: 'm3', name: '  ', price: 9 }]);
    expect(got).toHaveLength(1);
    expect(got[0].name).toBe('Pizza on the Go');
  });
  it('caps the menu size, toppings and price', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ ...onTheGo, id: 'x' + i, price: 999, toppings: { pepperoni: 9, ham: 1, bacon: 1, mushrooms: 1, spinach: 1, feta: 1, basil: 1 } }));
    const got = sanitizeMenu(many);
    expect(got).toHaveLength(MENU_MAX);
    expect(got[0].price).toBe(40);
    expect(Object.keys(got[0].toppings).length).toBeLessThanOrEqual(6);
    expect(got[0].toppings.pepperoni).toBe(3);
  });
  it('suggests a price from the size and toppings', () => {
    expect(suggestedPrice({ size: 'S', crust: 'classic', cheese: 'regular', toppings: {} })).toBe(8);
    expect(suggestedPrice(onTheGo)).toBeGreaterThan(11);
  });
  it('customers order your menu pizzas by name', () => {
    let found = 0;
    for (let i = 0; i < 200; i++) {
      const t = generateTicket(2, seeded(i), 't' + i, { menu: [onTheGo] });
      if (t.menuItem) {
        found++;
        expect(t.special).toBe('Pizza on the Go');
        expect(t.toppings).toEqual({ pepperoni: 1, spinach: 2 });
        expect(ticketSpeech(t)).toContain('Pizza on the Go');
      }
    }
    expect(found).toBeGreaterThan(20);
  });
  it('families bring people along to counter orders only', () => {
    let families = 0;
    for (let i = 0; i < 300; i++) {
      const t = generateTicket(1, seeded(i), 't' + i);
      if (t.party) {
        families++;
        expect(t.kind).toBe('counter');
        expect(t.party.length).toBeGreaterThanOrEqual(1);
        expect(t.party.length).toBeLessThanOrEqual(3);
        expect(ticketSpeech(t)).toContain(`table for ${t.party.length + 1}`);
      }
    }
    expect(families).toBeGreaterThan(30);
  });
  it('reads saved reviews defensively', () => {
    const look = { skin: '#fff', hair: '#000', hairStyle: 1, shirt: '#f00' };
    expect(sanitizeReviews([{ at: 1, name: 'Rosa', look, stars: 9, text: 'Yum', day: 2 }, { name: 'x' }, 'bad'])).toEqual([{ at: 1, name: 'Rosa', look, stars: 3, text: 'Yum', day: 2 }]);
  });
});
