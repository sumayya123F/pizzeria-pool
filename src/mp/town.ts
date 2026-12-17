// The public town: whoever is out in town (driving round, or in a shop) is in one shared channel, with no room
// code and no menu, and sees everyone else's car with their name over it. Only what's needed goes out: your name,
// your car's look (model, paint, roof sign, logo), where it is and which place you went into. Nothing else from
// the save. Online over Supabase Realtime, plus this browser's other tabs and friends' devices linked nearby (same
// wifi, no internet needed: mp/nearby.ts), so with no internet you still see the friends you've linked up with.
// "Show me in town" (on by default) can be switched off: then this device doesn't join at all.
import { lsGet, lsSet } from '../lib/storage';
import { uid } from '../lib/scatter';
import { starRude } from '../lib/rude';
import { account } from '../state/account';
import { NAME_MAX } from './config';
import { createDriverBook, packDrive, unpackDrive, type DriveState, type RemoteDriver } from './drivers';
import type { ClassMsg, Player, RideMsg, RideWord, TransportStatus, UseMsg, UseWord, WalkMsg, WireMsg } from './protocol';
import type { Look } from '../game/shop';
import { sanitizeName, uniqueNames } from './room';
import { createMeshTransport, createMultiTransport, createSupabaseTransport, type Transport } from './transport';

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

/** Walking inside a place: a walk update at most this often while moving, and while standing still. */
export const WALK_MS = 150;
export const WALK_STILL_MS = 1500;
/** Someone who hasn't said where they are for this long has gone. */
const WALK_GONE_MS = 6000;
/** At most one chat line this often, this long, and the last this many kept. */
export const CHAT_GAP_MS = 1200;
export const CHAT_MAX = 160;
const CHAT_KEEP = 60;

/** Someone else walking in the same place as you. */
export interface TownWalker { id: string; name: string; x: number; z: number; yaw: number; moving: boolean; look: Look; at: number }
/** A line in the town chat. */
/** A classmate in a class game race: their score, and when (on my clock) their race starts. */
export interface ClassRacer { id: string; name: string; game: string; score: number; race?: string; start?: number; done: boolean; at: number }
/** A classmate who's quiet this long has left. */
export const CLASS_GONE_MS = 6000;

export interface ChatLine { id: string; from: string; name: string; text: string; at: number; me: boolean }

const HEX = /^[0-9a-f]{6}$/i;
const DEFAULT_LOOK: Look = { skin: '#E8B48F', hair: '#2B2118', hairStyle: 0, shirt: '#FFFFFF' };
/** "e8b48f.2b2118.0.ffffff" for a look. */
export function packLook(l: Look): string {
  return [l.skin, l.hair, String(l.hairStyle), l.shirt].map((v) => v.replace('#', '').toLowerCase()).join('.');
}
export function unpackLook(v: unknown): Look {
  if (typeof v !== 'string') return DEFAULT_LOOK;
  const [skin, hair, st, shirt] = v.split('.');
  if (!HEX.test(skin ?? '') || !HEX.test(hair ?? '') || !HEX.test(shirt ?? '')) return DEFAULT_LOOK;
  const n = Number(st);
  return { skin: '#' + skin, hair: '#' + hair, hairStyle: (n === 1 || n === 2 || n === 3 ? n : 0), shirt: '#' + shirt };
}
export function packWalk(scene: string, w: { x: number; z: number; yaw: number; moving: boolean; look: Look }): WalkMsg {
  const turn = Math.round(((((w.yaw / (Math.PI * 2)) % 1) + 1) % 1) * 1024) % 1024;
  return { k: 'wlk', s: scene, p: [Math.round(w.x * 100), Math.round(w.z * 100), turn, w.moving ? 1 : 0], l: packLook(w.look) };
}
export function unpackWalk(m: WalkMsg): { scene: string; x: number; z: number; yaw: number; moving: boolean; look: Look } | null {
  if (!m.s || !m.p || m.p.length !== 4) return null;
  const [x, z, t, mv] = m.p;
  if (Math.abs(x) > 100000 || Math.abs(z) > 100000) return null;
  return { scene: m.s, x: x / 100, z: z / 100, yaw: ((t % 1024) / 1024) * Math.PI * 2, moving: mv === 1, look: unpackLook(m.l) };
}

