import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import {
  DRINKS, DRINK_IDS, EVENTS, LEVELS, REGULARS, complexity, eventOn, levelOf, levelPerks, levelProgress, makeOrder, nextLevel, openFor, orderBits, patienceFor, priceOf,
  regularOrder, specialOn, stepsFor, type CafeOrder, type OrderCtx,
} from '../src/cafe/menu';
import {
  artScore, doseScore, foamScore, freshMade, gradeOrder, grillScore, shotScore, steepScore, tampScore, tempScore, template, wasteOf, type Made,
} from '../src/cafe/grade';
import {
  CHALLENGES, challengeScore, closeDay, counterTime, dailyChallenge, dailySeed, doChore, fixMachine, isOver, recordChallenge, serveCounter, startChallenge, startDay,
  starsFor, summarise, takeOrder, tick, useStock, type Session,
} from '../src/cafe/day';
import { STICKERS, awardStickers, recordServe, recordWalkout, xpFor } from '../src/cafe/progress';
import { CAFE_KEY, START_SUPPLIES, cafeDay, freshCafe, loadCafe } from '../src/cafe/save';
import { SAVE_KEYS } from '../src/lib/account';
import { BUSINESS_BY } from '../src/businesses';
import { OWN_SHOPS } from '../src/game/town';
import { SHOP_NAMES, TOWN } from '../src/game/drive';
import { searchPlaces } from '../src/game/places';

const ctx = (level: number, o: Partial<OrderCtx> = {}): OrderCtx => ({ level, upgrades: [], season: 'summer', special: null, event: null, progress: 0.5, day: 3, ...o });

/** The perfect version of an order: what a great barista would make. */
function perfect(o: CafeOrder): Made {
  const d = o.drink, D = DRINKS[d.kind];
  const m = freshMade();
  m.cup = { size: d.kind === 'espresso' ? 'S' : d.size, toGo: o.toGo };
  if (D.steps.includes('grind')) { m.dose = 18; m.tamp = 0; m.shots = Array(Math.max(1, d.shots)).fill(27); }
  if (D.milk === 'steam') m.milk = { kind: d.milk, temp: 60, foam: D.foam ? (D.foam[0] + D.foam[1]) / 2 : 0 };
  if (D.milk === 'cold' || D.milk === 'splash') m.milk = { kind: d.milk, temp: 5, foam: 0, ice: D.milk === 'cold' };
  if (d.art) m.art = template(d.art);
  if (d.kind === 'hotchoc') m.choc = true;
  if (d.tea) m.tea = { kind: d.tea, steep: 3.5 + (d.tea === 'chamomile' ? 1 : 0) };
  if (d.fruits) m.blend = { fruits: d.fruits, ice: true, smooth: 100 };
  if (d.syrup) m.syrups = [d.syrup];
  m.toppings = [...d.toppings];
  if (o.toGo) { m.lid = true; if (o.nameOnCup) m.name = o.name; }
  if (o.food) m.food = { ...o.food, grill: 70 };
  return m;
}

describe('Latte Lagoon is a shop like the others', () => {
  it('is on the title screen, in town and in the account save', () => {
    expect(BUSINESS_BY.cafe.name).toBe('Latte Lagoon');
    expect(BUSINESS_BY.cafe.component).toBeTruthy();
    expect(OWN_SHOPS.Cafe).toBe('cafe');
    expect(SAVE_KEYS).toContain(CAFE_KEY);
    expect(cafeDay(JSON.stringify({ v: 2, day: 6 }))).toBe(6);
    expect(SHOP_NAMES.Cafe).toBe('Latte Lagoon');
    for (const q of ['coffee', 'latte lagoon', 'cappuccino', 'cafe', 'barista']) expect(searchPlaces(q, { from: TOWN.start }).hits[0]?.place.id, q).toBe('shop:Cafe');
  });
});

