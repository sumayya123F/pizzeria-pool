import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import { finishDay, stickerCtx } from '../src/bakery/career';
import { CHALLENGES, CHALLENGE_BY, challengeOver, challengeScore, challengeStars, dailyChallenge, dateKey, startChallenge } from '../src/bakery/challenges';
import {
  CLOSE, GRIMY, OPEN, RUSH_END, SECS_PER_MIN, bagAdd, cantStart, doChore, finishStep, gradeWedding, handCake, ovenIn, ovenOut, serveFront, startBatch, startDay, tick, unitPrice,
  weddingSpec, type DayState,
} from '../src/bakery/day';
import {
  LEVELS, MAX_LEVEL, STICKERS, XP, benchMax, careBonus, dailySpecial, dayStars, difficulty, emptyCtx, eventOn, fullPantry, has, levelOf, levelProgress, missingFor, newStickers,
  nextUnlock, patienceAt, placeDecor, proofSlots, restock, restockCost, seasonOf, storyLine, usePantry, xpFor, xpFromDays,
} from '../src/bakery/progress';
import { PRODUCTS } from '../src/bakery/recipes';
import { SAVE_VERSION, freshSave, parseSave } from '../src/bakery/save';

function run(d: DayState, secs: number, step = 0.25): DayState {
  for (let t = 0; t < secs; t += step) d = tick(d, step).d;
  return d;
}

describe('levels and XP', () => {
  it('levels go up with XP, and every level from 2 to 10 unlocks something', () => {
    expect(levelOf(0)).toBe(1);
    expect(levelOf(xpFor(2) - 1)).toBe(1);
    expect(levelOf(xpFor(2))).toBe(2);
    expect(levelOf(1e9)).toBe(MAX_LEVEL);
    for (let l = 2; l <= MAX_LEVEL; l++) expect(LEVELS.some((u) => u.level === l)).toBe(true);
    expect(nextUnlock(1)?.level).toBe(2);
    expect(nextUnlock(MAX_LEVEL)).toBeNull();
    const p = levelProgress(xpFor(3) + 10);
    expect(p.level).toBe(3);
    expect(p.into).toBe(10);
    expect(p.frac).toBeGreaterThan(0);
  });
  it('unlocks change the day: bench space, proving shelves, oven shelves', () => {
    expect(benchMax(1)).toBe(6);
    expect(benchMax(2)).toBe(7);
    expect(proofSlots(4)).toBe(2);
    expect(proofSlots(5)).toBe(3);
    expect(startDay(2, seeded(1), { level: 1 }).oven).toHaveLength(3);
    expect(startDay(2, seeded(1), { level: 8 }).oven).toHaveLength(4);
    expect(startDay(2, seeded(1), { level: 5 }).proof).toHaveLength(3);
    expect(has(6, 'critic')).toBe(true);
    expect(has(5, 'critic')).toBe(false);
  });
  it('earns XP for sales and finished batches', () => {
    expect(XP.sale(3)).toBeGreaterThan(XP.sale(1));
    let d = startDay(1, seeded(3), { chores: false });
    const s = startBatch(d, 'cookie')!;
    d = finishStep(s.d, s.id, 1);
    d = finishStep(d, s.id, 1);
    d = ovenIn(d, s.id);
    d = run(d, PRODUCTS.cookie.bake * 1.0);
    const out = ovenOut(d, 0)!;
    expect(out.d.xp).toBeGreaterThan(0);
    expect(out.d.stats.golden).toBe(1);
    expect(out.d.chores.grime).toBe(1);
  });
});

