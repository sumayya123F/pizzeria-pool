// The room's rules: a pure host reducer plus helpers (room codes, host election, unique names, validation).
// Only the elected host runs reduceRoom; everyone else just shows the state it broadcasts.
import { DRINK_BY, MAX_PER_DRINK } from '../data/drinks';
import { MAX_PER_SIDE, SIDE_BY } from '../data/sides';
import { CHEESE_BY, CRUST_BY, ING_BY, SAUCE_BY, SIZE_BY, type CheeseId, type CrustId, type SauceId, type SizeId } from '../data/ingredients';
import { gradeOrder, nextOrderNo, type Grade, type Look, type OrderKind, type Ticket } from '../game/shop';
import { defaultPizza } from '../lib/storage';
import type { Pizza } from '../lib/types';
import {
  CALL_WAIT_MS, CODE_ALPHABET, CODE_LENGTH, FIRST_ORDER_NO, FEED_MAX, KEEP_RATED, KEEP_SERVED, MAX_CHEFS_PER_TICKET, MAX_OPEN_PER_CUSTOMER,
  MAX_OPEN_TICKETS, MAX_PIECES, NAME_MAX, SERVED_TTL_MS,
} from './config';
import { applyPizzaOps, cleanCounts, cleanInt, cleanLine, isWireId, sanitizeOps, type PizzaOp } from './pizzaOps';
import { STAGES, type OrderSpec, type Player, type RequestMsg, type RoomState, type RoomTicket, type Stage, type StageResults } from './protocol';

/* ---------- codes ---------- */

/** A random room code, e.g. "BXQK". `rnd` returns [0, 1). */
export function makeRoomCode(rnd: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < CODE_LENGTH; i++) s += CODE_ALPHABET[Math.floor(rnd() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  return s;
}

/** Tidies what a player typed ("bx qk" → "BXQK"); null if it can't be a room code. */
export function normalizeRoomCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[^A-Z]/g, '');
  if (s.length !== CODE_LENGTH) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}

/* ---------- players ---------- */

/** Oldest first (joinedAt, then id) so every client agrees on one order. */
export function joinOrder<P extends Pick<Player, 'id' | 'joinedAt'>>(list: readonly P[]): P[] {
  return [...list].sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** The host: the oldest chef; with no chef, the oldest player. Null for an empty room. */
export function electHost<P extends Pick<Player, 'id' | 'joinedAt' | 'role'>>(roster: readonly P[]): P | null {
  const chefs = roster.filter((p) => p.role === 'chef');
  return joinOrder(chefs.length ? chefs : roster)[0] ?? null;
}

/** Display names, unique in the room: the second "Sam" to join becomes "Sam #2". Map id → name. */
export function uniqueNames(roster: readonly Player[]): Map<string, string> {
  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const p of joinOrder(roster)) {
    const base = sanitizeName(p.name);
    const key = base.toLowerCase();
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    out.set(p.id, n === 1 ? base : `${base} #${n}`);
  }
  return out;
}

/** A clean player name: no control characters, at most NAME_MAX characters, never empty. */
export function sanitizeName(s: unknown): string {
  return (typeof s === 'string' ? cleanLine(s, NAME_MAX) : '') || 'Player';
}

const COLOR_RE = /^#[0-9a-f]{3,8}$/i;
const DEFAULT_LOOK: Look = { skin: '#E8B48F', hair: '#2B2118', hairStyle: 0, shirt: '#C42F20' };

/** A safe Look (bad colours fall back to defaults). */
export function sanitizeLook(x: unknown): Look {
  const l = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const col = (v: unknown, d: string) => (typeof v === 'string' && COLOR_RE.test(v) ? v : d);
  const hs = cleanInt(l.hairStyle, 0, 3);
  return { skin: col(l.skin, DEFAULT_LOOK.skin), hair: col(l.hair, DEFAULT_LOOK.hair), hairStyle: (hs ?? 0) as Look['hairStyle'], shirt: col(l.shirt, DEFAULT_LOOK.shirt) };
}

