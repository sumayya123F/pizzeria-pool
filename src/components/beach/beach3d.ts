// Sandy Bay Beach in 3D: you walk out through the gate from the promenade, past the beach huts and the ice cream
// kiosk, onto the sand. Umbrellas and towels, people sunbathing, the lifeguard on her tower, seagulls, boats out
// at sea. Walk down to the water: paddle where it's shallow, and swim when it gets deep. Build a sandcastle, lie
// on your towel in the sun, and pick up shells. Friends at the beach too are seen walking and swimming.
//
// The camera stands behind you, up on the promenade side, looking out to sea (+z is out to sea, x along the beach).

import * as THREE from 'three';
import type { GearId } from '../../game/gear';
import { Merge, SHAPES, rng, softDot, textSprite, toon } from '../drive/three/kit';
import { lookFrom, personGeometry } from '../drive/three/people';
import { buildYou } from '../drive/three/walker';
import type { Look } from '../../game/shop';
import type { TownWalker } from '../../mp/town';
import { bubble, createOthers } from '../walk/others3d';

export interface P2 { x: number; z: number }

/** Things you can do something with, by where you're standing. */
export type BeachSpot = 'gate' | 'kiosk' | 'towel' | 'castle' | 'shell' | null;
/** How wet you are: on the sand, paddling in the shallows, or swimming. */
export type Water = 'dry' | 'paddle' | 'swim';
export interface BeachNear { spot: BeachSpot; water: Water; walking: boolean; lying: boolean }

export interface BeachLink {
  report(p: { x: number; z: number; yaw: number; moving: boolean }): void;
  people(): readonly TownWalker[];
  said(): ReadonlyMap<string, string>;
}

export interface BeachScene {
  setMove(x: number, z: number): void;
  tap(clientX: number, clientY: number): void;
  walkTo(spot: Exclude<BeachSpot, null> | 'sea'): void;
  /** Lie on your towel (or get up). */
  lie(on: boolean): void;
  /** Add to the sandcastle: how big it is now (0 to CASTLE_MAX). */
  build(): number;
  /** Pick up the shell you're standing by: its number, or -1 if there's none. */
  pickShell(): number;
  /** Hold an ice cream (and eat it, a lick at a time, over the next while). */
  iceCream(): void;
  /** A splash in the water. */
  splash(): void;
  where(): P2;
  resize(): void;
  dispose(): void;
}

export const CASTLE_MAX = 6;

/* the beach's layout */
const X0 = -30, X1 = 30;
/** the promenade's edge (the sand starts here), the wet sand, where the sea starts, and where it gets deep */
const PROM_Z = -10, WET_Z = 6, SEA_Z = 8, DEEP_Z = 12.5, FAR_Z = 30;
export const GATE: P2 = { x: 0, z: -11 };
export const KIOSK_STAND: P2 = { x: -7, z: -7.7 };
/** the kiosk itself: out on the sand, its hatch facing back up the beach */
const KIOSK: P2 = { x: -7, z: -5.3 };
export const TOWEL: P2 = { x: 3.5, z: -1.5 };
export const CASTLE: P2 = { x: -4, z: 4.2 };
const SAND = '#F2DDA4', SAND_WET = '#D9BC7E', PAVE = '#D8CFC2';

/** How high the ground is: flat sand, then sloping down under the sea. */
export function groundY(z: number) {
  if (z < WET_Z) return 0;
  if (z < DEEP_Z) return -((z - WET_Z) / (DEEP_Z - WET_Z)) * 1.1;
  return -1.1 - Math.min(1.5, (z - DEEP_Z) * 0.15);
}
export const waterAt = (z: number): Water => (z < SEA_Z - 0.3 ? 'dry' : z < DEEP_Z ? 'paddle' : 'swim');

interface Solid { x: number; z: number; r: number }

/** A beach umbrella with a towel under it (and its stripes). */
function umbrella(m: Merge, x: number, z: number, c1: string, c2: string, towel: string, tilt: number) {
  m.add(SHAPES.cyl6, x, 0, z, 0.06, 2.3, 0.06, '#EDE7DA', 0, tilt, 0);
  const cone = new THREE.ConeGeometry(1.25, 0.55, 12, 1, true);
  m.add(cone, x + Math.sin(tilt) * 2.2, 2.35, z, 1, 1, 1, c1, 0, 0, -tilt);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    m.add(SHAPES.box, x + Math.cos(a) * 0.62 + Math.sin(tilt) * 2.2, 2.18, z + Math.sin(a) * 0.62, 0.18, 0.06, 0.5, c2, -a + Math.PI / 2, 0, 0);
  }
  m.box(x + 0.9, 0.005, z + 0.3, 0.9, 0.02, 1.8, towel);
  m.box(x + 0.9, 0.012, z + 0.3, 0.9, 0.02, 0.18, '#FFFFFF');
}

/** A seagull: two wings in a shallow V. */
function gullGeometry() {
  const m = new Merge();
  m.add(SHAPES.ballLo, 0, 0, 0, 0.16, 0.12, 0.3, '#FFFFFF');
  for (const sd of [-1, 1]) m.add(SHAPES.box, sd * 0.38, 0.04, 0, 0.7, 0.03, 0.2, '#F4F4F4', 0, 0, sd * 0.35);
  m.add(SHAPES.box, 0, 0.02, 0.3, 0.05, 0.05, 0.1, '#F2B23A');
  return m.build();
}

