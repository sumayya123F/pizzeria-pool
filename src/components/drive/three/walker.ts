// Walking into a shop in 3D: the car door swings open, you (a little toy person in your own colours and a chef's
// hat) hop out, trot across the pavement and in through the shop door, which swings open with a warm light
// inside. The timeline is shared with the 2D view (../walkIn.ts); this file only draws it, and gives the camera a
// shot that keeps you and the door in view.

import * as THREE from 'three';
import type { Look } from '../../../game/shop';
import { S, Merge, SHAPES, blob, roundBox, softDot, toon, yawOf } from './kit';
import { BIT, HEAD, armGeometry, type PersonLook } from './people';
import type { CarShape } from './car';
import { WalkIn, playerLook } from '../walkIn';
import type { GearId } from '../../../game/gear';
import { getGear } from '../../../state/gear';

const INK = '#3B3550', GLASS = '#AEE4FF', PANTS = '#4A5A9A';

/** You, as a toy person (facing +Z, feet at 0): body and head in one mesh, arms and legs on pivots so they swing.
 *  `gear` is what you're wearing for the weather (game/gear.ts); `open`: the umbrella is up (outside in the rain).
 *  `dress` changes it on the spot (taking things from the drawer at home). */
export function buildYou(look: Look, mat: THREE.Material, opts: { hat?: boolean; gear?: readonly GearId[]; open?: boolean } = {}) {
  const l: PersonLook = { skin: look.skin, shirt: look.shirt, hair: look.hair, pants: PANTS };
  const bodyGeo = (gear: readonly GearId[]) => {
    const m = new Merge();
    m.add(blob(2, 2.2, 12, 8), 0, 0.85, 0, 0.27, 0.36, 0.22, l.shirt);
    m.add(HEAD, 0, 1.43, 0, 0.25, 0.24, 0.24, l.skin);
    m.add(HEAD, 0, 1.52, -0.03, 0.26, 0.19, 0.25, l.hair);
    if (look.hairStyle === 1) m.add(HEAD, 0, 1.4, -0.06, 0.28, 0.2, 0.23, l.hair);           // a bob
    if (look.hairStyle === 2 && !gear.includes('hat')) m.add(BIT, 0, 1.5, -0.25, 0.1, 0.1, 0.1, l.hair); // a bun
    if (look.hairStyle === 3) m.add(HEAD, 0, 1.26, -0.1, 0.26, 0.3, 0.17, l.hair);            // long
    for (const x of [-0.08, 0.08]) m.add(BIT, x, 1.44, 0.22, 0.035, 0.045, 0.02, INK);
    m.add(BIT, 0, 1.36, 0.225, 0.05, 0.025, 0.02, '#E0607A');
    if (gear.includes('sunglasses')) {
      for (const x of [-0.085, 0.085]) m.add(SHAPES.cyl16, x, 1.445, 0.215, 0.12, 0.035, 0.1, '#1F2233', 0, Math.PI / 2);
      m.add(SHAPES.box, 0, 1.455, 0.245, 0.06, 0.02, 0.02, '#1F2233');
      for (const x of [-0.2, 0.2]) m.add(SHAPES.box, x, 1.45, 0.1, 0.02, 0.02, 0.24, '#1F2233');
    }
    if (gear.includes('hat')) {
      // a woolly hat: a stripy turn-up, the hat, and a bobble
      m.add(HEAD, 0, 1.55, -0.02, 0.27, 0.2, 0.265, '#3B6FB6');
      m.add(SHAPES.cyl16, 0, 1.5, -0.02, 0.55, 0.09, 0.54, '#F2F0EA');
      m.add(BIT, 0, 1.78, -0.02, 0.075, 0.075, 0.075, '#F2F0EA');
    } else if (opts.hat !== false) {
      // the chef's hat (not at school, the beach or out on foot)
      m.add(SHAPES.cyl12, 0, 1.6, -0.01, 0.36, 0.16, 0.36, '#FFFFFF');
      m.add(HEAD, 0, 1.83, -0.01, 0.23, 0.15, 0.23, '#FFFFFF');
    }
    if (gear.includes('scarf')) {
      // round the neck, and the end hanging down the front
      m.add(SHAPES.torus, 0, 1.2, 0, 0.19, 0.42, 0.17, '#D6453A');
      m.add(SHAPES.box, 0.09, 0.92, 0.19, 0.09, 0.27, 0.035, '#D6453A', 0, 0.12);
      m.add(SHAPES.box, 0.09, 0.92, 0.205, 0.092, 0.04, 0.03, '#F2F0EA', 0, 0.12);
    }
    return m.build();
  };
  const lm = new Merge();
  lm.add(SHAPES.cyl6, 0, -0.5, 0, 0.16, 0.5, 0.16, l.pants);
  lm.add(BIT, 0, -0.5, 0.04, 0.1, 0.08, 0.13, INK);
  const leg = lm.build();
  const arm = armGeometry(l);

  const g = new THREE.Group();
  let body = bodyGeo(opts.gear ?? []);
  const bodyMesh = new THREE.Mesh(body, mat);
  g.add(bodyMesh);
  const legs = [-0.11, 0.11].map((x) => { const p = new THREE.Group(); p.position.set(x, 0.58, 0); p.add(new THREE.Mesh(leg, mat)); g.add(p); return p; });
  const arms = [-0.3, 0.3].map((x) => { const p = new THREE.Group(); p.position.set(x, 1.1, 0); p.add(new THREE.Mesh(arm, mat)); g.add(p); return p; });
  // the umbrella: up over your head (it stays upright, held by your right hand), or folded and swinging from it
  let brolly: { mesh: THREE.Mesh; geo: THREE.BufferGeometry } | null = null;
  const setBrolly = (gear: readonly GearId[], open: boolean) => {
    if (brolly) { brolly.mesh.removeFromParent(); brolly.geo.dispose(); brolly = null; }
    if (!gear.includes('umbrella')) return;
    const geo = umbrellaGeo(open);
    const mesh = new THREE.Mesh(geo, mat);
    if (open) { mesh.position.set(0.3, 0.62, 0.06); g.add(mesh); } else { mesh.position.set(0, -0.5, 0.02); arms[1].add(mesh); }
    brolly = { mesh, geo };
  };
  setBrolly(opts.gear ?? [], !!opts.open);
  const geos = [body, leg, arm];
  return {
    group: g, legs, arms, geos,
    /** Wear this now (and is the umbrella up?). */
    dress(gear: readonly GearId[], open = false) {
      const next = bodyGeo(gear);
      bodyMesh.geometry = next;
      body.dispose();
      body = next;
      geos[0] = next;
      setBrolly(gear, open);
    },
    /** Put the umbrella out of sight for now (your hands are busy, cooking). */
    hideUmbrella(hide: boolean) { if (brolly) brolly.mesh.visible = !hide; },
    /** Frees what `dress` made (the caller frees `geos` as built). */
    dispose() { body.dispose(); if (brolly) brolly.geo.dispose(); },
  };
}

