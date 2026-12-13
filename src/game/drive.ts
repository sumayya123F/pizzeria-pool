// The delivery drive: a small, fixed town you drive a pizza across, seen from above.
// Pure logic, no DOM: the town layout, car physics, collisions, simple traffic and scoring.
//
// Coordinates are world units (about 1 px at zoom 1). x grows to the right, y grows down (like a canvas).
// An angle a is a heading in radians: 0 points right (+x), +PI/2 points down (+y).

import { seeded, type Rnd } from '../lib/svg';

export type Pt = { x: number; y: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type Circle = { x: number; y: number; r: number };
export type Facing = 'n' | 's' | 'e' | 'w';

export interface House extends Rect {
  id: string;
  /** Street address, e.g. "14 Basil Lane". */
  label: string;
  num: number;
  street: string;
  /** Middle of the front door, on the house's front wall. */
  door: Pt;
  /** Where to stop: the lane right next to the kerb in front of the door. */
  curb: Pt;
  facing: Facing;
  /** Roof colour (what you see from above). */
  color: string;
  /** Darker roof slope / trim. */
  trim: string;
  /** The house's half of its block: a big, easy target for picking a house on a map. */
  lot: Rect;
  /** The road edge the curb point lies on. */
  edge: number;
}

export type BlockKind = 'houses' | 'shops' | 'park' | 'pizzeria' | 'school' | 'orchard' | 'field';
export interface Block extends Rect { c: number; r: number; kind: BlockKind; solid: boolean }
/** A shop in town: `kind` is what it sells (Bakery, Market…), `name` what its sign says. */
export interface Shop extends Rect { name: string; kind: string; color: string; facing: Facing }
export interface RoadNode { id: number; i: number; j: number; x: number; y: number; adj: { to: number; edge: number }[] }
export interface RoadEdge { id: number; a: number; b: number; horizontal: boolean; name: string; len: number }

export interface Town {
  seed: number;
  w: number;
  h: number;
  road: number;
  lane: number;
  nodes: RoadNode[];
  edges: RoadEdge[];
  /** Street names: horizontal roads top to bottom, vertical roads left to right. */
  streets: { h: string[]; v: string[] };
  blocks: Block[];
  houses: House[];
  shops: Shop[];
  /** The open, drivable park (grass slows you down). */
  park: Rect;
  pond: { x: number; y: number; rx: number; ry: number };
  /** Trees you can hit (in the park). */
  trees: Circle[];
  /** Decorative trees: in yards, the orchard and around the town (never hit: they sit on solid blocks or off-map). */
  deco: Circle[];
  school: Rect;
  pizzeria: Rect & { door: Pt };
  start: { x: number; y: number; a: number };
  /** Solid rectangles: every block except the park, and the walls round the town. */
  solids: Rect[];
  /** Solid circles: park trees and the pond. */
  circles: Circle[];
}

export const TOWN_SEED = 0x50ca5;
export const ROAD = 84;
export const LANE = 21;
const BW = 340;
const BH = 280;
const COLS = 5;
const ROWS = 4;
const YARD = 34;
export const CAR_HL = 20;
export const CAR_HW = 10;

const H_NAMES = ['Basil Lane', 'Oregano Street', 'Olive Road', 'Mozzarella Avenue', 'Crust Boulevard'];
const V_NAMES = ['Tomato Way', 'Pepper Street', 'Garlic Lane', 'Onion Road', 'Rocket Street', 'Mushroom Way'];
const PLAN: BlockKind[][] = [
  ['orchard', 'houses', 'houses', 'houses', 'school'],
  ['houses', 'shops', 'park', 'houses', 'houses'],
  ['shops', 'houses', 'park', 'houses', 'houses'],
  ['pizzeria', 'shops', 'houses', 'houses', 'field'],
];
const ROOFS: [string, string][] = [
  ['#E0795B', '#B85A40'], ['#7FA7C9', '#5C82A3'], ['#E8B44A', '#BF8E2B'], ['#8FBF7A', '#6C9A58'],
  ['#C98BB9', '#A26893'], ['#6FB3A8', '#4E8F85'], ['#D9746A', '#B0534A'], ['#9C8BD1', '#7766AE'],
  ['#E59A6A', '#BE774A'], ['#A3B86B', '#7F944B'],
];
const SHOPS = ['Bakery', 'Books', 'Flowers', 'Toys', 'Café', 'Market', 'Barber', 'Pets', 'Music', 'Bikes', 'Deli', 'Sweets', 'Tailor', 'Cinema', 'Pharmacy', 'Shoes', 'Library'];
/** Every shop's own name, on its sign. */
export const SHOP_NAMES: Record<string, string> = {
  Bakery: 'Rosa’s Bakery', Books: 'Dog-Ear Books', Flowers: 'Petal & Stem', Toys: 'Tiny Town Toys',
  Café: 'Bean There Café', Market: 'Green Basket Market', Barber: 'Sharp Eddie’s', Pets: 'Paws Corner', Music: 'Vinyl Grove',
  Bikes: 'Spoke & Pedal', Deli: 'Salt & Thyme Deli', Sweets: 'Sugar Cube', Tailor: 'Fine Stitch', Cinema: 'Starlight Cinema',
  Pharmacy: 'Corner Pharmacy', Shoes: 'Sole Mates', Library: 'Town Library',
};
const AWNINGS = ['#E63B2E', '#2F8F46', '#1E5FD8', '#FFC94A', '#C98BB9', '#E59A6A'];

export const roadX = (i: number) => i * (BW + ROAD) + ROAD / 2;
export const roadY = (j: number) => j * (BH + ROAD) + ROAD / 2;
const nodeId = (i: number, j: number) => j * (COLS + 1) + i;
/** The one road that is missing: the park takes the stretch of Olive Road between Garlic Lane and Onion Road. */
const MISSING = (i: number, j: number) => i === 2 && j === 2;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export function buildTown(seed = TOWN_SEED): Town {
  const rnd = seeded(seed);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length) % xs.length];
  const w = COLS * BW + (COLS + 1) * ROAD;
  const h = ROWS * BH + (ROWS + 1) * ROAD;

  // ----- roads -----
  const nodes: RoadNode[] = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) nodes.push({ id: nodeId(i, j), i, j, x: roadX(i), y: roadY(j), adj: [] });
  const edges: RoadEdge[] = [];
  const link = (a: number, b: number, horizontal: boolean, name: string) => {
    const e: RoadEdge = { id: edges.length, a, b, horizontal, name, len: Math.hypot(nodes[b].x - nodes[a].x, nodes[b].y - nodes[a].y) };
    edges.push(e);
    nodes[a].adj.push({ to: b, edge: e.id });
    nodes[b].adj.push({ to: a, edge: e.id });
  };
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i < COLS; i++) if (!MISSING(i, j)) link(nodeId(i, j), nodeId(i + 1, j), true, H_NAMES[j]);
  for (let i = 0; i <= COLS; i++) for (let j = 0; j < ROWS; j++) link(nodeId(i, j), nodeId(i, j + 1), false, V_NAMES[i]);
  const edgeOf = (i1: number, j1: number, i2: number, j2: number) => {
    const a = nodeId(i1, j1), b = nodeId(i2, j2);
    return edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a))!.id;
  };

  // ----- blocks -----
  const blocks: Block[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const kind = PLAN[r][c];
    blocks.push({ c, r, kind, solid: kind !== 'park', x: c * (BW + ROAD) + ROAD, y: r * (BH + ROAD) + ROAD, w: BW, h: BH });
  }
  const B = (c: number, r: number) => blocks[r * COLS + c];
  const p1 = B(2, 1), p2 = B(2, 2);
  const park: Rect = { x: p1.x, y: p1.y, w: BW, h: p2.y + p2.h - p1.y };

  // ----- houses -----
  const houses: House[] = [];
  const deco: Circle[] = [];
  for (const b of blocks) {
    if (b.kind !== 'houses') continue;
    const ns = rnd() < 0.7;
    for (const facing of (ns ? ['n', 's'] : ['w', 'e']) as Facing[]) {
      const [color, trim] = pick(ROOFS);
      const front = 96 + Math.round(rnd() * 26);  // width along the street
      const depth = 78 + Math.round(rnd() * 14);
      let x: number, y: number, hw: number, hh: number, door: Pt, curb: Pt, lot: Rect, edge: number, street: string, along: number;
      const t = 0.32 + rnd() * 0.36;              // where the door sits along the front wall
      if (facing === 'n' || facing === 's') {
        hw = front; hh = depth;
        x = Math.round(b.x + 22 + rnd() * (BW - 44 - hw));
        y = facing === 'n' ? b.y + YARD : b.y + BH - YARD - hh;
        door = { x: Math.round(x + hw * t), y: facing === 'n' ? y : y + hh };
        curb = { x: door.x, y: facing === 'n' ? b.y - LANE : b.y + BH + LANE };
        lot = { x: b.x, y: facing === 'n' ? b.y : b.y + BH / 2, w: BW, h: BH / 2 };
        const j = facing === 'n' ? b.r : b.r + 1;
        edge = edgeOf(b.c, j, b.c + 1, j);
        street = H_NAMES[j];
        along = door.x;
      } else {
        hw = depth; hh = front;
        y = Math.round(b.y + 22 + rnd() * (BH - 44 - hh));
        x = facing === 'w' ? b.x + YARD : b.x + BW - YARD - hw;
        door = { x: facing === 'w' ? x : x + hw, y: Math.round(y + hh * t) };
        curb = { x: facing === 'w' ? b.x - LANE : b.x + BW + LANE, y: door.y };
        lot = { x: facing === 'w' ? b.x : b.x + BW / 2, y: b.y, w: BW / 2, h: BH };
        const i = facing === 'w' ? b.c : b.c + 1;
        edge = edgeOf(i, b.r, i, b.r + 1);
        street = V_NAMES[i];
        along = door.y;
      }
      // odd numbers on one side of a street, even on the other, growing along it
      const odd = facing === 'n' || facing === 'e';
      const num = 2 + 2 * Math.round(along / 48) + (odd ? 1 : 0);
      houses.push({ id: `${num}-${slug(street)}`, label: `${num} ${street}`, num, street, x, y, w: hw, h: hh, door, curb, facing, color, trim, lot, edge });
      // a tree in the back garden
      const tx = facing === 'w' ? x + hw + 40 : facing === 'e' ? x - 40 : x + (rnd() < 0.5 ? -26 : hw + 26);
      const ty = facing === 'n' ? y + hh + 18 : facing === 's' ? y - 18 : y + (rnd() < 0.5 ? -24 : hh + 24);
      deco.push({ x: Math.round(Math.max(b.x + 16, Math.min(b.x + BW - 16, tx))), y: Math.round(Math.max(b.y + 16, Math.min(b.y + BH - 16, ty))), r: 14 + Math.round(rnd() * 6) });
    }
  }

  // ----- shops: two rows of three per block, facing the streets -----
  const shops: Shop[] = [];
  let si = 0;
  for (const b of blocks) {
    if (b.kind !== 'shops') continue;
    for (const facing of ['n', 's'] as Facing[]) {
      for (let k = 0; k < 3; k++) {
        const sw = 98, sh = 96 + Math.round(rnd() * 12);
        if (si >= SHOPS.length) continue; // a spare plot stays empty
        const kind = SHOPS[si++];
        shops.push({ name: SHOP_NAMES[kind] ?? kind, kind, color: AWNINGS[(si + k) % AWNINGS.length], facing, w: sw, h: sh,
          x: b.x + 14 + k * (sw + 10), y: facing === 'n' ? b.y + 16 : b.y + BH - 16 - sh });
      }
    }
  }

  // ----- the pizzeria: bottom left, facing Pepper Street, a car park beside it -----
  const pb = B(0, 3);
  const pizzeria = { x: pb.x + BW - 30 - 150, y: pb.y + 72, w: 150, h: 128, door: { x: pb.x + BW - 30, y: pb.y + 136 } };
  const start = { x: roadX(1) + LANE, y: pizzeria.door.y, a: -Math.PI / 2 };

  // ----- school, orchard, field -----
  const sb = B(4, 0);
  const school = { x: sb.x + 30, y: sb.y + 30, w: 190, h: 130 };
  const ob = B(0, 0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) deco.push({ x: ob.x + 46 + c * 62 + (r % 2) * 12, y: ob.y + 50 + r * 60, r: 18 });

  // ----- the park: a pond and trees you have to steer round -----
  const pond = { x: park.x + park.w / 2 + 10, y: park.y + park.h * 0.58, rx: 96, ry: 58 };
  const circles: Circle[] = [
    { x: pond.x - 40, y: pond.y, r: 54 },
    { x: pond.x, y: pond.y, r: 58 },
    { x: pond.x + 40, y: pond.y, r: 54 },
  ];
  const trees: Circle[] = [];
  for (let tries = 0; trees.length < 12 && tries < 400; tries++) {
    const t = { x: Math.round(park.x + 40 + rnd() * (park.w - 80)), y: Math.round(park.y + 40 + rnd() * (park.h - 80)), r: 15 + Math.round(rnd() * 5) };
    if (Math.hypot((t.x - pond.x) / (pond.rx + 50), (t.y - pond.y) / (pond.ry + 50)) < 1) continue;
    if (trees.some((o) => Math.hypot(o.x - t.x, o.y - t.y) < 78)) continue;
    trees.push(t);
  }
  circles.push(...trees);

  // ----- trees round the edge of town (just scenery) -----
  for (let tries = 0, n = 0; n < 70 && tries < 2000; tries++) {
    const x = -260 + rnd() * (w + 520), y = -260 + rnd() * (h + 520);
    if (x > -36 && x < w + 36 && y > -36 && y < h + 36) continue;
    deco.push({ x: Math.round(x), y: Math.round(y), r: 16 + Math.round(rnd() * 10) });
    n++;
  }

  const WALL = 2000;
  const solids: Rect[] = [
    ...blocks.filter((b) => b.solid).map(({ x, y, w: bw, h: bh }) => ({ x, y, w: bw, h: bh })),
    { x: -WALL, y: -WALL, w: w + 2 * WALL, h: WALL },
    { x: -WALL, y: h, w: w + 2 * WALL, h: WALL },
    { x: -WALL, y: 0, w: WALL, h },
    { x: w, y: 0, w: WALL, h },
  ];

  return { seed, w, h, road: ROAD, lane: LANE, nodes, edges, streets: { h: H_NAMES, v: V_NAMES }, blocks, houses, shops, park, pond, trees, deco, school, pizzeria, start, solids, circles };
}

