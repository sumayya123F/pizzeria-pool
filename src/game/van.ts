// The ice cream van: drive around Slice Street, stop, beep the horn, and people come out of their houses (or
// gather at busy spots like the beach, the park and the school gates) and queue at the van window. Phone orders
// come in too: drive to that house and they come out to collect. Pure logic only: no drawing, no React, no map.
// The map hands in houses and spots as plain points, and the order a customer wants is made elsewhere from
// `orderSeed`, so this file doesn't depend on the town layout or the ice cream recipes.
import type { Rnd } from '../lib/svg';

export interface Pt { x: number; y: number }
export interface VanHouse { id: string; door: Pt; label?: string }
export type SpotKind = 'beach' | 'park' | 'school' | 'pitch' | 'pool';
/** A busy place: `at` is where to park (on the road), `from` where its crowd walks over from (defaults to `at`). */
export interface VanSpot { id: string; kind: SpotKind; at: Pt; label: string; from?: Pt }
export type Heat = 'mild' | 'warm' | 'hot';

export type WalkerState = 'coming' | 'queue' | 'happy' | 'sad';
export interface Walker {
  id: number;
  /** where they came from, and where they walk back to */
  home: Pt;
  houseId?: string;
  spotId?: string;
  x: number;
  y: number;
  state: WalkerState;
  /** tiles per second */
  speed: number;
  /** seconds left in the queue before they give up */
  patience: number;
  maxPatience: number;
  /** stable number the order and the look are made from */
  orderSeed: number;
  /** came out for a phone order: served first */
  phone?: boolean;
  /** a child of the walker in front (families come out together) */
  withId?: number;
}

export interface PhoneOrder { id: number; houseId: string; label: string; orderSeed: number; at: number; deadline: number; done?: 'delivered' | 'late' }

export interface VanState {
  /** seconds since the van set off */
  t: number;
  van: Pt;
  /** which way the van points (map heading, radians: 0 = +x, PI/2 = +y); the serving hatch is on its right */
  a: number;
  /** the van is parked (people only queue at a parked van) */
  parked: boolean;
  heat: Heat;
  /** servings left, by flavour id */
  stock: Record<string, number>;
  walkers: Walker[];
  /** walker ids, front of the queue first */
  queue: number[];
  /** house id → when someone last came out (each house rests for a while after) */
  rested: Record<string, number>;
  /** spot id → when a crowd last came from it */
  spotRested: Record<string, number>;
  lastBeep: number;
  phone: PhoneOrder[];
  served: number;
  sad: number;
  earned: number;
  nextId: number;
}

export const ROUND_S = 240; // a van round: 10am to 7pm in 4 minutes
export const OPEN_H = 10;
export const CLOSE_H = 19;
export const BEEP_R = 9; // houses whose front door is this close hear the horn
export const SPOT_R = 5; // park this close to a busy spot to serve its crowd
export const WINDOW_R = 1.1; // close enough to the van window to join the queue
export const GIVE_UP_R = 16; // the van drove this far away from someone walking to it
export const BEEP_GAP = 1.5;
export const HOUSE_REST = 75;
export const SPOT_REST = 45;
export const DELIVER_R = 3.5;
export const QUEUE_PATIENCE = 40;

