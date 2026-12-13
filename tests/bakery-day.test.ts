import { describe, expect, it } from 'vitest';
import { PRODUCTS } from '../src/bakery/recipes';
import {
  CLOSE, OPEN, PREP_START, RUSH_END, SECS_PER_MIN, askUsual, bagAdd, bagRemove, benchOf, birthdayToday, canPack, clockText, deliver, finishStep, gradeCake,
  handCake, makeWants, nextStation, ovenIn, ovenOut, pack, proofIn, proofOut, serveFront, setTemp, sorry, startBatch, startDay, summary, takeOrder, tick, wantsText,
  type DayEvent, type DayState,
} from '../src/bakery/day';
import { seeded } from '../src/lib/svg';

const last = <T,>(xs: T[]): T => xs[xs.length - 1];

/** Run the clock on in small steps, collecting what happened. */
function run(d: DayState, secs: number, step = 0.25): { d: DayState; ev: DayEvent[] } {
  const ev: DayEvent[] = [];
  for (let t = 0; t < secs; t += step) {
    const r = tick(d, step);
    d = r.d;
    ev.push(...r.ev);
  }
  return { d, ev };
}

describe('a day at Bakery Bay', () => {
  it('starts at dawn with Rosa’s first trays in the case, and opens at 7', () => {
    const d = startDay(1, seeded(1), { deliveries: 1, house: () => 'h1' });
    expect(d.clock).toBe(PREP_START);
    expect(d.phase).toBe('prep');
    expect(d.stock.loaf.length).toBeGreaterThan(0);
    expect(d.stock.croissant.length).toBeGreaterThan(0);
    expect(d.oven).toHaveLength(3);
    expect(d.arrivals.length).toBeGreaterThan(12);
    expect(d.arrivals.filter((a) => a.phone?.kind === 'delivery')).toHaveLength(1);
    expect(d.arrivals.some((a) => a.phone?.kind === 'birthday')).toBe(false);
    const r = run(d, (OPEN - PREP_START) * SECS_PER_MIN + 1);
    expect(r.ev.some((e) => e.kind === 'open')).toBe(true);
    expect(r.d.phase).toBe('open');
    expect(clockText(OPEN)).toBe('7:00am');
    expect(clockText(CLOSE)).toBe('2:00pm');
  });

  it('the morning rush is busier and wants bread; the afternoon wants treats', () => {
    const d = startDay(5, seeded(2));
    const rush = d.arrivals.filter((a) => a.shopper && a.at < RUSH_END);
    const after = d.arrivals.filter((a) => a.shopper && a.at >= RUSH_END);
    expect(rush.length / (RUSH_END - OPEN)).toBeGreaterThan(after.length / (CLOSE - RUSH_END));
    const rnd = seeded(3);
    const menu = d.menu;
    let morningBread = 0;
    let afternoonBread = 0;
    for (let i = 0; i < 300; i++) {
      morningBread += makeWants(menu, true, 5, rnd).filter((w) => w.product === 'loaf' || w.product === 'croissant').length;
      afternoonBread += makeWants(menu, false, 5, rnd).filter((w) => w.product === 'loaf' || w.product === 'croissant').length;
      expect(makeWants(menu, true, 5, rnd).some((w) => w.product === 'cake')).toBe(false);
    }
    expect(morningBread).toBeGreaterThan(afternoonBread * 2);
    expect(wantsText([{ product: 'croissant', n: 2 }, { product: 'eclair', n: 1 }])).toBe('two croissants and an éclair');
  });

  it('birthday orders are rare: never day 1, sometimes, and at least every five days', () => {
    expect(birthdayToday(1, 0, () => 0)).toBe(false);
    expect(birthdayToday(2, 0, () => 0.99)).toBe(false);
    expect(birthdayToday(6, 1, () => 0.99)).toBe(true);
    const rnd = seeded(4);
    let n = 0;
    for (let i = 0; i < 1000; i++) if (birthdayToday(3, 2, rnd)) n++;
    expect(n).toBeGreaterThan(100);
    expect(n).toBeLessThan(330);
  });

  it('serves a walk-in from the case: right items, fresh bonus, stars and a tip', () => {
    let d = startDay(1, seeded(5));
    d = run(d, (OPEN - PREP_START + 3) * SECS_PER_MIN).d;
    expect(d.queue.length).toBeGreaterThan(0);
    // make the customer want what's in the case
    d = { ...d, queue: [{ ...d.queue[0], wants: [{ product: 'croissant', n: 2 }], kind: 'walkin', fresh: false }, ...d.queue.slice(1)] };
    const before = d.stock.croissant.length;
    d = bagAdd(d, 'croissant');
    d = bagAdd(d, 'croissant');
    d = bagAdd(d, 'loaf');
    expect(d.stock.croissant.length).toBe(before - 2);
    d = bagRemove(d, 2);
    expect(d.bag).toHaveLength(2);
    const r = serveFront(d)!;
    expect(r.sale.pay).toBeCloseTo(PRODUCTS.croissant.price * 2, 2); // Rosa's trays aren't fresh any more
    expect(r.sale.stars).toBe(2); // Rosa's overnight trays are only good (0.75)
    expect(r.sale.tip).toBeGreaterThan(0);
    expect(r.d.queue.length).toBe(d.queue.length - 1);
    expect(r.d.bag).toHaveLength(0);
    expect(r.d.sold.croissant).toBe(2);
  });

  it('a short bag earns fewer stars, extras are given back, and sorry sends them off', () => {
    let d = run(startDay(1, seeded(6)), (OPEN - PREP_START + 3) * SECS_PER_MIN).d;
    d = { ...d, queue: [{ ...d.queue[0], wants: [{ product: 'croissant', n: 2 }], kind: 'walkin' }, ...d.queue.slice(1)] };
    const loaves = d.stock.loaf.length;
    d = bagAdd(bagAdd(d, 'croissant'), 'loaf');
    const r = serveFront(d)!;
    expect(r.sale.stars).toBe(1);
    expect(r.d.stock.loaf.length).toBe(loaves);
    const s = sorry(r.d.queue.length ? r.d : { ...r.d, queue: d.queue });
    expect(last(s.sales)!.sorry).toBe(true);
  });

  it('impatient customers walk out, and a regular loses a heart', () => {
    let d = run(startDay(1, seeded(7)), (OPEN - PREP_START + 3) * SECS_PER_MIN).d;
    d = { ...d, queue: [{ ...d.queue[0], regular: 'finn', kind: 'regular', left: 1 }], hearts: { finn: 2 } };
    const r = tick(d, 1.5);
    expect(r.ev.some((e) => e.kind === 'walkout')).toBe(true);
    expect(last(r.d.sales)!.walked).toBe(true);
    expect(r.d.hearts.finn).toBe(1);
  });

  it('regulars want the usual; asking tells you it', () => {
    let d = run(startDay(1, seeded(8)), (OPEN - PREP_START + 3) * SECS_PER_MIN).d;
    d = { ...d, queue: [{ ...d.queue[0], regular: 'finn', kind: 'regular', wants: [{ product: 'loaf', n: 1 }] }] };
    d = askUsual(d);
    expect(d.known).toContain('finn');
    const r = serveFront(bagAdd(d, 'loaf'))!;
    expect(r.sale.stars).toBeGreaterThan(0);
  });

  it('a batch goes mix → shape → proof → oven → the case, warm and fresh', () => {
    let d = run(startDay(1, seeded(9)), 1).d;
    const s = startBatch(d, 'croissant')!;
    d = s.d;
    expect(nextStation(d.batches[0])).toBe('mix');
    d = finishStep(d, s.id, 1);
    d = finishStep(d, s.id, 1);
    expect(nextStation(d.batches[0])).toBe('proof');
    expect(ovenIn(d, s.id)).toBe(d); // not yet!
    d = proofIn(d, s.id);
    expect(benchOf(d)).toHaveLength(0);
    let r = run(d, PRODUCTS.croissant.proof!);
    expect(r.ev.some((e) => e.kind === 'proved')).toBe(true);
    const out = proofOut(r.d, 0)!;
    expect(out.score).toBe(1);
    d = setTemp(ovenIn(out.d, s.id), 'hot');
    r = run(d, PRODUCTS.croissant.bake);
    expect(r.ev.some((e) => e.kind === 'golden')).toBe(true);
    const before = r.d.stock.croissant.length;
    const baked = ovenOut(r.d, 0)!;
    expect(baked.burnt).toBe(false);
    expect(baked.score).toBe(1);
    expect(baked.d.stock.croissant.length).toBe(before + PRODUCTS.croissant.yield);
    expect(baked.d.batches).toHaveLength(0);
    const fresh = last(baked.d.stock.croissant)!;
    expect(fresh.q).toBe(1);
  });

  it('a forgotten tray burns and goes in the bin; the bench has room for six', () => {
    let d = startDay(1, seeded(10));
    const s = startBatch(d, 'cookie')!;
    d = finishStep(finishStep(s.d, s.id, 1), s.id, 1);
    d = ovenIn(d, s.id);
    const r = run(d, PRODUCTS.cookie.bake * 2);
    expect(r.ev.map((e) => e.kind)).toEqual(expect.arrayContaining(['golden', 'dark', 'burnt']));
    const out = ovenOut(r.d, 0)!;
    expect(out.burnt).toBe(true);
    expect(out.d.burnt).toBe(1);
    expect(out.d.stock.cookie.length).toBe(d.stock.cookie.length);
    let e = startDay(1, seeded(11));
    for (let i = 0; i < 6; i++) e = startBatch(e, 'loaf')!.d;
    expect(startBatch(e, 'loaf')).toBeNull();
    expect(startBatch(startDay(1, seeded(1)), 'eclair')).toBeNull(); // not learned yet
  });

  it('a birthday cake: take the order, bake and decorate it, hand it over for a big payday', () => {
    let d = startDay(3, seeded(12), { birthday: true, chores: false });
    const bArr = d.arrivals.find((a) => a.phone?.kind === 'birthday')!;
    expect(bArr.shopper!.kind).toBe('birthday');
    const spec = bArr.phone!.cake!;
    // a quiet morning: only the birthday customer comes in
    d = run({ ...d, arrivals: d.arrivals.filter((a) => a.phone) }, (bArr.at - PREP_START + 0.5) * SECS_PER_MIN).d;
    expect(d.queue[0].kind).toBe('birthday');
    expect(d.queue[0].line).toContain(spec.name);
    d = takeOrder(d);
    const sp = d.specials.find((x) => x.kind === 'birthday')!;
    expect(sp.status).toBe('open');
    const s = startBatch(d, 'cake', sp.id)!;
    d = finishStep(s.d, s.id, 1, { flavour: spec.flavour });
    d = finishStep(d, s.id, 1, { layers: spec.layers });
    d = finishStep(d, s.id, 1);
    d = finishStep(d, s.id, 1, { made: { layers: spec.layers, frosting: spec.frosting, toppings: [spec.topping, spec.topping, spec.topping], candles: spec.candles, name: spec.name } });
    expect(d.specials.find((x) => x.id === sp.id)!.status).toBe('ready');
    expect(d.stock.cake).toHaveLength(0); // it's on the order shelf, not in the case
    // they come back at the due time
    const r = run({ ...d, queue: [] }, (sp.due - d.clock + 1) * SECS_PER_MIN);
    expect(r.ev.some((e) => e.kind === 'pickup')).toBe(true);
    const h = handCake({ ...r.d, queue: r.d.queue.filter((x) => x.kind === 'pickup') })!;
    expect(h.sale.stars).toBe(3);
    expect(h.sale.pay).toBeGreaterThan(25);
    expect(h.checks.every((c) => c.ok)).toBe(true);
    // a wrong name and candles cost stars
    const g = gradeCake(spec, { flavour: spec.flavour, layers: spec.layers, frosting: spec.frosting, toppings: [spec.topping, spec.topping, spec.topping], candles: spec.candles + 1, name: 'BOB', q: 1 });
    expect(g.stars).toBeLessThan(3);
  });

  it('a delivery: phoned in, packed from the case, driven over and paid with a tip', () => {
    let d = startDay(1, seeded(13), { deliveries: 1, house: () => 'h9' });
    const arr = d.arrivals.find((a) => a.phone)!;
    const r = run(d, (arr.at - PREP_START + 0.5) * SECS_PER_MIN);
    expect(r.ev.some((e) => e.kind === 'phone')).toBe(true);
    d = r.d;
    const sp = d.specials[0];
    expect(sp.houseId).toBe('h9');
    // fill the case so it can be packed
    const stock = { ...d.stock };
    for (const w of sp.wants) stock[w.product] = Array.from({ length: w.n + 1 }, () => ({ q: 1, at: d.clock }));
    d = { ...d, stock };
    expect(canPack(d, sp)).toBe(true);
    d = pack(d, sp.id);
    expect(d.specials[0].status).toBe('packed');
    const done = deliver(d, sp.id, { stars: 3, tipMult: 1.3, skipped: false })!;
    expect(done.late).toBe(false);
    expect(done.sale.stars).toBe(3);
    expect(done.sale.pay).toBeGreaterThan(5);
    expect(done.sale.tip).toBeGreaterThan(0);
    expect(done.d.specials[0].status).toBe('done');
  });

  it('closes at 2pm: unfinished orders are missed and the day adds up', () => {
    const d = startDay(1, seeded(14), { deliveries: 1 });
    const r = run(d, (CLOSE - PREP_START) * SECS_PER_MIN + 2, 0.5);
    expect(r.d.phase).toBe('closed');
    expect(r.ev.some((e) => e.kind === 'closed')).toBe(true);
    expect(r.d.specials.every((s) => s.status === 'missed')).toBe(true);
    const s = summary(r.d);
    expect(s.walkouts).toBeGreaterThan(0); // nobody was serving!
    expect(s.total).toBe(0);
    expect(tick(r.d, 1).d).toBe(r.d);
  });
});