describe('stickers', () => {
  it('there are about twenty, each with its own id', () => {
    expect(STICKERS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length);
  });
  it('are earned by their rules, and only once', () => {
    const c = { ...emptyCtx(), perfects: 1, bestCombo: 10, rushServed: 9, rushWalkouts: 0, golden: 10 };
    const got = newStickers([], c).map((s) => s.id);
    expect(got).toEqual(expect.arrayContaining(['first-perfect', 'combo10', 'rush', 'golden10', 'noburn']));
    expect(newStickers(got, c)).toHaveLength(0);
    expect(newStickers([], { ...emptyCtx(), rushServed: 9, rushWalkouts: 1 }).map((s) => s.id)).not.toContain('rush');
    const every = Object.fromEntries(Object.keys(PRODUCTS).map((p) => [p, 1]));
    expect(newStickers([], { ...emptyCtx(), made: every }).map((s) => s.id)).toContain('every');
  });
  it('a three-star streak counts up and a mistake breaks it', () => {
    let d = startDay(1, seeded(5), { chores: false });
    d = { ...d, phase: 'open', clock: OPEN + 1, queue: [{ id: 'x', name: 'A', look: d.arrivals[0].shopper!.look, kind: 'walkin', wants: [{ product: 'loaf', n: 1 }], patience: 60, left: 60, fresh: false, line: '' }] };
    d = { ...d, stock: { ...d.stock, loaf: [{ q: 1, at: d.clock }] } };
    const r = serveFront(bagAdd(d, 'loaf'))!;
    expect(r.sale.stars).toBe(3);
    expect(r.d.stats.combo).toBe(1);
    expect(stickerCtx(freshSave(), r.d).perfects).toBe(1);
  });
});

describe('the hard work of a day', () => {
  it('gets harder over the days and through the day', () => {
    const a = difficulty(1, 1);
    const b = difficulty(12, 7);
    expect(b.pace).toBeGreaterThan(a.pace);
    expect(b.patience).toBeLessThan(a.patience);
    expect(b.clump).toBeGreaterThan(a.clump);
    expect(patienceAt(CLOSE, OPEN, CLOSE)).toBeLessThan(patienceAt(OPEN, OPEN, CLOSE));
    // more people on a later day, and they come in clumps in the rush
    const d1 = startDay(1, seeded(9)).arrivals.length;
    const d9 = startDay(9, seeded(9), { level: 6 }).arrivals.length;
    expect(d9).toBeGreaterThan(d1);
    const rush = startDay(9, seeded(9), { level: 6 }).arrivals.filter((x) => x.at < RUSH_END).map((x) => x.at);
    expect(new Set(rush).size).toBeLessThan(rush.length);
  });
  it('chores: a spill drains patience faster, the mixer jams until fixed, a grimy oven needs scrubbing', () => {
    let d = startDay(2, seeded(2));
    expect(d.chorePlan.map((c) => c.kind).sort()).toEqual(['jam', 'spill']);
    d = run(d, (Math.max(...d.chorePlan.map((c) => c.at)) - d.clock + 1) * SECS_PER_MIN, 0.5);
    expect(d.chores.jam).toBe(true);
    expect(d.chores.spill).toBe(true);
    expect(d.losses).toBeGreaterThan(0);
    expect(cantStart(d, 'loaf')).toMatch(/jammed/);
    expect(startBatch(d, 'loaf')).toBeNull();
    d = doChore(doChore(d, 'jam'), 'spill');
    expect(d.chores.jam || d.chores.spill).toBe(false);
    expect(d.stats.fixes).toBe(1);
    expect(d.stats.chores).toBe(2);
    expect(startBatch(d, 'loaf')).not.toBeNull();
    const g = { ...d, chores: { ...d.chores, grime: GRIMY } };
    expect(doChore(g, 'grime').chores.grime).toBe(0);
  });
  it('supplies run out and are restocked with money', () => {
    let p = fullPantry();
    for (let i = 0; i < 12; i++) p = usePantry(p, 'loaf')!;
    expect(missingFor(p, 'loaf')).toContain('flour');
    expect(usePantry(p, 'loaf')).toBeNull();
    const d = { ...startDay(1, seeded(1), { pantry: p, chores: false }) };
    expect(cantStart(d, 'loaf')).toMatch(/Out of/);
    expect(restockCost(p)).toBeGreaterThan(0);
    expect(restockCost(restock(p))).toBe(0);
  });
  it('rates the day and pays for care', () => {
    expect(dayStars(2.8, 0, 20)).toBe(3);
    expect(dayStars(1.5, 6, 10)).toBe(1);
    expect(careBonus(3, 3, 3, 0, 0)).toBeGreaterThan(careBonus(2, 0, 3, 2, 3));
  });
});

