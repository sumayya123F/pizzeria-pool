import { isOn, townWeather, weatherRoad } from '../../game/today';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import {
  ARRIVE_R, ARRIVE_SPEED, BOOST_SECONDS, FOOT_TOP_SPEED, type Goods, BUMP_MIN, HOUSES, HOUSE_BY, TOWN, arrived, boostPadAt, boostTop, carOpts, createTraffic, driveScore,
  NPC_HL, PRISON_STOP, inBay, type Pt, kickCar, leaveFrom, parFor, parkedIn, speedOf, startCar, stepCar, stepTraffic, walkFrom, asksFirst, doorAsk, type CarState, type House, type Npc,
} from '../../game/drive';
import { startAutopilot, stepAutopilot, type Autopilot } from '../../game/autopilot';
import { FINE, chaseOffence, policeNews, policeOut, roadWay, startChase, stationExit, stepChase, type Chase } from '../../game/police';
import { Jail } from './Jail';
import { lightClock, ranRed, stopAhead } from '../../game/lights';
import { clockLabel, dayPart, skyFor, townHour } from '../../game/clock';
import { seeded } from '../../lib/svg';
import { CAR_BY, CRAWL_SPEED, FUEL_PER_UNIT, drove, fuelOf, getGarage, updateGarage } from '../../state/garage';
import { recordDrive } from '../../state/townlife';
import { trapFocus } from '../checkout/ReviewDialog';
import { drawMinimap, paintMiniTown } from './minimap';
import { WALK_IN_SECONDS, type CameraView, type CreateRenderer, type DriveEvent, type DriveRenderer, type OtherCar, type RideView, type VanView } from './driveView';
import { playerLook } from './walkIn';
import { drawHomesMini, drawOthersMini } from './others2d';
import { bumpOthers, type DriveTogether } from './together';
import { NO_WEBGL_REASON, WORLD_STYLE_LABEL, loadWorldStyle, otherWorldStyle, saveWorldStyle, webglAvailable, type WorldStyle } from './worldStyle';
import { aheadOnRoute, fmtDistance, reachedWaypoint, routeBetween, type Waypoint } from '../../game/directions';
import { drawNavMini } from '../phone/navMini';
import { SliceMapsLayer } from '../phone/PhoneButton';
import { useLookAround } from './LookAround';
import './drive.css';

/** The town's hour (browser checks can set it with localStorage pp-town-hour). */
const hourNow = () => {
  if (import.meta.env.DEV) { try { const v = localStorage.getItem('pp-town-hour'); if (v !== null && v !== '') return Number(v); } catch { /* the real clock */ } }
  return townHour();
};

/** You drive from the driver's seat unless you switched to the view from behind (remembered). */
const VIEW_KEY = 'pp-drive-view';
const savedView = (): CameraView => { try { return localStorage.getItem(VIEW_KEY) === 'chase' ? 'chase' : 'driver'; } catch { return 'driver'; } };

export { shade } from './driveView';
export { webglAvailable } from './worldStyle';

export type DriveSfx = 'start' | 'bump' | 'horn' | 'arrive' | 'shutter' | 'siren';
export interface DriveResult {
  seconds: number; bumps: number; stars: number; tipMult: number; skipped: boolean;
  /** You pulled up at one of the `stops` on the way instead (its id), not where you were heading. */
  at?: string;
}
export interface DeliveryDriveProps {
  customerName: string;
  houseId: string;
  car: { color: string; roofSign: boolean; fast: boolean; /** which car (the garage's id) */ model?: string; /** whose logo it carries */ work?: 'none' | 'pizza' | 'icecream' | 'bakery' | 'salon' | 'cafe'; /** top speed after dents and an empty tank */ top?: number };
  weather?: 'clear' | 'rain' | 'night';
  reducedMotion?: boolean;
  sfx?: (name: DriveSfx) => void;
  /** Called about 5 times a second while driving, for multiplayer spectators. */
  onCar?: (pos: { x: number; y: number; a: number }) => void;
  onDone: (r: DriveResult) => void;
  /** Drive somewhere that isn't a customer's house (the market, back to the pizzeria). Overrides houseId. */
  stop?: House;
  /** Where the car starts (the pizzeria unless given). */
  from?: { x: number; y: number; a: number };
  /**
   * What the drive is for: delivering a pizza (the default), going to the market, going back to the pizzeria, driving
   * to your house, an ice cream van round (needs `van`), or a free drive round town with friends (`roam`: give
   * `stop={ROAM_STOP}` from together.ts and `together`).
   */
  purpose?: 'delivery' | 'market' | 'home' | 'house' | 'friend' | 'place' | 'van' | 'roam' | 'pickup' | 'fare' | 'ride' | 'cab';
  /** what's in the car on a delivery (the words at the end: "Hot and perfect!" for a pizza) */
  goods?: Goods;
  /** Other places you may pull up at on the way (shops in town). Stopping at one ends the drive there. */
  stops?: House[];
  /** A van round: you drive the ice cream van, with no house to reach. The round (components/van/VanRound.tsx) runs the logic. */
  van?: VanDriveMode;
  /** Multiplayer: other players driving in the same town (see together.ts). */
  together?: DriveTogether;
  /** On foot, no car: you walk (no fuel, no traffic cameras), and these pets come along. */
  onFoot?: boolean;
  pets?: readonly { kind: string; name: string }[];
  /**
   * Riding in another player's car (src/mp/rides.ts): you don't drive. Each frame the car goes where theirs is
   * (`pose`, null while it can't be seen), their car isn't drawn twice, and nothing of yours is sent to town.
   * Use with purpose="ride", `stop={ROAM_STOP}` and `car` in their car's look.
   */
  ride?: { id: string; pose(): { x: number; y: number; a: number; v: number } | null; /** who's in the car (the 3D view shows them) */ view?: RideView };
  /**
   * Someone else drives you along `pts` (a taxi): you sit in the back and watch. `onStep` hears how far along you
   * are (0 … 1) every frame. Use with purpose="cab" and a `stop` at the end of the way.
   */
  chauffeur?: { pts: Pt[]; view: RideView; top?: number; onStep?(k: number): void };
  /** More on screen over the drive (the taxi's meter and its "Get out" button). */
  hud?: ReactNode;
}

/**
 * A van round plugged into the drive. The drive keeps the car, the camera, the renderers and the controls;
 * the round decides everything else through these.
 */
export interface VanDriveMode {
  /** Every frame while driving, after the van moved. Return true when the round is over (the drive stops there). */
  tick(car: CarState, dt: number, gas: boolean): boolean;
  /** Space, H or the horn button. */
  beep(): void;
  /** What to draw this frame (people, spots, phone orders). */
  view(): VanView;
  /** The round's header stats (in place of time / par / bumps). */
  stats: ReactNode;
  /** The round's toasts, panels and results, over the drive. */
  hud: ReactNode;
  /** The serving panel is up: hide the touch pedals. */
  busy?: boolean;
  /** "End round" (after "are you sure?"). */
  quit(): void;
}

const WORDS = {
  delivery: { title: (n: string) => `Deliver to ${n}`, there: 'Delivered!', live: (n: string) => `Delivered to ${n}!`, skip: (n: string) => `It still gets to ${n}, but the tip is smaller.`, help: 'Drive the delivery to', stop: 'to deliver' },
  market: { title: () => 'Drive to the market', there: 'At the market!', live: () => 'You’re at the market!', skip: () => 'You still get to the market.', help: 'Drive to', stop: 'to park' },
  house: { title: () => 'Drive home', there: 'Home!', live: () => 'You’re home!', skip: () => 'You still get home.', help: 'Drive home to', stop: 'to park' },
  home: { title: () => 'Drive back to the pizzeria', there: 'Home!', live: () => 'You’re back at Pizzeria Pool!', skip: () => 'You still get back to the pizzeria.', help: 'Drive back to', stop: 'to park' },
  friend: { title: (n: string) => `Drive to ${n}’s house`, there: 'You’re here!', live: (n: string) => `You’re at ${n}’s house!`, skip: (n: string) => `You still get to ${n}’s house.`, help: 'Drive to', stop: 'to visit' },
  place: { title: (n: string) => `Drive to ${n}`, there: 'You’re here!', live: (n: string) => `You’re at ${n}!`, skip: (n: string) => `You still get to ${n}.`, help: 'Drive to', stop: 'to park' },
  ride: { title: (n: string) => `Riding with ${n}`, there: 'Out!', live: (n: string) => `Riding with ${n}.`, skip: () => 'You stay in the car.', help: 'You’re a passenger: sit back and ride. Your friend drives; get out when the car has stopped. There is no house to reach', stop: 'to park' },
  roam: { title: () => 'Driving around town', there: 'Done!', live: () => 'Done driving.', skip: () => 'You can drive around town together again any time.', help: 'Drive anywhere you like with your friends. There is no house to reach', stop: 'to park' },
  cab: { title: (n: string) => `Taxi to ${n}`, there: 'Here!', live: (n: string) => `In a taxi to ${n}.`, skip: () => 'You stay in the taxi.', help: 'You’re in the back of a taxi: sit back and ride. The driver takes you there', stop: 'to get out' },
  pickup: { title: (n: string) => `Pick up ${n}`, there: 'Picked up!', live: (n: string) => `${n} hops in the back.`, skip: (n: string) => `${n} still gets picked up.`, help: 'Drive the taxi to pick up your passenger at', stop: 'to pick up' },
  fare: { title: (n: string) => `Take ${n} there`, there: 'Dropped off!', live: (n: string) => `${n} pays the fare and hops out.`, skip: (n: string) => `${n} still gets there.`, help: 'Drive your passenger to', stop: 'to drop off' },
  van: { title: () => 'Ice cream van', there: 'Round over!', live: () => 'Round over!', skip: () => 'You keep what you’ve earned so far.', help: 'Drive the ice cream van round town. Start near', stop: 'to park' },
};

