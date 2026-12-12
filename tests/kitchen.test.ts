import { describe, expect, it } from 'vitest';
import {
  ACHIEVEMENTS, bakeResult, dailySpecial, emptyStats, eventFor, evenness, finalStars, levelOf, levelPerks, newAchievements, nextHearts,
  OVEN_GOLD, prepQuality, REGULARS, seasonOf, sliceResult,
} from '../src/game/kitchen';
import { drinkIn } from '../src/data/drinks';
import { generateTicket, regularTicket, replyTo, ticketSpeech } from '../src/game/shop';
import { loadProfile, PROFILE_KEY } from '../src/game/profile';
import { seeded } from '../src/lib/svg';

describe('oven', () => {
  it('golden in the middle, pale or dark around it, burnt at the top', () => {
    expect(bakeResult(OVEN_GOLD)).toMatchObject({ perfect: true, penalty: 0 });
    expect(bakeResult(OVEN_GOLD - 12).penalty).toBe(1);
    expect(bakeResult(OVEN_GOLD + 12).penalty).toBe(1);
    expect(bakeResult(20).penalty).toBe(2);
    expect(bakeResult(100)).toMatchObject({ penalty: 2, verdict: 'Burnt to a crisp!' });
  });
  it('the pizza peel widens the golden window', () => {
    expect(bakeResult(OVEN_GOLD + 10).perfect).toBe(false);
    expect(bakeResult(OVEN_GOLD + 10, 4).perfect).toBe(true);
  });
});

describe('slicing', () => {
  it('measures how even the cuts are', () => {
    expect(evenness([0, 45, 90, 135])).toBe(1);
    expect(evenness([0, 60, 120])).toBe(1);
    expect(evenness([0, 10])).toBeLessThan(0.2);
    expect(evenness([30, 300])).toBe(evenness([30, 120])); // 300° is the same line as 120°
  });
  it('grades the slice count and evenness', () => {
    expect(sliceResult([0, 45, 90, 135], 8)).toMatchObject({ count: 8, penalty: 0, perfect: true });
    expect(sliceResult([0, 90], 8)).toMatchObject({ count: 4, penalty: 1 });
    expect(sliceResult([], 8).penalty).toBe(2);
    expect(sliceResult([0, 20, 40], 6).penalty).toBe(1);
  });
  it('a burnt or badly cut pizza loses stars', () => {
    expect(finalStars(3, bakeResult(OVEN_GOLD), sliceResult([0, 90], 4))).toBe(3);
    expect(finalStars(3, bakeResult(100), sliceResult([0, 90], 4))).toBe(1);
    expect(finalStars(1, bakeResult(100), null)).toBe(0);
  });
  it('prep quality from a score', () => {
    expect([prepQuality(90), prepQuality(60), prepQuality(10)]).toEqual(['perfect', 'good', 'messy']);
  });
});

describe('days', () => {
  it('a different special each day, never the chalkboard pizza', () => {
    const ids = [1, 2, 3, 4, 5, 6].map((d) => dailySpecial(d).id);
    expect(new Set(ids).size).toBe(6);
    expect(ids).not.toContain('pool-party');
  });
  it('every week has rain, a festival and a power cut', () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((d) => eventFor(d).id)).toEqual(['none', 'none', 'rain', 'none', 'festival', 'outage', 'none']);
    expect(eventFor(10).id).toBe('rain');
  });
  it('seasons follow the calendar', () => {
    expect(seasonOf(new Date(2026, 11, 12))).toBe('winter');
    expect(seasonOf(new Date(2026, 9, 31))).toBe('halloween');
    expect(seasonOf(new Date(2026, 6, 1))).toBe('summer');
  });
  it('tickets ask for slices and today’s special', () => {
    const special = dailySpecial(2);
    let sawSpecial = false;
    for (let i = 0; i < 80; i++) {
      const t = generateTicket(2, seeded(i + 1), 't' + i, { special, house: () => 'h1', deliveryShare: 0.5 });
      expect([4, 6, 8]).toContain(t.slices);
      expect(ticketSpeech(t)).toMatch(/slices/);
      if (t.kind === 'delivery') expect(t.houseId).toBe('h1');
      if (t.daily) { sawSpecial = true; expect(t.special).toBe(special.name); expect(ticketSpeech(t)).toContain('today’s special'); }
    }
    expect(sawSpecial).toBe(true);
  });
  it('customers answer questions about slices', () => {
    const t = generateTicket(1, seeded(3), 't');
    expect(replyTo(t, 'how many slices?', []).text).toContain(String(t.slices === 4 ? 'Four' : t.slices));
  });
});

describe('regulars, levels and stickers', () => {
  it('regulars say "the usual" after their first visit', () => {
    const r = REGULARS[0];
    expect(ticketSpeech(regularTicket(r, 'a', 0, 90))).toContain('I’ll be back');
    const again = regularTicket(r, 'b', 3, 90);
    expect(again.usual).toBe(true);
    expect(ticketSpeech(again)).toContain('The usual');
    expect(replyTo(again, 'what is the usual again?', []).text).toContain('You don’t remember?');
  });
  it('hearts go up with perfect pizzas and down with bad ones', () => {
    expect(nextHearts(2, 3, false)).toBe(3);
    expect(nextHearts(2, 2, false)).toBe(2);
    expect(nextHearts(2, 1, false)).toBe(1);
    expect(nextHearts(0, 0, true)).toBe(0);
    expect(nextHearts(5, 3, false)).toBe(5);
  });
  it('levels from reputation', () => {
    expect(levelOf(0).n).toBe(1);
    expect(levelOf(12).n).toBe(2);
    expect(levelOf(1000).n).toBe(7);
    expect(levelPerks(1).customers).toBe(5);
    expect(levelPerks(7).customers).toBe(8);
  });
  it('stickers unlock from stats and are not repeated', () => {
    const stats = { ...emptyStats(), served: 1, burnt: 1 };
    const got = newAchievements({ stats, rep: 0, recipes: [], hearts: {}, owned: [] }, []).map((a) => a.id);
    expect(got).toEqual(['first-pizza', 'burnt']);
    expect(newAchievements({ stats, rep: 0, recipes: [], hearts: {}, owned: [] }, got)).toEqual([]);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
  });
  it('a broken saved profile loads with defaults', () => {
    const store: Record<string, string> = { [PROFILE_KEY]: '{"rep":"x","stats":{"served":4},"hearts":{"nonna":9},"season":"moon"}' };
    (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; }, removeItem: () => {} } };
    const p = loadProfile();
    expect(p.rep).toBe(0);
    expect(p.stats.served).toBe(4);
    expect(p.hearts.nonna).toBe(5);
    expect(p.season).toBe('auto');
    delete (globalThis as { window?: unknown }).window;
  });
});

describe('drinks', () => {
  it('finds the drink a customer means', () => {
    expect(drinkIn('a coke zero please')?.id).toBe('cola-zero');
    expect(drinkIn('a coke please')?.id).toBe('cola');
    expect(drinkIn('sparkling water')?.id).toBe('sparkling');
    expect(drinkIn('a chocolate milkshake')?.id).toBe('shake-chocolate');
    expect(drinkIn('hot chocolate')?.id).toBe('hot-chocolate');
    expect(drinkIn('raspberry italian soda')?.id).toBe('italian-raspberry');
    expect(drinkIn('root beer')).toBeUndefined();
  });
});
