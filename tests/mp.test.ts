import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Look } from '../src/game/shop';
import { buildPieces, makePortion } from '../src/lib/scatter';
import { defaultPizza } from '../src/lib/storage';
import { seeded } from '../src/lib/svg';
import type { PlacedPiece, Pizza } from '../src/lib/types';
import { CALL_WAIT_MS, CODE_ALPHABET, MAX_OPEN_TICKETS, MAX_PLAYERS, MSG_BUDGET, MSG_MAX } from '../src/mp/config';
import { applyPizzaOps, compactOps, diffPizza, packPizza, sanitizeOps, unpackPizza, type PizzaOp } from '../src/mp/pizzaOps';
import type { OrderSpec, Player, RoomState, RosterPlayer, StateMsg, TransportStatus } from '../src/mp/protocol';
import {
  dropPlayers, electHost, gradeRoomTicket, makeRoomCode, newRoomState, normalizeRoomCode, reduceRoom, sanitizeName, uniqueNames,
} from '../src/mp/room';
import { buildStateMessages, createRoomSession, type RoomSession } from '../src/mp/session';
import { createLocalTransport, createMemoryHub, createSupabaseTransport, type ChannelLike, type MemoryHub, type RealtimeLike, type Transport } from '../src/mp/transport';

const LOOK: Look = { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 1, shirt: '#3B6FB6' };
const player = (id: string, name: string, role: Player['role'], joinedAt: number): Player => ({ id, name, role, look: LOOK, joinedAt });
const strip = (p: Pizza) => ({ ...p, pieces: p.pieces.map(({ delay: _d, ...rest }) => rest) });
const last = <T,>(xs: readonly T[]): T | undefined => xs[xs.length - 1];
const ids = (p: Pizza) => p.pieces.map((x) => x.id).sort();

const SPEC: OrderSpec = {
  size: 'L', crust: 'thin', sauce: 'tomato', cheese: 'regular', toppings: { mushrooms: 1, 'black-olives': 1 },
  drinks: { cola: 1 }, sides: {}, slices: 8, kind: 'counter',
};

let pieceSeq = 0;
/** A portion like the builder makes, with unique ids. */
function portion(ing: string, existing: PlacedPiece[], seed: number): PlacedPiece[] {
  pieceSeq++;
  return makePortion(ing, null, existing, seeded(seed)).map((p, i) => ({ ...p, id: `pc${pieceSeq}x${i}`, portionId: `po${pieceSeq}` }));
}

/* ======================= pizza ops ======================= */

describe('pizzaOps', () => {
  const base = (): Pizza => ({ ...defaultPizza(), pieces: buildPieces(['pepperoni', 'ham', 'basil'], seeded(3)) });

  it('diff → apply reproduces the edited pizza', () => {
    const prev = base();
    const pieces = prev.pieces.filter((p) => p.portionId !== prev.pieces[0].portionId); // remove a portion
    pieces[0] = { ...pieces[0], x: 0.111, y: -0.222 }; // move a piece
    const next: Pizza = {
      ...prev, size: 'L', crust: 'stuffed', sauce: 'pesto', cheese: 'extra', name: 'Big One', nameEdited: true, quantity: 2,
      drinks: { cola: 2 }, sides: { wedges: 1 }, pieces: [...pieces, ...portion('mushrooms', pieces, 5)],
    };
    const ops = diffPizza(prev, next);
    expect(ops.map((o) => o.t)).toEqual(expect.arrayContaining(['set', 'rm', 'add', 'mv', 'drink', 'side']));
    const out = applyPizzaOps(prev, ops);
    expect(strip(out)).toEqual(strip(next));
    // applying the same ops again changes nothing
    expect(strip(applyPizzaOps(out, ops))).toEqual(strip(out));
    // no change → no ops, same object back
    expect(diffPizza(next, next)).toEqual([]);
    expect(applyPizzaOps(next, [])).toBe(next);
  });

  it('merges concurrent edits from two chefs in either order', () => {
    const start = base();
    const ham = start.pieces.find((p) => p.ingredientId === 'ham')!.portionId;
    // chef A adds mushrooms and moves a pepperoni; chef B adds olives and removes the ham, both from `start`
    const aPieces = start.pieces.map((p, i) => (i === 0 ? { ...p, x: 0.5, y: 0.5 } : p));
    const a: Pizza = { ...start, pieces: [...aPieces, ...portion('mushrooms', start.pieces, 7)], drinks: { water: 1 } };
    const bPieces = start.pieces.filter((p) => p.portionId !== ham);
    const b: Pizza = { ...start, pieces: [...bPieces, ...portion('black-olives', bPieces, 8)], size: 'S' };
    const opsA = diffPizza(start, a);
    const opsB = diffPizza(start, b);
    const ab = applyPizzaOps(applyPizzaOps(start, opsA), opsB);
    const ba = applyPizzaOps(applyPizzaOps(start, opsB), opsA);
    for (const m of [ab, ba]) {
      const ings = new Set(m.pieces.map((p) => p.ingredientId));
      expect(ings.has('mushrooms')).toBe(true);
      expect(ings.has('black-olives')).toBe(true);
      expect(ings.has('ham')).toBe(false);
      expect(m.pieces.find((p) => p.id === start.pieces[0].id)).toMatchObject({ x: 0.5, y: 0.5 });
      expect(m.size).toBe('S');
      expect(m.drinks).toEqual({ water: 1 });
    }
    expect(ids(ab)).toEqual(ids(ba));
  });

  it('is idempotent-safe: re-adding and re-removing are no-ops', () => {
    const p = base();
    const extra = portion('corn', p.pieces, 9);
    const add: PizzaOp = { t: 'add', po: extra[0].portionId, ing: 'corn', p: extra.map((x) => [x.id, x.x, x.y, x.rotation, x.scale]) };
    const once = applyPizzaOps(p, [add]);
    expect(applyPizzaOps(once, [add])).toBe(once);
    const rm: PizzaOp = { t: 'rm', po: ['nope'] };
    expect(applyPizzaOps(once, [rm])).toBe(once);
    expect(applyPizzaOps(once, [{ t: 'mv', id: 'missing', x: 0, y: 0 }])).toBe(once);
    expect(applyPizzaOps(once, [{ t: 'clear' }]).pieces).toEqual([]);
  });

  it('packs pizzas compactly and losslessly', () => {
    const p: Pizza = { ...base(), drinks: { cola: 1 }, sides: { 'dip-bbq': 2 }, name: 'Mine', nameEdited: true };
    const back = unpackPizza(JSON.parse(JSON.stringify(packPizza(p))));
    expect(strip(back)).toEqual(strip(p));
    expect(JSON.stringify(packPizza(p)).length).toBeLessThan(JSON.stringify(p).length / 2);
  });

  it('sanitizes untrusted ops and compacts drags', () => {
    const ops = sanitizeOps([
      { t: 'set', k: 'size', v: 'XXL' }, { t: 'set', k: 'size', v: 'L' }, { t: 'add', po: 'p1', ing: 'plutonium', p: [['a', 0, 0, 0, 1]] },
      { t: 'mv', id: 'a', x: 99, y: 0 }, { t: 'drink', id: 'cola', n: 999 }, { t: 'side', id: 'wedges', n: 1 }, null, 'x', { t: 'hack' },
    ]);
    expect(ops).toEqual([{ t: 'set', k: 'size', v: 'L' }, { t: 'mv', id: 'a', x: 1.2, y: 0 }, { t: 'side', id: 'wedges', n: 1 }]);
    const drag: PizzaOp[] = [1, 2, 3].map((i) => ({ t: 'mv', id: 'a', x: i / 10, y: 0 }));
    expect(compactOps(drag)).toEqual([{ t: 'mv', id: 'a', x: 0.3, y: 0 }]);
  });
});

