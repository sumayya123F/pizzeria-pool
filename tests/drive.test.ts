import { describe, expect, it } from 'vitest';
import {
  ARRIVE_SPEED, BOOST_MULT, HIGHWAY, BOOST_PADS, CAR_HL, DRIVE_HOUSES, HIGHWAY_MULT, HOUSES, HOUSE_BY, PIZZERIA_STOP, SHOP_STOPS, TOP_SPEED, TOWN,
  arrived, asksFirst, myHomeStop, boostPadAt, boostTop, buildTown, doorAsk, carCorners, carOpts, collide, createTraffic, driveScore, edgeAt, footCorners, inBay, inFoot, kickCar,
  laneOf, leaveFrom, parFor, pickHouse, pointAt, projectOn, roadSD, routeDistance, startCar, stepCar, stepTraffic, type CarState, type Footprint,
} from '../src/game/drive';
import { seeded } from '../src/lib/svg';

const opts = carOpts(false);
const buildings: Footprint[] = TOWN.solids;
/** How far a point is off the drivable area (0 when on it). */
const off = (p: { x: number; y: number }) => Math.max(0, roadSD(TOWN, p.x, p.y).d);
const insideBuilding = (p: { x: number; y: number }) => buildings.some((f) => inFoot(p, f, -0.5));

/** Junctions you can reach from the pizzeria's road by driving along roads. */
function reachableNodes() {
  const se = TOWN.edges[edgeAt(TOWN.start)];
  const seen = new Set<number>([se.a, se.b]);
  const todo = [se.a, se.b];
  while (todo.length) for (const { to } of TOWN.nodes[todo.pop()!].adj) if (!seen.has(to)) { seen.add(to); todo.push(to); }
  return seen;
}

/** Steering to follow a lane, looking a little way ahead along it. */
function steerAlong(car: CarState, lane: { x: number; y: number }[]) {
  const s = projectOn(lane, car).s;
  const t = pointAt(lane, s + 45 + Math.hypot(car.vx, car.vy) * 0.3);
  const want = Math.atan2(t.y - car.y, t.x - car.x);
  const d = Math.atan2(Math.sin(want - car.a), Math.cos(want - car.a));
  return { right: Math.max(0, Math.min(1, d * 4)), left: Math.max(0, Math.min(1, -d * 4)) };
}

/** The highway's slow lane, from its west end to its east end (its edges run that way, end to end). */
function highwayLane() {
  return TOWN.edges.filter((x) => x.kind === 'highway').flatMap((e) => laneOf(TOWN, e, e.a));
}

/** A car parked on the highway's slow lane, pointing along it (at the start of its longest piece). */
function onHighway(): CarState {
  const e = TOWN.edges.filter((x) => x.kind === 'highway').sort((a, b) => b.len - a.len)[0];
  const p = pointAt(e.pts, Math.min(e.len / 2, 240));
  return { ...startCar(), x: p.x - p.dy * 48, y: p.y + p.dx * 48, a: Math.atan2(p.dy, p.dx) };
}

const OLD_TOWN = ['7-station-road', '6-station-road', '18-station-road', '22-station-road', '20-high-street', '17-maple-avenue', '14-maple-avenue', '7-school-lane', '13-school-lane',
  '6-hilltop-rise', '9-piston-road', '25-piston-road', '22-piston-road', '26-piston-road', '9-willow-lane', '24-willow-lane', '7-mill-lane', '13-mill-lane', '12-mill-lane', '21-mill-lane',
  '25-mill-lane', '29-mill-lane', '26-mill-lane', '15-meadow-way', '7-hawthorn-close', '7-cliff-road', '11-cliff-road', '19-cliff-road', '22-cliff-road', '19-letterbox-lane',
  '10-letterbox-lane', '14-letterbox-lane', '6-coin-street', '10-coin-street', '7-seaside-walk', '21-seaside-walk', '10-sugar-loaf-row', '18-espresso-row', '6-margherita-way',
  '10-margherita-way', '15-hope-street', '13-kings-road', '7-fern-close'];

