// The top-down 2D drive: the town drawn on a canvas, the camera following the car from above.
// Used when WebGL or three.js isn't available (the 3D driver's view is in three/scene.ts).

import {
  ARRIVE_R, BOOST_PADS, CAR_HL, CAR_HW, NPC_HL, NPC_HW, TOWN, type House, type Rect,
} from '../../game/drive';
import { shade, type CreateRenderer, type DriveEvent, type DriveFrame, type DriveRenderer, type DriveSetup, type MapView } from './driveView';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------------------------
// Drawing (world units, called with the camera transform set)

type Ctx = CanvasRenderingContext2D;
const FONT = 'Fredoka, Nunito, system-ui, sans-serif';

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function tree(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = 'rgba(30,50,20,.22)';
  ctx.beginPath(); ctx.ellipse(x + r * 0.25, y + r * 0.35, r, r * 0.9, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#46632F';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5A7840';
  ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.28, r * 0.62, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.12)';
  ctx.beginPath(); ctx.arc(x - r * 0.38, y - r * 0.42, r * 0.28, 0, TAU); ctx.fill();
}

/** A gabled roof seen from above: light slope towards the top/left, dark slope the other side. */
function roof(ctx: Ctx, r: Rect, light: string, dark: string, ridgeAlongX: boolean) {
  ctx.fillStyle = 'rgba(40,25,10,.22)';
  ctx.fillRect(r.x + 5, r.y + 6, r.w, r.h);
  ctx.fillStyle = dark;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.fillStyle = light;
  if (ridgeAlongX) ctx.fillRect(r.x, r.y, r.w, r.h / 2); else ctx.fillRect(r.x, r.y, r.w / 2, r.h);
  ctx.strokeStyle = 'rgba(0,0,0,.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (ridgeAlongX) { ctx.moveTo(r.x + 3, r.y + r.h / 2); ctx.lineTo(r.x + r.w - 3, r.y + r.h / 2); }
  else { ctx.moveTo(r.x + r.w / 2, r.y + 3); ctx.lineTo(r.x + r.w / 2, r.y + r.h - 3); }
  ctx.stroke();
}

/** A real roof's colour: the house's own hue, greyed and darkened (asphalt shingle, slate, weathered tile). */
function mute(hex: string, k = 0.62): string {
  const n = parseInt(hex.slice(1), 16), g = [0x5A, 0x5C, 0x60];
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (g[i] - v) * k));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

