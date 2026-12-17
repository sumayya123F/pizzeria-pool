// The cars, in the toy-town style: soft jelly-bean bodies with a glass bubble on top, chunky round tyres,
// round "eye" headlights and a little smile. Your car carries the logo of the shop you work for on each door and,
// if you've bought it, a pizza sign on the roof; the fast car is the low Zoom Pod with stripes and a wing.
// The traffic is three friendly shapes (pod, loaf van, round bean), each only a few draw calls.
// A car faces +Z, +Y is up, and the driver sits on the +X side.

import * as THREE from 'three';
import type { LookStopId } from '../look';
import { FONT, Merge, SHAPES, V, blob, blobAngles, canvasTexture, mix, roundBox, roundRect, softRect, toon, type TriColor } from './kit';

/** A superellipsoid part of a car: centre (y, z), half sizes, how square its plan and side are. */
interface Part { y: number; z: number; hx: number; hy: number; hz: number; plan: number; side: number }

export interface CarShape {
  body: Part;
  /** The glass bubble (absent on the van, whose windows are painted on its body). */
  bubble: Part | null;
  wheel: { r: number; w: number; x: number; zf: number; zr: number };
  /** Driver's eye and where it looks (car-local). */
  eye: [number, number, number];
  look: [number, number, number];
  dash: { w: number; y: number; z: number };
  steering: { x: number; y: number; z: number; r: number; tilt: number };
}

/** The City Pod: the round starter car. */
export const HATCH: CarShape = {
  body: { y: 0.66, z: 0, hx: 0.95, hy: 0.4, hz: 1.95, plan: 2.8, side: 2.4 },
  bubble: { y: 1.0, z: -0.35, hx: 0.8, hy: 0.7, hz: 1.12, plan: 2.4, side: 2.2 },
  wheel: { r: 0.39, w: 0.26, x: 0.78, zf: 1.2, zr: -1.2 },
  eye: [0.34, 1.44, -0.55], look: [-0.5, 1.25, 10],
  dash: { w: 1.4, y: 1.1, z: 0.36 },
  steering: { x: 0.34, y: 1.16, z: 0.06, r: 0.15, tilt: -0.5 },
};

/** The Zoom Pod: the fast car, lower and longer in the nose. */
export const SPORT: CarShape = {
  body: { y: 0.58, z: 0.05, hx: 0.98, hy: 0.33, hz: 2.02, plan: 3.2, side: 2.6 },
  bubble: { y: 0.86, z: -0.5, hx: 0.74, hy: 0.56, hz: 0.98, plan: 2.4, side: 2.2 },
  wheel: { r: 0.4, w: 0.3, x: 0.8, zf: 1.3, zr: -1.22 },
  eye: [0.32, 1.2, -0.72], look: [-0.5, 1.05, 10],
  dash: { w: 1.3, y: 0.94, z: 0.12 },
  steering: { x: 0.32, y: 0.95, z: -0.12, r: 0.15, tilt: -0.7 },
};

/** Traffic shapes: 0 a pod, 1 a loaf-shaped van, 2 a round bean. */
const NPC_SHAPES: CarShape[] = [
  { ...HATCH, body: { ...HATCH.body, hz: 1.85 }, bubble: { ...HATCH.bubble!, z: -0.3, hz: 1.05 } },
  { ...HATCH, body: { y: 0.98, z: 0, hx: 0.95, hy: 0.72, hz: 1.9, plan: 3.6, side: 3.2 }, bubble: null },
  { ...HATCH, body: { y: 0.62, z: 0, hx: 0.94, hy: 0.36, hz: 1.8, plan: 2.4, side: 2.2 }, bubble: { y: 0.92, z: -0.15, hx: 0.84, hy: 0.78, hz: 1.2, plan: 2.1, side: 2.0 } },
];

/** A tall, boxy wagon with a big window bubble on top. */
const LOAF: CarShape = {
  ...HATCH,
  body: { y: 0.78, z: 0, hx: 0.96, hy: 0.5, hz: 2.0, plan: 3.4, side: 3.0 },
  bubble: { y: 1.22, z: -0.25, hx: 0.88, hy: 0.62, hz: 1.4, plan: 3.0, side: 2.6 },
  eye: [0.34, 1.6, -0.45], look: [-0.5, 1.4, 10],
  dash: { w: 1.4, y: 1.24, z: 0.6 },
  steering: { x: 0.34, y: 1.3, z: 0.3, r: 0.15, tilt: -0.5 },
};
/** The cars you can buy at the garage, by their id there. */
export const PLAYER_SHAPES: Record<string, CarShape> = { hatch: HATCH, sport: SPORT, pod: NPC_SHAPES[0], bean: NPC_SHAPES[2], loaf: LOAF };

/** Where the head goes for a look stop (look.ts): how far the eye moves from the seat (car-local m) and the tilt (+ up). */
export interface HeadPose { move: [number, number, number]; pitch: number }
export type HeadPoses = Record<LookStopId, HeadPose>;

/**
 * A car's look stops: at the side windows you lean a little towards the glass and look down a touch (the door, the
 * mirror); for the back seat you turn round between the front seats and look down at it.
 */
export function carHeadPoses(shape: CarShape): HeadPoses {
  const [ex] = shape.eye;
  return {
    front: { move: [0, 0, 0], pitch: 0 },
    left: { move: [0.06, 0.02, 0.04], pitch: -0.18 },
    right: { move: [-0.1, 0.02, 0.04], pitch: -0.18 },
    back: { move: [-ex, 0.14, 0.22], pitch: -0.42 },
    hatch: { move: [0, 0, 0], pitch: 0 },
  };
}

/** Where a part's surface is: the z of its front (or, with sign -1, its back) at (x, y). */
function surfZ(p: Part, x: number, y: number, sign = 1) {
  const ax = Math.min(0.999, Math.abs(x) / p.hx), ay = Math.min(0.999, Math.abs(y - p.y) / p.hy);
  const A = Math.max(0, (1 - ay ** p.side) ** (p.plan / p.side) - ax ** p.plan);
  return p.z + sign * p.hz * A ** (1 / p.plan);
}
/** The x of a part's side at (y, z). */
function surfX(p: Part, y: number, z: number) {
  const az = Math.min(0.999, Math.abs(z - p.z) / p.hz), ay = Math.min(0.999, Math.abs(y - p.y) / p.hy);
  const A = Math.max(0, (1 - ay ** p.side) ** (p.plan / p.side) - az ** p.plan);
  return p.hx * A ** (1 / p.plan);
}
const top = (p: Part) => p.y + p.hy;

