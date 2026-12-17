// The public town on your drives (see src/mp/town.ts): everyone else out in town shows up as a car with their
// name over it, or parked outside the shop they went into ("Sam is in Rosa’s Bakery"). A "N in town" chip
// on the drive lists who is where, lets you follow someone, and has the "Show me in town" switch.
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { CAR_HL, HOUSE_BY, leaveFrom, stopById, type CarState, type House } from '../../game/drive';
import { HONK_MOD } from '../../mp/drivers';
import { homeOf, homesOf } from '../../mp/homes';
import { TOWN_CODE, town, type TownCar, type TownLook } from '../../mp/town';
import { canPlayNearby, nearbyHub } from '../../mp/nearby';
import { rides, setRidePose } from '../../mp/rides';
import { RideCard, useRideCardInDrive } from './RideBar';
import type { DriveSfx } from './DeliveryDrive';
import { DrivePanel } from './DrivePanel';
import { TownChat } from '../walk/walkUi';
import type { OtherCar } from './driveView';
import type { DriveTogether } from './together';

/** Linking up with friends nearby (no internet), fetched when it's opened. */
const TownNearby = lazy(() => import('../mp/Nearby').then((m) => ({ default: m.TownNearby })));

type CarLook = { color: string; roofSign: boolean; model?: string; work?: string };
const lookOf = (c: CarLook): TownLook => ({ model: c.model ?? 'hatch', color: c.color, roof: c.roofSign, ...(c.work ? { work: c.work } : {}) });

/**
 * A place you can be parked at: a shop stop, a house you're visiting ('house:<id>'), or your own house while you're
 * in it ('home:<id>').
 */
export const placeStop = (id: string): House | undefined => (id.startsWith('house:') ? HOUSE_BY[id.slice(6)] : homeOf(id) ? HOUSE_BY[homeOf(id)] : stopById(id));
/** "Rosa’s Bakery" for 'shop:Bakery'. */
export const placeLabel = (id: string) => (id.startsWith('house:') ? (HOUSE_BY[id.slice(6)] ? `${HOUSE_BY[id.slice(6)].label}` : 'a house') : homeOf(id) ? 'their house' : stopById(id)?.label.split(',')[0] ?? 'a shop');

const toOther = (c: TownCar): OtherCar => ({
  id: c.id, name: c.name, x: c.x, y: c.y, a: c.a, v: c.v, color: c.color, model: c.model, roofSign: c.roof, horn: c.horn,
  ...(c.work ? { work: c.work } : {}), ...(c.place ? { place: placeLabel(c.place) } : {}), ...(homeOf(c.place) ? { home: true } : {}),
});
/**
 * Several people in the same shop all report its parking bay, so their cars would sit on top of each other. Line
 * them up nose to tail along the bay instead (two fit in it, more queue along the kerb), the same order for
 * everyone (by id), so each player sees the same row.
 */
export function spreadParked<T extends { id: string; x: number; y: number; a: number; place?: string }>(cars: readonly T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const c of cars) if (c.place) groups.set(c.place, [...(groups.get(c.place) ?? []), c]);
  const moved = new Map<string, T>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const row = [...g].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
    const gap = CAR_HL * 2 + 6;
    row.forEach((c, i) => {
      const off = (i - (row.length - 1) / 2) * gap;
      moved.set(c.id, { ...c, x: c.x + Math.cos(c.a) * off, y: c.y + Math.sin(c.a) * off });
    });
  }
  return cars.map((c) => moved.get(c.id) ?? c);
}

/** Hear someone's horn when they're closer than this. */
const HEAR = 600;

/** Re-render twice a second, and whenever someone comes or goes. */
function useTownTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = town();
    const off = t.subscribe(() => setTick((n) => n + 1));
    const id = window.setInterval(() => setTick((n) => n + 1), 500);
    return () => { off(); window.clearInterval(id); };
  }, []);
}