/** A Player from untrusted data (presence), or null. */
export function sanitizePlayer(x: unknown): Player | null {
  if (!x || typeof x !== 'object') return null;
  const p = x as Record<string, unknown>;
  if (typeof p.id !== 'string' || !/^[\w.:-]{1,64}$/.test(p.id)) return null;
  if (p.role !== 'chef' && p.role !== 'customer') return null;
  const joinedAt = typeof p.joinedAt === 'number' && Number.isFinite(p.joinedAt) ? p.joinedAt : 0;
  return { id: p.id, name: sanitizeName(p.name), role: p.role, look: sanitizeLook(p.look), joinedAt };
}

/** A valid order spec from untrusted data, or null. */
export function sanitizeSpec(x: unknown): OrderSpec | null {
  if (!x || typeof x !== 'object') return null;
  const s = x as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  if (!SIZE_BY[str(s.size)] || !CRUST_BY[str(s.crust)] || !SAUCE_BY[str(s.sauce)] || !CHEESE_BY[str(s.cheese)]) return null;
  if (s.slices !== 4 && s.slices !== 6 && s.slices !== 8) return null;
  if (s.kind !== 'counter' && s.kind !== 'pickup' && s.kind !== 'delivery') return null;
  const cap = (r: Record<string, number>, n: number) => Object.fromEntries(Object.entries(r).slice(0, n));
  const spec: OrderSpec = {
    size: s.size as SizeId, crust: s.crust as CrustId, sauce: s.sauce as SauceId, cheese: s.cheese as CheeseId,
    toppings: cap(cleanCounts(s.toppings, ING_BY, 3), 10),
    drinks: cap(cleanCounts(s.drinks, DRINK_BY, MAX_PER_DRINK), 6),
    sides: cap(cleanCounts(s.sides, SIDE_BY, MAX_PER_SIDE), 6),
    slices: s.slices, kind: s.kind as OrderKind,
  };
  if (isWireId(s.houseId)) spec.houseId = s.houseId;
  return spec;
}

/* ---------- state ---------- */

/** An empty room. */
export function newRoomState(code: string, hostId: string): RoomState {
  return { code, hostId, v: 0, tickets: [], feed: [], team: { served: 0, stars: 0, ratings: 0, ratingSum: 0, tips: 0 }, acks: {} };
}

/** Still being worked on (not served or rated). */
export const isOpen = (t: Pick<RoomTicket, 'stage'>) => t.stage !== 'served' && t.stage !== 'rated';

/** The order as a shop Ticket, so gradeOrder / ticketLines from game/shop work on room tickets. */
export function specToTicket(t: RoomTicket): Ticket {
  const s = t.spec;
  return {
    id: t.id, no: t.no, name: t.customerName, kind: s.kind, size: s.size, crust: s.crust, sauce: s.sauce, cheese: s.cheese,
    toppings: s.toppings, drinks: s.drinks, sides: s.sides, firstVisit: false, patience: 0, look: t.look, vague: [], pays: 'card', slices: s.slices,
  };
}

/** Ready to be handed over (counter, pickup) or for the doorbell (delivery). */
export function isReady(t: Pick<RoomTicket, 'stage' | 'spec'>): boolean {
  return t.spec.kind === 'delivery' ? t.stage === 'delivering' : t.stage === 'baking' || t.stage === 'slicing';
}

/** Counter and pickup orders with a number get it called before they're handed over. */
export const needsCall = (t: Pick<RoomTicket, 'spec' | 'no'>) => t.spec.kind !== 'delivery' && t.no !== undefined;

/** A chef may hand the order over: it's ready and, if it needs a call, the customer came up or didn't answer in time. */
export function canHandOver(t: RoomTicket, now: number): boolean {
  if (!isOpen(t) || !isReady(t)) return false;
  if (!needsCall(t)) return true;
  return t.called === 'here' || (t.called === 'coming' && now - (t.calledAt ?? 0) >= CALL_WAIT_MS);
}