/** An umbrella (handle at 0): open, a red canopy up over your head; folded, hanging down to the ground. */
function umbrellaGeo(open: boolean) {
  const m = new Merge();
  const CANOPY = '#9B6BD3', WHITE = '#F2F0EA', STICK = '#3B3550';   // purple, like its picture
  if (open) {
    m.add(SHAPES.cyl6, 0, 0, 0, 0.03, 1.68, 0.03, STICK);
    m.add(SHAPES.torus, 0.04, 0, 0, 0.05, 0.25, 0.05, STICK, 0, Math.PI / 2);
    // the canopy, a white band near the top, and the tip
    m.add(SHAPES.cone16, 0, 1.45, 0, 1.45, 0.42, 1.45, CANOPY);
    m.add(SHAPES.cone16, 0, 1.65, 0, 0.8, 0.235, 0.8, WHITE);
    m.add(SHAPES.cyl6, 0, 1.85, 0, 0.03, 0.1, 0.03, STICK);
  } else {
    m.add(SHAPES.torus, -0.05, 0.02, 0, 0.06, 0.25, 0.06, STICK, 0, Math.PI / 2);
    m.add(SHAPES.cyl6, 0, -0.3, 0, 0.03, 0.3, 0.03, STICK);
    m.add(SHAPES.cone16, 0, -0.25, 0, 0.13, 0.3, 0.13, CANOPY, 0, Math.PI);
  }
  return m.build();
}