function drawHouse(ctx: Ctx, h: House) {
  const along = h.facing === 'n' || h.facing === 's';
  // the path from the pavement to the front door
  ctx.fillStyle = '#D6D2C8';
  if (h.facing === 'n') ctx.fillRect(h.door.x - 6, h.door.y - 34, 12, 34);
  if (h.facing === 's') ctx.fillRect(h.door.x - 6, h.door.y, 12, 34);
  if (h.facing === 'w') ctx.fillRect(h.door.x - 34, h.door.y - 6, 34, 12);
  if (h.facing === 'e') ctx.fillRect(h.door.x, h.door.y - 6, 34, 12);
  roof(ctx, h, mute(h.color), mute(h.trim), along);
  // chimney
  ctx.fillStyle = '#9B5B43';
  const cx = along ? h.x + h.w * 0.78 : h.x + h.w * 0.22, cy = along ? h.y + h.h * 0.24 : h.y + h.h * 0.22;
  ctx.fillRect(cx - 5, cy - 5, 10, 10);
  // door step
  ctx.fillStyle = '#6B3F22';
  if (along) ctx.fillRect(h.door.x - 7, h.facing === 'n' ? h.door.y - 4 : h.door.y, 14, 4);
  else ctx.fillRect(h.facing === 'w' ? h.door.x - 4 : h.door.x, h.door.y - 7, 4, 14);
  // the house number on a little post by the pavement
  const nx = h.facing === 'n' || h.facing === 's' ? h.door.x + 20 : h.facing === 'w' ? h.door.x - 24 : h.door.x + 24;
  const ny = h.facing === 'n' ? h.door.y - 22 : h.facing === 's' ? h.door.y + 22 : h.door.y + 20;
  ctx.fillStyle = '#FFFDF6';
  rr(ctx, nx - 11, ny - 8, 22, 16, 4); ctx.fill();
  ctx.strokeStyle = 'rgba(43,33,24,.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#2B2118';
  ctx.font = `700 11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(h.num), nx, ny + 0.5);
}

/** A car seen from above, pointing along +x, centred on (0, 0). */
function drawCarBody(ctx: Ctx, paint: string, opt: { roofSign?: boolean; stripes?: boolean; hl?: number; hw?: number; brake?: boolean }) {
  const hl = opt.hl ?? CAR_HL, hw = opt.hw ?? CAR_HW;
  const dark = shade(paint, -0.32);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  rr(ctx, -hl + 3, -hw + 4, hl * 2, hw * 2, 7); ctx.fill();
  ctx.fillStyle = '#1F1A16';
  for (const [x, y] of [[hl * 0.58, -hw - 1.5], [hl * 0.58, hw - 2.5], [-hl * 0.6, -hw - 1.5], [-hl * 0.6, hw - 2.5]]) { rr(ctx, x - 5, y, 10, 4, 1.5); ctx.fill(); }
  ctx.fillStyle = dark;
  rr(ctx, -hl, -hw, hl * 2, hw * 2, 7); ctx.fill();
  ctx.fillStyle = paint;
  rr(ctx, -hl + 1.5, -hw + 1.5, hl * 2 - 3, hw * 2 - 3, 6); ctx.fill();
  if (opt.stripes) {
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillRect(4, -3.5, hl - 6, 2.2); ctx.fillRect(4, 1.3, hl - 6, 2.2);
    ctx.fillRect(-hl + 2, -3.5, hl - 9, 2.2); ctx.fillRect(-hl + 2, 1.3, hl - 9, 2.2);
  }
  // windscreen, rear window, roof
  ctx.fillStyle = '#BFE3F2';
  ctx.beginPath(); ctx.moveTo(hl * 0.12, -hw + 3); ctx.lineTo(hl * 0.42, -hw + 4.5); ctx.lineTo(hl * 0.42, hw - 4.5); ctx.lineTo(hl * 0.12, hw - 3); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-hl * 0.55, -hw + 4); ctx.lineTo(-hl * 0.72, -hw + 5); ctx.lineTo(-hl * 0.72, hw - 5); ctx.lineTo(-hl * 0.55, hw - 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(paint, -0.12);
  rr(ctx, -hl * 0.55, -hw + 3, hl * 0.67, hw * 2 - 6, 3); ctx.fill();
  // lights
  ctx.fillStyle = '#FFE29A';
  ctx.fillRect(hl - 3, -hw + 2.5, 3, 4); ctx.fillRect(hl - 3, hw - 6.5, 3, 4);
  ctx.fillStyle = opt.brake ? '#FF3B2A' : '#F26B5B';
  ctx.fillRect(-hl, -hw + 2.5, 2.5, 4); ctx.fillRect(-hl, hw - 6.5, 2.5, 4);
  // mirrors
  ctx.fillStyle = dark;
  ctx.fillRect(hl * 0.2, -hw - 2.5, 3, 2.5); ctx.fillRect(hl * 0.2, hw, 3, 2.5);
  if (opt.roofSign) {
    const x = -hl * 0.22;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(x + 1.5, 2, 9.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#D9A066'; ctx.beginPath(); ctx.arc(x, 0, 9.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#C8321F'; ctx.beginPath(); ctx.arc(x, 0, 7.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFE29A'; ctx.beginPath(); ctx.arc(x, 0, 6.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#B3302A';
    for (const [dx, dy] of [[-2.6, -2], [2.4, -1.4], [0, 2.8], [-3, 2.4], [3, 2.6]]) { ctx.beginPath(); ctx.arc(x + dx, dy, 1.3, 0, TAU); ctx.fill(); }
  }
}

function drawPin(ctx: Ctx, x: number, y: number, s: number, label: string) {
  // pin tip at (x, y)
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(3, 1, 9, 4, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#E63B2E';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-6, -14, -18, -22, -18, -36);
  ctx.arc(0, -36, 18, Math.PI, 0);
  ctx.bezierCurveTo(18, -22, 6, -14, 0, 0);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.arc(0, -36, 12.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#B3291B';
  ctx.font = `700 ${label.length > 2 ? 12 : 15}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, -35);
  ctx.restore();
}

