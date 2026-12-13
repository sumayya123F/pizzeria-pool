// The drive's minimap while you follow directions from Slice Maps: the route along the roads and the place's pin.
// Drawn in world units on the minimap's context (DeliveryDrive passes it as drawMinimap's `under`).

import type { Pt } from '../../game/drive';

type Ctx = CanvasRenderingContext2D;

export function drawNavMini(ctx: Ctx, route: readonly Pt[], pin: Pt, ms: number, t: number, reduced: boolean) {
  if (route.length > 1) {
    ctx.save();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    route.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.strokeStyle = '#1658C9'; ctx.lineWidth = 5 / ms; ctx.stroke();
    ctx.strokeStyle = '#6FB0FF'; ctx.lineWidth = 2.6 / ms; ctx.stroke();
    ctx.restore();
  }
  // the pin: a blue drop with a white dot, gently bobbing
  const bob = reduced ? 0 : Math.sin(t * 4) * 1.2;
  ctx.save();
  ctx.translate(pin.x, pin.y); ctx.scale(1 / ms, 1 / ms); ctx.translate(0, bob);
  ctx.fillStyle = '#2D7FF9'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(-2, -4, -6, -7, -6, -11); ctx.arc(0, -11, 6, Math.PI, 0); ctx.bezierCurveTo(6, -7, 2, -4, 0, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(0, -11, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
