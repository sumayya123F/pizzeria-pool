import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Look } from '../src/game/shop';
import { seeded } from '../src/lib/svg';
import { BOT_PATIENCE_MS, botSpec, runBots } from '../src/mp/bots';
import { BOT_MAX } from '../src/mp/config';
import type { Player, RoomState } from '../src/mp/protocol';
import { newRoomState, reduceRoom, sanitizeSpec } from '../src/mp/room';
import { createRoomSession, type RoomSession } from '../src/mp/session';
import { createMemoryHub, createMultiTransport, type Transport } from '../src/mp/transport';

const LOOK: Look = { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 1, shirt: '#3B6FB6' };
const player = (id: string, name: string, role: Player['role'], joinedAt: number): Player => ({ id, name, role, look: LOOK, joinedAt });
const ana = player('ana', 'Ana', 'chef', 1);

/** Runs the bots every second from `from` to `to`, applying `chef` (the kitchen) before each step. */
function play(s: RoomState, from: number, to: number, rnd: () => number, chef?: (s: RoomState, t: number) => RoomState): RoomState {
  for (let t = from; t <= to; t += 1000) {
    if (chef) s = chef(s, t);
    s = runBots(s, t, rnd);
  }
  return s;
}

describe('AI customers', () => {
  it('orders valid things off the menu', () => {
    const rnd = seeded(5);
    for (let i = 0; i < 60; i++) expect(sanitizeSpec(botSpec(rnd))).not.toBeNull();
  });

  it('does nothing while switched off', () => {
    const s = newRoomState('BXQK', 'ana');
    expect(runBots(s, 5000)).toBe(s);
  });

  it('walks in, orders, answers the call, rates and leaves', () => {
    const rnd = seeded(11);
    let s = reduceRoom(newRoomState('BXQK', 'ana'), { k: 'bots', on: true }, ana, 0);
    expect(s.botsOn).toBe(true);
    expect(s.feed[s.feed.length - 1].text).toMatch(/AI customers/);
    s = play(s, 0, 8000, rnd);
    expect(s.bots!.length).toBeGreaterThan(0);
    const bot = s.bots![0];
    const t = s.tickets.find((x) => x.customerId === bot.id)!;
    expect(t).toBeDefined();
    expect(t.no).toBe(21);
    expect(s.botSays!.some((l) => l.id === bot.id)).toBe(true);
    // the kitchen makes it and calls the number
    s = reduceRoom(s, { k: 'stage', tid: t.id, stage: 'baking', bakeHeat: 0.5, bakeScore: 3 }, ana, 9000);
    if (t.spec.kind === 'delivery') {
      s = reduceRoom(s, { k: 'stage', tid: t.id, stage: 'delivering', drive: { seconds: 30, bumps: 0, stars: 3 } }, ana, 9500);
    } else {
      s = reduceRoom(s, { k: 'call', tid: t.id }, ana, 9500);
      s = play(s, 10_000, 13_000, rnd);
      expect(s.tickets.find((x) => x.id === t.id)!.called).toBe('here');
    }
    s = reduceRoom(s, { k: 'serve', tid: t.id, stars: 3 }, ana, 13_500);
    s = play(s, 14_000, 20_000, rnd);
    const done = s.tickets.find((x) => x.id === t.id)!;
    expect(done.stage).toBe('rated');
    expect(done.rating).toBeGreaterThanOrEqual(4);
    expect(s.team.ratings).toBe(1);
    // switched off: the ones still waiting finish, nobody new comes, the shop empties
    s = reduceRoom(s, { k: 'bots', on: false }, ana, 20_500);
    s = play(s, 21_000, 60_000, rnd, (x, at) => {
      for (const o of x.tickets.filter((y) => y.stage === 'queued')) x = reduceRoom(x, { k: 'stage', tid: o.id, stage: 'baking' }, ana, at);
      for (const o of x.tickets.filter((y) => y.stage === 'baking' && y.spec.kind !== 'delivery' && !y.called)) x = reduceRoom(x, { k: 'call', tid: o.id }, ana, at);
      for (const o of x.tickets.filter((y) => y.stage === 'baking' && y.spec.kind === 'delivery')) x = reduceRoom(x, { k: 'stage', tid: o.id, stage: 'delivering' }, ana, at);
      for (const o of x.tickets.filter((y) => y.stage === 'delivering' || y.called === 'here')) x = reduceRoom(x, { k: 'serve', tid: o.id, stars: 2 }, ana, at);
      return x;
    });
    expect(s.bots ?? []).toEqual([]);
  });

  it('never has more than BOT_MAX in the shop, and gives up when nobody cooks', () => {
    const rnd = seeded(3);
    let s = reduceRoom(newRoomState('BXQK', 'ana'), { k: 'bots', on: true }, ana, 0);
    s = play(s, 0, 120_000, rnd);
    expect(s.bots!.length).toBe(BOT_MAX);
    expect(new Set(s.bots!.map((b) => b.name)).size).toBe(BOT_MAX);
    const before = s.bots!.map((b) => b.id);
    s = play(s, 121_000, 121_000 + BOT_PATIENCE_MS, rnd);
    expect(s.bots!.some((b) => before.includes(b.id))).toBe(false); // the first ones gave up and left
    expect(s.feed.some((f) => /cancelled/.test(f.text))).toBe(true);
  });

  it('only chefs switch them on', () => {
    const s = newRoomState('BXQK', 'ana');
    expect(reduceRoom(s, { k: 'bots', on: true }, player('leo', 'Leo', 'customer', 2), 0)).toBe(s);
  });
});

