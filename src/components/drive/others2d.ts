// Other players' cars on the top-down 2D drive and on the minimap (driving together in multiplayer).

import { CAR_HL, CAR_HW, type Rect } from '../../game/drive';
import type { OtherCar } from './driveView';
import { FONT, drawCarTop, rr } from './paint2d';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const near = (c: OtherCar, v: Rect, pad = 60) => c.x > v.x - pad && c.x < v.x + v.w + pad && c.y > v.y - pad && c.y < v.y + v.h + pad;
const label = (c: OtherCar) => (c.police ? '🚨 Police' : c.home ? `🏠 ${c.name} is home` : c.place ? `${c.name} is in ${c.place}` : c.pizza ? `🍕 ${c.name}` : c.name);

/** The cars themselves (world transform set; drawn with the traffic, under the night shade). */
export function drawOtherCars(ctx: Ctx, cars: readonly OtherCar[], view: Rect, t = 0) {
  for (const c of cars) {
    if (!near(c, view)) continue;
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
    drawCarTop(ctx, c.color, { roofSign: c.roofSign, work: c.work, stripes: c.model === 'sport', brake: Math.abs(c.v) < 6, hl: CAR_HL, hw: CAR_HW });
    if (c.police) policeBar(ctx, t);
    ctx.restore();
  }
}

/** A police car's light bar from above: red and blue taking turns, with a glow. */
function policeBar(ctx: Ctx, t: number) {
  const red = Math.floor(t * 5) % 2 === 0;
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = red ? '#FF2A3A' : '#2F6BFF';
  ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1F2937'; rr(ctx, -3, -9, 6, 18, 2); ctx.fill();
  ctx.fillStyle = red ? '#FF2A3A' : '#5A1015'; rr(ctx, -3, -9, 6, 8, 2); ctx.fill();
  ctx.fillStyle = red ? '#16306E' : '#2F6BFF'; rr(ctx, -3, 1, 6, 8, 2); ctx.fill();
  ctx.restore();
}

/** Their name tags and "BEEP!"s (world transform set; drawn last so they stay bright at night). */
export function drawOtherTags(ctx: Ctx, cars: readonly OtherCar[], view: Rect, zoom: number) {
  const k = 1 / Math.max(0.9, zoom);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const c of cars) {
    if (!near(c, view, 120)) continue;
    const text = label(c);
    ctx.font = `700 ${Math.round(14 * k)}px ${FONT}`;
    const w = ctx.measureText(text).width + 18 * k, h = 24 * k;
    const x = c.x, y = c.y - 34;
    ctx.fillStyle = c.color; rr(ctx, x - w / 2 - 2.5 * k, y - h / 2 - 2.5 * k, w + 5 * k, h + 5 * k, h / 2 + 2.5 * k); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; rr(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fill();
    ctx.fillStyle = '#2B2118'; ctx.fillText(text, x, y + 1);
    if (c.horn > 0) {
      const hx = c.x + Math.cos(c.a) * 34, hy = c.y + Math.sin(c.a) * 34 - 30;
      ctx.fillStyle = '#FFF4C2'; ctx.strokeStyle = '#2B2118'; ctx.lineWidth = 2;
      rr(ctx, hx - 24, hy - 11, 48, 22, 11); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2B2118'; ctx.font = `700 13px ${FONT}`;
      ctx.fillText('BEEP!', hx, hy + 1);
    }
  }
}

/** Coloured dots with names on the minimap (transform: world units scaled by `ms`). */
export function drawOthersMini(ctx: Ctx, cars: readonly OtherCar[], ms: number, follow?: string | null) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  for (const c of cars) {
    if (c.home) continue; // their house has its own pin (drawHomesMini)
    ctx.save(); ctx.translate(c.x, c.y); ctx.scale(1 / ms, 1 / ms);
    if (c.id === follow) { ctx.strokeStyle = '#FFC94A'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 8.5, 0, TAU); ctx.stroke(); }
    ctx.fillStyle = c.police ? '#1E3A8A' : c.color; ctx.strokeStyle = c.police ? '#FF2A3A' : '#FFFFFF'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0, 0, 4.8, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.font = `800 9px ${FONT}`;
    ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(43,33,24,.85)'; ctx.lineJoin = 'round';
    const t = c.name.length > 10 ? c.name.slice(0, 9) + '…' : c.name;
    ctx.strokeText(t, 0, -6); ctx.fillStyle = '#FFFFFF'; ctx.fillText(t, 0, -6);
    ctx.restore();
  }
}

/** Houses where a player is at home: a little house pin with their name (transform: world units scaled by `ms`). */
export function drawHomesMini(ctx: Ctx, homes: readonly { name: string; x: number; y: number }[], ms: number) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  for (const h of homes) {
    ctx.save(); ctx.translate(h.x, h.y); ctx.scale(1 / ms, 1 / ms);
    ctx.fillStyle = '#16A34A'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(6, -1.5); ctx.lineTo(4.5, -1.5); ctx.lineTo(4.5, 5); ctx.lineTo(-4.5, 5); ctx.lineTo(-4.5, -1.5); ctx.lineTo(-6, -1.5); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.font = `800 9px ${FONT}`;
    ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(22,101,52,.9)'; ctx.lineJoin = 'round';
    const t = h.name.length > 10 ? h.name.slice(0, 9) + '…' : h.name;
    ctx.strokeText(t, 0, -8); ctx.fillStyle = '#FFFFFF'; ctx.fillText(t, 0, -8);
    ctx.restore();
  }
}