/** The sandcastle at a stage: a mound, then towers, walls, a flag. */
function castleGeometry(stage: number) {
  const m = new Merge();
  const c = '#E7C88A', d = '#D5B06C';
  if (stage >= 1) m.add(SHAPES.ballLo, 0, 0, 0, 0.9, 0.35, 0.9, d);
  if (stage >= 2) m.add(SHAPES.cyl8, 0, 0.2, 0, 0.7, 0.55, 0.7, c);
  if (stage >= 3) for (const [x, z] of [[-0.75, -0.75], [0.75, -0.75]]) m.add(SHAPES.cyl8, x, 0, z, 0.36, 0.8, 0.36, c);
  if (stage >= 4) for (const [x, z] of [[-0.75, 0.75], [0.75, 0.75]]) m.add(SHAPES.cyl8, x, 0, z, 0.36, 0.8, 0.36, c);
  if (stage >= 4) for (const [x, z, w, dd] of [[0, -0.75, 1.2, 0.18], [0, 0.75, 1.2, 0.18], [-0.75, 0, 0.18, 1.2], [0.75, 0, 0.18, 1.2]]) m.box(x, 0, z, w, 0.45, dd, d);
  if (stage >= 5) { m.add(new THREE.ConeGeometry(0.42, 0.5, 8), 0, 0.98, 0, 1, 1, 1, c); for (const [x, z] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) m.add(new THREE.ConeGeometry(0.22, 0.3, 8), x, 0.95, z, 1, 1, 1, d); }
  if (stage >= 6) { m.add(SHAPES.cyl6, 0, 1.2, 0, 0.03, 0.7, 0.03, '#7A4B2A'); m.box(0.17, 1.65, 0, 0.32, 0.2, 0.02, '#E2412F'); for (const k of [0, 1, 2]) m.add(SHAPES.ballLo, -1.2 + k * 0.25, 0.03, 1.3, 0.08, 0.05, 0.08, ['#F7C6D9', '#FFFFFF', '#F6D58A'][k]); }
  if (stage === 0) m.box(0, 0, 0, 0.01, 0.01, 0.01, SAND);
  return m.build();
}

