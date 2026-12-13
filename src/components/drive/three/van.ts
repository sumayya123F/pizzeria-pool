// The ice cream van and its customers, in the toy-town style. The van is the delivery car's soft body and glass
// cab with a rounded pastel parlour on the back: a big cone with two scoops on the roof, a serving hatch with a
// striped awning on the right (the pavement side), sprinkles along the top. Its customers are little round people
// drawn as a handful of instanced meshes (one per colour role), so 24 of them cost a few draw calls.
// A van faces +Z, +Y is up; the driver sits on +X, the hatch is on -X (the van's right).

import * as THREE from 'three';
import { randomLook } from '../../../game/shop';
import { seeded } from '../../../lib/svg';
import type { VanView } from '../driveView';
import { buildCar, type CarModel, type CarShape } from './car';
import { Merge, S, SHAPES, blob, mix, textSprite, toon, yawOf } from './kit';

/** The van: a long low body, the glass cab at the front (the cockpit view sits in it). */
export const VAN: CarShape = {
  body: { y: 0.62, z: 0, hx: 1.0, hy: 0.38, hz: 2.2, plan: 3.0, side: 2.4 },
  bubble: { y: 1.0, z: 1.05, hx: 0.86, hy: 0.62, hz: 0.95, plan: 2.4, side: 2.2 },
  wheel: { r: 0.4, w: 0.28, x: 0.82, zf: 1.42, zr: -1.35 },
  eye: [0.34, 1.44, 0.85], look: [-0.5, 1.25, 10],
  dash: { w: 1.4, y: 1.1, z: 1.59 },
  steering: { x: 0.34, y: 1.16, z: 1.46, r: 0.15, tilt: -0.5 },
};
export const VAN_PAINT = '#8FE3CF';
const PARLOUR = '#FFB8D0', CREAM = '#FFF4DF', MINT = '#8FE3CF';
/** The parlour box on the back: centre and half sizes. */
const BOX = { y: 1.55, z: -0.95, hx: 0.98, hy: 0.75, hz: 1.25 };
const HATCH_Z = -0.75;

export interface VanModel extends CarModel {
  /** Open the serving hatch (the shutter slides away). */
  setHatch(open: boolean): void;
}