/* ======================= room rules ======================= */

describe('room helpers', () => {
  it('makes 4-letter codes from an unambiguous alphabet', () => {
    expect(CODE_ALPHABET).not.toMatch(/[AEIOUL01]/);
    const rnd = seeded(42);
    for (let i = 0; i < 500; i++) {
      const c = makeRoomCode(rnd);
      expect(c).toMatch(new RegExp(`^[${CODE_ALPHABET}]{4}$`));
      expect(normalizeRoomCode(c.toLowerCase())).toBe(c);
    }
    expect(normalizeRoomCode(' bx-qk ')).toBe('BXQK');
    expect(normalizeRoomCode('ABCD')).toBeNull();
    expect(normalizeRoomCode('BXQ')).toBeNull();
  });

  it('elects the oldest chef, else the oldest player', () => {
    const c1 = player('c1', 'Leo', 'customer', 1);
    const k2 = player('k2', 'Ana', 'chef', 5);
    const k3 = player('k3', 'Ben', 'chef', 5);
    expect(electHost([c1])?.id).toBe('c1');
    expect(electHost([c1, k3, k2])?.id).toBe('k2'); // tie on joinedAt → id
    expect(electHost([])).toBeNull();
  });

  it('suffixes duplicate names and cleans them', () => {
    const names = uniqueNames([player('a', 'Sam', 'chef', 1), player('b', 'sam', 'customer', 2), player('c', 'Sam', 'chef', 3)]);
    expect([...names.values()]).toEqual(['Sam', 'sam #2', 'Sam #3']);
    expect(sanitizeName('  Bob\u0000\n  the   builder!!! with a very long name ')).toBe('Bob the builder!');
    expect(sanitizeName('   ')).toBe('Player');
  });

  it('rejects requests that break the rules', () => {
    const leo = player('leo', 'Leo', 'customer', 1);
    const mia = player('mia', 'Mia', 'customer', 2);
    const ana = player('ana', 'Ana', 'chef', 3);
    let s = reduceRoom(newRoomState('BXQK', 'ana'), { k: 'order', spec: SPEC }, leo, 1000);
    const tid = s.tickets[0].id;
    const same = (msg: Parameters<typeof reduceRoom>[1], from: Player) => expect(reduceRoom(s, msg, from, 2000)).toBe(s);
    const add: PizzaOp[] = [{ t: 'add', po: 'p1', ing: 'mushrooms', p: [['x1', 0, 0, 0, 1]] }];
    same({ k: 'edit', tid, ops: add, n: 1 }, leo); // customers can't edit pizzas
    same({ k: 'claim', tid }, leo);
    same({ k: 'stage', tid, stage: 'baking' }, mia);
    same({ k: 'serve', tid, stars: 3 }, leo);
    same({ k: 'order', spec: SPEC }, ana); // chefs don't order
    same({ k: 'order', spec: { ...SPEC, size: 'XXL' as 'L' } }, leo);
    same({ k: 'cancel', tid }, mia); // not her ticket
    same({ k: 'rate', tid, rating: 5, tip: 1 }, leo); // not served yet
    same({ k: 'serve', tid, stars: 3 }, ana); // not baked yet
    same({ k: 'stage', tid, stage: 'delivering' }, ana); // counter order, no driving
    // edits apply for chefs and auto-claim
    s = reduceRoom(s, { k: 'edit', tid, ops: add, n: 1 }, ana, 2000);
    expect(s.tickets[0]).toMatchObject({ stage: 'cooking', chefs: ['ana'], pv: 1 });
    expect(last(s.feed)?.text).toBe("Ana added mushrooms to Leo's pizza");
    // busy at the oven: another chef can't move it meanwhile
    const ben = player('ben', 'Ben', 'chef', 4);
    s = reduceRoom(s, { k: 'stage', tid, stage: 'baking', busy: true }, ana, 3000);
    same({ k: 'stage', tid, stage: 'slicing' }, ben);
    same({ k: 'stage', tid, stage: 'cooking' }, ana); // no going back
    s = dropPlayers(s, ['ana']);
    expect(s.tickets[0].busyBy).toBeUndefined();
    expect(s.tickets[0].chefs).toEqual([]);
  });

  it('caps open tickets per customer and per room', () => {
    let s = newRoomState('BXQK', 'ana');
    const leo = player('leo', 'Leo', 'customer', 1);
    for (let i = 0; i < 5; i++) s = reduceRoom(s, { k: 'order', spec: SPEC }, leo, i);
    expect(s.tickets).toHaveLength(3);
    for (let c = 0; c < 10; c++) for (let i = 0; i < 3; i++) s = reduceRoom(s, { k: 'order', spec: SPEC }, player('c' + c, 'C' + c, 'customer', 9), 10);
    expect(s.tickets).toHaveLength(MAX_OPEN_TICKETS);
    expect(new Set(s.tickets.map((t) => t.id)).size).toBe(MAX_OPEN_TICKETS);
    expect(s.feed.length).toBeLessThanOrEqual(20);
  });

  it('numbers orders and calls them before handing them over', () => {
    const leo = player('leo', 'Leo', 'customer', 1);
    const mia = player('mia', 'Mia', 'customer', 2);
    const ana = player('ana', 'Ana', 'chef', 3);
    let s = newRoomState('BXQK', 'ana');
    s = reduceRoom(s, { k: 'order', spec: SPEC }, leo, 1000);
    s = reduceRoom(s, { k: 'order', spec: { ...SPEC, kind: 'delivery', houseId: 'h1' } }, mia, 1001);
    const [a, b] = s.tickets;
    expect([a.no, b.no, s.nextNo]).toEqual([21, 22, 23]);
    expect(s.feed[0].text).toMatch(/\(No\. 21\)$/);
    const same = (msg: Parameters<typeof reduceRoom>[1], from: Player, at = 2000) => expect(reduceRoom(s, msg, from, at)).toBe(s);
    same({ k: 'call', tid: a.id }, ana); // not baked yet
    s = reduceRoom(s, { k: 'stage', tid: a.id, stage: 'baking', bakeHeat: 0.5 }, ana, 1500);
    same({ k: 'call', tid: a.id }, leo); // customers don't call numbers
    same({ k: 'here', tid: a.id }, leo); // nobody called it yet
    same({ k: 'serve', tid: a.id, stars: 3 }, ana); // call it first
    s = reduceRoom(s, { k: 'call', tid: a.id }, ana, 2000);
    expect(s.tickets[0]).toMatchObject({ called: 'coming', calledAt: 2000 });
    expect(s.nowServing).toBe(21);
    same({ k: 'call', tid: a.id }, ana, 2500); // just called
    same({ k: 'here', tid: a.id }, mia); // not her number
    same({ k: 'serve', tid: a.id, stars: 3 }, ana, 9000); // Leo hasn't come up yet
    // nobody answers for a while: the chef can hand it over anyway
    expect(reduceRoom(s, { k: 'serve', tid: a.id, stars: 3 }, ana, 2000 + CALL_WAIT_MS).tickets[0].stage).toBe('served');
    s = reduceRoom(s, { k: 'here', tid: a.id }, leo, 3000);
    expect(s.tickets[0].called).toBe('here');
    expect(last(s.feed)!.text).toBe('Leo came up for number 21');
    s = reduceRoom(s, { k: 'serve', tid: a.id, stars: 3 }, ana, 3100);
    expect(s.tickets[0].stage).toBe('served');
    expect(last(s.feed)!.text).toBe('Ana gave order 21 to Leo ★★★');
    // deliveries ring the doorbell instead: no call
    s = reduceRoom(s, { k: 'stage', tid: b.id, stage: 'delivering', drive: { seconds: 40, bumps: 0, stars: 3 } }, ana, 4000);
    same({ k: 'call', tid: b.id }, ana, 5000);
    s = reduceRoom(s, { k: 'serve', tid: b.id, stars: 3 }, ana, 5000);
    expect(last(s.feed)!.text).toBe("Ana delivered Mia's pizza ★★★");
  });

  it('wraps order numbers after 99', () => {
    let s: RoomState = { ...newRoomState('BXQK', 'ana'), nextNo: 99 };
    s = reduceRoom(s, { k: 'order', spec: SPEC }, player('a', 'A', 'customer', 1), 1);
    s = reduceRoom(s, { k: 'order', spec: SPEC }, player('b', 'B', 'customer', 1), 2);
    expect(s.tickets.map((t) => t.no)).toEqual([99, 1]);
  });

  it('keeps only the last 8 rated tickets', () => {
    let s = newRoomState('BXQK', 'ana');
    const ana = player('ana', 'Ana', 'chef', 0);
    for (let i = 0; i < 12; i++) {
      const c = player('c' + i, 'C' + i, 'customer', 1);
      s = reduceRoom(s, { k: 'order', spec: SPEC }, c, i * 10);
      const tid = last(s.tickets)!.id;
      s = reduceRoom(s, { k: 'stage', tid, stage: 'baking' }, ana, i * 10 + 1);
      s = reduceRoom(s, { k: 'call', tid }, ana, i * 10 + 1);
      s = reduceRoom(s, { k: 'here', tid }, c, i * 10 + 2);
      s = reduceRoom(s, { k: 'serve', tid, stars: 2 }, ana, i * 10 + 2);
      s = reduceRoom(s, { k: 'rate', tid, rating: 4, tip: 1.5 }, c, i * 10 + 3);
    }
    expect(s.tickets).toHaveLength(8);
    expect(s.team).toEqual({ served: 12, stars: 24, ratings: 12, ratingSum: 48, tips: 18 });
  });
});

