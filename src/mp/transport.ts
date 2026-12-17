// How room messages travel. Interchangeable transports:
//  - Supabase Realtime (Broadcast + Presence) for real online play, loaded with dynamic import() only when used;
//  - BroadcastChannel for several tabs of one browser (and local testing);
//  - a mesh over this browser's tabs and nearby devices (WebRTC links made in nearby.ts), no internet needed;
//  - an in-memory hub for unit tests.
// Every transport: delivers messages to everyone else in the room (never back to the sender), reports the
// roster (including yourself) and its status. Rosters are only reported once 'online'.
import {
  BROADCAST_EVENT, CHANNEL_PREFIX, MESH_CHANNEL_PREFIX, LOCAL_CHANNEL_PREFIX, LOCAL_HEARTBEAT_MS, LOCAL_PRESENCE_TIMEOUT_MS, MAX_PLAYERS,
  MSG_MAX, PRESENCE_SETTLE_MS, REALTIME_URL, RECONNECT_MS, SUPABASE_KEY,
} from './config';
import { parseWire, wireBytes, type Player, type TransportStatus, type WireMsg } from './protocol';
import { joinOrder, sanitizePlayer } from './room';
import { nearbyHub, type LinkHub, type MeshLink } from './nearby';

export interface Transport {
  /** Connect and announce `me`. Resolves once online, full or offline (never rejects). */
  join(me: Player): Promise<void>;
  /** Send to everyone else in the room. Dropped while not online. */
  send(msg: WireMsg): void;
  onMessage(cb: (msg: WireMsg, from: string) => void): void;
  /** Everyone in the room, yourself included. */
  onRoster(cb: (players: Player[]) => void): void;
  onStatus(cb: (s: TransportStatus) => void): void;
  /** Disconnect; no callbacks fire afterwards. */
  leave(): void;
}

/** Envelope on the wire: sender id + message. */
interface Envelope { f: string; m: WireMsg }

function readEnvelope(x: unknown): { from: string; msg: WireMsg } | null {
  if (!x || typeof x !== 'object') return null;
  const e = x as Partial<Envelope>;
  if (typeof e.f !== 'string') return null;
  const msg = parseWire(e.m);
  return msg ? { from: e.f, msg } : null;
}

/** My place in join order (1-based); above MAX_PLAYERS means the room is full for me. */
export function rankIn(players: readonly Player[], id: string): number {
  return joinOrder(players).findIndex((p) => p.id === id) + 1;
}

/** Small helper holding the callbacks every transport needs. */
function hooks() {
  let msgCb: (msg: WireMsg, from: string) => void = () => {};
  let rosterCb: (players: Player[]) => void = () => {};
  let statusCb: (s: TransportStatus) => void = () => {};
  let status: TransportStatus | null = null;
  return {
    msg: (m: WireMsg, from: string) => msgCb(m, from),
    roster: (p: Player[]) => rosterCb(p),
    status: (s: TransportStatus) => { if (s !== status) { status = s; statusCb(s); } },
    get current() { return status; },
    onMessage: (cb: typeof msgCb) => { msgCb = cb; },
    onRoster: (cb: typeof rosterCb) => { rosterCb = cb; },
    onStatus: (cb: typeof statusCb) => { statusCb = cb; },
    off() { msgCb = () => {}; rosterCb = () => {}; statusCb = () => {}; },
  };
}

function checkSize(env: Envelope) {
  const n = wireBytes(env);
  if (n > MSG_MAX) console.warn(`[mp] message '${env.m.k}' is ${n} bytes (limit ${MSG_MAX})`);
}

/* ======================= Supabase Realtime ======================= */

