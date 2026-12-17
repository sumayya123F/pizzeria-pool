// The delivery drive: Slice Street, the fixed town you drive pizzas across, home of Pizzeria Pool.
// Pure logic, no DOM: the town layout, car physics, collisions, traffic, boost pads and scoring.
//
// Coordinates are world units (10 cm each). x grows to the right, y grows down (like a canvas).
// An angle a is a heading in radians: 0 points right (+x), +PI/2 points down (+y).
//
// The town is a road graph, not a grid: a seaside town that grew up crooked. Streets are polylines that wind,
// junctions can be crossroads, T-junctions or roundabouts (one-way rings, driven anticlockwise on the map, keeping
// right), the closes end in turning heads, and a dual-carriageway highway (the Coast Road, A1) sweeps round the
// west and north of town, joined to it by pairs of slip roads, and carries on past the map's edges to other towns.
// The sea is along the south-west. The layout is hand-placed and nudged by a fixed seed: everyone gets the same town.
// What you can drive on is the union of the roads (each polyline segment a capsule as wide as the road), the
// rounded kerb corners at junctions and the open grass of the park. Everything else (pavements, gardens,
// buildings) is off-road: the car bumps the kerb and stays on the road.

import { seeded, type Rnd } from '../lib/svg';

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Circle = { x: number; y: number; r: number };

/**
 * A turned rectangle on the map: its centre, `facing` (the map heading straight out of its front wall),
 * half its width along the front (`hw`) and half its depth (`hd`).
 */
export interface Footprint { cx: number; cy: number; facing: number; hw: number; hd: number }

export interface House extends Rect, Footprint {
  id: string;
  /** Street address, e.g. "14 Curly Lane". */
  label: string;
  num: number;
  street: string;
  /** Middle of the front door, on the house's front wall. */
  door: Pt;
  /** Where to stop: the lane right next to the kerb in front of the door. */
  curb: Pt;
  /** Roof colour (what you see from above). */
  color: string;
  /** Darker roof slope / trim. */
  trim: string;
  /** Walls. */
  wall: string;
  /** A big, easy target round the house for picking it on a map (the house's bounding box, plus its garden). */
  lot: Rect;
  /** The road edge the curb point lies on. */
  edge: number;
  /** Shops only: the marked parking bay in front of the door. You park in it, then choose to go in. */
  bay?: Bay;
}

/**
 * A marked parking bay: a lay-by cut into the pavement right in front of a shop's door, so a parked car is out of
 * the traffic lane. Its centre, its heading along the road (with the shop on your right, like `leaveFrom`), half its
 * length and half its width.
 */
export interface Bay { x: number; y: number; a: number; hl: number; hw: number; /** a car park: stop anywhere in it, any way round */ free?: boolean }

/** A shop in town: `kind` is what it sells (Bakery, Market…), `name` what its sign says. */
export interface Shop extends Rect, Footprint { name: string; kind: string; color: string; door: Pt; curb: Pt; edge: number; street: string; bay: Bay }

export type RoadKind = 'street' | 'highway' | 'ramp' | 'ring';
export interface RoadNode { id: number; x: number; y: number; adj: { to: number; edge: number }[]; /** the roundabout it's on */ ring?: number }
export interface RoadEdge {
  id: number; a: number; b: number; name: string; kind: RoadKind;
  /** Half the road's width. */
  hw: number;
  /** Only driven from a to b (roundabout rings). */
  oneway: boolean;
  len: number;
  /** The centre line, from node a to node b. */
  pts: Pt[];
}
export interface Roundabout { x: number; y: number; /** ring centre line */ r: number; /** the island you drive round */ island: number; name: string; nodes: number[] }
/** A rounded kerb corner at a junction: the road area between corner k, the tangent points t1, t2 and the arc round o. */
export interface Fillet { k: Pt; t1: Pt; t2: Pt; o: Pt; r: number }
/** A crash barrier down the middle of the highway (a thin wall along `pts`). */
export interface Barrier { pts: Pt[]; r: number }
export type TreeKind = 'round' | 'fruit' | 'pine' | 'bush';
/**
 * A big blue sign on the highway's verge before a junction: where it stands, the way it faces (towards the traffic
 * coming up to it), the junction's number and where its slip roads go.
 */
export interface ExitSign { x: number; y: number; a: number; no: number; to: string[] }
export interface Tree extends Circle { k: TreeKind }

export interface Town {
  seed: number;
  w: number;
  h: number;
  /** A street's width and how far a lane's middle is from the centre line. */
  road: number;
  lane: number;
  /** Width of the pavement along the streets. */
  walk: number;
  nodes: RoadNode[];
  edges: RoadEdge[];
  roundabouts: Roundabout[];
  /** Rounded kerb corners (part of the road), and the matching rounded outer corners of the pavement. */
  fillets: Fillet[];
  walkFillets: Fillet[];
  barriers: Barrier[];
  /** Turning heads at the dead end of each close: round patches of road you can turn the car round in. */
  bulbs: Circle[];
  /** Every street name (each one is a different street). */
  streets: string[];
  houses: House[];
  shops: Shop[];
  /** The park: open grass you can drive on (slowly), a union of circles. */
  park: Circle[];
  pond: { x: number; y: number; rx: number; ry: number };
  /** Trees you can hit (in the park). */
  trees: Circle[];
  /** Decorative trees and bushes: gardens, the orchard, the countryside (never on a road). */
  deco: Tree[];
  school: Footprint & Rect;
  /** The school's sports field (an oval). */
  field: { x: number; y: number; rx: number; ry: number };
  orchard: Rect;
  pizzeria: Footprint & Rect & { door: Pt };
  carPark: Footprint;
  /** The town prison, out on Cliff Road: where you end up if the police catch you driving off. */
  prison: Footprint & Rect & { door: Pt; curb: Pt; edge: number; street: string };
  /** The police station, near the middle of town: police cars drive out of it when a traffic camera calls them. */
  police: Footprint & Rect & { door: Pt; curb: Pt; edge: number; street: string };
  /** "Welcome to Slice Street" signs by the slip roads into town. */
  signs: { x: number; y: number; a: number }[];
  /** The highway's junction signs. */
  exits: ExitSign[];
  /** The highway carrying on past the edges of the map, to other towns: centre lines, drawn but not driven. */
  tails: Pt[][];
  /** The shoreline, west to east, and the sea (a closed outline below it, well past the map's edges). */
  coast: Pt[];
  sea: Pt[];
  start: { x: number; y: number; a: number };
  /** Every building's footprint (houses, shops, the pizzeria, the school). */
  solids: Footprint[];
  /** Solid circles: roundabout islands, the pond, park trees, the ends of the highway barriers. */
  circles: Circle[];
}

export const TOWN_SEED = 0x50ca5;
export const TOWN_NAME = 'Slice Street';
export const ROAD = 84;
export const LANE = 21;
/** Pavement width along streets. */
export const WALK = 20;
const STREET_HW = ROAD / 2;
/** The highway's name. */
export const HIGHWAY = 'Coast Road (A1)';
/** A close's turning head (radius). */
const BULB_R = 64;
const HWY_HW = 70;
/** Lane middles on the highway, out from the centre line (the slow lane; the fast lane is further in). */
export const HWY_LANE = 48;
const RAMP_HW = 40;
const RING_HW = 40;
const RING_LANE = 6;
const FILLET_R = 34;
const YARD = 20;
export const CAR_HL = 20;
export const CAR_HW = 10;
/** Parking bays: half their length and width, and how far their middle line is past the road's edge. */
/** The prison's half width and depth. */
export const PRISON_HW = 60, PRISON_HD = 50;
/** The police station's half width and depth, and its front yard (where the police cars wait). */
export const POLICE_HW = 44, POLICE_HD = 32, POLICE_YARD = 34;
export const BAY_HL = 44;
export const BAY_HW = 16;
const BAY_OUT = 8;

const ROOFS: [string, string][] = [
  ['#B85C3E', '#8F4430'], ['#5E6B78', '#47525E'], ['#8A5A3C', '#6B442D'], ['#9E3B32', '#7A2C25'],
  ['#4F6B58', '#3C5244'], ['#3E4248', '#2C2F34'], ['#C27A4A', '#9C5E36'], ['#6D7F8C', '#55636E'],
  ['#A8654A', '#844E38'], ['#7A6A58', '#5E5143'],
];
const WALLS = ['#F2ECDF', '#E9E2D3', '#E4E6E8', '#F5F2EA', '#E8DCC6', '#DCD6CC', '#EFE6D6', '#E2DDD5'];
/**
 * Everything on the high street, in the order the plots are handed out: the market, the businesses you run (the
 * bakery, the ice cream parlour and the salon), then the town's buildings you visit as a customer (the library last).
 */
const SHOP_ORDER = ['Market', 'Bakery', 'IceCream', 'Salon', 'Cafe', 'Gas', 'Garage', 'Hospital', 'Bank', 'PostOffice', 'TownHall', 'Office', 'Library'] as const;
type FirstKind = (typeof SHOP_ORDER)[number];
/** Every kind of building you can park at and go into: the first ones, then the home store and the school (both put
 * in after the houses). The school is its own building (`town.school`); as a "shop" it's just its parking bay. */
export type ShopKind = FirstKind | 'Homes' | 'School' | LateKind;
/** Put in last of all (after the houses, the home store and the school's bay), so nothing earlier moves: the beach, the
 * taxi office and the pet shop. */
type LateKind = 'Beach' | 'Taxi' | 'Pets';
/** The home store's own street, and where else it can go if that's full (it's placed after the houses, so it never moves one). */
const HOMES_STREETS = ['Bramble Close', 'Orchard Close', 'Church Lane', 'Duckpond Drive', 'Meadow Way', 'Hilltop Rise', 'Kings Road', 'Station Road', 'Maple Avenue'];
/** Every building's own name, on its sign. */
export const SHOP_NAMES: Record<string, string> = {
  Market: 'Green Basket Market', Bakery: 'Bakery Bay', IceCream: 'Sundae Shore', Salon: 'Snip Lagoon', Cafe: 'Latte Lagoon',
  Hospital: 'Seaside Hospital', Bank: 'Golden Coin Bank', PostOffice: 'Post Office', TownHall: 'Town Hall',
  Office: 'Lighthouse Tower', Garage: 'Gear Up Garage', Gas: 'Pump Stop', Library: 'Willow Lane Library',
  Homes: 'Snug Harbour Homes', School: 'Slice Street School',
  Beach: 'Sandy Bay Beach', Taxi: 'Seagull Cabs', Pets: 'Paws & Whiskers',
};
/** The awning (and roof trim) colour of each building. */
const AWNING: Record<ShopKind, string> = {
  Market: '#FF5A4E', Bakery: '#3DBE6A', IceCream: '#FF8FB1', Salon: '#2FB5B0', Cafe: '#7A4A2E', Gas: '#2F8F46', Garage: '#F08A24',
  Hospital: '#E2412F', Bank: '#B8860B', PostOffice: '#D93A2B', TownHall: '#3C8CFF', Office: '#2A8C88',
  Library: '#6C4BB4', Homes: '#C2577A', School: '#E0812B',
  Beach: '#F2C230', Taxi: '#FFC21A', Pets: '#8E5BD0',
};
/** The big buildings get a bigger plot. */
const BIG = new Set<string>(['Market', 'Hospital', 'TownHall', 'Office']);
/**
 * Which street each building is on (the streets are named after what's on them), and how far along it: the market
 * and the town hall on the High Street, the salon on Curly Lane, the bank on Coin Street and so on.
 */
const SHOP_AT: Record<FirstKind, { street: string; t: number; toward?: 'sea' }> = {
  Market: { street: 'High Street', t: 0.3 }, Bakery: { street: 'Sugar Loaf Row', t: 0.5, toward: 'sea' }, IceCream: { street: 'Seaside Walk', t: 0.62, toward: 'sea' },
  Salon: { street: 'Curly Lane', t: 0.5 }, Cafe: { street: 'Espresso Row', t: 0.5, toward: 'sea' }, Gas: { street: 'Piston Road', t: 0.62 }, Garage: { street: 'Piston Road', t: 0.25 },
  Hospital: { street: 'Hope Street', t: 0.5 }, Bank: { street: 'Coin Street', t: 0.5 }, PostOffice: { street: 'Letterbox Lane', t: 0.5 },
  TownHall: { street: 'High Street', t: 0.72 }, Office: { street: 'Cliff Road', t: 0.55, toward: 'sea' }, Library: { street: 'Willow Lane', t: 0.5 },
};
/** How far buildings and trees keep back from the shoreline (the beach). */
const SHORE = 36;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const r1 = (v: number) => Math.round(v * 10) / 10;
const P = (x: number, y: number): Pt => ({ x: r1(x), y: r1(y) });
const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
const norm = (x: number, y: number) => { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------------------------------------------------------
// Polylines

/** Points along a polyline at an even spacing of about `step`, ends kept exactly. */
function resample(raw: Pt[], step: number): Pt[] {
  const cum = [0];
  for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + dist(raw[i - 1], raw[i]));
  const L = cum[cum.length - 1];
  const n = Math.max(1, Math.round(L / step));
  const out: Pt[] = [P(raw[0].x, raw[0].y)];
  let j = 1;
  for (let k = 1; k < n; k++) {
    const s = (L * k) / n;
    while (j < raw.length - 1 && cum[j] < s) j++;
    const t = (s - cum[j - 1]) / Math.max(1e-9, cum[j] - cum[j - 1]);
    out.push(P(raw[j - 1].x + (raw[j].x - raw[j - 1].x) * t, raw[j - 1].y + (raw[j].y - raw[j - 1].y) * t));
  }
  out.push(P(raw[raw.length - 1].x, raw[raw.length - 1].y));
  return out;
}

function cubic(p0: Pt, c1: Pt, c2: Pt, p3: Pt, step = 16): Pt[] {
  const raw: Pt[] = [];
  for (let i = 0; i <= 96; i++) {
    const t = i / 96, m = 1 - t;
    raw.push({
      x: m * m * m * p0.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * p3.x,
      y: m * m * m * p0.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * p3.y,
    });
  }
  return resample(raw, step);
}

/** A smooth curve through every point (Catmull-Rom), evenly spaced about `step` apart. */
function spline(ctrl: Pt[], step = 16): Pt[] {
  const raw: Pt[] = [];
  const at = (i: number) => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const n = Math.max(4, Math.ceil(dist(p1, p2) / 6));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      raw.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) });
    }
  }
  raw.push(ctrl[ctrl.length - 1]);
  return resample(raw, step);
}

/** Is p in the sea? */
export function inSea(p: Pt, town: Town = TOWN): boolean {
  const s = town.sea;
  let inside = false;
  for (let i = 0, j = s.length - 1; i < s.length; j = i++) {
    if ((s[i].y > p.y) !== (s[j].y > p.y) && p.x < ((s[j].x - s[i].x) * (p.y - s[i].y)) / (s[j].y - s[i].y) + s[i].x) inside = !inside;
  }
  return inside;
}

