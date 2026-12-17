// Green Basket Market in 3D: the shop floor seen from above and behind your chef, who walks it pushing a trolley
// (whatever you've picked up rides in the basket). Crates of fruit and veg by the door, the bakery and the fridges
// along the back wall, freezers, five long aisles of shelves stacked with everything, the tills, and other shoppers
// browsing. The floor plan and the walking rules are in game/grocery.ts; this file only draws them and moves you.

import * as THREE from 'three';
import type { GearId } from '../../game/gear';
import {
  DEPT_BY, DOOR, FIXTURES, START, STORE, TILLS, atDoor, collide, deptKeys, faceAt, lookOf, nearestWalkable, pathTo, standFor, tillAt,
  type Face, type Fixture, type Look, type P2,
} from '../../game/grocery';
import { ING } from '../../data/ingredients';
import { Merge, SHAPES, canvasTexture, rng, softDot, textSprite, toon } from '../drive/three/kit';
import { BIT, lookFrom, personGeometry } from '../drive/three/people';
import { buildYou } from '../drive/three/walker';
import type { Look as PersonLook } from '../../game/shop';
import type { TownWalker } from '../../mp/town';
import { bubble, createOthers } from '../walk/others3d';

const TOPPINGS = ING.map((i) => i.id);
const WOOD = '#B07A45', WOOD_DK = '#7A5230', SHELF = '#F4F1EA', SHELF_DK = '#C9C4B8', METAL = '#A9B0B8', FLOOR_A = '#EDE6D8', FLOOR_B = '#DCD3C2';

/** Where you are and what's in front of you, for the buttons. */
export interface Near { face: Face | null; till: number; door: boolean; walking: boolean }

export interface MarketScene {
  /** Keys / joystick: a direction on the floor (x east, z south), length up to 1. */
  setMove(x: number, z: number): void;
  /** Walk to a spot (round the shelves); `face` to turn to it and report `arrived` there. */
  walkTo(p: P2, face?: Face | null): boolean;
  /** Walk to the nearest shelf of a department. */
  walkToDept(dept: string): boolean;
  /** Walk to the nearest free till. */
  walkToTill(): boolean;
  /** Walk to the doors. */
  walkToDoor(): boolean;
  /** A tap on the screen: walk there (or to the shelf that was tapped). */
  tap(clientX: number, clientY: number): void;
  /** What's in the trolley (its keys, one per line). */
  setCart(keys: string[]): void;
  where(): P2;
  resize(): void;
  dispose(): void;
}

/* ---------- products ---------- */