/** The town. Always the same, so players learn their way round. */
export const TOWN: Town = buildTown();
export const HOUSES: House[] = TOWN.houses;
export const HOUSE_BY: Record<string, House> = Object.fromEntries(HOUSES.map((h) => [h.id, h]));

// ---------------------------------------------------------------------------------------------------------------
// Routes and par time

const inRect = (p: Pt, r: Rect, pad = 0) => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

/** The road edge a point is on (nearest centre line), or -1 off the road. */
export function edgeAt(p: Pt, town: Town = TOWN): number {
  let best = -1, bd = town.road / 2 + 1;
  for (const e of town.edges) {
    const a = town.nodes[e.a], b = town.nodes[e.b];
    const d = e.horizontal
      ? (p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) ? Math.abs(p.y - a.y) : Infinity)
      : (p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y) ? Math.abs(p.x - a.x) : Infinity);
    if (d < bd) { bd = d; best = e.id; }
  }
  return best;
}

/** Shortest distances along the roads from point p (on edge `edge`) to every junction. */
function dijkstra(p: Pt, edge: number, town: Town): number[] {
  const dist = town.nodes.map(() => Infinity);
  const e = town.edges[edge];
  const along = (n: number) => Math.hypot(town.nodes[n].x - p.x, town.nodes[n].y - p.y);
  dist[e.a] = along(e.a);
  dist[e.b] = along(e.b);
  const done = new Set<number>();
  for (;;) {
    let u = -1;
    for (let k = 0; k < dist.length; k++) if (!done.has(k) && dist[k] < Infinity && (u < 0 || dist[k] < dist[u])) u = k;
    if (u < 0) break;
    done.add(u);
    for (const { to, edge: ed } of town.nodes[u].adj) {
      const d = dist[u] + town.edges[ed].len;
      if (d < dist[to]) dist[to] = d;
    }
  }
  return dist;
}