/** The parts of a realtime-js channel this transport uses (so tests can pass a fake). */
export interface ChannelLike {
  on(type: 'broadcast', filter: { event: string }, cb: (msg: { payload?: unknown }) => void): ChannelLike;
  on(type: 'presence', filter: { event: 'sync' }, cb: () => void): ChannelLike;
  subscribe(cb: (status: string, err?: Error) => void): ChannelLike;
  track(payload: Record<string, unknown>): Promise<unknown>;
  presenceState(): Record<string, unknown[]>;
  send(args: { type: 'broadcast'; event: string; payload: unknown }): Promise<unknown>;
}
/** The parts of a realtime-js RealtimeClient this transport uses. */
export interface RealtimeLike {
  channel(topic: string, opts: { config: { broadcast: { self: boolean }; presence: { key: string } } }): ChannelLike;
  removeChannel(ch: ChannelLike): Promise<unknown>;
  connect?(): void;
  /** whether the socket is open (realtime-js has it; fakes may leave it out) */
  isConnected?(): boolean;
  /** realtime-js: a second call while one is unanswered drops the socket and opens a new one */
  sendHeartbeat?(): unknown;
  /** realtime-js: the heartbeat still waiting for its answer, if any */
  readonly pendingHeartbeatRef?: string | null;
}

export interface SupabaseTransportOptions {
  /** Supplies the Realtime client; defaults to a shared RealtimeClient loaded with dynamic import(). */
  client?: () => Promise<RealtimeLike>;
  settleMs?: number;
  reconnectMs?: number;
  /** more players than this and the newest is told 'full' (default MAX_PLAYERS; the public town allows more) */
  maxPlayers?: number;
  /** how long a liveness check may wait for its answer before the room is joined again (default WAKE_PROBE_MS) */
  probeMs?: number;
}

/** After the page comes back, a heartbeat or Presence check gets this long to be answered before you rejoin. */
export const WAKE_PROBE_MS = 5000;
/** Hidden at least this long (a phone app switch) and the room is checked when the page shows again. */
export const WAKE_AFTER_HIDDEN_MS = 4000;

let sharedClient: Promise<RealtimeLike> | null = null;

/** The shared RealtimeClient for the project, loaded on first use so realtime-js stays out of the main bundle. */
export function loadRealtimeClient(): Promise<RealtimeLike> {
  sharedClient ??= import('@supabase/realtime-js')
    .then((m) => {
      const c = new m.RealtimeClient(REALTIME_URL, { params: { apikey: SUPABASE_KEY, eventsPerSecond: 20 } });
      return c as unknown as RealtimeLike;
    })
    .catch((e: unknown) => {
      sharedClient = null;
      throw e;
    });
  return sharedClient;
}

/**
 * Online rooms over Supabase Realtime: channel `pp-room-<code>`, Broadcast (self: false) for messages and
 * Presence keyed by player id for the roster. Reconnects by itself after errors; reports 'full' (and leaves)
 * when you would be player 13+.
 */