/** One product at (x, y, z) standing on a shelf (y is the shelf top), turned to face `rotY`, about `k` big. */
function product(m: Merge, look: Look, x: number, y: number, z: number, rotY: number, k = 1) {
  const [shape, c1, c2 = c1] = look;
  const ball = SHAPES.ballLo;
  switch (shape) {
    case 'ball':
      m.add(ball, x, y + 0.075 * k, z, 0.075 * k, 0.07 * k, 0.075 * k, c1);
      m.add(BIT, x, y + 0.15 * k, z, 0.02 * k, 0.012 * k, 0.03 * k, c2);
      break;
    case 'oval':
      m.add(ball, x, y + 0.085 * k, z, 0.06 * k, 0.085 * k, 0.06 * k, c1, rotY, 0, 0.35);
      break;
    case 'long':
      m.add(SHAPES.cyl6, x, y, z, 0.06 * k, 0.26 * k, 0.06 * k, c1);
      m.add(BIT, x, y + 0.27 * k, z, 0.03 * k, 0.03 * k, 0.03 * k, c2);
      break;
    case 'bunch':
      for (const [dx, dy] of [[-0.04, 0.05], [0.04, 0.05], [0, 0.11], [0, 0.04]] as const) m.add(ball, x + dx * k, y + dy * k, z, 0.045 * k, 0.05 * k, 0.045 * k, c1);
      m.add(BIT, x, y + 0.16 * k, z, 0.015 * k, 0.03 * k, 0.015 * k, c2);
      break;
    case 'leafy':
      m.add(ball, x, y + 0.08 * k, z, 0.1 * k, 0.08 * k, 0.1 * k, c1);
      m.add(ball, x, y + 0.04 * k, z, 0.11 * k, 0.04 * k, 0.11 * k, c2);
      break;
    case 'berries':
      m.add(SHAPES.box, x, y, z, 0.18 * k, 0.06 * k, 0.12 * k, '#FFFFFF', rotY);
      for (const [dx, dz] of [[-0.05, -0.03], [0, 0.02], [0.05, -0.02], [-0.03, 0.03], [0.04, 0.03]] as const) m.add(BIT, x + dx * k, y + 0.07 * k, z + dz * k, 0.03 * k, 0.03 * k, 0.03 * k, c1);
      break;
    case 'box':
      m.add(SHAPES.box, x, y, z, 0.15 * k, 0.26 * k, 0.07 * k, c1, rotY);
      m.add(SHAPES.box, x, y + 0.1 * k, z, 0.152 * k, 0.07 * k, 0.072 * k, c2, rotY);
      break;
    case 'can':
      m.add(SHAPES.cyl8, x, y, z, 0.075 * k, 0.11 * k, 0.075 * k, c1);
      m.add(SHAPES.cyl8, x, y + 0.035 * k, z, 0.077 * k, 0.04 * k, 0.077 * k, c2);
      break;
    case 'bottle':
      m.add(SHAPES.cyl8, x, y, z, 0.08 * k, 0.2 * k, 0.08 * k, c1);
      m.add(SHAPES.cyl6, x, y + 0.2 * k, z, 0.035 * k, 0.06 * k, 0.035 * k, c1);
      m.add(SHAPES.cyl6, x, y + 0.26 * k, z, 0.04 * k, 0.025 * k, 0.04 * k, c2);
      m.add(SHAPES.cyl8, x, y + 0.07 * k, z, 0.082 * k, 0.06 * k, 0.082 * k, c2);
      break;
    case 'jar':
      m.add(SHAPES.cyl8, x, y, z, 0.1 * k, 0.12 * k, 0.1 * k, c1);
      m.add(SHAPES.cyl8, x, y + 0.12 * k, z, 0.105 * k, 0.03 * k, 0.105 * k, c2);
      break;
    case 'carton':
      m.add(SHAPES.box, x, y, z, 0.09 * k, 0.22 * k, 0.09 * k, c1, rotY);
      m.add(SHAPES.box, x, y + 0.06 * k, z, 0.092 * k, 0.07 * k, 0.092 * k, c2, rotY);
      m.add(SHAPES.box, x, y + 0.22 * k, z, 0.07 * k, 0.03 * k, 0.02 * k, c1, rotY + Math.PI / 2);
      break;
    case 'bag':
      m.add(ball, x, y + 0.11 * k, z, 0.08 * k, 0.11 * k, 0.045 * k, c1, rotY);
      m.add(ball, x, y + 0.1 * k, z, 0.082 * k, 0.04 * k, 0.047 * k, c2, rotY);
      break;
    case 'tub':
      m.add(SHAPES.cyl8, x, y, z, 0.12 * k, 0.08 * k, 0.12 * k, c1);
      m.add(SHAPES.cyl8, x, y + 0.08 * k, z, 0.125 * k, 0.02 * k, 0.125 * k, c2);
      break;
    case 'loaf':
      m.add(ball, x, y + 0.06 * k, z, 0.07 * k, 0.065 * k, 0.12 * k, c1, rotY + Math.PI / 2);
      m.add(ball, x, y + 0.085 * k, z, 0.055 * k, 0.04 * k, 0.1 * k, c2, rotY + Math.PI / 2);
      break;
    case 'pot':
      m.add(SHAPES.cyl8, x, y, z, 0.1 * k, 0.1 * k, 0.1 * k, '#B5552E');
      m.add(ball, x, y + 0.17 * k, z, 0.08 * k, 0.06 * k, 0.08 * k, c2);
      for (const [dx, dz] of [[-0.03, 0], [0.03, 0.01], [0, -0.03]] as const) m.add(BIT, x + dx * k, y + 0.24 * k, z + dz * k, 0.035 * k, 0.03 * k, 0.035 * k, c1);
      break;
    case 'roll':
      m.add(SHAPES.cyl8, x, y, z, 0.12 * k, 0.13 * k, 0.12 * k, c1);
      m.add(SHAPES.cyl8, x, y + 0.05 * k, z, 0.122 * k, 0.03 * k, 0.122 * k, c2);
      break;
    case 'tube':
      m.add(SHAPES.box, x, y, z, 0.05 * k, 0.18 * k, 0.04 * k, c1, rotY);
      m.add(SHAPES.cyl6, x, y + 0.18 * k, z, 0.03 * k, 0.03 * k, 0.03 * k, c2);
      break;
    case 'tray':
      m.add(SHAPES.box, x, y, z, 0.18 * k, 0.04 * k, 0.13 * k, c2, rotY);
      m.add(ball, x, y + 0.04 * k, z, 0.07 * k, 0.025 * k, 0.05 * k, c1, rotY);
      break;
  }
}

/** Which department keys each face shows (a department over several faces shares its products out). */
function faceStock(): Map<string, string[]> {
  const byDept = new Map<string, Face[]>();
  for (const f of FIXTURES) for (const face of f.faces) byDept.set(face.dept, [...(byDept.get(face.dept) ?? []), face]);
  const out = new Map<string, string[]>();
  for (const [dept, faces] of byDept) {
    const keys = deptKeys(dept as Face['dept'], TOPPINGS);
    // every face gets the whole range, each starting at a different place, so no two look the same
    faces.forEach((face, i) => out.set(face.id, keys.map((_, j) => keys[(j + Math.floor((i * keys.length) / faces.length)) % keys.length])));
  }
  return out;
}

/* ---------- the shop ---------- */

