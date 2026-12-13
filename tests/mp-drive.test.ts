import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Look } from '../src/game/shop';
import { TOWN, arrived, carCorners, startCar } from '../src/game/drive';
import { ROAM_STOP, asSolid, bumpOthers, roamStart } from '../src/components/drive/together';
import type { OtherCar } from '../src/components/drive/driveView';
import { DRIVE_DELAY_MS, DRIVE_EXTRAP_MS, DRIVE_MS, DRIVE_TIMEOUT_MS } from '../src/mp/config';
import { HONK_MOD, createDriverBook, packDrive, unpackDrive, type DriveState } from '../src/mp/drivers';
import { createLinkHub, type LinkHub, type MeshLink } from '../src/mp/nearby';
import { parseWire, wireBytes, type Player } from '../src/mp/protocol';
import { createRoomSession, type CarEvent, type DriverEvent, type RoomSession } from '../src/mp/session';
import { createMemoryHub, createMeshTransport, type Transport } from '../src/mp/transport';
import { TOWN_CODE, TOWN_MAX, TOWN_SHOWN, createTown } from '../src/mp/town';

const LOOK: Look = { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 1, shirt: '#3B6FB6' };
const player = (id: string, name: string, role: Player['role'], joinedAt: number): Player => ({ id, name, role, look: LOOK, joinedAt });
const car = (o: Partial<DriveState> = {}): DriveState => ({ x: 1000, y: 800, a: 0, v: 0, model: 'hatch', color: '#c42f20', roof: false, honk: 0, ...o });

/* ======================= packing ======================= */

describe('drive messages', () => {
  it('pack small and read back within the quantisation', () => {
    const s = car({ x: 1234.4, y: -56.6, a: 2.5, v: 97.3, model: 'sport', color: '#1E1E24', roof: true, honk: 5, tid: 't-abc' });
    const m = packDrive(s);
    expect(m.k).toBe('drv');
    expect(wireBytes(m)).toBeLessThan(80);
    const back = unpackDrive(JSON.parse(JSON.stringify(m)));
    if (!back || back === 'off') throw new Error('not read');
    expect(Math.abs(back.x - s.x)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(back.y - s.y)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(Math.atan2(Math.sin(back.a - s.a), Math.cos(back.a - s.a)))).toBeLessThanOrEqual(Math.PI / 1024 + 1e-9);
    expect(Math.abs(back.v - s.v)).toBeLessThanOrEqual(0.5);
    expect(back).toMatchObject({ model: 'sport', color: '#1e1e24', roof: true, honk: 5, tid: 't-abc' });
    // the wire check lets it through
    expect(parseWire(JSON.parse(JSON.stringify(m)))).not.toBeNull();
  });

  it('wraps headings and honk counts, and clamps silly numbers', () => {
    for (const a of [-Math.PI, -3, -0.001, 0, 1, Math.PI - 0.001, 7]) {
      const b = unpackDrive(packDrive(car({ a })));
      if (!b || b === 'off') throw new Error('not read');
      expect(Math.abs(Math.atan2(Math.sin(b.a - a), Math.cos(b.a - a)))).toBeLessThan(0.004);
      expect(b.a).toBeGreaterThanOrEqual(-Math.PI);
      expect(b.a).toBeLessThanOrEqual(Math.PI);
    }
    expect(packDrive(car({ honk: HONK_MOD + 3 })).h).toBe(3);
    expect(packDrive(car({ v: 1e9 })).p![3]).toBe(2000);
    // a bad look falls back to the Pizza Pod in red
    expect(packDrive(car({ model: 'Tank<script>', color: 'red' })).c).toBe('hatch:c42f20');
  });

  it('refuses anything malformed', () => {
    const ok = packDrive(car());
    expect(unpackDrive({ k: 'drv', off: 1 })).toBe('off');
    for (const bad of [
      null, 'drv', { ...ok, k: 'car' }, { ...ok, p: [1, 2, 3] }, { ...ok, p: [1, 2, 3, 'x'] }, { ...ok, p: [1.5, 2, 3, 4] },
      { ...ok, p: [1, 2, 1024, 4] }, { ...ok, p: [1, 2, -1, 4] }, { ...ok, p: [1e9, 2, 3, 4] }, { ...ok, p: [1, 2, 3, 99999] },
    ]) expect(unpackDrive(bad)).toBeNull();
    // odd extras are dropped, not trusted
    const odd = unpackDrive({ ...ok, c: '<b>:zzz', h: 999, t: 'x'.repeat(41) });
    expect(odd).toMatchObject({ model: 'hatch', color: '#c42f20', honk: 0 });
    expect((odd as DriveState).tid).toBeUndefined();
    expect(parseWire({ k: 'drv', p: 'nope' })).toBeNull();
    expect(parseWire({ k: 'drv', off: 1 })).not.toBeNull();
  });
});