export function createBeach(canvas: HTMLCanvasElement, o: { look: Look; reduced: boolean; lowPower: boolean; castle: number; shellsTaken: number[]; gear?: readonly GearId[]; onNear: (n: BeachNear) => void; link?: BeachLink }): BeachScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !o.lowPower, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.lowPower ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#A9DDF5');
  scene.fog = new THREE.Fog('#CBEAF7', 40, 110);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.3, 200);
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#E8D3A2', 1.7));
  const sun = new THREE.DirectionalLight('#FFF3D6', 1.6);
  sun.position.set(-8, 18, 14);
  scene.add(sun);

  const mat = toon();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [mat];
  const texs: THREE.Texture[] = [];
  const r = rng(7311);
  const solids: Solid[] = [];

  /* ----- the ground: promenade, sand, wet sand, and the sea bed ----- */
  const g = new Merge();
  g.box(0, -0.3, -18, 120, 0.3, 16, PAVE);                        // the promenade
  for (let x = -60; x < 60; x += 1.2) g.box(x, -0.001, -18, 0.04, 0.005, 16, '#C9BFB0');
  g.box(0, -0.4, PROM_Z + 0.15, 120, 0.4, 0.3, '#BFB4A4');          // the kerb along the top of the sand
  const bed = new THREE.PlaneGeometry(140, FAR_Z * 3, 1, 60).rotateX(-Math.PI / 2);
  const bp = bed.attributes.position as THREE.BufferAttribute;
  const bc: number[] = [];
  const cs = new THREE.Color(SAND), cw = new THREE.Color(SAND_WET), cd = new THREE.Color('#BFA673');
  for (let i = 0; i < bp.count; i++) {
    const z = bp.getZ(i) + FAR_Z * 1.5 - 10;
    bp.setZ(i, z);
    bp.setY(i, groundY(z));
    const c = z < WET_Z - 1 ? cs : z < SEA_Z + 1 ? cw : cd;
    bc.push(c.r, c.g, c.b);
  }
  bed.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  bed.computeVertexNormals();
  const bedMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  geos.push(bed); mats.push(bedMat);
  const bedMesh = new THREE.Mesh(bed, bedMat);
  scene.add(bedMesh);
  // ripples drawn in the sand, and pebbles
  for (let k = 0; k < 90; k++) {
    const x = X0 + r() * (X1 - X0), z = PROM_Z + 1 + r() * (WET_Z - PROM_Z - 1);
    g.add(SHAPES.ballLo, x, 0, z, 0.05 + r() * 0.06, 0.025, 0.04 + r() * 0.05, r() < 0.5 ? '#E4CB8E' : '#CFC3B0');
  }

  /* ----- along the promenade: beach huts, railings, the gate, the kiosk ----- */
  const HUTS = ['#E2412F', '#3C8CFF', '#3DBE6A', '#F2C230', '#FF8FB1', '#2FB5B0', '#8E5BD0', '#F08A24'];
  for (let i = 0, x = -28; x < 28; x += 3.1, i++) {
    if (Math.abs(x) < 3.5 || Math.abs(x + 7) < 2.6) continue;
    const c = HUTS[i % HUTS.length];
    g.box(x, 0, -15, 2.4, 2.2, 2.2, '#FFFFFF');
    for (let k = 0; k < 4; k++) g.box(x - 0.9 + k * 0.6, 0, -13.88, 0.3, 2.2, 0.02, c);
    g.add(new THREE.ConeGeometry(1.95, 1.0, 4), x, 2.7, -15, 1, 1, 0.92, c, Math.PI / 4);
    g.box(x, 0, -13.86, 0.9, 1.7, 0.04, '#FFFDF6');
    g.box(x + 0.3, 0.85, -13.82, 0.06, 0.06, 0.04, '#7A4B2A');
  }
  // the railing along the top of the sand, open at the gate and the kiosk steps
  for (let x = -40; x <= 40; x += 2) {
    if (Math.abs(x) < 2) continue;
    g.box(x, 0, -10.4, 0.08, 1.0, 0.08, '#FFFFFF');
    if (Math.abs(x + 1) >= 2) g.box(x + 1, 0.95, -10.4, 2.05, 0.07, 0.07, '#2E86C1');
  }
  // the gate: two posts and an arch with the beach's name
  for (const sd of [-1, 1]) { g.add(SHAPES.cyl8, sd * 1.6, 0, -10.6, 0.22, 3.2, 0.22, '#2E86C1'); solids.push({ x: sd * 1.6, z: -10.6, r: 0.3 }); }
  g.box(0, 3.1, -10.6, 3.6, 0.5, 0.18, '#2E86C1');
  const sign = textSprite('Sandy Bay Beach', { bg: '#FFF6DF', fg: '#2E86C1', stroke: 'rgba(0,0,0,0)', height: 0.6, px: 56 });
  sign.position.set(0, 3.95, -10.6);
  scene.add(sign);
  texs.push((sign.material as THREE.SpriteMaterial).map!); mats.push(sign.material);
  // the ice cream kiosk: a little hut with a striped awning, a cone on the roof
  {
    const kx = KIOSK.x, kz = KIOSK.z;
    g.box(kx, 0, kz, 3.2, 2.3, 2.4, '#FFF4EA');
    g.box(kx, 0.9, kz - 1.22, 2.6, 0.9, 0.06, '#3B2A2A');
    for (let k = 0; k < 8; k++) g.add(SHAPES.box, kx - 1.6 + 0.2 + k * 0.4, 2.3, kz - 1.5, 0.4, 0.12, 0.9, k % 2 ? '#FFFFFF' : '#FF8FB1', 0, -0.35, 0);
    solids.push({ x: kx, z: kz, r: 1.9 });
    g.box(kx, 1.0, kz - 1.4, 3.0, 0.1, 0.5, '#F2C230');
    g.add(new THREE.ConeGeometry(0.4, 1.0, 12), kx, 2.55, kz, 1, 1, 1, '#E8A45C', 0, Math.PI);
    g.add(SHAPES.ballLo, kx, 3.3, kz, 0.45, 0.42, 0.45, '#FF8FB1');
    g.add(SHAPES.ballLo, kx, 3.7, kz, 0.36, 0.33, 0.36, '#9FE3C8');
    for (const [k, c] of [[0, '#FF8FB1'], [1, '#FFF2B8'], [2, '#7A4A2E'], [3, '#9FE3C8']] as const) g.add(SHAPES.cyl8, kx - 0.9 + k * 0.6, 1.1, kz - 1.4, 0.22, 0.08, 0.22, c);
    const ks = textSprite('Ice creams', { bg: '#FF8FB1', fg: '#FFFFFF', stroke: 'rgba(0,0,0,0)', height: 0.38, px: 44 });
    ks.position.set(kx, 2.0, kz - 1.3);
    scene.add(ks);
    texs.push((ks.material as THREE.SpriteMaterial).map!); mats.push(ks.material);
  }

  /* ----- on the sand: umbrellas and towels, windbreaks, a lifeguard tower, rocks ----- */
  const UMB: [string, string][] = [['#E2412F', '#FFFFFF'], ['#3C8CFF', '#FFFFFF'], ['#F2C230', '#FF8FB1'], ['#3DBE6A', '#FFFFFF'], ['#8E5BD0', '#FFE29A'], ['#2FB5B0', '#FFFFFF']];
  const TOWELS = ['#FF8FB1', '#3C8CFF', '#F2C230', '#9FE3C8', '#E2412F', '#FFFFFF'];
  const spotsClear = [GATE, KIOSK_STAND, KIOSK, TOWEL, CASTLE, { x: 0, z: -6 }];
  const umbrellas: P2[] = [];
  for (let tries = 0; umbrellas.length < (o.lowPower ? 9 : 14) && tries < 400; tries++) {
    const p = { x: X0 + 3 + r() * (X1 - X0 - 6), z: PROM_Z + 2.5 + r() * (WET_Z - PROM_Z - 4) };
    if (umbrellas.some((u) => Math.hypot(u.x - p.x, u.z - p.z) < 5) || spotsClear.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 3.4)) continue;
    if (Math.abs(p.x - 12) < 3 && Math.abs(p.z - 2.5) < 3) continue;
    umbrellas.push(p);
    const [c1, c2] = UMB[umbrellas.length % UMB.length];
    umbrella(g, p.x, p.z, c1, c2, TOWELS[umbrellas.length % TOWELS.length], (r() - 0.5) * 0.25);
    solids.push({ x: p.x, z: p.z, r: 0.3 });
  }
  // your own towel, and your umbrella
  umbrella(g, TOWEL.x - 0.9, TOWEL.z - 0.3, '#F2C230', '#FFFFFF', '#2E86C1', 0.08);
  solids.push({ x: TOWEL.x - 0.9, z: TOWEL.z - 0.3, r: 0.3 });
  // the lifeguard tower: four legs, a hut on top, a red and yellow flag
  {
    const tx = 12, tz = 2.5;
    for (const [dx, dz] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) { g.box(tx + dx, 0, tz + dz, 0.16, 2.4, 0.16, '#FFFFFF'); solids.push({ x: tx + dx, z: tz + dz, r: 0.25 }); }
    g.box(tx, 2.4, tz, 2.4, 0.15, 2.4, '#E2412F');
    g.box(tx, 2.55, tz - 0.6, 2.2, 1.3, 1.0, '#FFFFFF');
    g.box(tx, 3.85, tz - 0.6, 2.6, 0.12, 1.4, '#E2412F');
    g.box(tx - 1.2, 0, tz + 1.6, 0.1, 2.5, 0.1, '#FFFFFF');
    for (let k = 0; k < 6; k++) g.box(tx - 1.2, 0.3 + k * 0.38, tz + 1.3, 0.08, 0.05, 0.6, '#FFFFFF');
    g.add(SHAPES.cyl6, tx + 1.1, 2.5, tz + 1.0, 0.05, 2.4, 0.05, '#FFFFFF');
    g.box(tx + 1.45, 4.5, tz + 1.0, 0.7, 0.24, 0.02, '#E2412F');
    g.box(tx + 1.45, 4.26, tz + 1.0, 0.7, 0.24, 0.02, '#F2C230');
  }
  // rocks at the far ends, with rock pools
  for (const sd of [-1, 1]) for (let k = 0; k < 7; k++) {
    const x = sd * (X1 + 1 + r() * 4), z = -6 + k * 3 + r();
    const s = 1.2 + r() * 1.4;
    g.add(SHAPES.ballLo, x, -0.4, z, s, s * 0.7, s * 0.9, r() < 0.5 ? '#8C8A86' : '#77746F');
  }
  // a pier running out to sea on the left, and a small boat tied up
  {
    const px = -20;
    for (let z = PROM_Z + 4; z < 34; z += 2.2) { g.add(SHAPES.cyl6, px - 1.1, -2.5, z, 0.16, 4, 0.16, '#7A5230'); g.add(SHAPES.cyl6, px + 1.1, -2.5, z, 0.16, 4, 0.16, '#7A5230'); }
    g.box(px, 1.3, 19, 2.6, 0.16, 30, '#B07A45');
    for (let z = 4.5; z < 34; z += 0.5) g.box(px, 1.46, z, 2.6, 0.005, 0.03, '#8E5E33');
    for (const sd of [-1, 1]) g.box(px + sd * 1.25, 1.46, 19, 0.08, 0.8, 30, '#FFFFFF');
    solids.push(...Array.from({ length: 14 }, (_, i) => ({ x: px, z: PROM_Z + 4 + i * 2.2, r: 1.5 })));
  }
  const ground = g.build();
  geos.push(ground);
  const groundMesh = new THREE.Mesh(ground, mat);
  scene.add(groundMesh);

  /* ----- the sea: waves rolling in, foam along the edge ----- */
  const seaGeo = new THREE.PlaneGeometry(200, 160, o.lowPower ? 40 : 80, o.lowPower ? 40 : 70).rotateX(-Math.PI / 2).translate(0, 0, SEA_Z + 78);
  const seaMat = new THREE.MeshLambertMaterial({ color: '#2E9BD0', transparent: true, opacity: 0.82, depthWrite: false });
  geos.push(seaGeo); mats.push(seaMat);
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.position.y = -0.08;
  sea.renderOrder = 2;
  scene.add(sea);
  const seaPos = seaGeo.attributes.position as THREE.BufferAttribute;
  const seaBase = Float32Array.from(seaPos.array as Float32Array);
  // the shallows: a lighter strip over the sand
  const shallowGeo = new THREE.PlaneGeometry(200, DEEP_Z - SEA_Z + 2.2).rotateX(-Math.PI / 2).translate(0, 0, (SEA_Z - 2.2 + DEEP_Z) / 2);
  const shallowMat = new THREE.MeshLambertMaterial({ color: '#7FD3E6', transparent: true, opacity: 0.45, depthWrite: false });
  geos.push(shallowGeo); mats.push(shallowMat);
  const shallow = new THREE.Mesh(shallowGeo, shallowMat);
  shallow.position.y = -0.05;
  shallow.renderOrder = 3;
  scene.add(shallow);
  const foamGeo = new THREE.PlaneGeometry(200, 0.7).rotateX(-Math.PI / 2);
  const foamMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8, depthWrite: false });
  geos.push(foamGeo); mats.push(foamMat);
  const foam = new THREE.Mesh(foamGeo, foamMat);
  foam.renderOrder = 4;
  scene.add(foam);

  // boats out at sea, and an island
  const boats: THREE.Object3D[] = [];
  {
    const bm = new Merge();
    bm.add(SHAPES.ballLo, 0, 0, 0, 0.8, 0.35, 2.2, '#FFFFFF');
    bm.box(0, 0.2, 0, 1.3, 0.25, 3.2, '#E2412F');
    bm.add(SHAPES.cyl6, 0, 0.4, 0.2, 0.06, 3.8, 0.06, '#7A5230');
    bm.add(new THREE.CylinderGeometry(0, 1, 1, 3).rotateY(Math.PI / 2), 0, 0.6, 0.5, 0.05, 3, 1.4, '#FFFDF6');
    const bg = bm.build();
    geos.push(bg);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(bg, mat); b.position.set(-30 + i * 28, -0.1, 55 + i * 12); b.rotation.y = Math.PI / 2; scene.add(b); boats.push(b); }
    const im = new Merge();
    im.add(SHAPES.ballLo, 0, -2, 0, 14, 5, 8, '#6FAE5A');
    im.add(SHAPES.ballLo, 0, -2.4, 0, 16, 3, 9.5, SAND);
    im.add(SHAPES.cyl8, 6, 2, 0, 0.8, 6, 0.8, '#FFFFFF');
    im.add(SHAPES.cyl8, 6, 8, 0, 1.0, 1.2, 1.0, '#E2412F');
    const ig = im.build();
    geos.push(ig);
    const island = new THREE.Mesh(ig, mat);
    island.position.set(42, 0, 95);
    scene.add(island);
  }
  // seagulls, circling
  const gullGeo = gullGeometry();
  geos.push(gullGeo);
  const gulls = Array.from({ length: o.lowPower ? 3 : 6 }, (_, i) => {
    const m = new THREE.Mesh(gullGeo, mat);
    scene.add(m);
    return { m, cx: -15 + r() * 30, cz: -2 + r() * 20, rad: 4 + r() * 6, h: 7 + r() * 5, sp: (0.25 + r() * 0.3) * (i % 2 ? 1 : -1), ph: r() * 6 };
  });

  /* ----- people: sunbathing, walking, paddling, swimming, building castles; the lifeguard; the kiosk keeper ----- */
  interface Npc { mesh: THREE.Object3D; kind: 'lie' | 'walk' | 'swim' | 'stand' | 'sit'; pos: P2; to: P2; speed: number; ph: number; yaw0?: number }
  const npcs: Npc[] = [];
  const person = (seed: number) => {
    const body = personGeometry(lookFrom(seed), true);
    geos.push(body);
    const grp = new THREE.Group();
    grp.add(new THREE.Mesh(body, mat));
    grp.rotation.order = 'YXZ';
    scene.add(grp);
    return grp;
  };
  umbrellas.forEach((u, i) => {
    if (i % 2) return;
    const m = person(100 + i * 13);
    m.position.set(u.x + 0.9, 0.12, u.z - 0.5);
    m.rotation.x = -Math.PI / 2; m.rotation.y = Math.PI;
    npcs.push({ mesh: m, kind: 'lie', pos: { x: u.x, z: u.z }, to: u, speed: 0, ph: 0 });
  });
  for (let i = 0; i < (o.lowPower ? 3 : 6); i++) {
    const m = person(400 + i * 7);
    const p = { x: X0 + 4 + r() * (X1 - X0 - 8), z: 4 + r() * 6 };
    npcs.push({ mesh: m, kind: 'walk', pos: p, to: { x: X0 + 4 + r() * (X1 - X0 - 8), z: 3 + r() * 8 }, speed: 0.7 + r() * 0.5, ph: r() * 6 });
  }
  for (let i = 0; i < (o.lowPower ? 2 : 4); i++) {
    const m = person(700 + i * 5);
    npcs.push({ mesh: m, kind: 'swim', pos: { x: -14 + r() * 28, z: 14 + r() * 8 }, to: { x: 0, z: 0 }, speed: 0.5, ph: r() * 6 });
  }
  {
    const lg = person(31);
    lg.position.set(12, 2.55, 2.9);
    npcs.push({ mesh: lg, kind: 'stand', pos: { x: 12, z: 2.9 }, to: { x: 0, z: 0 }, speed: 0, ph: 0 });
    const lgName = textSprite('Lifeguard Jo', { bg: 'rgba(226,65,47,.9)', fg: '#FFFFFF', stroke: 'rgba(0,0,0,0)', height: 0.28, px: 40 });
    lgName.position.set(12, 4.9, 2.9);
    scene.add(lgName);
    texs.push((lgName.material as THREE.SpriteMaterial).map!); mats.push(lgName.material);
    const kk = person(57);
    kk.position.set(KIOSK.x + 2.1, 0, KIOSK.z - 1.0);
    npcs.push({ mesh: kk, kind: 'stand', pos: { x: KIOSK.x + 2.1, z: KIOSK.z - 1.0 }, to: { x: 0, z: 0 }, speed: 0, ph: 1, yaw0: Math.PI });
    solids.push({ x: KIOSK.x + 2.1, z: KIOSK.z - 1.0, r: 0.3 });
  }

  /* ----- shadows under things that move ----- */
  const shadowTex = softDot(64, 0.1);
  texs.push(shadowTex);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, color: '#000000', transparent: true, opacity: 0.2, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  mats.push(shadowMat); geos.push(shadowGeo);

  /* ----- the sandcastle, and shells to find ----- */
  let castleStage = Math.max(0, Math.min(CASTLE_MAX, o.castle));
  const castle = new THREE.Mesh(castleGeometry(castleStage), mat);
  castle.position.set(CASTLE.x, 0, CASTLE.z + 1.1);
  scene.add(castle);
  {
    // a bucket and spade beside it
    const t = new Merge();
    t.add(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 10), CASTLE.x + 1.4, 0.15, CASTLE.z + 0.6, 1, 1, 1, '#E2412F');
    t.box(CASTLE.x + 1.8, 0.02, CASTLE.z + 0.4, 0.12, 0.04, 0.6, '#3C8CFF');
    const tg = t.build(); geos.push(tg);
    scene.add(new THREE.Mesh(tg, mat));
  }
  const SHELL_C = ['#FFD6E0', '#FFF1D6', '#F7B99A', '#FFFFFF', '#E8C3F0'];
  const shells: { at: P2; mesh: THREE.Mesh | null }[] = [];
  const shellGeo = (() => { const m = new Merge(); m.add(SHAPES.ballLo, 0, 0, 0, 0.14, 0.06, 0.12, '#FFFFFF'); return m.build(); })();
  geos.push(shellGeo);
  for (let i = 0; i < 9; i++) {
    const at = { x: X0 + 3 + r() * (X1 - X0 - 6), z: -6 + r() * 13 };
    const m = new THREE.MeshLambertMaterial({ color: SHELL_C[i % SHELL_C.length], emissive: '#332200' });
    mats.push(m);
    const mesh = new THREE.Mesh(shellGeo, m);
    mesh.position.set(at.x, 0.03, at.z);
    if (o.shellsTaken.includes(i)) { shells.push({ at, mesh: null }); continue; }
    scene.add(mesh);
    shells.push({ at, mesh });
  }

  /* ----- you ----- */
  const me = buildYou(o.look, mat, { hat: false, gear: o.gear });
  geos.push(...me.geos);
  me.group.rotation.order = 'YXZ';
  const myShadow = new THREE.Mesh(shadowGeo, shadowMat); myShadow.scale.set(0.8, 1, 0.8);
  scene.add(myShadow);
  scene.add(me.group);
  // the ice cream in your hand (hidden until you buy one)
  const cone = new THREE.Group();
  {
    const cm = new Merge();
    cm.add(new THREE.ConeGeometry(0.08, 0.22, 10), 0, -0.11, 0, 1, 1, 1, '#E8A45C', 0, Math.PI);
    cm.add(SHAPES.ballLo, 0, 0.03, 0, 0.09, 0.08, 0.09, '#FF8FB1');
    const cg = cm.build(); geos.push(cg);
    const mesh = new THREE.Mesh(cg, mat);
    mesh.position.set(0, -0.6, 0.05);
    cone.add(mesh);
    cone.visible = false;
    me.arms[1].add(cone);
  }
  let iceLeft = 0;
  // splashes: rings on the water round you
  const ringGeo = new THREE.TorusGeometry(0.5, 0.05, 6, 24).rotateX(Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.8, depthWrite: false });
  geos.push(ringGeo); mats.push(ringMat);
  const rings: { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number }[] = [];
  const ring = (x: number, z: number) => {
    const m = new THREE.Mesh(ringGeo, ringMat.clone());
    m.position.set(x, -0.04, z);
    m.renderOrder = 5;
    scene.add(m);
    rings.push({ m, t: 0 });
  };

  const others = createOthers(mat);
  scene.add(others.group);
  let myBubble: THREE.Sprite | null = null, mySaid = '';

  /* ----- moving about ----- */
  let pos: P2 = { x: 0, z: -12.5 };
  let yaw = 0; // facing out to sea
  let move = { x: 0, z: 0 };
  let target: { p: P2; spot?: Exclude<BeachSpot, null> | 'sea'; via?: P2[] } | null = { p: { x: 0, z: -7.5 } };
  let lying = false;
  let walkT = 0, stuck = 0;
  let lastNear = '';
  const SPEED = 3.0;

  const collide = (p: P2): P2 => {
    let x = Math.max(X0, Math.min(X1, p.x)), z = Math.max(-13.2, Math.min(FAR_Z, p.z));
    // the railing along the promenade: onto the sand only through the gate
    if (z > -10.8 && z < -10.0 && Math.abs(x) >= 1.3) z = pos.z < -10.4 ? -10.8 : -10.0;
    for (const s of solids) {
      const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), min = s.r + 0.3;
      if (d < min && d > 1e-4) { x = s.x + (dx / d) * min; z = s.z + (dz / d) * min; }
    }
    // the castle
    { const dx = x - CASTLE.x, dz = z - (CASTLE.z + 1.1), d = Math.hypot(dx, dz); if (castleStage && d < 1.0 && d > 1e-4) { x = CASTLE.x + (dx / d) * 1.0; z = CASTLE.z + 1.1 + (dz / d) * 1.0; } }
    return { x, z };
  };

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();

  const nearShell = () => {
    let best = -1, bd = 1.2;
    shells.forEach((s, i) => { if (s.mesh) { const d = Math.hypot(s.at.x - pos.x, s.at.z - pos.z); if (d < bd) { bd = d; best = i; } } });
    return best;
  };
  const spotHere = (): BeachSpot => {
    if (Math.hypot(pos.x - GATE.x, pos.z - GATE.z) < 1.6) return 'gate';
    if (Math.hypot(pos.x - KIOSK_STAND.x, pos.z - KIOSK_STAND.z) < 1.6) return 'kiosk';
    if (Math.hypot(pos.x - TOWEL.x, pos.z - TOWEL.z) < 1.5) return 'towel';
    if (Math.hypot(pos.x - CASTLE.x, pos.z - CASTLE.z) < 1.5) return 'castle';
    if (nearShell() >= 0) return 'shell';
    return null;
  };

  /* ----- the camera ----- */
  const cam = { x: pos.x, z: pos.z, y: 0 };
  let aspect = 1;
  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.fov = aspect < 0.8 ? 62 : 50;
    camera.updateProjectionMatrix();
  };
  resize();

  let raf = 0, last = performance.now(), t = 0, dead = false;
  const frameFn = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(frameFn);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    t += dt;

    // the waves
    if (!o.reduced) {
      const a = seaPos.array as Float32Array;
      for (let i = 0; i < seaPos.count; i++) {
        const x = seaBase[i * 3], z = seaBase[i * 3 + 2];
        a[i * 3 + 1] = Math.sin(z * 0.55 - t * 1.6) * 0.09 + Math.sin(x * 0.3 + z * 0.2 + t * 0.9) * 0.06;
      }
      seaPos.needsUpdate = true;
    }
    const surge = o.reduced ? 0 : Math.sin(t * 0.7) * 0.8;
    foam.position.set(0, -0.03 + 0.01, SEA_Z - 0.6 + surge);
    (foam.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(t * 0.7 + 1) * 0.25;
    boats.forEach((b, i) => { b.position.x += dt * (0.6 + i * 0.2); if (b.position.x > 60) b.position.x = -60; b.position.y = -0.1 + Math.sin(t * 1.3 + i) * 0.08; b.rotation.z = Math.sin(t + i) * 0.05; });
    for (const gl of gulls) {
      const a = t * gl.sp + gl.ph;
      gl.m.position.set(gl.cx + Math.cos(a) * gl.rad, gl.h + Math.sin(t * 2 + gl.ph) * 0.3, gl.cz + Math.sin(a) * gl.rad);
      gl.m.rotation.y = -a + (gl.sp > 0 ? 0 : Math.PI);
      gl.m.rotation.z = Math.sin(t * 6 + gl.ph) * 0.25;
    }

    // walking: keys and the stick (up is out to sea, as the camera looks), else a tap target
    let vx = 0, vz = 0;
    const water = waterAt(pos.z);
    const speed = SPEED * (water === 'dry' ? 1 : water === 'paddle' ? 0.6 : 0.55);
    if ((move.x || move.z) && !lying) { target = null; vx = -move.x * speed; vz = -move.z * speed; }
    else if (target && !lying) {
      // round the corner first (the kiosk's hatch is on the far side), then to the spot itself
      const via = target.via?.[0];
      const to = via ?? target.p;
      const dx = to.x - pos.x, dz = to.z - pos.z, d = Math.hypot(dx, dz);
      if (via && (d < 0.35 || stuck > 0.4)) { target.via!.shift(); stuck = 0; }
      else if (d < 0.12 || (stuck > 0.4 && d < 1.2)) { target = null; stuck = 0; }
      else { const s = Math.min(speed, d / dt); vx = (dx / d) * s; vz = (dz / d) * s; }
    }
    const moving = Math.hypot(vx, vz) > 0.05;
    if (moving) {
      const was = pos;
      pos = collide({ x: pos.x + vx * dt, z: pos.z + vz * dt });
      stuck = Math.hypot(pos.x - was.x, pos.z - was.z) < Math.hypot(vx, vz) * dt * 0.3 ? stuck + dt : 0;
      const want = Math.atan2(vx, vz);
      yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 10);
      walkT += dt * (water === 'dry' ? 9 : 6);
      if (water === 'paddle' && Math.floor(walkT / Math.PI) !== Math.floor((walkT - dt * 6) / Math.PI) && !o.reduced) ring(pos.x, pos.z);
    } else if (!lying) walkT = 0;

    // you: walking, paddling, swimming, or lying on your towel
    const nowWater = waterAt(pos.z);
    const gy = Math.max(groundY(pos.z), -0.95);
    if (lying) {
      me.group.position.set(TOWEL.x, 0.14, TOWEL.z - 0.4);
      me.group.rotation.set(-Math.PI / 2, Math.PI, 0);
      for (const l of me.legs) l.rotation.x = 0;
      for (const a of me.arms) a.rotation.x = 0;
    } else if (nowWater === 'swim') {
      const bob = o.reduced ? 0 : Math.sin(t * 2.2) * 0.05;
      // swimming along, flat in the water; else treading water, just your head and shoulders out
      me.group.position.set(pos.x, (moving ? -0.42 : -1.0) + bob, pos.z);
      me.group.rotation.set(moving ? 1.2 : 0.15, yaw, 0);
      const st = moving ? t * 6 : t * 2;
      me.arms[0].rotation.x = moving ? st % (Math.PI * 2) : -1.2 + Math.sin(st) * 0.4;
      me.arms[1].rotation.x = moving ? (st + Math.PI) % (Math.PI * 2) : -1.2 - Math.sin(st) * 0.4;
      me.legs[0].rotation.x = Math.sin(st * 2) * 0.4; me.legs[1].rotation.x = -Math.sin(st * 2) * 0.4;
    } else {
      me.group.position.set(pos.x, gy, pos.z);
      me.group.rotation.set(0, yaw, 0);
      const swing = o.reduced ? 0 : Math.sin(walkT) * (nowWater === 'paddle' ? 0.8 : 0.55);
      me.legs[0].rotation.x = swing; me.legs[1].rotation.x = -swing;
      me.arms[0].rotation.x = -swing * 0.8 + (nowWater === 'paddle' ? -0.6 : 0);
      me.arms[1].rotation.x = cone.visible ? -1.5 : swing * 0.8 + (nowWater === 'paddle' ? -0.6 : 0);
    }
    myShadow.visible = nowWater === 'dry' && !lying;
    myShadow.position.set(pos.x, 0.01, pos.z);
    if (cone.visible && (iceLeft -= dt) <= 0) cone.visible = false;
    else if (cone.visible) cone.scale.setScalar(Math.max(0.5, iceLeft / 30));
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.t += dt;
      rg.m.scale.setScalar(0.4 + rg.t * 1.6);
      rg.m.material.opacity = Math.max(0, 0.8 - rg.t * 0.8);
      if (rg.t > 1) { scene.remove(rg.m); rg.m.material.dispose(); rings.splice(i, 1); }
    }

    // everyone else on the beach
    for (const n of npcs) {
      if (n.kind === 'walk') {
        const dx = n.to.x - n.pos.x, dz = n.to.z - n.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.2) n.to = { x: X0 + 4 + r() * (X1 - X0 - 8), z: 3 + r() * 8 };
        else { n.pos = { x: n.pos.x + (dx / d) * n.speed * dt, z: n.pos.z + (dz / d) * n.speed * dt }; n.mesh.rotation.y = Math.atan2(dx, dz); }
        n.mesh.position.set(n.pos.x, Math.max(groundY(n.pos.z), -0.6) + (o.reduced ? 0 : Math.abs(Math.sin(t * 7 + n.ph)) * 0.04), n.pos.z);
      } else if (n.kind === 'swim') {
        n.mesh.position.set(n.pos.x + Math.sin(t * 0.3 + n.ph) * 3, -0.55 + (o.reduced ? 0 : Math.sin(t * 2 + n.ph) * 0.06), n.pos.z + Math.cos(t * 0.25 + n.ph) * 1.5);
        n.mesh.rotation.set(0.3, Math.cos(t * 0.3 + n.ph) > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      } else if (n.kind === 'stand') n.mesh.rotation.y = (n.yaw0 ?? 0) + Math.sin(t * 0.4 + n.ph) * 0.4;
    }

    // friends here, and you, for them
    if (o.link) {
      o.link.report({ x: pos.x, z: pos.z, yaw, moving });
      const said = o.link.said();
      others.update(o.link.people(), said, dt, o.reduced);
      const text = said.get('me') ?? '';
      if (text !== mySaid) {
        if (myBubble) { me.group.remove(myBubble); (myBubble.material as THREE.SpriteMaterial).map?.dispose(); myBubble.material.dispose(); myBubble = null; }
        if (text) { myBubble = bubble(text); myBubble.position.y = 2.3; me.group.add(myBubble); }
        mySaid = text;
      }
    }

    // the camera: behind you, up on the promenade side, looking out to sea
    const k = o.reduced ? 1 : Math.min(1, dt * 4);
    cam.x += (pos.x - cam.x) * k; cam.z += (pos.z - cam.z) * k; cam.y += (Math.max(gy, -0.6) - cam.y) * k;
    const up = aspect < 0.8 ? 7.5 : 5.8, back = aspect < 0.8 ? 9.5 : 8.5;
    camera.position.set(cam.x * 0.92, cam.y + up, cam.z - back);
    camera.lookAt(cam.x * 0.95, cam.y + 0.6, cam.z + 5);

    const spot = lying ? 'towel' : spotHere();
    const walking = moving || !!target;
    const sig = `${spot}|${nowWater}|${walking}|${lying}`;
    if (sig !== lastNear) { lastNear = sig; o.onNear({ spot, water: nowWater, walking, lying }); }

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frameFn);
  const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else if (!dead) { last = performance.now(); raf = requestAnimationFrame(frameFn); } };
  document.addEventListener('visibilitychange', onVis);

  const SPOT_AT: Record<Exclude<BeachSpot, null> | 'sea', () => P2> = {
    gate: () => ({ x: GATE.x, z: GATE.z + 0.4 }), kiosk: () => KIOSK_STAND, towel: () => ({ x: TOWEL.x, z: TOWEL.z + 0.2 }), castle: () => CASTLE,
    shell: () => { let best = shells.find((s) => s.mesh)?.at ?? pos, bd = Infinity; for (const s of shells) if (s.mesh) { const d = Math.hypot(s.at.x - pos.x, s.at.z - pos.z); if (d < bd) { bd = d; best = s.at; } } return best; },
    sea: () => ({ x: pos.x, z: DEEP_Z + 3 }),
  };

  return {
    setMove(x, z) { const l = Math.hypot(x, z); move = l > 1 ? { x: x / l, z: z / l } : { x, z }; if ((x || z) && lying) lying = false; },
    tap(cx, cy) {
      if (lying) return;
      const rect = canvas.getBoundingClientRect();
      ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (!ray.ray.intersectPlane(plane, hit)) return;
      target = { p: { x: hit.x, z: hit.z } };
      stuck = 0;
    },
    walkTo(spot) {
      lying = false; stuck = 0;
      // on the sea side of the ice cream kiosk: walk round it to the hatch
      const side = pos.x < KIOSK.x ? -2.7 : 2.9;
      const via = spot === 'kiosk' && pos.z > KIOSK_STAND.z + 0.6 ? [...(pos.z > KIOSK.z + 2.2 ? [{ x: KIOSK.x + side, z: KIOSK.z + 2.2 }] : []), { x: KIOSK.x + side, z: KIOSK_STAND.z }] : undefined;
      target = { p: SPOT_AT[spot](), spot, via };
    },
    lie(on) { lying = on; if (on) target = null; else pos = collide({ x: TOWEL.x + 0.8, z: TOWEL.z + 0.6 }); },
    build() {
      castleStage = Math.min(CASTLE_MAX, castleStage + 1);
      const old = castle.geometry;
      castle.geometry = castleGeometry(castleStage);
      old.dispose();
      yaw = Math.atan2(CASTLE.x - pos.x, CASTLE.z + 1.1 - pos.z);
      return castleStage;
    },
    pickShell() {
      const i = nearShell();
      if (i < 0) return -1;
      const s = shells[i];
      if (s.mesh) scene.remove(s.mesh);
      s.mesh = null;
      return i;
    },
    iceCream() { cone.visible = true; iceLeft = 30; cone.scale.setScalar(1); },
    splash() { for (let k = 0; k < 3; k++) setTimeout(() => ring(pos.x + (Math.random() - 0.5), pos.z + (Math.random() - 0.5)), k * 180); },
    where: () => pos,
    resize,
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      others.dispose();
      me.dispose();
      castle.geometry.dispose();
      for (const rg of rings) rg.m.material.dispose();
      if (myBubble) { (myBubble.material as THREE.SpriteMaterial).map?.dispose(); myBubble.material.dispose(); }
      for (const gg of geos) gg.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
      renderer.dispose();
    },
  };
}

/** How many shells are on the beach each day. */
export const SHELL_COUNT = 9;