function buildFloorTexture() {
  const t = canvasTexture(128, 128, (c) => {
    c.fillStyle = FLOOR_A; c.fillRect(0, 0, 128, 128);
    c.fillStyle = FLOOR_B; c.fillRect(0, 0, 64, 64); c.fillRect(64, 64, 64, 64);
    c.strokeStyle = 'rgba(120,100,80,.18)'; c.lineWidth = 2; c.strokeRect(0, 0, 128, 128); c.beginPath(); c.moveTo(64, 0); c.lineTo(64, 128); c.moveTo(0, 64); c.lineTo(128, 64); c.stroke();
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set((STORE.x1 - STORE.x0) / 2, (STORE.z1 - STORE.z0) / 2);
  return t;
}

/** Face's frame: along it (unit), its length, and the outward normal. */
function frame(face: Face) {
  const ax = face.b.x - face.a.x, az = face.b.z - face.a.z, L = Math.hypot(ax, az) || 1;
  return { ux: ax / L, uz: az / L, L, nx: face.n.x, nz: face.n.z, rot: Math.atan2(face.n.x, face.n.z) };
}

/** Rows of products along a face, at shelf heights `ys`, set back `inset` from its edge. */
function stockFace(m: Merge, face: Face, keys: string[], ys: number[], inset: number, step = 0.22, k = 1) {
  const f = frame(face);
  const n = Math.max(1, Math.floor((f.L - 0.2) / step));
  let c = 0;
  for (const y of ys) for (let i = 0; i < n; i++) {
    const t = 0.1 + (i + 0.5) * ((f.L - 0.2) / n);
    const key = keys[Math.floor(c++ / 2) % keys.length]; // two of each, side by side
    const x = face.a.x + f.ux * t - f.nx * inset, z = face.a.z + f.uz * t - f.nz * inset;
    product(m, lookOf(key), x, y, z, f.rot, k);
  }
}

function buildShop(r: () => number) {
  const fix = new Merge(), goods = new Merge();
  const stock = faceStock();
  const glass: { x: number; z: number; w: number; d: number; y: number; h: number }[] = [];
  const signs: THREE.Sprite[] = [];

  // walls: tall on three sides, a low front with big windows (we look in over it)
  const W = STORE.x1 - STORE.x0, D = STORE.z1 - STORE.z0, H = 3.4;
  fix.box(0, 0, STORE.z0 - 0.15, W + 0.6, H, 0.3, '#FBF4E4');
  fix.box(STORE.x0 - 0.15, 0, 0, 0.3, H, D, '#FBF4E4');
  fix.box(STORE.x1 + 0.15, 0, 0, 0.3, H, D, '#FBF4E4');
  fix.box(0, 2.6, STORE.z0 + 0.02, W, 0.35, 0.06, '#3E9A4E'); // a green band along the back
  fix.box(STORE.x0 + 0.02, 2.6, 0, 0.06, 0.35, D, '#3E9A4E');
  fix.box(STORE.x1 - 0.02, 2.6, 0, 0.06, 0.35, D, '#3E9A4E');
  // the front: low wall, window posts, doors
  for (const [x0, x1] of [[STORE.x0, DOOR.x0], [DOOR.x1, STORE.x1]] as const) {
    fix.box((x0 + x1) / 2, 0, STORE.z1 + 0.1, x1 - x0, 0.45, 0.2, '#3E9A4E');
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / 3))) fix.box(x, 0, STORE.z1 + 0.1, 0.12, 1.3, 0.12, '#2F7A3C');
    glass.push({ x: (x0 + x1) / 2, z: STORE.z1 + 0.1, w: x1 - x0, d: 0.04, y: 0.45, h: 0.85 });
  }
  fix.box(DOOR.x0, 0, STORE.z1 + 0.1, 0.16, 1.4, 0.16, '#2F7A3C');
  fix.box(DOOR.x1, 0, STORE.z1 + 0.1, 0.16, 1.4, 0.16, '#2F7A3C');
  // a doormat and the pavement outside
  fix.box((DOOR.x0 + DOOR.x1) / 2, 0, STORE.z1 - 0.8, DOOR.x1 - DOOR.x0, 0.02, 1.4, '#6B4A3A');
  fix.box(0, -0.05, STORE.z1 + 2.2, W + 8, 0.05, 4, '#C9C4BA');
  fix.box(0, -0.06, STORE.z0 - 6, W + 40, 0.01, 60, '#8FBF6A');

  // trolleys waiting by the door
  for (let i = 0; i < 4; i++) trolleyInto(fix, -6.2 - i * 0.22, 11.1, Math.PI, false);
  // baskets in a stack
  for (let i = 0; i < 4; i++) fix.box(0.4, i * 0.12, 11.2, 0.5, 0.1, 0.35, i % 2 ? '#E0302B' : '#C42F20');

  for (const f of FIXTURES) buildFixture(f, fix, goods, stock, glass, r);

  // a hanging sign over every shelf, in its department's colour
  const seen = new Set<string>();
  for (const f of FIXTURES) for (const face of f.faces) {
    const key = f.id + face.dept;
    if (seen.has(key)) continue;
    seen.add(key);
    const d = DEPT_BY[face.dept];
    const sp = textSprite(d.sign, { bg: d.color, fg: '#FFFFFF', stroke: '#FFFFFF', height: 0.42, px: 48, depthTest: true });
    const mx = (face.a.x + face.b.x) / 2, mz = (face.a.z + face.b.z) / 2;
    sp.position.set(mx + face.n.x * 0.35, f.kind === 'crates' || f.kind === 'freezer' || f.kind === 'flowers' ? 2.1 : 2.6, mz + face.n.z * 0.35);
    signs.push(sp);
  }
  for (const [i, t] of TILLS.entries()) {
    const sp = textSprite(`Till ${i + 1}`, { bg: '#2B2118', fg: '#FFE29A', stroke: '#FFE29A', height: 0.4, px: 48, depthTest: true });
    sp.position.set(t.x - 0.6, 2.3, t.z - 1.4);
    signs.push(sp);
  }
  const way = textSprite('Way out', { bg: '#3E9A4E', fg: '#FFFFFF', stroke: '#FFFFFF', height: 0.4, px: 48, depthTest: true });
  way.position.set((DOOR.x0 + DOOR.x1) / 2, 2.1, DOOR.z - 0.3);
  signs.push(way);
  const name = textSprite('Green Basket Market', { bg: '#FFF8EA', fg: '#2F7A3C', stroke: '#2F7A3C', height: 0.8, px: 64, depthTest: true });
  name.position.set(0, 3.0, STORE.z0 + 0.4);
  signs.push(name);
  return { fix: fix.build(), goods: goods.build(), glass, signs };
}