/* ======================= the interpolation buffer ======================= */

describe('driver book', () => {
  const D = DRIVE_DELAY_MS;

  it('glides between updates a little in the past', () => {
    const b = createDriverBook();
    b.push('sam', car({ x: 0, y: 0, v: 800 }), 1000);
    b.push('sam', car({ x: 100, y: 50, v: 800 }), 1125);
    const [s] = b.sample(1062.5 + D);
    expect(s.id).toBe('sam');
    expect(s.x).toBeCloseTo(50, 5);
    expect(s.y).toBeCloseTo(25, 5);
    // before the first update: sits on it
    expect(b.sample(900 + D)[0].x).toBe(0);
  });

  it('turns the short way round across ±π', () => {
    const b = createDriverBook();
    b.push('sam', car({ a: 3.0 }), 0);
    b.push('sam', car({ a: -3.0 }), 100);
    const a = b.sample(50 + D)[0].a;
    expect(Math.abs(Math.abs(a) - Math.PI)).toBeLessThan(0.01);
  });

  it('rolls on briefly when an update is late, then holds', () => {
    const b = createDriverBook();
    b.push('sam', car({ x: 0, a: 0, v: 100 }), 0);
    b.push('sam', car({ x: 10, a: 0, v: 100 }), 100);
    expect(b.sample(300 + D)[0].x).toBeCloseTo(10 + 100 * 0.2, 5);
    const held = 10 + (100 * DRIVE_EXTRAP_MS) / 1000;
    expect(b.sample(100 + D + DRIVE_EXTRAP_MS + 500)[0].x).toBeCloseTo(held, 5);
    expect(b.sample(100 + D + DRIVE_EXTRAP_MS + 1500)[0].x).toBeCloseTo(held, 5);
  });

  it('forgets a car after a few silent seconds, or when told', () => {
    const b = createDriverBook();
    b.push('sam', car(), 0);
    b.push('kim', car({ x: 5000 }), 0);
    expect(b.sample(DRIVE_TIMEOUT_MS - 1)).toHaveLength(2);
    b.push('kim', car({ x: 5000 }), DRIVE_TIMEOUT_MS - 1);
    expect(b.sample(DRIVE_TIMEOUT_MS + 1).map((x) => x.id)).toEqual(['kim']);
    expect(b.latest('sam')).toBeNull();
    b.remove('kim');
    expect(b.sample(DRIVE_TIMEOUT_MS + 2)).toEqual([]);
  });

  it('drops late packets, jumps instead of gliding across town, and spots honks', () => {
    const b = createDriverBook();
    expect(b.push('sam', car({ x: 0 }), 0).honked).toBe(false);
    b.push('sam', car({ x: 20 }), 100);
    expect(b.push('sam', car({ x: 999 }), 50).honked).toBe(false); // out of order: ignored
    expect(b.sample(100 + D)[0].x).toBe(20);
    b.push('sam', car({ x: 3000 }), 200);                              // a new start far away
    expect(b.sample(150 + D)[0].x).toBe(3000);
    expect(b.push('sam', car({ x: 3000, honk: 1 }), 300).honked).toBe(true);
    expect(b.sample(300).find((x) => x.id === 'sam')!.horn).toBeGreaterThan(0.5);
    expect(b.sample(1400)[0].horn).toBe(0);
    expect(b.push('sam', car({ x: 3000, honk: 1 }), 400).honked).toBe(false);
  });
});

/* ======================= sessions ======================= */

