// What the delivery drive's game loop (DeliveryDrive.tsx) hands to a renderer each frame.
// Two renderers draw it: the 3D driver's view (three/scene.ts, loaded lazily with three.js) and the
// top-down 2D canvas (render2d.ts), used when WebGL or three.js isn't available.

import type { CarState, House, Npc } from '../../game/drive';

export type DrivePhase = 'count' | 'drive' | 'arrived' | 'result';
export type DriveWeather = 'clear' | 'rain' | 'night';
export type CameraView = 'chase' | 'driver';

export interface DriveSetup {
  house: House;
  customerName: string;
  weather: DriveWeather;
  reducedMotion: boolean;
  car: { color: string; roofSign: boolean; fast: boolean };
  /** A phone or tablet: draw less (pixel ratio, particles). */
  lowPower: boolean;
}

/** Things that happened since the last frame (one-off effects: confetti, puffs, shakes, reactions). */
export type DriveEvent =
  | { kind: 'go' }
  | { kind: 'bump'; hit: number }
  | { kind: 'honk' }
  | { kind: 'boost' }
  | { kind: 'arrive' };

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
