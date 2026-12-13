import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import { freshLook, grade, makeCustomer, wantedLook, MISTAKE_FINE, unlocked } from '../src/salon/look';
import {
  EVENTS, REGULARS, SEASONS, dailySpecial, difficulty, eventFor, levelPerks, nextHearts, peopleOn, planDay, regularCustomer, seasonOf, weddingParty,
} from '../src/salon/people';
import {
  BOOK, LEVELS, STICKERS, addReview, bookFrom, dayStars, freshSave, groupBonus, levelOf, levelProgress, loadSalon, makeReview, nextLevel, newStickers,
  rating, settle, upgradePerks, xpFor, MAX_REVIEWS, type SalonSave,
} from '../src/salon/progress';
import {
  CHALLENGES, challengeArrivals, challengeOver, challengeScore, challengeStars, dailyChallenge, dateKey, dateSeed, isBetter,
} from '../src/salon/challenges';

describe('Snip Lagoon levels and XP', () => {
  it('climbs the levels in order and reports the next unlock', () => {
    expect(levelOf(0).n).toBe(1);
    for (let i = 1; i < LEVELS.length; i++) {
      expect(LEVELS[i].at).toBeGreaterThan(LEVELS[i - 1].at);
      expect(levelOf(LEVELS[i].at).n).toBe(i + 1);
      expect(levelOf(LEVELS[i].at - 1).n).toBe(i);
    }
    expect(nextLevel(0)?.n).toBe(2);
    expect(nextLevel(99999)).toBeNull();
    expect(levelProgress(20)).toBeCloseTo(0.5, 5);
    expect(levelProgress(99999)).toBe(1);
  });
  it('each level unlocks something real', () => {
    for (let n = 2; n <= 6; n++) expect(unlocked(n).size).toBeGreaterThan(unlocked(n - 1).size);
    expect(levelPerks(1).regulars).toBe(false);
    expect(levelPerks(2).regulars).toBe(true);
    expect(levelPerks(3).challenges).toBe(true);
    expect(levelPerks(6).critic).toBe(true);
    expect(levelPerks(8).tipMult).toBeGreaterThan(levelPerks(6).tipMult);
  });
  it('gives more XP for better looks and special visitors', () => {
    const c = { kind: 'normal' as const, services: ['wash', 'cut'] as const };
    expect(xpFor(0, { ...c, services: [...c.services] })).toBe(0);
    expect(xpFor(3, { ...c, services: [...c.services] })).toBeGreaterThan(xpFor(2, { ...c, services: [...c.services] }));
    expect(xpFor(3, { kind: 'critic', services: ['wash', 'cut'] })).toBeGreaterThan(xpFor(3, { ...c, services: [...c.services] }));
  });
});

describe('Snip Lagoon stickers', () => {
  const withStats = (f: (s: SalonSave) => void) => { const s = freshSave(); f(s); return s; };
  it('has about twenty with unique ids, and none for a fresh save', () => {
    expect(STICKERS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length);
    expect(newStickers(freshSave())).toEqual([]);
  });
  it('earns the right stickers and never twice', () => {
    const s = withStats((x) => { x.stats.served = 1; x.stats.perfect = 1; x.stats.bestStreak = 5; });
    const got = newStickers(s).map((x) => x.id);
    expect(got).toEqual(expect.arrayContaining(['first', 'perfect', 'streak-5']));
    expect(got).not.toContain('streak-10');
    expect(newStickers({ ...s, stickers: got })).toEqual([]);
  });
  it('counts the style book, decor and challenges', () => {
    const s = withStats((x) => { x.book = BOOK.filter((b) => b.id.startsWith('art:')).map((b) => b.id); x.decor = ['blush', 'plant', 'lights', 'neon', 'fish']; x.challengeStars = { rush: 3 }; });
    const got = newStickers(s).map((x) => x.id);
    expect(got).toEqual(expect.arrayContaining(['nail-art', 'decorator', 'challenger']));
  });
});

describe('Snip Lagoon style book and reviews', () => {
  it('collects only what was asked for and done right', () => {
    const c = { want: { style: 'curls' as const, colour: 'pink' as const, acc: ['bow' as const] } };
    expect(bookFrom(c, freshLook({ style: 'curls', colour: 'pink', acc: ['bow'] }))).toEqual(['style:curls', 'colour:pink', 'acc:bow']);
    expect(bookFrom(c, freshLook({ style: 'waves', colour: 'pink' }))).toEqual(['colour:pink']);
  });
  it('keeps the newest reviews and rates the salon', () => {
    let list = [makeReview({ name: 'A', kind: 'normal' }, 3, 1, () => 0)];
    for (let i = 0; i < 20; i++) list = addReview(list, makeReview({ name: 'B' + i, kind: 'normal' }, 1, 2, () => 0));
    expect(list.length).toBe(MAX_REVIEWS);
    expect(list[0].who).toBe('B19');
    expect(rating([{ who: 'x', stars: 3, text: '', day: 1 }, { who: 'c', stars: 0, text: '', critic: true, day: 1 }])).toBeCloseTo(1, 5);
    expect(makeReview({ name: 'Q', kind: 'critic' }, 3, 1, () => 0).critic).toBe(true);
  });
});