export function createSupabaseTransport(code: string, opts: SupabaseTransportOptions = {}): Transport {
  const h = hooks();
  const settleMs = opts.settleMs ?? PRESENCE_SETTLE_MS;
  const reconnectMs = opts.reconnectMs ?? RECONNECT_MS;
  const getClient = opts.client ?? loadRealtimeClient;
  let me: Player | null = null;
  let client: RealtimeLike | null = null;
  let channel: ChannelLike | null = null;
  let token = 0;
  let settled = false;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let settle: ReturnType<typeof setTimeout> | undefined;
  const probeMs = opts.probeMs ?? WAKE_PROBE_MS;
  let busy = 0; // connect() calls under way
  let probing = false;
  let sockCheck: ReturnType<typeof setTimeout> | undefined;
  let hiddenAt = 0;

  const readRoster = (): Player[] => {
    if (!channel || !me) return [];
    const out = new Map<string, Player>();
    for (const [key, metas] of Object.entries(channel.presenceState())) {
      const m = Array.isArray(metas) ? metas[metas.length - 1] : null;
      const p = sanitizePlayer(m && typeof m === 'object' ? { ...(m as Record<string, unknown>), id: key } : null);
      if (p) out.set(p.id, p);
    }
    if (!out.has(me.id)) out.set(me.id, me);
    return [...out.values()];
  };

  const drop = async () => {
    const ch = channel;
    channel = null;
    settled = false;
    clearTimeout(settle);
    if (ch && client) { try { await client.removeChannel(ch); } catch { /* already gone */ } }
  };

  const scheduleRetry = () => {
    clearTimeout(retry);
    if (me) retry = setTimeout(() => { if (me) void connect(); }, reconnectMs);
  };

  async function connect(): Promise<void> {
    busy++;
    try { await connectOnce(); } finally { busy--; }
  }

  async function connectOnce(): Promise<void> {
    const my = ++token;
    clearTimeout(retry);
    await drop();
    if (!me || my !== token) return;
    h.status('connecting');
    try {
      client = await getClient();
    } catch {
      if (my === token) { h.status('offline'); scheduleRetry(); }
      return;
    }
    if (!me || my !== token) return;
    const self = me;
    const ch = client.channel(CHANNEL_PREFIX + code, { config: { broadcast: { self: false }, presence: { key: self.id } } });
    channel = ch;
    ch.on('presence', { event: 'sync' }, () => { if (channel === ch && settled) h.roster(readRoster()); });
    ch.on('broadcast', { event: BROADCAST_EVENT }, ({ payload }) => {
      if (channel !== ch || !settled) return;
      const e = readEnvelope(payload);
      if (e && e.from !== self.id) h.msg(e.msg, e.from);
    });
    client.connect?.();
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      ch.subscribe((s) => {
        if (my !== token || channel !== ch) { finish(); return; }
        if (s === 'SUBSCRIBED') {
          ch.track({ ...self }).then(() => {
            if (my !== token || channel !== ch) { finish(); return; }
            clearTimeout(settle);
            settle = setTimeout(() => { // give Presence a moment to deliver who was here first
              if (my !== token || channel !== ch) { finish(); return; }
              const roster = readRoster();
              if (rankIn(roster, self.id) > (opts.maxPlayers ?? MAX_PLAYERS)) {
                h.status('full');
                watch(false);
                me = null;
                void drop();
              } else {
                settled = true;
                h.status('online');
                h.roster(roster);
              }
              finish();
            }, settled ? 0 : settleMs);
          }, () => {
            if (my === token) { h.status('offline'); scheduleRetry(); }
            finish();
          });
        } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
          settled = false;
          h.status('offline');
          scheduleRetry();
          finish();
        }
      });
    });
  }

  /**
   * A phone that put the game in the background (to answer a chat, say) comes back with a socket that still
   * looks open, but the server closed it long ago; realtime-js only notices when a heartbeat goes unanswered,
   * up to half a minute later, and until then every join is lost. So when the page shows again after a while,
   * or the network returns: send a heartbeat, and if no answer comes in time open a new socket and join again.
   * Rejoin at once if the channel is already down, and ask Presence to take you again in case the room
   * forgot you while the socket lived.
   */
  const checkSocket = () => {
    const c = client;
    if (!c?.sendHeartbeat || sockCheck !== undefined) return;
    if (c.isConnected && !c.isConnected()) return; // closed: realtime-js is already opening a new one
    if (c.pendingHeartbeatRef == null) c.sendHeartbeat();
    const ref = c.pendingHeartbeatRef;
    if (ref == null) return;
    sockCheck = setTimeout(() => {
      sockCheck = undefined;
      if (!me || client !== c || c.pendingHeartbeatRef !== ref) return; // answered
      try { c.sendHeartbeat?.(); } catch { /* already closing */ } // unanswered twice: a new socket
      void connect();
    }, probeMs);
  };
  const probeRoom = () => {
    const ch = channel;
    if (!ch || !me || probing) return;
    probing = true;
    const my = token;
    let answered = false;
    const late = setTimeout(() => {
      probing = false;
      if (!answered && my === token && channel === ch && me) void connect();
    }, probeMs);
    ch.track({ ...me }).then((r) => {
      if (r !== 'ok') return; // 'timed out' or an error: the timer rejoins
      answered = true;
      clearTimeout(late);
      probing = false;
    }, () => { /* the timer rejoins */ });
  };
  const wake = (force: boolean) => {
    if (!me) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (force) checkSocket();
    if (busy > 0) return;
    if (!channel || !settled || (client?.isConnected && !client.isConnected())) { void connect(); return; }
    if (force) probeRoom();
  };
  const onVisibility = () => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    wake(away >= WAKE_AFTER_HIDDEN_MS);
  };
  const onOnline = () => wake(true);
  const onPageShow = (e: Event) => wake(!!(e as PageTransitionEvent).persisted);
  const watch = (on: boolean) => {
    const f = on ? 'addEventListener' : 'removeEventListener';
    if (typeof document !== 'undefined') document[f]('visibilitychange', onVisibility);
    if (typeof window !== 'undefined') { window[f]('online', onOnline); window[f]('pageshow', onPageShow); }
  };

  return {
    async join(p) {
      if (!me) watch(true);
      me = p;
      await connect();
    },
    send(msg) {
      if (!channel || !settled || !me) return;
      const env: Envelope = { f: me.id, m: msg };
      checkSize(env);
      channel.send({ type: 'broadcast', event: BROADCAST_EVENT, payload: env }).catch(() => { /* dropped; the session resyncs */ });
    },
    onMessage: h.onMessage,
    onRoster: h.onRoster,
    onStatus: h.onStatus,
    leave() {
      if (me) watch(false);
      me = null;
      token++;
      clearTimeout(retry);
      clearTimeout(sockCheck);
      sockCheck = undefined;
      h.off();
      void drop();
    },
  };
}

