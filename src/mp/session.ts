// A player's live connection to a room. The elected host (oldest chef) runs reduceRoom on every request and
// broadcasts the state; everyone else applies what the host sends and forwards their requests to it. When
// the host leaves, the next elected host carries on from the last state it received (no tickets are lost).
// Chefs' pizza edits show at once (optimistically) and are re-applied on top of host state until acked.
import { defaultPizza } from '../lib/storage';
import type { Pizza } from '../lib/types';
import {
  CAR_MS, DRIVE_MS, EDIT_FLUSH_MS, EMOTES, EMOTE_COOLDOWN_MS, SAY_COOLDOWN_MS, SAY_MAX, FULL_SYNC_MIN_MS, HANDOVER_MS, HOST_BURST, HOST_RATE, MSG_BUDGET,
  SYNC_RETRY_MS, TICK_MS,
} from './config';
import { starRude } from '../lib/rude';
import { applyPizzaOps, cleanLine, compactOps, packPizza, sanitizeOps, unpackPizza, type PizzaOp } from './pizzaOps';
import {
  parseWire, wireBytes, type ClientMsg, type MetaSnapshot, type Player, type PizzaUpdate, type RequestMsg, type RoomState,
  type RoomTicket, type RosterPlayer, type StateMsg, type TicketMeta, type TransportStatus, type WireMsg,
} from './protocol';
import { readBotSays, readBots, runBots } from './bots';
import { unpackDrive, type DriveState } from './drivers';
import { dropPlayers, electHost, joinOrder, newRoomState, reduceRoom, sanitizePlayer, uniqueNames } from './room';
import type { Transport } from './transport';

export interface CarEvent { from: string; tid: string; x: number; y: number; a: number; at: number }
/** Another player driving round town (`state` null: they stopped driving). */
export interface DriverEvent { from: string; state: DriveState | null; at: number }
export interface EmoteEvent { from: string; text: string; at: number }
export interface SayEvent { from: string; text: string; at: number }

export interface RoomSessionOptions {
  code: string;
  me: Player;
  transport: Transport;
  /** The room as this player should show it (host state plus this player's not-yet-acked pizza edits). */
  onState?: (state: RoomState) => void;
  onRoster?: (players: RosterPlayer[]) => void;
  /** Another player's delivery car moved. */
  onCar?: (car: CarEvent) => void;
  /** Another player's car (driving together, or a chef out delivering). */
  onDriver?: (d: DriverEvent) => void;
  /** Someone (you included) sent an emote. */
  onEmote?: (e: EmoteEvent) => void;
  /** Someone (you included) said something. */
  onSay?: (e: SayEvent) => void;
  onStatus?: (s: TransportStatus) => void;
  /** The elected host changed (also fires once the first roster arrives). */
  onHost?: (hostId: string | null, isMe: boolean) => void;
  now?: () => number;
  /** random numbers for the AI customers (tests pass a seeded one) */
  random?: () => number;
}

export interface RoomSession {
  readonly me: Player;
  /** Resolves once the transport has joined (online, full or offline). */
  readonly ready: Promise<void>;
  /** Send a request / car / emote. False when refused locally (throttled, wrong role, left). */
  send(msg: ClientMsg): boolean;
  /** Leave the room (a host first pushes out its latest state). */
  leave(): void;
  isHost(): boolean;
  hostId(): string | null;
  /** The current room view, or null before the first state arrives. */
  getState(): RoomState | null;
  getRoster(): RosterPlayer[];
  status(): TransportStatus;
}

/* ---------- chat ---------- */

/** A chat line made safe to show: one line, no control characters, at most SAY_MAX long, rude words starred out. */
export function cleanSay(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return starRude(cleanLine(raw, SAY_MAX));
}

/* ---------- state ⇄ messages ---------- */

const toMeta = (s: RoomState): MetaSnapshot => ({
  tickets: s.tickets.map(({ pizza: _pizza, ...meta }) => meta),
  feed: s.feed,
  team: s.team,
  acks: s.acks,
  ...(s.nextNo !== undefined ? { nextNo: s.nextNo } : {}),
  ...(s.nowServing !== undefined ? { nowServing: s.nowServing } : {}),
  ...(s.botsOn ? { botsOn: true } : {}),
  ...(s.bots?.length ? { bots: s.bots } : {}),
  ...(s.botNextAt !== undefined ? { botNextAt: s.botNextAt } : {}),
  ...(s.botSays?.length ? { botSays: s.botSays } : {}),
});