describe('Latte Lagoon orders', () => {
  it('only ask for what your level has unlocked', () => {
    const r = seeded(3);
    for (let level = 1; level <= 7; level++) {
      const open = openFor({ level, upgrades: [], season: 'summer' });
      for (let i = 0; i < 80; i++) {
        const o = makeOrder(ctx(level), i, r);
        expect(open.drinks).toContain(o.drink.kind);
        if (o.drink.art) expect(open.arts).toContain(o.drink.art);
        if (o.drink.syrup) expect(open.syrups).toContain(o.drink.syrup);
        for (const t of o.drink.toppings) expect(open.toppings).toContain(t);
        if (o.food) expect(open.foods).toContain(o.food.item);
        if (o.nameOnCup) expect(o.toGo && level >= 3).toBe(true);
        expect(o.says.length).toBeGreaterThan(10);
        expect(orderBits(o).length).toBeGreaterThan(1);
        expect(stepsFor(o)[0]).toBe('cup');
        expect(stepsFor(o)[stepsFor(o).length - 1]).toBe('finish');
      }
    }
    expect(openFor({ level: 1, upgrades: [], season: 'summer' }).drinks.sort()).toEqual(['espresso', 'latte', 'tea']);
    expect(openFor({ level: 4, upgrades: ['pastry'], season: 'winter' }).foods).toContain('croissant');
    expect(openFor({ level: 3, upgrades: [], season: 'winter' }).syrups).toEqual(['vanilla', 'caramel', 'peppermint']);
  });

  it('get harder through the day, over the days and the levels', () => {
    expect(complexity({ level: 1, progress: 0, day: 1 })).toBeLessThan(complexity({ level: 1, progress: 1, day: 1 }));
    expect(complexity({ level: 1, progress: 0.5, day: 1 })).toBeLessThan(complexity({ level: 5, progress: 0.5, day: 10 }));
    const avg = (level: number, progress: number, day: number) => { const r = seeded(1); let t = 0; for (let i = 0; i < 50; i++) t += patienceFor({ level, progress, day }, r); return t / 50; };
    expect(avg(1, 0, 1)).toBeGreaterThan(avg(1, 1, 1));
    expect(avg(1, 0.5, 1)).toBeGreaterThan(avg(6, 0.5, 12));
  });

  it('prices extras, oat milk, the special and food', () => {
    const base = makeOrder(ctx(1), 1, seeded(9));
    base.drink = { kind: 'latte', size: 'M', milk: 'whole', shots: 1, syrup: null, toppings: [], art: null }; base.food = null;
    expect(priceOf(base)).toBe(4);
    expect(priceOf({ ...base, drink: { ...base.drink, milk: 'oat', shots: 2, syrup: 'vanilla' } })).toBe(5.5);
    expect(priceOf(base, 'latte')).toBe(6);
    expect(priceOf({ ...base, food: { item: 'toastie', filling: 'cheese' } })).toBe(8);
  });

  it('regulars tell their story and then just ask for the usual', () => {
    const marlow = REGULARS[0];
    const first = regularOrder(marlow, 0, 1, seeded(1));
    expect(first.usual).toBe(false);
    expect(first.says).toContain(marlow.story[0]);
    const later = regularOrder(marlow, 2, 2, seeded(1));
    expect(later.usual).toBe(true);
    expect(later.says).toContain(marlow.story[2]);
    expect(later.says).toContain('The usual');
    expect(later.drink).toEqual(marlow.usual.drink);
  });
});

describe('Latte Lagoon grading each step', () => {
  it('grades the grind, tamp and shot timing', () => {
    expect(doseScore(18)).toBe(1);
    expect(doseScore(20)).toBeLessThan(1);
    expect(doseScore(19.4, true)).toBe(1);
    expect(doseScore(null)).toBe(0);
    expect(tampScore(0)).toBe(1);
    expect(tampScore(0.9)).toBeLessThan(0.2);
    expect(shotScore(27)).toBe(1);
    expect(shotScore(20)).toBeGreaterThan(0);
    expect(shotScore(20)).toBeLessThan(1);
    expect(shotScore(40)).toBe(0);
    expect(shotScore(10)).toBe(0);
  });
  it('grades milk temperature and foam, scalding is ruined', () => {
    expect(tempScore(60, [55, 65])).toBe(1);
    expect(tempScore(45, [55, 65])).toBe(0.5);
    expect(tempScore(80, [55, 65])).toBe(0);
    expect(foamScore(0.7, [0.55, 0.88])).toBe(1);
    expect(foamScore(0.1, [0.55, 0.88])).toBe(0);
  });
  it('grades tea, toasties and smoothies', () => {
    expect(steepScore(3.5, 'breakfast')).toBe(1);
    expect(steepScore(8, 'breakfast')).toBe(0);
    expect(grillScore(70)).toBe(1);
    expect(grillScore(99)).toBe(0);
  });
  it('scores latte art loosely: the right shape anywhere, any size, but not the wrong shape or a scribble', () => {
    for (const a of ['heart', 'leaf', 'tulip'] as const) expect(artScore(template(a), a)).toBe(1);
    const small = template('heart').map((s) => s.map(([x, y]) => [x * 0.6 + 0.2, y * 0.6 - 0.1] as [number, number]));
    expect(artScore(small, 'heart')).toBeGreaterThan(0.9);
    expect(artScore(template('heart'), 'leaf')).toBeLessThan(0.3);
    expect(artScore(template('leaf'), 'heart')).toBeLessThan(0.3);
    expect(artScore(template('heart'), 'tulip')).toBeLessThan(0.3);
    expect(artScore([[[0, 0], [0.05, 0.05]]], 'heart')).toBe(0);
    // scribbling all over the cup uses far too much milk
    const scribble = [Array.from({ length: 300 }, (_, i) => [Math.sin(i * 1.7) * 0.8, Math.cos(i * 0.9) * 0.8] as [number, number])];
    expect(artScore(scribble, 'heart')).toBeLessThan(0.5);
  });
});