describe('driving together over a room', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const tick = (ms = 300) => vi.advanceTimersByTimeAsync(ms);

  interface Driver { s: RoomSession; book: ReturnType<typeof createDriverBook>; events: DriverEvent[]; cars: CarEvent[] }
  function driver(t: Transport, p: Player): Driver {
    const d: Driver = { s: null as unknown as RoomSession, book: createDriverBook(), events: [], cars: [] };
    d.s = createRoomSession({
      code: 'BXQK', me: p, transport: t, onCar: (c) => d.cars.push(c),
      onDriver: (e) => { d.events.push(e); if (e.state) d.book.push(e.from, e.state, e.at); else d.book.remove(e.from); },
    });
    return d;
  }

  it('two players see each other drive, honk and stop', async () => {
    const hub = createMemoryHub();
    const ana = driver(hub.create('BXQK'), player('ana', 'Ana', 'chef', 1));
    const leo = driver(hub.create('BXQK'), player('leo', 'Leo', 'customer', 2));
    await tick();
    const sport = { model: 'sport', color: '#3b6fb6' };
    expect(ana.s.send(packDrive(car({ x: 100, y: 200, a: 1, v: 50, ...sport })))).toBe(true);
    expect(leo.s.send(packDrive(car({ x: 900, y: 200, model: 'bean', color: '#2f8f46', roof: true })))).toBe(true);
    // too soon for another position…
    expect(ana.s.send(packDrive(car({ x: 101, y: 200, a: 1, v: 50, ...sport })))).toBe(false);
    // …but a honk goes at once
    expect(ana.s.send(packDrive(car({ x: 101, y: 200, a: 1, v: 50, honk: 1, ...sport })))).toBe(true);
    await tick();
    const now = Date.now();
    const seenByLeo = leo.book.sample(now);
    expect(seenByLeo).toEqual([expect.objectContaining({ id: 'ana', model: 'sport', color: '#3b6fb6' })]);
    // (rolled on a little past the last update, which is a moment late)
    expect(Math.hypot(seenByLeo[0].x - 101, seenByLeo[0].y - 200)).toBeLessThan(50 * (DRIVE_EXTRAP_MS / 1000) + 1);
    expect(seenByLeo[0].horn).toBeGreaterThan(0);
    expect(ana.book.sample(now)).toEqual([expect.objectContaining({ id: 'leo', x: 900, model: 'bean', roof: true })]);
    // nobody hears their own car
    expect(ana.events.every((e) => e.from !== 'ana')).toBe(true);

    vi.advanceTimersByTime(DRIVE_MS);
    expect(ana.s.send(packDrive(car({ x: 140, y: 200, a: 1, v: 50, honk: 1 })))).toBe(true);
    // stopping goes out at once, and the car goes away
    expect(ana.s.send({ k: 'drv', off: 1 })).toBe(true);
    await tick();
    expect(leo.book.sample(Date.now())).toEqual([]);
    ana.s.leave(); leo.s.leave();
  });

  it("a chef out delivering shows on the customer's map, and leaving the room stops a driver", async () => {
    const hub = createMemoryHub();
    const ana = driver(hub.create('BXQK'), player('ana', 'Ana', 'chef', 1));
    const leo = driver(hub.create('BXQK'), player('leo', 'Leo', 'customer', 2));
    await tick();
    ana.s.send(packDrive(car({ x: 300, y: 400, tid: 't1' })));
    await tick();
    expect(leo.cars).toEqual([expect.objectContaining({ from: 'ana', tid: 't1', x: 300, y: 400 })]);
    expect(leo.book.sample(Date.now())[0]).toMatchObject({ id: 'ana', tid: 't1' });
    ana.s.leave();
    await tick();
    expect(leo.events[leo.events.length - 1]).toMatchObject({ from: 'ana', state: null });
    expect(leo.book.sample(Date.now())).toEqual([]);
    leo.s.leave();
  });

  it('keeps it small: 8 updates a second, under 100 bytes each', async () => {
    const hub = createMemoryHub();
    const ana = driver(hub.create('BXQK'), player('ana', 'Ana', 'chef', 1));
    const leo = driver(hub.create('BXQK'), player('leo', 'Leo', 'customer', 2));
    await tick();
    const start = hub.log.length;
    // the drive reports every frame for two seconds
    for (let f = 0; f < 120; f++) {
      ana.s.send(packDrive(car({ x: 100 + f * 2, y: 200, a: 0.2, v: 120, model: 'loaf', color: '#f08a24', roof: true, tid: 'ticket-12345' })));
      vi.advanceTimersByTime(1000 / 60);
    }
    await tick();
    const sent = hub.log.slice(start).filter((m) => m.msg.k === 'drv');
    expect(sent.length).toBeGreaterThanOrEqual(15);
    expect(sent.length).toBeLessThanOrEqual(17);
    for (const m of sent) expect(m.bytes).toBeLessThan(100);
    expect(leo.events.length).toBe(sent.length);
    ana.s.leave(); leo.s.leave();
  });
});

