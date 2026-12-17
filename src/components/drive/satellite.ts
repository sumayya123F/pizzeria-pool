// The satellite look for the top-down drive (render2d.ts): the town as if photographed from above.
// Textured grass and fields, asphalt roads with worn, faded markings, pitched roofs with ridges, tree canopies,
// and every shadow falling the same way (the sun is in the north-west, up and to the left).
//
// Painting all that texture is slow, so the town is painted once into square tiles (offscreen canvases) as the
// camera reaches them, and each frame only copies the tiles it can see. Everything that moves is drawn on top.

import { planFor } from '../../game/home';
import { TOWN, carParkLot, footCorners, type Footprint, type House, type Pt, type Rect, type Shop, type Tree } from '../../game/drive';
import { inSea, projectOn, roadSD } from '../../game/drive';
import { seeded } from '../../lib/svg';
import { FONT, LAMPS, bayBox, bayPt, guardRails, inFootFrame, mixHex, offset, rr, trimmed } from './paint2d';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** Which way shadows fall (map units per unit of height): down and to the right. */
export const SUN = { x: 0.6, y: 0.8 };
/** Towards the light, for shading roof slopes. */
const LIGHT = { x: -0.6, y: -0.8 };

/** Satellite colours: duller and earthier than the toy town. */
const SAT = {
  grass: '#6E8C45', grassDark: '#55703A', grassLight: '#8AA65A', meadow: '#7E9C4C',
  walk: '#B6B2A7', kerb: '#8C8981', road: '#56595C', highway: '#4D5053', shoulder: '#8E8A79',
  mark: 'rgba(238,234,220,.58)', water: '#2C5E66', waterDeep: '#1C4450', shore: '#8E8564',
  sea: '#285E78', sand: '#CDBB8E', sign: '#25508F',
  tree: '#3F6A2D', pine: '#2E5134', bush: '#577B37', fruit: '#4B7533',
  shadow: 'rgba(16,22,10,.36)',
};
/** Roof colours: terracotta, slate, brown, grey, red-brown, a little of each house's own colour mixed in. */
const ROOFS = ['#A4573F', '#545A60', '#6F5240', '#7C7E80', '#8B4334', '#9A7A5C', '#5E6670'];

// ---------------------------------------------------------------------------------------------------------------
// Small helpers

/** A number from a grid position: the same every time, so neighbouring tiles agree. */
function hash(x: number, y: number, k = 0): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(k | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return (h ^ (h >>> 16)) >>> 0;
}
const rndAt = (x: number, y: number, k = 0) => seeded(hash(Math.round(x), Math.round(y), k));

const hits = (a: Rect, b: Rect, pad = 0) => a.x + a.w > b.x - pad && a.x < b.x + b.w + pad && a.y + a.h > b.y - pad && a.y < b.y + b.h + pad;
const ptIn = (p: Pt, r: Rect, pad: number) => p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;
function footBox(f: Footprint, pad = 0): Rect {
  const c = footCorners(f, pad), xs = c.map((p) => p.x), ys = c.map((p) => p.y);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
function line(ctx: Ctx, pts: Pt[]) {
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}
function poly(ctx: Ctx, pts: Pt[]) {
  ctx.beginPath(); line(ctx, pts); ctx.closePath();
}
/** The convex hull of some points (for a building and its shadow together). */
function hull(ps: Pt[]): Pt[] {
  const p = [...ps].sort((a, b) => a.x - b.x || a.y - b.y);
  const cr = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lo: Pt[] = [], up: Pt[] = [];
  for (const q of p) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return [...lo.slice(0, -1), ...up.slice(0, -1)];
}
/** A soft round blob: `color` at the middle fading out. */
function blob(ctx: Ctx, x: number, y: number, r: number, color: string, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a)); g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}
function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
/** A colour lit by the sun (k from -1, facing away, to 1, facing it). */
const lit = (c: string, k: number) => (k >= 0 ? mixHex(c, '#FFF6E0', 0.2 * k) : mixHex(c, '#000000', 0.32 * -k));

// ---------------------------------------------------------------------------------------------------------------
// Grain: small tiles of speckles used as repeating patterns (made once)

let GRAIN: Record<'grass' | 'tar' | 'roof', HTMLCanvasElement> | null = null;
function grains() {
  if (GRAIN) return GRAIN;
  const make = (seed: number, dark: [number, number, number], light: [number, number, number], amount: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = 96;
    const g = c.getContext('2d')!;
    const img = g.createImageData(96, 96), d = img.data, r = seeded(seed);
    for (let i = 0; i < d.length; i += 4) {
      const v = r(), col = v < 0.5 ? dark : light;
      const a = Math.pow(Math.abs(v - 0.5) * 2, 2.2) * amount;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = Math.round(a * 255);
    }
    g.putImageData(img, 0, 0);
    return c;
  };
  return (GRAIN = {
    grass: make(11, [30, 46, 16], [176, 196, 120], 0.55),
    tar: make(23, [20, 20, 22], [200, 198, 190], 0.32),
    roof: make(37, [0, 0, 0], [255, 255, 255], 0.16),
  });
}
/** A grain pattern anchored to the map (so it lines up across tiles), `size` map units per speckle. */
function grain(ctx: Ctx, kind: 'grass' | 'tar' | 'roof', size: number): CanvasPattern | string {
  const p = ctx.createPattern(grains()[kind], 'repeat');
  if (!p) return 'rgba(0,0,0,0)';
  try { p.setTransform?.(new DOMMatrix([size, 0, 0, size, 0, 0])); } catch { /* older browsers: 1 unit per speckle */ }
  return p;
}

// ---------------------------------------------------------------------------------------------------------------
// Farmland round the edge of town: fields in a grid wherever there's open country (worked out once)

interface Field { x: number; y: number; w: number; h: number; color: string; a: number; gap: number }
let FIELDS: Field[] | null = null;
function fields(): Field[] {
  if (FIELDS) return FIELDS;
  const T = TOWN, out: Field[] = [], S = 200;
  const blocked = (p: Pt) =>
    roadSD(T, p.x, p.y).d < 55 ||
    T.solids.some((f) => Math.hypot(f.cx - p.x, f.cy - p.y) < Math.max(f.hw, f.hd) + 70) ||
    T.park.some((c) => Math.hypot(c.x - p.x, c.y - p.y) < c.r + 40) ||
    Math.hypot((p.x - T.field.x) / (T.field.rx + 50), (p.y - T.field.y) / (T.field.ry + 50)) < 1 ||
    ptIn(p, T.orchard, 40) || Math.hypot(p.x - T.carPark.cx, p.y - T.carPark.cy) < 120 ||
    inSea(p, T) || projectOn(T.coast, p).d < 90 || T.tails.some((t) => projectOn(t, p).d < 120);
  for (let y = -350; y < T.h + 350; y += S) for (let x = -350; x < T.w + 350; x += S) {
    const r = rndAt(x, y, 5);
    if (r() < 0.25) continue;
    let ok = true;
    for (let j = 0; j <= 4 && ok; j++) for (let i = 0; i <= 4 && ok; i++) if (blocked({ x: x + (S * i) / 4, y: y + (S * j) / 4 })) ok = false;
    if (!ok) continue;
    const ins = () => 6 + r() * 14;
    const l = ins(), t = ins(), rt = ins(), b = ins();
    const color = ['#9C9A5A', '#5F7D3A', '#87724F', '#7D9447', '#A8A46A'][Math.floor(r() * 5)];
    out.push({ x: x + l, y: y + t, w: S - l - rt, h: S - t - b, color, a: r() < 0.5 ? 0 : Math.PI / 2, gap: 6 + Math.floor(r() * 4) });
  }
  return (FIELDS = out);
}

// ---------------------------------------------------------------------------------------------------------------
// The ground

