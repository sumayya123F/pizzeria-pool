import { describe, expect, it } from 'vitest';
import { replyTo, slicesFor, ticketSpeech, type Ticket } from '../src/game/shop';
import { applyEffects, effectNote, hashOf, isGibberish, SORRY_BONUS, WAIT_COST, type TalkContext, type TalkEffect } from '../src/game/talk';
import type { MenuPizza } from '../src/game/menu';
import { seeded } from '../src/lib/svg';

const ticket = (o: Partial<Ticket> = {}): Ticket => ({
  id: 't1', name: 'Rosa', kind: 'counter', size: 'L', crust: 'thin', sauce: 'bbq', cheese: 'regular',
  toppings: { chicken: 1, 'red-onion': 1 }, drinks: { cola: 1 }, patience: 80,
  look: { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 0, shirt: '#3B6FB6' }, vague: [], pays: 'cash', sides: {}, firstVisit: false, slices: 8, ...o,
});
const onTheGo: MenuPizza = { id: 'm-go', name: 'Pizza on the Go', size: 'M', crust: 'classic', sauce: 'tomato', cheese: 'extra', toppings: { ham: 1, corn: 2 }, price: 13, created: 5 };
const ctx: TalkContext = { menu: [onTheGo], special: 'hawaiian' };
const ids = Array.from({ length: 60 }, (_, i) => `t${i}`);
const switchOf = (effects?: TalkEffect[]) => effects?.find((e) => e.kind === 'switch') as Extract<TalkEffect, { kind: 'switch' }> | undefined;

describe('the three things the player wanted to say', () => {
  it('"hey you’re my neighbor!" gets a warm, natural answer', () => {
    const r = replyTo(ticket(), 'hey you’re my neighbor!', [], ctx);
    expect(r.text).toMatch(/neighbour/i);
    expect(r.text).not.toMatch(/Can I get|understand|just here for a pizza/);
    expect(r).toMatchObject({ learned: [], cost: 0 });
    expect(r.effects).toBeUndefined();
  });

  it('"do you want to try our new pizza Pizza on the Go?" makes them consider it', () => {
    const outcomes = ids.map((id) => replyTo(ticket({ id }), 'do you want to try our new pizza Pizza on the Go?', [], ctx));
    for (const r of outcomes) {
      expect(r.text).toMatch(/Pizza on the Go|next time|happy with mine/i);
      expect(r.cost).toBe(0);
    }
    const took = outcomes.filter((r) => switchOf(r.effects));
    expect(took.length).toBeGreaterThan(ids.length / 2); // menu pizzas are popular
    expect(took.length).toBeLessThan(ids.length); // …but not everyone switches
  });

  it('"sorry! Tiramisu is finish! You could cancel it or just wait" lets them decide', () => {
    const say = 'sorry! Tiramisu is finish! You could cancel it or just wait until it’s ready';
    const kinds = new Set<string>();
    for (const id of ids) {
      const r = replyTo(ticket({ id, sides: { tiramisu: 1, wedges: 1 } }), say, [], ctx);
      expect(r.effects).toHaveLength(1);
      const e = r.effects![0];
      kinds.add(e.kind);
      if (e.kind === 'drop') {
        expect(e).toEqual({ kind: 'drop', what: 'side', id: 'tiramisu' });
        expect(r.text).toMatch(/tiramisu/);
      } else {
        expect(e).toEqual({ kind: 'patience', delta: -WAIT_COST });
        expect(r.text).toMatch(/wait/i);
      }
      expect(r.text).not.toMatch(/potato wedges/); // no side questions answered by accident
    }
    expect(kinds).toEqual(new Set(['drop', 'patience']));
  });
});

describe('gibberish or real words', () => {
  it('spots keyboard mash', () => {
    for (const s of ['hbjhebfcljhbdk jh', 'asdfgh', 'qwerty', 'xkcd zzzqqq', 'jjjjkkk', 'fghfgh dfgdfg']) {
      expect(isGibberish(s), s).toBe(true);
      expect(replyTo(ticket(), s, [], ctx).text, s).toMatch(/didn’t catch that/);
    }
  });

  it('short words, laughs, emoji and names are fine', () => {
    for (const s of ['ok', 'yay', 'lol', 'hmm', 'hahaha', 'wowww', '😀', '👍👍', 'Sam', 'Juniper!', 'pikachu', 'blah blah', 'k', 'ty', 'pls', 'omg']) {
      expect(isGibberish(s), s).toBe(false);
      const r = replyTo(ticket(), s, [], ctx);
      expect(r.text, s).not.toMatch(/didn’t catch|Can you ask about|just here for a pizza/);
      expect(r.cost).toBe(0);
    }
    expect(replyTo(ticket(), 'Sam', [], ctx).text).toBe('Nice to meet you, Sam! I’m Rosa.');
  });

  it('a bit of mash next to real words still gets an answer', () => {
    const r = replyTo(ticket({ vague: ['size'] }), 'sdfkjh what size?', [], ctx);
    expect(r.learned).toEqual(['size']);
  });
});

