// Low-poly cars in the Sunday Driver style: two tapered blocks, octagonal wheels and flat decals.
// The car faces +Z, +Y is up and the driver (left-hand drive) sits on the +X side.

import * as THREE from 'three';
import { FONT, Merge, SHAPES, V, canvasTexture, mix, roundRect, softRect, vertexLambert } from './kit';

interface Blk { b: { x: number; y: number; zb: number; zf: number }; t: { x: number; yb: number; yf: number; zb: number; zf: number } }
export interface CarShape {
  body: Blk;
  cabin: Blk;
  wheel: { r: number; w: number; x: number; zf: number; zr: number };
  mirror: { x: number; y: number; z: number };
  /** Driver's eye and where it looks (car-local). */
  eye: [number, number, number];
  look: [number, number, number];
  dash: { w: number; h: number; d: number; y: number; z: number };
  steering: { x: number; y: number; z: number; r: number; tilt: number };
  floorY: number;
  roofY: number;
  sill: number;
}

/** The delivery hatchback (Sunday Driver's hatchback). */
export const HATCH: CarShape = {
  body: { b: { x: 0.86, y: 0.26, zb: -1.95, zf: 2.0 }, t: { x: 0.86, yb: 1.0, yf: 0.86, zb: -1.93, zf: 1.92 } },
  cabin: { b: { x: 0.82, y: 0.99, zb: -1.9, zf: 0.7 }, t: { x: 0.7, yb: 1.66, yf: 1.66, zb: -1.76, zf: -0.12 } },
  wheel: { r: 0.33, w: 0.22, x: 0.81, zf: 1.28, zr: -1.28 },
  mirror: { x: 0.95, y: 1.11, z: 0.66 },
  eye: [0.36, 1.3, -0.42], look: [-0.9, 1.22, 10],
  dash: { w: 1.66, h: 0.24, d: 0.5, y: 0.9, z: 0.62 },
  steering: { x: 0.36, y: 0.95, z: 0.24, r: 0.18, tilt: -0.45 },
  floorY: 1.012, roofY: 1.625, sill: 1.12,
};

/** The fast car (Sunday Driver's sports car), squeezed to the same length. */
export const SPORT: CarShape = {
  body: { b: { x: 0.9, y: 0.22, zb: -1.98, zf: 2.06 }, t: { x: 0.88, yb: 0.82, yf: 0.6, zb: -1.96, zf: 1.9 } },
  cabin: { b: { x: 0.82, y: 0.77, zb: -1.25, zf: 0.5 }, t: { x: 0.66, yb: 1.22, yf: 1.22, zb: -0.9, zf: -0.18 } },
  wheel: { r: 0.34, w: 0.27, x: 0.82, zf: 1.3, zr: -1.26 },
  mirror: { x: 0.96, y: 0.9, z: 0.46 },
  eye: [0.38, 1.07, -0.55], look: [-0.9, 1.0, 10],
  dash: { w: 1.72, h: 0.16, d: 0.36, y: 0.68, z: 0.24 },
  steering: { x: 0.38, y: 0.74, z: 0.02, r: 0.17, tilt: -0.6 },
  floorY: 0.83, roofY: 1.19, sill: 0.9,
};

type Quad = [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

/** The 8 corners and named faces of a tapered block. */
function block(k: Blk) {
  const { b, t } = k;
  const v = [
    V(-b.x, b.y, b.zb), V(-b.x, b.y, b.zf), V(b.x, b.y, b.zf), V(b.x, b.y, b.zb),
    V(-t.x, t.yb, t.zb), V(-t.x, t.yf, t.zf), V(t.x, t.yf, t.zf), V(t.x, t.yb, t.zb),
  ];
  const c = v.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / 8);
  const faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].map((ix) => ix.map((i) => v[i]));
  return {
    c, faces,
    front: [v[1], v[2], v[6], v[5]] as Quad, back: [v[3], v[0], v[4], v[7]] as Quad,
    left: [v[3], v[2], v[6], v[7]] as Quad, right: [v[0], v[1], v[5], v[4]] as Quad,
    top: [v[4], v[7], v[6], v[5]] as Quad,
  };
}
const bil = (q: Quad, u: number, w: number) => new THREE.Vector3()
  .addScaledVector(q[0], (1 - u) * (1 - w)).addScaledVector(q[1], u * (1 - w)).addScaledVector(q[2], u * w).addScaledVector(q[3], (1 - u) * w);

