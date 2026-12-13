// Your house in 3D: you arrive on the path outside, open the front door and walk in as your chef. Rooms with low
// walls so you can see in (like a doll's house), the furniture of every room, stairs up to the first floor in the
// bigger houses, and anyone else who's here (a friend visiting). The plans are in game/home.ts.

import * as THREE from 'three';
import { floorOf, footprint, roomAt, spotAt, standAt, type Furn, type Plan, type Room, type SpotId } from '../../game/home';
import type { HouseStyle } from '../../game/houseStyle';
import { DEFAULTS, FURN_BY, type FurnCat } from '../../game/furniture';
import { drawBought, extras } from './bought3d';
import type { P2 } from '../../game/walkgrid';
import type { Look } from '../../game/shop';
import type { TownWalker } from '../../mp/town';
import { Merge, SHAPES, mix, rng, softDot, textSprite, toon } from '../drive/three/kit';
import { buildYou } from '../drive/three/walker';
import { bubble, createOthers } from '../walk/others3d';

/** How high each floor is. */
export const FLOOR_H = 2.8;
const SPEED = 2.4;

export interface HouseNear { floor: number; outside: boolean; spot: Furn | null; room: Room | undefined; walking: boolean; busy: boolean }

export interface HouseLink {
  report(floor: number, p: { x: number; z: number; yaw: number; moving: boolean }): void;
  people(floor: number): readonly TownWalker[];
  said(): ReadonlyMap<string, string>;
}

export interface HouseScene {
  setMove(x: number, z: number): void;
  tap(clientX: number, clientY: number): void;
  /** Walk to the nearest furniture that does this (it reports `arrived` there). */
  walkToSpot(spot: SpotId): boolean;
  /** Outside: open the front door and go in. */
  goIn(): void;
  /** Up or down the stairs (you must be standing at them). */
  climb(): void;
  /** Sit in the armchair / lie on the bed you're at, or stand up. */
  pose(p: 'sit' | 'lie' | null): void;
  where(): { floor: number; x: number; z: number; outside: boolean };
  resize(): void;
  dispose(): void;
}

export interface HouseOptions {
  plan: Plan;
  /** the house's colours and address (for the outside) */
  wall: string; roof: string; label: string; car: string;
  /** how this house looks (every house is a bit different): see game/houseStyle.ts */
  style: HouseStyle;
  /** your furniture from Snug Harbour Homes (your own house only): one thing of each kind */
  decor?: Partial<Record<FurnCat, string>>;
  look: Look;
  reduced: boolean;
  lowPower: boolean;
  /** start on the path outside, or somewhere inside (back from a page) */
  start: 'outside' | { floor: number; x: number; z: number };
  onNear(n: HouseNear): void;
  onArrive(f: Furn | null): void;
  link?: HouseLink;
}

/* ---------- colours ---------- */

/** The floor of each kind of room, in this house's colours. */
function floorsOf(st: HouseStyle): Record<Room['kind'], [string, string, 'planks' | 'tiles' | 'carpet']> {
  const [w1, w2] = st.wood, [c1, c2] = st.carpet, [t1, t2] = st.tiles;
  const dark = (c: string) => mix(c, '#3A2614', 0.3);
  return {
    hall: [w1, w2, 'planks'], landing: [w1, w2, 'planks'], kitchen: [t1, t2, 'tiles'],
    bathroom: [mix(t1, '#D3ECF5', 0.6), mix(t2, '#B3D6E4', 0.6), 'tiles'], living: [w1, w2, 'planks'], bedroom: [c1, c2, 'carpet'],
    library: [dark(w1), dark(w2), 'planks'], games: [mix(c1, '#9ED3B0', 0.6), mix(c2, '#94CBA7', 0.6), 'carpet'], guest: [mix(c1, '#F2C9B8', 0.6), mix(c2, '#EDC0AE', 0.6), 'carpet'],
  };
}
const BOOKS = ['#C8321F', '#3B6FB6', '#2F8F46', '#E0A02A', '#7D3F98', '#2B2E33', '#E0508A', '#3BA7C9', '#8C6A3F'];

/** Rectangles covering a room's floor, leaving out a hole (the stairwell). */
function minus(r: { x0: number; z0: number; x1: number; z1: number }, h?: { x0: number; z0: number; x1: number; z1: number }) {
  if (!h || h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) return [r];
  const out = [];
  if (h.z0 > r.z0) out.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: h.z0 });
  if (h.z1 < r.z1) out.push({ x0: r.x0, z0: h.z1, x1: r.x1, z1: r.z1 });
  const z0 = Math.max(r.z0, h.z0), z1 = Math.min(r.z1, h.z1);
  if (h.x0 > r.x0) out.push({ x0: r.x0, z0, x1: h.x0, z1 });
  if (h.x1 < r.x1) out.push({ x0: h.x1, z0, x1: r.x1, z1 });
  return out;
}

/** Add shapes in a piece of furniture's own frame (front +z, centred, base at its floor). */
function local(m: Merge, f: Furn, y0: number) {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return (g: THREE.BufferGeometry, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, color: string, rot = 0, rx = 0, rz = 0) =>
    m.add(g, f.x + lx * c + lz * s, y0 + f.y + ly, f.z - lx * s + lz * c, sx, sy, sz, color, f.yaw + rot, rx, rz);
}