describe('mixed sentences', () => {
  it('answers small talk and the order question together', () => {
    const r = replyTo(ticket({ vague: ['size'] }), 'hey neighbour! what size do you want?', [], ctx);
    expect(r.text).toMatch(/neighbour/i);
    expect(r.text).toMatch(/large/);
    expect(r).toMatchObject({ learned: ['size'], cost: 3 });
  });

  it('offers and questions in one go use the new order', () => {
    const t = ticket({ id: 'x', vague: ['size', 'drinks'] });
    const r = ids.map((id) => replyTo({ ...t, id }, 'how about Pizza on the Go? and any drinks?', [], ctx)).find((x) => switchOf(x.effects))!;
    expect(r.learned).toEqual(['drinks']);
    expect(r.text).toMatch(/cola/);
  });

  it('greets back when greeted with small talk', () => {
    expect(replyTo(ticket(), 'hello! how are you?', [], ctx).text).toMatch(/^Hi! /);
  });
});

describe('small talk', () => {
  const party = ticket({ party: [ticket().look, ticket().look] });
  const cases: [string, RegExp, Ticket?][] = [
    ['how are you?', /great|good/i],
    ['you look familiar, I know you!', /friend|remember|thought so/i],
    ['my friend told me about your pizza', /hi|word gets around|found this place/i],
    ['I love your hair', /cut|took ages/],
    ['nice shirt!', /shirt|picked it/],
    ['you have a lovely smile', /smiling/],
    ['what a cool name', /Rosa is a good name/],
    ['nice weather today, isn’t it?', /weather|out today|sunny/i],
    ['it’s raining so much', /pouring|soaked/],
    ['tell me a joke', /\?.*!/],
    ['knock knock', /^Who’s there\?$/],
    ['what’s your name?', /^I’m Rosa!/],
    ['how old are you?', /old enough|secret/i],
    ['where do you live?', /corner|road|park/],
    ['do you go to school?', /school|favourites|spelling/],
    ['what do you do for work?', /library|lunch|firefighter/],
    ['what are your hobbies?', /drawing|football|blocks|comics/],
    ['do you have a pet?', /cat|dog|puppy|goldfish/],
    ['what’s your favourite pizza?', /grilled chicken/],
    ['welcome to Pizzeria Pool!', /back|love this place/],
    ['welcome to Pizzeria Pool!', /first time/, ticket({ firstVisit: true })],
    ['have a nice day!', /you too|next time/i],
    ['bye bye', /you too|next time|be back/i],
    ['are you hungry?', /hungry|whole pizza/i],
    ['is this your family?', /just me/i],
    ['is this your family?', /table for 3|3 hungry/, party],
    ['table for 3?', /Yes, a table for 3/, party],
    ['table for five?', /Actually, we’re 3!/, party],
    ['my name is Leo', /^Nice to meet you, Leo! I’m Rosa\.$/],
    ['I like dinosaurs', /./],
    ['do you like trains?', /./],
    ['you are so funny', /thank|sweet/i],
    ['you’re my best friend!', /friend|happy/i],
    ['my mum says hi', /hi back/i],
    ['what is 2 plus 3?', /It’s 5/],
  ];
  for (const [say, re, t] of cases) {
    it(`"${say}"`, () => {
      const r = replyTo(t ?? ticket(), say, [], ctx);
      expect(r.text).toMatch(re);
      expect(r.text).not.toMatch(/Can you ask about|just here for a pizza|didn’t catch/);
      expect(r.text.length).toBeLessThan(140);
      expect(r.cost).toBe(0);
    });
  }

  it('picks replies by ticket and text, so they vary but stay the same each time', () => {
    const a = replyTo(ticket(), 'how are you?', [], ctx).text;
    expect(replyTo(ticket(), 'how are you?', [], ctx).text).toBe(a);
    const all = new Set(ids.map((id) => replyTo(ticket({ id }), 'how are you?', [], ctx).text));
    expect(all.size).toBeGreaterThan(1);
  });

  it('regulars talk like themselves', () => {
    const pip = ticket({ name: 'Little Pip', regular: 'pip', usual: true });
    expect(replyTo(pip, 'how old are you?', [], ctx).text).toMatch(/eight/);
    expect(replyTo(pip, 'what’s your name?', [], ctx).text).toMatch(/It’s me, Little Pip/);
    expect(replyTo(ticket({ regular: 'luna', kind: 'delivery' }), 'hi neighbour', [], ctx).text).toMatch(/blue house/);
    expect(replyTo(ticket({ regular: 'theo' }), 'nice to see you again', [], ctx).text).toMatch(/Ahoy/);
    expect(replyTo(pip, 'what’s your favourite pizza?', [], ctx).text).toBe('My usual, of course!');
  });

  it('favourite pizza is the one they ordered', () => {
    expect(replyTo(ticket({ special: 'Margherita' }), 'what’s your favourite pizza?', [], ctx).text).toBe('Margherita! That’s why I ordered it.');
  });

  it('saying sorry for the wait gives a little patience, once', () => {
    const r = replyTo(ticket(), 'sorry for the wait!', [], ctx);
    expect(r.effects).toEqual([{ kind: 'patience', delta: SORRY_BONUS }]);
    expect(r.cost).toBe(0);
    const again = replyTo(ticket(), 'sorry for the wait!', [], { ...ctx, earlier: ['sorry about the wait'] });
    expect(again.effects).toBeUndefined();
    expect(again.text).toMatch(/./);
  });

  it('plays along with knock-knock jokes', () => {
    expect(replyTo(ticket(), 'Knock knock!', [], ctx).text).toBe('Who’s there?');
    expect(replyTo(ticket(), 'Lettuce', [], { ...ctx, earlier: ['Knock knock!'] }).text).toBe('Lettuce who?');
    expect(replyTo(ticket(), 'Lettuce in, it’s cold out here!', [], { ...ctx, earlier: ['Knock knock!', 'Lettuce'] }).text).toMatch(/Ha|Hehe/);
  });

  it('still says hello with the order, thanks you and repeats it', () => {
    expect(replyTo(ticket(), 'hello', [], ctx).text).toBe(`Hi there! ${ticketSpeech(ticket()).replace(/^Hi! /, '')}`);
    expect(replyTo(ticket(), 'thanks!', [], ctx).text).toBe('You’re welcome!');
    expect(replyTo(ticket(), 'what pizza do you want?', [], ctx).text).toMatch(/^Sure! Can I get a large thin crust pizza/);
    expect(replyTo(ticket(), 'nice to see you again', [], ctx).text).not.toMatch(/Can I get/);
  });
});

