import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Look } from '../src/game/shop';
import { parseWire, type Player, type UseMsg } from '../src/mp/protocol';
import { createMemoryHub } from '../src/mp/transport';
import { TOWN_CODE, TOWN_MAX, createTown } from '../src/mp/town';

const LOOK: Look = { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 1, shirt: '#3B6FB6' };
const player = (id: string, name: string, joinedAt: number): Player => ({ id, name, role: 'customer', look: LOOK, joinedAt });

describe('asking to use a friend’s things', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.useFakeTimers();
    store.clear();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const tick = (ms = 300) => vi.advanceTimersByTimeAsync(ms);

  it('checks the messages on the wire', () => {
    expect(parseWire({ k: 'use', t: 'ask', to: 'leo', s: 'drawer' })).toBeTruthy();
    expect(parseWire({ k: 'use', t: 'mine', to: 'leo', s: 'sleep' })).toBeTruthy();
    expect(parseWire({ k: 'use', t: 'steal', to: 'leo', s: 'drawer' })).toBeNull();
    expect(parseWire({ k: 'use', t: 'ask', s: 'drawer' })).toBeNull();
    expect(parseWire({ k: 'use', t: 'ask', to: 'leo' })).toBeNull();
    expect(parseWire({ k: 'use', t: 'ask', to: 'leo', s: 'x'.repeat(21) })).toBeNull();
  });

  it('only the player it’s for hears it, and knows who sent it', async () => {
    const hub = createMemoryHub({ maxPlayers: TOWN_MAX });
    const towns = ['Ana', 'Leo', 'Mia'].map((nm, i) => createTown({ transport: () => hub.create(TOWN_CODE), me: () => player(nm.toLowerCase(), nm, i + 1), linger: 0 }));
    towns.forEach((t) => t.hold());
    await tick();
    const heard: [string, string, UseMsg][] = [];
    towns.forEach((t, i) => t.onUse((from, m) => heard.push([['ana', 'leo', 'mia'][i], from, m])));
    expect(towns[1].useSend('ana', 'ask', 'drawer')).toBe(true);
    await tick();
    expect(heard).toEqual([['ana', 'leo', { k: 'use', t: 'ask', to: 'ana', s: 'drawer' }]]);
    expect(towns[0].useSend('leo', 'yes', 'drawer')).toBe(true);
    await tick();
    expect(heard[1].slice(0, 2)).toEqual(['leo', 'ana']);
    expect(heard[1][2].t).toBe('yes');
    // not to yourself
    expect(towns[0].useSend('ana', 'ask', 'drawer')).toBe(false);
  });
});