/* ======================= sessions over the memory hub ======================= */

interface Client { s: RoomSession; states: RoomState[]; roster: RosterPlayer[]; status: TransportStatus[] }
function join(hub: MemoryHub | (() => Transport), p: Player, code = 'BXQK'): Client {
  const c: Client = { s: null as unknown as RoomSession, states: [], roster: [], status: [] };
  const transport = typeof hub === 'function' ? hub() : hub.create(code);
  c.s = createRoomSession({
    code, me: p, transport, onState: (st) => c.states.push(st), onRoster: (r) => { c.roster = r; }, onStatus: (st) => c.status.push(st),
  });
  return c;
}
const tick = (ms = 600) => vi.advanceTimersByTimeAsync(ms);
const ticketOf = (c: Client, tid: string) => c.s.getState()!.tickets.find((t) => t.id === tid)!;
/** A chef edits the ticket's pizza like the UI would: change its current view, send the diff. */
function chefEdit(c: Client, tid: string, change: (p: Pizza) => Pizza) {
  const before = ticketOf(c, tid).pizza;
  return c.s.send({ k: 'edit', tid, ops: diffPizza(before, change(before)) });
}

describe('room sessions (memory hub)', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(1_000_000); });
  afterEach(() => { vi.useRealTimers(); });

  it('runs a whole order: order → two chefs → bake → slice → serve → rate', async () => {
    const hub = createMemoryHub();
    const ana = join(hub, player('ana', 'Ana', 'chef', 1));
    await tick();
    const ben = join(hub, player('ben', 'Ben', 'chef', 2));
    const leo = join(hub, player('leo', 'Leo', 'customer', 3));
    await tick();
    expect(ana.s.isHost()).toBe(true);
    expect(ben.s.hostId()).toBe('ana');
    expect(leo.roster.map((r) => r.shown)).toEqual(['Ana', 'Ben', 'Leo']);

    expect(leo.s.send({ k: 'order', spec: SPEC })).toBe(true);
    await tick();
    const tid = ana.s.getState()!.tickets[0].id;
    expect(ticketOf(leo, tid).stage).toBe('queued');

    ana.s.send({ k: 'claim', tid });
    ben.s.send({ k: 'claim', tid });
    await tick();
    expect(ticketOf(leo, tid)).toMatchObject({ stage: 'cooking', chefs: ['ana', 'ben'] });

    // both chefs add toppings at the same time, from the same starting pizza
    chefEdit(ana, tid, (p) => ({ ...p, size: 'L', crust: 'thin', pieces: [...p.pieces, ...portion('mushrooms', p.pieces, 11)] }));
    chefEdit(ben, tid, (p) => ({ ...p, drinks: { cola: 1 }, pieces: [...p.pieces, ...portion('black-olives', p.pieces, 12)] }));
    // Ben sees his own olives at once (optimistic), before the host answers
    expect(ticketOf(ben, tid).pizza.pieces.some((p) => p.ingredientId === 'black-olives')).toBe(true);
    await tick();
    for (const c of [ana, ben, leo]) {
      const pz = ticketOf(c, tid).pizza;
      expect(new Set(pz.pieces.map((p) => p.ingredientId))).toEqual(new Set(['mushrooms', 'black-olives']));
      expect(pz).toMatchObject({ size: 'L', crust: 'thin', drinks: { cola: 1 } });
    }
    expect(ids(ticketOf(leo, tid).pizza)).toEqual(ids(ticketOf(ana, tid).pizza));
    const feed = leo.s.getState()!.feed.map((f) => f.text);
    expect(feed).toContain("Ana added mushrooms to Leo's pizza");
    expect(feed).toContain("Ben added black olives to Leo's pizza");

    // Ben bakes (holding the oven) and slices; Ana can't move it meanwhile
    ben.s.send({ k: 'stage', tid, stage: 'baking', busy: true, bakeHeat: 0.5, bakeScore: 3 });
    await tick();
    ana.s.send({ k: 'stage', tid, stage: 'slicing' });
    await tick();
    expect(ticketOf(leo, tid)).toMatchObject({ stage: 'baking', busyBy: 'ben', bakeScore: 3 });
    ben.s.send({ k: 'stage', tid, stage: 'slicing', busy: false, slices: { count: 8, evenness: 0.9 } });
    await tick();
    const grade = gradeRoomTicket(ticketOf(ben, tid));
    expect(grade.stars).toBe(3);
    // Ben calls Leo's number, Leo comes up, Ben gives him his order
    expect(ticketOf(leo, tid).no).toBe(21);
    ben.s.send({ k: 'serve', tid, stars: grade.stars });
    await tick();
    expect(ticketOf(leo, tid).stage).toBe('slicing'); // not called yet
    ben.s.send({ k: 'call', tid });
    await tick();
    expect(ticketOf(leo, tid)).toMatchObject({ called: 'coming' });
    expect(leo.s.getState()!.nowServing).toBe(21);
    expect(last(leo.s.getState()!.feed)!.text).toBe('Ben called number 21!');
    leo.s.send({ k: 'here', tid });
    await tick();
    expect(ticketOf(ana, tid).called).toBe('here');
    ben.s.send({ k: 'serve', tid, stars: grade.stars });
    await tick();
    expect(leo.s.getState()!.feed.map((f) => f.text)).toContain('Ben gave order 21 to Leo ★★★');
    expect(ticketOf(leo, tid)).toMatchObject({ stage: 'served', stars: 3, slices: { count: 8, evenness: 0.9 } });

    // only Leo can rate his pizza
    expect(ben.s.send({ k: 'rate', tid, rating: 1, tip: 0 })).toBe(true);
    await tick();
    expect(ticketOf(leo, tid).stage).toBe('served');
    leo.s.send({ k: 'rate', tid, rating: 5, tip: 2 });
    await tick();
    for (const c of [ana, ben, leo]) {
      expect(c.s.getState()!.team).toEqual({ served: 1, stars: 3, ratings: 1, ratingSum: 5, tips: 2 });
      expect(ticketOf(c, tid)).toMatchObject({ stage: 'rated', rating: 5, tip: 2 });
    }
    expect(last(leo.s.getState()!.feed)!.text).toBe('Leo rated it 5/5 and tipped $2.00');
  });

  it('refuses a customer editing a pizza', async () => {
    const hub = createMemoryHub();
    const ana = join(hub, player('ana', 'Ana', 'chef', 1));
    const leo = join(hub, player('leo', 'Leo', 'customer', 2));
    await tick();
    leo.s.send({ k: 'order', spec: SPEC });
    await tick();
    const tid = ana.s.getState()!.tickets[0].id;
    const add: PizzaOp[] = [{ t: 'add', po: 'evil', ing: 'pineapple', p: [['e1', 0, 0, 0, 1]] }];
    expect(leo.s.send({ k: 'edit', tid, ops: add })).toBe(false);
    // even if a hacked client sends it straight over the wire, the host ignores it
    const sneaky = hub.create('BXQK');
    const joined = sneaky.join(player('leo2', 'Leo', 'customer', 3));
    await tick();
    await joined;
    const v = ana.s.getState()!.v;
    sneaky.send({ k: 'edit', tid, ops: add, n: 1 });
    sneaky.send({ k: 'serve', tid, stars: 3 });
    await tick();
    expect(ana.s.getState()!.v).toBe(v);
    expect(ticketOf(leo, tid).pizza.pieces).toEqual([]);
    expect(ticketOf(leo, tid).stage).toBe('queued');
  });

  it('migrates the host without losing tickets', async () => {
    const hub = createMemoryHub();
    const ana = join(hub, player('ana', 'Ana', 'chef', 1));
    const ben = join(hub, player('ben', 'Ben', 'chef', 2));
    const leo = join(hub, player('leo', 'Leo', 'customer', 3));
    await tick();
    leo.s.send({ k: 'order', spec: SPEC });
    leo.s.send({ k: 'order', spec: { ...SPEC, kind: 'delivery', size: 'S' } });
    await tick();
    const [t1, t2] = ana.s.getState()!.tickets.map((t) => t.id);
    ana.s.send({ k: 'claim', tid: t1 });
    chefEdit(ana, t1, (p) => ({ ...p, pieces: [...p.pieces, ...portion('pepperoni', p.pieces, 21)] }));
    ben.s.send({ k: 'claim', tid: t1 });
    await tick();
    const vBefore = ben.s.getState()!.v;

    // Ana's tab crashes: Ben (next oldest chef) takes over from the state he had
    hub.drop('ana');
    await tick();
    expect(ben.s.isHost()).toBe(true);
    expect(leo.s.hostId()).toBe('ben');
    const st = ben.s.getState()!;
    expect(st.hostId).toBe('ben');
    expect(st.v).toBeGreaterThan(vBefore);
    expect(st.tickets.map((t) => t.id)).toEqual([t1, t2]);
    expect(ticketOf(ben, t1).chefs).toEqual(['ben']); // Ana released
    expect(ticketOf(leo, t1).pizza.pieces.length).toBeGreaterThan(0);
    expect(st.nextNo).toBe(23); // order numbers carry on

    // the room keeps working under the new host
    chefEdit(ben, t1, (p) => ({ ...p, pieces: [...p.pieces, ...portion('ham', p.pieces, 22)] }));
    leo.s.send({ k: 'cancel', tid: t2 });
    await tick();
    expect(ticketOf(leo, t1).pizza.pieces.map((p) => p.ingredientId)).toContain('ham');
    expect(leo.s.getState()!.tickets.map((t) => t.id)).toEqual([t1]);
  });

  it('hands the state over when the first chef joins a room of customers', async () => {
    const hub = createMemoryHub();
    const leo = join(hub, player('leo', 'Leo', 'customer', 1));
    const mia = join(hub, player('mia', 'Mia', 'customer', 2));
    await tick();
    expect(leo.s.isHost()).toBe(true);
    leo.s.send({ k: 'order', spec: SPEC });
    mia.s.send({ k: 'order', spec: SPEC });
    await tick();
    expect(mia.s.getState()!.tickets).toHaveLength(2);

    const ana = join(hub, player('ana', 'Ana', 'chef', 3));
    await tick(2500);
    expect(ana.s.isHost()).toBe(true);
    expect(leo.s.isHost()).toBe(false);
    for (const c of [ana, leo, mia]) {
      expect(c.s.getState()!.tickets).toHaveLength(2);
      expect(c.s.getState()!.hostId).toBe('ana');
    }
    const tid = ana.s.getState()!.tickets[0].id;
    ana.s.send({ k: 'claim', tid });
    await tick();
    expect(ticketOf(mia, tid).chefs).toEqual(['ana']);
  });

  it('a late joiner gets the full state, and messages stay small and paced with 10 big pizzas', async () => {
    const hub = createMemoryHub();
    const chef = join(hub, player('ana', 'Ana', 'chef', 1));
    await tick();
    const customers = Array.from({ length: 4 }, (_, i) => join(hub, player('c' + i, 'Cust' + i, 'customer', 10 + i)));
    await tick();
    for (let i = 0; i < 10; i++) customers[i % 4].s.send({ k: 'order', spec: SPEC });
    await tick();
    const tickets = chef.s.getState()!.tickets;
    expect(tickets).toHaveLength(10);
    let seed = 100;
    for (const t of tickets) {
      chefEdit(chef, t.id, (p) => {
        let pieces = p.pieces;
        for (const ing of ['pepperoni', 'mushrooms', 'black-olives', 'corn', 'parmesan', 'oregano', 'ham', 'chili-flakes']) pieces = [...pieces, ...portion(ing, pieces, seed++)];
        return { ...p, pieces };
      });
    }
    await tick(3000);
    const sizes = chef.s.getState()!.tickets.map((t) => t.pizza.pieces.length);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(100);

    const from = hub.log.length;
    const late = join(hub, player('zed', 'Zed', 'customer', 50));
    await tick(3000);
    expect(late.s.getState()!.tickets.map((t) => t.pizza.pieces.length)).toEqual(sizes);

    const hostMsgs = hub.log.slice(from).filter((m) => m.from === 'ana');
    expect(hostMsgs.length).toBeGreaterThan(1); // split into chunks
    for (const m of hub.log) expect(m.bytes).toBeLessThan(MSG_MAX);
    // pacing: never more than burst + 8 host messages in any one second
    const times = hub.log.filter((m) => m.from === 'ana').map((m) => m.at);
    for (const t of times) expect(times.filter((x) => x >= t && x < t + 1000).length).toBeLessThanOrEqual(11);

    // a small edit afterwards resends only that pizza
    const before = hub.log.length;
    chefEdit(chef, tickets[0].id, (p) => ({ ...p, size: 'S' }));
    await tick();
    const delta = hub.log.slice(before).filter((m) => m.from === 'ana').map((m) => m.msg as StateMsg);
    expect(delta).toHaveLength(1);
    expect(delta[0].pz?.map((u) => u.tid)).toEqual([tickets[0].id]);
  });

  it('buildStateMessages splits big rooms into chunks under the budget', () => {
    let s = newRoomState('BXQK', 'ana');
    const ana = player('ana', 'Ana', 'chef', 0);
    for (let i = 0; i < 20; i++) s = reduceRoom(s, { k: 'order', spec: SPEC }, player('c' + i, 'C' + i, 'customer', 1), i);
    let seed = 500;
    for (const t of s.tickets) {
      let pieces: PlacedPiece[] = [];
      for (let k = 0; k < 14; k++) pieces = [...pieces, ...portion(['corn', 'parmesan', 'oregano', 'mushrooms'][k % 4], pieces, seed++)];
      s = reduceRoom(s, { k: 'edit', tid: t.id, ops: diffPizza(t.pizza, { ...t.pizza, pieces }) }, ana, 100);
    }
    const msgs = buildStateMessages(s, () => true, true);
    expect(msgs.length).toBeGreaterThan(2);
    for (const m of msgs) expect(JSON.stringify(m).length).toBeLessThan(MSG_BUDGET + 4000);
    expect(last(msgs)!.meta?.tickets).toHaveLength(20);
    expect(msgs.flatMap((m) => m.pz ?? [])).toHaveLength(20);
  });

  it('relays delivery cars and emotes peer to peer, throttled', async () => {
    const hub = createMemoryHub();
    const cars: unknown[] = [];
    const emotes: string[] = [];
    const ana = join(hub, player('ana', 'Ana', 'chef', 1));
    const leo = createRoomSession({ code: 'BXQK', me: player('leo', 'Leo', 'customer', 2), transport: hub.create('BXQK'), onCar: (c) => cars.push(c), onEmote: (e) => emotes.push(e.text) });
    await tick();
    expect(ana.s.send({ k: 'car', tid: 't1', x: 1.234, y: 2, a: 0.5 })).toBe(true);
    expect(ana.s.send({ k: 'car', tid: 't1', x: 1.3, y: 2, a: 0.5 })).toBe(false); // too soon
    expect(ana.s.send({ k: 'emote', e: 'Pizza!' })).toBe(true);
    expect(ana.s.send({ k: 'emote', e: 'Boo' })).toBe(false);
    await tick();
    expect(cars).toEqual([expect.objectContaining({ from: 'ana', tid: 't1', x: 1.23, y: 2, a: 0.5 })]);
    expect(emotes).toEqual(['Pizza!']);
    leo.leave();
  });

  it('reports full when a 13th player joins', async () => {
    const hub = createMemoryHub();
    const all = Array.from({ length: MAX_PLAYERS + 1 }, (_, i) => join(hub, player('p' + i, 'P' + i, 'customer', i)));
    await tick();
    expect(all[MAX_PLAYERS].status).toContain('full');
    expect(all[0].roster).toHaveLength(MAX_PLAYERS);
  });
});