/** A flat decal on a block face, lifted a few mm off it. */
function decal(m: Merge, q: Quad, u0: number, u1: number, v0: number, v1: number, inside: THREE.Vector3, color: string) {
  const pts = [bil(q, u0, v0), bil(q, u1, v0), bil(q, u1, v1), bil(q, u0, v1)];
  const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
  const fc = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(0.25);
  if (n.dot(fc.clone().sub(inside)) < 0) n.negate();
  pts.forEach((p) => p.addScaledVector(n, 0.008));
  m.poly(pts, color, fc.clone().addScaledVector(n, -1));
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
  dispose(): void;
}

export interface CarLook { paint: string; roofSign?: boolean; stripes?: boolean; wing?: boolean; scale?: number; shadow?: boolean }

const blobTex = (() => { let t: THREE.Texture | null = null; return () => (t ??= softRect(64, 0.3)); })();

export function buildCar(shape: CarShape, look: CarLook): CarModel {
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  const sc = look.scale ?? 1;
  chassis.scale.setScalar(sc);
  const paint = look.paint, trim = mix(paint, '#000000', 0.38);
  const body = block(shape.body), cabin = block(shape.cabin);

  const m = new Merge();
  for (const f of body.faces) m.poly(f, paint, body.c);
  for (const f of cabin.faces) m.poly(f, paint, cabin.c);
  const D = (q: Quad, u0: number, u1: number, v0: number, v1: number, c: THREE.Vector3, col: string, into = m) => decal(into, q, u0, u1, v0, v1, c, col);
  const glass = '#2C3B4E', plate = '#F4F1E8', dark = '#2A2F37';
  D(body.front, 0.34, 0.66, 0.5, 0.78, body.c, dark); D(body.front, 0, 1, 0, 0.26, body.c, trim);
  D(body.back, 0.38, 0.62, 0.32, 0.55, body.c, plate); D(body.back, 0, 1, 0, 0.24, body.c, trim);
  D(body.left, 0, 1, 0, 0.16, body.c, trim); D(body.right, 0, 1, 0, 0.16, body.c, trim);
  for (const side of [cabin.left, cabin.right]) for (const [u0, u1] of [[0.06, 0.46], [0.54, 0.92]]) D(side, u0, u1, 0.12, 0.88, cabin.c, glass);
  D(cabin.front, 0.05, 0.95, 0.08, 0.9, cabin.c, glass);
  D(cabin.back, 0.08, 0.92, 0.1, 0.88, cabin.c, glass);
  if (look.stripes) {
    for (const [u0, u1] of [[0.36, 0.45], [0.55, 0.64]]) {
      D(body.top, u0, u1, 0, 1, body.c, '#FFFFFF');
      D(cabin.top, u0, u1, 0, 1, cabin.c, '#FFFFFF');
      D(body.front, u0, u1, 0.3, 1, body.c, '#FFFFFF');
    }
  }
  for (const s of [-1, 1]) m.box(s * shape.mirror.x, shape.mirror.y - 0.07, shape.mirror.z, 0.18, 0.14, 0.16, paint);
  if (look.wing) {
    const zb = shape.body.t.zb + 0.15, y = shape.body.t.yb;
    m.box(0, y + 0.18, zb, 1.7, 0.05, 0.34, dark);
    for (const s of [-0.6, 0.6]) m.box(s, y, zb, 0.06, 0.2, 0.12, dark);
  }
  const bodyMesh = new THREE.Mesh(m.build(), vertexLambert());
  chassis.add(bodyMesh);

  // lamps: their own meshes so they can light up
  const headM = new Merge(), tailM = new Merge();
  D(body.front, 0.05, 0.27, 0.56, 0.86, body.c, '#FFF3C4', headM); D(body.front, 0.73, 0.95, 0.56, 0.86, body.c, '#FFF3C4', headM);
  D(body.back, 0.04, 0.24, 0.58, 0.86, body.c, '#D9343A', tailM); D(body.back, 0.76, 0.96, 0.58, 0.86, body.c, '#D9343A', tailM);
  const headMat = new THREE.MeshLambertMaterial({ color: '#FFF3C4', emissive: '#FFF3C4', emissiveIntensity: 0, flatShading: true });
  const tailMat = new THREE.MeshLambertMaterial({ color: '#D9343A', emissive: '#FF2A2A', emissiveIntensity: 0, flatShading: true });
  chassis.add(new THREE.Mesh(headM.build(), headMat), new THREE.Mesh(tailM.build(), tailMat));

  // the pizza sign on the roof
  let signMat: THREE.MeshLambertMaterial | null = null, signLit: THREE.MeshBasicMaterial | null = null, signMesh: THREE.Mesh | null = null;
  if (look.roofSign) {
    const roofY = shape.cabin.t.yb, z = (shape.cabin.t.zb + shape.cabin.t.zf) / 2;
    const sm = new Merge();
    sm.box(0, roofY, z, 0.5, 0.06, 0.3, '#2A2F37');
    sm.box(0, roofY + 0.05, z, 0.08, 0.16, 0.08, '#2A2F37');
    // discs facing forwards and backwards: crust, sauce, cheese, pepperoni (each centred on the sign)
    const disc = (r: number, t: number, c: string, x = 0, y = 0) =>
      sm.add(SHAPES.cyl12, x, roofY + 0.48 + y, z - t / 2, r * 2, t, r * 2, c, 0, Math.PI / 2);
    disc(0.34, 0.12, '#D9A066');
    disc(0.28, 0.13, '#C8321F');
    disc(0.24, 0.14, '#FFE29A');
    for (const [x, y] of [[-0.1, 0.08], [0.11, 0.06], [0, -0.12], [-0.12, -0.08], [0.12, -0.1]]) disc(0.05, 0.15, '#B3302A', x, y);
    signMat = vertexLambert();
    signLit = new THREE.MeshBasicMaterial({ vertexColors: true });
    signMesh = new THREE.Mesh(sm.build(), signMat);
    chassis.add(signMesh);
  }

  // wheels: front pair on steering pivots
  const W = shape.wheel;
  const wm = new Merge();
  wm.add(SHAPES.cyl8, 0, -W.w / 2, 0, W.r * 2, W.w, W.r * 2, '#1D2026');
  wm.add(SHAPES.cyl8, 0, -W.w / 2 - 0.005, 0, W.r * 1.1, W.w + 0.01, W.r * 1.1, '#C9CED6');
  const wheelGeo = wm.build().rotateZ(Math.PI / 2);
  const wheelMat = vertexLambert();
  const pivots: THREE.Group[] = [], spins: THREE.Mesh[] = [];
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

  if (look.shadow !== false) {
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(2.3 * sc, 4.5 * sc).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blobTex(), color: '#000000', transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    blob.position.y = 0.025;
    blob.renderOrder = 1;
    root.add(blob);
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
      headMat.emissiveIntensity = head || hazard ? 1.4 : 0;
      tailMat.emissiveIntensity = brake || hazard ? 1.8 : head ? 0.7 : 0;
      if (signMesh && signMat && signLit) signMesh.material = head ? signLit : signMat;
    },
    hop(h) { hopV = Math.max(hopV, h); },
    dispose() {
      root.traverse((o) => { const mm = o as THREE.Mesh; if (mm.geometry) mm.geometry.dispose(); });
      headMat.dispose(); tailMat.dispose(); signMat?.dispose(); signLit?.dispose(); wheelMat.dispose();
      (bodyMesh.material as THREE.Material).dispose();
    },
  };
}