function paintGround(ctx: Ctx, r: Rect) {
  const T = TOWN;
  ctx.fillStyle = SAT.grass;
  ctx.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
  // fields, with rows ploughed or mown across them and a darker hedge round the edge
  for (const f of fields()) {
    if (!hits(f, r, 4)) continue;
    ctx.fillStyle = f.color; ctx.fillRect(f.x, f.y, f.w, f.h);
    ctx.save(); ctx.beginPath(); ctx.rect(f.x, f.y, f.w, f.h); ctx.clip();
    ctx.strokeStyle = 'rgba(30,36,14,.22)'; ctx.lineWidth = f.gap * 0.45;
    ctx.beginPath();
    if (f.a === 0) for (let y = f.y + f.gap / 2; y < f.y + f.h; y += f.gap) { ctx.moveTo(f.x, y); ctx.lineTo(f.x + f.w, y); }
    else for (let x = f.x + f.gap / 2; x < f.x + f.w; x += f.gap) { ctx.moveTo(x, f.y); ctx.lineTo(x, f.y + f.h); }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(40,58,24,.5)'; ctx.lineWidth = 4; ctx.strokeRect(f.x, f.y, f.w, f.h);
  }
  // soft lighter and darker patches, so the grass isn't one flat colour
  const C = 80;
  for (let gy = Math.floor((r.y - 90) / C); gy <= Math.floor((r.y + r.h + 90) / C); gy++) {
    for (let gx = Math.floor((r.x - 90) / C); gx <= Math.floor((r.x + r.w + 90) / C); gx++) {
      const q = rndAt(gx, gy, 1);
      for (let k = 0; k < 2; k++) {
        const x = (gx + q()) * C, y = (gy + q()) * C, rad = 26 + q() * 56;
        blob(ctx, x, y, rad, q() < 0.55 ? SAT.grassDark : SAT.grassLight, 0.16 + q() * 0.2);
      }
    }
  }
  ctx.fillStyle = grain(ctx, 'grass', 0.7);
  ctx.fillRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
  // the beach, then the sea: shallow and lighter near the sand, with a line of surf
  if (T.sea.length) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.strokeStyle = SAT.sand; ctx.lineWidth = 110; ctx.beginPath(); line(ctx, T.coast); ctx.stroke();
    ctx.save();
    poly(ctx, T.sea); ctx.fillStyle = SAT.sea; ctx.fill(); ctx.clip();
    ctx.strokeStyle = 'rgba(110,170,180,.45)'; ctx.lineWidth = 90; ctx.beginPath(); line(ctx, T.coast); ctx.stroke();
    ctx.strokeStyle = 'rgba(80,150,170,.35)'; ctx.lineWidth = 36; ctx.beginPath(); line(ctx, T.coast); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,244,240,.55)'; ctx.lineWidth = 3; ctx.setLineDash([26, 18]);
    ctx.beginPath(); line(ctx, T.coast.map((p) => ({ x: p.x - 6, y: p.y + 8 }))); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  // the orchard: rows of bare earth under the fruit trees
  const O = T.orchard;
  if (hits(O, r, 20)) {
    ctx.fillStyle = 'rgba(110,104,60,.45)'; rr(ctx, O.x, O.y, O.w, O.h, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(122,96,62,.45)'; ctx.lineWidth = 16;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) { const y = O.y + 28 + k * 48; ctx.moveTo(O.x + 10, y); ctx.lineTo(O.x + O.w - 10, y); }
    ctx.stroke();
  }
  // the school field: a running track round a mown pitch
  const F = T.field;
  if (hits({ x: F.x - F.rx, y: F.y - F.ry, w: F.rx * 2, h: F.ry * 2 }, r, 10)) {
    ctx.fillStyle = '#A65B47'; ctx.beginPath(); ctx.ellipse(F.x, F.y, F.rx, F.ry, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1;
    for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.ellipse(F.x, F.y, F.rx - k * 4, F.ry - k * 4, 0, 0, TAU); ctx.stroke(); }
    ctx.save();
    ctx.beginPath(); ctx.ellipse(F.x, F.y, F.rx - 16, F.ry - 16, 0, 0, TAU); ctx.clip();
    ctx.fillStyle = '#5E8A3A'; ctx.fillRect(F.x - F.rx, F.y - F.ry, F.rx * 2, F.ry * 2);
    ctx.fillStyle = 'rgba(190,220,140,.14)';
    for (let x = F.x - F.rx, k = 0; x < F.x + F.rx; x += 16, k++) if (k % 2) ctx.fillRect(x, F.y - F.ry, 16, F.ry * 2);
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.6;
    ctx.strokeRect(F.x - F.rx + 44, F.y - F.ry + 26, (F.rx - 44) * 2, (F.ry - 26) * 2);
    ctx.beginPath(); ctx.moveTo(F.x, F.y - F.ry + 26); ctx.lineTo(F.x, F.y + F.ry - 26); ctx.stroke();
    ctx.beginPath(); ctx.arc(F.x, F.y, 14, 0, TAU); ctx.stroke();
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Roads

const EDGE_BOX: Rect[] = TOWN.edges.map((e) => {
  const xs = e.pts.map((p) => p.x), ys = e.pts.map((p) => p.y), m = e.hw + TOWN.walk + 10;
  return { x: Math.min(...xs) - m, y: Math.min(...ys) - m, w: Math.max(...xs) - Math.min(...xs) + 2 * m, h: Math.max(...ys) - Math.min(...ys) + 2 * m };
});

/** A kerb corner (see paint2d's fillet): from the corner to t1, round the arc to t2, back. */
function fillet(ctx: Ctx, f: { k: Pt; t1: Pt; t2: Pt; o: Pt; r: number }) {
  const a1 = Math.atan2(f.t1.y - f.o.y, f.t1.x - f.o.x), a2 = Math.atan2(f.t2.y - f.o.y, f.t2.x - f.o.x);
  const d = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
  ctx.moveTo(f.k.x, f.k.y); ctx.lineTo(f.t1.x, f.t1.y); ctx.arc(f.o.x, f.o.y, f.r, a1, a1 + d, d < 0); ctx.closePath();
}

let LAYER: HTMLCanvasElement | null = null;
/** Draw something on a spare canvas the size of ctx's, sprinkle asphalt grain over just what was drawn, copy it over. */
function withGrain(ctx: Ctx, r: Rect, draw: (g: Ctx) => void) {
  const c = ctx.canvas;
  LAYER ??= document.createElement('canvas');
  if (LAYER.width !== c.width || LAYER.height !== c.height) { LAYER.width = c.width; LAYER.height = c.height; }
  const g = LAYER.getContext('2d')!;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, LAYER.width, LAYER.height);
  g.setTransform(ctx.getTransform());
  draw(g);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = grain(g, 'tar', 0.6); g.fillRect(r.x - 20, r.y - 20, r.w + 40, r.h + 40);
  g.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(LAYER, 0, 0); ctx.restore();
}

function paintRoads(ctx: Ctx, r: Rect) {
  const T = TOWN;
  const vis = T.edges.filter((_, i) => hits(EDGE_BOX[i], r));
  const fil = T.fillets.filter((f) => ptIn(f.k, r, 160)), wfil = T.walkFillets.filter((f) => ptIn(f.k, r, 160));
  const big = (e: (typeof vis)[number]) => e.kind === 'highway' || e.kind === 'ramp';
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // pavements (concrete slabs), or a gravel shoulder along the highway
  for (const e of vis) {
    ctx.strokeStyle = big(e) ? SAT.shoulder : SAT.walk;
    ctx.lineWidth = big(e) ? 2 * (e.hw + 7) : 2 * (e.hw + T.walk);
    ctx.beginPath(); line(ctx, e.pts); ctx.stroke();
  }
  // the Coast Road carrying on past the edge of the map
  const hwHw = T.edges.find((e) => e.kind === 'highway')?.hw ?? 70;
  const tails = T.tails.filter((t) => t.some((p) => ptIn(p, r, 1600)));
  ctx.strokeStyle = SAT.shoulder; ctx.lineWidth = 2 * (hwHw + 7);
  for (const t of tails) { ctx.beginPath(); line(ctx, t); ctx.stroke(); }
  // the turning heads at the end of each close
  const bulbs = T.bulbs.filter((c) => ptIn(c, r, c.r + 40));
  ctx.fillStyle = SAT.walk; ctx.beginPath(); for (const c of bulbs) { ctx.moveTo(c.x + c.r + T.walk, c.y); ctx.arc(c.x, c.y, c.r + T.walk, 0, TAU); } ctx.fill();
  ctx.fillStyle = SAT.walk; ctx.beginPath(); for (const f of wfil) fillet(ctx, f); ctx.fill();
  // paving in front of each shop, from its parking bay up to the door
  const shops = T.shops.filter((x) => ptIn(x.bay, r, x.bay.hl + 50));
  for (const x of shops) {
    const b = x.bay, l = b.hl + 4;
    poly(ctx, [bayPt(b, -l, 0), bayPt(b, l, 0), bayPt(b, l, 32), bayPt(b, -l, 32)]); ctx.fill();
  }
  // joints between the slabs: a dashed line as wide as the pavement draws thin lines across it
  ctx.lineCap = 'butt'; ctx.setLineDash([1.2, 13]); ctx.strokeStyle = 'rgba(60,58,50,.22)';
  for (const e of vis) {
    if (big(e)) continue;
    ctx.lineWidth = 2 * (e.hw + T.walk); ctx.beginPath(); line(ctx, e.pts); ctx.stroke();
  }
  ctx.setLineDash([]); ctx.lineCap = 'round';
  // the park: open grass you can drive on, mown in stripes
  if (T.park.some((c) => hits({ x: c.x - c.r, y: c.y - c.r, w: c.r * 2, h: c.r * 2 }, r, 10))) {
    ctx.save();
    ctx.beginPath(); for (const c of T.park) { ctx.moveTo(c.x + c.r, c.y); ctx.arc(c.x, c.y, c.r, 0, TAU); }
    ctx.fillStyle = SAT.meadow; ctx.fill();
    ctx.clip();
    ctx.translate(T.park[0].x, T.park[0].y); ctx.rotate(-0.5);
    ctx.fillStyle = 'rgba(190,214,130,.13)';
    for (let x = -460, k = 0; x < 460; x += 22, k++) if (k % 2) ctx.fillRect(x, -460, 22, 920);
    ctx.restore();
    // a worn gravel footpath across it
    ctx.strokeStyle = 'rgba(196,184,150,.75)'; ctx.lineWidth = 7;
    const [a, b, c] = T.park;
    ctx.beginPath();
    if (c) { ctx.moveTo(c.x - c.r * 0.6, c.y + c.r * 0.3); ctx.quadraticCurveTo(a.x - a.r * 0.2, a.y + a.r * 0.75, b.x + b.r * 0.5, b.y + b.r * 0.4); }
    ctx.stroke();
  }
  // kerbs, then the asphalt, with grain over the lot (on a layer of their own, so the grain is laid once
  // even where roads overlap at the junctions)
  withGrain(ctx, r, (g) => {
    g.lineJoin = 'round'; g.lineCap = 'round';
    for (const e of vis) {
      if (big(e)) continue;
      g.strokeStyle = SAT.kerb; g.lineWidth = 2 * e.hw + 4; g.beginPath(); line(g, e.pts); g.stroke();
    }
    for (const e of vis) {
      g.strokeStyle = e.kind === 'highway' ? SAT.highway : SAT.road; g.lineWidth = 2 * e.hw;
      g.beginPath(); line(g, e.pts); g.stroke();
    }
    g.strokeStyle = SAT.highway; g.lineWidth = 2 * hwHw;
    for (const t of tails) { g.beginPath(); line(g, t); g.stroke(); }
    g.fillStyle = SAT.kerb; g.beginPath(); for (const c of bulbs) { g.moveTo(c.x + c.r + 2, c.y); g.arc(c.x, c.y, c.r + 2, 0, TAU); } g.fill();
    g.fillStyle = SAT.road; g.beginPath(); for (const c of bulbs) { g.moveTo(c.x + c.r, c.y); g.arc(c.x, c.y, c.r, 0, TAU); } g.fill();
    g.fillStyle = SAT.road; g.beginPath(); for (const f of fil) fillet(g, f); g.fill();
    // the parking bays: lay-bys off the side of the street
    for (const [c, w] of [[SAT.kerb, 5], [SAT.road, 0]] as const) {
      g.strokeStyle = c;
      for (const x of shops) {
        const b = x.bay, l = b.hl - b.hw, p = bayPt(b, -l, 0), q = bayPt(b, l, 0);
        g.lineWidth = 2 * b.hw + w; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
      }
    }
  });
  // the bays' faded white box, a "P" and a little tag in the shop's colour
  for (const x of shops) {
    const b = x.bay, box = bayBox(b);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a);
    ctx.strokeStyle = 'rgba(238,234,220,.7)'; ctx.lineWidth = 2; ctx.strokeRect(-box.u, -box.v, box.u * 2, box.v * 2);
    ctx.restore();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(238,234,220,.7)'; ctx.font = `700 18px ${FONT}`; ctx.fillText('P', b.x, b.y + 1);
    const t = bayPt(b, b.hl + 7, 6);
    ctx.fillStyle = '#EDEBE4'; rr(ctx, t.x - 7, t.y - 7, 14, 14, 3); ctx.fill();
    ctx.fillStyle = mixHex(x.color, '#5A5A5A', 0.2); rr(ctx, t.x - 5.5, t.y - 5.5, 11, 11, 2.5); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = `700 9px ${FONT}`; ctx.fillText('P', t.x, t.y + 0.5);
  }
  // darker wear where the wheels run, and the odd repair patch
  ctx.strokeStyle = 'rgba(20,20,24,.09)';
  for (const hwy of [false, true]) {
    ctx.lineWidth = hwy ? 12 : 10; ctx.beginPath();
    for (const e of vis) {
      if ((e.kind === 'highway') !== hwy) continue;
      for (const o of hwy ? [-52, -18, 18, 52] : e.oneway ? [-10, 10] : [-T.lane, T.lane]) line(ctx, trimmed(offset(e.pts, o), hwy ? 0 : 30));
    }
    ctx.stroke();
  }
  for (const e of vis) {
    if (big(e)) continue;
    const q = rndAt(e.id, 0, 9);
    for (const p of e.pts) {
      // take the same random numbers whatever the tile, so a patch looks the same on both sides of a tile edge
      const v = [q(), q(), q(), q(), q(), q(), q(), q(), q()];
      if (v[0] > 0.09 || !ptIn(p, r, 40)) continue;
      ctx.save(); ctx.translate(p.x + (v[1] - 0.5) * e.hw, p.y + (v[2] - 0.5) * e.hw); ctx.rotate(v[3] * TAU);
      ctx.fillStyle = v[4] < 0.5 ? 'rgba(30,30,34,.18)' : 'rgba(160,156,146,.12)';
      ctx.fillRect(-6 - v[5] * 8, -4 - v[6] * 5, 14 + v[7] * 10, 8 + v[8] * 8);
      ctx.restore();
    }
  }
  // roundabout islands: a kerb, grass, a ring of shrubs and a tree in the middle
  for (const R of T.roundabouts) {
    if (!ptIn(R, r, R.island + 40)) continue;
    ctx.fillStyle = SAT.walk; ctx.beginPath(); ctx.arc(R.x, R.y, R.island, 0, TAU); ctx.fill();
    ctx.fillStyle = SAT.meadow; ctx.beginPath(); ctx.arc(R.x, R.y, R.island - 4, 0, TAU); ctx.fill();
    ctx.fillStyle = grain(ctx, 'grass', 0.7); ctx.fill();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU;
      ctx.fillStyle = k % 2 ? '#8C5A6A' : '#4E6E34';
      ctx.beginPath(); ctx.arc(R.x + Math.cos(a) * R.island * 0.68, R.y + Math.sin(a) * R.island * 0.68, 4.5, 0, TAU); ctx.fill();
    }
  }
  // faded markings: dashes down the middle of two-way streets, lane lines on the highway
  ctx.lineCap = 'butt';
  ctx.strokeStyle = SAT.mark; ctx.lineWidth = 2.6; ctx.setLineDash([14, 20]);
  ctx.beginPath();
  for (const e of vis) if (e.kind !== 'highway' && !e.oneway) line(ctx, trimmed(e.pts, e.kind === 'ramp' ? 60 : 56));
  ctx.stroke();
  ctx.setLineDash([20, 28]); ctx.lineWidth = 2.2; ctx.strokeStyle = 'rgba(238,236,226,.5)';
  ctx.beginPath();
  for (const e of vis) if (e.kind === 'highway') for (const s of [-1, 1]) line(ctx, offset(e.pts, s * 33));
  ctx.stroke();
  ctx.setLineDash([]);
  // zebra crossings where streets meet, a little way back from the corner
  ctx.fillStyle = 'rgba(236,232,218,.5)';
  for (const e of vis) {
    if (e.kind !== 'street' || e.len < 260) continue;
    for (const end of [0, 1]) {
      if (T.nodes[end ? e.b : e.a].adj.length < 3) continue;
      const pts = end ? [...e.pts].reverse() : e.pts;
      const cut = trimmed(pts, 74)[0], nxt = pts[Math.min(pts.length - 1, 2)];
      if (!ptIn(cut, r, 60)) continue;
      const a = Math.atan2(nxt.y - pts[0].y, nxt.x - pts[0].x);
      ctx.save(); ctx.translate(cut.x, cut.y); ctx.rotate(a);
      for (let k = -e.hw + 5; k < e.hw - 6; k += 9) ctx.fillRect(-7, k, 14, 5);
      ctx.restore();
    }
  }
  // the highway's concrete median barrier and its guard rails
  ctx.lineCap = 'round';
  for (const pts of [...T.barriers.map((b) => b.pts), ...tails]) {
    ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 8;
    ctx.beginPath(); line(ctx, pts.map((p) => ({ x: p.x + 2.5, y: p.y + 3.5 }))); ctx.stroke();
    ctx.strokeStyle = '#BEB9AD'; ctx.lineWidth = 7; ctx.beginPath(); line(ctx, pts); ctx.stroke();
    ctx.strokeStyle = '#97938A'; ctx.lineWidth = 1.5; ctx.beginPath(); line(ctx, pts); ctx.stroke();
  }
  const rails = guardRails();
  ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 2;
  ctx.beginPath(); for (const run of rails) line(ctx, run.map((p) => ({ x: p.x + 1.5, y: p.y + 2 }))); ctx.stroke();
  ctx.strokeStyle = '#D6D4CC';
  ctx.beginPath(); for (const run of rails) line(ctx, run); ctx.stroke();
}

