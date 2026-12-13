import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import { hardness, planDay, type Order } from '../src/icecream/orders';
import { freshSave, inRush, loadSave, menuFor, startDay, tickDay, SAVE_V, type Served } from '../src/icecream/parlour';
import {
  LEVELS, STICKERS, awardStickers, collectFrom, emptyStats, levelOf, levelPerks, levelProgress, newChapter, newStickers, nextHearts, nextLevel, recordDay, recordServe,
  recordWalk, storySoFar, viewOf, xpForDay, xpForServe,
} from '../src/icecream/progress';
import {
  DECOR, PIER_SET, START_SUPPLIES, addReview, careBonus, criticDay, dailySpecial, dialAt, dressDay, eventFor, eventPerks, heatwaveWeek, inZone, itemHas, makeReview, meltOf,
  meltPenalty, missingFor, partyOrder, planChores, rushWindow, seasonOf, spendSupplies, suppliesFor, towerItem, wiggle,
} from '../src/icecream/shopdays';
import { CHALLENGES, CHALLENGE_BY, CHALLENGE_MENU, bestCombo, better, challengeXp, dailyChallenge, dateKey, dateSeed, scoreRun, starsForScore } from '../src/icecream/challenges';

const served = (stars: number, walked = false, score = stars / 3): Served => ({ order: { id: 'o', name: 'X', look: { skin: '#000000', hair: '#000000', hairStyle: 0, shirt: '#000000' }, who: 'adult', items: [], patience: 60 }, stars, score, pay: 0, tip: 0, walked, secs: 10 });

describe('levels and XP', () => {
  it('levels go up with XP and each one unlocks something', () => {
    expect(levelOf(0).n).toBe(1);
    expect(levelOf(59).n).toBe(1);
    expect(levelOf(60).n).toBe(2);
    expect(levelOf(99999).n).toBe(LEVELS.length);
    expect(nextLevel(0)?.n).toBe(2);
    expect(nextLevel(99999)).toBeNull();
    expect(levelProgress(30)).toBeCloseTo(0.5);
    for (const l of LEVELS) expect(l.unlock.length).toBeGreaterThan(5);
    for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i].xp).toBeGreaterThan(LEVELS[i - 1].xp);
  });
  it('perks grow: queue space, tips, critic, cooler, level flavours', () => {
    expect(levelPerks(1).queue).toBe(3);
    expect(levelPerks(2).queue).toBe(4);
    expect(levelPerks(6).queue).toBe(5);
    expect(levelPerks(3).critic).toBe(true);
    expect(levelPerks(2).critic).toBe(false);
    expect(levelPerks(7).tipMult).toBeGreaterThan(levelPerks(3).tipMult);
    expect(levelPerks(6).meltMult).toBeLessThan(1);
    expect(levelPerks(1).flavours).toEqual([]);
    expect(levelPerks(2).flavours).toContain('honeycomb');
    const s2 = { ...freshSave(), xp: 60 };
    expect(menuFor(s2).flavours.some((f) => f.id === 'honeycomb')).toBe(true);
    expect(menuFor(freshSave()).flavours.some((f) => f.id === 'honeycomb')).toBe(false);
  });
  it('XP rewards stars and hard orders', () => {
    expect(xpForServe({ stars: 0, items: 3 })).toBe(0);
    expect(xpForServe({ stars: 3, items: 1 })).toBeGreaterThan(xpForServe({ stars: 1, items: 1 }));
    expect(xpForServe({ stars: 3, items: 1, critic: true })).toBeGreaterThan(xpForServe({ stars: 3, items: 1 }));
    expect(xpForServe({ stars: 2, items: 1, remembered: true })).toBeGreaterThan(xpForServe({ stars: 2, items: 1 }));
    expect(xpForDay(3, 0)).toBeGreaterThan(xpForDay(1, 2));
  });
});