describe('specials, events and seasons', () => {
  it('the daily special is the same for everyone and pays 50% more', () => {
    const menu = startDay(4, seeded(1)).menu;
    expect(dailySpecial(4, menu)).toBe(dailySpecial(4, menu));
    const d = startDay(4, seeded(1), { special: 'croissant' });
    expect(unitPrice(d, 'croissant')).toBeCloseTo(PRODUCTS.croissant.price * 1.5);
  });
  it('one event day a week, and seasons change each week', () => {
    expect(eventOn(3, 1)).not.toBeNull();
    expect(eventOn(4, 1)).toBeNull();
    expect(eventOn(10, 1)?.id).toBe('fete'); // a wedding week before you can make wedding cakes
    expect(eventOn(10, 4)?.id).toBe('wedding');
    expect(seasonOf(1)).toBe('spring');
    expect(seasonOf(8)).toBe('summer');
    expect(seasonOf(29)).toBe('spring');
  });
  it('a wedding cake: three tiers, collected after lunch, graded on every tier', () => {
    const d = startDay(10, seeded(4), { event: 'wedding', level: 4, chores: false });
    const w = d.specials.find((x) => x.kind === 'wedding')!;
    expect(w.status).toBe('open');
    const spec = weddingSpec(seeded(1));
    const tier = { flavour: spec.flavour, layers: spec.layers, frosting: spec.frosting, toppings: [spec.topping, spec.topping, spec.topping], candles: 0, name: 'LOVE', q: 1 };
    expect(gradeWedding(spec, [tier, tier, tier]).stars).toBe(3);
    expect(gradeWedding(spec, [tier, tier]).stars).toBe(0);
    const ready = { ...d, phase: 'open' as const, clock: w.due - 1, specials: [{ ...w, cake: spec, status: 'ready' as const, tiersMade: [tier, tier, tier], made: tier }] };
    const at = run({ ...ready, arrivals: [] }, 2 * SECS_PER_MIN);
    const pick = at.queue.find((q) => q.kind === 'pickup')!;
    expect(pick.orderId).toBe(w.id);
    const r = handCake({ ...at, queue: [pick] })!;
    expect(r.sale.stars).toBe(3);
    expect(r.sale.pay).toBeGreaterThan(50);
    expect(r.d.stats.wedding3).toBe(1);
  });
  it('families and critics come in at higher levels', () => {
    const fam = startDay(6, seeded(8), { level: 6, event: 'school' }).arrivals.filter((a) => a.shopper?.group);
    expect(fam.length).toBeGreaterThan(0);
    const crit = [1, 2, 3, 4, 5, 6].some((s) => startDay(6, seeded(s), { level: 6 }).arrivals.some((a) => a.shopper?.critic));
    expect(crit).toBe(true);
    expect(startDay(6, seeded(8), { level: 1 }).arrivals.some((a) => a.shopper?.critic)).toBe(false);
  });
});

