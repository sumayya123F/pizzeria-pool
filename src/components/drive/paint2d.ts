// Painting the town from above on a 2D canvas: the shared look of the 2D drive (render2d.ts) and the minimap.
// Soft, toy-like colours: lavender roads with cream pavements and rounded kerbs, mint-green grass, round trees,
// buildings as rounded tiles with puffy roofs. World units, called with the camera transform already set.

import { TOWN, carParkLot, footCorners, inBay, type Bay, type Fillet, type Footprint, type House, type Pt, type Rect, type Shop, type Tree } from '../../game/drive';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const FONT = 'Fredoka, Nunito, system-ui, sans-serif';

/** The town's colours (shared with the 3D town and the SVG map, so every view looks like the same toy town). */
export const PAL = {
  grass: '#7DB85A', grassDark: '#6CA64C', meadow: '#8EC167', walk: '#D9D5CC', kerb: '#BAB5AB',
  road: '#6E7379', highway: '#63686E', ramp: '#6E7379', line: '#F1EEE2', edgeLine: '#F4F3EE', barrier: '#C4553F',
  water: '#4D9CC3', waterLight: '#7EBCD8', sea: '#3F8FBF', sand: '#EAD9A6', foam: '#E8F4F8', sign: '#1F5FAF', island: '#86B865', flower: '#E0889C',
  tree: '#4C9748', treeLight: '#69AD58', pine: '#3A7C50', fruit: '#D4534A', bush: '#539B4C', trunk: '#86603F',
  shadow: 'rgba(20,30,40,.2)',
};

export function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function inView(r: Rect, v: Rect | null, pad = 40) {
  return !v || (r.x + r.w > v.x - pad && r.x < v.x + v.w + pad && r.y + r.h > v.y - pad && r.y < v.y + v.h + pad);
}

/** Each road edge's bounding box (for skipping what's off screen). */
const EDGE_BOX: Rect[] = TOWN.edges.map((e) => {
  const xs = e.pts.map((p) => p.x), ys = e.pts.map((p) => p.y);
  const m = e.hw + TOWN.walk;
  return { x: Math.min(...xs) - m, y: Math.min(...ys) - m, w: Math.max(...xs) - Math.min(...xs) + 2 * m, h: Math.max(...ys) - Math.min(...ys) + 2 * m };
});