describe('Latte Lagoon pay and tips', () => {
  it('a perfect order gets 3 stars, full pay and a tip; faster tips more', () => {
    const r = seeded(11);
    for (let i = 0; i < 60; i++) {
      const o = makeOrder(ctx(5, { upgrades: ['pastry', 'syrups'] }), i, r);
      const g = gradeOrder(o, perfect(o), { timeLeft: 1 });
      expect(g.stars, JSON.stringify(g.marks.filter((m) => !m.ok))).toBe(3);
      expect(g.pay).toBe(g.price);
      expect(g.tip).toBeGreaterThan(0);
      expect(gradeOrder(o, perfect(o), { timeLeft: 0 }).tip).toBeLessThan(g.tip);
    }
  });
  it('mistakes cost stars and money', () => {
    const o = makeOrder(ctx(3), 1, seeded(4));
    o.drink = { kind: 'latte', size: 'L', milk: 'oat', shots: 1, syrup: 'vanilla', toppings: [], art: 'heart' }; o.toGo = true; o.nameOnCup = true; o.food = null;
    const good = gradeOrder(o, perfect(o));
    const m = perfect(o);
    m.milk = { kind: 'whole', temp: 80, foam: 0.9 }; m.name = 'Somebody'; m.art = [];
    const bad = gradeOrder(o, m);
    expect(bad.stars).toBeLessThan(good.stars);
    expect(bad.pay).toBeLessThan(good.pay);
    expect(bad.tip).toBe(0);
    expect(bad.marks.some((x) => x.note.includes('scalded'))).toBe(true);
    expect(gradeOrder(o, freshMade()).stars).toBe(0);
    expect(wasteOf(o, 0)).toBeGreaterThan(0);
    expect(wasteOf(o, 3)).toBe(0);
  });
  it('remembering a regular’s usual earns a bonus; the critic is fussier', () => {
    const o = regularOrder(REGULARS[0], 3, 1, seeded(1));
    const plain = gradeOrder(o, perfect(o)), mem = gradeOrder(o, perfect(o), { remembered: true });
    expect(mem.tip - plain.tip).toBeCloseTo(1.5);
    const c = makeOrder(ctx(5), 2, seeded(2), { critic: true });
    expect(c.critic).toBe(true);
    const m = perfect(c);
    if (c.drink.shots) m.shots = m.shots.map(() => 22);
    const g = gradeOrder(c, m), normal = gradeOrder({ ...c, critic: false }, m);
    expect(g.stars).toBeLessThanOrEqual(normal.stars);
  });
});