/** The car's door on one side: hinged at its front edge, in the car's paint with a window and the pizza. */
function buildCarDoor(shape: CarShape, paint: string) {
  const b = shape.body;
  const len = 1.15, y0 = b.y - b.hy * 0.72, h = b.hy * 1.5;
  const m = new Merge();
  m.add(roundBox(0.07, h, len, 0.03, 1), 0, y0, -len / 2, 1, 1, 1, paint);
  if (shape.bubble) {
    m.add(roundBox(0.06, 0.46, len * 0.86, 0.06, 1), -0.05, y0 + h - 0.02, -len * 0.48, 1, 1, 1, paint);
    m.add(roundBox(0.07, 0.36, len * 0.72, 0.05, 1), -0.05, y0 + h + 0.03, -len * 0.48, 1, 1, 1, GLASS);
  }
  // the pizza (crust, sauce, cheese) on the outside, and the handle
  for (const [r, out, c] of [[0.27, 0.04, '#E8A45C'], [0.22, 0.05, '#E0452F'], [0.19, 0.06, '#FFE08A']] as const) m.add(SHAPES.cyl24, out, b.y + 0.02, -len * 0.48, r * 2, 0.02, r * 2, c, 0, 0, -Math.PI / 2);
  m.add(roundBox(0.05, 0.06, 0.2, 0.025, 1), 0.05, y0 + h - 0.16, -len + 0.22, 1, 1, 1, '#FFF4DF');
  const geo = m.build();
  // the dark gap the open door leaves in the body
  const gap = roundBox(0.05, h * 0.9, len * 0.94, 0.02, 1);
  return { geo, gap, len, y0, h };
}

export interface WalkInFx {
  /** Scene-level parts (you, the shop door, the glow); the car door goes on the car. */
  group: THREE.Group;
  start(ev: { from: { x: number; y: number }; door: { x: number; y: number } }, car: { x: number; y: number; a: number }, camPos: THREE.Vector3, aspect: number): void;
  /** Each frame; returns the camera shot while the walk is on (null when there's no walk). */
  update(dt: number, car: { x: number; y: number }, reduced: boolean): { pos: THREE.Vector3; look: THREE.Vector3 } | null;
  dispose(): void;
}

