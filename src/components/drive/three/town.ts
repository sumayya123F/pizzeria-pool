// The delivery town (game/drive.ts TOWN) in 3D, as a bright toy town: soft lavender roads with cream
// pavements and round white kerbs, mint grass, puffy pastel houses with loaf, pillow or cone roofs and round
// windows, shops with striped awnings and a giant thing on the roof that says what they sell, round trees,
// roundabouts with a fountain, a big tree or a pizza-slice statue in the middle, the Coast Road highway with
// its coral median, white rails and blue junction signs, a sandy beach and the sea to the south-west, round
// hills inland. Smooth toon shading, no photo textures.
//
// The layout comes from TOWN and is never changed here. Everything that doesn't move is merged into a few
// meshes: the flat ground (drawn first, in layers, without depth), the solid things in a handful of tiles
// (so what's behind the camera can be skipped), windows, lamps, signs and the boost pads.

import * as THREE from 'three';
import { BOOST_PADS, HIGHWAY, TOWN, carParkLot, inSea, projectOn, roadSD, type Bay, type Footprint, type House, type Pt, type Shop, type Tree } from '../../../game/drive';
import type { DriveWeather } from '../driveView';
import { LAMPS, PAL, bayBox, bayOutline, bayPt, guardRails, offset, trimmed } from '../paint2d';
import { parkedCarGeometry } from './car';
import { signalsOf } from '../../../game/lights';
import { houseStyle } from '../../../game/houseStyle';
import { planFor } from '../../../game/home';
import { FONT, LabelAtlas, Merge, S, SHAPES, V, blob, fitText, hashStr, mix, rng, roundBox, softDot, sweep, toon } from './kit';

/** Ground heights (m): the whole town is flat (pavements and grass at road level, round kerbs between them). */
export const PAVE = 0;
export const LAWN = 0;

/** A building's footprint (a turned rectangle, m) and height, for the camera to keep out of. */
export interface Wall { cx: number; cz: number; ux: number; uz: number; hw: number; hd: number; h: number }

export interface Town3D {
  group: THREE.Group;
  walls: Wall[];
  /** Street lamp heads (m), for the night's moving pool of real lights. */
  lamps: THREE.Vector3[];
  update(t: number, reduced: boolean): void;
}

type XZ = { x: number; z: number };
const W2 = (p: Pt): XZ => ({ x: p.x * S, z: p.y * S });

// ----- small geometry helpers (map units in, metres out) -----

function resample(pts: Pt[], step: number): Pt[] {
  const out: Pt[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(l / step));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return out;
}

/** Douglas–Peucker: drop points that are within `tol` of the line through their neighbours. */
function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    const a = pts[i], b = pts[j], vx = b.x - a.x, vy = b.y - a.y, l = Math.hypot(vx, vy) || 1;
    let best = -1, bd = tol;
    for (let k = i + 1; k < j; k++) {
      const d = Math.abs((pts[k].x - a.x) * vy - (pts[k].y - a.y) * vx) / l;
      if (d > bd) { bd = d; best = k; }
    }
    if (best > 0) { keep[best] = 1; stack.push([i, best], [best, j]); }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Pieces of a polyline: `dash` long, `gap` apart. */
function dashes(pts: Pt[], dash: number, gap: number): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [pts[0]], on = true, left = dash;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let l = Math.hypot(b.x - a.x, b.y - a.y);
    while (l > left) {
      const t = left / l, p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      if (on) { cur.push(p); out.push(cur); } else cur = [p];
      on = !on; l -= left; a = p; left = on ? dash : gap;
      if (on) cur = [p];
    }
    left -= l;
    if (on) cur.push(b);
  }
  if (on && cur.length > 1) out.push(cur);
  return out;
}

const circlePts = (x: number, y: number, r: number, n = 24): XZ[] =>
  Array.from({ length: n }, (_, k) => ({ x: (x + Math.cos((k / n) * Math.PI * 2) * r) * S, z: (y + Math.sin((k / n) * Math.PI * 2) * r) * S }));
const ellipsePts = (x: number, y: number, rx: number, ry: number, n = 32): XZ[] =>
  Array.from({ length: n }, (_, k) => ({ x: (x + Math.cos((k / n) * Math.PI * 2) * rx) * S, z: (y + Math.sin((k / n) * Math.PI * 2) * ry) * S }));

/** A building's frame: `lx` across its front (to your right as you face it from the street), `lz` out towards the street. */
function frameOf(f: Footprint) {
  const Fx = Math.cos(f.facing), Fz = Math.sin(f.facing), Ux = Fz, Uz = -Fx;
  const cx = f.cx * S, cz = f.cy * S, r = Math.atan2(Fx, Fz);
  const at = (lx: number, lz: number): XZ => ({ x: cx + Ux * lx + Fx * lz, z: cz + Uz * lx + Fz * lz });
  const add = (m: Merge, g: THREE.BufferGeometry, lx: number, y: number, lz: number, sx: number, sy: number, sz: number, color: Parameters<Merge['add']>[7], ry = 0, rx = 0, rz = 0) => {
    const p = at(lx, lz);
    m.add(g, p.x, y, p.z, sx, sy, sz, color, r + ry, rx, rz);
  };
  const local = (p: Pt) => ({ lx: (p.x * S - cx) * Ux + (p.y * S - cz) * Uz, lz: (p.x * S - cx) * Fx + (p.y * S - cz) * Fz });
  /** A flat quad facing out of the front (for signs): centre (lx, y), size w × h, `out` m in front of the wall at lz. */
  const board = (m: Merge, lx: number, y: number, lz: number, w: number, h: number, uv: [number, number, number, number], flip = false) => {
    const s = flip ? -1 : 1, p = at(lx, lz);
    const A = V(p.x - Ux * s * w / 2, y - h / 2, p.z - Uz * s * w / 2), B = V(p.x + Ux * s * w / 2, y - h / 2, p.z + Uz * s * w / 2);
    m.quad(A, B, V(B.x, y + h / 2, B.z), V(A.x, y + h / 2, A.z), '#FFFFFF', uv);
  };
  return { Fx, Fz, Ux, Uz, cx, cz, r, hw: f.hw * S, hd: f.hd * S, at, add, local, board };
}
type Frame = ReturnType<typeof frameOf>;