/** DeliveryDrive's `together` for a drive in town on your own: you're in the public town while it lasts. */
export function useTownDrive(car: CarLook, o: { sfx?: (n: DriveSfx) => void; onFoot?: boolean } = {}): DriveTogether {
  const onFoot = !!o.onFoot;
  const footRef = useRef(onFoot);
  footRef.current = onFoot;
  useRideCardInDrive();
  useEffect(() => () => setRidePose(null), []);
  const [look] = useState(() => lookOf(car));
  const [follow, setFollow] = useState<string | null>(null);
  const followRef = useRef(follow);
  followRef.current = follow;
  const sfxRef = useRef(o.sfx);
  sfxRef.current = o.sfx;
  const mine = useRef<CarState | null>(null);
  const honks = useRef(0);
  const frame = useRef<readonly OtherCar[]>([]);
  useTownTick();

  useEffect(() => town().hold(), []);
  useEffect(() => town().onHonk((id) => {
    const c = town().cars().find((x) => x.id === id), m = mine.current;
    if (c && m && Math.hypot(c.x - m.x, c.y - m.y) < HEAR) sfxRef.current?.('horn');
  }), []);

  const base = useMemo<Omit<DriveTogether, 'hud'>>(() => ({
    cars() {
      const m = mine.current;
      frame.current = spreadParked(town().cars(Date.now(), m ?? undefined)).map(toOther);
      return frame.current;
    },
    report(c) {
      mine.current = c;
      const v = c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a);
      setRidePose({ x: c.x, y: c.y, a: c.a, v, driving: !footRef.current });
      town().report({ x: c.x, y: c.y, a: c.a, v: c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a), look, honk: honks.current });
    },
    honk() { honks.current = (honks.current + 1) % HONK_MOD; },
    homes() {
      return homesOf(town().cars()).map((h) => ({ name: h.name, x: h.house.cx, y: h.house.cy }));
    },
    follow() {
      // picking someone up: the arrow points at them
      const r = rides().get().ride;
      const id = r && r.role === 'driver' && r.phase === 'pickup' ? r.id : followRef.current;
      const c = id ? frame.current.find((x) => x.id === id) : undefined;
      return c ? { id: c.id, x: c.x, y: c.y } : null;
    },
  }), [look]);

  const [nearby, setNearby] = useState(false);
  const linked = nearbyHub(TOWN_CODE).count();
  const t = town();
  const shown = t.shown();
  const m = mine.current;
  const list = shown ? spreadParked(t.cars(Date.now(), m ?? undefined)).map(toOther) : [];
  const all = shown ? t.count() : 0;
  const gone = !!follow && !list.some((x) => x.id === follow);
  useEffect(() => { if (gone) setFollow(null); }, [gone]);
  const head = !shown ? <>Town: hidden</>
    : <>{all ? `${all} in town` : t.status() === 'online' ? 'Just you in town' : 'Town'}</>;
  // a ride: in a car, offer anyone one; on foot, ask someone who's driving
  const rideBusy = (() => { const r = rides().get(); return !!(r.ride || r.sent || r.invite); })();
  const rideBtn = (d: OtherCar) => (rideBusy || t.status() !== 'online' ? null
    : onFoot ? (d.place ? null : { label: 'Ask for a ride', act: () => { rides().ask(d.id); } })
    : { label: 'Offer a ride', act: () => { rides().offer(d.id); } });
  const hud = (
    <>
    <DrivePanel chip startOpen={false} head={head} drivers={list} me={m} follow={follow} onFollow={setFollow} ride={(d) => rideBtn(d as OtherCar)}
      empty={!shown ? 'You’re hidden: nobody sees your car, and you don’t see theirs.' : t.status() === 'online' ? 'Nobody else is out in town right now.' : 'Can’t reach the town right now.'}
      extra={(
        <>
          <label className="dt-toggle">
            <input type="checkbox" checked={shown} onChange={(e) => t.setShown(e.target.checked)} />
            Show me in town
          </label>
          {shown && canPlayNearby() && (
            <button type="button" className="dt-nearby" onClick={() => setNearby(true)}>
              Friends nearby{linked ? ` (${linked} linked)` : ''}<small>Same wifi, no internet needed</small>
            </button>
          )}
        </>
      )} />
    {nearby && <Suspense fallback={null}><TownNearby onClose={() => setNearby(false)} /></Suspense>}
    {shown && <TownChat className="dt-chat" />}
    <RideCard inDrive />
    </>
  );
  return { ...base, hud };
}

/** A drive on your own, in the public town (render prop: hooks need a component of their own). */
export function InTown({ car, sfx, onFoot, children }: { car: CarLook; sfx?: (n: DriveSfx) => void; onFoot?: boolean; children: (together: DriveTogether) => ReactElement }) {
  const together = useTownDrive(car, { sfx, onFoot });
  return children(together);
}

/**
 * Out in town but not driving (gone into a shop, or shopping at the market): stay in town, with your car parked in
 * the place's bay so everyone sees "<name> is in <place>". `place` null: not in town.
 */
export function useTownStay(place: string | null, car: CarLook) {
  const lookRef = useRef(lookOf(car));
  lookRef.current = lookOf(car);
  const inTown = place !== null;
  useEffect(() => (inTown ? town().hold() : undefined), [inTown]);
  useEffect(() => {
    if (!place) return;
    const stop = placeStop(place);
    if (!stop) return;
    const at = stop.bay ? { x: stop.bay.x, y: stop.bay.y, a: stop.bay.a } : leaveFrom(stop);
    const send = () => { town().report({ ...at, v: 0, look: lookRef.current, place }); setRidePose({ ...at, v: 0, driving: false }); };
    send();
    const id = window.setInterval(send, 1000);
    return () => { window.clearInterval(id); setRidePose(null); };
  }, [place]);
}