function furnInto(m: Merge, f: Furn, y0: number, r: () => number, trim: string, st: HouseStyle, dec: Record<FurnCat, string>, stairs?: { floor0: boolean }) {
  const a = local(m, f, y0), B = SHAPES.box, C = SHAPES.cyl12, O = SHAPES.ball;
  const { w, d, h } = f;
  // your own furniture from the home store, in place of what the house came with
  const cat: FurnCat | null = f.kind === 'bed' ? (f.room.startsWith('guest') ? null : 'bed') : f.kind === 'sofa' || f.kind === 'armchair' || f.kind === 'rug' || f.kind === 'tv' || f.kind === 'plant' ? f.kind : null;
  extras(a, f, dec);
  if (cat && dec[cat] !== DEFAULTS[cat] && drawBought(a, f, dec[cat])) return;
  switch (f.kind) {
    case 'frontdoor':
      a(B, -w / 2 - 0.05, 0, 0, 0.1, h + 0.1, 0.16, '#FFFFFF'); a(B, w / 2 + 0.05, 0, 0, 0.1, h + 0.1, 0.16, '#FFFFFF');
      a(B, 0, h, 0, w + 0.2, 0.1, 0.16, '#FFFFFF');
      a(B, 0, 0, 0.35, 0.9, 0.02, 0.6, '#8C3A2A'); // the doormat
      break;
    case 'stairs': {
      const n = 10, sx = f.flip ? -1 : 1;   // the open side (a mirrored house has it the other way)
      if (stairs?.floor0) {
        for (let i = 0; i < n; i++) a(B, 0, 0, d / 2 - (i + 0.5) * (d / n), w, (i + 1) * (FLOOR_H / n), d / n + 0.01, i % 2 ? '#B07A45' : '#C28A52');
        a(B, sx * (w / 2 + 0.03), 0, 0, 0.05, FLOOR_H + 0.9, d, '#FFF6E6');
      } else {
        // the top: a railing round the stairwell
        for (const lx of [-w / 2, w / 2]) a(B, lx, 0, 0, 0.05, 0.9, d, '#8B5A2B');
        a(B, 0, 0, -d / 2, w, 0.9, 0.05, '#8B5A2B');
        for (let i = 0; i < 7; i++) a(B, sx * w / 2, 0, -d / 2 + (i + 0.5) * (d / 7), 0.04, 0.9, 0.04, '#FFF6E6');
      }
      break;
    }
    case 'stove':
      a(B, 0, 0, 0, w, h, d, '#F4F4F4'); a(B, 0, h, 0, w, 0.03, d, '#2B2E33');
      for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]]) a(C, x, h + 0.03, z, 0.22, 0.015, 0.22, '#55575C');
      a(B, 0, 0.12, d / 2, w * 0.8, 0.5, 0.02, '#2B2E33'); a(B, 0, 0.66, d / 2 + 0.02, w * 0.6, 0.04, 0.04, '#B9C2CC');
      a(C, 0.2, h + 0.05, -0.15, 0.3, 0.12, 0.3, '#C8321F'); a(B, 0.42, h + 0.12, -0.15, 0.22, 0.03, 0.04, '#2B2E33');
      break;
    case 'cupboard':
      a(B, 0, 0, 0, w, h, d, '#E8D8B8'); a(B, 0, h, 0, w + 0.04, 0.04, d + 0.04, trim);
      a(B, 0, 0.9, d / 2, w, 0.02, 0.02, '#C9B48F'); a(B, 0, 0, d / 2, 0.02, h, 0.02, '#C9B48F');
      for (const x of [-0.08, 0.08]) for (const y of [0.5, 1.4]) a(O, x, y, d / 2 + 0.02, 0.025, 0.025, 0.025, '#8B5A2B');
      // the recipe book, on top
      a(B, -0.1, h + 0.04, 0.02, 0.36, 0.08, 0.26, '#C8321F', 0.2); a(B, -0.1, h + 0.05, 0.02, 0.34, 0.06, 0.27, '#FFF4E0', 0.2);
      a(B, 0.25, h + 0.04, 0, 0.12, 0.25, 0.12, '#3E9A3E');
      break;
    case 'fridge':
      a(B, 0, 0, 0, w, h, d, '#F7F9FB'); a(B, 0, h * 0.62, d / 2, w, 0.02, 0.02, '#C9CED3');
      a(B, w / 2 - 0.1, 0.8, d / 2 + 0.03, 0.04, 0.5, 0.04, '#9AA0A6'); a(B, w / 2 - 0.1, 1.45, d / 2 + 0.03, 0.04, 0.3, 0.04, '#9AA0A6');
      for (let i = 0; i < 5; i++) a(B, -0.25 + (i % 3) * 0.18, 1.3 + Math.floor(i / 3) * 0.25, d / 2 + 0.01, 0.12, 0.14, 0.01, ['#F7A6C8', '#FFE29A', '#BFE3F2', '#C9F2D0', '#FFFFFF'][i]);
      break;
    case 'counter':
      a(B, 0, 0, 0, w, h - 0.04, d, '#F2EDE4'); a(B, 0, h - 0.04, 0, w + 0.03, 0.05, d + 0.03, '#8C6A4A');
      a(B, 0.2, h, -0.02, 0.6, 0.02, 0.4, '#C9CED3'); a(C, 0.2, h, -0.25, 0.04, 0.28, 0.04, '#B9C2CC');
      for (let i = 0; i < 3; i++) a(B, -w / 2 + 0.25 + i * 0.25, h + 0.01, -0.15, 0.12, 0.2, 0.12, ['#C8321F', '#FFE29A', '#3B6FB6'][i]);
      break;
    case 'table':
      a(B, 0, h - 0.05, 0, w, 0.05, d, '#B07A45');
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) a(B, x, 0, z, 0.06, h - 0.05, 0.06, '#8B5A2B');
      a(C, 0, h, 0, 0.28, 0.04, 0.28, '#FFFFFF'); a(O, 0, h + 0.08, 0, 0.08, 0.06, 0.08, '#F28C1E');
      for (const [x, z] of [[0, -d / 2 - 0.22], [0, d / 2 + 0.22]]) { a(B, x, 0.42, z, 0.4, 0.05, 0.38, '#C28A52'); for (const lx of [-0.16, 0.16]) for (const lz of [-0.15, 0.15]) a(B, x + lx, 0, z + lz, 0.04, 0.42, 0.04, '#8B5A2B'); }
      break;
    case 'sofa': {
      const col = st.sofa;
      a(B, 0, 0, 0, w, 0.42, d, col); a(B, 0, 0.42, -d / 2 + 0.12, w, 0.42, 0.24, col);
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) a(B, x, 0.42, 0, 0.2, 0.22, d, col);
      for (const x of [-w / 4, w / 4]) a(B, x, 0.42, 0.05, w / 2 - 0.25, 0.1, d - 0.3, mix(col, '#FFFFFF', 0.2));
      a(B, -w / 4, 0.52, -d / 2 + 0.3, 0.35, 0.3, 0.12, '#FFE29A', 0.2);
      break;
    }
    case 'tv':
      a(B, 0, 0, 0, w, 0.5, d, '#6B4A3A'); a(B, 0, 0.5, -0.05, w * 0.9, 0.62, 0.06, '#1E1E24');
      a(B, 0, 0.55, -0.01, w * 0.82, 0.52, 0.02, '#3BA7C9'); a(O, -0.15, 0.82, 0.01, 0.12, 0.12, 0.01, '#FFE29A'); a(O, 0.18, 0.72, 0.01, 0.1, 0.1, 0.01, '#F26B5B');
      a(B, 0.35, 0.5, 0.08, 0.3, 0.05, 0.18, '#F4F4F4'); a(B, -0.4, 0.5, 0.12, 0.18, 0.04, 0.1, '#3B3B44');
      break;
    case 'corkboard':
      a(B, 0, 0, 0, w + 0.08, h + 0.08, d, '#8B5A2B'); a(B, 0, 0.04, 0.02, w, h, d, '#C99A5E');
      for (let i = 0; i < 6; i++) a(B, -w / 2 + 0.18 + (i % 3) * (w / 3), 0.15 + Math.floor(i / 3) * 0.4, 0.05, 0.22, 0.22, 0.01, ['#FFFDF2', '#FFF0A8', '#FFD6E0', '#D9F0FF', '#E3F6D3', '#FFE3C2'][i], (r() - 0.5) * 0.3);
      break;
    case 'chalkboard':
      a(B, 0, 0, 0, w + 0.08, h + 0.08, d, '#A0652A'); a(B, 0, 0.04, 0.02, w, h, d, '#2F3B33');
      for (let i = 0; i < 4; i++) a(B, -0.1 + (i % 2) * 0.1, 0.15 + i * 0.15, 0.05, 0.5 - (i % 2) * 0.2, 0.03, 0.01, '#F3EEDD');
      a(O, 0.32, 0.55, 0.05, 0.1, 0.1, 0.01, '#FFC94A');
      break;
    case 'photowall':
      for (let i = 0; i < 3; i++) { a(B, -w / 2 + 0.2 + i * (w / 3), (i % 2) * 0.2, 0, 0.32, 0.4, d, '#2B2118'); a(B, -w / 2 + 0.2 + i * (w / 3), (i % 2) * 0.2 + 0.04, 0.02, 0.25, 0.32, d, ['#8EC9E8', '#F7C8DC', '#C9F2D0'][i]); }
      break;
    case 'trophies':
      a(B, 0, 0, 0.05, w, 0.04, 0.22, '#8B5A2B');
      for (let i = 0; i < 3; i++) { const x = -w / 2 + 0.2 + i * (w / 3); a(C, x, 0.04, 0.08, 0.12, 0.06, 0.12, '#8B5A2B'); a(C, x, 0.1, 0.08, 0.05, 0.1, 0.05, '#E0A02A'); a(O, x, 0.26, 0.08, 0.09, 0.08, 0.09, i === 1 ? '#C9CED3' : '#FFC94A'); }
      break;
    case 'sidetable':
      a(B, 0, h - 0.04, 0, w, 0.04, d, '#B07A45'); a(C, 0, 0, 0, 0.08, h - 0.04, 0.08, '#8B5A2B');
      a(B, -0.1, h, 0, 0.16, 0.03, 0.26, '#2B2118'); a(B, -0.1, h + 0.03, 0, 0.12, 0.005, 0.2, '#3BA7C9');
      a(C, 0.15, h, -0.05, 0.12, 0.22, 0.12, '#FFE29A'); a(SHAPES.cone16, 0.15, h + 0.22, -0.05, 0.26, 0.2, 0.26, '#FFF4E0');
      break;
    case 'bed': {
      a(B, 0, 0, 0, w + 0.06, 0.3, d, '#8B5A2B'); a(B, 0, 0, -d / 2 + 0.04, w + 0.06, 0.95, 0.08, '#8B5A2B');
      a(B, 0, 0.3, 0.02, w - 0.04, 0.2, d - 0.1, '#FFFFFF');
      a(B, 0, 0.5, 0.25, w, 0.08, d * 0.65, f.room.startsWith('guest') ? mix(st.bedding, '#F2B05A', 0.6) : st.bedding);
      for (const x of (w > 1.5 ? [-w / 4, w / 4] : [0])) a(B, x, 0.5, -d / 2 + 0.3, 0.55, 0.14, 0.32, '#F4F4F4');
      break;
    }
    case 'desk':
      a(B, 0, h - 0.04, 0, w, 0.04, d, '#C28A52');
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) a(B, x, 0, 0, 0.05, h - 0.04, d - 0.05, '#8B5A2B');
      a(B, -0.1, h, 0, 0.36, 0.03, 0.26, '#E0A02A', 0.15); a(B, -0.1, h + 0.03, 0, 0.32, 0.01, 0.24, '#FFF4E0', 0.15);
      a(C, w / 2 - 0.18, h, -0.1, 0.12, 0.3, 0.12, '#2B2E33'); a(SHAPES.cone16, w / 2 - 0.18, h + 0.3, -0.1, 0.22, 0.16, 0.22, '#E0302B');
      a(B, 0, 0.45, d / 2 + 0.25, 0.42, 0.05, 0.4, '#3B6FB6'); a(B, 0, 0.45, d / 2 + 0.43, 0.42, 0.45, 0.05, '#3B6FB6');
      for (const lx of [-0.18, 0.18]) a(B, lx, 0, d / 2 + 0.25, 0.04, 0.45, 0.04, '#2B2E33');
      break;
    case 'easel':
      for (const lx of [-0.25, 0.25]) a(B, lx, 0, 0, 0.05, h, 0.05, '#A0652A', 0, -0.12);
      a(B, 0, 0, -0.25, 0.05, h * 0.9, 0.05, '#A0652A', 0, 0.25);
      a(B, 0, 0.55, 0.06, 0.6, 0.7, 0.03, '#FFFFFF');
      for (let i = 0; i < 4; i++) a(O, -0.15 + (i % 2) * 0.3, 0.75 + Math.floor(i / 2) * 0.3, 0.09, 0.08, 0.08, 0.01, ['#E0302B', '#3B6FB6', '#F2C230', '#2F8F46'][i]);
      break;
    case 'radio':
      a(B, 0, 0, 0, w, h - 0.2, d, '#B07A45');
      a(B, 0, h - 0.2, 0, 0.36, 0.2, 0.16, '#C8321F'); a(C, -0.07, h - 0.17, 0.08, 0.12, 0.01, 0.12, '#2B2118', 0, Math.PI / 2);
      a(B, 0.1, h - 0.1, 0.081, 0.1, 0.04, 0.01, '#FFE29A'); a(B, -0.1, h, -0.05, 0.01, 0.25, 0.01, '#9AA0A6', 0, 0, 0.4);
      break;
    case 'bookcase':
      // an open case: back, sides, top, and five shelves of books
      a(B, 0, 0, -d / 2 + 0.02, w, h, 0.04, '#5C3D22');
      for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) a(B, x, 0, 0, 0.06, h, d, '#7A5230');
      a(B, 0, h - 0.04, 0, w, 0.05, d, '#7A5230');
      for (let s = 0; s < 5; s++) {
        const y = 0.05 + s * (h - 0.12) / 5;
        a(B, 0, y, 0, w - 0.08, 0.04, d - 0.02, '#7A5230');
        let x = -w / 2 + 0.07;
        while (x < w / 2 - 0.1) {
          const bw = 0.04 + r() * 0.04, bh = 0.22 + r() * 0.12;
          if (r() < 0.9) a(B, x + bw / 2, y + 0.04, 0.02, bw, bh, d - 0.1, BOOKS[Math.floor(r() * BOOKS.length)]);
          x += bw + 0.005;
        }
      }
      break;
    case 'armchair':
      a(B, 0, 0, 0, w, 0.4, d, '#2F8F46'); a(B, 0, 0.4, -d / 2 + 0.1, w, 0.5, 0.2, '#2F8F46');
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) a(B, x, 0.4, 0, 0.16, 0.2, d, '#2F8F46');
      a(B, 0, 0.4, 0.05, w - 0.3, 0.1, d - 0.3, '#3E9A4E');
      a(C, w / 2 + 0.3, 0, -0.1, 0.06, 1.4, 0.06, '#2B2E33'); a(SHAPES.cone16, w / 2 + 0.3, 1.3, -0.1, 0.4, 0.3, 0.4, '#FFE29A');
      break;
    case 'bath':
      a(B, 0, 0, 0, w, h, d, '#FFFFFF'); a(B, 0, h - 0.12, 0, w - 0.14, 0.13, d - 0.14, '#BFE3F2');
      a(C, -w / 2 + 0.12, h, -d / 2 + 0.1, 0.05, 0.25, 0.05, '#B9C2CC'); a(O, w / 4, h + 0.02, 0, 0.12, 0.05, 0.1, '#F7F0A0');
      break;
    case 'toilet':
      a(C, 0, 0, 0.05, 0.36, 0.4, 0.4, '#FFFFFF'); a(C, 0, 0.4, 0.05, 0.42, 0.04, 0.46, '#F4F4F4'); a(B, 0, 0.4, -d / 2 + 0.1, w, 0.4, 0.18, '#FFFFFF');
      break;
    case 'basin':
      a(C, 0, 0, 0, 0.14, h - 0.1, 0.14, '#FFFFFF'); a(C, 0, h - 0.12, 0, w, 0.14, d, '#FFFFFF'); a(C, 0, h - 0.02, 0, w - 0.1, 0.03, d - 0.1, '#BFE3F2');
      a(B, 0, 1.15, -d / 2 + 0.02, 0.5, 0.65, 0.03, '#BFE3F2'); a(B, 0, 1.12, -d / 2 + 0.005, 0.56, 0.71, 0.02, '#FFFFFF');
      break;
    case 'plant':
      a(C, 0, 0, 0, 0.36, 0.35, 0.36, '#B5552E');
      for (let i = 0; i < 5; i++) a(O, (r() - 0.5) * 0.3, 0.5 + r() * (h - 0.6), (r() - 0.5) * 0.3, 0.18, 0.2, 0.18, i % 2 ? '#2F8F46' : '#3E9A4E');
      break;
    case 'coats':
      a(B, 0, 1.55, -0.1, w, 0.06, 0.06, '#8B5A2B');
      for (let i = 0; i < 3; i++) a(O, -w / 2 + 0.15 + i * (w / 3), 1.2, 0, 0.13, 0.35, 0.1, ['#C8321F', '#3B6FB6', '#E0A02A'][i]);
      for (let i = 0; i < 2; i++) a(B, -0.12 + i * 0.22, 0, 0.05, 0.12, 0.08, 0.26, '#2B2118');
      break;
    case 'wardrobe':
      a(B, 0, 0, 0, w, h, d, '#B07A45'); a(B, 0, h, 0, w + 0.04, 0.05, d + 0.04, '#8B5A2B');
      a(B, 0, 0.05, d / 2, 0.02, h - 0.1, 0.02, '#8B5A2B');
      for (const x of [-0.06, 0.06]) a(O, x, 1.05, d / 2 + 0.02, 0.03, 0.03, 0.03, '#E0A02A');
      break;
    case 'arcade':
      a(B, 0, 0, 0, w, h, d, '#3B6FB6'); a(B, 0, 0.95, d / 2 - 0.15, w - 0.1, 0.5, 0.05, '#1E1E24', 0, -0.25);
      a(B, 0, 1.0, d / 2 - 0.12, w - 0.2, 0.38, 0.02, '#7BD394', 0, -0.25); a(B, 0, 0.85, d / 2, w, 0.06, 0.2, '#2B2E33');
      a(O, -0.15, 0.95, d / 2 + 0.03, 0.04, 0.06, 0.04, '#E0302B'); a(O, 0.12, 0.93, d / 2 + 0.03, 0.04, 0.03, 0.04, '#F2C230');
      a(B, 0, h - 0.25, d / 2 + 0.01, w, 0.2, 0.02, '#F26B5B');
      break;
    case 'rug':
      a(B, 0, 0, 0, w, 0.02, d, st.rug[0]); a(B, 0, 0.005, 0, w - 0.2, 0.02, d - 0.2, st.rug[1]);
      break;
  }
}

