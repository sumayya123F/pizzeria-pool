import { describe, expect, it } from 'vitest';
import {
  BAY_HW, CAR_HL, CAR_HW, HOUSES, MARKET_STOP, PARK_SPEED, PIZZERIA_PARK, PIZZERIA_STOP, carParkLot, SHOP_STOPS, TOWN, arrived, bayLocal, collide, createTraffic, inBay,
  inFoot, laneOf, leaveFrom, parkedIn, projectOn, roadSD, startCar, stepCar, stepTraffic, walkFrom, type Bay, type CarState, type House, type Pt,
} from '../src/game/drive';
import { seeded } from '../src/lib/svg';

const opts = { grip: 1, topSpeed: 112 };
const at = (b: Bay, u: number, v: number): Pt => ({
  x: b.x + Math.cos(b.a) * u - Math.sin(b.a) * v, y: b.y + Math.sin(b.a) * u + Math.cos(b.a) * v,
});
const corners = (b: Bay) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([s, t]) => at(b, s * b.hl, t * b.hw));
/** Points all round a bay's rectangle and through its middle. */
const samples = (b: Bay) => {
  const out: Pt[] = [];
  for (let u = -b.hl; u <= b.hl; u += 4) for (let v = -b.hw; v <= b.hw; v += 4) out.push(at(b, u, v));
  return out;
};
/** A car standing still in a stop's bay: `u` along, `v` across, `turn` off the road's direction. */
const inBayCar = (st: House, u = 0, v = 0, turn = 0): CarState => {
  const p = at(st.bay!, u, v);
  return { ...startCar(), x: p.x, y: p.y, a: st.bay!.a + turn };
};

describe('parking bays', () => {
  it('every building on the high street has a bay on its street, right in front of its door', () => {
    expect(SHOP_STOPS.length).toBe(TOWN.shops.length);
    for (const st of SHOP_STOPS) {
      const b = st.bay!;
      expect(b, st.id).toBeDefined();
      const e = TOWN.edges[st.edge];
      // its middle line runs along the street, just past the road's edge (in the pavement)
      for (const u of [-b.hl, 0, b.hl]) {
        const off = projectOn(e.pts, at(b, u, 0)).d;
        expect(off, st.id).toBeGreaterThan(e.hw);
        expect(off, st.id).toBeLessThan(e.hw + TOWN.walk);
      }
      // it opens onto the street: its road side is on the road
      expect(projectOn(e.pts, at(b, 0, -b.hw + 2)).d).toBeLessThan(e.hw);
      // you can drive anywhere in it
      for (const p of samples({ ...b, hl: b.hl - b.hw, hw: b.hw - 1 })) expect(roadSD(TOWN, p.x, p.y).d, st.id).toBeLessThan(0);
      // the door is straight out from its middle, a short walk across the pavement
      const d = bayLocal(st.door, b);
      expect(Math.abs(d.along), st.id).toBeLessThan(2);
      expect(d.across, st.id).toBeGreaterThan(b.hw);
      expect(d.across, st.id).toBeLessThan(b.hw + 20);
      // big enough for a car, with room to spare
      expect(b.hl).toBeGreaterThan(CAR_HL + 15);
      expect(b.hw).toBeGreaterThan(CAR_HW + 4);
      // the stop's "where to stop" is the bay
      expect(Math.hypot(st.curb.x - b.x, st.curb.y - b.y)).toBeLessThan(1);
    }
  });

  it('keeps bays clear of each other, of buildings and of anything solid', () => {
    const bays = SHOP_STOPS.map((s) => s.bay!);
    for (const [i, b] of bays.entries()) {
      for (const [j, o] of bays.entries()) {
        if (i === j) continue;
        for (const p of corners(o)) expect(inBay(p, b, 2), `${SHOP_STOPS[i].id} / ${SHOP_STOPS[j].id}`).toBe(false);
        expect(inBay(o, b)).toBe(false);
      }
      for (const p of samples(b)) {
        for (const f of TOWN.solids) expect(inFoot(p, f, 4)).toBe(false);
        for (const c of TOWN.circles) expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeGreaterThan(c.r);
      }
    }
  });

  it('only shops have bays: houses and the pizzeria keep the simple kerb stop', () => {
    for (const h of HOUSES) expect(h.bay).toBeUndefined();
    expect(PIZZERIA_STOP.bay).toBeUndefined();
    expect(MARKET_STOP.bay).toBeDefined();
  });
});