/* ======================= BroadcastChannel (same browser) ======================= */

type LocalPacket =
  | { t: 'hello'; p: Player }
  | { t: 'hb'; p: Player }
  | { t: 'bye'; id: string }
  | { t: 'm'; f: string; m: WireMsg };

export interface LocalTransportOptions {
  heartbeatMs?: number;
  timeoutMs?: number;
  /** time to hear from tabs already in the room before going online */
  settleMs?: number;
  maxPlayers?: number;
}

/**
 * Rooms between tabs of one browser over BroadcastChannel `pp-local-room-<code>`, with heartbeat presence
 * (a tab silent for LOCAL_PRESENCE_TIMEOUT_MS is dropped). Reports 'offline' where BroadcastChannel is missing.
 */
export function createLocalTransport(code: string, opts: LocalTransportOptions = {}): Transport {
  const h = hooks();
  const hbMs = opts.heartbeatMs ?? LOCAL_HEARTBEAT_MS;
  const timeoutMs = opts.timeoutMs ?? LOCAL_PRESENCE_TIMEOUT_MS;
  const settleMs = opts.settleMs ?? Math.min(400, hbMs);
  let bc: BroadcastChannel | null = null;
  let me: Player | null = null;
  let online = false;
  const peers = new Map<string, { p: Player; seen: number }>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let lastKey = '';

  const post = (pk: LocalPacket) => { try { bc?.postMessage(pk); } catch { /* closed */ } };
  const roster = (): Player[] => (me ? [me, ...[...peers.values()].map((x) => x.p)] : []);
  const publish = (force = false) => {
    if (!online) return;
    const list = roster();
    const key = joinOrder(list).map((p) => `${p.id}|${p.name}|${p.role}`).join(',');
    if (!force && key === lastKey) return;
    lastKey = key;
    h.roster(list);
  };
  const see = (raw: unknown) => {
    const p = sanitizePlayer(raw);
    if (!p || !me || p.id === me.id) return;
    peers.set(p.id, { p, seen: Date.now() });
    publish();
  };

  const onPacket = (ev: MessageEvent) => {
    const pk = ev.data as LocalPacket | null;
    if (!pk || typeof pk !== 'object' || !me) return;
    if (pk.t === 'hello') { see(pk.p); post({ t: 'hb', p: me }); }
    else if (pk.t === 'hb') see(pk.p);
    else if (pk.t === 'bye') { if (peers.delete(pk.id)) publish(); }
    else if (pk.t === 'm' && online) {
      const e = readEnvelope({ f: pk.f, m: pk.m });
      if (e && e.from !== me.id) h.msg(e.msg, e.from);
    }
  };

  function leave() {
    if (me) post({ t: 'bye', id: me.id });
    me = null;
    online = false;
    clearInterval(timer);
    h.off();
    bc?.close();
    bc = null;
    peers.clear();
  }

  return {
    join(p) {
      me = p;
      if (typeof BroadcastChannel === 'undefined') { h.status('offline'); return Promise.resolve(); }
      h.status('connecting');
      bc = new BroadcastChannel(LOCAL_CHANNEL_PREFIX + code);
      bc.onmessage = onPacket;
      post({ t: 'hello', p });
      timer = setInterval(() => {
        if (!me) return;
        post({ t: 'hb', p: me });
        const now = Date.now();
        let changed = false;
        for (const [id, x] of peers) if (now - x.seen > timeoutMs) { peers.delete(id); changed = true; }
        if (changed) publish();
      }, hbMs);
      return new Promise((resolve) => {
        setTimeout(() => {
          if (!me) { resolve(); return; }
          if (rankIn(roster(), me.id) > (opts.maxPlayers ?? MAX_PLAYERS)) {
            h.status('full');
            leave();
          } else {
            online = true;
            h.status('online');
            publish(true);
          }
          resolve();
        }, settleMs);
      });
    },
    send(msg) {
      if (!online || !me) return;
      const env: Envelope = { f: me.id, m: msg };
      checkSize(env);
      post({ t: 'm', ...env });
    },
    onMessage: h.onMessage,
    onRoster: h.onRoster,
    onStatus: h.onStatus,
    leave,
  };
}

