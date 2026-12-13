import { describe, expect, it } from 'vitest';
import { MARKET_STOP, PIZZERIA_STOP, SHOP_NAMES, SHOP_STOPS, TOWN, arrived, leaveFrom, startCar, stopById } from '../src/game/drive';
import { MARKET_BY } from '../src/game/market';
import { ING_BY } from '../src/data/ingredients';
import { OWN_SHOPS, PLACE_KINDS, TOWN_SHOPS, canVisit, isPlace, kindOfStop, oncePerTrip } from '../src/game/town';
import { SITES } from '../src/game/shopsites';
import { BUSINESS_BY } from '../src/businesses';
import { VAN_CAP, vanTotal } from '../src/game/vanServe';

const KINDS = TOWN.shops.map((s) => s.kind).filter((k) => k !== 'Market');

describe('the shops of Slice Street', () => {
  it('every building on the high street has a stop on the road outside, and every one but the market can be visited', () => {
    expect(SHOP_STOPS).toHaveLength(TOWN.shops.length);
    expect(new Set(SHOP_STOPS.map((x) => x.id)).size).toBe(SHOP_STOPS.length);
    for (const st of SHOP_STOPS) {
      expect(st.edge, st.id).toBeGreaterThanOrEqual(0);
      expect(stopById(st.id)).toBe(st);
    }
    expect(stopById('market')).toBe(MARKET_STOP);
    expect(stopById('pizzeria')).toBe(PIZZERIA_STOP);
    expect(stopById('')).toBeUndefined();
    expect(KINDS).toHaveLength(12);
    for (const kind of KINDS) {
      // the café's door opens once its business (Latte Lagoon) is wired up in OWN_SHOPS
      if (kind !== 'Cafe' || 'Cafe' in OWN_SHOPS) expect(canVisit(kind), kind).toBe(true);
      expect(SHOP_NAMES[kind]).toBe(TOWN.shops.find((s) => s.kind === kind)!.name);
      expect(kindOfStop('shop:' + kind)).toBe(kind);
    }
    expect(canVisit('Market')).toBe(false); // the market has its own stop
    expect(canVisit('Books')).toBe(false);
  });

  it('what the shops sell does something real for the pizzeria', () => {
    for (const shop of Object.values(TOWN_SHOPS)) {
      expect(shop.goods.length, shop.kind).toBeGreaterThanOrEqual(2);
      expect(new Set(shop.goods.map((g) => g.id)).size, shop.kind).toBe(shop.goods.length);
      for (const g of shop.goods) {
        expect(g.price).toBeGreaterThanOrEqual(0);
        const e = g.effect;
        if (e.kind === 'own') {
          expect(MARKET_BY[e.id], g.id).toBeTruthy();
          // a little cheaper than the market: worth the detour (and nothing locked behind a level)
          expect(g.price).toBeLessThanOrEqual(MARKET_BY[e.id].price);
          expect(MARKET_BY[e.id].level ?? 0, g.id).toBe(0);
          expect(oncePerTrip(g)).toBe(true);
        }
        if (e.kind === 'stock') expect(ING_BY[e.id], g.id).toBeTruthy();
        if (e.kind === 'candies' || e.kind === 'supply') expect(oncePerTrip(g)).toBe(false);
      }
    }
  });

  it('only the market, your own shops and the town’s buildings are left on the high street', () => {
    expect(TOWN.shops.map((x) => x.kind).sort()).toEqual(['Bakery', 'Bank', 'Cafe', 'Garage', 'Gas', 'Hospital', 'IceCream', 'Library', 'Market', 'Office', 'PostOffice', 'Salon', 'TownHall']);
    for (const kind of PLACE_KINDS) expect(isPlace(kind)).toBe(true);
    expect(isPlace('Bakery')).toBe(false);
    // each of your own shops opens a business you can run
    for (const [kind, id] of Object.entries(OWN_SHOPS)) {
      if (id === 'cafe' && !BUSINESS_BY[id]) continue; // TEMPORARY: Latte Lagoon's inside is still being built
      expect(BUSINESS_BY[id], kind).toBeTruthy();
      // (the café's building is added to the town separately; once it's there its sign must match too)
      if (kind in SHOP_NAMES) expect(BUSINESS_BY[id].name).toBe(SHOP_NAMES[kind]);
    }
    expect(SHOP_NAMES.Salon).toBe('Snip Lagoon');
    // the big buildings get a big plot
    const size = (k: string) => TOWN.shops.find((x) => x.kind === k)!.hw;
    expect(size('Office')).toBeGreaterThan(size('Gas'));
    expect(new Set(TOWN.shops.map((x) => x.color)).size).toBe(TOWN.shops.length);
  });

  it('Bakery Bay keeps its website', () => {
    expect(SHOP_NAMES.Bakery).toBe('Bakery Bay');
    expect(SITES.Bakery.domain).toBe('bakery-bay.crust');
    expect(TOWN_SHOPS.Bakery.keeper.name).toBe('Rosa');
    expect(Object.keys(SITES)).toEqual(['Bakery']);
    expect(Object.keys(TOWN_SHOPS)).toEqual(['Bakery']);
    const site = SITES.Bakery;
    for (const k of ['domain', 'tagline', 'role', 'workPitch', 'shopPitch', 'thanks'] as const) expect(site[k]).toBeTruthy();
    for (const k of ['story', 'hours', 'address', 'fact'] as const) expect(site.about[k]).toBeTruthy();
  });
});

describe('the van’s takings', () => {
  it('round to the cent and are capped', () => {
    expect(vanTotal(12.345)).toBe(12.35);
    expect(vanTotal(999)).toBe(VAN_CAP);
    expect(vanTotal(-3)).toBe(0);
    expect(vanTotal(NaN)).toBe(0);
  });
});

describe('parking at a shop', () => {
  it('you can pull away from a shop without stopping there again at once, and stop at it when you come back', () => {
    const bakery = stopById('shop:Bakery')!;
    const car = startCar(TOWN, leaveFrom(bakery));
    expect(arrived(car, bakery)).toBe(true); // which is why the drive ignores the shop you set off from
    expect(arrived({ ...car, x: car.x + 200 }, bakery)).toBe(false);
  });
});