describe('offering another pizza', () => {
  it('switches the whole order when they say yes', () => {
    const t = ticket({ vague: ['size', 'crust', 'drinks'], sides: { wedges: 1 }, houseId: 'h3', kind: 'delivery', usual: false });
    const r = ids.map((id) => replyTo({ ...t, id }, 'do you want to try our new pizza Pizza on the Go?', [], ctx)).find((x) => switchOf(x.effects))!;
    const next = switchOf(r.effects)!.ticket;
    expect(next).toMatchObject({
      size: 'M', crust: 'classic', sauce: 'tomato', cheese: 'extra', toppings: { ham: 1, corn: 2 }, special: 'Pizza on the Go', menuItem: 'm-go',
      drinks: { cola: 1 }, sides: { wedges: 1 }, kind: 'delivery', name: 'Rosa', houseId: 'h3', vague: ['drinks'],
    });
    expect(next.slices).toBe(slicesFor('M', seeded(hashOf(next.id + 'Pizza on the Go')))); // a sensible count for the size
    expect([6, 8]).toContain(next.slices);
    expect(next.daily).toBeUndefined();
    expect(ticketSpeech(next)).toMatch(/Pizza on the Go,? from your menu/);
    expect(applyEffects(t, r.effects).ticket).toBe(next);
    expect(effectNote(r.effects)).toBe('Order changed: now Pizza on the Go.');
  });

  it('says no thanks sometimes, and keeps the order', () => {
    const r = ids.map((id) => replyTo(ticket({ id }), 'how about a Hawaiian?', [], ctx)).find((x) => !x.effects)!;
    expect(r.text).toMatch(/Hawaiian|next time|happy with mine/i);
  });

  it('accepts menu pizzas more often than plain presets, and plain orders switch more easily', () => {
    const rate = (say: string, o: Partial<Ticket> = {}) => ids.filter((id) => switchOf(replyTo(ticket({ id, ...o }), say, [], {}).effects)).length;
    const rateCtx = (say: string, o: Partial<Ticket> = {}) => ids.filter((id) => switchOf(replyTo(ticket({ id, ...o }), say, [], ctx).effects)).length;
    expect(rateCtx('want to try Pizza on the Go?')).toBeGreaterThan(rate('want to try the Meat Lovers?'));
    expect(rate('want to try the Meat Lovers?', { toppings: { ham: 1 } })).toBeGreaterThan(rate('want to try the Meat Lovers?', { special: 'Margherita' }));
    expect(rate('want to try the Meat Lovers?', { usual: true, regular: 'pip' })).toBeLessThan(ids.length * 0.35);
  });

  it('knows today’s special and the chalkboard pizza, even with typos', () => {
    const daily = ids.map((id) => switchOf(replyTo(ticket({ id }), 'would you like today’s special?', [], ctx).effects)).find(Boolean)!;
    expect(daily.ticket).toMatchObject({ special: 'Hawaiian', daily: true, toppings: { ham: 1, pineapple: 1 } });
    expect(daily.ticket.menuItem).toBeUndefined();
    const pool = ids.map((id) => switchOf(replyTo(ticket({ id }), 'want to try our new pizza?', [], {}).effects)).find(Boolean)!;
    expect(pool.ticket.special).toBe('The Pool Party');
    const margherita = ids.map((id) => switchOf(replyTo(ticket({ id }), 'how about a margarita pizza?', [], ctx).effects)).find(Boolean)!;
    expect(margherita.ticket).toMatchObject({ special: 'Margherita', size: 'M', cheese: 'extra' });
    // "our new pizza" means your newest menu pizza when you have one
    const mine = ids.map((id) => switchOf(replyTo(ticket({ id }), 'want to try our new pizza?', [], ctx).effects)).find(Boolean)!;
    expect(mine.ticket.special).toBe('Pizza on the Go');
  });

  it('asks what’s in a pizza it doesn’t know', () => {
    for (const say of ['would you like to try the Super Duper?', 'do you want to try my volcano pizza?']) {
      const r = replyTo(ticket(), say, [], ctx);
      expect(r.text).toMatch(/what’s (in|on) it/i);
      expect(r.effects).toBeUndefined();
    }
  });

  it('is happy when offered what they ordered, and can’t change a baked pizza', () => {
    expect(replyTo(ticket({ special: 'Pizza on the Go', menuItem: 'm-go' }), 'want Pizza on the Go?', [], ctx).text).toBe('That’s what I ordered! Yes, please!');
    for (const id of ids.slice(0, 10)) expect(replyTo(ticket({ id }), 'want to try Pizza on the Go?', [], { ...ctx, locked: true }).effects).toBeUndefined();
  });

  it('keeps ordinary yes/no questions working', () => {
    expect(replyTo(ticket(), 'do you want bbq chicken?', [], ctx).text).toBe('BBQ sauce, please. Yes, grilled chicken!');
    expect(replyTo(ticket({ vague: ['drinks'] }), 'do you want a drink?', [], ctx)).toMatchObject({ text: 'Yes! A cola, please.', learned: ['drinks'], cost: 3 });
    expect(replyTo(ticket(), 'would you like garlic bread?', [], ctx).text).toBe('No garlic bread, thanks.');
    expect(replyTo(ticket({ vague: ['size'] }), 'What size would you like?', [], ctx).learned).toEqual(['size']);
  });
});

