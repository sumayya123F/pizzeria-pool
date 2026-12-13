// The public town: whoever is out in town (driving round, or in a shop) is in one shared channel, with no room
// code and no menu, and sees everyone else's car with their name over it. Only what's needed goes out: your name,
// your car's look (model, paint, roof sign, logo), where it is and which place you went into. Nothing else from
// the save. Online over Supabase Realtime, plus this browser's other tabs; offline it just stays empty.
// "Show me in town" (on by default) can be switched off: then this device doesn't join at all.
import { lsGet, lsSet } from '../lib/storage';
import { uid } from '../lib/scatter';
import { starRude } from '../lib/rude';
import { account } from '../state/account';
import { NAME_MAX } from './config';
import { createDriverBook, packDrive, unpackDrive, type DriveState, type RemoteDriver } from './drivers';
import type { Player, TransportStatus, WireMsg } from './protocol';
import { sanitizeName, uniqueNames } from './room';
import { createLocalTransport, createMultiTransport, createSupabaseTransport, type Transport } from './transport';

/** The town's channel (pp-room-TOWN-1). Room codes never contain an O, so no room can be this. */
export const TOWN_CODE = 'TOWN-1';
/** Plenty of people may be in town; only the nearest TOWN_SHOWN are drawn. */
export const TOWN_MAX = 200;
export const TOWN_SHOWN = 12;
/** A car update at most this often while driving (5 a second)… */
export const TOWN_MS = 200;
/** …and while parked in a shop, just often enough to stay in town. */
export const TOWN_PARKED_MS = 1500;
/** Stay connected this long after the last drive or visit ends (the next one usually starts at once). */
const LINGER_MS = 4000;
const SHOW_KEY = 'pp-town-show';
const NAME_KEY = 'pp-mp-name';
const ID_KEY = 'pp-mp-id';

/** "Show me in town": on unless switched off. */
export const townShown = () => lsGet(SHOW_KEY) !== '0';

/** Your name in town: the one you use in multiplayer rooms, else your account's, else "Driver". */
export function townName(): string {
  const raw = (lsGet(NAME_KEY) || account.get().session?.user.name || '').trim().slice(0, NAME_MAX);
  return raw || 'Driver';
}

function townId(): string {
  let id = '';
  try { id = sessionStorage.getItem(ID_KEY) ?? ''; } catch { /* private mode */ }
  if (!/^[\w.:-]{1,64}$/.test(id)) {
    id = uid('p').replace(/[^\w.:-]/g, '');
    try { sessionStorage.setItem(ID_KEY, id); } catch { /* private mode */ }
  }
  return id;
}

/** My car as the town sees it. */
export interface TownLook { model: string; color: string; roof: boolean; work?: string }
/** Someone else in town, now. `place`: the stop id of where they went in. */
export interface TownCar extends RemoteDriver { name: string }

export interface TownLink {
  /** Be in town while the returned function hasn't been called (drives and visits hold it). */
  hold(): () => void;
  /** Where I am: driving (`place` absent) or parked outside a place I went into. */
  report(s: { x: number; y: number; a: number; v: number; look: TownLook; place?: string; honk?: number }): void;
  /** Everyone else in town, nearest first (at most TOWN_SHOWN when `near` is given). */
  cars(now?: number, near?: { x: number; y: number }): TownCar[];
  /** How many others are in town. */
  count(): number;
  status(): TransportStatus | 'hidden';
  /** "Show me in town" */
  setShown(on: boolean): void;
  shown(): boolean;
  /** Something changed (who's in town, the status, the setting). */
  subscribe(cb: () => void): () => void;
  /** A car honked (its id). */
  onHonk(cb: (id: string) => void): () => void;
}

export interface TownOptions {
  /** the transport (tests pass a memory hub's) */
  transport?: () => Transport;
  now?: () => number;
  me?: () => Player;
  linger?: number;
}