/** The same geometry facing the other way (the underside of an open shell). */
function flipped(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const ng = (g.index ? g.toNonIndexed() : g.clone());
  const p = ng.getAttribute('position') as THREE.BufferAttribute, n = ng.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i += 3) {
    for (const a of [p, n]) {
      const x = a.getX(i + 1), y = a.getY(i + 1), z = a.getZ(i + 1);
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
      a.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return ng;
}

// ----- colours -----
const KERB = '#E2DED4';
const LEAF = ['#4C9748', '#539B4C', '#448C45', '#5AA251'], LEAF_LIGHT = '#69AD58';
const GLASS_DAY = '#9EC6D8', GLASS_NIGHT = '#FFD98A';
const POST = '#3F4448';
/** Lighter spheres for the many small round things. */
const BALL_MID = new THREE.SphereGeometry(1, 12, 8), BALL_LO = new THREE.SphereGeometry(1, 8, 6), BALL_TINY = new THREE.SphereGeometry(1, 6, 4), BALL_PHONE = new THREE.SphereGeometry(1, 7, 5);

/** How tall each kind of building is (most are 4.4). */
const TALL: Record<string, number> = { Market: 4.8, Office: 11.5, Hospital: 8, TownHall: 6.6, Bank: 6, PostOffice: 4.8, Library: 6.2 };

/** What each shop has on its roof, so you can tell them apart from far away. */
function rooftop(m: Merge, F: Frame, kind: string, y: number, color: string) {
  const at = (g: THREE.BufferGeometry, lx: number, dy: number, lz: number, sx: number, sy: number, sz: number, c: string, ry = 0, rx = 0, rz = 0) =>
    F.add(m, g, lx, y + dy, lz, sx, sy, sz, c, ry, rx, rz);
  const z = -F.hd * 0.15;
  const ball = BALL_MID;
  switch (kind) {
    case 'Market': // a big apple
      at(ball, 0, 1.4, z, 1.4, 1.3, 1.4, '#FF5A4E'); at(SHAPES.cyl8, 0, 2.5, z, 0.16, 0.6, 0.16, '#7A4B2A');
      at(ball, 0.35, 2.85, z, 0.45, 0.14, 0.25, '#5CC46A', 0, 0, -0.4); break;
    case 'Bakery': // a round loaf with cuts
      at(blob(2.4, 2.4, 20, 12), 0, 0.7, z, 1.7, 0.8, 1.1, '#E8A45C');
      for (const k of [-0.6, 0, 0.6]) at(SHAPES.cyl8, k, 1.42, z, 0.12, 0.12, 0.9, '#FFE0B0', 0, Math.PI / 2, 0.4); break;
    case 'IceCream': // a cone with two scoops
      at(new THREE.ConeGeometry(0.75, 2.0, 14), 0, 1.0, z, 1, 1, 1, '#E8A45C', 0, Math.PI);
      at(ball, 0, 2.2, z, 0.85, 0.75, 0.85, '#FF8FB1'); at(ball, 0, 2.95, z, 0.7, 0.62, 0.7, '#9FE3C8'); at(ball, 0, 3.6, z, 0.18, 0.18, 0.18, '#E2412F'); break;
    case 'Salon': // a pink hair dryer
      at(SHAPES.cyl12, 0.2, 0, z, 0.4, 1.3, 0.4, '#FF8FB1');
      at(ball, 0, 1.75, z, 1.3, 0.75, 0.75, '#FF8FB1'); at(SHAPES.cyl16, 1.3, 1.75, z - 0.1, 0.9, 0.3, 0.9, '#3B3550', 0, Math.PI / 2);
      at(ball, -1.0, 1.75, z, 0.5, 0.5, 0.5, '#FFFFFF'); break;
    case 'Cafe': // a big teal coffee cup with a saucer
      at(SHAPES.cyl16, 0, 0.15, z, 2.4, 0.2, 2.4, '#FFF4E6');
      at(SHAPES.cyl16, 0, 0.9, z, 1.6, 1.4, 1.6, '#1F8A8A');
      at(SHAPES.torus, 0.95, 0.95, z, 0.45, 0.45, 0.45, '#1F8A8A', Math.PI / 2, Math.PI / 2);
      at(SHAPES.cyl16, 0, 1.62, z, 1.45, 0.06, 1.45, '#6B4226'); break;
    case 'Hospital': // a red cross on a white sign
      at(roundBox(2.8, 2.8, 0.4, 0.3), 0, 0.1, z, 1, 1, 1, '#FFFFFF');
      at(roundBox(0.8, 2.2, 0.5, 0.15), 0, 0.4, z, 1, 1, 1, '#E2412F'); at(roundBox(2.2, 0.8, 0.5, 0.15), 0, 1.1, z, 1, 1, 1, '#E2412F'); break;
    case 'Bank': // a gold coin
      at(SHAPES.cyl24, 0, 1.5, z - 0.2, 2.4, 0.35, 2.4, '#F2C230', 0, Math.PI / 2);
      at(SHAPES.cyl24, 0, 1.5, z - 0.02, 1.7, 0.4, 1.7, '#D9A400', 0, Math.PI / 2); break;
    case 'PostOffice': // an envelope with a stamp
      at(roundBox(2.8, 1.8, 0.3, 0.12), 0, 0.3, z, 1, 1, 1, '#FFFFFF');
      at(roundBox(2.0, 0.18, 0.34, 0.06), 0, 1.45, z, 1, 1, 1, '#D93A2B', 0, 0, 0.42); at(roundBox(2.0, 0.18, 0.34, 0.06), 0, 1.45, z, 1, 1, 1, '#D93A2B', 0, 0, -0.42);
      at(roundBox(0.6, 0.7, 0.36, 0.06), 0.95, 1.55, z, 1, 1, 1, '#3B6FB6'); break;
    case 'TownHall': // a dome, a clock and a flag
      at(ball, 0, 0.1, z, 1.7, 1.5, 1.7, '#E4E9F4'); at(SHAPES.cyl24, 0, 0.8, z + 1.2, 1.0, 0.2, 1.0, '#FFFFFF', 0, Math.PI / 2);
      at(SHAPES.cyl8, 0, 1.4, z, 0.1, 2.0, 0.1, '#7D838F'); at(roundBox(1.1, 0.65, 0.06, 0.02), 0.6, 3.0, z, 1, 1, 1, '#3B6FB6'); break;
    case 'Office': // an aerial with a blinking light
      at(SHAPES.cyl8, 0, 0, z, 0.14, 3.0, 0.14, '#9AA1AD'); at(ball, 0, 3.1, z, 0.25, 0.25, 0.25, '#E2412F');
      at(roundBox(2.4, 0.8, 1.6, 0.2), 1.2, 0, z + 1.4, 1, 1, 1, '#C9CED6'); break;
    case 'Garage': // a big tyre
      at(SHAPES.torus, 0, 1.45, z, 1.15, 1.15, 1.9, '#2B2118', 0, Math.PI / 2); at(ball, 0, 1.45, z, 0.5, 0.5, 0.3, '#C9CED6'); break;
    case 'Library': { // a big open book, its pages in a V, with a red ribbon
      const page = roundBox(1.5, 2.0, 0.16, 0.06), cover = roundBox(1.62, 2.2, 0.14, 0.06);
      for (const sd of [-1, 1]) {
        at(cover, sd * 0.76, 0.2, z + 0.12, 1, 1, 1, color, -sd * 0.38);
        at(page, sd * 0.72, 0.32, z + 0.26, 1, 1, 1, '#FFFDF2', -sd * 0.38);
        for (const ly of [0.8, 1.2, 1.6]) at(roundBox(1.0, 0.09, 0.04, 0.02), sd * 0.74, ly, z + 0.38, 1, 1, 1, '#9A8A7A', -sd * 0.38);
      }
      at(roundBox(0.2, 1.1, 0.05, 0.02), 0, -0.55, z + 0.62, 1, 1, 1, '#E2412F'); break;
    }
    case 'Homes': { // a big comfy armchair
      at(roundBox(2.6, 0.9, 1.8, 0.3), 0, 0, z, 1, 1, 1, color);
      at(roundBox(2.6, 1.7, 0.5, 0.25), 0, 0.5, z - 0.65, 1, 1, 1, color);
      for (const sd of [-1, 1]) at(roundBox(0.5, 1.2, 1.8, 0.22), sd * 1.15, 0.5, z, 1, 1, 1, mix(color, '#FFFFFF', 0.15));
      at(roundBox(1.6, 0.3, 1.1, 0.14), 0, 0.9, z + 0.15, 1, 1, 1, '#FFF1E6');
      at(roundBox(0.7, 0.6, 0.25, 0.12), -0.3, 1.25, z - 0.2, 1, 1, 1, '#FFD45C', 0.2); break;
    }
    case 'Beach': // a striped beach umbrella
      at(SHAPES.cyl8, 0, 0, z, 0.12, 2.6, 0.12, '#FFFFFF');
      at(new THREE.ConeGeometry(1.6, 0.8, 12), 0, 2.7, z, 1, 1, 1, '#F2C230');
      at(new THREE.ConeGeometry(1.0, 0.55, 12), 0, 2.86, z, 1, 1, 1, '#E2412F'); break;
    case 'Taxi': // a TAXI roof sign
      at(roundBox(2.8, 1.0, 0.9, 0.2), 0, 0.4, z, 1, 1, 1, '#FFC21A');
      at(roundBox(2.4, 0.5, 0.95, 0.1), 0, 0.65, z, 1, 1, 1, '#2B2118');
      for (const k of [-0.9, -0.3, 0.3, 0.9]) at(roundBox(0.32, 0.32, 1.0, 0.04), k, 0.74, z, 1, 1, 1, '#FFE89A'); break;
    case 'Pets': { // a big paw
      at(ball, 0, 1.0, z, 1.0, 0.8, 0.35, color);
      for (const [x, y] of [[-0.95, 1.95], [-0.35, 2.3], [0.35, 2.3], [0.95, 1.95]]) at(ball, x, y, z, 0.32, 0.38, 0.3, color);
      break;
    }
    case 'Gas': // a green fuel drop
      at(ball, 0, 1.3, z, 1.05, 1.1, 0.8, '#2F8F46'); at(new THREE.ConeGeometry(0.8, 1.3, 14), 0, 2.6, z, 1, 0.9, 0.62, '#2F8F46');
      at(ball, -0.35, 1.5, z + 0.55, 0.22, 0.3, 0.1, '#FFFFFF'); break;
    default:
      at(ball, 0, 1.2, z, 1, 1, 1, color);
  }
}

/** The library's front: white columns holding up its awning like a porch, steps to the door, a triangle on top. */
function libraryFront(m: Merge, F: Frame, W: number, D: number, H: number, door: number, color: string) {
  for (const k of [-0.44, -0.2, 0.2, 0.44]) {
    const x = k * W;
    if (Math.abs(x - door) < 1.1) continue;
    F.add(m, SHAPES.cyl12, x, 0.2, D / 2 + 0.9, 0.42, 2.55, 0.42, '#FBF7EE');
    F.add(m, roundBox(0.62, 0.22, 0.62, 0.06), x, 0, D / 2 + 0.9, 1, 1, 1, '#E4DCCB');
  }
  F.add(m, roundBox(W * 0.94, 0.2, 1.4, 0.06), 0, 0, D / 2 + 0.7, 1, 1, 1, '#E4DCCB');
  F.add(m, roundBox(W * 0.9, 0.2, 1.0, 0.06), 0, 0.18, D / 2 + 0.5, 1, 1, 1, '#EFE8DA');
  // the pediment: a white triangle along the top of the front, with the library's colour inside
  const tri = new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2);
  F.add(m, tri, 0, H + 0.45, D / 2 - 0.25, W * 0.56, 1.3, 0.5, '#FBF7EE');
  F.add(m, tri, 0, H + 0.5, D / 2 - 0.02, W * 0.42, 0.95, 0.1, color);
}