/** How well the ticket's pizza matches the order (stars 0–3), as the serving chef should compute it. */
export function gradeRoomTicket(t: RoomTicket): Grade {
  return gradeOrder(t.pizza, specToTicket(t));
}

/* ---------- feed ---------- */

const lc = (s: string) => s.toLowerCase().replace(/\bbbq\b/, 'BBQ');
const listJoin = (xs: string[]) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
const poss = (name: string) => `${name}'s`;

function pushFeed(s: RoomState, text: string, now: number): RoomState {
  const last = s.feed[s.feed.length - 1];
  if (last && last.text === text && now - last.at < 10_000) return s;
  return { ...s, feed: [...s.feed, { at: now, text: cleanLine(text, 90) }].slice(-FEED_MAX) };
}

/** One short line describing an edit, or null for edits not worth a line (moves, renames). */
function editLine(actor: string, owner: string, prev: Pizza, ops: readonly PizzaOp[]): string | null {
  const pz = `${poss(owner)} pizza`;
  const adds = [...new Set(ops.flatMap((o) => (o.t === 'add' ? [lc(ING_BY[o.ing].name)] : [])))];
  if (adds.length) return `${actor} added ${listJoin(adds.slice(0, 3))}${adds.length > 3 ? ' and more' : ''} to ${pz}`;
  if (ops.some((o) => o.t === 'clear')) return `${actor} cleared ${pz}`;
  const gone = new Set(ops.flatMap((o) => (o.t === 'rm' ? o.po : [])));
  if (gone.size) {
    const ings = [...new Set(prev.pieces.filter((p) => gone.has(p.portionId)).map((p) => lc(ING_BY[p.ingredientId]?.name ?? 'topping')))];
    if (ings.length) return `${actor} took the ${listJoin(ings.slice(0, 3))} off ${pz}`;
  }
  for (const o of ops) {
    if (o.t === 'set' && o.k === 'size') return `${actor} made ${pz} ${lc(SIZE_BY[o.v].name)}`;
    if (o.t === 'set' && o.k === 'crust') return `${actor} switched ${pz} to ${lc(CRUST_BY[o.v].label)}${o.v === 'stuffed' ? '' : ' crust'}`;
    if (o.t === 'set' && o.k === 'sauce') return o.v === 'none' ? `${actor} took the sauce off ${pz}` : `${actor} put ${lc(SAUCE_BY[o.v].label)} sauce on ${pz}`;
    if (o.t === 'set' && o.k === 'cheese') return `${actor} set ${pz} to ${o.v === 'none' ? 'no' : lc(CHEESE_BY[o.v].label)} cheese`;
    if (o.t === 'drink') return o.n > (prev.drinks[o.id] ?? 0) ? `${actor} added ${lc(DRINK_BY[o.id].name)} for ${owner}` : `${actor} took ${lc(DRINK_BY[o.id].name)} off ${poss(owner)} order`;
    if (o.t === 'side') return o.n > (prev.sides?.[o.id] ?? 0) ? `${actor} added ${lc(SIDE_BY[o.id].name)} for ${owner}` : `${actor} took ${lc(SIDE_BY[o.id].name)} off ${poss(owner)} order`;
  }
  return null;
}

/* ---------- reducer ---------- */

const num = (v: unknown, lo: number, hi: number, dp = 3): number | undefined => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  const f = 10 ** dp;
  return Math.round(Math.min(hi, Math.max(lo, v)) * f) / f;
};

