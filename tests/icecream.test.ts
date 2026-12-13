import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import { FLAVOURS } from '../src/icecream/data';
import {
  addsScore, bandScore, churnBand, churnGauge, churnQuality, churnServings, churnTexture, drizzleScore, drizzleShape, swirlHeight, swirlNeat, swirlStart, swirlStep, SWIRL_RATE,
  type Drip,
} from '../src/icecream/mechanics';
import { customersOn, itemSpeech, orderSpeech, planDay, servingsFor, type OrderItem } from '../src/icecream/orders';
import { gradeItem, itemPrice, orderMatch, payFor, starsFor } from '../src/icecream/grade';
import {
  applyPurchase, closeDay, dayRecord, endDay, fillTub, freshSave, loadSave, makeInvention, menuFor, nameProblem, openStations, priceOf, saveInvention, serveGuest, startDay,
  takeFromTub, tickDay, front,
} from '../src/icecream/parlour';

const rnd = seeded(7);

describe('churn', () => {
  it('thickens over time and has a creamy sweet spot', () => {
    expect(churnGauge(0)).toBe(0);
    expect(churnGauge(2)).toBeLessThan(churnGauge(4));
    const band = churnBand();
    expect(churnTexture(churnGauge(1), band)).toBe('runny');
    expect(churnTexture(churnGauge(4), band)).toBe('creamy');
    expect(churnTexture(churnGauge(9), band)).toBe('icy');
    expect(churnBand(true)[1] - churnBand(true)[0]).toBeGreaterThan(band[1] - band[0]);
  });
  it('a perfect churn fills the tub; a bad one gives fewer servings', () => {
    const band = churnBand();
    const good = churnQuality([1, 1, 1], 1, 0.77, band);
    const bad = churnQuality([0.5, 0.5, 0.5], 0.5, 0.98, band);
    expect(good).toBe(1);
    expect(churnServings(good)).toBeGreaterThan(churnServings(bad));
    expect(churnServings(good, true)).toBe(churnServings(good) + 4);
  });
  it('checks the flavourings', () => {
    expect(addsScore(['mint', 'choc-chips'], ['mint', 'choc-chips'])).toBe(1);
    expect(addsScore(['mint', 'choc-chips'], ['mint'])).toBe(0.5);
    expect(addsScore(['cocoa'], ['cocoa', 'mango'])).toBe(0.75);
  });
});

describe('soft serve and sauce', () => {
  it('turning in time with the flow makes a neat swirl', () => {
    let neat = swirlStart();
    let messy = swirlStart();
    for (let i = 0; i < 100; i++) {
      neat = swirlStep(neat, 0.05, 0.05 * SWIRL_RATE);
      messy = swirlStep(messy, 0.05, 0);
    }
    expect(swirlNeat(neat)).toBeGreaterThan(0.95);
    expect(swirlNeat(messy)).toBeLessThan(0.1);
    expect(swirlHeight(neat, 4)).toBe(1);
  });
  it('tells spirals, zig-zags and rings apart', () => {
    const at = (f: (t: number) => number): Drip[] => Array.from({ length: 40 }, (_, i) => ({ t: i * 0.1, r: f(i * 0.1) }));
    expect(drizzleShape(at((t) => 0.1 + t / 4))).toBe('spiral');
    expect(drizzleShape(at((t) => 0.5 + 0.3 * Math.sin(t * 6)))).toBe('zigzag');
    expect(drizzleShape(at(() => 0.6))).toBe('rings');
    expect(drizzleShape([])).toBe('blob');
    const s = drizzleScore(at((t) => 0.1 + t / 4), 'spiral', 'lots');
    expect(s.score).toBe(1);
    expect(drizzleScore(at(() => 0.6), 'spiral', 'lots').score).toBeLessThan(0.6);
  });
  it('bandScore falls off outside the band', () => {
    expect(bandScore(0.5, [0.4, 0.6])).toBe(1);
    expect(bandScore(0.7, [0.4, 0.6], 0.2)).toBeCloseTo(0.5);
  });
});