describe('Snip Lagoon pay', () => {
  const r = seeded(11);
  const c = makeCustomer(4, 1, r);
  it('fines mistakes', () => {
    const g = grade(c, c.start, 1);
    expect(g.mistakes).toBeGreaterThan(0);
    expect(g.fine).toBeCloseTo(Math.min(g.pay + g.fine, g.mistakes * MISTAKE_FINE), 5);
  });
  it('adds the special, care and remember bonuses', () => {
    const g = grade(c, wantedLook(c), 1);
    const base = settle(c, g, { special: null, level: 4, tipMult: 1, eventMult: 1, remembered: false, care: false });
    const more = settle(c, g, { special: c.services[1], level: 4, tipMult: 1, eventMult: 1, remembered: true, care: true });
    expect(more.total - base.total).toBeCloseTo(3 + 3 + 1, 5);
  });
  it('is stricter for critics, and hot dryers hurt delicate hair', () => {
    const almost = { ...wantedLook(c), messy: 0.3 };
    expect(grade(c, almost, 1, { strict: true }).stars).toBeLessThanOrEqual(grade(c, almost, 1).stars);
    expect(grade({ ...c, delicate: true }, wantedLook(c), 1, { hot: true }).stars).toBeLessThan(3);
  });
  it('pays group bonuses only when everyone did well, and rates the day', () => {
    expect(groupBonus('family', [3, 2, 2], 3)).toBeGreaterThan(0);
    expect(groupBonus('family', [3, 1, 2], 3)).toBe(0);
    expect(groupBonus('bride', [3, 3], 4)).toBe(0);
    expect(dayStars([3, 3, 3])).toBe(3);
    expect(dayStars([0, 0, 1])).toBe(0);
    expect(dayStars([])).toBe(0);
  });
});