/* ---------- the scene ---------- */

export function createHouse(canvas: HTMLCanvasElement, o: HouseOptions): HouseScene {
  const { plan } = o;
  const dec = { ...DEFAULTS, ...o.decor } as Record<FurnCat, string>;
  // your own wallpaper and floors, if you bought some
  const st: HouseStyle = {
    ...o.style,
    ...(dec.wallpaper !== DEFAULTS.wallpaper ? { wallpaper: FURN_BY[dec.wallpaper].color, stripe: '' } : {}),
    ...(dec.floor !== DEFAULTS.floor ? { wood: [FURN_BY[dec.floor].color, mix(FURN_BY[dec.floor].color, '#000000', 0.08)] as [string, string] } : {}),
  };
  const FLOORS = floorsOf(st);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !o.lowPower, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.lowPower ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#BFE3F2');
  const camera = new THREE.PerspectiveCamera(46, 1, 0.2, 140);
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#B8A88A', 1.6));
  const sun = new THREE.DirectionalLight('#FFF4DE', 1.4);
  sun.position.set(-5, 12, 8);
  scene.add(sun);
  const mat = toon();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [mat];
  const texs: THREE.Texture[] = [];
  const r = rng(plan.furn.length * 97 + plan.rooms.length);
  const B = plan.bounds;
  const W = B.x1 - B.x0;

  /* the garden outside */
  const yard = new Merge();
  yard.box(0, -0.06, 0, 80, 0.05, 80, '#8FBF6A');
  // the garden path: stepping stones, bricks or gravel
  if (st.path === 'stones') {
    yard.box(0, -0.04, B.z1 + 3.2, 1.6, 0.05, 6.4, '#D9CFC0');
    for (let i = 0; i < 6; i++) yard.box(0, -0.02, B.z1 + 0.8 + i * 1.05, 1.4, 0.03, 0.9, i % 2 ? '#CFC4B2' : '#E2D8C6');
  } else if (st.path === 'bricks') {
    yard.box(0, -0.04, B.z1 + 3.2, 1.6, 0.05, 6.4, '#9A4A32');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 3; j++) yard.box(-0.52 + j * 0.52 + (i % 2) * 0.13 - 0.06, -0.02, B.z1 + 0.3 + i * 0.4, 0.46, 0.03, 0.34, i % 3 ? '#C2603E' : '#B5553C');
  } else {
    yard.box(0, -0.035, B.z1 + 3.2, 1.7, 0.05, 6.4, '#E3D9C6');
    for (let i = 0; i < 40; i++) yard.add(SHAPES.ball, (r() - 0.5) * 1.5, -0.02, B.z1 + 0.2 + r() * 6.2, 0.08, 0.05, 0.08, r() < 0.5 ? '#CFC4B2' : '#BDB2A0');
    for (const s2 of [-1, 1]) yard.box(s2 * 0.9, -0.03, B.z1 + 3.2, 0.1, 0.08, 6.4, '#9A8C78');
  }
  yard.box(0, -0.05, B.z1 + 8.5, 80, 0.05, 3.5, '#C9C4BA');              // the pavement
  yard.box(0, -0.055, B.z1 + 13, 80, 0.05, 6, '#5A5E66');                // the road
  for (let x = -30; x <= 30; x += 4) yard.box(x, -0.03, B.z1 + 13, 2, 0.02, 0.15, '#FFFFFF');
  // along the front of the garden, with a gap for the path: a hedge, a picket fence, a low stone wall, or nothing
  const fz = B.z1 + 6.6, fx0 = 1.4, fx1 = W / 2 + 1.0;
  for (const sd of [-1, 1]) {
    const cx = sd * (fx0 + fx1) / 2, len = fx1 - fx0;
    if (st.fence === 'hedge') {
      yard.add(SHAPES.box, cx, 0, fz, len, 0.7, 0.6, '#3E8A4A');
      for (let x = fx0 + 0.3; x < fx1; x += 0.7) yard.add(SHAPES.ball, sd * x, 0.68, fz, 0.36, 0.2, 0.32, '#4A9A56');
    } else if (st.fence === 'picket') {
      for (let x = fx0; x <= fx1 + 1e-6; x += 0.3) {
        yard.box(sd * x, 0, fz, 0.09, 0.8, 0.05, st.fenceColor);
        yard.add(SHAPES.cone6, sd * x, 0.8, fz, 0.12, 0.12, 0.06, st.fenceColor);
      }
      for (const y of [0.22, 0.58]) yard.box(cx, y, fz - 0.05, len, 0.07, 0.04, mix(st.fenceColor, '#000000', 0.08));
      yard.box(sd * fx0, 0, fz, 0.16, 1.0, 0.16, st.fenceColor);
    } else if (st.fence === 'stone') {
      yard.box(cx, 0, fz, len, 0.55, 0.45, '#B9B3A8');
      yard.box(cx, 0.55, fz, len + 0.06, 0.08, 0.52, '#D6D0C4');
      for (let x = fx0 + 0.25, k = 0; x < fx1; x += 0.55, k++) yard.box(sd * x, 0.08 + (k % 2) * 0.22, fz + 0.226, 0.02, 0.2, 0.01, '#9C968B');
      yard.box(sd * fx0, 0, fz, 0.4, 0.8, 0.5, '#C9C3B8');
      yard.add(SHAPES.ball, sd * fx0, 0.85, fz, 0.2, 0.16, 0.2, '#D6D0C4');
    }
  }
  // flowers along the front of the house
  for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) yard.add(SHAPES.ball, sd * (1.6 + i * 0.9), 0.25, B.z1 + 1.2, 0.3, 0.3, 0.3, st.flowers[i % st.flowers.length]);
  // trees in the garden
  for (const t of st.trees) {
    const tx = Math.sign(t.x) * (W / 2 + 0.6 + Math.abs(t.x) * 1.4), tz = B.z1 + 3.4 + Math.abs(t.x) * 1.2;
    yard.add(SHAPES.cyl8, tx, 0, tz, 0.3, t.kind === 'pine' ? 1.0 : 1.7, 0.3, '#7A5230');
    if (t.kind === 'pine') {
      for (let k = 0; k < 3; k++) yard.add(SHAPES.cone16, tx, 0.9 + k * 0.85, tz, 2.2 - k * 0.55, 1.4, 2.2 - k * 0.55, k % 2 ? '#2F7A44' : '#2A6E3D');
    } else {
      const c = t.kind === 'blossom' ? ['#F7C8DC', '#F2A6C4', '#FFE3EE'] : ['#4A9A56', '#3E8A4A', '#5AAE5E'];
      yard.add(SHAPES.ball, tx, 2.4, tz, 1.15, 1.0, 1.15, c[0]);
      yard.add(SHAPES.ball, tx - 0.55, 2.9, tz + 0.2, 0.75, 0.65, 0.75, c[1]);
      yard.add(SHAPES.ball, tx + 0.5, 3.1, tz - 0.2, 0.7, 0.6, 0.7, c[2]);
    }
  }
  // the post box with the house number, and your car at the kerb
  yard.box(1.6, 0, B.z1 + 6.2, 0.1, 1, 0.1, '#5A3A22'); yard.box(1.6, 1, B.z1 + 6.2, 0.4, 0.3, 0.5, st.postbox);
  const carX = 3.4, carZ = B.z1 + 11.2;
  yard.add(SHAPES.box, carX, 0.25, carZ, 3.6, 0.6, 1.6, o.car); yard.add(SHAPES.box, carX - 0.2, 0.85, carZ, 2, 0.5, 1.45, o.car);
  yard.add(SHAPES.box, carX - 0.2, 0.9, carZ, 2.02, 0.35, 1.47, '#BFE3F2');
  for (const dx of [-1.1, 1.1]) for (const dz of [-0.8, 0.8]) yard.add(SHAPES.cyl12, carX + dx, 0.32, carZ + dz, 0.62, 0.22, 0.62, '#2B2118', 0, Math.PI / 2);
  const yardGeo = yard.build(); geos.push(yardGeo);
  scene.add(new THREE.Mesh(yardGeo, mat));
  const num = textSprite(o.label, { bg: '#FFFDF2', fg: '#2B2118', stroke: '#2B2118', height: 0.32, px: 44, depthTest: true });
  num.position.set(1.6, 1.65, B.z1 + 6.2);
  scene.add(num);
  texs.push((num.material as THREE.SpriteMaterial).map!); mats.push(num.material);

  /* each floor: its floors, walls, furniture and room names */
  const floorGroups: THREE.Group[] = [];
  const hole = plan.stairs?.box;
  for (let fl = 0; fl < plan.floors; fl++) {
    const g = new THREE.Group();
    const y0 = fl * FLOOR_H;
    const m = new Merge();
    // under-floor slab (the ceiling of the floor below)
    for (const rect of minus(B, fl ? hole : undefined)) m.box((rect.x0 + rect.x1) / 2, y0 - (fl ? 0.2 : 0.06), (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0, fl ? 0.2 : 0.06, rect.z1 - rect.z0, '#E8DCC8');
    for (const room of plan.rooms.filter((q) => q.floor === fl)) {
      const [c1, c2, kind] = FLOORS[room.kind];
      const tile = kind === 'tiles' ? 0.5 : kind === 'planks' ? 0.25 : 0;
      for (const rect of minus(room, fl ? hole : undefined)) {
        if (!tile) { m.box((rect.x0 + rect.x1) / 2, y0, (rect.z0 + rect.z1) / 2, rect.x1 - rect.x0, 0.02, rect.z1 - rect.z0, c1); continue; }
        if (kind === 'planks') {
          for (let z = rect.z0, k = 0; z < rect.z1 - 1e-6; z += tile, k++) m.box((rect.x0 + rect.x1) / 2, y0, z + Math.min(tile, rect.z1 - z) / 2, rect.x1 - rect.x0, 0.02, Math.min(tile, rect.z1 - z) - 0.01, k % 2 ? c1 : c2);
        } else {
          for (let x = rect.x0, i = 0; x < rect.x1 - 1e-6; x += tile, i++) for (let z = rect.z0, j = 0; z < rect.z1 - 1e-6; z += tile, j++) {
            const tw = Math.min(tile, rect.x1 - x), td = Math.min(tile, rect.z1 - z);
            m.box(x + tw / 2, y0, z + td / 2, tw, 0.02, td, (i + j) % 2 ? c1 : c2);
          }
        }
      }
    }
    // walls: tall at the back, lower at the sides, low inside and at the front so you can see in
    for (const w of plan.walls.filter((x) => x.floor === fl)) {
      const along = Math.abs(w.x1 - w.x0) > Math.abs(w.z1 - w.z0);
      const back = w.outer && along && Math.abs(w.z0 - B.z0) < 1e-6;
      const front = w.outer && along && Math.abs(w.z0 - B.z1) < 1e-6;
      const h = back ? 2.6 : w.outer ? (front ? 0.5 : 1.5) : 1.15;
      const len = along ? w.x1 - w.x0 : w.z1 - w.z0;
      const cx = (w.x0 + w.x1) / 2, cz = (w.z0 + w.z1) / 2;
      m.add(SHAPES.box, cx, y0, cz, along ? len + 0.14 : 0.14, h, along ? 0.14 : len + 0.14, w.outer ? o.wall : st.wallpaper);
      // wallpaper you bought goes on the inside of the outside walls too
      if (w.outer && dec.wallpaper !== DEFAULTS.wallpaper) {
        const inX = along ? 0 : Math.sign((B.x0 + B.x1) / 2 - cx) * 0.075, inZ = along ? Math.sign((B.z0 + B.z1) / 2 - cz) * 0.075 : 0;
        m.add(SHAPES.box, cx + inX, y0 + 0.01, cz + inZ, along ? len - 0.02 : 0.01, h - 0.02, along ? 0.01 : len - 0.02, st.wallpaper);
      }
      // a painted band along the inside walls, in some houses
      if (st.stripe && !w.outer) m.add(SHAPES.box, cx, y0 + 0.7, cz, along ? len + 0.15 : 0.16, 0.16, along ? 0.16 : len + 0.15, st.stripe);
      m.add(SHAPES.box, cx, y0 + h, cz, along ? len + 0.16 : 0.17, 0.05, along ? 0.17 : len + 0.16, o.roof);
      if (back && dec.lamp === 'lamp-fairy') for (let x = w.x0 + 0.2, k = 0; x < w.x1 - 0.1; x += 0.3, k++) m.add(SHAPES.ball, x, y0 + 2.35 - Math.abs(Math.sin(k * 0.6)) * 0.18, w.z0 + 0.12, 0.05, 0.05, 0.05, ['#F7A6C8', '#FFE29A', '#8EC9E8', '#C9F2D0', '#E8304A'][k % 5]);
      if (back) for (let x = w.x0 + 1; x < w.x1 - 0.6; x += 2.2) { m.box(x + 0.5, y0 + 1, w.z0 + 0.08, 1, 1.1, 0.03, '#BFE3F2'); m.box(x + 0.5, y0 + 1.53, w.z0 + 0.09, 1.04, 0.05, 0.03, '#FFFFFF'); m.box(x + 0.5, y0 + 1, w.z0 + 0.09, 0.05, 1.1, 0.03, '#FFFFFF'); }
    }
    for (const f of plan.furn.filter((x) => x.floor === fl)) furnInto(m, f, y0, r, o.roof, st, dec, { floor0: fl === 0 });
    const geo = m.build();
    geos.push(geo);
    g.add(new THREE.Mesh(geo, mat));
    for (const room of plan.rooms.filter((q) => q.floor === fl)) {
      const sp = textSprite(room.name, { bg: 'rgba(43,33,24,.75)', fg: '#FFFFFF', stroke: 'rgba(0,0,0,0)', height: 0.3, px: 40, depthTest: true });
      sp.position.set((room.x0 + room.x1) / 2, y0 + 1.7, (room.z0 + room.z1) / 2);
      g.add(sp);
      texs.push((sp.material as THREE.SpriteMaterial).map!); mats.push(sp.material);
    }
    floorGroups.push(g);
    scene.add(g);
  }

  /* the front of the house (only while you're outside) and the front door */
  const facade = new THREE.Group();
  {
    const m = new Merge();
    const H = plan.floors * FLOOR_H + 0.2, z = B.z1;
    m.box((B.x0 - 0.6) / 2 - 0.0, 0, z, -0.6 - B.x0, H, 0.16, o.wall);
    m.box((B.x1 + 0.6) / 2, 0, z, B.x1 - 0.6, H, 0.16, o.wall);
    m.box(0, 2.1, z, 1.2, H - 2.1, 0.16, o.wall);
    m.box(0, 2.1, z + 0.1, 1.5, 0.12, 0.1, '#FFFFFF');
    // boards or bricks across the front
    if (st.siding !== 'plain') {
      const line = mix(o.wall, '#5A3A22', st.siding === 'bricks' ? 0.3 : 0.16), step = st.siding === 'boards' ? 0.3 : 0.24;
      for (let y = step, k = 0; y < H - 0.05; y += step, k++) {
        for (const [x0, x1] of y < 2.2 ? [[B.x0, -0.6], [0.6, B.x1]] : [[B.x0, B.x1]]) {
          m.box((x0 + x1) / 2, y, z + 0.085, x1 - x0, 0.03, 0.01, line);
          if (st.siding === 'bricks') for (let x = x0 + (k % 2 ? 0.25 : 0.5); x < x1 - 0.1; x += 0.5) m.box(x, y - step, z + 0.085, 0.03, step, 0.01, line);
        }
      }
    }
    // windows in the front, two on each side of the door, on every floor
    const ww = st.window === 'tall' ? 0.8 : 1.15, wh = st.window === 'tall' ? 1.55 : 1.2;
    for (let fl = 0; fl < plan.floors; fl++) for (const x of [-W / 2 + W / 6, -W / 4 - 0.4, W / 4 + 0.4, W / 2 - W / 6]) {
      if (Math.abs(x) < 1.2) continue;
      const y = fl * FLOOR_H + (st.window === 'tall' ? 0.7 : 0.9);
      m.box(x, y - 0.06, z + 0.09, ww + 0.15, wh + 0.12, 0.03, '#FFFFFF');
      m.box(x, y, z + 0.11, ww, wh, 0.02, '#BFE3F2');
      if (st.window === 'arched') {
        m.add(SHAPES.cyl24, x, y + wh, z + 0.09, ww + 0.15, 0.03, ww + 0.15, '#FFFFFF', 0, Math.PI / 2);
        m.add(SHAPES.cyl24, x, y + wh, z + 0.11, ww, 0.02, ww, '#BFE3F2', 0, Math.PI / 2);
      }
      m.box(x, y, z + 0.12, 0.05, wh, 0.02, '#FFFFFF'); m.box(x, y + wh / 2 - 0.02, z + 0.12, ww, 0.05, 0.02, '#FFFFFF');
      if (st.shutters) for (const sd of [-1, 1]) {
        const sx = x + sd * (ww / 2 + 0.28);
        m.box(sx, y - 0.02, z + 0.1, 0.4, wh + 0.04, 0.05, st.shutters);
        for (let k = 1; k < 6; k++) m.box(sx, y + (k * wh) / 6, z + 0.13, 0.32, 0.03, 0.01, mix(st.shutters, '#000000', 0.2));
      }
      if (st.windowBoxes) {
        m.box(x, y - 0.12, z + 0.2, ww + 0.15, 0.12, 0.2, '#8B5A2B');
        for (let i = 0; i < 4; i++) m.add(SHAPES.ball, x - ww * 0.39 + i * ww * 0.26, y + 0.02, z + 0.22, 0.12, 0.1, 0.1, st.flowers[i % st.flowers.length]);
      } else m.box(x, y - 0.1, z + 0.12, ww + 0.25, 0.06, 0.12, '#FFFFFF');
    }
    // the roof: a pointed gable, a sloping hip roof, two gables side by side, or flat with plants on top
    const yR = H, rise = Math.min(3, W * 0.25), zf = z + 0.6, zb = B.z0 - 0.4, xa = B.x0 - 0.4, xb = B.x1 + 0.4;
    const roofC = o.roof, roofD = mix(o.roof, '#000000', 0.15);
    const V = (x: number, y: number, zz: number) => new THREE.Vector3(x, y, zz);
    const inside = V(0, yR, (zf + zb) / 2);
    let chimneyTop = yR + rise;
    if (st.roof === 'flat') {
      m.box(0, yR, (zf + zb) / 2, xb - xa, 0.25, zf - zb, roofD);
      for (const [cx, cz, w2, d2] of [[0, zf, xb - xa, 0.2], [0, zb, xb - xa, 0.2], [xa, (zf + zb) / 2, 0.2, zf - zb], [xb, (zf + zb) / 2, 0.2, zf - zb]] as const) m.box(cx, yR, cz, w2, 0.6, d2, roofC);
      for (let i = 0; i < 4; i++) m.add(SHAPES.ball, xa + 1.2 + i * ((xb - xa - 2.4) / 3), yR + 0.45, zf - 1.1, 0.38, 0.32, 0.38, i % 2 ? '#4A9A56' : '#3E8A4A');
      m.box(xa + 1.0, yR + 0.25, (zf + zb) / 2, 0.9, 0.5, 0.9, '#C9CED3');
      chimneyTop = yR + 0.6;
    } else if (st.roof === 'twin') {
      // two gables side by side, each over half the house
      for (const [x0, x1] of [[xa, 0], [0, xb]]) {
        const xm = (x0 + x1) / 2, r2 = rise * 0.75, inner = V(xm, yR, (zf + zb) / 2);
        m.poly([V(x0, yR, z + 0.1), V(x1, yR, z + 0.1), V(xm, yR + r2, z + 0.1)], roofC, V(xm, yR, z - 1));
        m.poly([V(x0, yR, zf), V(xm, yR + r2, zf), V(xm, yR + r2, zb), V(x0, yR, zb)], roofD, inner);
        m.poly([V(x1, yR, zf), V(xm, yR + r2, zf), V(xm, yR + r2, zb), V(x1, yR, zb)], roofC, inner);
      }
      chimneyTop = yR + rise * 0.75;
    } else if (st.roof === 'hip') {
      const i = Math.min((xb - xa) / 2, (zf - zb) / 2) * 0.8;
      const pf = V(0, yR + rise, zf - i), pb = V(0, yR + rise, zb + i);
      m.poly([V(xa, yR, zf), V(xb, yR, zf), pf], roofC, inside);
      m.poly([V(xa, yR, zb), V(xb, yR, zb), pb], roofD, inside);
      m.poly([V(xa, yR, zf), pf, pb, V(xa, yR, zb)], roofD, inside);
      m.poly([V(xb, yR, zf), pf, pb, V(xb, yR, zb)], roofC, inside);
    } else {
      m.tri({ x: B.x0 - 0.4, y: yR, z: z + 0.1 }, { x: B.x1 + 0.4, y: yR, z: z + 0.1 }, { x: 0, y: yR + rise, z: z + 0.1 }, roofC);
      m.poly([V(xa, yR, zf), V(0, yR + rise, zf), V(0, yR + rise, zb), V(xa, yR, zb)], roofD, inside);
      m.poly([V(xb, yR, zf), V(0, yR + rise, zf), V(0, yR + rise, zb), V(xb, yR, zb)], roofC, inside);
      // a round attic window in the gable
      m.add(SHAPES.cyl24, 0, yR + rise * 0.38, z + 0.1, 0.85, 0.04, 0.85, '#FFFFFF', 0, Math.PI / 2);
      m.add(SHAPES.cyl24, 0, yR + rise * 0.38, z + 0.13, 0.65, 0.03, 0.65, '#BFE3F2', 0, Math.PI / 2);
    }
    // gutters along the front
    if (st.roof !== 'flat') m.box(0, yR - 0.08, zf, xb - xa, 0.1, 0.12, '#FFFFFF');
    if (st.chimney) {
      const cx = W * 0.28 * st.chimneySide, cz = (zf + zb) / 2 - 0.4;
      m.box(cx, yR - 0.2, cz, 0.7, chimneyTop - yR + 0.9, 0.7, '#B5553C');
      m.box(cx, chimneyTop + 0.7, cz, 0.85, 0.15, 0.85, '#8C8C8C');
      for (let k = 1; k < 5; k++) m.box(cx, yR - 0.2 + k * 0.25 * (chimneyTop - yR + 0.9) / 1.25, cz + 0.36, 0.7, 0.03, 0.01, '#8E3E28');
    }
    if (st.porch) {
      // a little roof over the front door, on two white posts
      for (const sd of [-1, 1]) m.add(SHAPES.cyl12, sd * 1.15, 0, z + 1.35, 0.16, 2.5, 0.16, '#FFFFFF');
      const pz0 = z + 0.1, pz1 = z + 1.55, py = 2.5, pr = 0.65;
      m.box(0, py - 0.1, (pz0 + pz1) / 2, 2.7, 0.12, pz1 - pz0, '#FFFFFF');
      const pin = V(0, py, (pz0 + pz1) / 2 - 0.3);
      m.poly([V(-1.45, py, pz1), V(1.45, py, pz1), V(0, py + pr, pz1)], '#FFFFFF', V(0, py, pz0));
      m.poly([V(-1.5, py, pz1 + 0.05), V(0, py + pr, pz1 + 0.05), V(0, py + pr, pz0), V(-1.5, py, pz0)], roofD, pin);
      m.poly([V(1.5, py, pz1 + 0.05), V(0, py + pr, pz1 + 0.05), V(0, py + pr, pz0), V(1.5, py, pz0)], roofC, pin);
    }
    m.box(0, 0, z + 0.4, 2, 0.12, 0.8, '#C9C4BA'); // the doorstep
    m.box(0.95, 1.6, z + 0.12, 0.16, 0.2, 0.04, '#E0A02A'); // the bell
    const geo = m.build();
    geos.push(geo);
    facade.add(new THREE.Mesh(geo, mat));
    scene.add(facade);
  }
  const doorPivot = new THREE.Group();
  {
    const m = new Merge();
    m.box(0.6, 0, 0, 1.18, 2.08, 0.07, st.door);
    for (const [y, hh] of [[0.25, 0.7], [1.1, 0.75]]) m.box(0.6, y, 0.04, 0.9, hh, 0.02, mix(st.door, '#000000', 0.15));
    m.add(SHAPES.ball, 1.05, 1.0, 0.07, 0.05, 0.05, 0.05, '#E0A02A');
    m.box(0.6, 1.5, 0.045, 0.3, 0.08, 0.01, '#E0A02A');
    const geo = m.build(); geos.push(geo);
    doorPivot.add(new THREE.Mesh(geo, mat));
    doorPivot.position.set(-0.6, 0, B.z1);
    scene.add(doorPivot);
  }

  /* shadows, you, other people */
  const shadowTex = softDot(64, 0.1); texs.push(shadowTex);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }); mats.push(shadowMat);
  const shadowGeo = new THREE.PlaneGeometry(0.8, 0.8).rotateX(-Math.PI / 2); geos.push(shadowGeo);
  const me = buildYou(o.look, mat);
  geos.push(...me.geos);
  const myShadow = new THREE.Mesh(shadowGeo, shadowMat); myShadow.position.y = 0.01;
  me.group.add(myShadow);
  scene.add(me.group);
  const others = createOthers(mat);
  scene.add(others.group);
  let myBubble: THREE.Sprite | null = null, mySaid = '';

  /* state */
  let outside = o.start === 'outside';
  let floor = o.start === 'outside' ? 0 : Math.min(plan.floors - 1, o.start.floor);
  let pos: P2 = outside ? { x: 0, z: B.z1 + 1.6 } : floorOf(plan, floor).nearestWalkable({ x: (o.start as { x: number }).x, z: (o.start as { z: number }).z });
  let yaw = Math.PI;
  let y = floor * FLOOR_H;
  let move = { x: 0, z: 0 };
  let path: P2[] = [];
  let goal: Furn | null | undefined;
  let walkT = 0;
  let doorOpen = 0, doorWant = 0;
  /** a scripted walk: through the front door, or up and down the stairs */
  let script: { pts: { x: number; y: number; z: number }[]; t: number; dur: number; done: () => void } | null = null;
  let pose: 'sit' | 'lie' | null = null, poseAt: Furn | null = null;
  let last = '';
  /** walking to something on the other floor: up (or down) the stairs first, then on to this */
  let pending: SpotId | null = null;

  const showFloors = () => {
    floorGroups.forEach((g, i) => { g.visible = i <= floor || (script !== null && i === floor + 1); });
    facade.visible = outside;
  };
  showFloors();

  const walkTo = (p: P2, f?: Furn | null) => {
    if (outside || script) return false;
    const ps = floorOf(plan, floor).pathTo(pos, p);
    if (!ps.length) return false;
    path = ps; goal = f === undefined ? undefined : f;
    if (pose) setPose(null);
    return true;
  };

  const runScript = (pts: { x: number; y: number; z: number }[], speed: number, done: () => void) => {
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    script = { pts, t: 0, dur: Math.max(0.3, len / speed), done };
    path = []; goal = undefined;
    showFloors();
  };

  const setPose = (p: 'sit' | 'lie' | null) => {
    if (p && !poseAt) return;
    pose = p;
    me.group.rotation.set(0, yaw, 0);
    if (!p) {
      if (poseAt) { pos = standAt(plan, poseAt); poseAt = null; }
      return;
    }
  };

  /* camera */
  const cam = { x: pos.x, y, z: pos.z };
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

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), box3 = new THREE.Box3(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  let raf = 0, lastT = performance.now(), t = 0, dead = false;
  const frame = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    t += dt;

    let vx = 0, vz = 0;
    if (script) {
      script.t += dt;
      const k = Math.max(0, Math.min(1, script.t / script.dur));
      // along the polyline by length
      const P = script.pts;
      let total = 0;
      const seg: number[] = [];
      for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z); seg.push(l); total += l; }
      let want = k * total, i = 0;
      while (i < seg.length - 1 && want > seg[i]) { want -= seg[i]; i++; }
      const u = seg[i] ? want / seg[i] : 1;
      const a = P[i], b = P[i + 1] ?? P[i];
      const nx = a.x + (b.x - a.x) * u, nz = a.z + (b.z - a.z) * u;
      if (Math.hypot(nx - pos.x, nz - pos.z) > 1e-4) yaw = Math.atan2(nx - pos.x, nz - pos.z);
      pos = { x: nx, z: nz }; y = a.y + (b.y - a.y) * u;
      walkT += dt * 9;
      if (k >= 1) { const done = script.done; script = null; done(); showFloors(); }
    } else if (!outside && !pose) {
      if (move.x || move.z) { path = []; goal = undefined; pending = null; vx = move.x * SPEED; vz = move.z * SPEED; }
      else if (path.length) {
        const p = path[0], dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz);
        if (d < 0.06) {
          path.shift();
          if (!path.length) {
            if (goal) { const n = { x: goal.x - pos.x, z: goal.z - pos.z }; if (goal.kind !== 'frontdoor') yaw = Math.atan2(n.x, n.z); }
            const g = goal;
            goal = undefined;
            if (g && g.kind === 'stairs' && pending) api.climb();
            else if (g !== undefined) o.onArrive(g);
          }
        } else { const s = Math.min(SPEED, d / dt); vx = (dx / d) * s; vz = (dz / d) * s; }
      }
    } else if (pose && (move.x || move.z)) setPose(null);
    const moving = Math.hypot(vx, vz) > 0.05;
    if (moving) {
      pos = floorOf(plan, floor).collide({ x: pos.x + vx * dt, z: pos.z + vz * dt });
      const wantYaw = Math.atan2(vx, vz);
      yaw += Math.atan2(Math.sin(wantYaw - yaw), Math.cos(wantYaw - yaw)) * Math.min(1, dt * 12);
      walkT += dt * 9;
    } else if (!script) walkT = 0;

    // you (sitting, lying down, or on your feet)
    if (pose && poseAt) {
      const fy = poseAt.yaw;
      me.group.position.set(poseAt.x + Math.sin(fy) * (pose === 'sit' ? 0.05 : 0), floor * FLOOR_H + (pose === 'sit' ? 0.02 : 0.58), poseAt.z + Math.cos(fy) * (pose === 'sit' ? 0.05 : 0));
      me.group.rotation.set(pose === 'lie' ? -Math.PI / 2 : 0, fy + (pose === 'lie' ? Math.PI : 0), 0, 'YXZ');
      if (pose === 'lie') me.group.position.y = floor * FLOOR_H + 0.62;
      for (const l of me.legs) l.rotation.x = pose === 'sit' ? -1.4 : 0;
      for (const a of me.arms) a.rotation.x = pose === 'sit' ? -0.9 : 0;
    } else {
      me.group.position.set(pos.x, y, pos.z);
      me.group.rotation.set(0, yaw, 0);
      const swing = o.reduced ? 0 : Math.sin(walkT) * 0.55;
      me.legs[0].rotation.x = swing; me.legs[1].rotation.x = -swing;
      me.arms[0].rotation.x = -swing * 0.8; me.arms[1].rotation.x = swing * 0.8;
    }
    if (!script) y = floor * FLOOR_H;

    // the front of the house goes once you're through the door
    facade.visible = outside && !(script && pos.z < B.z1 - 0.2);
    // the front door swings
    doorOpen += (doorWant - doorOpen) * Math.min(1, dt * (o.reduced ? 30 : 5));
    doorPivot.rotation.y = doorOpen * 1.45;
    doorPivot.visible = facade.visible;

    // friends here, and you for them
    if (o.link) {
      if (!outside) o.link.report(floor, { x: pos.x, z: pos.z, yaw, moving: moving || !!script });
      const said = o.link.said();
      others.update(outside ? [] : o.link.people(floor), said, dt, o.reduced);
      others.group.position.y = floor * FLOOR_H;
      const text = said.get('me') ?? '';
      if (text !== mySaid) {
        if (myBubble) { me.group.remove(myBubble); (myBubble.material as THREE.SpriteMaterial).map?.dispose(); myBubble.material.dispose(); myBubble = null; }
        if (text) { myBubble = bubble(text); myBubble.position.y = 2.45; me.group.add(myBubble); }
        mySaid = text;
      }
    }

    // the camera
    const k = o.reduced ? 1 : Math.min(1, dt * 5);
    cam.x += (pos.x - cam.x) * k; cam.z += (pos.z - cam.z) * k; cam.y += (y - cam.y) * k;
    if (facade.visible) {
      const far = (aspect < 0.8 ? 15 : 10) + plan.floors * 2 + W * 0.25;
      camera.position.set(cam.x * 0.3 + 1.2, 1.6 + plan.floors * 1.2, B.z1 + far);
      camera.lookAt(0, 1.2 + plan.floors * 1.1, B.z1);
    } else {
      const up = aspect < 0.8 ? 8.6 : 6.9, back = aspect < 0.8 ? 6.0 : 5.6;
      camera.position.set(cam.x + 0.8, cam.y + up, cam.z + back);
      camera.lookAt(cam.x + 0.1, cam.y + 0.5, cam.z - (aspect < 0.8 ? 2 : 1.3));
    }

    // what's here
    const spot = outside || moving || script || path.length ? null : spotAt(plan, floor, pos);
    const room = outside ? undefined : roomAt(plan, floor, pos);
    const walking = moving || path.length > 0;
    const sig = `${floor}|${outside}|${spot?.id ?? ''}|${room?.id ?? ''}|${walking}|${!!script}`;
    if (sig !== last) { last = sig; o.onNear({ floor, outside, spot, room, walking, busy: !!script }); }

    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);
  const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else if (!dead) { lastT = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', onVis);

  const furnAt = (cx: number, cy: number) => {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    let best: Furn | null = null, bd = Infinity;
    const at = new THREE.Vector3();
    for (const f of plan.furn) {
      if (f.floor !== floor || !f.spot) continue;
      const b = footprint(f), y0 = floor * FLOOR_H + f.y;
      box3.min.set(b.x0 - 0.05, y0, b.z0 - 0.05); box3.max.set(b.x1 + 0.05, y0 + Math.max(0.3, f.h), b.z1 + 0.05);
      if (ray.ray.intersectBox(box3, at)) { const d = at.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = f; } }
    }
    plane.constant = -floor * FLOOR_H;
    const floorHit = ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
    return { furn: best, floor: floorHit };
  };

  const api: HouseScene = {
    setMove(x, z) { const l = Math.hypot(x, z); move = l > 1 ? { x: x / l, z: z / l } : { x, z }; },
    tap(cx, cy) {
      if (script) return;
      if (outside) { api.goIn(); return; }
      pending = null;
      const { furn, floor: p } = furnAt(cx, cy);
      if (furn) { walkTo(standAt(plan, furn), furn); return; }
      if (p) walkTo(floorOf(plan, floor).nearestWalkable(p));
    },
    walkToSpot(spot) {
      if (outside) return false;
      const all = plan.furn.filter((f) => f.spot === spot);
      const here = all.filter((f) => f.floor === floor);
      pending = null;
      if (!here.length && all.length && plan.stairs) {
        // it's on the other floor: walk to the stairs, up (or down) them, and on from there
        const st = plan.furn.find((f) => f.kind === 'stairs' && f.floor === floor);
        if (!st) return false;
        const d = standAt(plan, st);
        if (Math.hypot(d.x - pos.x, d.z - pos.z) < 0.2) { pending = spot; api.climb(); return true; }
        if (!walkTo(d, st)) return false;
        pending = spot;
        return true;
      }
      let best: Furn | null = null, bd = Infinity;
      for (const f of here) { const s = standAt(plan, f), d = Math.hypot(s.x - pos.x, s.z - pos.z); if (d < bd) { bd = d; best = f; } }
      return !!best && walkTo(standAt(plan, best), best);
    },
    goIn() {
      if (!outside || script) return;
      doorWant = 1;
      const inside = plan.inside;
      runScript([{ x: pos.x, y: 0, z: pos.z }, { x: 0, y: 0, z: B.z1 + 0.6 }, { x: 0, y: 0, z: B.z1 - 0.4 }, { x: inside.x, y: 0, z: inside.z - 0.4 }], 1.6, () => {
        outside = false; yaw = Math.PI; doorWant = 0;
        pos = floorOf(plan, 0).nearestWalkable({ x: inside.x, z: inside.z - 0.4 });
      });
      // the door opens first, then in you go
      script!.t = o.reduced ? 0 : -0.5;
    },
    climb() {
      const st = plan.stairs;
      if (!st || script) return;
      const cx = (st.box.x0 + st.box.x1) / 2;
      if (pose) setPose(null);
      const then = () => { const p = pending; pending = null; if (p) setTimeout(() => { if (!dead) api.walkToSpot(p); }, 0); };
      if (floor === 0) {
        runScript([{ x: pos.x, y: 0, z: pos.z }, { x: cx, y: 0, z: st.box.z1 + 0.1 }, { x: cx, y: FLOOR_H, z: st.box.z0 - 0.05 }, { x: st.top.x, y: FLOOR_H, z: st.top.z }], 1.8, () => { floor = 1; pos = st.top; yaw = Math.PI; then(); });
      } else {
        floor = 1;
        runScript([{ x: pos.x, y: FLOOR_H, z: pos.z }, { x: cx, y: FLOOR_H, z: st.box.z0 - 0.05 }, { x: cx, y: 0, z: st.box.z1 + 0.1 }, { x: st.bottom.x, y: 0, z: st.bottom.z }], 1.8, () => { floor = 0; pos = st.bottom; yaw = 0; then(); });
      }
    },
    pose(p) {
      if (p) {
        const f = spotAt(plan, floor, pos);
        if (!f) return;
        poseAt = f;
      }
      setPose(p);
    },
    where: () => ({ floor, x: pos.x, z: pos.z, outside }),
    resize,
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      others.dispose();
      if (myBubble) { (myBubble.material as THREE.SpriteMaterial).map?.dispose(); myBubble.material.dispose(); }
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const tx of texs) tx.dispose();
      renderer.dispose();
    },
  };
  return api;
}