/** Road distance from `from` (the pizzeria unless given) to a house's kerb (world units). */
export function routeDistance(house: House, town: Town = TOWN, from: Pt = town.start): number {
  const se = edgeAt(from, town);
  if (se < 0 || house.edge < 0) return Infinity;
  if (se === house.edge) return Math.abs(house.curb.x - from.x) + Math.abs(house.curb.y - from.y);
  const dist = dijkstra(from, se, town);
  const e = town.edges[house.edge];
  const to = (n: number) => dist[n] + Math.hypot(town.nodes[n].x - house.curb.x, town.nodes[n].y - house.curb.y);
  return Math.min(to(e.a), to(e.b));
}

/* ----- places you drive to that aren't houses: the market, and back to the pizzeria ----- */

/** The kerb in front of the town's Market shop, as a stop you drive to like a house. */
export function marketStop(town: Town = TOWN): House {
  return { ...shopStop(town.shops.find((x) => x.kind === 'Market') ?? town.shops[0], town), id: 'market' };
}

/** The kerb in front of any shop in town, as a stop you can pull up at. Its id is `shop:<kind>`. */
export function shopStop(shop: Shop, town: Town = TOWN): House {
  const b = town.blocks.find((k) => inRect({ x: shop.x + 1, y: shop.y + 1 }, k))!;
  const north = shop.facing === 'n';
  const door = { x: Math.round(shop.x + shop.w / 2), y: north ? shop.y : shop.y + shop.h };
  const curb = { x: door.x, y: north ? b.y - town.lane : b.y + b.h + town.lane };
  const street = town.streets.h[north ? b.r : b.r + 1];
  return {
    id: 'shop:' + shop.kind, label: `${shop.name}, ${street}`, num: 0, street, x: shop.x, y: shop.y, w: shop.w, h: shop.h, door, curb, facing: shop.facing,
    color: shop.color, trim: shop.color, lot: { x: b.x, y: north ? b.y : b.y + b.h / 2, w: b.w, h: b.h / 2 }, edge: edgeAt(curb, town),
  };
}