describe('Latte Lagoon levels, XP and stickers', () => {
  it('levels go up with XP and each unlocks something', () => {
    expect(levelOf(0).n).toBe(1);
    expect(levelOf(LEVELS[2].at).n).toBe(3);
    expect(nextLevel(LEVELS[6].at)).toBeNull();
    expect(levelProgress(LEVELS[1].at)).toBe(0);
    for (const l of LEVELS) expect(l.unlock.length).toBeGreaterThan(10);
    expect(levelPerks(1).queue).toBeLessThan(levelPerks(5).queue);
    expect(levelPerks(6).tipMult).toBeGreaterThan(levelPerks(1).tipMult);
    for (const d of DRINK_IDS) expect(DRINKS[d].level).toBeLessThanOrEqual(4);
  });
  it('serving earns XP, fills the collection, levels you up and awards stickers', () => {
    expect(STICKERS.length).toBeGreaterThanOrEqual(20);
    const o = makeOrder(ctx(2), 1, seeded(5));
    o.drink = { kind: 'latte', size: 'M', milk: 'whole', shots: 1, syrup: null, toppings: [], art: 'heart' }; o.food = null;
    const g = gradeOrder(o, perfect(o));
    expect(xpFor(o, g)).toBe(8);
    const r = recordServe({ ...freshCafe(), xp: 10 }, o, g, { review: true });
    expect(r.save.xp).toBe(18);
    expect(r.levelUp).toBe(true);
    expect(r.save.made['drink:latte']).toBe(1);
    expect(r.save.made['artgood:heart']).toBe(1);
    expect(r.got.map((x) => x.id)).toEqual(expect.arrayContaining(['first-cup', 'first-perfect', 'heart-art']));
    expect(r.save.reviews[0].stars).toBe(3);
    // a regular gets a heart; walking out loses one and breaks the streak
    const reg = regularOrder(REGULARS[0], 0, 2, seeded(1));
    const r2 = recordServe(r.save, reg, gradeOrder(reg, perfect(reg)));
    expect(r2.save.regulars.marlow).toEqual({ visits: 1, hearts: 1 });
    const w = recordWalkout(r2.save, reg);
    expect(w.regulars.marlow.hearts).toBe(0);
    expect(w.stats.streak).toBe(0);
  });
  it('sticker rules', () => {
    const s = { ...freshCafe(), decor: ['a', 'b', 'c'], stats: { ...freshCafe().stats, bestStreak: 10, rushes: 1, fixes: 1 } };
    const ids = awardStickers(s).got.map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['decorator', 'streak-5', 'streak-10', 'rush', 'fixer']));
    expect(awardStickers(awardStickers(s).save).got).toEqual([]);
  });
});

describe('Latte Lagoon save', () => {
  it('starts fresh and reads junk safely', () => {
    expect(loadCafe(null)).toEqual(freshCafe());
    expect(loadCafe('nope')).toEqual(freshCafe());
    expect(loadCafe(JSON.stringify({ v: 2, day: -4, supplies: { beans: 'lots' } })).day).toBe(1);
    expect(loadCafe(JSON.stringify({ v: 2, supplies: { beans: 'lots' } })).supplies.beans).toBe(START_SUPPLIES.beans);
  });
  it('keeps everything through a round trip', () => {
    const s = { ...freshCafe(), day: 5, xp: 77, decor: ['plants'], theme: 'sunset', stickers: ['first-cup'], regulars: { pearl: { visits: 3, hearts: 2 } }, challenges: { rush: { best: 4, stars: 2 } } };
    expect(loadCafe(JSON.stringify(s))).toEqual(s);
  });
  it('brings over a version 1 save', () => {
    const old = loadCafe(JSON.stringify({ day: 4, best: 22.5, earned: 61.2, perfect: 7, upgrades: ['grinder'], regulars: { marlow: 3 } }));
    expect(old.v).toBe(2);
    expect(old.day).toBe(4);
    expect(old.earned).toBe(61.2);
    expect(old.upgrades).toEqual(['grinder']);
    expect(old.stats.perfect).toBe(7);
    expect(old.xp).toBe(7 * 3 + 3 * 6);
    expect(old.regulars.marlow.visits).toBe(3);
    expect(old.supplies).toEqual(START_SUPPLIES);
  });
});

