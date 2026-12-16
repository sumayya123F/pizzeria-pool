// Cooking at home, seen in the house: the things you cook with and what you do with them, step by step. You go
// to the worktop to chop, stir, knead and roll, to the hob to heat a pan, crouch at the oven to put a tray in,
// and open the fridge to chill something. The props sit on the worktop, the stove or the fridge (in that piece of
// furniture's own frame); a knife, an egg or a jug goes in your hand. house3d.ts moves you there and calls this.

import * as THREE from 'three';
import type { Furn } from '../../game/home';
import type { StepKind } from '../../game/recipes';
import { Merge, SHAPES } from '../drive/three/kit';

/** Where each step is done. */
export type Station = 'counter' | 'stove' | 'fridge';
export const stationFor = (k: StepKind): Station => (k === 'heat' || k === 'bake' ? 'stove' : k === 'chill' ? 'fridge' : 'counter');

export interface CookKit {
  /** the things on the worktop / stove / fridge (put in the world at the furniture) */
  group: THREE.Group;
  /** what's in your hand (goes on your right hand) */
  hand: THREE.Group;
  /** Show the things for this step at this furniture (`wait`: it's cooking: in the oven, in the fridge, bubbling). */
  set(step: StepKind | null, at: Furn | null, floorY: number, wait: boolean): void;
  /** Moves the props, and your arms (and how far you crouch: 0 standing, 1 right down). */
  update(t: number, me: { arms: THREE.Group[]; legs: THREE.Group[] }, reduced: boolean): { crouch: number; lean: number };
  dispose(): void;
}

