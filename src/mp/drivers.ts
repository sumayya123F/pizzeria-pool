// Driving together: every player who is out in the car sends a tiny `drv` message about 8 times a second
// (packed here), and every other driver keeps a short buffer of them per player and shows each car a moment
// in the past, gliding between two updates (or rolling on briefly when the next one is late). Each client
// only ever moves its own car; other cars are just pictures (and soft obstacles) built from these messages.
import { DRIVE_DELAY_MS, DRIVE_EXTRAP_MS, DRIVE_TIMEOUT_MS } from './config';
import type { DriveMsg } from './protocol';

const TAU = Math.PI * 2;
/** Heading steps per turn on the wire (about a third of a degree each). */
const TURN = 1024;
/** Honks are counted mod this. */
export const HONK_MOD = 64;
/** How long a "BEEP!" shows over a car that honked (seconds). */
export const HORN_SECONDS = 1;
const MAX_COORD = 100_000;
const MAX_SPEED = 2000;
/** A jump further than this between two updates is a new start (no gliding across town). */
const TELEPORT = 400;
const KEEP = 8;

/** One player's car as it goes over the wire (map units; heading in radians; forward speed in units/s). */
export interface DriveState {
  x: number;
  y: number;
  a: number;
  v: number;
  /** the garage's car id ('hatch', 'sport'…) */
  model: string;
  /** paint, #rrggbb */
  color: string;
  /** a pizza sign on the roof */
  roof: boolean;
  /** honks so far (mod HONK_MOD) */
  honk: number;
  /** the ticket a chef is delivering */
  tid?: string;
  /** whose logo the car carries ('pizza', 'bakery'…; see Work in state/garage.ts) */
  work?: string;
  /** parked and gone into a place: its stop id ('market', 'shop:Bakery'…); the position is its bay */
  place?: string;
}

const WORK_RE = /^(none|pizza|icecream|bakery|salon|cafe)$/;
const PLACE_RE = /^[\w:.-]{1,40}$/;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clampInt = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v)));

/** The message for a car: about 60 bytes of JSON. */
export function packDrive(s: DriveState): DriveMsg {
  const turn = ((Math.round((s.a / TAU) * TURN) % TURN) + TURN) % TURN;
  const model = /^[a-z]{1,12}$/.test(s.model) ? s.model : 'hatch';
  const color = /^#[0-9a-f]{6}$/i.test(s.color) ? s.color.slice(1).toLowerCase() : 'c42f20';
  const msg: DriveMsg = {
    k: 'drv',
    p: [clampInt(s.x, -MAX_COORD, MAX_COORD), clampInt(s.y, -MAX_COORD, MAX_COORD), turn, clampInt(s.v, -MAX_SPEED, MAX_SPEED)],
    c: `${model}:${color}${s.roof ? ':r' : ''}${s.work && WORK_RE.test(s.work) ? ':' + s.work : ''}`,
    h: (((Math.round(s.honk) % HONK_MOD) + HONK_MOD) % HONK_MOD),
  };
  if (s.tid) msg.t = s.tid;
  if (s.place && PLACE_RE.test(s.place)) msg.w = s.place;
  return msg;
}

/** Read a `drv` message from anyone: the car, 'off' (they stopped driving), or null if it's not valid. */
export function unpackDrive(raw: unknown): DriveState | 'off' | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as Record<string, unknown>;
  if (m.k !== 'drv') return null;
  if (m.off === 1) return 'off';
  const p = m.p;
  if (!Array.isArray(p) || p.length !== 4 || !p.every((v) => typeof v === 'number' && Number.isInteger(v))) return null;
  const [x, y, turn, v] = p as number[];
  if (Math.abs(x) > MAX_COORD || Math.abs(y) > MAX_COORD || turn < 0 || turn >= TURN || Math.abs(v) > MAX_SPEED) return null;
  const look = typeof m.c === 'string' ? /^([a-z]{1,12}):([0-9a-f]{6})(:r)?(?::(none|pizza|icecream|bakery|salon|cafe))?$/i.exec(m.c) : null;
  const h = typeof m.h === 'number' && Number.isInteger(m.h) && m.h >= 0 && m.h < HONK_MOD ? m.h : 0;
  const s: DriveState = {
    x, y, a: wrap((turn / TURN) * TAU), v,
    model: look ? look[1].toLowerCase() : 'hatch', color: look ? '#' + look[2].toLowerCase() : '#c42f20', roof: !!look?.[3], honk: h,
  };
  if (typeof m.t === 'string' && m.t.length > 0 && m.t.length <= 40) s.tid = m.t;
  if (look?.[4]) s.work = look[4].toLowerCase();
  if (typeof m.w === 'string' && PLACE_RE.test(m.w)) s.place = m.w;
  return s;
}

