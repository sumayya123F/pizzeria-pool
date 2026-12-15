import { describe, expect, it } from 'vitest';
import { HOUSES, SHOP_NAMES, SHOP_STOPS, TOWN, projectOn, stopById } from '../src/game/drive';
import { canVisit, isPlace } from '../src/game/town';
import { driverPay, fareFor } from '../src/game/taxi';
import { NEEDS, NEEDS_OF, PET_INFO, PET_KINDS, joyNow, shiftPay, treat, type Pet } from '../src/game/pets';
import { JOB_BY } from '../src/game/today';

describe('the beach, the taxi office and the pet shop', () => {
  it('are in town, with a stop outside, and you can go in', () => {
    for (const kind of ['Beach', 'Taxi', 'Pets']) {
      const shop = TOWN.shops.find((s) => s.kind === kind);
      expect(shop, kind).toBeTruthy();
      expect(stopById('shop:' + kind)).toBeTruthy();
      expect(isPlace(kind) && canVisit(kind), kind).toBe(true);
      expect(SHOP_NAMES[kind]).toBe(shop!.name);
      // nobody's house is underneath
      for (const h of HOUSES) expect(Math.hypot(h.cx - shop!.cx, h.cy - shop!.cy), `${kind} on ${h.id}`).toBeGreaterThan(40);
    }
    expect(SHOP_STOPS.filter((s) => ['shop:Beach', 'shop:Taxi', 'shop:Pets'].includes(s.id))).toHaveLength(3);
  });

  it('the beach is on the seafront', () => {
    const b = TOWN.shops.find((s) => s.kind === 'Beach')!;
    expect(projectOn(TOWN.coast, { x: b.cx, y: b.cy }).d).toBeLessThan(300);
  });

  it('jobs on the board for each', () => {
    expect(JOB_BY.taxi.match({ kind: 'taxi' })).toBe(true);
    expect(JOB_BY.pet.match({ kind: 'pet' })).toBe(true);
    expect(JOB_BY.beach.match({ kind: 'visit', place: 'Beach' })).toBe(true);
  });
});

describe('taxi fares', () => {
  it('cost more the further you go, in 50c steps', () => {
    expect(fareFor(0)).toBe(2);
    expect(fareFor(3500)).toBe(7);
    expect(fareFor(7000)).toBeGreaterThan(fareFor(3500));
    for (const l of [123, 999, 4321]) expect((fareFor(l) * 2) % 1).toBe(0);
  });
  it('pay the driver more for a good drive', () => {
    expect(driverPay(6, 3)).toBeGreaterThan(driverPay(6, 2));
    expect(driverPay(6, 2)).toBeGreaterThan(driverPay(6, 0));
    expect(driverPay(6, 9)).toBe(driverPay(6, 3));
    expect(driverPay(6, 0)).toBeGreaterThan(0);
  });
});

describe('pets', () => {
  it('every pet has a price and a picture, and needs it can have', () => {
    for (const k of PET_KINDS) {
      expect(PET_INFO[k].price).toBeGreaterThan(0);
      expect(NEEDS_OF[k]).toContain('feed');
      expect(NEEDS_OF[k]).toContain('sell');
      for (const n of NEEDS_OF[k]) expect(NEEDS[n]).toBeTruthy();
    }
    expect(NEEDS_OF.goldfish).not.toContain('walk');
  });
  it('joy fades a heart a day without treats, never below one, and treats fill it to five', () => {
    const p: Pet = { id: 'a', kind: 'puppy', name: 'Biscuit', joy: 4, day: '2026-12-10' };
    expect(joyNow(p, '2026-12-10')).toBe(4);
    expect(joyNow(p, '2026-12-12')).toBe(2);
    expect(joyNow(p, '2026-12-30')).toBe(1);
    expect(treat(p, 2, '2026-12-12').joy).toBe(4);
    expect(treat(p, 9, '2026-12-10').joy).toBe(5);
  });
  it('a shift pays more for more animals looked after', () => {
    expect(shiftPay(10, 0)).toBeGreaterThan(shiftPay(3, 0));
    expect(shiftPay(5, 2)).toBeLessThan(shiftPay(5, 0));
    expect(shiftPay(0, 20)).toBe(2);
  });
});