describe('parkedIn', () => {
  const st = SHOP_STOPS[1];

  it('is true stopped in the bay, pointing along the road either way', () => {
    expect(parkedIn(inBayCar(st), st)).toBe(true);
    expect(parkedIn(inBayCar(st, 0, 0, Math.PI), st)).toBe(true);
    expect(parkedIn(inBayCar(st, 10, 4, 0.4), st)).toBe(true);
    expect(parkedIn(inBayCar(st, -10, -5, Math.PI - 0.5), st)).toBe(true);
    expect(parkedIn(inBayCar(st, 0, -(BAY_HW - CAR_HW)), st)).toBe(true);
    expect(parkedIn(inBayCar(st, 0, -(BAY_HW - CAR_HW) - 1), st)).toBe(false);
    expect(parkedIn({ ...inBayCar(st), vx: PARK_SPEED * 0.6 }, st)).toBe(true);   // creeping to a stop
  });

  it('is false moving, crossways, half out of the bay, or for another shop', () => {
    expect(parkedIn({ ...inBayCar(st), vx: 30 }, st)).toBe(false);
    expect(parkedIn(inBayCar(st, 0, 0, Math.PI / 2), st)).toBe(false);
    expect(parkedIn(inBayCar(st, 0, 0, 0.9), st)).toBe(false);
    expect(parkedIn(inBayCar(st, 0, -BAY_HW), st)).toBe(false);          // mostly in the traffic lane
    expect(parkedIn(inBayCar(st, st.bay!.hl, 0), st)).toBe(false);       // past its end
    expect(parkedIn(inBayCar(st), SHOP_STOPS[2])).toBe(false);
    expect(parkedIn(inBayCar(st), HOUSES[0])).toBe(false);               // a house has no bay
  });

  it('just slowing down (or stopping) in the street outside a shop no longer counts', () => {
    for (const st2 of SHOP_STOPS) {
      const shop = TOWN.shops.find((s) => 'shop:' + s.kind === st2.id || (st2.id === 'market' && s.kind === 'Market'))!;
      // stopped dead in the lane right outside the door: where you used to "arrive"
      const car = { ...startCar(TOWN, { x: shop.curb.x, y: shop.curb.y, a: st2.bay!.a }) };
      expect(parkedIn(car, st2), st2.id).toBe(false);
      for (const o of SHOP_STOPS) expect(parkedIn(car, o)).toBe(false);
    }
    // drive along the lane and brake to a stop by the door: still not parked
    const b = st.bay!, shop = TOWN.shops.find((s) => 'shop:' + s.kind === st.id)!;
    const lane = { x: shop.curb.x - Math.cos(b.a) * 160, y: shop.curb.y - Math.sin(b.a) * 160 };
    const car = startCar(TOWN, { ...lane, a: b.a });
    let seen = false;
    for (let i = 0; i < 60 * 8; i++) {
      const ahead = bayLocal(car, b).along;
      const v = Math.hypot(car.vx, car.vy);
      stepCar(car, ahead < -30 ? { up: true } : v > 3 ? { down: true } : {}, 1 / 60, opts);
      if (parkedIn(car, st)) seen = true;
    }
    expect(Math.hypot(car.vx, car.vy)).toBeLessThan(1);
    expect(Math.abs(bayLocal(car, b).along)).toBeLessThan(60);
    expect(seen).toBe(false);
  });

  it('can be done by actually driving into the bay from the street', () => {
    for (const st2 of SHOP_STOPS) {
      const b = st2.bay!;
      // in the right-hand lane, a way back, then steer for the bay and stop in it
      const p0 = at(b, -150, -29);
      const car = startCar(TOWN, { ...p0, a: b.a });
      let parked = false;
      for (let i = 0; i < 60 * 12 && !parked; i++) {
        const q = bayLocal(car, b);
        // aim at a point a little ahead on a line that eases from the lane into the middle of the bay
        const look = q.along + 30;
        const want = look >= -10 ? 1 : look < -90 ? -29 : -29 + (30 * (look + 90)) / 80;
        const tp = at(b, look, want);
        const d = Math.atan2(Math.sin(Math.atan2(tp.y - car.y, tp.x - car.x) - car.a), Math.cos(Math.atan2(tp.y - car.y, tp.x - car.x) - car.a));
        // slow down on the way in, stop in the middle
        const v = Math.hypot(car.vx, car.vy), vd = Math.max(0, Math.min(50, -q.along * 0.9));
        stepCar(car, { up: v < vd - 2, down: v > vd + 6 && v > 3, right: Math.max(0, Math.min(1, d * 3)), left: Math.max(0, Math.min(1, -d * 3)) }, 1 / 60, opts);
        parked = parkedIn(car, st2);
      }
      expect(parked, st2.id).toBe(true);
    }
  });
});

