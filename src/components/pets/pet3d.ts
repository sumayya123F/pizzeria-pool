// Your pets in 3D (game/pets.ts): a puppy, a kitten or a bunny as a little toy animal that trots along behind
// you, in your house and out in town (the puppy on a lead there), and feeding one: you crouch and put a bowl
// down, it comes over and eats, and a heart pops up. Metres, like the house and the beach.

import * as THREE from 'three';
import { Merge, SHAPES, mix, rng, textSprite } from '../drive/three/kit';

import { walkers } from '../../game/pets';
export { walkers };

import { FEED_SECONDS } from './feed';
export { FEED_SECONDS };

/** A pet as a little toy animal, facing +Z, feet at 0. */
export function petGeometry(kind: string, seed: number) {
  const m = new Merge();
  const r = rng(seed);
  if (kind === 'kitten') {
    const c = ['#F08A24', '#3B3550', '#D8D2C8', '#9A8A7A'][Math.floor(r() * 4)];
    m.add(SHAPES.ballLo, 0, 0.2, 0, 0.13, 0.11, 0.22, c);
    m.add(SHAPES.ballLo, 0, 0.33, 0.2, 0.11, 0.1, 0.1, c);
    for (const sd of [-1, 1]) m.add(new THREE.ConeGeometry(0.04, 0.08, 4), sd * 0.06, 0.45, 0.2, 1, 1, 1, c);
    for (const sd of [-1, 1]) m.add(SHAPES.ballLo, sd * 0.04, 0.35, 0.29, 0.015, 0.02, 0.01, '#2B2118');
    m.add(SHAPES.cyl6, 0, 0.22, -0.2, 0.03, 0.3, 0.03, c, 0, -0.6, 0);
    for (const [x, z] of [[-0.07, 0.12], [0.07, 0.12], [-0.07, -0.12], [0.07, -0.12]]) m.add(SHAPES.cyl6, x, 0, z, 0.05, 0.14, 0.05, c);
  } else if (kind === 'bunny') {
    const c = ['#FFFFFF', '#D8D2C8', '#9A7A5A'][Math.floor(r() * 3)];
    m.add(SHAPES.ballLo, 0, 0.14, 0, 0.14, 0.13, 0.17, c);
    m.add(SHAPES.ballLo, 0, 0.27, 0.13, 0.1, 0.09, 0.09, c);
    for (const sd of [-1, 1]) m.add(SHAPES.ballLo, sd * 0.04, 0.42, 0.1, 0.025, 0.12, 0.035, c, 0, -0.2, sd * 0.15);
    for (const sd of [-1, 1]) m.add(SHAPES.ballLo, sd * 0.04, 0.29, 0.21, 0.014, 0.018, 0.01, '#2B2118');
    m.add(SHAPES.ballLo, 0, 0.18, -0.17, 0.05, 0.05, 0.05, '#FFFFFF');
  } else {
    const c = ['#C98236', '#3B3550', '#F2E3C6', '#8B5A2B'][Math.floor(r() * 4)];
    m.add(SHAPES.ballLo, 0, 0.26, 0, 0.15, 0.13, 0.26, c);
    m.add(SHAPES.ballLo, 0, 0.42, 0.24, 0.13, 0.12, 0.13, c);
    m.add(SHAPES.ballLo, 0, 0.38, 0.36, 0.06, 0.05, 0.06, mix(c, '#FFFFFF', 0.4));
    m.add(SHAPES.ballLo, 0, 0.4, 0.42, 0.025, 0.02, 0.02, '#2B2118');
    for (const sd of [-1, 1]) m.add(SHAPES.ballLo, sd * 0.11, 0.42, 0.22, 0.03, 0.09, 0.05, mix(c, '#2B2118', 0.35), 0, 0, sd * 0.3);
    for (const sd of [-1, 1]) m.add(SHAPES.ballLo, sd * 0.05, 0.46, 0.35, 0.016, 0.02, 0.01, '#2B2118');
    m.add(SHAPES.cyl6, 0, 0.3, -0.24, 0.035, 0.22, 0.035, c, 0, -0.9, 0);
    for (const [x, z] of [[-0.08, 0.14], [0.08, 0.14], [-0.08, -0.14], [0.08, -0.14]]) m.add(SHAPES.cyl6, x, 0, z, 0.06, 0.18, 0.06, c);
    m.box(0, 0.33, 0.33, 0.2, 0.04, 0.05, '#E2412F');
  }
  return m.build();
}

