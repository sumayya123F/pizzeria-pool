// What the delivery drive's game loop (DeliveryDrive.tsx) hands to a renderer each frame.
// Two renderers draw it: the 3D driver's view (three/scene.ts, loaded lazily with three.js) and the
// top-down 2D canvas (render2d.ts), used when WebGL or three.js isn't available.

import type { CarState, House, Npc } from '../../game/drive';
import type { SkyWeather } from '../../game/clock';
import type { Look } from '../../game/shop';

export type DrivePhase = 'count' | 'drive' | 'arrived' | 'result';
export type DriveWeather = SkyWeather;
export type CameraView = 'chase' | 'driver';

export interface DriveSetup {
  house: House;
  customerName: string;
  weather: DriveWeather;
  reducedMotion: boolean;
  car: { color: string; roofSign: boolean; fast: boolean; model?: string; /** whose logo it carries */ work?: 'none' | 'pizza' | 'icecream' | 'bakery' | 'salon' | 'cafe' };
  /** A phone or tablet: draw less (pixel ratio, particles). */
  lowPower: boolean;
  /** What you drive: the delivery car (the default) or the ice cream van (a van round: no house to drive to). */
  vehicle?: 'car' | 'van' | 'foot';
  /** On foot: your pets out for a walk with you (puppy, kitten, bunny). */
  pets?: readonly { kind: string; name: string }[];
  /** snow instead of rain (the town's weather) */
  snow?: boolean;
  /** fireworks over the sea (fireworks night, after dark) */
  fireworks?: boolean;
}

/** Someone out for an ice cream on a van round (world units). `seed` picks their look. */
export interface VanPerson { id: number; x: number; y: number; state: 'coming' | 'queue' | 'happy' | 'sad'; seed: number }
/** A busy spot on a van round: where to park, how many people are there now, and when it's busiest. */
export interface VanSpotView { id: string; kind: string; label: string; x: number; y: number; crowd: number; busy: string; resting: boolean }
/** A phone order: the house's door and kerb, and seconds left. */
export interface VanCallView { houseId: string; door: { x: number; y: number }; curb: { x: number; y: number }; left: number }
/** What a van round adds to each frame (DeliveryDrive's `van` mode). */
export interface VanView {
  parked: boolean;
  people: readonly VanPerson[];
  spots: readonly VanSpotView[];
  calls: readonly VanCallView[];
  /** seconds since the last beep that brought people out (the jingle's notes) */
  jingle: number;
  /** the serving hatch is open (parked with someone at the window) */
  hatch: boolean;
}

/** Things that happened since the last frame (one-off effects: confetti, puffs, shakes, reactions). */
export type DriveEvent =
  | { kind: 'go' }
  | { kind: 'bump'; hit: number }
  | { kind: 'honk' }
  | { kind: 'boost' }
  | { kind: 'arrive' }
  /**
   * You parked in a shop's bay and chose to go in: your character gets out of the car at `from` (the driver's
   * door, on the pavement side) and walks to the shop's `door`, which opens. Takes WALK_IN_SECONDS; the drive
   * opens the shop when it's over. A renderer that can't show it just ignores it.
   */
  | { kind: 'walkIn'; from: { x: number; y: number }; door: { x: number; y: number } };

/** How long the walk from the car to a shop's door lasts (both renderers play it in this time). */
export const WALK_IN_SECONDS = 1.8;

/**
 * Another player's car on a multiplayer drive (driving together), already smoothed for this frame. Drawn like
 * your own car in their model and paint, with their name over it; `horn` > 0 shows "BEEP!".
 */
export interface OtherCar {
  id: string;
  name: string;
  x: number;
  y: number;
  a: number;
  /** forward speed (units/s) */
  v: number;
  color: string;
  /** the garage's car id (three/car.ts PLAYER_SHAPES) */
  model: string;
  roofSign: boolean;
  /** seconds of "BEEP!" left */
  horn: number;
  /** out delivering a pizza */
  pizza?: boolean;
  /** whose logo the car carries (three/car.ts CarWork) */
  work?: string;
  /** parked outside a place they went into: its name ("Rosa’s Bakery"); the car stands in its bay */
  place?: string;
  /** a police car (lights flashing): it's coming for you */
  police?: boolean;
  /** parked outside their own house: they're at home (come and visit) */
  home?: boolean;
}

export interface DriveFrame {
  car: CarState;
  npcs: readonly Npc[];
  phase: DrivePhase;
  /** Seconds since the drive opened (keeps running in every phase). */
  clock: number;
  /** Seconds of driving (the clock on the HUD). */
  time: number;
  /** Seconds since the last frame (0 while paused). */
  dt: number;
  /** Seconds left of the "BEEP!" bubble, the "Bump!" text, the screen shake, the boost. */
  horn: number;
  bumpText: number;
  shake: number;
  boost: number;
  braking: boolean;
  view: CameraView;
  /**
   * In the driver's seat: where you're looking (radians from straight ahead, + left; see look.ts for the stops).
   * Absent or 0: ahead. The chase camera and the 2D view ignore it.
   */
  look?: number;
  /** A van round's people, spots and phone orders. */
  van?: VanView;
  /** Other players driving in the same town (multiplayer). */
  others?: readonly OtherCar[];
  /** Where the guide arrow points instead of the house (a friend you follow); null: nowhere. Absent: the house. */
  guide?: { x: number; y: number } | null;
  /** Riding in someone else's car (police, taxi, a friend): it's drawn with see-through glass, them at the wheel, you in your seat. */
  ride?: RideView;
}

/** Who's driving whom, in what. `key` changes when any of it does (the car is built again). */
export interface RideView {
  key: string;
  paint: string;
  /** the garage's car id (the shape), else the round City Pod */
  model?: string;
  /** a light bar (police) or a TAXI sign on the roof */
  sign?: 'police' | 'taxi';
  driver: Look;
  /** the driver's hat: a police cap, or a cabbie's flat cap */
  hat?: 'police' | 'cab';
  me: Look;
  /** you sit in the back (police, taxi), or beside the driver (a friend's car) */
  back: boolean;
}

/** What the minimap shows of the camera: the 2D view's rectangle, or where the 3D camera stands and looks. */
export type MapView =
  | { kind: 'rect'; x: number; y: number; w: number; h: number }
  | { kind: 'eye'; x: number; y: number; a: number };

export interface DriveRenderer {
  readonly kind: '2d' | '3d';
  /** CSS pixel size of the stage. */
  resize(w: number, h: number): void;
  render(f: DriveFrame, events: readonly DriveEvent[]): void;
  mapView(): MapView;
  dispose(): void;
}

export type CreateRenderer = (canvas: HTMLCanvasElement, setup: DriveSetup, onLost: () => void) => DriveRenderer;

/** Mix a #rgb / #rrggbb colour towards black (k < 0) or white (k > 0). */
export function shade(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const s = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const ch = [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}