// ---------------------------------------------------------------------------------------------------------------
// The pond and the car park

function paintPond(ctx: Ctx, r: Rect) {
  const P = TOWN.pond;
  if (!hits({ x: P.x - P.rx, y: P.y - P.ry, w: P.rx * 2, h: P.ry * 2 }, r, 30)) return;
  // a muddy, sandy shore, then the water: dark in the middle, lighter in the shallows
  ctx.fillStyle = SAT.shore; ctx.beginPath(); ctx.ellipse(P.x, P.y, P.rx + 9, P.ry + 9, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = grain(ctx, 'grass', 0.6); ctx.fill();
  ctx.save();
  ctx.translate(P.x, P.y); ctx.scale(1, P.ry / P.rx);
  const g = ctx.createRadialGradient(-10, -6, 0, 0, 0, P.rx);
  g.addColorStop(0, SAT.waterDeep); g.addColorStop(0.75, SAT.water); g.addColorStop(1, '#4C7F74');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, P.rx, 0, TAU); ctx.fill();
  // the sky's soft reflection
  ctx.fillStyle = 'rgba(220,236,240,.1)'; ctx.beginPath(); ctx.ellipse(-24, -30, P.rx * 0.5, P.rx * 0.16, -0.2, 0, TAU); ctx.fill();
  ctx.restore();
  // reeds round the edge
  const q = rndAt(P.x, P.y, 3);
  for (let k = 0; k < 46; k++) {
    const a = q() * TAU, d = 0.94 + q() * 0.12;
    ctx.fillStyle = q() < 0.5 ? '#3E5A28' : '#5B7432';
    ctx.beginPath(); ctx.arc(P.x + Math.cos(a) * P.rx * d, P.y + Math.sin(a) * P.ry * d, 2 + q() * 3.5, 0, TAU); ctx.fill();
  }
}

