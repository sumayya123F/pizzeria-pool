import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import { TOWN, onRoad, edgeAt } from '../src/game/drive';
import { BEEP_R, DELIVER_R, beep, moveVan, newVan, step, windowAt, queueSpot, ROUND_S, type VanState } from '../src/game/van';
import { TILE, hourLabel, peakHour, toTile, toWorld, townSpots, vanHouses, vanSpots, vanStart } from '../src/game/vanTown';
import { DEFAULT_VAN_STOCK, gradeScoops, needOf, priceOf, scoopOrder } from '../src/game/vanServe';

describe('the van in Slice Street: scale', () => {
  it('converts world units to van tiles and back', () => {
    const p = { x: 1234, y: 567 };
    expect(toTile(p)).toEqual({ x: 1234 / TILE, y: 567 / TILE });
    const q = toWorld(toTile(p));
    expect(q.x).toBeCloseTo(p.x); expect(q.y).toBeCloseTo(p.y);
  });

  it('the horn reaches the house you stop at and a neighbour or two, not the whole street', () => {
    const h = TOWN.houses[5];
    const kerb = toTile(h.curb);
    const near = vanHouses().filter((x) => Math.hypot(x.door.x - kerb.x, x.door.y - kerb.y) <= BEEP_R);
    expect(near.some((x) => x.id === h.id)).toBe(true);
    expect(near.length).toBeGreaterThanOrEqual(2);
    expect(near.length).toBeLessThan(TOWN.houses.length / 3);
  });

  it('every house can be served from its kerb (phone orders)', () => {
    for (const h of TOWN.houses) expect(Math.hypot(h.door.x - h.curb.x, h.door.y - h.curb.y) / TILE).toBeLessThanOrEqual(DELIVER_R);
  });

  it('people walk at a believable (cartoon) speed in world units', () => {
    let s = moveVan({ ...newVan({ v: 20 }, { at: toTile(TOWN.houses[3].curb) }), t: 150 }, toTile(TOWN.houses[3].curb), true);
    s = beep(s, vanHouses(), [], () => 0).s;
    for (const w of s.walkers) expect(w.speed * TILE).toBeLessThan(100); // under 10 m/s, slower than the van
  });

  it('the hatch is on the van’s right and the queue lines up behind it', () => {
    const s: VanState = moveVan(newVan({}, { at: { x: 10, y: 10 } }), { x: 10, y: 10 }, true, 0); // facing +x: right is +y
    const w = windowAt(s);
    expect(w.y).toBeGreaterThan(10);
    expect(queueSpot(s, 3).x).toBeLessThan(w.x);
  });
});

describe('busy spots from the town', () => {
  const spots = townSpots();

  it('finds the school gates, the park and the sports field, parked on real streets', () => {
    expect(spots.map((s) => s.kind).sort()).toEqual(['park', 'pitch', 'school']);
    for (const s of spots) {
      expect(onRoad(s.at)).toBe(true);
      const e = edgeAt(s.at);
      expect(e).toBeGreaterThanOrEqual(0);
      expect(TOWN.edges[e].kind).not.toBe('highway');
    }
  });

  it('the school spot is close to the school, and its crowd comes from the school', () => {
    const s = spots.find((x) => x.kind === 'school')!;
    const sc = TOWN.school;
    expect(Math.hypot(s.at.x - sc.cx, s.at.y - sc.cy)).toBeLessThan(sc.hd + 200);
    expect(Math.hypot(s.from.x - sc.cx, s.from.y - sc.cy)).toBeLessThan(sc.hd + 20);
  });

  it('parking at the school at home time brings a crowd over', () => {
    const vs = vanSpots(), sp = vs.find((x) => x.kind === 'school')!;
    const t = ((15.25 - 10) / 9) * ROUND_S;
    const s = moveVan({ ...newVan({ vanilla: 30 }, { at: sp.at }), t }, sp.at, true);
    const r = beep(s, [], vs, () => 0.5);
    expect(r.came).toBeGreaterThanOrEqual(5);
    expect(r.s.walkers.every((w) => w.spotId === 'school')).toBe(true);
  });

  it('labels when each spot is busiest', () => {
    expect(hourLabel(peakHour('school'))).toBe('3:15pm');
    expect(hourLabel(15)).toBe('3pm');
    expect(peakHour('pitch')).toBeGreaterThan(peakHour('school'));
  });

  it('starts the van on the street outside the pizzeria car park', () => {
    const s = vanStart();
    expect(onRoad(s)).toBe(true);
    expect(Math.hypot(s.x - TOWN.carPark.cx, s.y - TOWN.carPark.cy)).toBeLessThan(250);
  });

  it('a whole round runs in town coordinates without anyone getting stuck', () => {
    const houses = vanHouses(), vs = vanSpots(), rnd = seeded(3);
    const h = TOWN.houses[8];
    let s = moveVan({ ...newVan({ ...DEFAULT_VAN_STOCK }, { at: toTile(h.curb) }), t: 120 }, toTile(h.curb), true);
    s = beep(s, houses, vs, () => 0.1).s;
    expect(s.walkers.length).toBeGreaterThan(0);
    for (let i = 0; i < 150; i++) s = step(s, 0.1, rnd, houses);
    expect(s.queue.length).toBe(s.walkers.filter((w) => w.state === 'queue').length);
    expect(s.queue.length).toBeGreaterThan(0);
  });
});

describe('the default serve', () => {
  it('orders 1–3 scoops of flavours the van has', () => {
    for (let seed = 1; seed < 200; seed++) {
      const o = scoopOrder(seed, { vanilla: 1, mint: 5, chocolate: 0 });
      expect(o.scoops.length).toBeGreaterThanOrEqual(1);
      expect(o.scoops.length).toBeLessThanOrEqual(3);
      expect(o.scoops).not.toContain('chocolate');
      expect(o.scoops.filter((x) => x === 'vanilla').length).toBeLessThanOrEqual(1);
      expect(scoopOrder(seed, { vanilla: 1, mint: 5, chocolate: 0 })).toEqual(o); // stable
    }
    expect(scoopOrder(1, {}).scoops).toEqual([]);
  });

  it('all right is 3 stars and full price plus a tip; wrong order or extra scoops lose stars', () => {
    const o = { label: '', scoops: ['mint', 'chocolate'] };
    const perfect = gradeScoops(o, ['mint', 'chocolate'], 1);
    expect(perfect.stars).toBe(3);
    expect(perfect.pay).toBeGreaterThan(priceOf(o));
    expect(perfect.need).toEqual({ mint: 1, chocolate: 1 });
    expect(gradeScoops(o, ['mint', 'chocolate'], 0).pay).toBe(priceOf(o));
    const swapped = gradeScoops(o, ['chocolate', 'mint']);
    expect(swapped.stars).toBe(0);
    expect(swapped.pay).toBe(0);
    const one = gradeScoops(o, ['mint']);
    expect(one.stars).toBe(1);
    expect(one.mistake).toMatch(/forgot/);
    const extra = gradeScoops(o, ['mint', 'chocolate', 'mint']);
    expect(extra.stars).toBe(1);
    expect(extra.need).toEqual({ mint: 2, chocolate: 1 });
    expect(needOf(['a', 'a', 'b'])).toEqual({ a: 2, b: 1 });
  });
});
