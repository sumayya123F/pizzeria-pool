import { describe, expect, it } from 'vitest';
import { FOOT_TOP_SPEED, SHOP_STOPS, TOWN, parkedIn, speedOf, startCar, stepCar } from '../src/game/drive';
import { canFeed, fed, walked, walkers, type Pet } from '../src/game/pets';
import { toFoot } from '../src/components/drive/DeliveryDrive';

const opts = { grip: 1, topSpeed: FOOT_TOP_SPEED, foot: true };

describe('walking round town', () => {
  it('walks at a jog, never faster', () => {
    const c = startCar(TOWN);
    for (let i = 0; i < 120; i++) stepCar(c, { up: true }, 1 / 60, opts);
    expect(speedOf(c)).toBeGreaterThan(FOOT_TOP_SPEED * 0.9);
    expect(speedOf(c)).toBeLessThanOrEqual(FOOT_TOP_SPEED + 1e-6);
  });
  it('turns on the spot, standing still', () => {
    const c = startCar(TOWN);
    const a = c.a;
    for (let i = 0; i < 30; i++) stepCar(c, { left: true }, 1 / 60, opts);
    expect(Math.abs(c.a - a)).toBeGreaterThan(0.5);
    expect(speedOf(c)).toBe(0);
  });
  it('stops quickly when you let go, and walking into things is no bump', () => {
    const c = startCar(TOWN);
    for (let i = 0; i < 60; i++) stepCar(c, { up: true }, 1 / 60, opts);
    for (let i = 0; i < 30; i++) stepCar(c, {}, 1 / 60, opts);
    expect(speedOf(c)).toBe(0);
    for (let i = 0; i < 600; i++) stepCar(c, { up: true, left: i % 120 < 30 }, 1 / 60, opts);
    expect(c.bumps).toBe(0);
  });
  it('goes into a shop from anywhere in its bay, whichever way you face', () => {
    const s = SHOP_STOPS.find((x) => x.bay && !x.bay.free)!;
    const c = { ...startCar(TOWN, { x: s.bay!.x, y: s.bay!.y, a: s.bay!.a + Math.PI / 2 }) };
    expect(parkedIn(c, s)).toBe(false);
    expect(parkedIn(c, s, true)).toBe(true);
  });
  it('says walk, not drive', () => {
    expect(toFoot('Drive to the market')).toBe('Walk to the market');
    expect(toFoot('Park in the bay to visit Rosa’s Bakery')).toBe('Walk into the bay to visit Rosa’s Bakery');
    expect(toFoot('Parked at the library. Press Enter to go in.')).toBe('At the library. Press Enter to go in.');
  });
});

describe('pets at home and on walks', () => {
  const pup: Pet = { id: 'a', kind: 'puppy', name: 'Biscuit', joy: 3, day: '2026-12-15' };
  it('dinner is a heart, once a day', () => {
    const p = fed(pup, '2026-12-15');
    expect(p.joy).toBe(4);
    expect(canFeed(p, '2026-12-15')).toBe(false);
    expect(fed(p, '2026-12-15').joy).toBe(4);
    expect(canFeed(p, '2026-12-16')).toBe(true);
  });
  it('a walk is a heart, once a day', () => {
    const p = walked(pup, '2026-12-15');
    expect(p.joy).toBe(4);
    expect(walked(p, '2026-12-15').joy).toBe(4);
  });
  it('the puppy, kitten and bunny come out; the fish and the budgie stay home', () => {
    const l = ['goldfish', 'puppy', 'budgie', 'kitten', 'bunny', 'puppy'].map((kind, i) => ({ ...pup, id: String(i), kind } as Pet));
    expect(walkers(l).map((p) => p.kind)).toEqual(['puppy', 'kitten', 'bunny']);
  });
});