/** The pizzeria's own kerb (where every delivery starts), as a stop to drive back to. */
export function pizzeriaStop(town: Town = TOWN): House {
  const p = town.pizzeria;
  const curb = { x: town.start.x, y: town.start.y };
  return {
    id: 'pizzeria', label: `Pizzeria Pool, ${town.streets.v[1]}`, num: 0, street: town.streets.v[1], x: p.x, y: p.y, w: p.w, h: p.h, door: p.door, curb,
    facing: 'e', color: '#C42F20', trim: '#8E2015', lot: { x: p.x, y: p.y, w: p.w, h: p.h }, edge: edgeAt(curb, town),
  };
}

/** Pulling away from a stop: on its kerb, pointing along the road (everyone drives on the right). */
export function leaveFrom(stop: House): { x: number; y: number; a: number } {
  const a = stop.facing === 'n' ? 0 : stop.facing === 's' ? Math.PI : stop.facing === 'e' ? -Math.PI / 2 : Math.PI / 2;
  return { x: stop.curb.x, y: stop.curb.y, a };
}

export const MARKET_STOP: House = marketStop();
/** Every shop you can pull up at while driving round town (the market's id is 'market'). */
export const SHOP_STOPS: House[] = TOWN.shops.map((x) => (x.kind === 'Market' ? MARKET_STOP : shopStop(x)));
/** A stop by its id: 'market', 'pizzeria' or 'shop:<kind>'. */
export function stopById(id: string): House | undefined {
  return id === 'pizzeria' ? PIZZERIA_STOP : SHOP_STOPS.find((x) => x.id === id);
}
export const PIZZERIA_STOP: House = pizzeriaStop();