const GLASS = '#AEE4FF', CREAM = '#FFF4DF', UNDER = '#4A4366', SMILE = '#3B2E4A';

/** Colours of the bubble: windscreen, pillars, roof cap, side and back windows. `null` paint means leave the paint out. */
function bubbleColor(paint: string | null, glass: string | null, roofStripe: boolean): TriColor {
  return (x, y, z) => {
    const { fwd, round } = blobAngles(x, y, z);
    const r = Math.abs(round);
    if (r >= 110) return paint;
    if (fwd < 65) return glass;
    if (fwd < 75 || (fwd >= 100 && fwd < 110) || (fwd >= 135 && fwd < 145)) return paint;
    if (r < 40) return roofStripe && r >= 10 && r < 20 ? (paint ? '#FFFFFF' : null) : paint;
    return glass;
  };
}

/** See-through: only the bubble's pillars and its bottom edge (the glass, roof and all, is a mesh of its own). */
const isFrame = (x: number, y: number, z: number) => {
  const { fwd, round } = blobAngles(x, y, z);
  // thin hoops (the windscreen's edge, one pillar), so the people inside show
  return Math.abs(round) >= 112 || (fwd >= 66 && fwd < 71) || (fwd >= 104 && fwd < 108);
};
function frameColor(paint: string): TriColor { return (x, y, z) => (isFrame(x, y, z) ? paint : null); }
const glassOnly: TriColor = (x, y, z) => (isFrame(x, y, z) ? null : GLASS);

/** Colours of a body: cream bumpers front and back, a cream rub strip round the middle, dark underneath, optional stripes. */
function bodyColor(paint: string, stripes: boolean, van: boolean): TriColor {
  return (x, y, z) => {
    const { fwd, round } = blobAngles(x, y, z);
    const r = Math.abs(round);
    if (r >= 130) return UNDER;
    if (r >= 95 && r < 105 && fwd >= 35 && fwd < 145) return CREAM;
    if (fwd < 10 || fwd >= 170) return CREAM;
    if (stripes && r >= 10 && r < 20) return '#FFFFFF';
    if (van) {
      // the van's windows: a band round the top, a big windscreen
      if (r < 30) return mix(paint, '#FFFFFF', 0.55);
      if (fwd < 45 && r < 70 && fwd >= 15) return GLASS;
      if (r < 70 && fwd >= 60 && fwd < 160 && !(fwd >= 95 && fwd < 105)) return GLASS;
    }
    return paint;
  };
}

export interface CarModel {
  root: THREE.Group;
  /** Rolls and pitches on the springs. */
  chassis: THREE.Group;
  shape: CarShape;
  /** Steer (-1..1, + = right), speed (m/s), and how the body leans; call each frame. */
  pose(dt: number, steer: number, speed: number, lean: number, pitch: number): void;
  /** Night lights, brake lights, hazards. */
  lights(head: boolean, brake: boolean, hazard: boolean): void;
  /** A quick hop of the body (bumps, honk reactions). */
  hop(h: number): void;
  /** The camera is in the driver's seat: hide what would be in the way (the roof sign, the outline). */
  setInside(inside: boolean): void;
  dispose(): void;
}

/** Whose logo a car carries: see Work in src/state/garage.ts. */
export type CarWork = 'none' | 'pizza' | 'icecream' | 'bakery' | 'salon' | 'cafe';
export interface CarLook { /** a see-through glass roof and windows (riding along: you can see who's inside) */ see?: boolean; paint: string; /** the logo on the doors (default on) */ logo?: boolean; /** whose logo (default the pizza) */ work?: CarWork; roofSign?: boolean; stripes?: boolean; wing?: boolean; scale?: number; shadow?: boolean; outline?: boolean; detail?: 'full' | 'low' | 'tiny'; model?: number }

const blobTex = (() => { let t: THREE.Texture | null = null; return () => (t ??= softRect(64, 0.36)); })();

/** The pizza logo on each door: crust, sauce, cheese and pepperoni, as thin discs on the body's side. */
function pizzaLogo(m: Merge, shape: CarShape, r: number) {
  const b = shape.body, y = b.y + 0.02, z = b.z + 0.28;
  for (const s of [-1, 1]) {
    const x = surfX(b, y, z) - 0.02;
    const disc = (rad: number, out: number, c: string, dy = 0, dz = 0) => m.add(SHAPES.cyl24, s * (x + out), y + dy, z + dz, rad * 2, 0.02, rad * 2, c, 0, 0, s * -Math.PI / 2);
    disc(r, 0, '#E8A45C');
    disc(r * 0.82, 0.012, '#E0452F');
    disc(r * 0.7, 0.022, '#FFE08A');
    for (const [dy, dz] of [[0.07, -0.06], [-0.05, 0.08], [0.06, 0.09], [-0.08, -0.07]]) disc(r * 0.16, 0.03, '#C8321F', dy * r * 3.3, dz * r * 3.3);
  }
}

/* ---------- the other shops' logos, as flat badges (an ice cream cone, a croissant, a pair of scissors) ---------- */