function line(ctx: Ctx, pts: Pt[]) {
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

/** A kerb corner: from the corner along to t1, round the arc to t2, back to the corner. */
function fillet(ctx: Ctx, f: Fillet) {
  const a1 = Math.atan2(f.t1.y - f.o.y, f.t1.x - f.o.x), a2 = Math.atan2(f.t2.y - f.o.y, f.t2.x - f.o.x);
  const d = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
  ctx.moveTo(f.k.x, f.k.y);
  ctx.lineTo(f.t1.x, f.t1.y);
  ctx.arc(f.o.x, f.o.y, f.r, a1, a1 + d, d < 0);
  ctx.closePath();
}

// ----- parking bays in front of the shops (shared with the 3D town) -----

/** A point in a bay's frame: `u` along the road from its middle, `v` across it (towards the shop is plus). */
export function bayPt(b: Bay, u: number, v: number): Pt {
  const ux = Math.cos(b.a), uy = Math.sin(b.a);
  return { x: b.x + ux * u - uy * v, y: b.y + uy * u + ux * v };
}
/** The bay's lay-by outline (a stadium: straight sides, round ends), starting on the road side. */
export function bayOutline(b: Bay, step = 4): Pt[] {
  const l = b.hl - b.hw, out: Pt[] = [];
  const n = Math.max(6, Math.ceil((Math.PI * b.hw) / step)), m = Math.max(2, Math.ceil((2 * l) / step));
  for (let k = 0; k < m; k++) out.push(bayPt(b, -l + (2 * l * k) / m, -b.hw));
  for (let k = 0; k <= n; k++) { const t = -Math.PI / 2 + (Math.PI * k) / n; out.push(bayPt(b, l + Math.cos(t) * b.hw, Math.sin(t) * b.hw)); }
  for (let k = 1; k < m; k++) out.push(bayPt(b, l - (2 * l * k) / m, b.hw));
  for (let k = 0; k <= n; k++) { const t = Math.PI / 2 + (Math.PI * k) / n; out.push(bayPt(b, -l + Math.cos(t) * b.hw, Math.sin(t) * b.hw)); }
  return out;
}
/** The painted box round a bay (bay frame: half its length and width). */
export const bayBox = (b: Bay) => ({ u: b.hl - b.hw + 4, v: b.hw - 2 });
/** How far the paving in front of a shop reaches, past its bay's middle (up to the shop's door). */
const PLAZA = 32;

/** Where a bay's ends are on a straight segment (for a road-coloured capsule stroke). */
function bayEnds(b: Bay): [Pt, Pt] {
  const l = b.hl - b.hw;
  return [bayPt(b, -l, 0), bayPt(b, l, 0)];
}

/** The white lines of a bay, a big "P", and a little tag in the shop's colour on the pavement at its end. */
function bayMarks(ctx: Ctx, s: Shop) {
  const b = s.bay, box = bayBox(b);
  ctx.save();
  ctx.translate(b.x, b.y); ctx.rotate(b.a);
  ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
  ctx.strokeRect(-box.u, -box.v, box.u * 2, box.v * 2);
  ctx.restore();
  // the letters stand upright on the screen (the map is never turned)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.font = `700 20px ${FONT}`;
  ctx.fillText('P', b.x, b.y + 1);
  const t = bayPt(b, b.hl + 7, 6);
  ctx.fillStyle = '#FFFFFF'; rr(ctx, t.x - 8, t.y - 8, 16, 16, 5); ctx.fill();
  ctx.fillStyle = s.color; rr(ctx, t.x - 6.5, t.y - 6.5, 13, 13, 4); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.font = `700 10px ${FONT}`;
  ctx.fillText('P', t.x, t.y + 0.5);
}

/** The ground: grass, pavements, the park, roads with their markings, roundabout islands, the highway's barriers. */
export function paintRoads(ctx: Ctx, v: Rect | null, o: { detail: boolean; scale?: number } = { detail: true }) {
  const T = TOWN;
  const vis = T.edges.filter((_, i) => inView(EDGE_BOX[i], v, 10));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // pavements (the highway gets a grassy verge instead: its band is drawn in the verge colour)
  for (const e of vis) {
    ctx.strokeStyle = e.kind === 'highway' || e.kind === 'ramp' ? PAL.grassDark : PAL.walk;
    ctx.lineWidth = 2 * (e.hw + T.walk);
    ctx.beginPath(); line(ctx, e.pts); ctx.stroke();
  }
  // the Coast Road carrying on past the edge of the map
  const hwHw = T.edges.find((e) => e.kind === 'highway')?.hw ?? 70;
  ctx.strokeStyle = PAL.grassDark; ctx.lineWidth = 2 * (hwHw + T.walk);
  for (const t of T.tails) { ctx.beginPath(); line(ctx, t); ctx.stroke(); }
  ctx.fillStyle = PAL.walk;
  ctx.beginPath(); for (const f of T.walkFillets) fillet(ctx, f); ctx.fill();
  // the turning heads at the ends of the closes
  const bulbs = T.bulbs.filter((c) => inView({ x: c.x - c.r, y: c.y - c.r, w: 2 * c.r, h: 2 * c.r }, v, 40));
  ctx.beginPath(); for (const c of bulbs) { ctx.moveTo(c.x + c.r + T.walk, c.y); ctx.arc(c.x, c.y, c.r + T.walk, 0, TAU); } ctx.fill();
  // paving in front of each shop, from its parking bay up to the door
  const shops = T.shops.filter((s) => inView({ x: s.bay.x - s.bay.hl, y: s.bay.y - s.bay.hl, w: s.bay.hl * 2, h: s.bay.hl * 2 }, v, 40));
  for (const s of shops) {
    const b = s.bay, l = b.hl + 4;
    const q = [bayPt(b, -l, 0), bayPt(b, l, 0), bayPt(b, l, PLAZA), bayPt(b, -l, PLAZA)];
    ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y); for (const p of q.slice(1)) ctx.lineTo(p.x, p.y); ctx.closePath(); ctx.fill();
  }
  // the park: open grass, drawn over the pavement where you can drive in
  for (const c of T.park) {
    ctx.fillStyle = PAL.meadow;
    ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, TAU); ctx.fill();
  }
  // a darker kerb line round the roads
  if (o.detail) {
    for (const e of vis) {
      if (e.kind === 'highway' || e.kind === 'ramp') continue;
      ctx.strokeStyle = PAL.kerb; ctx.lineWidth = 2 * e.hw + 5;
      ctx.beginPath(); line(ctx, e.pts); ctx.stroke();
    }
    for (const s of shops) { ctx.strokeStyle = PAL.kerb; ctx.lineWidth = 2 * s.bay.hw + 5; ctx.beginPath(); line(ctx, bayEnds(s.bay)); ctx.stroke(); }
    ctx.fillStyle = PAL.kerb;
    ctx.beginPath(); for (const c of bulbs) { ctx.moveTo(c.x + c.r + 2.5, c.y); ctx.arc(c.x, c.y, c.r + 2.5, 0, TAU); } ctx.fill();
  }
  ctx.strokeStyle = PAL.highway; ctx.lineWidth = 2 * hwHw;
  for (const t of T.tails) { ctx.beginPath(); line(ctx, t); ctx.stroke(); }
  ctx.fillStyle = PAL.road;
  ctx.beginPath(); for (const c of bulbs) { ctx.moveTo(c.x + c.r, c.y); ctx.arc(c.x, c.y, c.r, 0, TAU); } ctx.fill();
  for (const e of vis) {
    ctx.strokeStyle = e.kind === 'highway' ? PAL.highway : PAL.road;
    ctx.lineWidth = 2 * e.hw;
    ctx.beginPath(); line(ctx, e.pts); ctx.stroke();
  }
  // the parking bays: lay-bys off the side of the street
  for (const s of shops) { ctx.strokeStyle = PAL.road; ctx.lineWidth = 2 * s.bay.hw; ctx.beginPath(); line(ctx, bayEnds(s.bay)); ctx.stroke(); }
  ctx.fillStyle = PAL.road;
  ctx.beginPath(); for (const f of T.fillets) fillet(ctx, f); ctx.fill();
  // roundabout islands: grass and flowers in a round kerb
  for (const R of T.roundabouts) {
    ctx.fillStyle = PAL.walk; ctx.beginPath(); ctx.arc(R.x, R.y, R.island, 0, TAU); ctx.fill();
    ctx.fillStyle = PAL.island; ctx.beginPath(); ctx.arc(R.x, R.y, R.island - 5, 0, TAU); ctx.fill();
    if (o.detail) {
      ctx.fillStyle = PAL.flower;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; ctx.beginPath(); ctx.arc(R.x + Math.cos(a) * R.island * 0.6, R.y + Math.sin(a) * R.island * 0.6, 4, 0, TAU); ctx.fill(); }
      ctx.fillStyle = PAL.tree; ctx.beginPath(); ctx.arc(R.x, R.y, R.island * 0.32, 0, TAU); ctx.fill();
    }
  }
  if (!o.detail) return;
  // markings: dashed middle lines on two-way roads; the highway's edge lines; the median barrier
  ctx.lineCap = 'butt';
  ctx.strokeStyle = PAL.line; ctx.lineWidth = 3; ctx.setLineDash([16, 18]);
  ctx.beginPath();
  for (const e of vis) {
    if (e.kind === 'highway' || e.oneway) continue;
    line(ctx, trimmed(e.pts, e.kind === 'ramp' ? 60 : 56));
  }
  ctx.stroke();
  // highway lanes
  ctx.setLineDash([22, 26]); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,.8)';
  ctx.beginPath();
  for (const e of vis) if (e.kind === 'highway') { for (const s of [-1, 1]) line(ctx, offset(e.pts, s * 33)); }
  ctx.stroke();
  ctx.setLineDash([]);
  for (const s of shops) bayMarks(ctx, s);
  ctx.lineCap = 'round';
  for (const pts of [...T.barriers.map((b) => b.pts), ...T.tails]) {
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 9; ctx.beginPath(); line(ctx, pts); ctx.stroke();
    ctx.strokeStyle = PAL.barrier; ctx.lineWidth = 5; ctx.beginPath(); line(ctx, pts); ctx.stroke();
  }
  // guard rails along the outside of the highway and slip roads, where nothing joins
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (const run of guardRails()) line(ctx, run);
  ctx.stroke();
}