describe('orders', () => {
  const save = { ...freshSave(), day: 4 };
  const menu = menuFor(save);
  it('plans a day that only uses open stations and gets harder', () => {
    const day = planDay({ day: 4, menu, count: customersOn(4) }, seeded(3));
    expect(day).toHaveLength(customersOn(4));
    for (const o of day) for (const it of o.items) expect(menu.stations).toContain(it.kind);
    expect(day.every((o) => o.patience >= 40)).toBe(true);
  });
  it('fans order your inventions by name', () => {
    const inv = makeInvention({ id: 'inv-1', name: 'Sea Foam Dream', base: 'vanilla', color: '#9FE0E8', bits: ['cookie'] });
    const m = menuFor({ ...save, inventions: [inv] });
    const day = planDay({ day: 4, menu: m, count: 8 }, seeded(11));
    const fan = day.find((o) => o.fan === 'inv-1');
    expect(fan).toBeTruthy();
    expect(JSON.stringify(fan!.items)).toContain('inv-1');
    expect(orderSpeech(fan!, [inv])).toContain('Sea Foam Dream');
  });
  it('regulars say the usual after their first visit', () => {
    const day = planDay({ day: 3, menu: menuFor({ ...save, day: 3 }), count: 10, visits: { pearl: 2, jo: 1, bloom: 1, finn: 1, dee: 1 } }, seeded(5));
    const reg = day.find((o) => o.regular);
    expect(reg?.usual).toBe(true);
    expect(orderSpeech(reg!)).toContain('The usual');
  });
  it('says items in plain words', () => {
    const it1: OrderItem = { id: 'a', kind: 'scoop', vessel: 'waffle', scoops: ['chocolate', 'strawberry'] };
    expect(itemSpeech(it1)).toBe('a waffle cone with chocolate on the bottom, then strawberry');
    expect(servingsFor({ id: 'b', kind: 'shake', flavour: 'mint', syrup: null, tops: [] })).toEqual({ mint: 2 });
  });
});

