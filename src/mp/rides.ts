// Rides between players out in town: give someone a lift in your car, or ask someone driving for one.
//
//   offer / ask ──> yes ──> pickup: the driver drives to the passenger (the yellow arrow points at them)
//                           ──> in: close by and nearly stopped, the passenger gets in (they see the drive from
//                                   the driver's car, live)
//                           ──> drop: the driver parks and goes in somewhere (the passenger goes in too), or
//                                     drops them off on the street (they walk on from there)
//
// Messages go through the town link (src/mp/town.ts, kind 'ride'), addressed to one player. Either side can call
// it off before the pick-up, and the passenger can get out whenever the car is stopped. Someone who leaves town
// ends the ride: a passenger gets out where the car was last seen.
import type { RideMsg, RideWord } from './protocol';
import { town, type TownLink } from './town';

export type RideKind = 'offer' | 'ask';
/** An offer or ask, coming in (`invite`) or going out (`sent`). `kind` is what the sender said: 'offer' (I'll drive). */
export interface RideAsk { id: string; name: string; kind: RideKind; at: number }
export interface Ride { role: 'driver' | 'passenger'; id: string; name: string; phase: 'pickup' | 'riding'; at: number }
/** A passenger getting out: into a place (its stop id), or '' on the street where the car is. */
export interface RideDrop { place: string; at: number; x?: number; y?: number; a?: number }
export interface RideState {
  invite: RideAsk | null;
  sent: RideAsk | null;
  ride: Ride | null;
  drop: RideDrop | null;
  /** something to tell the player for a moment ("Sam said yes!") */
  note: { text: string; at: number } | null;
}

/** An offer or ask nobody answers lapses after this. */
export const INVITE_MS = 45_000;
/** Someone out of town this long has gone (the roster can blink while reconnecting). */
export const GONE_MS = 4_000;
/** The driver gets this close to the passenger, nearly stopped, and they get in. */
export const PICKUP_R = 120;
export const PICKUP_SPEED = 30;
/** The passenger can get out once the car is this slow. */
export const STOPPED_SPEED = 20;

type Link = Pick<TownLink, 'id' | 'nameOf' | 'rideSend' | 'onRide'>;

export interface Rides {
  get(): RideState;
  subscribe(cb: () => void): () => void;
  /** Offer them a ride in my car. */
  offer(id: string): boolean;
  /** Ask them (out driving) for a ride. */
  ask(id: string): boolean;
  /** Say yes / no to the offer or ask that came in. */
  accept(): boolean;
  decline(): void;
  /** Call off what's going on: an ask I sent, or a ride before the pick-up. */
  cancel(): void;
  /** Driver: they're in the car. */
  pickedUp(): void;
  /** Driver: they get out, into `place` with me, or here on the street. */
  drop(place?: string): void;
  /** Passenger: I get out here (`at`: where the car is). */
  gotOut(at?: { x: number; y: number; a: number }): void;
  /** Passenger: the drop's been dealt with. */
  tookDrop(): void;
  /** Where the other one's car was last seen (a passenger who's dropped when the driver vanishes gets out there). */
  track(at: { x: number; y: number; a: number }): void;
  /** Lapse old asks, and end a ride when the other one has left town. Call now and then (about once a second). */
  check(): void;
  dismissNote(): void;
}

export const EMPTY_RIDES: RideState = { invite: null, sent: null, ride: null, drop: null, note: null };