type Badge = { shape: THREE.Shape; color: string }[];
const ring = (x: number, y: number, r: number, hole = 0) => {
  const sh = new THREE.Shape();
  sh.absarc(x, y, r, 0, Math.PI * 2, false);
  if (hole) { const h = new THREE.Path(); h.absarc(x, y, hole, 0, Math.PI * 2, true); sh.holes.push(h); }
  return sh;
};
const polyShape = (pts: [number, number][]) => {
  const sh = new THREE.Shape();
  sh.moveTo(pts[0][0], pts[0][1]);
  for (const [x, y] of pts.slice(1)) sh.lineTo(x, y);
  sh.closePath();
  return sh;
};
/** A thin bar from a to b, `w` wide. */
const bar = (ax: number, ay: number, bx: number, by: number, w: number) => {
  const l = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / l) * w / 2, ny = ((bx - ax) / l) * w / 2;
  return polyShape([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]);
};
/** A badge's layers, back to front, in a circle of radius 1 (y up). */
const BADGES: Record<Exclude<CarWork, 'none' | 'pizza'>, () => Badge> = {
  icecream: () => [
    { shape: ring(0, 0, 1), color: '#FFF6EC' },
    { shape: polyShape([[0, -0.84], [-0.4, 0.04], [0.4, 0.04]]), color: '#D99A4E' },
    { shape: ring(0, 0.3, 0.44), color: '#FF9DB8' },
    { shape: ring(0.02, 0.78, 0.13), color: '#D9343F' },
  ],
  bakery: () => {
    const out: Badge = [{ shape: ring(0, 0, 1), color: '#FFF6EC' }];
    // a croissant: puffy rolls along a smile-shaped arc, fattest in the middle
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (1.15 + 0.175 * k), mid = 1 - Math.abs(k - 2) / 2;
      out.push({ shape: ring(Math.cos(a) * 0.52, 0.32 + Math.sin(a) * 0.52, 0.2 + 0.14 * mid), color: k % 2 ? '#E2A858' : '#C98236' });
    }
    return out;
  },
  salon: () => [
    { shape: ring(0, 0, 1), color: '#E4F5F2' },
    { shape: bar(-0.26, -0.3, 0.36, 0.78, 0.16), color: '#9AA3AD' },
    { shape: bar(0.26, -0.3, -0.36, 0.78, 0.16), color: '#B7BEC6' },
    { shape: ring(-0.34, -0.48, 0.24, 0.12), color: '#1F9A94' },
    { shape: ring(0.34, -0.48, 0.24, 0.12), color: '#1F9A94' },
    { shape: ring(0, 0.1, 0.07), color: '#2E3238' },
  ],
  cafe: () => [
    // a teal coffee cup on a saucer, with a curl of steam
    { shape: ring(0, 0, 1), color: '#FFF4E6' },
    { shape: polyShape([[-0.62, -0.5], [0.62, -0.5], [0.4, -0.62], [-0.4, -0.62]]), color: '#6B4226' },
    { shape: polyShape([[-0.44, -0.44], [0.44, -0.44], [0.52, 0.2], [-0.52, 0.2]]), color: '#1F8A8A' },
    { shape: ring(0.56, -0.1, 0.2, 0.1), color: '#1F8A8A' },
    { shape: polyShape([[-0.48, 0.12], [0.48, 0.12], [0.5, 0.2], [-0.5, 0.2]]), color: '#6B4226' },
    { shape: bar(-0.12, 0.32, 0.02, 0.6, 0.09), color: '#B7BEC6' },
    { shape: bar(0.02, 0.6, -0.06, 0.8, 0.09), color: '#B7BEC6' },
  ],
};
const badgeGeo = new Map<string, THREE.ShapeGeometry[]>();
/** Puts a badge into `m`: centre (x, y, z), radius r, facing +z turned by rotY. Layers stack outwards. */
function badgeInto(m: Merge, work: keyof typeof BADGES, x: number, y: number, z: number, r: number, rotY: number) {
  let geos = badgeGeo.get(work);
  if (!geos) { geos = BADGES[work]().map((l) => new THREE.ShapeGeometry(l.shape, 10)); badgeGeo.set(work, geos); }
  const layers = BADGES[work]();
  const nx = Math.sin(rotY), nz = Math.cos(rotY);
  geos.forEach((g, i) => {
    const out = 0.004 * (i + 1);
    const mtx = new THREE.Matrix4().compose(new THREE.Vector3(x + nx * out, y, z + nz * out), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(r, r, r));
    m.geo(g, mtx, layers[i].color);
  });
}
/** The logo on each door: the pizza, or another shop's badge. */
function doorLogo(m: Merge, shape: CarShape, r: number, work: CarWork) {
  if (work === 'none') return;
  if (work === 'pizza') { pizzaLogo(m, shape, r); return; }
  const b = shape.body, y = b.y + 0.02, z = b.z + 0.28;
  for (const s of [-1, 1]) badgeInto(m, work, s * (surfX(b, y, z) + 0.005), y, z, r * 1.05, s * Math.PI / 2);
}

/** One car body (shell + details) into `m`; returns the lamp positions. */
function bodyInto(m: Merge, shape: CarShape, look: CarLook, segs: [number, number]) {
  const paint = look.paint;
  const b = shape.body, B = shape.bubble;
  const van = !B;
  m.add(blob(b.plan, b.side, segs[0], segs[1]), 0, b.y, b.z, b.hx, b.hy, b.hz, bodyColor(paint, !!look.stripes, van));
  if (B) m.add(blob(B.plan, B.side, segs[0], segs[1]), 0, B.y, B.z, B.hx, B.hy, B.hz, look.see ? frameColor(paint) : bubbleColor(paint, GLASS, !!look.stripes));
  // the smile under the lights
  const sy = b.y - b.hy * 0.25, sz = surfZ(b, 0, sy) - 0.01;
  m.geo(new THREE.TorusGeometry(0.26, 0.035, 6, 14, Math.PI).rotateZ(Math.PI), new THREE.Matrix4().makeTranslation(0, sy + 0.12, sz - 0.02), SMILE);
  // mirrors on little stalks
  const my = van ? b.y + b.hy * 0.25 : b.y + b.hy * 0.95, mz = (B ? B.z + B.hz * 0.55 : b.z + b.hz * 0.6);
  const mx = (B ? surfX(B, my, mz) : surfX(b, my, mz)) + 0.08;
  for (const s of [-1, 1]) m.add(blob(2.4, 2.2, 12, 8), s * mx, my + 0.04, mz, 0.12, 0.08, 0.07, paint);
  if ((!look.detail || look.detail === 'full') && look.logo !== false) doorLogo(m, shape, van ? 0.36 : 0.27, look.work ?? 'pizza');
  if (look.wing) {
    const y = top(b) + 0.26, z = b.z - b.hz + 0.28;
    m.add(blob(3.4, 2.6, 18, 10), 0, y, z, 0.86, 0.05, 0.2, '#FFFFFF');
    for (const s of [-0.55, 0.55]) m.add(SHAPES.cyl12, s, top(b) - 0.12, z + 0.05, 0.08, 0.36, 0.12, '#3B3550');
  }
  const hy = b.y + b.hy * 0.22;
  return {
    head: [-1, 1].map((s) => V(s * b.hx * 0.56, hy, surfZ(b, s * b.hx * 0.56, hy) - 0.06)),
    tail: [-1, 1].map((s) => V(s * b.hx * 0.6, hy + 0.04, surfZ(b, s * b.hx * 0.6, hy + 0.04, -1) + 0.05)),
  };
}