/** Another player's car as it should be drawn now. */
export interface RemoteDriver {
  id: string;
  x: number;
  y: number;
  a: number;
  /** forward speed (units/s) */
  v: number;
  model: string;
  color: string;
  roof: boolean;
  tid?: string;
  work?: string;
  place?: string;
  /** seconds of "BEEP!" left (0: not honking) */
  horn: number;
}

interface Snap { at: number; x: number; y: number; a: number; v: number }
interface Track { snaps: Snap[]; last: DriveState; honkAt: number; heard: number }

export interface DriverBookOptions { delayMs?: number; extrapMs?: number; timeoutMs?: number }

/** Every other driver's recent updates, and where to draw them. Times are local ms (when an update arrived). */
export interface DriverBook {
  /** An update from `id` arrived at `at`. `honked`: it carries a new honk. */
  push(id: string, s: DriveState, at: number): { honked: boolean };
  /** `id` stopped driving (or left the room). */
  remove(id: string): void;
  /** Everyone still driving, where they are at `now` (forgets anyone silent for too long). */
  sample(now: number): RemoteDriver[];
  /** The newest update from `id`, if any. */
  latest(id: string): DriveState | null;
  clear(): void;
}

export function createDriverBook(o: DriverBookOptions = {}): DriverBook {
  const delay = o.delayMs ?? DRIVE_DELAY_MS;
  const extrap = o.extrapMs ?? DRIVE_EXTRAP_MS;
  const timeout = o.timeoutMs ?? DRIVE_TIMEOUT_MS;
  const tracks = new Map<string, Track>();

  const at = (tr: Track, t: number): Snap => {
    const S = tr.snaps;
    const last = S[S.length - 1];
    if (t >= last.at) {
      // late: keep rolling the way it was going, for a little while
      const dt = Math.min(t - last.at, extrap) / 1000;
      return { at: t, x: last.x + Math.cos(last.a) * last.v * dt, y: last.y + Math.sin(last.a) * last.v * dt, a: last.a, v: last.v };
    }
    if (t <= S[0].at) return S[0];
    let i = S.length - 1;
    while (i > 0 && S[i - 1].at > t) i--;
    const p = S[i - 1], q = S[i];
    const k = (t - p.at) / Math.max(1, q.at - p.at);
    return { at: t, x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, a: wrap(p.a + wrap(q.a - p.a) * k), v: p.v + (q.v - p.v) * k };
  };

  return {
    push(id, s, t) {
      const snap: Snap = { at: t, x: s.x, y: s.y, a: s.a, v: s.v };
      const tr = tracks.get(id);
      if (!tr) {
        tracks.set(id, { snaps: [snap], last: s, honkAt: -Infinity, heard: t });
        return { honked: false };
      }
      const prev = tr.snaps[tr.snaps.length - 1];
      if (t < prev.at) return { honked: false };          // out of order: too late to use
      if (Math.hypot(s.x - prev.x, s.y - prev.y) > TELEPORT) tr.snaps = [];
      if (tr.snaps.length && t === prev.at) tr.snaps[tr.snaps.length - 1] = snap;
      else tr.snaps.push(snap);
      if (tr.snaps.length > KEEP) tr.snaps.splice(0, tr.snaps.length - KEEP);
      const honked = s.honk !== tr.last.honk;
      if (honked) tr.honkAt = t;
      tr.last = s;
      tr.heard = t;
      return { honked };
    },
    remove(id) { tracks.delete(id); },
    sample(now) {
      const out: RemoteDriver[] = [];
      for (const [id, tr] of tracks) {
        if (now - tr.heard > timeout) { tracks.delete(id); continue; }
        const p = at(tr, now - delay);
        const L = tr.last;
        const horn = Math.max(0, HORN_SECONDS - (now - tr.honkAt) / 1000);
        out.push({ id, x: p.x, y: p.y, a: p.a, v: p.v, model: L.model, color: L.color, roof: L.roof, ...(L.tid ? { tid: L.tid } : {}), ...(L.work ? { work: L.work } : {}), ...(L.place ? { place: L.place } : {}), horn });
      }
      return out;
    },
    latest: (id) => tracks.get(id)?.last ?? null,
    clear: () => tracks.clear(),
  };
}
