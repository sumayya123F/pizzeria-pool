import { describe, expect, it } from 'vitest';
import { ING } from '../src/data/ingredients';
import { badgesOf, genName } from '../src/lib/combos';
import { buildPieces, clampUnit, makePortion, scatter } from '../src/lib/scatter';
import { seeded } from '../src/lib/svg';

describe('clampUnit', () => {
  it('leaves points inside the circle alone', () => {
    expect(clampUnit(0.3, -0.4)).toEqual({ x: 0.3, y: -0.4 });
  });
  it('pulls outside points back onto the edge', () => {
    const p = clampUnit(3, 4);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(1);
    expect(p.x / p.y).toBeCloseTo(0.75);
  });
});

describe('scatter', () => {
  it('keeps every piece inside the sauce area', () => {
    const rnd = seeded(1);
    for (const center of [null, { x: 0.95, y: 0 }, { x: -0.7, y: 0.7 }]) {
      const pts = scatter(24, center, 0.6, [], 0.05, rnd);
      expect(pts).toHaveLength(24);
      for (const p of pts) expect(Math.hypot(p.x, p.y)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('clusters around a drop point', () => {
    const pts = scatter(8, { x: 0.5, y: 0.5 }, 0.3, [], 0.1, seeded(2));
    for (const p of pts) expect(Math.hypot(p.x - 0.5, p.y - 0.5)).toBeLessThanOrEqual(0.3 + 1e-9);
  });

  it('spreads pieces apart rather than stacking them', () => {
    const pts = scatter(8, null, 0, [], 0.2, seeded(3));
    let minGap = Infinity;
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) minGap = Math.min(minGap, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    expect(minGap).toBeGreaterThan(0.15);
  });
});

describe('makePortion', () => {
  it('creates the ingredient’s piece count under one portion id', () => {
    for (const ing of ING) {
      const pieces = makePortion(ing.id, null, [], seeded(9));
      expect(pieces).toHaveLength(ing.n);
      expect(new Set(pieces.map((p) => p.portionId)).size).toBe(1);
    }
  });
});

describe('badges and names', () => {
  it('detects the combo badges', () => {
    const ids = (tops: string[]) => badgesOf(buildPieces(tops, seeded(4))).map((b) => b.id);
    expect(ids(['pepperoni', 'mushrooms', 'black-olives'])).toContain('classic');
    expect(ids(['ham', 'pineapple'])).toContain('aloha');
    expect(ids(['jalapenos', 'chili-flakes'])).toContain('fire');
    expect(ids(['mushrooms', 'green-peppers', 'red-onion', 'black-olives', 'spinach'])).toContain('garden');
    expect(ids(['mushrooms', 'green-peppers', 'red-onion', 'black-olives', 'spinach', 'ham'])).not.toContain('garden');
    expect(ids(['pepperoni', 'sausage', 'ham', 'bacon'])).toContain('carnivore');
  });

  it('names pizzas from their toppings', () => {
    expect(genName([])).toBe('The Blank Canvas');
    expect(genName(buildPieces(['jalapenos', 'mushrooms', 'spinach'], seeded(5)))).toBe('The Spicy Garden Inferno');
  });
});