let RAILS: Pt[][] | null = null;
/** Runs of guard rail beside the highway and the slip roads (gaps where another road joins). */
export function guardRails(): Pt[][] {
  if (RAILS) return RAILS;
  const T = TOWN, out: Pt[][] = [];
  for (const e of T.edges) {
    if (e.kind !== 'highway' && e.kind !== 'ramp') continue;
    for (const s of [-1, 1]) {
      let run: Pt[] = [];
      for (const p of offset(e.pts, s * (e.hw + 5))) {
        if (!T.edges.some((f) => f !== e && near(f.pts, p, f.hw + 10))) run.push(p);
        else { if (run.length > 1) out.push(run); run = []; }
      }
      if (run.length > 1) out.push(run);
    }
  }
  return (RAILS = out);
}

const near = (pts: Pt[], p: Pt, r: number) => {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const vx = b.x - a.x, vy = b.y - a.y, l2 = vx * vx + vy * vy;
    const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2)) : 0;
    if (Math.hypot(a.x + vx * t - p.x, a.y + vy * t - p.y) < r) return true;
  }
  return false;
};

/** The polyline without `cut` units at each end (keeps the paint out of the junctions). */
export function trimmed(pts: Pt[], cut: number): Pt[] {
  let L = 0;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) { L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); cum.push(L); }
  if (L < cut * 2 + 10) return [pts[0]];
  const at = (s: number): Pt => {
    let i = 1;
    while (i < pts.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
    return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t };
  };
  return [at(cut), ...pts.filter((_, i) => cum[i] > cut && cum[i] < L - cut), at(L - cut)];
}
export function offset(pts: Pt[], off: number): Pt[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: p.x - ((b.y - a.y) / l) * off, y: p.y + ((b.x - a.x) / l) * off };
  });
}

