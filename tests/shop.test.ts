import { describe, expect, it } from 'vitest';
import { answerFor, coinsFor, replyTo, generateTicket, gradeOrder, ticketLines, ticketPrice, ticketSpeech, type Ticket } from '../src/game/shop';
import { buildPieces } from '../src/lib/scatter';
import { defaultPizza } from '../src/lib/storage';
import { seeded } from '../src/lib/svg';
import type { Pizza } from '../src/lib/types';

const ticket = (o: Partial<Ticket> = {}): Ticket => ({
  id: 't1', name: 'Rosa', kind: 'counter', size: 'L', crust: 'thin', sauce: 'bbq', cheese: 'regular',
  toppings: { chicken: 1, 'red-onion': 1 }, drinks: { cola: 1 }, patience: 80,
  look: { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 0, shirt: '#3B6FB6' }, vague: [], pays: 'cash', sides: {}, firstVisit: false, slices: 8, ...o,
});
const built = (o: Partial<Pizza> & { tops?: string[] } = {}): Pizza => ({
  ...defaultPizza(), size: 'L', crust: 'thin', sauce: 'bbq', cheese: 'regular', drinks: { cola: 1 },
  ...o, pieces: buildPieces(o.tops ?? ['chicken', 'red-onion'], seeded(1)),
});

describe('gradeOrder', () => {
  it('gives 3 stars for an exact match', () => {
    const g = gradeOrder(built(), ticket());
    expect(g.stars).toBe(3);
    expect(g.checks.every((c) => c.ok)).toBe(true);
    expect(g.mistake).toBe('');
  });

  it('notices a forgotten topping', () => {
    const g = gradeOrder(built({ tops: ['chicken'] }), ticket());
    expect(g.stars).toBe(2);
    expect(g.mistake).toBe('You forgot the red onion.');
  });

  it('counts portions, so double means two', () => {
    const t = ticket({ toppings: { pepperoni: 2 }, drinks: {} });
    expect(gradeOrder(built({ tops: ['pepperoni'], drinks: {} }), t).mistake).toBe('Wrong amount of pepperoni.');
    expect(gradeOrder(built({ tops: ['pepperoni', 'pepperoni'], drinks: {} }), t).stars).toBe(3);
  });

  it('penalises extra toppings and drinks', () => {
    const g = gradeOrder(built({ tops: ['chicken', 'red-onion', 'pineapple'] }), ticket());
    expect(g.stars).toBe(2);
    expect(g.mistake).toBe('I didn’t order pineapple.');
    expect(gradeOrder(built({ drinks: { cola: 1, water: 1 } }), ticket()).mistake).toBe('I didn’t order a still water.');
  });

  it('checks the base and drinks', () => {
    expect(gradeOrder(built({ sauce: 'tomato' }), ticket()).mistake).toBe('I asked for BBQ sauce.');
    expect(gradeOrder(built({ drinks: {} }), ticket()).mistake).toBe('Where’s my cola?');
  });

  it('gives 0 stars to a blank pizza', () => {
    expect(gradeOrder(defaultPizza(), ticket()).stars).toBe(0);
  });
});

describe('orders and coins', () => {
  it('generates valid orders that get harder on later days', () => {
    const rnd = seeded(42);
    for (let day = 1; day <= 6; day++) {
      for (let i = 0; i < 30; i++) {
        const t = generateTicket(day, rnd, `t${i}`);
        expect(Object.keys(t.toppings).length).toBeGreaterThan(0);
        if (!t.special) expect(Object.keys(t.toppings).length).toBeLessThanOrEqual(Math.min(5, 2 + Math.floor(day / 2)));
        expect(t.patience).toBeGreaterThanOrEqual(45);
        expect(ticketSpeech(t)).toMatch(/[.!?]$/);
      }
    }
  });

  it('prices the order from the menu', () => {
    // Large 14 + thin 0 + chicken 1.75 + red onion 0.75 + cola 2
    expect(ticketPrice(ticket())).toBe(18.5);
  });

  it('pays by stars and tips fast perfect service', () => {
    expect(coinsFor(ticket(), 0, 1)).toEqual({ pay: 0, tip: 0 });
    expect(coinsFor(ticket(), 1, 1)).toEqual({ pay: 9.25, tip: 0 });
    expect(coinsFor(ticket(), 3, 0.5)).toEqual({ pay: 18.5, tip: 2.31 });
  });

  it('reads the order out naturally', () => {
    expect(ticketSpeech(ticket())).toBe('Hi! Can I get a large thin crust pizza with BBQ sauce, topped with grilled chicken and red onion, plus a cola. Cut into 8 slices, please.');
  });
});