/** Speed (units/s) a good, careful driver averages, corners and all. */
export const PAR_SPEED = 70;
/** Par time in whole seconds for a house: a careful drive there. */
export function parFor(house: House, town: Town = TOWN, from: Pt = town.start): number {
  return Math.round(routeDistance(house, town, from) / PAR_SPEED + 5);
}

/** Houses far enough away to make a proper drive (most of them). */
export const DRIVE_HOUSES: House[] = (() => {
  const far = HOUSES.filter((h) => routeDistance(h) >= 1300);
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
}

export interface DriveInput { up?: boolean | number; down?: boolean | number; left?: boolean | number; right?: boolean | number }
export interface CarOpts { grip: number; topSpeed: number; npcs?: readonly Npc[]; town?: Town }

/** About 40 km/h: a calm town speed (1 unit = 10 cm). The sports car does about 50. */
export const TOP_SPEED = 112;
export const FAST_TOP_SPEED = 140;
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
export function carOpts(fast: boolean, weather: 'clear' | 'rain' | 'night' = 'clear'): { grip: number; topSpeed: number } {
  return { grip: weather === 'rain' ? 0.45 : 1, topSpeed: fast ? FAST_TOP_SPEED : TOP_SPEED };
}

export function startCar(town: Town = TOWN, from: { x: number; y: number; a: number } = town.start): CarState {
  const s = from;
  return { x: s.x, y: s.y, a: s.a, vx: 0, vy: 0, steer: 0, bumps: 0, cool: 0, hit: 0, bumped: false, offroad: false };
}

export const speedOf = (c: { vx: number; vy: number }) => Math.hypot(c.vx, c.vy);
const num = (v: boolean | number | undefined) => (typeof v === 'number' ? v : v ? 1 : 0);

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
  car.offroad = inRect(car, town.park);
  const top = opts.topSpeed * (car.offroad ? 0.55 : 1);
  const up = num(input.up), down = num(input.down);

  if (up && vF < top) vF = Math.min(top, vF + ACCEL * up * dt);
  if (down) {
    if (vF > 4) vF = Math.max(0, vF - BRAKE * down * dt);
    else vF = Math.max(-top * REVERSE, vF - ACCEL * 0.7 * down * dt);
  }
  if (!up && !down) vF -= Math.sign(vF) * Math.min(Math.abs(vF), (40 + Math.abs(vF) * 0.6) * dt);
  if (vF > top) vF = Math.max(top, vF - BRAKE * 0.6 * dt);   // rolled onto the grass too fast
  // sideways grip: high grip kills sideways slide almost at once; rain lets the car drift
  vR *= Math.exp(-grip * 14 * dt);

  const target = Math.max(-1, Math.min(1, num(input.right) - num(input.left)));
  car.steer += (target - car.steer) * Math.min(1, dt * 9);
  const sp = Math.abs(vF);
  const yaw = car.steer * TURN * Math.min(1, sp / 70) * (1 - 0.3 * Math.min(1, sp / opts.topSpeed)) * Math.sign(vF);
  car.a += yaw * dt;
  if (car.a > Math.PI) car.a -= 2 * Math.PI;
  if (car.a < -Math.PI) car.a += 2 * Math.PI;
  // turning drags some speed sideways, more so on a slippery road
  const nfx = Math.cos(car.a), nfy = Math.sin(car.a);
  car.vx = nfx * vF + -nfy * vR;
  car.vy = nfy * vF + nfx * vR;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  const hit = collide(car, town, opts.npcs);
  car.cool = Math.max(0, car.cool - dt);
  if (hit > car.hit) car.hit = hit;
  if (hit > BUMP_MIN && car.cool <= 0) { car.bumps++; car.cool = BUMP_COOL; car.bumped = true; }
}