/* ======================= mesh: tabs + nearby devices ======================= */

type MeshPacket =
  | { t: 'hb'; o: string; s: string; n: number; p: Player; ask?: true }
  | { t: 'bye'; o: string; s: string; n: number }
  | { t: 'm'; o: string; s: string; n: number; m: WireMsg };

/** a packet before its sender stamps it */
type MeshBody = MeshPacket extends infer P ? (P extends MeshPacket ? Omit<P, 'o' | 's' | 'n'> : never) : never;

export interface MeshTransportOptions {
  /** the links to other devices (default: this room's nearby links) */
  hub?: LinkHub;
  /** also link this browser's other tabs over BroadcastChannel (default true where it exists) */
  tabs?: boolean;
  heartbeatMs?: number;
  timeoutMs?: number;
  settleMs?: number;
  /** more players than this and the newest is told 'full' (default MAX_PLAYERS; the public town allows more) */
  maxPlayers?: number;
}

/** This browser's other tabs as one link: whatever one tab posts, every other tab gets. */
function tabsLink(code: string): MeshLink | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const bc = new BroadcastChannel(MESH_CHANNEL_PREFIX + code);
  const link: MeshLink = {
    send(d) { try { bc.postMessage(d); } catch { /* closed */ } },
    onData: null,
    onClose: null,
    close() { bc.close(); },
  };
  bc.onmessage = (e) => { if (typeof e.data === 'string') link.onData?.(e.data); };
  return link;
}

/**
 * A room over every direct link this device has: this browser's other tabs and nearby devices (WebRTC, no
 * internet needed). Each device passes on what it hears to its other links, so a phone linked only to the
 * room's tablet still sees, and is seen by, every other phone and tab. Every packet carries its sender's
 * own number and is passed on once; heartbeats make the roster, and a player who goes quiet is dropped.
 */