describe('Lantern Hill, the new side of town', () => {
  it('kept every house in the old town, and added streets of new ones out east', () => {
    expect(HOUSES.slice(0, OLD_TOWN.length).map((h) => h.id)).toEqual(OLD_TOWN);
    const fresh = HOUSES.slice(OLD_TOWN.length);
    expect(fresh.length).toBeGreaterThanOrEqual(25);
    expect(new Set(fresh.map((h) => h.street)).size).toBeGreaterThanOrEqual(6);
    for (const h of fresh) expect(h.cx, h.id).toBeGreaterThan(2800);
    expect(TOWN.roundabouts.some((r) => r.name === 'Lighthouse Roundabout')).toBe(true);
    expect(TOWN.w).toBeGreaterThan(4000);
  });
  it('has its own way on and off the Coast Road', () => {
    expect(TOWN.exits.some((s) => JSON.stringify(s).includes('Lantern Hill'))).toBe(true);
  });
});

describe('the town of Slice Street', () => {
  it('is the same every time', () => {
    expect(JSON.stringify(buildTown())).toBe(JSON.stringify(TOWN));
    expect(JSON.stringify(buildTown(123))).toBe(JSON.stringify(buildTown(123)));
  });

  it('is about twice the old town, with a highway, slip roads, roundabouts, curves, closes and T-junctions', () => {
    expect(TOWN.w * TOWN.h).toBeGreaterThan(2 * 2204 * 1540);
    const kinds = (k: string) => TOWN.edges.filter((e) => e.kind === k);
    // the Coast Road is one long highway, end to end, that runs off the map both ways
    const hwy = kinds('highway');
    expect(hwy.length).toBeGreaterThanOrEqual(4);
    expect(hwy.every((e) => e.name === HIGHWAY)).toBe(true);
    for (const e of hwy.slice(0, -1)) expect(hwy.filter((f) => f.a === e.b).length).toBe(1);
    const ends = TOWN.nodes.filter((n) => n.adj.length === 1 && TOWN.edges[n.adj[0].edge].kind === 'highway');
    expect(ends).toHaveLength(2);
    for (const n of ends) expect(n.x < 0 || n.x > TOWN.w || n.y < 0 || n.y > TOWN.h, `${n.x},${n.y}`).toBe(true);
    expect(TOWN.tails).toHaveLength(2);
    expect(kinds('ramp').length).toBeGreaterThanOrEqual(6);
    expect(TOWN.barriers.length).toBe(hwy.length);
    // roundabouts: one-way rings round a solid island
    expect(TOWN.roundabouts.length).toBeGreaterThanOrEqual(2);
    for (const R of TOWN.roundabouts) {
      expect(R.nodes.length).toBeGreaterThanOrEqual(3);
      expect(TOWN.circles.some((c) => c.x === R.x && c.y === R.y && c.r === R.island)).toBe(true);
      for (const n of R.nodes) expect(TOWN.nodes[n].adj.filter(({ edge }) => TOWN.edges[edge].kind === 'ring').length).toBe(2);
    }
    expect(kinds('ring').every((e) => e.oneway)).toBe(true);
    // curved streets: the middle of the road strays well off the straight line between its ends
    const bow = (pts: { x: number; y: number }[]) => Math.max(...pts.map((p) => Math.abs((pts[pts.length - 1].x - pts[0].x) * (p.y - pts[0].y) - (pts[pts.length - 1].y - pts[0].y) * (p.x - pts[0].x)) / Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y)));
    expect(kinds('street').filter((e) => bow(e.pts) > 25).length).toBeGreaterThanOrEqual(5);
    // T-junctions and bends (not on a roundabout)
    const deg = (n: number) => TOWN.nodes[n].adj.length;
    expect(TOWN.nodes.filter((n) => n.ring === undefined && deg(n.id) === 3).length).toBeGreaterThanOrEqual(4);
    expect(TOWN.nodes.filter((n) => n.ring === undefined && deg(n.id) === 2).length).toBeGreaterThanOrEqual(1);
    // dead-end closes, each with a turning head
    const closes = TOWN.nodes.filter((n) => deg(n.id) === 1 && TOWN.edges[n.adj[0].edge].kind === 'street');
    expect(closes.length).toBeGreaterThanOrEqual(4);
    for (const n of closes) expect(TOWN.bulbs.some((b) => b.x === n.x && b.y === n.y)).toBe(true);
    // rounded kerb corners
    expect(TOWN.fillets.length).toBeGreaterThan(20);
  });

  it('keeps roads apart except where they meet at a junction', () => {
    for (const e of TOWN.edges) for (const f of TOWN.edges) {
      if (f.id <= e.id || e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
      const gap = Math.min(...e.pts.map((p) => projectOn(f.pts, p).d), ...f.pts.map((p) => projectOn(e.pts, p).d)) - e.hw - f.hw;
      expect(gap, `${e.name} and ${f.name}`).toBeGreaterThan(20);
    }
  });

  it('has 30 to 90 houses with unique ids and addresses', () => {
    expect(HOUSES.length).toBeGreaterThanOrEqual(30);
    expect(HOUSES.length).toBeLessThanOrEqual(90);
    expect(new Set(HOUSES.map((h) => h.id)).size).toBe(HOUSES.length);
    expect(new Set(HOUSES.map((h) => h.label)).size).toBe(HOUSES.length);
    for (const h of HOUSES) {
      expect(h.label).toMatch(/^\d+ [A-Z][a-z]+( [A-Z][a-z]+)+$/);
      expect(HOUSE_BY[h.id]).toBe(h);
    }
  });

  it('keeps buildings apart from each other and off the roads and pavements', () => {
    // a shop's parking bay is cut into the pavement right in front of it (and the pizzeria's car park is beside it):
    // there, a building only has to keep off the street
    const offStreets = (p: { x: number; y: number }) => Math.min(...TOWN.edges.map((e) => projectOn(e.pts, p).d - e.hw));
    const byBay = (p: { x: number; y: number }) => TOWN.shops.some((s) => inBay(p, s.bay, TOWN.walk + 4)) || inFoot(p, TOWN.carPark, TOWN.walk + 4);
    for (const [i, b] of buildings.entries()) {
      for (const p of footCorners(b)) expect(byBay(p) ? offStreets(p) : roadSD(TOWN, p.x, p.y).d).toBeGreaterThan(TOWN.walk);
      for (const [j, o] of buildings.entries()) if (j !== i) for (const p of footCorners(o)) expect(inFoot(p, b)).toBe(false);
    }
    // houses face their street: the door is on the front wall, the kerb straight out in front of it
    for (const h of HOUSES) {
      const fx = Math.cos(h.facing), fy = Math.sin(h.facing);
      expect(Math.abs((h.door.x - h.cx) * fx + (h.door.y - h.cy) * fy - h.hd)).toBeLessThan(1);
      expect((h.curb.x - h.door.x) * fx + (h.curb.y - h.door.y) * fy).toBeGreaterThan(30);
    }
  });

  it('can reach every house door and shop from the pizzeria by road', () => {
    const nodes = reachableNodes();
    for (const h of [...HOUSES, ...SHOP_STOPS, PIZZERIA_STOP]) {
      const e = edgeAt(h.curb);
      expect(e, h.id).toBe(h.edge);
      expect(nodes.has(TOWN.edges[e].a) && nodes.has(TOWN.edges[e].b)).toBe(true);
      // the stopping spot is in a lane, right next to the door
      expect(roadSD(TOWN, h.curb.x, h.curb.y).d).toBeLessThan(-CAR_HL / 2);
      expect(Math.hypot(h.curb.x - h.door.x, h.curb.y - h.door.y)).toBeLessThan(80);
      expect(Number.isFinite(routeDistance(h))).toBe(true);
      // pulling away: on the road, in the right-hand lane (the kerb on your right)
      const car = startCar(TOWN, leaveFrom(h));
      expect(collide(car), h.id).toBe(0);
      const rx = -Math.sin(car.a), ry = Math.cos(car.a);
      expect((h.door.x - car.x) * rx + (h.door.y - car.y) * ry).toBeGreaterThan(20);
    }
  });

  it('starts the car on the road outside the pizzeria, in the right-hand lane', () => {
    expect(edgeAt(TOWN.start)).toBeGreaterThanOrEqual(0);
    const car = startCar();
    expect(collide(car)).toBe(0);
    for (const p of carCorners(car)) { expect(off(p)).toBe(0); expect(insideBuilding(p)).toBe(false); }
  });

  it('gives longer routes longer par times, and keeps drives under two minutes', () => {
    const sorted = [...HOUSES].sort((a, b) => routeDistance(a) - routeDistance(b));
    expect(parFor(sorted[0])).toBeLessThan(parFor(sorted[sorted.length - 1]));
    for (const h of HOUSES) expect(parFor(h)).toBeGreaterThan(4);
    for (const h of [...DRIVE_HOUSES, ...SHOP_STOPS]) expect(parFor(h)).toBeLessThanOrEqual(100);
    expect(DRIVE_HOUSES.length).toBeGreaterThanOrEqual(HOUSES.length / 2);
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
    const a = car.a;
    for (let i = 0; i < 60; i++) stepCar(car, { up: true }, 1 / 60, opts);
    // it went forwards, the way it was pointing
    expect((car.x - TOWN.start.x) * Math.cos(a) + (car.y - TOWN.start.y) * Math.sin(a)).toBeGreaterThan(20);
    expect(Math.hypot(car.vx, car.vy)).toBeGreaterThan(80);
    const a0 = car.a;
    for (let i = 0; i < 20; i++) stepCar(car, { up: true, right: true }, 1 / 60, opts);
    expect(Math.sin(car.a - a0)).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) stepCar(car, { down: true }, 1 / 60, { ...opts });
    expect(Math.hypot(car.vx, car.vy)).toBeLessThan(ARRIVE_SPEED);
  });

  it('is faster with the fast car', () => {
    const slow = startCar(), fast = startCar();
    for (let i = 0; i < 40; i++) { stepCar(slow, { up: 1 }, 1 / 30, carOpts(false)); stepCar(fast, { up: 1 }, 1 / 30, carOpts(true)); }
    expect(Math.hypot(fast.vx, fast.vy)).toBeGreaterThan(Math.hypot(slow.vx, slow.vy) + 20);
  });

  it('goes faster on the highway, and eases back down off it', () => {
    const car = onHighway();
    const lane = highwayLane();
    for (let i = 0; i < 6 * 60; i++) stepCar(car, { up: true, ...steerAlong(car, lane) }, 1 / 60, opts);
    expect(car.bumps).toBe(0);
    expect(car.highway).toBe(true);
    expect(Math.hypot(car.vx, car.vy)).toBeGreaterThan(TOP_SPEED * 1.3);
    expect(Math.hypot(car.vx, car.vy)).toBeLessThanOrEqual(TOP_SPEED * HIGHWAY_MULT + 0.01);
    const street = startCar();
    for (let i = 0; i < 4 * 60; i++) stepCar(street, { up: true }, 1 / 60, opts);
    expect(street.highway).toBe(false);
    expect(Math.hypot(street.vx, street.vy)).toBeLessThanOrEqual(TOP_SPEED + 0.01);
  });

  it('never lets the car into a building or off the road, and counts the bump', () => {
    for (const [k, b] of buildings.entries()) {
      // from the road in front, drive full speed at the building, at an angle
      const fx = Math.cos(b.facing), fy = Math.sin(b.facing);
      // the middle of the road in front of it
      let front = { x: b.cx, y: b.cy }, deepest = Infinity;
      for (let d = b.hd; d < b.hd + 160; d += 2) {
        const p = { x: b.cx + fx * d, y: b.cy + fy * d }, sd = roadSD(TOWN, p.x, p.y).d;
        if (sd < deepest) { deepest = sd; front = p; }
      }
      const car: CarState = { ...startCar(), x: front.x, y: front.y, a: b.facing + Math.PI + (k % 3 - 1) * 0.5 };
      collide(car);
      for (let i = 0; i < 150; i++) {
        stepCar(car, { up: true, left: i > 80 }, 1 / 60, opts);
        for (const p of carCorners(car)) { expect(off(p)).toBeLessThan(1); expect(insideBuilding(p)).toBe(false); }
      }
      expect(car.bumps).toBeGreaterThanOrEqual(1);
    }
  });

  it('follows a curved road without leaving it', () => {
    const e = TOWN.edges.find((x) => x.name === 'Margherita Way')!;
    const lane = laneOf(TOWN, e, e.a);
    const car: CarState = { ...startCar(), x: lane[0].x, y: lane[0].y, a: Math.atan2(lane[1].y - lane[0].y, lane[1].x - lane[0].x) };
    // steer towards a point a little way along the lane, like a careful driver
    for (let i = 0; i < 8 * 60; i++) {
      stepCar(car, { up: Math.hypot(car.vx, car.vy) < 80, ...steerAlong(car, lane) }, 1 / 60, opts);
      for (const p of carCorners(car)) expect(off(p)).toBe(0);
      if (projectOn(lane, car).s > lane.length * 18) break;
    }
    expect(car.bumps).toBe(0);
    expect(Math.hypot(car.x - lane[0].x, car.y - lane[0].y)).toBeGreaterThan(300);
  });

  it('keeps the car out of a roundabout island', () => {
    for (const R of TOWN.roundabouts) {
      const arm = TOWN.nodes[R.nodes[0]];
      const ux = (arm.x - R.x) / R.r, uy = (arm.y - R.y) / R.r;
      const car: CarState = { ...startCar(), x: R.x + ux * (R.r + 120), y: R.y + uy * (R.r + 120), a: Math.atan2(-uy, -ux) };
      for (let i = 0; i < 150; i++) {
        stepCar(car, { up: true }, 1 / 60, opts);
        for (const p of carCorners(car)) expect(Math.hypot(p.x - R.x, p.y - R.y)).toBeGreaterThan(R.island - 1);
      }
      expect(car.bumps).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps the car on its side of the highway barrier', () => {
    const car = onHighway();
    const e = TOWN.edges[edgeAt(car)];
    const side = () => { const s = projectOn(e.pts, car).s, p = pointAt(e.pts, s); return (car.x - p.x) * -p.dy + (car.y - p.y) * p.dx; };
    const before = side();
    for (let i = 0; i < 240; i++) {
      stepCar(car, { up: true, left: i < 50 }, 1 / 60, carOpts(true));
      expect(Math.sign(side())).toBe(Math.sign(before));
    }
    expect(car.bumps).toBeGreaterThanOrEqual(1);
  });

  it('keeps the car out of the park pond', () => {
    const t = TOWN.circles.find((c) => c.x === TOWN.pond.x && c.y === TOWN.pond.y)!;
    const car: CarState = { ...startCar(), x: t.x - t.r - 80, y: t.y, a: 0 };
    for (let i = 0; i < 120; i++) {
      stepCar(car, { up: true }, 1 / 60, opts);
      expect(Math.hypot(car.x - t.x, car.y - t.y)).toBeGreaterThan(t.r);
    }
    expect(car.offroad).toBe(true);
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
  it('drives in lanes along the roads, never off them or through anything', () => {
    const rnd = seeded(3);
    const npcs = createTraffic(10, rnd);
    expect(npcs.length).toBe(10);
    expect(npcs.filter((n) => TOWN.edges[edgeAt(n)]?.kind === 'highway').length).toBeGreaterThanOrEqual(2);
    const start = npcs.map((n) => ({ x: n.x, y: n.y }));
    for (let i = 0; i < 1800; i++) {
      stepTraffic(npcs, 1 / 30, null, rnd);
      for (const n of npcs) {
        expect(roadSD(TOWN, n.x, n.y).d).toBeLessThan(-8);
        expect(insideBuilding(n)).toBe(false);
        for (const c of TOWN.circles) expect(Math.hypot(n.x - c.x, n.y - c.y)).toBeGreaterThan(c.r + 5);
      }
    }
    expect(npcs.filter((n, i) => Math.hypot(n.x - start[i].x, n.y - start[i].y) > 100).length).toBeGreaterThanOrEqual(8);
  });

  it('goes round roundabouts anticlockwise on the map, keeping right, and takes the highway', () => {
    const rnd = seeded(11);
    const npcs = createTraffic(12, rnd);
    let round = 0, wrong = 0, fastest = 0;
    for (let i = 0; i < 3000; i++) {
      stepTraffic(npcs, 1 / 30, null, rnd);
      for (const n of npcs) {
        fastest = Math.max(fastest, n.v);
        for (const R of TOWN.roundabouts) {
          const dx = n.x - R.x, dy = n.y - R.y, d = Math.hypot(dx, dy);
          if (Math.abs(d - R.r) > 20) continue;
          // moving with the island on the left: the heading turns from the outward direction by -90 degrees
          const cr = dx * Math.sin(n.a) - dy * Math.cos(n.a);
          if (cr < 0) round++; else wrong++;
        }
      }
    }
    expect(round).toBeGreaterThan(100);
    expect(wrong).toBe(0);
    expect(fastest).toBeGreaterThan(110);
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
    expect(Math.hypot(car.x - npc.x, car.y - npc.y)).toBeGreaterThan(CAR_HL + 9);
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
    // a basket of cakes from Bakery Bay is never a cold pizza
    expect(driveScore({ seconds: 99, bumps: 9, par: 20, goods: 'bakes' }).label).not.toMatch(/pizza/i);
    expect(driveScore({ seconds: 30, bumps: 3, par: 20, goods: 'bakes' }).label).not.toMatch(/pizza/i);
    expect(driveScore({ seconds: 99, bumps: 9, par: 20 }).label).toBe('Cold pizza, sorry!');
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
      const c = { x: p.cx, y: p.cy };
      expect(edgeAt(c)).toBeGreaterThanOrEqual(0);
      expect(TOWN.edges[edgeAt(c)].kind).toBe('street');
      // the whole pad is on the road
      for (const s of [-1, 1]) for (const t of [-1, 1]) {
        const q = { x: p.cx + Math.cos(p.a) * s * p.len / 2 - Math.sin(p.a) * t * p.wide / 2, y: p.cy + Math.sin(p.a) * s * p.len / 2 + Math.cos(p.a) * t * p.wide / 2 };
        expect(roadSD(TOWN, q.x, q.y).d).toBeLessThan(0);
        expect(boostPadAt({ x: (q.x + c.x) / 2, y: (q.y + c.y) / 2 })).toBe(p);
      }
      for (const h of [...HOUSES, ...SHOP_STOPS]) expect(Math.hypot(h.curb.x - c.x, h.curb.y - c.y)).toBeGreaterThan(100);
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
    expect(d.TOWN.shops.some((s) => s.kind === 'Market')).toBe(true);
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

describe('trips that are not deliveries', () => {
  it('never talk about cold or squashed pizza', () => {
    for (const seconds of [10, 25, 40, 80]) for (const bumps of [0, 2, 6]) {
      const t = driveScore({ seconds, bumps, par: 20 }).trip;
      expect(t).not.toMatch(/pizza/i);
    }
    expect(driveScore({ seconds: 200, bumps: 9, par: 20 }).label).toBe('Cold pizza, sorry!');
    expect(driveScore({ seconds: 200, bumps: 9, par: 20 }).trip).toMatch(/made it/);
  });
});

describe('asking at the door', () => {
  const home = HOUSES[0];
  it('asks before you go into your home or a friend’s house', () => {
    expect(asksFirst(home, 'house')).toBe(true);
    expect(asksFirst({ ...home, id: 'house:' + home.id }, 'friend')).toBe(true);
    expect(asksFirst({ ...home, id: 'house:' + home.id }, 'stop')).toBe(true);
    expect(doorAsk(home, 'house', home)).toBe('You’re home! Go inside?');
    expect(doorAsk({ ...home, label: 'Sam’s house, ' + home.label }, 'friend', home)).toBe('You’re at Sam’s house. Go inside?');
  });
  it('asks at your own front door on a drive going somewhere else (after the library, say)', () => {
    const mine = myHomeStop(home);
    expect(asksFirst(mine, 'stop')).toBe(true);
    expect(doorAsk(mine, 'market', PIZZERIA_STOP)).toBe('You’re home! Go inside?');
    expect(mine.curb).toEqual(home.curb);
  });
  it('doesn’t ask on deliveries, at shops or at the pizzeria', () => {
    expect(asksFirst(home, 'delivery')).toBe(false);
    expect(asksFirst(home, 'stop')).toBe(false);
    expect(asksFirst(PIZZERIA_STOP, 'home')).toBe(false);
    for (const s of SHOP_STOPS) expect(asksFirst(s, 'stop')).toBe(false);
  });
});