/** Run `draw` in a footprint's own frame: x across its front (to the right seen from the street), y towards the street. */
export function inFootFrame(ctx: Ctx, f: Footprint, draw: () => void) {
  ctx.save();
  ctx.translate(f.cx, f.cy);
  ctx.rotate(f.facing - Math.PI / 2);
  draw();
  ctx.restore();
}

/** A puffy rounded roof seen from above: a soft shadow, the roof, a lighter top. */
function puffy(ctx: Ctx, hw: number, hd: number, color: string, light: string, r: number) {
  ctx.fillStyle = PAL.shadow; rr(ctx, -hw + 6, -hd + 7, hw * 2, hd * 2, r); ctx.fill();
  ctx.fillStyle = color; rr(ctx, -hw, -hd, hw * 2, hd * 2, r); ctx.fill();
  ctx.fillStyle = light; rr(ctx, -hw + 6, -hd + 5, hw * 2 - 12, hd - 4, r * 0.7); ctx.fill();
}

export function drawHouse(ctx: Ctx, h: House, label = true) {
  inFootFrame(ctx, h, () => {
    // the path up to the door
    const dx = (h.door.x - h.cx) * Math.cos(h.facing - Math.PI / 2) + (h.door.y - h.cy) * Math.sin(h.facing - Math.PI / 2);
    ctx.fillStyle = PAL.walk; rr(ctx, dx - 7, h.hd - 2, 14, 30, 6); ctx.fill();
    puffy(ctx, h.hw, h.hd, h.color, mixHex(h.color, '#FFFFFF', 0.35), 18);
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(h.hw * 0.55, -h.hd * 0.45, 7, 0, TAU); ctx.fill();   // a round chimney
    ctx.fillStyle = h.trim; ctx.beginPath(); ctx.arc(h.hw * 0.55, -h.hd * 0.45, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7A4B2A'; rr(ctx, dx - 7, h.hd - 5, 14, 6, 3); ctx.fill();
    if (label) {
      ctx.fillStyle = '#FFFDF6'; rr(ctx, -13, -2, 26, 18, 9); ctx.fill();
      ctx.fillStyle = '#3A2A1C'; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(h.num), 0, 7.5);
    }
  });
}

export function drawShop(ctx: Ctx, s: Shop, label = true) {
  inFootFrame(ctx, s, () => {
    puffy(ctx, s.hw, s.hd, '#FFF3E0', '#FFFFFF', 16);
    // a scalloped awning along the front
    const n = Math.max(5, Math.round(s.hw / 9));
    for (let k = 0; k < n; k++) {
      ctx.fillStyle = k % 2 ? '#FFFFFF' : s.color;
      const x = -s.hw + 4 + (k * (s.hw * 2 - 8)) / n, w = (s.hw * 2 - 8) / n;
      ctx.beginPath(); ctx.rect(x, s.hd - 10, w, 10); ctx.arc(x + w / 2, s.hd, w / 2, 0, Math.PI); ctx.fill();
    }
    if (s.kind === 'Library') openBook(ctx, 0, -s.hd + 17, s.color);
    if (s.kind === 'Homes') { // a little sofa
      ctx.fillStyle = s.color; rr(ctx, -14, -s.hd + 10, 28, 12, 4); ctx.fill();
      rr(ctx, -16, -s.hd + 16, 32, 9, 4); ctx.fill();
      ctx.fillStyle = '#FFF1E6'; rr(ctx, -10, -s.hd + 15, 20, 5, 2); ctx.fill();
    }
    if (label) {
      ctx.fillStyle = '#3A2A1C'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      fitName(ctx, s.name, 0, -4, s.hw * 2 - 12);
    }
  });
}

/** The library's sign from above: an open book in its colour, white pages with lines on them. */
function openBook(ctx: Ctx, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x, y + 9); ctx.lineTo(x - 19, y + 6); ctx.lineTo(x - 19, y - 9); ctx.lineTo(x, y - 6); ctx.lineTo(x + 19, y - 9); ctx.lineTo(x + 19, y + 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + sd, y + 6); ctx.lineTo(x + sd * 16, y + 3); ctx.lineTo(x + sd * 16, y - 9); ctx.lineTo(x + sd, y - 6); ctx.closePath(); ctx.fill(); }
  ctx.strokeStyle = '#B8AFC8'; ctx.lineWidth = 1.2;
  for (const sd of [-1, 1]) for (const k of [-3, 0, 3]) { ctx.beginPath(); ctx.moveTo(x + sd * 4, y + k - 1); ctx.lineTo(x + sd * 13, y + k - 2.5); ctx.stroke(); }
}

