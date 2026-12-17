import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Look } from '../src/game/shop';
import { parseWire, type Player } from '../src/mp/protocol';
import { createMemoryHub } from '../src/mp/transport';
import { TOWN_CODE, TOWN_MAX, createTown } from '../src/mp/town';
import { GONE_MS, INVITE_MS, createRides } from '../src/mp/rides';

const LOOK: Look = { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 1, shirt: '#3B6FB6' };
const player = (id: string, name: string, joinedAt: number): Player => ({ id, name, role: 'customer', look: LOOK, joinedAt });

describe('rides between players', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    vi.useFakeTimers();
    store.clear();
    vi.stubGlobal('window', { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const tick = (ms = 300) => vi.advanceTimersByTimeAsync(ms);
  const setup = async (n = 2) => {
    const hub = createMemoryHub({ maxPlayers: TOWN_MAX });
    const names = ['Ana', 'Leo', 'Mia'];
    const towns = names.slice(0, n).map((nm, i) => createTown({ transport: () => hub.create(TOWN_CODE), me: () => player(nm.toLowerCase(), nm, i + 1), linger: 0 }));
    const offs = towns.map((t) => t.hold());
    await tick();
    const rides = towns.map((t) => createRides(t));
    return { hub, towns, rides, offs };
  };

  it('checks ride messages on the wire', () => {
    expect(parseWire({ k: 'ride', t: 'offer', to: 'leo' })).toBeTruthy();
    expect(parseWire({ k: 'ride', t: 'drop', to: 'leo', p: 'shop:Bank' })).toBeTruthy();
    expect(parseWire({ k: 'ride', t: 'fly', to: 'leo' })).toBeNull();
    expect(parseWire({ k: 'ride', t: 'offer' })).toBeNull();
    expect(parseWire({ k: 'ride', t: 'drop', to: 'leo', p: 'x'.repeat(41) })).toBeNull();
  });

  it('offer, yes, pick-up, then into a place together', async () => {
    const { hub, rides: [ana, leo] } = await setup();
    expect(ana.offer('leo')).toBe(true);
    expect(ana.get().sent).toMatchObject({ id: 'leo', kind: 'offer' });
    await tick();
    expect(leo.get().invite).toMatchObject({ id: 'ana', name: 'Ana', kind: 'offer' });
    expect(leo.accept()).toBe(true);
    expect(leo.get().ride).toMatchObject({ role: 'passenger', id: 'ana', phase: 'pickup' });
    await tick();
    expect(ana.get().sent).toBeNull();
    expect(ana.get().ride).toMatchObject({ role: 'driver', id: 'leo', name: 'Leo', phase: 'pickup' });
    ana.pickedUp();
    await tick();
    expect(leo.get().ride?.phase).toBe('riding');
    ana.drop('shop:Bank');
    expect(ana.get().ride).toBeNull();
    await tick();
    expect(leo.get().ride).toBeNull();
    expect(leo.get().drop).toMatchObject({ place: 'shop:Bank' });
    leo.tookDrop();
    expect(leo.get().drop).toBeNull();
    // only the one it's for acts on it: everyone hears it, though
    expect(hub.log.filter((e) => e.msg.k === 'ride').every((e) => typeof (e.msg as { to: string }).to === 'string')).toBe(true);
  });

  it('ask for a ride, and get out on the street where the car is', async () => {
    const { rides: [ana, leo] } = await setup();
    leo.ask('ana');
    await tick();
    expect(ana.get().invite).toMatchObject({ id: 'leo', kind: 'ask' });
    ana.accept();
    await tick();
    expect(leo.get().ride).toMatchObject({ role: 'passenger', phase: 'pickup' });
    expect(ana.get().ride).toMatchObject({ role: 'driver', phase: 'pickup' });
    ana.pickedUp();
    await tick();
    leo.track({ x: 500, y: 600, a: 1 });
    leo.gotOut();
    expect(leo.get().drop).toMatchObject({ place: '', x: 500, y: 600, a: 1 });
    await tick();
    expect(ana.get().ride).toBeNull();
    expect(ana.get().note?.text).toMatch(/Leo got out/);
  });

  it('no thanks, busy, called off, and asks that lapse', async () => {
    const { rides: [ana, leo, mia] } = await setup(3);
    ana.offer('leo');
    await tick();
    leo.decline();
    await tick();
    expect(ana.get().sent).toBeNull();
    expect(ana.get().note?.text).toMatch(/no thanks/);
    // Leo has an offer from Ana waiting: Mia's gets "busy"
    ana.offer('leo');
    await tick();
    mia.offer('leo');
    await tick();
    expect(mia.get().sent).toBeNull();
    expect(mia.get().note?.text).toMatch(/busy/);
    expect(leo.get().invite?.id).toBe('ana');
    // Ana calls it off before Leo answers
    ana.cancel();
    await tick();
    expect(leo.get().invite).toBeNull();
    // nobody answers: it lapses
    mia.ask('ana');
    await tick(INVITE_MS + 1000);
    mia.check(); ana.check();
    expect(mia.get().sent).toBeNull();
    expect(ana.get().invite).toBeNull();
  });

  it('both ask each other the right way round at once: that is a yes', async () => {
    const { rides: [ana, leo] } = await setup();
    ana.offer('leo');
    leo.ask('ana');
    await tick();
    expect(ana.get().ride).toMatchObject({ role: 'driver', id: 'leo' });
    expect(leo.get().ride).toMatchObject({ role: 'passenger', id: 'ana' });
  });

  it('the driver leaving town ends the ride: the passenger gets out where the car was', async () => {
    const { towns, offs, rides: [ana, leo] } = await setup();
    ana.offer('leo');
    await tick();
    leo.accept();
    await tick();
    ana.pickedUp();
    await tick();
    leo.track({ x: 100, y: 200, a: 0 });
    offs[0]();
    await tick();
    expect(towns[1].nameOf('ana')).toBeUndefined();
    leo.check();
    expect(leo.get().ride).not.toBeNull();
    await tick(GONE_MS + 500);
    leo.check();
    expect(leo.get().ride).toBeNull();
    expect(leo.get().drop).toMatchObject({ place: '', x: 100, y: 200 });
    expect(leo.get().note?.text).toMatch(/left town/);
  });
});