/** A parked car seen from above, pointing along +y, in whatever frame is set. `sun` is the shadow direction there. */
function parkedCar(ctx: Ctx, x: number, y: number, color: string, sun: Pt, flip: boolean, size = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size); x = 0; y = 0;
  ctx.fillStyle = 'rgba(10,14,8,.4)'; rr(ctx, x - 8 + sun.x * 4, y - 15 + sun.y * 4, 16, 30, 5); ctx.fill();
  ctx.fillStyle = color; rr(ctx, x - 8, y - 15, 16, 30, 5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.22)'; rr(ctx, x - 6, y - 5, 12, 10, 3); ctx.fill();   // the roof catching the sun
  ctx.fillStyle = 'rgba(24,32,44,.85)';
  rr(ctx, x - 6.5, y + (flip ? -10 : 5), 13, 5, 2); ctx.fill();   // windscreen
  rr(ctx, x - 6, y + (flip ? 9 : -12), 12, 3, 1.5); ctx.fill();   // rear window
  ctx.restore();
}

const CAR_PAINT = ['#C9CCD1', '#2E3238', '#8A1F22', '#E9E9E6', '#2B4A7A', '#5F6A70', '#B8A37A', '#3E5E3E'];
/** The shadow direction inside a rotated frame. */
const sunIn = (rot: number, len: number): Pt => ({ x: (SUN.x * Math.cos(rot) + SUN.y * Math.sin(rot)) * len, y: (-SUN.x * Math.sin(rot) + SUN.y * Math.cos(rot)) * len });

