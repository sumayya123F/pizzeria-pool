import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Look } from '../src/game/shop';
import { parseWire, wireBytes, type Player } from '../src/mp/protocol';
import { createMemoryHub } from '../src/mp/transport';
import { CHAT_GAP_MS, CHAT_MAX, TOWN_CODE, TOWN_MAX, createTown } from '../src/mp/town';

const LOOK: Look = { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 1, shirt: '#3B6FB6' };
const last = <T,>(a: readonly T[]): T => a[a.length - 1];
const player = (id: string, name: string, joinedAt: number): Player => ({ id, name, role: 'customer', look: LOOK, joinedAt });

describe('walking about together, and the town chat', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.useFakeTimers();
    store.clear();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const tick = (ms = 300) => vi.advanceTimersByTimeAsync(ms);
  const two = async () => {
    const hub = createMemoryHub({ maxPlayers: TOWN_MAX });
    const ana = createTown({ transport: () => hub.create(TOWN_CODE), me: () => player('ana', 'Ana', 1), linger: 0 });
    const leo = createTown({ transport: () => hub.create(TOWN_CODE), me: () => player('leo', 'Leo', 2), linger: 0 });
    const offs = [ana.hold(), leo.hold()];
    await tick();
    return { hub, ana, leo, off: async () => { offs.forEach((f) => f()); await tick(); } };
  };

  it('shows people walking in the same place (and only there), in their own look', async () => {
    const { hub, ana, leo, off } = await two();
    ana.walk('house:h1:0', { x: 1.25, z: -2.5, yaw: 1, moving: true, look: { ...LOOK, shirt: '#C8321F' } });
    await tick();
    const [w] = leo.walkers('house:h1:0');
    expect(w).toMatchObject({ id: 'ana', name: 'Ana', moving: true, look: { shirt: '#c8321f' } });
    expect(w.x).toBeCloseTo(1.25, 1);
    expect(w.z).toBeCloseTo(-2.5, 1);
    expect(w.yaw).toBeCloseTo(1, 1);
    expect(leo.walkers('market')).toEqual([]);
    expect(leo.walkers('house:h1:1')).toEqual([]);
    // a walk message is small
    const msg = hub.log.filter((e) => e.from === 'ana').map((e) => e.msg).find((m) => m.k === 'wlk')!;
    expect(wireBytes(msg)).toBeLessThan(90);
    // upstairs: a different place
    ana.walk('house:h1:1', { x: 0, z: 0, yaw: 0, moving: false, look: LOOK });
    await tick();
    expect(leo.walkers('house:h1:0')).toEqual([]);
    expect(leo.walkers('house:h1:1')).toHaveLength(1);
    // gone out: off the floor
    ana.walkOff();
    await tick();
    expect(leo.walkers('house:h1:1')).toEqual([]);
    await off();
  });

  it('sends walking at most a few times a second, and standing still now and then', async () => {
    const { hub, ana, off } = await two();
    const start = hub.log.length;
    for (let f = 0; f < 60; f++) { ana.walk('market', { x: f * 0.05, z: 0, yaw: 0, moving: true, look: LOOK }); await tick(1000 / 60); }
    const moving = hub.log.slice(start).filter((e) => e.from === 'ana' && e.msg.k === 'wlk').length;
    expect(moving).toBeGreaterThanOrEqual(5);
    expect(moving).toBeLessThanOrEqual(8);
    const still = hub.log.length;
    for (let f = 0; f < 60; f++) { ana.walk('market', { x: 3, z: 0, yaw: 0, moving: false, look: LOOK }); await tick(1000 / 60); }
    expect(hub.log.slice(still).filter((e) => e.from === 'ana' && e.msg.k === 'wlk').length).toBeLessThanOrEqual(2);
    await off();
  });

  it('forgets someone who stopped saying where they are', async () => {
    const { ana, leo, off } = await two();
    ana.walk('market', { x: 0, z: 0, yaw: 0, moving: false, look: LOOK });
    await tick();
    expect(leo.walkers('market')).toHaveLength(1);
    expect(leo.walkers('market', Date.now() + 10_000)).toEqual([]);
    await off();
  });

  it('counts everyone who can hear the chat, out driving or not', async () => {
    const { ana, leo, off } = await two();
    // nobody is driving, so no cars, but they can still chat (with no internet, that's a friend linked up nearby)
    expect(ana.count()).toBe(0);
    expect(ana.people()).toBe(1);
    expect(leo.people()).toBe(1);
    await off();
  });

  it('chats with everyone in town: kind words only, not too fast, not too long', async () => {
    const { ana, leo, off } = await two();
    const heard: string[] = [];
    leo.onChat((l) => heard.push(`${l.name}: ${l.text}`));
    expect(ana.say('  Hi Leo!  ')).toBe(true);
    await tick();
    expect(heard).toEqual(['Ana: Hi Leo!']);
    expect(last(ana.chat())).toMatchObject({ me: true, text: 'Hi Leo!' });
    expect(last(leo.chat())).toMatchObject({ me: false, from: 'ana', name: 'Ana' });
    // straight away again: too fast
    expect(ana.say('again')).toBe(false);
    await tick(CHAT_GAP_MS);
    expect(ana.say('x'.repeat(500))).toBe(true);
    await tick();
    expect(last(leo.chat()).text.length).toBeLessThanOrEqual(CHAT_MAX);
    expect(ana.say('   ')).toBe(false);
    await off();
  });

  it('turns away chat and walk messages that are not the right shape', () => {
    expect(parseWire({ k: 'tsay', text: 'hello' })).toBeTruthy();
    expect(parseWire({ k: 'tsay', text: '' })).toBeNull();
    expect(parseWire({ k: 'tsay', text: 'x'.repeat(201) })).toBeNull();
    expect(parseWire({ k: 'tsay', text: 5 })).toBeNull();
    expect(parseWire({ k: 'wlk', s: 'market', p: [1, 2, 3, 0] })).toBeTruthy();
    expect(parseWire({ k: 'wlk', off: 1 })).toBeTruthy();
    expect(parseWire({ k: 'wlk', s: 'market', p: [1, 2] })).toBeNull();
    expect(parseWire({ k: 'wlk', s: 'market', p: [1, 2, NaN, 0] })).toBeNull();
    expect(parseWire({ k: 'wlk', s: 'x'.repeat(41), p: [1, 2, 3, 0] })).toBeNull();
  });
});