/** A shop's name on its roof, as big as fits its width: on one line, or two (growing away from the street). */
function shopName(ctx: Ctx, name: string, x: number, y: number, maxW: number, dir: number) {
  const fits = (lines: string[], px: number) => { ctx.font = `700 ${px}px ${FONT}`; return lines.every((l) => ctx.measureText(l).width <= maxW); };
  if (fits([name], 15)) { ctx.fillText(name, x, y); return; }
  const words = name.split(' ');
  let best: string[] = [name];
  if (words.length > 1) {
    let bestW = Infinity;
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
      ctx.font = `700 14px ${FONT}`;
      const w = Math.max(...pair.map((l) => ctx.measureText(l).width));
      if (w < bestW) { bestW = w; best = pair; }
    }
  }
  let px = 14;
  while (px > 8 && !fits(best, px)) px--;
  if (best.length === 1) { ctx.fillText(name, x, y); return; }
  const gap = px * 1.1;
  ctx.fillText(best[0], x, dir > 0 ? y : y - gap);
  ctx.fillText(best[1], x, dir > 0 ? y + gap : y);
}

function inView(r: Rect, v: Rect, pad = 40) {
  return r.x + r.w > v.x - pad && r.x < v.x + v.w + pad && r.y + r.h > v.y - pad && r.y < v.y + v.h + pad;
}

const LAMPS = TOWN.nodes.map((n) => ({ x: n.x + TOWN.road / 2 + 6, y: n.y - TOWN.road / 2 - 6 }))
  .filter((p) => p.x < TOWN.w && p.y > 0);