describe('asking customers', () => {
  const vague = ticket({ vague: ['size', 'drinks'] });

  it('leaves out what the customer forgot to say', () => {
    expect(ticketSpeech(vague)).toBe('Hi! Can I get a thin crust pizza with BBQ sauce, topped with grilled chicken and red onion. Cut into 8 slices, please.');
    expect(ticketSpeech(vague, ['size', 'drinks'])).toBe(ticketSpeech(ticket()));
  });

  it('answers questions', () => {
    expect(answerFor(vague, 'size', false)).toBe('Oh, large, please, I’m starving!');
    expect(answerFor(vague, 'drinks', false)).toBe('Yes! A cola, please.');
    expect(answerFor(ticket({ drinks: {} }), 'drinks', true)).toBe('Like I said, no drinks, thanks.');
    expect(answerFor(vague, 'crust', true)).toBe('Like I said, thin crust, please.');
    expect(answerFor(vague, 'repeat', false)).toMatch(/^Sure! Hi! Can I get a thin crust pizza/);
  });

  it('shows unknown details as questions on the ticket', () => {
    const lines = ticketLines(built(), vague, []);
    expect(lines.filter((l) => l.unknown).map((l) => l.label)).toEqual(['Size: ?', 'Drinks: ?']);
    expect(ticketLines(built(), vague, ['size', 'drinks']).some((l) => l.unknown)).toBe(false);
  });

  it('tells you off for guessing instead of asking', () => {
    expect(gradeOrder(built({ size: 'S' }), vague, []).mistake).toBe('You never asked! I wanted a large.');
    expect(gradeOrder(built({ drinks: {} }), vague, ['size']).mistake).toBe('You didn’t ask if I wanted a drink!');
    expect(gradeOrder(built({ size: 'S' }), vague, ['size']).mistake).toBe('I asked for large 14".');
  });
});

describe('typing to customers', () => {
  const vague = ticket({ vague: ['size', 'crust', 'drinks'], toppings: { chicken: 1, mushrooms: 2 } });

  it('answers open questions and learns the detail', () => {
    expect(replyTo(vague, 'What size would you like?', [])).toEqual({ text: 'Oh, large, please, I’m starving!', learned: ['size'], cost: 3 });
    expect(replyTo(vague, 'Which crust?', []).text).toBe('Thin crust, please.');
    expect(replyTo(vague, 'Anything to drink?', []).text).toBe('Yes! A cola, please.');
  });

  it('answers yes/no and either/or questions', () => {
    expect(replyTo(vague, 'Do you want a small?', []).text).toBe('No, a large, please.');
    expect(replyTo(vague, 'large?', []).text).toBe('Yes, a large!');
    expect(replyTo(vague, 'medium or large?', []).text).toBe('A large, please.');
    expect(replyTo(vague, 'Would you like water?', []).text).toBe('No, a cola, please.');
    expect(replyTo(vague, 'want a coke?', []).text).toBe('Yes! A cola, please.');
    expect(replyTo(vague, 'mushrooms?', []).text).toBe('Yes, double mushrooms!');
    expect(replyTo(vague, 'Do you want pepperoni?', []).text).toBe('No pepperoni, thanks!');
  });

  it('handles several questions, greetings, thanks and nonsense', () => {
    const r = replyTo(vague, 'hi, what size and any drinks?', []);
    expect(r.learned).toEqual(['size', 'drinks']);
    expect(r.cost).toBe(6);
    expect(replyTo(vague, 'thank you', []).cost).toBe(0);
    expect(replyTo(vague, 'Can you say that again?', []).text).toMatch(/^Sure! Can I get a pizza with BBQ sauce/);
    const chat = replyTo(vague, 'nice weather', []);
    expect(chat).toMatchObject({ learned: [], cost: 0 });
    expect(chat.text).not.toMatch(/just here for a pizza|Can you ask about/);
    expect(replyTo(vague, 'hbjhebfcljhbdk jh', []).text).toMatch(/didn’t catch that/);
  });
});

