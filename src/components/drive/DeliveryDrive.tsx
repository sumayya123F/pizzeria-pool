import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import {
  ARRIVE_R, ARRIVE_SPEED, CAR_HL, CAR_HW, HOUSES, HOUSE_BY, NPC_HL, NPC_HW, TOWN, arrived, carOpts, createTraffic, driveScore,
  parFor, speedOf, startCar, stepCar, stepTraffic, type CarState, type House, type Npc, type Rect,
} from '../../game/drive';
import { seeded } from '../../lib/svg';
import { trapFocus } from '../checkout/ReviewDialog';
import './drive.css';

export type DriveSfx = 'start' | 'bump' | 'horn' | 'arrive';
export interface DriveResult { seconds: number; bumps: number; stars: number; tipMult: number; skipped: boolean }
export interface DeliveryDriveProps {
  customerName: string;
  houseId: string;
  car: { color: string; roofSign: boolean; fast: boolean };
  weather?: 'clear' | 'rain' | 'night';
  reducedMotion?: boolean;
  sfx?: (name: DriveSfx) => void;
  /** Called about 5 times a second while driving, for multiplayer spectators. */
  onCar?: (pos: { x: number; y: number; a: number }) => void;
  onDone: (r: DriveResult) => void;
}

type Phase = 'count' | 'drive' | 'arrived' | 'result';
type Key = 'up' | 'down' | 'left' | 'right';
const KEYS: Record<string, Key> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
};
const COUNT_STEP = 0.8;
const TAU = Math.PI * 2;