export function buildTown(weather: DriveWeather, lowPower: boolean): Town3D {
  const T = TOWN;
  const night = weather === 'night';
  /** lit windows and glowing lamps: at night and at sunset */
  const lit = night || weather === 'dusk';
  const R = rng(T.seed + 17);
  const group = new THREE.Group();
  const walls: Wall[] = [];
  const realShadows = !lowPower;

  // ===== the ground: one mesh, drawn first and in order (later layers paint over earlier ones) =====
  const ground = new Merge();
  const hwyish = (k: string) => k === 'highway' || k === 'ramp';
  const hwHw = T.edges.find((e) => e.kind === 'highway')?.hw ?? 70;
  // the beach along the coast (the sea is laid over its seaward half below)
  if (T.coast.length) ground.ribbon(T.coast.map(W2), -55 * S, 55 * S, 0, '#F2E2B0');
  // the Coast Road carrying on past the edge of the map: its verges
  for (const t of T.tails) ground.ribbon(t.map(W2), -(hwHw + T.walk) * S, (hwHw + T.walk) * S, 0, PAL.grassDark);
  // verges of the highway, pavements of the streets (with round corners where they meet)
  for (const e of T.edges) if (hwyish(e.kind)) ground.ribbon(e.pts.map(W2), -(e.hw + T.walk) * S, (e.hw + T.walk) * S, 0, PAL.grassDark);
  for (const e of T.edges) if (!hwyish(e.kind)) ground.ribbon(e.pts.map(W2), -(e.hw + T.walk) * S, (e.hw + T.walk) * S, 0, PAL.walk);
  for (const n of T.nodes) {
    const es = n.adj.map((a) => T.edges[a.edge]);
    const street = es.filter((e) => !hwyish(e.kind));
    if (street.length) ground.flat(circlePts(n.x, n.y, Math.max(...street.map((e) => e.hw)) + T.walk, 20), 0, PAL.walk);
  }
  for (const f of T.walkFillets) ground.flat(filletPts(f), 0, PAL.walk);
  // the turning heads at the ends of the closes
  for (const c of T.bulbs) ground.flat(circlePts(c.x, c.y, c.r + T.walk, 32), 0, PAL.walk);
  // garden paths from each door to the pavement
  const pathTo = (door: Pt, facing: number, edge: number, w: number) => {
    const e = T.edges[edge];
    const d = projectOn(e.pts, door).d - (e.hw + T.walk) + 2;
    if (d <= 0) return;
    const fx = Math.cos(facing), fy = Math.sin(facing), ux = -fy, uy = fx;
    const P = (a: number, b: number): XZ => ({ x: (door.x + fx * a + ux * b) * S, z: (door.y + fy * a + uy * b) * S });
    ground.flat([P(0, -w), P(d, -w), P(d, w), P(0, w)], 0, PAL.walk);
  };
  for (const h of T.houses) pathTo(h.door, h.facing, h.edge, 6);
  for (const s of T.shops) pathTo(s.door, s.facing, s.edge, 14);
  // paving in front of each shop, from its parking bay up to the door
  const BP = (b: Bay, u: number, v: number) => W2(bayPt(b, u, v));
  for (const s of T.shops) { const b = s.bay, l = b.hl + 4; ground.flat([BP(b, -l, 0), BP(b, l, 0), BP(b, l, 32), BP(b, -l, 32)], 0, PAL.walk); }
  // the park, the school's field (track and pitch), the car park, the orchard's meadow
  for (const c of T.park) ground.flat(circlePts(c.x, c.y, c.r, 40), 0, PAL.meadow);
  const O = T.orchard;
  ground.flat([{ x: O.x * S, z: O.y * S }, { x: (O.x + O.w) * S, z: O.y * S }, { x: (O.x + O.w) * S, z: (O.y + O.h) * S }, { x: O.x * S, z: (O.y + O.h) * S }], 0, PAL.meadow);
  const Fd = T.field;
  ground.flat(ellipsePts(Fd.x, Fd.y, Fd.rx, Fd.ry, 40), 0, '#B5654E');
  ground.flat(ellipsePts(Fd.x, Fd.y, Fd.rx - 16, Fd.ry - 16, 40), 0, '#6EAF4E');
  const cp = frameOf(T.carPark);
  const cpPts = [cp.at(-cp.hw, -cp.hd), cp.at(cp.hw, -cp.hd), cp.at(cp.hw, cp.hd), cp.at(-cp.hw, cp.hd)];
  ground.flat(cpPts, 0, '#7F8489');
  // its driveway across the pavement, and white lines: bays along the back, a big P in the middle
  const lotOf = carParkLot(T);
  if (lotOf) {
    const D = frameOf(lotOf.drive);
    ground.flat([D.at(-D.hw, -D.hd), D.at(D.hw, -D.hd), D.at(D.hw, D.hd), D.at(-D.hw, D.hd)], 0, '#7F8489');
    for (let k = -3; k <= 2; k++) { const x = (k + 0.5) * 2.2; ground.flat([cp.at(x - 0.07, -cp.hd + 0.4), cp.at(x + 0.07, -cp.hd + 0.4), cp.at(x + 0.07, -cp.hd + 4.4), cp.at(x - 0.07, -cp.hd + 4.4)], 0, '#FFFFFF'); }
    const L = frameOf(lotOf.lot), bar = (x0: number, z0: number, x1: number, z1: number) => ground.flat([L.at(x0, z0), L.at(x1, z0), L.at(x1, z1), L.at(x0, z1)], 0, '#FFFFFF');
    bar(-1.2, -1.6, -0.75, 1.6); bar(-0.75, 1.15, 0.6, 1.6); bar(-0.75, -0.1, 0.6, 0.35); bar(0.6, -0.1, 1.05, 1.6);
  }
  // the roads: streets, the highway, the roundabout rings, round junctions and kerb corners
  for (const e of T.edges) ground.ribbon(e.pts.map(W2), -e.hw * S, e.hw * S, 0, e.kind === 'highway' ? PAL.highway : PAL.road);
  for (const n of T.nodes) {
    const es = n.adj.map((a) => T.edges[a.edge]);
    if (!es.length) continue;
    const hw = Math.max(...es.map((e) => e.hw));
    ground.flat(circlePts(n.x, n.y, hw, 20), 0, es.some((e) => e.kind === 'highway') ? PAL.highway : PAL.road);
  }
  for (const f of T.fillets) ground.flat(filletPts(f), 0, PAL.road);
  for (const c of T.bulbs) ground.flat(circlePts(c.x, c.y, c.r, 32), 0, PAL.road);
  for (const t of T.tails) {
    ground.ribbon(t.map(W2), -hwHw * S, hwHw * S, 0, PAL.highway);
    for (const sd of [-1, 1]) for (const d of dashes(offset(t, sd * 33), 22, 26)) ground.ribbon(d.map(W2), -0.14, 0.14, 0, '#FFFFFF');
  }
  // the parking bays: lay-bys cut into the pavement in front of the shops
  for (const s of T.shops) ground.flat(bayOutline(s.bay, 3).map(W2), 0, PAL.road);
  // markings: dashed lines down two-way streets, lane lines on the highway, bays in the car park, lines on the pitch
  for (const e of T.edges) {
    if (e.kind === 'highway' || e.oneway) continue;
    const mid = trimmed(e.pts, e.kind === 'ramp' ? 60 : 56);
    if (mid.length < 2) continue;
    for (const d of dashes(mid, 16, 18)) ground.ribbon(d.map(W2), -0.16, 0.16, 0, PAL.line);
  }
  for (const e of T.edges) if (e.kind === 'highway') for (const s of [-1, 1]) {
    for (const d of dashes(offset(e.pts, s * 33), 22, 26)) ground.ribbon(d.map(W2), -0.14, 0.14, 0, '#FFFFFF');
    ground.ribbon(offset(e.pts, s * (e.hw - 6)).map(W2), -0.12, 0.12, 0, '#FFFFFF');
  }
  // stop lines at the traffic lights, across the lane coming in
  for (const sg of signalsOf(T)) for (const ap of sg.approaches) {
    const rx = -ap.uy, ry = ap.ux;
    ground.ribbon([W2({ x: ap.x + rx * 2, y: ap.y + ry * 2 }), W2({ x: ap.x + rx * (ap.hw - 3), y: ap.y + ry * (ap.hw - 3) })], -0.22, 0.22, 0, '#FFFFFF');
  }
  // each bay: a white box and a big P that reads from the road (its top towards the shop)
  for (const s of T.shops) {
    const b = s.bay, { u, v } = bayBox(b), w = 0.13;
    for (const [p0, p1] of [[[-u, -v], [u, -v]], [[u, -v], [u, v]], [[u, v], [-u, v]], [[-u, v], [-u, -v]]] as const) ground.ribbon([BP(b, p0[0], p0[1]), BP(b, p1[0], p1[1])], -w, w, 0, '#FFFFFF');
    // the letter, drawn with its right towards -u and its top towards +v
    const L = (x: number, y: number) => BP(b, -x, y);
    ground.ribbon([L(-3.5, -7), L(-3.5, 7.2)], -0.2, 0.2, 0, '#FFFFFF');
    const bowl = [L(-3.5, 7)];
    for (let k = 0; k <= 10; k++) { const t = Math.PI / 2 - (Math.PI * k) / 10; bowl.push(L(1 + Math.cos(t) * 3.6, 3.4 + Math.sin(t) * 3.6)); }
    bowl.push(L(-3.5, -0.2));
    ground.ribbon(bowl, -0.2, 0.2, 0, '#FFFFFF');
  }
  for (let k = -2; k <= 2; k++) {
    const a = cp.at(k * 2.2, -cp.hd + 0.8), b = cp.at(k * 2.2, -cp.hd + 4.2);
    ground.ribbon([a, b], -0.1, 0.1, 0, '#FFFFFF');
  }
  ground.ribbon([{ x: Fd.x * S, z: (Fd.y - Fd.ry + 18) * S }, { x: Fd.x * S, z: (Fd.y + Fd.ry - 18) * S }], -0.15, 0.15, 0, '#FFFFFF');
  for (let k = 0; k < 24; k++) {
    const a0 = (k / 24) * Math.PI * 2, a1 = ((k + 1) / 24) * Math.PI * 2;
    ground.ribbon([{ x: (Fd.x + Math.cos(a0) * 22) * S, z: (Fd.y + Math.sin(a0) * 22) * S }, { x: (Fd.x + Math.cos(a1) * 22) * S, z: (Fd.y + Math.sin(a1) * 22) * S }], -0.15, 0.15, 0, '#FFFFFF');
  }
  // the pond: a sandy rim, water, a bright patch
  const Pd = T.pond;
  ground.flat(ellipsePts(Pd.x, Pd.y, Pd.rx + 8, Pd.ry + 8), 0, PAL.walk);
  ground.flat(ellipsePts(Pd.x, Pd.y, Pd.rx, Pd.ry), 0, PAL.water);
  ground.flat(ellipsePts(Pd.x - 22, Pd.y - 16, Pd.rx * 0.45, Pd.ry * 0.3, 20), 0, PAL.waterLight);
  const groundMesh = new THREE.Mesh(ground.build(), toon({ depthWrite: false }));
  groundMesh.renderOrder = -5;
  groundMesh.receiveShadow = realShadows;
  group.add(groundMesh);

  // the sea: one flat sheet beyond the coast line, over the seaward half of the beach
  if (T.sea.length) {
    const shape = new THREE.Shape(T.sea.map((p) => new THREE.Vector2(p.x * S, p.y * S)));
    const g = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
    const sea = new THREE.Mesh(g, toon({ vertexColors: false, color: night ? '#2A4E7A' : '#5BB8E0', depthWrite: false, side: THREE.DoubleSide }));
    sea.renderOrder = -4.9;
    sea.receiveShadow = realShadows;
    group.add(sea);
    // a line of surf along the sand
    const foam = new Merge();
    foam.ribbon(T.coast.map(W2), -0.6, 0.6, 0, '#FFFFFF');
    const fm = new THREE.Mesh(foam.build(), toon({ depthWrite: false, transparent: true, opacity: 0.7 }));
    fm.renderOrder = -4.8;
    group.add(fm);
  }

  // the grass all round: a big field with soft patches of lighter and darker green
  {
    const N = 40, size = 1700, g = new THREE.PlaneGeometry(size, size, N, N).rotateX(-Math.PI / 2).translate(T.w * S / 2, 0, T.h * S / 2);
    const pos = g.getAttribute('position');
    const col = new Float32Array(pos.count * 3), c = new THREE.Color(), a = new THREE.Color(PAL.grass), b = new THREE.Color('#8CBF65'), d = new THREE.Color('#68A34B');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const n = Math.sin(x * 0.031 + Math.sin(z * 0.017) * 2) * Math.cos(z * 0.027 - x * 0.011);
      c.copy(a).lerp(n > 0 ? b : d, Math.min(1, Math.abs(n)) * 0.55);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const grass = new THREE.Mesh(g, toon({ depthWrite: false }));
    grass.renderOrder = -6;
    grass.receiveShadow = realShadows;
    group.add(grass);
  }

  // ===== solid things, in tiles =====
  const TX = 5, TZ = 4;
  const tiles: Merge[] = Array.from({ length: TX * TZ }, () => new Merge());
  const tileAt = (x: number, z: number) => {
    const i = Math.max(0, Math.min(TX - 1, Math.floor((x / (T.w * S)) * TX))), j = Math.max(0, Math.min(TZ - 1, Math.floor((z / (T.h * S)) * TZ)));
    return tiles[j * TX + i];
  };
  const glass = new Merge(), glow = new Merge(), signs = new Merge(true), shade = new Merge(true);
  const glassC = lit ? GLASS_NIGHT : GLASS_DAY;
  const atlas = new LabelAtlas(1024);
  const blobShadow = (x: number, z: number, rx: number, rz: number, a = 0) => {
    if (realShadows) return;
    const c = Math.cos(a), s = Math.sin(a);
    const P = (u: number, v: number) => V(x + c * u - s * v, 0, z + s * u + c * v);
    shade.quad(P(-rx, rz), P(rx, rz), P(rx, -rz), P(-rx, -rz), '#FFFFFF', [0, 0, 1, 1]);
  };

  // --- kerbs: round white kerbs along every edge of the drivable area (not round the park, not on the highway) ---
  {
    const runs: Pt[][] = [];
    const inPark = (p: Pt) => T.park.some((c) => Math.hypot(p.x - c.x, p.y - c.y) < c.r + 3);
    const keep = (p: Pt) => roadSD(T, p.x, p.y).d > -0.8 && !inPark(p);
    const collect = (pts: Pt[]) => {
      let run: Pt[] = [];
      for (const p of pts) {
        if (keep(p)) run.push(p);
        else { if (run.length > 1) runs.push(run); run = []; }
      }
      if (run.length > 1) runs.push(run);
    };
    for (const e of T.edges) for (const s of [-1, 1]) collect(offset(resample(e.pts, 4), s * e.hw));
    for (const f of T.fillets) collect(filletArc(f));
    for (const s of T.shops) collect(bayOutline(s.bay, 4));
    // round the car park and its driveway
    const lots = carParkLot(T);
    if (lots) for (const f of [lots.lot, lots.drive]) {
      const ux = Math.cos(f.facing), uy = Math.sin(f.facing), c = (lx: number, lz: number): Pt => ({ x: f.cx + ux * lz - uy * lx, y: f.cy + uy * lz + ux * lx });
      const corners = [c(-f.hw, -f.hd), c(f.hw, -f.hd), c(f.hw, f.hd), c(-f.hw, f.hd), c(-f.hw, -f.hd)];
      const pts: Pt[] = [];
      for (let i = 1; i < corners.length; i++) {
        const a = corners[i - 1], b = corners[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 4));
        for (let k = 0; k < n; k++) pts.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
      }
      const k0 = pts.findIndex((p) => !keep(p));
      if (k0 >= 0) collect([...pts.slice(k0), ...pts.slice(0, k0 + 1)]);
    }
    for (const c of T.bulbs) {
      const m = Math.ceil((c.r * Math.PI * 2) / 4);
      const pts = Array.from({ length: m + 1 }, (_, k) => ({ x: c.x + Math.cos((k / m) * Math.PI * 2) * c.r, y: c.y + Math.sin((k / m) * Math.PI * 2) * c.r }));
      const k0 = pts.findIndex((p) => !keep(p));
      collect(k0 < 0 ? pts : [...pts.slice(k0), ...pts.slice(1, k0 + 1)]);
    }
    for (const n of T.nodes) {
      const es = n.adj.map((a) => T.edges[a.edge]);
      if (es.length < 2) continue;
      const hw = Math.max(...es.map((e) => e.hw)), m = Math.ceil((hw * Math.PI * 2) / 4);
      const pts = Array.from({ length: m + 1 }, (_, k) => ({ x: n.x + Math.cos((k / m) * Math.PI * 2) * hw, y: n.y + Math.sin((k / m) * Math.PI * 2) * hw }));
      // start where it's inside another road so a run doesn't wrap round the start
      const k0 = pts.findIndex((p) => !keep(p));
      if (k0 < 0) continue;
      collect([...pts.slice(k0), ...pts.slice(1, k0 + 1)]);
    }
    const prof: [number, number][] = lowPower ? [[-0.03, 0], [0.02, 0.13], [0.2, 0.14], [0.3, 0]] : [[-0.03, 0], [0, 0.1], [0.07, 0.15], [0.17, 0.15], [0.26, 0.08], [0.3, 0]];
    for (const run of runs) {
      const pts = simplify(run, lowPower ? 0.6 : 0.35);
      // across + must point off the road
      const i = Math.floor(pts.length / 2), a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], p = pts[i];
      const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
      const out = roadSD(T, p.x + (dy / l) * 2, p.y - (dx / l) * 2).d > 0;
      const path = (out ? pts : [...pts].reverse()).map(W2);
      sweep(tileAt(path[0].x, path[0].z), path, prof, KERB);
    }
  }

  // --- the highway: a coral median barrier with round ends, white rails along the outside ---
  for (const b of [...T.barriers, ...T.tails.map((pts) => ({ pts, r: T.barriers[0]?.r ?? 6 }))]) {
    const path = simplify(b.pts, 0.4).map(W2), w = b.r * S + 0.05;
    const m = tileAt(path[0].x, path[0].z);
    sweep(m, path, [[-w, 0], [-w * 0.9, 0.45], [-w * 0.6, 0.78], [0, 0.9], [w * 0.6, 0.78], [w * 0.9, 0.45], [w, 0]], PAL.barrier);
    sweep(m, path, [[-w * 0.62, 0.8], [0, 0.93], [w * 0.62, 0.8]], '#FFFFFF', 0.005);
    for (const q of [path[0], path[path.length - 1]]) m.add(SHAPES.ball, q.x, 0, q.z, w * 1.05, 0.92, w * 1.05, PAL.barrier);
  }
  for (const run of guardRails()) {
    const pts = simplify(run, 0.4), path = pts.map(W2);
    if (path.length < 2) continue;
    const m = tileAt(path[0].x, path[0].z);
    sweep(m, path, [[-0.07, 0.42], [-0.09, 0.56], [0, 0.68], [0.09, 0.56], [0.07, 0.42]], '#FFFFFF');
    for (const p of resample(run, 60)) { const q = W2(p); m.add(SHAPES.cyl6, q.x, 0, q.z, 0.16, 0.62, 0.16, PAL.barrier); }
  }

  // --- roundabout islands: a round kerb, grass, flowers and something in the middle ---
  T.roundabouts.forEach((Rb, idx) => {
    const x = Rb.x * S, z = Rb.y * S, r = Rb.island * S, m = tileAt(x, z);
    m.add(SHAPES.cyl24, x, 0, z, r * 2, 0.32, r * 2, KERB);
    m.add(SHAPES.cyl24, x, 0, z, r * 2 - 0.5, 0.36, r * 2 - 0.5, PAL.island);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      m.add(BALL_TINY, x + Math.cos(a) * r * 0.72, 0.42, z + Math.sin(a) * r * 0.72, 0.3, 0.22, 0.3, k % 2 ? '#FF8FB1' : '#FFD45C');
    }
    if (idx % 3 === 0) {
      // a fountain: three round basins and a spout
      m.add(SHAPES.cyl24, x, 0.3, z, 4.6, 0.6, 4.6, KERB);
      glass.add(SHAPES.cyl24, x, 0.3, z, 4.0, 0.66, 4.0, '#7FD6FF');
      m.add(SHAPES.cyl12, x, 0.9, z, 0.6, 1.4, 0.6, KERB);
      m.add(blob(2, 2.4, 20, 10), x, 2.3, z, 1.3, 0.3, 1.3, KERB);
      for (let k = 0; k < 5; k++) m.add(SHAPES.ballLo, x + Math.cos(k * 1.26) * 0.6, 2.7 + (k % 2) * 0.25, z + Math.sin(k * 1.26) * 0.6, 0.35, 0.35, 0.35, '#BDEBFF');
      m.add(SHAPES.ball, x, 3.1, z, 0.42, 0.5, 0.42, '#DDF6FF');
    } else if (idx % 3 === 1) {
      // a big round tree
      m.add(SHAPES.cyl8, x, 0.3, z, 0.9, 2.6, 0.9, PAL.trunk);
      m.add(SHAPES.ball, x, 4.4, z, 2.9, 2.6, 2.9, PAL.tree);
      m.add(SHAPES.ball, x - 1.2, 5.6, z - 0.8, 1.7, 1.5, 1.7, LEAF_LIGHT);
    } else {
      // a giant pizza slice on a plinth
      m.add(SHAPES.cyl16, x, 0.3, z, 2.4, 0.9, 2.4, KERB);
      const wedge = new THREE.CylinderGeometry(3.2, 3.2, 0.5, 10, 1, false, -Math.PI / 8, Math.PI / 4).translate(0, 0.25, 0);
      m.add(wedge, x, 1.1, z, 1, 1, 1, '#FFD45C', 0.6, -0.9, 0);
      for (const [u, v] of [[0.6, 1.4], [-0.5, 2.0], [0.2, 2.6]]) m.add(SHAPES.ballLo, x + Math.sin(0.6) * v + Math.cos(0.6) * u, 1.6 + v * 0.75, z + Math.cos(0.6) * v * 0.62 - Math.sin(0.6) * u, 0.4, 0.4, 0.15, '#FF5A4E', 0.6, -0.9);
    }
    walls.push({ cx: x, cz: z, ux: 1, uz: 0, hw: r, hd: r, h: 1.2 });
  });

  // --- houses ---
  for (const h of T.houses) house(h);
  function house(h: House) {
    const F = frameOf(h), r = rng(hashStr(h.id));
    const m = tileAt(F.cx, F.cz);
    const W = F.hw * 2 * 0.96, D = F.hd * 2 * 0.96;
    // the same kind of house as you walk round inside: a tall block of flats, an L, a U, or a plain box
    const plan = planFor(h.id);
    const two = plan.floors > 1 || r() < 0.2, H = two ? 5.4 : 3.3;
    const style = plan.id === 'flat' ? 3 : plan.id === 'family' ? 4 : plan.id === 'manor' ? 5 : Math.min(W, D) > 7.4 && Math.abs(W - D) < 2.4 && plan.floors === 1 && r() < 0.5 ? 2 : r() < 0.55 ? 0 : 1;
    const door = F.local(h.door).lx, doorC = (r(), mix(houseStyle(h.id).door, '#3A2E2A', 0.2));   // the same door as when you walk up to it
    let roofTop = H;
    let front = D / 2;
    // round windows with cream frames
    const win = (lx: number, y: number, lz: number, side: 0 | 1 | -1) => {
      const rx = side ? 0 : Math.PI / 2, rz = side ? Math.PI / 2 : 0;
      const sx = side ? side : 0;
      F.add(m, lowPower ? SHAPES.cyl12 : SHAPES.cyl16, lx + sx * -0.05, y, lz - (side ? 0 : 0.05), 1.15, 0.16, 1.15, KERB, 0, rx, rz);
      F.add(glass, lowPower ? SHAPES.cyl12 : SHAPES.cyl16, lx, y, lz, 0.86, 0.2, 0.86, glassC, 0, rx, rz);
    };
    // a loaf roof (half a cylinder) over a block
    const loafOver = (lx: number, lz: number, w: number, d: number, y: number) => {
      const rh = Math.min(2.2, d * 0.36);
      F.add(m, SHAPES.loaf, lx, y - 0.05, lz, w * 1.06, rh * 2, d * 1.12, h.color);
      return y + rh;
    };
    if (style === 3) {
      // a block of flats: floors of square windows, a few balconies, a flat roof, glass doors at the bottom
      const storeys = plan.flat?.storeys ?? 4, fh = 2.7, top = storeys * fh + 0.3;
      F.add(m, roundBox(W, top, D, 0.3, 2), 0, 0, 0, 1, 1, 1, h.wall);
      F.add(m, roundBox(W * 1.03, 0.4, D * 1.03, 0.15, 1), 0, top - 0.05, 0, 1, 1, 1, h.color);
      F.add(m, SHAPES.box, W * 0.25, top + 0.3, -D * 0.15, 1.8, 1.0, 1.8, KERB);
      const n = Math.max(2, Math.floor(W / 2.3)), step = W / n;
      for (let k = 0; k < storeys; k++) {
        const y = k * fh;
        if (k) F.add(m, SHAPES.box, 0, y - 0.08, D / 2 + 0.02, W * 1.0, 0.16, 0.1, h.trim);
        for (let i = 0; i < n; i++) {
          const lx = -W / 2 + (i + 0.5) * step;
          if (!k && Math.abs(lx - door) < 1.4) continue;
          F.add(m, SHAPES.box, lx, y + 0.85, D / 2, 1.2, 1.3, 0.12, KERB);
          F.add(glass, SHAPES.box, lx, y + 0.95, D / 2 + 0.04, 0.95, 1.1, 0.1, glassC);
          if (k && (i * 7 + k * 3 + hashStr(h.id)) % 4 === 0) {
            F.add(m, SHAPES.box, lx, y - 0.02, D / 2 + 0.45, 1.8, 0.14, 0.9, KERB);
            F.add(glass, SHAPES.box, lx, y + 0.12, D / 2 + 0.88, 1.8, 0.8, 0.06, glassC);
          }
        }
        if (!lowPower) for (const sd of [-1, 1]) F.add(glass, SHAPES.box, sd * (W / 2 + 0.03), y + 0.95, 0, 0.08, 1.1, 0.95, glassC);
      }
      // glass doors under a canopy
      F.add(m, roundBox(2.2, 2.6, 0.2, 0.1, 1), door, 0, D / 2, 1, 1, 1, KERB);
      F.add(glass, roundBox(1.9, 2.4, 0.24, 0.08, 1), door, 0, D / 2, 1, 1, 1, glassC);
      F.add(m, roundBox(3, 0.18, 1.4, 0.08, 1), door, 2.7, D / 2 + 0.6, 1, 1, 1, h.color);
      roofTop = top + 1.3;
    } else if (style === 4 || style === 5) {
      // an L (a two-floor house and a one-floor wing set back) or a U (two wings and a middle set back)
      const parts: { x0: number; x1: number; d: number; h: number }[] = [];
      if (style === 4) {
        const wm = W * 0.62, left = door - (-W / 2) < wm - 0.8;
        const mx0 = left ? -W / 2 : W / 2 - wm;
        parts.push({ x0: mx0, x1: mx0 + wm, d: D, h: 5.4 }, left ? { x0: mx0 + wm, x1: W / 2, d: D * 0.62, h: 3.3 } : { x0: -W / 2, x1: mx0, d: D * 0.62, h: 3.3 });
      } else {
        const ww = W * 0.3;
        parts.push({ x0: -W / 2, x1: -W / 2 + ww, d: D, h: 5.6 }, { x0: -W / 2 + ww, x1: W / 2 - ww, d: D * 0.72, h: 5.6 }, { x0: W / 2 - ww, x1: W / 2, d: D, h: 5.6 });
      }
      let top = 0;
      for (const p of parts) {
        const w = p.x1 - p.x0, lx = (p.x0 + p.x1) / 2, lz = -D / 2 + p.d / 2, fz = -D / 2 + p.d;
        F.add(m, roundBox(w, p.h, p.d, 0.45, 2), lx, 0, lz, 1, 1, 1, h.wall);
        top = Math.max(top, loafOver(lx, lz, w, p.d, p.h));
        const nw = w > 4.5 ? [-w * 0.24, w * 0.24] : [0];
        for (const dx of nw) {
          if (Math.abs(lx + dx - door) > 1.3) win(lx + dx, 1.55, fz - 0.02, 0);
          if (p.h > 4) win(lx + dx, 3.9, fz - 0.02, 0);
        }
        if (door >= p.x0 && door <= p.x1) front = fz;
      }
      // a U: a little round pond in the courtyard
      if (style === 5) F.add(m, SHAPES.cyl16, door > 0 ? door - 1.8 : door + 1.8, 0, D / 2 - D * 0.14, 1.4, 0.3, 1.4, '#7FD6FF');
      roofTop = top;
    } else if (style === 2) {
      // a round cottage with a cone roof
      const rad = Math.min(W, D) / 2;
      front = rad;
      F.add(m, SHAPES.cyl24, 0, 0, 0, rad * 2, H, rad * 2, h.wall);
      F.add(m, SHAPES.cone16, 0, H - 0.1, 0, rad * 2.35, rad * 1.5, rad * 2.35, h.color);
      F.add(m, BALL_LO, 0, H + rad * 1.45, 0, 0.35, 0.35, 0.35, h.trim);
      roofTop = H + rad * 1.5;
    } else {
      F.add(m, roundBox(W, H, D, 0.55, 2), 0, 0, 0, 1, 1, 1, h.wall);
      if (style === 0) {
        // a loaf roof: half a cylinder along the front
        const rh = D * 0.42;
        F.add(m, SHAPES.loaf, 0, H - 0.05, 0, W * 1.06, rh * 2, D * 1.12, h.color);
        roofTop = H + rh;
      } else {
        // a soft pillow roof
        const rh = Math.min(2.2, D * 0.28);
        F.add(m, blob(3.4, 2.2, lowPower ? 16 : 22, lowPower ? 8 : 12), 0, H - 0.1, 0, W / 2 * 1.06, rh, D / 2 * 1.06, (_x, y) => (y > 0.82 ? mix(h.color, '#FFFFFF', 0.2) : h.color));
        roofTop = H + rh;
      }
      // a round chimney
      F.add(m, SHAPES.cyl12, W * 0.28, H, -D * 0.14, 0.7, roofTop - H + 0.5, 0.7, h.trim);
      F.add(m, SHAPES.cyl12, W * 0.28, roofTop + 0.45, -D * 0.14, 0.86, 0.22, 0.86, KERB);
    }
    // a door with a round top, a knob and a step (a block of flats has its glass doors)
    if (style !== 3) {
      F.add(m, roundBox(1.1, 1.9, 0.2, 0.08, 1), door, 0, front, 1, 1, 1, doorC);
      F.add(m, SHAPES.cyl16, door, 1.9, front - 0.1, 1.1, 0.2, 1.1, doorC, 0, Math.PI / 2);
      F.add(m, BALL_TINY, door + 0.32, 1.0, front + 0.12, 0.07, 0.07, 0.07, '#FFD45C');
      F.add(m, roundBox(1.6, 0.14, 0.8, 0.06, 1), door, 0, front + 0.3, 1, 1, 1, KERB);
    }
    // two round windows on each floor at the front, one on each side
    const room = style === 2 ? Math.min(W, D) * 0.3 : W * 0.3;
    if (style < 3) {
      for (const lx of [-room, room]) if (Math.abs(lx - door) > 1.3) win(lx, 1.55, front - 0.02, 0);
      if (two && style !== 2) for (const lx of [-room, 0, room]) win(lx, 3.9, front - 0.02, 0);
      if (style !== 2 && !lowPower) for (const s of [-1, 1] as const) { const x = s * (W / 2 - 0.02); win(x, 1.55, -0.2, s); if (two) win(x, 3.9, -0.2, s); }
    }
    // a balcony upstairs, with a railing and flowers (the same one you can walk out onto inside)
    const bal = plan.balcony;
    if (bal && bal.face === 's' && two && style !== 3 && style !== 2) {
      const pw = plan.bounds.x1 - plan.bounds.x0, bw = Math.min(2.8, W * 0.42), bd = 1.1, y = 2.65;
      const bx = Math.max(-W / 2 + bw / 2 + 0.2, Math.min(W / 2 - bw / 2 - 0.2, door + ((bal.box.x0 + bal.box.x1) / 2) * (W / pw)));
      F.add(m, roundBox(bw, 0.18, bd, 0.05, 1), bx, y - 0.18, front + bd / 2, 1, 1, 1, KERB);
      F.add(glass, roundBox(bw, 0.8, 0.05, 0.02, 1), bx, y, front + bd, 1, 1, 1, glassC);
      F.add(m, roundBox(bw + 0.08, 0.08, 0.1, 0.03, 1), bx, y + 0.8, front + bd, 1, 1, 1, '#FFFFFF');
      for (const sd of [-1, 1]) F.add(m, roundBox(0.06, 0.88, bd, 0.02, 1), bx + sd * bw / 2, y, front + bd / 2, 1, 1, 1, '#FFFFFF');
      if (!lowPower) for (let i = 0; i < 5; i++) F.add(m, BALL_TINY, bx - bw * 0.36 + i * bw * 0.18, y + 0.92, front + bd, 0.16, 0.14, 0.14, LEAF[(i + hashStr(h.id)) % LEAF.length]);
    }
    // two round hedges by the door
    for (const s of [-1, 1]) {
      const lx = door + s * 1.4;
      if (Math.abs(lx) < W / 2 - 0.4) F.add(m, lowPower ? BALL_TINY : BALL_LO, lx, 0.35, front + 0.55, 0.5, 0.55, 0.45, LEAF[(hashStr(h.id) + s + 2) % LEAF.length]);
    }
    blobShadow(F.cx, F.cz, F.hw * S * 0 + W * 0.62, D * 0.62, -F.r);
    walls.push({ cx: F.cx, cz: F.cz, ux: F.Ux, uz: F.Uz, hw: W / 2 + 0.3, hd: D / 2 + 0.3, h: roofTop });
  }

  // --- shops ---
  const shopSign = (s: Shop) => atlas.cell(256, 64, (c, w, hh) => {
    c.fillStyle = '#FFFFFF'; roundRectPath(c, 0, 0, w, hh, hh * 0.45); c.fill();
    c.fillStyle = s.color; roundRectPath(c, 6, 6, w - 12, hh - 12, hh * 0.4); c.fill();
    c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
    fitText(c, s.name, w - 28, 36, (p) => `700 ${p}px ${FONT}`);
    c.fillText(s.name, w / 2, hh / 2 + 2);
  });
  const bayTag = (s: Shop) => atlas.cell(256, 80, (c, w, hh) => {
    c.fillStyle = '#FFFFFF'; roundRectPath(c, 0, 0, w, hh, 18); c.fill();
    c.fillStyle = s.color; roundRectPath(c, 4, 4, w - 8, hh - 8, 15); c.fill();
    c.fillStyle = '#2F6FD6'; roundRectPath(c, 10, 10, hh - 20, hh - 20, 10); c.fill();
    c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 46px ${FONT}`;
    c.fillText('P', 10 + (hh - 20) / 2, hh / 2 + 2);
    fitText(c, s.name, w - hh - 14, 30, (p) => `700 ${p}px ${FONT}`);
    c.fillText(s.name, hh + (w - hh - 8) / 2, hh / 2 + 2);
  });
  for (const s of T.shops) {
    if (s.kind === 'School') continue; // its own building (drawn with the school), only its bay is a "shop"
    const F = frameOf(s), m = tileAt(F.cx, F.cz);
    const W = F.hw * 2 * 0.96, D = F.hd * 2 * 0.96;
    const H = TALL[s.kind] ?? 4.4;
    const wall = mix(s.color, '#FFFFFF', 0.8), roof = mix(s.color, '#FFFFFF', 0.15);
    F.add(m, roundBox(W, H, D, 0.5, 2), 0, 0, 0, 1, 1, 1, wall);
    F.add(m, roundBox(W * 1.04, 0.5, D * 1.04, 0.24, 2), 0, H - 0.05, 0, 1, 1, 1, roof);
    // the shop window and a glass door
    const door = F.local(s.door).lx;
    const winW = Math.max(2, W * 0.78 - 2.2), winX = door > 0 ? -1.1 : 1.1;
    F.add(m, roundBox(winW + 0.3, 2.0, 0.16, 0.25, 1), winX * (W > 9 ? 0.8 : 0.6), 0.55, D / 2, 1, 1, 1, KERB);
    F.add(glass, roundBox(winW, 1.7, 0.2, 0.2, 1), winX * (W > 9 ? 0.8 : 0.6), 0.7, D / 2, 1, 1, 1, glassC);
    F.add(m, roundBox(1.4, 2.5, 0.16, 0.25, 1), door, 0, D / 2, 1, 1, 1, KERB);
    F.add(glass, roundBox(1.1, 2.25, 0.2, 0.2, 1), door, 0, D / 2, 1, 1, 1, glassC);
    // a striped awning, curved like a quarter of a cylinder, with scallops along its edge
    const N = Math.max(6, Math.round(W / 1.2)) | 1;
    const aw = new THREE.CylinderGeometry(1, 1, 1, 6, N, true, 0, Math.PI / 2).rotateZ(Math.PI / 2);
    const stripe = (x: number) => (Math.floor((x + 0.5) * N + 1e-6) % 2 ? '#FFFFFF' : s.color);
    F.add(m, aw, 0, 2.75, D / 2, W * 0.94, 0.95, 1.15, (x) => stripe(x));
    F.add(m, flipped(aw), 0, 2.75, D / 2, W * 0.94, 0.95, 1.15, (x) => mix(stripe(x), '#3B3550', 0.15));
    for (let k = 0; k < N; k++) {
      const lx = -W * 0.47 + ((k + 0.5) / N) * W * 0.94;
      F.add(m, BALL_TINY, lx, 2.75, D / 2 + 1.12, (W * 0.94) / N / 2, 0.24, 0.08, k % 2 ? '#FFFFFF' : s.color);
    }
    // the sign over the awning, and something big on the roof
    // taller buildings get a row of windows on each floor above the shop front
    for (let fy = 3.7; fy < H - 1.7; fy += 1.9) {
      F.add(m, roundBox(W * 0.84, 1.15, 0.16, 0.2, 1), 0, fy, D / 2, 1, 1, 1, KERB);
      F.add(glass, roundBox(W * 0.8, 0.95, 0.2, 0.15, 1), 0, fy + 0.1, D / 2, 1, 1, 1, glassC);
    }
    F.board(signs, 0, H - 0.75, D / 2 + 0.12, Math.min(W * 0.9, 8.4), Math.min(W * 0.9, 8.4) / 4, shopSign(s));
    rooftop(m, F, s.kind, H + 0.45, s.color);
    if (s.kind === 'Library') libraryFront(m, F, W, D, H, door, s.color);
    blobShadow(F.cx, F.cz, W * 0.62, D * 0.62, -F.r);
    walls.push({ cx: F.cx, cz: F.cz, ux: F.Ux, uz: F.Uz, hw: W / 2 + 0.3, hd: D / 2 + 0.3, h: H + 3 });
    // a parking sign at the back of its bay: a blue P and the shop's name in its colour, facing the road
    const b = s.bay, sp = bayPt(b, bayBox(b).u - 2, b.hw + 5);
    const SF = frameOf({ cx: sp.x, cy: sp.y, facing: s.facing, hw: 14, hd: 1 }), sm = tileAt(SF.cx, SF.cz);
    SF.add(sm, SHAPES.cyl8, 0, 0, 0, 0.16, 2.1, 0.16, POST);
    SF.add(sm, roundBox(2.9, 0.95, 0.14, 0.2), 0, 1.75, 0, 1, 1, 1, '#FFFFFF');
    SF.board(signs, 0, 2.22, 0.08, 2.8, 0.85, bayTag(s));
    SF.board(signs, 0, 2.22, -0.08, 2.8, 0.85, bayTag(s), true);
  }

  // --- the pizzeria: red and cream, a striped awning, a giant pizza on the roof ---
  {
    const P = T.pizzeria, F = frameOf(P), m = tileAt(F.cx, F.cz);
    const W = F.hw * 2 * 0.96, D = F.hd * 2 * 0.96, H = 5.2;
    F.add(m, roundBox(W, H, D, 0.7), 0, 0, 0, 1, 1, 1, '#FFF1D6');
    F.add(m, roundBox(W * 1.05, 0.7, D * 1.05, 0.34), 0, H - 0.1, 0, 1, 1, 1, '#FF5A4E');
    const door = F.local(P.door).lx;
    F.add(m, roundBox(2.0, 2.8, 0.2, 0.3), door, 0, D / 2, 1, 1, 1, '#FF5A4E');
    F.add(glass, roundBox(1.6, 2.5, 0.24, 0.25), door, 0, D / 2, 1, 1, 1, glassC);
    for (const lx of [-W * 0.32, W * 0.32]) if (Math.abs(lx - door) > 2) {
      F.add(m, SHAPES.cyl24, lx, 1.9, D / 2 - 0.05, 2.4, 0.16, 2.4, '#FF5A4E', 0, Math.PI / 2);
      F.add(glass, SHAPES.cyl24, lx, 1.9, D / 2, 1.9, 0.2, 1.9, glassC, 0, Math.PI / 2);
    }
    const N = 15;
    const aw = new THREE.CylinderGeometry(1, 1, 1, 10, N, true, 0, Math.PI / 2).rotateZ(Math.PI / 2);
    const tri = ['#3DBE6A', '#FFFFFF', '#FF5A4E'];
    const col = (x: number) => tri[Math.floor((x + 0.5) * N + 1e-6) % 3];
    F.add(m, aw, 0, 3.4, D / 2, W * 0.9, 1.0, 1.3, (x) => col(x));
    F.add(m, flipped(aw), 0, 3.4, D / 2, W * 0.9, 1.0, 1.3, (x) => mix(col(x), '#3B3550', 0.15));
    // the pizza: crust, sauce, cheese, pepperoni and basil, tipped up to face the street
    const th = 0.95, ay = Math.cos(th), az = Math.sin(th), py = H + 3.0, pz = -D * 0.12;
    const on = (g: THREE.BufferGeometry, u: number, v: number, out: number, size: number, thick: number, c: string) =>
      F.add(m, g, u, py - az * v + ay * out, pz + ay * v + az * out, size, thick, size, c, 0, th, 0);
    on(SHAPES.cyl24, 0, 0, 0, 8.4, 0.45, '#E8A45C');
    on(SHAPES.cyl24, 0, 0, 0.1, 7.4, 0.45, '#E0452F');
    on(SHAPES.cyl24, 0, 0, 0.16, 6.7, 0.45, '#FFE08A');
    on(SHAPES.torus, 0, 0, 0.5, 3.75, 2.0, '#E8A45C');
    for (const [u, v] of [[-1.4, 1.2], [1.3, 1.5], [0.1, -0.2], [-1.6, -1.4], [1.6, -1.2], [0.2, 2.4], [-0.1, -2.4]]) on(SHAPES.cyl16, u, v, 0.4, 1.0, 0.25, '#C8321F');
    for (const [u, v] of [[-0.6, 0.6], [0.9, 0.2], [-0.3, -1.6]]) on(SHAPES.ballLo, u, v, 0.6, 0.35, 0.12, '#3DBE6A');
    F.add(m, SHAPES.cyl12, 0, H + 0.5, pz - 1.2, 0.5, 2.6, 0.5, '#B07A4E');
    const sign = atlas.cell(512, 128, (c, w, hh) => {
      c.fillStyle = '#FFFFFF'; roundRectPath(c, 0, 0, w, hh, hh * 0.45); c.fill();
      c.fillStyle = '#FF5A4E'; roundRectPath(c, 8, 8, w - 16, hh - 16, hh * 0.4); c.fill();
      c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, 'PIZZERIA POOL', w - 60, 70, (p) => `700 ${p}px ${FONT}`);
      c.fillText('PIZZERIA POOL', w / 2, hh / 2 + 3);
    });
    F.board(signs, 0, H - 0.95, D / 2 + 0.16, Math.min(W * 0.8, 11), Math.min(W * 0.8, 11) / 4, sign);
    blobShadow(F.cx, F.cz, W * 0.62, D * 0.62, -F.r);
    walls.push({ cx: F.cx, cz: F.cz, ux: F.Ux, uz: F.Uz, hw: W / 2 + 0.3, hd: D / 2 + 0.3, h: H + 6 });
    // three cars in the car park
    const C = frameOf(T.carPark), cm = tileAt(C.cx, C.cz);
    ([[-2, 0, '#5B9BE8'], [0, 1, '#FFB1CB'], [2, 2, '#9AD87A']] as [number, number, string][]).forEach(([k, model, paint]) => {
      const p = C.at(k * 2.2 * 1, -C.hd + 2.6);
      const g = parkedCarGeometry(model, paint);
      cm.copy(g, new THREE.Matrix4().compose(V(p.x, 0, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, C.r + Math.PI, 0)), V(0.92, 0.92, 0.92)));
      g.dispose();
    });
  }

  // --- the school: orange, two floors, a round clock tower ---
  {
    const Sc = T.school, F = frameOf(Sc), m = tileAt(F.cx, F.cz);
    const W = F.hw * 2 * 0.96, D = F.hd * 2 * 0.96, H = 6.4;
    F.add(m, roundBox(W, H, D, 0.7), 0, 0, 0, 1, 1, 1, '#FFD9A0');
    F.add(m, roundBox(W * 1.04, 0.6, D * 1.05, 0.3), 0, H - 0.1, 0, 1, 1, 1, '#7FB8FF');
    for (const y of [1.6, 4.3]) for (let k = 0; k < 8; k++) {
      const lx = -W / 2 + ((k + 0.5) / 8) * W;
      if (Math.abs(lx) < 2.6) continue;
      F.add(m, roundBox(1.6, 1.5, 0.16, 0.3), lx, y - 0.75, D / 2, 1, 1, 1, KERB);
      F.add(glass, roundBox(1.3, 1.2, 0.2, 0.25), lx, y - 0.6, D / 2, 1, 1, 1, glassC);
    }
    F.add(m, SHAPES.cyl24, 0, 0, D / 2 - 1.2, 4.4, H + 3.2, 4.4, '#FFB45E');
    F.add(m, blob(2, 2, 24, 14), 0, H + 3.1, D / 2 - 1.2, 2.5, 1.9, 2.5, '#FF7A6B');
    F.add(m, SHAPES.ballLo, 0, H + 5.0, D / 2 - 1.2, 0.35, 0.35, 0.35, '#FFD45C');
    F.add(m, roundBox(2.2, 2.6, 0.2, 0.3), 0, 0, D / 2 + 0.9, 1, 1, 1, '#5B9BE8');
    const clock = atlas.cell(128, 128, (c) => {
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(64, 64, 62, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#3B3550'; c.lineWidth = 6; c.beginPath(); c.arc(64, 64, 56, 0, Math.PI * 2); c.stroke();
      c.lineCap = 'round'; c.lineWidth = 8; c.beginPath(); c.moveTo(64, 64); c.lineTo(64, 26); c.moveTo(64, 64); c.lineTo(90, 72); c.stroke();
      for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; c.fillStyle = '#3B3550'; c.beginPath(); c.arc(64 + Math.cos(a) * 46, 64 + Math.sin(a) * 46, 4, 0, Math.PI * 2); c.fill(); }
    });
    F.board(signs, 0, H + 1.4, D / 2 + 1.02, 2.6, 2.6, clock);
    const sign = atlas.cell(256, 64, (c, w, hh) => {
      c.fillStyle = '#FFFFFF'; roundRectPath(c, 0, 0, w, hh, hh * 0.45); c.fill();
      c.fillStyle = '#5B9BE8'; roundRectPath(c, 5, 5, w - 10, hh - 10, hh * 0.4); c.fill();
      c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 38px ${FONT}`;
      c.fillText('SCHOOL', w / 2, hh / 2 + 2);
    });
    F.board(signs, 0, 3.6, D / 2 + 1.02, 4.2, 1.05, sign);
    blobShadow(F.cx, F.cz, W * 0.6, D * 0.62, -F.r);
    walls.push({ cx: F.cx, cz: F.cz, ux: F.Ux, uz: F.Uz, hw: W / 2 + 0.3, hd: D / 2 + 1.4, h: H + 5 });
    // goals at each end of the pitch
    const Fd2 = T.field;
    for (const s of [-1, 1]) {
      const x = (Fd2.x + s * (Fd2.rx - 26)) * S, z = Fd2.y * S, gm = tileAt(x, z);
      for (const dz of [-1.6, 1.6]) gm.add(SHAPES.cyl8, x, 0, z + dz, 0.16, 1.6, 0.16, '#FFFFFF');
      gm.add(SHAPES.cyl8, x, 1.6, z - 1.6, 0.16, 3.2, 0.16, '#FFFFFF', 0, Math.PI / 2);
    }
  }

  // --- the prison on Cliff Road: a grey block behind a tall fence, watchtowers at the back corners ---
  {
    const Pr = T.prison, F = frameOf(Pr), m = tileAt(F.cx, F.cz);
    const W = F.hw * 1.3, D = F.hd * 0.9, H = 5.2, bz = -F.hd * 0.35;
    F.add(m, roundBox(W, H, D, 0.35), 0, 0, bz, 1, 1, 1, '#C9CDD3');
    F.add(m, roundBox(W * 1.03, 0.45, D * 1.05, 0.2), 0, H - 0.1, bz, 1, 1, 1, '#6B7280');
    for (const y of [1.5, 3.6]) for (let k = 0; k < 7; k++) {
      const lx = -W / 2 + ((k + 0.5) / 7) * W;
      if (Math.abs(lx) < 1.3) continue;
      F.add(m, roundBox(0.9, 0.9, 0.12, 0.1), lx, y - 0.45, bz + D / 2, 1, 1, 1, '#2B2E33');
      for (const dx of [-0.25, 0, 0.25]) F.add(m, SHAPES.cyl6, lx + dx, y - 0.45, bz + D / 2 + 0.08, 0.06, 0.9, 0.06, '#9AA0A6');
    }
    F.add(m, roundBox(2, 2.6, 0.3, 0.15), 0, 0, bz + D / 2 + 0.1, 1, 1, 1, '#4B5563');
    // the fence all round, with a gate at the front
    const fh = 2.4, step = 0.9;
    const fence = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / step));
      for (let k = 0; k <= n; k++) {
        const lx = x0 + ((x1 - x0) * k) / n, lz = z0 + ((z1 - z0) * k) / n;
        if (Math.abs(lz - F.hd) < 0.01 && Math.abs(lx) < 1.4) continue;
        F.add(m, SHAPES.cyl6, lx, 0, lz, 0.1, fh, 0.1, '#7C838C');
      }
      const ry = Math.atan2(x1 - x0, z1 - z0);
      for (const y of [0.3, fh - 0.15]) F.add(m, SHAPES.box, (x0 + x1) / 2, y, (z0 + z1) / 2, 0.06, 0.08, len, '#7C838C', ry);
      F.add(m, SHAPES.cyl8, (x0 + x1) / 2, fh + 0.15, (z0 + z1) / 2, 0.3, len, 0.3, '#B8BEC6', ry, Math.PI / 2);
    };
    const hw = F.hw - 0.2, hd = F.hd - 0.2;
    fence(-hw, -hd, hw, -hd); fence(-hw, -hd, -hw, hd); fence(hw, -hd, hw, hd); fence(-hw, hd, -1.4, hd); fence(1.4, hd, hw, hd);
    for (let k = -3; k <= 3; k++) F.add(m, SHAPES.cyl6, k * 0.4, 0, hd, 0.08, fh, 0.08, '#4B5563');
    F.add(m, SHAPES.box, 0, fh - 0.1, hd, 2.8, 0.12, 0.1, '#4B5563');
    // watchtowers
    for (const sx of [-1, 1]) {
      const x = sx * (hw - 0.6), z = -hd + 0.6;
      for (const dx of [-0.35, 0.35]) for (const dz of [-0.35, 0.35]) F.add(m, SHAPES.cyl6, x + dx, 0, z + dz, 0.12, 4.6, 0.12, '#6B7280');
      F.add(m, roundBox(1.4, 1.1, 1.4, 0.15), x, 4.6, z, 1, 1, 1, '#9CA3AF');
      F.add(m, SHAPES.cone16, x, 5.7, z, 1.8, 0.7, 1.8, '#4B5563');
      F.add(m, SHAPES.ballLo, x, 5.2, z + 0.75, 0.22, 0.22, 0.22, '#FFE27A');
    }
    // a police car parked by the gate
    const pc = F.at(3.2, hd - 1.8), pg = parkedCarGeometry(0, '#1E3A8A');
    m.copy(pg, new THREE.Matrix4().compose(V(pc.x, 0, pc.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, F.r + Math.PI / 2, 0)), V(0.92, 0.92, 0.92)));
    pg.dispose();
    F.add(m, SHAPES.box, 3.2 - 0.25, 1.45, hd - 1.8, 0.4, 0.18, 0.3, '#E0302B');
    F.add(m, SHAPES.box, 3.2 + 0.25, 1.45, hd - 1.8, 0.4, 0.18, 0.3, '#2F6FE0');
    const sign = atlas.cell(256, 64, (c, w, hh) => {
      c.fillStyle = '#FFFFFF'; roundRectPath(c, 0, 0, w, hh, hh * 0.3); c.fill();
      c.fillStyle = '#374151'; roundRectPath(c, 5, 5, w - 10, hh - 10, hh * 0.25); c.fill();
      c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 34px ${FONT}`;
      c.fillText('TOWN PRISON', w / 2, hh / 2 + 2);
    });
    F.board(signs, 0, fh + 0.9, hd + 0.08, 4.4, 1.1, sign);
    F.add(m, SHAPES.cyl6, -1.9, 0, hd + 0.05, 0.1, fh + 1.4, 0.1, '#4B5563');
    F.add(m, SHAPES.cyl6, 1.9, 0, hd + 0.05, 0.1, fh + 1.4, 0.1, '#4B5563');
    blobShadow(F.cx + F.Fx * bz, F.cz + F.Fz * bz, W * 0.6, D * 0.62, -F.r);
    walls.push({ cx: F.cx, cz: F.cz, ux: F.Ux, uz: F.Uz, hw: F.hw, hd: F.hd, h: 6 });
  }

  // --- the police station on Coin Street: a white two-storey block with a blue band, a blue lamp over the door, a
  // garage the police cars come out of and a police car parked out front ---
  if (T.police.hw > 0) {
    const Po = T.police, F = frameOf(Po), m = tileAt(F.cx, F.cz);
    const W = F.hw * 1.8, D = F.hd * 1.7, H = 6.4, bz = -F.hd * 0.1, fz = bz + D / 2;
    // the yard in front, down to the pavement (where the police cars come out)
    const yEnd = F.local(Po.door).lz;
    F.add(m, roundBox(W, H, D, 0.3), 0, 0, bz, 1, 1, 1, '#F2F5FA');
    F.add(m, roundBox(W * 1.01, 0.9, D * 1.01, 0.15), 0, H * 0.46, bz, 1, 1, 1, '#2F5DA8');
    F.add(m, roundBox(W * 1.04, 0.4, D * 1.05, 0.15), 0, H - 0.05, bz, 1, 1, 1, '#1E3F7A');
    // windows up and down, the front door, and the garage on the left
    const gx = -W * 0.27, dx = W * 0.22;
    for (const y of [1.2, 4.0]) for (let k = 0; k < 6; k++) {
      const lx = -W / 2 + ((k + 0.5) / 6) * W;
      if (y < 2 && (lx < 0 || Math.abs(lx - dx) < 1.2)) continue;
      F.add(m, roundBox(1.0, 1.1, 0.12, 0.1), lx, y, fz, 1, 1, 1, '#9CC6EA');
    }
    F.add(m, roundBox(W * 0.4, 2.9, 0.16, 0.1), gx, 0, fz + 0.02, 1, 1, 1, '#D5DBE5');
    for (let k = 1; k < 6; k++) F.add(m, SHAPES.box, gx, k * 0.5, fz + 0.12, W * 0.38, 0.05, 0.04, '#B5BDCA');
    F.add(m, roundBox(1.4, 2.4, 0.2, 0.1), dx, 0, fz + 0.02, 1, 1, 1, '#1E3F7A');
    F.add(m, SHAPES.ballLo, dx, 2.85, fz + 0.3, 0.34, 0.34, 0.34, '#4C8DFF');
    F.add(m, SHAPES.box, dx, 2.7, fz + 0.18, 0.12, 0.3, 0.2, '#1E3F7A');
    F.add(m, SHAPES.box, 0, 0.02, (fz + yEnd) / 2, W, 0.04, Math.max(0.5, yEnd - fz), '#C9CFD8');
    // a police car parked in the yard, by the door
    const pz = (fz + yEnd) / 2, pc = F.at(W * 0.25, pz), pg = parkedCarGeometry(0, '#F5F7FB');
    m.copy(pg, new THREE.Matrix4().compose(V(pc.x, 0, pc.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, F.r + Math.PI / 2, 0)), V(0.92, 0.92, 0.92)));
    pg.dispose();
    F.add(m, SHAPES.box, W * 0.25 - 0.25, 1.45, pz, 0.4, 0.18, 0.3, '#E0302B');
    F.add(m, SHAPES.box, W * 0.25 + 0.25, 1.45, pz, 0.4, 0.18, 0.3, '#2F6FE0');
    const sign = atlas.cell(256, 64, (c, w, hh) => {
      c.fillStyle = '#FFFFFF'; roundRectPath(c, 0, 0, w, hh, hh * 0.3); c.fill();
      c.fillStyle = '#2F5DA8'; roundRectPath(c, 5, 5, w - 10, hh - 10, hh * 0.25); c.fill();
      c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 38px ${FONT}`;
      c.fillText('POLICE', w / 2, hh / 2 + 2);
    });
    F.board(signs, dx, H * 0.46 + 0.06, fz + 0.1, 3.6, 0.9, sign);
    blobShadow(F.cx + F.Fx * bz, F.cz + F.Fz * bz, W * 0.6, D * 0.62, -F.r);
    walls.push({ cx: F.cx + F.Fx * bz, cz: F.cz + F.Fz * bz, ux: F.Ux, uz: F.Uz, hw: W / 2 + 0.3, hd: D / 2 + 0.3, h: H + 1 });
  }

  // --- trees and bushes ---
  const crown = lowPower ? BALL_PHONE : BALL_MID;
  const tree = (t: Tree, big = false) => {
    const x = t.x * S, z = t.y * S, r = t.r * S * (big ? 1.5 : 1), m = tileAt(x, z);
    const h = hashStr(`${t.x},${t.y}`), leaf = LEAF[h % LEAF.length];
    if (t.k === 'bush') {
      m.add(crown, x, r * 0.35, z, r, r * 0.75, r, leaf);
      if (!lowPower && h % 3 === 0) for (let k = 0; k < 3; k++) m.add(BALL_TINY, x + Math.cos(k * 2.1 + h) * r * 0.6, r * 0.9, z + Math.sin(k * 2.1 + h) * r * 0.6, 0.16, 0.16, 0.16, '#FF8FB1');
      blobShadow(x, z, r * 1.1, r * 1.1);
      return;
    }
    const trunk = t.k === 'pine' ? r * 0.7 : r * 0.9;
    m.add(SHAPES.cyl6, x, 0, z, r * 0.32, trunk + r * 0.5, r * 0.32, PAL.trunk);
    if (t.k === 'pine') {
      m.add(crown, x, trunk + r * 1.5, z, r * 0.85, r * 1.9, r * 0.85, PAL.pine);
    } else {
      m.add(big ? SHAPES.ball : crown, x, trunk + r, z, r, r * 0.92, r, leaf);
      if (!lowPower && (big || h % 2 === 0)) m.add(BALL_LO, x - r * 0.35, trunk + r * 1.45, z - r * 0.25, r * 0.55, r * 0.5, r * 0.55, LEAF_LIGHT);
      if (t.k === 'fruit') for (let k = 0; k < (lowPower ? 3 : 5); k++) {
        const a = k * 1.3 + h, e = 0.2 + (k % 3) * 0.25;
        m.add(BALL_TINY, x + Math.cos(a) * r * 0.9 * Math.cos(e), trunk + r + Math.sin(e) * r * 0.85, z + Math.sin(a) * r * 0.9 * Math.cos(e), r * 0.15, r * 0.15, r * 0.15, PAL.fruit);
      }
    }
    blobShadow(x, z, r * 1.1, r * 1.1);
  };
  for (const t of T.deco) tree(t);
  for (const c of T.trees) {
    tree({ ...c, k: 'round' }, true);
    walls.push({ cx: c.x * S, cz: c.y * S, ux: 1, uz: 0, hw: c.r * S, hd: c.r * S, h: 6 });
  }

  // --- ducks on the pond ---
  const ducks: THREE.Object3D[] = [];
  {
    const dm = new Merge();
    dm.add(SHAPES.ball, 0, 0.15, 0, 0.32, 0.22, 0.42, '#FFFFFF');
    dm.add(SHAPES.ball, 0, 0.45, 0.28, 0.18, 0.18, 0.18, '#FFFFFF');
    dm.add(SHAPES.ballLo, 0, 0.43, 0.48, 0.08, 0.05, 0.1, '#FFB13D');
    const dg = dm.build(), dmat = toon();
    for (let k = 0; k < 3; k++) {
      const d = new THREE.Mesh(dg, dmat);
      d.scale.setScalar(k ? 0.7 : 1);
      group.add(d);
      ducks.push(d);
    }
  }

  // --- street lamps: a soft post with a round glowing head ---
  const lamps: THREE.Vector3[] = [];
  for (const l of LAMPS) {
    const x = l.x * S, z = l.y * S, m = tileAt(x, z);
    m.add(SHAPES.cyl8, x, 0, z, 0.36, 0.3, 0.36, POST);
    m.add(SHAPES.cyl6, x, 0, z, 0.18, 3.9, 0.18, POST);
    m.add(SHAPES.cone6, x, 4.25, z, 0.7, 0.35, 0.7, POST);
    glow.add(BALL_LO, x, 4.05, z, 0.36, 0.36, 0.36, lit ? '#FFE7A8' : '#FFFBEA');
    lamps.push(new THREE.Vector3(x, 4.05, z));
  }

  // --- signs: "Welcome to Slice Street" by the slip roads, the Coast Road's name and junction boards along it ---
  const welcome = atlas.cell(512, 192, (c, w, hh) => {
    c.fillStyle = '#FFFFFF'; roundRectPath(c, 0, 0, w, hh, 40); c.fill();
    c.fillStyle = '#FF5A4E'; roundRectPath(c, 10, 10, w - 20, hh - 20, 32); c.fill();
    c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
    fitText(c, 'Welcome to', w - 80, 40, (p) => `700 ${p}px ${FONT}`); c.fillText('Welcome to', w / 2, 46);
    fitText(c, 'Slice Street', w - 60, 72, (p) => `700 ${p}px ${FONT}`); c.fillText('Slice Street', w / 2, 100);
    c.fillStyle = '#FFE08A';
    fitText(c, 'Shops, Snacks & Smiles', w - 80, 30, (p) => `700 ${p}px ${FONT}`); c.fillText('Shops, Snacks & Smiles', w / 2, 150);
  });
  for (const sg of T.signs) {
    const f: Footprint = { cx: sg.x, cy: sg.y, facing: sg.a, hw: 30, hd: 2 };
    const F = frameOf(f), m = tileAt(F.cx, F.cz);
    for (const s of [-1, 1]) F.add(m, SHAPES.cyl8, s * 2.4, 0, 0, 0.26, 3.4, 0.26, POST);
    F.add(m, roundBox(6.4, 2.5, 0.3, 0.4), 0, 2.2, 0, 1, 1, 1, '#FFFFFF');
    F.board(signs, 0, 3.45, 0.17, 6.0, 2.25, welcome);
    F.board(signs, 0, 3.45, -0.17, 6.0, 2.25, welcome, true);
  }
  const loop = atlas.sign(HIGHWAY, 320, 80, '#1F7A4A', '#FFFFFF', { border: '#FFFFFF' });
  // a blue board before each junction: its number and where the slip road goes
  const boards = new Map<string, [number, number, number, number]>();
  for (const x of T.exits) {
    const key = `${x.no}|${x.to.join('|')}`;
    if (!boards.has(key)) boards.set(key, atlas.cell(384, 192, (c, w, hh) => {
      c.fillStyle = '#FFFFFF'; roundRectPath(c, 0, 0, w, hh, 22); c.fill();
      c.fillStyle = '#1F5FAF'; roundRectPath(c, 8, 8, w - 16, hh - 16, 16); c.fill();
      c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#FFE08A'; fitText(c, `Junction ${x.no}`, w - 60, 40, (p) => `800 ${p}px ${FONT}`); c.fillText(`Junction ${x.no}`, w / 2, 44);
      c.fillStyle = '#FFFFFF';
      x.to.forEach((t, k) => { fitText(c, t, w - 50, 38, (p) => `700 ${p}px ${FONT}`); c.fillText(t, w / 2, 96 + k * 46); });
    }));
    const f: Footprint = { cx: x.x, cy: x.y, facing: x.a, hw: 40, hd: 2 };
    const F = frameOf(f), m = tileAt(F.cx, F.cz);
    for (const k of [-1, 1]) F.add(m, SHAPES.cyl8, k * 2.6, 0, 0, 0.24, 3.6, 0.24, POST);
    F.add(m, roundBox(7.2, 3.8, 0.24, 0.35), 0, 3.9, -0.05, 1, 1, 1, '#FFFFFF');
    F.board(signs, 0, 3.9, 0.08, 7.0, 3.5, boards.get(key)!);
    F.board(signs, 0, 3.9, -0.18, 7.0, 3.5, boards.get(key)!, true);
  }
  for (const e of T.edges) {
    if (e.kind !== 'highway' || e.len < 600) continue;
    const mid = e.pts[Math.floor(e.pts.length / 2)], nxt = e.pts[Math.floor(e.pts.length / 2) + 1] ?? mid;
    const a = Math.atan2(nxt.y - mid.y, nxt.x - mid.x);
    for (const s of [-1, 1]) {
      const off = e.hw + 14;
      const p = { x: mid.x - Math.sin(a) * s * off, y: mid.y + Math.cos(a) * s * off };
      if (roadSD(T, p.x, p.y).d < 8) continue;
      // facing the traffic coming towards it (driving on the right)
      const f: Footprint = { cx: p.x, cy: p.y, facing: s > 0 ? a + Math.PI : a, hw: 20, hd: 2 };
      const F = frameOf(f), m = tileAt(F.cx, F.cz);
      for (const k of [-1, 1]) F.add(m, SHAPES.cyl8, k * 1.4, 0, 0, 0.2, 2.6, 0.2, POST);
      F.add(m, roundBox(3.6, 1.2, 0.2, 0.3), 0, 2.3, -0.05, 1, 1, 1, '#FFFFFF');
      F.board(signs, 0, 2.9, 0.07, 3.4, 1.02, loop);
    }
  }

  // --- round hills inland (not in the sea, not on the Coast Road running off to the next towns) ---
  {
    const hm = new Merge();
    const cx = T.w * S / 2, cz = T.h * S / 2;
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2 + R() * 0.2, d = 1.0 + R() * 0.5;
      const x = cx + Math.cos(a) * (T.w * S * 0.5 + 60 + R() * 120) * d, z = cz + Math.sin(a) * (T.h * S * 0.5 + 60 + R() * 120) * d;
      const w = 50 + R() * 90;
      const p = { x: x / S, y: z / S }, reach = (w * 0.75) / S;
      if (inSea(p) || projectOn(T.coast, p).d < reach + 60 || T.tails.some((t) => projectOn(t, p).d < reach + 100) || roadSD(T, p.x, p.y).d < reach) continue;
      hm.add(blob(2, 2, 18, 10), x, -4, z, w, 18 + R() * 28, w * (0.7 + R() * 0.5), mix(PAL.grass, R() < 0.5 ? '#6FC25A' : '#B4E68A', 0.5), R() * 3);
    }
    const hills = new THREE.Mesh(hm.build(), toon());
    hills.receiveShadow = false;
    group.add(hills);
  }

  // ===== put it together =====
  const solidMat = toon();
  for (const t of tiles) {
    if (t.empty) continue;
    const mesh = new THREE.Mesh(t.build(), solidMat);
    mesh.castShadow = realShadows; mesh.receiveShadow = realShadows;
    group.add(mesh);
  }
  if (!glass.empty) {
    const gm = new THREE.Mesh(glass.build(), lit ? new THREE.MeshBasicMaterial({ vertexColors: true }) : toon({ emissive: '#2A5A80', emissiveIntensity: 0.25 }));
    gm.receiveShadow = realShadows;
    group.add(gm);
  }
  group.add(new THREE.Mesh(glow.build(), lit ? new THREE.MeshBasicMaterial({ vertexColors: true }) : toon()));
  const signMesh = new THREE.Mesh(signs.build(), new THREE.MeshBasicMaterial({ map: atlas.texture, alphaTest: 0.5, color: night ? '#E8E0FF' : '#FFFFFF' }));
  group.add(signMesh);
  if (!shade.empty) {
    const sh = new THREE.Mesh(shade.build(), new THREE.MeshBasicMaterial({ map: softDot(64, 0.25), color: '#3A2F6B', transparent: true, opacity: 0.26, depthWrite: false }));
    sh.renderOrder = -2;
    group.add(sh);
  }
  // the web font may arrive after the signs were painted: paint them again when it does
  if (typeof document !== 'undefined' && document.fonts?.load) {
    document.fonts.load(`700 40px Fredoka`).then(() => atlas.redraw()).catch(() => {});
  }

  // ===== boost pads: glowing blue panels with arrows both ways =====
  const pm = new Merge();
  for (const p of BOOST_PADS) {
    const c = Math.cos(p.a), s = Math.sin(p.a), L = p.len * S, A = p.wide * S;
    const P = (u: number, v: number): XZ => ({ x: p.cx * S + c * u - s * v, z: p.cy * S + s * u + c * v });
    const rr: XZ[] = [];
    const rad = Math.min(1.2, A / 2);
    for (const [ux, vy, a0] of [[L / 2 - rad, A / 2 - rad, 0], [-L / 2 + rad, A / 2 - rad, Math.PI / 2], [-L / 2 + rad, -A / 2 + rad, Math.PI], [L / 2 - rad, -A / 2 + rad, Math.PI * 1.5]] as const)
      for (let k = 0; k <= 4; k++) { const a = a0 + (k / 4) * (Math.PI / 2); rr.push(P(ux + Math.cos(a) * rad, vy + Math.sin(a) * rad)); }
    pm.flat(rr, 0, '#35C4E0');
    for (const sg of [-1, 1]) for (let k = 0; k < 2; k++) {
      const x = sg * (0.4 + k * 1.2);
      pm.flat([P(x + sg * 0.8, 0), P(x, A / 2 - 0.8), P(x - sg * 0.4, A / 2 - 0.8), P(x + sg * 0.4, 0), P(x - sg * 0.4, -A / 2 + 0.8), P(x, -A / 2 + 0.8)], 0, '#E8FCFF');
    }
  }
  const padMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false });
  const pads = new THREE.Mesh(pm.build(), padMat);
  pads.renderOrder = -1;
  group.add(pads);

  return {
    group,
    walls,
    lamps,
    update(t, reduced) {
      padMat.opacity = reduced ? 0.92 : 0.75 + 0.22 * Math.sin(t * 6);
      ducks.forEach((d, k) => {
        const a = (reduced ? 1 : t * 0.25) + k * 0.5;
        d.position.set((Pd.x + Math.cos(a) * Pd.rx * 0.5) * S + k * 0.8, 0.02, (Pd.y + Math.sin(a) * Pd.ry * 0.45) * S + k * 0.5);
        d.rotation.y = -a + Math.PI;
      });
    },
  };
}

/** The outline of a kerb corner: from the corner, along to t1, round the arc to t2. */
function filletPts(f: { k: Pt; t1: Pt; t2: Pt; o: Pt; r: number }): XZ[] {
  return [f.k, ...filletArc(f)].map(W2);
}
function filletArc(f: { t1: Pt; t2: Pt; o: Pt; r: number }): Pt[] {
  const a1 = Math.atan2(f.t1.y - f.o.y, f.t1.x - f.o.x), a2 = Math.atan2(f.t2.y - f.o.y, f.t2.x - f.o.x);
  const d = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
  const n = Math.max(3, Math.ceil((Math.abs(d) * f.r) / 4));
  return Array.from({ length: n + 1 }, (_, k) => ({ x: f.o.x + Math.cos(a1 + (d * k) / n) * f.r, y: f.o.y + Math.sin(a1 + (d * k) / n) * f.r }));
}

function roundRectPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Dispose every geometry, material and texture under an object. */
export function disposeTree(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}