describe('the pizzeria car park', () => {
  it('has a driveway off the road, and room to drive about in front of the parked cars', () => {
    const { lot, drive } = carParkLot(TOWN)!;
    const F = { x: Math.cos(lot.facing), y: Math.sin(lot.facing) }, U = { x: -F.y, y: F.x };
    const pt = (f: typeof lot, u: number, z: number) => ({ x: f.cx + U.x * u + F.x * z, y: f.cy + U.y * u + F.y * z });
    for (let u = -lot.hw + 2; u <= lot.hw - 2; u += 6) for (let z = -lot.hd + 2; z <= lot.hd - 2; z += 6) expect(roadSD(TOWN, pt(lot, u, z).x, pt(lot, u, z).y).d).toBeLessThan(0);
    // the driveway joins the car park to the road, all the way
    for (let z = -drive.hd; z <= drive.hd; z += 4) expect(roadSD(TOWN, pt(drive, 0, z).x, pt(drive, 0, z).y).d).toBeLessThan(0);
    // the pizzeria itself is still solid ground
    expect(roadSD(TOWN, TOWN.pizzeria.cx, TOWN.pizzeria.cy).d).toBeGreaterThan(0);
    // and the parked cars along the back are off limits
    const c = TOWN.carPark;
    expect(roadSD(TOWN, c.cx - F.x * (c.hd - 10), c.cy - F.y * (c.hd - 10)).d).toBeGreaterThan(0);
  });

  it('lets you drive in off the street and park any way round, then go into the pizzeria', () => {
    const { lot, drive } = carParkLot(TOWN)!;
    const F = { x: Math.cos(lot.facing), y: Math.sin(lot.facing) };
    // on the street outside, pointing in
    const p0 = { x: drive.cx + F.x * (drive.hd + 14), y: drive.cy + F.y * (drive.hd + 14) };
    const car = startCar(TOWN, { ...p0, a: Math.atan2(-F.y, -F.x) });
    expect(roadSD(TOWN, car.x, car.y).d).toBeLessThan(0);
    let parked = false;
    for (let i = 0; i < 60 * 10 && !parked; i++) {
      const left = Math.hypot(lot.cx - car.x, lot.cy - car.y);
      const d = Math.atan2(Math.sin(Math.atan2(lot.cy - car.y, lot.cx - car.x) - car.a), Math.cos(Math.atan2(lot.cy - car.y, lot.cx - car.x) - car.a));
      const v = Math.hypot(car.vx, car.vy), vd = Math.max(0, Math.min(45, left * 0.8 - 4));
      stepCar(car, { up: v < vd - 2, down: v > vd + 4 && v > 2, right: Math.max(0, Math.min(1, d * 3)), left: Math.max(0, Math.min(1, -d * 3)) }, 1 / 60, opts);
      parked = parkedIn(car, PIZZERIA_PARK);
    }
    expect(parked).toBe(true);
    expect(car.bumps ?? 0).toBe(0);
    // and it's the pizzeria you walk into
    expect(PIZZERIA_PARK.id).toBe('pizzeria');
    expect(PIZZERIA_PARK.bay!.free).toBe(true);
  });
});