/** Everything that doesn't move: grass, roads, blocks, houses, the park. */
function drawTown(ctx: Ctx, v: Rect, t: number, reduced: boolean) {
  const T = TOWN;
  ctx.fillStyle = '#7A9558';
  ctx.fillRect(v.x - 50, v.y - 50, v.w + 100, v.h + 100);
  // asphalt with a kerb round the outside
  ctx.fillStyle = '#C9C5BC';
  ctx.fillRect(-8, -8, T.w + 16, T.h + 16);
  ctx.fillStyle = '#4C4F53';
  ctx.fillRect(0, 0, T.w, T.h);
  // centre lines
  ctx.strokeStyle = '#D8B54A';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 16]);
  ctx.beginPath();
  for (const e of T.edges) {
    const a = T.nodes[e.a], b = T.nodes[e.b];
    if (e.horizontal) { ctx.moveTo(a.x + T.road / 2 + 4, a.y); ctx.lineTo(b.x - T.road / 2 - 4, b.y); }
    else { ctx.moveTo(a.x, a.y + T.road / 2 + 4); ctx.lineTo(b.x, b.y - T.road / 2 - 4); }
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // zebra crossings by the shops and the school
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  for (const b of T.blocks) {
    if (b.kind !== 'shops' && b.kind !== 'school') continue;
    const x = b.x + b.w / 2 - 30;
    for (let k = 0; k < 6; k++) { ctx.fillRect(x + k * 11, b.y - T.road + 6, 6, T.road - 12); ctx.fillRect(x + k * 11, b.y + b.h + 6, 6, T.road - 12); }
  }

  for (const b of T.blocks) {
    if (b.kind === 'park' || !inView(b, v)) continue;
    // pavement, then what's inside
    ctx.fillStyle = '#C9C5BC';
    rr(ctx, b.x, b.y, b.w, b.h, 4); ctx.fill();
    const ix = b.x + 9, iy = b.y + 9, iw = b.w - 18, ih = b.h - 18;
    ctx.fillStyle = b.kind === 'shops' || b.kind === 'pizzeria' ? '#C2BEB5' : b.kind === 'field' ? '#7E9E56' : '#86A262';
    rr(ctx, ix, iy, iw, ih, 3); ctx.fill();
    if (b.kind === 'field') {
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3;
      ctx.strokeRect(ix + 26, iy + 24, iw - 52, ih - 48);
      ctx.beginPath(); ctx.moveTo(b.x + b.w / 2, iy + 24); ctx.lineTo(b.x + b.w / 2, iy + ih - 24); ctx.stroke();
      ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h / 2, 30, 0, TAU); ctx.stroke();
      ctx.strokeRect(ix + 26, b.y + b.h / 2 - 40, 34, 80); ctx.strokeRect(ix + iw - 60, b.y + b.h / 2 - 40, 34, 80);
    }
    if (b.kind === 'pizzeria') drawPizzeria(ctx);
    if (b.kind === 'school') drawSchool(ctx);
  }
  // shops
  for (const s of T.shops) {
    if (!inView(s, v)) continue;
    roof(ctx, s, '#8E8C88', '#85837F', true);
    const ay = s.facing === 'n' ? s.y - 8 : s.y + s.h;
    for (let k = 0; k < 7; k++) { ctx.fillStyle = k % 2 ? '#FFFFFF' : s.color; ctx.fillRect(s.x + 4 + k * (s.w - 8) / 7, ay, (s.w - 8) / 7, 8); }
    ctx.fillStyle = '#2B2118';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    shopName(ctx, s.name, s.x + s.w / 2, s.facing === 'n' ? s.y + 22 : s.y + s.h - 20, s.w - 10, s.facing === 'n' ? 1 : -1);
  }
  for (const h of T.houses) if (inView(h, v, 60)) drawHouse(ctx, h);

  // the park: grass, a path, the pond
  const p = T.park;
  if (inView(p, v)) {
    ctx.fillStyle = '#7F9D58';
    rr(ctx, p.x, p.y, p.w, p.h, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    for (let k = 0; k < 8; k++) ctx.fillRect(p.x, p.y + k * (p.h / 8), p.w, p.h / 16);
    ctx.strokeStyle = '#CFC3A8'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x + 30, p.y + 40);
    ctx.bezierCurveTo(p.x + p.w * 0.9, p.y + p.h * 0.2, p.x + p.w * 0.1, p.y + p.h * 0.38, p.x + p.w * 0.25, T.pond.y - T.pond.ry - 30);
    ctx.stroke();
    ctx.lineCap = 'butt';
    const o = T.pond;
    ctx.fillStyle = '#A8A196';
    ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx + 8, o.ry + 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#45606A';
    ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx, o.ry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#5B7782';
    ctx.beginPath(); ctx.ellipse(o.x - 14, o.y - 12, o.rx * 0.6, o.ry * 0.45, 0, 0, TAU); ctx.fill();
    // a duck
    const dx = o.x + Math.cos(reduced ? 1 : t * 0.4) * 40, dy = o.y + Math.sin(reduced ? 1 : t * 0.4) * 18;
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(dx, dy, 7, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2F8F46'; ctx.beginPath(); ctx.arc(dx + 5, dy - 2, 3, 0, TAU); ctx.fill();
    // benches
    ctx.fillStyle = '#8B5A2B';
    ctx.fillRect(p.x + 24, p.y + p.h - 70, 8, 30);
    ctx.fillRect(p.x + p.w - 32, p.y + 90, 8, 30);
  }
  for (const c of T.deco) if (c.x > v.x - 60 && c.x < v.x + v.w + 60 && c.y > v.y - 60 && c.y < v.y + v.h + 60) tree(ctx, c.x, c.y, c.r);
  for (const c of T.trees) if (c.x > v.x - 60 && c.x < v.x + v.w + 60 && c.y > v.y - 60 && c.y < v.y + v.h + 60) tree(ctx, c.x, c.y, c.r);
  // street lamps
  for (const l of LAMPS) { ctx.fillStyle = '#4B4F57'; ctx.beginPath(); ctx.arc(l.x, l.y, 4, 0, TAU); ctx.fill(); }
}

