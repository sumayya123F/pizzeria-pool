// Rides between players (src/mp/rides.ts) on screen: the card that asks "Sam offers you a ride", says how far
// away your lift is, and has "Drop off here" / "Get out". It shows over the drive (in its HUD), and anywhere else
// in town (in a shop, at home) as a bar at the top of the screen. RideBar (always mounted) also does the work
// behind it: the pick-up when the driver stops by the passenger, getting into the driver's car, going into a place
// together, and getting out.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { leaveFrom } from '../../game/drive';
import { homeAt } from '../../mp/homes';
import { PICKUP_R, PICKUP_SPEED, STOPPED_SPEED, rides, ridePose, type RideState } from '../../mp/rides';
import { town } from '../../mp/town';
import { myHouse } from '../../state/house';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Pic } from '../ui/Pic';
import { placeStop } from './TownTogether';
import './ride.css';

/** Getting out on the street: this far to the side of the car. */
const STEP_OUT = 42;
/** How long a note ("Sam said yes!") stays up. */
const NOTE_MS = 6000;

const useRides = (): RideState => useSyncExternalStore((cb) => rides().subscribe(cb), () => rides().get(), () => rides().get());

/** Re-render this often (distances, the car's speed). */
function useEvery(ms: number) {
  const [, set] = useState(0);
  useEffect(() => { const id = window.setInterval(() => set((n) => n + 1), ms); return () => window.clearInterval(id); }, [ms]);
}

const carOf = (id: string) => town().cars().find((c) => c.id === id);
const metres = (d: number) => `${Math.max(0, Math.round(d / 10))} m`;

/** Drives showing their HUD: the card goes in there instead of the bar at the top. */
let drives = 0;
const driveSubs = new Set<() => void>();
const useDrivesShowing = () => useSyncExternalStore((cb) => { driveSubs.add(cb); return () => { driveSubs.delete(cb); }; }, () => drives, () => drives);
/** A drive shows the ride card in its own HUD while it's open. */
export function useRideCardInDrive() {
  useEffect(() => {
    drives++; driveSubs.forEach((f) => f());
    return () => { drives--; driveSubs.forEach((f) => f()); };
  }, []);
}

/** The ride card: what's going on, and the buttons for it. Nothing when there's no ride. */
export function RideCard({ inDrive = false }: { inDrive?: boolean }) {
  const st = useRides();
  useEvery(400);
  const r = rides();
  const [noteGone, setNoteGone] = useState(0);
  const note = st.note && Date.now() - st.note.at < NOTE_MS && st.note.at !== noteGone ? st.note : null;
  useEffect(() => {
    if (!st.note) return;
    const id = window.setTimeout(() => setNoteGone(st.note!.at), Math.max(0, NOTE_MS - (Date.now() - st.note.at)));
    return () => window.clearTimeout(id);
  }, [st.note]);
  const me = ridePose();
  const cls = 'rd-card' + (inDrive ? ' rd-in-drive' : '');

  if (st.invite) {
    const { name, kind } = st.invite;
    return (
      <div className={cls + ' rd-ask'} role="alertdialog" aria-labelledby="rd-h" aria-describedby="rd-p">
        <Pic id={kind === 'offer' ? 'car' : 'hand'} size="2em" />
        <div className="rd-text">
          <strong id="rd-h">{kind === 'offer' ? `${name} offers you a ride` : `${name} asks you for a ride`}</strong>
          <span id="rd-p">{kind === 'offer' ? 'They’ll come and pick you up in their car.' : me?.driving ? 'Drive to them and stop next to them: they get in.' : 'Go out to your car and drive to them.'}</span>
        </div>
        <div className="rd-btns">
          <button type="button" className="rd-yes" onClick={() => r.accept()}>Yes, please</button>
          <button type="button" className="rd-no" onClick={() => r.decline()}>No thanks</button>
        </div>
      </div>
    );
  }
  if (st.sent) {
    return (
      <div className={cls} role="status">
        <Pic id="clock" size="1.6em" />
        <div className="rd-text">
          <strong>{st.sent.kind === 'offer' ? `You offered ${st.sent.name} a ride` : `You asked ${st.sent.name} for a ride`}</strong>
          <span>Waiting for them to say yes…</span>
        </div>
        <div className="rd-btns"><button type="button" className="rd-no" onClick={() => r.cancel()}>Call off</button></div>
      </div>
    );
  }
  const ride = st.ride;
  if (ride) {
    const them = carOf(ride.id);
    const far = them && me ? Math.hypot(them.x - me.x, them.y - me.y) : null;
    if (ride.role === 'driver' && ride.phase === 'pickup') {
      return (
        <div className={cls} role="status">
          <Pic id="car" size="1.6em" />
          <div className="rd-text">
            <strong>Pick up {ride.name}{far !== null ? ` · ${metres(far)}` : ''}</strong>
            <span>{!me?.driving ? `They’re waiting. Go out to your car and drive to them.` : !them ? 'Looking for them in town…' : 'Follow the yellow arrow and stop next to them: they get in.'}</span>
          </div>
          <div className="rd-btns"><button type="button" className="rd-no" onClick={() => r.cancel()}>Call off</button></div>
        </div>
      );
    }
    if (ride.role === 'driver') {
      const slow = !!me?.driving && Math.abs(me.v) < STOPPED_SPEED;
      return (
        <div className={cls + ' rd-riding'} role="status">
          <Pic id="smile" size="1.6em" />
          <div className="rd-text">
            <strong>{ride.name} is riding with you</strong>
            <span>Park and go in somewhere: they come in with you. Or stop and drop them off here.</span>
          </div>
          <div className="rd-btns">
            <button type="button" className="rd-yes" disabled={!slow} onClick={() => r.drop('')} title={slow ? undefined : 'Stop the car first'}>
              {slow ? 'Drop off here' : 'Stop to drop off'}
            </button>
          </div>
        </div>
      );
    }
    if (ride.phase === 'pickup') {
      return (
        <div className={cls} role="status">
          <Pic id="car" size="1.6em" />
          <div className="rd-text">
            <strong>{ride.name} is coming to pick you up{far !== null ? ` · ${metres(far)}` : ''}</strong>
            <span>{me ? (me.driving ? 'Pull over and wait: they stop next to you and you get in.' : 'Wait where you are: you get in when they stop next to you.') : 'Go back outside so they can find you.'}</span>
          </div>
          <div className="rd-btns"><button type="button" className="rd-no" onClick={() => r.cancel()}>Call off</button></div>
        </div>
      );
    }
    const stopped = !!them && Math.abs(them.v) < STOPPED_SPEED;
    return (
      <div className={cls + ' rd-riding'} role="status">
        <Pic id="smile" size="1.6em" />
        <div className="rd-text">
          <strong>Riding with {ride.name}</strong>
          <span>{stopped ? 'The car has stopped: you can get out here.' : 'When they park and go in somewhere, you go in too.'}</span>
        </div>
        <div className="rd-btns">
          <button type="button" className="rd-yes" disabled={!stopped} onClick={() => r.gotOut(them ? { x: them.x, y: them.y, a: them.a } : undefined)} title={stopped ? undefined : 'Wait till the car stops'}>
            {stopped ? 'Get out here' : 'Wait to get out'}
          </button>
        </div>
      </div>
    );
  }
  if (note) {
    return (
      <div className={cls + ' rd-note'} role="status">
        <Pic id="car" size="1.4em" />
        <div className="rd-text"><span>{note.text}</span></div>
        <button type="button" className="rd-x" onClick={() => r.dismissNote()} aria-label="Close">✕</button>
      </div>
    );
  }
  return null;
}