export function createMeshTransport(code: string, opts: MeshTransportOptions = {}): Transport {
  const h = hooks();
  const hbMs = opts.heartbeatMs ?? LOCAL_HEARTBEAT_MS;
  const timeoutMs = opts.timeoutMs ?? LOCAL_PRESENCE_TIMEOUT_MS;
  const settleMs = opts.settleMs ?? Math.min(500, hbMs);
  const hub = opts.hub ?? nearbyHub(code);
  const session = Math.random().toString(36).slice(2, 10);
  let me: Player | null = null;
  let online = false;
  let n = 0;
  let lastKey = '';
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopLinks = () => {};
  const tabs = opts.tabs === false ? null : tabsLink(code);
  const links = new Set<MeshLink>();
  const peers = new Map<string, { p: Player; seen: number }>();
  const seen = new Map<string, { s: string; got: Set<number> }>();

  const roster = (): Player[] => (me ? [me, ...[...peers.values()].map((x) => x.p)] : []);
  const publish = (force = false) => {
    if (!online) return;
    const list = roster();
    const key = joinOrder(list).map((p) => `${p.id}|${p.name}|${p.role}`).join(',');
    if (!force && key === lastKey) return;
    lastKey = key;
    h.roster(list);
  };
  /** true the first time this packet arrives */
  const fresh = (o: string, s: string, num: number) => {
    let e = seen.get(o);
    if (!e || e.s !== s) { e = { s, got: new Set() }; seen.set(o, e); } // a new session of that player
    if (e.got.has(num)) return false;
    e.got.add(num);
    if (e.got.size > 800) { const keep = [...e.got].slice(-400); e.got = new Set(keep); }
    return true;
  };
  const sendAll = (data: string, except?: MeshLink) => { for (const l of links) if (l !== except) l.send(data); };
  const emit = (pk: MeshBody) => {
    if (!me) return;
    const full = { ...pk, o: me.id, s: session, n: ++n } as MeshPacket;
    fresh(me.id, session, full.n);
    sendAll(JSON.stringify(full));
  };
  const heartbeat = (ask = false) => { if (me) emit(ask ? { t: 'hb', p: me, ask: true } : { t: 'hb', p: me }); };

  const onData = (from: MeshLink) => (data: string) => {
    if (!me) return;
    let pk: MeshPacket;
    try { pk = JSON.parse(data) as MeshPacket; } catch { return; }
    if (!pk || typeof pk !== 'object' || typeof pk.o !== 'string' || typeof pk.s !== 'string' || typeof pk.n !== 'number') return;
    if (pk.o === me.id || !fresh(pk.o, pk.s, pk.n)) return;
    sendAll(data, from); // pass it on to everyone else this device can reach
    if (pk.t === 'hb') {
      const p = sanitizePlayer(pk.p);
      if (p && p.id === pk.o) { peers.set(p.id, { p, seen: Date.now() }); publish(); }
      if (pk.ask) heartbeat();
    } else if (pk.t === 'bye') {
      if (peers.delete(pk.o)) publish();
    } else if (pk.t === 'm' && online) {
      const e = readEnvelope({ f: pk.o, m: pk.m });
      if (e) h.msg(e.msg, e.from);
    }
  };
  const attach = (l: MeshLink) => {
    if (links.has(l)) return;
    links.add(l);
    l.onData = onData(l);
    const prev = l.onClose;
    l.onClose = () => { links.delete(l); prev?.(); };
    if (me) heartbeat(true); // say hello on the new link (and hear who's there)
  };

  function leave() {
    if (me) emit({ t: 'bye' });
    me = null;
    online = false;
    clearInterval(timer);
    stopLinks();
    h.off();
    tabs?.close();
    links.clear();
    peers.clear();
  }

  return {
    join(p) {
      me = p;
      if (!tabs && typeof RTCPeerConnection === 'undefined' && !opts.hub) { h.status('offline'); return Promise.resolve(); }
      h.status('connecting');
      if (tabs) attach(tabs);
      for (const l of hub.links()) attach(l);
      stopLinks = hub.onLink(attach);
      heartbeat(true);
      timer = setInterval(() => {
        if (!me) return;
        heartbeat();
        const now = Date.now();
        let changed = false;
        for (const [id, x] of peers) if (now - x.seen > timeoutMs) { peers.delete(id); changed = true; }
        if (changed) publish();
      }, hbMs);
      return new Promise((resolve) => {
        setTimeout(() => {
          if (!me) { resolve(); return; }
          if (rankIn(roster(), me.id) > (opts.maxPlayers ?? MAX_PLAYERS)) {
            h.status('full');
            leave();
          } else {
            online = true;
            h.status('online');
            publish(true);
          }
          resolve();
        }, settleMs);
      });
    },
    send(msg) {
      if (!online || !me) return;
      checkSize({ f: me.id, m: msg });
      emit({ t: 'm', m: msg });
    },
    onMessage: h.onMessage,
    onRoster: h.onRoster,
    onStatus: h.onStatus,
    leave,
  };
}