function paintCarPark(ctx: Ctx, r: Rect) {
  const c = TOWN.carPark;
  if (!hits(footBox(c, 60), r)) return;
  const lots = carParkLot(TOWN);
  if (lots) inFootFrame(ctx, lots.drive, () => { const d = lots.drive; ctx.fillStyle = SAT.road; ctx.fillRect(-d.hw, -d.hd, d.hw * 2, d.hd * 2); });
  inFootFrame(ctx, c, () => {
    ctx.fillStyle = SAT.walk; rr(ctx, -c.hw - 3, -c.hd - 3, c.hw * 2 + 6, c.hd * 2 + 6, 10); ctx.fill();
    ctx.fillStyle = SAT.road; rr(ctx, -c.hw, -c.hd, c.hw * 2, c.hd * 2, 8); ctx.fill();
    ctx.fillStyle = grain(ctx, 'tar', 0.6); ctx.fill();
    // bays along the back, a few of them taken
    ctx.strokeStyle = 'rgba(236,232,218,.7)'; ctx.lineWidth = 1.6;
    const n = Math.floor((c.hw * 2 - 12) / 22), x0 = -(n * 22) / 2;
    ctx.beginPath();
    for (let k = 0; k <= n; k++) { ctx.moveTo(x0 + k * 22, -c.hd + 4); ctx.lineTo(x0 + k * 22, -c.hd + 40); }
    ctx.stroke();
    const q = rndAt(c.cx, c.cy, 8), sun = sunIn(c.facing - Math.PI / 2, 1);
    for (let k = 0; k < n; k++) if ((k + 1) % 3) parkedCar(ctx, x0 + k * 22 + 11, -c.hd + 22, CAR_PAINT[Math.floor(q() * CAR_PAINT.length)], sun, q() < 0.5);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Buildings: shadows first (each building's shadow is the hull of its footprint and the footprint moved by the sun)

/** How tall each kind of building looks (the length of its shadow). */
const H_HOUSE = 15, H_SHOP = 18, H_BIG = 24;

function shadowOf(ctx: Ctx, f: Footprint, h: number) {
  const c = footCorners(f, 1);
  const s = c.map((p) => ({ x: p.x + SUN.x * h, y: p.y + SUN.y * h }));
  ctx.fillStyle = 'rgba(16,22,10,.14)'; poly(ctx, hull([...c, ...s.map((p) => ({ x: p.x + SUN.x * 4, y: p.y + SUN.y * 4 }))])); ctx.fill();
  ctx.fillStyle = SAT.shadow; poly(ctx, hull([...c, ...s])); ctx.fill();
}

/** One roof slope: shaded by how much it faces the sun, with rows of tiles along it. `n` is its outward slope (local). */
function facet(ctx: Ctx, pts: Pt[], n: Pt, rot: number, base: string, reach: number) {
  const wx = n.x * Math.cos(rot) - n.y * Math.sin(rot), wy = n.x * Math.sin(rot) + n.y * Math.cos(rot);
  ctx.fillStyle = lit(base, wx * LIGHT.x + wy * LIGHT.y);
  poly(ctx, pts); ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(0,0,0,.11)'; ctx.lineWidth = 0.9;
  ctx.beginPath();
  for (let t = -reach; t <= reach; t += 3.6) { ctx.moveTo(n.x * t - n.y * reach, n.y * t + n.x * reach); ctx.lineTo(n.x * t + n.y * reach, n.y * t - n.x * reach); }
  ctx.stroke();
  ctx.restore();
}

/** A pitched roof: a gable (two slopes) or a hip (four), with the ridge along the longer side. */
function pitchedRoof(ctx: Ctx, f: Footprint, base: string, hip: boolean) {
  const rot = f.facing - Math.PI / 2, { hw, hd } = f, R = Math.max(hw, hd) + 2;
  const wide = hw >= hd, k = Math.min(hw, hd);
  // the ridge runs from a to b (the middle line of the long side; shorter on a hip roof)
  const a: Pt = wide ? { x: hip ? -hw + k : -hw, y: 0 } : { x: 0, y: hip ? -hd + k : -hd };
  const b: Pt = wide ? { x: hip ? hw - k : hw, y: 0 } : { x: 0, y: hip ? hd - k : hd };
  const TL = { x: -hw, y: -hd }, TR = { x: hw, y: -hd }, BR = { x: hw, y: hd }, BL = { x: -hw, y: hd };
  if (wide) {
    facet(ctx, [TL, TR, b, a], { x: 0, y: -1 }, rot, base, R);
    facet(ctx, [BL, BR, b, a], { x: 0, y: 1 }, rot, base, R);
    if (hip) { facet(ctx, [TL, a, BL], { x: -1, y: 0 }, rot, base, R); facet(ctx, [TR, b, BR], { x: 1, y: 0 }, rot, base, R); }
  } else {
    facet(ctx, [TL, BL, b, a], { x: -1, y: 0 }, rot, base, R);
    facet(ctx, [TR, BR, b, a], { x: 1, y: 0 }, rot, base, R);
    if (hip) { facet(ctx, [TL, a, TR], { x: 0, y: -1 }, rot, base, R); facet(ctx, [BL, b, BR], { x: 0, y: 1 }, rot, base, R); }
  }
  // the ridge and hips catch the light; the eaves have a dark edge
  ctx.strokeStyle = 'rgba(255,248,230,.35)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
  if (hip) {
    const [p, q] = wide ? [[TL, BL], [TR, BR]] : [[TL, TR], [BL, BR]];
    for (const c of p) { ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); }
    for (const c of q) { ctx.moveTo(b.x, b.y); ctx.lineTo(c.x, c.y); }
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.2;
  ctx.strokeRect(-hw, -hd, hw * 2, hd * 2);
}

/** In front of a house: the path to the door and, at some, a driveway with the family car. */
function houseGround(ctx: Ctx, h: House) {
  const rot = h.facing - Math.PI / 2, q = rndAt(h.cx, h.cy, 12);
  inFootFrame(ctx, h, () => {
    const dx = (h.door.x - h.cx) * Math.cos(rot) + (h.door.y - h.cy) * Math.sin(rot);
    ctx.fillStyle = '#B9B3A4'; ctx.fillRect(dx - 5, h.hd, 10, 25);
    if (q() < 0.55) {
      const x = (dx > 0 ? -1 : 1) * (h.hw - 15);
      ctx.fillStyle = '#A7A397'; ctx.fillRect(x - 12, h.hd, 24, 25);
      ctx.fillStyle = grain(ctx, 'tar', 0.6); ctx.fillRect(x - 12, h.hd, 24, 25);
      if (q() < 0.7) parkedCar(ctx, x, h.hd + 12, CAR_PAINT[Math.floor(q() * CAR_PAINT.length)], sunIn(rot, 1), q() < 0.5, 0.8);
    }
  });
}

function drawSatHouse(ctx: Ctx, h: House) {
  const q = rndAt(h.cx, h.cy, 2);
  const base = mixHex(ROOFS[Math.floor(q() * ROOFS.length)], h.color, 0.18);
  const hip = q() < 0.38, rot = h.facing - Math.PI / 2;
  const plan = planFor(h.id);
  inFootFrame(ctx, h, () => {
    // a block of flats: a flat roof with the lift's motor room on it
    if (plan.id === 'flat') {
      flatRoof(ctx, h, '#BDB7AC', 3, Math.round(h.cx * 7 + h.cy));
      ctx.fillStyle = '#9A9890'; ctx.fillRect(h.hw * 0.25 - 9, -h.hd * 0.15 - 9, 18, 18);
      return;
    }
    // an L or a U: a roof over each part
    if (plan.id === 'family' || plan.id === 'manor') {
      const W = h.hw * 2, D = h.hd * 2;
      const door = (h.door.x - h.cx) * Math.sin(h.facing) - (h.door.y - h.cy) * Math.cos(h.facing);
      const parts: { x0: number; x1: number; d: number }[] = [];
      if (plan.id === 'family') {
        const wm = W * 0.62, left = door + h.hw < wm - 8, mx0 = left ? -h.hw : h.hw - wm;
        parts.push({ x0: mx0, x1: mx0 + wm, d: D }, left ? { x0: mx0 + wm, x1: h.hw, d: D * 0.62 } : { x0: -h.hw, x1: mx0, d: D * 0.62 });
      } else {
        const ww = W * 0.3;
        parts.push({ x0: -h.hw, x1: -h.hw + ww, d: D }, { x0: -h.hw + ww, x1: h.hw - ww, d: D * 0.72 }, { x0: h.hw - ww, x1: h.hw, d: D });
      }
      for (const p of parts) {
        ctx.save(); ctx.translate((p.x0 + p.x1) / 2, -h.hd + p.d / 2);
        pitchedRoof(ctx, { ...h, hw: (p.x1 - p.x0) / 2, hd: p.d / 2 }, base, hip);
        ctx.restore();
      }
      return;
    }
    pitchedRoof(ctx, h, base, hip);
    const sun = sunIn(rot, 1);
    // a chimney (with its own little shadow)
    const cx = (q() - 0.5) * h.hw, cy = (q() < 0.5 ? -1 : 1) * h.hd * 0.45;
    ctx.fillStyle = 'rgba(16,22,10,.4)'; ctx.fillRect(cx - 4 + sun.x * 7, cy - 4 + sun.y * 7, 8, 8);
    ctx.fillStyle = mixHex(base, '#8A7A6A', 0.5); ctx.fillRect(cx - 4, cy - 4, 8, 8);
    ctx.fillStyle = '#2A2622'; ctx.fillRect(cx - 2, cy - 2, 4, 4);
    // solar panels on some of the slopes facing the sun
    if (q() < 0.3) {
      const w = h.hw >= h.hd, sx = w ? 0 : (sun.x > 0 ? -1 : 1) * h.hw * 0.5, sy = w ? (sun.y > 0 ? -1 : 1) * h.hd * 0.5 : 0;
      const pw = w ? h.hw * 0.9 : h.hw * 0.55, ph = w ? h.hd * 0.55 : h.hd * 0.9;
      ctx.fillStyle = '#22314A'; ctx.fillRect(sx - pw / 2, sy - ph / 2, pw, ph);
      ctx.strokeStyle = 'rgba(160,190,230,.35)'; ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let x = sx - pw / 2 + pw / 4; x < sx + pw / 2 - 1; x += pw / 4) { ctx.moveTo(x, sy - ph / 2); ctx.lineTo(x, sy + ph / 2); }
      ctx.moveTo(sx - pw / 2, sy); ctx.lineTo(sx + pw / 2, sy);
      ctx.stroke();
    }
  });
}

/** A flat roof: a parapet round a membrane, with air-conditioning boxes. */
function flatRoof(ctx: Ctx, f: Footprint, color: string, boxes: number, seed: number) {
  const { hw, hd } = f, q = seeded(seed), sun = sunIn(f.facing - Math.PI / 2, 1);
  ctx.fillStyle = mixHex(color, '#000000', 0.18); ctx.fillRect(-hw, -hd, hw * 2, hd * 2);
  ctx.fillStyle = color; ctx.fillRect(-hw + 3.5, -hd + 3.5, hw * 2 - 7, hd * 2 - 7);
  ctx.fillStyle = grain(ctx, 'roof', 0.7); ctx.fillRect(-hw + 3.5, -hd + 3.5, hw * 2 - 7, hd * 2 - 7);
  // the parapet's inner shadow on the side away from the sun
  ctx.fillStyle = 'rgba(0,0,0,.14)';
  ctx.fillRect(sun.x > 0 ? -hw + 3.5 : hw - 6.5, -hd + 3.5, 3, hd * 2 - 7);
  ctx.fillRect(-hw + 3.5, sun.y > 0 ? -hd + 3.5 : hd - 6.5, hw * 2 - 7, 3);
  for (let k = 0; k < boxes; k++) {
    const x = (q() - 0.5) * (hw * 2 - 30), y = (q() - 0.7) * (hd * 2 - 40), w = 8 + q() * 8, h = 6 + q() * 5;
    ctx.fillStyle = 'rgba(16,22,10,.35)'; ctx.fillRect(x - w / 2 + sun.x * 5, y - h / 2 + sun.y * 5, w, h);
    ctx.fillStyle = '#D6D5D0'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
    ctx.fillStyle = '#8E8E8A'; ctx.beginPath(); ctx.arc(x, y, Math.min(w, h) * 0.3, 0, TAU); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.2; ctx.strokeRect(-hw, -hd, hw * 2, hd * 2);
}

/** A striped awning along the front of a shop, seen from above. */
function awning(ctx: Ctx, hw: number, hd: number, a: string, b: string, n: number) {
  const w = (hw * 2 - 8) / n;
  for (let k = 0; k < n; k++) { ctx.fillStyle = k % 2 ? b : a; ctx.fillRect(-hw + 4 + k * w, hd - 2, w, 10); }
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(-hw + 4, hd + 6, hw * 2 - 8, 2);
}

/** How much taller than a plain shop each big building is (longer shadows), and its roof colour. */
const SHOP_TALL: Record<string, number> = { Market: 1.1, Office: 2.6, Hospital: 1.8, TownHall: 1.5, Bank: 1.35, PostOffice: 1.1 };
const SHOP_ROOF: Record<string, string> = { Office: '#5D6B78', Hospital: '#D3D2CC', TownHall: '#C2B8A3', Bank: '#BDB6A6', Gas: '#DCDAD4', Garage: '#8D9296' };

function drawSatShop(ctx: Ctx, s: Shop) {
  inFootFrame(ctx, s, () => {
    const roof = SHOP_ROOF[s.kind] ?? mixHex('#B4B1A8', s.color, 0.12);
    const plain = !['Office', 'Hospital', 'TownHall', 'Garage'].includes(s.kind);
    flatRoof(ctx, s, roof, plain ? 2 : 1, hash(s.cx, s.cy, 4));
    const z = -s.hd * 0.15;
    switch (s.kind) {
      case 'Hospital': // a helipad: a ring and a big H
        ctx.fillStyle = '#5A5E62'; ctx.beginPath(); ctx.arc(0, z, 22, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#E8D35A'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, z, 18, 0, TAU); ctx.stroke();
        ctx.fillStyle = '#F2F1EC'; ctx.fillRect(-8, z - 10, 4, 20); ctx.fillRect(4, z - 10, 4, 20); ctx.fillRect(-4, z - 2, 8, 4);
        break;
      case 'Office': { // a tall tower: glass panels in a grid and an aerial
        ctx.strokeStyle = 'rgba(200,220,235,.25)'; ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = -s.hw + 10; x < s.hw - 4; x += 10) { ctx.moveTo(x, -s.hd + 6); ctx.lineTo(x, s.hd - 6); }
        ctx.stroke();
        const sun = sunIn(s.facing - Math.PI / 2, 1);
        ctx.strokeStyle = 'rgba(16,22,10,.35)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(10, z); ctx.lineTo(10 + sun.x * 24, z + sun.y * 24); ctx.stroke();
        ctx.fillStyle = '#C9302A'; ctx.beginPath(); ctx.arc(10, z, 2.2, 0, TAU); ctx.fill();
        break;
      }
      case 'TownHall': { // a dome in the middle
        const g = ctx.createRadialGradient(-6, z - 6, 2, 0, z, 20);
        g.addColorStop(0, '#E9EDF2'); g.addColorStop(1, '#8C96A3');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, z, 20, 0, TAU); ctx.fill();
        ctx.fillStyle = '#D8C37A'; ctx.beginPath(); ctx.arc(0, z, 3, 0, TAU); ctx.fill();
        break;
      }
      case 'Garage': // a corrugated metal roof
        ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let x = -s.hw + 6; x < s.hw - 4; x += 4) { ctx.moveTo(x, -s.hd + 4); ctx.lineTo(x, s.hd - 4); }
        ctx.stroke();
        break;
      case 'Homes': // two big roof lights, like a showroom
        for (const k of [-1, 1]) {
          ctx.fillStyle = '#9DB4BE'; ctx.fillRect(k * s.hw * 0.4 - 10, z - 8, 20, 16);
          ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(k * s.hw * 0.4 - 10, z - 8, 20, 4);
        }
        break;
      case 'Market': case 'Bank': // skylights
        for (let k = -1; k <= 1; k++) {
          ctx.fillStyle = '#8FA6B0'; ctx.fillRect(k * s.hw * 0.5 - 7, z - 5, 14, 10);
          ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(k * s.hw * 0.5 - 7, z - 5, 14, 3);
        }
        break;
    }
    awning(ctx, s.hw, s.hd, mixHex(s.color, '#5A5A5A', 0.2), '#E8E4DA', Math.max(5, Math.round(s.hw / 9)));
  });
}

function drawSatPizzeria(ctx: Ctx) {
  const P = TOWN.pizzeria;
  inFootFrame(ctx, P, () => {
    flatRoof(ctx, P, '#B9A58E', 1, 77);
    // a big pizza painted on the roof
    ctx.fillStyle = '#C08A52'; ctx.beginPath(); ctx.arc(0, -6, 30, 0, TAU); ctx.fill();
    ctx.fillStyle = '#B8432F'; ctx.beginPath(); ctx.arc(0, -6, 25, 0, TAU); ctx.fill();
    ctx.fillStyle = '#E3C77A'; ctx.beginPath(); ctx.arc(0, -6, 21, 0, TAU); ctx.fill();
    ctx.fillStyle = '#A33224';
    for (const [x, y] of [[-8, -13], [7, -15], [9, 1], [-7, 4], [0, -5]]) { ctx.beginPath(); ctx.arc(x, y - 2, 3.5, 0, TAU); ctx.fill(); }
    awning(ctx, P.hw, P.hd, '#3E8A55', '#E8E4DA', 9);
  });
}

function drawSatPrison(ctx: Ctx) {
  const P = TOWN.prison;
  inFootFrame(ctx, P, () => {
    ctx.fillStyle = '#BDB7A8'; ctx.fillRect(-P.hw, -P.hd, P.hw * 2, P.hd * 2);
    ctx.strokeStyle = 'rgba(70,74,80,.9)'; ctx.lineWidth = 2; ctx.strokeRect(-P.hw + 2, -P.hd + 2, P.hw * 2 - 4, P.hd * 2 - 4);
  });
  const block: Footprint = { cx: P.cx - Math.cos(P.facing) * P.hd * 0.35, cy: P.cy - Math.sin(P.facing) * P.hd * 0.35, facing: P.facing, hw: P.hw * 0.65, hd: P.hd * 0.45 };
  shadowOf(ctx, block, H_BIG);
  inFootFrame(ctx, block, () => flatRoof(ctx, block, '#8F959C', 3, 77));
}

function drawSatPolice(ctx: Ctx) {
  const P = TOWN.police;
  shadowOf(ctx, P, H_SHOP);
  inFootFrame(ctx, P, () => {
    flatRoof(ctx, P, '#E6EAF1', 0, 41);
    ctx.fillStyle = '#2F5DA8'; ctx.fillRect(-P.hw, P.hd - 6, P.hw * 2, 6);
  });
}

function drawSatSchool(ctx: Ctx) {
  const S = TOWN.school;
  inFootFrame(ctx, S, () => {
    flatRoof(ctx, S, '#C4BCAD', 0, 99);
    // rows of skylights
    for (const y of [-S.hd * 0.45, S.hd * 0.3]) for (let k = 0; k < 5; k++) {
      const x = -S.hw + 22 + k * ((S.hw * 2 - 44) / 4);
      if (Math.abs(x) < 24) continue;
      ctx.fillStyle = '#8FA6B0'; ctx.fillRect(x - 9, y - 6, 18, 12);
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - 9, y - 6, 18, 4);
    }
  });
  // the clock tower: a little square tower with a pointed roof
  const tower: Footprint = { cx: S.cx + Math.cos(S.facing) * 6, cy: S.cy + Math.sin(S.facing) * 6, facing: S.facing, hw: 13, hd: 13 };
  shadowOf(ctx, tower, 12);
  inFootFrame(ctx, tower, () => pitchedRoof(ctx, tower, '#6B5A4E', true));
}

// ---------------------------------------------------------------------------------------------------------------
// Trees, lamps, signs

const TREE_COLOR: Record<Tree['k'], string> = { round: SAT.tree, fruit: SAT.fruit, pine: SAT.pine, bush: SAT.bush };

function treeShadow(ctx: Ctx, t: Tree) {
  const l = t.k === 'bush' ? 0.4 : 0.9;
  ctx.fillStyle = SAT.shadow;
  ctx.beginPath(); ctx.ellipse(t.x + SUN.x * t.r * l, t.y + SUN.y * t.r * l, t.r * 1.02, t.r * 0.9, Math.atan2(SUN.y, SUN.x), 0, TAU); ctx.fill();
}

/** A canopy from above: lumpy leaves, lit on the sunny side, darker underneath. */
function canopy(ctx: Ctx, t: Tree) {
  const { x, y, r } = t, q = rndAt(x * 3, y * 3, 6), base = TREE_COLOR[t.k];
  if (t.k === 'pine') {
    for (const [s, c] of [[1, mixHex(base, '#000000', 0.2)], [0.72, base], [0.4, mixHex(base, '#9BB884', 0.25)]] as const) {
      const n = 9, o = q() * TAU;
      ctx.fillStyle = c; ctx.beginPath();
      for (let k = 0; k < n * 2; k++) { const a = o + (k / (n * 2)) * TAU, d = r * s * (k % 2 ? 0.66 : 1); ctx.lineTo(x - (1 - s) * r * 0.2 + Math.cos(a) * d, y - (1 - s) * r * 0.25 + Math.sin(a) * d); }
      ctx.closePath(); ctx.fill();
    }
    return;
  }
  ctx.fillStyle = mixHex(base, '#000000', 0.25); ctx.beginPath(); ctx.arc(x, y, r * 0.9, 0, TAU); ctx.fill();
  const lobes = t.k === 'bush' ? 4 : 7;
  for (let k = 0; k < lobes; k++) {
    const a = (k / lobes) * TAU + q() * 0.6, d = r * (0.38 + q() * 0.2);
    ctx.fillStyle = mixHex(base, q() < 0.5 ? '#000000' : '#A8C078', 0.06 + q() * 0.1);
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.42 + q() * 0.14), 0, TAU); ctx.fill();
  }
  // the sunny top-left
  ctx.fillStyle = rgba(mixHex(base, '#C8D890', 0.4), 0.7);
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x - r * (0.2 + q() * 0.2), y - r * (0.25 + q() * 0.2), r * (0.18 + q() * 0.12), 0, TAU); ctx.fill(); }
  if (t.k === 'fruit') {
    ctx.fillStyle = '#C56E45';
    for (let k = 0; k < 4; k++) { const a = q() * TAU, d = q() * r * 0.7; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(1.2, r * 0.07), 0, TAU); ctx.fill(); }
  }
}