function fitName(ctx: Ctx, name: string, x: number, y: number, maxW: number) {
  let px = 15;
  ctx.font = `700 ${px}px ${FONT}`;
  const words = name.split(' ');
  if (ctx.measureText(name).width <= maxW || words.length < 2) {
    while (px > 8 && ctx.measureText(name).width > maxW) { px--; ctx.font = `700 ${px}px ${FONT}`; }
    ctx.fillText(name, x, y); return;
  }
  const mid = Math.ceil(words.length / 2), a = words.slice(0, mid).join(' '), b = words.slice(mid).join(' ');
  while (px > 8 && Math.max(ctx.measureText(a).width, ctx.measureText(b).width) > maxW) { px--; ctx.font = `700 ${px}px ${FONT}`; }
  ctx.fillText(a, x, y - px * 0.55); ctx.fillText(b, x, y + px * 0.55);
}

export function drawTree(ctx: Ctx, t: Tree) {
  const { x, y, r } = t;
  ctx.fillStyle = PAL.shadow; ctx.beginPath(); ctx.arc(x + r * 0.3, y + r * 0.35, r, 0, TAU); ctx.fill();
  if (t.k === 'pine') {
    ctx.fillStyle = PAL.pine; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = '#5DBE7E'; ctx.beginPath(); ctx.arc(x - r * 0.15, y - r * 0.15, r * 0.55, 0, TAU); ctx.fill();
    return;
  }
  ctx.fillStyle = t.k === 'bush' ? PAL.bush : PAL.tree; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.treeLight; ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.28, r * 0.55, 0, TAU); ctx.fill();
  if (t.k === 'fruit') {
    ctx.fillStyle = PAL.fruit;
    for (const [a, d] of [[0.3, 0.55], [2.2, 0.5], [4.1, 0.6]]) { ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * d, y + Math.sin(a) * r * d, r * 0.16, 0, TAU); ctx.fill(); }
  }
}