/** A shopping trolley (facing +Z when rotY = 0, handle at its back), base at y = 0. */
function trolleyInto(m: Merge, x: number, z: number, rotY: number, handle = true) {
  const c = Math.cos(rotY), s = Math.sin(rotY);
  const at = (lx: number, lz: number) => [x + lx * c + lz * s, z - lx * s + lz * c] as const;
  const bar = (lx: number, y: number, lz: number, w: number, h: number, d: number, col = METAL) => { const [px, pz] = at(lx, lz); m.add(SHAPES.box, px, y, pz, w, h, d, col, rotY); };
  bar(0, 0.35, 0, 0.5, 0.02, 0.7);          // basket floor
  // a wire basket: rails round the sides, posts at the corners, so you can see what's in it
  for (const y of [0.35, 0.55, 0.74]) {
    bar(-0.25, y, 0, 0.025, 0.025, 0.7); bar(0.25, y, 0, 0.025, 0.025, 0.7);
    bar(0, y, 0.35, 0.5, 0.025, 0.025); bar(0, y, -0.35, 0.5, 0.025, 0.025);
  }
  for (const lx of [-0.25, 0.25]) for (const lz of [-0.35, 0, 0.35]) bar(lx, 0.35, lz, 0.025, 0.42, 0.025);
  for (const lx of [-0.12, 0, 0.12]) { bar(lx, 0.35, 0.35, 0.015, 0.4, 0.015); bar(lx, 0.35, -0.35, 0.015, 0.4, 0.015); }
  for (const lx of [-0.2, 0.2]) for (const lz of [-0.3, 0.3]) {
    bar(lx, 0.06, lz, 0.025, 0.3, 0.025);
    const [px, pz] = at(lx, lz); m.add(SHAPES.cyl8, px, 0, pz, 0.08, 0.06, 0.08, '#2B2118', rotY, 0, Math.PI / 2);
  }
  if (handle) { bar(0, 0.75, -0.44, 0.52, 0.05, 0.05, '#E0302B'); bar(-0.24, 0.55, -0.4, 0.02, 0.22, 0.02); bar(0.24, 0.55, -0.4, 0.02, 0.22, 0.02); }
}