describe('Snip Lagoon days', () => {
  it('gets harder through the day and over the days', () => {
    expect(difficulty(1, 1).patience).toBeLessThan(difficulty(1, 0).patience);
    expect(difficulty(10, 0).patience).toBeLessThan(difficulty(1, 0).patience);
    expect(difficulty(10, 0).gap).toBeLessThan(difficulty(1, 0).gap);
    expect(difficulty(30, 1).patience).toBeGreaterThanOrEqual(0.55);
    expect(peopleOn(8)).toBeGreaterThan(peopleOn(1));
  });
  it('plans a day with a rush hour, a regular and only open services', () => {
    const p = planDay({ day: 4, level: 4, rnd: seeded(5) });
    expect(p.rushAt).toBeGreaterThan(0);
    expect(p.arrivals.filter((a) => a.at === p.rushAt).length).toBeGreaterThanOrEqual(3);
    expect(p.arrivals.some((a) => a.c.kind === 'regular')).toBe(true);
    const u = unlocked(4);
    for (const a of p.arrivals) for (const s of a.c.services) expect(u.has(s)).toBe(true);
    const ids = p.arrivals.map((a) => a.c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (let i = 1; i < p.arrivals.length; i++) expect(p.arrivals[i].at).toBeGreaterThanOrEqual(p.arrivals[i - 1].at);
  });
  it('has weekly events, a wedding party and a daily special', () => {
    expect(eventFor(3, 1).id).toBe('kids');
    expect(eventFor(5, 2).id).toBe('none');
    expect(eventFor(5, 3).id).toBe('prom');
    expect(eventFor(14, 5).id).toBe('wedding');
    expect(EVENTS.prom.payMult).toBeGreaterThan(1);
    const w = planDay({ day: 7, level: 5, rnd: seeded(2) });
    expect(w.arrivals.filter((a) => a.c.kind === 'bride').length).toBe(4);
    const party = weddingParty(5, 1, 1, seeded(3));
    expect(new Set(party.map((c) => c.want.style)).size).toBe(1);
    expect(dailySpecial(1, 1)).toBe('cut');
    expect(dailySpecial(2, 3)).not.toBe(dailySpecial(1, 3));
    expect(unlocked(1).has(dailySpecial(9, 1))).toBe(true);
  });
  it('knows the seasons', () => {
    expect(seasonOf(new Date(2026, 11, 13))).toBe('winter');
    expect(seasonOf(new Date(2026, 9, 31))).toBe('halloween');
    expect(seasonOf(new Date(2026, 6, 1))).toBe('summer');
    expect(SEASONS.length).toBe(5);
  });
  it('regulars tell their story and keep their usual', () => {
    const r = REGULARS[0];
    const a = regularCustomer(r, 1, 0, seeded(1)), b = regularCustomer(r, 1, 2, seeded(1));
    expect(a.want).toEqual(r.usual);
    expect(b.says).toMatch(/usual/);
    expect(b.intro).toBe(r.story[2]);
    expect(nextHearts(4, 3, false)).toBe(5);
    expect(nextHearts(5, 3, false)).toBe(5);
    expect(nextHearts(1, 0, true)).toBe(0);
    for (const x of REGULARS) for (const s of regularCustomer(x, 1, 0, seeded(1)).services) expect(unlocked(x.from).has(s)).toBe(true);
  });
  it('upgrades change the salon', () => {
    expect(upgradePerks(['seat']).seats).toBe(upgradePerks([]).seats + 1);
    expect(upgradePerks(['prodryer']).dryerHeat).toBeLessThan(1);
  });
});

describe('Snip Lagoon challenges', () => {
  it('has at least six, each with sorted star thresholds and customers', () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(6);
    for (const c of CHALLENGES) {
      const [a, b, d] = c.stars;
      if (c.score === 'time') expect(a > b && b > d).toBe(true); else expect(a < b && b < d).toBe(true);
      expect(challengeArrivals(c, 42).length).toBeGreaterThan(0);
    }
  });
  it('the same seed gives the same customers', () => {
    for (const c of CHALLENGES) expect(JSON.stringify(challengeArrivals(c, 7))).toBe(JSON.stringify(challengeArrivals(c, 7)));
  });
  it('scores stars, combos, flawless runs and times', () => {
    const by = (id: string) => CHALLENGES.find((c) => c.id === id)!;
    const res = [{ stars: 3, mistakes: 0 }, { stars: 2, mistakes: 0 }, { stars: 1, mistakes: 2 }, { stars: 3, mistakes: 0 }];
    expect(challengeScore(by('rush'), res, 0)).toBe(9);
    expect(challengeScore(by('combo'), res, 0)).toBe(3 * 1 + 2 * 2 + 3 * 1);
    expect(challengeScore(by('flawless'), res, 0)).toBe(2);
    expect(challengeOver(by('flawless'), res)).toBe(true);
    expect(challengeScore(by('speed'), res, 100)).toBe(190);
    expect(challengeStars(by('speed'), challengeScore(by('speed'), [0, 0, 0].map(() => ({ stars: 0, mistakes: 3 })), 5))).toBe(0);
    expect(challengeStars(by('speed'), 90)).toBe(3);
    expect(challengeStars(by('speed'), 999)).toBe(0);
    expect(challengeStars(by('rush'), 13)).toBe(3);
    expect(challengeStars(by('rush'), 0)).toBe(0);
    expect(isBetter(by('speed'), 80, 90)).toBe(true);
    expect(isBetter(by('rush'), 8, 9)).toBe(false);
    expect(isBetter(by('rush'), 1, undefined)).toBe(true);
  });
  it('the daily challenge is the same all day and changes by date', () => {
    const a = dailyChallenge(new Date(2026, 11, 13, 8)), b = dailyChallenge(new Date(2026, 11, 13, 22));
    expect(a.key).toBe('2026-12-13');
    expect(a.seed).toBe(b.seed);
    expect(a.def.id).toBe(b.def.id);
    expect(a.def.level).toBeLessThanOrEqual(3);
    expect(dateSeed('2026-12-13')).not.toBe(dateSeed('2026-12-14'));
    expect(dateKey(new Date(2027, 0, 5))).toBe('2027-01-05');
    const seeds = new Set(Array.from({ length: 30 }, (_, i) => dailyChallenge(new Date(2026, 0, i + 1)).def.id));
    expect(seeds.size).toBeGreaterThan(1);
  });
});

describe('Snip Lagoon save migration', () => {
  it('turns an old save into version 2 without losing progress', () => {
    const s = loadSalon(JSON.stringify({ day: 6, best: 42, earned: 180, perfect: 9 }));
    expect(s.v).toBe(2);
    expect([s.day, s.best, s.earned, s.perfect]).toEqual([6, 42, 180, 9]);
    expect(levelOf(s.xp).n).toBe(6); // everything they had on day 6 is still open
    expect(s.stats.perfect).toBe(9);
    expect(s.stock.shampoo).toBeGreaterThan(0);
    expect(loadSalon(JSON.stringify({ day: 2 })).xp).toBe(LEVELS[1].at);
    expect(levelOf(loadSalon(JSON.stringify({ day: 30 })).xp).n).toBe(6);
  });
  it('reads a version 2 save back and cleans bad values', () => {
    const s = freshSave();
    s.xp = 500; s.stickers = ['first']; s.regulars = { pearl: { visits: 3, hearts: 4 } }; s.decor = ['blush', 'plant', 'ocean']; s.theme = 'ocean';
    s.challengeBest = { rush: 9 }; s.daily = { date: '2026-12-13', best: 9, stars: 2 };
    const back = loadSalon(JSON.stringify(s));
    expect(back).toEqual(s);
    const bad = loadSalon(JSON.stringify({ ...s, theme: 'sunset', decor: ['nope'], regulars: { ghost: { visits: 1, hearts: 9 } }, xp: -5 }));
    expect(bad.theme).toBe('blush');
    expect(bad.decor).toEqual(['blush']);
    expect(bad.regulars).toEqual({});
    expect(bad.xp).toBe(0);
  });
});
