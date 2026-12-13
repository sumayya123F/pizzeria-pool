import { describe, expect, it } from 'vitest';
import { MARKET_STOP, PIZZERIA_STOP, SHOP_NAMES, SHOP_STOPS, TOWN, arrived, leaveFrom, startCar, stopById } from '../src/game/drive';
import { MARKET_BY } from '../src/game/market';
import { ING_BY } from '../src/data/ingredients';
import { TOWN_SHOPS, kindOfStop, oncePerTrip } from '../src/game/town';
import { GAMES } from '../src/game/shopgames';
import { SITES } from '../src/game/shopsites';
import {
  SHIFT_CAP, SHIFT_CUSTOMERS, addPart, countIn, describeBuild, emptyBuild, extras, gradeBuild, makeOrder, makeShift, orderLines, orderPrice, partsIn,
  payFor, shiftStars, shiftTotal, speechOf, whyFull, type Build, type GameDef,
} from '../src/game/shopgame';
import { seeded } from '../src/lib/svg';

const KINDS = TOWN.shops.map((s) => s.kind).filter((k) => k !== 'Market');
/** Shops with a build-to-order shift. Not the bakery: Bakery Bay is a whole business you run (src/bakery). */
const GAME_KINDS = KINDS.filter((k) => k !== 'Bakery');

/** Builds an order by tapping its parts in, the way a player would. */
const tapIn = (def: GameDef, o: Build) => {
  let b = emptyBuild(def);
  for (const s of def.slots) for (const id of o[s.id] ?? []) b = addPart(def, b, s.id, id);
  return b;
};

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
    expect(KINDS).toHaveLength(16);
    for (const kind of KINDS) {
      expect(TOWN_SHOPS[kind], kind).toBeTruthy();
      expect(SHOP_NAMES[kind]).toBe(TOWN.shops.find((s) => s.kind === kind)!.name);
      expect(kindOfStop('shop:' + kind)).toBe(kind);
    }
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

  it('every shop has a complete website, and every shop but the bakery a game', () => {
    expect(SHOP_NAMES.Bakery).toBe('Bakery Bay');
    expect(SITES.Bakery.domain).toBe('bakery-bay.crust');
    expect(TOWN_SHOPS.Bakery.keeper.name).toBe('Rosa');
    expect(GAMES.Bakery).toBeUndefined();
    for (const kind of KINDS) {
      const site = SITES[kind];
      expect(site, kind).toBeTruthy();
      expect(site.kind).toBe(kind);
      for (const k of ['domain', 'tagline', 'role', 'workPitch', 'shopPitch', 'thanks'] as const) expect(site[k], `${kind} ${k}`).toBeTruthy();
      for (const k of ['story', 'hours', 'address', 'fact'] as const) expect(site.about[k], `${kind} about.${k}`).toBeTruthy();
      expect(site.hero.title && site.hero.sub).toBeTruthy();
      for (const c of Object.values(site.colors)) expect(c).toMatch(/^#[0-9A-Fa-f]{6}$/);
      // only original names: no real brands, and every shop on its own pretend address
      expect(site.domain).toMatch(/^[a-z-]+\.crust$/);
      if (kind === 'Bakery') continue;
      const def = GAMES[kind];
      expect(def, kind).toBeTruthy();
      expect(def.kind).toBe(kind);
      expect(def.slots.length, kind).toBeGreaterThanOrEqual(2);
      expect(new Set(def.slots.map((s) => s.id)).size).toBe(def.slots.length);
      for (const s of def.slots) {
        expect(s.opts.length, `${kind}.${s.id}`).toBeGreaterThanOrEqual(1);
        expect(new Set(s.opts.map((o) => o.id)).size).toBe(s.opts.length);
        for (const o of s.opts) expect(o.color, `${kind}.${s.id}.${o.id}`).toMatch(/^#[0-9A-Fa-f]{3,6}$/);
        if (s.kind !== 'one') expect(s.max, `${kind}.${s.id} needs a max`).toBeGreaterThan(0);
      }
      // the finished example is a valid, perfect order
      const sample = def.sample;
      expect(gradeBuild(def, sample, tapIn(def, sample)).stars, kind).toBe(3);
      expect(speechOf(def, sample).length).toBeGreaterThan(10);
    }
    expect(Object.keys(GAMES).sort()).toEqual([...GAME_KINDS].sort());
    expect(Object.keys(SITES).sort()).toEqual([...KINDS].sort());
    // every shop's site looks different
    expect(new Set(KINDS.map((k) => SITES[k].colors.brand)).size).toBe(KINDS.length);
    expect(new Set(KINDS.map((k) => SITES[k].domain)).size).toBe(KINDS.length);
  });
});