function buildFixture(f: Fixture, fix: Merge, goods: Merge, stock: Map<string, string[]>, glass: { x: number; z: number; w: number; d: number; y: number; h: number }[], r: () => number) {
  const { x, z, w, d, h } = f;
  const keysOf = (face: Face) => stock.get(face.id) ?? [];
  switch (f.kind) {
    case 'shelf':
    case 'wallshelf': {
      fix.box(x, 0, z, w, 0.12, d, SHELF_DK);
      fix.box(x, 0, z, w * 0.12, h, d, SHELF);                     // the back panel
      fix.box(x, h, z, w, 0.06, d, SHELF);                         // the top
      for (const ez of [z - d / 2, z + d / 2]) fix.box(x, 0, ez, w, h + 0.06, 0.06, SHELF_DK); // the ends
      const ys = [0.12, 0.55, 0.98, 1.41];
      for (const y of ys) fix.box(x, y - 0.03, z, w, 0.03, d - 0.06, SHELF);
      for (const face of f.faces) {
        const fr = frame(face), mx = (face.a.x + face.b.x) / 2, mz = (face.a.z + face.b.z) / 2;
        // price strips in the department's colour along every shelf edge
        for (const y of ys) fix.add(SHAPES.box, mx - fr.nx * 0.01, y - 0.05, mz - fr.nz * 0.01, fr.L - 0.04, 0.04, 0.02, DEPT_BY[face.dept].color, fr.rot);
        stockFace(goods, face, keysOf(face), ys, 0.16);
      }
      // end caps with a special offer stack
      if (f.kind === 'shelf') for (const s of [-1, 1]) {
        const ez = z + s * (d / 2 + 0.3);
        fix.box(x, 0, ez, w * 0.9, 0.5, 0.55, '#E0302B');
        const face = f.faces[s < 0 ? 0 : f.faces.length - 1];
        const keys = keysOf(face);
        for (let i = 0; i < 4; i++) product(goods, lookOf(keys[(i * 3) % keys.length]), x - 0.3 + i * 0.2, 0.5, ez, s < 0 ? Math.PI : 0, 1);
      }
      break;
    }
    case 'crates': {
      // a wooden table with sloping crates of fruit or veg, both sides
      fix.box(x, 0, z, w, 0.55, d, WOOD_DK);
      const cols = Math.max(2, Math.round(w / 0.6));
      for (const face of f.faces) {
        const keys = keysOf(face);
        const fr = frame(face);
        for (let i = 0; i < cols; i++) {
          const t = (i + 0.5) / cols;
          const cx = face.a.x + (face.b.x - face.a.x) * t - face.n.x * 0.42, cz = face.a.z + (face.b.z - face.a.z) * t - face.n.z * 0.42;
          fix.add(SHAPES.box, cx, 0.55, cz, (w / cols) - 0.06, 0.16, 0.74, WOOD, fr.rot);
          fix.add(SHAPES.box, cx + face.n.x * 0.36, 0.55, cz + face.n.z * 0.36, (w / cols) - 0.06, 0.08, 0.04, '#FFFFFF', fr.rot); // the price card
          const look = lookOf(keys[i % keys.length]);
          // a heap: a layer and a bit more on top
          for (let j = 0; j < 9; j++) {
            const a = (j % 3) - 1, b = Math.floor(j / 3) - 1;
            const px = cx + fr.ux * a * 0.15 + face.n.x * b * 0.2 + (r() - 0.5) * 0.04;
            const pz = cz + fr.uz * a * 0.15 + face.n.z * b * 0.2 + (r() - 0.5) * 0.04;
            product(goods, look, px, 0.62 + (b < 1 ? 0.05 : 0) + (j === 4 ? 0.1 : 0), pz, fr.rot + r() * 0.6, 1.1);
          }
        }
      }
      break;
    }
    case 'rack': {
      // stepped green crates along the wall (or a stand of papers)
      const face = f.faces[0];
      const fr = frame(face);
      fix.box(x, 0, z, w, 0.4, d, f.id === 'papers' ? '#5A5A64' : '#2F7A3C');
      for (let step = 0; step < 3; step++) {
        const back = (2 - step) * (w / 3);
        fix.add(SHAPES.box, x - fr.nx * (w / 2 - back / 2 - 0.2), 0.4, z - fr.nz * (w / 2 - back / 2 - 0.2), fr.nx ? back + 0.2 : w, 0.3 + step * 0.35, fr.nz ? back + 0.2 : d, f.id === 'papers' ? '#7A7A84' : '#3E8A4A');
      }
      for (const fc of f.faces) {
        const keys = keysOf(fc);
        const fr2 = frame(fc);
        const n = Math.max(1, Math.floor(fr2.L / 0.5));
        for (let step = 0; step < 3; step++) for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const look = lookOf(keys[(i + step * n) % keys.length]);
          for (let j = 0; j < 3; j++) {
            const px = fc.a.x + (fc.b.x - fc.a.x) * t - fc.n.x * (0.25 + step * (w / 3) * 0.9) + fr2.ux * (j - 1) * 0.13;
            const pz = fc.a.z + (fc.b.z - fc.a.z) * t - fc.n.z * (0.25 + step * (w / 3) * 0.9) + fr2.uz * (j - 1) * 0.13;
            product(goods, look, px, 0.7 + step * 0.35, pz, fr2.rot, 1.05);
          }
        }
      }
      break;
    }
    case 'fridge': {
      const face = f.faces[0], fr = frame(face);
      fix.box(x, 0, z, w, h, d, '#E8EEF2');
      fix.add(SHAPES.box, x + fr.nx * 0.02, 0.15, z + fr.nz * 0.02, fr.nx ? d : w - 0.1, h - 0.35, fr.nz ? d : 0.96, '#CFE6F2', 0); // the cold, lit inside
      const ys = [0.2, 0.62, 1.04, 1.46];
      for (const y of ys) fix.add(SHAPES.box, x + fr.nx * 0.05, y - 0.03, z + fr.nz * 0.05, w - 0.12, 0.03, d - 0.15, '#FFFFFF');
      fix.add(SHAPES.box, x, h - 0.2, z + fr.nz * (d / 2), w, 0.2, 0.04, DEPT_BY[face.dept].color);
      for (const fc of f.faces) stockFace(goods, fc, keysOf(fc), ys, 0.25);
      glass.push({ x: x + fr.nx * (d / 2 + 0.02), z: z + fr.nz * (d / 2 + 0.02), w: fr.nz ? w - 0.1 : 0.03, d: fr.nz ? 0.03 : w - 0.1, y: 0.12, h: h - 0.35 });
      // door handles
      for (let i = 1; i < 5; i++) fix.add(SHAPES.box, x - w / 2 + (w / 5) * i, 0.9, z + fr.nz * (d / 2 + 0.05), 0.04, 0.5, 0.04, METAL);
      break;
    }
    case 'freezer': {
      fix.box(x, 0, z, w, h, d, '#F4F7FA');
      fix.box(x, h - 0.25, z, w - 0.12, 0.25, d - 0.12, '#BFE3F2');
      fix.box(x, 0, z, w + 0.04, 0.12, d + 0.04, '#3BA7C9');
      fix.box(x, h - 0.02, z, 0.06, 0.04, d, METAL);
      for (const fc of f.faces) {
        const keys = keysOf(fc), fr = frame(fc), n = Math.floor(fr.L / 0.22);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const px = fc.a.x + (fc.b.x - fc.a.x) * t - fc.n.x * 0.35, pz = fc.a.z + (fc.b.z - fc.a.z) * t - fc.n.z * 0.35;
          product(goods, lookOf(keys[Math.floor(i / 2) % keys.length]), px, h - 0.24, pz, fr.rot, 0.95);
        }
      }
      glass.push({ x, z, w: w - 0.1, d: d - 0.1, y: h, h: 0.02 });
      break;
    }
    case 'bakery': {
      // a glass counter of cakes and buns, with bread on wooden shelves behind
      const face = f.faces[0], fr = frame(face);
      fix.box(x, 0, z, w, 0.9, d, WOOD);
      fix.box(x, 0.9, z + 0.1, w - 0.1, 0.05, d - 0.4, '#FFFFFF');
      fix.box(x, 0, STORE.z0 + 0.25, w, 2.2, 0.4, WOOD_DK);
      for (const y of [0.7, 1.2, 1.7]) fix.box(x, y, STORE.z0 + 0.35, w - 0.1, 0.04, 0.4, WOOD);
      const keys = keysOf(face);
      const n = Math.floor(fr.L / 0.3);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const px = face.a.x + (face.b.x - face.a.x) * t;
        product(goods, lookOf(keys[i % keys.length]), px, 0.95, z + 0.05, fr.rot, 1.2);
        for (const [j, y] of [0.74, 1.24, 1.74].entries()) product(goods, lookOf(keys[(i + j * 5 + 3) % keys.length]), px, y, STORE.z0 + 0.38, 0, 1.2);
      }
      glass.push({ x, z: z + 0.1, w: w - 0.1, d: d - 0.4, y: 0.95, h: 0.45 });
      // the baker
      break;
    }
    case 'flowers': {
      fix.box(x, 0, z, w, 0.3, d, '#3E8A4A');
      const keys = keysOf(f.faces[0]);
      for (let i = 0; i < 10; i++) {
        const bx = x - w / 2 + 0.25 + (i % 5) * ((w - 0.5) / 4), bz = z - d / 4 + Math.floor(i / 5) * (d / 2);
        fix.add(SHAPES.cyl8, bx, 0.3, bz, 0.34, 0.3, 0.34, '#5A6A7A');
        product(goods, lookOf(keys[i % keys.length]), bx, 0.45, bz, 0, 1.9);
      }
      break;
    }
    case 'checkout': {
      // the counter with its belt, the till, and a little shelf of sweets
      fix.box(x, 0, z, w, 0.9, d, '#2F7A3C');
      fix.box(x, 0.9, z - 0.2, w - 0.15, 0.03, d - 0.6, '#2B2E33');
      fix.box(x - 0.15, 0.9, z + d / 2 - 0.35, 0.4, 0.25, 0.35, '#3B3B44');
      fix.box(x - 0.15, 1.15, z + d / 2 - 0.35, 0.35, 0.22, 0.04, '#7BD394');
      fix.box(x + w / 2 + 0.05, 0, z - d / 2 + 0.3, 0.3, 1.2, 0.5, '#5A5A64');
      for (let i = 0; i < 6; i++) product(goods, lookOf(['item:lollipop', 'item:chocolate', 'item:gummies', 'groc:gum', 'groc:comic', 'groc:cereal-bars'][i]), x + w / 2 + 0.05, 0.3 + (i % 3) * 0.3, z - d / 2 + 0.2 + Math.floor(i / 3) * 0.2, Math.PI / 2, 0.9);
      fix.box(x - 1.3, 0, z + d / 2 - 0.2, 0.06, 1.6, 0.06, METAL);
      break;
    }
  }
}

