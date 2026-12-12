// The drive's minimap: the whole town drawn once into an offscreen canvas, then the cars, the target and the camera on top.

import { TOWN, type CarState, type House, type Npc } from '../../game/drive';
import type { MapView } from './driveView';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function paintMiniTown(ctx: Ctx, s: number) {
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
/** Draw a frame of the minimap: the painted town (`town`, same pixel size as the minimap), the view, the cars, the house. */
export function drawMinimap(mctx: Ctx, town: HTMLCanvasElement, o: {
  dpr: number; ms: number; view: MapView; npcs: readonly Npc[]; car: CarState; house: House; color: string; t: number; reduced: boolean;
}) {
  const { dpr, ms, view, house, t } = o;
  const C = o.car;
  mctx.setTransform(1, 0, 0, 1, 0, 0);
  mctx.clearRect(0, 0, mctx.canvas.width, mctx.canvas.height);
  mctx.drawImage(town, 0, 0);
  mctx.setTransform(dpr * ms, 0, 0, dpr * ms, 0, 0);
  if (view.kind === 'rect') {
    mctx.strokeStyle = 'rgba(255,255,255,.9)'; mctx.lineWidth = 2 / ms;
    mctx.strokeRect(view.x, view.y, view.w, view.h);
  } else {
    // the camera's field of view: a soft wedge from where it stands
    const r = 260, half = 0.55;
    const gr = mctx.createRadialGradient(view.x, view.y, 0, view.x, view.y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    mctx.fillStyle = gr;
    mctx.beginPath(); mctx.moveTo(view.x, view.y); mctx.arc(view.x, view.y, r, view.a - half, view.a + half); mctx.closePath(); mctx.fill();
  }
  mctx.fillStyle = '#2B2118';
  for (const n of o.npcs) { mctx.beginPath(); mctx.arc(n.x, n.y, 3 / ms, 0, TAU); mctx.fill(); }
  const blink = o.reduced || Math.sin(t * 6) > -0.4;
  mctx.strokeStyle = '#FFC94A'; mctx.lineWidth = 3 / ms;
  mctx.strokeRect(house.x - 3 / ms, house.y - 3 / ms, house.w + 6 / ms, house.h + 6 / ms);
  mctx.save(); mctx.translate(house.x + house.w / 2, house.y + house.h / 2); mctx.scale(1 / ms, 1 / ms);
  if (blink) { mctx.fillStyle = 'rgba(255,201,74,.45)'; mctx.beginPath(); mctx.arc(0, 0, 11, 0, TAU); mctx.fill(); }
  mctx.fillStyle = '#E63B2E'; mctx.strokeStyle = '#FFFFFF'; mctx.lineWidth = 1.5;
  mctx.beginPath(); mctx.moveTo(0, 0); mctx.bezierCurveTo(-2, -4, -6, -7, -6, -11); mctx.arc(0, -11, 6, Math.PI, 0); mctx.bezierCurveTo(6, -7, 2, -4, 0, 0); mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.fillStyle = '#FFFFFF'; mctx.beginPath(); mctx.arc(0, -11, 2.2, 0, TAU); mctx.fill();
  mctx.restore();
  mctx.save(); mctx.translate(C.x, C.y); mctx.rotate(C.a); mctx.scale(1 / ms, 1 / ms);
  mctx.fillStyle = o.color; mctx.strokeStyle = '#FFFFFF'; mctx.lineWidth = 1.6;
  mctx.beginPath(); mctx.moveTo(7, 0); mctx.lineTo(-5, -5); mctx.lineTo(-2.5, 0); mctx.lineTo(-5, 5); mctx.closePath(); mctx.fill(); mctx.stroke();
  mctx.restore();
}
