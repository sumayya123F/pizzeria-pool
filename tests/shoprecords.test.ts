import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { shopRecords } from '../src/game/shopRecords';
import { lsSet } from '../src/lib/storage';
import { SAVE_KEY as BAKERY_KEY } from '../src/bakery/save';
import { CAFE_KEY } from '../src/cafe/save';
import { BUSINESSES } from '../src/businesses';

let ls: Record<string, string> = {};
beforeEach(() => {
  ls = {};
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => ls[k] ?? null, setItem: (k: string, v: string) => { ls[k] = String(v); }, removeItem: (k: string) => { delete ls[k]; } } };
});
afterEach(() => { delete (globalThis as { window?: unknown }).window; });

describe('reviews and challenges from every shop, for home', () => {
  it('lists every challenge of every shop, unplayed at first', () => {
    for (const b of BUSINESSES.filter((x) => x.id !== 'pizzeria')) {
      const r = shopRecords(b.id);
      expect(r.challenges.length, b.id).toBeGreaterThan(3);
      for (const c of r.challenges) { expect(c.name).toBeTruthy(); expect(c.stars).toBeGreaterThanOrEqual(0); }
    }
  });
  it('reads each shop’s own reviews and bests, not the pizzeria’s', () => {
    lsSet(BAKERY_KEY, JSON.stringify({ v: 2, day: 3, reviews: [{ name: 'Mo', stars: 3, text: 'Lovely buns!', day: 2 }], challenges: { rush: { best: 11, stars: 2 } } }));
    const b = shopRecords('bakery');
    expect(b.reviews.map((r) => r.text)).toContain('Lovely buns!');
    expect(b.challenges.find((c) => c.id === 'rush')).toMatchObject({ best: 11, stars: 2 });
    lsSet(CAFE_KEY, JSON.stringify({ v: 2, day: 2, reviews: [{ who: 'Ava', stars: 2, text: 'Good latte.', day: 1 }] }));
    expect(shopRecords('cafe').reviews[0]).toMatchObject({ name: 'Ava', stars: 2, text: 'Good latte.' });
  });
});