describe('stickers', () => {
  it('has about twenty, with unique ids', () => {
    expect(STICKERS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(STICKERS.map((s) => s.id)).size).toBe(STICKERS.length);
  });
  it('earns on the right things and only once', () => {
    const s = freshSave();
    expect(newStickers(viewOf(s), {})).toEqual([]);
    const v = viewOf({ ...s, stats: { ...emptyStats(), served: 1, perfect: 1, bestStreak: 10 } });
    const got = newStickers(v, {}).map((x) => x.id);
    expect(got).toEqual(expect.arrayContaining(['first', 'perfect', 'streak-10']));
    expect(got).not.toContain('perfect-25');
    const a = awardStickers({ ...s, stats: { ...emptyStats(), served: 1 } }, 5);
    expect(a.got.map((x) => x.id)).toEqual(['first']);
    expect(a.save.stickers.first).toBe(5);
    expect(awardStickers(a.save).got).toEqual([]);
  });
  it('pier set and stations stickers', () => {
    const v = viewOf({ ...freshSave(), decor: ['theme-candy', ...PIER_SET], collection: ['k:scoop', 'k:swirl', 'k:sauce', 'k:dip', 'k:sundae', 'k:shake', 'k:lolly'] });
    const got = newStickers(v, {}).map((x) => x.id);
    expect(got).toContain('pier');
    expect(got).toContain('stations');
  });
});

describe('daily special, events, seasons', () => {
  const m = menuFor({ ...freshSave(), day: 8 });
  it('special changes day to day and is a built-in flavour', () => {
    const a = dailySpecial(1, m.flavours), b = dailySpecial(2, m.flavours);
    expect(a).not.toBe(b);
    expect(m.flavours.find((f) => f.id === a)?.invented).toBeFalsy();
    expect(itemHas({ id: 'i', kind: 'scoop', vessel: 'cup', scoops: ['mint', a] }, a)).toBe(true);
  });
  it('weekly events and heatwave weeks', () => {
    expect(eventFor(1).id).toBe('none');
    expect(eventFor(3).id).toBe('party');
    expect(eventFor(5).id).toBe('heatwave');
    expect(eventFor(6).id).toBe('tower');
    expect(eventFor(10).id).toBe('party');
    expect(heatwaveWeek(15)).toBe(true);
    expect(eventFor(15).id).toBe('heatwave');
    expect(eventFor(16).id).toBe('heatwave');
    expect(eventPerks('heatwave').meltMult).toBeGreaterThan(1);
    expect(eventPerks('tower').sundaeMult).toBeGreaterThan(1);
  });
  it('seasons follow the calendar and add a flavour', () => {
    expect(seasonOf(new Date(2026, 11, 13))).toBe('winter');
    expect(seasonOf(new Date(2026, 3, 1))).toBe('spring');
    expect(seasonOf(new Date(2026, 6, 1))).toBe('summer');
    expect(seasonOf(new Date(2026, 9, 31))).toBe('autumn');
    expect(menuFor(freshSave(), 'winter').flavours.some((f) => f.id === 'gingerbread')).toBe(true);
    expect(menuFor(freshSave()).flavours.some((f) => f.id === 'gingerbread')).toBe(false);
  });
  it('dresses a day: party on party day, critic on critic days, towers on tower day', () => {
    const rnd = seeded(3);
    const orders = planDay({ day: 6, menu: m, count: 10 }, rnd);
    const party = dressDay(orders, { day: 3, menu: m, special: 'vanilla', event: 'party', level: 1 }, seeded(1));
    expect(party.length).toBe(11);
    expect(party.find((o) => o.big === 'party')?.items.length).toBe(12);
    const tower = dressDay(orders, { day: 6, menu: m, special: 'vanilla', event: 'tower', level: 3 }, seeded(2));
    expect(tower.filter((o) => o.big === 'tower').length).toBeGreaterThanOrEqual(1);
    expect(tower.some((o) => o.critic)).toBe(true);
    expect(criticDay(6, 2)).toBe(false);
    expect(towerItem(m, seeded(1), 't', 7).kind).toBe('sundae');
    expect(partyOrder(m, seeded(1), 'p', 12).patience).toBeGreaterThan(300);
  });
});