function polyLen(pts: Pt[]) { let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]); return L; }

/** The point, unit direction and arc length position on polyline `pts` at arc length s. */
export function pointAt(pts: Pt[], s: number): { x: number; y: number; dx: number; dy: number } {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = dist(pts[i - 1], pts[i]);
    if (acc + l >= s || i === pts.length - 1) {
      const t = Math.max(0, Math.min(1, (s - acc) / Math.max(1e-9, l)));
      const d = norm(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t, dx: d.x, dy: d.y };
    }
    acc += l;
  }
  return { x: pts[0].x, y: pts[0].y, dx: 1, dy: 0 };
}

/** Arc length position of the point on polyline `pts` nearest to p, and how far away it is. */
export function projectOn(pts: Pt[], p: Pt): { s: number; d: number } {
  let best = Infinity, bs = 0, acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy, l = Math.sqrt(l2);
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0;
    const d = Math.hypot(a.x + vx * t - p.x, a.y + vy * t - p.y);
    if (d < best) { best = d; bs = acc + t * l; }
    acc += l;
  }
  return { s: bs, d: best };
}

/** A polyline shifted sideways by `off` (+ = to the right of its direction of travel). */
export function offsetLine(pts: Pt[], off: number): Pt[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const d = norm(b.x - a.x, b.y - a.y);
    return { x: p.x - d.y * off, y: p.y + d.x * off };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// The drivable area: capsules round every road segment, the kerb fillets, the park. A grid finds what's near.

interface Seg { ax: number; ay: number; bx: number; by: number; r: number; e: number }
interface Geo {
  segs: Seg[];
  bars: Seg[];
  cell: number;
  x0: number; y0: number; cols: number; rows: number;
  /** The pizzeria's car park and its driveway: boxes you can drive on. */
  lots: Footprint[];
  /** For each grid cell: indices into segs; fillets (as -1 - index); park circles (as -1000 - index); lots (as -3000 - index). */
  grid: number[][];
  bgrid: number[][];
}
const GEO = new WeakMap<Town, Geo>();
const CELL = 80;
const REACH = 70;

function geoOf(town: Town): Geo {
  let g = GEO.get(town);
  if (g) return g;
  const segs: Seg[] = [];
  for (const e of town.edges) for (let i = 1; i < e.pts.length; i++) segs.push({ ax: e.pts[i - 1].x, ay: e.pts[i - 1].y, bx: e.pts[i].x, by: e.pts[i].y, r: e.hw, e: e.id });
  // each shop's parking bay is a short capsule off the side of its street
  for (const s of town.shops) {
    const b = s.bay, l = b.hl - b.hw, ux = Math.cos(b.a) * l, uy = Math.sin(b.a) * l;
    segs.push({ ax: b.x - ux, ay: b.y - uy, bx: b.x + ux, by: b.y + uy, r: b.hw, e: s.edge });
  }
  // each close's turning head: a round patch of road at its dead end
  for (const c of town.bulbs) {
    const n = town.nodes.find((q) => q.x === c.x && q.y === c.y);
    segs.push({ ax: c.x, ay: c.y, bx: c.x, by: c.y, r: c.r, e: n?.adj[0]?.edge ?? -1 });
  }
  const bars: Seg[] = [];
  for (const b of town.barriers) for (let i = 1; i < b.pts.length; i++) bars.push({ ax: b.pts[i - 1].x, ay: b.pts[i - 1].y, bx: b.pts[i].x, by: b.pts[i].y, r: b.r, e: -1 });
  const x0 = -400, y0 = -400, cols = Math.ceil((town.w + 800) / CELL), rows = Math.ceil((town.h + 800) / CELL);
  const grid: number[][] = Array.from({ length: cols * rows }, () => []);
  const bgrid: number[][] = Array.from({ length: cols * rows }, () => []);
  const put = (into: number[][], v: number, minX: number, minY: number, maxX: number, maxY: number) => {
    const c0 = Math.max(0, Math.floor((minX - x0) / CELL)), c1 = Math.min(cols - 1, Math.floor((maxX - x0) / CELL));
    const r0 = Math.max(0, Math.floor((minY - y0) / CELL)), rr = Math.min(rows - 1, Math.floor((maxY - y0) / CELL));
    for (let r = r0; r <= rr; r++) for (let c = c0; c <= c1; c++) into[r * cols + c].push(v);
  };
  segs.forEach((s, i) => { const m = s.r + REACH; put(grid, i, Math.min(s.ax, s.bx) - m, Math.min(s.ay, s.by) - m, Math.max(s.ax, s.bx) + m, Math.max(s.ay, s.by) + m); });
  town.fillets.forEach((f, i) => {
    const xs = [f.k.x, f.t1.x, f.t2.x, f.o.x], ys = [f.k.y, f.t1.y, f.t2.y, f.o.y];
    put(grid, -1 - i, Math.min(...xs) - REACH, Math.min(...ys) - REACH, Math.max(...xs) + REACH, Math.max(...ys) + REACH);
  });
  town.park.forEach((c, i) => put(grid, -1000 - i, c.x - c.r - REACH, c.y - c.r - REACH, c.x + c.r + REACH, c.y + c.r + REACH));
  const cl = carParkLot(town);
  const lots = cl ? [cl.lot, cl.drive] : [];
  lots.forEach((f, i) => { const m = Math.hypot(f.hw, f.hd) + REACH; put(grid, -3000 - i, f.cx - m, f.cy - m, f.cx + m, f.cy + m); });
  bars.forEach((s, i) => { const m = s.r + 30; put(bgrid, i, Math.min(s.ax, s.bx) - m, Math.min(s.ay, s.by) - m, Math.max(s.ax, s.bx) + m, Math.max(s.ay, s.by) + m); });
  g = { segs, bars, lots, cell: CELL, x0, y0, cols, rows, grid, bgrid };
  GEO.set(town, g);
  return g;
}

const cellOf = (g: Geo, x: number, y: number) => {
  const c = Math.floor((x - g.x0) / g.cell), r = Math.floor((y - g.y0) / g.cell);
  return c < 0 || r < 0 || c >= g.cols || r >= g.rows ? -1 : r * g.cols + c;
};

/** Closest point on a segment. */
function closest(s: { ax: number; ay: number; bx: number; by: number }, x: number, y: number) {
  const vx = s.bx - s.ax, vy = s.by - s.ay, l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - s.ax) * vx + (y - s.ay) * vy) / l2)) : 0;
  return { x: s.ax + vx * t, y: s.ay + vy * t };
}

const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
function inKite(f: Fillet, p: Pt) {
  const q = [f.k, f.t1, f.o, f.t2];
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const c = cross(q[i], q[(i + 1) % 4], p);
    if (Math.abs(c) < 1e-9) continue;
    if (sign === 0) sign = Math.sign(c); else if (Math.sign(c) !== sign) return false;
  }
  return true;
}

export interface RoadHit {
  /** Signed distance to the edge of the drivable area: negative on the road, positive off it. */
  d: number;
  /** Unit direction to move a point off the road back onto it. */
  nx: number; ny: number;
  /** The road edge whose capsule is nearest (-1: the park or a kerb corner). */
  edge: number;
}

/** How far p is inside (negative) or outside (positive) everything you can drive on. */
export function roadSD(town: Town, x: number, y: number): RoadHit {
  const g = geoOf(town);
  const ci = cellOf(g, x, y);
  const list = ci >= 0 ? g.grid[ci] : [];
  const out: RoadHit = { d: Infinity, nx: 0, ny: 0, edge: -1 };
  // far from every road
  if (!list.length) { out.d = REACH; return out; }
  for (const i of list) {
    if (i >= 0) {
      const s = g.segs[i];
      const c = closest(s, x, y);
      const dd = Math.hypot(c.x - x, c.y - y);
      const d = dd - s.r;
      if (d < out.d) { out.d = d; out.edge = s.e; if (dd > 1e-6) { out.nx = (c.x - x) / dd; out.ny = (c.y - y) / dd; } }
    } else if (i > -1000) {
      const f = town.fillets[-1 - i];
      if (!inKite(f, { x, y })) continue;
      const dd = Math.hypot(x - f.o.x, y - f.o.y);
      const d = f.r - dd;
      if (d < out.d) { out.d = d; out.edge = -1; if (dd > 1e-6) { out.nx = (x - f.o.x) / dd; out.ny = (y - f.o.y) / dd; } }
    } else if (i <= -3000) {
      // a box: signed distance, and the way back into it
      const f = g.lots[-3000 - i];
      const ux = Math.cos(f.facing), uy = Math.sin(f.facing), dx = x - f.cx, dy = y - f.cy;
      const lz = dx * ux + dy * uy, lx = -dx * uy + dy * ux;
      const qx = Math.abs(lx) - f.hw, qz = Math.abs(lz) - f.hd;
      const ox = Math.max(qx, 0), oz = Math.max(qz, 0), far = Math.hypot(ox, oz);
      const d = far > 0 ? far : Math.max(qx, qz);
      if (d < out.d) {
        out.d = d; out.edge = -1;
        // towards the box: in local terms, back along whichever side you're past
        let nx = 0, nz = 0;
        if (far > 0) { nx = -Math.sign(lx) * ox / far; nz = -Math.sign(lz) * oz / far; } else if (qx > qz) nx = -Math.sign(lx); else nz = -Math.sign(lz);
        out.nx = nz * ux - nx * uy; out.ny = nz * uy + nx * ux;
      }
    } else {
      const c = town.park[-1000 - i];
      const dd = Math.hypot(c.x - x, c.y - y);
      const d = dd - c.r;
      if (d < out.d) { out.d = d; out.edge = -1; if (dd > 1e-6) { out.nx = (c.x - x) / dd; out.ny = (c.y - y) / dd; } }
    }
  }
  return out;
}

/** True when p is on a road or the park (with `pad` to spare). */
export const onRoad = (p: Pt, town: Town = TOWN, pad = 0) => roadSD(town, p.x, p.y).d <= -pad;

/** Distance from p to the nearest highway barrier's surface (Infinity if none near). */
function barrierHit(town: Town, x: number, y: number): { d: number; nx: number; ny: number } {
  const g = geoOf(town);
  const ci = cellOf(g, x, y);
  const out = { d: Infinity, nx: 0, ny: 0 };
  if (ci < 0) return out;
  for (const i of g.bgrid[ci]) {
    const s = g.bars[i];
    const c = closest(s, x, y);
    const dd = Math.hypot(x - c.x, y - c.y);
    const d = dd - s.r;
    if (d < out.d) { out.d = d; if (dd > 1e-6) { out.nx = (x - c.x) / dd; out.ny = (y - c.y) / dd; } }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Building the town

/** Footprint corners (for drawing and tests): front-right, front-left, back-left, back-right. */
export function footCorners(f: Footprint, pad = 0): Pt[] {
  const ux = Math.cos(f.facing), uy = Math.sin(f.facing), vx = -uy, vy = ux;
  const hd = f.hd + pad, hw = f.hw + pad;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => ({ x: f.cx + ux * hd * a + vx * hw * b, y: f.cy + uy * hd * a + vy * hw * b }));
}
/** Is p inside a footprint (grown by pad)? */
export function inFoot(p: Pt, f: Footprint, pad = 0): boolean {
  const dx = p.x - f.cx, dy = p.y - f.cy, ux = Math.cos(f.facing), uy = Math.sin(f.facing);
  return Math.abs(dx * ux + dy * uy) <= f.hd + pad && Math.abs(-dx * uy + dy * ux) <= f.hw + pad;
}
function footsOverlap(a: Footprint, b: Footprint, gap: number): boolean {
  const axes = [a.facing, a.facing + Math.PI / 2, b.facing, b.facing + Math.PI / 2].map((t) => ({ x: Math.cos(t), y: Math.sin(t) }));
  const ca = footCorners(a, gap / 2), cb = footCorners(b, gap / 2);
  for (const ax of axes) {
    const pa = ca.map((p) => p.x * ax.x + p.y * ax.y), pb = cb.map((p) => p.x * ax.x + p.y * ax.y);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
function aabb(f: Footprint, pad = 0): Rect {
  const c = footCorners(f, pad);
  const xs = c.map((p) => p.x), ys = c.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x: r1(x), y: r1(y), w: r1(Math.max(...xs) - x), h: r1(Math.max(...ys) - y) };
}
/** Points round a footprint's outline (corners and along the sides), for clearance checks. */
function outline(f: Footprint, pad: number): Pt[] {
  const c = footCorners(f, pad), out: Pt[] = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], n = Math.max(1, Math.ceil(dist(a, b) / 24));
    for (let k = 0; k < n; k++) out.push({ x: a.x + (b.x - a.x) * (k / n), y: a.y + (b.y - a.y) * (k / n) });
  }
  out.push({ x: f.cx, y: f.cy });
  return out;
}

