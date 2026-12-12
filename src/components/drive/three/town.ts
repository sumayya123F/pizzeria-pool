// The delivery town (game/drive.ts TOWN) in low-poly 3D: roads with markings, pavements, houses, shops, the park,
// the school, the pizzeria, trees and street lamps. Almost everything static is merged into a handful of meshes.

import * as THREE from 'three';
import { BOOST_PADS, TOWN, type Facing, type House, type Rect } from '../../../game/drive';
import type { DriveWeather } from '../driveView';
import { LabelAtlas, Merge, S, SHAPES, V, canvasTexture, hashStr, mix, rng, softDot, softRect, vertexLambert } from './kit';

/** Ground heights (m): the roads are at 0, the pavements a kerb higher, the lawns just above them. */
export const PAVE = 0.15;
export const LAWN = 0.17;

/** A building's footprint and height (m), for the camera to keep out of. */
export interface Wall { x0: number; z0: number; x1: number; z1: number; h: number }

export interface Town3D {
  group: THREE.Group;
  walls: Wall[];
  /** Street lamp heads (m), for the night's moving pool of real lights. */
  lamps: THREE.Vector3[];
  update(t: number, reduced: boolean): void;
}

const WALLS = ['#FFF4E0', '#F7E3C6', '#FBE7E1', '#E9F1F7', '#F4EBC9', '#EAF2E3', '#F9E9D2'];
const DOORS = ['#2F8F46', '#1E5FD8', '#C8321F', '#6B3F22', '#E0A526', '#7A5EA8', '#2B7A8C'];
const GREENS = ['#3E8A3A', '#4E9A44', '#56A84A', '#3F7F3A', '#5DAA50', '#468F3E'];
const FLOWERS = ['#F28BB0', '#FFC94A', '#F26B5B', '#C98BB9', '#FFFFFF'];
const WHITE = '#FFFDF6';

/** The block corner lamps, as in the 2D map: one by each junction, on its north-east corner. */
export const LAMP_SPOTS = TOWN.nodes
  .map((n) => ({ x: n.x + TOWN.road / 2 + 2.5, y: n.y - TOWN.road / 2 - 2.5, nx: n.x, ny: n.y }))
  .filter((p) => p.x < TOWN.w && p.y > 0);

const facingVec = (f: Facing) => (f === 'n' ? { x: 0, z: -1 } : f === 's' ? { x: 0, z: 1 } : f === 'w' ? { x: -1, z: 0 } : { x: 1, z: 0 });

/** A local frame on a building: `along` runs across its front (the viewer's right), `out` away from the front wall. */
function frame(r: Rect, facing: Facing) {
  const f = facingVec(facing);
  const u = { x: f.z, z: -f.x };
  const cx = (r.x + r.w / 2) * S, cz = (r.y + r.h / 2) * S;
  const ns = facing === 'n' || facing === 's';
  const hf = ((ns ? r.w : r.h) * S) / 2, hd = ((ns ? r.h : r.w) * S) / 2;
  const P = (al: number, out: number, y: number) => V(cx + u.x * al + f.x * out, y, cz + u.z * al + f.z * out);
  const alongOf = (mx: number, my: number) => (mx * S - cx) * u.x + (my * S - cz) * u.z;
  return { f, u, cx, cz, hf, hd, P, alongOf, rot: Math.atan2(f.x, f.z) };
}
type Frame = ReturnType<typeof frame>;