describe('the hard work', () => {
  it('difficulty rises through the day and over days', () => {
    expect(hardness(1, 0, 10)).toBe(0);
    expect(hardness(1, 9, 10)).toBeGreaterThan(hardness(1, 2, 10));
    expect(hardness(5, 0, 10)).toBeGreaterThan(hardness(1, 0, 10));
    expect(hardness(50, 9, 10)).toBe(1);
  });
  it('a rush hour brings several customers at once', () => {
    expect(rushWindow(3)).toEqual([3, 3]);
    const [a, b] = rushWindow(10);
    expect(b - a).toBeGreaterThanOrEqual(3);
    const m = menuFor({ ...freshSave(), day: 4 });
    const orders = planDay({ day: 4, menu: m, count: 10 }, seeded(4)).map((o) => ({ ...o, patience: 999 }));
    let d = startDay(4, orders, { rush: [0, 10], cap: 3 });
    for (let i = 0; i < 40; i++) d = tickDay(d, 1, () => 0.5).d;
    expect(d.guests.filter((g) => g.state === 'waiting').length).toBe(5);
    expect(inRush(d)).toBe(true);
    let calm = startDay(4, orders, { cap: 3 });
    for (let i = 0; i < 40; i++) calm = tickDay(calm, 1, () => 0.5).d;
    expect(calm.guests.filter((g) => g.state === 'waiting').length).toBe(3);
  });
  it('a sticky floor drains patience faster', () => {
    const o: Order = { id: 'a', name: 'A', look: { skin: '#000000', hair: '#000000', hairStyle: 0, shirt: '#000000' }, who: 'adult', items: [], patience: 100 };
    const d0 = tickDay(startDay(1, [o]), 2.5).d;
    expect(tickDay(d0, 10, Math.random, 1.35).d.guests[0].left).toBeLessThan(tickDay(d0, 10).d.guests[0].left);
  });
  it('supplies run out', () => {
    const it = { id: 'i', kind: 'scoop' as const, vessel: 'waffle' as const, scoops: ['vanilla'] };
    expect(suppliesFor(it)).toEqual({ cones: 1 });
    expect(missingFor(START_SUPPLIES, it)).toBeNull();
    expect(missingFor({ ...START_SUPPLIES, cones: 0 }, it)).toBe('cones');
    expect(spendSupplies(START_SUPPLIES, it).cones).toBe(START_SUPPLIES.cones - 1);
    expect(spendSupplies({ ...START_SUPPLIES, cones: 0 }, it).cones).toBe(0);
  });
  it('melting: fresh is fine, dripping costs', () => {
    expect(meltOf('scoop', 0)).toBe(0);
    expect(meltOf('scoop', 100)).toBe(1);
    expect(meltOf('scoop', 10, 2)).toBeGreaterThan(meltOf('scoop', 10));
    expect(meltOf('shake', 20)).toBeLessThan(meltOf('scoop', 20));
    expect(meltPenalty(0.3)).toBe(0);
    expect(meltPenalty(1)).toBeCloseTo(0.4);
  });
  it('chores: spill on day 1, more trouble later, and the mini-game rules', () => {
    expect(planChores(1, 6, seeded(1)).map((c) => c.id)).toEqual(['spill']);
    const later = planChores(6, 12, () => 0.1).map((c) => c.id);
    expect(later).toEqual(expect.arrayContaining(['spill', 'jam', 'freezer']));
    expect(wiggle(null, 'l')).toBe(true);
    expect(wiggle('l', 'l')).toBe(false);
    expect(inZone(0.5)).toBe(true);
    expect(inZone(dialAt(0.5))).toBe(false);
  });
  it('care pays: a tidy-shop bonus', () => {
    expect(careBonus({ walked: 1, choresLeft: 0, slowChores: 0, perfect: 6 })).toBe(0);
    expect(careBonus({ walked: 0, choresLeft: 1, slowChores: 0, perfect: 6 })).toBe(0);
    expect(careBonus({ walked: 0, choresLeft: 0, slowChores: 0, perfect: 6 })).toBe(6);
  });
});