export function buildTown(seed = TOWN_SEED): Town {
  const rnd = seeded(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length) % xs.length];
  const W = 4300, H = 2300;

  // ----- roads -----
  const nodes: RoadNode[] = [];
  const edges: RoadEdge[] = [];
  const roundabouts: Roundabout[] = [];
  const node = (x: number, y: number, ring?: number) => { nodes.push({ id: nodes.length, x: r1(x), y: r1(y), adj: [], ring }); return nodes.length - 1; };
  const link = (a: number, b: number, name: string, kind: RoadKind, pts: Pt[], oneway = false) => {
    const hw = kind === 'highway' ? HWY_HW : kind === 'ramp' ? RAMP_HW : kind === 'ring' ? RING_HW : STREET_HW;
    pts[0] = { x: nodes[a].x, y: nodes[a].y };
    pts[pts.length - 1] = { x: nodes[b].x, y: nodes[b].y };
    const e: RoadEdge = { id: edges.length, a, b, name, kind, hw, oneway, len: r1(polyLen(pts)), pts };
    edges.push(e);
    nodes[a].adj.push({ to: b, edge: e.id });
    nodes[b].adj.push({ to: a, edge: e.id });
    return e.id;
  };
  /** Outward unit vector of a roundabout node, or null. */
  const radial = (n: number) => {
    const r = nodes[n].ring;
    if (r === undefined) return null;
    const R = roundabouts[r];
    return norm(nodes[n].x - R.x, nodes[n].y - R.y);
  };
  /**
   * A street from node a to node b: straight, bent sideways by `bend` (+ = to the right of a→b) or a cubic with
   * the given control points. Ends at a roundabout always come in square to the ring.
   */
  const road = (a: number, b: number, name: string, o: { bend?: number; c1?: Pt; c2?: Pt; kind?: RoadKind; via?: Pt[] } = {}) => {
    const A = nodes[a], B = nodes[b];
    if (o.via) {
      // through the given points; ends at a roundabout leave it square to the ring
      const ctrl: Pt[] = [A, ...o.via, B];
      const ra = radial(a), rb = radial(b);
      if (ra) ctrl.splice(1, 0, { x: A.x + ra.x * 50, y: A.y + ra.y * 50 });
      if (rb) ctrl.splice(ctrl.length - 1, 0, { x: B.x + rb.x * 50, y: B.y + rb.y * 50 });
      return link(a, b, name, o.kind ?? 'street', spline(ctrl));
    }
    const L = dist(A, B);
    let c1 = o.c1, c2 = o.c2;
    if (!c1 || !c2) {
      const d = norm(B.x - A.x, B.y - A.y);
      const k = o.bend ?? 0;
      const q = { x: (A.x + B.x) / 2 - d.y * 2 * k, y: (A.y + B.y) / 2 + d.x * 2 * k };
      c1 ??= { x: A.x + (q.x - A.x) * (2 / 3), y: A.y + (q.y - A.y) * (2 / 3) };
      c2 ??= { x: B.x + (q.x - B.x) * (2 / 3), y: B.y + (q.y - B.y) * (2 / 3) };
    }
    const ra = radial(a), rb = radial(b);
    if (ra && !o.c1) c1 = { x: A.x + ra.x * L * 0.35, y: A.y + ra.y * L * 0.35 };
    if (rb && !o.c2) c2 = { x: B.x + rb.x * L * 0.35, y: B.y + rb.y * L * 0.35 };
    const straight = Math.abs(cross(A, c1, B)) < 1 && Math.abs(cross(A, c2, B)) < 1;
    return link(a, b, name, o.kind ?? 'street', straight ? resample([A, B], 40) : cubic(A, c1, c2, B));
  };
  /** A roundabout: ring nodes where the arms meet it (angles on the map), joined by one-way arcs going anticlockwise. */
  const roundabout = (name: string, x: number, y: number, R: number, angles: number[]) => {
    const ri = roundabouts.length;
    roundabouts.push({ x, y, r: R, island: R - RING_HW, name, nodes: [] });
    const ids = angles.map((t) => node(x + Math.cos(t) * R, y + Math.sin(t) * R, ri));
    roundabouts[ri].nodes = ids;
    // anticlockwise on the map (y down) is the angle going down
    const order = angles.map((t, i) => ({ t: wrapA(t), i })).sort((p, q) => q.t - p.t);
    for (let k = 0; k < order.length; k++) {
      const from = order[k], to = order[(k + 1) % order.length];
      let t1 = to.t;
      if (t1 >= from.t) t1 -= Math.PI * 2;
      const n = Math.max(3, Math.ceil(((from.t - t1) * R) / 12));
      const pts: Pt[] = [];
      for (let j = 0; j <= n; j++) { const t = from.t + (t1 - from.t) * (j / n); pts.push(P(x + Math.cos(t) * R, y + Math.sin(t) * R)); }
      link(ids[from.i], ids[to.i], name, 'ring', pts, true);
    }
    return ids;
  };

  // ----- the layout: hand-placed, then nudged by the seed so nothing lines up too neatly -----
  /** A seeded wobble in -0.5..0.5 for a spot (the same spot always wobbles the same way). */
  const wob = (x: number, y: number, salt: number) => {
    let h = (seed ^ Math.imul(Math.round(x), 73856093) ^ Math.imul(Math.round(y), 19349663) ^ Math.imul(salt, 83492791)) >>> 0;
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5;
  };
  const J = (x: number, y: number, k = 14): Pt => ({ x: x + wob(x, y, 1) * 2 * k, y: y + wob(x, y, 2) * 2 * k });
  /** A junction, nudged a little by the seed. */
  const tn = (x: number, y: number) => { const p = J(x, y); return node(p.x, p.y); };
  /** A street along a smooth curve through the given (nudged) points. */
  const lane = (a: number, b: number, name: string, via: [number, number][], kind: RoadKind = 'street') => road(a, b, name, { via: via.map(([x, y]) => J(x, y, 10)), kind });

  // the old town: the High Street winds from Market Cross to the Clock Tower roundabout, crooked lanes run off it
  const [ctW, ctN, ctE, ctS] = roundabout('Clock Tower Roundabout', 2080, 1205, 88, [Math.PI + 0.12, -Math.PI / 2 + 0.42, 0.12, Math.PI / 2 + 0.3]);
  // by the harbour, where the seafront meets the lanes from town
  const [hbN, hbE, hbW, hbSW] = roundabout('Harbour Roundabout', 1235, 1640, 88, [-Math.PI / 2 + 0.1, 0.08, Math.PI - 0.28, 1.55]);

  // where the slip roads come into town
  const j1 = tn(700, 990), j2 = tn(1810, 470), j3 = tn(2790, 620);
  const sr = tn(985, 1075);          // Station Road meets Maple Avenue and Duckpond Drive
  const mc = tn(1320, 1150);         // Market Cross: the west end of the High Street
  const hs = tn(1680, 1100);         // the High Street meets Church Lane and Letterbox Lane
  const m1 = tn(1010, 840), m2 = tn(1240, 720);
  const wl = tn(1720, 800);          // Willow Lane, School Lane, Church Lane and Hilltop Rise
  const ag = tn(2090, 815);          // on Willow Lane: Orchard Close
  const p1 = tn(2490, 900);          // Willow Lane meets Piston Road
  const ml = tn(2560, 1330);         // on Mill Lane: Meadow Way and Bramble Close
  const mill = tn(3000, 1240);       // the end of Mill Lane, by the old mill
  const w1 = tn(470, 1330);          // Kings Road, Margherita Way and Hope Street
  const h1 = tn(640, 1750);          // the west end of Espresso Row
  const sx2 = tn(1600, 1700), sx3 = tn(1990, 1720), sx4 = tn(2380, 1745);
  const fern = tn(760, 720);         // the end of Fern Close
  const duck = tn(905, 1330);        // the end of Duckpond Drive, by the pond
  const orch = tn(2120, 570);        // the end of Orchard Close
  const bram = tn(2740, 1080);       // the end of Bramble Close
  const haw = tn(2850, 1640);        // the end of Hawthorn Close
  const mw = tn(2500, 1560);         // on Meadow Way: Hawthorn Close
  const cliff = tn(3040, 1930);      // the end of Cliff Road, on the cliff top

  lane(j1, sr, 'Station Road', [[830, 1050]]);
  lane(sr, mc, 'Station Road', [[1150, 1130]]);
  lane(mc, hs, 'High Street', [[1440, 1105], [1560, 1125]]);
  lane(hs, ctW, 'High Street', [[1820, 1135], [1930, 1180]]);
  lane(sr, m1, 'Maple Avenue', [[1040, 960]]);
  lane(m1, m2, 'Maple Avenue', [[1100, 745]]);
  lane(m2, wl, 'School Lane', [[1420, 712], [1580, 752]]);
  lane(j2, wl, 'Hilltop Rise', [[1790, 640]]);
  lane(wl, hs, 'Church Lane', [[1760, 930], [1700, 1010]]);
  lane(ctN, p1, 'Piston Road', [[2280, 990]]);
  lane(p1, j3, 'Piston Road', [[2650, 770]]);
  lane(wl, ag, 'Willow Lane', [[1900, 790]]);
  lane(ag, p1, 'Willow Lane', [[2300, 840]]);
  lane(ag, orch, 'Orchard Close', [[2100, 690]]);
  lane(ctE, ml, 'Mill Lane', [[2330, 1240]]);
  lane(ml, mill, 'Mill Lane', [[2780, 1330]]);
  lane(ml, bram, 'Bramble Close', [[2680, 1190]]);
  lane(ml, mw, 'Meadow Way', [[2520, 1450]]);
  lane(mw, sx4, 'Meadow Way', [[2450, 1660]]);
  lane(mw, haw, 'Hawthorn Close', [[2690, 1580]]);
  lane(sx4, cliff, 'Cliff Road', [[2600, 1835], [2820, 1895]]);
  lane(hs, sx2, 'Letterbox Lane', [[1640, 1300], [1570, 1500]]);
  lane(ctS, sx3, 'Coin Street', [[2010, 1450]]);
  lane(mc, hbN, 'Curly Lane', [[1300, 1300], [1225, 1450]]);
  lane(hbE, sx2, 'Seaside Walk', [[1460, 1676]]);
  lane(sx2, sx3, 'Seaside Walk', [[1790, 1700]]);
  lane(sx3, sx4, 'Sugar Loaf Row', [[2185, 1733]]);
  lane(hbSW, h1, 'Espresso Row', [[1160, 1800], [960, 1790]]);
  lane(w1, hbW, 'Margherita Way', [[760, 1415], [1000, 1470]]);
  lane(sr, duck, 'Duckpond Drive', [[900, 1200]]);
  lane(w1, h1, 'Hope Street', [[548, 1540]]);
  lane(j1, w1, 'Kings Road', [[560, 1160]]);
  lane(m1, fern, 'Fern Close', [[880, 800]]);

  // Lantern Hill: the new side of town out east, past the old mill, round the Lighthouse Roundabout (its streets
  // come after the old ones, so nobody's house in the old town moves)
  const newTown = edges.length;
  const [lrW, lrN, lrE, lrS] = roundabout('Lighthouse Roundabout', 3660, 1060, 80, [Math.PI + 0.1, -Math.PI / 2 + 0.15, 0.05, Math.PI / 2 - 0.1]);
  const lh = tn(3250, 760);          // Barley Lane meets Lantern Road and Barn Owl Close
  const j4 = tn(3850, 560);          // where the slip roads from junction 4 come in
  const hr = tn(4090, 1080);         // Harvest Road bends south; Sunflower Close goes off north
  const pl = tn(3990, 1480);         // Harvest Road meets Poppy Lane
  const ps = tn(3640, 1560);         // Poppy Lane meets Lighthouse Close
  const owl = tn(3290, 1240);        // the end of Barn Owl Close
  const sun = tn(4130, 780);         // the end of Sunflower Close
  const lhc = tn(3470, 1880);        // the end of Lighthouse Close, up on the cliffs
  lane(j3, lh, 'Barley Lane', [[3010, 690]]);
  lane(lh, lrW, 'Lantern Road', [[3430, 880]]);
  lane(j4, lrN, 'Windmill Way', [[3760, 790]]);
  lane(lrE, hr, 'Harvest Road', [[3880, 1050]]);
  lane(hr, pl, 'Harvest Road', [[4100, 1290]]);
  lane(pl, ps, 'Poppy Lane', [[3810, 1560]]);
  lane(lrS, ps, 'Poppy Lane', [[3650, 1320]]);
  lane(hr, sun, 'Sunflower Close', [[4120, 930]]);
  lane(lh, owl, 'Barn Owl Close', [[3250, 1010]]);
  lane(ps, lhc, 'Lighthouse Close', [[3530, 1730]]);

  // ----- the Coast Road (A1): a dual carriageway sweeping round the west and north of town, off to other towns -----
  const hwCtrl: Pt[] = [[-120, 1262], [150, 1160], [370, 965], [510, 730], [710, 490], [985, 305], [1350, 205], [1800, 190], [2250, 245], [2650, 330], [3010, 292], [3430, 215], [3850, 250], [4250, 205], [4560, 140]]
    .map(([x, y], i, all) => (i === 0 || i === all.length - 1 ? { x, y } : J(x, y, 18)));
  const hwLine = spline(hwCtrl, 24);
  const hwCum = [0];
  for (let i = 1; i < hwLine.length; i++) hwCum.push(hwCum[i - 1] + dist(hwLine[i - 1], hwLine[i]));
  const hwAt = (p: Pt) => { let bi = 0; hwLine.forEach((q, i) => { if (dist(q, p) < dist(hwLine[bi], p)) bi = i; }); return bi; };
  const hwIdx = (s: number) => { let i = 0; while (i < hwLine.length - 1 && hwCum[i] < s) i++; return i; };
  // the junctions: [the town end of the slip roads, where on the highway, its number, where it goes]
  const junctions: { town: number; at: Pt; no: number; to: string[] }[] = [
    { town: j1, at: { x: 455, y: 840 }, no: 1, to: ['Slice Street West', 'Station Road'] },
    { town: j2, at: { x: 1800, y: 192 }, no: 2, to: ['Slice Street', 'Town Centre'] },
    { town: j3, at: { x: 2810, y: 320 }, no: 3, to: ['Slice Street East', 'Piston Road'] },
    { town: j4, at: { x: 3850, y: 250 }, no: 4, to: ['Lantern Hill', 'Windmill Way'] },
  ];
  const SLIP = 250;
  const cuts: { i: number; j: number; side: 'a' | 'b' }[] = [];
  junctions.forEach((jn, j) => {
    const s = hwCum[hwAt(jn.at)];
    cuts.push({ i: hwIdx(s - SLIP), j, side: 'a' }, { i: hwIdx(s + SLIP), j, side: 'b' });
  });
  const hwEnds = [node(hwLine[0].x, hwLine[0].y), node(hwLine[hwLine.length - 1].x, hwLine[hwLine.length - 1].y)];
  const cutNodes = cuts.map((c) => node(hwLine[c.i].x, hwLine[c.i].y));
  const stops = [{ i: 0, n: hwEnds[0] }, ...cuts.map((c, k) => ({ i: c.i, n: cutNodes[k] })), { i: hwLine.length - 1, n: hwEnds[1] }];
  for (let k = 1; k < stops.length; k++) link(stops[k - 1].n, stops[k].n, HIGHWAY, 'highway', hwLine.slice(stops[k - 1].i, stops[k].i + 1));
  // the slip roads: from the town end, splitting left and right to join the highway at a shallow angle, each way
  cuts.forEach((c, k) => {
    const jn = junctions[c.j], T = nodes[jn.town], H0 = hwLine[c.i];
    const t = norm(hwLine[Math.min(hwLine.length - 1, c.i + 1)].x - hwLine[Math.max(0, c.i - 1)].x, hwLine[Math.min(hwLine.length - 1, c.i + 1)].y - hwLine[Math.max(0, c.i - 1)].y);
    let n = { x: -t.y, y: t.x };
    if (n.x * (T.x - H0.x) + n.y * (T.y - H0.y) < 0) n = { x: -n.x, y: -n.y };
    const along = c.side === 'a' ? 1 : -1;
    const L = dist(T, H0);
    const up = norm(H0.x - T.x, H0.y - T.y);
    const c1 = { x: T.x + up.x * L * 0.3 - t.x * along * L * 0.12, y: T.y + up.y * L * 0.3 - t.y * along * L * 0.12 };
    const c2 = { x: H0.x + t.x * along * 200 + n.x * 60, y: H0.y + t.y * along * 200 + n.y * 60 };
    road(jn.town, cutNodes[k], HIGHWAY, { kind: 'ramp', c1, c2 });
  });
  // the highway carrying on past both edges of the map (drawn, not driven)
  const tails = [[hwLine[1], hwLine[0]], [hwLine[hwLine.length - 2], hwLine[hwLine.length - 1]]].map(([a, b]) => {
    const d = norm(b.x - a.x, b.y - a.y);
    return resample([b, { x: b.x + d.x * 1600, y: b.y + d.y * 1600 }], 40);
  });

  // ----- the coast: the sea along the south-west, a sandy bay by the harbour, farmland to the east -----
  const coast = spline([[-700, 1430], [-200, 1470], [160, 1560], [360, 1740], [560, 1905], [820, 1990], [1060, 2010], [1250, 1975], [1500, 1960],
    [1760, 1985], [2010, 1990], [2200, 2060], [2330, 2200], [2420, 2400], [2470, 2800]].map(([x, y], i) => (i < 2 || i > 12 ? { x, y } : J(x, y, 16))), 30);
  const sea: Pt[] = [...coast, { x: -900, y: 3200 }, { x: -900, y: 1430 }];

  // the median barrier, with gaps where the slip roads join
  const barriers: Barrier[] = [];
  const circles: Circle[] = [];
  for (const e of edges) {
    if (e.kind !== 'highway') continue;
    const GAP = 170, pts: Pt[] = [];
    for (let s = GAP; s <= e.len - GAP; s += 24) { const p = pointAt(e.pts, s); pts.push(P(p.x, p.y)); }
    const end = pointAt(e.pts, e.len - GAP);
    pts.push(P(end.x, end.y));
    if (pts.length < 2) continue;
    barriers.push({ pts, r: 3 });
    circles.push({ ...pts[0], r: 3 }, { ...pts[pts.length - 1], r: 3 });
  }
  for (const R of roundabouts) circles.push({ x: R.x, y: R.y, r: R.island });
  // turning heads at the end of each close
  const bulbs: Circle[] = nodes.filter((n) => n.adj.length === 1 && edges[n.adj[0].edge].kind === 'street').map((n) => ({ x: n.x, y: n.y, r: BULB_R }));

  // ----- rounded kerb corners at every junction -----
  const fillets: Fillet[] = [], walkFillets: Fillet[] = [];
  for (const n of nodes) {
    const arms = n.adj.map(({ edge }) => {
      const e = edges[edge];
      const pts = e.a === n.id ? e.pts : [...e.pts].reverse();
      const p = pointAt(pts, Math.min(20, e.len / 2));
      const d = norm(p.x - n.x, p.y - n.y);
      return { d, t: Math.atan2(d.y, d.x), hw: e.hw, len: e.len, kind: e.kind };
    }).sort((p, q) => p.t - q.t);
    for (let k = 0; k < arms.length; k++) {
      const i = arms[k], j = arms[(k + 1) % arms.length];
      let gap = j.t - i.t;
      if (gap <= 0) gap += Math.PI * 2;
      if (gap < 0.85 || gap > 2.6 || i.kind === 'highway' || j.kind === 'highway') continue;
      if (FILLET_R / Math.tan(gap / 2) > Math.min(i.len, j.len) * 0.4) continue;
      for (const [extra, r, into] of [[0, FILLET_R, fillets], [WALK, FILLET_R - WALK, walkFillets]] as [number, number, Fillet[]][]) {
        // the two kerb lines facing into the corner between arm i and arm j
        const ni = { x: -i.d.y, y: i.d.x }, nj = { x: j.d.y, y: -j.d.x };
        const pi = { x: n.x + ni.x * (i.hw + extra), y: n.y + ni.y * (i.hw + extra) };
        const pj = { x: n.x + nj.x * (j.hw + extra), y: n.y + nj.y * (j.hw + extra) };
        const den = i.d.x * j.d.y - i.d.y * j.d.x;
        if (Math.abs(den) < 1e-6) continue;
        const tt = ((pj.x - pi.x) * j.d.y - (pj.y - pi.y) * j.d.x) / den;
        const K = { x: pi.x + i.d.x * tt, y: pi.y + i.d.y * tt };
        const reach = r / Math.tan(gap / 2);
        const b = norm(i.d.x + j.d.x, i.d.y + j.d.y);
        into.push({
          k: P(K.x, K.y), t1: P(K.x + i.d.x * reach, K.y + i.d.y * reach), t2: P(K.x + j.d.x * reach, K.y + j.d.y * reach),
          o: P(K.x + b.x * (r / Math.sin(gap / 2)), K.y + b.y * (r / Math.sin(gap / 2))), r,
        });
      }
    }
  }

  // the park: open grass along Duckpond Drive, with the duck pond and trees
  const park: Circle[] = [{ x: 1060, y: 1290, r: 140 }, { x: 1150, y: 1345, r: 115 }, { x: 1010, y: 1360, r: 100 }];
  const pond = { x: 1080, y: 1325, rx: 80, ry: 50 };

  const town: Town = {
    seed, w: W, h: H, road: ROAD, lane: LANE, walk: WALK, nodes, edges, roundabouts, fillets, walkFillets, barriers, bulbs,
    streets: [...new Set(edges.filter((e) => e.kind === 'street').map((e) => e.name))],
    houses: [], shops: [], park, pond, trees: [], deco: [],
    school: { cx: 0, cy: 0, facing: 0, hw: 0, hd: 0, x: 0, y: 0, w: 0, h: 0 },
    field: { x: 1400, y: 398, rx: 160, ry: 64 },
    orchard: { x: 2190, y: 480, w: 280, h: 140 },
    pizzeria: { cx: 0, cy: 0, facing: 0, hw: 0, hd: 0, x: 0, y: 0, w: 0, h: 0, door: { x: 0, y: 0 } },
    carPark: { cx: 0, cy: 0, facing: 0, hw: 0, hd: 0 },
    prison: { cx: 0, cy: 0, facing: 0, hw: 0, hd: 0, x: 0, y: 0, w: 0, h: 0, door: { x: 0, y: 0 }, curb: { x: 0, y: 0 }, edge: -1, street: '' },
    police: { cx: 0, cy: 0, facing: 0, hw: 0, hd: 0, x: 0, y: 0, w: 0, h: 0, door: { x: 0, y: 0 }, curb: { x: 0, y: 0 }, edge: -1, street: '' },
    signs: [], exits: [], tails, coast, sea, start: { x: 0, y: 0, a: 0 }, solids: [], circles,
  };
  GEO.delete(town);

  // ----- placing buildings along the streets -----
  const solids: Footprint[] = [];
  /** Places nothing may be built: the park, the pond, the school field, the orchard, the beach and the sea. */
  const keepOut = (p: Pt) =>
    park.some((c) => dist(c, p) < c.r + 26) ||
    Math.hypot((p.x - town.field.x) / (town.field.rx + 30), (p.y - town.field.y) / (town.field.ry + 30)) < 1 ||
    (p.x > town.orchard.x - 10 && p.x < town.orchard.x + town.orchard.w + 10 && p.y > town.orchard.y - 10 && p.y < town.orchard.y + town.orchard.h + 10) ||
    inSea(p, town) || projectOn(coast, p).d < SHORE;
  /** Clear of every road and its pavement (the highway's verge is wider), and of the no-build places. */
  const clearOfRoads = (pts: Pt[]) => pts.every((p) => {
    const h = roadSD(town, p.x, p.y);
    const e = h.edge >= 0 ? edges[h.edge] : null;
    return h.d > WALK + 2 + (e && (e.kind === 'highway' || e.kind === 'ramp') ? 26 : 0) && !keepOut(p);
  });
  /** A spot on a street's side: a footprint `hw` × `hd` behind the pavement and front yard, facing the road. */
  const front = (e: RoadEdge, s: number, side: 1 | -1, hw: number, hd: number, yard = YARD) => {
    const p = pointAt(e.pts, s);
    const n = { x: -p.dy * side, y: p.dx * side };
    const f0 = e.hw + WALK + yard;
    const foot: Footprint = { cx: r1(p.x + n.x * (f0 + hd)), cy: r1(p.y + n.y * (f0 + hd)), facing: Math.round(Math.atan2(-n.y, -n.x) * 1e4) / 1e4, hw, hd };
    return { foot, door: P(p.x + n.x * f0, p.y + n.y * f0), curb: P(p.x + n.x * LANE, p.y + n.y * LANE), at: p };
  };
  const fits = (f: Footprint, gap = 18) => clearOfRoads(outline(f, 4)) && !solids.some((o) => footsOverlap(o, f, gap));
  /** How far from each end of an edge a stop has to be to keep out of the junction. */
  const endClear = (e: RoadEdge) => 54 + Math.max(...[e.a, e.b].flatMap((n) => nodes[n].adj.map((x) => edges[x.edge].hw)));
  /** Where each street's pieces start, along the whole street (for house numbers and "how far along"). */
  const along: Record<string, number> = {};
  const streetStart: Record<number, number> = {};
  for (const e of edges) if (e.kind === 'street') { streetStart[e.id] = along[e.name] ?? 0; along[e.name] = (along[e.name] ?? 0) + e.len; }
  /** The side of edge e that p is on. */
  const sideOf = (e: RoadEdge, p: Pt): 1 | -1 => { const q = pointAt(e.pts, projectOn(e.pts, p).s); return (p.x - q.x) * -q.dy + (p.y - q.y) * q.dx >= 0 ? 1 : -1; };
  /**
   * The best free spot on a street for a building `hw` × `hd`: nearest to `t` of the way along it, on `side` if
   * given (or the side towards `toward`). `ok` can turn a spot down.
   */
  const spotOn = (name: string, hw: number, hd: number, yard: number, o: { t: number; side?: 1 | -1; toward?: Pt; gap?: number; ok?: (e: RoadEdge, s: number, side: 1 | -1) => boolean }) => {
    const want = o.t * (along[name] ?? 0);
    const tries: { e: RoadEdge; s: number; side: 1 | -1; d: number }[] = [];
    for (const e of edges) {
      if (e.kind !== 'street' || e.name !== name) continue;
      const need = endClear(e) - 12;
      for (let s = need + hw; s <= e.len - need - hw; s += 6) {
        for (const side of [1, -1] as const) {
          const sd = o.side ?? (o.toward ? sideOf(e, o.toward) : side);
          if (sd !== side) continue;
          tries.push({ e, s, side, d: Math.abs(streetStart[e.id] + s - want) });
        }
      }
    }
    tries.sort((p, q) => p.d - q.d);
    for (const c of tries) {
      const sp = front(c.e, c.s, c.side, hw, hd, yard);
      if (!fits(sp.foot, o.gap ?? 12) || (o.ok && !o.ok(c.e, c.s, c.side))) continue;
      return { ...sp, e: c.e, s: c.s, side: c.side };
    }
    return null;
  };

  const noRoom = (what: string): never => {
    throw new Error(`No room for ${what}`);
  };
  // ----- the pizzeria on Margherita Way, its car park beside it -----
  const pz = spotOn('Margherita Way', 78, 62, 22, { t: 0.4, ok: (e, s, side) => [-150, 150, -180, 180].some((d) => s + d > 60 && s + d < e.len - 60 && fits(front(e, s + d, side, 56, 54, 22).foot, 10)) }) ?? noRoom('the pizzeria');
  const pizzeria = { ...aabb(pz.foot), ...pz.foot, door: pz.door };
  solids.push(pz.foot);
  let cp = front(pz.e, pz.s + 180, pz.side, 56, 54, 22);
  found: for (let off = 128; off <= 260; off += 4) {
    for (const q of [pz.s + off, pz.s - off]) {
      if (q < 60 || q > pz.e.len - 60) continue;
      const c = front(pz.e, q, pz.side, 56, 54, 22);
      if (!footsOverlap(c.foot, pz.foot, 10) && fits(c.foot, 10)) { cp = c; break found; }
    }
  }
  const carPark: Footprint = cp.foot;
  solids.push({ ...carPark, hw: carPark.hw - 8, hd: carPark.hd - 8 });
  // start on the kerb outside, driving along the road with the pizzeria on the right
  const start = { x: pz.curb.x, y: pz.curb.y, a: Math.round(wrapA(pz.foot.facing + Math.PI / 2) * 1e4) / 1e4 };

  // ----- the school on School Lane, its field behind -----
  const sc = spotOn('School Lane', 112, 54, 24, { t: 0.5, toward: town.field, gap: 18 }) ?? noRoom('the school');
  const school = { ...aabb(sc.foot), ...sc.foot };
  solids.push(sc.foot);

  // ----- shops and the town's buildings, each on the street named after it -----
  const shops: Shop[] = [];
  // the bay has to sit straight along the kerb, with the street running straight up to it so passing traffic
  // keeps clear of a parked car: as straight as can be found (a little less so only if nowhere is)
  const bayOk = (tight: number, near: number) => (e: RoadEdge, s: number, side: 1 | -1) => {
    const p = pointAt(e.pts, s), a = Math.atan2(p.dy, p.dx);
    const bo = e.hw + BAY_OUT;
    const bay: Bay = { x: p.x - p.dy * side * bo, y: p.y + p.dx * side * bo, a, hl: BAY_HL, hw: BAY_HW };
    const off = (u: number) => projectOn(e.pts, { x: bay.x + Math.cos(a) * u, y: bay.y + Math.sin(a) * u }).d - bo;
    for (const u of [-BAY_HL, -BAY_HL / 2, 0, BAY_HL / 2, BAY_HL]) {
      const q = { x: bay.x + Math.cos(a) * u, y: bay.y + Math.sin(a) * u };
      if (Math.abs(off(u)) > tight) return false;
      // and nothing else is in it
      if (solids.some((f) => inFoot(q, f, BAY_HW + 6))) return false;
      if (shops.some((o) => dist(o.bay, q) < BAY_HL + BAY_HW + 8)) return false;
    }
    for (const u of [-130, -90, 90, 130]) if (s + u > 0 && s + u < e.len && Math.abs(off(u)) > near) return false;
    return true;
  };
  /** Put a shop (and its parking bay) on a street, as near `t` of the way along it as there's room. */
  const placeShop = (kind: ShopKind, street: string, hw: number, hd: number, t: number, toward?: Pt, gap = 14, levels: number[][] = [[2.5, 6], [3.5, 12], [5, 40]], also?: (e: RoadEdge, s: number) => boolean): boolean => {
    let sp: ReturnType<typeof spotOn> = null;
    for (const [tight, near] of levels) {
      const bay = bayOk(tight, near);
      sp = spotOn(street, hw, hd, 18, { t, toward, gap, ok: also ? (e, s2, side) => also(e, s2) && bay(e, s2, side) : bay });
      if (sp) break;
    }
    if (!sp) return false;
    solids.push(sp.foot);
    // its parking bay: in the pavement right in front of the door, along the road
    const bo = sp.e.hw + BAY_OUT, n = { x: -Math.cos(sp.foot.facing), y: -Math.sin(sp.foot.facing) };
    const bay: Bay = { x: r1(sp.at.x + n.x * bo), y: r1(sp.at.y + n.y * bo), a: Math.round(wrapA(sp.foot.facing + Math.PI / 2) * 1e4) / 1e4, hl: BAY_HL, hw: BAY_HW };
    shops.push({ name: SHOP_NAMES[kind] ?? kind, kind, color: AWNING[kind], ...aabb(sp.foot), ...sp.foot, door: sp.door, curb: sp.curb, edge: sp.e.id, street: sp.e.name, bay });
    // the drivable area now has this bay in it
    town.shops = shops;
    GEO.delete(town);
    return true;
  };
  for (const kind of SHOP_ORDER) {
    const big = BIG.has(kind);
    const hw = big ? 58 : 46, hd = big ? 54 : 46;
    const at = SHOP_AT[kind];
    const toward = at.toward === 'sea' ? { x: 1600, y: 2600 } : undefined;
    if (!placeShop(kind, at.street, hw, hd, at.t, toward)) noRoom(`the ${kind} on ${at.street}`);
  }

  // ----- houses along the streets -----
  const houses: House[] = [];
  const deco: Tree[] = [];
  const labels = new Set<string>();
  /** Houses along the streets: the old town's first (then the prison), then Lantern Hill's, so the old ones never move. */
  const addHouses = (newOnes: boolean) => { for (const e of edges) {
    if (e.kind !== 'street' || (e.id >= newTown) !== newOnes) continue;
    const need = endClear(e) - 16;
    for (const side of [1, -1] as const) {
      for (let s = need + rnd() * 24; s < e.len - need; ) {
        const hw = 40 + Math.round(rnd() * 12), hd = 36 + Math.round(rnd() * 8);
        const at = s + hw;
        if (at > e.len - need) break;
        const sp = front(e, at + (rnd() - 0.5) * 6, side, hw, hd);
        if (!fits(sp.foot, 12)) { s += 26; continue; }
        // the door a little off-centre, the kerb in front of it
        const k = (rnd() - 0.5) * hw * 0.5;
        const t = { x: Math.cos(sp.foot.facing + Math.PI / 2), y: Math.sin(sp.foot.facing + Math.PI / 2) };
        const door = P(sp.door.x + t.x * k, sp.door.y + t.y * k), curb = P(sp.curb.x + t.x * k, sp.curb.y + t.y * k);
        const odd = side === 1;
        let num = 2 * (1 + Math.round((streetStart[e.id] + at) / 60)) + (odd ? 1 : 0);
        while (labels.has(`${num} ${e.name}`)) num += 2;
        labels.add(`${num} ${e.name}`);
        const [color, trim] = pick(ROOFS);
        solids.push(sp.foot);
        houses.push({
          id: `${num}-${slug(e.name)}`, label: `${num} ${e.name}`, num, street: e.name, ...aabb(sp.foot), ...sp.foot, door, curb,
          color, trim, wall: pick(WALLS), lot: aabb(sp.foot, 26), edge: e.id,
        });
        s = at + hw + 12 + rnd() * 28;
      }
    }
  } };
  addHouses(false);

  // ----- the prison: out on Cliff Road at the edge of town, set back behind a fence (placed after the houses, so
  // it never moves anyone's house) -----
  let jail: Town['prison'] | null = null;
  find: for (const name of ['Cliff Road', 'Piston Road', 'Bramble Close', 'Lighthouse Close', 'Barn Owl Close']) {
    for (const e of edges) {
      if (e.kind !== 'street' || e.name !== name) continue;
      for (let st = 40; st < e.len - 40; st += 10) for (const side of [1, -1] as const) for (const yard of [40, 60]) {
        const sp = front(e, st, side, PRISON_HW, PRISON_HD, yard);
        if (!fits(sp.foot, 24)) continue;
        jail = { ...aabb(sp.foot), ...sp.foot, door: sp.door, curb: sp.curb, edge: e.id, street: e.name };
        break find;
      }
    }
  }
  if (!jail) noRoom('the prison');
  solids.push(jail!);
  addHouses(true);

  // ----- Snug Harbour Homes, the home store: beds, sofas and the rest, and houses for sale. Put in after the
  // houses (and the prison) in the first street with room for it, so it never moves anyone's house -----
  const anyStreet = [...HOMES_STREETS, ...new Set(edges.filter((e) => e.kind === 'street').map((e) => e.name))];
  const tryHomes = (hw: number, gap: number, levels?: number[][]) => anyStreet.some((st) => placeShop('Homes', st, hw, hw, 0.5, undefined, gap, levels));
  if (!tryHomes(46, 14) && !tryHomes(40, 10) && !tryHomes(38, 8, [[5, 40], [8, 80]])) noRoom('the home store');

  // ----- a parking bay outside the school, so you can go in (put in after the houses, so nobody's house moves) -----
  {
    const bo = sc.e.hw + BAY_OUT, n = { x: -Math.cos(sc.foot.facing), y: -Math.sin(sc.foot.facing) };
    // the school door sits a touch further back than a shop's, on a bend: nudge the bay a little towards it
    const back = 2;
    const bay: Bay = { x: r1(sc.at.x + n.x * (bo + back)), y: r1(sc.at.y + n.y * (bo + back)), a: Math.round(wrapA(sc.foot.facing + Math.PI / 2) * 1e4) / 1e4, hl: BAY_HL, hw: BAY_HW };
    shops.push({ name: SHOP_NAMES.School, kind: 'School', color: AWNING.School, ...school, door: sc.door, curb: sc.curb, edge: sc.e.id, street: sc.e.name, bay });
    town.shops = shops;
    GEO.delete(town);
  }

  // ----- the beach (its gate and the lifeguards' hut, on the seafront), the taxi office and the pet shop: last of
  // all, so they never move a house -----
  const LATE: [LateKind, string[], Pt | undefined][] = [
    ['Beach', ['Seaside Walk', 'Sugar Loaf Row'], { x: 1600, y: 2600 }],
    ['Taxi', ['High Street', 'Hope Street', 'Station Road'], undefined],
    ['Pets', ['Willow Lane', 'Curly Lane', 'Duckpond Drive'], undefined],
  ];
  // (and clear of the boost pads, so those stay where they were)
  const padsNow = buildPads({ ...town, houses, shops, start } as Town);
  for (const [kind, streets, toward] of LATE) {
    const all = [...streets, ...anyStreet];
    const clear = (e: RoadEdge, at: number) => { const q = pointAt(e.pts, at); return padsNow.every((p) => Math.hypot(p.cx - q.x, p.cy - q.y) >= PAD_CLEAR + 40); };
    // the beach's gate is on the seafront, by the sand
    const bySea = (e: RoadEdge, at: number) => kind !== 'Beach' || projectOn(coast, pointAt(e.pts, at)).d < 230;
    const ok = (hw: number, gap: number, levels?: number[][], strict = true) => all.some((st) => placeShop(kind, st, hw, hw, 0.5, toward, gap, levels, (e, at) => bySea(e, at) && (!strict || clear(e, at))));
    const wide = [[5, 40], [8, 80], [12, 160]];
    if (!ok(42, 12) && !ok(38, 8, wide) && !ok(32, 6, wide) && !ok(38, 8, wide, false)) noRoom(`the ${kind}`);
  }

  // ----- the police station: the free spot nearest the middle of town, last of all (and with no dice), so nothing
  // else moves -----
  let cops: Town['police'] | null = null;
  {
    const mid = { x: W / 2, y: H / 2 };
    find: for (const [hw, hd, yard, gap] of [[POLICE_HW, POLICE_HD, POLICE_YARD, 10], [36, 28, 28, 8], [32, 26, 22, 6]]) {
      {
        let best: { sp: ReturnType<typeof front>; e: RoadEdge; d: number } | null = null;
        for (const e of edges) {
          if (e.kind !== 'street') continue;
          const need = endClear(e) - 12 + hw;
          for (let st = need; st <= e.len - need; st += 6) for (const side of [1, -1] as const) {
            const sp = front(e, st, side, hw, hd, yard);
            if (!fits(sp.foot, gap) || padsNow.some((p) => Math.hypot(p.cx - sp.at.x, p.cy - sp.at.y) < PAD_CLEAR + 40)) continue;
            const d = Math.hypot(sp.foot.cx - mid.x, sp.foot.cy - mid.y);
            if (!best || d < best.d) best = { sp, e, d };
          }
        }
        if (best) { cops = { ...aabb(best.sp.foot), ...best.sp.foot, door: best.sp.door, curb: best.sp.curb, edge: best.e.id, street: best.e.name }; break find; }
      }
    }
  }
  if (!cops) noRoom('the police station');
  solids.push(cops!);

  // ----- trees: back gardens, the orchard, empty corners, the countryside; bushes by the doors -----
  const treeOk = (p: Pt, r: number, gap = 10) =>
    roadSD(town, p.x, p.y).d > r + (WALK + 4) && !solids.some((f) => inFoot(p, f, r + gap)) && !inFoot(p, carPark, r + 6) &&
    !deco.some((t) => dist(t, p) < t.r + r + 4) && Math.hypot((p.x - town.field.x) / (town.field.rx + r + 8), (p.y - town.field.y) / (town.field.ry + r + 8)) >= 1 &&
    !inSea(p, town) && projectOn(coast, p).d > r + SHORE;
  for (const h of houses) {
    const ux = Math.cos(h.facing), uy = Math.sin(h.facing), vx = -uy, vy = ux;
    const side = rnd() < 0.5 ? -1 : 1, r = 15 + Math.round(rnd() * 7);
    for (const [a, b] of [[-(h.hd + 34), side * h.hw * 0.4], [-(h.hd + 30), -side * h.hw * 0.5], [0, side * (h.hw + 30)]]) {
      const p = P(h.cx + ux * a + vx * b, h.cy + uy * a + vy * b);
      if (treeOk(p, r)) { deco.push({ ...p, r, k: 'round' }); break; }
    }
    // a bush beside the front door
    const bx = P(h.door.x + ux * 14 + vx * (h.hw * 0.55), h.door.y + uy * 14 + vy * (h.hw * 0.55));
    if (treeOk(bx, 8, 2)) deco.push({ ...bx, r: 8, k: 'bush' });
  }
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) {
    const p = P(town.orchard.x + 30 + c * 54 + (r % 2) * 14, town.orchard.y + 28 + r * 48);
    if (treeOk(p, 16, 2)) deco.push({ ...p, r: 16, k: 'fruit' });
  }
  for (let tries = 0, n = 0; n < 130 && tries < 4000; tries++) {
    const p = P(260 + rnd() * (W - 520), 240 + rnd() * (H - 480));
    const r = 14 + Math.round(rnd() * 8);
    if (park.some((c) => dist(c, p) < c.r + r)) continue;
    if (treeOk(p, r, 14)) { deco.push({ ...p, r, k: rnd() < 0.2 ? 'pine' : 'round' }); n++; }
  }
  // woods and hedgerows out in the country, thicker the further from town
  for (let tries = 0, n = 0; n < 170 && tries < 6000; tries++) {
    const p = P(-300 + rnd() * (W + 600), -300 + rnd() * (H + 600));
    const out = Math.max(-p.x, p.x - W, -p.y, p.y - H, p.x > W - 120 ? 1 : -1, p.y < 380 ? 1 : -1);
    if (out < 0) continue;
    const r = 18 + Math.round(rnd() * 12);
    if (treeOk(p, r, 14)) { deco.push({ ...p, r, k: rnd() < 0.45 ? 'pine' : 'round' }); n++; }
  }

  // ----- the park's trees, and the pond, solid -----
  circles.push({ x: pond.x - 38, y: pond.y, r: 44 }, { x: pond.x, y: pond.y, r: 50 }, { x: pond.x + 38, y: pond.y, r: 44 });
  const trees: Circle[] = [];
  for (let tries = 0; trees.length < 9 && tries < 600; tries++) {
    const c = park[Math.floor(rnd() * park.length) % park.length];
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * (c.r - 40);
    const t = { x: Math.round(c.x + Math.cos(a) * d), y: Math.round(c.y + Math.sin(a) * d), r: 14 + Math.round(rnd() * 5) };
    if (Math.hypot((t.x - pond.x) / (pond.rx + 50), (t.y - pond.y) / (pond.ry + 50)) < 1) continue;
    if (trees.some((o) => dist(o, t) < 80)) continue;
    // keep the trees in the grass, away from the streets round the park
    if (edges.some((e) => e.kind === 'street' && projectOn(e.pts, t).d < e.hw + 60)) continue;
    trees.push(t);
  }
  circles.push(...trees);

  // "Welcome to Slice Street" beside the slip roads into town from the west and the east
  const signs = [j1, j3].map((n) => {
    const e = edges.find((x) => x.kind === 'ramp' && (x.a === n || x.b === n))!;
    const p = pointAt(e.pts, e.len * 0.42);
    const nx = -p.dy, ny = p.dx;
    const off = e.hw + 34;
    return { x: r1(p.x + nx * off), y: r1(p.y + ny * off), a: Math.round(Math.atan2(-p.dy, -p.dx) * 1e3) / 1e3 };
  });
  // the junction signs: on the verge before each junction, one for each way, facing the traffic coming up to them
  const exits: ExitSign[] = [];
  junctions.forEach((jn) => {
    const s0 = hwCum[hwAt(jn.at)];
    for (const way of [1, -1] as const) {
      for (const back of [SLIP + 240, SLIP + 320, SLIP + 160]) {
        const s = s0 - way * back;
        if (s < 60 || s > hwCum[hwCum.length - 1] - 60) continue;
        const p = pointAt(hwLine, s);
        // on the right of the traffic going this way
        const off = (HWY_HW + 30) * way;
        const q = P(p.x - p.dy * off, p.y + p.dx * off);
        if (roadSD(town, q.x, q.y).d < 16 || solids.some((f) => inFoot(q, f, 20))) continue;
        exits.push({ x: q.x, y: q.y, a: Math.round(Math.atan2(-p.dy * way, -p.dx * way) * 1e3) / 1e3, no: jn.no, to: jn.to });
        break;
      }
    }
  });

  Object.assign(town, { houses, shops, trees, deco, school, pizzeria, carPark, prison: jail, police: cops, start, solids: solids.filter((f) => f.cx !== carPark.cx || f.cy !== carPark.cy), signs, exits });
  GEO.delete(town);
  return town;
}