export function buildTown(weather: DriveWeather, lowPower: boolean): Town3D {
  const T = TOWN;
  const night = weather === 'night', rain = weather === 'rain';
  const group = new THREE.Group();
  const walls: Wall[] = [];
  const R = rng(T.seed);

  const solid = new Merge();          // everything lit and opaque
  const marks = new Merge();          // road paint
  const glass = new Merge();          // windows (lit up at night)
  const lit = new Merge();            // lamp heads and porch lights (glow at night)
  const signs = new Merge(true);      // textured signs (atlas)
  const shade = new Merge(true);      // baked soft shadows on the ground
  const glow = new Merge(true);       // night: pools of light on the ground
  const atlas = new LabelAtlas(1024);

  const DOT: [number, number, number, number] = [0, 0, 0.5, 1];
  const SQ: [number, number, number, number] = [0.5, 0, 1, 1];
  const SUN = { x: 0.7, z: -0.45 };   // where the shadows fall (away from the sun)
  /** Soft shadow: a flat quad at y, footprint cx/cz ± hx/hz (m), nudged away from the sun by `lift` metres of height. */
  const shadowAt = (cx: number, cz: number, hx: number, hz: number, y: number, lift: number, round = false, rot = 0) => {
    const ox = SUN.x * lift * 0.35, oz = SUN.z * lift * 0.35;
    const c = Math.cos(rot), s = Math.sin(rot);
    const pt = (a: number, b: number) => V(cx + ox + a * c + b * s, y, cz + oz - a * s + b * c);
    shade.poly([pt(-hx, -hz), pt(hx, -hz), pt(hx, hz), pt(-hx, hz)], '#000000', V(cx, y - 1, cz), round ? DOT : SQ);
  };
  const glowAt = (x: number, z: number, r: number, y: number, color: string) => {
    glow.poly([V(x - r, y, z - r), V(x + r, y, z - r), V(x + r, y, z + r), V(x - r, y, z + r)], color, V(x, y - 1, z), DOT);
  };
  /** A flat rectangle (map units) of paint on the road. */
  const paint = (x: number, y: number, w: number, h: number, color: string, lift = 0.012) => {
    marks.add(SHAPES.flat, (x + w / 2) * S, lift, (y + h / 2) * S, w * S, 1, h * S, color);
  };
  /** A window pane facing `f` (unit XZ), centre c. */
  const pane = (c: THREE.Vector3, f: { x: number; z: number }, w: number, h: number, color: string) => {
    const r = { x: f.z, z: -f.x };
    const p = (a: number, b: number) => V(c.x + r.x * a + f.x * 0.002, c.y + b, c.z + r.z * a + f.z * 0.002);
    glass.poly([p(-w / 2, -h / 2), p(w / 2, -h / 2), p(w / 2, h / 2), p(-w / 2, h / 2)], color, V(c.x - f.x, c.y, c.z - f.z));
  };
  /** A sign quad facing `f`, bottom centre c, with an atlas cell. */
  const signQuad = (c: THREE.Vector3, f: { x: number; z: number }, w: number, h: number, uv: [number, number, number, number]) => {
    const r = { x: f.z, z: -f.x };
    const p = (a: number, b: number) => V(c.x + r.x * a, c.y + b, c.z + r.z * a);
    signs.poly([p(-w / 2, 0), p(w / 2, 0), p(w / 2, h), p(-w / 2, h)], '#FFFFFF', V(c.x - f.x, c.y + h / 2, c.z - f.z), uv);
  };
  const nightGlass = (k: number) => (k % 5 === 0 ? '#3A4658' : k % 3 === 0 ? '#FFE9A8' : '#FFD66B');

  const tree = (x: number, z: number, r: number, base: number, kind: 'round' | 'fruit' | 'tall' = 'round') => {
    const g = GREENS[Math.floor(R() * GREENS.length)];
    const th = 1.1 + r * 0.45;
    solid.add(SHAPES.cyl6, x, base, z, 0.3 + r * 0.06, th + 0.3, 0.3 + r * 0.06, '#7A5434');
    if (kind === 'tall') {
      solid.add(SHAPES.cone6, x, base + th * 0.6, z, r * 1.7, r * 3.2, r * 1.7, mix(g, '#1F5A2E', 0.25), R() * 3);
    } else {
      solid.add(SHAPES.ico, x, base + th + r * 0.7, z, r, r * 0.92, r, g, R() * 3, R() * 0.5);
      solid.add(SHAPES.ico, x + r * 0.35, base + th + r * 1.25, z - r * 0.2, r * 0.6, r * 0.55, r * 0.6, mix(g, '#9FD86B', 0.25), R() * 3);
      if (kind === 'fruit') for (let k = 0; k < 4; k++) {
        const a = R() * Math.PI * 2;
        solid.add(SHAPES.ico, x + Math.cos(a) * r * 0.85, base + th + r * (0.5 + R() * 0.5), z + Math.sin(a) * r * 0.85, 0.13, 0.13, 0.13, k % 2 ? '#E63B2E' : '#F2A33A');
      }
    }
    shadowAt(x, z, r * 1.05, r * 1.05, base + 0.012, th + r, true);
  };
  const bush = (x: number, z: number, s: number, base: number, color: string) => {
    solid.add(SHAPES.ico, x, base + s * 0.6, z, s, s * 0.75, s, color, R() * 3);
  };

  // ----- the ground: grass all round, a pavement round the town, asphalt inside -----
  const W = T.w * S, H = T.h * S;
  solid.add(SHAPES.flat, W / 2, -0.03, H / 2, 900, 1, 900, night ? '#5E8A4A' : rain ? '#7FA866' : '#93C764');
  solid.box(W / 2, -0.03, -0.4, W + 1.6, PAVE + 0.03, 0.8, '#D8CCB6');
  solid.box(W / 2, -0.03, H + 0.4, W + 1.6, PAVE + 0.03, 0.8, '#D8CCB6');
  solid.box(-0.4, -0.03, H / 2, 0.8, PAVE + 0.03, H, '#D8CCB6');
  solid.box(W + 0.4, -0.03, H / 2, 0.8, PAVE + 0.03, H, '#D8CCB6');
  // a low hedge round the outside so the edge of town looks finished
  for (const [x, z, w, d] of [[W / 2, -1.1, W + 3, 0.6], [W / 2, H + 1.1, W + 3, 0.6], [-1.1, H / 2, 0.6, H + 3], [W + 1.1, H / 2, 0.6, H + 3]]) solid.box(x, -0.03, z, w, 0.9, d, '#4E8F45');

  // distant hills
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + R() * 0.3, d = 300 + R() * 90, r = 60 + R() * 50;
    solid.add(SHAPES.ico1, W / 2 + Math.cos(a) * d, -r * 0.55, H / 2 + Math.sin(a) * d, r * 1.4, r, r, mix('#7DB35E', '#5C8F4A', R()), R() * 3);
  }

  // ----- road paint: dashed centre lines, edge lines, zebra crossings -----
  const yellow = rain ? '#C9AE5A' : '#F2D16B', whiteLine = rain ? '#C8CCD0' : '#F4F1E8';
  for (const e of T.edges) {
    const a = T.nodes[e.a], b = T.nodes[e.b];
    const r2 = T.road / 2;
    if (e.horizontal) {
      const x0 = Math.min(a.x, b.x) + r2 + 4, x1 = Math.max(a.x, b.x) - r2 - 4;
      for (let x = x0; x < x1; x += 34) paint(x, a.y - 1, Math.min(18, x1 - x), 2, yellow);
      for (const s of [-1, 1]) paint(x0 - 4, a.y + s * (r2 - 5) - 0.75, x1 - x0 + 8, 1.5, whiteLine);
    } else {
      const y0 = Math.min(a.y, b.y) + r2 + 4, y1 = Math.max(a.y, b.y) - r2 - 4;
      for (let y = y0; y < y1; y += 34) paint(a.x - 1, y, 2, Math.min(18, y1 - y), yellow);
      for (const s of [-1, 1]) paint(a.x + s * (r2 - 5) - 0.75, y0 - 4, 1.5, y1 - y0 + 8, whiteLine);
    }
  }
  for (const n of T.nodes) {
    // stop lines on every approach to a junction
    for (const { to } of n.adj) {
      const o = T.nodes[to];
      const dx = Math.sign(o.x - n.x), dy = Math.sign(o.y - n.y), r2 = T.road / 2;
      // the lane coming in towards this junction is on the driver's right: (−dy, dx) from the far side's view
      if (dx) paint(n.x + dx * (r2 + 2) - 1, dx > 0 ? n.y - r2 + 3 : n.y + 1, 2.4, r2 - 4, whiteLine);
      else paint(dy > 0 ? n.x + 1 : n.x - r2 + 3, n.y + dy * (r2 + 2) - 1, r2 - 4, 2.4, whiteLine);
    }
  }
  for (const b of T.blocks) {
    if (b.kind !== 'shops' && b.kind !== 'school') continue;
    const x = b.x + b.w / 2 - 30;
    for (let k = 0; k < 6; k++) { paint(x + k * 11, b.y - T.road + 6, 6, T.road - 12, whiteLine); paint(x + k * 11, b.y + b.h + 6, 6, T.road - 12, whiteLine); }
  }

  // ----- blocks: a pavement slab, then a lawn, plaza or pitch -----
  for (const b of T.blocks) {
    if (b.kind === 'park') continue;
    const x = (b.x + b.w / 2) * S, z = (b.y + b.h / 2) * S, w = b.w * S, d = b.h * S;
    solid.box(x, 0, z, w, PAVE, d, '#D8CCB6');
    solid.box(x, 0, z, w - 0.2, PAVE + 0.004, d - 0.2, '#E3D8C4');
    const inner = b.kind === 'shops' ? '#E9DECA' : b.kind === 'field' ? '#7DBE55' : b.kind === 'pizzeria' ? '#E4D7BF' : '#A6D47C';
    solid.box(x, 0, z, w - 1.8, LAWN, d - 1.8, rain ? mix(inner, '#55606A', 0.12) : inner);
    if (b.kind === 'field') fieldBlock(b);
    if (b.kind === 'shops') {
      // a few trees and benches down the middle, between the two rows of shops
      for (const fx of [0.2, 0.5, 0.8]) {
        tree((b.x + b.w * fx) * S, z, 1.3, LAWN, 'round');
        solid.box((b.x + b.w * fx) * S + 2.2, LAWN, z, 1.6, 0.45, 0.5, '#8B5A2B');
      }
    }
  }

  // ----- street lamps -----
  const lamps: THREE.Vector3[] = [];
  for (const l of LAMP_SPOTS) {
    const x = l.x * S, z = l.y * S;
    const base = PAVE;
    solid.add(SHAPES.cyl6, x, base, z, 0.16, 4.6, 0.16, '#4B4F57');
    solid.add(SHAPES.cyl6, x, base, z, 0.3, 0.35, 0.3, '#3C4047');
    // the arm reaches out over the junction corner (towards the south-west)
    const ax = -0.707, az = 0.707, reach = 1.3;
    solid.box(x + ax * reach / 2, base + 4.45, z + az * reach / 2, 0.1, 0.1, reach + 0.1, '#4B4F57', Math.atan2(ax, az));
    const hx = x + ax * reach, hz = z + az * reach;
    solid.box(hx, base + 4.3, hz, 0.62, 0.18, 0.4, '#3C4047', Math.atan2(ax, az));
    lit.box(hx, base + 4.24, hz, 0.5, 0.06, 0.3, night ? '#FFF1B8' : '#DDE3EA', Math.atan2(ax, az));
    lamps.push(V(hx, base + 4.1, hz));
    if (night) glowAt(hx, hz, 4.2, 0.03, '#FFC870');
  }

  // ----- houses -----
  for (const h of T.houses) house(h);

  // ----- shops -----
  T.shops.forEach((s, k) => shop(s, k));

  // ----- the pizzeria, the school, the park -----
  pizzeria();
  school();
  park();

  // ----- trees: back gardens, the orchard, round the town -----
  const blockAt = (x: number, y: number) => T.blocks.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  for (const c of T.deco) {
    const b = blockAt(c.x, c.y);
    if (!b) { if (!lowPower || c.x % 3 !== 0) tree(c.x * S, c.y * S, c.r * S * 1.05, -0.03, R() < 0.3 ? 'tall' : 'round'); }
    else tree(c.x * S, c.y * S, c.r * S, LAWN, b.kind === 'orchard' ? 'fruit' : 'round');
  }
  for (const c of T.trees) tree(c.x * S, c.y * S, c.r * S, 0.02, 'round');

  // ----- meshes -----
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, order = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.matrixAutoUpdate = false;
    m.renderOrder = order;
    group.add(m);
    return m;
  };
  add(solid.build(), vertexLambert());
  add(marks.build(), vertexLambert({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  add(glass.build(), night ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshLambertMaterial({ color: rain ? '#7F9DB3' : '#A9D3E8', flatShading: true }));
  add(lit.build(), night ? new THREE.MeshBasicMaterial({ vertexColors: true }) : vertexLambert());
  atlas.texture.needsUpdate = true;
  add(signs.build(), new THREE.MeshBasicMaterial({ map: atlas.texture, color: night ? '#D9CDB8' : rain ? '#C9CED6' : '#FFFFFF', side: THREE.FrontSide }));
  const shadowTex = canvasTexture(128, 64, (c) => {
    const d = softDot(64).image as HTMLCanvasElement, r = softRect(64).image as HTMLCanvasElement;
    c.drawImage(d, 0, 0); c.drawImage(r, 64, 0);
  });
  add(shade.build(), new THREE.MeshBasicMaterial({
    map: shadowTex, color: '#000000', transparent: true, opacity: night ? 0.18 : rain ? 0.16 : 0.3, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
  }), 1);
  if (night && !glow.empty) {
    add(glow.build(), new THREE.MeshBasicMaterial({
      map: softDot(64), vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }), 2);
  }

  // the asphalt (its own material: wet and shiny in the rain)
  const road = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2),
    rain ? new THREE.MeshPhongMaterial({ color: '#4A505A', specular: '#7D8A99', shininess: 60, flatShading: false })
      : new THREE.MeshLambertMaterial({ color: night ? '#585D66' : '#6E737B' }));
  road.position.set(W / 2, 0, H / 2);
  road.matrixAutoUpdate = false; road.updateMatrix();
  group.add(road);
  if (rain) {
    // puddles by the kerbs
    const pud = new Merge();
    for (const e of T.edges) {
      if (R() < 0.45) continue;
      const a = T.nodes[e.a], b = T.nodes[e.b], t = 0.25 + R() * 0.5, side = R() < 0.5 ? -1 : 1;
      const x = (a.x + (b.x - a.x) * t) * S, z = (a.y + (b.y - a.y) * t) * S;
      const off = (T.road / 2 - 9) * S * side;
      pud.add(SHAPES.disc, e.horizontal ? x : x + off, 0.006, e.horizontal ? z + off : z, 2.5 + R() * 2, 1, 1.2 + R(), '#FFFFFF', e.horizontal ? 0 : Math.PI / 2);
    }
    add(pud.build(), new THREE.MeshPhongMaterial({ color: '#363C46', specular: '#C8D4E2', shininess: 120, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  }

  // boost pads: chevrons that run along the road
  const padTex = canvasTexture(128, 64, (c) => {
    c.fillStyle = '#1BA9C0'; c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#E0FBFF';
    for (const x0 of [8, 72]) {
      c.beginPath(); c.moveTo(x0, 8); c.lineTo(x0 + 22, 8); c.lineTo(x0 + 46, 32); c.lineTo(x0 + 22, 56); c.lineTo(x0, 56); c.lineTo(x0 + 24, 32); c.closePath(); c.fill();
    }
  });
  padTex.wrapS = THREE.RepeatWrapping;
  const padMat = new THREE.MeshBasicMaterial({ map: padTex, transparent: true, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const p of BOOST_PADS) {
    const len = (p.horizontal ? p.w : p.h) * S, across = (p.horizontal ? p.h : p.w) * S;
    // two halves pointing opposite ways, one for each lane (traffic keeps right)
    for (const dir of [1, -1]) {
      const geo = new THREE.PlaneGeometry(len, across / 2 - 0.2).rotateX(-Math.PI / 2);
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 2.2) * dir);
      const m = new THREE.Mesh(geo, padMat);
      // lane on the driver's right: heading +x (dir 1) uses the +y half; heading +y uses the −x half
      const cx = (p.x + p.w / 2) * S, cz = (p.y + p.h / 2) * S, off = across / 4 * dir;
      if (p.horizontal) m.position.set(cx, 0.016, cz + off);
      else { m.rotation.y = Math.PI / 2; m.position.set(cx - off, 0.016, cz); }
      m.renderOrder = 1;
      group.add(m);
    }
  }

  // ducks on the pond, the school flag
  const ducks: THREE.Group[] = [];
  for (let k = 0; k < 2; k++) {
    const d = new THREE.Group();
    const dm = new Merge();
    dm.add(SHAPES.ico, 0, 0.12, 0, 0.28, 0.18, 0.2, '#FFFFFF');
    dm.add(SHAPES.ico, 0.2, 0.32, 0, 0.12, 0.12, 0.12, '#2F8F46');
    dm.add(SHAPES.cone6, 0.34, 0.3, 0, 0.07, 0.12, 0.07, '#F2A33A', 0, 0, -Math.PI / 2);
    d.add(new THREE.Mesh(dm.build(), vertexLambert()));
    group.add(d);
    ducks.push(d);
  }
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1, 4, 1).translate(0.8, 0, 0), new THREE.MeshLambertMaterial({ color: '#FFC94A', side: THREE.DoubleSide }));
  const S0 = T.school;
  flag.position.set((S0.x + S0.w + 50) * S, LAWN + 6.4, (S0.y + 20) * S);
  group.add(flag);
  const flagPos = (flag.geometry.getAttribute('position') as THREE.BufferAttribute);
  const flagX = Float32Array.from({ length: flagPos.count }, (_, i) => flagPos.getX(i));

  const pond = T.pond;
  const update = (t: number, reduced: boolean) => {
    ducks.forEach((d, k) => {
      const a = (reduced ? 1 : t * 0.25) + k * 2.6;
      d.position.set(pond.x * S + Math.cos(a) * 5.5, 0.05, pond.y * S + Math.sin(a) * 3);
      d.rotation.y = -a + Math.PI;
      d.position.y = 0.05 + (reduced ? 0 : Math.sin(t * 3 + k) * 0.02);
    });
    if (!reduced) {
      padTex.offset.x = -(t * 1.4) % 1;
      for (let i = 0; i < flagPos.count; i++) flagPos.setZ(i, Math.sin(t * 5 - flagX[i] * 2.4) * 0.12 * (flagX[i] / 1.6));
      flagPos.needsUpdate = true;
    }
  };
  update(0, true);
  group.traverse((o) => { o.matrixAutoUpdate = o === flag || ducks.includes(o as THREE.Group); o.updateMatrix(); });

  return { group, walls, lamps, update };

  // ============================================================================================================

  function house(h: House) {
    const F = frame(h, h.facing);
    const { P, hf, hd, rot } = F;
    const hs = hashStr(h.id);
    const two = hs % 3 === 0;
    const base = LAWN;
    const wallH = two ? 5.4 : 3.1;
    const wallC = WALLS[hs % WALLS.length];
    solid.box(F.cx, base, F.cz, hf * 2, wallH, hd * 2, wallC, rot);
    solid.box(F.cx, base, F.cz, hf * 2 + 0.12, 0.35, hd * 2 + 0.12, mix(wallC, '#6B5A4A', 0.35), rot);   // plinth
    walls.push(aabb(h, base + wallH + 2.4));
    // gable roof, ridge along the street
    const o = 0.4, rh = 2.1 + (hs % 4) * 0.15, yb = base + wallH - 0.15;
    const ridge = (al: number) => P(al, 0, yb + 0.15 + rh);
    const eave = (al: number, s: number) => P(al, s * (hd + o), yb);
    for (const s of [1, -1]) {
      const slope = [eave(-hf - o, s), eave(hf + o, s), ridge(hf + o), ridge(-hf - o)];
      solid.poly(slope, s > 0 ? h.color : h.trim, P(0, 0, yb));
      solid.poly(slope, mix(h.trim, '#2B2118', 0.4), P(0, 0, yb + rh + 3));
    }
    for (const s of [1, -1]) solid.poly([P(s * hf, hd, yb + 0.15), P(s * hf, -hd, yb + 0.15), P(s * hf, 0, yb + 0.15 + rh)], wallC, P(0, 0, yb));
    solid.add(SHAPES.box, P(hf * 0.55, -hd * 0.35, 0).x, yb, P(hf * 0.55, -hd * 0.35, 0).z, 0.6, rh + 0.9, 0.6, '#9B5B43', rot);
    // front door, frame, step, porch light
    const da = F.alongOf(h.door.x, h.door.y);
    const dp = P(da, hd, base);
    solid.box(dp.x, base, dp.z, 1.3, 2.35, 0.1, WHITE, rot);
    solid.box(dp.x, base, dp.z, 1.0, 2.15, 0.16, DOORS[hs % DOORS.length], rot);
    const st = P(da, hd + 0.4, 0);
    solid.box(st.x, base, st.z, 1.7, 0.12, 0.8, '#CDBFA8', rot);
    const pl = P(da + 0.85, hd + 0.05, 0);
    lit.box(pl.x, base + 2.25, pl.z, 0.18, 0.26, 0.14, night ? '#FFE9A8' : '#E8E2D2', rot);
    if (night) { const g = P(da, hd + 1.6, 0); glowAt(g.x, g.z, 2.6, LAWN + 0.02, '#FFC870'); }
    // windows on the front (and upstairs), one in each side wall
    const spots = [da - 2.4, da + 2.4, da - 4.7, da + 4.7].filter((a) => Math.abs(a) < hf - 0.9).slice(0, 2);
    let k = hs;
    const win = (al: number, y: number) => {
      const c = P(al, hd + 0.04, y);
      solid.box(c.x, y - 0.68, c.z, 1.35, 1.36, 0.08, WHITE, rot);
      pane(P(al, hd + 0.085, y), F.f, 1.1, 1.1, nightGlass(k++));
      solid.box(P(al, hd + 0.2, 0).x, y - 0.8, P(al, hd + 0.2, 0).z, 1.4, 0.1, 0.3, WHITE, rot);   // sill
    };
    for (const a of spots) win(a, base + 1.55);
    if (two) { win(da, base + 4.0); for (const a of spots) win(a, base + 4.0); }
    for (const s of [1, -1]) {
      const c = P(s * (hf + 0.04), 0, base + 1.6);
      solid.box(c.x, base + 0.95, c.z, 0.08, 1.3, 1.3, WHITE, rot);
      pane(P(s * (hf + 0.085), 0, base + 1.6), { x: F.u.x * s, z: F.u.z * s }, 1.05, 1.05, nightGlass(k++));
    }
    // the path to the pavement, flowers, a little fence and the number sign
    const yard = 3.4 - 0.9;
    const pc = P(da, hd + 0.4 + (yard - 0.4) / 2, 0);
    solid.box(pc.x, base, pc.z, 1.2, 0.025, yard - 0.4, '#E9DDC6', rot);
    for (const s of [-1, 1]) {
      const b1 = P(da + s * 1.4, hd + 0.45, 0);
      bush(b1.x, b1.z, 0.42, base, s < 0 ? FLOWERS[hs % FLOWERS.length] : '#5DAA50');
    }
    const lot = [F.alongOf(h.lot.x, h.lot.y), F.alongOf(h.lot.x + h.lot.w, h.lot.y + h.lot.h)];
    const lo = Math.min(...lot) + 0.6, hi = Math.max(...lot) - 0.6;
    const fo = hd + 3.4 - 1.05;
    const gaps: [number, number][] = [[da - 0.75, da + 2.6]];
    fence(F, lo, hi, fo, base, gaps);
    const sp = P(da + 1.75, fo - 0.05, 0);
    solid.box(sp.x, base, sp.z, 0.09, 1.25, 0.09, '#5B4636', rot);
    const uv = atlas.sign(String(h.num), 128, 84, WHITE, '#2B2118', { border: h.trim });
    solid.box(sp.x, base + 0.95, sp.z, 0.98, 0.66, 0.06, h.trim, rot);
    signQuad(P(da + 1.75, fo - 0.05 + 0.035, base + 0.97), F.f, 0.92, 0.6, uv);
    shadowAt(F.cx, F.cz, hf + 0.5, hd + 0.5, LAWN + 0.012, wallH + rh, false, rot);
  }

  function fence(F: Frame, lo: number, hi: number, out: number, base: number, gaps: [number, number][]) {
    const segs: [number, number][] = [];
    let a = lo;
    for (const [g0, g1] of gaps.sort((p, q) => p[0] - q[0])) { if (g0 > a) segs.push([a, Math.min(g0, hi)]); a = Math.max(a, g1); }
    if (a < hi) segs.push([a, hi]);
    for (const [s0, s1] of segs) {
      const len = s1 - s0;
      if (len < 0.3) continue;
      const mid = F.P((s0 + s1) / 2, out, 0);
      for (const y of [0.32, 0.66]) solid.box(mid.x, base + y, mid.z, len, 0.07, 0.05, WHITE, F.rot);
      const n = Math.max(1, Math.round(len / 1.4));
      for (let i = 0; i <= n; i++) { const p = F.P(s0 + (len * i) / n, out, 0); solid.box(p.x, base, p.z, 0.09, 0.85, 0.09, WHITE, F.rot); }
    }
  }

  function shop(s: (typeof T.shops)[number], k: number) {
    const F = frame(s, s.facing);
    const { P, hf, hd, rot } = F;
    const base = LAWN;
    const hs = hashStr(s.name + k);
    const Hh = 4.3 + (hs % 3) * 0.5;
    const wallC = ['#F3E3C3', '#EBD5B5', '#F6EAD7', '#E7D3C4', '#F1DDC9'][hs % 5];
    solid.box(F.cx, base, F.cz, hf * 2, Hh, hd * 2, wallC, rot);
    solid.box(F.cx, base + Hh, F.cz, hf * 2 + 0.3, 0.28, hd * 2 + 0.3, '#B9A88C', rot);
    const pf = P(0, hd - 0.1, 0);
    solid.box(pf.x, base + Hh, pf.z, hf * 2 + 0.3, 0.7, 0.3, mix(wallC, '#8A735A', 0.35), rot);   // parapet
    walls.push(aabb(s, base + Hh + 0.7));
    // shop window, door
    const wa = -0.7, ww = hf * 2 - 3.2;
    const wc = P(wa, hd + 0.04, 0);
    solid.box(wc.x, base + 0.3, wc.z, ww + 0.3, 2.1, 0.08, '#4A3B30', rot);
    pane(P(wa, hd + 0.085, base + 1.35), F.f, ww, 1.8, night ? '#FFE3A0' : '#FFFFFF');
    const dc = P(hf - 1.15, hd + 0.04, 0);
    solid.box(dc.x, base, dc.z, 1.2, 2.3, 0.1, '#4A3B30', rot);
    pane(P(hf - 1.15, hd + 0.095, base + 1.2), F.f, 0.9, 1.9, night ? '#FFD66B' : '#FFFFFF');
    // striped awning
    const n = 7, aw = (hf * 2 - 0.4) / n;
    for (let i = 0; i < n; i++) {
      const al = -hf + 0.2 + aw * (i + 0.5);
      const c = P(al, hd + 0.62, 0);
      solid.add(SHAPES.box, c.x, base + 2.62, c.z, aw + 0.005, 0.06, 1.3, i % 2 ? WHITE : s.color, rot, 0.38);
    }
    const vc = P(0, hd + 1.2, 0);
    solid.add(SHAPES.box, vc.x, base + 2.2, vc.z, hf * 2 - 0.4, 0.25, 0.05, s.color, rot);
    // the name over the awning
    const uv = atlas.sign(s.name, 320, 72, s.color, '#FFFFFF', { border: '#FFFFFF' });
    const sc = P(0, hd + 0.05, 0);
    solid.box(sc.x, base + 3.05, sc.z, hf * 2 - 0.5, 0.95, 0.08, mix(s.color, '#2B2118', 0.3), rot);
    signQuad(P(0, hd + 0.1, base + 3.1), F.f, hf * 2 - 0.7, 0.85, uv);
    if (night) { const g = P(0, hd + 1.8, 0); glowAt(g.x, g.z, 3.4, LAWN + 0.02, '#FFD88A'); }
    shadowAt(F.cx, F.cz, hf + 0.4, hd + 0.4, LAWN + 0.012, Hh, false, rot);
  }

  function pizzeria() {
    const P0 = T.pizzeria;
    const b = T.blocks.find((q) => q.kind === 'pizzeria')!;
    const F = frame(P0, 'e');
    const { P, hf, hd, rot } = F;
    const base = LAWN, Hh = 4.6;
    solid.box(F.cx, base, F.cz, hf * 2, Hh, hd * 2, '#F3E3C3', rot);
    solid.box(F.cx, base, F.cz, hf * 2 + 0.12, 0.45, hd * 2 + 0.12, '#B5523B', rot);
    walls.push(aabb(P0, base + Hh + 3));
    // red gable roof, ridge across the front (north-south)
    const o = 0.5, rh = 2.6, yb = base + Hh - 0.15;
    for (const s of [1, -1]) {
      const slope = [P(-hf - o, s * (hd + o), yb), P(hf + o, s * (hd + o), yb), P(hf + o, 0, yb + 0.15 + rh), P(-hf - o, 0, yb + 0.15 + rh)];
      solid.poly(slope, s > 0 ? '#D94A35' : '#B23524', P(0, 0, yb));
      solid.poly(slope, '#6E2A1E', P(0, 0, yb + rh + 3));
    }
    for (const s of [1, -1]) solid.poly([P(s * hf, hd, yb + 0.15), P(s * hf, -hd, yb + 0.15), P(s * hf, 0, yb + 0.15 + rh)], '#F3E3C3', P(0, 0, yb));
    // a giant pizza on the roof, leaning towards the street
    const pz = P(0, 0.3, yb + 0.15 + rh + 1.7);
    const pizza = new THREE.Matrix4().compose(pz, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.35, rot, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    const disc = (r: number, t: number, y: number, c: string, x = 0, z = 0) => {
      const m = new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeScale(r * 2, t, r * 2));
      solid.geo(SHAPES.cyl12, new THREE.Matrix4().multiplyMatrices(pizza, m), c);
    };
    disc(2.6, 0.3, -0.15, '#D9A066');
    disc(2.2, 0.32, -0.14, '#C8321F');
    disc(1.95, 0.34, -0.13, '#FFE29A');
    for (const [x, z] of [[-0.9, -0.7], [0.8, -0.9], [0.9, 0.7], [-0.7, 0.9], [0, 0], [-1.3, 0.2], [1.3, -0.1]]) disc(0.3, 0.36, -0.12, '#B3302A', x, z);
    const post = P(0, -0.2, 0);
    solid.box(post.x, yb + rh - 0.4, post.z, 0.25, 2.2, 0.25, '#5B4636', rot);
    // front: door, windows, awning, the big sign
    const da = F.alongOf(P0.door.x, P0.door.y);
    const dp = P(da, hd, 0);
    solid.box(dp.x, base, dp.z, 1.8, 2.5, 0.1, '#2F8F46', rot);
    pane(P(da, hd + 0.06, base + 1.25), F.f, 1.4, 2.2, night ? '#FFD66B' : '#FFFFFF');
    for (const a of [da - 3.6, da + 3.6]) {
      solid.box(P(a, hd + 0.04, 0).x, base + 0.7, P(a, hd + 0.04, 0).z, 2.6, 1.7, 0.08, WHITE, rot);
      pane(P(a, hd + 0.085, base + 1.55), F.f, 2.3, 1.45, night ? '#FFE3A0' : '#FFFFFF');
    }
    const cols = ['#2F8F46', '#FFFFFF', '#E63B2E'];
    const n = 12, aw = (hf * 2 - 0.4) / n;
    for (let i = 0; i < n; i++) {
      const c = P(-hf + 0.2 + aw * (i + 0.5), hd + 0.7, 0);
      solid.add(SHAPES.box, c.x, base + 2.85, c.z, aw + 0.005, 0.06, 1.5, cols[i % 3], rot, 0.4);
    }
    const uv = atlas.sign('PIZZERIA POOL', 640, 110, '#E63B2E', '#FFFFFF', { border: '#FFE29A' });
    const sc = P(0, hd + 0.06, 0);
    solid.box(sc.x, base + 3.35, sc.z, hf * 2 - 0.6, 1.25, 0.1, '#8E2A1E', rot);
    signQuad(P(0, hd + 0.12, base + 3.4), F.f, hf * 2 - 0.9, 1.15, uv);
    if (night) { const g = P(0, hd + 2, 0); glowAt(g.x, g.z, 5.5, LAWN + 0.02, '#FFC870'); }
    // terrace: tables and parasols
    for (const a of [da - 4.5, da + 4.5]) {
      const t = P(a, hd + 1.7, 0);
      solid.add(SHAPES.cyl8, t.x, base, t.z, 0.9, 0.75, 0.9, WHITE);
      solid.add(SHAPES.cyl6, t.x, base, t.z, 0.08, 2.3, 0.08, '#5B4636');
      solid.add(SHAPES.cone6, t.x, base + 2.0, t.z, 2.4, 0.6, 2.4, a < da ? '#E63B2E' : '#2F8F46');
      for (const s of [-1, 1]) { const c = P(a + s * 0.85, hd + 1.7, 0); solid.box(c.x, base, c.z, 0.4, 0.45, 0.4, '#8B5A2B', rot); }
    }
    shadowAt(F.cx, F.cz, hf + 0.6, hd + 0.6, LAWN + 0.012, Hh + rh, false, rot);
    // the car park, with two cars
    const px = (b.x + 16 + 65) * S, pzc = (b.y + b.h / 2) * S;
    solid.box(px, LAWN, pzc, 13, 0.02, b.h * S - 3.6, '#6B6F76');
    for (let k = 0; k <= 5; k++) paint(b.x + 16, b.y + 30 + k * 42, 50, 2, '#F4F1E8', LAWN + 0.03);
    parkedCar(b.x + 42, b.y + 51, '#3B6FB6');
    parkedCar(b.x + 42, b.y + 177, '#E8B4C8');
  }

  function parkedCar(mx: number, my: number, color: string) {
    const x = mx * S, z = my * S, y = LAWN + 0.02;
    for (const [dx, dz] of [[1.25, 0.8], [1.25, -0.8], [-1.25, 0.8], [-1.25, -0.8]]) solid.add(SHAPES.cyl8, x + dx, y + 0.33, z + dz - 0.11 * Math.sign(dz), 0.66, 0.22, 0.66, '#1D2026', 0, 0, Math.PI / 2);
    solid.box(x, y + 0.25, z, 4, 0.7, 1.75, color);
    solid.box(x - 0.4, y + 0.95, z, 2.3, 0.65, 1.55, mix(color, '#FFFFFF', 0.1));
    glass.box(x - 0.4, y + 1.0, z, 2.32, 0.5, 1.57, '#2C3B4E');
    shadowAt(x, z, 2.3, 1.1, LAWN + 0.03, 1.2);
  }

  function school() {
    const S1 = T.school;
    const b = T.blocks.find((q) => q.kind === 'school')!;
    const base = LAWN, Hh = 6.6;
    const cx = (S1.x + S1.w / 2) * S, cz = (S1.y + S1.h / 2) * S, hw = S1.w * S / 2, hd = S1.h * S / 2;
    solid.box(cx, base, cz, hw * 2, Hh, hd * 2, '#F1D9A8');
    solid.box(cx, base, cz, hw * 2 + 0.12, 0.5, hd * 2 + 0.12, '#B86A45');
    walls.push(aabb(S1, base + Hh + 3));
    const o = 0.5, rh = 2.8, yb = base + Hh - 0.15;
    for (const s of [1, -1]) {
      const slope = [V(cx - hw - o, yb, cz + s * (hd + o)), V(cx + hw + o, yb, cz + s * (hd + o)), V(cx + hw + o, yb + 0.15 + rh, cz), V(cx - hw - o, yb + 0.15 + rh, cz)];
      solid.poly(slope, s > 0 ? '#C77B52' : '#A9603C', V(cx, yb, cz));
      solid.poly(slope, '#5E3420', V(cx, yb + rh + 3, cz));
    }
    for (const s of [1, -1]) solid.poly([V(cx + s * hw, yb + 0.15, cz - hd), V(cx + s * hw, yb + 0.15, cz + hd), V(cx + s * hw, yb + 0.15 + rh, cz)], '#F1D9A8', V(cx, yb, cz));
    let k = 3;
    for (const f of [{ x: 0, z: -1 }, { x: 0, z: 1 }]) for (const y of [base + 1.6, base + 4.6]) for (let i = 0; i < 6; i++) {
      const x = cx - hw + 1.6 + i * ((hw * 2 - 3.2) / 5);
      solid.box(x, y - 0.75, cz + f.z * (hd + 0.04), 1.5, 1.5, 0.08, WHITE);
      pane(V(x, y, cz + f.z * (hd + 0.085)), f, 1.2, 1.2, nightGlass(k++));
    }
    for (const f of [{ x: -1, z: 0 }]) for (const y of [base + 1.6, base + 4.6]) for (let i = 0; i < 3; i++) {
      const z = cz - hd + 2.5 + i * ((hd * 2 - 5) / 2);
      solid.box(cx + f.x * (hw + 0.04), y - 0.75, z, 0.08, 1.5, 1.5, WHITE);
      pane(V(cx + f.x * (hw + 0.085), y, z), f, 1.2, 1.2, nightGlass(k++));
    }
    const uv = atlas.sign('SCHOOL', 360, 96, '#1E5FD8', '#FFFFFF', { border: '#FFFFFF' });
    solid.box(cx, base + 2.6, cz - hd - 0.04, 5.6, 1.4, 0.1, '#163F8F');
    signQuad(V(cx, base + 2.65, cz - hd - 0.1), { x: 0, z: -1 }, 5.4, 1.3, uv);
    solid.box(cx, base, cz + hd + 0.05, 2, 2.4, 0.12, '#C8321F');
    shadowAt(cx, cz, hw + 0.6, hd + 0.6, LAWN + 0.012, Hh + rh);
    // playground: sand, a slide, swings; and the flagpole
    const py = S1.y + S1.h + 22, ph = b.y + b.h - (S1.y + S1.h) - 50;
    solid.box((b.x + b.w / 2) * S, LAWN, (py + ph / 2) * S, (b.w - 52) * S, 0.03, ph * S, '#E8CF8F');
    const sx = (b.x + 66) * S, sz = (py + 40) * S;
    solid.box(sx, LAWN, sz - 1.2, 0.9, 1.8, 0.9, '#3B6FB6');
    solid.add(SHAPES.box, sx, LAWN + 0.9, sz + 0.2, 0.7, 0.08, 3.2, '#E63B2E', 0, -0.55);
    const wx = (b.x + 150) * S, wz = (py + 36) * S;
    for (const s of [-1, 1]) solid.add(SHAPES.box, wx + s * 1.5, LAWN, wz, 0.12, 2.4, 0.12, '#3B6FB6');
    solid.box(wx, LAWN + 2.3, wz, 3.2, 0.12, 0.12, '#3B6FB6');
    for (const s of [-0.6, 0.6]) { solid.box(wx + s, LAWN + 0.5, wz, 0.5, 0.06, 0.3, '#FFC94A'); solid.box(wx + s, LAWN + 0.55, wz, 0.03, 1.75, 0.03, '#5D6168'); }
    solid.add(SHAPES.cyl6, (S1.x + S1.w + 50) * S, LAWN, (S1.y + 20) * S, 0.12, 7.6, 0.12, '#D0D4DA');
  }

  function fieldBlock(b: (typeof T.blocks)[number]) {
    const ix = b.x + 9, iy = b.y + 9, iw = b.w - 18, ih = b.h - 18, y = LAWN + 0.012;
    const line = (x: number, z: number, w: number, d: number) => paint(x, z, w, d, '#FFFFFF', y);
    const x0 = ix + 26, y0 = iy + 24, x1 = ix + iw - 26, y1 = iy + ih - 24;
    line(x0, y0, x1 - x0, 3); line(x0, y1 - 3, x1 - x0, 3); line(x0, y0, 3, y1 - y0); line(x1 - 3, y0, 3, y1 - y0);
    line(b.x + b.w / 2 - 1.5, y0, 3, y1 - y0);
    line(x0, b.y + b.h / 2 - 40, 34, 3); line(x0, b.y + b.h / 2 + 37, 34, 3); line(x0 + 31, b.y + b.h / 2 - 40, 3, 80);
    line(x1 - 34, b.y + b.h / 2 - 40, 34, 3); line(x1 - 34, b.y + b.h / 2 + 37, 34, 3); line(x1 - 34, b.y + b.h / 2 - 40, 3, 80);
    // centre circle (a ring of little dashes)
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      marks.add(SHAPES.flat, (b.x + b.w / 2 + Math.cos(a) * 30) * S, y, (b.y + b.h / 2 + Math.sin(a) * 30) * S, 0.3, 1, 0.8, '#FFFFFF', -a);
    }
    // goals
    for (const gx of [x0, x1]) {
      const x = gx * S, z = (b.y + b.h / 2) * S;
      for (const s of [-1, 1]) solid.add(SHAPES.cyl6, x, LAWN, z + s * 2.4, 0.1, 1.8, 0.1, WHITE);
      solid.box(x, LAWN + 1.75, z, 0.1, 0.1, 4.9, WHITE);
    }
  }

  function park() {
    const p = T.park;
    const x = (p.x + p.w / 2) * S, z = (p.y + p.h / 2) * S;
    solid.box(x, 0, z, p.w * S, 0.02, p.h * S, rain ? '#79AE52' : '#86C25A');
    for (let k = 0; k < 8; k += 2) solid.box(x, 0, (p.y + (k + 0.5) * (p.h / 8)) * S, p.w * S - 0.4, 0.024, (p.h / 8) * S, rain ? '#83B85C' : '#93CB66');
    // a winding path (the same curve as the 2D map)
    const pond = T.pond;
    const P0 = { x: p.x + 30, y: p.y + 40 }, C1 = { x: p.x + p.w * 0.9, y: p.y + p.h * 0.2 }, C2 = { x: p.x + p.w * 0.1, y: p.y + p.h * 0.38 }, P3 = { x: p.x + p.w * 0.25, y: pond.y - pond.ry - 30 };
    const bez = (t: number) => {
      const m = 1 - t;
      return { x: m * m * m * P0.x + 3 * m * m * t * C1.x + 3 * m * t * t * C2.x + t * t * t * P3.x, y: m * m * m * P0.y + 3 * m * m * t * C1.y + 3 * m * t * t * C2.y + t * t * t * P3.y };
    };
    let prev = bez(0);
    for (let i = 1; i <= 28; i++) {
      const q = bez(i / 28);
      const dx = q.x - prev.x, dy = q.y - prev.y, len = Math.hypot(dx, dy);
      marks.add(SHAPES.flat, ((q.x + prev.x) / 2) * S, 0.03, ((q.y + prev.y) / 2) * S, 1.3, 1, len * S + 0.35, '#E7D8B5', Math.atan2(dx, dy));
      prev = q;
    }
    // the pond: a bank, water, lily pads
    solid.add(SHAPES.disc, pond.x * S, 0.026, pond.y * S, (pond.rx + 10) * S * 2, 1, (pond.ry + 10) * S * 2, '#6FAE4C');
    solid.add(SHAPES.disc, pond.x * S, 0.03, pond.y * S, (pond.rx + 3) * S * 2, 1, (pond.ry + 3) * S * 2, '#C9B58A');
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.5, 28).rotateX(-Math.PI / 2),
      new THREE.MeshPhongMaterial({ color: night ? '#2D5B7A' : '#4FA3D1', specular: '#DDEEFF', shininess: 90 }));
    water.scale.set(pond.rx * S * 2, 1, pond.ry * S * 2);
    water.position.set(pond.x * S, 0.04, pond.y * S);
    group.add(water);
    for (let k = 0; k < 6; k++) {
      const a = R() * Math.PI * 2, r = 0.55 + R() * 0.3;
      solid.add(SHAPES.disc, pond.x * S + Math.cos(a) * pond.rx * S * r, 0.05, pond.y * S + Math.sin(a) * pond.ry * S * r, 0.9, 1, 0.9, '#5E9E45');
    }
    // benches
    for (const [bx, by, r] of [[p.x + 28, p.y + p.h - 55, Math.PI / 2], [p.x + p.w - 28, p.y + 105, -Math.PI / 2]] as const) {
      const cx = bx * S, cz = by * S;
      solid.box(cx, 0.4, cz, 2.0, 0.1, 0.5, '#8B5A2B', r);
      solid.box(cx - Math.sin(r) * 0.25, 0.5, cz - Math.cos(r) * 0.25, 2.0, 0.5, 0.08, '#8B5A2B', r);
      for (const s of [-0.8, 0.8]) solid.box(cx + Math.cos(r) * s, 0, cz - Math.sin(r) * s, 0.1, 0.42, 0.45, '#4B4F57', r);
    }
    // flower beds by the corners
    for (const [fx, fy] of [[p.x + 20, p.y + 20], [p.x + p.w - 20, p.y + 20], [p.x + 20, p.y + p.h - 20], [p.x + p.w - 20, p.y + p.h - 20]]) {
      for (let k = 0; k < 4; k++) bush(fx * S + (R() - 0.5) * 1.6, fy * S + (R() - 0.5) * 1.6, 0.35, 0.02, FLOWERS[k % FLOWERS.length]);
    }
  }
}

function aabb(r: Rect, h: number): Wall {
  return { x0: r.x * S - 0.2, z0: r.y * S - 0.2, x1: (r.x + r.w) * S + 0.2, z1: (r.y + r.h) * S + 0.2, h };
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
