import { describe, expect, it } from 'vitest';
import {
  ARRIVE_SPEED, BOOST_MULT, BOOST_PADS, CAR_HL, CAR_HW, HOUSES, HOUSE_BY, TOWN, arrived, buildTown, carCorners, carOpts, createTraffic, driveScore,
  boostPadAt, boostTop, edgeAt, kickCar, parFor, pickHouse, routeDistance, startCar, stepCar, stepTraffic, type CarState, type Rect,
} from '../src/game/drive';
import { seeded } from '../src/lib/svg';

const inside = (p: { x: number; y: number }, r: Rect) => p.x > r.x + 0.5 && p.x < r.x + r.w - 0.5 && p.y > r.y + 0.5 && p.y < r.y + r.h - 0.5;
const opts = carOpts(false);

/** Junctions you can reach from the pizzeria's road by driving along roads. */
function reachableNodes() {
  const se = TOWN.edges[edgeAt(TOWN.start)];
  const seen = new Set<number>([se.a, se.b]);
  const todo = [se.a, se.b];
  while (todo.length) for (const { to } of TOWN.nodes[todo.pop()!].adj) if (!seen.has(to)) { seen.add(to); todo.push(to); }
  return seen;
}

describe('the town', () => {
  it('is the same every time', () => {
    expect(JSON.stringify(buildTown())).toBe(JSON.stringify(TOWN));
    expect(JSON.stringify(buildTown(123))).not.toBe(JSON.stringify(TOWN));
  });

  it('has 16 to 24 houses with unique ids and addresses', () => {
    expect(HOUSES.length).toBeGreaterThanOrEqual(16);
    expect(HOUSES.length).toBeLessThanOrEqual(24);
    expect(new Set(HOUSES.map((h) => h.id)).size).toBe(HOUSES.length);
    expect(new Set(HOUSES.map((h) => h.label)).size).toBe(HOUSES.length);
    for (const h of HOUSES) {
      expect(h.label).toMatch(/^\d+ [A-Z][a-z]+ [A-Z][a-z]+$/);
      expect(HOUSE_BY[h.id]).toBe(h);
    }
  });

  it('keeps houses apart from each other and from the roads', () => {
    for (const h of HOUSES) {
      const block = TOWN.blocks.find((b) => inside({ x: h.x + h.w / 2, y: h.y + h.h / 2 }, b))!;
      expect(block.kind).toBe('houses');
      expect(h.x).toBeGreaterThanOrEqual(block.x);
      expect(h.x + h.w).toBeLessThanOrEqual(block.x + block.w);
      expect(h.y).toBeGreaterThanOrEqual(block.y);
      expect(h.y + h.h).toBeLessThanOrEqual(block.y + block.h);
      for (const o of HOUSES) if (o !== h) expect(h.x < o.x + o.w && o.x < h.x + h.w && h.y < o.y + o.h && o.y < h.y + h.h).toBe(false);
    }
  });

  it('can reach every house door from the pizzeria by road', () => {
    const nodes = reachableNodes();
    for (const h of HOUSES) {
      const e = edgeAt(h.curb);
      expect(e).toBe(h.edge);
      expect(nodes.has(TOWN.edges[e].a) && nodes.has(TOWN.edges[e].b)).toBe(true);
      // the stopping spot is on open road, right next to the door
      for (const s of TOWN.solids) expect(inside(h.curb, s)).toBe(false);
      expect(Math.hypot(h.curb.x - h.door.x, h.curb.y - h.door.y)).toBeLessThan(80);
      expect(Number.isFinite(routeDistance(h))).toBe(true);
    }
  });

  it('starts the car on the road outside the pizzeria', () => {
    expect(edgeAt(TOWN.start)).toBeGreaterThanOrEqual(0);
    const car = startCar();
    for (const p of carCorners(car)) for (const s of TOWN.solids) expect(inside(p, s)).toBe(false);
  });

  it('gives longer routes longer par times', () => {
    const sorted = [...HOUSES].sort((a, b) => routeDistance(a) - routeDistance(b));
    expect(parFor(sorted[0])).toBeLessThan(parFor(sorted[sorted.length - 1]));
    for (const h of HOUSES) expect(parFor(h)).toBeGreaterThan(4);
  });
});

describe('pickHouse', () => {
  it('returns valid house ids', () => {
    const rnd = seeded(7);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const id = pickHouse(rnd);
      expect(HOUSE_BY[id]).toBeDefined();
      seen.add(id);
    }
    expect(seen.size).toBeGreaterThan(5);
  });
});

