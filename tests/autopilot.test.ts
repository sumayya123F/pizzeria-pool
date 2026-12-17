import { describe, expect, it } from 'vitest';
import { PRISON_STOP, TOWN, roadSD, startCar } from '../src/game/drive';
import { roadWay } from '../src/game/police';
import { autopilotAt, startAutopilot, stepAutopilot } from '../src/game/autopilot';

const DT = 1 / 60;

describe('someone else driving (the police to the prison, a taxi)', () => {
  it('drives you along the roads to the prison gate and stops there', () => {
    const car = startCar(TOWN);
    const way = roadWay(car, PRISON_STOP.curb)!;
    expect(way.length).toBeGreaterThan(1);
    const ap = startAutopilot([{ x: car.x, y: car.y }, ...way], 105);
    let t = 0, top = 0, off = 0;
    while (!stepAutopilot(ap, car, DT) && t < 300) {
      t += DT;
      top = Math.max(top, Math.hypot(car.vx, car.vy));
      off = Math.max(off, roadSD(TOWN, car.x, car.y).d);
    }
    expect(ap.done).toBe(true);
    expect(Math.hypot(car.x - PRISON_STOP.curb.x, car.y - PRISON_STOP.curb.y)).toBeLessThan(1);
    expect(Math.hypot(car.vx, car.vy)).toBe(0);
    expect(top).toBeLessThanOrEqual(105.001);
    // a real drive, not a jump: it takes a while
    expect(t).toBeGreaterThan(ap.len / 105);
    expect(off).toBeLessThan(2); // on the road all the way
  });

  it('pulls away gently, slows for a corner and turns the nose smoothly', () => {
    const pts = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400 }];
    const ap = startAutopilot(pts, 120);
    const car = { ...startCar(TOWN), x: 0, y: 0, a: 0 };
    stepAutopilot(ap, car, DT);
    expect(ap.v).toBeLessThan(5);
    let atCorner = Infinity, maxTurn = 0, last = car.a;
    while (!stepAutopilot(ap, car, DT)) {
      if (Math.abs(ap.s - 400) < 10) atCorner = Math.min(atCorner, ap.v);
      maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(car.a - last), Math.cos(car.a - last))));
      last = car.a;
    }
    expect(atCorner).toBeLessThan(60);
    expect(maxTurn).toBeLessThan(0.1);
    expect(car.a).toBeCloseTo(Math.PI / 2, 1);
    expect(autopilotAt(ap, ap.len)).toMatchObject({ x: 400, y: 400 });
  });
});