/** A heart, for a happy pet. */
function heartGeometry() {
  const m = new Merge();
  for (const sd of [-1, 1]) m.add(SHAPES.ballLo, sd * 0.06, 0.07, 0, 0.08, 0.08, 0.05, '#FF5A7A');
  m.add(new THREE.ConeGeometry(0.11, 0.16, 4), 0, -0.04, 0, 1, 1, 0.45, '#FF5A7A', 0, Math.PI, 0);
  return m.build();
}

export interface PetMe { x: number; z: number; yaw: number }
export interface PetPack {
  /** Add this to the scene. */
  group: THREE.Group;
  count: number;
  /**
   * Each frame: follow you (`y`, the floor under you). `collide` keeps them out of walls; `snap` puts them
   * straight behind you (going through a door); `hidden` hides them (outside, or in the car).
   * `hand`: where your hand is, for the puppy's lead (out in town).
   */
  step(dt: number, me: PetMe, y: number, o: { reduced: boolean; speed: number; hidden?: boolean; snap?: boolean; collide?: (p: { x: number; z: number }) => { x: number; z: number }; hand?: THREE.Vector3 }): void;
  /** Feed pet i: a bowl goes down in front of you and it comes and eats. Returns false if that pet isn't here. */
  feed(i: number, me: PetMe): boolean;
  /** Seconds of feeding left (0: no one is eating). */
  readonly feeding: number;
  dispose(): void;
}

type One = { g: THREE.Group; body: THREE.Mesh; kind: string; x: number; z: number; yaw: number; hop: number; set: boolean };