// ----- collisions: the car is a turned box; blocks and walls are boxes, trees and the pond circles, NPC cars turned boxes -----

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
  let dist = Math.hypot(ox, oy);
  if (dist >= c.r) return -1;
  if (dist < 1e-4) { ox = car.x - c.x; oy = car.y - c.y; dist = Math.hypot(ox, oy) || 1; }
  const nx = ox / dist, ny = oy / dist;
  const push = c.r - Math.min(dist, c.r);
  car.x += nx * (push + 0.01);
  car.y += ny * (push + 0.01);
  return respond(car, nx, ny);
}

const rectBox = (r: Rect): Box => ({ cx: r.x + r.w / 2, cy: r.y + r.h / 2, ux: 1, uy: 0, hl: r.w / 2, hw: r.h / 2 });
const SOLID_BOXES = new WeakMap<Town, Box[]>();

/** Push the car out of everything solid; returns the hardest closing speed (0: no hit). */
export function collide(car: CarState, town: Town = TOWN, npcs?: readonly Npc[]): number {
  let boxes = SOLID_BOXES.get(town);
  if (!boxes) { boxes = town.solids.map(rectBox); SOLID_BOXES.set(town, boxes); }
  const reach = CAR_HL + 2;
  let hit = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of boxes) {
      if (Math.abs(car.x - b.cx) > b.hl + reach || Math.abs(car.y - b.cy) > b.hw + reach) continue;
      hit = Math.max(hit, vsBox(car, b));
    }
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

/** Has the car stopped by the house's door? */
export function arrived(car: CarState, house: House): boolean {
  return Math.hypot(car.x - house.curb.x, car.y - house.curb.y) < ARRIVE_R && speedOf(car) < ARRIVE_SPEED;
}

// ---------------------------------------------------------------------------------------------------------------
// Traffic: a few cars pottering round the roads in the right-hand lane. They stop for you and for each other.

export interface Npc {
  id: number;
  x: number;
  y: number;
  a: number;
  v: number;
  color: string;
  cruise: number;
  /** Waypoints still ahead; `turn` marks points on a bend. */
  pts: (Pt & { turn?: boolean })[];
  from: number;
  to: number;
  /** Seconds spent waiting behind another NPC; after a while it squeezes past. */
  stuck: number;
  ghost: number;
}

export const NPC_HL = 19;
export const NPC_HW = 9.5;
const NPC_COLORS = ['#3B6FB6', '#2FB59A', '#F4F4F0', '#7A5EA8', '#E8B4C8', '#3E5D78', '#9AD17A', '#5C6672'];
const TURN_IN = ROAD / 2;

function lanePt(town: Town, u: number, v: number, s: number): Pt {
  const A = town.nodes[u], Bn = town.nodes[v];
  const len = Math.hypot(Bn.x - A.x, Bn.y - A.y);
  const dx = (Bn.x - A.x) / len, dy = (Bn.y - A.y) / len;
  return { x: A.x + dx * s - dy * LANE, y: A.y + dy * s + dx * LANE };
}