export function buildCar(shape: CarShape, look: CarLook): CarModel {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  const sc = look.scale ?? 1;
  chassis.scale.setScalar(sc);
  const low = look.detail === 'low' || look.detail === 'tiny';
  const segs: [number, number] = look.detail === 'tiny' ? [14, 10] : low ? [20, 16] : [36, 36];

  const m = new Merge();
  const lamps = bodyInto(m, shape, look, segs);
  const W = shape.wheel;
  const wheelGeo = (() => {
    const wm = new Merge();
    wm.geo(new THREE.TorusGeometry(W.r * 0.66, W.r * 0.34, look.detail === 'tiny' ? 5 : 8, low ? 10 : 18).rotateY(Math.PI / 2), new THREE.Matrix4(), '#232529');
    wm.geo(new THREE.CylinderGeometry(W.r * 0.48, W.r * 0.48, W.w * 0.7, low ? 10 : 16).rotateZ(Math.PI / 2), new THREE.Matrix4(), CREAM);
    wm.geo(new THREE.CylinderGeometry(W.r * 0.2, W.r * 0.2, W.w * 0.76, 10).rotateZ(Math.PI / 2), new THREE.Matrix4(), look.paint);
    return wm.build();
  })();
  // traffic: the wheels are part of the body (one draw call); yours turn and steer
  if (low) for (const z of [W.zf, W.zr]) for (const s of [-1, 1]) m.copy(wheelGeo, new THREE.Matrix4().makeTranslation(s * W.x, W.r, z));
  const bodyGeo = m.build();
  const bodyMat = toon();
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  chassis.add(bodyMesh);

  // lamps: their own meshes so they can light up
  const headM = new Merge(), tailM = new Merge();
  for (const p of lamps.head) {
    headM.add(SHAPES.ball, p.x, p.y, p.z, 0.2, 0.2, 0.12, '#FFFBEA');
    headM.add(SHAPES.ball, p.x - Math.sign(p.x) * 0.05, p.y + 0.06, p.z + 0.1, 0.05, 0.05, 0.03, '#FFFFFF');
  }
  for (const p of lamps.tail) tailM.add(SHAPES.ball, p.x, p.y, p.z, 0.13, 0.13, 0.08, '#FF5C6C');
  const headMat = toon({ emissive: '#FFF3C4', emissiveIntensity: 0 });
  const tailMat = toon({ emissive: '#FF2A3A', emissiveIntensity: 0 });
  chassis.add(new THREE.Mesh(headM.build(), headMat), new THREE.Mesh(tailM.build(), tailMat));

  // a soft dark outline round the shell (inverted hull), for the cartoon look
  let outline: THREE.Mesh | null = null;
  if (look.outline) {
    const om = new Merge();
    const b = shape.body, B = shape.bubble;
    om.add(blob(b.plan, b.side, 24, 18), 0, b.y, b.z, b.hx + 0.035, b.hy + 0.035, b.hz + 0.035, '#000000');
    if (B && !look.see) om.add(blob(B.plan, B.side, 24, 18), 0, B.y, B.z, B.hx + 0.035, B.hy + 0.035, B.hz + 0.035, '#000000');
    outline = new THREE.Mesh(om.build(), new THREE.MeshBasicMaterial({ color: mix(look.paint, '#2A1E3A', 0.78), side: THREE.BackSide }));
    chassis.add(outline);
  }

  // see-through glass (riding along)
  let glassMat: THREE.Material | null = null;
  if (look.see && shape.bubble) {
    const B = shape.bubble, gm = new Merge();
    gm.add(blob(B.plan, B.side, segs[0], segs[1]), 0, B.y, B.z, B.hx * 1.003, B.hy * 1.003, B.hz * 1.003, glassOnly);
    glassMat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false });
    const glass = new THREE.Mesh(gm.build(), glassMat);
    glass.renderOrder = 2;
    chassis.add(glass);
  }

  // the pizza sign on the roof
  let signMat: THREE.MeshToonMaterial | null = null, signLit: THREE.MeshBasicMaterial | null = null, signMesh: THREE.Mesh | null = null;
  if (look.roofSign) {
    const P = shape.bubble ?? shape.body;
    const roofY = top(P) - 0.03, z = P.z - (shape.bubble ? 0.12 : 0);
    const sm = new Merge();
    sm.add(SHAPES.cyl12, 0, roofY, z, 0.1, 0.2, 0.1, '#3B3550');
    sm.add(blob(2.4, 2.2, 14, 8), 0, roofY, z, 0.22, 0.05, 0.16, '#3B3550');
    // discs facing forwards and backwards: crust, sauce, cheese, pepperoni (each centred on the sign)
    const disc = (r: number, t: number, c: string, x = 0, y = 0) =>
      sm.add(SHAPES.cyl24, x, roofY + 0.52 + y, z - t / 2, r * 2, t, r * 2, c, 0, Math.PI / 2);
    const work = look.work ?? 'pizza';
    if (work === 'pizza' || work === 'none') {
      disc(0.36, 0.12, '#E8A45C');
      disc(0.3, 0.13, '#E0452F');
      disc(0.26, 0.14, '#FFE08A');
      for (const [x, y] of [[-0.1, 0.08], [0.11, 0.06], [0, -0.12], [-0.12, -0.08], [0.12, -0.1]]) disc(0.05, 0.15, '#C8321F', x, y);
    } else {
      // a round sign with the shop's badge on both faces
      disc(0.37, 0.1, '#3B3550');
      badgeInto(sm, work, 0, roofY + 0.52, z + 0.05, 0.34, 0);
      badgeInto(sm, work, 0, roofY + 0.52, z - 0.05, 0.34, Math.PI);
    }
    signMat = toon();
    signLit = new THREE.MeshBasicMaterial({ vertexColors: true });
    signMesh = new THREE.Mesh(sm.build(), signMat);
    chassis.add(signMesh);
  }

  // wheels: front pair on steering pivots (your car only)
  const pivots: THREE.Group[] = [], spins: THREE.Mesh[] = [];
  const wheelMat = low ? null : toon();
  if (wheelMat) {
    for (const z of [W.zf, W.zr]) for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * W.x * sc, W.r * sc, z * sc);
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.scale.setScalar(sc);
      pivot.add(w);
      root.add(pivot);
      spins.push(w);
      if (z > 0) pivots.push(pivot);
    }
  }

  if (look.shadow !== false) {
    const blobMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.5 * sc, 4.6 * sc).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blobTex(), color: '#2A2050', transparent: true, opacity: 0.38, depthWrite: false }));
    blobMesh.position.y = 0.02;
    blobMesh.renderOrder = 1;
    root.add(blobMesh);
  }

  let roll = 0, pit = 0, hopV = 0, hopY = 0, spin = 0;
  return {
    root, chassis, shape,
    pose(dt, steer, speed, lean, pitch) {
      for (const p of pivots) p.rotation.y = -steer * 0.5;
      spin += (speed / (W.r * sc)) * dt;
      for (const w of spins) w.rotation.x = spin;
      const k = 1 - Math.exp(-8 * dt);
      roll += (lean - roll) * k;
      pit += (pitch - pit) * k;
      hopV -= 22 * hopY * dt + 6 * hopV * dt;
      hopY += hopV * dt;
      chassis.rotation.set(pit, 0, roll);
      chassis.position.y = Math.max(-0.05, hopY);
    },
    lights(head, brake, hazard) {
      headMat.emissiveIntensity = head || hazard ? 1.2 : 0;
      tailMat.emissiveIntensity = brake || hazard ? 1.6 : head ? 0.6 : 0;
      if (signMesh && signMat && signLit) signMesh.material = head ? signLit : signMat;
    },
    hop(h) { hopV = Math.max(hopV, h); },
    setInside(inside) {
      if (outline) outline.visible = !inside;
      if (signMesh) signMesh.visible = !inside;
    },
    dispose() {
      root.traverse((o) => { const mm = o as THREE.Mesh; if (mm.geometry) mm.geometry.dispose(); });
      wheelGeo.dispose();
      glassMat?.dispose();
      headMat.dispose(); tailMat.dispose(); signMat?.dispose(); signLit?.dispose(); wheelMat?.dispose(); bodyMat.dispose();
      if (outline) (outline.material as THREE.Material).dispose();
    },
  };
}