/** The town. Always the same, so players learn their way round. */
const PAD_LEN = 44;
/** Keep pads this far from any stopping spot and from the junctions. */
const PAD_CLEAR = 115;
export const TOWN: Town = buildTown();
export const HOUSES: House[] = TOWN.houses;
export const HOUSE_BY: Record<string, House> = Object.fromEntries(HOUSES.map((h) => [h.id, h]));

// ---------------------------------------------------------------------------------------------------------------
// Routes and par time

/** The road edge a point is on (nearest centre line, within the road's width), or -1 off the road. */
export function edgeAt(p: Pt, town: Town = TOWN): number {
  const g = geoOf(town);
  const ci = cellOf(g, p.x, p.y);
  if (ci < 0) return -1;
  let best = -1, bd = Infinity;
  for (const i of g.grid[ci]) {
    if (i < 0) continue;
    const s = g.segs[i];
    const c = closest(s, p.x, p.y);
    const d = Math.hypot(c.x - p.x, c.y - p.y) - s.r;
    if (d < bd) { bd = d; best = s.e; }
  }
  return bd <= 1 ? best : -1;
}

/** How much faster than town streets a careful driver goes on each kind of road. */
const PACE: Record<RoadKind, number> = { street: 1, ring: 0.8, ramp: 1.1, highway: 1.45 };