function extend(npc: Npc, town: Town, rnd: Rnd) {
  while (npc.pts.length < 6) {
    const u = npc.from, v = npc.to;
    const opts = town.nodes[v].adj.filter((a) => a.to !== u);
    const w = (opts.length ? opts : town.nodes[v].adj)[Math.floor(rnd() * (opts.length || 1)) % (opts.length || 1)].to;
    const V = town.nodes[v], U = town.nodes[u], W = town.nodes[w];
    const d1 = { x: Math.sign(V.x - U.x), y: Math.sign(V.y - U.y) };
    const d2 = { x: Math.sign(W.x - V.x), y: Math.sign(W.y - V.y) };
    const e2 = town.edges[V.adj.find((a) => a.to === w)!.edge];
    if (d1.x !== d2.x || d1.y !== d2.y) {
      const p0 = lanePt(town, u, v, Math.hypot(V.x - U.x, V.y - U.y) - TURN_IN);
      const c = { x: V.x + (-d1.y - d2.y) * LANE, y: V.y + (d1.x + d2.x) * LANE };
      const p2 = lanePt(town, v, w, TURN_IN);
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const m = 1 - t;
        npc.pts.push({ x: m * m * p0.x + 2 * m * t * c.x + t * t * p2.x, y: m * m * p0.y + 2 * m * t * c.y + t * t * p2.y, turn: t < 1 });
      }
    }
    npc.pts.push(lanePt(town, v, w, e2.len - TURN_IN));
    npc.from = v;
    npc.to = w;
  }
}

/** Some cars spread over the roads, none near the pizzeria. */
export function createTraffic(count: number, rnd: Rnd, town: Town = TOWN): Npc[] {
  const npcs: Npc[] = [];
  for (let tries = 0; npcs.length < count && tries < count * 80; tries++) {
    const e = town.edges[Math.floor(rnd() * town.edges.length) % town.edges.length];
    const [u, v] = rnd() < 0.5 ? [e.a, e.b] : [e.b, e.a];
    const s = TURN_IN + rnd() * (e.len - 2 * TURN_IN - 30);
    const p = lanePt(town, u, v, s);
    if (Math.hypot(p.x - town.start.x, p.y - town.start.y) < 420) continue;
    if (npcs.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 160)) continue;
    const V = town.nodes[v], U = town.nodes[u];
    const npc: Npc = {
      id: npcs.length, x: p.x, y: p.y, a: Math.atan2(V.y - U.y, V.x - U.x), v: 60, color: NPC_COLORS[npcs.length % NPC_COLORS.length],
      cruise: 78 + Math.round(rnd() * 22), pts: [lanePt(town, u, v, e.len - TURN_IN)], from: u, to: v, stuck: 0, ghost: 0,
    };
    extend(npc, town, rnd);
    npcs.push(npc);
  }
  return npcs;
}

