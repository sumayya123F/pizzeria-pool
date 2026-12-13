import { describe, expect, it } from 'vitest';
import { canAddPantry, dashRoad, makeBlindTest, partyResults, pickMysteryBasket, pickQuiz, readBake, seeded01, type PartyEntry } from '../src/challenges/logic';

const GOODS = { flour: 'flour-2', salt: 'salt-1', yeast: 'yeast-2', tomatoes: 'tomatoes-2', cheese: 'cheese-1' };

describe('challenges with friends', () => {
  it('gives everyone the same quiz, road, basket and blind test from the round seed', () => {
    for (const seed of [1, 42, 123456789]) {
      expect(pickQuiz(seeded01(seed))).toEqual(pickQuiz(seeded01(seed)));
      expect(dashRoad(seeded01(seed))).toEqual(dashRoad(seeded01(seed)));
      expect(pickMysteryBasket(seeded01(seed))).toEqual(pickMysteryBasket(seeded01(seed)));
      expect(makeBlindTest(seeded01(seed))).toEqual(makeBlindTest(seeded01(seed)));
    }
    expect(pickQuiz(seeded01(1))).not.toEqual(pickQuiz(seeded01(2)));
  });

  it('ranks score games by score', () => {
    const { list, votes } = partyResults('taste', 5, [
      { id: 'b', name: 'Bob', score: 61.4 }, { id: 'a', name: 'Ana', score: 88 }, { id: 'c', name: 'Cy', score: 12, extra: 'x' },
    ]);
    expect(list.map((s) => [s.id, s.score])).toEqual([['a', 88], ['b', 61], ['c', 12]]);
    expect(votes).toEqual([]);
  });

  it('judges baking the same way on every device, whatever order results arrived in', () => {
    const entries: PartyEntry[] = [
      { id: 'p1', name: 'Ana', score: 0, bk: { g: GOODS, x: ['basil', 'parmesan', 'mushrooms'], k: 90, o: 95 } },
      { id: 'p2', name: 'Bob', score: 0, bk: { g: { ...GOODS, cheese: 'cheese-2' }, x: ['pineapple'], k: 40, o: 30 } },
      { id: 'p3', name: 'Cy', score: 0, bk: { g: GOODS, x: ['jalapenos', 'corn'], k: 70, o: 80 } },
    ];
    const a = partyResults('bake', 99, entries);
    const b = partyResults('bake', 99, [...entries].reverse());
    expect(a).toEqual(b);
    expect(a.votes).toHaveLength(7);
    expect(a.list.reduce((s, x) => s + x.score, 0)).toBe(7);
    expect(a.list.map((s) => s.id).sort()).toEqual(['p1', 'p2', 'p3']);
  });

  it('refuses pizzas that break the rules', () => {
    expect(readBake('bake', 1, 'x', 'X', { g: { ...GOODS, cheese: 'flour-1' }, x: [], k: 50, o: 50 })).toBeNull(); // wrong aisle
    expect(readBake('bake', 1, 'x', 'X', { g: { flour: 'flour-2' }, x: [], k: 50, o: 50 })).toBeNull(); // missing goods
    const ok = readBake('bake', 1, 'x', 'X', { g: GOODS, x: ['basil', 'basil', 'nope', 'corn'], k: 500, o: -3 })!;
    expect(ok.extras).toEqual(['basil', 'corn']);
    expect(ok.knead).toBe(100);
    expect(ok.oven).toBe(0);
    // mystery basket: the shared basket is always used, pantry picks must fit the budget
    const seed = 777;
    const basket = pickMysteryBasket(seeded01(seed));
    const m = readBake('basket', seed, 'x', 'X', { x: ['parmesan', 'sausage', 'pepperoni', ...basket], o: 80 })!;
    expect(m.extras.slice(0, 3)).toEqual(basket);
    const picks = m.extras.slice(3);
    expect(picks.length).toBeLessThanOrEqual(2);
    expect(picks.every((p, i) => canAddPantry(picks.slice(0, i), p))).toBe(true);
  });
});