describe('out of stock', () => {
  it('“That’s okay” when it wasn’t in the order', () => {
    for (const say of ['sorry, we don’t have wings', 'the tiramisu is sold out', 'we’re out of lemonade', 'no more pineapple, sorry']) {
      const r = replyTo(ticket(), say, [], ctx);
      expect(r.text, say).toBe('That’s okay, I didn’t order that.');
      expect(r.effects).toBeUndefined();
    }
  });

  it('drops a topping that ran out', () => {
    const r = replyTo(ticket(), 'sorry, we’re all out of red onion', [], ctx);
    expect(r.text).toMatch(/Okay, no red onion then\./);
    expect(r.effects).toEqual([{ kind: 'drop', what: 'topping', id: 'red-onion' }]);
    expect(applyEffects(ticket(), r.effects).ticket.toppings).toEqual({ chicken: 1 });
    expect(effectNote(r.effects)).toBe('Order changed: no red onion.');
    // once the pizza is made it doesn't matter
    expect(replyTo(ticket(), 'sorry, we’re all out of red onion', [], { ...ctx, locked: true }).effects).toBeUndefined();
  });

  it('understands lots of ways to say it', () => {
    const t = ticket({ sides: { 'garlic-bread': 1 } });
    for (const say of ['garlic bread is finished', 'Garlic bread is finish!', 'sorry, the garlic bread is all gone', 'we ran out of garlic bread', 'no more garlic bread', 'we dont have any garlic bread left', 'the garlic bread is sold out']) {
      const r = replyTo(t, say, [], ctx);
      expect(r.effects, say).toHaveLength(1);
      expect(r.text, say).not.toMatch(/Yes, garlic bread|didn’t order/);
    }
  });

  it('honours a hint to cancel or to wait', () => {
    const t = ticket({ sides: { tiramisu: 1 } });
    for (const id of ids.slice(0, 20)) {
      expect(replyTo({ ...t, id }, 'sorry, tiramisu is sold out, I’ll cancel it', [], ctx).effects).toEqual([{ kind: 'drop', what: 'side', id: 'tiramisu' }]);
      expect(replyTo({ ...t, id }, 'tiramisu is finished, it’ll be ready in a few minutes', [], ctx).effects).toEqual([{ kind: 'patience', delta: -WAIT_COST }]);
    }
  });

  it('swaps for something else when offered', () => {
    const say = 'we’re out of cola, can I give you lemonade instead?';
    const rs = ids.map((id) => replyTo(ticket({ id, drinks: { cola: 2 } }), say, [], ctx));
    const swap = rs.find((r) => r.effects?.[0].kind === 'swap')!;
    expect(swap.effects).toEqual([{ kind: 'swap', what: 'drink', from: 'cola', to: 'lemonade' }]);
    expect(swap.text).toMatch(/lemonade/i);
    expect(applyEffects(ticket({ drinks: { cola: 2 } }), swap.effects).ticket.drinks).toEqual({ lemonade: 2 });
    expect(effectNote(swap.effects)).toBe('Order changed: fresh lemonade instead of cola.');
    // the rest drop it instead
    for (const r of rs) expect(['swap', 'drop']).toContain(r.effects?.[0].kind);
    expect(rs.filter((r) => r.effects?.[0].kind === 'swap').length).toBeGreaterThan(ids.length / 2);
  });

  it('a sorry-for-the-wait in the same message still counts', () => {
    const r = replyTo(ticket({ id: 'q', sides: { wings: 1 } }), 'sorry for the wait! we have no more wings, you could cancel them', [], ctx);
    expect(r.effects).toContainEqual({ kind: 'patience', delta: SORRY_BONUS });
    expect(r.effects).toContainEqual({ kind: 'drop', what: 'side', id: 'wings' });
  });
});

