// Your cars: the ones you own, which one you drive, its paint, how much fuel is in the tank and how dented it
// is. Cars are bought at the garage (with a driving licence from the Town Hall), filled up at the gas station
// and mended at the garage. Saved on this device and with your account.
import { useSyncExternalStore } from 'react';
import { lsGet, lsSet } from '../lib/storage';
import { account } from './account';

export const GARAGE_KEY = 'pp-garage';

export type CarId = 'hatch' | 'bean' | 'loaf' | 'pod' | 'sport';
export interface CarSpec {
  id: CarId;
  name: string;
  price: number;
  /** top speed (world units a second) */
  top: number;
  /** litres in a full tank */
  tank: number;
  /** how thirsty it is (1 = normal) */
  use: number;
  blurb: string;
  /** the paint it comes in */
  paint: string;
}

export const CARS: CarSpec[] = [
  { id: 'hatch', name: 'Pizza Pod', price: 0, top: 112, tank: 60, use: 1, paint: '#C42F20', blurb: 'Your first car. Round, red and reliable.' },
  { id: 'bean', name: 'Bean Buggy', price: 70, top: 104, tank: 70, use: 0.55, paint: '#2F8F46', blurb: 'Tiny and cute. Hardly uses any fuel.' },
  { id: 'loaf', name: 'Loaf Wagon', price: 110, top: 100, tank: 120, use: 1.1, paint: '#F08A24', blurb: 'A big boxy wagon with a huge tank.' },
  { id: 'pod', name: 'Zip Pod', price: 150, top: 126, tank: 60, use: 0.85, paint: '#3B6FB6', blurb: 'Quick and thrifty: a great all-rounder.' },
  { id: 'sport', name: 'Flash Sports', price: 240, top: 140, tank: 50, use: 1.5, paint: '#1E1E24', blurb: 'The fastest car in town. Very thirsty!' },
];
export const CAR_BY = Object.fromEntries(CARS.map((c) => [c.id, c])) as Record<CarId, CarSpec>;
export const PAINTS = ['#C42F20', '#F2C230', '#F08A24', '#2F8F46', '#2A8C88', '#3B6FB6', '#8E4FA3', '#F28DB2', '#1E1E24', '#F4F1EA'];

/** Litres of fuel per world unit driven, for a car with use 1 (a full Pizza Pod goes about a dozen drives). */
export const FUEL_PER_UNIT = 1 / 400;
/** With an empty tank the car only crawls along. */
export const CRAWL_SPEED = 28;
/** Each bump dents the car a little; a fully dented car is 30% slower. */
export const DENT_PER_BUMP = 0.03;
export const PRICE_PER_LITRE = 0.08;
export const REPAINT_PRICE = 5;
/** What mending all the dents costs. */
export const repairPrice = (damage: number) => Math.round(Math.max(0, Math.min(1, damage)) * 14 * 100) / 100;

export interface GarageSave {
  v: 1;
  owned: CarId[];
  active: CarId;
  paint: Partial<Record<CarId, string>>;
  fuel: Partial<Record<CarId, number>>;
  damage: Partial<Record<CarId, number>>;
}

const isCar = (x: unknown): x is CarId => typeof x === 'string' && x in CAR_BY;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const r2 = (n: number) => Math.round(n * 100) / 100;

/** A new garage: just the Pizza Pod, full of fuel. Old saves bring over the sports engine and the yellow paint. */
export function freshGarage(owned: string[] = []): GarageSave {
  const g: GarageSave = { v: 1, owned: ['hatch'], active: 'hatch', paint: {}, fuel: { hatch: CAR_BY.hatch.tank }, damage: {} };
  if (owned.includes('car-yellow')) g.paint.hatch = '#F2C230';
  if (owned.includes('sports-car')) { g.owned.push('sport'); g.active = 'sport'; g.fuel.sport = CAR_BY.sport.tank; }
  return g;
}

