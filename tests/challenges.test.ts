import { describe, expect, it } from 'vitest';
import {
  BUDGET, castVotes, dashRoad, emptyBasket, EXTRAS, GOODS, harmonyScore, ingredientScore, makeBake, missing, ovenScore, pickDiners, pickQuiz,
  QUESTIONS_PER_GAME, quizPoints, rank, RIVALS, rivalBake, spent, tally, timingScore, tossScore, type Basket,
} from '../src/challenges/logic';
import { seeded } from '../src/lib/svg';

const premium = (): Basket => ({ goods: Object.fromEntries(GOODS.filter((g) => g.tier === 2).map((g) => [g.slot, g.id])), extras: [] });
const basic = (): Basket => ({ goods: Object.fromEntries(GOODS.filter((g) => g.tier === 1).map((g) => [g.slot, g.id])), extras: [] });

describe('market', () => {
  it('knows what is still missing', () => {
    expect(missing(emptyBasket())).toHaveLength(5);
    expect(missing(basic())).toEqual([]);
  });
  it('totals the basket', () => {
    expect(spent(basic())).toBe(9);
    expect(spent(premium())).toBe(18);
    expect(spent({ ...premium(), extras: ['basil'] })).toBe(19);
  });
  it('premium everything fits the budget with room for toppings', () => {
    expect(BUDGET - spent(premium())).toBeGreaterThanOrEqual(5);
  });
  it('better ingredients score higher', () => {
    expect(ingredientScore(basic().goods)).toBe(45);
    expect(ingredientScore(premium().goods)).toBe(100);
  });
  it('a few toppings beat none or too many', () => {
    expect(harmonyScore(['basil', 'mushrooms', 'pepperoni'])).toBeGreaterThan(harmonyScore([]));
    expect(harmonyScore(['basil', 'mushrooms', 'pepperoni'])).toBeGreaterThan(harmonyScore(EXTRAS.slice(0, 5).map((e) => e.id)));
  });
});

describe('craft scoring', () => {
  it('timing is best on target', () => {
    expect(timingScore(0, 0.3)).toBe(100);
    expect(timingScore(0.3, 0.3)).toBe(0);
    expect(timingScore(-0.15, 0.3)).toBe(50);
  });
  it('the oven rewards golden and punishes burnt', () => {
    expect(ovenScore(79)).toBe(100);
    expect(ovenScore(100)).toBeLessThan(15);
    expect(ovenScore(30)).toBeLessThan(ovenScore(70));
  });
  it('the dough is best caught flat', () => {
    expect(tossScore(0)).toBe(100);
    expect(tossScore(180)).toBe(100);
    expect(tossScore(90)).toBe(0);
    expect(tossScore(-4)).toBeGreaterThan(85);
  });
  it('quiz: right and quick beats right and slow; wrong is zero', () => {
    expect(quizPoints(true, 1)).toBeGreaterThan(quizPoints(true, 10));
    expect(quizPoints(false, 1)).toBe(0);
    expect(quizPoints(true, 0) * QUESTIONS_PER_GAME).toBeCloseTo(100, 5);
  });
});

describe('bake-off', () => {
  it('rivals always buy all five essentials and a few toppings', () => {
    for (const r of RIVALS) for (let s = 1; s <= 20; s++) {
      const b = rivalBake(r, seeded(s));
      expect(Object.keys(b.goods)).toHaveLength(5);
      expect(b.extras.length).toBeGreaterThanOrEqual(2);
      expect(b.q).toBeGreaterThanOrEqual(0);
      expect(b.q).toBeLessThanOrEqual(100);
    }
  });
  it('every customer casts one vote for a chef in the contest', () => {
    const rnd = seeded(3);
    const me = makeBake('you', 'You', { ...premium(), extras: ['basil', 'mushrooms', 'pepperoni'] }, 90, 95);
    const bakes = [me, ...RIVALS.map((r) => rivalBake(r, rnd))];
    const votes = castVotes(bakes, pickDiners(rnd), rnd);
    expect(votes).toHaveLength(7);
    for (const v of votes) { expect(bakes.map((b) => b.chefId)).toContain(v.winner); expect(v.line).toMatch(/best baking chef/); }
    const st = tally(votes, bakes);
    expect(st.reduce((s, x) => s + x.score, 0)).toBe(7);
    expect(st[0].score).toBeGreaterThanOrEqual(st[1].score);
  });
  it('a great bake usually wins and a terrible one usually loses', () => {
    let great = 0;
    let awful = 0;
    for (let s = 1; s <= 200; s++) {
      const rnd = seeded(s);
      const rivals = RIVALS.map((r) => rivalBake(r, rnd));
      const good = makeBake('you', 'You', { ...premium(), extras: ['basil', 'mushrooms', 'pepperoni'] }, 96, 98);
      const bad = makeBake('you', 'You', basic(), 20, 8);
      const diners = pickDiners(rnd);
      if (tally(castVotes([good, ...rivals], diners, rnd), [good, ...rivals])[0].id === 'you') great++;
      if (tally(castVotes([bad, ...rivals], diners, rnd), [bad, ...rivals])[0].id === 'you') awful++;
    }
    expect(great).toBeGreaterThan(120);
    expect(awful).toBeLessThan(15);
  });
});

describe('other challenges', () => {
  it('ranks the player among the rivals, best first', () => {
    const st = rank({ name: 'You', score: 99 }, RIVALS, seeded(1));
    expect(st).toHaveLength(4);
    expect(st[0].id).toBe('you');
    for (let i = 1; i < st.length; i++) expect(st[i - 1].score).toBeGreaterThanOrEqual(st[i].score);
  });
  it('a decent player (about 80) beats every rival most of the time', () => {
    let wins = 0;
    for (let s = 1; s <= 300; s++) if (rank({ name: 'You', score: 80 }, RIVALS, seeded(s))[0].id === 'you') wins++;
    expect(wins).toBeGreaterThan(200);
  });
  it('quiz has no duplicate options and always includes the answer', () => {
    const q = pickQuiz(seeded(5));
    expect(q).toHaveLength(QUESTIONS_PER_GAME);
    for (const x of q) { expect(new Set(x.options).size).toBe(x.options.length); expect(x.options).toContain(x.answer); }
  });
  it('the delivery road is reproducible and has boxes to collect', () => {
    const a = dashRoad(seeded(9));
    expect(a).toEqual(dashRoad(seeded(9)));
    expect(a.filter((t) => t.kind === 'box').length).toBeGreaterThan(6);
  });
});