/** Move every NPC along its lane by dt seconds. They slow for bends and stop for the player and for each other. */
export function stepTraffic(npcs: Npc[], dt: number, player: { x: number; y: number } | null, rnd: Rnd, town: Town = TOWN): void {
  for (const c of npcs) {
    const fx = Math.cos(c.a), fy = Math.sin(c.a);
    let want = c.cruise;
    // slow down for a bend just ahead
    let ahead = 0, px = c.x, py = c.y;
    for (const p of c.pts) {
      ahead += Math.hypot(p.x - px, p.y - py);
      if (ahead > 70) break;
      if (p.turn) { want = Math.min(want, 52); break; }
      px = p.x; py = p.y;
    }
    // stop for whatever is in front (the player always; other cars unless squeezing past)
    let blockedByCar = false;
    const look = (ox: number, oy: number, isCar: boolean) => {
      const dx = ox - c.x, dy = oy - c.y;
      const f = dx * fx + dy * fy, l = -dx * fy + dy * fx;
      if (f > 0 && f < 78 && Math.abs(l) < 22) {
        want = Math.min(want, f < 52 ? 0 : want * 0.4);
        if (isCar) blockedByCar = true;
      }
    };
    if (player) look(player.x, player.y, false);
    if (c.ghost <= 0) for (const o of npcs) if (o !== c) look(o.x, o.y, true);
    c.ghost = Math.max(0, c.ghost - dt);
    c.stuck = blockedByCar && c.v < 5 ? c.stuck + dt : 0;
    if (c.stuck > 2) { c.ghost = 1.5; c.stuck = 0; }

    c.v += Math.max(-300 * dt, Math.min(110 * dt, want - c.v));
    let move = c.v * dt;
    let hx = 0, hy = 0;
    while (move > 0 && c.pts.length) {
      const p = c.pts[0];
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d > 1e-6) { hx = (p.x - c.x) / d; hy = (p.y - c.y) / d; }
      if (d <= move) { c.x = p.x; c.y = p.y; c.pts.shift(); move -= d; }
      else { c.x += hx * move; c.y += hy * move; move = 0; }
    }
    if (c.pts.length < 6) extend(c, town, rnd);
    if (hx || hy) {
      const want = Math.atan2(hy, hx);
      const diff = Math.atan2(Math.sin(want - c.a), Math.cos(want - c.a));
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
export function driveScore({ seconds, bumps, par }: { seconds: number; bumps: number; par: number }): { stars: number; tipMult: number; label: string } {
  const ratio = seconds / Math.max(1, par);
  const timeStars = ratio <= 1 ? 3 : ratio <= 1.4 ? 2 : ratio <= 2 ? 1 : 0;
  const penalty = bumps <= 1 ? 0 : bumps <= 4 ? 1 : 2;
  const stars = Math.max(0, Math.min(3, timeStars - penalty));
  let tipMult = [0.5, 0.8, 1.1, 1.3][stars];
  if (stars === 3 && bumps === 0) tipMult += Math.min(0.2, Math.max(0, 1 - ratio));  // a clean, quick drive tips up to 1.5x
  tipMult = Math.round(Math.max(0.5, Math.min(1.5, tipMult)) * 100) / 100;
  const label =
    stars === 3 ? (bumps === 0 ? 'Hot and perfect!' : 'Speedy delivery!')
    : stars === 2 ? (timeStars === 3 ? 'Quick, but a bit bumpy' : 'Nice driving!')
    : stars === 1 ? (timeStars >= 2 ? 'Bumpy ride, pizza a bit squashed' : 'A little late, still warm')
    : 'Cold pizza, sorry!';
  return { stars, tipMult, label };
}

// ---------------------------------------------------------------------------------------------------------------
// Boost pads: a few glowing strips across long, straight roads. Drive forwards over one for a short burst of speed.

export interface BoostPad extends Rect {
  id: number;
  /** True when the road runs left-right (the pad's chevrons point along it). */
  horizontal: boolean;
}

/** How long a boost lasts (s), and how much it raises the top speed. */
export const BOOST_SECONDS = 1.6;
export const BOOST_MULT = 1.35;
/** A boost eases off over its last this-many seconds, so the car doesn't brake hard when it ends. */
const BOOST_FADE = 0.6;
const PAD_LEN = 44;
/** Keep pads this far from any house's stopping spot and from the junctions. */
const PAD_CLEAR = 150;

/** Pads on Pepper Street (just past the first junction from the pizzeria), Garlic Lane, Oregano Street and Crust Boulevard. */
function buildPads(town: Town): BoostPad[] {
  const want: [number, number, number, number][] = [[1, 2, 1, 3], [2, 0, 2, 1], [3, 1, 4, 1], [2, 4, 3, 4]];
  const pads: BoostPad[] = [];
  for (const [i1, j1, i2, j2] of want) {
    const a = town.nodes[j1 * (COLS + 1) + i1], b = town.nodes[j2 * (COLS + 1) + i2];
    if (!a || !b) continue;
    const horizontal = a.y === b.y;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (const t of [0.5, 0.4, 0.6, 0.3, 0.7]) {
      const c = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (t * len < town.road + PAD_LEN || (1 - t) * len < town.road + PAD_LEN) continue;
      if (town.houses.some((h) => Math.hypot(h.curb.x - c.x, h.curb.y - c.y) < PAD_CLEAR)) continue;
      const across = town.road - 12;
      pads.push(horizontal
        ? { id: pads.length, horizontal, x: c.x - PAD_LEN / 2, y: c.y - across / 2, w: PAD_LEN, h: across }
        : { id: pads.length, horizontal, x: c.x - across / 2, y: c.y - PAD_LEN / 2, w: across, h: PAD_LEN });
      break;
    }
  }
  return pads;
}

export const BOOST_PADS: BoostPad[] = buildPads(TOWN);

/** The pad under a point, if any. */
export function boostPadAt(p: Pt, pads: readonly BoostPad[] = BOOST_PADS): BoostPad | null {
  for (const pad of pads) if (inRect(p, pad)) return pad;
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