describe('applyEffects', () => {
  it('applies effects in order', () => {
    const t = ticket({ sides: { wings: 1, cannoli: 1 } });
    const { ticket: next, patience } = applyEffects(t, [
      { kind: 'drop', what: 'side', id: 'wings' }, { kind: 'swap', what: 'drink', from: 'cola', to: 'water' }, { kind: 'patience', delta: 5 }, { kind: 'patience', delta: -6 },
    ]);
    expect(next.sides).toEqual({ cannoli: 1 });
    expect(next.drinks).toEqual({ water: 1 });
    expect(patience).toBe(-1);
    expect(t.sides).toEqual({ wings: 1, cannoli: 1 }); // pure
    expect(applyEffects(t).ticket).toBe(t);
  });
});

describe('never nags', () => {
  it('no reply ever tells the player what to ask', () => {
    const says = [
      'hey', 'hey you’re my neighbor!', 'what', '?', '...', 'I have a dog', 'do you like trains?', 'the sky is blue', 'banana', 'hbjhebfcljhbdk jh', 'sorry', 'yes', 'no',
      'is it cold?', 'can you dance?', 'are you a robot?', 'my mum says hi', 'we are closing soon', 'what is 2 plus 2?', 'do you want to try something?', '12345', 'Captain!',
    ];
    const tickets = [ticket(), ticket({ id: 'b', vague: ['size', 'crust', 'drinks'] }), ticket({ id: 'c', regular: 'nonna', usual: true, name: 'Nonna Gina' }), ticket({ id: 'd', party: [ticket().look] })];
    for (const t of tickets) {
      for (const say of says) {
        const r = replyTo(t, say, [], ctx);
        expect(r.text, say).not.toMatch(/Can you ask about|just here for a pizza|size, crust or drinks/);
        expect(r.text.length, say).toBeGreaterThan(0);
      }
    }
  });
});