describe('driving', () => {
  it('speeds up, steers and stops', () => {
    const car = startCar();
    for (let i = 0; i < 60; i++) stepCar(car, { up: true }, 1 / 60, opts);
    expect(car.y).toBeLessThan(TOWN.start.y - 20);   // heading north: up the screen
    expect(Math.hypot(car.vx, car.vy)).toBeGreaterThan(80);
    const a0 = car.a;
    for (let i = 0; i < 20; i++) stepCar(car, { up: true, right: true }, 1 / 60, opts);
    expect(car.a).toBeGreaterThan(a0);
    for (let i = 0; i < 30; i++) stepCar(car, { down: true }, 1 / 60, { ...opts });
    expect(Math.hypot(car.vx, car.vy)).toBeLessThan(ARRIVE_SPEED);
  });

  it('is faster with the fast car', () => {
    const slow = startCar(), fast = startCar();
    for (let i = 0; i < 40; i++) { stepCar(slow, { up: 1 }, 1 / 30, carOpts(false)); stepCar(fast, { up: 1 }, 1 / 30, carOpts(true)); }
    expect(Math.hypot(fast.vx, fast.vy)).toBeGreaterThan(Math.hypot(slow.vx, slow.vy) + 20);
  });

  it('never lets the car into a building, and counts the bump', () => {
    const solid = TOWN.blocks.filter((b) => b.solid);
    for (const [k, b] of solid.entries()) {
      // drive full speed at the block's side, from the road beside it, at an angle
      const car: CarState = { ...startCar(), x: b.x - 40, y: b.y + b.h / 2, a: (k % 3 - 1) * 0.5, vx: 0, vy: 0 };
      for (let i = 0; i < 180; i++) {
        stepCar(car, { up: true, left: i > 90 }, 1 / 60, opts);
        for (const p of carCorners(car)) for (const s of TOWN.solids) expect(inside(p, s)).toBe(false);
        for (const h of HOUSES) expect(inside(car, h)).toBe(false);
      }
      expect(car.bumps).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps the car out of park trees and the pond', () => {
    const t = TOWN.circles[1];  // the middle of the pond
    const car: CarState = { ...startCar(), x: t.x - t.r - 80, y: t.y, a: 0 };
    for (let i = 0; i < 120; i++) {
      stepCar(car, { up: true }, 1 / 60, opts);
      expect(Math.hypot(car.x - t.x, car.y - t.y)).toBeGreaterThan(t.r);
    }
    expect(car.bumps).toBe(1);
  });

  it('arrives only when stopped by the door', () => {
    const h = HOUSES[0];
    const car: CarState = { ...startCar(), x: h.curb.x + 10, y: h.curb.y };
    expect(arrived(car, h)).toBe(true);
    expect(arrived({ ...car, vx: 150 }, h)).toBe(false);
    expect(arrived({ ...car, x: h.curb.x + 200 }, h)).toBe(false);
  });
});

describe('traffic', () => {
  it('drives along the roads and never through blocks', () => {
    const rnd = seeded(3);
    const npcs = createTraffic(6, rnd);
    expect(npcs.length).toBe(6);
    const start = npcs.map((n) => ({ x: n.x, y: n.y }));
    for (let i = 0; i < 1200; i++) {
      stepTraffic(npcs, 1 / 30, null, rnd);
      for (const n of npcs) for (const s of TOWN.solids) expect(inside(n, s)).toBe(false);
    }
    npcs.forEach((n, i) => expect(Math.hypot(n.x - start[i].x, n.y - start[i].y) + n.v).toBeGreaterThan(0));
    expect(npcs.some((n, i) => Math.hypot(n.x - start[i].x, n.y - start[i].y) > 100)).toBe(true);
  });

  it('stops for the player and counts hitting one as a bump', () => {
    const rnd = seeded(4);
    const [npc] = createTraffic(1, rnd);
    const fx = Math.cos(npc.a), fy = Math.sin(npc.a);
    const player = { x: npc.x + fx * 40, y: npc.y + fy * 40 };
    for (let i = 0; i < 60; i++) stepTraffic([npc], 1 / 30, player, rnd);
    expect(npc.v).toBeLessThan(1);
    // ram it from behind
    const car: CarState = { ...startCar(), x: npc.x - fx * 120, y: npc.y - fy * 120, a: npc.a };
    for (let i = 0; i < 90; i++) stepCar(car, { up: true }, 1 / 60, { ...opts, npcs: [npc] });
    expect(car.bumps).toBeGreaterThanOrEqual(1);
    expect(Math.hypot(car.x - npc.x, car.y - npc.y)).toBeGreaterThan(CAR_HL + CAR_HW);
  });
});

describe('driveScore', () => {
  it('gives 3 stars on par with at most one bump', () => {
    expect(driveScore({ seconds: 20, bumps: 0, par: 20 }).stars).toBe(3);
    expect(driveScore({ seconds: 20, bumps: 1, par: 20 }).stars).toBe(3);
    expect(driveScore({ seconds: 20, bumps: 2, par: 20 }).stars).toBe(2);
  });
  it('loses stars for time over par and for bumps', () => {
    expect(driveScore({ seconds: 28, bumps: 0, par: 20 }).stars).toBe(2);
    expect(driveScore({ seconds: 29, bumps: 0, par: 20 }).stars).toBe(1);
    expect(driveScore({ seconds: 40, bumps: 0, par: 20 }).stars).toBe(1);
    expect(driveScore({ seconds: 41, bumps: 0, par: 20 }).stars).toBe(0);
    expect(driveScore({ seconds: 10, bumps: 5, par: 20 }).stars).toBe(1);
    expect(driveScore({ seconds: 30, bumps: 9, par: 20 }).stars).toBe(0);
  });
  it('keeps the tip between 0.5x and 1.5x, rising with stars', () => {
    const cases = [
      { seconds: 5, bumps: 0, par: 30 }, { seconds: 20, bumps: 0, par: 20 }, { seconds: 25, bumps: 0, par: 20 },
      { seconds: 35, bumps: 0, par: 20 }, { seconds: 99, bumps: 20, par: 20 },
    ].map(driveScore);
    for (const c of cases) {
      expect(c.tipMult).toBeGreaterThanOrEqual(0.5);
      expect(c.tipMult).toBeLessThanOrEqual(1.5);
      expect(c.label.length).toBeGreaterThan(0);
    }
    expect(cases[0].tipMult).toBe(1.5);
    expect(cases.map((c) => c.stars)).toEqual([3, 3, 2, 1, 0]);
    for (let i = 1; i < cases.length; i++) expect(cases[i].tipMult).toBeLessThanOrEqual(cases[i - 1].tipMult);
    expect(driveScore({ seconds: 99, bumps: 20, par: 20 }).tipMult).toBe(0.5);
  });
});

describe('boost pads', () => {
  it('sit on open road, away from every stopping spot', () => {
    expect(BOOST_PADS.length).toBeGreaterThanOrEqual(3);
    for (const p of BOOST_PADS) {
      const c = { x: p.x + p.w / 2, y: p.y + p.h / 2 };
      expect(edgeAt(c)).toBeGreaterThanOrEqual(0);
      for (const s of TOWN.solids) expect(p.x < s.x + s.w && s.x < p.x + p.w && p.y < s.y + s.h && s.y < p.y + p.h).toBe(false);
      for (const h of HOUSES) expect(Math.hypot(h.curb.x - c.x, h.curb.y - c.y)).toBeGreaterThan(100);
      expect(boostPadAt(c)).toBe(p);
    }
    expect(boostPadAt(TOWN.start)).toBeNull();
  });

  it('push a car forwards, raise the top speed for a moment, then ease back', () => {
    expect(boostTop(180, 0)).toBe(180);
    expect(boostTop(180, 1.5)).toBeCloseTo(180 * BOOST_MULT);
    expect(boostTop(180, 0.3)).toBeGreaterThan(180);
    expect(boostTop(180, 0.3)).toBeLessThan(180 * BOOST_MULT);
    const car = startCar();
    expect(kickCar(car, 200)).toBe(false);            // standing still: no push
    car.vx = Math.cos(car.a) * 100; car.vy = Math.sin(car.a) * 100;
    expect(kickCar(car, 220)).toBe(true);
    expect(Math.hypot(car.vx, car.vy)).toBeCloseTo(220);
    // with the raised top speed the car keeps its pace for a while instead of braking back down
    const top = { ...opts, topSpeed: boostTop(opts.topSpeed, 1.6) };
    for (let i = 0; i < 30; i++) stepCar(car, { up: true }, 1 / 60, top);
    expect(Math.hypot(car.vx, car.vy)).toBeGreaterThan(opts.topSpeed);
  });
});

describe('driving to the market and back', () => {
  it('has a market stop and a pizzeria stop on the roads, a proper drive apart', async () => {
    const d = await import('../src/game/drive');
    const m = d.MARKET_STOP, p = d.PIZZERIA_STOP;
    expect(d.TOWN.shops.some((s) => s.name === 'Market')).toBe(true);
    expect(m.edge).toBeGreaterThanOrEqual(0);
    expect(p.edge).toBeGreaterThanOrEqual(0);
    const there = d.routeDistance(m);
    const back = d.routeDistance(p, d.TOWN, d.leaveFrom(m));
    expect(Number.isFinite(there) && there > 400).toBe(true);
    expect(Number.isFinite(back) && back > 400).toBe(true);
    // pulling away from the market: the car starts on the road, not inside a building
    const car = d.startCar(d.TOWN, d.leaveFrom(m));
    expect(d.collide(car)).toBe(0);
    expect(d.arrived(car, m)).toBe(true);
    expect(d.arrived(car, p)).toBe(false);
  });
});
