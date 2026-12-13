import { describe, expect, it } from 'vitest';
import { INGREDIENTS, PRODUCTS, PRODUCT_IDS, UPGRADES, newOn, ovenSlots, productsOn, stationsFor, type ProductId } from '../src/bakery/recipes';
import {
  BURNT, GOLDEN, ROLL_START, ROLL_TARGET, bakeScore, bakeState, bakeWord, batchQuality, borderScore, crustColor, cutScore, dipScore, doneness, fillScore,
  frostScore, heatRate, kneadScore, kneadZone, measureScore, measureWord, mixHex, mixScore, nameScore, plaitNext, plaitScore, proofScore, proofWord,
  qualityStars, rollScore, tempPenalty, twistScore,
} from '../src/bakery/skills';
import { buyUpgrade, endDay, freshSave, parseSave } from '../src/bakery/save';

describe('Bakery Bay recipes', () => {
  it('every product is complete and bakeable', () => {
    for (const id of PRODUCT_IDS) {
      const p = PRODUCTS[id];
      expect(p.id).toBe(id);
      expect(p.steps[0], id).toBe('mix');
      expect(p.steps, id).toContain('shape');
      expect(p.steps, id).toContain('oven');
      expect(p.steps.indexOf('oven')).toBeGreaterThan(p.steps.indexOf('shape'));
      if (p.steps.includes('proof')) {
        expect(p.proof, id).toBeGreaterThan(0);
        expect(p.steps.indexOf('proof')).toBe(p.steps.indexOf('oven') - 1);
      }
      expect(p.price).toBeGreaterThan(0);
      expect(p.yield).toBeGreaterThanOrEqual(1);
      expect(Object.keys(p.recipe).length, id).toBeGreaterThanOrEqual(3);
      for (const [ing, n] of Object.entries(p.recipe)) {
        const g = INGREDIENTS[ing as keyof typeof INGREDIENTS];
        expect(g, ing).toBeTruthy();
        if (g.how === 'count') expect(n).toBeLessThanOrEqual(g.rate);
      }
      expect(p.knead.zone[0]).toBeLessThan(p.knead.zone[1]);
      expect(p.dough).toMatch(/^#[0-9A-F]{6}$/i);
      expect(p.baked).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it('day 1 teaches the basics and every station is used by day 4', () => {
    expect(productsOn(1)).toEqual(expect.arrayContaining(['loaf', 'croissant', 'cookie', 'cake']));
    expect(productsOn(1)).not.toContain('eclair');
    expect(stationsFor(productsOn(1))).toEqual(expect.arrayContaining(['mix', 'shape', 'proof', 'oven', 'decorate']));
    expect(stationsFor(productsOn(4)).sort()).toEqual(['decorate', 'fill', 'glaze', 'mix', 'oven', 'proof', 'shape']);
    expect(productsOn(1, true)).toHaveLength(PRODUCT_IDS.length);
    expect(newOn(3)).toEqual(['doughnut']);
    expect(ovenSlots([])).toBe(3);
    expect(ovenSlots(['oven4'])).toBe(4);
    expect(new Set(UPGRADES.map((u) => u.id)).size).toBe(UPGRADES.length);
  });
});

describe('Bakery Bay stations', () => {
  it('measuring: spot on is perfect, way off is worthless', () => {
    expect(measureScore(300, 300)).toBe(1);
    expect(measureScore(310, 300)).toBe(1);
    expect(measureScore(240, 300)).toBeGreaterThan(0.5);
    expect(measureScore(240, 300)).toBeLessThan(1);
    expect(measureScore(0, 300)).toBe(0);
    expect(measureScore(600, 300)).toBe(0);
    expect(measureWord(300, 300)).toBe('Spot on!');
    expect(measureWord(270, 300)).toMatch(/short/);
    expect(measureWord(500, 300)).toMatch(/much/);
  });

  it('kneading: lumpy, smooth, then tough; the mixer widens the zone', () => {
    const p = PRODUCTS.loaf;
    const z = kneadZone(p);
    expect(kneadScore((z[0] + z[1]) / 2, z)).toBe(1);
    expect(kneadScore(10, z)).toBeLessThan(0.3);
    expect(kneadScore(100, z)).toBeLessThan(0.7);
    const m = kneadZone(p, true);
    expect(m[0]).toBeLessThan(z[0]);
    expect(kneadScore(z[0] - 4, m)).toBe(1);
    expect(mixScore([1, 1, 1], 1)).toBe(1);
    expect(mixScore([1, 1], 0)).toBeCloseTo(0.55);
  });

  it('shaping: rolling, cutting, plaiting, twisting and filling', () => {
    expect(rollScore(ROLL_TARGET)).toBe(1);
    expect(rollScore(ROLL_START)).toBeLessThan(0.1);
    expect(rollScore(ROLL_TARGET - 2)).toBeLessThan(rollScore(ROLL_TARGET + 1));
    const grid = Array.from({ length: 8 }, (_, i) => ({ x: 20 + (i % 4) * 20, y: 30 + Math.floor(i / 4) * 30 }));
    expect(cutScore(grid, 8)).toBe(1);
    expect(cutScore(grid.map(() => ({ x: 50, y: 50 })), 8)).toBeLessThan(0.5);
    expect(cutScore([], 8)).toBe(0);
    expect(plaitNext(0)).toBe('L');
    expect(plaitScore(['L', 'R', 'L', 'R', 'L', 'R'])).toBe(1);
    expect(plaitScore(['L', 'L', 'L', 'R', 'L', 'R'])).toBeCloseTo(5 / 6);
    expect(twistScore([1, 1, 0.9])).toBe(1);
    expect(twistScore([0.2])).toBeLessThan(0.5);
    expect(fillScore(0.7)).toBe(1);
    expect(fillScore(1.1)).toBeLessThan(0.3);
    expect(fillScore(0.3)).toBeLessThan(0.5);
  });

  it('the oven: raw, pale, golden, dark, burnt; hotter is faster but uneven', () => {
    const p = PRODUCTS.croissant;
    expect(doneness(p, p.bake, p.temp)).toBeCloseTo(1);
    expect(heatRate(p, 'warm')).toBeLessThan(heatRate(p, 'hot'));
    expect(bakeState(0.2)).toBe('raw');
    expect(bakeState(0.8)).toBe('pale');
    expect(bakeState(1)).toBe('golden');
    expect(bakeState(1.3)).toBe('dark');
    expect(bakeState(BURNT)).toBe('burnt');
    expect(bakeScore(1)).toBe(1);
    expect(bakeScore(GOLDEN[0] - 0.05)).toBeLessThan(1);
    expect(bakeScore(BURNT + 0.1)).toBe(0);
    expect(bakeScore(1, tempPenalty('warm', p))).toBeLessThan(1);
    expect(tempPenalty('hot', p)).toBe(0);
    expect(bakeWord(1, 0.25, 1)).toMatch(/too hot/);
    expect(bakeWord(1)).toMatch(/Golden/);
    // what you see: the crust darkens as it bakes
    expect(crustColor(p, 0)).toBe(p.dough.toLowerCase());
    expect(crustColor(p, 1)).toBe(p.baked.toLowerCase());
    expect(mixHex('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });

  it('proving: doubled is right, too long collapses', () => {
    expect(proofScore(1)).toBe(1);
    expect(proofScore(0.4)).toBeLessThan(0.7);
    expect(proofScore(2)).toBeLessThan(0.3);
    expect(proofWord(1)).toBe('Doubled!');
    expect(proofWord(2)).toBe('Collapsed!');
  });

  it('decorating: smooth frosting, a full border, the right name and a good dip', () => {
    expect(frostScore(Array(12).fill(2))).toBe(1);
    expect(frostScore(Array(12).fill(1))).toBe(0.5);
    expect(borderScore(Array(16).fill(true), 0)).toBe(1);
    expect(borderScore(Array(16).fill(true), 4)).toBeLessThan(1);
    expect(nameScore('Milo', 'MILO', 0)).toBe(1);
    expect(nameScore('Milo', 'MIL', 1)).toBeLessThan(0.75);
    expect(dipScore(0.8)).toBe(1);
    expect(dipScore(0.1)).toBeLessThan(0.3);
    expect(dipScore(3)).toBeLessThan(0.3);
    expect(batchQuality([1, 0.5])).toBe(0.75);
    expect(qualityStars(0.9)).toBe(3);
    expect(qualityStars(0.1)).toBe(0);
  });
});

describe('Bakery Bay save', () => {
  it('reads broken saves safely and keeps the bests', () => {
    expect(parseSave(null)).toEqual(freshSave());
    expect(parseSave('not json')).toEqual(freshSave());
    expect(parseSave('{"day":-4,"bestDay":"lots","upgrades":[1,"mixer","mixer"],"hearts":{"finn":99}}')).toMatchObject({ day: 1, bestDay: 0, upgrades: ['mixer'], hearts: { finn: 5 } });
    const s = freshSave();
    const a = endDay(s, { total: 40, stars: 30, birthday: false, hearts: { finn: 1 }, known: ['finn'] });
    expect(a).toMatchObject({ day: 2, bestDay: 40, bestStars: 30, earned: 40, newBest: true, known: ['finn'] });
    const b = endDay(a, { total: 20, stars: 10, birthday: true, hearts: {}, known: [] });
    expect(b).toMatchObject({ day: 3, bestDay: 40, earned: 60, newBest: false, lastBirthday: 2, birthdays: 1, known: ['finn'] });
    expect(parseSave(JSON.stringify(b)).day).toBe(3);
  });

  it('buys upgrades once, with enough money', () => {
    const s = freshSave();
    expect(buyUpgrade(s, 'mixer', 16, 10)).toBeNull();
    const t = buyUpgrade(s, 'mixer', 16, 20)!;
    expect(t.upgrades).toEqual(['mixer']);
    expect(buyUpgrade(t, 'mixer', 16, 99)).toBeNull();
  });
});

export type { ProductId };