describe('driving together over the nearby mesh', () => {
  function pair(): [MeshLink, MeshLink] {
    const mk = (): MeshLink & { other?: MeshLink; dead: boolean } => {
      const l: MeshLink & { other?: MeshLink; dead: boolean } = {
        dead: false,
        send(d) { const o = l.other as typeof l | undefined; if (!l.dead && o && !o.dead) setTimeout(() => { if (!o.dead) o.onData?.(d); }, 1); },
        onData: null, onClose: null,
        close() { if (l.dead) return; l.dead = true; l.onClose?.(); (l.other as MeshLink | undefined)?.close(); },
      };
      return l;
    };
    const a = mk(), b = mk();
    a.other = b; b.other = a;
    return [a, b];
  }
  const connect = (x: LinkHub, y: LinkHub) => { const [a, b] = pair(); x.add(a); y.add(b); };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  it('carries car updates between two phones with no internet', async () => {
    const [ha, hb] = [createLinkHub(), createLinkHub()];
    connect(ha, hb);
    const opts = { tabs: false, heartbeatMs: 20, timeoutMs: 90, settleMs: 30 } as const;
    const seen: DriverEvent[] = [];
    const a = createRoomSession({ code: 'MESH', me: player('a', 'Ana', 'chef', 1), transport: createMeshTransport('MESH', { ...opts, hub: ha }) });
    const b = createRoomSession({ code: 'MESH', me: player('b', 'Bo', 'customer', 2), transport: createMeshTransport('MESH', { ...opts, hub: hb }), onDriver: (e) => seen.push(e) });
    await Promise.all([a.ready, b.ready]);
    await wait(80);
    expect(a.send(packDrive(car({ x: 640, y: 480, model: 'pod', color: '#8e4fa3' })))).toBe(true);
    await wait(30);
    expect(seen).toEqual([expect.objectContaining({ from: 'a', state: expect.objectContaining({ x: 640, y: 480, model: 'pod', color: '#8e4fa3' }) })]);
    a.leave(); b.leave();
  });
});

/* ======================= in the drive ======================= */

describe('the drive with friends', () => {
  const other = (o: Partial<OtherCar>): OtherCar => ({ id: 'kim', name: 'Kim', x: 0, y: 0, a: 0, v: 0, color: '#3b6fb6', model: 'hatch', roofSign: false, horn: 0, ...o });

  it('never arrives anywhere on a free drive', () => {
    const c = startCar(TOWN);
    expect(arrived(c, ROAM_STOP)).toBe(false);
    for (const p of [ROAM_STOP.curb, ROAM_STOP.door]) expect(Math.hypot(p.x, p.y)).toBeGreaterThan(10_000);
  });

  it('starts outside the pizzeria, or on a free kerb nearby if a friend is parked there', () => {
    expect(roamStart([])).toEqual(TOWN.start);
    const s = roamStart([TOWN.start]);
    expect(Math.hypot(s.x - TOWN.start.x, s.y - TOWN.start.y)).toBeGreaterThan(110);
    expect(Math.hypot(s.x - TOWN.start.x, s.y - TOWN.start.y)).toBeLessThan(1500);
  });

  it("bumps softly off a friend's car: pushed apart, no dent counted", () => {
    const me = startCar(TOWN);
    const f = other({ x: me.x + Math.cos(me.a) * 30, y: me.y + Math.sin(me.a) * 30, a: me.a });
    me.vx = Math.cos(me.a) * 90; me.vy = Math.sin(me.a) * 90;
    const hit = bumpOthers(me, [f]);
    expect(hit).toBeGreaterThan(30);
    expect(me.bumps).toBe(0);
    // no longer overlapping (separating axis along the heading)
    const along = (me.x - f.x) * Math.cos(me.a) + (me.y - f.y) * Math.sin(me.a);
    expect(Math.abs(along)).toBeGreaterThanOrEqual(38);
    expect(Math.hypot(me.vx, me.vy)).toBeLessThan(90);
    // far away: nothing happens
    const lone = startCar(TOWN);
    expect(bumpOthers(lone, [other({ x: lone.x + 500, y: lone.y })])).toBe(0);
    expect(asSolid([f])[0]).toMatchObject({ x: f.x, y: f.y, a: f.a });
    expect(carCorners(me)).toHaveLength(4);
  });
});