/**
 * The messages that publish `state`: packed pizzas for tickets where `include(t)` (all of them when `full`),
 * split into chunks of about `budget` bytes, followed by the meta snapshot in the last message.
 */
export function buildStateMessages(state: RoomState, include: (t: RoomTicket) => boolean, full: boolean, budget = MSG_BUDGET): StateMsg[] {
  const head = (): StateMsg => ({ k: 'st', v: state.v, hostId: state.hostId });
  const out: StateMsg[] = [];
  let cur: PizzaUpdate[] = [];
  let size = 80;
  for (const t of state.tickets) {
    if (!full && !include(t)) continue;
    const u: PizzaUpdate = { tid: t.id, pv: t.pv, p: packPizza(t.pizza) };
    const b = wireBytes(u) + 1;
    if (cur.length && size + b > budget) {
      out.push({ ...head(), pz: cur });
      cur = [];
      size = 80;
    }
    cur.push(u);
    size += b;
  }
  const meta = toMeta(state);
  if (cur.length && size + wireBytes(meta) > budget) {
    out.push({ ...head(), pz: cur });
    cur = [];
  }
  out.push({ ...head(), ...(cur.length ? { pz: cur } : {}), meta, ...(full ? { full: true } : {}) });
  return out;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object';

function readMeta(m: unknown): MetaSnapshot | null {
  if (!isObj(m) || !Array.isArray(m.tickets) || !Array.isArray(m.feed) || !isObj(m.team)) return null;
  const tickets = m.tickets.filter((t): t is TicketMeta => isObj(t) && typeof t.id === 'string' && typeof t.stage === 'string' && isObj(t.spec) && Array.isArray(t.chefs));
  const no = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 99 ? v : undefined);
  const out: MetaSnapshot = { tickets, feed: m.feed as MetaSnapshot['feed'], team: m.team as unknown as MetaSnapshot['team'], acks: isObj(m.acks) ? (m.acks as Record<string, number>) : {} };
  if (no(m.nextNo)) out.nextNo = no(m.nextNo);
  if (no(m.nowServing)) out.nowServing = no(m.nowServing);
  if (m.botsOn === true) out.botsOn = true;
  const bots = readBots(m.bots);
  if (bots.length) out.bots = bots;
  if (typeof m.botNextAt === 'number' && Number.isFinite(m.botNextAt)) out.botNextAt = m.botNextAt;
  const says = readBotSays(m.botSays, cleanSay);
  if (says.length) out.botSays = says;
  return out;
}

/* ---------- the session ---------- */