describe('getting out and walking in', () => {
  it('steps out onto the pavement beside the car, a short walk from the door', () => {
    for (const st of SHOP_STOPS) {
      const car = inBayCar(st, 12, 3);
      const p = walkFrom(car, st);
      // off the road, on the shop's side of the car
      expect(roadSD(TOWN, p.x, p.y).d, st.id).toBeGreaterThan(0);
      const q = bayLocal(p, st.bay!);
      expect(q.across).toBeGreaterThan(bayLocal(car, st.bay!).across + CAR_HW);
      expect(Math.abs(q.along - 12)).toBeLessThan(1);
      expect(Math.hypot(p.x - st.door.x, p.y - st.door.y)).toBeLessThan(Math.hypot(car.x - st.door.x, car.y - st.door.y));
      expect(Math.hypot(p.x - st.door.x, p.y - st.door.y)).toBeLessThan(40);
      expect(TOWN.solids.some((f) => inFoot(p, f))).toBe(false);
    }
  });
});

describe('leaving a shop', () => {
  it('starts the car in the bay, parked (so the drive ignores the shop you set off from)', () => {
    for (const st of SHOP_STOPS) {
      const car = startCar(TOWN, leaveFrom(st));
      expect(collide(car), st.id).toBe(0);
      expect(parkedIn(car, st), st.id).toBe(true);
      expect(arrived(car, st)).toBe(true);
    }
    // houses still start on the kerb
    expect(leaveFrom(HOUSES[0])).toMatchObject({ x: HOUSES[0].curb.x, y: HOUSES[0].curb.y });
  });
});

describe('traffic and parked cars', () => {
  it('drives past a car parked in a bay instead of waiting behind it', () => {
    for (const st of SHOP_STOPS) {
      const b = st.bay!, e = TOWN.edges[st.edge];
      const car = inBayCar(st, 0, -(BAY_HW - CAR_HW));    // parked as far out towards the road as still counts
      for (const from of [e.a, e.b]) {
        const lane = laneOf(TOWN, e, from);
        const npc = createTraffic(1, seeded(5))[0];
        Object.assign(npc, { x: lane[0].x, y: lane[0].y, a: Math.atan2(lane[1].y - lane[0].y, lane[1].x - lane[0].x), v: 60, pts: lane.slice(1), from, to: from === e.a ? e.b : e.a, edge: e.id, stuck: 0, ghost: 0 });
        const along0 = bayLocal(npc, b).along, dir = Math.sign(bayLocal(lane[lane.length - 1], b).along - along0);
        let passed = false, touched = false;
        for (let i = 0; i < 30 * 30 && !passed; i++) {
          stepTraffic([npc], 1 / 30, car, seeded(i));
          if (collide({ ...car }, TOWN, [npc]) > 0 || Math.abs(bayLocal(npc, b).across - bayLocal(car, b).across) < CAR_HW + 9.5 && Math.abs(bayLocal(npc, b).along - bayLocal(car, b).along) < 40) touched = true;
          if ((bayLocal(npc, b).along - bayLocal(car, b).along) * dir > 60) passed = true;
        }
        expect(passed, `${st.id} from ${from}`).toBe(true);
        expect(touched, `${st.id} from ${from}`).toBe(false);
      }
    }
  });
});
