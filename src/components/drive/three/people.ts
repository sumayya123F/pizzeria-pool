// Little low-poly people: the customer waiting (and waving) at their door, and people strolling on the pavements
// who jump when you honk.

import * as THREE from 'three';
import { TOWN, type House } from '../../../game/drive';
import { LAWN, PAVE } from './town';
import { Merge, S, SHAPES, hashStr, rng, textSprite, vertexLambert } from './kit';

const SKIN = ['#F1C9A5', '#E3B48F', '#C68B62', '#8D5A3B', '#F5D7BE'];
const SHIRTS = ['#9A3B33', '#2F4A6E', '#3E5E44', '#C9A86A', '#5A4A6E', '#D8D4CC', '#2E6A66', '#A8684A', '#3A3C40', '#7E8C9A'];
const HAIR = ['#2B2118', '#6B3F22', '#E8C06A', '#A33A1F', '#3A3A3A'];
const PANTS = ['#2C3B4E', '#4A3B30', '#3E5D78', '#5C6672', '#2A2B2E', '#8A7A62'];

interface PersonLook { skin: string; shirt: string; hair: string; pants: string }
function lookFrom(seed: number): PersonLook {
  const r = rng(seed + 7);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length) % xs.length];
  return { skin: pick(SKIN), shirt: pick(SHIRTS), hair: pick(HAIR), pants: pick(PANTS) };
}

/** A person ~1.6 m tall facing +Z; arms are separate (they wave) unless `merged`. */
function personGeometry(l: PersonLook, withArms: boolean) {
  const m = new Merge();
  for (const x of [-0.1, 0.1]) m.box(x, 0, 0, 0.14, 0.78, 0.18, l.pants);
  m.box(0, 0.74, 0, 0.42, 0.56, 0.26, l.shirt);
  m.add(SHAPES.ico, 0, 1.44, 0, 0.17, 0.19, 0.17, l.skin);
  m.add(SHAPES.ico, 0, 1.53, -0.02, 0.18, 0.12, 0.18, l.hair);
  if (withArms) for (const x of [-0.27, 0.27]) m.box(x, 0.76, 0, 0.11, 0.54, 0.13, l.shirt);
  return m.build();
}
function armGeometry(l: PersonLook) {
  const m = new Merge();
  m.box(0, -0.5, 0, 0.11, 0.5, 0.13, l.shirt);
  m.add(SHAPES.ico, 0, -0.55, 0, 0.07, 0.07, 0.07, l.skin);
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
  const mat = vertexLambert();
  const body = new THREE.Mesh(personGeometry(look, false), mat);
  g.add(body);
  const armGeo = armGeometry(look);
  const arms = [-0.27, 0.27].map((x) => {
    const a = new THREE.Group();
    a.position.set(x, 1.28, 0);
    a.add(new THREE.Mesh(armGeo, mat));
    g.add(a);
    return a;
  });
  const tag = textSprite(name, { bg: '#FFFDF6', height: 0.42, depthTest: true });
  tag.position.set(0, 2.15, 0);
  g.add(tag);
  const f = house.facing === 'n' ? { x: 0, z: -1 } : house.facing === 's' ? { x: 0, z: 1 } : house.facing === 'w' ? { x: -1, z: 0 } : { x: 1, z: 0 };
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

interface Walker { mesh: THREE.Mesh; path: THREE.Vector3[]; len: number; s: number; speed: number; dir: number; jump: number; jumpV: number; startle: number; bang: THREE.Sprite }

export interface Walkers {
  group: THREE.Group;
  update(dt: number, t: number, reduced: boolean): void;
  /** A honk at (x, z): people close by jump. */
  honk(x: number, z: number): void;
  dispose(): void;
}

/** People walking round the pavements of the shop blocks and a few house blocks. */
export function buildWalkers(count: number): Walkers {
  const g = new THREE.Group();
  const mat = vertexLambert();
  const r = rng(TOWN.seed + 99);
  const blocks = TOWN.blocks.filter((b) => b.kind === 'shops' || b.kind === 'houses' || b.kind === 'pizzeria' || b.kind === 'school');
  blocks.sort((a, b) => (a.kind === 'shops' ? -1 : 0) - (b.kind === 'shops' ? -1 : 0));
  const walkers: Walker[] = [];
  const geos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const b = blocks[i % blocks.length];
    const inset = 0.55;
    const x0 = b.x * S + inset, z0 = b.y * S + inset, x1 = (b.x + b.w) * S - inset, z1 = (b.y + b.h) * S - inset;
    const path = [new THREE.Vector3(x0, PAVE, z0), new THREE.Vector3(x1, PAVE, z0), new THREE.Vector3(x1, PAVE, z1), new THREE.Vector3(x0, PAVE, z1)];
    const len = 2 * (x1 - x0 + z1 - z0);
    const geo = personGeometry(lookFrom(i * 31 + 5), true);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.scale.setScalar(0.92 + r() * 0.16);
    g.add(mesh);
    const bang = textSprite('!', { fg: '#E63B2E', height: 0.6 });
    bang.visible = false;
    bang.position.y = 2.2;
    mesh.add(bang);
    walkers.push({ mesh, path, len, s: r() * len, speed: 1.1 + r() * 0.5, dir: r() < 0.5 ? 1 : -1, jump: 0, jumpV: 0, startle: 0, bang });
  }
  const at = (w: Walker, s: number) => {
    let d = ((s % w.len) + w.len) % w.len;
    for (let k = 0; k < 4; k++) {
      const a = w.path[k], b = w.path[(k + 1) % 4];
      const l = a.distanceTo(b);
      if (d <= l) return { x: a.x + ((b.x - a.x) * d) / l, z: a.z + ((b.z - a.z) * d) / l, hx: (b.x - a.x) / l, hz: (b.z - a.z) / l };
      d -= l;
    }
    return { x: w.path[0].x, z: w.path[0].z, hx: 1, hz: 0 };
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
