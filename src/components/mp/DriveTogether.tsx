// Driving together in a multiplayer room: anyone (chef or customer) can drive around the same town, and a chef
// out delivering is seen by everyone driving. The room keeps a book of other players' cars (src/mp/drivers.ts);
// this file wires it to the drive (DeliveryDrive's `together`), the "who's driving" panel and the room card.
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { DeliveryDrive, type DriveSfx } from '../drive/DeliveryDrive';
import { DriveMap } from '../drive/DriveMap';
import type { OtherCar } from '../drive/driveView';
import { ROAM_STOP, roamStart, type DriveTogether } from '../drive/together';
import { DRIVE_MS } from '../../mp/config';
import { createDriverBook, packDrive, HONK_MOD, type DriverBook, type RemoteDriver } from '../../mp/drivers';
import type { ClientMsg } from '../../mp/protocol';
import type { DriverEvent } from '../../mp/session';
import type { MyCar } from '../../state/garage';
import type { CarState } from '../../game/drive';

/** Someone out driving, as the room screens list them. */
export interface RoomDriver extends OtherCar { tid?: string }

/** What the drive needs from the room. */
export interface DriveRoom {
  meId: string;
  book: DriverBook;
  /** everyone driving, refreshed twice a second (names from the roster) */
  drivers: RoomDriver[];
  names(): Map<string, string>;
  send(m: ClientMsg): boolean;
  /** Call `cb` when another driver honks; returns an unsubscribe. */
  onHonk(cb: (id: string) => void): () => void;
}

const toOther = (d: RemoteDriver, name: string): RoomDriver => ({
  id: d.id, name, x: d.x, y: d.y, a: d.a, v: d.v, color: d.color, model: d.model, roofSign: d.roof, horn: d.horn, pizza: !!d.tid, ...(d.tid ? { tid: d.tid } : {}),
});

/** Sample the book: everyone driving who is still in the room. */
function sampleDrivers(book: DriverBook, names: Map<string, string>, me: string, now = Date.now()): RoomDriver[] {
  const out: RoomDriver[] = [];
  for (const d of book.sample(now)) {
    const n = names.get(d.id);
    if (n && d.id !== me) out.push(toOther(d, n));
  }
  return out;
}

/** The room's side of driving together (call once per room, in the room's hook). */
export function useDriving(names: () => Map<string, string>, meId: string) {
  const book = useMemo(() => createDriverBook(), []);
  const honkCbs = useRef(new Set<(id: string) => void>());
  const [drivers, setDrivers] = useState<RoomDriver[]>([]);
  const namesRef = useRef(names);
  namesRef.current = names;
  const onDriver = useCallback((d: DriverEvent) => {
    if (!d.state) { book.remove(d.from); return; }
    if (book.push(d.from, d.state, d.at).honked) honkCbs.current.forEach((f) => f(d.from));
  }, [book]);
  useEffect(() => {
    const id = window.setInterval(() => {
      const list = sampleDrivers(book, namesRef.current(), meId);
      setDrivers((prev) => (prev.length || list.length ? list : prev));
    }, 500);
    return () => window.clearInterval(id);
  }, [book, meId]);
  const onHonk = useCallback((cb: (id: string) => void) => {
    honkCbs.current.add(cb);
    return () => { honkCbs.current.delete(cb); };
  }, []);
  const reset = useCallback(() => { book.clear(); setDrivers([]); }, [book]);
  return { book, drivers, onDriver, onHonk, reset };
}

const metres = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 10);
/** Hear a friend's horn when they're closer than this (map units, 10 cm each). */
const HEAR = 600;

