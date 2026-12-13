// Furniture from Snug Harbour Homes in 3D, drawn in place of what the house came with (in the same space, so the
// walking and the "use" spots stay the same). The catalogue is game/furniture.ts; the house is house3d.ts.

import type * as THREE from 'three';
import type { FurnCat } from '../../game/furniture';
import { FURN_BY } from '../../game/furniture';
import type { Furn } from '../../game/home';
import { SHAPES, mix } from '../drive/three/kit';

/** Adds a shape in a piece of furniture's own frame (front +z, centred, base on its floor). */
export type Put = (g: THREE.BufferGeometry, lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, color: string, rot?: number, rx?: number, rz?: number) => unknown;

/** Lights you bought, next to things: a tall lamp beside the living-room sofa, a lava lamp on the TV stand. */
export function extras(a: Put, f: Furn, dec: Record<FurnCat, string>) {
  const C = SHAPES.cyl12;
  if (f.kind === 'sofa' && f.room.startsWith('living') && dec.lamp === 'lamp-floor') {
    a(C, f.w / 2 + 0.3, 0, -0.15, 0.3, 0.04, 0.3, '#2B2E33'); a(C, f.w / 2 + 0.3, 0, -0.15, 0.05, 1.55, 0.05, '#2B2E33');
    a(SHAPES.cone16, f.w / 2 + 0.3, 1.45, -0.15, 0.5, 0.36, 0.5, '#FFE29A'); a(SHAPES.ball, f.w / 2 + 0.3, 1.5, -0.15, 0.1, 0.1, 0.1, '#FFFDF2');
  }
  if (f.kind === 'tv' && dec.lamp === 'lamp-lava') {
    const x = -f.w / 2 + 0.15;
    a(C, x, 0.5, 0.05, 0.14, 0.08, 0.14, '#B9C2CC'); a(C, x, 0.58, 0.05, 0.12, 0.3, 0.12, '#F26B9B');
    for (const [y, s] of [[0.66, 0.04], [0.76, 0.05], [0.8, 0.03]]) a(SHAPES.ball, x + (y - 0.7) * 0.2, y, 0.05, s, s * 1.3, s, '#FFE29A');
    a(SHAPES.cone16, x, 0.88, 0.05, 0.12, 0.08, 0.12, '#B9C2CC');
  }
}