/** Shortest times (in street-units) along the roads from point p (on edge `edge`, at arc length s) to every junction. */
function dijkstra(edge: number, s: number, town: Town, timed: boolean): number[] {
  const cost = (e: RoadEdge, l: number) => (timed ? l / PACE[e.kind] : l);
  const d = town.nodes.map(() => Infinity);
  const e = town.edges[edge];
  d[e.a] = cost(e, s);
  d[e.b] = cost(e, e.len - s);
  const done = new Uint8Array(d.length);
  for (;;) {
    let u = -1;
    for (let k = 0; k < d.length; k++) if (!done[k] && d[k] < Infinity && (u < 0 || d[k] < d[u])) u = k;
    if (u < 0) break;
    done[u] = 1;
    for (const { to, edge: ed } of town.nodes[u].adj) {
      const nd = d[u] + cost(town.edges[ed], town.edges[ed].len);
      if (nd < d[to]) d[to] = nd;
    }
  }
  return d;
}

function route(house: House, town: Town, from: Pt, timed: boolean): number {
  const se = edgeAt(from, town);
  if (se < 0 || house.edge < 0) return Infinity;
  const e0 = town.edges[se], e1 = town.edges[house.edge];
  const s0 = projectOn(e0.pts, from).s, s1 = projectOn(e1.pts, house.curb).s;
  const k = (e: RoadEdge) => (timed ? PACE[e.kind] : 1);
  if (se === house.edge) return Math.abs(s1 - s0) / k(e0);
  const d = dijkstra(se, s0, town, timed);
  return Math.min(d[e1.a] + s1 / k(e1), d[e1.b] + (e1.len - s1) / k(e1));
}

