// Traffic lights on the flat (satellite) map: a white stop line across each lane coming into a junction, and a
// little upright traffic light on the kerb beside it, lit red, amber or green.

import type { Rect } from '../../game/drive';
import { lightAt, signalsOf, type Light } from '../../game/lights';
import { rr } from './paint2d';

type Ctx = CanvasRenderingContext2D;
const ON: Record<Light, string> = { red: '#FF3B30', amber: '#FFB020', green: '#2FD35C' };
const OFF = ['#4A1C1A', '#4A3A14', '#173A20'];
const ORDER: Light[] = ['red', 'amber', 'green'];

const near = (x: number, y: number, v: Rect, pad: number) => x > v.x - pad && x < v.x + v.w + pad && y > v.y - pad && y < v.y + v.h + pad;

/** Stop lines (under the cars). */
export function drawStopLines(ctx: Ctx, view: Rect) {
  ctx.strokeStyle = 'rgba(255,255,255,.92)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (const s of signalsOf()) {
    if (!near(s.x, s.y, view, 160)) continue;
    for (const ap of s.approaches) {
      const rx = -ap.uy, ry = ap.ux;
      ctx.moveTo(ap.x + rx * 2, ap.y + ry * 2);
      ctx.lineTo(ap.x + rx * (ap.hw - 3), ap.y + ry * (ap.hw - 3));
    }
  }
  ctx.stroke();
}

/** The lights themselves (over the cars and the night shade, so they always show). */
export function drawSignalHeads(ctx: Ctx, view: Rect, t: number, night: boolean) {
  for (const s of signalsOf()) {
    if (!near(s.x, s.y, view, 160)) continue;
    for (const ap of s.approaches) {
      const l = lightAt(s, ap.phase, t);
      const { x, y } = ap.pole;
      // the pole's foot and its shadow
      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath(); ctx.ellipse(x + 4, y + 3, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3A3F46';
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
      // the box, standing up off the pole so you can read it from above
      const bx = x - 7, by = y - 34;
      if (night) {
        const g = ctx.createRadialGradient(x, by + 6 + ORDER.indexOf(l) * 9, 0, x, by + 6 + ORDER.indexOf(l) * 9, 22);
        g.addColorStop(0, ON[l] + '88'); g.addColorStop(1, ON[l] + '00');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, by + 6 + ORDER.indexOf(l) * 9, 22, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#3A3F46'; ctx.fillRect(x - 1.2, by + 26, 2.4, 8);
      // the red-light camera on top
      ctx.fillStyle = '#E9ECEF'; ctx.strokeStyle = '#3A3F46'; ctx.lineWidth = 1.2;
      rr(ctx, x - 6, by - 9, 12, 7, 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111418'; ctx.beginPath(); ctx.arc(x + 6, by - 5.5, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FF3B30'; ctx.beginPath(); ctx.arc(x - 3, by - 5.5, 1.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#23262B'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.5;
      rr(ctx, bx, by - 1, 14, 28, 4); ctx.fill(); ctx.stroke();
      ORDER.forEach((c, i) => {
        ctx.fillStyle = c === l ? ON[c] : OFF[i];
        ctx.beginPath(); ctx.arc(x, by + 5 + i * 8.5, 3.4, 0, Math.PI * 2); ctx.fill();
      });
    }
  }
}
