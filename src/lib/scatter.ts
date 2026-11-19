import { ING_BY, RT } from '../data/ingredients';
import { r2, rnd3, type Rnd } from './svg';
import type { PlacedPiece } from './types';

export interface Pt { x: number; y: number }

/** Pulls a point back inside a circle of radius `max` (unit space). */
export function clampUnit(x: number, y: number, max = 1): Pt {
  const d = Math.hypot(x, y);
  if (d <= max) return { x, y };
  return { x: (x / d) * max, y: (y / d) * max };
}

/**
 * Best-candidate (Mitchell) sampling: a cheap Poisson-disc approximation so pieces
 * don't pile up. With a `center`, points cluster around the drop point; without, they
 * spread over the whole sauce area. Every point stays inside the unit circle.
 */
export function scatter(n: number, center: Pt | null, spread: number, existing: Pt[], minD: number, rnd: Rnd): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    let best: Pt = { x: 0, y: 0 };
    let bestD = -1;
    for (let k = 0; k < 26; k++) {
      const a = rnd() * Math.PI * 2;
      let x: number;
      let y: number;
      if (center) {
        const r = Math.sqrt(rnd()) * spread;
        x = center.x + Math.cos(a) * r;
        y = center.y + Math.sin(a) * r;
      } else {
        const r = Math.sqrt(rnd());
        x = Math.cos(a) * r;
        y = Math.sin(a) * r;
      }
      ({ x, y } = clampUnit(x, y));
      let d = 9;
      for (const p of pts) d = Math.min(d, Math.hypot(p.x - x, p.y - y));
      for (let e = 0; e < existing.length && e < 240; e++) d = Math.min(d, Math.hypot(existing[e].x - x, existing[e].y - y) * 1.5);
      if (d > bestD) {
        bestD = d;
        best = { x, y };
      }
      if (d > minD * 1.6) break;
    }
    pts.push(best);
  }
  return pts;
}

let uidCounter = 0;
export function uid(prefix: string): string {
  uidCounter++;
  return prefix + Date.now().toString(36) + uidCounter.toString(36);
}

/** Creates one portion of an ingredient as a set of scattered pieces. */
export function makePortion(id: string, point: Pt | null, existing: PlacedPiece[], rnd: Rnd): PlacedPiece[] {
  const ing = ING_BY[id];
  const portionId = uid('po');
  const sameLayer = existing.filter((p) => ING_BY[p.ingredientId].layer === ing.layer);
  const pts = scatter(ing.n, point, point ? 0.34 + ing.n * 0.012 : 0, sameLayer, ing.minD, rnd);
  return pts.map((pt, i) => ({
    id: uid('pc'),
    ingredientId: id,
    portionId,
    x: rnd3(pt.x),
    y: rnd3(pt.y),
    rotation: Math.round(rnd() * 360),
    scale: r2(0.85 + rnd() * 0.3),
    delay: i * 28,
  }));
}

export function buildPieces(tops: string[], rnd: Rnd = Math.random): PlacedPiece[] {
  let pieces: PlacedPiece[] = [];
  for (const id of tops) pieces = pieces.concat(makePortion(id, null, pieces, rnd));
  return pieces;
}

export const pieceTf = (p: Pick<PlacedPiece, 'x' | 'y' | 'rotation' | 'scale'>, s = 1) =>
  `translate(${r2(p.x * RT * s)} ${r2(p.y * RT * s)}) rotate(${p.rotation}) scale(${p.scale})`;

export const sortByLayer = (pieces: PlacedPiece[]) =>
  pieces.slice().sort((a, b) => ING_BY[a.ingredientId].layer - ING_BY[b.ingredientId].layer);