/** Everything that doesn't move. */
export function paintTown(ctx: Ctx, v: Rect | null, o: { detail: boolean; t?: number; reduced?: boolean } = { detail: true }) {
  const T = TOWN;
  ctx.fillStyle = PAL.grass;
  if (v) ctx.fillRect(v.x - 60, v.y - 60, v.w + 120, v.h + 120); else ctx.fillRect(-400, -400, T.w + 800, T.h + 800);
  // the sea along the south-west, with a sandy beach
  paintSea(ctx, o.detail);
  paintRoads(ctx, v, { detail: o.detail });
  // the school field: a running track round a pitch
  const F = T.field;
  ctx.fillStyle = '#FF9F7A'; ctx.beginPath(); ctx.ellipse(F.x, F.y, F.rx, F.ry, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#7DD35E'; ctx.beginPath(); ctx.ellipse(F.x, F.y, F.rx - 16, F.ry - 16, 0, 0, TAU); ctx.fill();
  if (o.detail) {
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(F.x, F.y - F.ry + 18); ctx.lineTo(F.x, F.y + F.ry - 18); ctx.stroke();
    ctx.beginPath(); ctx.arc(F.x, F.y, 22, 0, TAU); ctx.stroke();
  }
  // the pond
  const P = T.pond;
  ctx.fillStyle = PAL.walk; ctx.beginPath(); ctx.ellipse(P.x, P.y, P.rx + 8, P.ry + 8, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.water; ctx.beginPath(); ctx.ellipse(P.x, P.y, P.rx, P.ry, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = PAL.waterLight; ctx.beginPath(); ctx.ellipse(P.x - 22, P.y - 16, P.rx * 0.45, P.ry * 0.3, 0, 0, TAU); ctx.fill();
  if (o.detail) {
    const t = o.reduced ? 1 : (o.t ?? 0) * 0.4;
    const dx = P.x + Math.cos(t) * 50, dy = P.y + Math.sin(t) * 24;
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(dx, dy, 7, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFC23A'; ctx.beginPath(); ctx.arc(dx + 5, dy - 2, 2.5, 0, TAU); ctx.fill();
  }
  // the car park by the pizzeria, and its driveway off the road
  const lots = carParkLot(T);
  if (lots) inFootFrame(ctx, lots.drive, () => { const d = lots.drive; ctx.fillStyle = '#A9AED2'; ctx.fillRect(-d.hw, -d.hd, d.hw * 2, d.hd * 2); });
  inFootFrame(ctx, T.carPark, () => {
    const c = T.carPark;
    ctx.fillStyle = '#A9AED2'; rr(ctx, -c.hw, -c.hd, c.hw * 2, c.hd * 2, 16); ctx.fill();
    if (o.detail) {
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(k * 22, -c.hd + 8); ctx.lineTo(k * 22, -c.hd + 40); ctx.stroke(); }
    }
  });
  for (const s of T.shops) if (s.kind !== 'School' && inView(s, v)) drawShop(ctx, s, o.detail);
  for (const h of T.houses) if (inView(h, v)) drawHouse(ctx, h, o.detail);
  drawPizzeria(ctx, o.detail);
  drawSchool(ctx, o.detail);
  drawPrison(ctx, o.detail);
  drawPolice(ctx, o.detail);
  const tv = (c: Pt & { r: number }) => !v || (c.x > v.x - 60 && c.x < v.x + v.w + 60 && c.y > v.y - 60 && c.y < v.y + v.h + 60);
  for (const c of T.deco) if (tv(c)) drawTree(ctx, c);
  for (const c of T.trees) if (tv(c)) drawTree(ctx, { ...c, k: 'round' });
  if (o.detail) for (const s of T.signs) {
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.a + Math.PI / 2);
    ctx.fillStyle = '#FFFFFF'; rr(ctx, -44, -11, 88, 22, 11); ctx.fill();
    ctx.fillStyle = '#FF5A4E'; rr(ctx, -41, -8, 82, 16, 8); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.font = `700 9px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Welcome to Slice Street', 0, 0.5);
    ctx.restore();
  }
  if (o.detail) for (const x of T.exits) paintExit(ctx, x);
}

/** The beach and the sea beyond the coast line. */
export function paintSea(ctx: Ctx, detail = true) {
  const T = TOWN;
  if (!T.sea.length) return;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = PAL.sand; ctx.lineWidth = 110;
  ctx.beginPath(); line(ctx, T.coast); ctx.stroke();
  ctx.fillStyle = PAL.sea;
  ctx.beginPath(); ctx.moveTo(T.sea[0].x, T.sea[0].y); for (const p of T.sea.slice(1)) ctx.lineTo(p.x, p.y); ctx.closePath(); ctx.fill();
  if (detail) {
    ctx.strokeStyle = PAL.foam; ctx.lineWidth = 5; ctx.setLineDash([30, 22]);
    ctx.beginPath(); line(ctx, T.coast); ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** A blue junction sign on the highway verge: the junction number and where the slip road goes. */
export function paintExit(ctx: Ctx, x: { x: number; y: number; a: number; no: number; to: string[] }) {
  ctx.save(); ctx.translate(x.x, x.y); ctx.rotate(x.a + Math.PI / 2);
  const w = 96, h = 18 + 12 * x.to.length;
  ctx.fillStyle = '#FFFFFF'; rr(ctx, -w / 2 - 3, -h / 2 - 3, w + 6, h + 6, 6); ctx.fill();
  ctx.fillStyle = PAL.sign; rr(ctx, -w / 2, -h / 2, w, h, 5); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `800 10px ${FONT}`; ctx.fillText(`Junction ${x.no}`, 0, -h / 2 + 9);
  ctx.font = `700 9px ${FONT}`;
  x.to.forEach((t, k) => ctx.fillText(t, 0, -h / 2 + 22 + k * 12));
  ctx.restore();
}

function drawPizzeria(ctx: Ctx, detail: boolean) {
  const P = TOWN.pizzeria;
  inFootFrame(ctx, P, () => {
    puffy(ctx, P.hw, P.hd, '#FF5A4E', '#FF8A73', 26);
    // a pizza on the roof
    ctx.fillStyle = '#E8A45C'; ctx.beginPath(); ctx.arc(0, -4, 34, 0, TAU); ctx.fill();
    ctx.fillStyle = '#E0452F'; ctx.beginPath(); ctx.arc(0, -4, 28, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFE08A'; ctx.beginPath(); ctx.arc(0, -4, 24, 0, TAU); ctx.fill();
    ctx.fillStyle = '#C8321F';
    for (const [x, y] of [[-9, -12], [8, -14], [10, 4], [-8, 7], [0, -3]]) { ctx.beginPath(); ctx.arc(x, y - 1, 4, 0, TAU); ctx.fill(); }
    for (let k = 0; k < 9; k++) { ctx.fillStyle = k % 2 ? '#FFFFFF' : '#3DBE6A'; ctx.fillRect(-P.hw + 8 + k * ((P.hw * 2 - 16) / 9), P.hd - 10, (P.hw * 2 - 16) / 9, 10); }
    if (detail) {
      ctx.fillStyle = '#FFFFFF'; ctx.font = `700 15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PIZZERIA POOL', 0, P.hd - 26);
    }
  });
}