describe('regulars, reviews and the collection', () => {
  it('hearts and stories', () => {
    expect(nextHearts(2, 3, false)).toBe(3);
    expect(nextHearts(2, 1, false)).toBe(1);
    expect(nextHearts(0, 0, true)).toBe(0);
    expect(storySoFar('pearl', 0)).toEqual([]);
    expect(storySoFar('pearl', 3).length).toBe(2);
    expect(newChapter('pearl', 3)).toBeTruthy();
    expect(newChapter('pearl', 4)).toBeUndefined();
  });
  it('reviews keep the newest and the critic', () => {
    let list = [makeReview({ name: 'Percy', stars: 3, day: 1, critic: true, seed: 1 })];
    for (let i = 0; i < 20; i++) list = addReview(list, makeReview({ name: 'N' + i, stars: 2, day: 2, seed: i }));
    expect(list.length).toBeLessThanOrEqual(12);
    expect(list.some((r) => r.critic)).toBe(true);
    expect(list[0].name).toBe('N19');
  });
  it('serving folds into the save', () => {
    const o: Order = { id: 'r1', name: 'Granny Pearl', look: { skin: '#000000', hair: '#000000', hairStyle: 0, shirt: '#000000' }, who: 'regular', regular: 'pearl', usual: true,
      items: [{ id: 'i', kind: 'scoop', vessel: 'waffle', scoops: ['vanilla', 'strawberry'] }], patience: 60 };
    expect(collectFrom(o, [1])).toEqual(expect.arrayContaining(['k:scoop', 'f:vanilla', 'f:strawberry']));
    expect(collectFrom(o, [0.2])).toEqual([]);
    const r = recordServe(freshSave(), { order: o, stars: 3, scores: [1], paid: 5, day: 1, remembered: true });
    expect(r.xp).toBeGreaterThan(0);
    expect(r.save.stats.usuals).toBe(1);
    expect(r.save.hearts.pearl).toBe(1);
    expect(r.save.stats.streak).toBe(1);
    const w = recordWalk(r.save, o, 1);
    expect(w.stats.streak).toBe(0);
    expect(w.hearts.pearl).toBe(0);
    const d = recordDay(w, { stars: 2, walked: 0, event: 'heatwave', rushOk: true, drips: 0, bonus: 3, fixes: 1, sweeps: 1 });
    expect(d.save.stats.heatDays).toBe(1);
    expect(d.save.stats.rushes).toBe(1);
    expect(d.save.stats.noDripDays).toBe(1);
  });
});