function paintSigns(ctx: Ctx, r: Rect) {
  for (const s of TOWN.signs) {
    if (!ptIn(s, r, 70)) continue;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a + Math.PI / 2);
    const sun = sunIn(s.a + Math.PI / 2, 1);
    // the board stands up: from above you see its top edge, and its face in its shadow
    ctx.fillStyle = SAT.shadow;
    ctx.beginPath(); ctx.moveTo(-42, 0); ctx.lineTo(42, 0); ctx.lineTo(42 + sun.x * 22, sun.y * 22); ctx.lineTo(-42 + sun.x * 22, sun.y * 22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#E9E5DA'; ctx.fillRect(-42, -2.5, 84, 5);
    ctx.fillStyle = '#B4453A'; ctx.fillRect(-42, -0.5, 84, 1.5);
    ctx.restore();
  }
  // the blue junction boards on the highway verge, on two legs
  for (const s of TOWN.exits) {
    if (!ptIn(s, r, 90)) continue;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a + Math.PI / 2);
    const sun = sunIn(s.a + Math.PI / 2, 1), w = 52;
    ctx.fillStyle = SAT.shadow;
    ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(w, 0); ctx.lineTo(w + sun.x * 34, sun.y * 34); ctx.lineTo(-w + sun.x * 34, sun.y * 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#D8D6CE'; ctx.fillRect(-w, -3, w * 2, 6);
    ctx.fillStyle = SAT.sign; ctx.fillRect(-w, -1, w * 2, 2.5);
    ctx.fillStyle = '#6F6F6A'; ctx.fillRect(-w * 0.7 - 2, -4, 4, 8); ctx.fillRect(w * 0.7 - 2, -4, 4, 8);
    ctx.restore();
  }
}