function drawSchool(ctx: Ctx, detail: boolean) {
  const S = TOWN.school;
  inFootFrame(ctx, S, () => {
    puffy(ctx, S.hw, S.hd, '#FFB45E', '#FFD08F', 24);
    ctx.fillStyle = '#7FB8FF'; ctx.beginPath(); ctx.arc(0, -6, 18, 0, TAU); ctx.fill();   // the round clock tower
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(0, -6, 10, 0, TAU); ctx.fill();
    if (detail) {
      ctx.fillStyle = '#FFFFFF'; ctx.font = `700 17px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SCHOOL', 0, S.hd - 18);
    }
  });
}

function drawPrison(ctx: Ctx, detail: boolean) {
  const P = TOWN.prison;
  if (!(P.hw > 0)) return;
  inFootFrame(ctx, P, () => {
    // the yard inside the fence, the grey block at the back, a watchtower in each back corner
    ctx.fillStyle = '#D7D2C4'; rr(ctx, -P.hw, -P.hd, P.hw * 2, P.hd * 2, 6); ctx.fill();
    ctx.strokeStyle = '#6B7280'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); rr(ctx, -P.hw + 2, -P.hd + 2, P.hw * 2 - 4, P.hd * 2 - 4, 6); ctx.stroke(); ctx.setLineDash([]);
    puffy(ctx, P.hw * 0.65, P.hd * 0.45, '#9CA3AF', '#C9CDD3', 8);
    for (const sx of [-1, 1]) { ctx.fillStyle = '#4B5563'; ctx.beginPath(); ctx.arc(sx * (P.hw - 8), -P.hd + 8, 7, 0, TAU); ctx.fill(); }
    if (detail) {
      ctx.fillStyle = '#FFFFFF'; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PRISON', 0, -P.hd * 0.35 + 2);
    }
  });
}

function drawPolice(ctx: Ctx, detail: boolean) {
  const P = TOWN.police;
  if (!(P.hw > 0)) return;
  inFootFrame(ctx, P, () => {
    // a white block with a blue band round the roof
    ctx.fillStyle = '#2F5DA8'; rr(ctx, -P.hw, -P.hd, P.hw * 2, P.hd * 2, 6); ctx.fill();
    ctx.fillStyle = '#F2F5FA'; rr(ctx, -P.hw + 5, -P.hd + 5, P.hw * 2 - 10, P.hd * 2 - 10, 4); ctx.fill();
    ctx.fillStyle = '#4C8DFF'; ctx.beginPath(); ctx.arc(P.hw * 0.45, P.hd - 8, 5, 0, TAU); ctx.fill();
    if (detail) {
      ctx.fillStyle = '#1E3F7A'; ctx.font = `700 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('POLICE', 0, 0);
    }
  });
}

/** A footprint's outline as a closed path. */
export function footPath(ctx: Ctx, f: Footprint, pad = 0) {
  const c = footCorners(f, pad);
  ctx.beginPath(); ctx.moveTo(c[0].x, c[0].y); for (const p of c.slice(1)) ctx.lineTo(p.x, p.y); ctx.closePath();
}

/** Mix two #rrggbb colours. */
export function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

/** Street lamps (map units): along the pavements of the streets and beside the slip roads, clear of the doors. */
export const LAMPS: Pt[] = (() => {
  const T = TOWN, out: Pt[] = [];
  const doors = [...T.houses.map((h) => h.door), ...T.shops.map((s) => s.door), T.pizzeria.door];
  for (const e of T.edges) {
    if (e.kind === 'ring' || e.kind === 'highway') continue;
    let side = e.id % 2 ? 1 : -1;
    for (const p of offsetAlong(e.pts, 80, 190)) {
      side = -side;
      const q = { x: p.x - p.dy * side * (e.hw + T.walk * 0.55), y: p.y + p.dx * side * (e.hw + T.walk * 0.55) };
      if (doors.some((d) => Math.hypot(d.x - q.x, d.y - q.y) < 46)) continue;
      if (T.shops.some((s) => inBay(q, s.bay, 30))) continue;   // clear of the parking bays
      if (T.edges.some((f) => f !== e && near(f.pts, q, f.hw + 6))) continue;
      if (out.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < 90)) continue;
      out.push({ x: Math.round(q.x), y: Math.round(q.y) });
    }
  }
  return out;
})();