export function createWalkInFx(o: { shape: CarShape; paint: string; chassis: THREE.Object3D; castShadows: (o: THREE.Object3D) => void }): WalkInFx {
  const group = new THREE.Group();
  group.visible = false;
  const mat = toon();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [mat];
  const texs: THREE.Texture[] = [];

  // you
  const you = buildYou(playerLook(), mat, { gear: getGear() });
  geos.push(...you.geos);
  o.castShadows(you.group);
  group.add(you.group);
  const dot = softDot(64, 0.2);
  texs.push(dot);
  const shadowMat = new THREE.MeshBasicMaterial({ map: dot, color: '#2A2440', transparent: true, opacity: 0.35, depthWrite: false });
  mats.push(shadowMat);
  const shadowGeo = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2);
  geos.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.02;
  group.add(shadow);

  // the car door (and the gap behind it), on the car so it rocks with it; built for one side, flipped for the other
  const cd = buildCarDoor(o.shape, o.paint);
  geos.push(cd.geo, cd.gap);
  const carSide = new THREE.Group();
  carSide.visible = false;
  const hinge = new THREE.Group();
  hinge.add(new THREE.Mesh(cd.geo, mat));
  const gapMat = new THREE.MeshBasicMaterial({ color: '#2B2540' });
  mats.push(gapMat);
  const gap = new THREE.Mesh(cd.gap, gapMat);
  carSide.add(hinge, gap);
  o.chassis.add(carSide);
  const b = o.shape.body, hingeZ = b.z + 0.75, sideX = b.hx * 0.975;

  // the shop door: a glass door that swings out, a warm light behind it, a glow round it and on the pavement
  const shop = new THREE.Group();
  const lm = new Merge();
  lm.add(roundBox(1.1, 2.22, 0.07, 0.2, 1), 0.55, 0.02, 0, 1, 1, 1, '#FFFFFF');
  lm.add(roundBox(0.86, 1.95, 0.09, 0.14, 1), 0.55, 0.14, 0, 1, 1, 1, '#BFE9FF');
  lm.add(SHAPES.ball, 0.95, 1.05, 0.06, 0.05, 0.05, 0.05, '#FFD45C');
  const leafGeo = lm.build();
  geos.push(leafGeo);
  const leaf = new THREE.Group();
  leaf.position.set(-0.55, 0, 0.06);
  leaf.add(new THREE.Mesh(leafGeo, mat));
  const lightGeo = new THREE.PlaneGeometry(1.02, 2.12).translate(0, 1.08, 0);
  geos.push(lightGeo);
  const lightMat = new THREE.MeshBasicMaterial({ color: '#FFD98A', transparent: true, opacity: 0, toneMapped: false });
  mats.push(lightMat);
  const light = new THREE.Mesh(lightGeo, lightMat);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#FFC864', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  mats.push(halo.material);
  halo.scale.set(3.4, 3.8, 1);
  halo.position.set(0, 1.2, 0.4);
  const spillGeo = new THREE.PlaneGeometry(2.6, 2.2).rotateX(-Math.PI / 2);
  geos.push(spillGeo);
  const spillMat = new THREE.MeshBasicMaterial({ map: dot, color: '#FFC864', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  mats.push(spillMat);
  const spill = new THREE.Mesh(spillGeo, spillMat);
  spill.position.set(0, 0.03, 1.0);
  shop.add(light, leaf, halo, spill);
  group.add(shop);

  let walk: WalkIn | null = null;
  const shotPos = new THREE.Vector3(), shotLook = new THREE.Vector3(), lookNow = new THREE.Vector3(), tmp = new THREE.Vector3();
  const shot = { pos: shotPos, look: shotLook };

  const end = () => {
    walk = null;
    group.visible = false;
    carSide.visible = false;
  };

  return {
    group,
    start(ev, car, camPos, aspect) {
      walk = new WalkIn(ev.from, ev.door, car);
      const w = walk;
      group.visible = true;
      // the car door on the side you get out (the car's +X is the map's right of its heading)
      const s = -w.side;
      carSide.scale.x = s;
      hinge.position.set(sideX, 0, hingeZ);
      gap.position.set(sideX - 0.04, cd.y0 + cd.h * 0.05, hingeZ - cd.len / 2);
      // the shop door, flush with the glass of the shop front
      const n = w.n;
      const out = 0.115 - 0.04 * w.depth * S;
      shop.position.set((ev.door.x + n.x * out / S) * S, 0, (ev.door.y + n.y * out / S) * S);
      shop.rotation.y = Math.atan2(n.x, n.y);
      // the camera: out in the road beyond the car, a little to the side you were already looking from
      // (further back and higher on a phone held upright, which sees less to the sides)
      const tall = Math.max(0, Math.min(1, (1.2 - aspect) / 0.6));
      const D = tmp.set(ev.door.x * S, 0, ev.door.y * S);
      const along = new THREE.Vector3(w.along.x, 0, w.along.y);
      const side = Math.sign((camPos.x - D.x) * along.x + (camPos.z - D.z) * along.z) || 1;
      const dn = ((ev.from.x - ev.door.x) * n.x + (ev.from.y - ev.door.y) * n.y) * S;
      const back = dn + 5.6 + tall * 2.6, wide = 3.6 + tall * 0.6;
      shotPos.set(D.x + n.x * back + along.x * side * wide, 3.1 + tall * 1.2, D.z + n.y * back + along.z * side * wide);
      lookNow.set((ev.from.x + ev.door.x) * 0.5 * S, 1.0, (ev.from.y + ev.door.y) * 0.5 * S);
      shotLook.copy(lookNow);
    },
    update(dt, car, reduced) {
      if (!walk) return null;
      if (walk.carMoved(car)) { end(); return null; }
      walk.elapsed += dt;
      const p = walk.pose();
      // you
      you.group.visible = shadow.visible = p.visible;
      const step = p.step * Math.PI;
      const swing = reduced ? 0 : Math.sin(step) * 0.7 * Math.min(1, p.step * 2);
      const bob = reduced ? 0 : Math.abs(Math.sin(step)) * 0.07;
      you.group.position.set(p.x * S, bob, p.y * S);
      you.group.rotation.y = yawOf(p.a);
      you.group.scale.setScalar(p.size);
      you.legs[0].rotation.x = swing; you.legs[1].rotation.x = -swing;
      you.arms[0].rotation.x = -swing * 0.8; you.arms[1].rotation.x = swing * 0.8;
      you.arms[0].rotation.z = -0.12; you.arms[1].rotation.z = 0.12;
      shadow.position.set(p.x * S, 0.02, p.y * S);
      shadow.scale.setScalar(p.size);
      // the car door
      carSide.visible = p.carDoor > 0.01;
      hinge.rotation.y = -p.carDoor * 1.15;
      // the shop door: swings out (or, with reduced motion, just lights up)
      const k = p.shopDoor;
      leaf.visible = !reduced && k > 0.01;
      leaf.rotation.y = -k * 1.75;
      lightMat.opacity = k;
      halo.material.opacity = k * 0.7;
      spillMat.opacity = k * 0.45;
      light.visible = halo.visible = spill.visible = k > 0.01;
      // the camera follows you a little, always keeping the door in the shot
      if (p.visible) tmp.set(p.x * S, 1.0, p.y * S).lerp(shop.position, 0.45).setY(1.0);
      else tmp.copy(shop.position).setY(1.1);
      lookNow.lerp(tmp, reduced ? 1 : 1 - Math.exp(-6 * dt));
      shotLook.copy(lookNow);
      return shot;
    },
    dispose() {
      o.chassis.remove(carSide);
      for (const g of geos) g.dispose();
      you.dispose();
      for (const m of mats) m.dispose();
      for (const t of texs) t.dispose();
    },
  };
}