/* ======================= several at once ======================= */

/** Which of a combined transport's links are up, in the order they were given. */
export type LinkStatus = TransportStatus[];

/**
 * One room over several transports at once, e.g. the online server and the other tabs of this browser: two
 * tabs and a friend's phone are all in the same room, and the tabs still find each other when the server
 * can't be reached. Every message goes out on every link with a sequence number; a copy that already
 * arrived over another link is dropped. The roster is everyone any link sees. Online while any link is.
 */
export function createMultiTransport(parts: Transport[], onLinks?: (links: LinkStatus) => void): Transport {
  const h = hooks();
  const statuses: TransportStatus[] = parts.map(() => 'connecting');
  const rosters: Player[][] = parts.map(() => []);
  const seen = new Map<string, Set<number>>();
  let seq = 0;
  let me: Player | null = null;
  let left = false;

  const overall = (): TransportStatus =>
    statuses.includes('online') ? 'online' : statuses.includes('connecting') ? 'connecting' : statuses.includes('full') ? 'full' : 'offline';
  const pushRoster = () => {
    if (left || overall() !== 'online') return;
    const all = new Map<string, Player>();
    rosters.forEach((r, i) => { if (statuses[i] === 'online') for (const p of r) if (!all.has(p.id)) all.set(p.id, p); });
    if (me && !all.has(me.id)) all.set(me.id, me);
    h.roster([...all.values()]);
  };
  /** true the first time (from, q) arrives */
  const fresh = (from: string, q: number) => {
    let s = seen.get(from);
    if (!s) { s = new Set(); seen.set(from, s); }
    if (s.has(q)) return false;
    s.add(q);
    if (s.size > 600) { const keep = [...s].slice(-300); s.clear(); keep.forEach((x) => s!.add(x)); }
    return true;
  };

  parts.forEach((t, i) => {
    t.onStatus((st) => {
      if (left) return;
      statuses[i] = st;
      if (st !== 'online') rosters[i] = [];
      onLinks?.([...statuses]);
      h.status(overall());
      pushRoster();
    });
    t.onRoster((r) => { if (left) return; rosters[i] = r; pushRoster(); });
    t.onMessage((raw, from) => {
      if (left) return;
      const q = (raw as { _q?: unknown })._q;
      if (typeof q === 'number') {
        if (!fresh(from, q)) return;
        const { _q: _drop, ...msg } = raw as WireMsg & { _q?: number };
        h.msg(msg as WireMsg, from);
      } else h.msg(raw, from);
    });
  });

  return {
    async join(p) {
      me = p;
      h.status('connecting');
      await Promise.all(parts.map((t) => t.join(p)));
    },
    send(msg) {
      if (left) return;
      const out = { ...msg, _q: ++seq } as unknown as WireMsg;
      parts.forEach((t, i) => { if (statuses[i] === 'online') t.send(out); });
    },
    onMessage: h.onMessage,
    onRoster: h.onRoster,
    onStatus: h.onStatus,
    leave() {
      left = true;
      h.off();
      for (const t of parts) t.leave();
    },
  };
}