describe('challenges', () => {
  it('at least six, each with star thresholds that make sense', () => {
    expect(CHALLENGES.length).toBeGreaterThanOrEqual(6);
    for (const c of CHALLENGES) {
      const [a, b, x] = c.stars;
      if (c.lower) expect(a > b && b > x).toBe(true); else expect(a < b && b < x).toBe(true);
      expect(c.orders(seeded(1), CHALLENGE_MENU).length).toBeGreaterThan(0);
    }
  });
  it('scores runs', () => {
    const run = [served(3), served(3), served(1), served(3), served(2)];
    expect(scoreRun(CHALLENGE_BY.rush, { served: run, secs: 100, bestCombo: 2 })).toBe(4);
    expect(scoreRun(CHALLENGE_BY.nodrop, { served: run, secs: 100, bestCombo: 2 })).toBe(2);
    expect(bestCombo(run)).toBe(2);
    expect(scoreRun(CHALLENGE_BY.meltdown, { served: run, secs: 100, bestCombo: 2 })).toBe(12);
    expect(scoreRun(CHALLENGE_BY.speed, { served: [served(3), served(1)], secs: 60, bestCombo: 0 })).toBe(80);
    expect(scoreRun(CHALLENGE_BY.tower, { served: [served(3, false, 0.91)], secs: 60, bestCombo: 0 })).toBe(91);
  });
  it('stars and bests, either way round', () => {
    expect(starsForScore(CHALLENGE_BY.rush, 0)).toBe(0);
    expect(starsForScore(CHALLENGE_BY.rush, 5)).toBe(2);
    expect(starsForScore(CHALLENGE_BY.rush, 9)).toBe(3);
    expect(starsForScore(CHALLENGE_BY.speed, 70)).toBe(3);
    expect(starsForScore(CHALLENGE_BY.speed, 200)).toBe(0);
    expect(better(CHALLENGE_BY.speed, 60, 70)).toBe(true);
    expect(better(CHALLENGE_BY.rush, 6, 7)).toBe(false);
    expect(better(CHALLENGE_BY.rush, 1, undefined)).toBe(true);
    expect(challengeXp(3, 1)).toBeGreaterThan(challengeXp(1, 1));
  });
  it('the daily challenge is the same for everyone on a date', () => {
    expect(dateKey(new Date(2026, 11, 3))).toBe('2026-12-03');
    expect(dateSeed('2026-12-03')).toBe(dateSeed('2026-12-03'));
    expect(dateSeed('2026-12-03')).not.toBe(dateSeed('2026-12-04'));
    const a = dailyChallenge('2026-12-13'), b = dailyChallenge('2026-12-13');
    expect(a.def.id).toBe(b.def.id);
    const strip = (os: Order[]) => os.map((o) => ({ name: o.name, items: o.items.map(({ id: _id, ...rest }) => rest) }));
    expect(strip(a.orders)).toEqual(strip(b.orders));
    const ids = new Set(Array.from({ length: 30 }, (_, i) => dailyChallenge(`2027-01-${String(i + 1).padStart(2, '0')}`).def.id));
    expect(ids.size).toBeGreaterThan(3);
  });
});

describe('the save', () => {
  it('migrates a version 1 save without losing progress', () => {
    const v1 = JSON.stringify({ v: 1, day: 5, best: 30, earned: 90, served: 20, perfect: 8, upgrades: ['tipjar'], early: [], inventions: [], visits: { pearl: 4, jo: 1 }, tubs: { vanilla: { n: 6, tex: 'creamy' } }, sold: {}, last: null });
    const s = loadSave(v1);
    expect(s.v).toBe(SAVE_V);
    expect(s.day).toBe(5);
    expect(s.tubs.vanilla.n).toBe(6);
    expect(s.upgrades).toEqual(['tipjar']);
    expect(s.xp).toBeGreaterThan(100);
    expect(s.stats.served).toBe(20);
    expect(s.stats.days).toBe(4);
    expect(s.hearts.pearl).toBe(3);
    expect(s.supplies).toEqual(START_SUPPLIES);
    expect(s.stickers.first).toBeDefined();
    // stickers from before the update are given quietly: nothing new to toast on the first open
    expect(awardStickers(s).got).toEqual([]);
    expect(s.decor).toContain('theme-candy');
  });
  it('keeps everything through a round trip, and drops junk', () => {
    const s = { ...freshSave(), xp: 123, decor: ['theme-candy', 'palm', 'theme-mint'], theme: 'theme-mint', hidden: ['palm'], challenges: { rush: { best: 6, stars: 2 } }, daily: { date: '2026-12-13', best: 9, stars: 3 },
      reviews: [makeReview({ name: 'Ada', stars: 3, day: 2, seed: 1 })], collection: ['f:vanilla'], hearts: { jo: 2 } };
    const back = loadSave(JSON.stringify(s));
    expect(back).toEqual(s);
    const junk = loadSave(JSON.stringify({ ...s, decor: ['nope'], theme: 'nope', season: 'nope', supplies: { cones: -5 }, daily: { date: 'x' } }));
    expect(junk.decor).toEqual(['theme-candy']);
    expect(junk.theme).toBe('theme-candy');
    expect(junk.season).toBe('auto');
    expect(junk.supplies.cones).toBe(0);
    expect(junk.daily).toBeNull();
  });
  it('decor list is sound', () => {
    expect(DECOR.filter((d) => d.set === 'pier').length).toBeGreaterThanOrEqual(4);
    expect(new Set(DECOR.map((d) => d.id)).size).toBe(DECOR.length);
  });
});