/* ======================= the public town ======================= */

describe('the public town', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.useFakeTimers();
    store.clear();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const tick = (ms = 300) => vi.advanceTimersByTimeAsync(ms);
  const look = { model: 'sport', color: '#3b6fb6', roof: false, work: 'bakery' };

  it('puts drivers in town with no code, shows who went into a shop, and keeps to 5 updates a second', async () => {
    const hub = createMemoryHub({ maxPlayers: TOWN_MAX });
    const ana = createTown({ transport: () => hub.create(TOWN_CODE), me: () => player('ana', 'Ana', 'customer', 1), linger: 0 });
    const leo = createTown({ transport: () => hub.create(TOWN_CODE), me: () => player('leo', 'Leo', 'customer', 2), linger: 0 });
    const offA = ana.hold(), offL = leo.hold();
    await tick();
    expect(ana.status()).toBe('online');
    const start = hub.log.length;
    for (let f = 0; f < 60; f++) { // one second of frames
      ana.report({ x: 100 + f, y: 200, a: 0, v: 60, look });
      await tick(1000 / 60);
    }
    const sent = hub.log.slice(start).filter((e) => e.from === 'ana');
    expect(sent.length).toBeGreaterThanOrEqual(4);
    expect(sent.length).toBeLessThanOrEqual(6);
    expect(leo.cars()).toEqual([expect.objectContaining({ id: 'ana', name: 'Ana', model: 'sport', work: 'bakery' })]);
    expect(leo.count()).toBe(1);
    // Ana goes into the bakery: parked, labelled with the place
    ana.report({ x: 500, y: 500, a: 0, v: 0, look, place: 'shop:Bakery' });
    await tick();
    expect(leo.cars()[0]).toMatchObject({ id: 'ana', place: 'shop:Bakery', x: 500, y: 500 });
    // a parked car only says it's still there now and then
    const before = hub.log.length;
    for (let f = 0; f < 60; f++) { ana.report({ x: 500, y: 500, a: 0, v: 0, look, place: 'shop:Bakery' }); await tick(1000 / 60); }
    expect(hub.log.slice(before).filter((e) => e.from === 'ana').length).toBeLessThanOrEqual(1);
    // the drive ends: Ana leaves town and her car goes
    offA();
    await tick();
    expect(leo.cars()).toEqual([]);
    offL();
    await tick();
  });

  it('only sends the name, the car look, where it is and the place', async () => {
    const hub = createMemoryHub({ maxPlayers: TOWN_MAX });
    const ana = createTown({ transport: () => hub.create(TOWN_CODE), me: () => player('ana', 'Ana', 'customer', 1), linger: 0 });
    const off = ana.hold();
    await tick();
    ana.report({ x: 1, y: 2, a: 0, v: 0, look, place: 'shop:Bakery' });
    await tick();
    const msg = hub.log.filter((e) => e.from === 'ana').map((e) => e.msg).find((m) => m.k === 'drv')!;
    expect(Object.keys(msg).sort()).toEqual(['c', 'h', 'k', 'p', 'w'].filter((k) => k in msg).sort());
    expect(msg).not.toHaveProperty('t');
    expect(wireBytes(msg)).toBeLessThan(80);
    off();
    await tick();
  });

  it('shows the nearest 12 of a busy town', async () => {
    const hub = createMemoryHub({ maxPlayers: TOWN_MAX });
    const towns = Array.from({ length: 16 }, (_, i) => createTown({ transport: () => hub.create(TOWN_CODE), me: () => player(`p${i}`, `P${i}`, 'customer', i), linger: 0 }));
    const offs = towns.map((t) => t.hold());
    await tick();
    towns.forEach((t, i) => t.report({ x: i * 100, y: 0, a: 0, v: 0, look }));
    await tick();
    const me = towns[0];
    expect(me.count()).toBe(15);
    const near = me.cars(Date.now(), { x: 0, y: 0 });
    expect(near).toHaveLength(TOWN_SHOWN);
    expect(near.map((c) => c.id)).toEqual(Array.from({ length: 12 }, (_, i) => `p${i + 1}`));
    offs.forEach((f) => f());
    await tick();
  });

  it('"Show me in town" off: not in town at all, and it remembers', async () => {
    const hub = createMemoryHub({ maxPlayers: TOWN_MAX });
    const ana = createTown({ transport: () => hub.create(TOWN_CODE), me: () => player('ana', 'Ana', 'customer', 1), linger: 0 });
    const leo = createTown({ transport: () => hub.create(TOWN_CODE), me: () => player('leo', 'Leo', 'customer', 2), linger: 0 });
    const offA = ana.hold(), offL = leo.hold();
    await tick();
    ana.report({ x: 1, y: 2, a: 0, v: 0, look });
    await tick();
    expect(leo.count()).toBe(1);
    ana.setShown(false); // (both share this fake device's storage, so this hides Leo too)
    await tick();
    expect(store.get('pp-town-show')).toBe('0');
    expect(ana.status()).toBe('hidden');
    expect(ana.cars()).toEqual([]);
    expect(leo.cars()).toEqual([]);
    ana.report({ x: 1, y: 2, a: 0, v: 0, look });
    await tick();
    expect(hub.log.filter((e) => e.from === 'ana' && e.msg.k === 'drv' && !e.msg.off).length).toBe(1);
    ana.setShown(true);
    leo.setShown(true);
    await tick();
    expect(ana.status()).toBe('online');
    offA(); offL();
    await tick();
  });
});