describe('Latte Lagoon day flow', () => {
  const run = (s: Session, n: number) => { let x = s; for (let i = 0; i < n; i++) x = tick(x, seeded(i)).s; return x; };
  it('people arrive, wait and walk out; a rush hour comes; chores and breakdowns appear', () => {
    const save = { ...freshCafe(), day: 2, xp: 50 };
    const s = startDay(save, 'summer', seeded(8));
    expect(s.arrivals.length).toBeGreaterThanOrEqual(levelPerks(3).customers);
    expect(s.rush).not.toBeNull();
    expect(s.breakAt).not.toBeNull(); // day 2 always has a breakdown
    expect(s.choreAt.length).toBeGreaterThan(0);
    const later = run(s, 400);
    expect(later.queue.length).toBe(0);
    expect(later.served.every((x) => x.left)).toBe(true);
    expect(later.chores.length).toBeGreaterThan(0);
    expect(later.broken).not.toBeNull();
    expect(isOver(later)).toBe(true);
    expect(summarise(later).walkouts).toBe(later.served.length);
    expect(doChore(later, later.chores[0].id).chores.length).toBe(later.chores.length - 1);
    expect(fixMachine(later).broken).toBeNull();
    expect(fixMachine(later).fixes).toBe(1);
  });
  it('day 1 brings Captain Marlow, and events and specials come round', () => {
    const s = startDay(freshCafe(), 'summer', seeded(2));
    expect(s.arrivals.some((a) => a.order.regular === 'marlow')).toBe(true);
    expect(eventOn(5)?.id).toBe(EVENTS[0].id);
    expect(eventOn(12)?.id).toBe(EVENTS[1].id);
    expect(eventOn(6)).toBeNull();
    const ev = startDay({ ...freshCafe(), day: 5, xp: 100 }, 'summer', seeded(2));
    expect(ev.event?.id).toBe('surf');
    expect(ev.arrivals.every((a) => a.order.regular || a.order.event === 'surf')).toBe(true);
    expect(openFor({ level: 1, upgrades: [], season: 'summer' }).drinks).toContain(specialOn(3, 1));
  });
  it('takes and serves orders, uses supplies and closes the day', () => {
    const save = freshCafe();
    let s = run(startDay(save, 'summer', seeded(3)), 3);
    const o = s.queue[0];
    s = takeOrder(s, o.id);
    expect(s.counter?.order.id).toBe(o.id);
    expect(counterTime(o)).toBeGreaterThan(30);
    s = useStock(s, 'beans')!;
    expect(s.stock.beans).toBe(START_SUPPLIES.beans - 1);
    expect(useStock({ ...s, stock: { ...s.stock, oat: 0 } }, 'oat')).toBeNull();
    s = serveCounter(s, { stars: 3, pay: 4, tip: 1, waste: 0 });
    expect(s.counter).toBeNull();
    expect(s.streak).toBe(1);
    const { save: next, sum } = closeDay(save, s, true);
    expect(next.day).toBe(2);
    expect(next.supplies.beans).toBe(START_SUPPLIES.beans - 1);
    expect(sum.total).toBe(5);
    expect(closeDay(save, s, false).save.day).toBe(1);
  });
});

describe('Latte Lagoon challenges', () => {
  it('has at least 6 challenges with star thresholds', () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(6);
    expect(starsFor('rush', 0)).toBe(0);
    expect(starsFor('rush', 4)).toBe(2);
    expect(starsFor('rush', 99)).toBe(3);
    expect(starsFor('speed', 45)).toBe(3);
    expect(starsFor('speed', 100)).toBe(1);
  });
  it('the daily challenge is the same for everyone on a day', () => {
    const d = new Date(2026, 11, 13, 9), e = new Date(2026, 11, 13, 22);
    expect(dailySeed(d)).toBe(dailySeed(e));
    expect(dailySeed(d)).not.toBe(dailySeed(new Date(2026, 11, 14)));
    const { id, seed } = dailyChallenge(d);
    const a = startChallenge(id, seed, 'winter'), b = startChallenge(id, seed, 'winter');
    expect(a.arrivals.map((x) => x.order.says)).toEqual(b.arrivals.map((x) => x.order.says));
  });
  it('scores challenges and keeps the best', () => {
    let s = startChallenge('perfect', 1, 'summer');
    s = run2(s, 5);
    s = serveCounter(takeOrder(s, s.queue[0].id), { stars: 3, pay: 3, tip: 1, waste: 0 });
    s = serveCounter(takeOrder(s, s.queue[0].id), { stars: 2, pay: 3, tip: 1, waste: 0 });
    expect(s.failed).toBe(true);
    expect(isOver(s)).toBe(true);
    expect(challengeScore('perfect', s)).toBe(1);
    expect(challengeScore('gallery', s, [0.9, 0.8, 0.7])).toBe(80);
    let save = recordChallenge(freshCafe(), 'rush', 5, null);
    save = recordChallenge(save, 'rush', 3, null);
    expect(save.challenges.rush).toEqual({ best: 5, stars: 2 });
    save = recordChallenge(save, 'speed', 100, '2026-12-13');
    expect(save.daily['2026-12-13'].best).toBe(100);
    expect(save.stats.dailies).toBe(1);
    const t = startChallenge('rush', 4, 'summer');
    expect(isOver(run2(t, 181))).toBe(true);
  });
});
const run2 = (s: Session, n: number) => { let x = s; for (let i = 0; i < n; i++) x = tick(x, seeded(i)).s; return x; };