/* ======================= Supabase transport with a fake Realtime ======================= */

class FakeRealtime {
  readonly chans = new Set<FakeChannel>();
  client(): RealtimeLike {
    return {
      channel: (topic, opts) => new FakeChannel(this, topic, opts.config.presence.key, opts.config.broadcast.self),
      removeChannel: async (ch) => { (ch as FakeChannel).close(); return 'ok'; },
    };
  }
  peers(topic: string) { return [...this.chans].filter((c) => c.topic === topic); }
}
class FakeChannel implements ChannelLike {
  meta: Record<string, unknown> | null = null;
  private bc = new Map<string, ((m: { payload?: unknown }) => void)[]>();
  private sync: (() => void)[] = [];
  constructor(private srv: FakeRealtime, readonly topic: string, readonly key: string, readonly self: boolean) {}
  on(type: 'broadcast' | 'presence', filter: { event: string }, cb: (m: { payload?: unknown }) => void): ChannelLike {
    if (type === 'presence') this.sync.push(() => cb({}));
    else this.bc.set(filter.event, [...(this.bc.get(filter.event) ?? []), cb]);
    return this;
  }
  subscribe(cb: (status: string) => void): ChannelLike {
    setTimeout(() => { this.srv.chans.add(this); cb('SUBSCRIBED'); }, 10);
    return this;
  }
  track(payload: Record<string, unknown>) {
    this.meta = payload;
    this.presenceChanged();
    return Promise.resolve('ok');
  }
  presenceState() {
    const out: Record<string, unknown[]> = {};
    for (const c of this.srv.peers(this.topic)) if (c.meta) out[c.key] = [{ ...c.meta, presence_ref: 'x' }];
    return out;
  }
  send(args: { type: 'broadcast'; event: string; payload: unknown }) {
    const json = JSON.stringify(args.payload);
    for (const c of this.srv.peers(this.topic)) {
      if (c === this && !this.self) continue;
      setTimeout(() => c.bc.get(args.event)?.forEach((cb) => cb({ payload: JSON.parse(json) })), 5);
    }
    return Promise.resolve('ok');
  }
  close() { this.srv.chans.delete(this); this.presenceChanged(); }
  private presenceChanged() { for (const c of this.srv.peers(this.topic)) setTimeout(() => c.sync.forEach((f) => f()), 5); }
}