function drawPizzeria(ctx: Ctx) {
  const P = TOWN.pizzeria;
  const b = TOWN.blocks.find((k) => k.kind === 'pizzeria')!;
  // car park
  ctx.fillStyle = '#55585C';
  rr(ctx, b.x + 16, b.y + 18, 130, b.h - 36, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
  for (let k = 0; k <= 5; k++) { ctx.beginPath(); ctx.moveTo(b.x + 16, b.y + 30 + k * 42); ctx.lineTo(b.x + 66, b.y + 30 + k * 42); ctx.stroke(); }
  ctx.save(); ctx.translate(b.x + 42, b.y + 51); drawCarBody(ctx, '#2B3A55', {}); ctx.restore();
  ctx.save(); ctx.translate(b.x + 42, b.y + 177); drawCarBody(ctx, '#B8AA8E', {}); ctx.restore();
  // terrace in front
  ctx.fillStyle = '#D6D2C8';
  ctx.fillRect(P.x + P.w, P.y - 10, 30, P.h + 20);
  roof(ctx, P, '#6A625B', '#5D5650', false);
  // awning: green, white, red
  const cols = ['#2E5A3C', '#E9E4D6'];
  for (let k = 0; k < 9; k++) { ctx.fillStyle = cols[k % 2]; ctx.fillRect(P.x + P.w, P.y + 6 + k * (P.h - 12) / 9, 12, (P.h - 12) / 9); }
  // pizza on the roof and the name
  const cx = P.x + P.w / 2 - 10, cy = P.y + P.h / 2;
  ctx.fillStyle = '#D9A066'; ctx.beginPath(); ctx.arc(cx, cy, 30, 0, TAU); ctx.fill();
  ctx.fillStyle = '#C8321F'; ctx.beginPath(); ctx.arc(cx, cy, 24, 0, TAU); ctx.fill();
  ctx.fillStyle = '#FFE29A'; ctx.beginPath(); ctx.arc(cx, cy, 20, 0, TAU); ctx.fill();
  ctx.fillStyle = '#B3302A';
  for (const [dx, dy] of [[-8, -6], [7, -9], [9, 6], [-6, 9], [0, 0]]) { ctx.beginPath(); ctx.arc(cx + dx, cy + dy, 3.6, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 14px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('PIZZERIA POOL', P.x + P.w / 2, P.y + 14);
  // café tables on the terrace
  ctx.fillStyle = '#FFFFFF';
  for (const y of [P.y + 20, P.y + P.h - 20]) { ctx.beginPath(); ctx.arc(P.x + P.w + 20, y, 5, 0, TAU); ctx.fill(); }
}

function drawSchool(ctx: Ctx) {
  const S = TOWN.school;
  const b = TOWN.blocks.find((k) => k.kind === 'school')!;
  ctx.fillStyle = '#8E5E52';
  rr(ctx, b.x + 26, S.y + S.h + 22, b.w - 52, b.y + b.h - (S.y + S.h) - 50, 10); ctx.fill();
  roof(ctx, S, '#7E7C78', '#77756F', true);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 18px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SCHOOL', S.x + S.w / 2, S.y + S.h / 2 - 1);
  // slide and swings
  ctx.fillStyle = '#C9A23A'; ctx.fillRect(b.x + 60, S.y + S.h + 50, 12, 40);
  ctx.strokeStyle = '#4A5A66'; ctx.lineWidth = 4; ctx.strokeRect(b.x + 120, S.y + S.h + 50, 60, 24);
  // flag pole
  ctx.fillStyle = '#5D6168'; ctx.beginPath(); ctx.arc(S.x + S.w + 50, S.y + 20, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2D4F8A'; ctx.fillRect(S.x + S.w + 50, S.y + 12, 26, 14);
}

/** Boost pads: chevrons pointing both ways along the road, gently pulsing. */
function drawPads(ctx: Ctx, t: number, reduced: boolean) {
  for (const p of BOOST_PADS) {
    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h / 2);
    if (!p.horizontal) ctx.rotate(Math.PI / 2);
    const L = p.horizontal ? p.w : p.h, A = p.horizontal ? p.h : p.w;
    ctx.globalAlpha = reduced ? 0.9 : 0.75 + 0.25 * Math.sin(t * 6);
    ctx.fillStyle = '#2B8A98';
    rr(ctx, -L / 2, -A / 2, L, A, 8); ctx.fill();
    ctx.fillStyle = '#E0FBFF';
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const x = s * (4 + k * 12);
      ctx.beginPath(); ctx.moveTo(x + s * 8, 0); ctx.lineTo(x, -A / 2 + 8); ctx.lineTo(x - s * 4, -A / 2 + 8); ctx.lineTo(x + s * 4, 0);
      ctx.lineTo(x - s * 4, A / 2 - 8); ctx.lineTo(x, A / 2 - 8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

interface Drop { x: number; y: number; l: number; s: number }

export const createRenderer2D: CreateRenderer = (canvas: HTMLCanvasElement, setup: DriveSetup): DriveRenderer => {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas');
  const { house, weather, reducedMotion, car: carLook } = setup;
  const mask = document.createElement('canvas');
  const kctx = mask.getContext('2d')!;
  let W = 1, H = 1, dpr = 1;
  let drops: Drop[] = [];
  let cam: { x: number; y: number } | null = null;
  let view: Rect = { x: 0, y: 0, w: 1, h: 1 };

  const resize = (w: number, h: number) => {
    dpr = Math.min(3, window.devicePixelRatio || 1);
    W = Math.max(1, w); H = Math.max(1, h);
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
    mask.width = canvas.width; mask.height = canvas.height;
    drops = Array.from({ length: reducedMotion ? 50 : Math.round((W * H) / 7000) }, () => ({ x: Math.random() * W, y: Math.random() * H, l: 10 + Math.random() * 14, s: 500 + Math.random() * 300 }));
  };

  const render = (f: DriveFrame, _events: readonly DriveEvent[]) => {
    const dt = f.dt;
    const C = f.car;
    if (!cam) cam = { x: C.x, y: C.y - 60 };
    // camera: follow the car, looking a little ahead
    const lead = reducedMotion ? 0.25 : 0.45;
    let lx = C.vx * lead, ly = C.vy * lead;
    const ll = Math.hypot(lx, ly);
    if (ll > 130) { lx *= 130 / ll; ly *= 130 / ll; }
    const k = Math.min(1, dt * 3.5);
    cam.x += (C.x + lx - cam.x) * k;
    cam.y += (C.y + ly - cam.y) * k;
    if (weather === 'rain') for (const d of drops) { d.y += d.s * dt * (reducedMotion ? 0.35 : 1); d.x -= d.s * 0.18 * dt * (reducedMotion ? 0.35 : 1); if (d.y > H) { d.y = -d.l; d.x = Math.random() * (W + 100); } }

    const zoom = Math.max(0.9, Math.min(1.45, Math.min(W, H) / 410, Math.sqrt(W * H) / 640));
    const vw = W / zoom, vh = H / zoom;
    let cx = cam.x, cy = cam.y;
    const M = 140;
    cx = vw > TOWN.w + 2 * M ? TOWN.w / 2 : Math.max(vw / 2 - M, Math.min(TOWN.w + M - vw / 2, cx));
    cy = vh > TOWN.h + 2 * M ? TOWN.h / 2 : Math.max(vh / 2 - M, Math.min(TOWN.h + M - vh / 2, cy));
    if (f.shake > 0) { const a = 6 * (f.shake / 0.3); cx += (Math.random() - 0.5) * a; cy += (Math.random() - 0.5) * a; }
    view = { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
    const world = (c: Ctx) => c.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (W / 2 - cx * zoom), dpr * (H / 2 - cy * zoom));
    const t = f.clock;

    world(ctx);
    drawTown(ctx, view, t, reducedMotion);
    drawPads(ctx, t, reducedMotion);
    // the target: a glowing outline round the house and the place to stop
    ctx.strokeStyle = '#FFC94A'; ctx.lineWidth = 5;
    ctx.strokeRect(house.x - 6, house.y - 6, house.w + 12, house.h + 12);
    const pulse = reducedMotion ? 0 : Math.sin(t * 4) * 4;
    ctx.fillStyle = f.phase === 'arrived' || f.phase === 'result' ? 'rgba(47,143,70,.35)' : 'rgba(255,201,74,.28)';
    ctx.beginPath(); ctx.arc(house.curb.x, house.curb.y, ARRIVE_R - 14 + pulse, 0, TAU); ctx.fill();
    ctx.setLineDash([8, 7]); ctx.strokeStyle = '#FFC94A'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
    // NPC cars, then yours
    for (const n of f.npcs) {
      if (n.x < view.x - 40 || n.x > view.x + view.w + 40 || n.y < view.y - 40 || n.y > view.y + view.h + 40) continue;
      ctx.save(); ctx.translate(n.x, n.y); ctx.rotate(n.a); drawCarBody(ctx, n.color, { hl: NPC_HL, hw: NPC_HW, brake: n.v < 20 }); ctx.restore();
    }
    ctx.save(); ctx.translate(C.x, C.y); ctx.rotate(C.a);
    drawCarBody(ctx, carLook.color, { roofSign: carLook.roofSign, stripes: carLook.fast, brake: f.braking });
    ctx.restore();

    if (weather === 'night') {
      kctx.setTransform(1, 0, 0, 1, 0, 0);
      kctx.globalCompositeOperation = 'source-over';
      kctx.clearRect(0, 0, mask.width, mask.height);
      kctx.fillStyle = 'rgba(10,14,40,.74)';
      kctx.fillRect(0, 0, mask.width, mask.height);
      kctx.globalCompositeOperation = 'destination-out';
      world(kctx);
      const glow = (x: number, y: number, r: number, a: number) => {
        const gr = kctx.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        kctx.fillStyle = gr; kctx.beginPath(); kctx.arc(x, y, r, 0, TAU); kctx.fill();
      };
      const cone = (x: number, y: number, a: number, r: number, al: number) => {
        const fx = Math.cos(a), fy = Math.sin(a);
        const ox = x + fx * 14, oy = y + fy * 14;
        const gr = kctx.createRadialGradient(ox, oy, 0, ox, oy, r);
        gr.addColorStop(0, `rgba(0,0,0,${al})`); gr.addColorStop(0.7, `rgba(0,0,0,${al * 0.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        kctx.fillStyle = gr;
        kctx.beginPath(); kctx.moveTo(ox - fy * 8, oy + fx * 8); kctx.arc(ox, oy, r, a - 0.42, a + 0.42); kctx.lineTo(ox + fy * 8, oy - fx * 8); kctx.closePath(); kctx.fill();
      };
      for (const l of LAMPS) if (l.x > view.x - 120 && l.x < view.x + view.w + 120 && l.y > view.y - 120 && l.y < view.y + view.h + 120) glow(l.x, l.y, 95, 0.7);
      for (const h of TOWN.houses) if (inView(h, view, 60)) glow(h.door.x, h.door.y, 46, 0.6);
      glow(TOWN.pizzeria.door.x, TOWN.pizzeria.door.y, 110, 0.8);
      for (const n of f.npcs) cone(n.x, n.y, n.a, 150, 0.6);
      glow(C.x, C.y, 48, 0.75);
      cone(C.x, C.y, C.a, 300, 0.95);
      glow(house.curb.x, house.curb.y, 90, 0.8);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(mask, 0, 0);
      // lit windows and lamp heads glow through the dark
      world(ctx);
      ctx.fillStyle = '#FFD66B';
      for (const h of TOWN.houses) {
        if (!inView(h, view, 40)) continue;
        const along = h.facing === 'n' || h.facing === 's';
        const ys = h.facing === 'n' ? h.y + 6 : h.y + h.h - 12, xs = h.facing === 'w' ? h.x + 6 : h.x + h.w - 12;
        for (const fr of [0.2, 0.72]) {
          if (along) ctx.fillRect(h.x + h.w * fr, ys, 9, 6); else ctx.fillRect(xs, h.y + h.h * fr, 6, 9);
        }
      }
      for (const s of TOWN.shops) if (inView(s, view, 40)) { ctx.fillStyle = 'rgba(255,214,107,.9)'; ctx.fillRect(s.x + 10, s.facing === 'n' ? s.y + 2 : s.y + s.h - 6, s.w - 20, 4); }
      for (const l of LAMPS) { ctx.fillStyle = '#FFF1B8'; ctx.beginPath(); ctx.arc(l.x, l.y, 4, 0, TAU); ctx.fill(); }
    }

    // the pin and the arrow stay bright, whatever the weather
    world(ctx);
    const bob = reducedMotion ? 0 : Math.abs(Math.sin(t * 3)) * -8;
    const pinX = house.door.x + (house.facing === 'w' ? 22 : house.facing === 'e' ? -22 : 0);
    const pinY = house.door.y + (house.facing === 'n' ? 22 : house.facing === 's' ? -22 : 0);
    drawPin(ctx, pinX, pinY + bob, 1.25 / Math.max(0.9, zoom), house.num ? String(house.num) : house.id === 'market' ? 'M' : 'P');
    const dx = house.curb.x - C.x, dy = house.curb.y - C.y, dist = Math.hypot(dx, dy);
    if (dist > 170 && f.phase === 'drive') {
      const a = Math.atan2(dy, dx);
      ctx.save(); ctx.translate(C.x + Math.cos(a) * 54, C.y + Math.sin(a) * 54); ctx.rotate(a);
      ctx.fillStyle = '#FFC94A'; ctx.strokeStyle = '#3A2600'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -11); ctx.lineTo(-2, 0); ctx.lineTo(-6, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (f.horn > 0) {
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#2B2118'; ctx.lineWidth = 2;
      const hx = C.x + Math.cos(C.a) * 34, hy = C.y + Math.sin(C.a) * 34 - 18;
      rr(ctx, hx - 24, hy - 11, 48, 22, 11); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2B2118'; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('BEEP!', hx, hy + 1);
    }
    if (f.bumpText > 0) {
      const rise = reducedMotion ? 0 : (0.8 - f.bumpText) * 30;
      ctx.globalAlpha = Math.min(1, f.bumpText * 2);
      ctx.fillStyle = '#E63B2E'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 4;
      ctx.font = `700 18px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeText('Bump!', C.x, C.y - 34 - rise); ctx.fillText('Bump!', C.x, C.y - 34 - rise);
      ctx.globalAlpha = 1;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (weather === 'rain') {
      ctx.fillStyle = 'rgba(40,60,90,.16)'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(215,230,255,.5)'; ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const d of drops) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.18, d.y + d.l); }
      ctx.stroke();
    }
  };

  return {
    kind: '2d',
    resize,
    render,
    mapView: (): MapView => ({ kind: 'rect', ...view }),
    dispose: () => { /* nothing held */ },
  };
};

export default createRenderer2D;