export interface TownLink {
  /** Be in town while the returned function hasn't been called (drives and visits hold it). */
  hold(): () => void;
  /** Where I am: driving (`place` absent) or parked outside a place I went into. */
  report(s: { x: number; y: number; a: number; v: number; look: TownLook; place?: string; honk?: number }): void;
  /** Everyone else in town, nearest first (at most TOWN_SHOWN when `near` is given). */
  cars(now?: number, near?: { x: number; y: number }): TownCar[];
  /** How many others are in town. */
  count(): number;
  /** How many others can hear the town chat: everyone connected, out driving or not. */
  people(): number;
  status(): TransportStatus | 'hidden';
  /** "Show me in town" */
  setShown(on: boolean): void;
  shown(): boolean;
  /** Something changed (who's in town, the status, the setting). */
  subscribe(cb: () => void): () => void;
  /** A car honked (its id). */
  onHonk(cb: (id: string) => void): () => void;
  /** Where I'm walking inside a place ('market', 'house:<id>'); call every frame, it sends only now and then. */
  walk(scene: string, w: { x: number; z: number; yaw: number; moving: boolean; look: Look }): void;
  /** I left the place I was walking in. */
  walkOff(): void;
  /** Everyone else walking in this place. */
  walkers(scene: string, now?: number): TownWalker[];
  /** Say something in the town chat. False if it couldn't go (not in town, too fast, empty). */
  say(text: string): boolean;
  /** The town chat so far (since you came out into town), oldest first. */
  chat(): readonly ChatLine[];
  /** A new chat line arrived (or you said one). */
  onChat(cb: (line: ChatLine) => void): () => void;
  /** Tell the class where I am in a class game (`starts`: ms until the race I'm starting/in begins). */
  classSend(game: string, m: { score: number; race?: string; starts?: number; done?: boolean }): void;
  /** I left the class game. */
  classOff(): void;
  /** Everyone else in this class game. */
  classmates(game: string, now?: number): ClassRacer[];
  /** My id in town ('' before I've joined). */
  id(): string;
  /** Their name, while they're in town (driving, in a shop, at home or just connected). */
  nameOf(id: string): string | undefined;
  /** A ride message for one player (src/mp/rides.ts). False if it couldn't go. */
  rideSend(to: string, t: RideWord, place?: string): boolean;
  /** Someone sent me a ride message. */
  onRide(cb: (from: string, m: RideMsg) => void): () => void;
  /** Asking to use something in a friend's house, or answering (one player). False if it couldn't go. */
  useSend(to: string, t: UseWord, spot: string): boolean;
  /** Someone sent me a message about using something in a house. */
  onUse(cb: (from: string, m: UseMsg) => void): () => void;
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
  const chatCbs = new Set<(l: ChatLine) => void>();
  const rideCbs = new Set<(from: string, m: RideMsg) => void>();
  const useCbs = new Set<(from: string, m: UseMsg) => void>();
  let lines: ChatLine[] = [];
  let lastSaid = -Infinity;
  let walkers = new Map<string, TownWalker>();
  let racers = new Map<string, ClassRacer>();
  let inClass = false;
  let lastWalk = { at: -Infinity, scene: '', moving: false };
  const addLine = (l: ChatLine) => {
    lines = [...lines, l].slice(-CHAT_KEEP);
    chatCbs.forEach((f) => f(l));
    changed();
  };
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
      createMeshTransport(TOWN_CODE, { maxPlayers: TOWN_MAX }),
    ]);
    tr = t;
    status = 'connecting';
    t.onStatus((s) => { if (tr === t) { status = s; changed(); } });
    t.onRoster((list) => {
      if (tr !== t) return;
      // someone new: tell them where I am at the next report, not up to TOWN_PARKED_MS later
      if (list.some((p) => p.id !== meId && !names.has(p.id))) { last.at = -Infinity; lastWalk.at = -Infinity; }
      const ids = new Set(list.map((p) => p.id));
      for (const id of walkers.keys()) if (!ids.has(id)) walkers.delete(id);
      names = uniqueNames(list);
      for (const [id, n] of names) names.set(id, starRude(sanitizeName(n)));
      changed();
    });
    t.onMessage((msg: WireMsg, from) => {
      if (tr !== t || from === meId) return;
      if (msg.k === 'tsay') {
        const text = starRude(msg.text.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX));
        if (text) addLine({ id: uid('c'), from, name: names.get(from) ?? 'Someone', text, at: now(), me: false });
        return;
      }
      if (msg.k === 'ride') {
        if (msg.to === meId) rideCbs.forEach((f) => f(from, msg));
        return;
      }
      if (msg.k === 'use') {
        if (msg.to === meId) useCbs.forEach((f) => f(from, msg));
        return;
      }
      if (msg.k === 'cls') {
        if (msg.off) { if (racers.delete(from)) changed(); return; }
        const was = racers.get(from);
        const race = msg.r;
        // their start time on my clock: worked out once, when I first hear of their race
        const start = race === undefined ? undefined : was?.race === race && was.start !== undefined ? was.start : now() + (msg.c ?? 0);
        racers.set(from, { id: from, name: names.get(from) ?? 'Someone', game: msg.g!, score: msg.s!, race, start, done: msg.d === 1, at: now() });
        changed();
        return;
      }
      if (msg.k === 'wlk') {
        if (msg.off) { if (walkers.delete(from)) changed(); return; }
        const w = unpackWalk(msg);
        if (!w) return;
        const fresh = !walkers.has(from);
        walkers.set(from, { id: from, name: names.get(from) ?? 'Someone', x: w.x, z: w.z, yaw: w.yaw, moving: w.moving, look: w.look, at: now(), scene: w.scene } as TownWalker & { scene: string });
        if (fresh) changed();
        return;
      }
      if (msg.k !== 'drv') return;
      if (msg.off) { book.remove(from); changed(); return; }
      const s = unpackDrive(msg);
      if (!s || s === 'off') return;
      const fresh = !book.latest(from);
      if (book.push(from, s, now()).honked) honkCbs.forEach((f) => f(from));
      if (fresh) changed();
    });
    last = { at: -Infinity, place: '', honk: -1 };
    lastWalk = { at: -Infinity, scene: '', moving: false };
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
    walkers = new Map();
    racers = new Map();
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
    people() { let n = 0; for (const id of names.keys()) if (id !== meId) n++; return n; },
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
    walk(scene, w) {
      if (!tr || status !== 'online') return;
      const t = now();
      const gap = w.moving ? WALK_MS : WALK_STILL_MS;
      if (t - lastWalk.at < gap && lastWalk.scene === scene && lastWalk.moving === w.moving) return;
      tr.send(packWalk(scene, w));
      lastWalk = { at: t, scene, moving: w.moving };
    },
    walkOff() {
      if (!lastWalk.scene) return;
      lastWalk = { at: -Infinity, scene: '', moving: false };
      try { tr?.send({ k: 'wlk', off: 1 }); } catch { /* gone anyway */ }
    },
    walkers(scene, t = now()) {
      const out: TownWalker[] = [];
      for (const w of walkers.values()) {
        if ((w as TownWalker & { scene: string }).scene !== scene || t - w.at > WALK_GONE_MS) continue;
        out.push({ ...w, name: names.get(w.id) ?? w.name });
      }
      return out;
    },
    say(text) {
      const clean = text.replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
      if (!clean || !tr || status !== 'online') return false;
      const t = now();
      if (t - lastSaid < CHAT_GAP_MS) return false;
      lastSaid = t;
      tr.send({ k: 'tsay', text: clean });
      addLine({ id: uid('c'), from: meId, name: 'You', text: starRude(clean), at: t, me: true });
      return true;
    },
    chat: () => lines,
    classSend(game, m) {
      if (!tr || status !== 'online') return;
      inClass = true;
      const msg: ClassMsg = { k: 'cls', g: game, s: Math.max(0, Math.min(9999, Math.floor(m.score))) };
      if (m.race) msg.r = m.race;
      if (m.starts !== undefined) msg.c = Math.max(0, Math.min(15000, Math.round(m.starts)));
      if (m.done) msg.d = 1;
      tr.send(msg);
    },
    classOff() {
      if (!inClass) return;
      inClass = false;
      try { tr?.send({ k: 'cls', off: 1 }); } catch { /* gone anyway */ }
    },
    classmates(game, t = now()) {
      const out: ClassRacer[] = [];
      for (const r of racers.values()) if (r.game === game && t - r.at <= CLASS_GONE_MS) out.push({ ...r, name: names.get(r.id) ?? r.name });
      return out;
    },
    onChat(cb) { chatCbs.add(cb); return () => { chatCbs.delete(cb); }; },
    id: () => (tr ? meId : ''),
    nameOf: (id) => (id === meId ? undefined : names.get(id)),
    rideSend(to, t, place) {
      if (!tr || status !== 'online' || !to || to === meId) return false;
      const m: RideMsg = { k: 'ride', t, to };
      if (place) m.p = place.slice(0, 40);
      tr.send(m);
      return true;
    },
    onRide(cb) { rideCbs.add(cb); return () => { rideCbs.delete(cb); }; },
    useSend(to, t, spot) {
      if (!tr || status !== 'online' || !to || to === meId) return false;
      tr.send({ k: 'use', t, to, s: spot.slice(0, 20) });
      return true;
    },
    onUse(cb) { useCbs.add(cb); return () => { useCbs.delete(cb); }; },
  };
  return link;
}

let shared: TownLink | null = null;
/** The one town link for this tab. */
export function town(): TownLink {
  shared ??= createTown();
  return shared;
}