/** Road distance from `from` (the pizzeria unless given) to a house's kerb (world units). */
export function routeDistance(house: House, town: Town = TOWN, from: Pt = town.start): number {
  return route(house, town, from, false);
}

/* ----- places you drive to that aren't houses: the market, and back to the pizzeria ----- */

/** The kerb in front of the town's Market shop, as a stop you drive to like a house. */
export function marketStop(town: Town = TOWN): House {
  return { ...shopStop(town.shops.find((x) => x.kind === 'Market') ?? town.shops[0], town), id: 'market' };
}

/**
 * Any shop in town, as a stop you can park at: you stop in its bay (so its `curb`, where you aim for, is the bay's
 * middle), then choose to go in. Its id is `shop:<kind>`.
 */
export function shopStop(shop: Shop, _town: Town = TOWN): House {
  const f: Footprint = { cx: shop.cx, cy: shop.cy, facing: shop.facing, hw: shop.hw, hd: shop.hd };
  return {
    id: 'shop:' + shop.kind, label: `${shop.name}, ${shop.street}`, num: 0, street: shop.street, x: shop.x, y: shop.y, w: shop.w, h: shop.h, ...f,
    door: shop.door, curb: { x: shop.bay.x, y: shop.bay.y }, color: shop.color, trim: shop.color, wall: '#FFF4DE', lot: aabb(f, 24), edge: shop.edge,
    bay: shop.bay,
  };
}

/** The pizzeria's own kerb (where every delivery starts), as a stop to drive back to. */
export function pizzeriaStop(town: Town = TOWN): House {
  const p = town.pizzeria;
  const curb = { x: town.start.x, y: town.start.y };
  const edge = edgeAt(curb, town);
  const street = edge >= 0 ? town.edges[edge].name : 'Slice Street';
  return {
    id: 'pizzeria', label: `Pizzeria Pool, ${street}`, num: 0, street, x: p.x, y: p.y, w: p.w, h: p.h, cx: p.cx, cy: p.cy, facing: p.facing, hw: p.hw, hd: p.hd,
    door: p.door, curb, color: '#FF5A4E', trim: '#D83A2E', wall: '#FFF1D6', lot: aabb(p, 24), edge,
  };
}

/**
 * The part of the pizzeria's car park you can drive on (the front, in front of the parked cars along the back) and
 * the driveway across the pavement into it from the road. Null before the town is built.
 */
export function carParkLot(town: Town = TOWN): { lot: Footprint; drive: Footprint } | null {
  const c = town.carPark;
  if (!(c.hw > 0)) return null;
  const ux = Math.cos(c.facing), uy = Math.sin(c.facing);
  // the back 46 is the parked cars; the front of the car park faces the road
  const lot: Footprint = { cx: c.cx + ux * 23, cy: c.cy + uy * 23, facing: c.facing, hw: c.hw - 2, hd: c.hd - 23 };
  const drive: Footprint = { cx: c.cx + ux * (c.hd + 23), cy: c.cy + uy * (c.hd + 23), facing: c.facing, hw: 26, hd: 27 };
  return { lot, drive };
}

/** Pizzeria Pool as a place to park: anywhere in its car park, any way round. Then you go in and open up. */
export function pizzeriaPark(town: Town = TOWN): House {
  const st = pizzeriaStop(town), cl = carParkLot(town);
  if (!cl) return st;
  const f = cl.lot;
  return { ...st, bay: { x: f.cx, y: f.cy, a: wrapA(f.facing + Math.PI / 2), hl: f.hw, hw: f.hd, free: true } };
}

/**
 * Pulling away from a stop: on its kerb (or in its parking bay), pointing along the road with the stop on your right
 * (everyone drives on the right).
 */
export function leaveFrom(stop: House): { x: number; y: number; a: number } {
  if (stop.bay) return { x: stop.bay.x, y: stop.bay.y, a: stop.bay.a };
  return { x: stop.curb.x, y: stop.curb.y, a: wrapA(stop.facing + Math.PI / 2) };
}

export const MARKET_STOP: House = marketStop();
/** Every shop you can pull up at while driving round town (the market's id is 'market'). */
export const SHOP_STOPS: House[] = TOWN.shops.map((x) => (x.kind === 'Market' ? MARKET_STOP : shopStop(x)));
/** A stop by its id: 'market', 'pizzeria' or 'shop:<kind>'. */
export function stopById(id: string): House | undefined {
  return id === 'pizzeria' ? PIZZERIA_STOP : SHOP_STOPS.find((x) => x.id === id);
}
export const PIZZERIA_STOP: House = pizzeriaStop();
/** The prison's kerb: where you come out, and where your car's been left for you. */
export function prisonStop(town: Town = TOWN): House {
  const p = town.prison;
  return {
    id: 'prison', label: `Town Prison, ${p.street}`, num: 0, street: p.street, x: p.x, y: p.y, w: p.w, h: p.h, cx: p.cx, cy: p.cy, facing: p.facing, hw: p.hw, hd: p.hd,
    door: p.door, curb: p.curb, color: '#6B7280', trim: '#4B5563', wall: '#D1D5DB', lot: aabb(p, 24), edge: p.edge,
  };
}
export const PRISON_STOP: House = prisonStop();
/** The police station's kerb: where its police cars come out onto the road. */
export function policeStop(town: Town = TOWN): House {
  const p = town.police;
  return {
    id: 'police', label: `Police Station, ${p.street}`, num: 0, street: p.street, x: p.x, y: p.y, w: p.w, h: p.h, cx: p.cx, cy: p.cy, facing: p.facing, hw: p.hw, hd: p.hd,
    door: p.door, curb: p.curb, color: '#2F5DA8', trim: '#1E3F7A', wall: '#EEF2F8', lot: aabb(p, 24), edge: p.edge,
  };
}
export const POLICE_STOP: House = policeStop();
/** Pizzeria Pool's car park, as a stop on any drive (and where a trip back to the pizzeria ends). */
export const PIZZERIA_PARK: House = pizzeriaPark();

/** Speed (units/s) a good, careful driver averages on town streets, corners and all (faster on the highway). */
export const PAR_SPEED = 70;
/** Par time in whole seconds for a house: a careful drive there, taking the quickest way. */
export function parFor(house: House, town: Town = TOWN, from: Pt = town.start): number {
  return Math.round(route(house, town, from, true) / PAR_SPEED + 5);
}

/** Houses far enough away to make a proper drive (most of them). */
export const DRIVE_HOUSES: House[] = (() => {
  const far = HOUSES.filter((h) => routeDistance(h) >= 1100 && parFor(h) <= 100);
  return far.length >= 8 ? far : HOUSES;
})();

/** A house to deliver to, usually a proper drive away. */
export function pickHouse(rnd: Rnd): string {
  const list = DRIVE_HOUSES;
  return list[Math.floor(rnd() * list.length) % list.length].id;
}

// ---------------------------------------------------------------------------------------------------------------
// The car

export interface CarState {
  x: number;
  y: number;
  /** Heading (radians). */
  a: number;
  vx: number;
  vy: number;
  /** Current steering, -1 (left) .. 1 (right), eased towards the input. */
  steer: number;
  bumps: number;
  /** Seconds before another hit counts as a new bump. */
  cool: number;
  /** Hardest closing speed met in the last step (0: no contact). */
  hit: number;
  /** True for the step a new bump was counted in. */
  bumped: boolean;
  /** On the park grass (slower). */
  offroad: boolean;
  /** On the Coast Road or its slip roads (faster). */
  highway?: boolean;
}

export interface DriveInput { up?: boolean | number; down?: boolean | number; left?: boolean | number; right?: boolean | number }
export interface CarOpts { grip: number; topSpeed: number; npcs?: readonly Npc[]; town?: Town; /** on foot: you turn on the spot, don't slide, and grass and the highway don't change your pace */ foot?: boolean }

/** About 40 km/h: a calm town speed (1 unit = 10 cm). The sports car does about 50. */
export const TOP_SPEED = 112;
export const FAST_TOP_SPEED = 140;
/** On foot: a brisk jog (about 13 km/h; a game's town is small, a real walk would take all day). */
export const FOOT_TOP_SPEED = 36;
const FOOT_ACCEL = 150;
const FOOT_TURN = 3.2;
/** On the highway you may go this much faster. */
export const HIGHWAY_MULT = 1.55;
const ACCEL = 130;
const BRAKE = 520;
const REVERSE = 0.38;
const TURN = 2.9;
/** A hit harder than this (closing speed, units/s) counts as a bump. */
export const BUMP_MIN = 30;
const BUMP_COOL = 0.6;
export const ARRIVE_R = 58;
export const ARRIVE_SPEED = 40;

/** Grip and top speed for a car and the weather. */
export function carOpts(fast: boolean, weather: 'clear' | 'rain' | 'night' | 'dusk' = 'clear'): { grip: number; topSpeed: number } {
  return { grip: weather === 'rain' ? 0.45 : 1, topSpeed: fast ? FAST_TOP_SPEED : TOP_SPEED };
}

export function startCar(town: Town = TOWN, from: { x: number; y: number; a: number } = town.start): CarState {
  const s = from;
  return { x: s.x, y: s.y, a: s.a, vx: 0, vy: 0, steer: 0, bumps: 0, cool: 0, hit: 0, bumped: false, offroad: false, highway: false };
}

export const speedOf = (c: { vx: number; vy: number }) => Math.hypot(c.vx, c.vy);
const num = (v: boolean | number | undefined) => (typeof v === 'number' ? v : v ? 1 : 0);

/** Is p on the highway itself (not a slip road)? */
export function onHighway(p: Pt, town: Town = TOWN): boolean {
  const e = edgeAt(p, town);
  return e >= 0 && town.edges[e].kind === 'highway';
}

/**
 * Move the car by dt seconds (split into small steps), then push it out of anything solid.
 * Mutates and returns `car`. A hard hit counts a bump (car.bumps, car.bumped).
 */
export function stepCar(car: CarState, input: DriveInput, dt: number, opts: CarOpts): CarState {
  car.bumped = false;
  car.hit = 0;
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / n;
  for (let k = 0; k < n; k++) subStep(car, input, h, opts);
  return car;
}

function subStep(car: CarState, input: DriveInput, dt: number, opts: CarOpts) {
  const town = opts.town ?? TOWN;
  const grip = Math.max(0.1, opts.grip);
  const fx = Math.cos(car.a), fy = Math.sin(car.a);
  const rx = -fy, ry = fx;
  let vF = car.vx * fx + car.vy * fy;
  let vR = car.vx * rx + car.vy * ry;
  const e = edgeAt(car, town);
  car.highway = e >= 0 && (town.edges[e].kind === 'highway' || town.edges[e].kind === 'ramp');
  car.offroad = e < 0 && town.park.some((c) => Math.hypot(car.x - c.x, car.y - c.y) < c.r);
  const top = opts.foot ? opts.topSpeed : opts.topSpeed * (car.offroad ? 0.55 : car.highway ? HIGHWAY_MULT : 1);
  const up = num(input.up), down = num(input.down);
  if (opts.foot) { footStep(car, up, down, num(input.right) - num(input.left), top, dt); collideStep(car, dt, town, opts); return; }

  if (up && vF < top) vF = Math.min(top, vF + ACCEL * (vF > opts.topSpeed ? 0.75 : 1) * up * dt);
  if (down) {
    if (vF > 4) vF = Math.max(0, vF - BRAKE * down * dt);
    else vF = Math.max(-opts.topSpeed * REVERSE, vF - ACCEL * 0.7 * down * dt);
  }
  if (!up && !down) vF -= Math.sign(vF) * Math.min(Math.abs(vF), (40 + Math.abs(vF) * 0.6) * dt);
  // over the limit (rolled onto the grass, or off the highway): ease back down
  if (vF > top) vF = Math.max(top, vF - (car.offroad ? BRAKE * 0.6 : 150) * dt);
  // sideways grip: high grip kills sideways slide almost at once; rain lets the car drift
  vR *= Math.exp(-grip * 14 * dt);

  const target = Math.max(-1, Math.min(1, num(input.right) - num(input.left)));
  car.steer += (target - car.steer) * Math.min(1, dt * 9);
  const sp = Math.abs(vF);
  // steering eases off at speed, so the highway feels steady
  const yaw = car.steer * TURN * Math.min(1, sp / 70) * (1 - 0.3 * Math.min(1, sp / opts.topSpeed)) * (sp > opts.topSpeed ? opts.topSpeed / sp : 1) ** 0.6 * Math.sign(vF);
  car.a += yaw * dt;
  if (car.a > Math.PI) car.a -= 2 * Math.PI;
  if (car.a < -Math.PI) car.a += 2 * Math.PI;
  // turning drags some speed sideways, more so on a slippery road
  const nfx = Math.cos(car.a), nfy = Math.sin(car.a);
  car.vx = nfx * vF + -nfy * vR;
  car.vy = nfy * vF + nfx * vR;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  collideStep(car, dt, town, opts);
}