describe('the build-to-order game', () => {
  it('makes orders that can always be built, and that read as sensible words', () => {
    const rnd = seeded(11);
    for (const kind of GAME_KINDS) {
      const def = GAMES[kind];
      for (let n = 0; n < 60; n++) {
        const o = makeOrder(def, n % 5, rnd);
        for (const s of def.slots) {
          const xs = o[s.id];
          expect(Array.isArray(xs), `${kind}.${s.id}`).toBe(true);
          if (s.kind === 'one') {
            expect(xs.length).toBeLessThanOrEqual(1);
            if (!s.optional) expect(xs.length, `${kind}.${s.id} is needed`).toBe(1);
          } else {
            expect(xs.length).toBeLessThanOrEqual(s.max!);
            if (s.maxEach) for (const id of xs) expect(countIn(xs, id)).toBeLessThanOrEqual(s.maxEach);
            if (s.unique) expect(new Set(xs).size).toBe(xs.length);
          }
          for (const id of xs) expect(s.opts.some((x) => x.id === id), `${kind}.${s.id}.${id}`).toBe(true);
        }
        // tapping in exactly what was asked is always possible, and perfect
        const b = tapIn(def, o);
        expect(b, kind).toEqual(o);
        const g = gradeBuild(def, o, b);
        expect(g.stars).toBe(3);
        expect(g.accuracy).toBe(1);
        expect(g.mistake).toBe('');
        const words = speechOf(def, o);
        expect(words, kind).not.toMatch(/undefined|NaN|\b1 [a-z]+s\b(?! records| books| vitamins| buttons)/);
        expect(describeBuild(def, b)).toContain(def.thing);
      }
    }
  });

  it('gets harder through the shift: first customers want less', () => {
    for (const kind of GAME_KINDS) {
      const def = GAMES[kind];
      const rnd = seeded(5);
      const avg = (level: number) => {
        let t = 0;
        for (let i = 0; i < 200; i++) t += partsIn(makeOrder(def, level, rnd));
        return t / 200;
      };
      expect(avg(0), kind).toBeLessThan(avg(4));
    }
  });

  it('a shift is five customers, easiest first, each with a name, a look and the patience to wait', () => {
    const def = GAMES.Flowers;
    const shift = makeShift(def, seeded(3));
    expect(shift).toHaveLength(SHIFT_CUSTOMERS);
    expect(new Set(shift.map((c) => c.name)).size).toBe(SHIFT_CUSTOMERS);
    shift.forEach((c, i) => {
      expect(c.level).toBe(i);
      expect(c.patience).toBeGreaterThanOrEqual(30);
      expect(c.look.skin).toMatch(/^#/);
    });
  });

  it('pets get the food they eat', () => {
    const rnd = seeded(9);
    const eats: Record<string, string> = { puppy: 'kibble', kitten: 'tuna', bunny: 'carrot', fish: 'fishfood', hamster: 'seeds', parrot: 'seeds' };
    for (let i = 0; i < 50; i++) {
      const o = makeOrder(GAMES.Pets, i % 5, rnd);
      expect(o.food[0]).toBe(eats[o.pet[0]]);
    }
  });

  it('grades like the pizza shop: wrong parts, wrong amounts, wrong order and extras all cost stars', () => {
    const cafe = GAMES.Café;
    const o: Build = { size: ['L'], drink: ['coffee'], milk: [], extras: ['sugar', 'sugar'], art: [] };
    const perfect = tapIn(cafe, o);
    expect(gradeBuild(cafe, o, perfect).stars).toBe(3);
    // the ticket ticks things off as you build
    const half = { ...emptyBuild(cafe), size: ['L'], extras: ['sugar'] };
    const lines = orderLines(cafe, o, half);
    expect(lines.find((l) => l.key === 'size')!.ok).toBe(true);
    expect(lines.find((l) => l.key === 'extras:sugar')).toMatchObject({ ok: false, have: 1, want: 2 });
    // wrong drink
    const wrong = gradeBuild(cafe, o, { ...perfect, drink: ['cocoa'] });
    expect(wrong.stars).toBeLessThan(3);
    expect(wrong.mistake).toMatch(/coffee/i);
    // one sugar cube short
    const short = gradeBuild(cafe, o, { ...perfect, extras: ['sugar'] });
    expect(short.stars).toBe(2);
    expect(short.mistake).toMatch(/2 sugar cube/);
    // something extra
    const extra = { ...perfect, extras: ['sugar', 'sugar', 'biscuit'] };
    expect(extras(cafe, o, extra)).toEqual(['extras:biscuit']);
    expect(gradeBuild(cafe, o, extra).stars).toBe(2);
    expect(gradeBuild(cafe, o, extra).mistake).toMatch(/biscuit/);
    // nothing at all
    expect(gradeBuild(cafe, o, emptyBuild(cafe)).stars).toBe(0);

    // order matters for sandwich layers
    const deli = GAMES.Deli;
    const io: Build = { bread: ['rye'], fill: ['ham', 'cheese'], sauce: [] };
    expect(gradeBuild(deli, io, tapIn(deli, io)).stars).toBe(3);
    const swapped = gradeBuild(deli, io, { bread: ['rye'], fill: ['cheese', 'ham'], sauce: [] });
    expect(swapped.stars).toBeLessThan(3);
    expect(swapped.mistake).toMatch(/order/);
    // a ribbon nobody asked for is an extra
    const fl = GAMES.Flowers;
    const fo: Build = { stems: ['rose', 'rose'], wrap: ['kraft'], ribbon: [] };
    expect(gradeBuild(fl, fo, { ...tapIn(fl, fo), ribbon: ['red'] }).stars).toBeLessThan(3);
  });

  it('the tray stops at the limits', () => {
    const def = GAMES.Deli;
    let b = emptyBuild(def);
    for (let i = 0; i < 9; i++) b = addPart(def, b, 'fill', 'ham');
    expect(b.fill).toHaveLength(6);
    expect(whyFull(def, b, 'fill', 'ham')).toMatch(/6/);
    const bike = GAMES.Bikes;
    const bb = addPart(bike, emptyBuild(bike), 'extras', 'lamp');
    expect(addPart(bike, bb, 'extras', 'lamp')).toBe(bb);
    // picking another option in a one-slot swaps it
    b = addPart(def, b, 'bread', 'white');
    b = addPart(def, b, 'bread', 'rye');
    expect(b.bread).toEqual(['rye']);
    // books: each one once
    const bk = GAMES.Books;
    let s = addPart(bk, emptyBuild(bk), 'books', 'cook');
    expect(addPart(bk, s, 'books', 'cook')).toBe(s);
    s = addPart(bk, s, 'nope', 'cook');
    expect(s.books).toEqual(['cook']);
  });

  it('pays per order, tips for quick perfect work, and caps a shift', () => {
    const def = GAMES.Café;
    const o: Build = { size: ['M'], drink: ['cocoa'], milk: [], extras: [], art: [] };
    const price = orderPrice(def, o);
    expect(price).toBeCloseTo(def.price.base + 2 * def.price.per, 5);
    expect(payFor(def, o, 0, 1)).toEqual({ pay: 0, tip: 0 });
    expect(payFor(def, o, 1, 1).pay).toBeCloseTo(price * 0.5, 2);
    expect(payFor(def, o, 2, 1)).toEqual({ pay: Math.round(price * 0.8 * 100) / 100, tip: 0 });
    const fast = payFor(def, o, 3, 1);
    const slow = payFor(def, o, 3, 0.1);
    expect(fast.pay).toBe(price);
    expect(fast.tip).toBeGreaterThan(slow.tip);
    expect(slow.tip).toBeGreaterThan(0);
    expect(payFor(def, o, 3, 0).tip).toBe(0);
    // harder orders are worth more
    const big: Build = { size: ['M'], drink: ['cocoa'], milk: ['oat'], extras: ['mallow', 'mallow', 'biscuit'], art: ['heart'] };
    expect(orderPrice(def, big)).toBeGreaterThan(price);
    expect(shiftTotal(12.345)).toBe(12.35);
    expect(shiftTotal(999)).toBe(SHIFT_CAP);
    expect(shiftTotal(-3)).toBe(0);
    expect(shiftTotal(NaN)).toBe(0);
    expect(shiftStars([1, 1, 1, 1, 1])).toBe(3);
    expect(shiftStars([1, 0.8, 0.7, 0.8, 0.9])).toBe(2);
    expect(shiftStars([0, 0, 0.5, 0, 0])).toBe(0);
    expect(shiftStars([])).toBe(0);
  });

  it('a perfect, quick shift pays a fair amount, under the cap for most shops', () => {
    for (const kind of GAME_KINDS) {
      const def = GAMES[kind];
      const shift = makeShift(def, seeded(21));
      const earned = shift.reduce((t, c) => { const p = payFor(def, c.order, 3, 0.7); return t + p.pay + p.tip; }, 0);
      expect(earned, kind).toBeGreaterThan(8);
      expect(earned, kind).toBeLessThan(SHIFT_CAP * 1.4);
    }
  });

  it('you can pull away from a shop without stopping there again at once, and stop at it when you come back', () => {
    const bakery = stopById('shop:Bakery')!;
    const car = startCar(TOWN, leaveFrom(bakery));
    expect(arrived(car, bakery)).toBe(true); // which is why the drive ignores the shop you set off from
    expect(arrived({ ...car, x: car.x + 200 }, bakery)).toBe(false);
  });
});
