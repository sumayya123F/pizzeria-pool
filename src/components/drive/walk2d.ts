// Walking into a shop, seen from above (the 2D drive): the car door swings open, you (a round little chef)
// pop out from beside the car, trot to the shop and in, and the shop door swings open with a warm light.
// The timeline is in walkIn.ts, shared with the 3D view.

import { CAR_HL, CAR_HW } from '../../game/drive';
import type { Look } from '../../game/shop';
import { shade } from './driveView';
import type { WalkIn, WalkPose } from './walkIn';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** The car door on your side, hinged at its front edge (drawn over the car). */
export function drawCarDoor2D(ctx: Ctx, w: WalkIn, p: WalkPose, paint: string) {
  if (p.carDoor < 0.01) return;
  const { x, y, a } = w.car;
  const fx = Math.cos(a), fy = Math.sin(a), sx = -fy * w.side, sy = fx * w.side;
  const hx = x + fx * CAR_HL * 0.3 + sx * (CAR_HW - 1), hy = y + fy * CAR_HL * 0.3 + sy * (CAR_HW - 1);
  // closed it points back along the car; open, its back end swings out
  const ang = Math.atan2(-fy, -fx) + w.side * p.carDoor * 1.1;
  ctx.save();
  ctx.translate(hx, hy); ctx.rotate(ang);
  ctx.fillStyle = 'rgba(30,40,80,.22)'; ctx.fillRect(1, -0.5, 16, 5);
  ctx.fillStyle = shade(paint, -0.3); ctx.fillRect(-1, -2.4, 17, 4.8);
  ctx.fillStyle = paint; ctx.fillRect(0, -1.6, 15.2, 3.2);
  ctx.restore();
}

/** The shop door: a warm glow on the pavement and a door leaf swinging out. */
export function drawShopDoor2D(ctx: Ctx, w: WalkIn, p: WalkPose, reduced: boolean) {
  const k = p.shopDoor;
  if (k < 0.01) return;
  const { door, n, along } = w;
  // a warm flash as it opens, settling to a glow
  const r = 46 + (reduced ? 0 : Math.sin(Math.min(1, k) * Math.PI) * 18);
  const gr = ctx.createRadialGradient(door.x, door.y, 0, door.x, door.y, r);
  gr.addColorStop(0, `rgba(255,236,160,${0.95 * k})`); gr.addColorStop(0.45, `rgba(255,214,107,${0.6 * k})`); gr.addColorStop(1, 'rgba(255,214,107,0)');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(door.x, door.y, r, 0, TAU); ctx.fill();
  // the lit doorway in the shop front
  const a0 = Math.atan2(along.y, along.x);
  ctx.save();
  ctx.translate(door.x, door.y); ctx.rotate(a0);
  ctx.globalAlpha = k;
  ctx.fillStyle = '#FFE7A0'; ctx.strokeStyle = '#B07A1E'; ctx.lineWidth = 1.2;
  ctx.fillRect(-6.5, -2, 13, 4); ctx.strokeRect(-6.5, -2, 13, 4);
  ctx.restore();
  if (!reduced) {
    // the leaf, hinged at one side of the doorway, swinging out towards the road (the short way round)
    let d = Math.atan2(n.y, n.x) - a0; d = Math.atan2(Math.sin(d), Math.cos(d));
    ctx.save();
    ctx.translate(door.x - along.x * 6.5, door.y - along.y * 6.5); ctx.rotate(a0 + d * k * 1.05);
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#6A8CA8'; ctx.lineWidth = 1.2;
    ctx.fillRect(0, -1.6, 13, 3.2); ctx.strokeRect(0, -1.6, 13, 3.2);
    ctx.restore();
  }
}

/** You, from above: a shadow, swinging feet, a shirt, a head with your hair and a chef's hat. */
export function drawWalker2D(ctx: Ctx, p: WalkPose, look: Look, reduced: boolean) {
  if (!p.visible) return;
  const swing = reduced ? 0 : Math.sin(p.step * Math.PI);
  const bob = reduced ? 1 : 1 + Math.abs(swing) * 0.06;
  ctx.save();
  // fades in beside the car and out as you go through the door
  ctx.globalAlpha = Math.max(0, Math.min(1, (p.size - 0.65) / 0.3));
  ctx.translate(p.x, p.y);
  // a touch bigger than life, so you can spot yourself from up here
  ctx.scale(p.size * 1.3, p.size * 1.3);
  ctx.fillStyle = 'rgba(30,40,80,.28)';
  ctx.beginPath(); ctx.ellipse(2.5, 3, 8.5 * bob, 7 * bob, 0, 0, TAU); ctx.fill();
  ctx.rotate(p.a);
  ctx.scale(bob, bob);
  // feet, stepping
  ctx.fillStyle = '#3B3550';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(swing * s * 4.5, s * 3, 3, 2, 0, 0, TAU); ctx.fill(); }
  // hands, swinging the other way
  ctx.fillStyle = look.skin;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(-swing * s * 3.5, s * 7.6, 2.1, 0, TAU); ctx.fill(); }
  // shoulders
  ctx.fillStyle = look.shirt; ctx.strokeStyle = shade(look.shirt, -0.35); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(0, 0, 5, 7.4, 0, 0, TAU); ctx.fill(); ctx.stroke();
  // head: hair at the back, the face to the front, the hat on top
  ctx.fillStyle = look.skin; ctx.strokeStyle = shade(look.skin, -0.35);
  ctx.beginPath(); ctx.arc(0.8, 0, 4.6, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = look.hair;
  ctx.beginPath(); ctx.arc(0.8, 0, 4.6, Math.PI * 0.55, Math.PI * 1.45); ctx.closePath(); ctx.fill();
  if (look.hairStyle === 2) { ctx.beginPath(); ctx.arc(-4.2, 0, 2, 0, TAU); ctx.fill(); }
  if (look.hairStyle === 3) { ctx.beginPath(); ctx.ellipse(-3.6, 0, 2.6, 4.2, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#C9C2D8'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}