/** The pizza box's lid: a red pizza logo on kraft card. */
function lidTexture() {
  return canvasTexture(128, 128, (c) => {
    c.fillStyle = '#D9B382'; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = '#B8915E'; c.lineWidth = 4; c.strokeRect(4, 4, 120, 120);
    c.fillStyle = '#E63B2E'; c.beginPath(); c.arc(64, 56, 30, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#FFE29A'; c.beginPath(); c.arc(64, 56, 22, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#B3302A';
    for (const [x, y] of [[56, 48], [72, 50], [64, 66], [54, 62], [74, 63]]) { c.beginPath(); c.arc(x, y, 4, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#C8321F'; c.font = `700 20px ${FONT}`; c.textAlign = 'center'; c.fillText('HOT!', 64, 112);
  });
}

export interface Cockpit {
  group: THREE.Group;
  /** steer -1..1, speed km/h, horn pressed, lateral g (for the dangling air freshener), seconds since a bump, wipers on. */
  update(dt: number, o: { steer: number; kmh: number; horn: boolean; lat: number; bump: number; wipers: boolean; t: number; reduced: boolean }): void;
  dispose(): void;
}

/** The inside of the car for the driver's seat view: dashboard, speedo, steering wheel, the pizza on the passenger seat. */
/** `pizza`: a pizza box rides on the passenger seat (not on trips to the market). */
export function buildCockpit(shape: CarShape, pizza = true): Cockpit {
  const g = new THREE.Group();
  g.visible = false;
  const m = new Merge();
  const d = shape.dash, dashTop = d.y + d.h / 2;
  // dashboard
  m.box(0, d.y - d.h / 2, d.z, d.w, d.h, d.d, '#2D323B');
  m.box(0, dashTop, d.z + d.d / 2 - 0.04, d.w, 0.02, 0.08, '#3A404A');
  m.box(shape.steering.x, dashTop - 0.01, d.z - d.d / 2 + 0.12, 0.42, 0.08, 0.22, '#24282F');   // binnacle
  m.box(-0.06, d.y - 0.06, d.z - d.d / 2 - 0.01, 0.26, 0.14, 0.03, '#1C2633');                 // centre screen
  for (const x of [-0.62, 0.66]) m.box(x, d.y + 0.02, d.z - d.d / 2 - 0.01, 0.16, 0.06, 0.03, '#1C1F24');
  // floor, door panels, roof lining, pillars, sills
  const zb = shape.cabin.b.zb + 0.1, zf = d.z;
  m.box(0, shape.floorY - 0.02, (zb + zf) / 2, 1.7, 0.02, zf - zb, '#262A31');
  for (const s of [1, -1]) {
    m.box(s * (shape.cabin.b.x + 0.01), shape.floorY, (zb + zf) / 2, 0.04, shape.sill - shape.floorY, zf - zb, '#30353E');
    m.box(s * (shape.cabin.b.x - 0.05), shape.sill - 0.03, (zb + zf) / 2, 0.12, 0.06, zf - zb, '#3A404A');
    const pb = V(s * 0.8, shape.cabin.b.y, shape.cabin.b.zf - 0.02), pt = V(s * (shape.cabin.t.x - 0.02), shape.roofY, shape.cabin.t.zf + 0.02);
    const dir = new THREE.Vector3().subVectors(pt, pb);
    const beam = new THREE.Matrix4().compose(pb.clone().add(pt).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()), new THREE.Vector3(0.06, dir.length(), 0.06));
    m.geo(new THREE.BoxGeometry(1, 1, 1), beam, '#2A2F37');
  }
  m.box(0, shape.roofY - 0.01, (shape.cabin.t.zb + shape.cabin.t.zf) / 2, shape.cabin.t.x * 2 - 0.02, 0.02, shape.cabin.t.zf - shape.cabin.t.zb, '#363C46');
  m.box(0, shape.roofY - 0.04, shape.cabin.t.zf, shape.cabin.t.x * 2 - 0.04, 0.04, 0.06, '#2A2F37');
  // the rear-view mirror
  m.box(0, shape.roofY - 0.13, shape.cabin.t.zf + 0.06, 0.2, 0.055, 0.025, '#2A2F37');
  m.box(0, shape.roofY - 0.08, shape.cabin.t.zf + 0.05, 0.02, 0.08, 0.02, '#2A2F37');
  // seats: the passenger's is slid forward with its back folded flat, so the pizza on it is in view
  const cush = Math.max(0.05, (shape.eye[1] - shape.floorY) * 0.25);
  const seatY = shape.floorY + cush, seatZ = shape.eye[2] + 0.05;
  m.box(0.36, shape.floorY, seatZ + 0.05, 0.52, cush, 0.52, '#6B4E3A');
  m.add(SHAPES.box, 0.36, seatY, seatZ - 0.24, 0.52, 0.62, 0.14, '#6B4E3A', 0, -0.2);
  m.box(-0.36, shape.floorY, seatZ + 0.45, 0.52, cush, 0.52, '#6B4E3A');
  m.box(-0.36, shape.floorY, seatZ - 0.1, 0.52, cush + 0.06, 0.6, '#5E4433');
  m.box(0.04, dashTop - 0.01, d.z - d.d / 2 + 0.12, 0.34, 0.19, 0.05, '#24282F');   // speedo pod
  g.add(new THREE.Mesh(m.build(), vertexLambert({ emissive: '#16181C' })));

  // speedometer: a little canvas, redrawn when the number changes
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const sctx = cv.getContext('2d')!;
  const speedTex = new THREE.CanvasTexture(cv);
  speedTex.colorSpace = THREE.SRGBColorSpace;
  const speedo = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ map: speedTex }));
  // it sits in a pod in the middle of the dash, where the steering wheel can't hide it
  const podZ = d.z - d.d / 2 + 0.08;
  speedo.position.set(0.04, dashTop + 0.09, podZ);
  speedo.rotation.set(-0.15, Math.PI, 0);
  speedo.rotation.order = 'YXZ';
  g.add(speedo);
  let shown = -1;
  const drawSpeed = (kmh: number) => {
    sctx.fillStyle = '#10161F'; sctx.fillRect(0, 0, 128, 64);
    sctx.fillStyle = '#7FE0FF'; sctx.font = `700 34px ${FONT}`; sctx.textAlign = 'center'; sctx.textBaseline = 'middle';
    sctx.fillText(String(kmh), 64, 28);
    sctx.fillStyle = '#9AA6B4'; sctx.font = `700 13px ${FONT}`; sctx.fillText('km/h', 64, 52);
    speedTex.needsUpdate = true;
  };

  // steering wheel on a tilted column; the horn pad lights up
  const st = shape.steering;
  const column = new THREE.Group();
  column.position.set(st.x, st.y, st.z);
  column.rotation.x = st.tilt;
  const wheel = new THREE.Group();
  column.add(wheel);
  const rimMat = new THREE.MeshLambertMaterial({ color: '#1F232A', flatShading: true });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(st.r, 0.022, 6, 18), rimMat);
  wheel.add(rim);
  const spokeM = new Merge();
  for (const a of [Math.PI / 2, -Math.PI / 2, Math.PI]) spokeM.add(SHAPES.box, 0, 0, 0, 0.035, st.r, 0.02, '#2A2F37', 0, 0, -a);
  wheel.add(new THREE.Mesh(spokeM.build(), vertexLambert()));
  const hornMat = new THREE.MeshLambertMaterial({ color: '#C8321F', emissive: '#FF6A3D', emissiveIntensity: 0 });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 10).rotateX(Math.PI / 2), hornMat);
  wheel.add(hub);
  g.add(column);

  // the pizza box on the passenger seat, a little forward so you can see it
  const lid = lidTexture();
  const kraft = new THREE.MeshLambertMaterial({ color: '#D9B382' });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 0.4), [kraft, kraft, new THREE.MeshLambertMaterial({ map: lid }), kraft, kraft, kraft]);
  const boxHome = new THREE.Vector3(-0.24, seatY + 0.04, seatZ + 0.6);
  box.position.copy(boxHome);
  box.rotation.y = Math.PI + 0.15;   // the lid's top edge away from you, so HOT! reads the right way up
  box.visible = pizza;
  g.add(box);

  // a pizza-slice air freshener swinging from the mirror
  const fresh = new THREE.Group();
  fresh.position.set(0.02, shape.roofY - 0.16, shape.cabin.t.zf + 0.06);
  fresh.scale.setScalar(0.6);
  const fm = new Merge();
  fm.box(0, -0.12, 0, 0.004, 0.12, 0.004, '#EEEEEE');
  fm.poly([V(-0.045, -0.12, 0), V(0.045, -0.12, 0), V(0, -0.22, 0)], '#FFC94A', V(0, -0.15, -1));
  fm.poly([V(-0.045, -0.12, 0.001), V(0.045, -0.12, 0.001), V(0, -0.22, 0.001)], '#FFC94A', V(0, -0.15, 1));
  fm.box(0, -0.125, 0, 0.1, 0.02, 0.006, '#D9A066');
  fresh.add(new THREE.Mesh(fm.build(), vertexLambert()));
  g.add(fresh);

  // wipers (shown in the rain)
  const wipers: THREE.Group[] = [];
  for (const x of [0.42, -0.2]) {
    const w = new THREE.Group();
    const fz = shape.cabin.b.zf - 0.02;
    w.position.set(x, shape.cabin.b.y + 0.04, fz);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.6, 0.015).translate(0, 0.3, 0), new THREE.MeshLambertMaterial({ color: '#15181D' }));
    // the pivot leans back with the windscreen; the arm sweeps across it
    w.rotation.x = Math.atan2(shape.cabin.t.zf - shape.cabin.b.zf, shape.roofY - shape.cabin.b.y);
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
        if (o.wipers) w.children[0].rotation.z = 1.3 - Math.abs(Math.sin(o.t * 1.8 + i * 0.1)) * 1.4;
      }
    },
    dispose() {
      g.traverse((c) => { const mm = c as THREE.Mesh; if (mm.geometry) mm.geometry.dispose(); });
      speedTex.dispose(); lid.dispose(); rimMat.dispose(); hornMat.dispose(); kraft.dispose();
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
