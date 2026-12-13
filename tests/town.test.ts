import { describe, expect, it } from 'vitest';
import { MARKET_STOP, PIZZERIA_STOP, SHOP_NAMES, SHOP_STOPS, TOWN, arrived, leaveFrom, startCar, stopById } from '../src/game/drive';
import { MARKET_BY } from '../src/game/market';
import { ING_BY } from '../src/data/ingredients';
import { SHIFT_BONUS, SHIFT_LEN, SHIFT_PAY, TOWN_SHOPS, kindOfStop, oncePerTrip, shiftPay, shiftPlan } from '../src/game/town';
import { seeded } from '../src/lib/svg';

describe('the shops of Slice Street', () => {
  it('every shop in town has a stop on the road outside, and every shop but the market can be visited', () => {
    expect(SHOP_STOPS).toHaveLength(TOWN.shops.length);
    expect(new Set(SHOP_STOPS.map((x) => x.id)).size).toBe(SHOP_STOPS.length);
    for (const st of SHOP_STOPS) {
      expect(st.edge, st.id).toBeGreaterThanOrEqual(0);
      expect(stopById(st.id)).toBe(st);
    }
    expect(stopById('market')).toBe(MARKET_STOP);
    expect(stopById('pizzeria')).toBe(PIZZERIA_STOP);
    expect(stopById('')).toBeUndefined();
    for (const sh of TOWN.shops) {
      if (sh.kind === 'Market') continue;
      const t = TOWN_SHOPS[sh.kind];
      expect(t, sh.kind).toBeTruthy();
      expect(SHOP_NAMES[sh.kind]).toBe(sh.name);
      expect(kindOfStop('shop:' + sh.kind)).toBe(sh.kind);
    }
  });

  it('what the shops sell does something real for the pizzeria', () => {
    for (const shop of Object.values(TOWN_SHOPS)) {
      expect(shop.goods.length, shop.kind).toBeGreaterThan(0);
      expect(shop.job.items.length).toBeGreaterThanOrEqual(4);
      for (const g of shop.goods) {
        expect(g.price).toBeGreaterThanOrEqual(0);
        const e = g.effect;
        if (e.kind === 'own') {
          expect(MARKET_BY[e.id], g.id).toBeTruthy();
          // a little cheaper than the market: worth the detour
          expect(g.price).toBeLessThanOrEqual(MARKET_BY[e.id].price);
          expect(oncePerTrip(g)).toBe(true);
        }
        if (e.kind === 'stock') expect(ING_BY[e.id], g.id).toBeTruthy();
        if (e.kind === 'candies' || e.kind === 'supply') expect(oncePerTrip(g)).toBe(false);
      }
    }
  });

  it('a shift is six customers, never the same thing twice in a row, and pays per customer plus a bonus', () => {
    const rnd = seeded(7);
    for (let n = 0; n < 50; n++) {
      const shop = Object.values(TOWN_SHOPS)[n % Object.keys(TOWN_SHOPS).length];
      const plan = shiftPlan(shop, rnd);
      expect(plan).toHaveLength(SHIFT_LEN);
      plan.forEach((k, i) => {
        expect(k).toBeGreaterThanOrEqual(0);
        expect(k).toBeLessThan(shop.job.items.length);
        if (i) expect(k).not.toBe(plan[i - 1]);
      });
    }
    expect(shiftPay(0)).toBe(0);
    expect(shiftPay(3)).toBe(3 * SHIFT_PAY);
    expect(shiftPay(SHIFT_LEN)).toBe(SHIFT_LEN * SHIFT_PAY + SHIFT_BONUS);
    expect(shiftPay(99)).toBe(shiftPay(SHIFT_LEN));
  });

  it('you can pull away from a shop without stopping there again at once, and stop at it when you come back', () => {
    const bakery = stopById('shop:Bakery')!;
    const car = startCar(TOWN, leaveFrom(bakery));
    expect(arrived(car, bakery)).toBe(true); // which is why the drive ignores the shop you set off from
    expect(arrived({ ...car, x: car.x + 200 }, bakery)).toBe(false);
  });
});