describe('people parked at the same shop', async () => {
  const { spreadParked } = await import('../src/components/drive/TownTogether');
  const { CAR_HL } = await import('../src/game/drive');
  const at = (id: string, place?: string) => ({ id, x: 100, y: 200, a: 0, ...(place ? { place } : {}) });
  it('lines up cars in the same bay nose to tail, the same way for everyone', () => {
    const a = spreadParked([at('b', 'shop:Bakery'), at('a', 'shop:Bakery')]);
    const b = spreadParked([at('a', 'shop:Bakery'), at('b', 'shop:Bakery')]);
    const xa = a.find((c) => c.id === 'a')!.x, xb = a.find((c) => c.id === 'b')!.x;
    expect(Math.abs(xa - xb)).toBeGreaterThanOrEqual(CAR_HL * 2);
    expect(b.find((c) => c.id === 'a')!.x).toBe(xa);
    expect((xa + xb) / 2).toBeCloseTo(100);
  });
  it('leaves people driving and people alone in a shop where they are', () => {
    const cars = [at('a'), at('b', 'shop:Bank'), at('c', 'shop:Bakery')];
    expect(spreadParked(cars)).toEqual(cars);
  });
});

describe('bumping into other players', async () => {
  const { bumpOthers } = await import('../src/components/drive/together');
  const { TOWN, SHOP_STOPS: STOPS } = await import('../src/game/drive');
  it('a friend parked in a shop does not block its bay', () => {
    const stop = STOPS.find((s) => s.bay)!;
    const bay = stop.bay!;
    const car = { x: bay.x, y: bay.y, a: bay.a, vx: 0, vy: 0, steer: 0, bumps: 0 } as never;
    const friend = { id: 'f', name: 'Kim', x: bay.x, y: bay.y, a: bay.a, v: 0, color: '#f00', roofSign: false, model: 'hatch', horn: 0, place: stop.label };
    expect(bumpOthers(car, [friend])).toBe(0);
    void TOWN;
  });
});
