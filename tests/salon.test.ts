import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import {
  COLOURS, LENGTHS, PRICES, customersOn, freshLook, grade, makeCustomer, mixDye, recipeFor, speech, styleFits,
  unlocked, wantedLook, type ColourId,
} from '../src/salon/look';
import { loadSalon } from '../src/salon/progress';
import { lengthY, strandAt, strandX, yToLength, STRANDS } from '../src/salon/Hair';

describe('Snip Lagoon dye mixing', () => {
  it('mixes every recipe, in any order, and makes mud from a wrong mix', () => {
    for (const c of Object.keys(COLOURS).filter((k) => k !== 'mud') as ColourId[]) {
      const r = recipeFor(c);
      expect(mixDye(r)).toBe(c);
      expect(mixDye([...r].reverse())).toBe(c);
    }
    expect(mixDye([])).toBeNull();
    expect(mixDye(['red', 'blue', 'yellow'])).toBe('mud');
    expect(mixDye(['red', 'red', 'white'])).toBe('pink'); // squeezing twice is still the same mix
  });
});

describe('Snip Lagoon customers', () => {
  it('only ask for what is open that day, and always for more than a wash', () => {
    const r = seeded(7);
    for (let day = 1; day <= 8; day++) {
      const open = unlocked(day);
      for (let i = 0; i < 60; i++) {
        const c = makeCustomer(day, i, r);
        expect(c.services[0]).toBe('wash');
        expect(c.services.length).toBeGreaterThan(1);
        for (const s of c.services) expect(open.has(s)).toBe(true);
        if (c.want.length != null) expect(c.want.length).toBeLessThan(c.start.length);
        if (c.want.style) expect(styleFits(c.want.style, c.want.length ?? c.start.length)).toBe(true);
        if (c.want.colour) expect(c.want.colour).not.toBe(c.start.colour);
        expect(c.says.length).toBeGreaterThan(10);
        expect(c.patience).toBeGreaterThan(20);
      }
    }
  });
  it('say what they want in words', () => {
    const s = speech({ length: 6, colour: 'purple', style: 'curls' }, false, () => 0);
    expect(s).toMatch(/shoulder/);
    expect(s).toMatch(/purple/);
    expect(s).toMatch(/curly/);
  });
  it('get busier day by day', () => {
    expect(customersOn(1)).toBeLessThan(customersOn(4));
    expect(customersOn(50)).toBe(8);
  });
});

describe('Snip Lagoon grading', () => {
  const r = seeded(3);
  const c = makeCustomer(6, 1, r);
  it('gives 3 stars and a tip for exactly the look they wanted', () => {
    const g = grade(c, wantedLook(c), 1);
    expect(g.stars).toBe(3);
    const price = c.services.reduce((a, s) => a + PRICES[s], 0);
    expect(g.pay).toBeCloseTo(price, 2);
    expect(g.tip).toBeGreaterThan(0);
  });
  it('takes stars off for a dirty, wet, untouched head', () => {
    const g = grade(c, { ...c.start, wet: 1 }, 1);
    expect(g.stars).toBeLessThan(2);
    expect(g.marks.some((m) => /wet/i.test(m.note))).toBe(true);
  });
  it('notices a cut that is too short', () => {
    const cust = { want: { length: 6 }, services: ['wash', 'cut'] as const, start: freshLook({ length: 9 }) };
    const g = grade({ ...cust, services: [...cust.services] }, freshLook({ length: 2 }), 1);
    expect(g.marks.some((m) => /too short/i.test(m.note))).toBe(true);
    expect(g.stars).toBeLessThan(3);
  });
  it('no tip when they waited too long in the chair', () => {
    expect(grade(c, wantedLook(c), 0).tip).toBe(0);
  });
});

describe('Snip Lagoon hair geometry', () => {
  it('turns a swipe height into a length and back', () => {
    for (const l of LENGTHS) expect(yToLength(lengthY(l.at))).toBeCloseTo(l.at, 5);
  });
  it('finds the strand under each strand centre', () => {
    for (let i = 0; i < STRANDS; i++) expect(strandAt(strandX(i))).toBe(i);
  });
});

describe('Snip Lagoon save', () => {
  it('reads a broken save as a fresh start', () => {
    const fresh = loadSalon('nope');
    expect([fresh.day, fresh.best, fresh.earned, fresh.perfect, fresh.xp]).toEqual([1, 0, 0, 0, 0]);
    expect(loadSalon(JSON.stringify({ day: 4, best: 30, earned: 70, perfect: 2 })).day).toBe(4);
    expect(loadSalon(JSON.stringify({ day: -3 })).day).toBe(1);
  });
});
