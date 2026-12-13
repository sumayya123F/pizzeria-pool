// Directions along the roads of Slice Street: the quickest way from a point to a point, as a line you can draw,
// with its length and a rough drive time. Pure logic, no DOM. Used by the phone's maps app (Slice Maps) and by
// the drive's navigation waypoint (the guide arrow and the minimap route).
//
// The road graph is TOWN's nodes and edges. Roundabout rings are one way (from node a to node b), every other
// road goes both ways. The quickest way weighs each road by how fast you go on it (the highway is quicker).

import { PAR_SPEED, TOWN, edgeAt, pointAt, projectOn, type Pt, type RoadEdge, type RoadKind, type Town } from './drive';

/** How much faster than town streets you go on each kind of road (as drive.ts's par times assume). */
const PACE: Record<RoadKind, number> = { street: 1, ring: 0.8, ramp: 1.1, highway: 1.45 };

/** A point on a road: which edge, how far along its centre line (s), and the point itself. */
export interface RoadSpot { edge: number; s: number; pt: Pt }

/** Where something is driven to: a point next to a road edge (a kerb), and that edge. */
export interface Goal { pt: Pt; edge: number }

export interface Route {
  /** The way to go, from the start (snapped onto the road) to the goal, along the roads' centre lines. */
  pts: Pt[];
  /** Road length (world units; 10 units = 1 m). */
  length: number;
  /** A careful drive's time, in seconds. */
  seconds: number;
}

const hyp = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);

/** The nearest point on any road to p (on the road under p if there is one). */
export function snapToRoad(p: Pt, town: Town = TOWN, kinds?: readonly RoadKind[]): RoadSpot {
  const on = kinds ? -1 : edgeAt(p, town);
  if (on >= 0) {
    const s = projectOn(town.edges[on].pts, p).s;
    const q = pointAt(town.edges[on].pts, s);
    return { edge: on, s, pt: { x: q.x, y: q.y } };
  }
  let best: RoadSpot | null = null, bd = Infinity;
  for (const e of town.edges) {
    if (kinds && !kinds.includes(e.kind)) continue;
    const r = projectOn(e.pts, p);
    if (r.d < bd) { bd = r.d; const q = pointAt(e.pts, r.s); best = { edge: e.id, s: r.s, pt: { x: q.x, y: q.y } }; }
  }
  return best ?? { edge: 0, s: 0, pt: { ...town.edges[0].pts[0] } };
}

/** The piece of a polyline between arc lengths s0 and s1 (backwards if s1 < s0). */
export function slicePts(pts: Pt[], s0: number, s1: number): Pt[] {
  const fwd = s1 >= s0;
  const lo = Math.min(s0, s1), hi = Math.max(s0, s1);
  const out: Pt[] = [];
  const a = pointAt(pts, lo);
  out.push({ x: a.x, y: a.y });
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    acc += hyp(pts[i - 1], pts[i]);
    if (acc > lo && acc < hi) out.push({ x: pts[i].x, y: pts[i].y });
  }
  const b = pointAt(pts, hi);
  out.push({ x: b.x, y: b.y });
  return fwd ? out : out.reverse();
}

interface Search { cost: Float64Array; len: Float64Array; prev: Int32Array; via: Int32Array }

/** Quickest times from a road spot to every junction, keeping to one-way rings. */
function search(start: RoadSpot, town: Town): Search {
  const n = town.nodes.length;
  const cost = new Float64Array(n).fill(Infinity), len = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1), via = new Int32Array(n).fill(-1);
  const e = town.edges[start.edge];
  const k = PACE[e.kind];
  // leaving the start: forwards to b always, backwards to a unless it's one way
  cost[e.b] = (e.len - start.s) / k; len[e.b] = e.len - start.s; via[e.b] = e.id; prev[e.b] = -2;
  if (!e.oneway && start.s / k < cost[e.a]) { cost[e.a] = start.s / k; len[e.a] = start.s; via[e.a] = e.id; prev[e.a] = -2; }
  const done = new Uint8Array(n);
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && cost[i] < Infinity && (u < 0 || cost[i] < cost[u])) u = i;
    if (u < 0) break;
    done[u] = 1;
    for (const { to, edge } of town.nodes[u].adj) {
      const ed = town.edges[edge];
      if (ed.oneway && ed.a !== u) continue;
      const c = cost[u] + ed.len / PACE[ed.kind];
      if (c < cost[to]) { cost[to] = c; len[to] = len[u] + ed.len; prev[to] = u; via[to] = edge; }
    }
  }
  return { cost, len, prev, via };
}

/** An edge's centre line driven from node `from` to its other end. */
const along = (e: RoadEdge, from: number) => (e.a === from ? e.pts : [...e.pts].reverse());

/**
 * The quickest way along the roads from `from` (anywhere: it's snapped onto the nearest road) to a goal.
 * Null only if the goal can't be reached (it always can in Slice Street).
 */