/** A traffic car: model 0 a pod, 1 a loaf van, 2 a round bean. Three draw calls and a shadow. */
export function buildNpcCar(model: number, paint: string, scale: number, lowPower = false): CarModel {
  return buildCar(NPC_SHAPES[((model % 3) + 3) % 3], { paint, scale, detail: lowPower ? 'tiny' : 'low' });
}

/** A parked car's geometry (no lights, wheels as part of the body), to copy into the town's merged meshes. */
export function parkedCarGeometry(model: number, paint: string): THREE.BufferGeometry {
  const shape = NPC_SHAPES[((model % 3) + 3) % 3];
  const local = new Merge();
  bodyInto(local, shape, { paint, detail: 'low' }, [16, 12]);
  const W = shape.wheel;
  for (const z of [W.zf, W.zr]) for (const s of [-1, 1]) local.add(SHAPES.ballLo, s * W.x, W.r, z, W.w * 0.6, W.r, W.r, '#3B3550');
  for (const p of [-1, 1]) {
    const x = p * shape.body.hx * 0.56, y = shape.body.y + shape.body.hy * 0.22;
    local.add(SHAPES.ballLo, x, y, surfZ(shape.body, x, y) - 0.06, 0.18, 0.18, 0.1, '#FFFBEA');
  }
  return local.build();
}