describe('sides and first-time customers', () => {
  const withSides = ticket({ sides: { wedges: 1, 'dip-garlic': 1 }, drinks: {}, firstVisit: true });

  it('orders sides out loud and says it’s their first visit', () => {
    expect(ticketSpeech(withSides)).toBe('Hi! Can I get a large thin crust pizza with BBQ sauce, topped with grilled chicken and red onion, plus potato wedges and an extra garlic sauce. Cut into 8 slices, please. It’s my first time here!');
  });

  it('checks the sides you hand over', () => {
    const p = built({ drinks: {}, sides: { wedges: 1, 'dip-garlic': 1 } });
    expect(gradeOrder(p, withSides).stars).toBe(3);
    expect(gradeOrder(built({ drinks: {}, sides: { wedges: 1 } }), withSides).mistake).toBe('Where is my extra garlic sauce?');
    expect(gradeOrder(built({ drinks: {}, sides: { wedges: 1, 'dip-garlic': 1, wings: 1 } }), withSides).mistake).toBe('I didn’t order chicken wings.');
  });

  it('answers questions about sides without mixing them up with the pizza sauce', () => {
    expect(replyTo(withSides, 'any sides?', []).text).toBe('Potato wedges and an extra garlic sauce, please.');
    expect(replyTo(withSides, 'do you want wedges?', []).text).toBe('Yes, potato wedges, please!');
    expect(replyTo(withSides, 'extra bbq dip?', []).text).toBe('No extra BBQ sauce, thanks. Just potato wedges and an extra garlic sauce.');
    expect(replyTo(withSides, 'which sauce on the pizza?', []).text).toBe('BBQ sauce, please.');
  });

  it('prices sides into the order', () => {
    // 18.50 order − cola 2 + wedges 3.50 + garlic dip 0.75
    expect(ticketPrice(withSides)).toBe(20.75);
  });
});

describe('the new pizza on the chalkboard', () => {
  it('some customers order it by name, with its full recipe on the ticket', () => {
    const rnd = seeded(11);
    const specials = Array.from({ length: 200 }, (_, i) => generateTicket(1, rnd, `t${i}`)).filter((t) => t.special);
    expect(specials.length).toBeGreaterThan(15);
    const t = specials[0];
    expect(t.special).toBe('The Pool Party');
    expect([t.size, t.crust, t.sauce, t.cheese]).toEqual(['L', 'thin', 'pesto', 'regular']);
    expect(Object.keys(t.toppings)).toEqual(['tomato', 'spinach', 'feta', 'chili-flakes']);
    expect(ticketSpeech({ ...t, kind: 'counter', drinks: {}, sides: {}, firstVisit: false })).toMatch(/^Hi! Can I get The Pool Party, that new one on the chalkboard\? (Cut it in 4 big slices!|Cut into [68] slices, please\.)$/);
  });
});

describe('customers coming in', () => {
  it('a different number of customers each day, never fewer than 3', async () => {
    const { customersToday } = await import('../src/game/shop');
    const seen = new Set<number>();
    for (let i = 0; i < 8; i++) seen.add(customersToday(5, () => i / 8 + 0.01));
    expect(seen.size).toBeGreaterThan(2);
    expect(Math.min(...seen)).toBeGreaterThanOrEqual(3);
    expect(customersToday(3, () => 0)).toBe(3);
  });
  it('people come in one or two at a time, and never more than are left', async () => {
    const { arrivalGroup } = await import('../src/game/shop');
    expect(arrivalGroup(5, () => 0.1)).toBe(2);
    expect(arrivalGroup(5, () => 0.9)).toBe(1);
    expect(arrivalGroup(1, () => 0.1)).toBe(1);
    expect(arrivalGroup(0, () => 0.1)).toBe(0);
  });
  it('the next customer comes quickly when the shop is empty and slowly when it is full', async () => {
    const { arrivalGap, MAX_IN_SHOP } = await import('../src/game/shop');
    expect(arrivalGap(0, () => 1)).toBeLessThanOrEqual(4);
    expect(arrivalGap(MAX_IN_SHOP, () => 0)).toBeGreaterThanOrEqual(16);
    expect(arrivalGap(2, () => 0.5)).toBeGreaterThan(arrivalGap(0, () => 0.5));
  });
});

describe('order numbers', () => {
  it('count up to 99 and start again at 1', async () => {
    const { nextOrderNo } = await import('../src/game/shop');
    expect(nextOrderNo(25)).toBe(26);
    expect(nextOrderNo(99)).toBe(1);
    expect(nextOrderNo(0)).toBe(1);
  });
  it('hears the player calling a number', async () => {
    const { calledNumber } = await import('../src/game/shop');
    expect(calledNumber('Number 26!')).toBe(26);
    expect(calledNumber('number 26, your pizza is ready')).toBe(26);
    expect(calledNumber('#7')).toBe(7);
    expect(calledNumber('No. 12 please')).toBe(12);
    expect(calledNumber('order 41 is ready')).toBe(41);
    expect(calledNumber('26!')).toBe(26);
    expect(calledNumber('I have 2 cats')).toBeNull();
    expect(calledNumber('hey you’re my neighbor!')).toBeNull();
  });
});