/** The room as players join it: online (other devices), plus this browser's other tabs and nearby devices. */
export function createRoomTransport(code: string, onLinks?: (links: LinkStatus) => void): Transport {
  return createMultiTransport([createSupabaseTransport(code), createMeshTransport(code)], onLinks);
}

/* ======================= in-memory (tests) ======================= */

export interface MemoryHub {
  /** A new transport linked to every other transport of this hub in the same room code. */
  create(code?: string): Transport;
  /** Every message sent through the hub (JSON size in bytes, sender, message), oldest first. */
  readonly log: { code: string; from: string; bytes: number; msg: WireMsg; at: number }[];
  /** Cut a player off abruptly (as if their tab crashed): the others see them leave. */
  drop(playerId: string): void;
}

export interface MemoryHubOptions {
  /** delivery delay in ms (default 0: next macrotask, in send order) */
  latencyMs?: number;
  /** room size (default MAX_PLAYERS) */
  maxPlayers?: number;
}

/**
 * Linked in-memory transports for unit tests. Delivery is asynchronous (setTimeout) and in order, and every
 * message goes through JSON like on the real wire. Works with vitest fake timers.
 */
export function createMemoryHub(opts: MemoryHubOptions = {}): MemoryHub {
  interface Member { code: string; me: Player; h: ReturnType<typeof hooks> }
  const members = new Map<string, Member>();
  const queue: (() => void)[] = [];
  let scheduled = false;
  const log: MemoryHub['log'] = [];

  const drain = () => {
    scheduled = false;
    while (queue.length) queue.shift()!();
  };
  const later = (fn: () => void) => {
    queue.push(fn);
    if (!scheduled) { scheduled = true; setTimeout(drain, opts.latencyMs ?? 0); }
  };
  const inRoom = (code: string) => [...members.values()].filter((m) => m.code === code);
  const publishRoster = (code: string) => {
    later(() => {
      const list = inRoom(code);
      const players = list.map((m) => ({ ...m.me }));
      for (const m of list) if (members.get(m.me.id) === m) m.h.roster(players.map((p) => ({ ...p })));
    });
  };
  const remove = (id: string) => {
    const m = members.get(id);
    if (!m) return;
    members.delete(id);
    m.h.off();
    publishRoster(m.code);
  };

  return {
    log,
    drop: remove,
    create(code = 'TEST') {
      const h = hooks();
      let self: Member | null = null;
      return {
        join(me) {
          h.status('connecting');
          return new Promise<void>((resolve) => later(() => {
            if (inRoom(code).length >= (opts.maxPlayers ?? MAX_PLAYERS)) { h.status('full'); resolve(); return; }
            self = { code, me: { ...me }, h };
            members.set(me.id, self);
            h.status('online');
            publishRoster(code);
            resolve();
          }));
        },
        send(msg) {
          if (!self || members.get(self.me.id) !== self) return;
          const from = self.me.id;
          const json = JSON.stringify({ f: from, m: msg });
          log.push({ code, from, bytes: new TextEncoder().encode(json).length, msg: JSON.parse(json).m as WireMsg, at: Date.now() });
          for (const m of inRoom(code)) {
            if (m.me.id === from) continue;
            later(() => {
              if (members.get(m.me.id) !== m) return;
              const e = readEnvelope(JSON.parse(json));
              if (e) m.h.msg(e.msg, e.from);
            });
          }
        },
        onMessage: h.onMessage,
        onRoster: h.onRoster,
        onStatus: h.onStatus,
        leave() {
          if (self) remove(self.me.id);
          self = null;
          h.off();
        },
      };
    },
  };
}