/* ======================= tabs + other devices ======================= */

describe('tabs and other devices in one room', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_000_000); });
  afterEach(() => { vi.useRealTimers(); });
  const tick = (ms = 600) => vi.advanceTimersByTimeAsync(ms);

  it('joins two tabs (online + tab link) and a phone (online only) without doubling messages', async () => {
    const net = createMemoryHub();
    const tabs = createMemoryHub();
    const sessions: { s: RoomSession; states: RoomState[] }[] = [];
    const join = (p: Player, tr: Transport) => {
      const c = { s: null as unknown as RoomSession, states: [] as RoomState[] };
      c.s = createRoomSession({ code: 'BXQK', me: p, transport: tr, onState: (st) => c.states.push(st), random: seeded(1) });
      sessions.push(c);
      return c;
    };
    const chef = join(ana, createMultiTransport([net.create('BXQK'), tabs.create('BXQK')]));
    await tick();
    const tab2 = join(player('leo', 'Leo', 'customer', 2), createMultiTransport([net.create('BXQK'), tabs.create('BXQK')]));
    const phone = join(player('mia', 'Mia', 'customer', 3), net.create('BXQK'));
    await tick();
    for (const c of [chef, tab2, phone]) expect(c.s.getRoster().map((p) => p.id).sort()).toEqual(['ana', 'leo', 'mia']);
    expect(chef.s.isHost()).toBe(true);
    tab2.s.send({ k: 'order', spec: botSpec(seeded(2)) });
    phone.s.send({ k: 'order', spec: botSpec(seeded(4)) });
    await tick();
    // each order arrived over both links for the tab, but counts once
    expect(chef.s.getState()!.tickets.map((t) => t.customerId).sort()).toEqual(['leo', 'mia']);
    expect(phone.s.getState()!.tickets).toHaveLength(2);
    expect(tab2.s.getState()!.tickets).toHaveLength(2);
  });

  it('keeps the tabs together when the online server is down', async () => {
    const tabs = createMemoryHub();
    const down = (): Transport => {
      let cb: (s: 'offline') => void = () => {};
      return { join: async () => { cb('offline'); }, send: () => {}, onMessage: () => {}, onRoster: () => {}, onStatus: (f) => { cb = f as typeof cb; }, leave: () => {} };
    };
    const links: string[][] = [];
    const a = createRoomSession({ code: 'BXQK', me: ana, transport: createMultiTransport([down(), tabs.create('BXQK')], (l) => links.push(l)) });
    await tick();
    const b = createRoomSession({ code: 'BXQK', me: player('leo', 'Leo', 'customer', 2), transport: createMultiTransport([down(), tabs.create('BXQK')]) });
    await tick();
    expect(a.status()).toBe('online');
    expect(links[links.length - 1]).toEqual(['offline', 'online']);
    b.send({ k: 'order', spec: botSpec(seeded(9)) });
    await tick();
    expect(a.getState()!.tickets).toHaveLength(1);
  });

  it('the host plays the AI customers in a live room', async () => {
    const net = createMemoryHub();
    const chef = createRoomSession({ code: 'BXQK', me: ana, transport: net.create('BXQK'), random: seeded(7) });
    await tick();
    const phone = createRoomSession({ code: 'BXQK', me: player('mia', 'Mia', 'customer', 3), transport: net.create('BXQK') });
    await tick();
    chef.send({ k: 'bots', on: true });
    await tick(8000);
    const seen = phone.getState()!;
    expect(seen.bots!.length).toBeGreaterThan(0);
    expect(seen.tickets.some((t) => t.customerId.startsWith('bot-'))).toBe(true);
    expect(seen.botSays!.length).toBeGreaterThan(0);
  });
});
