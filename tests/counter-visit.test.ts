import { describe, expect, it } from 'vitest';
import { BITES, CASE, SCOOP_FLAVOURS, aheadOf, bagTotal, canArt, conePrice, cupPrice, cupSteps, hairBefore, hairPrice, hairSteps, nearestColour, repFor } from '../src/game/counterVisit';
import { PRODUCTS } from '../src/bakery/recipes';

describe('being a customer', () => {
  it('queues 0 to 2 people in front of you', () => {
    expect(aheadOf(() => 0)).toBe(0);
    expect(aheadOf(() => 0.99)).toBe(2);
  });
  it('bakery: the bag costs what is in it', () => {
    expect(bagTotal(['croissant', 'croissant', 'cookie'])).toBeCloseTo(PRODUCTS.croissant.price * 2 + PRODUCTS.cookie.price);
    expect(CASE).not.toContain('cake');
  });
  it('ice cream: holder, scoops and toppings', () => {
    expect(conePrice({ holder: 'cone', scoops: ['vanilla'], tops: [] })).toBe(1.75);
    expect(conePrice({ holder: 'waffle', scoops: ['vanilla', 'mint', 'chocolate'], tops: ['sauce', 'cherry'] })).toBe(5.5);
    expect(SCOOP_FLAVOURS.some((f) => f.id === 'gingerbread')).toBe(false);
  });
  it('café: size costs more, art only on milky coffee', () => {
    expect(cupPrice({ drink: 'latte', size: 'L', art: 'heart' })).toBe(4.5);
    expect(canArt('latte')).toBe(true);
    expect(canArt('tea')).toBe(false);
    const s = cupSteps({ drink: 'latte', size: 'M', art: 'heart' });
    expect(s).toContain('Pull the shot');
    expect(s).toContain('Pour a heart');
    expect(cupSteps({ drink: 'tea', size: 'M', art: 'heart' })).not.toContain('Pour a heart');
  });
  it('salon: every job shows in the mirror', () => {
    const before = hairBefore(nearestColour('#5B3A1E'));
    expect(before.colour).toBe('brown');
    const o = { jobs: ['wash', 'trim', 'colour', 'streak', 'style'] as const, style: 'curls' as const, colour: 'pink' as const, streak: 'blue' as const };
    const st = hairSteps(before, { ...o, jobs: [...o.jobs] });
    const last = st[st.length - 1].h;
    expect(last.colour).toBe('pink');
    expect(last.streaks).toBe('blue');
    expect(last.style).toBe('curls');
    expect(last.wet).toBe(0);
    expect(last.lather).toBe(0);
    expect(last.length).toBeLessThan(before.length);
    expect(hairPrice({ ...o, jobs: ['wash', 'trim'] })).toBe(9);
  });
  it('finds the nearest hair colour', () => {
    expect(nearestColour('#F7D23E')).toBe('blonde');
    expect(nearestColour('nope')).toBe('brown');
  });
  it('a treat lifts your mood once', () => {
    expect(repFor(0)).toBe(0);
    expect(repFor(2)).toBe(1);
    expect(repFor(8)).toBe(2);
    expect(BITES).toBeGreaterThan(1);
  });
});