describe('Supabase transport (fake Realtime)', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(5_000_000); });
  afterEach(() => { vi.useRealTimers(); });

  it('plays a room over Broadcast + Presence on pp-room-<code>', async () => {
    const srv = new FakeRealtime();
    const make = () => createSupabaseTransport('BXQK', { client: async () => srv.client() });
    const ana = join(make, player('ana', 'Ana', 'chef', 1));
    const leo = join(make, player('leo', 'Leo', 'customer', 2));
    await tick(2000);
    expect([...srv.chans].map((c) => c.topic)).toEqual(['pp-room-BXQK', 'pp-room-BXQK']);
    expect(srv.peers('pp-room-BXQK').every((c) => c.self === false)).toBe(true);
    expect(leo.status).toEqual(['connecting', 'online']);
    expect(leo.s.hostId()).toBe('ana');
    leo.s.send({ k: 'order', spec: SPEC });
    await tick(1000);
    expect(ana.s.getState()!.tickets).toHaveLength(1);
    expect(leo.s.getState()!.tickets).toHaveLength(1);
    ana.s.leave();
    await tick(1000);
    expect(leo.s.isHost()).toBe(true); // only a customer left: it hosts
    expect(leo.s.getState()!.tickets).toHaveLength(1);
  });

  it('reports offline and retries when the client cannot load', async () => {
    let tries = 0;
    const srv = new FakeRealtime();
    const t = createSupabaseTransport('BXQK', {
      reconnectMs: 1000,
      client: async () => { tries++; if (tries < 2) throw new Error('no network'); return srv.client(); },
    });
    const seen: TransportStatus[] = [];
    t.onStatus((s) => seen.push(s));
    void t.join(player('a', 'A', 'chef', 1));
    await tick(3000);
    expect(seen).toEqual(['connecting', 'offline', 'connecting', 'online']);
    t.leave();
  });

  describe('coming back to the page', () => {
    const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
    const show = (state: DocumentVisibilityState) => { page.visibilityState = state; page.dispatchEvent(new Event('visibilitychange')); };
    beforeEach(() => { (globalThis as { document?: unknown }).document = page; page.visibilityState = 'visible'; });
    afterEach(() => { delete (globalThis as { document?: unknown }).document; });

    it('joins again at once when the socket closed while the game was in the background', async () => {
      const srv = new FakeRealtime();
      let up = true;
      let made = 0;
      const t = createSupabaseTransport('TOWN', {
        client: async () => { const c = srv.client(); return { ...c, isConnected: () => up, connect: () => { up = true; }, channel: (a, b) => { made++; return c.channel(a, b); } }; },
      });
      const seen: TransportStatus[] = [];
      t.onStatus((s) => seen.push(s));
      void t.join(player('haru', 'Haru', 'customer', 1));
      await tick(2000);
      expect(seen).toEqual(['connecting', 'online']);
      show('hidden');
      up = false; // the phone closed the socket; realtime-js hasn't noticed yet
      await tick(60_000);
      show('visible'); // the game opens the socket again as it rejoins
      await tick(2000);
      expect(made).toBe(2);
      expect(seen).toEqual(['connecting', 'online', 'connecting', 'online']);
      expect(srv.peers('pp-room-TOWN')).toHaveLength(1);
      t.leave();
    });

    it('opens a new socket when the old one looks open but its heartbeat goes unanswered', async () => {
      const srv = new FakeRealtime();
      let made = 0;
      let beats = 0;
      let pending: string | null = null;
      let deaf = false;
      const t = createSupabaseTransport('TOWN', {
        probeMs: 3000,
        client: async () => {
          const c = srv.client();
          return {
            ...c,
            isConnected: () => true,
            get pendingHeartbeatRef() { return pending; },
            sendHeartbeat: () => {
              beats++;
              if (pending) { pending = null; deaf = false; return; } // realtime-js: timeout, new socket
              pending = String(beats);
              if (!deaf) setTimeout(() => { pending = null; }, 100); // answered
            },
            channel: (a, b) => { made++; return c.channel(a, b); },
          };
        },
      });
      void t.join(player('haru', 'Haru', 'customer', 1));
      await tick(2000);
      show('hidden'); await tick(30_000); show('visible'); // the socket answers: nothing changes
      await tick(5000);
      expect([beats, made]).toEqual([1, 1]);
      deaf = true;
      show('hidden'); await tick(30_000); show('visible');
      await tick(2000);
      expect([beats, made]).toEqual([2, 1]);
      await tick(3000);
      expect([beats, made]).toEqual([3, 2]); // a second heartbeat gave the socket up, and the room is joined again
      expect(srv.peers('pp-room-TOWN')).toHaveLength(1);
      t.leave();
    });

    it('rejoins when Presence does not answer after a long time away, and not after a quick look', async () => {
      const srv = new FakeRealtime();
      let deaf = false;
      let made = 0;
      const t = createSupabaseTransport('TOWN', {
        probeMs: 3000,
        client: async () => {
          const c = srv.client();
          return {
            ...c,
            isConnected: () => true,
            channel: (a, b) => {
              made++;
              const ch = c.channel(a, b) as FakeChannel;
              const track = ch.track.bind(ch);
              ch.track = (p) => (deaf ? new Promise(() => {}) : track(p));
              return ch;
            },
          };
        },
      });
      void t.join(player('haru', 'Haru', 'customer', 1));
      await tick(2000);
      show('hidden'); await tick(1000); show('visible'); // a quick look away: no check
      await tick(5000);
      expect(made).toBe(1);
      show('hidden'); await tick(30_000); show('visible'); // the room answers: stays put
      await tick(5000);
      expect(made).toBe(1);
      deaf = true;
      show('hidden'); await tick(30_000); show('visible'); // silent socket: rejoin after probeMs
      deaf = false;
      await tick(2000);
      expect(made).toBe(1);
      await tick(3000);
      expect(made).toBe(2);
      expect(srv.peers('pp-room-TOWN')).toHaveLength(1);
      t.leave();
      show('hidden'); await tick(30_000); show('visible'); // gone: no more listening
      await tick(5000);
      expect(made).toBe(2);
    });
  });
});