/** Points every `step` along a polyline, starting `from` in and stopping as far short of the end. */
function offsetAlong(pts: Pt[], from: number, step: number) {
  const out: (Pt & { dx: number; dy: number })[] = [];
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  for (let s = from; s <= L - from; s += step) {
    let acc = 0;
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
      if (acc + l >= s) {
        const t = (s - acc) / (l || 1);
        out.push({ x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t, dx: (pts[i].x - pts[i - 1].x) / (l || 1), dy: (pts[i].y - pts[i - 1].y) / (l || 1) });
        break;
      }
      acc += l;
    }
  }
  return out;
}

/** The pizza pod (or any car) from above, pointing along +x, centred on (0, 0). */
export function drawCarTop(ctx: Ctx, paint: string, o: { roofSign?: boolean; /** whose roof sign (default the pizza) */ work?: string; stripes?: boolean; hl: number; hw: number; brake?: boolean; npc?: number }) {
  const { hl, hw } = o;
  const dark = mixHex(paint, '#000000', 0.25), light = mixHex(paint, '#FFFFFF', 0.4);
  ctx.fillStyle = 'rgba(30,40,80,.22)'; rr(ctx, -hl + 3, -hw + 4, hl * 2, hw * 2, hw); ctx.fill();
  ctx.fillStyle = '#3B3550';
  for (const [x, y] of [[hl * 0.55, -hw - 1.5], [hl * 0.55, hw - 3.5], [-hl * 0.55, -hw - 1.5], [-hl * 0.55, hw - 3.5]]) { rr(ctx, x - 5, y, 10, 5, 2.5); ctx.fill(); }
  ctx.fillStyle = dark; rr(ctx, -hl, -hw, hl * 2, hw * 2, hw); ctx.fill();
  ctx.fillStyle = paint; rr(ctx, -hl + 1.5, -hw + 1.5, hl * 2 - 3, hw * 2 - 3, hw - 1.5); ctx.fill();
  ctx.fillStyle = light; rr(ctx, -hl + 5, -hw + 3, hl * 2 - 14, hw * 0.7, hw * 0.35); ctx.fill();
  if (o.stripes) { ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fillRect(-hl + 2, -3.2, hl * 2 - 4, 2.2); ctx.fillRect(-hl + 2, 1, hl * 2 - 4, 2.2); }
  // the bubble: glass with a painted cap
  ctx.fillStyle = '#BDEBFF'; ctx.beginPath(); ctx.ellipse(-hl * 0.08, 0, hl * 0.5, hw * 0.72, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = paint; ctx.beginPath(); ctx.ellipse(-hl * 0.2, 0, hl * 0.3, hw * 0.6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.ellipse(hl * 0.22, -hw * 0.3, hl * 0.1, hw * 0.14, 0.4, 0, TAU); ctx.fill();
  // round bumpers and lamps
  ctx.strokeStyle = '#FFF4DF'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(hl - hw, 0, hw - 1.5, -0.9, 0.9); ctx.stroke();
  ctx.beginPath(); ctx.arc(-hl + hw, 0, hw - 1.5, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  ctx.fillStyle = '#FFF2A8';
  for (const y of [-hw * 0.55, hw * 0.55]) { ctx.beginPath(); ctx.arc(hl - 4, y, 2.6, 0, TAU); ctx.fill(); }
  ctx.fillStyle = o.brake ? '#FF3B2A' : '#FF8A7A';
  for (const y of [-hw * 0.55, hw * 0.55]) { ctx.beginPath(); ctx.arc(-hl + 3, y, 2.2, 0, TAU); ctx.fill(); }
  const ROOF_BADGE: Record<string, [string, string]> = { icecream: ['#FFF6EC', '#FF9DB8'], bakery: ['#FFF6EC', '#C98236'], salon: ['#E4F5F2', '#1F9A94'], cafe: ['#FFF4E6', '#6B4226'] };
  if (o.roofSign && o.work && ROOF_BADGE[o.work]) {
    // another shop's round sign, seen from above: its colours in rings
    const x = -hl * 0.2, [bg, fg] = ROOF_BADGE[o.work];
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(x + 1.5, 2, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3B3550'; ctx.beginPath(); ctx.arc(x, 0, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(x, 0, 7.4, 0, TAU); ctx.fill();
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(x, 0, 4.4, 0, TAU); ctx.fill();
  } else if (o.roofSign) {
    const x = -hl * 0.2;
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.arc(x + 1.5, 2, 9.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#E8A45C'; ctx.beginPath(); ctx.arc(x, 0, 9.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#E0452F'; ctx.beginPath(); ctx.arc(x, 0, 7.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFE08A'; ctx.beginPath(); ctx.arc(x, 0, 6.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#C8321F';
    for (const [dx, dy] of [[-2.6, -2], [2.4, -1.4], [0, 2.8], [-3, 2.4], [3, 2.6]]) { ctx.beginPath(); ctx.arc(x + dx, dy, 1.3, 0, TAU); ctx.fill(); }
  }
}
