// The ice cream van in Slice Street: the bridge between the town (game/drive.ts, world units of 10 cm) and the
// van round's logic (game/van.ts, which counts in "tiles"). Pure: no drawing, no React.
//
// One van tile is TILE world units (3 m). So the horn reaches BEEP_R × TILE = 270 units (about one house either
// side and the houses across the street), people walk 5–8 m/s (it's a 9-hour day squeezed into 4 minutes), and a
// phone order is collected from the kerb in front of the house (65 units from its door, well inside DELIVER_R).

import { TOWN, onRoad, pointAt, projectOn, roadSD, edgeAt, type Pt, type Town } from './drive';
import { CLOSE_H, OPEN_H, spotCrowd, type SpotKind, type VanHouse, type VanSpot } from './van';

/** World units in one van tile. */
export const TILE = 30;
export const toTile = (p: Pt): Pt => ({ x: p.x / TILE, y: p.y / TILE });
export const toWorld = (p: Pt): Pt => ({ x: p.x * TILE, y: p.y * TILE });

/** The van counts as parked below this speed (world units/s, about 1.8 km/h). */
export const PARK_SPEED = 5;
/** A parked van with a queue may creep this far (world units) before the queue gives up on it. */
export const CREEP = TILE * 1.2;

/** Every house in town, as the van round sees it (doors in tiles). */
export function vanHouses(town: Town = TOWN): VanHouse[] {
  return town.houses.map((h) => ({ id: h.id, door: toTile(h.door), label: h.label }));
}

/**
 * A place to stop on the road near `p`: march from p in direction `dir` (radians) until well inside a lane.
 * Returns the point (world units) and a heading along the road with p on the van's right (the hatch side).
 */
export function kerbNear(p: Pt, dir: number, town: Town = TOWN, maxD = 600): { x: number; y: number; a: number; d: number } | null {
  const dx = Math.cos(dir), dy = Math.sin(dir);
  for (let d = 0; d <= maxD; d += 4) {
    const q = { x: p.x + dx * d, y: p.y + dy * d };
    if (q.x < 0 || q.y < 0 || q.x > town.w || q.y > town.h) return null;
    // the middle of the near lane: about a lane's width in from the kerb
    // (the park's grass counts as drivable, so ask for a street edge too)
    const e = edgeAt(q, town);
    if (e >= 0 && roadSD(town, q.x, q.y).d <= -(town.lane - 4)) {
      if (town.edges[e].kind === 'highway' || town.edges[e].kind === 'ramp') return null;
      const pts = town.edges[e].pts, at = pointAt(pts, projectOn(pts, q).s);
      let a = Math.atan2(at.dy, at.dx);
      // the hatch (the van's right: (-sin a, cos a)) must face back towards p
      if (-Math.sin(a) * (p.x - q.x) + Math.cos(a) * (p.y - q.y) < 0) a += Math.PI;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      return { x: q.x, y: q.y, a, d };
    }
  }
  return null;
}

/** The nearest kerb stop to p, trying 16 directions. */
function nearestKerb(p: Pt, town: Town, maxD = 600) {
  let best: ReturnType<typeof kerbNear> = null;
  for (let k = 0; k < 16; k++) {
    const r = kerbNear(p, (k / 16) * Math.PI * 2, town, maxD);
    if (r && (!best || r.d < best.d)) best = r;
  }
  return best;
}

/** A busy spot, in world units, with where to park and the heading to park at. */
export interface TownSpot { id: string; kind: SpotKind; label: string; at: Pt; from: Pt; a: number }

/**
 * The busy spots in town: the school gates (busy at home time), the park and the sports field. The town has no
 * beach or pool (if one is added, give it a spot here). World units; see `vanSpots` for the tiles version.
 */
export function townSpots(town: Town = TOWN): TownSpot[] {
  const out: TownSpot[] = [];
  const sc = town.school;
  if (sc && sc.hw > 0) {
    const fx = Math.cos(sc.facing), fy = Math.sin(sc.facing);
    const gate = { x: sc.cx + fx * (sc.hd + 6), y: sc.cy + fy * (sc.hd + 6) };
    const k = kerbNear(gate, sc.facing, town) ?? nearestKerb(gate, town);
    if (k) out.push({ id: 'school', kind: 'school', label: 'School gates', at: { x: k.x, y: k.y }, from: gate, a: k.a });
  }
  if (town.park.length) {
    // the biggest circle of the park, and its nearest street
    const c = [...town.park].sort((a, b) => b.r - a.r)[0];
    const k = nearestKerb(c, town, c.r + 400);
    if (k) {
      const dir = Math.atan2(k.y - c.y, k.x - c.x);
      out.push({ id: 'park', kind: 'park', label: 'The park', at: { x: k.x, y: k.y }, from: { x: c.x + Math.cos(dir) * c.r * 0.6, y: c.y + Math.sin(dir) * c.r * 0.6 }, a: k.a });
    }
  }
  const f = town.field;
  if (f && f.rx > 0) {
    const k = nearestKerb(f, town, Math.max(f.rx, f.ry) + 400);
    if (k) {
      const dir = Math.atan2(k.y - f.y, k.x - f.x);
      out.push({ id: 'pitch', kind: 'pitch', label: 'Sports field', at: { x: k.x, y: k.y }, from: { x: f.x + Math.cos(dir) * f.rx * 0.7, y: f.y + Math.sin(dir) * f.ry * 0.7 }, a: k.a });
    }
  }
  return out;
}

/** The busy spots as van.ts wants them (tiles). */
export function vanSpots(town: Town = TOWN): VanSpot[] {
  return townSpots(town).map((s) => ({ id: s.id, kind: s.kind, label: s.label, at: toTile(s.at), from: toTile(s.from) }));
}

/** When a kind of spot is busiest (hour, to the quarter), e.g. 15.25 for the school. */
export function peakHour(kind: SpotKind): number {
  let best = OPEN_H, n = -1;
  for (let h = OPEN_H; h <= CLOSE_H; h += 0.25) { const c = spotCrowd(kind, h); if (c > n) { n = c; best = h; } }
  return best;
}
/** "3pm", "5:30pm". */
export function hourLabel(h: number): string {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60 / 15) * 15;
  return `${((hh + 11) % 12) + 1}${mm ? ':' + String(mm).padStart(2, '0') : ''}${hh < 12 ? 'am' : 'pm'}`;
}

/** Where a van round starts: on the street outside the pizzeria's car park, hatch to the pavement. */
export function vanStart(town: Town = TOWN): { x: number; y: number; a: number } {
  const cp = town.carPark;
  const k = cp.hw > 0 ? kerbNear({ x: cp.cx, y: cp.cy }, cp.facing, town) : null;
  if (k && onRoad(k, town)) return { x: k.x, y: k.y, a: k.a };
  return { ...town.start };
}