export function createPetPack(list: readonly { kind: string; name: string }[], mat: THREE.Material, o: { tagHeight?: number; lead?: boolean; /** walk beside you, not behind (out in town, where the camera is behind you) */ beside?: boolean } = {}): PetPack {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const texs: THREE.Texture[] = [];
  const shadowGeo = new THREE.CircleGeometry(0.22, 16).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.18, depthWrite: false });
  geos.push(shadowGeo); mats.push(shadowMat);
  const pets: One[] = walkers(list).map((p, i) => {
    const geo = petGeometry(p.kind, i * 31 + p.name.length * 7);
    geos.push(geo);
    const g = new THREE.Group();
    const body = new THREE.Mesh(geo, mat);
    g.add(body);
    const sh = new THREE.Mesh(shadowGeo, shadowMat); sh.position.y = 0.01; g.add(sh);
    const tag = textSprite(p.name, { bg: 'rgba(43,33,24,.7)', fg: '#FFFFFF', stroke: 'rgba(0,0,0,0)', height: o.tagHeight ?? 0.16, px: 36, depthTest: true });
    tag.position.y = p.kind === 'bunny' ? 0.7 : 0.75;
    g.add(tag);
    texs.push((tag.material as THREE.SpriteMaterial).map!); mats.push(tag.material);
    group.add(g);
    return { g, body, kind: p.kind, x: 0, z: 0, yaw: 0, hop: 0, set: false };
  });

  // the puppy's lead (out in town)
  const leadGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const leadMat = new THREE.LineBasicMaterial({ color: '#C42F20' });
  geos.push(leadGeo); mats.push(leadMat);
  const lead = new THREE.Line(leadGeo, leadMat);
  lead.frustumCulled = false;
  lead.visible = false;
  group.add(lead);

  // the bowl, its food, and the heart
  const bm = new Merge();
  bm.add(SHAPES.cyl12, 0, 0, 0, 0.38, 0.09, 0.38, '#3FA7D6');
  bm.add(SHAPES.cyl12, 0, 0.005, 0, 0.31, 0.08, 0.31, '#2B6F95');
  const bowlGeo = bm.build();
  const fm = new Merge();
  for (let k = 0; k < 9; k++) fm.add(SHAPES.ballLo, Math.cos(k * 0.9) * 0.05 * (k % 3), 0.08, Math.sin(k * 0.9) * 0.05 * (k % 3), 0.045, 0.035, 0.045, k % 2 ? '#A0632E' : '#C98236');
  const foodGeo = fm.build();
  const heartGeo = heartGeometry();
  geos.push(bowlGeo, foodGeo, heartGeo);
  const bowl = new THREE.Group();
  bowl.add(new THREE.Mesh(bowlGeo, mat));
  const food = new THREE.Mesh(foodGeo, mat);
  bowl.add(food);
  bowl.visible = false;
  group.add(bowl);
  const heart = new THREE.Mesh(heartGeo, mat);
  heart.visible = false;
  group.add(heart);

  let feedT = 0, eater = -1;
  const bowlAt = { x: 0, z: 0 }, eatAt = { x: 0, z: 0 };
  const turn = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * Math.min(1, k);

  return {
    group,
    count: pets.length,
    get feeding() { return feedT; },
    feed(i, me) {
      if (!pets[i]) return false;
      eater = i;
      feedT = FEED_SECONDS;
      const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw);
      bowlAt.x = me.x + fx * 0.55; bowlAt.z = me.z + fz * 0.55;
      // the pet eats from the side of the bowl, side on to you, so you can see both
      eatAt.x = bowlAt.x + fz * 0.36; eatAt.z = bowlAt.z - fx * 0.36;
      food.scale.setScalar(1);
      return true;
    },
    step(dt, me, y, so) {
      group.visible = !so.hidden;
      if (feedT > 0) feedT = Math.max(0, feedT - dt);
      const ate = FEED_SECONDS - feedT;
      // the bowl goes down a moment after you crouch, the food goes, and the heart floats up at the end
      bowl.visible = feedT > 0 && ate > 0.5;
      bowl.position.set(bowlAt.x, y, bowlAt.z);
      food.scale.setScalar(Math.max(0.05, 1 - Math.max(0, ate - 1.4) / 2.2));
      heart.visible = feedT > 0 && ate > FEED_SECONDS - 1.1;
      if (eater >= 0 && pets[eater]) {
        const p = pets[eater], k = Math.max(0, ate - (FEED_SECONDS - 1.1)) / 1.1;
        heart.position.set(p.x, y + 0.75 + k * 0.5, p.z);
        heart.rotation.y = ate * 3;
        heart.scale.setScalar(0.6 + Math.min(1, k * 3) * 0.6);
      }
      let leadOn = false;
      pets.forEach((pt, i) => {
        const eating = feedT > 0 && i === eater;
        const back = o.beside ? 0.15 + i * 0.55 : 0.75 + i * 0.5, side = (i % 2 ? -1 : 1) * (o.beside ? 0.7 : 0.35);
        const tx = eating ? eatAt.x : me.x - Math.sin(me.yaw) * back + Math.cos(me.yaw) * side;
        const tz = eating ? eatAt.z : me.z - Math.cos(me.yaw) * back - Math.sin(me.yaw) * side;
        if (!pt.set || so.snap || so.hidden) { pt.x = tx; pt.z = tz; pt.set = !so.hidden; }
        const dx = tx - pt.x, dz = tz - pt.z, d = Math.hypot(dx, dz);
        const moving = d > (eating ? 0.05 : 0.25);
        if (moving) {
          const sp = Math.min(Math.max(so.speed * 1.15, 1.2), d * 3) * dt;
          const want = { x: pt.x + (dx / d) * sp, z: pt.z + (dz / d) * sp };
          const np = so.collide && !eating ? so.collide(want) : want;
          pt.x = np.x; pt.z = np.z;
          pt.yaw = turn(pt.yaw, Math.atan2(dx, dz), dt * 8);
          pt.hop += dt * (pt.kind === 'bunny' ? 9 : 14);
        } else {
          // sitting by you looking up at you, or eating out of the bowl
          const look = eating ? Math.atan2(bowlAt.x - pt.x, bowlAt.z - pt.z) : Math.atan2(me.x - pt.x, me.z - pt.z);
          pt.yaw = turn(pt.yaw, look, dt * (eating ? 10 : 4));
        }
        const bob = so.reduced || !moving ? 0 : Math.abs(Math.sin(pt.hop)) * (pt.kind === 'bunny' ? 0.12 : 0.04);
        pt.g.position.set(pt.x, y + bob, pt.z);
        pt.g.rotation.y = pt.yaw;
        // eating: head down into the bowl, nodding
        const munch = eating && !moving && ate > 1.2 ? 0.35 + (so.reduced ? 0 : Math.sin(ate * 14) * 0.08) : 0;
        pt.body.rotation.x += (munch - pt.body.rotation.x) * Math.min(1, dt * 10);
        if (o.lead && pt.kind === 'puppy' && so.hand && !leadOn) {
          leadOn = true;
          const a = leadGeo.attributes.position as THREE.BufferAttribute;
          a.setXYZ(0, so.hand.x, so.hand.y, so.hand.z);
          a.setXYZ(1, pt.x + Math.sin(pt.yaw) * 0.3, y + 0.36, pt.z + Math.cos(pt.yaw) * 0.3);
          a.needsUpdate = true;
        }
      });
      lead.visible = leadOn && !so.hidden;
    },
    dispose() {
      group.removeFromParent();
      geos.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose()); texs.forEach((t) => t.dispose());
    },
  };
}