/**
 * Always mounted (next to the trip): the ride card when no drive shows it, and the ride's moves. Holds the town
 * while a ride is on, so an offer can still reach you (and your answer go out) wherever you are in town.
 */
export function RideBar() {
  const { s, store } = usePizzaBuilder();
  const st = useRides();
  const inDrive = useDrivesShowing() > 0;
  const active = !!(st.invite || st.sent || st.ride);
  useEffect(() => (active ? town().hold() : undefined), [active]);

  // now and then: lapse old asks, notice someone's gone, keep an eye on the other car, and pick up
  useEffect(() => {
    const id = window.setInterval(() => {
      const r = rides();
      r.check();
      const ride = r.get().ride;
      if (!ride) return;
      const them = carOf(ride.id);
      if (them) r.track({ x: them.x, y: them.y, a: them.a });
      const me = ridePose();
      if (ride.role === 'driver' && ride.phase === 'pickup' && them && me?.driving
        && Math.hypot(them.x - me.x, them.y - me.y) < PICKUP_R && Math.abs(me.v) < PICKUP_SPEED) r.pickedUp();
    }, 300);
    return () => window.clearInterval(id);
  }, []);

  // the passenger: in the car once picked up
  const riding = st.ride?.role === 'passenger' && st.ride.phase === 'riding' ? st.ride : null;
  useEffect(() => {
    if (riding && s.tripRide !== riding.id) store.rideAlong(riding.id, riding.name);
  }, [riding, s.tripRide, store]);

  // …and out again: into the place the driver went into, or on foot where the car stopped
  useEffect(() => {
    const d = st.drop;
    if (!d) return;
    rides().tookDrop();
    const stop = d.place ? placeStop(d.place) : undefined;
    // on the street: step out beside the car, not on top of it
    const side = d.a ?? 0;
    const at = d.x !== undefined ? { x: d.x + Math.cos(side + Math.PI / 2) * STEP_OUT, y: d.y! + Math.sin(side + Math.PI / 2) * STEP_OUT, a: side } : stop ? leaveFrom(stop) : undefined;
    store.rideDrop({ place: d.place, ...(at ? { x: at.x, y: at.y, a: at.a } : {}) });
  }, [st.drop, store]);

  // the driver: parked and went in somewhere with a passenger, so they come in too
  const was = useRef(s.trip);
  useEffect(() => {
    const before = was.current;
    was.current = s.trip;
    const ride = rides().get().ride;
    if (!ride || ride.role !== 'driver' || ride.phase !== 'riding' || (before !== 'there' && before !== 'back')) return;
    if (s.trip === 'visit') rides().drop(s.tripAt);
    else if (s.trip === 'market') rides().drop('market');
    else if (!s.trip) {
      const home = myHouse();
      rides().drop(s.room === 'hub' && home ? homeAt(home.id) : '');
    }
  }, [s.trip, s.tripAt, s.room]);

  if (inDrive) return null;
  return <RideCard />;
}