function collideStep(car: CarState, dt: number, town: Town, opts: CarOpts) {
  const hit = collide(car, town, opts.foot ? undefined : opts.npcs);
  car.cool = Math.max(0, car.cool - dt);
  if (opts.foot) return;   // walking into a wall isn't a bump
  if (hit > car.hit) car.hit = hit;
  if (hit > BUMP_MIN && car.cool <= 0) { car.bumps++; car.cool = BUMP_COOL; car.bumped = true; }
}

/** Walking: up walks you forwards, down backs you up slowly, left and right turn you (even standing still). */
function footStep(car: CarState, up: number, down: number, turn: number, top: number, dt: number) {
  const fx = Math.cos(car.a), fy = Math.sin(car.a);
  let vF = car.vx * fx + car.vy * fy;
  const want = up ? top * up : down ? -top * 0.45 * down : 0;
  vF += Math.sign(want - vF) * Math.min(Math.abs(want - vF), (want ? FOOT_ACCEL : FOOT_ACCEL * 1.6) * dt);
  const target = Math.max(-1, Math.min(1, turn));
  car.steer += (target - car.steer) * Math.min(1, dt * 12);
  car.a += car.steer * FOOT_TURN * dt;
  if (car.a > Math.PI) car.a -= 2 * Math.PI;
  if (car.a < -Math.PI) car.a += 2 * Math.PI;
  car.vx = Math.cos(car.a) * vF;
  car.vy = Math.sin(car.a) * vF;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
}

// ----- collisions: the car is a turned box that must stay on the road; islands, trees, the pond and barrier ends are
// circles; NPC cars are turned boxes -----

type Box = { cx: number; cy: number; ux: number; uy: number; hl: number; hw: number };

function respond(car: CarState, nx: number, ny: number): number {
  const speed = Math.hypot(car.vx, car.vy);
  const vn = car.vx * nx + car.vy * ny;
  if (vn >= 0 || speed < 1e-4) return 0;
  const vx = car.vx - nx * vn * 1.25, vy = car.vy - ny * vn * 1.25;
  const keep = 1 - 0.65 * Math.min(1, -vn / speed);
  car.vx = vx * keep;
  car.vy = vy * keep;
  return -vn;
}

function vsBox(car: CarState, b: Box): number {
  const fx = Math.cos(car.a), fy = Math.sin(car.a), lx = -fy, ly = fx;
  const dx = car.x - b.cx, dy = car.y - b.cy;
  let best = Infinity, nx = 0, ny = 0;
  for (const [ax, ay] of [[b.ux, b.uy], [-b.uy, b.ux], [fx, fy], [lx, ly]]) {
    const rc = CAR_HL * Math.abs(fx * ax + fy * ay) + CAR_HW * Math.abs(lx * ax + ly * ay);
    const rb = b.hl * Math.abs(b.ux * ax + b.uy * ay) + b.hw * Math.abs(-b.uy * ax + b.ux * ay);
    const d = dx * ax + dy * ay;
    const overlap = rc + rb - Math.abs(d);
    if (overlap <= 0) return -1;
    if (overlap < best) { best = overlap; const s = d < 0 ? -1 : 1; nx = ax * s; ny = ay * s; }
  }
  car.x += nx * (best + 0.01);
  car.y += ny * (best + 0.01);
  return respond(car, nx, ny);
}

function vsCircle(car: CarState, c: Circle): number {
  const fx = Math.cos(car.a), fy = Math.sin(car.a), lx = -fy, ly = fx;
  const dx = c.x - car.x, dy = c.y - car.y;
  const lf = dx * fx + dy * fy, ll = dx * lx + dy * ly;
  const cf = Math.max(-CAR_HL, Math.min(CAR_HL, lf)), cl = Math.max(-CAR_HW, Math.min(CAR_HW, ll));
  const px = car.x + fx * cf + lx * cl, py = car.y + fy * cf + ly * cl;
  let ox = px - c.x, oy = py - c.y;
  let d = Math.hypot(ox, oy);
  if (d >= c.r) return -1;
  if (d < 1e-4) { ox = car.x - c.x; oy = car.y - c.y; d = Math.hypot(ox, oy) || 1; }
  const nx = ox / d, ny = oy / d;
  const push = c.r - Math.min(d, c.r);
  car.x += nx * (push + 0.01);
  car.y += ny * (push + 0.01);
  return respond(car, nx, ny);
}

/** Points round the car's outline that must stay on the road (corners, and along the sides). */
const PROBES: [number, number][] = [[1, 1], [1, -1], [-1, -1], [-1, 1], [0.5, 1], [0, 1], [-0.5, 1], [0.5, -1], [0, -1], [-0.5, -1], [1, 0], [-1, 0]];

/** Keep the car's outline on the road and off the barriers; returns the hardest closing speed. */
function vsRoad(car: CarState, town: Town): number {
  let hit = 0;
  for (let iter = 0; iter < 4; iter++) {
    const fx = Math.cos(car.a), fy = Math.sin(car.a), lx = -fy, ly = fx;
    let worst = 0.01, nx = 0, ny = 0;
    for (const [f, l] of PROBES) {
      const x = car.x + fx * CAR_HL * f + lx * CAR_HW * l, y = car.y + fy * CAR_HL * f + ly * CAR_HW * l;
      const r = roadSD(town, x, y);
      if (r.d > worst) { worst = r.d; nx = r.nx; ny = r.ny; }
      const b = barrierHit(town, x, y);
      if (b.d < 0 && -b.d > worst) { worst = -b.d; nx = b.nx; ny = b.ny; }
    }
    if (worst <= 0.01) break;
    car.x += nx * (worst + 0.01);
    car.y += ny * (worst + 0.01);
    hit = Math.max(hit, respond(car, nx, ny));
  }
  return hit;
}

/** Push the car out of everything solid; returns the hardest closing speed (0: no hit). */
export function collide(car: CarState, town: Town = TOWN, npcs?: readonly Npc[]): number {
  const reach = CAR_HL + 2;
  let hit = 0;
  for (let pass = 0; pass < 2; pass++) {
    hit = Math.max(hit, vsRoad(car, town));
    for (const c of town.circles) {
      if (Math.abs(c.x - car.x) > reach + c.r || Math.abs(c.y - car.y) > reach + c.r) continue;
      hit = Math.max(hit, vsCircle(car, c));
    }
    if (npcs) for (const o of npcs) {
      if (Math.abs(o.x - car.x) > 2 * reach || Math.abs(o.y - car.y) > 2 * reach) continue;
      hit = Math.max(hit, vsBox(car, { cx: o.x, cy: o.y, ux: Math.cos(o.a), uy: Math.sin(o.a), hl: NPC_HL, hw: NPC_HW }));
    }
  }
  return Math.max(0, hit);
}

/** Corners of the car's box (for tests and drawing). */
export function carCorners(car: { x: number; y: number; a: number }): Pt[] {
  const fx = Math.cos(car.a), fy = Math.sin(car.a), lx = -fy, ly = fx;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, l]) => ({ x: car.x + fx * CAR_HL * f + lx * CAR_HW * l, y: car.y + fy * CAR_HL * f + ly * CAR_HW * l }));
}

/** Has the car stopped by the house's door? (Houses and the pizzeria: shops have a bay to park in, see `parkedIn`.) */
export function arrived(car: CarState, house: House): boolean {
  return Math.hypot(car.x - house.curb.x, car.y - house.curb.y) < ARRIVE_R && speedOf(car) < ARRIVE_SPEED;
}

/**
 * Houses you're asked about before you go in (rather than arriving as soon as you stop): your own home, the friend
 * you're driving to, and any friend's house you stop at on the way. Deliveries, shops and the pizzeria don't ask.
 */
export function asksFirst(stop: House, purpose: string): boolean {
  if (stop.bay) return false;
  if (purpose === 'house' || purpose === 'friend') return true;
  return purpose === 'stop' && (stop.id.startsWith('house:') || stop.id === MY_HOME_STOP);
}

/** The stop id of your own house, on a drive that's going somewhere else (the market, the pizzeria, a friend's). */
export const MY_HOME_STOP = 'myhome';
/** Your own house as a stop on the way: pull up by the door and you're asked whether to go in. */
export const myHomeStop = (h: House): House => ({ ...h, id: MY_HOME_STOP, label: `Your house, ${h.label}` });

/** The question at the door. */
export function doorAsk(stop: House, purpose: string, goal: House): string {
  if ((stop === goal && purpose === 'house') || stop.id === MY_HOME_STOP) return 'You’re home! Go inside?';
  return `You’re at ${stop.label.split(',')[0]}. Go inside?`;
}

// ----- parking bays -----

/** Parked means almost stopped (units/s)... */
export const PARK_SPEED = 8;
/** ...and pointing along the bay, either way, within this angle. */
export const PARK_ANGLE = (35 * Math.PI) / 180;

/** Where p is in a bay's own frame: `along` the road from its middle, and `across` (towards the shop is plus). */
export function bayLocal(p: Pt, bay: Bay): { along: number; across: number } {
  const ux = Math.cos(bay.a), uy = Math.sin(bay.a), dx = p.x - bay.x, dy = p.y - bay.y;
  return { along: dx * ux + dy * uy, across: -dx * uy + dy * ux };
}

/** Is p inside the bay's rectangle (grown by pad)? */
export function inBay(p: Pt, bay: Bay, pad = 0): boolean {
  const q = bayLocal(p, bay);
  return Math.abs(q.along) <= bay.hl + pad && Math.abs(q.across) <= bay.hw + pad;
}

/**
 * Is the car parked in the stop's bay? It's in the bay (far enough in that traffic can pass it), almost stopped,
 * and pointing along the road (either way). False for stops without a bay.
 */
export function parkedIn(car: CarState, stop: House, foot = false): boolean {
  const b = stop.bay;
  if (!b) return false;
  const q = bayLocal(car, b);
  // on foot: anywhere in the bay will do, whichever way you face
  if (foot) return Math.abs(q.along) <= b.hl && Math.abs(q.across) <= b.hw && speedOf(car) < PARK_SPEED;
  if (Math.abs(q.along) > b.hl - CAR_HL + 6 + 1e-6 || Math.abs(q.across) > b.hw - CAR_HW + 1e-6) return false;
  if (b.free) return speedOf(car) < PARK_SPEED;
  const turn = Math.abs(wrapA(car.a - b.a));
  return Math.min(turn, Math.PI - turn) <= PARK_ANGLE && speedOf(car) < PARK_SPEED;
}

/** Where you get out of a car parked in a bay: on the pavement beside the car, on the shop's side. */
export function walkFrom(car: Pt, stop: House): Pt {
  const b = stop.bay;
  if (!b) return { x: stop.curb.x, y: stop.curb.y };
  if (b.free) return { x: r1(car.x), y: r1(car.y) };
  const ux = Math.cos(b.a), uy = Math.sin(b.a), l = b.hl - b.hw;
  const along = Math.max(-l, Math.min(l, bayLocal(car, b).along)), out = b.hw + 3;
  return { x: r1(b.x + ux * along - uy * out), y: r1(b.y + uy * along + ux * out) };
}

// ---------------------------------------------------------------------------------------------------------------
// Traffic: cars pottering round the roads in the right-hand lane, round the roundabouts anticlockwise and along the
// Coast Road. They slow for bends and stop for you and for each other.

export interface NpcPt extends Pt { /** speed limit here (bends, junctions, the road) */ v: number }
export interface Npc {
  id: number;
  x: number;
  y: number;
  a: number;
  v: number;
  color: string;
  /** Which friendly little car it is (0..2). */
  model: number;
  cruise: number;
  /** Waypoints still ahead. */
  pts: NpcPt[];
  from: number;
  to: number;
  /** The edge it's on (or heading onto). */
  edge: number;
  /** Seconds spent waiting behind another NPC; after a while it squeezes past. */
  stuck: number;
  ghost: number;
  /** Waiting at a red light, or in the queue behind a car that is (it won't squeeze past then). */
  held?: boolean;
  /** how many cars back from a red light this one is queueing (0: at the light itself; none: not queueing) */
  hold?: number;
}

export const NPC_HL = 19;
export const NPC_HW = 9.5;
const NPC_COLORS = ['#3F6FA8', '#2F6B5A', '#E9E6DE', '#7A2E2A', '#B8BCC2', '#4F5A6B', '#5E7A4A', '#C9A24A', '#2E3238', '#6F8FA8'];
/** Sideways grip traffic keeps in bends (units/s²): sets how slowly they take a corner. */
const NPC_LAT = 70;
const NPC_DEC = 160;
const LIMIT: Record<RoadKind, number> = { street: 100, ring: 100, ramp: 110, highway: 150 };

const LANES = new WeakMap<Town, { trim: number[]; lanes: Map<number, NpcPt[]> }>();
function laneData(town: Town) {
  let d = LANES.get(town);
  if (!d) {
    const trim = town.nodes.map((n) => {
      const inc = n.adj.map((x) => town.edges[x.edge]);
      return Math.min(Math.max(...inc.map((e) => e.hw)) + 6, 0.4 * Math.min(...inc.map((e) => e.len)));
    });
    d = { trim, lanes: new Map() };
    LANES.set(town, d);
  }
  return d;
}
const laneOff = (e: RoadEdge) => (e.kind === 'highway' ? HWY_LANE : e.oneway ? RING_LANE : e.kind === 'ramp' ? RAMP_HW / 2 : LANE);

/** Speed limits along a path from how sharply it bends. */
function limits(pts: Pt[], cap: number): NpcPt[] {
  return pts.map((p, i) => {
    let v = cap;
    if (i > 0 && i < pts.length - 1) {
      const a = pts[i - 1], b = pts[i + 1];
      const t1 = Math.atan2(p.y - a.y, p.x - a.x), t2 = Math.atan2(b.y - p.y, b.x - p.x);
      const turn = Math.abs(wrapA(t2 - t1)), l = (dist(a, p) + dist(p, b)) / 2;
      if (turn > 1e-3) v = Math.min(cap, Math.sqrt(NPC_LAT * (l / turn)));
    }
    return { x: p.x, y: p.y, v };
  });
}