/** The drive's words, for a walk: "Walk to the market", "Walk into the bay to visit…". */
export const toFoot = (t: string) => t
  .replace(/\bDrive\b/g, 'Walk').replace(/\bdrive\b/g, 'walk').replace(/\bDriving\b/g, 'Walking').replace(/\bdriving\b/g, 'walking')
  .replace(/\bPark in the car park\b/g, 'Walk into the car park').replace(/\bPark in the bay\b/g, 'Walk into the bay').replace(/\bParked at\b/g, 'At')
  .replace(/\bpulled up at\b/g, 'stopped at').replace(/\bSlow down and stop\b/g, 'Stop');
type Words = (typeof WORDS)[keyof typeof WORDS];
function onFootWords(w: Words): Words {
  return { ...w, title: (n: string) => toFoot(w.title(n)), live: (n: string) => toFoot(w.live(n)), skip: (n: string) => toFoot(w.skip(n)), help: toFoot(w.help), stop: w.stop === 'to park' ? 'to go in' : w.stop };
}

type Phase = 'count' | 'drive' | 'arrived' | 'result';
type Key = 'up' | 'down' | 'left' | 'right';
/** 'loading': fetching three.js; '3d': the cartoon town; '2d': the satellite view from above (picked, no WebGL, or three.js failed). */
type Mode = 'loading' | '3d' | '2d';
const KEYS: Record<string, Key> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
const COUNT_STEP = 0.8;
/** Give up on three.js and drive in 2D if it takes longer than this to arrive. */
const LOAD_TIMEOUT = 12000;

export const fmtTime = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

// ---------------------------------------------------------------------------------------------------------------
// The 3D renderer lives in its own chunk with three.js, fetched the first time a drive opens.

let load3d: Promise<CreateRenderer> | null = null;
/** Start fetching the 3D drive (three.js) ahead of time, e.g. when the oven starts. Safe to call many times. */
export function preloadDrive3D(): Promise<CreateRenderer> {
  if (!load3d) {
    load3d = import('./three/scene').then((m) => m.createRenderer3D);
    load3d.catch(() => { load3d = null; });   // try again next drive
  }
  return load3d;
}

// The satellite view (top-down 2D) is fetched on demand too (a small chunk).
let load2d: Promise<CreateRenderer> | null = null;
function loadDrive2D(): Promise<CreateRenderer> {
  if (!load2d) {
    load2d = import('./render2d').then((m) => m.createRenderer2D);
    load2d.catch(() => { load2d = null; });
  }
  return load2d;
}

interface Game {
  car: CarState;
  npcs: Npc[];
  rnd: () => number;
  keys: Record<Key, boolean>;
  touch: Record<Key, boolean>;
  time: number;
  count: number;
  phase: Phase;
  arrivedAt: number;
  shake: number;
  horn: number;
  bumpText: number;
  boost: number;
  emit: number;
  hudTick: number;
  clock: number;
  paused: boolean;
  goHidden: boolean;
  view: CameraView;
  events: DriveEvent[];
  /** the side stop you pulled up at, if any */
  side: House | null;
  /** the shop whose bay you're parked in right now (you can go in), or the house you've stopped at: asks first */
  parked: House | null;
  /** you said "Not now" at this house's door: no asking again until you drive away from it */
  notNow: string;
  /** going home: no score card, you just go in */
  noCard: boolean;
  /** seconds the walk from the car into the shop lasts (0: you didn't walk in) */
  walk: number;
  /** distance driven (world units) and where the car was last frame, for the fuel gauge */
  dist: number;
  lx: number;
  ly: number;
  /** the tank ran dry on this drive */
  out: boolean;
  /** other players' cars this frame (multiplayer), and when we last bumped one */
  others: readonly OtherCar[];
  friendBump: number;
  /** red lights you drove through, and when the last one was */
  reds: number;
  redAt: number;
  /** the police after you (a camera saw you run a red), when the siren last went, and the police car that
   *  stopped you, staying put behind you for a moment after the ticket */
  chase: Chase | null;
  siren: number;
  copStay: { car: OtherCar; t: number } | null;
  /** someone else is driving (the police taking you to prison, a taxi): the way, who's in the car, and what happens at the end */
  auto: { ap: Autopilot; view: RideView; there(): void } | null;
}

/** The police car as the renderers draw other cars. */
const copCar = (c: { x: number; y: number; a: number; v: number }): OtherCar => ({
  id: 'police', name: 'Police', x: c.x, y: c.y, a: c.a, v: c.v, color: '#1E3A8A', model: 'hatch', roofSign: false, horn: 0, work: 'none', police: true,
});

/** The police car that takes you to prison: the officer at the wheel, you in the back. */
const OFFICER = { skin: '#C98E64', hair: '#2B2118', hairStyle: 0 as const, shirt: '#1E3A8A' };
const escortView = (): RideView => ({ key: 'police', paint: '#F5F7FB', model: 'hatch', sign: 'police', driver: OFFICER, hat: 'police', me: playerLook(), back: true });
/** How fast the police drive you there (a little under the town's top speed). */
const ESCORT_SPEED = 105;