export function createTown(o: TownOptions = {}): TownLink {
  const now = o.now ?? Date.now;
  const book = createDriverBook();
  const subs = new Set<() => void>();
  const honkCbs = new Set<(id: string) => void>();
  let holds = 0;
  let tr: Transport | null = null;
  let status: TransportStatus = 'offline';
  let names = new Map<string, string>();
  let meId = '';
  let last = { at: -Infinity, place: '' as string | undefined, honk: -1 };
  let lingerTimer: ReturnType<typeof setTimeout> | undefined;
  const changed = () => subs.forEach((f) => f());

  const connect = () => {
    if (tr || !townShown()) return;
    const me: Player = o.me?.() ?? { id: townId(), name: townName(), role: 'customer', look: { skin: '#E8B48F', hair: '#2B2118', hairStyle: 0, shirt: '#C42F20' }, joinedAt: now() };
    meId = me.id;
    const t = o.transport?.() ?? createMultiTransport([
      createSupabaseTransport(TOWN_CODE, { maxPlayers: TOWN_MAX }),
      createLocalTransport(TOWN_CODE, { maxPlayers: TOWN_MAX }),
    ]);
    tr = t;
    status = 'connecting';
    t.onStatus((s) => { if (tr === t) { status = s; changed(); } });
    t.onRoster((list) => {
      if (tr !== t) return;
      // someone new: tell them where I am at the next report, not up to TOWN_PARKED_MS later
      if (list.some((p) => p.id !== meId && !names.has(p.id))) last.at = -Infinity;
      names = uniqueNames(list);
      for (const [id, n] of names) names.set(id, starRude(sanitizeName(n)));
      changed();
    });
    t.onMessage((msg: WireMsg, from) => {
      if (tr !== t || msg.k !== 'drv' || from === meId) return;
      if (msg.off) { book.remove(from); changed(); return; }
      const s = unpackDrive(msg);
      if (!s || s === 'off') return;
      const fresh = !book.latest(from);
      if (book.push(from, s, now()).honked) honkCbs.forEach((f) => f(from));
      if (fresh) changed();
    });
    last = { at: -Infinity, place: '', honk: -1 };
    void t.join(me);
    changed();
  };
  const disconnect = () => {
    if (!tr) return;
    try { tr.send({ k: 'drv', off: 1 }); } catch { /* going anyway */ }
    tr.leave();
    tr = null;
    status = 'offline';
    book.clear();
    names = new Map();
    changed();
  };

  const link: TownLink = {
    hold() {
      holds++;
      clearTimeout(lingerTimer);
      connect();
      let done = false;
      return () => {
        if (done) return;
        done = true;
        holds--;
        if (holds <= 0) {
          holds = 0;
          clearTimeout(lingerTimer);
          lingerTimer = setTimeout(() => { if (!holds) disconnect(); }, o.linger ?? LINGER_MS);
        }
      };
    },
    report(s) {
      if (!tr || status !== 'online') return;
      const t = now();
      const honk = s.honk ?? 0;
      const gap = s.place ? TOWN_PARKED_MS : TOWN_MS;
      if (t - last.at < gap && last.place === s.place && last.honk === honk) return;
      const state: DriveState = { x: s.x, y: s.y, a: s.a, v: s.v, model: s.look.model, color: s.look.color, roof: s.look.roof, honk, ...(s.look.work ? { work: s.look.work } : {}), ...(s.place ? { place: s.place } : {}) };
      tr.send(packDrive(state));
      last = { at: t, place: s.place, honk };
    },
    cars(t = now(), near) {
      const out: TownCar[] = [];
      for (const d of book.sample(t)) {
        const n = names.get(d.id);
        if (n && d.id !== meId) out.push({ ...d, name: n });
      }
      if (!near) return out;
      const far = (c: TownCar) => Math.hypot(c.x - near.x, c.y - near.y);
      return out.sort((a, b) => far(a) - far(b)).slice(0, TOWN_SHOWN);
    },
    count() { return link.cars().length; },
    status: () => (townShown() ? status : 'hidden'),
    setShown(on) {
      lsSet(SHOW_KEY, on ? '1' : '0');
      if (!on) disconnect();
      else if (holds) connect();
      changed();
    },
    shown: townShown,
    subscribe(cb) { subs.add(cb); return () => { subs.delete(cb); }; },
    onHonk(cb) { honkCbs.add(cb); return () => { honkCbs.delete(cb); }; },
  };
  return link;
}

let shared: TownLink | null = null;
/** The one town link for this tab. */
export function town(): TownLink {
  shared ??= createTown();
  return shared;
}