/** Draws one bought thing. False if it's not one this knows (then the house's own is drawn). */
export function drawBought(a: Put, f: Furn, id: string): boolean {
  const B = SHAPES.box, C = SHAPES.cyl12, O = SHAPES.ball, D = SHAPES.cyl24;
  const { w, d } = f;
  switch (id) {
    /* beds */
    case 'bed-canopy':
      a(B, 0, 0, 0, w + 0.06, 0.3, d, '#FFFFFF'); a(B, 0, 0.3, 0.02, w - 0.04, 0.2, d - 0.1, '#FFFFFF');
      a(B, 0, 0.5, 0.25, w, 0.09, d * 0.65, '#F7A6C8');
      for (const x of [-w / 4, w / 4]) a(B, x, 0.5, -d / 2 + 0.3, 0.55, 0.14, 0.32, '#FFF0F6');
      for (const x of [-w / 2, w / 2]) for (const z of [-d / 2 + 0.04, d / 2 - 0.04]) { a(C, x, 0, z, 0.08, 2.1, 0.08, '#FFFFFF'); a(O, x, 2.12, z, 0.07, 0.07, 0.07, '#FFD45C'); }
      a(B, 0, 2.02, 0, w + 0.1, 0.06, d, '#FFFFFF');
      for (const x of [-w / 2, w / 2]) a(B, x, 1.0, 0, 0.03, 1.0, d - 0.1, '#F7C8DC');
      a(B, 0, 1.0, -d / 2 + 0.04, w, 1.0, 0.03, '#F7C8DC');
      return true;
    case 'bed-car':
      a(B, 0, 0.12, 0, w + 0.1, 0.4, d, '#E0302B'); a(B, 0, 0.52, d / 2 - 0.25, w + 0.1, 0.2, 0.5, '#E0302B');
      a(B, 0, 0.52, -d / 2 + 0.1, w + 0.1, 0.35, 0.2, '#C42A24'); a(B, 0, 0.87, -d / 2 + 0.1, w + 0.3, 0.06, 0.25, '#2B2E33');
      a(B, 0, 0.52, -0.1, w - 0.2, 0.15, d - 0.8, '#FFFFFF'); a(B, 0, 0.67, 0.05, w - 0.2, 0.06, d * 0.45, '#3B6FB6');
      a(B, 0, 0.67, -d / 2 + 0.45, 0.5, 0.1, 0.28, '#F4F4F4');
      for (const x of [-w / 2 - 0.05, w / 2 + 0.05]) for (const z of [-d / 2 + 0.4, d / 2 - 0.4]) {
        a(C, x - 0.09, 0.25, z, 0.5, 0.18, 0.5, '#1E1E24', 0, 0, Math.PI / 2);
        a(C, x - 0.1, 0.25, z, 0.22, 0.2, 0.22, '#C9CED3', 0, 0, Math.PI / 2);
      }
      a(D, 0, 0.53, d / 2 - 0.02, 0.36, 0.02, 0.36, '#FFFFFF', 0, Math.PI / 2);
      a(B, 0, 0.62, d / 2 + 0.01, 0.06, 0.18, 0.02, '#1E1E24');
      a(O, -w / 2 + 0.2, 0.4, d / 2 + 0.01, 0.1, 0.07, 0.03, '#FFE29A'); a(O, w / 2 - 0.2, 0.4, d / 2 + 0.01, 0.1, 0.07, 0.03, '#FFE29A');
      return true;
    case 'bed-cloud':
      a(B, 0, 0, 0, w, 0.35, d, '#FFFFFF'); a(B, 0, 0.35, 0.25, w - 0.1, 0.08, d * 0.6, '#BFE3F2');
      for (let i = 0; i < 7; i++) for (const sx of [-1, 1]) a(O, sx * (w / 2), 0.32, -d / 2 + 0.15 + i * ((d - 0.3) / 6), 0.2, 0.18, 0.2, '#FFFFFF');
      for (let i = 0; i < 5; i++) a(O, -w / 2 + 0.15 + i * ((w - 0.3) / 4), 0.55 + (i % 2) * 0.12, -d / 2 + 0.12, 0.28, 0.26, 0.2, '#FFFFFF');
      a(B, 0, 0.42, -d / 2 + 0.4, 0.7, 0.14, 0.32, '#F4F4F4');
      return true;
    case 'bed-log':
      a(B, 0, 0.1, 0, w, 0.3, d - 0.1, '#A0652A'); a(B, 0, 0.4, 0.02, w - 0.1, 0.18, d - 0.2, '#FFFFFF');
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) a(B, -w / 2 + 0.05 + ((w - 0.1) * (i + 0.5)) / 4, 0.58, 0.25 - d * 0.3 + ((d * 0.6) * (j + 0.5)) / 4, (w - 0.1) / 4, 0.07, (d * 0.6) / 4, (i + j) % 2 ? '#C8321F' : '#2F8F46');
      for (const x of [-w / 2, w / 2]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) a(C, x, 0, z, 0.16, z < 0 ? 1.15 : 0.7, 0.16, '#7A5230');
      for (const y of [0.55, 0.8, 1.02]) a(C, w / 2, y, -d / 2 + 0.06, 0.12, w, 0.12, '#8B5A2B', 0, 0, Math.PI / 2);
      a(B, 0, 0.58, -d / 2 + 0.35, 0.6, 0.14, 0.3, '#F4F4F4');
      return true;
    /* sofas */
    case 'sofa-velvet': case 'sofa-leather': case 'sofa-sunny': {
      const col = FURN_BY[id].color, hi = mix(col, '#FFFFFF', id === 'sofa-sunny' ? 0.6 : 0.2);
      const fat = id === 'sofa-leather' ? 0.3 : 0.2;
      a(B, 0, 0.08, 0, w, 0.36, d, col); a(B, 0, 0.44, -d / 2 + 0.13, w, 0.46, 0.26, col);
      for (const x of [-w / 2 + fat / 2, w / 2 - fat / 2]) a(B, x, 0.44, 0, fat, id === 'sofa-leather' ? 0.3 : 0.22, d, col);
      for (const x of [-w / 4, w / 4]) a(B, x, 0.44, 0.06, w / 2 - fat - 0.04, 0.12, d - 0.32, hi);
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) for (const z of [-d / 2 + 0.1, d / 2 - 0.1]) a(C, x, 0, z, 0.08, 0.08, 0.08, '#2B2118');
      if (id === 'sofa-velvet') for (let i = 0; i < 6; i++) a(O, -w / 2 + 0.35 + i * ((w - 0.7) / 5), 0.72, -d / 2 + 0.27, 0.03, 0.03, 0.02, '#FFD45C');
      a(B, -w / 4, 0.56, -d / 2 + 0.32, 0.35, 0.3, 0.12, id === 'sofa-sunny' ? '#FFFFFF' : '#FFE29A', 0.2);
      return true;
    }
    case 'sofa-beanbags':
      for (const [x, c] of [[-w / 3, '#E0508A'], [0, '#3BA7C9'], [w / 3, '#F2C230']] as const) {
        a(O, x, 0.28, 0, w / 7, 0.3, d / 2.4, c);
        a(O, x, 0.5, -d / 5, w / 9, 0.22, d / 4, mix(c, '#000000', 0.1));
      }
      return true;
    /* reading chairs (with the reading lamp beside them) */
    case 'armchair-egg':
      a(C, 0, 0, 0, 0.5, 0.1, 0.5, '#B9C2CC'); a(C, 0, 0.1, 0, 0.08, 0.25, 0.08, '#B9C2CC');
      a(O, 0, 0.8, -0.05, 0.45, 0.5, 0.42, '#F4F4F4'); a(O, 0, 0.75, 0.12, 0.34, 0.38, 0.28, '#E0508A');
      a(C, w / 2 + 0.3, 0, -0.1, 0.06, 1.4, 0.06, '#2B2E33'); a(SHAPES.cone16, w / 2 + 0.3, 1.3, -0.1, 0.4, 0.3, 0.4, '#FFE29A');
      return true;
    case 'armchair-rocker':
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) { a(B, x, 0, 0, 0.05, 0.06, d + 0.3, '#8B5A2B'); a(B, x, 0.06, 0, 0.05, 0.36, 0.05, '#8B5A2B'); a(B, x, 0.06, -d / 2 + 0.06, 0.05, 1.0, 0.05, '#8B5A2B'); }
      a(B, 0, 0.42, 0.02, w, 0.06, d - 0.1, '#B07A45'); a(B, 0, 0.48, 0.02, w - 0.14, 0.08, d - 0.24, '#C8321F');
      for (let i = 0; i < 4; i++) a(B, -w / 2 + 0.15 + i * ((w - 0.3) / 3), 0.5, -d / 2 + 0.06, 0.06, 0.55, 0.04, '#B07A45');
      a(B, 0, 1.0, -d / 2 + 0.06, w, 0.08, 0.06, '#8B5A2B');
      a(C, w / 2 + 0.3, 0, -0.1, 0.06, 1.4, 0.06, '#2B2E33'); a(SHAPES.cone16, w / 2 + 0.3, 1.3, -0.1, 0.4, 0.3, 0.4, '#FFE29A');
      return true;
    /* rugs */
    case 'rug-round': {
      const R = Math.min(w, d);
      a(D, 0, 0.01, 0, R, 0.02, R, '#3B6FB6'); a(D, 0, 0.016, 0, R * 0.7, 0.02, R * 0.7, '#8EC9E8'); a(D, 0, 0.022, 0, R * 0.35, 0.02, R * 0.35, '#FFFFFF');
      return true;
    }
    case 'rug-rainbow': {
      const cs = ['#E8304A', '#F28C1E', '#F2C230', '#5AAE5E', '#3B6FB6', '#7D3F98'];
      cs.forEach((c, i) => a(B, 0, 0.012, -d / 2 + (i + 0.5) * (d / cs.length), w, 0.02, d / cs.length, c));
      return true;
    }
    case 'rug-pizza': {
      const R = Math.min(w, d);
      a(D, 0, 0.01, 0, R, 0.02, R, '#D9A066'); a(D, 0, 0.016, 0, R * 0.86, 0.02, R * 0.86, '#C8321F'); a(D, 0, 0.022, 0, R * 0.8, 0.02, R * 0.8, '#FFD45C');
      for (let i = 0; i < 7; i++) { const t = (i / 7) * Math.PI * 2, rr = R * (i % 2 ? 0.18 : 0.3); a(C, Math.cos(t) * rr, 0.028, Math.sin(t) * rr, R * 0.14, 0.02, R * 0.14, '#A33224'); }
      a(C, 0, 0.028, 0, R * 0.14, 0.02, R * 0.14, '#A33224');
      return true;
    }
    /* TVs */
    case 'tv-big':
      a(B, 0, 0, 0, w, 0.45, d, '#2B2E33'); a(B, 0, 0.45, -0.06, w * 1.15, 0.85, 0.05, '#1E1E24');
      a(B, 0, 0.5, -0.03, w * 1.08, 0.75, 0.02, '#3BA7C9');
      a(O, -0.3, 0.9, -0.01, 0.2, 0.2, 0.01, '#FFE29A'); a(O, 0.25, 0.75, -0.01, 0.16, 0.16, 0.01, '#7BD394'); a(B, 0.1, 0.6, -0.01, 0.6, 0.06, 0.01, '#F26B5B');
      a(B, 0.4, 0.45, 0.1, 0.25, 0.05, 0.16, '#F4F4F4'); a(B, -0.4, 0.45, 0.12, 0.25, 0.05, 0.16, '#3B3B44');
      return true;
    case 'tv-retro':
      a(B, 0, 0, 0, w, 0.5, d, '#6B4A3A');
      a(B, 0.1, 0.5, -0.02, 0.8, 0.6, 0.42, '#A0652A'); a(B, 0.05, 0.58, 0.19, 0.56, 0.44, 0.02, '#7FA89A');
      for (const y of [0.9, 0.72]) a(C, 0.42, y, 0.19, 0.08, 0.03, 0.08, '#2B2118', 0, Math.PI / 2);
      for (const sd of [-1, 1]) a(C, 0.1 + sd * 0.12, 1.1, 0, 0.02, 0.5, 0.02, '#9AA0A6', 0, 0, sd * 0.5);
      return true;
    /* plants */
    case 'plant-palm':
      a(C, 0, 0, 0, 0.4, 0.35, 0.4, '#E8B45A'); a(C, 0, 0.35, 0, 0.08, 1.0, 0.08, '#8B5A2B');
      for (let i = 0; i < 6; i++) { const t = (i / 6) * Math.PI * 2; a(B, Math.cos(t) * 0.25, 1.3, Math.sin(t) * 0.25, 0.5, 0.03, 0.12, i % 2 ? '#3E9A4E' : '#2F8F46', -t, 0, -0.5); }
      return true;
    case 'plant-cactus':
      a(C, 0, 0, 0, 0.36, 0.3, 0.36, '#B5552E'); a(C, 0, 0.3, 0, 0.2, 0.7, 0.2, '#5AAE5E');
      a(C, 0.2, 0.55, 0, 0.1, 0.28, 0.1, '#5AAE5E'); a(C, 0.1, 0.55, 0, 0.12, 0.08, 0.1, '#5AAE5E');
      a(C, -0.2, 0.45, 0, 0.1, 0.22, 0.1, '#5AAE5E'); a(C, -0.1, 0.45, 0, 0.12, 0.08, 0.1, '#5AAE5E');
      a(O, 0, 1.02, 0, 0.06, 0.05, 0.06, '#F26B9B');
      return true;
    case 'plant-sunflowers':
      a(C, 0, 0, 0, 0.36, 0.35, 0.36, '#3B6FB6');
      for (const [x, z, hh] of [[-0.08, 0, 1.1], [0.1, 0.05, 1.3], [0, -0.1, 0.95]]) {
        a(C, x, 0.35, z, 0.03, hh - 0.35, 0.03, '#2F8F46'); a(O, x, hh, z + 0.06, 0.14, 0.14, 0.05, '#F2C230'); a(O, x, hh, z + 0.09, 0.06, 0.06, 0.03, '#6B3A1E');
      }
      return true;
  }
  return false;
}