const HEAT: Record<Heat, number> = { mild: 0.7, warm: 1, hot: 1.35 };
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function hourAt(t: number): number {
  return OPEN_H + (Math.min(Math.max(t, 0), ROUND_S) / ROUND_S) * (CLOSE_H - OPEN_H);
}
export function clockLabel(t: number): string {
  const h = hourAt(t), hh = Math.floor(h), mm = Math.floor((h - hh) * 60 / 15) * 15;
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`;
}
export const roundOver = (s: VanState) => s.t >= ROUND_S;

/** How keen people at home are, 0..1, by time of day: a lunchtime bump and a big after-school afternoon. */
export function homeDemand(hour: number): number {
  const lunch = Math.exp(-((hour - 12.5) ** 2) / 1.5) * 0.35;
  const afternoon = Math.exp(-((hour - 16) ** 2) / 3) * 0.6;
  return Math.min(1, 0.25 + lunch + afternoon);
}

/** How big a crowd a busy spot has, in people, by time of day. */
export function spotCrowd(kind: SpotKind, hour: number): number {
  const bump = (peak: number, width: number, size: number) => size * Math.exp(-((hour - peak) ** 2) / width);
  switch (kind) {
    case 'school': return Math.round(bump(15.25, 0.35, 7) + bump(12.25, 0.15, 3)); // home time, a little at lunch
    case 'beach': return Math.round(bump(14, 6, 6));
    case 'park': return Math.round(1 + bump(15, 5, 4));
    case 'pitch': return Math.round(bump(17.5, 1.2, 5)); // after-school matches
    case 'pool': return Math.round(bump(13.5, 4, 4));
  }
}

export function newVan(stock: Record<string, number>, opts: { at: Pt; a?: number; heat?: Heat } ): VanState {
  return { t: 0, van: { ...opts.at }, a: opts.a ?? 0, parked: false, heat: opts.heat ?? 'warm', stock: { ...stock }, walkers: [], queue: [], rested: {}, spotRested: {}, lastBeep: -99, phone: [], served: 0, sad: 0, earned: 0, nextId: 1 };
}

export const servingsLeft = (s: VanState) => Object.values(s.stock).reduce((a, n) => a + Math.max(0, n), 0);
export const soldOut = (s: VanState) => servingsLeft(s) <= 0;

function walker(s: VanState, home: Pt, rnd: Rnd, extra: Partial<Walker>): Walker {
  const w: Walker = {
    id: s.nextId++, home: { ...home }, x: home.x + (rnd() - 0.5) * 0.6, y: home.y + (rnd() - 0.5) * 0.6, state: 'coming',
    speed: 1.6 + rnd() * 1.2, patience: QUEUE_PATIENCE + rnd() * 15, maxPatience: 0, orderSeed: Math.floor(rnd() * 1e9), ...extra,
  };
  w.maxPatience = w.patience;
  return w;
}

export interface BeepResult { s: VanState; came: number; why?: 'too-soon' | 'sold-out' | 'closed' | 'nobody' }

/**
 * Beep the horn. Houses close enough (and not asked recently) may send someone out, more on hot afternoons
 * and from nearer houses; sometimes a whole family. A parked van at a busy spot also brings its crowd over.
 */
export function beep(s0: VanState, houses: VanHouse[], spots: VanSpot[], rnd: Rnd): BeepResult {
  if (roundOver(s0)) return { s: s0, came: 0, why: 'closed' };
  if (soldOut(s0)) return { s: s0, came: 0, why: 'sold-out' };
  if (s0.t - s0.lastBeep < BEEP_GAP) return { s: s0, came: 0, why: 'too-soon' };
  const s: VanState = { ...s0, lastBeep: s0.t, walkers: [...s0.walkers], rested: { ...s0.rested }, spotRested: { ...s0.spotRested } };
  const hour = hourAt(s.t);
  const keen = homeDemand(hour) * HEAT[s.heat];
  let came = 0;
  for (const h of houses) {
    const d = dist(h.door, s.van);
    if (d > BEEP_R) continue;
    if (s.t - (s.rested[h.id] ?? -1e9) < HOUSE_REST) continue;
    const chance = keen * (1 - (d / BEEP_R) * 0.55);
    if (rnd() >= chance) continue;
    s.rested[h.id] = s.t;
    const family = rnd() < 0.3 ? 2 + Math.floor(rnd() * 2) : 1;
    let lead: Walker | undefined;
    for (let i = 0; i < family; i++) {
      const w = walker(s, h.door, rnd, { houseId: h.id, withId: lead?.id });
      if (lead) w.speed = lead.speed;
      lead ??= w;
      s.walkers.push(w);
      came++;
    }
  }
  if (s.parked) {
    for (const sp of spots) {
      if (dist(sp.at, s.van) > SPOT_R) continue;
      if (s.t - (s.spotRested[sp.id] ?? -1e9) < SPOT_REST) continue;
      const n = Math.round(spotCrowd(sp.kind, hour) * HEAT[s.heat]);
      if (n <= 0) continue;
      s.spotRested[sp.id] = s.t;
      for (let i = 0; i < n; i++) {
        const a = rnd() * Math.PI * 2, r = 1 + rnd() * 2.5, c = sp.from ?? sp.at;
        s.walkers.push(walker(s, { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }, rnd, { spotId: sp.id }));
        came++;
      }
    }
  }
  return { s, came, why: came ? undefined : 'nobody' };
}

/** Where people stand to be served: beside the serving hatch, on the van's right (the pavement side), a little behind the cab. */
export function windowAt(s: VanState): Pt {
  const fx = Math.cos(s.a), fy = Math.sin(s.a);
  return { x: s.van.x - fy * WINDOW_OUT - fx * 0.15, y: s.van.y + fx * WINDOW_OUT - fy * 0.15 };
}
/** Where the i-th person in the queue stands: a line from the hatch back along the van's side. */
export function queueSpot(s: VanState, i: number): Pt {
  const w = windowAt(s), fx = Math.cos(s.a), fy = Math.sin(s.a), out = 0.12 * (i % 2);
  return { x: w.x - fx * QUEUE_GAP * i - fy * out, y: w.y - fy * QUEUE_GAP * i + fx * out };
}
export const WINDOW_OUT = 0.6;
export const QUEUE_GAP = 0.5;

/** Move the van (from the driving view). Moving un-parks it. `a` is its heading (kept if left out). */
export function moveVan(s: VanState, at: Pt, parked: boolean, a = s.a): VanState {
  return { ...s, van: { ...at }, parked, a };
}

/**
 * Time passes: people walk to the parked van (or keep following a slow one), join the queue, lose patience
 * while they wait, and walk home happy or sad. A van that drives off leaves its queue behind, sad.
 */
export function step(s0: VanState, dt: number, rnd: Rnd, houses: VanHouse[] = []): VanState {
  const s: VanState = { ...s0, t: s0.t + dt, walkers: s0.walkers.map((w) => ({ ...w })), queue: [...s0.queue], phone: s0.phone.map((p) => ({ ...p })) };
  const win = windowAt(s);
  const toward = (w: Walker, p: Pt) => {
    const d = dist(w, p);
    if (d < 1e-6) return 0;
    const k = Math.min(1, (w.speed * dt) / d);
    w.x += (p.x - w.x) * k; w.y += (p.y - w.y) * k;
    return dist(w, p);
  };
  const leave = (w: Walker, how: 'happy' | 'sad') => {
    if (how === 'sad' && w.state !== 'sad') s.sad++;
    w.state = how;
    s.queue = s.queue.filter((id) => id !== w.id);
  };
  for (const w of s.walkers) {
    if (w.state === 'coming') {
      if (dist(w.home, s.van) > GIVE_UP_R || roundOver(s)) { leave(w, 'sad'); continue; }
      const left = toward(w, win);
      if (left <= WINDOW_R && s.parked) {
        w.state = 'queue';
        // phone customers and families stick together near the front
        const fam = w.withId ?? w.id;
        let last = -1;
        s.queue.forEach((id, i) => { const x = s.walkers.find((y) => y.id === id); if (x && (x.withId ?? x.id) === fam) last = i; });
        const at = w.phone ? s.queue.filter((id) => s.walkers.find((x) => x.id === id)?.phone).length : last >= 0 ? last + 1 : s.queue.length;
        s.queue.splice(at, 0, w.id);
      }
    } else if (w.state === 'queue') {
      if (!s.parked || roundOver(s)) { leave(w, 'sad'); continue; }
      w.patience -= dt;
      if (w.patience <= 0) { leave(w, 'sad'); continue; }
      // shuffle into line behind the window
      toward(w, queueSpot(s, s.queue.indexOf(w.id)));
    } else if (toward(w, w.home) < 0.2) {
      w.x = NaN; // home: removed below
    }
  }
  s.walkers = s.walkers.filter((w) => !Number.isNaN(w.x));
  // phone orders: ring now and then (more in the afternoon), deliver by driving to the house
  if (houses.length && !roundOver(s) && rnd() < dt * 0.025 * homeDemand(hourAt(s.t)) * HEAT[s.heat] && s.phone.filter((p) => !p.done).length < 2) {
    const h = houses[Math.floor(rnd() * houses.length)];
    if (!s.phone.some((p) => !p.done && p.houseId === h.id)) {
      s.phone.push({ id: s.nextId++, houseId: h.id, label: h.label ?? h.id, orderSeed: Math.floor(rnd() * 1e9), at: s.t, deadline: s.t + 60 });
    }
  }
  for (const p of s.phone) {
    if (p.done) continue;
    if (s.t > p.deadline) { p.done = 'late'; s.sad++; continue; }
    const h = houses.find((x) => x.id === p.houseId);
    if (h && s.parked && dist(h.door, s.van) <= DELIVER_R) {
      p.done = 'delivered';
      s.walkers.push(walker(s, h.door, rnd, { houseId: h.id, phone: true, orderSeed: p.orderSeed, patience: QUEUE_PATIENCE * 2 }));
    }
  }
  return s;
}

export const front = (s: VanState): Walker | undefined => s.walkers.find((w) => w.id === s.queue[0]);

/** Has the van got the servings this order needs (flavour id → scoops)? */
export function canServe(s: VanState, need: Record<string, number>): boolean {
  return Object.entries(need).every(([id, n]) => (s.stock[id] ?? 0) >= n);
}

/**
 * Hand the front customer their ice cream. `need` is what it used from the van's tubs; `pay` is the price
 * plus tip the shop's grading worked out. Unhappy service (0 stars) still empties the tubs but earns nothing.
 */
export function serveFront(s0: VanState, need: Record<string, number>, pay: number, stars: number): VanState {
  const w = front(s0);
  if (!w || !canServe(s0, need)) return s0;
  const stock = { ...s0.stock };
  for (const [id, n] of Object.entries(need)) stock[id] = (stock[id] ?? 0) - n;
  const happy = stars > 0;
  return {
    ...s0, stock, queue: s0.queue.slice(1), served: s0.served + 1, sad: s0.sad + (happy ? 0 : 1), earned: s0.earned + (happy ? Math.max(0, pay) : 0),
    walkers: s0.walkers.map((x) => (x.id === w.id ? { ...x, state: happy ? 'happy' : 'sad' } : x)),
  };
}

/** Tell the front customer "sorry, sold out of that" (they leave sad, no tubs used). */
export function turnAway(s0: VanState): VanState {
  const w = front(s0);
  if (!w) return s0;
  return { ...s0, queue: s0.queue.slice(1), sad: s0.sad + 1, walkers: s0.walkers.map((x) => (x.id === w.id ? { ...x, state: 'sad' } : x)) };
}
