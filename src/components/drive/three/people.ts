// Little round toy people (big heads, bean bodies): the customer waiting (and waving) at their door, and people
// strolling along the pavements who jump when you honk.

import * as THREE from 'three';
import { TOWN, bayLocal, type House, type Pt } from '../../../game/drive';
import { bayPt, trimmed, offset } from '../paint2d';
import { LAWN, PAVE } from './town';
import { Merge, S, SHAPES, blob, hashStr, rng, textSprite, toon } from './kit';

export const HEAD = new THREE.SphereGeometry(1, 10, 8), BIT = new THREE.SphereGeometry(1, 6, 4);
const SKIN = ['#F1C9A5', '#E3B48F', '#C68B62', '#8D5A3B', '#F5D7BE'];
const SHIRTS = ['#C8553F', '#3F6FA8', '#3A8F7A', '#D9A33A', '#6E5E8E', '#C77A8E', '#6E9E4E', '#D9803F', '#4F8FB0', '#F2F0EA'];
const HAIR = ['#3B2A20', '#7A4B2A', '#F2C45A', '#C2552E', '#4A3A5A'];
const PANTS = ['#2F3A55', '#4A4A55', '#36577A', '#4F5A6B', '#5A4A3A', '#3E5F55'];

export interface PersonLook { skin: string; shirt: string; hair: string; pants: string }
export function lookFrom(seed: number): PersonLook {
  const r = rng(seed + 7);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length) % xs.length];
  return { skin: pick(SKIN), shirt: pick(SHIRTS), hair: pick(HAIR), pants: pick(PANTS) };
}

/** A person ~1.6 m tall facing +Z, all round shapes; arms are separate (they wave) unless `withArms`. */
export function personGeometry(l: PersonLook, withArms: boolean) {
  const m = new Merge();
  for (const x of [-0.11, 0.11]) {
    m.add(SHAPES.cyl6, x, 0.08, 0, 0.16, 0.5, 0.16, l.pants);
    m.add(BIT, x, 0.08, 0.04, 0.1, 0.08, 0.13, '#3B3550');
  }
  m.add(blob(2, 2.2, 12, 8), 0, 0.85, 0, 0.27, 0.36, 0.22, l.shirt);
  m.add(HEAD, 0, 1.43, 0, 0.25, 0.24, 0.24, l.skin);
  m.add(HEAD, 0, 1.52, -0.03, 0.26, 0.19, 0.25, l.hair);
  for (const x of [-0.08, 0.08]) m.add(BIT, x, 1.44, 0.22, 0.035, 0.045, 0.02, '#3B3550');
  m.add(BIT, 0, 1.36, 0.225, 0.05, 0.025, 0.02, '#E0607A');
  if (withArms) for (const x of [-0.3, 0.3]) m.add(blob(2, 2, 8, 6), x, 0.86, 0, 0.07, 0.24, 0.08, l.shirt);
  return m.build();
}
export function armGeometry(l: PersonLook) {
  const m = new Merge();
  m.add(blob(2, 2, 8, 6), 0, -0.25, 0, 0.07, 0.25, 0.08, l.shirt);
  m.add(BIT, 0, -0.52, 0, 0.075, 0.075, 0.075, l.skin);
  return m.build();
}

export interface Customer {
  group: THREE.Group;
  update(dt: number, t: number, o: { carX: number; carZ: number; arrived: boolean; reduced: boolean }): void;
  dispose(): void;
}

/** The customer, on their path in front of the door, turning to watch you come and waving when you're close. */
export function buildCustomer(house: House, name: string): Customer {
  const look = lookFrom(hashStr(name));
  const g = new THREE.Group();
  const mat = toon();
  const body = new THREE.Mesh(personGeometry(look, false), mat);
  g.add(body);
  const armGeo = armGeometry(look);
  const arms = [-0.3, 0.3].map((x) => {
    const a = new THREE.Group();
    a.position.set(x, 1.1, 0);
    a.add(new THREE.Mesh(armGeo, mat));
    g.add(a);
    return a;
  });
  const tag = textSprite(name, { bg: '#FFFDF6', height: 0.42, depthTest: true });
  tag.position.set(0, 2.1, 0);
  g.add(tag);
  const f = { x: Math.cos(house.facing), z: Math.sin(house.facing) };
  const home = new THREE.Vector3(house.door.x * S + f.x * 1.25, LAWN, house.door.y * S + f.z * 1.25);
  g.position.copy(home);
  g.rotation.y = Math.atan2(f.x, f.z);
  let yaw = g.rotation.y, jump = 0, jumpV = 0;

  return {
    group: g,
    update(dt, t, o) {
      const dx = o.carX - home.x, dz = o.carZ - home.z, d = Math.hypot(dx, dz);
      // turn to watch the car once it's near
      const want = d < 45 ? Math.atan2(dx, dz) : Math.atan2(f.x, f.z);
      let diff = want - yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      yaw += diff * Math.min(1, dt * 4);
      g.rotation.y = yaw;
      tag.visible = d < 70;
      const waving = d < 35 || o.arrived;
      if (o.reduced) {
        arms[1].rotation.z = waving ? 2.6 : 0;
        arms[0].rotation.z = o.arrived ? -2.6 : 0;
      } else if (o.arrived) {
        // both arms up, hopping for joy
        arms[0].rotation.z = -2.5 - Math.sin(t * 10) * 0.35;
        arms[1].rotation.z = 2.5 + Math.sin(t * 10) * 0.35;
        if (jump <= 0 && jumpV <= 0) jumpV = 3.2;
      } else {
        arms[0].rotation.z = 0;
        arms[1].rotation.z = waving ? 2.5 + Math.sin(t * 9) * 0.45 : 0.05 * Math.sin(t * 2);
      }
      jumpV -= 12 * dt;
      jump = Math.max(0, jump + jumpV * dt);
      if (jump === 0 && jumpV < 0) jumpV = 0;
      g.position.y = home.y + jump;
    },
    dispose() { body.geometry.dispose(); armGeo.dispose(); mat.dispose(); (tag.material as THREE.SpriteMaterial).map?.dispose(); tag.material.dispose(); },
  };
}