export const fmtTime = (s: number) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** Mix a #rgb / #rrggbb colour towards black (k < 0) or white (k > 0). */
export function shade(hex: string, k: number): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const s = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const ch = [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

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
  ctx.fillStyle = '#3E8A3A';
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#56A84A';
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

function drawHouse(ctx: Ctx, h: House) {
  const along = h.facing === 'n' || h.facing === 's';
  // the path from the pavement to the front door
  ctx.fillStyle = '#E9DDC6';
  if (h.facing === 'n') ctx.fillRect(h.door.x - 6, h.door.y - 34, 12, 34);
  if (h.facing === 's') ctx.fillRect(h.door.x - 6, h.door.y, 12, 34);
  if (h.facing === 'w') ctx.fillRect(h.door.x - 34, h.door.y - 6, 34, 12);
  if (h.facing === 'e') ctx.fillRect(h.door.x, h.door.y - 6, 34, 12);
  roof(ctx, h, h.color, h.trim, along);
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

function inView(r: Rect, v: Rect, pad = 40) {
  return r.x + r.w > v.x - pad && r.x < v.x + v.w + pad && r.y + r.h > v.y - pad && r.y < v.y + v.h + pad;
}

const LAMPS = TOWN.nodes.map((n) => ({ x: n.x + TOWN.road / 2 + 6, y: n.y - TOWN.road / 2 - 6 }))
  .filter((p) => p.x < TOWN.w && p.y > 0);

/** Everything that doesn't move: grass, roads, blocks, houses, the park. */
function drawTown(ctx: Ctx, v: Rect, t: number, reduced: boolean) {
  const T = TOWN;
  ctx.fillStyle = '#93C764';
  ctx.fillRect(v.x - 50, v.y - 50, v.w + 100, v.h + 100);
  // asphalt with a kerb round the outside
  ctx.fillStyle = '#D8CCB6';
  ctx.fillRect(-8, -8, T.w + 16, T.h + 16);
  ctx.fillStyle = '#5D6168';
  ctx.fillRect(0, 0, T.w, T.h);
  // centre lines
  ctx.strokeStyle = '#F2D16B';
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
    ctx.fillStyle = '#D8CCB6';
    rr(ctx, b.x, b.y, b.w, b.h, 12); ctx.fill();
    const ix = b.x + 9, iy = b.y + 9, iw = b.w - 18, ih = b.h - 18;
    ctx.fillStyle = b.kind === 'shops' ? '#E9DECA' : b.kind === 'field' ? '#7DBE55' : '#A6D47C';
    rr(ctx, ix, iy, iw, ih, 8); ctx.fill();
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
    roof(ctx, s, '#D9CCB4', '#C2B296', true);
    const ay = s.facing === 'n' ? s.y - 8 : s.y + s.h;
    for (let k = 0; k < 7; k++) { ctx.fillStyle = k % 2 ? '#FFFFFF' : s.color; ctx.fillRect(s.x + 4 + k * (s.w - 8) / 7, ay, (s.w - 8) / 7, 8); }
    ctx.fillStyle = '#2B2118';
    ctx.font = `700 15px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(s.name, s.x + s.w / 2, s.facing === 'n' ? s.y + 22 : s.y + s.h - 20);
  }
  for (const h of T.houses) if (inView(h, v, 60)) drawHouse(ctx, h);

  // the park: grass, a path, the pond
  const p = T.park;
  if (inView(p, v)) {
    ctx.fillStyle = '#86C25A';
    rr(ctx, p.x, p.y, p.w, p.h, 14); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.06)';
    for (let k = 0; k < 8; k++) ctx.fillRect(p.x, p.y + k * (p.h / 8), p.w, p.h / 16);
    ctx.strokeStyle = '#E7D8B5'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.x + 30, p.y + 40);
    ctx.bezierCurveTo(p.x + p.w * 0.9, p.y + p.h * 0.2, p.x + p.w * 0.1, p.y + p.h * 0.38, p.x + p.w * 0.25, T.pond.y - T.pond.ry - 30);
    ctx.stroke();
    ctx.lineCap = 'butt';
    const o = T.pond;
    ctx.fillStyle = '#6FAE4C';
    ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx + 8, o.ry + 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4FA3D1';
    ctx.beginPath(); ctx.ellipse(o.x, o.y, o.rx, o.ry, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#7CC0E3';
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
  ctx.fillStyle = '#6B6F76';
  rr(ctx, b.x + 16, b.y + 18, 130, b.h - 36, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 2;
  for (let k = 0; k <= 5; k++) { ctx.beginPath(); ctx.moveTo(b.x + 16, b.y + 30 + k * 42); ctx.lineTo(b.x + 66, b.y + 30 + k * 42); ctx.stroke(); }
  ctx.save(); ctx.translate(b.x + 42, b.y + 51); drawCarBody(ctx, '#3B6FB6', {}); ctx.restore();
  ctx.save(); ctx.translate(b.x + 42, b.y + 177); drawCarBody(ctx, '#E8B4C8', {}); ctx.restore();
  // terrace in front
  ctx.fillStyle = '#EADBC0';
  ctx.fillRect(P.x + P.w, P.y - 10, 30, P.h + 20);
  roof(ctx, P, '#D94A35', '#B23524', false);
  // awning: green, white, red
  const cols = ['#2F8F46', '#FFFFFF', '#E63B2E'];
  for (let k = 0; k < 9; k++) { ctx.fillStyle = cols[k % 3]; ctx.fillRect(P.x + P.w, P.y + 6 + k * (P.h - 12) / 9, 12, (P.h - 12) / 9); }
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
  ctx.fillStyle = '#E8CF8F';
  rr(ctx, b.x + 26, S.y + S.h + 22, b.w - 52, b.y + b.h - (S.y + S.h) - 50, 10); ctx.fill();
  roof(ctx, S, '#C77B52', '#A9603C', true);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 18px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('SCHOOL', S.x + S.w / 2, S.y + S.h / 2 - 1);
  // slide and swings
  ctx.fillStyle = '#E63B2E'; ctx.fillRect(b.x + 60, S.y + S.h + 50, 12, 40);
  ctx.strokeStyle = '#3B6FB6'; ctx.lineWidth = 4; ctx.strokeRect(b.x + 120, S.y + S.h + 50, 60, 24);
  // flag pole
  ctx.fillStyle = '#5D6168'; ctx.beginPath(); ctx.arc(S.x + S.w + 50, S.y + 20, 4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#FFC94A'; ctx.fillRect(S.x + S.w + 50, S.y + 12, 26, 14);
}

// ---------------------------------------------------------------------------------------------------------------
// Minimap: the whole town, drawn once into a small canvas.

function paintMiniTown(ctx: Ctx, s: number) {
  const T = TOWN;
  ctx.save();
  ctx.scale(s, s);
  ctx.fillStyle = '#93C764'; ctx.fillRect(0, 0, T.w, T.h);
  ctx.fillStyle = '#7A7F88'; ctx.fillRect(0, 0, T.w, T.h);
  for (const b of T.blocks) {
    ctx.fillStyle = b.kind === 'shops' ? '#E9DECA' : b.kind === 'park' ? '#86C25A' : b.kind === 'field' ? '#7DBE55' : '#A6D47C';
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
  ctx.fillStyle = '#86C25A'; ctx.fillRect(T.park.x, T.park.y, T.park.w, T.park.h);
  ctx.fillStyle = '#4FA3D1'; ctx.beginPath(); ctx.ellipse(T.pond.x, T.pond.y, T.pond.rx, T.pond.ry, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#C9B99B'; for (const sh of T.shops) ctx.fillRect(sh.x, sh.y, sh.w, sh.h);
  ctx.fillStyle = '#C77B52'; ctx.fillRect(T.school.x, T.school.y, T.school.w, T.school.h);
  for (const h of T.houses) { ctx.fillStyle = h.trim; ctx.fillRect(h.x, h.y, h.w, h.h); }
  const P = T.pizzeria;
  ctx.fillStyle = '#E63B2E'; ctx.fillRect(P.x, P.y, P.w, P.h);
  ctx.fillStyle = '#FFE29A'; ctx.beginPath(); ctx.arc(P.x + P.w / 2, P.y + P.h / 2, 34, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------------------------

interface Drop { x: number; y: number; l: number; s: number }
interface Game {
  car: CarState;
  npcs: Npc[];
  rnd: () => number;
  keys: Record<Key, boolean>;
  touch: Record<Key, boolean>;
  time: number;
  count: number;
  phase: Phase;
  arrivedAt: number;
  cam: { x: number; y: number };
  shake: number;
  horn: number;
  bumpText: number;
  emit: number;
  hudTick: number;
  clock: number;
  drops: Drop[];
  paused: boolean;
  goHidden: boolean;
}

export function DeliveryDrive({ customerName, houseId, car: carLook, weather = 'clear', reducedMotion = false, sfx, onCar, onDone }: DeliveryDriveProps) {
  const house = HOUSE_BY[houseId] ?? HOUSES[0];
  const par = parFor(house);
  const opts = carOpts(carLook.fast, weather);

  const [phase, setPhase] = useState<Phase>('count');
  const [countLabel, setCountLabel] = useState('3');
  const [confirm, setConfirm] = useState(false);
  const [touch, setTouch] = useState(() => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0));
  const [result, setResult] = useState<DriveResult | null>(null);
  const [hint, setHint] = useState('');
  const [live, setLive] = useState('Get ready. 3');
  const [pressed, setPressed] = useState<Record<string, boolean>>({});

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const timeRef = useRef<HTMLSpanElement>(null);
  const bumpsRef = useRef<HTMLSpanElement>(null);
  const distRef = useRef<HTMLSpanElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const keepRef = useRef<HTMLButtonElement>(null);

  const cb = useRef({ sfx, onCar, onDone });
  cb.current = { sfx, onCar, onDone };
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;

  const g = useRef<Game | null>(null);
  if (!g.current) {
    const rnd = seeded(Math.floor(Math.random() * 1e9));
    const car = startCar();
    g.current = {
      car, npcs: createTraffic(7, rnd), rnd, keys: { up: false, down: false, left: false, right: false }, touch: { up: false, down: false, left: false, right: false },
      time: 0, count: COUNT_STEP * 3, phase: 'count', arrivedAt: 0, cam: { x: car.x, y: car.y - 60 }, shake: 0, horn: 0, bumpText: 0, emit: 0, hudTick: 0, clock: 0,
      drops: [], paused: false, goHidden: false,
    };
  }

  const honk = useCallback(() => {
    const G = g.current!;
    if (G.horn > 0.15 || G.phase === 'result') return;
    G.horn = 0.5;
    cb.current.sfx?.('horn');
  }, []);

  const finish = useCallback((r: DriveResult) => { cb.current.onDone(r); }, []);
  const skip = useCallback(() => {
    const G = g.current!;
    finish({ seconds: Math.round(G.time * 10) / 10, bumps: G.car.bumps, stars: 1, tipMult: 0.8, skipped: true });
  }, [finish]);
  const askSkip = useCallback(() => { if (g.current!.phase === 'count' || g.current!.phase === 'drive') setConfirm(true); }, []);
  const keepDriving = useCallback(() => { setConfirm(false); requestAnimationFrame(() => stageRef.current?.focus()); }, []);

  // keyboard
  useEffect(() => {
    const G = g.current!;
    const down = (e: globalThis.KeyboardEvent) => {
      if (confirmRef.current || G.phase === 'result') return;
      const t = e.target as HTMLElement | null;
      const onControl = !!t && t !== stageRef.current && /^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test(t.tagName);
      const k = KEYS[e.code];
      if (k) { e.preventDefault(); G.keys[k] = true; return; }
      if ((e.code === 'Space' || e.code === 'KeyH') && !onControl) { e.preventDefault(); if (!e.repeat) honk(); }
    };
    const up = (e: globalThis.KeyboardEvent) => { const k = KEYS[e.code]; if (k) { G.keys[k] = false; } };
    const clear = () => { (Object.keys(G.keys) as Key[]).forEach((k) => { G.keys[k] = false; G.touch[k] = false; }); setPressed({}); };
    const vis = () => { if (document.hidden) clear(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [honk]);

  // focus the driving area on open; the result's button when it shows; "keep driving" when asked to skip
  useEffect(() => { stageRef.current?.focus(); }, []);
  useEffect(() => { if (phase === 'result') continueRef.current?.focus(); }, [phase]);
  useEffect(() => { if (confirm) keepRef.current?.focus(); }, [confirm]);
  useEffect(() => { g.current!.paused = confirm; }, [confirm]);

  // the game loop
  useEffect(() => {
    const G = g.current!;
    const canvas = canvasRef.current!, mini = miniRef.current!, stage = stageRef.current!;
    const ctx = canvas.getContext('2d');
    const mctx = mini.getContext('2d');
    if (!ctx || !mctx) return;
    const mask = document.createElement('canvas');
    const kctx = mask.getContext('2d')!;
    const miniTown = document.createElement('canvas');
    let W = 0, H = 0, dpr = 1, MW = 0, MH = 0, ms = 1;

    const resize = () => {
      dpr = Math.min(3, window.devicePixelRatio || 1);
      W = stage.clientWidth; H = stage.clientHeight;
      canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
      mask.width = canvas.width; mask.height = canvas.height;
      MW = mini.clientWidth; MH = mini.clientHeight;
      mini.width = Math.max(1, Math.round(MW * dpr)); mini.height = Math.max(1, Math.round(MH * dpr));
      ms = Math.min(MW / TOWN.w, MH / TOWN.h);
      miniTown.width = mini.width; miniTown.height = mini.height;
      const tctx = miniTown.getContext('2d')!;
      tctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      paintMiniTown(tctx, ms);
      G.drops = Array.from({ length: reducedMotion ? 50 : Math.round((W * H) / 7000) }, () => ({ x: Math.random() * W, y: Math.random() * H, l: 10 + Math.random() * 14, s: 500 + Math.random() * 300 }));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    ro.observe(mini);

    let raf = 0, last = performance.now();
    let lastHint = '';
    const setHintOnce = (h: string) => { if (h !== lastHint) { lastHint = h; setHint(h); } };

    const update = (dt: number) => {
      G.clock += dt;
      const input = {
        up: G.keys.up || G.touch.up, down: G.keys.down || G.touch.down,
        left: G.keys.left || G.touch.left, right: G.keys.right || G.touch.right,
      };
      if (G.phase === 'count') {
        const before = Math.ceil(G.count / COUNT_STEP);
        G.count -= dt;
        const now = Math.ceil(G.count / COUNT_STEP);
        if (G.count <= 0) {
          G.phase = 'drive'; setPhase('drive'); setCountLabel('Go!'); setLive('Go!');
          cb.current.sfx?.('start');
        } else if (now !== before) { setCountLabel(String(now)); setLive(String(now)); }
      } else if (G.phase === 'drive') {
        G.time += dt;
        stepCar(G.car, input, dt, { ...opts, npcs: G.npcs });
        if (G.car.bumped) {
          cb.current.sfx?.('bump');
          G.bumpText = 0.8;
          if (!reducedMotion) G.shake = 0.3;
        }
        if (arrived(G.car, house)) {
          G.phase = 'arrived'; G.arrivedAt = G.clock; G.car.vx = 0; G.car.vy = 0;
          setPhase('arrived'); setLive(`Delivered to ${customerName}!`); setHintOnce('');
          cb.current.sfx?.('arrive');
        } else {
          const d = Math.hypot(G.car.x - house.curb.x, G.car.y - house.curb.y);
          setHintOnce(d < ARRIVE_R * 2.6 && speedOf(G.car) >= ARRIVE_SPEED ? 'Slow down and stop by the door!' : '');
        }
      } else if (G.phase === 'arrived') {
        if (G.clock - G.arrivedAt > 1.4) {
          const sc = driveScore({ seconds: G.time, bumps: G.car.bumps, par });
          setResult({ seconds: Math.round(G.time * 10) / 10, bumps: G.car.bumps, stars: sc.stars, tipMult: sc.tipMult, skipped: false });
          G.phase = 'result'; setPhase('result');
        }
      }
      if (!G.goHidden && G.phase !== 'count' && (G.time > 0.7 || G.phase !== 'drive')) { G.goHidden = true; setCountLabel(''); }
      stepTraffic(G.npcs, dt, G.car, G.rnd);
      G.shake = Math.max(0, G.shake - dt);
      G.horn = Math.max(0, G.horn - dt);
      G.bumpText = Math.max(0, G.bumpText - dt);
      // camera: follow the car, looking a little ahead
      const lead = reducedMotion ? 0.25 : 0.45;
      let lx = G.car.vx * lead, ly = G.car.vy * lead;
      const ll = Math.hypot(lx, ly);
      if (ll > 130) { lx *= 130 / ll; ly *= 130 / ll; }
      const k = Math.min(1, dt * 3.5);
      G.cam.x += (G.car.x + lx - G.cam.x) * k;
      G.cam.y += (G.car.y + ly - G.cam.y) * k;
      // HUD numbers ~10x a second, the car's position ~5x a second
      G.hudTick -= dt;
      if (G.hudTick <= 0) {
        G.hudTick = 0.1;
        if (timeRef.current) timeRef.current.textContent = fmtTime(G.time);
        if (bumpsRef.current) bumpsRef.current.textContent = String(G.car.bumps);
        if (distRef.current) distRef.current.textContent = `${Math.round(Math.hypot(G.car.x - house.curb.x, G.car.y - house.curb.y) / 10)} m`;
      }
      G.emit -= dt;
      if (G.emit <= 0 && G.phase !== 'result') {
        G.emit = 0.2;
        cb.current.onCar?.({ x: Math.round(G.car.x), y: Math.round(G.car.y), a: Math.round(G.car.a * 100) / 100 });
      }
      if (weather === 'rain') for (const d of G.drops) { d.y += d.s * dt * (reducedMotion ? 0.35 : 1); d.x -= d.s * 0.18 * dt * (reducedMotion ? 0.35 : 1); if (d.y > H) { d.y = -d.l; d.x = Math.random() * (W + 100); } }
    };

    const draw = () => {
      const zoom = Math.max(0.9, Math.min(1.45, Math.min(W, H) / 410, Math.sqrt(W * H) / 640));
      const vw = W / zoom, vh = H / zoom;
      let cx = G.cam.x, cy = G.cam.y;
      const M = 140;
      cx = vw > TOWN.w + 2 * M ? TOWN.w / 2 : Math.max(vw / 2 - M, Math.min(TOWN.w + M - vw / 2, cx));
      cy = vh > TOWN.h + 2 * M ? TOWN.h / 2 : Math.max(vh / 2 - M, Math.min(TOWN.h + M - vh / 2, cy));
      if (G.shake > 0) { const a = 6 * (G.shake / 0.3); cx += (Math.random() - 0.5) * a; cy += (Math.random() - 0.5) * a; }
      const view: Rect = { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
      const world = (c: Ctx) => c.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (W / 2 - cx * zoom), dpr * (H / 2 - cy * zoom));
      const t = G.clock;
      const C = G.car;

      world(ctx);
      drawTown(ctx, view, t, reducedMotion);
      // the target: a glowing outline round the house and the place to stop
      ctx.strokeStyle = '#FFC94A'; ctx.lineWidth = 5;
      ctx.strokeRect(house.x - 6, house.y - 6, house.w + 12, house.h + 12);
      const pulse = reducedMotion ? 0 : Math.sin(t * 4) * 4;
      ctx.fillStyle = G.phase === 'arrived' || G.phase === 'result' ? 'rgba(47,143,70,.35)' : 'rgba(255,201,74,.28)';
      ctx.beginPath(); ctx.arc(house.curb.x, house.curb.y, ARRIVE_R - 14 + pulse, 0, TAU); ctx.fill();
      ctx.setLineDash([8, 7]); ctx.strokeStyle = '#FFC94A'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
      // NPC cars, then yours
      for (const n of G.npcs) {
        if (n.x < view.x - 40 || n.x > view.x + view.w + 40 || n.y < view.y - 40 || n.y > view.y + view.h + 40) continue;
        ctx.save(); ctx.translate(n.x, n.y); ctx.rotate(n.a); drawCarBody(ctx, n.color, { hl: NPC_HL, hw: NPC_HW, brake: n.v < 20 }); ctx.restore();
      }
      ctx.save(); ctx.translate(C.x, C.y); ctx.rotate(C.a);
      drawCarBody(ctx, carLook.color, { roofSign: carLook.roofSign, stripes: carLook.fast, brake: G.keys.down || G.touch.down });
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
        for (const n of G.npcs) cone(n.x, n.y, n.a, 150, 0.6);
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
          for (const f of [0.2, 0.72]) {
            if (along) ctx.fillRect(h.x + h.w * f, ys, 9, 6); else ctx.fillRect(xs, h.y + h.h * f, 6, 9);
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
      drawPin(ctx, pinX, pinY + bob, 1.25 / Math.max(0.9, zoom), String(house.num));
      const dx = house.curb.x - C.x, dy = house.curb.y - C.y, dist = Math.hypot(dx, dy);
      if (dist > 170 && G.phase === 'drive') {
        const a = Math.atan2(dy, dx);
        ctx.save(); ctx.translate(C.x + Math.cos(a) * 54, C.y + Math.sin(a) * 54); ctx.rotate(a);
        ctx.fillStyle = '#FFC94A'; ctx.strokeStyle = '#3A2600'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -11); ctx.lineTo(-2, 0); ctx.lineTo(-6, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      if (G.horn > 0) {
        ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#2B2118'; ctx.lineWidth = 2;
        const hx = C.x + Math.cos(C.a) * 34, hy = C.y + Math.sin(C.a) * 34 - 18;
        rr(ctx, hx - 24, hy - 11, 48, 22, 11); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2B2118'; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('BEEP!', hx, hy + 1);
      }
      if (G.bumpText > 0) {
        const rise = reducedMotion ? 0 : (0.8 - G.bumpText) * 30;
        ctx.globalAlpha = Math.min(1, G.bumpText * 2);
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
        for (const d of G.drops) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.18, d.y + d.l); }
        ctx.stroke();
      }

      // minimap
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.clearRect(0, 0, mini.width, mini.height);
      mctx.drawImage(miniTown, 0, 0);
      mctx.setTransform(dpr * ms, 0, 0, dpr * ms, 0, 0);
      mctx.strokeStyle = 'rgba(255,255,255,.9)'; mctx.lineWidth = 2 / ms;
      mctx.strokeRect(view.x, view.y, view.w, view.h);
      mctx.fillStyle = '#2B2118';
      for (const n of G.npcs) { mctx.beginPath(); mctx.arc(n.x, n.y, 3 / ms, 0, TAU); mctx.fill(); }
      const blink = reducedMotion || Math.sin(t * 6) > -0.4;
      mctx.strokeStyle = '#FFC94A'; mctx.lineWidth = 3 / ms;
      mctx.strokeRect(house.x - 3 / ms, house.y - 3 / ms, house.w + 6 / ms, house.h + 6 / ms);
      mctx.save(); mctx.translate(house.x + house.w / 2, house.y + house.h / 2); mctx.scale(1 / ms, 1 / ms);
      if (blink) { mctx.fillStyle = 'rgba(255,201,74,.45)'; mctx.beginPath(); mctx.arc(0, 0, 11, 0, TAU); mctx.fill(); }
      mctx.fillStyle = '#E63B2E'; mctx.strokeStyle = '#FFFFFF'; mctx.lineWidth = 1.5;
      mctx.beginPath(); mctx.moveTo(0, 0); mctx.bezierCurveTo(-2, -4, -6, -7, -6, -11); mctx.arc(0, -11, 6, Math.PI, 0); mctx.bezierCurveTo(6, -7, 2, -4, 0, 0); mctx.closePath(); mctx.fill(); mctx.stroke();
      mctx.fillStyle = '#FFFFFF'; mctx.beginPath(); mctx.arc(0, -11, 2.2, 0, TAU); mctx.fill();
      mctx.restore();
      mctx.save(); mctx.translate(C.x, C.y); mctx.rotate(C.a); mctx.scale(1 / ms, 1 / ms);
      mctx.fillStyle = carLook.color; mctx.strokeStyle = '#FFFFFF'; mctx.lineWidth = 1.6;
      mctx.beginPath(); mctx.moveTo(7, 0); mctx.lineTo(-5, -5); mctx.lineTo(-2.5, 0); mctx.lineTo(-5, 5); mctx.closePath(); mctx.fill(); mctx.stroke();
      mctx.restore();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (document.hidden) return;
      if (!G.paused) update(dt);
      draw();
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    // the loop reads the props it needs once: a new drive needs a new component (key it by order id)
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape' && phase === 'result') { e.preventDefault(); onContinue(); return; }
    trapFocus(e, confirm ? keepDriving : askSkip);
  };
  const onContinue = () => { if (result) finish(result); };

  // touch pedals: each button follows its own finger
  const press = (k: Key | 'horn', on: boolean) => (e: RPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (e.pointerType === 'touch' && !touch) setTouch(true);
    if (on) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine without capture */ } }
    setPressed((p) => ({ ...p, [k]: on }));
    if (k === 'horn') { if (on) honk(); return; }
    g.current!.touch[k] = on;
  };
  const pedal = (k: Key | 'horn', label: string, cls: string, icon: JSX.Element) => (
    <button type="button" className={'dv-pad ' + cls + (pressed[k] ? ' on' : '')} aria-label={label} tabIndex={-1}
      onPointerDown={press(k, true)} onPointerUp={press(k, false)} onPointerCancel={press(k, false)} onLostPointerCapture={press(k, false)}
      onContextMenu={(e) => e.preventDefault()}>{icon}</button>
  );

  const sc = result ? driveScore({ seconds: result.seconds, bumps: result.bumps, par }) : null;

  return (
    <div className="dv-bd" onPointerDown={(e) => { if (e.pointerType === 'touch' && !touch) setTouch(true); }}>
      <div className={'dv-dlg dv-' + weather} role="dialog" aria-modal="true" aria-labelledby="dv-title" aria-describedby="dv-help" onKeyDown={onKey}>
        <div ref={stageRef} className="dv-stage" tabIndex={0} role="application" aria-roledescription="driving game" aria-label={`Drive to ${house.label}`} aria-describedby="dv-help">
          <canvas ref={canvasRef} className="dv-canvas" aria-hidden="true" />
        </div>

        <header className="dv-top">
          <div className="dv-title">
            <h2 id="dv-title">Deliver to {customerName}</h2>
            <p className="dv-addr"><PinIcon /> {house.label}</p>
          </div>
          <dl className="dv-stats">
            <div><dt>Time</dt><dd><span ref={timeRef}>0:00</span></dd></div>
            <div><dt>Par</dt><dd>{fmtTime(par)}</dd></div>
            <div><dt>Bumps</dt><dd><span ref={bumpsRef}>0</span></dd></div>
            <div className="dv-dist"><dt>To go</dt><dd><span ref={distRef}>–</span></dd></div>
          </dl>
          <button type="button" className="btn btn-sm dv-skip" onClick={skip} disabled={phase === 'arrived' || phase === 'result'}>Skip drive</button>
        </header>

        <canvas ref={miniRef} className="dv-mini" role="img" aria-label={`Town map: your car and ${house.label}, marked in yellow`} />

        <p id="dv-help" className="vh">
          Drive the pizza to {house.label}, marked with a red pin and a yellow arrow. Arrow keys or W A S D to drive, Space to honk.
          Stop in the yellow circle by the door to deliver. Press Escape to skip the drive.
        </p>
        <p className="vh" role="status" aria-live="polite">{live}</p>

        {countLabel && <div className={'dv-count' + (reducedMotion ? '' : ' anim')} key={countLabel} aria-hidden="true">{countLabel}</div>}
        {hint && phase === 'drive' && <div className="dv-hint" aria-live="polite">{hint}</div>}
        {phase === 'arrived' && <div className={'dv-delivered' + (reducedMotion ? '' : ' anim')} aria-hidden="true">Delivered!</div>}
        {!touch && phase !== 'result' && <p className="dv-keys" aria-hidden="true"><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> or <kbd>WASD</kbd> to drive · <kbd>Space</kbd> honk · <kbd>Esc</kbd> skip</p>}

        {touch && phase !== 'result' && (
          <div className="dv-touch" aria-hidden="true">
            <div className="dv-steer">
              {pedal('left', 'Steer left', 'dv-left', <Chevron dir="left" />)}
              {pedal('right', 'Steer right', 'dv-right', <Chevron dir="right" />)}
            </div>
            <div className="dv-pedals">
              <div className="dv-col">
                {pedal('horn', 'Horn', 'dv-horn', <span>Beep</span>)}
                {pedal('down', 'Brake', 'dv-brake', <span>Brake</span>)}
              </div>
              {pedal('up', 'Gas', 'dv-gas', <span>Gas</span>)}
            </div>
          </div>
        )}

        {confirm && (
          <div className="dv-layer">
            <div className="dv-card" role="alertdialog" aria-modal="true" aria-labelledby="dv-skip-h" aria-describedby="dv-skip-p">
              <h3 id="dv-skip-h">Skip the drive?</h3>
              <p id="dv-skip-p">The pizza still gets to {customerName}, but the tip is smaller.</p>
              <div className="dv-actions">
                <button ref={keepRef} type="button" className="btn btn-primary" onClick={keepDriving}>Keep driving</button>
                <button type="button" className="btn btn-ghost" onClick={skip}>Skip drive</button>
              </div>
            </div>
          </div>
        )}

        {phase === 'result' && result && sc && (
          <div className="dv-layer">
            <div className="dv-card dv-result" aria-labelledby="dv-res-h" role="group">
              <h3 id="dv-res-h">Delivered!</h3>
              <p className="dv-stars" aria-label={`${result.stars} of 3 stars`}>
                {[0, 1, 2].map((i) => <Star key={i} on={i < result.stars} />)}
              </p>
              <p className="dv-label">{sc.label}</p>
              <dl className="dv-res">
                <div><dt>Time</dt><dd>{fmtTime(result.seconds)} <small>(par {fmtTime(par)})</small></dd></div>
                <div><dt>Bumps</dt><dd>{result.bumps}</dd></div>
                <div><dt>Tip</dt><dd>×{result.tipMult.toFixed(2)}</dd></div>
              </dl>
              <button ref={continueRef} type="button" className="btn btn-primary btn-lg" onClick={onContinue}>Continue</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PinIcon() {
  return (
    <svg width="14" height="18" viewBox="0 0 14 18" aria-hidden="true"><path d="M7 18C5 13 0 10 0 6.5a7 7 0 0 1 14 0C14 10 9 13 7 18z" fill="#E63B2E" /><circle cx="7" cy="6.5" r="2.6" fill="#fff" /></svg>
  );
}
function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d={dir === 'left' ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function Star({ on }: { on: boolean }) {
  return (
    <svg width="48" height="48" viewBox="0 0 24 24" aria-hidden="true" className={on ? 'on' : ''}>
      <path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill={on ? '#FFC94A' : 'none'} stroke={on ? '#C98A00' : 'currentColor'} strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

export default DeliveryDrive;