function cleanResults(m: StageResults): StageResults {
  const out: StageResults = {};
  const heat = num(m.bakeHeat, 0, 1);
  if (heat !== undefined) out.bakeHeat = heat;
  const score = num(m.bakeScore, 0, 3);
  if (score !== undefined) out.bakeScore = score;
  if (m.slices && typeof m.slices === 'object') {
    const count = num(m.slices.count, 1, 16, 0);
    const evenness = num(m.slices.evenness, 0, 1);
    if (count !== undefined && evenness !== undefined) out.slices = { count, evenness };
  }
  if (m.drive && typeof m.drive === 'object') {
    const seconds = num(m.drive.seconds, 0, 3600, 1);
    const bumps = num(m.drive.bumps, 0, 999, 0);
    const stars = num(m.drive.stars, 0, 3, 0);
    if (seconds !== undefined && bumps !== undefined && stars !== undefined) out.drive = { seconds, bumps, stars };
  }
  return out;
}

const stageIdx = (s: Stage) => STAGES.indexOf(s);
const WORK_STAGES: readonly Stage[] = ['cooking', 'baking', 'slicing', 'delivering'];

function setTicket(s: RoomState, t: RoomTicket): RoomState {
  return { ...s, tickets: s.tickets.map((x) => (x.id === t.id ? t : x)) };
}
const withChef = (t: RoomTicket, id: string) => (t.chefs.includes(id) || t.chefs.length >= MAX_CHEFS_PER_TICKET ? t.chefs : [...t.chefs, id]);

/** Drops old finished tickets: keeps the newest KEEP_RATED finished ones and KEEP_SERVED recent unrated ones. */
function prune(s: RoomState, now: number): RoomState {
  const at = (t: RoomTicket) => t.servedAt ?? t.createdAt;
  const finished = s.tickets.filter((t) => t.stage === 'rated' || (t.stage === 'served' && now - at(t) > SERVED_TTL_MS)).sort((a, b) => at(b) - at(a));
  const waiting = s.tickets.filter((t) => t.stage === 'served' && now - at(t) <= SERVED_TTL_MS).sort((a, b) => at(b) - at(a));
  const drop = new Set([...finished.slice(KEEP_RATED), ...waiting.slice(KEEP_SERVED)].map((t) => t.id));
  let acks = s.acks;
  const keys = Object.keys(acks);
  if (keys.length > 64) acks = Object.fromEntries(keys.slice(-64).map((k) => [k, s.acks[k]]));
  if (!drop.size && acks === s.acks) return s;
  return { ...s, acks, tickets: s.tickets.filter((t) => !drop.has(t.id)) };
}

/**
 * The host's reducer: applies one request from `from` (whose name should already be the room-unique display
 * name) at time `now`. Invalid requests return `state` itself (same object); any change bumps `v`.
 * Rules: only customers order, and only a ticket's customer cancels (while queued/cooking) or rates it (once
 * served); only chefs claim, edit, move stages and serve. Caps: MAX_OPEN_PER_CUSTOMER open tickets per
 * customer, MAX_OPEN_TICKETS in the room.
 */
export function reduceRoom(state: RoomState, msg: RequestMsg, from: Player, now: number): RoomState {
  const next = step(state, msg, from, now);
  if (next === state) return state;
  return prune({ ...next, v: state.v + 1 }, now);
}