interface Walker { mesh: THREE.Mesh; path: THREE.Vector3[]; cum: number[]; len: number; s: number; speed: number; dir: number; jump: number; jumpV: number; startle: number; bang: THREE.Sprite }

export interface Walkers {
  group: THREE.Group;
  update(dt: number, t: number, reduced: boolean): void;
  /** A honk at (x, z): people close by jump. */
  honk(x: number, z: number): void;
  dispose(): void;
}

/** A pavement path that steps round the shops' parking bays (behind them, in front of the doors). */
function roundBays(line: Pt[]): Pt[] {
  if (line.length < 2) return line;
  const pts: Pt[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
    for (let k = 1; k <= n; k++) pts.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n });
  }
  return pts.map((p) => {
    for (const s of TOWN.shops) {
      const b = s.bay, q = bayLocal(p, b), want = b.hw + 7;
      if (q.across >= want || q.across < -b.hw - 30) continue;
      const k = Math.max(0, Math.min(1, (b.hl + 18 - Math.abs(q.along)) / 18));
      if (k > 0) return bayPt(b, q.along, q.across + (want - q.across) * k);
    }
    return p;
  });
}

/** People walking up and down the pavements: most on the shopping streets, a few on the others. */
export function buildWalkers(count: number): Walkers {
  const g = new THREE.Group();
  const mat = toon();
  const r = rng(TOWN.seed + 99);
  const shopStreets = new Set(TOWN.shops.map((s) => s.edge));
  const edges = TOWN.edges.filter((e) => (e.kind === 'street' || e.kind === 'ring') && e.len > 260);
  edges.sort((a, b) => Number(shopStreets.has(b.id)) - Number(shopStreets.has(a.id)) || b.len - a.len);
  const walkers: Walker[] = [];
  const geos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const e = edges[i % Math.min(edges.length, Math.max(4, Math.ceil(count * 0.6)))];
    const side = (i >> 1) % 2 ? 1 : -1;
    const line = roundBays(trimmed(offset(e.pts, side * (e.hw + TOWN.walk * 0.5)), 70));
    if (line.length < 2) continue;
    const path = line.map((p) => new THREE.Vector3(p.x * S, PAVE, p.y * S));
    const cum = [0];
    for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + path[k].distanceTo(path[k - 1]));
    const len = cum[cum.length - 1];
    const geo = personGeometry(lookFrom(i * 31 + 5), true);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(0.9 + r() * 0.2);
    g.add(mesh);
    const bang = textSprite('!', { fg: '#E63B2E', height: 0.6 });
    bang.visible = false;
    bang.position.y = 2.2;
    mesh.add(bang);
    walkers.push({ mesh, path, cum, len, s: r() * len, speed: 1.1 + r() * 0.5, dir: r() < 0.5 ? 1 : -1, jump: 0, jumpV: 0, startle: 0, bang });
  }
  /** Where a walker is: up and down the path (it turns round at each end). */
  const at = (w: Walker, s: number) => {
    const L = w.len, m = ((s % (2 * L)) + 2 * L) % (2 * L), back = m > L, d = back ? 2 * L - m : m;
    let k = 1;
    while (k < w.cum.length - 1 && w.cum[k] < d) k++;
    const a = w.path[k - 1], b = w.path[k], l = w.cum[k] - w.cum[k - 1] || 1, t = (d - w.cum[k - 1]) / l;
    const sgn = back ? -1 : 1;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, hx: ((b.x - a.x) / l) * sgn, hz: ((b.z - a.z) / l) * sgn };
  };
  return {
    group: g,
    update(dt, t, reduced) {
      for (const w of walkers) {
        w.startle = Math.max(0, w.startle - dt);
        w.s += w.speed * w.dir * dt * (w.startle > 0 ? 0 : 1);
        const p = at(w, w.s);
        w.jumpV -= 12 * dt;
        w.jump = Math.max(0, w.jump + w.jumpV * dt);
        if (w.jump === 0 && w.jumpV < 0) w.jumpV = w.startle > 0.4 && !reduced ? 3 : 0;
        const bob = reduced || w.startle > 0 ? 0 : Math.abs(Math.sin(t * 7 + w.s)) * 0.05;
        w.mesh.position.set(p.x, PAVE + w.jump + bob, p.z);
        w.mesh.rotation.y = Math.atan2(p.hx * w.dir, p.hz * w.dir);
        w.bang.visible = w.startle > 0;
      }
    },
    honk(x, z) {
      for (const w of walkers) {
        if (Math.hypot(w.mesh.position.x - x, w.mesh.position.z - z) > 24) continue;
        w.startle = 1.3;
        w.jumpV = Math.max(w.jumpV, 3.2);
      }
    },
    dispose() {
      for (const geo of geos) geo.dispose();
      mat.dispose();
      for (const w of walkers) { (w.bang.material as THREE.SpriteMaterial).map?.dispose(); w.bang.material.dispose(); }
    },
  };
}