export function DeliveryDrive({ customerName, houseId, car: carLook, weather = 'clear', reducedMotion = false, sfx, onCar, onDone, stop, from, purpose = 'delivery', goods = 'pizza', stops, van, together, onFoot: footProp, pets, ride, chauffeur, hud }: DeliveryDriveProps) {
  const isVan = purpose === 'van' && !!van;
  const passenger = (!!ride || !!chauffeur) && !isVan;
  const chauffeurRef = useRef(chauffeur);
  chauffeurRef.current = chauffeur;
  const onFoot = !!footProp && !isVan && !passenger;
  const roam = purpose === 'roam' || passenger;
  const rideRef = useRef(ride);
  rideRef.current = ride;
  const vanRef = useRef(van);
  vanRef.current = van;
  const togetherRef = useRef(together);
  togetherRef.current = together;
  const house = stop ?? HOUSE_BY[houseId] ?? HOUSES[0];
  const par = parFor(house, TOWN, from);
  const words = onFoot ? onFootWords(WORDS[purpose]) : WORDS[purpose];
  // the shop you set off from doesn't count until you drive somewhere else
  const start = from ?? TOWN.start;
  const sides = (isVan ? [] : stops ?? []).filter((x) => x.id !== house.id);
  // the place you set off from (your house, a friend's) only counts once you've driven away from it
  const leftFrom = useRef<Set<string> | null>(null);
  leftFrom.current ??= new Set(sides.filter((x) => Math.hypot(x.curb.x - start.x, x.curb.y - start.y) <= ARRIVE_R).map((x) => x.id));
  // the drive reads them every frame: friends who get home while you drive become stops too
  const sidesRef = useRef(sides);
  sidesRef.current = sides;
  const [sideName, setSideName] = useState('');
  /** walking into this shop (a small label instead of the big arrival banner, so you can watch the walk) */
  const [walkingInto, setWalkingInto] = useState('');
  /** the shop whose bay you're parked in: shows the "Go in" button */
  const [parkedAt, setParkedAt] = useState<House | null>(null);
  // the town's weather (rain, snow) unless the shop's day brought its own (a rainy day, a power cut)
  const [town] = useState(() => ({ road: weather === 'clear' ? weatherRoad(townWeather().id) : null, fireworks: isOn('fireworks') }));
  const roadWeather = town.road?.sky === 'rain' ? 'rain' : weather;
  const base = { ...carOpts(carLook.fast, roadWeather), ...(town.road?.snow ? { grip: town.road.grip } : {}) };
  // the sky follows the town's clock (rain stays rain): set when the drive starts
  const [sky] = useState(() => skyFor(roadWeather, hourNow()));
  const opts = onFoot ? { grip: 1, topSpeed: FOOT_TOP_SPEED, foot: true } : { ...base, topSpeed: carLook.top ?? base.topSpeed };
  // fuel: the van round has its own; any other drive uses your car's tank
  const fuel = useRef<{ start: number; use: number; tank: number } | null>(null);
  if (!fuel.current) {
    const gar = getGarage();
    fuel.current = isVan || onFoot || passenger ? { start: Infinity, use: 0, tank: 1 } : { start: fuelOf(gar), use: CAR_BY[gar.active].use, tank: CAR_BY[gar.active].tank };
  }
  /** Litres, as the gauge shows them: tenths when the tank is nearly dry. */
  const litres = (l: number) => `${l < 10 ? Math.floor(l * 10) / 10 : Math.round(l)} L`;
  const fuelLeft = (d: number) => Math.max(0, fuel.current!.start - d * FUEL_PER_UNIT * fuel.current!.use);

  // the world style: cartoon (3D) unless you picked satellite, or this device can't do 3D
  const [noCartoon, setNoCartoon] = useState(() => (webglAvailable() ? '' : NO_WEBGL_REASON));
  const [mode, setMode] = useState<Mode>(() => (webglAvailable() && loadWorldStyle() === 'cartoon' ? 'loading' : '2d'));
  const [view, setView] = useState<CameraView>(savedView);
  const [phase, setPhase] = useState<Phase>('count');
  const [countLabel, setCountLabel] = useState('3');
  const [confirm, setConfirm] = useState(false);
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0));
  const [result, setResult] = useState<DriveResult | null>(null);
  const [hint, setHint] = useState('');
  /** "You ran a red light!" for a moment, and how many you ran (for the result card) */
  const [redFlash, setRedFlash] = useState(false);
  const [reds, setReds] = useState(0);
  useEffect(() => { if (!redFlash) return; const id = setTimeout(() => setRedFlash(false), 2200); return () => clearTimeout(id); }, [redFlash]);
  /** The police: a camera flash, coming after you, pull over now, a ticket; and arrested (the prison screen). */
  const [cop, setCop] = useState<'' | 'camera' | 'coming' | 'pullover' | 'ticket'>('');
  const [ticket, setTicket] = useState(0);
  const [flash, setFlash] = useState(0);
  const [jailed, setJailed] = useState(false);
  /** riding in the back of the police car to the prison */
  const [escort, setEscort] = useState(false);
  const jailedRef = useRef(false);
  jailedRef.current = jailed || escort;
  useEffect(() => {
    if (cop !== 'camera' && cop !== 'ticket') return;
    const id = setTimeout(() => setCop((c) => (c === 'camera' ? 'coming' : c === 'ticket' ? '' : c)), cop === 'camera' ? 2600 : 5000);
    return () => clearTimeout(id);
  }, [cop]);
  const [live, setLiveRaw] = useState('Get ready. 3');
  const setLive = useCallback((t: string) => setLiveRaw(footProp ? toFoot(t) : t), [footProp]);
  const [pressed, setPressed] = useState<Record<string, boolean>>({});
  // Slice Maps, the phone's maps app: open (the drive waits), and the waypoint you asked it for directions to
  const [phone, setPhone] = useState<{ x: number; y: number; a: number } | null>(null);
  const [wp, setWp] = useState<Waypoint | null>(null);
  const [navDone, setNavDone] = useState('');
  const phoneRef = useRef(false);
  phoneRef.current = !!phone;
  const nav = useRef<{ wp: Waypoint; pts: { x: number; y: number }[]; len: number; t: number } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const bumpsRef = useRef<HTMLSpanElement>(null);
  const distRef = useRef<HTMLSpanElement>(null);
  const fuelRef = useRef<HTMLSpanElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const guideRef = useRef<HTMLDivElement>(null);
  const guideArrowRef = useRef<HTMLSpanElement>(null);
  const guideDistRef = useRef<HTMLSpanElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const create3d = useRef<CreateRenderer | null>(null);
  const create2d = useRef<CreateRenderer | null>(null);
  const [ready2d, setReady2d] = useState(false);
  const loaded = mode === '3d' || (mode === '2d' && ready2d);
  // in the driver's seat: swipe, drag or Q / E to look round (side windows, back seat, the van's hatch)
  const look = useLookAround({ on: mode === '3d' && view === 'driver' && phase !== 'result', van: isVan, reduced: reducedMotion, touch, say: setLive });

  const cb = useRef({ sfx, onCar, onDone });
  cb.current = { sfx, onCar, onDone };
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const g = useRef<Game | null>(null);
  if (!g.current) {
    const rnd = seeded(Math.floor(Math.random() * 1e9));
    const car = startCar(TOWN, from);
    g.current = {
      car, npcs: createTraffic(10, rnd), rnd, keys: { up: false, down: false, left: false, right: false }, touch: { up: false, down: false, left: false, right: false },
      time: 0, count: COUNT_STEP * 3, phase: 'count', arrivedAt: 0, shake: 0, horn: 0, bumpText: 0, boost: 0, emit: 0, hudTick: 0, clock: 0,
      paused: false, goHidden: false, view: savedView(), events: [], side: null, parked: null, notNow: '', noCard: false, walk: 0,
      dist: 0, lx: car.x, ly: car.y, out: fuelLeft(0) <= 0, others: [], friendBump: -9, reds: 0, redAt: -9, chase: null, siren: 0, copStay: null,
      auto: chauffeur ? { ap: startAutopilot(chauffeur.pts, chauffeur.top ?? 95), view: chauffeur.view, there: () => { /* the taxi's own screen says what's next */ } } : null,
    };
  }

  // when the drive is over: fuel used and dents go on your car, and something may happen in town
  useEffect(() => () => {
    const G = g.current;
    // the drive ended with the police still after you: the camera's ticket comes in the post
    if (G?.chase) { policeNews({ kind: 'fine', amount: FINE * G.chase.strikes }); G.chase = null; }
    if (isVan || onFoot || passenger || !G || G.dist < 30) return;
    updateGarage((x) => drove(x, G.dist, G.car.bumps));
    recordDrive();
  }, [isVan, onFoot, passenger]);

  // fetch three.js (once per app run); fall back to the 2D drive if it fails or takes too long
  useEffect(() => {
    if (mode !== 'loading') return;
    let live = true;
    const fail = () => { if (live) { setMode('2d'); setNoCartoon('The cartoon town couldn’t load. Try again on your next drive.'); } };
    const timer = window.setTimeout(fail, LOAD_TIMEOUT);
    preloadDrive3D().then(
      (create) => { if (live && modeRef.current === 'loading') { create3d.current = create; setMode('3d'); } },
      fail,
    ).finally(() => window.clearTimeout(timer));
    return () => { live = false; window.clearTimeout(timer); };
  }, [mode]);

  // the 2D fallback: fetch its small chunk (retrying if the network hiccups)
  useEffect(() => {
    if (mode !== '2d' || create2d.current) return;
    let live = true, timer = 0;
    const get = () => loadDrive2D().then(
      (create) => { if (live) { create2d.current = create; setReady2d(true); } },
      () => { if (live) timer = window.setTimeout(get, 1500); },
    );
    get();
    return () => { live = false; window.clearTimeout(timer); };
  }, [mode]);

  const honk = useCallback(() => {
    const G = g.current!;
    if (G.horn > 0.15 || G.phase === 'result' || rideRef.current) return;
    G.horn = 0.5;
    G.events.push({ kind: 'honk' });
    cb.current.sfx?.('horn');
    togetherRef.current?.honk();
    if (G.phase === 'drive') vanRef.current?.beep();
  }, []);

  const toggleView = useCallback(() => {
    const G = g.current!;
    G.view = G.view === 'chase' ? 'driver' : 'chase';
    setView(G.view);
    try { localStorage.setItem(VIEW_KEY, G.view); } catch { /* private mode */ }
  }, []);

  /** Stopped by the police (or you got where you were going first: the camera's ticket comes anyway): a fine. */
  const giveTicket = (byPost: boolean) => {
    const G = g.current!;
    const c = G.chase;
    if (!c) return;
    const amount = FINE * c.strikes;
    if (!byPost && policeOut(c)) G.copStay = { car: { ...copCar(c), v: 0 }, t: 4 };
    G.chase = null;
    policeNews({ kind: 'fine', amount });
    setTicket(amount); setCop('ticket');
    setLive(byPost
      ? `The traffic camera's ticket caught up with you: a ${amount} dollar fine for running a red light.`
      : `You pulled over. The police officer writes you a ticket: a ${amount} dollar fine for running a red light. Drive on carefully.`);
  };
  /** You didn't stop: arrested. You ride in the back of the police car to the Town Prison (the officer drives), and
   *  the drive waits there until you're out. */
  const arrest = () => {
    const G = g.current!;
    const way = roadWay(G.car, PRISON_STOP.curb) ?? [{ x: G.car.x, y: G.car.y }, PRISON_STOP.curb];
    // the police car pulls up where you stopped; you get in the back, and it drives off with you
    G.auto = { ap: startAutopilot([{ x: G.car.x, y: G.car.y }, ...way], ESCORT_SPEED), view: escortView(), there: toPrison };
    G.chase = null; G.copStay = null; G.car.vx = 0; G.car.vy = 0; G.boost = 0;
    (Object.keys(G.keys) as Key[]).forEach((k) => { G.keys[k] = false; G.touch[k] = false; });
    setPressed({}); setCop(''); setRedFlash(false); setEscort(true);
    policeNews({ kind: 'arrest' });
    cb.current.sfx?.('siren');
    setLive('You did not stop for the police. You are arrested: you sit in the back of the police car, and the officer drives you to the Town Prison.');
  };
  /** At the prison gate: in you go. */
  const toPrison = () => {
    const G = g.current!;
    G.auto = null; G.paused = true; G.car.vx = 0; G.car.vy = 0;
    setEscort(false); setJailed(true);
    setLive('Here is the Town Prison. The officer walks you inside.');
  };
  /** "Skip to the prison": the rest of the ride in a blink. */
  const skipEscort = () => {
    const G = g.current!;
    if (!G.auto || G.auto.view.key !== 'police') return;
    const end = G.auto.ap.pts[G.auto.ap.pts.length - 1];
    Object.assign(G.car, { x: end.x, y: end.y, vx: 0, vy: 0, steer: 0 });
    G.lx = end.x; G.ly = end.y;
    toPrison();
  };
  /** The police car is still driving over from the station. */
  const G_route = () => !!g.current?.chase?.route;
  const giveTicketRef = useRef(giveTicket);
  giveTicketRef.current = giveTicket;
  /** Out of prison (time served, or bail paid): your car is waiting outside the gate. */
  const release = useCallback((paid: boolean) => {
    const G = g.current!;
    const p = leaveFrom(PRISON_STOP);
    Object.assign(G.car, { x: p.x, y: p.y, a: p.a, vx: 0, vy: 0, steer: 0 });
    G.lx = p.x; G.ly = p.y;
    setJailed(false);
    policeNews({ kind: 'released' });
    setLive(paid ? 'You paid bail. Your car is outside the prison gate: drive on, and stop at red lights!' : 'Time served. Your car is outside the prison gate: drive on, and stop at red lights!');
    requestAnimationFrame(() => stageRef.current?.focus());
  }, []);

  /** Stopped at a house's door and asked to go in: "Not now" (drive off, or stay in the car). */
  const notNow = useCallback(() => {
    const G = g.current!;
    const s = G.parked;
    if (!s || s.bay || G.phase !== 'drive') return;
    G.notNow = s.id; G.parked = null; setParkedAt(null);
    setLive(`You stay in the car. Drive away and come back to ${placeName(s)} to go in.`);
    requestAnimationFrame(() => stageRef.current?.focus());
  }, []);

  /** Parked in a bay: get out and walk into the shop. The drive ends when the walk is over. */
  const goIn = useCallback(() => {
    const G = g.current!;
    const s = G.parked;
    if (!s || G.phase !== 'drive' || G.paused) return;
    if (G.chase) giveTicketRef.current(true);
    G.phase = 'arrived'; G.arrivedAt = G.clock; G.car.vx = 0; G.car.vy = 0; G.boost = 0;
    G.walk = reducedMotion || onFoot ? 0.5 : WALK_IN_SECONDS;
    G.parked = null; setParkedAt(null);
    if (s.id !== house.id || purpose === 'friend' || purpose === 'place') { G.side = s; setSideName(placeName(s)); }
    else if (purpose === 'house') G.noCard = true;
    setPhase('arrived');
    setWalkingInto(placeName(s));
    setLive(onFoot ? `You walk into ${placeName(s)}.` : `You get out and walk into ${placeName(s)}.`);
    if (!onFoot) G.events.push({ kind: 'walkIn', from: walkFrom(G.car, s), door: s.door });
    cb.current.sfx?.('arrive');
    requestAnimationFrame(() => stageRef.current?.focus());
  }, [house.id, reducedMotion, purpose, onFoot]);

  /** Switch between the satellite view and the cartoon town, mid-drive too (the car, time and score carry on). */
  const noCartoonRef = useRef(noCartoon);
  noCartoonRef.current = noCartoon;
  const toggleStyle = useCallback(() => {
    if (g.current!.phase === 'result') return;
    const now: WorldStyle = modeRef.current === '2d' ? 'satellite' : 'cartoon';
    const next = otherWorldStyle(now);
    if (next === 'cartoon' && noCartoonRef.current) return;
    saveWorldStyle(next);
    setLive(next === 'satellite' ? 'Satellite view: the town from above.' : 'Cartoon town.');
    setMode(next === 'satellite' ? '2d' : create3d.current ? '3d' : 'loading');
  }, []);

  const finish = useCallback((r: DriveResult) => { cb.current.onDone(r); }, []);
  const skip = useCallback(() => {
    const G = g.current!;
    if (vanRef.current) { setConfirm(false); vanRef.current.quit(); return; }
    finish({ seconds: Math.round(G.time * 10) / 10, bumps: G.car.bumps, stars: 1, tipMult: 0.8, skipped: true });
  }, [finish]);
  const askSkip = useCallback(() => { if (!jailedRef.current && (g.current!.phase === 'count' || g.current!.phase === 'drive')) setConfirm(true); }, []);
  const keepDriving = useCallback(() => { setConfirm(false); requestAnimationFrame(() => stageRef.current?.focus()); }, []);

  // the phone: the drive waits while it's out; Directions in it sets a waypoint the guide arrow and minimap follow
  const openPhone = useCallback(() => {
    const G = g.current!;
    if (G.phase === 'result' || confirmRef.current) return;
    (Object.keys(G.keys) as Key[]).forEach((k) => { G.keys[k] = false; G.touch[k] = false; });
    setPressed({});
    setPhone({ x: G.car.x, y: G.car.y, a: G.car.a });
  }, []);
  const closePhone = useCallback(() => { setPhone(null); requestAnimationFrame(() => stageRef.current?.focus()); }, []);
  const navigate = useCallback((w: Waypoint) => {
    const r = routeBetween(g.current!.car, w.goal);
    nav.current = { wp: w, pts: r?.pts ?? [w.goal.pt], len: r?.length ?? 0, t: 0.4 };
    setWp(w); setNavDone('');
    setLive(`Directions to ${w.name}. Follow the yellow arrow.`);
  }, []);
  const stopNav = useCallback(() => {
    nav.current = null; setWp(null);
    setLive(`Directions off. Back to ${house.label}.`);
  }, [house.label]);
  useEffect(() => {
    if (!navDone) return;
    const t = window.setTimeout(() => setNavDone(''), 3000);
    return () => window.clearTimeout(t);
  }, [navDone]);

  // keyboard
  useEffect(() => {
    const G = g.current!;
    const down = (e: globalThis.KeyboardEvent) => {
      if (confirmRef.current || phoneRef.current || jailedRef.current || G.phase === 'result') return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('.sm-phone')) return; // using the phone (the town chat)
      const onControl = !!t && t !== stageRef.current && /^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(t.tagName);
      const k = KEYS[e.code];
      if (k) { e.preventDefault(); G.keys[k] = true; return; }
      if (!e.metaKey && !e.ctrlKey && !e.altKey && !(t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) && look.key(e.code, !!G.parked)) { e.preventDefault(); return; }
      if ((e.code === 'Space' || e.code === 'KeyH') && !onControl) { e.preventDefault(); if (!e.repeat) honk(); }
      if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'KeyE') && !onControl && G.parked) { e.preventDefault(); if (!e.repeat) goIn(); }
      if (e.code === 'KeyN' && !e.repeat && !onControl && G.parked && !G.parked.bay) { e.preventDefault(); notNow(); }
      if (e.code === 'KeyM' && !e.repeat && !onControl && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); openPhone(); return; }
      if (e.code === 'KeyC' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && modeRef.current === '3d') { e.preventDefault(); toggleView(); }
      if (e.code === 'KeyV' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !(t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))) { e.preventDefault(); toggleStyle(); }
    };
    const up = (e: globalThis.KeyboardEvent) => { const k = KEYS[e.code]; if (k) { G.keys[k] = false; } };
    const clear = () => { (Object.keys(G.keys) as Key[]).forEach((k) => { G.keys[k] = false; G.touch[k] = false; }); setPressed({}); };
    const vis = () => { if (document.hidden) clear(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [honk, toggleView, toggleStyle, goIn, notNow, openPhone, look.key]);

  // focus the driving area on open; the result's button when it shows; "keep driving" when asked to skip
  useEffect(() => { stageRef.current?.focus(); }, []);
  useEffect(() => { if (phase === 'result') continueRef.current?.focus(); }, [phase]);
  useEffect(() => { if (confirm) keepRef.current?.focus(); }, [confirm]);
  useEffect(() => { g.current!.paused = confirm || !!phone || jailed; }, [confirm, phone, jailed]);

  // the game loop: runs once a renderer is ready (the countdown waits for three.js)
  useEffect(() => {
    if (!loaded) return;
    const G = g.current!;
    const canvas = canvasRef.current!, mini = miniRef.current!, stage = stageRef.current!;
    const mctx = mini.getContext('2d');
    if (!mctx) return;
    const setup = { house, customerName, weather: sky, reducedMotion, car: carLook, lowPower: touch, vehicle: isVan ? 'van' as const : onFoot ? 'foot' as const : 'car' as const, pets: onFoot ? pets : undefined, snow: !!town.road?.snow, fireworks: town.fireworks && (dayPart(hourNow()) === 'night' || dayPart(hourNow()) === 'dusk') };
    let renderer: DriveRenderer;
    try {
      renderer = mode === '3d' && create3d.current
        ? create3d.current(canvas, setup, () => setMode('2d'))
        : create2d.current!(canvas, setup, () => {});
    } catch (err) {
      if (mode === '3d') { console.warn('3D drive unavailable, using the satellite view', err); setMode('2d'); setNoCartoon('The cartoon town couldn’t start on this device.'); }
      return;
    }
    const miniTown = document.createElement('canvas');
    if (import.meta.env.DEV) {
      // browser checks only: put the car, stopped, in a shop's parking bay (the nearest, or one by kind)
      (window as unknown as { __ppDrivePark?: (kind?: string) => string }).__ppDrivePark = (kind) => {
        const d = (p: { x: number; y: number }) => Math.hypot(p.x - G.car.x, p.y - G.car.y);
        const shop = TOWN.shops.find((x) => x.kind === kind) ?? [...TOWN.shops].sort((p, q) => d(p.bay) - d(q.bay))[0];
        Object.assign(G.car, { x: shop.bay.x, y: shop.bay.y, a: shop.bay.a, vx: 0, vy: 0, steer: 0 });
        return shop.kind;
      };
      // browser checks only: a traffic camera calls the police on you, or you're arrested on the spot
      const w = window as unknown as { __ppCallCops?: () => void; __ppArrest?: () => void };
      w.__ppCallCops = () => { G.chase = startChase(G.car, G.car, { out: stationExit(), plan: (a, b) => roadWay(a, b) }); G.siren = 1.2; setCop('camera'); };
      w.__ppArrest = () => arrest();
    }
    let dpr = 1, MW = 0, MH = 0, ms = 1;

    const resize = () => {
      renderer.resize(stage.clientWidth, stage.clientHeight);
      dpr = Math.min(3, window.devicePixelRatio || 1);
      MW = mini.clientWidth; MH = mini.clientHeight;
      mini.width = Math.max(1, Math.round(MW * dpr)); mini.height = Math.max(1, Math.round(MH * dpr));
      ms = Math.min(MW / TOWN.w, MH / TOWN.h);
      miniTown.width = mini.width; miniTown.height = mini.height;
      const tctx = miniTown.getContext('2d')!;
      tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintMiniTown(tctx, ms);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    ro.observe(mini);

    let raf = 0, last = performance.now();
    let lastHint = '';
    const setHintOnce = (h: string) => { if (onFoot) h = toFoot(h); if (h !== lastHint) { lastHint = h; setHint(h); } };

    const update = (dt: number) => {
      const here = leftFrom.current!;
      for (const id of here) {
        const x = sidesRef.current.find((y) => y.id === id);
        if (!x || Math.hypot(G.car.x - x.curb.x, G.car.y - x.curb.y) > ARRIVE_R * 3) here.delete(id);
      }
      const sides = here.size ? sidesRef.current.filter((x) => !here.has(x.id)) : sidesRef.current;
      G.clock += dt;
      if (import.meta.env.DEV) { const w = window as unknown as { __car?: CarState; __ppDrive?: Game }; w.__car = G.car; w.__ppDrive = G; } // browser checks only
      const input = {
        up: G.keys.up || G.touch.up, down: G.keys.down || G.touch.down,
        left: G.keys.left || G.touch.left, right: G.keys.right || G.touch.right,
      };
      if (G.phase === 'count') {
        const before = Math.ceil(G.count / COUNT_STEP);
        G.count -= rideRef.current || chauffeurRef.current ? G.count : dt;
        const now = Math.ceil(G.count / COUNT_STEP);
        if (G.count <= 0) {
          G.phase = 'drive'; setPhase('drive'); setCountLabel('Go!'); setLive('Go!');
          G.events.push({ kind: 'go' });
          if (!onFoot && !rideRef.current && !chauffeurRef.current) cb.current.sfx?.('start');
        } else if (now !== before) { setCountLabel(String(now)); setLive(String(now)); }
      } else if (G.phase === 'drive' && G.auto) {
        // someone else is driving: the police to the prison, a taxi to where you're going
        G.time += dt;
        const A = G.auto;
        const there = stepAutopilot(A.ap, G.car, dt);
        G.dist += Math.hypot(G.car.x - G.lx, G.car.y - G.ly);
        G.lx = G.car.x; G.ly = G.car.y;
        chauffeurRef.current?.onStep?.(A.ap.len > 0 ? A.ap.s / A.ap.len : 1);
        if (A.view.key === 'police' && (G.siren -= dt) <= 0) { G.siren = 2.4; cb.current.sfx?.('siren'); }
        if (there) { const t = A.there; t(); }
      } else if (G.phase === 'drive' && rideRef.current) {
        // a passenger: the car is wherever the driver's is (their smoothed position from town)
        G.time += dt;
        const p = rideRef.current.pose();
        if (p) {
          Object.assign(G.car, { x: p.x, y: p.y, a: p.a, vx: p.v * Math.cos(p.a), vy: p.v * Math.sin(p.a), steer: 0 });
          G.dist += Math.hypot(G.car.x - G.lx, G.car.y - G.ly);
          G.lx = G.car.x; G.ly = G.car.y;
        }
      } else if (G.phase === 'drive') {
        G.time += dt;
        // boost pads: a push forwards and a higher top speed for a moment
        G.boost = Math.max(0, G.boost - dt);
        if (!onFoot && G.boost < BOOST_SECONDS - 0.4 && boostPadAt(G.car) && kickCar(G.car, opts.topSpeed * 1.2)) {
          G.boost = BOOST_SECONDS;
          G.events.push({ kind: 'boost' });
        }
        const was = { x: G.car.x, y: G.car.y };
        stepCar(G.car, input, dt, { ...opts, topSpeed: G.out ? Math.min(CRAWL_SPEED, opts.topSpeed) : boostTop(opts.topSpeed, G.boost), npcs: G.npcs });
        G.dist += Math.hypot(G.car.x - G.lx, G.car.y - G.ly);
        G.lx = G.car.x; G.ly = G.car.y;
        // traffic lights: driving over the stop line on red
        // (walking, you cross at the lights: no camera for you)
        const ap = onFoot ? null : ranRed(was, G.car, lightClock());
        if (ap && G.clock - G.redAt > 3) {
          G.redAt = G.clock; G.reds++;
          setRedFlash(true);
          if (vanRef.current) {
            cb.current.sfx?.('bump');
            setLive('You drove through a red light! That counts as a bump. Stop at red lights.');
          } else if (!G.chase) {
            // the junction's camera flashes, and calls the police
            G.chase = startChase(ap, G.car, { out: stationExit(), plan: (a, b) => roadWay(a, b) }); G.siren = 1.2; G.copStay = null;
            cb.current.sfx?.('shutter');
            setFlash((f) => f + 1); setCop('camera');
            setLive('Flash! A traffic camera caught you driving through a red light. A police car is leaving the police station to come after you: when it gets behind you, pull over and stop.');
          } else if (chaseOffence(G.chase) === 'arrest') arrest();
          else { cb.current.sfx?.('shutter'); setFlash((f) => f + 1); setLive('Another red light, with the police right after you! Stop now, or you will be arrested.'); }
        }
        // the police: they follow the way you drove until they're behind you; then stop, or be arrested
        if (G.chase && G.phase === 'drive') {
          const ev = stepChase(G.chase, G.car, speedOf(G.car), dt, input.down);
          if (policeOut(G.chase) && (G.siren -= dt) <= 0) { G.siren = 1.75; cb.current.sfx?.('siren'); }
          if (ev === 'pullover') { setCop('pullover'); setLive('The police are right behind you with their lights on. Pull over and stop the car!'); }
          else if (ev === 'fine') giveTicket(false);
          else if (ev === 'arrest') arrest();
        }
        if (G.copStay && (G.copStay.t -= dt) <= 0) G.copStay = null;
        if (!G.out && fuelLeft(G.dist) <= 0) { G.out = true; G.boost = 0; cb.current.sfx?.('bump'); setLive('Out of fuel! The car can only crawl now.'); }
        // friends' cars: soft bumps (only my car moves, no dents)
        const fh = G.others.length ? bumpOthers(G.car, G.others) : 0;
        if (fh > BUMP_MIN && G.clock - G.friendBump > 0.6 && !G.car.bumped) {
          G.friendBump = G.clock;
          cb.current.sfx?.('bump');
          G.events.push({ kind: 'bump', hit: fh });
        }
        if (G.car.bumped) {
          cb.current.sfx?.('bump');
          G.bumpText = 0.8;
          G.events.push({ kind: 'bump', hit: G.car.hit });
          if (!reducedMotion) G.shake = 0.3;
        }
        const vm = vanRef.current;
        // houses and the pizzeria: stop by the door. Shops have a bay: park in it, then choose to go in (goIn).
        // your home and friends' houses: stop by the door, then you're asked whether to go in
        const asks = (x: House) => asksFirst(x, x === house ? purpose : 'stop');
        const door = vm ? null : [house, ...sides].find((x) => !x.bay && asks(x) && arrived(G.car, x)) ?? null;
        if (!door) G.notNow = '';
        const atHouse = !vm && !door && !house.bay && arrived(G.car, house);
        const side = vm || atHouse || door ? null : sides.find((x) => !x.bay && arrived(G.car, x));
        const bay = vm || atHouse || side ? null : door ? (door.id === G.notNow ? null : door) : [house, ...sides].find((x) => parkedIn(G.car, x, onFoot)) ?? null;
        if (bay !== G.parked) {
          G.parked = bay; setParkedAt(bay);
          if (bay) setLive(bay.bay ? `Parked at ${placeName(bay)}. Press Enter to go in.` : `${doorAsk(bay, purpose, house)} Press Enter to go inside, or N for not now.`);
        }
        if (vm) {
          // a van round: the round decides when it's over
          if (vm.tick(G.car, dt, !!input.up)) { G.phase = 'result'; setPhase('result'); setHintOnce(''); }
        } else if (side || atHouse) {
          if (G.chase) giveTicket(true);
          // visiting a friend: no score, straight in (like a stop on the way)
          if (atHouse && purpose === 'friend') { G.side = house; setSideName(placeName(house)); }
          G.phase = 'arrived'; G.arrivedAt = G.clock; G.car.vx = 0; G.car.vy = 0; G.boost = 0;
          setPhase('arrived'); setHintOnce('');
          if (side) { G.side = side; setSideName(placeName(side)); setLive(`You pulled up at ${placeName(side)}.`); } else setLive(words.live(customerName));
          G.events.push({ kind: 'arrive' });
          cb.current.sfx?.('arrive');
        } else if (bay || door) {
          setHintOnce(bay ? '' : 'Drive on when you’re ready');   // the "Go in" button (or the question at the door) shows instead
        } else {
          const d = Math.hypot(G.car.x - house.curb.x, G.car.y - house.curb.y);
          const toDoor = !house.bay && d < ARRIVE_R * 2.6;
          // near a shop's bay (the place you're heading for first)
          // the nearest bay you're by (Snug Harbour Homes and Lighthouse Tower are neighbours on Cliff Road)
          const bayD = (x: House) => Math.hypot(G.car.x - x.bay!.x, G.car.y - x.bay!.y);
          const nearBay = toDoor ? null : [house, ...sides].filter((x) => x.bay && inBay(G.car, x.bay, 60)).sort((p, q) => bayD(p) - bayD(q))[0];
          const near = toDoor || nearBay ? null : sides.find((x) => !x.bay && Math.hypot(G.car.x - x.curb.x, G.car.y - x.curb.y) < ARRIVE_R * 1.6);
          setHintOnce(toDoor && speedOf(G.car) >= ARRIVE_SPEED ? 'Slow down and stop by the door!'
            : nearBay ? (nearBay.bay!.free ? `Park in the car park to go into ${placeName(nearBay)}` : `Park in the bay to visit ${placeName(nearBay)}`)
            : near ? `Stop here to visit ${placeName(near)}`
            : G.out ? 'Out of fuel! You can only crawl. Fill up at Pump Stop.' : '');
        }
      } else if (G.phase === 'arrived') {
        // after walking into a shop the drive ends as soon as the walk is over
        if (G.side && G.clock - G.arrivedAt > (G.walk || 1.2)) {
          // a stop on the way: no score, straight in
          G.phase = 'result';
          cb.current.onDone({ seconds: Math.round(G.time * 10) / 10, bumps: G.car.bumps + G.reds, stars: 0, tipMult: 1, skipped: false, at: G.side.id });
        } else if ((G.noCard || onFoot) && G.clock - G.arrivedAt > G.walk) {
          // home, or anywhere on foot: you walk in, no score
          // home: you walk in, no score
          G.phase = 'result';
          cb.current.onDone({ seconds: Math.round(G.time * 10) / 10, bumps: G.car.bumps + G.reds, stars: 0, tipMult: 1, skipped: false });
        } else if (!G.side && G.clock - G.arrivedAt > (G.walk || (modeRef.current === '3d' ? 2.2 : 1.4))) {
          // a red light you drove through counts like a bump
          const sc = driveScore({ seconds: G.time, bumps: G.car.bumps + G.reds, par, goods });
          setResult({ seconds: Math.round(G.time * 10) / 10, bumps: G.car.bumps + G.reds, stars: sc.stars, tipMult: sc.tipMult, skipped: false });
          setReds(G.reds);
          G.phase = 'result'; setPhase('result');
        }
      }
      // directions from the phone: follow the route until you get there
      const N = nav.current;
      if (N && G.phase === 'drive') {
        if (reachedWaypoint(G.car, N.wp)) {
          nav.current = null; setWp(null); setNavDone(N.wp.name);
          setLive(`You reached ${N.wp.name}. The arrow points to ${house.label} again.`);
        } else if ((N.t -= dt) <= 0) {
          N.t = 0.4;
          const r = routeBetween(G.car, N.wp.goal);
          if (r) { N.pts = r.pts; N.len = r.length; }
        }
      }
      if (!G.goHidden && G.phase !== 'count' && (G.time > 0.7 || G.phase !== 'drive')) { G.goHidden = true; setCountLabel(''); }
      const lt = lightClock();
      stepTraffic(G.npcs, dt, G.car, G.rnd, TOWN, (c) => stopAhead(c, NPC_HL, lt));
      G.shake = Math.max(0, G.shake - dt);
      G.horn = Math.max(0, G.horn - dt);
      G.bumpText = Math.max(0, G.bumpText - dt);
      // HUD numbers ~10x a second, the car's position ~5x a second
      G.hudTick -= dt;
      if (G.hudTick <= 0) {
        G.hudTick = 0.1;
        const friend = togetherRef.current?.follow() ?? null;
        const goal = friend ?? (roam ? null : vanRef.current ? vanRef.current.view().calls[0]?.curb ?? G.car : house.curb);
        const m = goal ? `${Math.round(Math.hypot(G.car.x - goal.x, G.car.y - goal.y) / 10)} m` : '–';
        if (timeRef.current) timeRef.current.textContent = fmtTime(G.time);
        if (bumpsRef.current) bumpsRef.current.textContent = String(G.car.bumps + G.reds);
        if (clockRef.current) { const h = hourNow(); clockRef.current.textContent = clockLabel(h); }
        if (distRef.current) distRef.current.textContent = m;
        if (fuelRef.current && !isVan) {
          const left = fuelLeft(G.dist);
          fuelRef.current.textContent = litres(left);
          fuelRef.current.parentElement?.parentElement?.classList.toggle('low', left / fuel.current!.tank < 0.2);
        }
        if (guideDistRef.current) guideDistRef.current.textContent = nav.current && !friend ? fmtDistance(nav.current.len) : m;
      }
      G.emit -= dt;
      if (G.emit <= 0 && G.phase !== 'result') {
        G.emit = 0.2;
        cb.current.onCar?.({ x: Math.round(G.car.x), y: Math.round(G.car.y), a: Math.round(G.car.a * 100) / 100 });
      }
      if (G.phase !== 'result' && !rideRef.current) togetherRef.current?.report(G.car);
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (document.hidden) return;
      const run = !G.paused;
      const tg = togetherRef.current;
      const cops = G.chase && policeOut(G.chase) ? [copCar(G.chase)] : G.copStay ? [G.copStay.car] : [];
      const rid = rideRef.current?.id;
      const theirs = tg ? (rid ? tg.cars().filter((c) => c.id !== rid) : tg.cars()) : [];
      G.others = tg ? (cops.length ? [...theirs, ...cops] : theirs) : cops;
      const fol = tg?.follow() ?? null;
      if (run) update(dt);
      const events = G.events;
      G.events = [];
      const vv = vanRef.current?.view();
      look.update(run ? dt : 0, G.car, !!vv?.hatch);
      renderer.render({
        car: G.car, npcs: G.npcs, phase: G.phase, clock: G.clock, time: G.time, dt: run ? dt : 0,
        horn: G.horn, bumpText: G.bumpText, shake: G.shake, boost: G.boost, braking: G.keys.down || G.touch.down, view: G.view, look: look.yaw(), van: vv,
        ride: G.auto?.view ?? rideRef.current?.view,
        ...(tg ? { others: G.others, guide: fol ?? (roam ? null : undefined) } : G.others.length ? { others: G.others } : {}),
      }, events);
      const mv = renderer.mapView();
      const N = nav.current;
      drawMinimap(mctx, miniTown, {
        dpr, ms, view: mv, npcs: G.npcs, car: G.car, house, color: carLook.color, t: G.clock, reduced: reducedMotion, van: vv,
        under: N ? (c) => drawNavMini(c, N.pts, N.wp.pin, ms, G.clock, reducedMotion) : undefined,
      });
      const hm = tg?.homes?.() ?? [];
      if (hm.length || G.others.length) mctx.setTransform(dpr * ms, 0, 0, dpr * ms, 0, 0);
      if (hm.length) drawHomesMini(mctx, hm, ms);
      if (G.others.length) drawOthersMini(mctx, G.others, ms, fol?.id);
      // the HUD guide arrow (3D, or following directions): which way the house is from where the camera looks
      const gEl = guideRef.current, aEl = guideArrowRef.current;
      // following a friend on the flat map, the map draws its own arrow to them: don't show a second one up top
      if (gEl && mv.kind !== 'eye' && fol) gEl.style.visibility = 'hidden';
      else if (gEl && aEl && (mv.kind === 'eye' || N)) {
        // on a van round it points to a phone order, when there is one; following directions, along the route
        // following a friend, it points to them
        const goal = fol ?? (N ? aheadOnRoute(N.pts, G.car, 170) : roam ? null : vv ? vv.calls[0]?.curb : house.curb);
        const show = !!goal && (G.phase === 'drive' || G.phase === 'count');
        gEl.style.visibility = show ? 'visible' : 'hidden';
        gEl.classList.toggle('dv-guide-nav', !!N);
        if (show && goal) {
          const rel = Math.atan2(goal.y - G.car.y, goal.x - G.car.x) - (mv.kind === 'eye' ? mv.a : -Math.PI / 2);
          aEl.style.transform = `rotate(${Math.atan2(Math.sin(rel), Math.cos(rel))}rad)`;
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); };
    // the loop reads the props it needs once: a new drive needs a new component (key it by order id)
  }, [mode, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && phase === 'result') { e.preventDefault(); onContinue(); return; }
    trapFocus(e, confirm ? keepDriving : passenger ? () => {} : askSkip);
  };
  const onContinue = () => { if (result) finish(result); };

  // touch pedals: each button follows its own finger
  const press = (k: Key | 'horn', on: boolean) => (e: RPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (e.pointerType === 'touch' && !touch) setTouch(true);
    if (on) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine without capture */ } }
    setPressed((p) => ({ ...p, [k]: on }));
    if (k === 'horn') { if (on) honk(); return; }
    g.current!.touch[k] = on;
  };
  const pedal = (k: Key | 'horn', label: string, cls: string, icon: JSX.Element) => (
    <button type="button" className={'dv-pad ' + cls + (pressed[k] ? ' on' : '')} aria-label={label} tabIndex={-1}
      onPointerDown={press(k, true)} onPointerUp={press(k, false)} onPointerCancel={press(k, false)} onLostPointerCapture={press(k, false)}
      onContextMenu={(e) => e.preventDefault()}>{icon}</button>
  );

  const sc = result ? driveScore({ seconds: result.seconds, bumps: result.bumps, par, goods }) : null;
  const is3d = mode === '3d';
  const style: WorldStyle = mode === '2d' ? 'satellite' : 'cartoon';

  return (
    <div className="dv-bd" onPointerDown={(e) => { if (e.pointerType === 'touch' && !touch) setTouch(true); }}>
      <div className={'dv-dlg dv-' + sky + (is3d ? ' dv-3d' : '')} role="dialog" aria-modal="true" aria-labelledby="dv-title" aria-describedby="dv-help" onKeyDown={onKey}>
        <div ref={stageRef} className="dv-stage" tabIndex={0} role="application" aria-roledescription="driving game" aria-label={passenger ? `Riding with ${customerName}` : `Drive to ${house.label}`} aria-describedby="dv-help" {...look.stage}>
          <canvas key={mode} ref={canvasRef} className="dv-canvas" aria-hidden="true" />
        </div>

        <header className="dv-top">
          <div className="dv-title">
            <h2 id="dv-title">{words.title(customerName)}</h2>
            {!isVan && !roam && <p className="dv-addr"><PinIcon /> {house.label}</p>}
            <p className="dv-clock" title="The time in town: a day here lasts 24 minutes">Town time <span ref={clockRef}>{`${clockLabel(hourNow())}`}</span>{town.road && town.road.sky !== 'clear' && <span className="dv-wx"> · {town.road.snow ? 'Snow: icy roads' : 'Rain: slippery roads'}</span>}{town.fireworks && <span className="dv-wx"> · Fireworks tonight</span>}</p>
          </div>
          {isVan ? van!.stats : passenger ? null : (
            <dl className="dv-stats">
              <div><dt>Time</dt><dd><span ref={timeRef}>0:00</span></dd></div>
              {!roam && !onFoot && <div><dt>Par</dt><dd>{fmtTime(par)}</dd></div>}
              <div><dt>Bumps</dt><dd><span ref={bumpsRef}>0</span></dd></div>
              <div className="dv-dist"><dt>{roam ? 'Friend' : 'To go'}</dt><dd><span ref={distRef}>–</span></dd></div>
              {!onFoot && <div className={'dv-fuel' + (fuel.current!.start / fuel.current!.tank < 0.2 ? ' low' : '')}><dt>Fuel</dt><dd><span ref={fuelRef}>{litres(fuel.current!.start)}</span></dd></div>}
            </dl>
          )}
          {!passenger && <button type="button" className="btn btn-sm dv-skip" onClick={isVan ? askSkip : skip} disabled={phase === 'arrived' || phase === 'result' || escort}>{isVan ? 'End round' : roam ? 'Stop driving' : onFoot ? 'Skip the walk' : 'Skip drive'}</button>}
        </header>

        <canvas ref={miniRef} className="dv-mini" role="img" aria-label={isVan ? 'Town map: your van, busy spots in pink and phone orders in yellow' : roam ? 'Town map: your car, and your friends as coloured dots with their names' : `Town map: your car and ${house.label}, marked in yellow`} />

        {(is3d || wp) && (
          <div ref={guideRef} className="dv-guide" aria-hidden="true">
            <span ref={guideArrowRef} className="dv-guide-arrow"><GuideArrow /></span>
            <span ref={guideDistRef} className="dv-guide-dist">–</span>
          </div>
        )}
        {phase !== 'result' && (
          <div className="dv-views">
            {/* the world style: satellite (from above) or the cartoon town; V switches */}
            <div className="dv-world" role="group" aria-label="World style (V to switch)">
              {(['satellite', 'cartoon'] as const).map((st) => {
                const on = style === st, off = st === 'cartoon' && !!noCartoon;
                return (
                  <button key={st} type="button" className={'dv-world-b' + (on ? ' on' : '')} aria-pressed={on} aria-disabled={off || undefined}
                    aria-label={WORLD_STYLE_LABEL[st].name} aria-describedby={off ? 'dv-world-why' : undefined} title={off ? noCartoon : `${WORLD_STYLE_LABEL[st].name} (V)`}
                    onClick={() => { if (!on && !off) toggleStyle(); }}>
                    <span className="dv-world-t" aria-hidden="true">{WORLD_STYLE_LABEL[st].name}</span>
                  </button>
                );
              })}
            </div>
            {noCartoon && <p id="dv-world-why" className="dv-world-why">{noCartoon}</p>}
            {is3d && (
              <button type="button" className="dv-cam" onClick={toggleView} aria-pressed={view === 'driver'}
                aria-label={view === 'driver' ? 'Switch to the view behind the car (C)' : "Switch to the driver's seat view (C)"}>
                <CamIcon /><span>{view === 'driver' ? 'Behind' : onFoot ? 'Your eyes' : 'Driver'}</span>
              </button>
            )}
          </div>
        )}

        {phase !== 'result' && phase !== 'arrived' && !passenger && !escort && (
          <button type="button" className="dv-phone" onClick={openPhone} aria-haspopup="dialog" aria-label="Open Slice Maps on your phone: search the town and get directions (M)">
            <span>Maps</span>
          </button>
        )}
        {wp && phase === 'drive' && (
          <div className="dv-nav" role="group" aria-label="Directions">
            
            <span><small>Directions to</small><b>{wp.name}</b></span>
            <button type="button" onClick={stopNav} aria-label="Stop directions"><span aria-hidden="true">✕</span> Stop<span className="dv-nav-long"> directions</span></button>
          </div>
        )}
        {navDone && phase === 'drive' && <div className="dv-hint dv-navdone" aria-hidden="true">You reached {navDone}!</div>}
        {phone && (
          <SliceMapsLayer car={phone} destination={isVan ? null : { name: house.label, at: { x: house.cx, y: house.cy } }} navigating={wp}
            onNavigate={navigate} onStopNav={stopNav} onClose={closePhone} reducedMotion={reducedMotion} />
        )}

        <p id="dv-help" className="vh">
          {passenger ? <>{words.help}. The other cars in town show with their names over them. V switches between the satellite view and the cartoon town{is3d ? ', C between the view behind the car and the front seat' : ''}.</> : roam ? <>Drive anywhere you like with your friends: their cars show with their names over them. Tap Follow next to a friend and the yellow arrow points to them. Arrow keys or W A S D to drive, Space to honk, V to switch between the satellite view and the cartoon town, M to open Slice Maps. Press Escape to stop driving.</> : <>{isVan ? <>Drive the ice cream van round town. Stop and press Space or the horn button to beep: people come out of nearby houses and queue at the hatch. Busy spots are on the map in pink; phone orders in yellow. In the driver’s seat, look right (E, or swipe) to stand at the serving hatch and see the queue. Arrow keys or W A S D to drive.</> : <>{words.help} {house.label}</>}, marked with a big yellow arrow and a red pin. Arrow keys or W A S D to drive, Space to honk, V to switch between the satellite view and the cartoon town{is3d ? ', C to switch between the view behind the car and the driver’s seat; in the driver’s seat, swipe or drag sideways, or press Q and E, to look out of the side windows and back, and R to look ahead again' : ''}.
          {house.bay ? 'Park in the marked bay in front of it, then press Enter or the Go in button to walk in.' : <>Stop in the yellow circle by the door {words.stop}.</>}
          {sides.length > 0 && ' You can also park in the bay outside any shop on the way and go in.'} Blue pads on the road give you a burst of speed. Press M to open Slice Maps on your phone: search for any place in town and get directions. Press Escape to skip the drive.</>}
        </p>
        <p className="vh" role="status" aria-live="polite">{live}</p>

        {!loaded && (
          <div className="dv-loading" role="status">
            <span className={'dv-wheel' + (reducedMotion ? '' : ' anim')} aria-hidden="true" />
            <span>Starting the engine…</span>
          </div>
        )}
        {loaded && countLabel && <div className={'dv-count' + (reducedMotion ? '' : ' anim')} key={countLabel} aria-hidden="true">{countLabel}</div>}
        {hint && phase === 'drive' && !parkedAt && !redFlash && !cop && !escort && !chauffeur && <div className="dv-hint" aria-live="polite">{hint}</div>}
        {flash > 0 && !reducedMotion && <div key={flash} className="dv-flash" aria-hidden="true" />}
        {phase === 'drive' && !jailed && (cop === 'camera' || cop === 'coming' || cop === 'pullover'
          ? <div className={'dv-hint dv-cop' + (cop === 'pullover' ? ' now' : '')} aria-hidden="true">
              {cop === 'camera' ? <>Caught on camera! <small>You ran a red light. The police are coming.</small></>
                : cop === 'coming' ? <>{G_route() ? 'Police on the way' : 'The police are after you'} <small>{G_route() ? 'from the police station. When they reach you, pull over.' : 'When they get behind you, pull over and stop.'}</small></>
                : <>Pull over! <small>Stop the car now, or you’ll be arrested.</small></>}
            </div>
          : cop === 'ticket'
            ? <div className="dv-hint dv-ticket" aria-hidden="true">Ticket: ${ticket} fine <small>for running a red light. Paid from your wallet.</small></div>
            : redFlash && <div className="dv-hint dv-red" aria-hidden="true">You ran a red light! <small>That counts as a bump.</small></div>)}
        {escort && phase === 'drive' && (
          <div className="dv-escort" role="group" aria-label="Arrested">
            <p><b>Arrested</b><small>You sit in the back of the police car. The officer is driving you to the Town Prison.</small></p>
            <button type="button" onClick={skipEscort}>Skip to the prison</button>
          </div>
        )}
        {jailed && <Jail reducedMotion={reducedMotion} onRelease={release} />}
        {parkedAt && phase === 'drive' && (parkedAt.bay
          ? <button type="button" className="dv-goin" onClick={goIn} aria-keyshortcuts="Enter E">
              Go into {placeName(parkedAt)}{!touch && <kbd aria-hidden="true">Enter</kbd>}
            </button>
          : <div className="dv-ask" role="group" aria-label={doorAsk(parkedAt, purpose, house)}>
              <p>{doorAsk(parkedAt, purpose, house)}</p>
              <div>
                <button type="button" className="dv-ask-yes" onClick={goIn} aria-keyshortcuts="Enter E">Go inside{!touch && <kbd aria-hidden="true">Enter</kbd>}</button>
                <button type="button" className="dv-ask-no" onClick={notNow} aria-keyshortcuts="N">Not now{!touch && <kbd aria-hidden="true">N</kbd>}</button>
              </div>
            </div>)}
        {phase === 'arrived' && (walkingInto
          ? <div className="dv-walking" aria-hidden="true">{walkingInto}</div>
          : <div className={'dv-delivered' + (reducedMotion ? '' : ' anim')} aria-hidden="true">{sideName || words.there}</div>)}
        {!touch && phase !== 'result' && !passenger && !escort && (
          <p className="dv-keys" aria-hidden="true">
            <kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> or <kbd>WASD</kbd> {onFoot ? 'to walk' : 'to drive'} · {!onFoot && <><kbd>Space</kbd> {isVan ? 'beep' : 'honk'} · </>}<kbd>V</kbd> {style === 'satellite' ? 'cartoon' : 'satellite'}{is3d && <> · <kbd>C</kbd> camera</>}{is3d && view === 'driver' && <> · <kbd>Q</kbd><kbd>E</kbd> look</>} · <kbd>Esc</kbd> {isVan ? 'end' : roam ? 'stop' : 'skip'}
          </p>
        )}

        {look.bar}
        {isVan && van!.hud}
        {together?.hud}
        {hud}
        {isVan && !touch && phase === 'drive' && !van!.busy && (
          <button type="button" className={'dv-vanhorn' + (pressed.horn ? ' on' : '')} aria-label="Beep the horn (Space): people nearby come out for ice cream"
            onPointerDown={press('horn', true)} onPointerUp={press('horn', false)} onPointerCancel={press('horn', false)} onLostPointerCapture={press('horn', false)}
            onContextMenu={(e) => e.preventDefault()}><small>Beep</small></button>
        )}

        {touch && phase !== 'result' && !passenger && !escort && !(isVan && van!.busy) && (
          <div className="dv-touch" aria-hidden="true">
            <div className="dv-steer">
              {pedal('left', 'Steer left', 'dv-left', <Chevron dir="left" />)}
              {pedal('right', 'Steer right', 'dv-right', <Chevron dir="right" />)}
            </div>
            <div className="dv-pedals">
              <div className="dv-col">
                {isVan ? pedal('horn', 'Beep the horn', 'dv-horn dv-horn-van', <span>Beep</span>) : pedal('horn', 'Horn', 'dv-horn', <span>Beep</span>)}
                {pedal('down', 'Brake', 'dv-brake', <span>Brake</span>)}
              </div>
              {pedal('up', 'Gas', 'dv-gas', <span>Gas</span>)}
            </div>
          </div>
        )}

        {confirm && (
          <div className="dv-layer">
            <div className="dv-card" role="alertdialog" aria-modal="true" aria-labelledby="dv-skip-h" aria-describedby="dv-skip-p">
              <h3 id="dv-skip-h">{isVan ? 'End the round now?' : roam ? 'Stop driving?' : 'Skip the drive?'}</h3>
              <p id="dv-skip-p">{words.skip(customerName)}</p>
              <div className="dv-actions">
                <button ref={keepRef} type="button" className="btn btn-primary" onClick={keepDriving}>Keep driving</button>
                <button type="button" className="btn btn-ghost" onClick={skip}>{isVan ? 'End round' : roam ? 'Stop driving' : 'Skip drive'}</button>
              </div>
            </div>
          </div>
        )}

        {phase === 'result' && result && sc && (
          <div className="dv-layer">
            <div className="dv-card dv-result" aria-labelledby="dv-res-h" role="group">
              <h3 id="dv-res-h">{words.there}</h3>
              <p className="dv-stars" aria-label={`${result.stars} of 3 stars`}>
                {[0, 1, 2].map((i) => <Star key={i} on={i < result.stars} />)}
              </p>
              <p className="dv-label">{purpose === 'delivery' ? sc.label : sc.trip}</p>
              <dl className="dv-res">
                <div><dt>Time</dt><dd>{fmtTime(result.seconds)} <small>(par {fmtTime(par)})</small></dd></div>
                <div><dt>Bumps</dt><dd>{result.bumps}{reds > 0 && <small> ({reds} red light{reds > 1 ? 's' : ''})</small>}</dd></div>
                {purpose === 'delivery' && <div><dt>Tip</dt><dd>×{result.tipMult.toFixed(2)}</dd></div>}
              </dl>
              <button ref={continueRef} type="button" className="btn btn-primary btn-lg" onClick={onContinue}>Continue</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** "Rosa’s Bakery" from "Rosa’s Bakery, Sugar Loaf Row". */
const placeName = (h: House) => h.label.split(',')[0];


function PinIcon() {
  return (
    <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true"><path d="M7 18C5 13 0 10 0 6.5a7 7 0 0 1 14 0C14 10 9 13 7 18z" fill="#E63B2E" /><circle cx="7" cy="6.5" r="2.6" fill="#fff" /></svg>
  );
}
function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d={dir === 'left' ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function GuideArrow() {
  // points up (straight ahead); rotated by the game loop
  return <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 3 37 34 22 26 7 34z" fill="#FFC94A" stroke="#3A2600" strokeWidth="3" strokeLinejoin="round" /></svg>;
}
function CamIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h3l2-2.5h6L17 7h3a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 7z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.6" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
function Star({ on }: { on: boolean }) {
  return (
    <svg width="48" height="48" viewBox="0 0 24 24" aria-hidden="true" className={on ? 'on' : ''}>
      <path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill={on ? '#FFC94A' : 'none'} stroke={on ? '#C98A00' : 'currentColor'} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export default DeliveryDrive;