export function createCookKit(mat: THREE.Material): CookKit {
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const B = SHAPES.box, C = SHAPES.cyl12, O = SHAPES.ball, D = SHAPES.cyl24;
  const piece = (build: (m: Merge) => void, material: THREE.Material = mat) => {
    const m = new Merge();
    build(m);
    const g = m.build();
    geos.push(g);
    return new THREE.Mesh(g, material);
  };
  const group = new THREE.Group();
  group.visible = false;
  const hand = new THREE.Group();
  hand.position.set(0, -0.55, 0.02);
  hand.visible = false;

  /* on the worktop (positioned at the worktop each step) */
  const top = new THREE.Group();
  group.add(top);
  const board = piece((m) => {
    m.add(B, 0, 0, 0, 0.44, 0.025, 0.28, '#E8C9A0');
    ['#E2432F', '#3E9A4E', '#FFC93C', '#E2432F', '#3E9A4E'].forEach((c, i) => m.add(B, -0.12 + i * 0.05, 0.025, 0.04 - (i % 2) * 0.05, 0.035, 0.03, 0.035, c));
    m.add(O, 0.15, 0.06, -0.02, 0.05, 0.04, 0.04, '#E2432F');
  });
  const bowl = piece((m) => {
    m.add(D, 0, 0, 0, 0.26, 0.11, 0.26, '#5BB7FF');
    m.add(D, 0, 0.105, 0, 0.21, 0.006, 0.21, '#FFF1DA');
  });
  const spoon = piece((m) => { m.add(B, 0, 0, 0, 0.02, 0.26, 0.02, '#8B5A2B'); m.add(O, 0, 0, 0, 0.03, 0.02, 0.03, '#8B5A2B'); });
  const dough = piece((m) => m.add(O, 0, 0.08, 0, 0.12, 0.08, 0.12, '#F2DDB0'));
  const flat = piece((m) => { m.add(D, 0, 0, 0, 0.42, 0.016, 0.42, '#F2DDB0'); m.add(D, 0, 0.012, 0, 0.36, 0.008, 0.36, '#E0452F'); });
  const pin = piece((m) => {
    m.add(C, 0, 0, 0, 0.07, 0.36, 0.07, '#C28A52', 0, 0, Math.PI / 2);
    for (const x of [-0.24, 0.24]) m.add(C, x, 0, 0, 0.035, 0.12, 0.035, '#8B5A2B', 0, 0, Math.PI / 2);
  });
  const blender = piece((m) => {
    m.add(B, 0, 0, 0, 0.17, 0.1, 0.17, '#2B2E33');
    m.add(C, 0, 0.1, 0, 0.14, 0.26, 0.14, '#CFEFF7');
    m.add(C, 0, 0.12, 0, 0.11, 0.12, 0.11, '#F7A6C8');
    m.add(C, 0, 0.36, 0, 0.15, 0.03, 0.15, '#2B2E33');
  });
  const plate = piece((m) => { m.add(D, 0, 0, 0, 0.3, 0.02, 0.3, '#FFFFFF'); m.add(O, 0, 0.02, 0, 0.1, 0.06, 0.1, '#E8A45C'); m.add(O, 0.02, 0.05, 0.01, 0.06, 0.03, 0.06, '#E0452F'); });
  const bits = [0, 1, 2, 3].map((i) => piece((m) => m.add(B, 0, 0, 0, 0.025, 0.025, 0.025, ['#FFFFFF', '#3E9A4E', '#FFC93C', '#E2432F'][i])));
  for (const p of [board, bowl, spoon, dough, flat, pin, blender, plate, ...bits]) top.add(p);

  /* on the stove: the gas flame under the pan, steam, the oven door (hinged at the bottom) and the glow inside */
  const stove = new THREE.Group();
  group.add(stove);
  const flame = piece((m) => { m.add(D, 0, 0, 0, 0.26, 0.012, 0.26, '#FF7A1A'); m.add(D, 0, 0.004, 0, 0.18, 0.012, 0.18, '#3BA7FF'); });
  const steamMats = [0, 1, 2].map(() => { const sm = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.7, depthWrite: false }); mats.push(sm); return sm; });
  const steam = steamMats.map((sm) => piece((m) => m.add(O, 0, 0, 0, 0.06, 0.06, 0.06, '#FFFFFF'), sm));
  const ovenDoor = new THREE.Group();
  ovenDoor.add(piece((m) => {
    m.add(B, 0, 0, 0, 0.72, 0.56, 0.04, '#2B2E33');
    m.add(B, 0, 0.1, 0.022, 0.5, 0.3, 0.01, '#5A6470');
    m.add(B, 0, 0.47, 0.05, 0.5, 0.04, 0.04, '#B9C2CC');
  }));
  const tray = piece((m) => {
    m.add(B, 0, 0, 0, 0.46, 0.02, 0.32, '#9AA0A6');
    for (let i = 0; i < 6; i++) m.add(O, -0.14 + (i % 3) * 0.14, 0.035, -0.07 + Math.floor(i / 3) * 0.14, 0.05, 0.03, 0.05, '#E8A45C');
  });
  const glow = piece((m) => m.add(B, 0, 0, 0, 0.6, 0.36, 0.01, '#FF9A3C'));
  for (const p of [flame, ...steam, ovenDoor, tray, glow]) stove.add(p);

  /* the fridge: its door swings open, and the inside is lit */
  const fridge = new THREE.Group();
  group.add(fridge);
  const fridgeDoor = new THREE.Group();
  const fridgeInside = piece((m) => {
    m.add(B, 0, 0, 0, 0.8, 1.7, 0.012, '#DFF3FA');
    for (const y of [0.45, 0.9, 1.35]) m.add(B, 0, y, 0.01, 0.8, 0.02, 0.04, '#FFFFFF');
    ['#E2432F', '#FFC93C', '#3E9A4E', '#FFFFFF', '#F7A6C8'].forEach((c, i) => m.add(B, -0.28 + i * 0.14, 0.47 + (i % 3) * 0.45, 0.02, 0.09, 0.16, 0.05, c));
  });
  fridge.add(fridgeInside, fridgeDoor);

  /* in your hand */
  const knife = piece((m) => { m.add(B, 0, -0.04, 0.03, 0.02, 0.08, 0.03, '#2B2118'); m.add(B, 0, -0.2, 0.03, 0.008, 0.16, 0.045, '#D8DEE4'); });
  const egg = piece((m) => m.add(O, 0, -0.05, 0.03, 0.04, 0.05, 0.04, '#FFF4E0'));
  const jug = piece((m) => { m.add(C, 0, -0.14, 0.04, 0.1, 0.16, 0.1, '#FFFFFF'); m.add(C, 0, -0.02, 0.04, 0.085, 0.005, 0.085, '#F4F0E6'); });
  const shaker = piece((m) => { m.add(C, 0, -0.1, 0.03, 0.07, 0.11, 0.07, '#E2432F'); m.add(C, 0, 0.01, 0.03, 0.075, 0.02, 0.075, '#F4F4F4'); });
  const heldBowl = piece((m) => { m.add(D, 0, -0.08, 0.06, 0.22, 0.09, 0.22, '#5BB7FF'); m.add(B, 0, 0.005, 0.06, 0.24, 0.005, 0.24, '#C9EEF7'); });
  for (const p of [knife, egg, jug, shaker, heldBowl]) hand.add(p);

  let step: StepKind | null = null, wait = false, at: Furn | null = null;
  const only = (on: THREE.Object3D[]) => {
    for (const p of [board, bowl, spoon, dough, flat, pin, blender, plate, ...bits, flame, ...steam, ovenDoor, tray, glow, fridgeInside, fridgeDoor, knife, egg, jug, shaker, heldBowl]) p.visible = on.includes(p);
  };

  return {
    group, hand,
    set(s, f, floorY, w) {
      step = s; wait = w; at = f;
      group.visible = !!s && !!f;
      hand.visible = !!s;
      if (!s || !f) { only([]); return; }
      group.position.set(f.x, floorY + f.y, f.z);
      group.rotation.set(0, f.yaw, 0);
      // the worktop, just back from its front edge
      top.position.set(0, f.h, f.d / 2 - 0.17);
      stove.position.set(0, 0, 0);
      // the fridge door: hinged at its left edge, a door the size of the fridge's front
      if (f.kind === 'fridge' && !fridgeDoor.children.length) {
        fridgeDoor.add(piece((m) => { m.add(B, f.w / 2, 0, 0.03, f.w, f.h * 0.96, 0.06, '#F7F9FB'); m.add(B, f.w - 0.1, f.h * 0.4, 0.07, 0.04, 0.5, 0.04, '#9AA0A6'); }));
      }
      fridgeDoor.position.set(-f.w / 2, 0.04, f.d / 2);
      fridgeInside.position.set(0, 0.12, f.d / 2 + 0.004);
      fridgeInside.scale.set(f.w / 0.9, Math.min(1, f.h / 1.9), 1);
      // the oven door, along the stove's front (hinged at the bottom)
      ovenDoor.position.set(0, 0.08, f.d / 2 + 0.02);
      glow.position.set(0, 0.22, f.d / 2 + 0.045);
      flame.position.set(0.2, f.h + 0.032, -0.15);
      const on: THREE.Object3D[] = [];
      switch (s) {
        case 'chop': on.push(board, knife); break;
        case 'add': on.push(bowl, shaker, ...bits); break;
        case 'top': on.push(flat, shaker, ...bits); break;
        case 'crack': on.push(bowl, egg); break;
        case 'mix': on.push(bowl, spoon); break;
        case 'knead': on.push(dough); break;
        case 'roll': on.push(flat, pin); break;
        case 'pour': on.push(bowl, jug); break;
        case 'blend': on.push(blender); break;
        case 'serve': on.push(plate); break;
        case 'heat': on.push(flame, ...steam); break;
        case 'bake': on.push(ovenDoor, ...(w ? [glow] : [tray])); break;
        case 'chill': on.push(fridgeDoor, ...(w ? [] : [fridgeInside, heldBowl])); break;
      }
      only(on);
    },
    update(t, me, reduced) {
      const [L, R] = me.arms;
      for (const a of me.arms) { a.rotation.set(0, 0, 0); }
      for (const l of me.legs) l.rotation.x = 0;
      if (!step || !at) return { crouch: 0, lean: 0 };
      const T = reduced ? 0 : t, k = (f: number) => Math.sin(T * f);
      let crouch = 0, lean = 0.12;
      switch (step) {
        case 'chop':
          R.rotation.x = -1.3 + Math.max(0, k(14)) * 0.4; L.rotation.x = -1.0;
          knife.rotation.x = 0.9;
          break;
        case 'add': case 'top':
          R.rotation.x = -1.45 + k(6) * 0.08; L.rotation.x = -0.5;
          shaker.rotation.x = 2.4;
          bits.forEach((b, i) => { const q = ((T * 1.3 + i / 4) % 1); b.position.set(-0.04 + i * 0.03, 0.32 - q * 0.28, 0.02 - (i % 2) * 0.04); b.visible = !reduced || i === 0; });
          break;
        case 'crack': {
          const q = (T * 0.7) % 1;
          R.rotation.x = -1.0 - (q < 0.6 ? q / 0.6 : 1 - (q - 0.6) / 0.4) * 0.55; L.rotation.x = -0.9;
          egg.visible = q < 0.85;
          break;
        }
        case 'mix':
          R.rotation.x = -1.2 + k(6) * 0.1; R.rotation.z = Math.cos(T * 6) * 0.1; L.rotation.x = -1.0;
          spoon.position.set(Math.cos(T * 6) * 0.05, 0.05, Math.sin(T * 6) * 0.05);
          spoon.rotation.set(0.35, 0, Math.cos(T * 6) * 0.2);
          break;
        case 'knead':
          L.rotation.x = -1.15 + k(7) * 0.25; R.rotation.x = -1.15 - k(7) * 0.25; lean = 0.25;
          dough.scale.set(1 + Math.abs(k(7)) * 0.2, 1 - Math.abs(k(7)) * 0.3, 1 + Math.abs(k(7)) * 0.2);
          break;
        case 'roll':
          L.rotation.x = R.rotation.x = -1.2 + k(4) * 0.22; lean = 0.25;
          pin.position.set(0, 0.06, k(4) * 0.08);
          pin.rotation.x = T * 4;
          break;
        case 'pour':
          R.rotation.x = -1.45; R.rotation.z = 0.2; L.rotation.x = -0.9;
          jug.rotation.z = 0.9 + k(3) * 0.1;
          break;
        case 'blend':
          R.rotation.x = -1.5; L.rotation.x = -0.3;
          blender.rotation.y = wait ? k(40) * 0.04 : 0;
          blender.position.x = wait ? k(55) * 0.006 : 0;
          break;
        case 'serve':
          L.rotation.x = R.rotation.x = -1.35; lean = 0.05;
          plate.position.set(0, 0.02 + (reduced ? 0 : Math.min(0.06, (t % 4) * 0.02)), 0);
          break;
        case 'heat':
          R.rotation.x = -1.15 + k(5) * 0.12; R.rotation.z = Math.cos(T * 5) * 0.08; L.rotation.x = -0.4;
          flame.scale.set(1 + k(13) * 0.06, 1, 1 + k(11) * 0.06);
          steam.forEach((s, i) => {
            const q = (T * 0.45 + i / 3) % 1;
            s.position.set(0.2 + Math.sin(T * 2 + i) * 0.04, at!.h + 0.22 + q * 0.6, -0.15);
            s.scale.setScalar(0.7 + q * 1.4);
            (s.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - q);
          });
          break;
        case 'bake':
          ovenDoor.rotation.x = wait ? 0 : 1.4;
          tray.position.set(0, 0.16, at.d / 2 + 0.32);
          if (!wait) { crouch = 1; L.rotation.x = R.rotation.x = -1.25; }
          else { L.rotation.x = -0.3; R.rotation.x = -0.3; lean = 0; }
          break;
        case 'chill':
          fridgeDoor.rotation.y = wait ? 0 : -1.5;
          if (!wait) { R.rotation.x = -1.3; L.rotation.x = -1.1; }
          else lean = 0;
          break;
      }
      return { crouch, lean };
    },
    dispose() {
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
    },
  };
}
