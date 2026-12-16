import { describe, expect, it } from 'vitest';
import { HOUSES, HOUSE_BY, SHOP_STOPS, TOWN } from '../src/game/drive';
import { CATS, DEFAULTS, FURNITURE, FURN_BY, SHIFT_CUSTOMERS, boughtItem, decorOf, freshHome, loadHome, makeAsk, owns, payFor, usedItem } from '../src/game/furniture';
import { SELL_BACK, forSale, homeCost, housePrice, listing, moveCost } from '../src/game/realestate';
import { PLACES, searchPlaces } from '../src/game/places';
import { SAVE_KEYS } from '../src/lib/account';

const seq = (seed: number) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

describe('Snug Harbour Homes in town', () => {
  it('is on the map, and the houses are where they always were', () => {
    const shop = TOWN.shops.find((s) => s.kind === 'Homes');
    expect(shop?.name).toBe('Snug Harbour Homes');
    expect(SHOP_STOPS.some((s) => s.id === 'shop:Homes' || s.label.includes('Snug Harbour'))).toBe(true);
    // saved houses keep working: the store was put in after them
    expect(HOUSES.length).toBeGreaterThanOrEqual(43);
    expect(HOUSES.slice(0, 3).map((h) => h.id)).toEqual(['7-station-road', '6-station-road', '18-station-road']);
  });
  it('can be found on Slice Maps', () => {
    const r = searchPlaces('furniture', { from: { x: 0, y: 0 } }, PLACES);
    expect(r.hits[0]?.place.name).toBe('Snug Harbour Homes');
  });
  it('is saved with your account', () => {
    expect(SAVE_KEYS).toContain('pp-home');
  });
});

describe('furniture', () => {
  it('has a free one of each kind that every house starts with', () => {
    for (const c of CATS) {
      expect(FURN_BY[DEFAULTS[c.id]].price).toBe(0);
      expect(FURNITURE.filter((f) => f.cat === c.id && f.price > 0).length).toBeGreaterThan(1);
    }
    expect(new Set(FURNITURE.map((f) => f.id)).size).toBe(FURNITURE.length);
  });
  it('buys things, puts them in the house and swaps back', () => {
    let h = freshHome();
    expect(owns(h, 'bed-car')).toBe(false);
    h = boughtItem(h, 'bed-car');
    expect(owns(h, 'bed-car')).toBe(true);
    expect(decorOf(h).bed).toBe('bed-car');
    h = usedItem(h, 'bed-classic');
    expect(decorOf(h).bed).toBe('bed-classic');
    // you can't use what you haven't bought
    expect(decorOf(usedItem(h, 'bed-cloud')).bed).toBe('bed-classic');
  });
  it('loads a save safely', () => {
    expect(loadHome(null)).toEqual(freshHome());
    expect(loadHome('nonsense')).toEqual(freshHome());
    const h = loadHome(JSON.stringify({ paid: 220, own: ['sofa-velvet', 'not-a-thing'], use: { sofa: 'sofa-velvet', bed: 'bed-car', rug: 'sofa-velvet' } }));
    expect(h.paid).toBe(220);
    expect(h.own).toEqual(['sofa-velvet']);
    expect(h.use).toEqual({ sofa: 'sofa-velvet' });
    expect(loadHome(JSON.stringify({ paid: -5 })).paid).toBe(0);
  });
});

describe('working at the store', () => {
  it('asks for one thing and offers four different ones, the right one among them', () => {
    const rnd = seq(7);
    for (let i = 0; i < 200; i++) {
      const a = makeAsk(rnd);
      expect(a.choices).toHaveLength(4);
      expect(new Set(a.choices).size).toBe(4);
      expect(a.choices).toContain(a.answer);
      expect(a.text).toBe(FURN_BY[a.answer].ask);
      expect(FURN_BY[a.answer].price).toBeGreaterThan(0);
    }
  });
  it('skips what the last customers wanted', () => {
    const rnd = seq(3);
    const not = FURNITURE.filter((f) => f.price > 0).slice(0, 10).map((f) => f.id);
    for (let i = 0; i < 50; i++) expect(not).not.toContain(makeAsk(rnd, not).answer);
  });
  it('pays more for finding it first time, and tips for being quick', () => {
    expect(payFor(1, 5)).toBe(6);
    expect(payFor(1, 12)).toBe(5);
    expect(payFor(1, 30)).toBe(4);
    expect(payFor(2, 5)).toBe(2);
    expect(payFor(4, 5)).toBe(1);
    expect(SHIFT_CUSTOMERS * payFor(1, 5)).toBeGreaterThanOrEqual(30);
  });
});

describe('houses for sale', () => {
  it('prices every house, bigger houses costing more', () => {
    for (const h of HOUSES) {
      const p = housePrice(h.id);
      expect(p).toBeGreaterThan(0);
      expect(p % 5).toBe(0);
    }
    const avg = (id: string) => { const ps = HOUSES.filter((h) => listing(h.id)!.plan.id === id).map((h) => housePrice(h.id)); return ps.reduce((a, b) => a + b, 0) / ps.length; };
    expect(avg('villa')).toBeGreaterThan(avg('cottage'));
  });
  it('lists every house but yours, cheapest first', () => {
    const mine = HOUSES[5].id;
    const all = forSale(mine);
    expect(all).toHaveLength(HOUSES.length - 1);
    expect(all.some((l) => l.id === mine)).toBe(false);
    for (let i = 1; i < all.length; i++) expect(all[i].price).toBeGreaterThanOrEqual(all[i - 1].price);
    for (const l of all) { expect(l.address).toBe(HOUSE_BY[l.id].label); expect(l.features.length).toBeGreaterThan(2); }
  });
  it('takes what you get for your old house off the price', () => {
    const id = HOUSES[0].id, price = housePrice(id);
    expect(moveCost(id, 0)).toEqual({ price, back: 0, pay: price });
    expect(moveCost(id, 200)).toEqual({ price, back: Math.round(200 * SELL_BACK), pay: price - Math.round(200 * SELL_BACK) });
    expect(moveCost(id, 10000).pay).toBeLessThan(0);
  });
  it('your first house is free, and every one after that costs money', () => {
    // nobody has a house yet: every house in town is for sale, and every one is free
    expect(forSale('')).toHaveLength(HOUSES.length);
    for (const h of HOUSES) expect(homeCost(h.id, true, 0)).toEqual({ price: 0, back: 0, pay: 0 });
    // once you live somewhere, moving costs the house's price less what you sell yours for
    const id = HOUSES[3].id;
    expect(homeCost(id, false, 0)).toEqual(moveCost(id, 0));
    expect(homeCost(id, false, 0).pay).toBeGreaterThan(0);
  });
});