function paintLamps(ctx: Ctx, r: Rect) {
  ctx.lineCap = 'round';
  for (const l of LAMPS) {
    if (!ptIn(l, r, 30)) continue;
    ctx.strokeStyle = 'rgba(16,22,10,.3)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x + SUN.x * 20, l.y + SUN.y * 20); ctx.stroke();
    ctx.fillStyle = '#D9D6CC'; ctx.beginPath(); ctx.arc(l.x, l.y, 2.4, 0, TAU); ctx.fill();
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Labels, like a map laid over the photo: house numbers and shop names, always upright

function label(ctx: Ctx, text: string, x: number, y: number, px: number, maxW: number) {
  ctx.font = `700 ${px}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const words = text.split(' ');
  const lines = ctx.measureText(text).width > maxW && words.length > 1
    ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [text];
  lines.forEach((t, i) => {
    const ly = y + (i - (lines.length - 1) / 2) * px * 1.1;
    ctx.strokeStyle = 'rgba(22,22,20,.78)'; ctx.lineWidth = 3.2; ctx.strokeText(t, x, ly);
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(t, x, ly);
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Painting one patch of town (a tile)

/** Paint everything that never moves inside `r` (map units), with the transform already set. */
export function paintSatellite(ctx: Ctx, r: Rect) {
  const T = TOWN;
  paintGround(ctx, r);
  paintRoads(ctx, r);
  paintPond(ctx, r);
  paintCarPark(ctx, r);
  const houses = T.houses.filter((h) => hits(footBox(h, 40), r));
  const shops = T.shops.filter((s) => s.kind !== 'School' && hits(footBox(s, 60), r));
  const pz = hits(footBox(T.pizzeria, 50), r), sc = hits(footBox(T.school, 60), r), pr = T.prison.hw > 0 && hits(footBox(T.prison, 60), r), po = T.police.hw > 0 && hits(footBox(T.police, 60), r);
  ctx.lineJoin = 'miter';
  for (const h of houses) houseGround(ctx, h);
  for (const h of houses) shadowOf(ctx, h, planFor(h.id).flat ? H_HOUSE * ((planFor(h.id).flat?.storeys ?? 4) / 1.6) : H_HOUSE);
  for (const s of shops) shadowOf(ctx, s, H_SHOP * (SHOP_TALL[s.kind] ?? 1));
  if (pz) shadowOf(ctx, T.pizzeria, H_SHOP);
  if (sc) shadowOf(ctx, T.school, H_BIG);
  if (pr) drawSatPrison(ctx);
  if (po) drawSatPolice(ctx);
  for (const s of shops) drawSatShop(ctx, s);
  for (const h of houses) drawSatHouse(ctx, h);
  if (pz) drawSatPizzeria(ctx);
  if (sc) drawSatSchool(ctx);
  paintLamps(ctx, r);
  paintSigns(ctx, r);
  const trees: Tree[] = [];
  for (const t of T.deco) if (ptIn(t, r, t.r * 2 + 10)) trees.push(t);
  for (const t of T.trees) if (ptIn(t, r, t.r * 2 + 10)) trees.push({ ...t, k: 'round' });
  for (const R of T.roundabouts) if (ptIn(R, r, 60)) trees.push({ x: R.x, y: R.y, r: R.island * 0.34, k: 'round' });
  for (const t of trees) treeShadow(ctx, t);
  for (const t of trees) canopy(ctx, t);
  // labels on top of everything
  for (const h of houses) label(ctx, String(h.num), h.cx, h.cy, 12, 99);
  for (const s of shops) label(ctx, s.name, s.cx, s.cy, 11, s.hw * 2 + 8);
  if (pz) label(ctx, 'Pizzeria Pool', T.pizzeria.cx, T.pizzeria.cy + 30, 13, 200);
  if (sc) label(ctx, 'School', T.school.cx, T.school.cy - 34, 13, 200);
  if (pr) label(ctx, 'Town Prison', T.prison.cx, T.prison.cy, 13, 200);
  if (po) label(ctx, 'Police Station', T.police.cx, T.police.cy, 12, 160);
}

// ---------------------------------------------------------------------------------------------------------------
// The tile cache

const TILE = 256;
/** Tiles are painted at most this many pixels per map unit (sharp on phones without using too much memory). */
const MAX_RES = 2;

export interface SatelliteLayer {
  /**
   * Draw the town under the camera. `s` is device pixels per map unit and (ox, oy) where map (0, 0) lands, in
   * device pixels; `view` is what the camera sees (map units). `detail` is how sharp to paint the tiles (pixels per
   * map unit, `s` if not given).
   */
  draw(ctx: Ctx, view: Rect, s: number, ox: number, oy: number, detail?: number): void;
  dispose(): void;
}

export function createSatellite(): SatelliteLayer {
  const tiles = new Map<number, { c: HTMLCanvasElement; used: number }>();
  const spare: HTMLCanvasElement[] = [];
  let res = 0, px = 0, frame = 0;
  const key = (ix: number, iy: number) => (ix + 64) * 4096 + (iy + 64);

  const paintTile = (ix: number, iy: number) => {
    const c = spare.pop() ?? document.createElement('canvas');
    if (c.width !== px) { c.width = px; c.height = px; }
    const g = c.getContext('2d')!;
    const k = px / TILE;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, px, px);
    g.setTransform(k, 0, 0, k, -ix * TILE * k, -iy * TILE * k);
    paintSatellite(g, { x: ix * TILE, y: iy * TILE, w: TILE, h: TILE });
    tiles.set(key(ix, iy), { c, used: frame });
  };

  return {
    draw(ctx, view, s, ox, oy, detail = s) {
      frame++;
      const want = Math.min(MAX_RES, Math.round(detail * 4) / 4);
      if (want !== res) {
        // a new size (the window changed): start again
        for (const t of tiles.values()) spare.push(t.c);
        tiles.clear();
        res = want; px = Math.round(TILE * res);
      }
      const ix0 = Math.floor(view.x / TILE), ix1 = Math.floor((view.x + view.w) / TILE);
      const iy0 = Math.floor(view.y / TILE), iy1 = Math.floor((view.y + view.h) / TILE);
      let painted = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = true;
      for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
        let t = tiles.get(key(ix, iy));
        if (!t) { paintTile(ix, iy); painted++; t = tiles.get(key(ix, iy))!; }
        t.used = frame;
        // whole device pixels at the edges, so tiles meet without hairline gaps
        const x0 = Math.round(s * ix * TILE + ox), x1 = Math.round(s * (ix + 1) * TILE + ox);
        const y0 = Math.round(s * iy * TILE + oy), y1 = Math.round(s * (iy + 1) * TILE + oy);
        ctx.drawImage(t.c, x0, y0, x1 - x0, y1 - y0);
      }
      // get one tile just outside the view ready (one per frame, so driving stays smooth)
      if (!painted) {
        outer: for (let iy = iy0 - 1; iy <= iy1 + 1; iy++) for (let ix = ix0 - 1; ix <= ix1 + 1; ix++) {
          if (!tiles.has(key(ix, iy))) { paintTile(ix, iy); tiles.get(key(ix, iy))!.used = frame; break outer; }
        }
      }
      // forget the tiles not used for longest when there are too many
      const max = (ix1 - ix0 + 4) * (iy1 - iy0 + 4);
      if (tiles.size > max) {
        const old = [...tiles.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, tiles.size - max);
        for (const [k, t] of old) { tiles.delete(k); spare.push(t.c); }
      }
    },
    dispose() {
      for (const t of tiles.values()) { t.c.width = 0; t.c.height = 0; }
      for (const c of spare) { c.width = 0; c.height = 0; }
      tiles.clear(); spare.length = 0;
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Drawn every frame on top of the tiles

/** A car's shadow on the road, falling the same way as everything else's. Map units. */
export function carShadow(ctx: Ctx, x: number, y: number, a: number, hl: number, hw: number) {
  ctx.save();
  ctx.translate(x + SUN.x * 6, y + SUN.y * 6); ctx.rotate(a);
  ctx.fillStyle = 'rgba(10,14,8,.38)'; rr(ctx, -hl, -hw, hl * 2, hw * 2, hw * 0.8); ctx.fill();
  ctx.restore();
}

/** Ducks paddling round the pond, leaving a little wake. */
export function drawPondLife(ctx: Ctx, t: number, reduced: boolean) {
  const P = TOWN.pond;
  for (const [sp, ph, rx, ry] of [[0.35, 0, 52, 26], [-0.25, 2.4, 34, 20]]) {
    const a = reduced ? ph : t * sp + ph;
    const x = P.x + Math.cos(a) * rx, y = P.y + Math.sin(a) * ry;
    const dir = Math.atan2(Math.cos(a) * ry * Math.sign(sp || 1), -Math.sin(a) * rx * Math.sign(sp || 1));
    ctx.save(); ctx.translate(x, y); ctx.rotate(dir);
    ctx.strokeStyle = 'rgba(220,236,240,.22)'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(-9, -4); ctx.quadraticCurveTo(-4, -1.5, -2, 0); ctx.quadraticCurveTo(-4, 1.5, -9, 4); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(1, 1.2, 4.2, 3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8C6B4A'; ctx.beginPath(); ctx.ellipse(0, 0, 4.2, 3, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2F5A3A'; ctx.beginPath(); ctx.arc(3.4, 0, 1.7, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

/** A soft dark edge round the picture, like a lens (drawn stretched over the screen). */
export function makeVignette(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 30, 64, 64, 92);
  gr.addColorStop(0, 'rgba(8,12,6,0)'); gr.addColorStop(1, 'rgba(8,12,6,.34)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return c;
}