/** Joins `code` over `transport` as `me` and keeps the room in sync. See the file header for the model. */
export function createRoomSession(o: RoomSessionOptions): RoomSession {
  const now = o.now ?? Date.now;
  const me = sanitizePlayer(o.me);
  if (!me) throw new Error('createRoomSession: invalid player');
  const code = o.code;
  const tr = o.transport;

  let status: TransportStatus = 'connecting';
  let left = false;
  let roster: Player[] = [];
  const known = new Map<string, Player>([[me.id, me]]);
  let shown = new Map<string, string>([[me.id, me.name]]);
  let hostId: string | null = null;
  let prevHostId: string | null = null;

  // room state: the host's authoritative copy, or (for others) the last state received from the host
  let auth: RoomState | null = null;
  const pizzaCache = new Map<string, { pv: number; pizza: Pizza }>();
  let lastFrom: string | null = null;
  let lastV = -1;
  let gotHostState = false;
  let lastSyncAsk = -Infinity;

  // a newly elected host with no state waits for a handover
  let awaiting = false;
  let handoverTimer: ReturnType<typeof setTimeout> | undefined;
  let buffered: [RequestMsg, string][] = [];
  const noneFrom = new Set<string>();
  // a player who is not the designated handover responder answers late, only if nobody else did
  let backupTimer: ReturnType<typeof setTimeout> | undefined;
  let sawFullAt = -Infinity;

  // optimistic pizza edits (non-host chefs)
  let seq = 0;
  const queued = new Map<string, PizzaOp[]>();
  let pending: { n: number; tid: string; ops: PizzaOp[] }[] = [];
  let lastEditSend = -Infinity;

  // outgoing state (host), paced by a token bucket
  const outbox: StateMsg[] = [];
  let tokens = HOST_BURST;
  let lastRefill = now();
  let sentV = -1;
  const sentPv = new Map<string, number>();
  let fullWanted = false;
  let lastFull = -Infinity;

  let lastCar = -Infinity;
  let lastDrive = -Infinity;
  let lastHonk = -1;
  let lastEmote = -Infinity;
  const emoteSeen = new Map<string, number>();
  const saySeen = new Map<string, number>();
  let lastSay = -Infinity;
  let view: RoomState | null = null;

  const isHostNow = () => hostId === me.id;
  const ready = () => isHostNow() && !awaiting && !!auth;

  /* ----- views ----- */

  function computeView(): RoomState | null {
    if (!auth) return null;
    if (isHostNow() || (!pending.length && !queued.size)) return auth;
    const extra = new Map<string, PizzaOp[]>();
    for (const p of pending) extra.set(p.tid, [...(extra.get(p.tid) ?? []), ...p.ops]);
    for (const [tid, ops] of queued) extra.set(tid, [...(extra.get(tid) ?? []), ...ops]);
    return { ...auth, tickets: auth.tickets.map((t) => (extra.has(t.id) ? { ...t, pizza: applyPizzaOps(t.pizza, extra.get(t.id)!) } : t)) };
  }
  function emit() {
    view = computeView();
    if (view && !left) o.onState?.(view);
  }
  function rosterView(): RosterPlayer[] {
    return joinOrder(roster).map((p) => ({ ...p, shown: shown.get(p.id) ?? p.name, host: p.id === hostId, self: p.id === me!.id }));
  }
  const playerFor = (id: string): Player | null => {
    const p = known.get(id);
    return p ? { ...p, name: shown.get(id) ?? p.name } : null;
  };

  /* ----- host side ----- */

  function hostApply(msg: RequestMsg, fromId: string) {
    if (!auth) return;
    const from = playerFor(fromId);
    if (!from) return;
    const next = reduceRoom(auth, msg, from, now());
    if (next === auth) return;
    auth = next;
    emit();
    flush();
  }

  function handleRequest(msg: RequestMsg, fromId: string) {
    if (!isHostNow()) return;
    if (!ready()) {
      if (buffered.length < 200) buffered.push([msg, fromId]);
      return;
    }
    hostApply(msg, fromId);
  }

  function takeOver() {
    const base = auth ?? newRoomState(code, me!.id);
    let s: RoomState = { ...base, code, hostId: me!.id, v: base.v + 1 };
    const here = new Set(roster.map((p) => p.id));
    const gone = new Set<string>();
    for (const t of s.tickets) {
      for (const c of t.chefs) if (!here.has(c)) gone.add(c);
      if (t.busyBy && !here.has(t.busyBy)) gone.add(t.busyBy);
    }
    s = dropPlayers(s, [...gone]);
    auth = s;
    awaiting = false;
    clearTimeout(handoverTimer);
    // my own edits the old host never acknowledged, then requests that arrived while waiting
    const mine = [...pending, ...[...queued].map(([tid, ops]) => ({ n: 0, tid, ops }))];
    pending = [];
    queued.clear();
    const t = now();
    for (const e of mine) {
      const next = reduceRoom(auth, { k: 'edit', tid: e.tid, ops: e.ops }, playerFor(me!.id)!, t);
      auth = next;
    }
    const later = buffered;
    buffered = [];
    for (const [m, f] of later) {
      const from = playerFor(f);
      if (from) auth = reduceRoom(auth, m, from, t);
    }
    outbox.length = 0;
    sentPv.clear();
    sentV = -1;
    fullWanted = true;
    lastFull = -Infinity;
    lastFrom = me!.id;
    lastV = auth.v;
    emit();
    flush();
  }

  /** Sends queued state messages as the token bucket allows; a ready host first queues any new change. */
  function flush(force = false) {
    const t = now();
    tokens = Math.min(HOST_BURST, tokens + ((t - lastRefill) * HOST_RATE) / 1000);
    lastRefill = t;
    if (ready() && auth && !outbox.length && (auth.v !== sentV || fullWanted)) {
      const full = fullWanted && (force || t - lastFull >= FULL_SYNC_MIN_MS);
      if (full || auth.v !== sentV) {
        if (full) { fullWanted = false; lastFull = t; }
        outbox.push(...buildStateMessages(auth, (tk) => sentPv.get(tk.id) !== tk.pv, full));
        sentPv.clear();
        for (const tk of auth.tickets) sentPv.set(tk.id, tk.pv);
        sentV = auth.v;
      }
    }
    while (outbox.length && status === 'online' && (force || tokens >= 1)) {
      tr.send(outbox.shift()!);
      tokens -= 1;
    }
  }

  /* ----- client side ----- */

  function askSync() {
    if (!hostId || isHostNow() || status !== 'online') return;
    lastSyncAsk = now();
    tr.send({ k: 'sync' });
  }

  function handleState(msg: StateMsg, from: string) {
    if (msg.full) sawFullAt = now();
    if (isHostNow() && !awaiting) return;
    if (from !== hostId && !awaiting) return;
    if (from === lastFrom && msg.v < lastV) return;
    lastFrom = from;
    lastV = msg.v;
    for (const u of Array.isArray(msg.pz) ? msg.pz : []) {
      if (!isObj(u) || typeof u.tid !== 'string' || !isObj(u.p)) continue;
      try {
        pizzaCache.set(u.tid, { pv: typeof u.pv === 'number' ? u.pv : 0, pizza: unpackPizza(u.p) });
      } catch { /* malformed pizza: keep the old one */ }
    }
    const meta = msg.meta ? readMeta(msg.meta) : null;
    if (meta) {
      const prevTickets = new Map((auth?.tickets ?? []).map((t) => [t.id, t]));
      auth = {
        code, hostId: msg.hostId, v: msg.v, feed: meta.feed, team: meta.team, acks: meta.acks, nextNo: meta.nextNo, nowServing: meta.nowServing,
        botsOn: meta.botsOn, bots: meta.bots, botNextAt: meta.botNextAt, botSays: meta.botSays,
        tickets: meta.tickets.map((m) => ({ ...m, pizza: pizzaCache.get(m.id)?.pizza ?? prevTickets.get(m.id)?.pizza ?? defaultPizza() })),
      };
      const ids = new Set(meta.tickets.map((t) => t.id));
      for (const k of pizzaCache.keys()) if (!ids.has(k)) pizzaCache.delete(k);
      const ack = meta.acks[me!.id] ?? 0;
      if (typeof ack === 'number') {
        pending = pending.filter((p) => p.n > ack);
        seq = Math.max(seq, ack);
      }
      if (from === hostId) gotHostState = true;
      if (awaiting && isHostNow() && msg.full) { takeOver(); return; }
    } else if (auth && msg.pz?.length) {
      auth = { ...auth, tickets: auth.tickets.map((t) => (pizzaCache.has(t.id) ? { ...t, pizza: pizzaCache.get(t.id)!.pizza } : t)) };
    } else return;
    if (!awaiting) emit();
  }

  function handOver() {
    if (!auth || left) return;
    outbox.push(...buildStateMessages(auth, () => true, true));
    flush();
  }

  /** Every other player said it has no state: start a fresh room at once. */
  function checkNone() {
    if (awaiting && isHostNow() && roster.every((p) => p.id === me!.id || noneFrom.has(p.id))) takeOver();
  }

  function handleSync(msg: { need?: boolean; none?: boolean }, from: string) {
    if (msg.none) {
      if (awaiting) { noneFrom.add(from); checkNone(); }
      return;
    }
    if (msg.need) {
      // a newly elected host without state asks for a handover: the previous host answers at once (or, if it
      // is gone, the oldest other player); anyone else with state answers only if no full state shows up soon
      if (!auth) { tr.send({ k: 'sync', none: true }); return; }
      const here = new Set(roster.map((p) => p.id));
      const oldestOther = joinOrder(roster.filter((p) => p.id !== from))[0]?.id;
      const prevGone = !prevHostId || prevHostId === from || !here.has(prevHostId);
      if (isHostNow() || prevHostId === me!.id || (prevGone && oldestOther === me!.id)) { handOver(); return; }
      const asked = now();
      clearTimeout(backupTimer);
      backupTimer = setTimeout(() => { if (sawFullAt < asked) handOver(); }, HANDOVER_MS / 3);
      return;
    }
    if (isHostNow()) {
      fullWanted = true;
      flush();
    }
  }

  function onHostChange() {
    gotHostState = false;
    o.onHost?.(hostId, isHostNow());
    if (isHostNow()) {
      if (auth) takeOver();
      else if (roster.length > 1) {
        awaiting = true;
        noneFrom.clear();
        tr.send({ k: 'sync', need: true });
        clearTimeout(handoverTimer);
        handoverTimer = setTimeout(() => { if (awaiting && isHostNow() && !left) takeOver(); }, HANDOVER_MS);
      } else takeOver();
      return;
    }
    if (awaiting) {
      awaiting = false;
      clearTimeout(handoverTimer);
      buffered = [];
    }
    askSync();
    // the new host may never have seen my unacked edits: send them again (applying twice is harmless)
    for (const p of pending) tr.send({ k: 'edit', tid: p.tid, ops: p.ops, n: p.n });
  }

  function onRoster(list: Player[]) {
    if (left) return;
    const before = new Set(roster.map((p) => p.id));
    roster = list.map(sanitizePlayer).filter((p): p is Player => !!p);
    if (!roster.some((p) => p.id === me!.id)) roster.push(me!);
    for (const p of roster) known.set(p.id, p);
    shown = uniqueNames(roster);
    const elected = electHost(roster)?.id ?? null;
    if (elected !== hostId) {
      prevHostId = hostId;
      hostId = elected;
      onHostChange();
    } else if (awaiting) {
      checkNone();
    } else if (ready() && auth) {
      const here = new Set(roster.map((p) => p.id));
      const gone = [...before].filter((id) => !here.has(id));
      const next = dropPlayers(auth, gone);
      if (next !== auth) { auth = next; emit(); flush(); }
    }
    o.onRoster?.(rosterView());
    // anyone who left the room stops driving
    if (o.onDriver) {
      const here = new Set(roster.map((p) => p.id));
      for (const id of before) if (!here.has(id)) o.onDriver({ from: id, state: null, at: now() });
    }
  }

  function onMessage(raw: WireMsg, from: string) {
    if (left || from === me!.id) return;
    const msg = parseWire(raw);
    if (!msg) return;
    switch (msg.k) {
      case 'car': {
        const ok = [msg.x, msg.y, msg.a].every((v) => typeof v === 'number' && Number.isFinite(v));
        if (ok) o.onCar?.({ from, tid: msg.tid, x: msg.x, y: msg.y, a: msg.a, at: now() });
        return;
      }
      case 'drv': {
        const d = unpackDrive(msg);
        if (!d) return;
        const t = now();
        o.onDriver?.({ from, state: d === 'off' ? null : d, at: t });
        // a chef out delivering: customers watch the car on their map
        if (d !== 'off' && d.tid) o.onCar?.({ from, tid: d.tid, x: d.x, y: d.y, a: d.a, at: t });
        return;
      }
      case 'emote': {
        const t = now();
        if (!(EMOTES as readonly string[]).includes(msg.e) || t - (emoteSeen.get(from) ?? -Infinity) < EMOTE_COOLDOWN_MS / 2) return;
        emoteSeen.set(from, t);
        o.onEmote?.({ from, text: msg.e, at: t });
        return;
      }
      case 'say': {
        const t = now();
        const text = cleanSay(msg.text);
        if (!text || t - (saySeen.get(from) ?? -Infinity) < SAY_COOLDOWN_MS / 2) return;
        saySeen.set(from, t);
        o.onSay?.({ from, text, at: t });
        return;
      }
      case 'sync':
        handleSync(msg, from);
        return;
      case 'st':
        handleState(msg, from);
        return;
      case 'cx': // Chef Challenges: not for kitchen rooms
      case 'wlk': // the public town's: not for kitchen rooms
      case 'tsay':
      case 'cls':
      case 'ride':
      case 'use':
        return;
      default:
        handleRequest(msg, from);
    }
  }

  function onStatus(s: TransportStatus) {
    const was = status;
    status = s;
    if (!left) o.onStatus?.(s);
    if (s === 'online' && was !== 'online' && hostId) {
      // (re)connected: catch up
      if (isHostNow()) { fullWanted = true; flush(); } else askSync();
    }
  }

  function flushEdits() {
    if (!queued.size || status !== 'online' || !hostId || isHostNow()) return;
    const t = now();
    if (t - lastEditSend < EDIT_FLUSH_MS) return;
    lastEditSend = t;
    for (const [tid, raw] of queued) {
      const ops = compactOps(raw);
      // keep each message well under the size limit
      let chunk: PizzaOp[] = [];
      let size = 0;
      const out = () => {
        if (!chunk.length) return;
        const n = ++seq;
        pending.push({ n, tid, ops: chunk });
        tr.send({ k: 'edit', tid, ops: chunk, n });
        chunk = [];
        size = 0;
      };
      for (const op of ops) {
        const b = wireBytes(op);
        if (size + b > MSG_BUDGET) out();
        chunk.push(op);
        size += b;
      }
      out();
    }
    queued.clear();
  }

  let lastBots = -Infinity;
  /** The host plays the AI customers, about once a second. */
  function botStep() {
    const t = now();
    if (!ready() || !auth || t - lastBots < 1000 || (!auth.botsOn && !auth.bots?.length)) return;
    lastBots = t;
    const next = runBots(auth, t, o.random ?? Math.random);
    if (next !== auth) { auth = next; emit(); }
  }

  const timer = setInterval(() => {
    if (left) return;
    flushEdits();
    botStep();
    flush();
    if (!isHostNow() && hostId && !gotHostState && now() - lastSyncAsk >= SYNC_RETRY_MS) askSync();
  }, TICK_MS);

  tr.onMessage(onMessage);
  tr.onRoster(onRoster);
  tr.onStatus(onStatus);
  const joined = tr.join(me);

  return {
    me,
    ready: joined,
    send(msg) {
      if (left) return false;
      const t = now();
      switch (msg.k) {
        case 'car': {
          if (t - lastCar < CAR_MS || ![msg.x, msg.y, msg.a].every(Number.isFinite)) return false;
          lastCar = t;
          const r = (v: number) => Math.round(v * 100) / 100;
          tr.send({ k: 'car', tid: msg.tid, x: r(msg.x), y: r(msg.y), a: r(msg.a) });
          return true;
        }
        case 'drv': {
          // stopping, and honks, go out at once; positions at most every DRIVE_MS
          if (msg.off) { lastHonk = -1; tr.send({ k: 'drv', off: 1 }); return true; }
          if (msg.h === lastHonk && t - lastDrive < DRIVE_MS) return false;
          lastDrive = t;
          lastHonk = msg.h ?? 0;
          tr.send(msg);
          return true;
        }
        case 'emote': {
          if (!(EMOTES as readonly string[]).includes(msg.e) || t - lastEmote < EMOTE_COOLDOWN_MS) return false;
          lastEmote = t;
          tr.send({ k: 'emote', e: msg.e });
          o.onEmote?.({ from: me.id, text: msg.e, at: t });
          return true;
        }
        case 'say': {
          const text = cleanSay(msg.text);
          if (!text || t - lastSay < SAY_COOLDOWN_MS) return false;
          lastSay = t;
          tr.send({ k: 'say', text });
          o.onSay?.({ from: me.id, text, at: t });
          return true;
        }
        case 'sync':
          if (isHostNow()) { fullWanted = true; flush(); } else askSync();
          return true;
        case 'edit': {
          if (me.role !== 'chef') return false;
          const ops = sanitizeOps(msg.ops);
          if (!ops.length) return false;
          if (isHostNow()) {
            handleRequest({ k: 'edit', tid: msg.tid, ops }, me.id);
            return true;
          }
          queued.set(msg.tid, [...(queued.get(msg.tid) ?? []), ...ops]);
          emit();
          return true;
        }
        default:
          if (isHostNow()) handleRequest(msg, me.id);
          else if (status === 'online') tr.send(msg);
          else return false;
          return true;
      }
    },
    leave() {
      if (left) return;
      lastEditSend = -Infinity;
      flushEdits();
      if (ready()) flush(true);
      left = true;
      clearInterval(timer);
      clearTimeout(handoverTimer);
      clearTimeout(backupTimer);
      tr.leave();
    },
    isHost: isHostNow,
    hostId: () => hostId,
    getState: () => view ?? computeView(),
    getRoster: rosterView,
    status: () => status,
  };
}