/** DeliveryDrive's `together` for this player: sends my car, shows everyone else, and the follow panel. */
export function useDriveTogether(room: DriveRoom, o: { car: MyCar; tid?: string; sfx?: (n: DriveSfx) => void }): DriveTogether {
  const [follow, setFollow] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  const followRef = useRef(follow);
  followRef.current = follow;
  const roomRef = useRef(room);
  roomRef.current = room;
  // the car you set off in stays the same for the whole drive
  const [look] = useState(o.car);
  const oRef = useRef({ ...o, car: look });
  oRef.current = { ...o, car: look };
  const mine = useRef<CarState | null>(null);
  const honks = useRef(0);
  const sent = useRef({ at: -Infinity, h: -1 });
  const frame = useRef<readonly OtherCar[]>([]);

  // stopped driving: the others drop my car at once
  useEffect(() => () => { roomRef.current.send({ k: 'drv', off: 1 }); }, []);
  // a friend honked nearby: hear it
  useEffect(() => room.onHonk((id) => {
    const c = roomRef.current.book.latest(id), m = mine.current;
    if (c && m && Math.hypot(c.x - m.x, c.y - m.y) < HEAR) oRef.current.sfx?.('horn');
  }), [room.onHonk]); // eslint-disable-line react-hooks/exhaustive-deps
  // the friend you followed stopped driving
  useEffect(() => { if (follow && !room.drivers.some((d) => d.id === follow)) setFollow(null); }, [room.drivers, follow]);

  const base = useMemo<Omit<DriveTogether, 'hud'>>(() => ({
    cars() {
      const r = roomRef.current;
      frame.current = sampleDrivers(r.book, r.names(), r.meId);
      return frame.current;
    },
    report(car) {
      mine.current = car;
      const t = performance.now();
      if (honks.current === sent.current.h && t - sent.current.at < DRIVE_MS) return;
      const { car: look, tid } = oRef.current;
      const fx = Math.cos(car.a), fy = Math.sin(car.a);
      const ok = roomRef.current.send(packDrive({
        x: car.x, y: car.y, a: car.a, v: car.vx * fx + car.vy * fy, model: look.model, color: look.color, roof: look.roofSign, honk: honks.current, ...(tid ? { tid } : {}),
      }));
      if (ok) sent.current = { at: t, h: honks.current };
    },
    honk() { honks.current = (honks.current + 1) % HONK_MOD; },
    follow() {
      const id = followRef.current;
      const c = id ? frame.current.find((x) => x.id === id) : undefined;
      return c ? { id: c.id, x: c.x, y: c.y } : null;
    },
  }), []);

  const me = mine.current;
  const list = [...room.drivers].sort((a, b) => (me ? metres(a, me) - metres(b, me) : 0));
  const pick = (id: string) => (e: MouseEvent<HTMLButtonElement>) => {
    setFollow((f) => (f === id ? null : id));
    // a tap: give the keys back to the drive (keyboard users keep their place)
    if (e.detail > 0) (document.querySelector('.dv-stage') as HTMLElement | null)?.focus();
  };
  const hud = (
    <div className="dt-panel">
      <button type="button" className="dt-head" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        <span aria-hidden="true">🚗</span> {list.length ? `${list.length} driving with you` : 'Nobody else driving yet'}
        <span className="dt-caret" aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && list.length > 0 && (
        <ul className="dt-list">
          {list.map((d) => (
            <li key={d.id}>
              <span className="dt-dot" style={{ background: d.color }} aria-hidden="true" />
              <span className="dt-name">{d.pizza ? '🍕 ' : ''}{d.name}</span>
              <span className="dt-far">{me ? `${metres(d, me)} m` : ''}</span>
              <button type="button" className={'dt-follow' + (follow === d.id ? ' on' : '')} aria-pressed={follow === d.id} onClick={pick(d.id)}
                aria-label={follow === d.id ? `Stop following ${d.name}` : `Follow ${d.name}: the yellow arrow points to them`}>
                {follow === d.id ? 'Following' : 'Follow'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && !list.length && <p className="dt-empty">Tell your friends to tap 🚗 Drive around town!</p>}
    </div>
  );
  // on a delivery the panel only shows once someone else is out driving
  return { ...base, hud: o.tid && !list.length ? null : hud };
}

/** A free drive around town with everyone in the room. */
export function RoamDrive({ room, car: carNow, sfx, reduced, onClose }: { room: DriveRoom; car: MyCar; sfx?: (n: DriveSfx) => void; reduced: boolean; onClose: () => void }) {
  const [car] = useState(carNow);
  const together = useDriveTogether(room, { car, sfx });
  // start where nobody else is parked
  const [from] = useState(() => roamStart(room.drivers));
  return (
    <DeliveryDrive purpose="roam" stop={ROAM_STOP} from={from} customerName="" houseId="" car={car} reducedMotion={reduced} sfx={sfx}
      together={together} onDone={onClose} />
  );
}

/** A chef's delivery drive, seen by everyone else driving (and on the customer's map). */
export function WithTogether({ room, car, tid, sfx, children }: {
  room: DriveRoom; car: MyCar; tid: string; sfx?: (n: DriveSfx) => void; children: (together: DriveTogether) => JSX.Element;
}) {
  const together = useDriveTogether(room, { car, tid, sfx });
  return children(together);
}

/** The room's card: start driving, and who's out driving now on a little map. */
export function DriveCard({ drivers, onDrive }: { drivers: RoomDriver[]; onDrive: () => void }) {
  return (
    <section className="mp-card dt-card">
      <h3>🚗 Drive together</h3>
      <button type="button" className="btn btn-primary dt-go" onClick={onDrive}>🚗 Drive around town</button>
      {drivers.length ? (
        <>
          <ul className="dt-who">
            {drivers.map((d) => <li key={d.id}><span className="dt-dot" style={{ background: d.color }} aria-hidden="true" />{d.pizza ? '🍕 ' : ''}{d.name}{d.pizza ? ' (delivering)' : ''}</li>)}
          </ul>
          <div className="mp-map"><DriveMap others={drivers} size={264} /></div>
        </>
      ) : <p className="muted">Nobody is out driving. Start driving, and everyone in the room can join you in town!</p>}
    </section>
  );
}