/** The pizza box's lid: a red pizza logo on kraft card. */
function lidTexture() {
  return canvasTexture(128, 128, (c) => {
    c.fillStyle = '#E9C28E'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#C99B62'; c.lineWidth = 4; c.strokeRect(4, 4, 120, 120);
    c.fillStyle = '#FF5A4E'; c.beginPath(); c.arc(64, 56, 30, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(64, 56, 22, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#D8402F';
    for (const [x, y] of [[56, 48], [72, 50], [64, 66], [54, 62], [74, 63]]) { c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#D8402F'; c.font = `700 20px ${FONT}`; c.textAlign = 'center'; c.fillText('HOT!', 64, 112);
  });
}

export interface Cockpit {
  group: THREE.Group;
  /** steer -1..1, speed km/h, horn pressed, lateral g (for the dangling air freshener), seconds since a bump, wipers on. */
  update(dt: number, o: { steer: number; kmh: number; horn: boolean; lat: number; bump: number; wipers: boolean; t: number; reduced: boolean }): void;
  dispose(): void;
}

/**
 * The inside of the car for the driver's seat view: the bubble's painted frame from inside, a soft round
 * dashboard with a round speedometer, the steering wheel, and the pizza box on the passenger seat. Turning round
 * (look.ts) shows the rest: door panels below the side windows with an armrest and a handle, a mirror outside each
 * front corner, a carpet, a little console between the seats, and a back seat with more of what the car carries.
 * `pizza`: a pizza box rides on the passenger seat (not on trips to the market); 'cone' puts a big toy ice cream
 * cone there instead (the ice cream van, or Sundae Shore's car), 'cake' a pink cake box (Bakery Bay's car).
 * `work`: whose air freshener hangs from the roof (a pizza slice, or the shop's badge).
 * `rear`: build the back seat (the van has its parlour behind the cab instead).
 */
export function buildCockpit(shape: CarShape, paint: string, pizza: boolean | 'cone' | 'cake' = true, work: CarWork = 'pizza', rear = true): Cockpit {
  const g = new THREE.Group();
  g.visible = false;
  const m = new Merge();
  const B = shape.bubble!, b = shape.body;
  const lining = '#D9D5CE', trim = mix(paint, '#1E2024', 0.35);
  const floor = top(b) - 0.02;
  // the window line: below it the doors are solid (you see the door panel, not the road)
  const belt = top(b) + 0.2;
  const doorCard = mix(paint, '#F4EEE4', 0.72), sill = mix(paint, '#FFFFFF', 0.1);
  // the bubble's roof and pillars, seen from inside (the glass is left out, so you see through it)
  const frame = bubbleColor(lining, null, false);
  m.add(blob(B.plan, B.side, 36, 36), 0, B.y, B.z, B.hx - 0.02, B.hy - 0.02, B.hz - 0.02, (x, y, z) => {
    const c = frame(x, y, z), wy = B.y + y * (B.hy - 0.02), { fwd } = blobAngles(x, y, z);
    if (fwd < 62) return c;
    // doors and the back below the window line: a painted sill, then the door card
    if (wy < belt) return wy > belt - 0.05 ? sill : doorCard;
    return c;
  });
  const shell = m.build();
  const lineMat = toon({ side: THREE.BackSide, emissive: '#1E2024', emissiveIntensity: 0.5 });
  g.add(new THREE.Mesh(shell, lineMat));

  const d = shape.dash, inner = new Merge();
  // the dashboard: a soft pillow across the front, cream on top, paint below
  inner.add(blob(3.2, 2.4, 28, 16), 0, d.y, d.z, d.w / 2, 0.13, 0.22, (_x, y) => (y > 0.35 ? '#3A3D42' : trim));
  // a round pod for the speedometer, in the middle where the wheel can't hide it
  inner.add(SHAPES.cyl24, 0.02, d.y + 0.08, d.z - 0.12, 0.27, 0.08, 0.27, '#26282C', 0, -Math.PI / 2 + 0.35);
  // the carpet, a soft floor over the body's top
  inner.add(blob(3, 3, 24, 8), 0, floor - 0.005, B.z, B.hx * 0.9, 0.025, B.hz * 0.92, '#5B5466');
  // seats: soft cushions on the body's floor; low backs with a little headrest, so you can look back over them
  const seat = '#4A4E55', stripe = mix(paint, '#4A4E55', 0.55);
  const sb = shape.eye[2] - 0.2;
  for (const x of [shape.eye[0], -shape.eye[0]]) {
    inner.add(blob(3, 2.4, 18, 12), x, floor + 0.06, shape.eye[2] + 0.12, 0.26, 0.08, 0.26, seat);
    inner.add(blob(3, 2.4, 18, 12), x, floor + 0.27, sb, 0.25, 0.22, 0.07, (xx) => (Math.abs(xx) < 0.22 ? stripe : seat));
    inner.add(blob(2.6, 2.4, 14, 10), x, floor + 0.56, sb - 0.02, 0.13, 0.08, 0.06, seat);
  }
  // a little console between the seats, with a round gear knob
  inner.add(blob(3, 2.4, 14, 10), 0, floor + 0.08, shape.eye[2] + 0.2, 0.07, 0.08, 0.24, '#3A3D42');
  inner.add(SHAPES.ball, 0, floor + 0.2, shape.eye[2] + 0.34, 0.04, 0.04, 0.04, paint);
  // door panels: an armrest and a door pull on each side, just under the window line
  for (const s of [1, -1]) {
    const az = shape.eye[2] + 0.05, ay = belt - 0.12;
    const ax = s * (surfX(B, ay, az) - 0.07);
    inner.add(blob(3, 2.4, 14, 8), ax, ay, az, 0.05, 0.035, 0.24, trim);
    inner.add(blob(2.4, 2.4, 10, 8), ax - s * 0.01, ay + 0.07, az + 0.22, 0.03, 0.02, 0.06, '#C9CED6');
  }
  // the back seat: a bench against the back of the bubble
  const rz = surfZ(B, 0, floor + 0.3, -1) + 0.06;
  if (rear) {
    const bw = Math.max(0.3, surfX(B, floor + 0.2, rz + 0.25) - 0.1);
    inner.add(blob(3, 2.4, 20, 12), 0, floor + 0.07, rz + 0.27, bw, 0.08, 0.19, seat);
    inner.add(blob(3, 2.4, 20, 12), 0, floor + 0.3, rz + 0.06, bw, 0.24, 0.07, (xx) => (Math.abs(xx) > 0.3 && Math.abs(xx) < 0.4 ? stripe : seat), 0, -0.18);
  }
  g.add(new THREE.Mesh(inner.build(), toon({ emissive: '#1E2024', emissiveIntensity: 0.35 })));

  // the wing mirrors, just outside each front corner of the side windows (you see the left one looking left)
  const mm = new Merge();
  for (const s of [1, -1]) {
    const my = belt + 0.04, mz = B.z + B.hz * 0.55, mx = s * (surfX(B, my, mz) + 0.1);
    mm.add(SHAPES.cyl8, mx, my - 0.02, mz, 0.025, 0.1, 0.025, trim, 0, 0, s * Math.PI / 2);
    mm.add(blob(2.6, 2.4, 14, 10), mx, my, mz, 0.065, 0.05, 0.04, paint);
    mm.add(blob(2.6, 2.4, 14, 10), mx, my, mz - 0.025, 0.055, 0.04, 0.02, (_x, y) => (y > 0.45 ? '#FFFFFF' : '#9FD4F0'), s * -0.25);
  }
  g.add(new THREE.Mesh(mm.build(), toon({ emissive: '#1E2024', emissiveIntensity: 0.15 })));

  // speedometer: a round dial, redrawn when the number changes
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const sctx = cv.getContext('2d')!;
  const speedTex = new THREE.CanvasTexture(cv);
  speedTex.colorSpace = THREE.SRGBColorSpace;
  const speedo = new THREE.Mesh(new THREE.CircleGeometry(0.115, 28), new THREE.MeshBasicMaterial({ map: speedTex }));
  speedo.position.set(0.02, d.y + 0.08 + Math.sin(0.35) * 0.085, d.z - 0.12 - Math.cos(0.35) * 0.085);
  speedo.rotation.order = 'YXZ';
  speedo.rotation.set(-0.35, Math.PI, 0);
  g.add(speedo);
  let shown = -1;
  const drawSpeed = (kmh: number) => {
    const c = sctx;
    c.clearRect(0, 0, 128, 128);
    c.fillStyle = '#FFFDF6'; c.beginPath(); c.arc(64, 64, 62, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#FFC94A'; c.lineWidth = 8; c.beginPath(); c.arc(64, 64, 52, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
    const f = Math.min(1, kmh / 90);
    c.strokeStyle = '#FF5A4E'; c.lineWidth = 8; c.lineCap = 'round';
    c.beginPath(); c.arc(64, 64, 52, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * f)); c.stroke();
    const a = Math.PI * (0.75 + 1.5 * f);
    c.strokeStyle = '#3B3550'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a) * 40, 64 + Math.sin(a) * 40); c.stroke();
    c.fillStyle = '#3B3550'; c.beginPath(); c.arc(64, 64, 7, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3B3550'; c.font = `700 26px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(kmh), 64, 96);
    c.font = `700 12px ${FONT}`; c.fillStyle = '#7A6E8A'; c.fillText('km/h', 64, 116);
    speedTex.needsUpdate = true;
  };

  // steering wheel on a tilted column; the horn pad lights up
  const st = shape.steering;
  const column = new THREE.Group();
  column.position.set(st.x, st.y, st.z);
  column.rotation.x = st.tilt;
  const wheel = new THREE.Group();
  column.add(wheel);
  const wm = new Merge();
  wm.geo(new THREE.TorusGeometry(st.r, 0.03, 10, 28), new THREE.Matrix4(), '#232529');
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) wm.add(SHAPES.cyl8, 0, 0, 0, 0.04, st.r, 0.03, '#44484E', 0, 0, -a);
  wm.add(SHAPES.cyl12, 0, 0, -0.3, 0.07, 0.3, 0.07, '#232529', 0, Math.PI / 2);
  const wheelMat = toon({ emissive: '#1E2024', emissiveIntensity: 0.4 });
  wheel.add(new THREE.Mesh(wm.build(), wheelMat));
  const hornMat = toon({ color: '#FF5A4E', vertexColors: false, emissive: '#FF6A3D', emissiveIntensity: 0 });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.045, 18).rotateX(Math.PI / 2), hornMat);
  wheel.add(hub);
  g.add(column);

  // the pizza box on the passenger seat, a little forward so you can see it
  const lid = lidTexture();
  const kraftMat = toon({ color: '#E9C28E', vertexColors: false });
  const box = new THREE.Group();
  box.add(new THREE.Mesh(roundBox(0.4, 0.07, 0.4, 0.015, 2), kraftMat));
  const lidMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ map: lid }));
  lidMesh.position.y = 0.0705;
  box.add(lidMesh);
  const boxHome = new THREE.Vector3(-0.26, floor + 0.14, shape.eye[2] + 0.62);
  box.position.copy(boxHome);
  box.rotation.y = Math.PI + 0.25;   // the lid's top edge away from you, so HOT! reads the right way up
  box.visible = pizza === true || pizza === 'cake';
  if (pizza === 'cake') {
    // Bakery Bay's pink cake box, tied with a ribbon
    box.clear();
    const cake = new Merge();
    cake.add(roundBox(0.36, 0.2, 0.36, 0.02, 2), 0, 0, 0, 1, 1, 1, '#F7B6C8');
    cake.add(roundBox(0.37, 0.205, 0.06, 0.01, 1), 0, 0, 0, 1, 1, 1, '#FFFFFF');
    cake.add(roundBox(0.06, 0.205, 0.37, 0.01, 1), 0, 0, 0, 1, 1, 1, '#FFFFFF');
    cake.add(SHAPES.ballLo, 0, 0.22, 0, 0.06, 0.04, 0.06, '#FFFFFF');
    box.add(new THREE.Mesh(cake.build(), toon()));
  }
  g.add(box);
  if (pizza === 'cone') {
    // a cone (pointing down) with two scoops, wedged on the passenger seat
    const cm = new Merge();
    cm.add(SHAPES.cone16, 0, 0.32, 0, 0.2, 0.3, 0.2, (x, _y, z) => ((Math.floor((Math.atan2(z, x) + Math.PI) * 3) % 2) ? '#E8A45C' : '#D48A3E'), 0, Math.PI);
    cm.add(SHAPES.ball, 0, 0.38, 0, 0.13, 0.12, 0.13, '#FFB3C7');
    cm.add(SHAPES.ball, 0, 0.53, 0, 0.11, 0.1, 0.11, '#BFF0D8');
    cm.add(SHAPES.ball, 0.02, 0.66, 0, 0.035, 0.035, 0.035, '#E0303F');
    const cone = new THREE.Mesh(cm.build(), toon({ emissive: '#2A2340', emissiveIntensity: 0.2 }));
    cone.position.set(boxHome.x, floor + 0.02, boxHome.z - 0.1);
    cone.rotation.z = -0.25;
    g.add(cone);
  }

  // on the back seat: more of what the car carries (a stack of pizza boxes, a cake box, a cool box with a cone),
  // or the shopping bags on a trip to the market
  if (rear) {
    const cargo = new Merge(), cz = rz + 0.27, cy = floor + 0.15, cx = -0.16;
    if (pizza === true) {
      // three boxes, a little askew, the lid of the top one showing
      for (let k = 0; k < 3; k++) cargo.add(roundBox(0.4, 0.07, 0.4, 0.015, 2), cx, cy + k * 0.075, cz, 1, 1, 1, '#E9C28E', Math.PI + 0.12 * (k - 1));
      const l = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ map: lid }));
      l.position.set(cx, cy + 2 * 0.075 + 0.0705, cz);
      l.rotation.y = 0.12;   // HOT! reads the right way up as you look back at it
      g.add(l);
    } else if (pizza === 'cake') {
      cargo.add(roundBox(0.36, 0.2, 0.36, 0.02, 2), cx, cy, cz, 1, 1, 1, '#F7B6C8', 0.2);
      cargo.add(roundBox(0.37, 0.205, 0.06, 0.01, 1), cx, cy, cz, 1, 1, 1, '#FFFFFF', 0.2);
      cargo.add(roundBox(0.06, 0.205, 0.37, 0.01, 1), cx, cy, cz, 1, 1, 1, '#FFFFFF', 0.2);
      cargo.add(SHAPES.ballLo, cx, cy + 0.22, cz, 0.06, 0.04, 0.06, '#FFFFFF');
      cargo.add(roundBox(0.24, 0.14, 0.24, 0.02, 2), cx + 0.32, cy, cz + 0.02, 1, 1, 1, '#FFF4DF', -0.3);
      cargo.add(SHAPES.ball, cx + 0.32, cy + 0.17, cz + 0.02, 0.06, 0.04, 0.06, '#FF9CB8');
    } else if (pizza === 'cone') {
      // a mint cool box, a cone poking out of it
      cargo.add(roundBox(0.42, 0.24, 0.3, 0.04, 2), cx, cy, cz, 1, 1, 1, '#8FE3CF', 0.1);
      cargo.add(roundBox(0.44, 0.05, 0.32, 0.02, 2), cx, cy + 0.24, cz, 1, 1, 1, '#FFFFFF', 0.1);
      cargo.add(SHAPES.cone16, cx + 0.3, cy + 0.02, cz, 0.13, 0.22, 0.13, '#E8A45C', 0, Math.PI);
      cargo.add(SHAPES.ball, cx + 0.3, cy + 0.27, cz, 0.09, 0.08, 0.09, '#FFB3C7');
    } else {
      // shopping bags: kraft paper, greens and a loaf poking out
      cargo.add(roundBox(0.3, 0.32, 0.2, 0.02, 2), cx, cy - 0.06, cz, 1, 1, 1, '#D9B07A', 0.15);
      cargo.add(SHAPES.ball, cx - 0.05, cy + 0.3, cz, 0.08, 0.07, 0.07, '#6DBA4E');
      cargo.add(SHAPES.cyl8, cx + 0.07, cy + 0.2, cz, 0.06, 0.24, 0.06, '#E8A45C', 0, 0, -0.3);
      cargo.add(roundBox(0.26, 0.26, 0.18, 0.02, 2), cx + 0.34, cy - 0.06, cz + 0.02, 1, 1, 1, '#FFFDF6', -0.2);
      cargo.add(SHAPES.ball, cx + 0.34, cy + 0.22, cz + 0.02, 0.07, 0.06, 0.07, '#E0452F');
    }
    g.add(new THREE.Mesh(cargo.build(), toon({ emissive: '#1E2024', emissiveIntensity: 0.15 })));
  }
  if (work === 'cafe') {
    // Latte Lagoon's car: a cardboard cup carrier with four lidded coffees on the passenger seat
    const cc = new Merge();
    cc.add(roundBox(0.34, 0.06, 0.34, 0.01, 1), 0, 0.03, 0, 1, 1, 1, '#C9A27A');
    for (const [x, z] of [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]]) {
      cc.add(SHAPES.cyl12, x, 0.13, z, 0.11, 0.18, 0.11, '#FFF4E6');
      cc.add(SHAPES.cyl12, x, 0.12, z, 0.115, 0.06, 0.115, '#1F8A8A');
      cc.add(SHAPES.cyl12, x, 0.235, z, 0.12, 0.03, 0.12, '#FFFFFF');
    }
    const carrier = new THREE.Mesh(cc.build(), toon());
    carrier.position.set(boxHome.x, floor + 0.1, boxHome.z - 0.05);
    g.add(carrier);
  }

  // a pizza-slice air freshener swinging under the roof
  const fresh = new THREE.Group();
  const roofIn = top(B) - 0.06;
  fresh.position.set(0.02, roofIn - 0.06, B.z + B.hz * 0.45);
  fresh.scale.setScalar(0.6);
  const fm = new Merge();
  fm.add(SHAPES.cyl8, 0, -0.12, 0, 0.006, 0.12, 0.006, '#FFFFFF');
  if (work === 'pizza') {
    fm.poly([V(-0.05, -0.12, 0), V(0.05, -0.12, 0), V(0, -0.24, 0)], '#FFD45C', V(0, -0.15, -1));
    fm.poly([V(-0.05, -0.12, 0.001), V(0.05, -0.12, 0.001), V(0, -0.24, 0.001)], '#FFD45C', V(0, -0.15, 1));
    fm.add(SHAPES.cyl12, -0.055, -0.125, 0, 0.03, 0.11, 0.03, '#E8A45C', 0, 0, -Math.PI / 2);
    fm.add(SHAPES.ballLo, -0.01, -0.16, 0.004, 0.015, 0.015, 0.006, '#E0452F');
  } else if (work === 'cafe') {
    // a big coffee bean, with its crease
    fm.add(SHAPES.ballLo, 0, -0.18, 0, 0.045, 0.065, 0.018, '#5A3420');
    fm.add(SHAPES.cyl8, 0, -0.18, 0.012, 0.006, 0.05, 0.006, '#2E1A0F', 0, 0, 0.25);
    fm.add(SHAPES.cyl8, 0, -0.18, -0.012, 0.006, 0.05, 0.006, '#2E1A0F', 0, 0, 0.25);
  } else if (work === 'none') {
    // a little green tree, the classic
    fm.poly([V(0, -0.11, 0), V(-0.05, -0.2, 0), V(0.05, -0.2, 0)], '#3E8E5A', V(0, -0.15, -1));
    fm.poly([V(0, -0.11, 0.001), V(0.05, -0.2, 0.001), V(-0.05, -0.2, 0.001)], '#3E8E5A', V(0, -0.15, 1));
    fm.add(SHAPES.cyl8, 0, -0.24, 0, 0.012, 0.04, 0.012, '#8A5E3C');
  } else {
    // the shop's badge, on both sides
    badgeInto(fm, work, 0, -0.18, 0.002, 0.06, 0);
    badgeInto(fm, work, 0, -0.18, -0.002, 0.06, Math.PI);
  }
  fresh.add(new THREE.Mesh(fm.build(), toon()));
  g.add(fresh);

  // wipers (shown in the rain): sweeping arcs low on the windscreen
  const wipers: THREE.Group[] = [];
  const wz = surfZ(B, 0, B.y + 0.05) - 0.06;
  for (const x of [0.4, -0.2]) {
    const w = new THREE.Group();
    w.position.set(x, B.y + 0.06, wz);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6).translate(0, 0.3, 0), toon({ color: '#3B3550', vertexColors: false }));
    w.rotation.x = 0.7;
    w.add(arm);
    w.visible = false;
    g.add(w);
    wipers.push(w);
  }

  let swing = 0, swingV = 0, boxHop = 0, boxV = 0;
  return {
    group: g,
    update(dt, o) {
      wheel.rotation.z = o.steer * Math.PI * 0.5;
      hornMat.emissiveIntensity = o.horn ? 1.2 : 0;
      const k = Math.round(o.kmh);
      if (k !== shown) { shown = k; drawSpeed(k); }
      // the freshener swings against the turn, the pizza hops on bumps and slides a little in turns
      if (!o.reduced) {
        swingV += (-30 * (swing - o.lat * 0.05) - 2.5 * swingV) * dt;
        swing += swingV * dt;
        fresh.rotation.z = Math.max(-0.8, Math.min(0.8, swing));
        if (o.bump < 0.02) boxV = Math.max(boxV, 1.4);
        boxV -= 9.8 * dt; boxHop = Math.max(0, boxHop + boxV * dt);
        if (boxHop === 0 && boxV < 0) boxV = 0;
        box.position.set(boxHome.x + Math.max(-0.06, Math.min(0.06, o.lat * 0.01)), boxHome.y + boxHop, boxHome.z);
        box.rotation.z = boxHop * 1.5;
      }
      for (const [i, w] of wipers.entries()) {
        w.visible = o.wipers;
        if (o.wipers) w.rotation.z = 1.2 - Math.abs(Math.sin(o.t * 1.8 + i * 0.1)) * 1.3;
      }
    },
    dispose() {
      g.traverse((c) => {
        const mm = c as THREE.Mesh;
        if (mm.geometry) mm.geometry.dispose();
        if (mm.material) (Array.isArray(mm.material) ? mm.material : [mm.material]).forEach((x) => x.dispose());
      });
      speedTex.dispose(); lid.dispose();
    },
  };
}

/** A tag like "Ana" on a stick for the customer (drawn once). */
export function nameTagTexture(text: string) {
  return canvasTexture(256, 80, (c) => {
    c.font = `700 40px ${FONT}`;
    const w = Math.min(240, c.measureText(text).width + 40);
    c.fillStyle = '#2B2118'; roundRect(c, 128 - w / 2, 8, w, 62, 24); c.fill();
    c.fillStyle = '#FFFDF6'; roundRect(c, 128 - w / 2 + 4, 12, w - 8, 54, 20); c.fill();
    c.fillStyle = '#2B2118'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 128, 41, 220);
  });
}
