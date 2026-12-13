// The ice cream van seen from above (the 2D drive and the minimap): the van itself, its customers, the busy
// spots and the phone orders. World units, drawn with the camera transform set; a van faces +x like the cars.

import { randomLook } from '../../game/shop';
import { seeded } from '../../lib/svg';
import type { VanView } from './driveView';
import { FONT, mixHex, rr } from './paint2d';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const MINT = '#8FE3CF', PINK = '#FFB8D0', CREAM = '#FFF4DF';

/** The van from above: mint cab and bonnet, a pink parlour with a cream rim, the cone on its roof, the awning on its right. */
export function drawVanTop(ctx: Ctx, o: { hl: number; hw: number; brake?: boolean; hatch?: boolean }) {
  const hl = o.hl * 1.12, hw = o.hw * 1.08;
  ctx.fillStyle = 'rgba(30,40,80,.22)'; rr(ctx, -hl + 3, -hw + 4, hl * 2, hw * 2, hw * 0.8); ctx.fill();
  ctx.fillStyle = '#3B3550';
  for (const [x, y] of [[hl * 0.6, -hw - 1.5], [hl * 0.6, hw - 3.5], [-hl * 0.6, -hw - 1.5], [-hl * 0.6, hw - 3.5]]) { rr(ctx, x - 5, y, 10, 5, 2.5); ctx.fill(); }
  ctx.fillStyle = mixHex(MINT, '#000000', 0.25); rr(ctx, -hl, -hw, hl * 2, hw * 2, hw * 0.8); ctx.fill();
  ctx.fillStyle = MINT; rr(ctx, -hl + 1.5, -hw + 1.5, hl * 2 - 3, hw * 2 - 3, hw * 0.7); ctx.fill();
  // the cab's windscreen
  ctx.fillStyle = '#BDEBFF'; ctx.beginPath(); ctx.ellipse(hl * 0.5, 0, hl * 0.22, hw * 0.72, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = MINT; ctx.beginPath(); ctx.ellipse(hl * 0.42, 0, hl * 0.14, hw * 0.6, 0, 0, TAU); ctx.fill();
  // the parlour: pink with a cream rim
  ctx.fillStyle = CREAM; rr(ctx, -hl + 2, -hw + 2, hl * 1.15, hw * 2 - 4, hw * 0.6); ctx.fill();
  ctx.fillStyle = PINK; rr(ctx, -hl + 4.5, -hw + 4.5, hl * 1.15 - 5, hw * 2 - 9, hw * 0.45); ctx.fill();
  // the awning on the right (+y side of a van facing +x), striped, out when the hatch is open
  const out = o.hatch ? 7 : 3.5;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#FFFFFF' : '#FF7FA6';
    ctx.fillRect(-hl * 0.75 + i * hl * 0.13, hw - 1, hl * 0.13, out);
  }
  // the cone on the roof: a ring of wafer, two scoops and a cherry
  const cx = -hl * 0.42;
  ctx.fillStyle = '#E8A45C'; ctx.beginPath(); ctx.arc(cx, 0, hw * 0.78, 0, TAU); ctx.fill();
  ctx.fillStyle = '#FFB3C7'; ctx.beginPath(); ctx.arc(cx, 0, hw * 0.62, 0, TAU); ctx.fill();
  ctx.fillStyle = '#FFF1C9'; ctx.beginPath(); ctx.arc(cx + 1, -1, hw * 0.42, 0, TAU); ctx.fill();
  ctx.fillStyle = '#E0303F'; ctx.beginPath(); ctx.arc(cx + 1.5, -1.5, 2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#FFF2A8';
  for (const y of [-hw * 0.55, hw * 0.55]) { ctx.beginPath(); ctx.arc(hl - 3.5, y, 2.6, 0, TAU); ctx.fill(); }
  ctx.fillStyle = o.brake ? '#FF3B2A' : '#FF8A7A';
  for (const y of [-hw * 0.55, hw * 0.55]) { ctx.beginPath(); ctx.arc(-hl + 3, y, 2.2, 0, TAU); ctx.fill(); }
}

const looks = new Map<number, { skin: string; shirt: string; hair: string }>();
function lookOf(seed: number) {
  let l = looks.get(seed);
  if (!l) { l = randomLook(seeded(seed)); if (looks.size > 200) looks.clear(); looks.set(seed, l); }
  return l;
}

/** The van's customers from above: a shirt, a head with hair; a cone (happy) or a little rain cloud (sad). */
export function drawVanPeople(ctx: Ctx, v: VanView, t: number, reduced: boolean, max = 24) {
  const n = Math.min(max, v.people.length);
  for (let i = 0; i < n; i++) {
    const p = v.people[i];
    const l = lookOf(p.seed);
    const k = p.seed % 4 === 0 ? 0.75 : 1;
    const bob = reduced || p.state === 'queue' ? 0 : Math.sin(t * 11 + p.id) * 0.8;
    ctx.save(); ctx.translate(p.x, p.y + bob); ctx.scale(k, k);
    ctx.fillStyle = 'rgba(30,40,80,.2)'; ctx.beginPath(); ctx.ellipse(1.5, 2.5, 6, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = l.shirt; ctx.strokeStyle = '#3B3550'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 5, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = l.skin; ctx.beginPath(); ctx.arc(0, -1, 3.8, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = l.hair; ctx.beginPath(); ctx.arc(0, -2.2, 3.2, Math.PI, TAU); ctx.fill();
    if (p.state === 'happy') {
      ctx.fillStyle = '#E8A45C'; ctx.beginPath(); ctx.moveTo(6, 2); ctx.lineTo(9, -3); ctx.lineTo(3, -3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#FFB3C7'; ctx.beginPath(); ctx.arc(6, -4, 2.8, 0, TAU); ctx.fill();
    } else if (p.state === 'sad') {
      ctx.fillStyle = '#A9B1C4';
      for (const [x, y, r] of [[-3, -11, 3], [0, -12.5, 3.6], [3, -11, 3]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = '#6FB7F2'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-2, -7.5); ctx.lineTo(-2.5, -5.5); ctx.moveTo(2, -7.5); ctx.lineTo(1.5, -5.5); ctx.stroke();
    }
    ctx.restore();
  }
}

/** The busy spots: a dashed pink parking ring and a little sign with how many people are there and when it's busiest. */
export function drawVanSpots(ctx: Ctx, v: VanView, t: number, reduced: boolean) {
  for (const s of v.spots) {
    const pulse = reduced ? 0 : Math.sin(t * 3) * 3;
    ctx.fillStyle = 'rgba(255,127,166,.18)'; ctx.beginPath(); ctx.arc(s.x, s.y, 34 + pulse, 0, TAU); ctx.fill();
    ctx.setLineDash([7, 6]); ctx.strokeStyle = '#FF7FA6'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
    const text = `${s.label} · ${s.resting ? 'served' : s.crowd + ' here'} · busy ${s.busy}`;
    ctx.font = `700 12px ${FONT}`;
    const w = ctx.measureText(text).width + 14;
    ctx.fillStyle = '#FFFDF6'; ctx.strokeStyle = '#FF7FA6'; ctx.lineWidth = 2;
    rr(ctx, s.x - w / 2, s.y - 62, w, 20, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7A2E4A'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, s.x, s.y - 51.5);
  }
}

/** Phone orders: a ringing phone over the house and a ring on the kerb where to stop, with the seconds left. */
export function drawVanCalls(ctx: Ctx, v: VanView, t: number, reduced: boolean) {
  for (const c of v.calls) {
    ctx.fillStyle = 'rgba(255,201,74,.28)'; ctx.beginPath(); ctx.arc(c.curb.x, c.curb.y, 40, 0, TAU); ctx.fill();
    ctx.setLineDash([8, 7]); ctx.strokeStyle = '#FFC94A'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
    const shake = reduced ? 0 : Math.sin(t * 30) * (Math.sin(t * 3) > 0 ? 0.2 : 0);
    ctx.save(); ctx.translate(c.door.x, c.door.y - 30); ctx.rotate(shake);
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#2B2118'; ctx.lineWidth = 2;
    rr(ctx, -30, -14, 60, 28, 14); ctx.fill(); ctx.stroke();
    ctx.font = `700 14px ${FONT}`; ctx.fillStyle = c.left < 15 ? '#E63B2E' : '#2B2118'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`☎ ${Math.ceil(c.left)}s`, 0, 1);
    ctx.restore();
  }
}

/** Music notes bubbling out of the van after a beep. */
export function drawJingle(ctx: Ctx, v: VanView, x: number, y: number, t: number, reduced: boolean) {
  const cols = ['#FF5A7A', '#3FAE9F', '#A07BE0', '#FF9F5A', '#4C93D0'];
  ctx.font = `700 18px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  cols.forEach((c, i) => {
    const k = v.jingle - i * 0.12;
    if (k <= 0 || k >= 1.6) return;
    ctx.globalAlpha = Math.min(1, (1.6 - k) * 2);
    const side = i % 2 ? 1 : -1;
    ctx.fillStyle = c; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3;
    const nx = x + side * (12 + i * 5 + (reduced ? 0 : Math.sin(t * 8 + i) * 4)), ny = y - 20 - k * 40;
    ctx.strokeText(i % 2 ? '♫' : '♪', nx, ny); ctx.fillText(i % 2 ? '♫' : '♪', nx, ny);
  });
  ctx.globalAlpha = 1;
}

/** Minimap: the busy spots (a crowd count bubble, and when they're busiest), phone orders (a countdown), the van. */
export function drawVanMini(m: Ctx, v: VanView, ms: number, t: number, reduced: boolean) {
  const px = 1 / ms;
  for (const s of v.spots) {
    m.save(); m.translate(s.x, s.y); m.scale(px, px);
    const busy = !s.resting && s.crowd >= 4;
    m.fillStyle = s.resting ? '#C9C2D6' : busy ? '#FF5A7A' : '#FF9FBD'; m.strokeStyle = '#FFFFFF'; m.lineWidth = 1.5;
    m.beginPath(); m.arc(0, 0, 8, 0, TAU); m.fill(); m.stroke();
    m.fillStyle = '#FFFFFF'; m.font = `700 9px ${FONT}`; m.textAlign = 'center'; m.textBaseline = 'middle';
    m.fillText(s.resting ? '✓' : String(s.crowd), 0, 0.5);
    m.font = `700 8px ${FONT}`; m.fillStyle = '#2B2118'; m.strokeStyle = 'rgba(255,255,255,.9)'; m.lineWidth = 2.5;
    const lab = `${s.kind === 'school' ? 'School' : s.kind === 'pitch' ? 'Field' : s.kind === 'park' ? 'Park' : s.label} ${s.busy}`;
    m.strokeText(lab, 0, -13); m.fillText(lab, 0, -13);
    m.restore();
  }
  for (const c of v.calls) {
    m.save(); m.translate(c.door.x, c.door.y); m.scale(px, px);
    const blink = reduced || Math.sin(t * 8) > -0.3;
    if (blink) { m.fillStyle = 'rgba(255,201,74,.55)'; m.beginPath(); m.arc(0, 0, 12, 0, TAU); m.fill(); }
    m.fillStyle = '#FFC94A'; m.strokeStyle = '#3A2600'; m.lineWidth = 1.5;
    rr(m, -14, -18, 28, 13, 6.5); m.fill(); m.stroke();
    m.fillStyle = '#3A2600'; m.font = `700 9px ${FONT}`; m.textAlign = 'center'; m.textBaseline = 'middle';
    m.fillText(`☎${Math.ceil(c.left)}`, 0, -11);
    m.fillStyle = '#E63B2E'; m.beginPath(); m.arc(0, 0, 3.5, 0, TAU); m.fill();
    m.restore();
  }
}

/** The van's marker on the minimap: a little cone pointing the way the van faces. */
export function drawVanMarker(m: Ctx, x: number, y: number, a: number, ms: number) {
  m.save(); m.translate(x, y); m.rotate(a); m.scale(1 / ms, 1 / ms);
  m.fillStyle = '#E8A45C'; m.strokeStyle = '#FFFFFF'; m.lineWidth = 1.6;
  m.beginPath(); m.moveTo(9, 0); m.lineTo(-3, -5); m.lineTo(-3, 5); m.closePath(); m.fill(); m.stroke();
  m.fillStyle = '#FFB3C7'; m.beginPath(); m.arc(-4, 0, 5, 0, TAU); m.fill(); m.stroke();
  m.restore();
}
