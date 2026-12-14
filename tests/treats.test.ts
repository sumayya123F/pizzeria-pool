import { describe, expect, it } from 'vitest';
import { COUNTERS, giftOf } from '../src/game/treats';
import { OWN_SHOPS } from '../src/game/town';
import { OWN_INFO } from '../src/components/places/kit';

describe('being a customer at your own shops', () => {
  it('has a counter at every own shop you go into from a drive (Bakery Bay has its own website shop)', () => {
    for (const kind of Object.keys(OWN_SHOPS).filter((k) => k !== 'Bakery')) {
      expect(COUNTERS[kind], kind).toBeTruthy();
      expect(OWN_INFO[kind], kind).toBeTruthy();
    }
  });
  it('sells a few things, each with a price and a different id', () => {
    for (const c of Object.values(COUNTERS)) {
      expect(c.treats.length).toBeGreaterThanOrEqual(3);
      expect(new Set(c.treats.map((t) => t.id)).size).toBe(c.treats.length);
      for (const t of c.treats) { expect(t.price).toBeGreaterThan(0); expect(t.yum).toBeTruthy(); }
    }
  });
  it('gives chef points once a visit, and give-away treats every time', () => {
    const all = Object.values(COUNTERS).flatMap((c) => c.treats);
    const rep = all.find((t) => t.gift?.kind === 'rep')!, sweets = all.find((t) => t.gift?.kind === 'candies')!;
    expect(giftOf(rep, false)).toEqual(rep.gift);
    expect(giftOf(rep, true)).toBeNull();
    expect(giftOf(sweets, true)).toEqual(sweets.gift);
    // no treat pays back more chef points than a coin each
    for (const t of all) if (t.gift?.kind === 'rep') expect(t.gift.n).toBeLessThanOrEqual(t.price);
  });
});