export function routeBetween(from: Pt, goal: Goal, town: Town = TOWN): Route | null {
  const start = snapToRoad(from, town);
  const ge = town.edges[goal.edge];
  if (!ge) return null;
  const s1 = projectOn(ge.pts, goal.pt).s;
  const k1 = PACE[ge.kind];
  // already on the goal's road, heading the right way: straight there
  let bestCost = Infinity, best: Pt[] | null = null, bestLen = 0;
  if (start.edge === goal.edge && (!ge.oneway || s1 >= start.s)) {
    bestCost = Math.abs(s1 - start.s) / k1;
    bestLen = Math.abs(s1 - start.s);
    best = slicePts(ge.pts, start.s, s1);
  }
  const S = search(start, town);
  const ends: { node: number; c: number; l: number; tail: Pt[] }[] = [
    { node: ge.a, c: S.cost[ge.a] + s1 / k1, l: S.len[ge.a] + s1, tail: slicePts(ge.pts, 0, s1) },
  ];
  if (!ge.oneway) ends.push({ node: ge.b, c: S.cost[ge.b] + (ge.len - s1) / k1, l: S.len[ge.b] + ge.len - s1, tail: slicePts(ge.pts, ge.len, s1) });
  for (const end of ends) {
    if (!(end.c < bestCost)) continue;
    // walk back from the end node to the start
    const chain: Pt[][] = [end.tail];
    let u = end.node;
    for (let guard = 0; guard < town.nodes.length + 2; guard++) {
      const p = S.prev[u];
      const e = town.edges[S.via[u]];
      if (p === -2) {
        // the first piece: from the start spot along its edge to node u
        chain.push(slicePts(e.pts, start.s, e.a === u ? 0 : e.len));
        break;
      }
      if (p < 0) { chain.length = 0; break; }
      chain.push(along(e, p));
      u = p;
    }
    if (!chain.length) continue;
    bestCost = end.c; bestLen = end.l;
    best = chain.reverse().flat();
  }
  if (!best) return null;
  const pts = dedupe([...best, goal.pt]);
  const tail = hyp(best[best.length - 1], goal.pt);
  return { pts, length: bestLen + tail, seconds: bestCost / PAR_SPEED + 3 };
}

function dedupe(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) if (!out.length || hyp(out[out.length - 1], p) > 0.5) out.push(p);
  return out;
}

/**
 * Road distance (world units) from one spot to many goals at once (one search): for the distances next to each
 * search suggestion. Straight-line distance for anything unreachable.
 */
export function distancesFrom(from: Pt, town: Town = TOWN): (goal: Goal) => number {
  const start = snapToRoad(from, town);
  const S = search(start, town);
  const lead = hyp(from, start.pt);
  return (goal) => {
    const ge = town.edges[goal.edge];
    if (!ge) return hyp(from, goal.pt);
    const s1 = projectOn(ge.pts, goal.pt).s;
    let d = S.len[ge.a] + s1;
    if (!ge.oneway) d = Math.min(d, S.len[ge.b] + ge.len - s1);
    if (start.edge === goal.edge && (!ge.oneway || s1 >= start.s)) d = Math.min(d, Math.abs(s1 - start.s));
    return Number.isFinite(d) ? d + lead + hyp(pointAt(ge.pts, s1), goal.pt) : hyp(from, goal.pt);
  };
}

/** The point `ahead` units further along a route from where the car is now (what the guide arrow points at). */
export function aheadOnRoute(pts: readonly Pt[], car: Pt, ahead: number): Pt {
  if (pts.length < 2) return pts[0] ?? car;
  // the nearest point of the route to the car
  let bi = 0, bt = 0, bd = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((car.x - a.x) * dx + (car.y - a.y) * dy) / l2));
    const d = Math.hypot(a.x + dx * t - car.x, a.y + dy * t - car.y);
    if (d < bd) { bd = d; bi = i; bt = t; }
  }
  let left = ahead;
  let p = { x: pts[bi - 1].x + (pts[bi].x - pts[bi - 1].x) * bt, y: pts[bi - 1].y + (pts[bi].y - pts[bi - 1].y) * bt };
  for (let i = bi; i < pts.length; i++) {
    const seg = hyp(p, pts[i]);
    if (seg >= left) { const t = left / (seg || 1); return { x: p.x + (pts[i].x - p.x) * t, y: p.y + (pts[i].y - p.y) * t }; }
    left -= seg;
    p = pts[i];
  }
  return pts[pts.length - 1];
}

/** A navigation waypoint in the drive: somewhere you asked the phone for directions to. */
export interface Waypoint { id: string; name: string; icon: string; goal: Goal; /** where the pin goes (the building, the street) */ pin: Pt }

/** How close (world units) counts as having reached a waypoint. */
export const WAYPOINT_REACHED = 80;

/** Have you reached the waypoint? */
export const reachedWaypoint = (car: Pt, w: Waypoint) => hyp(car, w.goal.pt) < WAYPOINT_REACHED;

/** "120 m", "1.2 km" from world units. */
export function fmtDistance(units: number): string {
  const m = Math.round(units / 10);
  return m < 1000 ? `${Math.max(1, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** "about 20 s", "about 1 min" for a drive. */
export function fmtDriveTime(seconds: number): string {
  if (seconds < 55) return `${Math.max(5, Math.round(seconds / 5) * 5)} s`;
  const min = Math.round(seconds / 60 * 2) / 2;
  return `${min % 1 ? min.toFixed(1) : min} min`;
}