/** The ice cream van, ready to drive (the player's vehicle). */
export function buildIceVan(): VanModel {
  const car = buildCar(VAN, { paint: VAN_PAINT, logo: false, outline: true });
  const m = new Merge();
  // the parlour: pink, with a mint stripe low down and a cream band on top
  m.add(blob(3.6, 3.4, 28, 20), 0, BOX.y, BOX.z, BOX.hx, BOX.hy, BOX.hz, (_x, y) => (y > 0.62 ? CREAM : y < -0.2 && y > -0.42 ? MINT : PARLOUR));
  // the big cone on the roof, point down, with two scoops and a cherry
  const roof = BOX.y + BOX.hy;
  m.add(SHAPES.cone16, 0, roof + 0.62, BOX.z, 0.78, 0.62, 0.78, (x, _y, z) => ((Math.floor((Math.atan2(z, x) + Math.PI) * 2.6) % 2) ? '#E8A45C' : '#D48A3E'), 0, Math.PI);
  m.add(SHAPES.ball, 0, roof + 0.74, BOX.z, 0.42, 0.34, 0.42, '#FFB3C7');
  m.add(SHAPES.ball, 0, roof + 1.08, BOX.z, 0.34, 0.3, 0.34, '#FFF1C9');
  m.add(SHAPES.ball, 0.05, roof + 1.42, BOX.z, 0.1, 0.1, 0.1, '#E0303F');
  m.add(SHAPES.cyl8, 0.08, roof + 1.53, BOX.z, 0.02, 0.12, 0.02, '#5E8C3A', 0, 0, -0.4);
  // a drip down the front scoop
  m.add(SHAPES.ball, 0.12, roof + 0.55, BOX.z + 0.36, 0.08, 0.14, 0.06, '#FFB3C7');
  // sprinkles round the cream band
  const sprinkle = ['#FF5A7A', '#FFD45C', '#6FB7F2', '#7ED66C', '#A994F2'];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2, x = Math.cos(a) * BOX.hx * 0.96, z = BOX.z + Math.sin(a) * BOX.hz * 0.97;
    m.add(SHAPES.cyl8, x, roof - 0.2 + (i % 3) * 0.05, z, 0.04, 0.12, 0.04, sprinkle[i % sprinkle.length], a, 0, Math.PI / 2 + (i % 2 ? 0.5 : -0.5));
  }
  // the serving hatch on the right (-X): a cream frame round a dark window, a counter shelf below
  const hx = -BOX.hx - 0.005;
  m.add(blob(4, 4, 16, 12), hx, BOX.y + 0.12, HATCH_Z, 0.04, 0.42, 0.66, CREAM);
  m.add(blob(4, 4, 16, 12), hx - 0.02, BOX.y + 0.12, HATCH_Z, 0.03, 0.34, 0.56, '#5A3A57');
  m.box(hx - 0.12, BOX.y - 0.3, HATCH_Z, 0.26, 0.06, 1.3, CREAM);
  // a menu board with three little cones on the side, by the hatch
  m.add(blob(4, 4, 12, 8), hx, BOX.y + 0.1, HATCH_Z - 1.0, 0.03, 0.32, 0.2, '#FFFDF6');
  for (const [k, c] of ['#FFB3C7', '#BFF0D8', '#A8684A'].entries()) {
    m.add(SHAPES.ball, hx - 0.03, BOX.y + 0.3 - k * 0.2, HATCH_Z - 1.0, 0.03, 0.06, 0.06, c);
  }
  // the striped awning: slats leaning out over the hatch, scalloped edge
  const slats = 7, aw = 1.5;
  for (let i = 0; i < slats; i++) {
    const z = HATCH_Z - aw / 2 + (i + 0.5) * (aw / slats);
    m.add(SHAPES.box, hx - 0.25, BOX.y + 0.62, z, 0.56, 0.04, aw / slats + 0.005, i % 2 ? '#FFFFFF' : '#FF7FA6', 0, 0, 0.42);
    m.add(SHAPES.ball, hx - 0.5, BOX.y + 0.5, z, 0.05, 0.07, aw / slats / 2, i % 2 ? '#FFFFFF' : '#FF7FA6');
  }
  // a little round loudspeaker on the cab roof (it plays the jingle)
  const B = VAN.bubble!;
  m.add(SHAPES.cyl12, 0, B.y + B.hy - 0.04, B.z - 0.3, 0.08, 0.14, 0.08, '#3B3550');
  m.add(SHAPES.cone16, 0, B.y + B.hy + 0.1, B.z - 0.3 + 0.05, 0.26, 0.24, 0.26, '#FFD45C', 0, Math.PI / 2);
  const geo = m.build();
  const mat = toon();
  const extra = new THREE.Mesh(geo, mat);
  car.chassis.add(extra);
  // the parlour's outline (the cab and body have theirs)
  const outlineGeo = new Merge().add(blob(3.6, 3.4, 20, 14), 0, BOX.y, BOX.z, BOX.hx + 0.035, BOX.hy + 0.035, BOX.hz + 0.035, '#000000').build();
  const outlineMat = new THREE.MeshBasicMaterial({ color: mix(PARLOUR, '#2A1E3A', 0.78), side: THREE.BackSide });
  const outline = new THREE.Mesh(outlineGeo, outlineMat);
  car.chassis.add(outline);
  // the shutter that covers the hatch while driving
  const shutterGeo = new Merge().add(blob(4, 4, 12, 8), hx - 0.035, BOX.y + 0.12, HATCH_Z, 0.02, 0.33, 0.55, (_x, y) => (Math.floor((y + 1) * 4) % 2 ? '#FFD6E4' : '#FFC2D6')).build();
  const shutter = new THREE.Mesh(shutterGeo, mat);
  car.chassis.add(shutter);
  return {
    ...car,
    setHatch(open) { shutter.visible = !open; },
    setInside(inside) { car.setInside(inside); outline.visible = !inside; extra.visible = !inside; },
    dispose() { car.dispose(); geo.dispose(); mat.dispose(); outlineGeo.dispose(); outlineMat.dispose(); shutterGeo.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The van's customers

const PANTS = ['#4A5A9A', '#6E5E92', '#3E7DB8', '#5C6E8A', '#8A6AB0', '#4F8F7A'];
type Role = 'skin' | 'shirt' | 'hair' | 'pants' | 'fixed';
const ROLES: Role[] = ['skin', 'shirt', 'hair', 'pants', 'fixed'];

/** One little person, split by colour role (white parts are tinted per instance). Low-poly; faces +Z. */
function personParts(): Record<Role, THREE.BufferGeometry> {
  const lo = new THREE.SphereGeometry(1, 8, 6), bean = blob(2, 2.2, 10, 8), arm = blob(2, 2, 6, 5);
  const p: Record<Role, Merge> = { skin: new Merge(), shirt: new Merge(), hair: new Merge(), pants: new Merge(), fixed: new Merge() };
  const W = '#FFFFFF';
  for (const x of [-0.11, 0.11]) {
    p.pants.add(SHAPES.cyl6, x, 0.08, 0, 0.16, 0.5, 0.16, W);
    p.fixed.add(lo, x, 0.08, 0.04, 0.1, 0.08, 0.13, '#3B3550');
  }
  p.shirt.add(bean, 0, 0.85, 0, 0.27, 0.36, 0.22, W);
  for (const x of [-0.3, 0.3]) {
    p.shirt.add(arm, x, 0.86, 0, 0.07, 0.24, 0.08, W);
    p.skin.add(lo, x, 0.6, 0.02, 0.07, 0.07, 0.07, W);
  }
  p.skin.add(lo, 0, 1.43, 0, 0.25, 0.24, 0.24, W);
  p.hair.add(lo, 0, 1.52, -0.03, 0.26, 0.19, 0.25, W);
  for (const x of [-0.08, 0.08]) p.fixed.add(lo, x, 1.44, 0.22, 0.035, 0.045, 0.02, '#3B3550');
  p.fixed.add(lo, 0, 1.35, 0.225, 0.05, 0.025, 0.02, '#E0607A');
  lo.dispose();
  return { skin: p.skin.build(), shirt: p.shirt.build(), hair: p.hair.build(), pants: p.pants.build(), fixed: p.fixed.build() };
}

interface Seen { x: number; z: number; yaw: number; moving: number }

export interface VanPeople {
  group: THREE.Group;
  /** Place everyone; `van` is where the van is (world metres), for people in the queue to face. */
  update(v: VanView | undefined, t: number, dt: number, van: { x: number; z: number }, reduced: boolean): void;
  dispose(): void;
}

/** Up to `max` customers: walking over, queueing at the hatch, going home with a cone, or sad under a little cloud. */
export function buildVanPeople(max = 24): VanPeople {
  const g = new THREE.Group();
  const mat = toon();
  const parts = personParts();
  const meshes = ROLES.map((r) => {
    const im = new THREE.InstancedMesh(parts[r], mat, max);
    im.count = 0;
    im.frustumCulled = false;
    // every instanced mesh gets colours (white = as modelled), so they all share one material program
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    g.add(im);
    return im;
  });
  // a cone held up in the right hand (happy), a grey cloud with drops above the head (sad)
  const coneGeo = new Merge()
    .add(SHAPES.cone16, 0, 0.12, 0, 0.12, 0.18, 0.12, '#E8A45C', 0, Math.PI)
    .add(SHAPES.ball, 0, 0.16, 0, 0.08, 0.07, 0.08, '#FFB3C7').build();
  const cloudGeo = new Merge()
    .add(SHAPES.ballLo, 0, 0, 0, 0.2, 0.13, 0.14, '#9AA3B8').add(SHAPES.ballLo, -0.17, -0.03, 0, 0.13, 0.1, 0.11, '#A9B1C4')
    .add(SHAPES.ballLo, 0.17, -0.03, 0, 0.13, 0.1, 0.11, '#A9B1C4')
    .add(SHAPES.cyl6, -0.08, -0.34, 0, 0.025, 0.14, 0.025, '#6FB7F2').add(SHAPES.cyl6, 0.09, -0.3, 0, 0.025, 0.12, 0.025, '#6FB7F2').build();
  const cones = new THREE.InstancedMesh(coneGeo, mat, max), clouds = new THREE.InstancedMesh(cloudGeo, mat, max);
  for (const im of [cones, clouds]) { im.count = 0; im.frustumCulled = false; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3); g.add(im); }

  const seen = new Map<number, Seen>();
  const looks = new Map<number, THREE.Color[]>();
  const colorsOf = (seed: number) => {
    let c = looks.get(seed);
    if (!c) {
      const l = randomLook(seeded(seed));
      const pants = PANTS[seed % PANTS.length];
      c = [new THREE.Color(l.skin), new THREE.Color(l.shirt), new THREE.Color(l.hair), new THREE.Color(pants)];
      if (looks.size > 200) looks.clear();
      looks.set(seed, c);
    }
    return c;
  };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), SC = new THREE.Vector3(), E = new THREE.Euler(), H = new THREE.Vector3();

  return {
    group: g,
    update(v, t, dt, van, reduced) {
      const people = v?.people ?? [];
      const n = Math.min(max, people.length);
      let nc = 0, nk = 0;
      const live = new Set<number>();
      for (let i = 0; i < n; i++) {
        const p = people[i];
        live.add(p.id);
        const x = p.x * S, z = p.y * S;
        let s = seen.get(p.id);
        if (!s) { s = { x, z, yaw: Math.atan2(van.x - x, van.z - z), moving: 0 }; seen.set(p.id, s); }
        const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
        const moving = dt > 0 ? d / dt > 0.3 : s.moving > 0.5;
        s.moving = moving ? 1 : 0;
        let want = s.yaw;
        if (moving) want = Math.atan2(dx, dz);
        else if (p.state === 'queue' || p.state === 'coming') want = Math.atan2(van.x - x, van.z - z);
        let dy = want - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        s.yaw += dy * Math.min(1, dt * 10);
        s.x = x; s.z = z;
        const kid = p.seed % 4 === 0 ? 0.72 : 0.92 + (p.seed % 7) * 0.02;
        const bob = moving && !reduced ? Math.abs(Math.sin(t * 11 + p.id)) * 0.08 : 0;
        const hop = p.state === 'happy' && !moving && !reduced ? Math.max(0, Math.sin(t * 7 + p.id)) * 0.12 : 0;
        const slump = p.state === 'sad' ? 0.12 : 0;
        E.set(slump, s.yaw, moving && !reduced ? Math.sin(t * 11 + p.id) * 0.06 : 0, 'YXZ');
        Q.setFromEuler(E);
        P.set(x, bob + hop, z);
        SC.setScalar(kid);
        M.compose(P, Q, SC);
        const cols = colorsOf(p.seed);
        meshes.forEach((im, k) => { im.setMatrixAt(i, M); if (k < 4) im.setColorAt(i, cols[k]); });
        if (p.state === 'happy') {
          H.set(-0.3, 0.95 + (reduced ? 0 : Math.sin(t * 6 + p.id) * 0.04), 0.18).multiplyScalar(kid).applyQuaternion(Q).add(P);
          M.compose(H, Q, SC); cones.setMatrixAt(nc++, M);
        } else if (p.state === 'sad') {
          H.set(0, 2.05 + (reduced ? 0 : Math.sin(t * 3 + p.id) * 0.05), 0).multiplyScalar(kid).add(P);
          M.compose(H, Q.identity(), SC); clouds.setMatrixAt(nk++, M);
        }
      }
      for (const im of meshes) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
      cones.count = nc; clouds.count = nk;
      cones.instanceMatrix.needsUpdate = clouds.instanceMatrix.needsUpdate = true;
      if (seen.size > n + 40) for (const id of seen.keys()) if (!live.has(id)) seen.delete(id);
    },
    dispose() {
      for (const geo of Object.values(parts)) geo.dispose();
      coneGeo.dispose(); cloudGeo.dispose(); mat.dispose();
      for (const im of [...meshes, cones, clouds]) im.dispose();
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The jingle: music notes bubbling up from the loudspeaker after a beep; rings on the road at the busy spots

export interface VanFx {
  group: THREE.Group;
  update(v: VanView | undefined, t: number, van: { x: number; z: number; yaw: number }, reduced: boolean): void;
  dispose(): void;
}

export function createVanFx(spots: readonly { x: number; y: number }[]): VanFx {
  const g = new THREE.Group();
  const cols = ['#FF5A7A', '#3FAE9F', '#A07BE0', '#FF9F5A', '#4C93D0', '#E0607A'];
  const notes = cols.map((c, i) => {
    const s = textSprite(i % 2 ? '♫' : '♪', { fg: c, stroke: '#FFFFFF', height: 0.7 });
    s.visible = false;
    g.add(s);
    return s;
  });
  // a soft pink ring on the road where you park for each busy spot
  const ringGeo = new THREE.RingGeometry(3.2, 3.6, 36).rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#FF7FA6', transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  for (const p of spots) {
    const r = new THREE.Mesh(ringGeo, ringMat);
    r.position.set(p.x * S, 0.04, p.y * S);
    g.add(r);
  }
  return {
    group: g,
    update(v, t, van, reduced) {
      const j = v?.jingle ?? 99;
      notes.forEach((s, i) => {
        const k = j - i * 0.12;
        s.visible = k > 0 && k < 1.6;
        if (!s.visible) return;
        const side = i % 2 ? 1 : -1;
        const r = reduced ? 0.6 : 0.4 + k * 0.9;
        const a = van.yaw + side * (0.6 + i * 0.25);
        s.position.set(van.x + Math.sin(a) * r, 2.6 + k * 1.6 + (reduced ? 0 : Math.sin(t * 8 + i) * 0.12), van.z + Math.cos(a) * r);
        (s.material as THREE.SpriteMaterial).opacity = Math.min(1, (1.6 - k) * 2);
      });
    },
    dispose() {
      for (const s of notes) { (s.material as THREE.SpriteMaterial).map?.dispose(); s.material.dispose(); }
      ringGeo.dispose(); ringMat.dispose();
    },
  };
}

export { yawOf };