/* ======================= BroadcastChannel transport (real timers) ======================= */

describe('local transport (BroadcastChannel)', () => {
  it.runIf(typeof BroadcastChannel !== 'undefined')('links two tabs with heartbeat presence', async () => {
    const code = 'T' + Math.random().toString(36).slice(2, 8);
    const opts = { heartbeatMs: 50, timeoutMs: 200, settleMs: 60 };
    const a = createLocalTransport(code, opts);
    const b = createLocalTransport(code, opts);
    const got: string[] = [];
    let rosterA: Player[] = [];
    a.onRoster((r) => { rosterA = r; });
    b.onMessage((m, from) => got.push(`${from}:${m.k}`));
    await Promise.all([a.join(player('a', 'A', 'chef', 1)), b.join(player('b', 'B', 'customer', 2))]);
    await new Promise((r) => setTimeout(r, 120));
    expect(rosterA.map((p) => p.id).sort()).toEqual(['a', 'b']);
    a.send({ k: 'sync' });
    await new Promise((r) => setTimeout(r, 60));
    expect(got).toEqual(['a:sync']);
    b.leave();
    await new Promise((r) => setTimeout(r, 60));
    expect(rosterA.map((p) => p.id)).toEqual(['a']);
    a.leave();
  });
});

describe('players talking to each other', () => {
  it('cleans chat lines', async () => {
    const { cleanSay } = await import('../src/mp/session');
    expect(cleanSay('  hey!\n You’re my   neighbor! ')).toBe('hey! You’re my neighbor!');
    expect(cleanSay('x'.repeat(500))).toHaveLength(120);
    expect(cleanSay('oh shit')).toBe('oh s***');
    expect(cleanSay(42)).toBe('');
  });
  it('delivers what a player says to everyone in the room', async () => {
    const { createMemoryHub } = await import('../src/mp/transport');
    const { createRoomSession } = await import('../src/mp/session');
    const hub = createMemoryHub();
    const heard: string[] = [];
    const look = { skin: '#fff', hair: '#000', hairStyle: 0 as const, shirt: '#f00' };
    const a = createRoomSession({ code: 'BXQK', me: { id: 'a', name: 'Sam', role: 'chef', look, joinedAt: 1 }, transport: hub.create('BXQK'), onSay: (e) => heard.push(`a:${e.from}:${e.text}`) });
    const b = createRoomSession({ code: 'BXQK', me: { id: 'b', name: 'Bo', role: 'customer', look, joinedAt: 2 }, transport: hub.create('BXQK'), onSay: (e) => heard.push(`b:${e.from}:${e.text}`) });
    await Promise.all([a.ready, b.ready]);
    await new Promise((r) => setTimeout(r, 50));
    expect(b.send({ k: 'say', text: 'Hey! You’re my neighbor!' })).toBe(true);
    expect(b.send({ k: 'say', text: 'too fast' })).toBe(false);
    await new Promise((r) => setTimeout(r, 50));
    expect(heard).toContain('b:b:Hey! You’re my neighbor!');
    expect(heard).toContain('a:b:Hey! You’re my neighbor!');
    a.leave(); b.leave();
  });
});
