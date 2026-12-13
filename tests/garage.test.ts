import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import {
  CAR_BY, CRAWL_SPEED, FUEL_PER_UNIT, STARTERS, bought, workOf, working, signed, carPerformance, drove, fillUp, freshGarage, fuelOf, loadGarage, repairPrice, repaired, switched, WORKS,
} from '../src/state/garage';
import { DRIVING_TEST, addInterest, afterDrive, errands, freshLife, loadLife, sentPostcard, testQuestions } from '../src/state/townlife';

describe('the garage', () => {
  it('starts with the three starter cars, full, and brings over old car upgrades', () => {
    const g = freshGarage();
    expect(g.owned).toEqual(STARTERS);
    expect(g.active).toBe('hatch');
    expect(g.work).toBe('auto');
    for (const id of STARTERS) expect(CAR_BY[id].price).toBe(0);
    expect(fuelOf(g)).toBe(CAR_BY.hatch.tank);
    const old = freshGarage(['sports-car', 'car-yellow']);
    expect(old.active).toBe('sport');
    expect(old.paint.hatch).toBe('#F2C230');
    expect(freshGarage(['car-roof']).sign).toBe(true);
  });
  it('burns fuel as you drive, and crawls on an empty tank', () => {
    let g = freshGarage();
    g = drove(g, 4000);
    expect(fuelOf(g)).toBeCloseTo(CAR_BY.hatch.tank - 4000 * FUEL_PER_UNIT, 1);
    g = drove(g, 1e6);
    expect(fuelOf(g)).toBe(0);
    const p = carPerformance(g);
    expect(p.empty).toBe(true);
    expect(p.top).toBe(CRAWL_SPEED);
    const { g: full, added } = fillUp(g, 999);
    expect(added).toBe(CAR_BY.hatch.tank);
    expect(carPerformance(full).empty).toBe(false);
  });
  it('gets dented by bumps, slower until mended', () => {
    let g = drove(freshGarage(), 0, 10);
    const p = carPerformance(g);
    expect(p.damage).toBeCloseTo(0.3, 5);
    expect(p.top).toBeLessThan(CAR_BY.hatch.top);
    expect(repairPrice(p.damage)).toBeGreaterThan(0);
    g = repaired(g);
    expect(carPerformance(g).top).toBe(CAR_BY.hatch.top);
  });
  it('buys a new car with a full tank and lets you swap back', () => {
    let g = bought(freshGarage(), 'loaf', '#3B6FB6');
    expect(g.active).toBe('loaf');
    expect(fuelOf(g)).toBe(CAR_BY.loaf.tank);
    expect(g.paint.loaf).toBe('#3B6FB6');
    g = switched(g, 'hatch');
    expect(g.active).toBe('hatch');
    expect(switched(g, 'sport').active).toBe('hatch'); // not yours
  });
  it('reads a broken save safely', () => {
    expect(loadGarage('nope').owned).toEqual(STARTERS);
    const g = loadGarage(JSON.stringify({ owned: ['bean', 'loaf', 'rocket'], active: 'rocket', work: 'spaceship', fuel: { bean: 999 }, damage: { bean: 7 } }));
    expect(g.owned).toEqual([...STARTERS, 'loaf']);
    expect(g.work).toBe('auto');
    expect(g.active).toBe('hatch');
    expect(g.fuel.bean).toBe(CAR_BY.bean.tank);
    expect(g.damage.bean).toBe(1);
  });
});

describe('choosing your car', () => {
  it('lets you work for any shop, or none, and follows the shop you run on auto', () => {
    expect(workOf('auto', 'icecream')).toBe('icecream');
    expect(workOf('auto', 'salon')).toBe('salon');
    expect(workOf('auto', 'cafe')).toBe('cafe');
    expect(WORKS.find((w) => w.id === 'cafe')?.name).toBe('Latte Lagoon');
    expect(loadGarage(JSON.stringify(working(freshGarage(), 'cafe'))).work).toBe('cafe');
    expect(workOf('auto', 'pizzeria')).toBe('pizza');
    expect(workOf('auto', 'nonsense')).toBe('pizza');
    expect(workOf('none', 'bakery')).toBe('none');
    let g = working(freshGarage(), 'bakery');
    expect(g.work).toBe('bakery');
    g = signed(g, true);
    const back = loadGarage(JSON.stringify(g));
    expect(back.work).toBe('bakery');
    expect(back.sign).toBe(true);
  });
  it('can drive any starter car straight away', () => {
    for (const id of STARTERS) expect(switched(freshGarage(), id).active).toBe(id);
    expect(switched(freshGarage(), 'sport').active).toBe('hatch');
  });
});

describe('town life', () => {
  it('sometimes makes things happen after a drive, one at a time', () => {
    const r = seeded(11);
    let l = freshLife(0);
    const news: string[] = [];
    for (let i = 0; i < 200; i++) { const x = afterDrive(l, r); l = x.l; if (x.news) news.push(x.news); }
    expect(news.length).toBeGreaterThan(3);
    expect(l.parcels.length).toBeLessThanOrEqual(3);
    expect(errands(l).length).toBeGreaterThan(0);
  });
  it('adds interest for whole days only', () => {
    const day = 24 * 3600 * 1000;
    const l = { ...freshLife(0), savings: 100 };
    expect(addInterest(l, day / 2).gained).toBe(0);
    const { l: l2, gained } = addInterest(l, 2 * day + 5);
    expect(gained).toBeCloseTo(4.04, 2);
    expect(l2.interestAt).toBe(2 * day);
  });
  it('friends write back to every third postcard', () => {
    let l = freshLife(0);
    for (let i = 0; i < 3; i++) l = sentPostcard(l, 'Aunt Meg');
    expect(l.parcels).toHaveLength(1);
    expect(l.parcels[0].from).toBe('Aunt Meg');
  });
  it('asks three different driving test questions with a right answer each', () => {
    const qs = testQuestions(seeded(2));
    expect(new Set(qs.map((q) => q.q)).size).toBe(3);
    for (const q of DRIVING_TEST) expect(q.a[q.right]).toBeTruthy();
  });
  it('reads a broken save safely', () => {
    const l = loadLife(JSON.stringify({ sick: 'plague', savings: -5, licence: 1, parcels: [{ nope: 1 }] }), 0);
    expect(l.sick).toBeNull();
    expect(l.savings).toBe(0);
    expect(l.licence).toBe(true);
    expect(l.parcels).toEqual([]);
  });
});