/** Reads a save, fixing anything odd in it. */
export function loadGarage(raw: string | null, legacyOwned: string[] = []): GarageSave {
  let x: Partial<GarageSave> | null = null;
  try { x = raw ? JSON.parse(raw) : null; } catch { x = null; }
  if (!x || typeof x !== 'object') return freshGarage(legacyOwned);
  const owned = Array.isArray(x.owned) ? [...new Set(x.owned.filter(isCar))] : [];
  if (!owned.includes('hatch')) owned.unshift('hatch');
  const active = isCar(x.active) && owned.includes(x.active) ? x.active : 'hatch';
  const g: GarageSave = { v: 1, owned, active, paint: {}, fuel: {}, damage: {} };
  for (const id of owned) {
    const p = x.paint?.[id];
    if (typeof p === 'string' && /^#[0-9a-f]{6}$/i.test(p)) g.paint[id] = p;
    const f = Number(x.fuel?.[id]);
    g.fuel[id] = Number.isFinite(f) ? clamp(f, 0, CAR_BY[id].tank) : CAR_BY[id].tank;
    const d = Number(x.damage?.[id]);
    if (Number.isFinite(d) && d > 0) g.damage[id] = clamp(d, 0, 1);
  }
  return g;
}

/* ---------- pure changes (they return a new save) ---------- */

export const fuelOf = (g: GarageSave, id: CarId = g.active) => g.fuel[id] ?? CAR_BY[id].tank;
export const damageOf = (g: GarageSave, id: CarId = g.active) => g.damage[id] ?? 0;
export const paintOf = (g: GarageSave, id: CarId = g.active) => g.paint[id] ?? CAR_BY[id].paint;

/** Drive `units` world units with `bumps` new bumps. */
export function drove(g: GarageSave, units: number, bumps = 0): GarageSave {
  const id = g.active, spec = CAR_BY[id];
  const fuel = r2(Math.max(0, fuelOf(g) - Math.max(0, units) * FUEL_PER_UNIT * spec.use));
  const damage = r2(clamp(damageOf(g) + Math.max(0, bumps) * DENT_PER_BUMP, 0, 1));
  return { ...g, fuel: { ...g.fuel, [id]: fuel }, damage: { ...g.damage, [id]: damage } };
}
/** Put up to `litres` in the tank. Returns the new save and how much went in. */
export function fillUp(g: GarageSave, litres: number): { g: GarageSave; added: number } {
  const id = g.active, room = CAR_BY[id].tank - fuelOf(g);
  const added = r2(clamp(litres, 0, room));
  return { g: { ...g, fuel: { ...g.fuel, [id]: r2(fuelOf(g) + added) } }, added };
}
export const repaired = (g: GarageSave): GarageSave => ({ ...g, damage: { ...g.damage, [g.active]: 0 } });
export const repainted = (g: GarageSave, paint: string): GarageSave => ({ ...g, paint: { ...g.paint, [g.active]: paint } });
/** A new car: it comes with a full tank, and you drive it away. */
export function bought(g: GarageSave, id: CarId, paint?: string): GarageSave {
  if (g.owned.includes(id)) return { ...g, active: id };
  return { ...g, owned: [...g.owned, id], active: id, fuel: { ...g.fuel, [id]: CAR_BY[id].tank }, paint: paint ? { ...g.paint, [id]: paint } : g.paint };
}
export const switched = (g: GarageSave, id: CarId): GarageSave => (g.owned.includes(id) ? { ...g, active: id } : g);

/** How the car you drive goes: its top speed after dents, and a crawl when the tank is empty. */
export function carPerformance(g: GarageSave): { top: number; empty: boolean; low: boolean; fuel: number; tank: number; damage: number } {
  const spec = CAR_BY[g.active], fuel = fuelOf(g), damage = damageOf(g);
  const top = fuel <= 0 ? CRAWL_SPEED : Math.round(spec.top * (1 - 0.3 * damage));
  return { top, empty: fuel <= 0, low: fuel / spec.tank < 0.2, fuel, tank: spec.tank, damage };
}

/* ---------- the saved garage, for the game ---------- */

const subs = new Set<() => void>();
let cacheRaw: string | null | undefined;
let cache: GarageSave = freshGarage();
let legacy: string[] = [];

/** Old market purchases (sports engine, yellow paint) count when there's no garage save yet. */
export function setLegacyOwned(owned: string[]) { legacy = owned; }

export function getGarage(): GarageSave {
  const raw = lsGet(GARAGE_KEY);
  if (raw !== cacheRaw) { cacheRaw = raw; cache = loadGarage(raw, legacy); }
  return cache;
}
export function saveGarage(g: GarageSave) {
  const raw = JSON.stringify(g);
  lsSet(GARAGE_KEY, raw);
  cacheRaw = raw;
  cache = g;
  subs.forEach((f) => f());
}
export const updateGarage = (f: (g: GarageSave) => GarageSave) => saveGarage(f(getGarage()));

function subscribe(f: () => void) {
  subs.add(f);
  const off = account.subscribe(f);
  return () => { subs.delete(f); off(); };
}
export const useGarage = (): GarageSave => useSyncExternalStore(subscribe, getGarage, getGarage);

/** Shape names the 3D car builder knows. */
export type CarShapeId = CarId;
/** Everything the drive needs to draw and move your car. */
export interface MyCar { color: string; roofSign: boolean; fast: boolean; model: CarShapeId; top: number; empty: boolean }
export function myCar(owned: string[]): MyCar {
  if (!lsGet(GARAGE_KEY)) setLegacyOwned(owned);
  const g = getGarage();
  const p = carPerformance(g);
  return { color: paintOf(g), roofSign: owned.includes('car-roof'), fast: g.active === 'sport', model: g.active, top: p.top, empty: p.empty };
}
