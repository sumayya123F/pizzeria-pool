import { describe, expect, it } from 'vitest';
import {
  BUDGET, castVotes, dashRoad, emptyBasket, EXTRAS, GOODS, harmonyScore, ingredientScore, makeBake, missing, ovenScore, pickDiners, pickQuiz,
  QUESTIONS_PER_GAME, quizPoints, rank, RIVALS, rivalBake, spent, tally, timingScore, tossScore, type Basket,
  bestPantry, BLIND_MIN_GAP, BLIND_OPTIONS, BLIND_ROUNDS, blindPoints, blindProfile, blindStandings, canAddPantry, CHALLENGE_IDS,
  makeBlindRound, makeBlindTest, makeMysteryBake, MYSTERY_SIZE, mysteryHarmony, PANTRY_BUDGET, PANTRY_PICKS, pantryCost, pantryFor,
  pantryOptions, pairNotes, pickMysteryBasket, rivalGuess, rivalMystery, sanitizeCabinet, tasteGap,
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

describe('trophy cabinet', () => {
  it('old saves from before the new games still load, and new games start at zero', () => {
    const old = { wins: { bake: 2, dash: 1 }, played: { bake: 5, toss: 3, taste: 1, dash: 2 }, best: { bake: 6, toss: 88 } };
    const c = sanitizeCabinet(old);
    expect(c.wins).toEqual({ bake: 2, dash: 1 });
    expect(c.played.toss).toBe(3);
    expect(c.best.basket).toBeUndefined();
    expect(c.played.blind).toBeUndefined();
  });
  it('shrugs off empty, broken or strange saves', () => {
    for (const raw of [null, undefined, 42, 'x', [], {}, { wins: 'lots', played: null }]) {
      expect(sanitizeCabinet(raw)).toEqual({ wins: {}, played: {}, best: {} });
    }
    const c = sanitizeCabinet({ wins: { bake: -1, toss: 'two', taste: NaN, nope: 4, blind: 3 }, best: { basket: 5.6 } });
    expect(c.wins).toEqual({ blind: 3 });
    expect(c.best).toEqual({ basket: 6 });
  });
  it('knows all six games', () => {
    expect(CHALLENGE_IDS).toEqual(['bake', 'toss', 'taste', 'dash', 'basket', 'blind']);
  });
});

describe('mystery basket', () => {
  it('hands out three different toppings, the same for a given seed', () => {
    for (let s = 1; s <= 50; s++) {
      const b = pickMysteryBasket(seeded(s));
      expect(b).toHaveLength(MYSTERY_SIZE);
      expect(new Set(b).size).toBe(MYSTERY_SIZE);
      expect(b).toEqual(pickMysteryBasket(seeded(s)));
      expect(pantryFor(b).some((e) => b.includes(e.id))).toBe(false);
    }
  });
  it('the pantry allows at most two picks within the budget', () => {
    expect(canAddPantry([], 'parmesan')).toBe(true);
    expect(canAddPantry(['parmesan'], 'parmesan')).toBe(false);
    expect(canAddPantry(['parmesan'], 'basil')).toBe(true);
    expect(canAddPantry(['parmesan'], 'pineapple')).toBe(false); // 3 + 2 > 4
    expect(canAddPantry(['basil', 'corn'], 'chili-flakes')).toBe(false); // only two picks
    for (const p of pantryOptions(['pineapple', 'chili-flakes', 'basil'])) {
      expect(p.length).toBeLessThanOrEqual(PANTRY_PICKS);
      expect(pantryCost(p)).toBeLessThanOrEqual(PANTRY_BUDGET);
    }
  });
  it('rewards famous pairings and punishes clashes', () => {
    expect(mysteryHarmony(['basil', 'parmesan', 'mushrooms'])).toBeGreaterThan(mysteryHarmony(['basil', 'pineapple', 'black-olives']));
    expect(mysteryHarmony(['pineapple', 'jalapenos', 'parmesan'])).toBeGreaterThan(mysteryHarmony(['pineapple', 'corn', 'basil']));
    expect(mysteryHarmony(['jalapenos', 'chili-flakes', 'pepperoni'])).toBeLessThan(55); // too much fire
  });
  it('a tricky basket can be rescued with good pantry picks', () => {
    const tricky = ['pineapple', 'chili-flakes', 'basil'];
    const plain = mysteryHarmony(tricky);
    expect(pairNotes(tricky).some((p) => p.score < 0)).toBe(true);
    expect(mysteryHarmony([...tricky, 'parmesan'])).toBeGreaterThan(plain + 10); // cheese glues the clash
    expect(mysteryHarmony([...tricky, 'corn'])).toBeLessThan(mysteryHarmony([...tricky, 'parmesan']) - 15); // more sugar does not help
    const best = bestPantry(tricky);
    expect(best.harmony).toBeGreaterThanOrEqual(mysteryHarmony([...tricky, 'parmesan']));
  });
  it('choices matter: the best picks beat the worst picks on every basket', () => {
    for (let s = 1; s <= 60; s++) {
      const b = pickMysteryBasket(seeded(s));
      const scores = pantryOptions(b).map((p) => mysteryHarmony([...b, ...p]));
      expect(Math.max(...scores)).toBeGreaterThan(Math.min(...scores));
      expect(bestPantry(b).harmony).toBe(Math.max(...scores));
    }
  });
  it('rivals use the whole basket and stay within the pantry rules', () => {
    for (const r of RIVALS) for (let s = 1; s <= 20; s++) {
      const b = pickMysteryBasket(seeded(s * 7));
      const bake = rivalMystery(r, b, seeded(s));
      for (const id of b) expect(bake.extras).toContain(id);
      const picks = bake.extras.slice(MYSTERY_SIZE);
      expect(picks.length).toBeLessThanOrEqual(PANTRY_PICKS);
      expect(pantryCost(picks)).toBeLessThanOrEqual(PANTRY_BUDGET);
      expect(bake.q).toBeGreaterThanOrEqual(0);
      expect(bake.q).toBeLessThanOrEqual(100);
    }
  });
  it('good picks and a golden bake usually win; clashing picks usually lose', () => {
    let good = 0;
    let bad = 0;
    for (let s = 1; s <= 200; s++) {
      const rnd = seeded(s);
      const b = pickMysteryBasket(rnd);
      const opts = pantryOptions(b);
      const worst = opts.reduce((a, c) => (mysteryHarmony([...b, ...c]) < mysteryHarmony([...b, ...a]) ? c : a));
      const rivals = RIVALS.map((r) => rivalMystery(r, b, rnd));
      const diners = pickDiners(rnd);
      const me = makeMysteryBake('you', 'You', b, bestPantry(b).picks, 95);
      const meh = makeMysteryBake('you', 'You', b, worst, 95);
      if (tally(castVotes([me, ...rivals], diners, rnd), [me, ...rivals])[0].id === 'you') good++;
      if (tally(castVotes([meh, ...rivals], diners, rnd), [meh, ...rivals])[0].id === 'you') bad++;
    }
    expect(good).toBeGreaterThan(120);
    expect(bad).toBeLessThan(good / 2);
  });
});

describe('blind taste test', () => {
  it('every slice has four different combos, one right answer, all clearly different in taste', () => {
    for (let s = 1; s <= 60; s++) {
      const test = makeBlindTest(seeded(s));
      expect(test).toHaveLength(BLIND_ROUNDS);
      for (const r of test) {
        expect(r.options).toHaveLength(BLIND_OPTIONS);
        expect(new Set(r.options.map((o) => [...o].sort().join())).size).toBe(BLIND_OPTIONS);
        expect(r.profile).toEqual(blindProfile(r.options[r.answer]));
        r.options.forEach((o, i) => { if (i !== r.answer) expect(tasteGap(blindProfile(o), r.profile)).toBeGreaterThanOrEqual(BLIND_MIN_GAP); });
        expect(r.hint).toMatch(/^You notice /);
      }
    }
  });
  it('slices get harder: two toppings early, three later', () => {
    expect(makeBlindRound(0, seeded(1)).options.every((o) => o.length === 2)).toBe(true);
    expect(makeBlindRound(4, seeded(1)).options.every((o) => o.length === 3)).toBe(true);
  });
  it('right and quick beats right and slow; wrong is zero; a perfect game is 100', () => {
    expect(blindPoints(true, 1)).toBeGreaterThan(blindPoints(true, 12));
    expect(blindPoints(false, 1)).toBe(0);
    expect(blindPoints(true, 0) * BLIND_ROUNDS).toBeCloseTo(100, 5);
  });
  it('rivals answer with the right number of options, and better chefs are right more often', () => {
    const right: Record<string, number> = {};
    for (let s = 1; s <= 300; s++) {
      const rnd = seeded(s);
      const round = makeBlindRound(s % BLIND_ROUNDS, rnd);
      for (const r of RIVALS) {
        const g = rivalGuess(r, round, rnd);
        expect(g.pick).toBeGreaterThanOrEqual(0);
        expect(g.pick).toBeLessThan(BLIND_OPTIONS);
        expect(g.correct).toBe(g.pick === round.answer);
        right[r.id] = (right[r.id] ?? 0) + (g.correct ? 1 : 0);
      }
    }
    expect(right.marco).toBeGreaterThan(right.bruno);
  });
  it('standings: best first, with the player winning ties', () => {
    const st = blindStandings({ name: 'Zoe', score: 60, right: 3 }, RIVALS.map((r, i) => ({ r, score: [60, 80, 20][i], right: 3 })));
    expect(st.map((x) => x.id)).toEqual(['yuki', 'you', 'marco', 'bruno']);
    expect(st[1]).toMatchObject({ name: 'Zoe', extra: '3/5 right' });
  });
});