export function createRides(link: Link, now: () => number = Date.now): Rides {
  let st: RideState = EMPTY_RIDES;
  const subs = new Set<() => void>();
  let missing = 0;
  let seen: { x: number; y: number; a: number } | null = null;
  const set = (p: Partial<RideState>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
  const note = (text: string) => ({ note: { text, at: now() } });
  const busy = () => !!(st.ride || st.sent || st.invite);
  const send = (to: string, t: RideWord, place?: string) => link.rideSend(to, t, place);
  const dropHere = (at?: { x: number; y: number; a: number } | null): RideDrop => ({ place: '', at: now(), ...(at ? { x: at.x, y: at.y, a: at.a } : {}) });
  const start = (role: Ride['role'], id: string, name: string): Ride => { missing = 0; seen = null; return { role, id, name, phase: 'pickup', at: now() }; };

  const sendTo = (id: string, kind: RideKind) => {
    if (busy()) return false;
    const name = link.nameOf(id);
    if (!name || !send(id, kind)) return false;
    set({ sent: { id, name, kind, at: now() }, ...note(kind === 'offer' ? `You offered ${name} a ride. Waiting for them to say yes…` : `You asked ${name} for a ride. Waiting for them to say yes…`) });
    return true;
  };

  const hear = (from: string, m: RideMsg) => {
    const name = link.nameOf(from) ?? st.ride?.name ?? st.sent?.name ?? st.invite?.name ?? 'Someone';
    switch (m.t) {
      case 'offer':
      case 'ask': {
        // we both asked each other at once, the right way round (one drives, one rides): that's a yes
        if (st.sent?.id === from && st.sent.kind !== m.t && !st.ride) {
          send(from, 'yes');
          set({ sent: null, ride: start(st.sent.kind === 'offer' ? 'driver' : 'passenger', from, name), ...note(`${name} is up for it!`) });
          return;
        }
        if (st.ride || st.sent || (st.invite && st.invite.id !== from)) { send(from, 'no', 'busy'); return; }
        set({ invite: { id: from, name, kind: m.t, at: now() } });
        return;
      }
      case 'yes':
        if (st.sent?.id !== from || st.ride) return;
        set({ sent: null, ride: start(st.sent.kind === 'offer' ? 'driver' : 'passenger', from, name),
          ...note(st.sent.kind === 'offer' ? `${name} said yes! Drive to them: follow the yellow arrow.` : `${name} said yes! They’re coming to pick you up.`) });
        return;
      case 'no':
        if (st.sent?.id !== from) return;
        set({ sent: null, ...note(m.p === 'busy' ? `${name} is busy right now.` : `${name} said no thanks.`) });
        return;
      case 'cancel':
        if (st.invite?.id === from) set({ invite: null, ...note(`${name} called it off.`) });
        else if (st.sent?.id === from) set({ sent: null });
        else if (st.ride?.id === from) {
          const riding = st.ride.role === 'passenger' && st.ride.phase === 'riding';
          set({ ride: null, ...(riding ? { drop: dropHere(seen) } : {}), ...note(`${name} called off the ride.`) });
        }
        return;
      case 'in':
        if (st.ride?.id === from && st.ride.role === 'passenger' && st.ride.phase === 'pickup') {
          set({ ride: { ...st.ride, phase: 'riding', at: now() }, ...note(`You got into ${name}’s car.`) });
        }
        return;
      case 'drop':
        if (st.ride?.id === from && st.ride.role === 'passenger') {
          set({ ride: null, drop: m.p ? { place: m.p, at: now() } : dropHere(seen), ...note(m.p ? `You get out with ${name}.` : `${name} dropped you off. Thanks for the ride!`) });
        }
        return;
      case 'out':
        if (st.ride?.id === from && st.ride.role === 'driver') set({ ride: null, ...note(`${name} got out.`) });
        return;
    }
  };
  link.onRide(hear);

  return {
    get: () => st,
    subscribe(cb) { subs.add(cb); return () => { subs.delete(cb); }; },
    offer: (id) => sendTo(id, 'offer'),
    ask: (id) => sendTo(id, 'ask'),
    accept() {
      const inv = st.invite;
      if (!inv || st.ride || !send(inv.id, 'yes')) return false;
      set({ invite: null, sent: null, ride: start(inv.kind === 'offer' ? 'passenger' : 'driver', inv.id, inv.name),
        ...note(inv.kind === 'offer' ? `${inv.name} is coming to pick you up. Wait where you are.` : `Go and pick up ${inv.name}: follow the yellow arrow.`) });
      return true;
    },
    decline() {
      const inv = st.invite;
      if (!inv) return;
      send(inv.id, 'no');
      set({ invite: null });
    },
    cancel() {
      if (st.sent) { send(st.sent.id, 'cancel'); set({ sent: null, note: null }); return; }
      if (st.ride?.phase === 'pickup') { send(st.ride.id, 'cancel'); set({ ride: null, ...note('Ride called off.') }); }
    },
    pickedUp() {
      const r = st.ride;
      if (!r || r.role !== 'driver' || r.phase !== 'pickup') return;
      send(r.id, 'in');
      set({ ride: { ...r, phase: 'riding', at: now() }, ...note(`${r.name} got in! Drive anywhere: park and go in somewhere and they come in with you.`) });
    },
    drop(place = '') {
      const r = st.ride;
      if (!r || r.role !== 'driver' || r.phase !== 'riding') return;
      send(r.id, 'drop', place);
      set({ ride: null, ...note(place ? `${r.name} comes in with you.` : `You dropped ${r.name} off.`) });
    },
    gotOut(at) {
      const r = st.ride;
      if (!r || r.role !== 'passenger' || r.phase !== 'riding') return;
      send(r.id, 'out');
      set({ ride: null, drop: dropHere(at ?? seen), ...note(`You got out of ${r.name}’s car.`) });
    },
    tookDrop() { if (st.drop) set({ drop: null }); },
    track(at) { seen = { x: at.x, y: at.y, a: at.a }; },
    check() {
      const t = now();
      if (st.invite && t - st.invite.at > INVITE_MS) set({ invite: null });
      if (st.sent && t - st.sent.at > INVITE_MS) set({ sent: null, ...note(`${st.sent.name} didn’t answer.`) });
      const r = st.ride;
      // offline (no town at all) counts as gone too: a ride needs both of you in town
      if (!r) { missing = 0; return; }
      if (link.nameOf(r.id)) { missing = 0; return; }
      missing ||= t;
      if (t - missing < GONE_MS) return;
      missing = 0;
      const riding = r.role === 'passenger' && r.phase === 'riding';
      set({ ride: null, ...(riding ? { drop: dropHere(seen) } : {}), ...note(riding ? `${r.name} left town, so you got out.` : `${r.name} left town. Ride called off.`) });
    },
    dismissNote() { if (st.note) set({ note: null }); },
  };
}

let shared: Rides | null = null;
/** The rides for this tab, over the town link. */
export function rides(): Rides {
  shared ??= createRides(town());
  return shared;
}

/**
 * Where my car (or I) am now, for pick-ups: set by drives every frame and by stays in a place. `driving`: at the
 * wheel (I can pick someone up), not parked in a place or walking.
 */
let mine: { x: number; y: number; a: number; v: number; driving: boolean; at: number } | null = null;
export const setRidePose = (p: { x: number; y: number; a: number; v: number; driving: boolean } | null) => { mine = p ? { ...p, at: Date.now() } : null; };
export const ridePose = () => (mine && Date.now() - mine.at < 3000 ? mine : null);