function step(s: RoomState, msg: RequestMsg, from: Player, now: number): RoomState {
  const chef = from.role === 'chef';
  if (msg.k === 'order') {
    if (from.role !== 'customer') return s;
    const spec = sanitizeSpec(msg.spec);
    if (!spec) return s;
    const open = s.tickets.filter(isOpen);
    if (open.length >= MAX_OPEN_TICKETS || open.filter((t) => t.customerId === from.id).length >= MAX_OPEN_PER_CUSTOMER) return s;
    let id = 't' + (s.v + 1).toString(36);
    while (s.tickets.some((t) => t.id === id)) id += 'x';
    const name = sanitizeName(from.name);
    const no = cleanInt(s.nextNo, 1, 99) ?? FIRST_ORDER_NO;
    const t: RoomTicket = {
      id, customerId: from.id, customerName: name, look: sanitizeLook(from.look), spec, pizza: defaultPizza(), pv: 0,
      stage: 'queued', no, chefs: [], createdAt: now,
    };
    const how = spec.kind === 'delivery' ? ' for delivery' : spec.kind === 'pickup' ? ' for pickup' : '';
    return pushFeed({ ...s, nextNo: nextOrderNo(no), tickets: [...s.tickets, t] }, `${name} ordered a ${lc(SIZE_BY[spec.size].name)} pizza${how} (No. ${no})`, now);
  }

  if (msg.k === 'bots') {
    if (!chef || typeof msg.on !== 'boolean' || !!s.botsOn === msg.on) return s;
    const who = sanitizeName(from.name);
    const out: RoomState = { ...s, botsOn: msg.on, botNextAt: msg.on ? now + 1500 : s.botNextAt };
    return pushFeed(out, msg.on ? `${who} opened the doors to AI customers 🤖` : `${who} stopped letting AI customers in`, now);
  }

  const t = s.tickets.find((x) => x.id === msg.tid);
  const actor = sanitizeName(from.name);

  if (msg.k === 'edit') {
    if (!chef) return s;
    let out = s;
    const n = cleanInt(msg.n, 1, Number.MAX_SAFE_INTEGER);
    if (n !== null && n > (s.acks[from.id] ?? 0)) out = { ...s, acks: { ...s.acks, [from.id]: n } };
    if (!t || !isOpen(t)) return out;
    let ops = sanitizeOps(msg.ops);
    if (t.stage !== 'queued' && t.stage !== 'cooking') ops = ops.filter((o) => o.t === 'drink' || o.t === 'side');
    const pizza = applyPizzaOps(t.pizza, ops);
    if (pizza === t.pizza || pizza.pieces.length > MAX_PIECES) return out;
    out = setTicket(out, { ...t, pizza, pv: t.pv + 1, stage: t.stage === 'queued' ? 'cooking' : t.stage, chefs: withChef(t, from.id) });
    const line = editLine(actor, t.customerName, t.pizza, ops);
    return line ? pushFeed(out, line, now) : out;
  }

  if (!t) return s;

  switch (msg.k) {
    case 'cancel': {
      if (t.customerId !== from.id || (t.stage !== 'queued' && t.stage !== 'cooking')) return s;
      return pushFeed({ ...s, tickets: s.tickets.filter((x) => x.id !== t.id) }, `${t.customerName} cancelled their order`, now);
    }
    case 'claim': {
      if (!chef || !isOpen(t) || t.chefs.includes(from.id) || t.chefs.length >= MAX_CHEFS_PER_TICKET) return s;
      const first = !t.chefs.length;
      const out = setTicket(s, { ...t, chefs: [...t.chefs, from.id], stage: t.stage === 'queued' ? 'cooking' : t.stage });
      return pushFeed(out, first ? `${actor} is making ${poss(t.customerName)} pizza` : `${actor} is helping with ${poss(t.customerName)} pizza`, now);
    }
    case 'unclaim': {
      if (!chef || !t.chefs.includes(from.id)) return s;
      return setTicket(s, { ...t, chefs: t.chefs.filter((c) => c !== from.id), busyBy: t.busyBy === from.id ? undefined : t.busyBy });
    }
    case 'stage': {
      if (!chef || !isOpen(t) || !WORK_STAGES.includes(msg.stage) || stageIdx(msg.stage) < stageIdx(t.stage)) return s;
      if (msg.stage === 'delivering' && t.spec.kind !== 'delivery') return s;
      if (t.busyBy && t.busyBy !== from.id) return s;
      const busyBy = msg.busy === true ? from.id : msg.busy === false ? undefined : t.busyBy;
      const nt: RoomTicket = { ...t, ...cleanResults(msg), stage: msg.stage, busyBy, chefs: withChef(t, from.id) };
      if (busyBy === undefined) delete nt.busyBy;
      if (JSON.stringify(nt) === JSON.stringify(t)) return s;
      const out = setTicket(s, nt);
      if (msg.stage === t.stage) return out;
      const pz = `${poss(t.customerName)} pizza`;
      const line = { baking: `${actor} put ${pz} in the oven`, slicing: `${actor} is slicing ${pz}`, delivering: `${actor} is driving ${pz} over`, cooking: `${actor} is making ${pz}` }[msg.stage as 'baking'];
      return pushFeed(out, line, now);
    }
    case 'call': {
      if (!chef || !isOpen(t) || !isReady(t) || !needsCall(t) || t.called === 'here' || (t.busyBy && t.busyBy !== from.id)) return s;
      // calling again is fine, but not twice in a row within a couple of seconds
      if (t.called === 'coming' && now - (t.calledAt ?? 0) < 2000) return s;
      const out = setTicket({ ...s, nowServing: t.no }, { ...t, called: 'coming', calledAt: now, chefs: withChef(t, from.id) });
      return pushFeed(out, `${actor} called number ${t.no}!`, now);
    }
    case 'here': {
      if (t.customerId !== from.id || t.called !== 'coming' || !isOpen(t)) return s;
      return pushFeed(setTicket(s, { ...t, called: 'here' }), `${t.customerName} came up for number ${t.no}`, now);
    }
    case 'serve': {
      if (!chef || !canHandOver(t, now) || (t.busyBy && t.busyBy !== from.id)) return s;
      const stars = num(msg.stars, 0, 3, 0) ?? 0;
      const nt: RoomTicket = { ...t, stage: 'served', stars, servedAt: now, chefs: withChef(t, from.id) };
      delete nt.busyBy;
      const out = setTicket(s, nt);
      const team = { ...s.team, served: s.team.served + 1, stars: s.team.stars + stars };
      const rating = stars ? '★'.repeat(stars) : '(0 stars)';
      const line = t.spec.kind === 'delivery' ? `${actor} delivered ${poss(t.customerName)} pizza ${rating}`
        : t.no !== undefined ? `${actor} gave order ${t.no} to ${t.customerName} ${rating}` : `${actor} served ${poss(t.customerName)} pizza ${rating}`;
      return pushFeed({ ...out, team }, line, now);
    }
    case 'rate': {
      if (t.customerId !== from.id || t.stage !== 'served') return s;
      const rating = cleanInt(msg.rating, 1, 5);
      if (rating === null) return s;
      const tip = num(msg.tip, 0, 50, 2) ?? 0;
      const out = setTicket(s, { ...t, stage: 'rated', rating, tip });
      const team = { ...s.team, ratings: s.team.ratings + 1, ratingSum: s.team.ratingSum + rating, tips: Math.round((s.team.tips + tip) * 100) / 100 };
      return pushFeed({ ...out, team }, `${t.customerName} rated it ${rating}/5${tip ? ` and tipped $${tip.toFixed(2)}` : ''}`, now);
    }
  }
  return s;
}

/**
 * Players who left: take them off every ticket's chef list and release tickets they held. Run by the host
 * on roster changes and on taking over. Returns `state` itself when nothing changed.
 */
export function dropPlayers(state: RoomState, ids: readonly string[]): RoomState {
  if (!ids.length) return state;
  const gone = new Set(ids);
  let changed = false;
  const tickets = state.tickets.map((t) => {
    if (!t.chefs.some((c) => gone.has(c)) && !(t.busyBy && gone.has(t.busyBy))) return t;
    changed = true;
    const nt: RoomTicket = { ...t, chefs: t.chefs.filter((c) => !gone.has(c)) };
    if (nt.busyBy && gone.has(nt.busyBy)) delete nt.busyBy;
    return nt;
  });
  return changed ? { ...state, tickets, v: state.v + 1 } : state;
}
