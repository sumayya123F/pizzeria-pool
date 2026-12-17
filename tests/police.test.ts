import { describe, expect, it } from 'vitest';
import { POLICE_STOP, PRISON_STOP, TOWN, leaveFrom, roadSD } from '../src/game/drive';
import { BEHIND, CATCH, PULL_SECONDS, STOPPED_SECONDS, chaseOffence, onPolice, policeNews, policeOut, roadWay, startChase, stationExit, stepChase, type PoliceNews } from '../src/game/police';

const DT = 1 / 60;
/** You drive east at `v` along y = 0 for `secs`, the police following; returns what happened, in order. */
function drive(c: ReturnType<typeof startChase>, car: { x: number; y: number; a: number }, v: number, secs: number) {
  const evs: string[] = [];
  for (let t = 0; t < secs; t += DT) {
    car.x += v * DT;
    const e = stepChase(c, car, v, DT);
    if (e) evs.push(e);
  }
  return evs;
}

describe('the police', () => {
  it('waits at the junction for the call, then comes after you along the way you drove', () => {
    const car = { x: 20, y: 0, a: 0 };
    const c = startChase({ x: 0, y: 0 }, car);
    expect(policeOut(c)).toBe(false);
    drive(c, car, 100, 0.5);
    expect(policeOut(c)).toBe(false);
    drive(c, car, 100, 2);
    expect(policeOut(c)).toBe(true);
    // on your tracks, behind you
    expect(Math.abs(c.y)).toBeLessThan(1e-6);
    expect(c.x).toBeLessThan(car.x);
  });

  it('catches up and tells you to pull over; stop and you get a ticket', () => {
    const car = { x: 20, y: 0, a: 0 };
    const c = startChase({ x: 0, y: 0 }, car);
    const evs = drive(c, car, 120, 20);
    expect(evs[0]).toBe('pullover');
    expect(car.x - c.x).toBeLessThanOrEqual(CATCH + 1);
    expect(car.x - c.x).toBeGreaterThanOrEqual(BEHIND - 1);
    // stop: a fine once you've been stopped a moment
    const after = drive(c, car, 0, STOPPED_SECONDS + 0.2);
    expect(after).toContain('fine');
  });

  it('counts holding the brake as stopping, even when the car starts backing up', () => {
    const car = { x: 20, y: 0, a: 0 };
    const c = startChase({ x: 0, y: 0 }, car);
    expect(drive(c, car, 120, 20)[0]).toBe('pullover');
    const evs: string[] = [];
    for (let t = 0; t < STOPPED_SECONDS + 0.3; t += DT) { const e = stepChase(c, car, 30, DT, true); if (e) evs.push(e); }
    expect(evs).toContain('fine');
  });

  it('arrests you if you keep driving', () => {
    const car = { x: 20, y: 0, a: 0 };
    const c = startChase({ x: 0, y: 0 }, car);
    const evs = drive(c, car, 120, 20);
    expect(evs[0]).toBe('pullover');
    const after = drive(c, car, 120, PULL_SECONDS + 0.5);
    expect(after).toContain('arrest');
    expect(after).not.toContain('fine');
  });

  it('arrests you for running another red after being told to stop, or a third one', () => {
    const c = startChase({ x: 0, y: 0 }, { x: 10, y: 0, a: 0 });
    expect(chaseOffence(c)).toBe(null);    // second red, still coming
    expect(chaseOffence(c)).toBe('arrest'); // third
    const d = startChase({ x: 0, y: 0 }, { x: 10, y: 0, a: 0 });
    d.phase = 'pullover';
    expect(chaseOffence(d)).toBe('arrest');
  });

  it('tells the rest of the game (the store pays fines)', () => {
    const got: PoliceNews[] = [];
    const off = onPolice((n) => got.push(n));
    policeNews({ kind: 'fine', amount: 25 });
    off();
    policeNews({ kind: 'arrest' });
    expect(got).toEqual([{ kind: 'fine', amount: 25 }]);
  });
});

describe('the Town Prison', () => {
  it('stands in town by a road, with its gate on the kerb', () => {
    const p = TOWN.prison;
    expect(p.hw).toBeGreaterThan(0);
    expect(roadSD(TOWN, p.cx, p.cy).d).toBeGreaterThan(0);
    expect(roadSD(TOWN, PRISON_STOP.curb.x, PRISON_STOP.curb.y).d).toBeLessThan(0);
    expect(PRISON_STOP.label).toMatch(/Town Prison/);
  });

  it('lets you out onto the road outside the gate', () => {
    const p = leaveFrom(PRISON_STOP);
    expect(roadSD(TOWN, p.x, p.y).d).toBeLessThan(0);
  });
});

describe('the police station', () => {
  it('is in town, near the middle, clear of the roads', () => {
    const P = TOWN.police;
    expect(P.hw).toBeGreaterThan(0);
    expect(Math.hypot(P.cx - TOWN.w / 2, P.cy - TOWN.h / 2)).toBeLessThan(900);
    expect(roadSD(TOWN, P.cx, P.cy).d).toBeGreaterThan(P.hd);
    expect(POLICE_STOP.id).toBe('police');
    // its police cars come out of the garage, across the yard, onto the road
    const out = stationExit();
    expect(out).toHaveLength(3);
    expect(roadSD(TOWN, out[0].x, out[0].y).d).toBeGreaterThan(20);
    expect(roadSD(TOWN, out[2].x, out[2].y).d).toBeLessThan(0);
  });

  it('sends a police car out of the station, along the roads to you, then onto your tail', () => {
    const car = { ...leaveFrom(PRISON_STOP) };
    const c = startChase({ x: car.x, y: car.y }, car, { out: stationExit(), plan: (a, b) => roadWay(a, b) });
    expect(c.route).not.toBeNull();
    const start = stationExit()[0];
    expect(Math.hypot(c.x - start.x, c.y - start.y)).toBeLessThan(1);
    // waits a moment for the call, then drives
    stepChase(c, car, 0, 0.5);
    expect(Math.hypot(c.x - start.x, c.y - start.y)).toBeLessThan(1);
    let evs: string[] = [], off = 0;
    for (let t = 0; t < 60 && !evs.length; t += DT) {
      const e = stepChase(c, car, 0, DT);
      if (e) evs.push(e);
      // it keeps to the roads once it's out of the yard
      if (c.route && c.route.s > c.route.yard + 10 && roadSD(TOWN, c.x, c.y).d > 12) off++;
    }
    expect(off).toBe(0);
    expect(c.route).toBeNull();
    expect(evs[0]).toBe('pullover');
    expect(Math.hypot(car.x - c.x, car.y - c.y)).toBeLessThan(CATCH + 40);
  });
});