describe('grading', () => {
  it('scoops in the right order are perfect', () => {
    const it1: OrderItem = { id: 'a', kind: 'scoop', vessel: 'cup', scoops: ['vanilla', 'chocolate'] };
    const g = gradeItem(it1, { kind: 'scoop', vessel: 'cup', scoops: [{ f: 'vanilla', size: 1 }, { f: 'chocolate', size: 1 }] });
    expect(g.score).toBe(1);
    const wrong = gradeItem(it1, { kind: 'scoop', vessel: 'cup', scoops: [{ f: 'chocolate', size: 1 }, { f: 'vanilla', size: 1 }] });
    expect(starsFor(wrong.score)).toBeLessThan(2);
    expect(wrong.note).toContain('wrong place');
  });
  it('sundae layers, cream and cherry', () => {
    const it1: OrderItem = { id: 's', kind: 'sundae', style: 'sundae', layers: [{ t: 'scoop', id: 'vanilla' }, { t: 'sauce', id: 'chocolate' }], cream: true, cherry: true };
    const good = gradeItem(it1, { kind: 'sundae', style: 'sundae', banana: false, layers: [{ t: 'scoop', id: 'vanilla' }, { t: 'sauce', id: 'chocolate' }], cream: 0.8, cherry: true });
    expect(good.score).toBe(1);
    const noCherry = gradeItem(it1, { kind: 'sundae', style: 'sundae', banana: false, layers: [{ t: 'scoop', id: 'vanilla' }, { t: 'sauce', id: 'chocolate' }], cream: 0.8, cherry: false });
    expect(noCherry.note).toBe('You forgot the cherry!');
  });
  it('a thin shake is not smooth', () => {
    const it1: OrderItem = { id: 'k', kind: 'shake', flavour: 'chocolate', syrup: null, tops: ['cream'] };
    const ok = gradeItem(it1, { kind: 'shake', flavour: 'chocolate', scoops: 2, milk: 0.65, syrup: null, blend: 0.65, tops: ['cream'] });
    const thin = gradeItem(it1, { kind: 'shake', flavour: 'chocolate', scoops: 2, milk: 0.65, syrup: null, blend: 1.2, tops: ['cream'] });
    expect(ok.score).toBe(1);
    expect(thin.score).toBeLessThan(ok.score);
    expect(thin.note).toContain('thin');
  });
  it('order matching gives partial credit', () => {
    expect(orderMatch(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(1);
    expect(orderMatch(['a', 'b'], ['a'])).toBe(0.5);
  });
  it('pays more for better and quicker', () => {
    const fast = payFor([1], [4], 1);
    const slow = payFor([1], [4], 0);
    const meh = payFor([0.5], [4], 1);
    expect(fast.pay).toBe(4);
    expect(fast.tip).toBeGreaterThan(slow.tip);
    expect(meh.tip).toBe(0);
    expect(payFor([1], [4], 1, 1.25).tip).toBeGreaterThan(fast.tip);
    expect(itemPrice({ id: 'x', kind: 'scoop', vessel: 'waffle', scoops: ['a', 'b'] })).toBe(4.25);
  });
});

describe('save and the day', () => {
  it('loads safely from junk', () => {
    expect(loadSave(null).day).toBe(1);
    expect(loadSave('nope').day).toBe(1);
    const s = loadSave(JSON.stringify({ day: 3, tubs: { vanilla: { n: 5, tex: 'icy' }, nope: { n: 3 } }, inventions: [{ id: 'inv-a', name: 'Tide Pool', base: 'mint', color: '#9FE0E8', bits: ['cookie', 'zzz'] }, { id: 'bad' }], upgrades: ['tipjar', 'x'] }));
    expect(s.day).toBe(3);
    expect(s.tubs).toEqual({ vanilla: { n: 5, tex: 'icy' } });
    expect(s.inventions).toHaveLength(1);
    expect(s.inventions[0].bits).toEqual(['cookie']);
    expect(s.inventions[0].adds).toContain('mint');
    expect(s.upgrades).toEqual(['tipjar']);
  });
  it('tubs fill and empty', () => {
    let s = fillTub(freshSave(), 'vanilla', 3, 'creamy');
    s = takeFromTub(s, 'vanilla', 2)!;
    expect(s.tubs.vanilla.n).toBe(1);
    expect(takeFromTub(s, 'vanilla', 2)).toBeNull();
    expect(takeFromTub(s, 'vanilla')!.tubs.vanilla).toBeUndefined();
  });
  it('unlocks stations by day or by buying them', () => {
    const s = freshSave();
    expect(openStations(s)).not.toContain('shake');
    expect(priceOf(s, 'st:shake')).toBeGreaterThan(0);
    expect(openStations(applyPurchase(s, 'st:shake'))).toContain('shake');
    expect(openStations({ ...s, day: 3 })).toContain('shake');
    expect(priceOf({ ...s, day: 3 }, 'st:shake')).toBe(0);
  });
  it('inventions need a unique name', () => {
    const s = freshSave();
    expect(nameProblem('Vanilla', [])).toMatch(/already/);
    expect(nameProblem('x', [])).toMatch(/name/);
    const f = makeInvention({ id: 'inv-z', name: 'Pier Breeze', base: 'strawberry', color: '#FF9AD5', bits: [] });
    const s2 = saveInvention(s, f)!;
    expect(menuFor(s2).flavours.some((x) => x.id === 'inv-z')).toBe(true);
    expect(saveInvention(s2, { ...f, id: 'inv-y' })).toBeNull();
  });
  it('runs a day: arrivals, patience, serving, walking out, results', () => {
    const orders = planDay({ day: 1, menu: menuFor(freshSave()), count: 3 }, rnd);
    let d = startDay(1, orders);
    d = tickDay(d, 2.5, () => 0).d;
    const g = front(d)!;
    expect(g).toBeTruthy();
    d = serveGuest(d, g.order.id, { stars: 3, score: 1, pay: 3, tip: 1 });
    expect(d.served).toHaveLength(1);
    for (let i = 0; i < 400 && !d.over; i++) d = tickDay(d, 1, () => 0).d;
    expect(d.over).toBe(true);
    expect(d.served.filter((x) => x.walked)).toHaveLength(2);
    const r = dayRecord(d);
    expect(r.earned).toBe(4);
    const s = endDay(freshSave(), d);
    expect(s.day).toBe(2);
    expect(s.best).toBe(4);
    expect(closeDay(startDay(1, orders)).over).toBe(true);
  });
  it('every built-in flavour has a churn recipe', () => {
    for (const f of FLAVOURS) expect(f.adds.length).toBeGreaterThan(0);
  });
});