/* ---------- people ---------- */

interface Npc { mesh: THREE.Object3D; legs: THREE.Object3D[]; pos: P2; path: P2[]; wait: number; face: Face | null; speed: number; yaw: number; trolley?: THREE.Object3D }

function personMesh(seed: number, mat: THREE.Material, geos: THREE.BufferGeometry[]) {
  const look = lookFrom(seed);
  const body = personGeometry(look, true);
  geos.push(body);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(body, mat));
  return g;
}

/* ---------- the scene ---------- */

export interface WalkLink {
  /** where you are, every frame (it's sent on now and then) */
  report(p: { x: number; z: number; yaw: number; moving: boolean }): void;
  /** everyone else walking here */
  people(): readonly TownWalker[];
  /** what people said just now (id → text, yours under 'me') */
  said(): ReadonlyMap<string, string>;
}

export function createMarket(canvas: HTMLCanvasElement, o: { look: PersonLook; reduced: boolean; lowPower: boolean; from?: P2; gear?: readonly GearId[]; onNear: (n: Near) => void; onArrive: (face: Face | null) => void; link?: WalkLink }): MarketScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !o.lowPower, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.lowPower ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#F3E9D6');
  const camera = new THREE.PerspectiveCamera(46, 1, 0.3, 120);
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#C9B89A', 1.6));
  const sun = new THREE.DirectionalLight('#FFF6E4', 1.5);
  sun.position.set(-6, 14, 9);
  scene.add(sun);

  const mat = toon();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [mat];
  const texs: THREE.Texture[] = [];
  const r = rng(4021);

  // the floor
  const floorTex = buildFloorTexture();
  texs.push(floorTex);
  const floorGeo = new THREE.PlaneGeometry(STORE.x1 - STORE.x0, STORE.z1 - STORE.z0).rotateX(-Math.PI / 2);
  const floorMat = new THREE.MeshLambertMaterial({ map: floorTex });
  geos.push(floorGeo); mats.push(floorMat);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  scene.add(floor);

  const shop = buildShop(r);
  geos.push(shop.fix, shop.goods);
  scene.add(new THREE.Mesh(shop.fix, mat), new THREE.Mesh(shop.goods, mat));
  const glassMat = new THREE.MeshLambertMaterial({ color: '#CFEFFF', transparent: true, opacity: 0.28, depthWrite: false });
  mats.push(glassMat);
  for (const g of shop.glass) {
    const geo = new THREE.BoxGeometry(g.w, g.h, g.d).translate(0, g.h / 2, 0);
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, glassMat);
    mesh.position.set(g.x, g.y, g.z);
    mesh.renderOrder = 2;
    scene.add(mesh);
  }
  for (const s of shop.signs) { scene.add(s); texs.push((s.material as THREE.SpriteMaterial).map!); mats.push(s.material as THREE.Material); }

  // soft round shadows under everyone
  const shadowTex = softDot(64, 0.1);
  texs.push(shadowTex);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, color: '#000000', transparent: true, opacity: 0.22, depthWrite: false });
  mats.push(shadowMat);
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  geos.push(shadowGeo);
  const shadow = (w: number, d: number) => { const s = new THREE.Mesh(shadowGeo, shadowMat); s.scale.set(w, 1, d); s.position.y = 0.01; return s; };

  // you, and your trolley
  const me = buildYou(o.look, mat, { gear: o.gear });
  geos.push(...me.geos);
  me.group.add(shadow(0.8, 0.8));
  scene.add(me.group);
  // other players shopping here too
  const others = createOthers(mat);
  scene.add(others.group);
  let myBubble: THREE.Sprite | null = null, mySaid = '';
  const trolley = new THREE.Group();
  const tm = new Merge();
  trolleyInto(tm, 0, 0, 0);
  const tGeo = tm.build();
  geos.push(tGeo);
  trolley.add(new THREE.Mesh(tGeo, mat), shadow(0.9, 1.1));
  const basket = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  trolley.add(basket);
  scene.add(trolley);

  // the cashiers, and other people shopping
  const people: Npc[] = [];
  TILLS.forEach((t, i) => {
    const p = personMesh(900 + i, mat, geos);
    p.position.set(t.x - 2.3, 0, t.z);
    p.rotation.y = Math.PI / 2;
    p.add(shadow(0.7, 0.7));
    scene.add(p);
    people.push({ mesh: p, legs: [], pos: { x: t.x - 2.3, z: t.z }, path: [], wait: Infinity, face: null, speed: 0, yaw: Math.PI / 2 });
  });
  const faces = FIXTURES.flatMap((f) => f.faces);
  const shoppers = o.lowPower ? 5 : 9;
  for (let i = 0; i < shoppers; i++) {
    const p = personMesh(i * 37 + 11, mat, geos);
    p.add(shadow(0.7, 0.7));
    let tr: THREE.Object3D | undefined;
    if (i % 2 === 0) {
      tr = new THREE.Group();
      (tr as THREE.Group).add(new THREE.Mesh(tGeo, mat));
      tr.position.set(0, 0, 0.55);
      tr.scale.setScalar(0.9);
      p.add(tr);
    }
    const face = faces[Math.floor(r() * faces.length)];
    const pos = standFor(face);
    p.position.set(pos.x, 0, pos.z);
    scene.add(p);
    people.push({ mesh: p, legs: [], pos, path: [], wait: 1 + r() * 4, face, speed: 0.9 + r() * 0.4, yaw: Math.atan2(-face.n.x, -face.n.z), trolley: tr });
  }

  /* ----- moving you ----- */
  let pos: P2 = nearestWalkable(o.from ?? START);
  let yaw = Math.PI; // facing into the shop (north)
  let move = { x: 0, z: 0 };
  let path: P2[] = [];
  let goal: Face | null | undefined;
  let trolleyPos = { x: pos.x + Math.sin(yaw) * 0.85, z: pos.z + Math.cos(yaw) * 0.85 };
  let trolleyYaw = yaw;
  let walkT = 0;
  let lastNear = '';
  const SPEED = 2.8;

  const walkTo = (p: P2, face?: Face | null) => {
    const ps = pathTo(pos, p);
    if (!ps.length) return false;
    path = ps;
    goal = face === undefined ? undefined : face;
    return true;
  };
  const nearestFace = (pred: (f: Face) => boolean) => {
    let best: Face | null = null, bd = Infinity;
    for (const f of faces) if (pred(f)) {
      const s = standFor(f), d = Math.hypot(s.x - pos.x, s.z - pos.z);
      if (d < bd) { bd = d; best = f; }
    }
    return best;
  };

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), box3 = new THREE.Box3();

  /* ----- the basket ----- */
  const setCart = (keys: string[]) => {
    const m = new Merge();
    keys.slice(-18).forEach((k, i) => {
      const a = i % 3, b = Math.floor(i / 3) % 3, layer = Math.floor(i / 9);
      product(m, lookOf(k), -0.15 + a * 0.15 + layer * 0.05, 0.37 + layer * 0.2, -0.2 + b * 0.2, 0, 1.25);
    });
    basket.geometry.dispose();
    basket.geometry = m.empty ? new THREE.BufferGeometry() : m.build();
  };

  /* ----- camera ----- */
  const cam = { x: pos.x, z: pos.z };
  let aspect = 1;
  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.fov = aspect < 0.8 ? 58 : 46;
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

    // walk: keys and the stick win over a path
    let vx = 0, vz = 0;
    if (move.x || move.z) { path = []; goal = undefined; vx = move.x * SPEED; vz = move.z * SPEED; }
    else if (path.length) {
      const p = path[0], dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.08) { path.shift(); if (!path.length) { if (goal) yaw = Math.atan2(-goal.n.x, -goal.n.z); if (goal !== undefined) o.onArrive(goal); goal = undefined; } }
      else { const s = Math.min(SPEED, d / dt); vx = (dx / d) * s; vz = (dz / d) * s; }
    }
    const moving = Math.hypot(vx, vz) > 0.05;
    if (moving) {
      pos = collide({ x: pos.x + vx * dt, z: pos.z + vz * dt });
      const want = Math.atan2(vx, vz);
      let dy = want - yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      yaw += dy * Math.min(1, dt * 12);
      walkT += dt * 9;
      // the trolley goes where you push it
      const tx = pos.x + Math.sin(yaw) * 0.85, tz = pos.z + Math.cos(yaw) * 0.85;
      const tp = collide({ x: trolleyPos.x + (tx - trolleyPos.x) * Math.min(1, dt * 14), z: trolleyPos.z + (tz - trolleyPos.z) * Math.min(1, dt * 14) }, 0.3);
      trolleyPos = tp;
      trolleyYaw = yaw;
    } else walkT = 0;
    me.group.position.set(pos.x, 0, pos.z);
    me.group.rotation.y = yaw;
    const swing = o.reduced ? 0 : Math.sin(walkT) * 0.55;
    me.legs[0].rotation.x = swing; me.legs[1].rotation.x = -swing;
    // both hands on the trolley handle while you push it, swinging when you don't have it
    const hold = Math.hypot(trolleyPos.x - (pos.x + Math.sin(yaw) * 0.85), trolleyPos.z - (pos.z + Math.cos(yaw) * 0.85)) < 0.3;
    for (const a of me.arms) a.rotation.x = hold ? -1.1 : -swing * 0.8;
    trolley.position.set(trolleyPos.x, 0, trolleyPos.z);
    trolley.rotation.y = trolleyYaw;

    // the other shoppers
    for (const n of people) {
      if (n.wait === Infinity) { n.mesh.position.y = o.reduced ? 0 : Math.abs(Math.sin(t * 2 + n.pos.x)) * 0.02; continue; }
      if (n.path.length) {
        const p = n.path[0], dx = p.x - n.pos.x, dz = p.z - n.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.1) n.path.shift();
        else {
          const s = Math.min(n.speed, d / dt);
          n.pos = { x: n.pos.x + (dx / d) * s * dt, z: n.pos.z + (dz / d) * s * dt };
          n.yaw = Math.atan2(dx, dz);
        }
        if (!n.path.length && n.face) { n.yaw = Math.atan2(-n.face.n.x, -n.face.n.z); n.wait = 2 + r() * 5; }
      } else if ((n.wait -= dt) <= 0) {
        n.face = faces[Math.floor(r() * faces.length)];
        n.path = pathTo(n.pos, standFor(n.face));
        n.wait = 0;
      }
      n.mesh.position.set(n.pos.x, o.reduced || !n.path.length ? 0 : Math.abs(Math.sin(t * 8 + n.speed * 10)) * 0.05, n.pos.z);
      n.mesh.rotation.y = n.yaw;
    }

    // everyone else here, and you, for them
    if (o.link) {
      o.link.report({ x: pos.x, z: pos.z, yaw, moving });
      const said = o.link.said();
      others.update(o.link.people(), said, dt, o.reduced);
      const text = said.get('me') ?? '';
      if (text !== mySaid) {
        if (myBubble) { me.group.remove(myBubble); (myBubble.material as THREE.SpriteMaterial).map?.dispose(); myBubble.material.dispose(); myBubble = null; }
        if (text) { myBubble = bubble(text); myBubble.position.y = 2.45; me.group.add(myBubble); }
        mySaid = text;
      }
    }

    // the camera: behind and above you, always looking into the shop
    const k = o.reduced ? 1 : Math.min(1, dt * 5);
    cam.x += (pos.x - cam.x) * k;
    cam.z += (pos.z - cam.z) * k;
    // a little to one side, so you never hide your own trolley
    const up = aspect < 0.8 ? 10.5 : 8.8, back = aspect < 0.8 ? 6.8 : 6.6;
    camera.position.set(cam.x + 1.4, up, cam.z + back);
    camera.lookAt(cam.x + 0.2, 0.4, cam.z - (aspect < 0.8 ? 2.6 : 1.6));

    // what's in front of you
    const face = moving ? null : faceAt(pos, { x: Math.sin(yaw), z: Math.cos(yaw) });
    const till = tillAt(pos), door = atDoor(pos);
    const sig = `${face?.id ?? ''}|${till}|${door}|${moving || path.length > 0}`;
    if (sig !== lastNear) { lastNear = sig; o.onNear({ face, till, door, walking: moving || path.length > 0 }); }

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frameFn);

  const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else if (!dead) { last = performance.now(); raf = requestAnimationFrame(frameFn); } };
  document.addEventListener('visibilitychange', onVis);

  return {
    setMove(x, z) { const l = Math.hypot(x, z); move = l > 1 ? { x: x / l, z: z / l } : { x, z }; },
    walkTo,
    walkToDept(dept) { const f = nearestFace((x) => x.dept === dept); return !!f && walkTo(standFor(f), f); },
    walkToTill() {
      let best = TILLS[0], bd = Infinity;
      for (const t of TILLS) { const d = Math.hypot(t.x - pos.x, t.z - pos.z); if (d < bd) { bd = d; best = t; } }
      return walkTo(best, null);
    },
    walkToDoor() { return walkTo({ x: (DOOR.x0 + DOOR.x1) / 2, z: 11.2 }, null); },
    tap(cx, cy) {
      const rect = canvas.getBoundingClientRect();
      ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      // the shelf you tapped, else the floor
      let near = Infinity, tapped: Fixture | null = null;
      const at = new THREE.Vector3();
      for (const f of FIXTURES) {
        box3.min.set(f.x - f.w / 2, 0, f.z - f.d / 2); box3.max.set(f.x + f.w / 2, f.h, f.z + f.d / 2);
        if (ray.ray.intersectBox(box3, at) && at.distanceTo(ray.ray.origin) < near) { near = at.distanceTo(ray.ray.origin); tapped = f; hit.copy(at); }
      }
      if (tapped) {
        if (!tapped.faces.length) { const ti = tillAt({ x: tapped.x + 1.2, z: tapped.z }); if (ti >= 0) walkTo(TILLS[ti], null); return; }
        let best = tapped.faces[0], bd = Infinity;
        for (const f of tapped.faces) {
          const mx = (f.a.x + f.b.x) / 2, mz = (f.a.z + f.b.z) / 2, ax = f.b.x - f.a.x, az = f.b.z - f.a.z, L2 = ax * ax + az * az || 1;
          const tt = Math.max(0, Math.min(1, ((hit.x - f.a.x) * ax + (hit.z - f.a.z) * az) / L2));
          const d = Math.hypot(hit.x - (f.a.x + ax * tt), hit.z - (f.a.z + az * tt)) + Math.hypot(hit.x - mx, hit.z - mz) * 0.01;
          if (d < bd) { bd = d; best = f; }
        }
        walkTo(standFor(best), best);
        return;
      }
      if (!ray.ray.intersectPlane(plane, hit)) return;
      const till = tillAt({ x: hit.x, z: hit.z });
      walkTo(till >= 0 ? TILLS[till] : nearestWalkable({ x: hit.x, z: hit.z }), till >= 0 || atDoor({ x: hit.x, z: hit.z }) ? null : undefined);
    },
    setCart,
    where: () => pos,
    resize,
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      me.dispose();
      document.removeEventListener('visibilitychange', onVis);
      basket.geometry.dispose();
      others.dispose();
      if (myBubble) { (myBubble.material as THREE.SpriteMaterial).map?.dispose(); myBubble.material.dispose(); }
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
      renderer.dispose();
    },
  };
}