/** The lane along edge `e` driven from node `from` (trimmed short of the junctions at both ends). */
export function laneOf(town: Town, e: RoadEdge, from: number): NpcPt[] {
  const d = laneData(town);
  const key = e.id * 2 + (from === e.a ? 0 : 1);
  let lane = d.lanes.get(key);
  if (!lane) {
    const pts = from === e.a ? e.pts : [...e.pts].reverse();
    const to = from === e.a ? e.b : e.a;
    const off = offsetLine(pts, laneOff(e));
    const L = polyLen(off);
    let t0 = d.trim[from], t1 = d.trim[to];
    if (L - t0 - t1 < 12) { t0 = L / 2 - 6; t1 = L / 2 - 6; }
    const out: Pt[] = [];
    const n = Math.max(2, Math.ceil((L - t0 - t1) / 20));
    for (let k = 0; k <= n; k++) { const p = pointAt(off, t0 + (L - t0 - t1) * (k / n)); out.push({ x: p.x, y: p.y }); }
    lane = limits(out, LIMIT[e.kind]);
    d.lanes.set(key, lane);
  }
  return lane;
}

/** A smooth path through a junction from the end of one lane to the start of the next. */
function connector(a: NpcPt[], b: NpcPt[]): NpcPt[] {
  const p0 = a[a.length - 1], q0 = a[a.length - 2], p3 = b[0], q3 = b[1];
  const t0 = norm(p0.x - q0.x, p0.y - q0.y), t3 = norm(q3.x - p3.x, q3.y - p3.y);
  const k = Math.max(8, dist(p0, p3) * 0.4);
  const c1 = { x: p0.x + t0.x * k, y: p0.y + t0.y * k }, c2 = { x: p3.x - t3.x * k, y: p3.y - t3.y * k };
  const raw: Pt[] = [p0];
  for (let i = 1; i <= 6; i++) {
    const t = i / 7, m = 1 - t;
    raw.push({ x: m * m * m * p0.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * p3.x, y: m * m * m * p0.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * p3.y });
  }
  raw.push(p3);
  return limits(raw, Math.min(p0.v, p3.v, 100)).slice(1, -1);
}

/** Ways on from node `v` for a car that came along edge `edge`: never back, never the wrong way round a ring. */
function waysOn(town: Town, v: number, edge: number) {
  const ways = town.nodes[v].adj.filter((x) => x.edge !== edge && !(town.edges[x.edge].oneway && town.edges[x.edge].a !== v));
  return ways.length ? ways : town.nodes[v].adj.filter((x) => !(town.edges[x.edge].oneway && town.edges[x.edge].a !== v));
}

function extend(npc: Npc, town: Town, rnd: Rnd) {
  while (npc.pts.length < 10) {
    const cur = town.edges[npc.edge];
    const ways = waysOn(town, npc.to, npc.edge);
    // on the highway, mostly keep going
    const stay = cur.kind === 'highway' ? ways.find((w) => town.edges[w.edge].kind === 'highway') : undefined;
    const next = stay && rnd() < 0.65 ? stay : ways[Math.floor(rnd() * ways.length) % ways.length];
    const e2 = town.edges[next.edge];
    const a = laneOf(town, cur, npc.from), b = laneOf(town, e2, npc.to);
    npc.pts.push(...connector(a, b), ...b);
    npc.from = npc.to;
    npc.to = next.to;
    npc.edge = e2.id;
  }
}

/** Some cars spread over the roads (a few on the highway), none near the pizzeria. */
export function createTraffic(count: number, rnd: Rnd, town: Town = TOWN): Npc[] {
  const npcs: Npc[] = [];
  const total = town.edges.reduce((s, e) => s + e.len, 0);
  const pickEdge = (hwy: boolean) => {
    const list = town.edges.filter((e) => (e.kind === 'highway') === hwy && e.kind !== 'ring');
    const sum = list.reduce((s, e) => s + e.len, 0);
    let r = rnd() * sum;
    for (const e of list) { r -= e.len; if (r <= 0) return e; }
    return list[list.length - 1];
  };
  for (let tries = 0; npcs.length < count && tries < count * 120; tries++) {
    const e = pickEdge(npcs.length < Math.round(count * 0.3) && total > 0);
    const from = e.oneway || rnd() < 0.5 ? e.a : e.b;
    const lane = laneOf(town, e, from);
    if (lane.length < 4) continue;
    const k = 1 + Math.floor(rnd() * (lane.length - 3));
    const p = lane[k];
    if (Math.hypot(p.x - town.start.x, p.y - town.start.y) < 420) continue;
    if (npcs.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 180)) continue;
    const q = lane[k + 1];
    const id = npcs.length;
    const npc: Npc = {
      id, x: p.x, y: p.y, a: Math.atan2(q.y - p.y, q.x - p.x), v: 50, color: NPC_COLORS[id % NPC_COLORS.length], model: id % 3,
      cruise: 80 + Math.round(rnd() * 20), pts: lane.slice(k + 1), from, to: from === e.a ? e.b : e.a, edge: e.id, stuck: 0, ghost: 0,
    };
    extend(npc, town, rnd);
    npcs.push(npc);
  }
  return npcs;
}

/** Move every NPC along its lane by dt seconds. They slow for bends and stop for the player and for each other. */
export function stepTraffic(npcs: Npc[], dt: number, player: { x: number; y: number } | null, rnd: Rnd, town: Town = TOWN,
  /** Traffic lights: how far this car's front is from a stop line it must stop at (Infinity: none). */
  stopAt?: (c: Npc) => number): void {
  for (const c of npcs) {
    const fx = Math.cos(c.a), fy = Math.sin(c.a);
    // as fast as the road and the bends ahead allow (braking in time)
    let want = Infinity, ahead = 0, px = c.x, py = c.y;
    for (const p of c.pts) {
      ahead += Math.hypot(p.x - px, p.y - py);
      want = Math.min(want, Math.sqrt(p.v * p.v + 2 * NPC_DEC * ahead));
      if (ahead > 200) break;
      px = p.x; py = p.y;
    }
    // the waypoints' limits are for a 100-cruiser; calmer drivers go a bit slower everywhere
    want = (want === Infinity ? 100 : want) * (c.cruise / 100);
    // a red light ahead: brake to stop at the line
    const line = stopAt ? stopAt(c) : Infinity;
    let hold = Infinity;
    if (line < Infinity) {
      want = Math.min(want, line < 2 ? 0 : Math.sqrt(2 * NPC_DEC * 0.7 * (line - 2)));
      if (line < 160) hold = 0;
    }
    // stop for whatever is in front (the player always; other cars unless squeezing past)
    let blockedByCar = false;
    const reach = 60 + c.v * 0.35;
    const look = (ox: number, oy: number, isCar: boolean) => {
      const dx = ox - c.x, dy = oy - c.y;
      const f = dx * fx + dy * fy, l = -dx * fy + dy * fx;
      if (f > 0 && f < reach && Math.abs(l) < 22) {
        want = Math.min(want, f < 50 ? 0 : want * Math.max(0.2, (f - 50) / (reach - 50)));
        if (isCar) blockedByCar = true;
        return true;
      }
      return false;
    };
    if (player) look(player.x, player.y, false);
    // queueing behind a car that's waiting at the lights is waiting at the lights too, a few cars back. (Counting
    // the cars back stops cars that block each other round a junction from "waiting for the lights" for ever.)
    if (c.ghost <= 0) for (const o of npcs) if (o !== c && look(o.x, o.y, true)) hold = Math.min(hold, (o.hold ?? Infinity) + 1);
    const held = hold <= 6;
    c.hold = hold;
    c.held = held;
    c.ghost = Math.max(0, c.ghost - dt);
    // waiting in a queue at the lights is fine; stuck behind anything else for a while, squeeze past
    c.stuck = blockedByCar && !held && c.v < 5 ? c.stuck + dt : 0;
    if (c.stuck > 2) { c.ghost = 1.5; c.stuck = 0; }

    c.v += Math.max(-300 * dt, Math.min(90 * dt, want - c.v));
    let move = c.v * dt;
    let hx = 0, hy = 0;
    while (move > 0 && c.pts.length) {
      const p = c.pts[0];
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d > 1e-6) { hx = (p.x - c.x) / d; hy = (p.y - c.y) / d; }
      if (d <= move) { c.x = p.x; c.y = p.y; c.pts.shift(); move -= d; }
      else { c.x += hx * move; c.y += hy * move; move = 0; }
    }
    if (c.pts.length < 10) extend(c, town, rnd);
    if (hx || hy) {
      const wa = Math.atan2(hy, hx);
      const diff = Math.atan2(Math.sin(wa - c.a), Math.cos(wa - c.a));
      c.a += diff * Math.min(1, dt * 12);
    }
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Score

/**
 * Stars and tip for a drive: on time (at or under par) with at most one bump is 3 stars.
 * Each step slower (up to 1.4x par, 2x par, 3x par) loses a star; 2+ bumps lose one, 5+ lose two.
 */
/** What's in the car on a delivery: a pizza, or a basket of cakes and bread from Bakery Bay. */
export type Goods = 'pizza' | 'bakes';
export const GOODS_WORDS: Record<Goods, { noun: string; perfect: string; late: string; none: string }> = {
  pizza: { noun: 'pizza', perfect: 'Hot and perfect!', late: 'A little late, still warm', none: 'Cold pizza, sorry!' },
  bakes: { noun: 'basket', perfect: 'Fresh and perfect!', late: 'A little late, still fresh', none: 'Very late, and a bit squashed. Sorry!' },
};

export function driveScore({ seconds, bumps, par, goods = 'pizza' }: { seconds: number; bumps: number; par: number; goods?: Goods }): { stars: number; tipMult: number; label: string; trip: string } {
  const w = GOODS_WORDS[goods];
  const ratio = seconds / Math.max(1, par);
  const timeStars = ratio <= 1 ? 3 : ratio <= 1.4 ? 2 : ratio <= 2 ? 1 : 0;
  const penalty = bumps <= 1 ? 0 : bumps <= 4 ? 1 : 2;
  const stars = Math.max(0, Math.min(3, timeStars - penalty));
  let tipMult = [0.5, 0.8, 1.1, 1.3][stars];
  if (stars === 3 && bumps === 0) tipMult += Math.min(0.2, Math.max(0, 1 - ratio));  // a clean, quick drive tips up to 1.5x
  tipMult = Math.round(Math.max(0.5, Math.min(1.5, tipMult)) * 100) / 100;
  const label =
    stars === 3 ? (bumps === 0 ? w.perfect : 'Speedy delivery!')
    : stars === 2 ? (timeStars === 3 ? 'Quick, but a bit bumpy' : 'Nice driving!')
    : stars === 1 ? (timeStars >= 2 ? `Bumpy ride, ${w.noun} a bit squashed` : w.late)
    : w.none;
  // the same, for a drive with no pizza in the car (to the market, home, a friend's)
  const trip =
    stars === 3 ? (bumps === 0 ? 'Perfect driving!' : 'Speedy trip!')
    : stars === 2 ? (timeStars === 3 ? 'Quick, but a bit bumpy' : 'Nice driving!')
    : stars === 1 ? (timeStars >= 2 ? 'A bumpy ride, but you made it' : 'Took a while, but you made it')
    : 'A long, bumpy trip. You made it!';
  return { stars, tipMult, label, trip };
}

// ---------------------------------------------------------------------------------------------------------------
// Boost pads: a few glowing strips across long, straight stretches of street. Drive forwards over one for a burst.

export interface BoostPad extends Rect {
  id: number;
  /** Middle of the pad, the road's direction there, its length along the road and width across it. */
  cx: number; cy: number; a: number; len: number; wide: number;
}

/** How long a boost lasts (s), and how much it raises the top speed. */
export const BOOST_SECONDS = 1.6;
export const BOOST_MULT = 1.35;
/** A boost eases off over its last this-many seconds, so the car doesn't brake hard when it ends. */
const BOOST_FADE = 0.6;

function buildPads(town: Town): BoostPad[] {
  const want = ['Margherita Way', 'Espresso Row', 'Kings Road', 'Bramble Close', 'Cliff Road', 'Letterbox Lane', 'Mill Lane', 'Piston Road', 'Coin Street'];
  const stops = [...town.houses.map((h) => h.curb), ...town.shops.map((s) => s.curb), { x: town.start.x, y: town.start.y }];
  const pads: BoostPad[] = [];
  for (const name of want) {
    const list = town.edges.filter((e) => e.name === name && e.kind === 'street').sort((p, q) => q.len - p.len);
    let done = false;
    for (const e of list) {
      // Middle first, then further out in 10-unit steps each way.
      const tries: number[] = [];
      for (let k = 0; k <= e.len / 20; k++) tries.push(e.len / 2 + k * 10, e.len / 2 - k * 10);
      for (const s of tries) {
        if (s < 130 || e.len - s < 130) continue;
        const p = pointAt(e.pts, s), p0 = pointAt(e.pts, s - 40), p1 = pointAt(e.pts, s + 40);
        if (Math.abs(wrapA(Math.atan2(p1.dy, p1.dx) - Math.atan2(p0.dy, p0.dx))) > 0.12) continue;
        if (stops.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < PAD_CLEAR)) continue;
        const a = Math.atan2(p.dy, p.dx), wide = town.road - 12;
        const f: Footprint = { cx: p.x, cy: p.y, facing: a, hw: wide / 2, hd: PAD_LEN / 2 };
        pads.push({ id: pads.length, cx: r1(p.x), cy: r1(p.y), a: Math.round(a * 1e4) / 1e4, len: PAD_LEN, wide, ...aabb(f) });
        done = true;
        break;
      }
      if (done) break;
    }
    if (pads.length >= 5) break;
  }
  return pads;
}

export const BOOST_PADS: BoostPad[] = buildPads(TOWN);

/** The pad under a point, if any. */
export function boostPadAt(p: Pt, pads: readonly BoostPad[] = BOOST_PADS): BoostPad | null {
  for (const pad of pads) {
    const dx = p.x - pad.cx, dy = p.y - pad.cy, ux = Math.cos(pad.a), uy = Math.sin(pad.a);
    if (Math.abs(dx * ux + dy * uy) <= pad.len / 2 && Math.abs(-dx * uy + dy * ux) <= pad.wide / 2) return pad;
  }
  return null;
}

/** Top speed while `left` seconds of a boost remain (eases back to normal at the end). */
export function boostTop(topSpeed: number, left: number): number {
  if (left <= 0) return topSpeed;
  return topSpeed * (1 + (BOOST_MULT - 1) * Math.min(1, left / BOOST_FADE));
}

/**
 * The car rolls onto a pad: give it a push forwards (at least `speed`), keeping any sideways slide.
 * Only when it's going forwards; returns true if it got the push.
 */
export function kickCar(car: CarState, speed: number): boolean {
  const fx = Math.cos(car.a), fy = Math.sin(car.a);
  const vF = car.vx * fx + car.vy * fy, vR = -car.vx * fy + car.vy * fx;
  if (vF < 20) return false;
  const nf = Math.max(vF, speed);
  car.vx = fx * nf - fy * vR;
  car.vy = fy * nf + fx * vR;
  return true;
}