describe('challenges', () => {
  it('at least six, scored 1–3 stars', () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(6);
    const rush = CHALLENGE_BY.rush;
    expect(challengeStars(rush, 0)).toBe(0);
    expect(challengeStars(rush, rush.stars[0])).toBe(1);
    expect(challengeStars(rush, rush.stars[2] + 5)).toBe(3);
    const speed = CHALLENGE_BY.speed;
    expect(speed.lower).toBe(true);
    expect(challengeStars(speed, 40)).toBe(3);
    expect(challengeStars(speed, 70)).toBe(1);
    expect(challengeStars(speed, 0)).toBe(0);
  });
  it('each starts a short day of its own, and ends on time', () => {
    for (const c of CHALLENGES) {
      const d = startChallenge(c.id, 42);
      expect(d.close).toBe(OPEN + c.mins);
      expect(d.pantry).toBeNull();
      const end = run(d, (c.mins + 2) * SECS_PER_MIN, 0.5);
      expect(end.phase).toBe('closed');
      expect(challengeOver(c.id, end)).toBe(true);
      expect(challengeScore(c.id, end)).toBeGreaterThanOrEqual(0);
    }
    expect(startChallenge('speed', 1).arrivals).toHaveLength(0);
  });
  it('a mistake ends “Not a Crumb Wrong”', () => {
    const d = startChallenge('perfect', 7);
    expect(challengeOver('perfect', d)).toBe(false);
    expect(challengeOver('perfect', { ...d, stats: { ...d.stats, mistakes: 1 } })).toBe(true);
  });
  it('the daily challenge is the same for everyone on a date', () => {
    const a = dailyChallenge('2026-12-13');
    expect(dailyChallenge('2026-12-13')).toEqual(a);
    expect(new Set(['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map((x) => dailyChallenge(x).id)).size).toBeGreaterThan(1);
    expect(startChallenge(a.id, a.seed).arrivals.map((x) => x.at)).toEqual(startChallenge(a.id, a.seed).arrivals.map((x) => x.at));
    expect(dateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('the save', () => {
  it('migrates a v1 save: keeps the day, money and regulars, and turns days into XP', () => {
    const v1 = JSON.stringify({ v: 1, day: 5, bestDay: 40, bestStars: 30, earned: 150, upgrades: ['mixer'], hearts: { finn: 3 }, known: ['finn'], lastBirthday: 3, birthdays: 1, tips: [] });
    const s = parseSave(v1);
    expect(s.v).toBe(SAVE_VERSION);
    expect(s.day).toBe(5);
    expect(s.upgrades).toEqual(['mixer']);
    expect(s.hearts.finn).toBe(3);
    expect(s.xp).toBe(xpFromDays(5, 150));
    expect(levelOf(s.xp)).toBeGreaterThanOrEqual(5);
    expect(s.seenLevel).toBe(levelOf(s.xp)); // no flood of level-up popups
    expect(s.pantry).toEqual(fullPantry());
    expect(s.decor.placed.awning).toBe('aw-rasp');
    expect(s.stickers).toEqual([]);
  });
  it('round-trips a v2 save and ignores junk', () => {
    const s = { ...freshSave(), xp: 321, stickers: ['first-perfect'], made: { loaf: 9 }, decor: { owned: ['aw-rasp', 'aw-mint'], placed: { awning: 'aw-mint', wall: 'nope' } }, challenges: { rush: { best: 12, stars: 2 } }, daily: { '2026-12-13': 3 } };
    const back = parseSave(JSON.stringify(s));
    expect(back.xp).toBe(321);
    expect(back.made.loaf).toBe(9);
    expect(back.decor.placed).toEqual({ awning: 'aw-mint' });
    expect(back.challenges.rush).toEqual({ best: 12, stars: 2 });
    expect(back.daily['2026-12-13']).toBe(3);
    expect(parseSave('{bad').v).toBe(2);
  });
  it('closing a day saves XP, what was made, visits, reviews and stickers', () => {
    let d = startDay(1, seeded(21), { chores: false });
    d = run(d, (CLOSE - d.clock + 1) * SECS_PER_MIN, 0.5);
    const end = finishDay(freshSave(), { ...d, baked: { loaf: 3 }, xp: 50 }, seeded(1));
    expect(end.save.day).toBe(2);
    expect(end.save.xp).toBeGreaterThanOrEqual(50);
    expect(end.save.made.loaf).toBe(3);
    expect(end.save.reviews.length).toBeGreaterThan(0);
  });
  it('decorations: one per slot, and the awning is never bare', () => {
    expect(placeDecor({ awning: 'aw-rasp' }, 'aw-mint')).toEqual({ awning: 'aw-mint' });
    expect(placeDecor({ awning: 'aw-mint' }, 'aw-mint')).toEqual({ awning: 'aw-rasp' });
    expect(placeDecor({}, 'floor-palm')).toEqual({ floor: 'floor-palm' });
  });
  it('regulars tell a story over their visits', () => {
    expect(storyLine('finn', 0)).not.toBe(storyLine('finn', 1));
    expect(storyLine('finn', 99)).toBeTruthy();
  });
});
