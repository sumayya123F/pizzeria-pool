// What's on the TV, drawn frame by frame onto a small canvas that becomes the TV screen in the house (the channels
// and what they say are in game/tv.ts). Flat little cartoons: a newsreader at a desk, a chef stirring a pot, the
// waves at Sandy Bay, a puppy chasing a ball, taxis going past the lights. The line being said runs along the bottom.

import type { ChannelId } from '../../game/tv';
import type { WeatherId } from '../../game/today';

export const TV_W = 320, TV_H = 200;
const INK = '#2B2340';

export interface TvInfo { weather: WeatherId; num: number; name: string; line: string }

type C = CanvasRenderingContext2D;

const rect = (c: C, x: number, y: number, w: number, h: number, fill: string) => { c.fillStyle = fill; c.fillRect(x, y, w, h); };
const circle = (c: C, x: number, y: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
const oval = (c: C, x: number, y: number, rx: number, ry: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); };

/** A person from the waist up: body, head, hair; `talk` opens the mouth. */
function person(c: C, x: number, y: number, s: number, shirt: string, hair: string, talk: number, hat = false) {
  oval(c, x, y + 26 * s, 24 * s, 22 * s, shirt);
  circle(c, x, y, 16 * s, '#E8B48F');
  c.fillStyle = hair; c.beginPath(); c.arc(x, y - 3 * s, 16.5 * s, Math.PI, Math.PI * 2); c.fill();
  circle(c, x - 5.5 * s, y + 1 * s, 1.8 * s, INK); circle(c, x + 5.5 * s, y + 1 * s, 1.8 * s, INK);
  oval(c, x, y + 8 * s, 4 * s, (1 + talk * 3) * s, '#B8344A');
  if (hat) { rect(c, x - 13 * s, y - 24 * s, 26 * s, 10 * s, '#FFFFFF'); oval(c, x, y - 27 * s, 15 * s, 9 * s, '#FFFFFF'); }
}

function weatherIcon(c: C, x: number, y: number, w: WeatherId, t: number) {
  if (w === 'sunny') { circle(c, x, y, 14, '#FFC93C'); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + t * 0.6; c.strokeStyle = '#FFC93C'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + Math.cos(a) * 18, y + Math.sin(a) * 18); c.lineTo(x + Math.cos(a) * 24, y + Math.sin(a) * 24); c.stroke(); } return; }
  oval(c, x - 6, y + 2, 14, 10, '#FFFFFF'); oval(c, x + 8, y, 13, 12, '#FFFFFF'); oval(c, x, y - 6, 11, 9, '#FFFFFF');
  if (w === 'rain') for (let i = 0; i < 4; i++) { const k = (t * 1.6 + i * 0.27) % 1; rect(c, x - 12 + i * 8, y + 12 + k * 16, 2, 6, '#5BB7FF'); }
  if (w === 'snow') for (let i = 0; i < 4; i++) { const k = (t * 0.8 + i * 0.27) % 1; circle(c, x - 12 + i * 8 + Math.sin(t * 3 + i) * 2, y + 14 + k * 16, 2.2, '#FFFFFF'); }
}

function news(c: C, t: number, info: TvInfo) {
  const g = c.createLinearGradient(0, 0, 0, TV_H); g.addColorStop(0, '#2D4C8C'); g.addColorStop(1, '#4E7FD1'); c.fillStyle = g; c.fillRect(0, 0, TV_W, TV_H);
  // the town skyline behind
  for (let i = 0; i < 9; i++) rect(c, i * 36, 70 - ((i * 37) % 30), 30, 80, 'rgba(255,255,255,0.12)');
  // the weather board
  rect(c, 206, 34, 96, 78, '#E8F2FF'); weatherIcon(c, 254, 66, info.weather, t);
  c.fillStyle = INK; c.font = '800 12px Nunito, sans-serif'; c.textAlign = 'center'; c.fillText('TODAY', 254, 104);
  person(c, 112, 76, 1.25, '#E2432F', '#5A3825', Math.abs(Math.sin(t * 9)) * (Math.sin(t * 1.3) > -0.4 ? 1 : 0));
  rect(c, 40, 118, 150, 40, '#1C2D55'); rect(c, 40, 118, 150, 6, '#FFC93C');
}

function cook(c: C, t: number) {
  rect(c, 0, 0, TV_W, TV_H, '#FFF1DA');
  for (let x = 0; x < TV_W; x += 20) for (let y = 0; y < 110; y += 20) rect(c, x + 1, y + 1, 18, 18, (x + y) % 40 ? '#F6E2C0' : '#FBEBD2');
  person(c, 160, 62, 1.15, '#FFFFFF', '#3A2614', Math.abs(Math.sin(t * 7)) * 0.8, true);
  // the counter, the hob and the pot
  rect(c, 0, 112, TV_W, 46, '#B07A45'); rect(c, 0, 108, TV_W, 6, '#8C6A4A');
  rect(c, 170, 92, 72, 18, '#C8321F'); rect(c, 166, 90, 80, 5, '#A82818');
  // the spoon goes round in the pot
  const a = t * 3;
  c.strokeStyle = '#8B5A2B'; c.lineWidth = 4; c.beginPath(); c.moveTo(206 + Math.cos(a) * 18, 96); c.lineTo(190 + Math.cos(a) * 8, 66); c.stroke();
  for (let i = 0; i < 3; i++) { const k = (t * 0.5 + i / 3) % 1; c.globalAlpha = 1 - k; circle(c, 192 + i * 14 + Math.sin(t * 2 + i) * 4, 86 - k * 50, 6 + k * 6, '#FFFFFF'); }
  c.globalAlpha = 1;
  // chopped things on a board
  rect(c, 60, 100, 70, 10, '#E8C9A0');
  for (let i = 0; i < 5; i++) circle(c, 72 + i * 11, 98, 4, ['#E2432F', '#3E9A4E', '#FFC93C', '#E2432F', '#3E9A4E'][i]);
}

function beach(c: C, t: number, info: TvInfo) {
  rect(c, 0, 0, TV_W, TV_H, info.weather === 'sunny' ? '#9FDDF0' : '#C3D3DD');
  if (info.weather === 'sunny') circle(c, 262, 36, 18, '#FFC93C');
  else { oval(c, 80, 30, 30, 12, '#FFFFFF'); oval(c, 220, 40, 34, 13, '#F4F7F9'); }
  rect(c, 0, 76, TV_W, 52, '#2BA8B8');
  oval(c, 250, 78, 40, 12, '#6DBE6A');
  // the boat goes past
  const bx = ((t * 14) % (TV_W + 60)) - 30;
  rect(c, bx - 14, 74, 28, 6, '#FFFFFF'); c.fillStyle = '#E2432F'; c.beginPath(); c.moveTo(bx, 50); c.lineTo(bx, 72); c.lineTo(bx + 14, 72); c.fill();
  // the waves roll in
  c.fillStyle = '#F2D28B'; c.beginPath(); c.moveTo(0, TV_H); c.lineTo(0, 132);
  for (let x = 0; x <= TV_W; x += 10) c.lineTo(x, 128 + Math.sin(x * 0.05 + t * 2) * 4);
  c.lineTo(TV_W, TV_H); c.fill();
  c.strokeStyle = '#FFFFFF'; c.lineWidth = 3; c.beginPath();
  for (let x = 0; x <= TV_W; x += 10) { const y = 124 + Math.sin(x * 0.05 + t * 2) * 4; if (x) c.lineTo(x, y); else c.moveTo(x, y); }
  c.stroke();
  // a gull, and the umbrella
  const gx = (TV_W - ((t * 30) % (TV_W + 40))), gy = 40 + Math.sin(t * 2) * 6, f = Math.sin(t * 10) * 5;
  c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(gx - 9, gy - f); c.quadraticCurveTo(gx - 4, gy - 4, gx, gy); c.quadraticCurveTo(gx + 4, gy - 4, gx + 9, gy - f); c.stroke();
  rect(c, 79, 118, 3, 40, '#8B5A2B'); c.fillStyle = '#E2432F'; c.beginPath(); c.arc(80, 120, 28, Math.PI, Math.PI * 2); c.fill();
  c.fillStyle = '#FFFFFF'; c.beginPath(); c.moveTo(80, 92); c.lineTo(66, 120); c.lineTo(94, 120); c.fill();
}

function pets(c: C, t: number) {
  rect(c, 0, 0, TV_W, TV_H, '#F6E9FF'); rect(c, 0, 118, TV_W, 82, '#8FD07E');
  rect(c, 20, 20, 120, 26, '#9A6FD6'); c.fillStyle = '#FFFFFF'; c.font = '800 13px Nunito, sans-serif'; c.textAlign = 'left'; c.fillText('Paws & Whiskers', 28, 38);
  // the ball bounces along, the puppy runs after it
  const bx = 70 + ((Math.sin(t * 0.9) + 1) / 2) * 120, by = 126 - Math.abs(Math.sin(t * 4)) * 34;
  circle(c, bx, by, 8, '#E2432F');
  const px = bx - 46 * Math.sign(Math.cos(t * 0.9) || 1), dir = Math.cos(t * 0.9) >= 0 ? 1 : -1, hop = Math.abs(Math.sin(t * 8)) * 4;
  oval(c, px, 128 - hop, 22, 12, '#C98236'); circle(c, px + dir * 20, 116 - hop, 11, '#C98236');
  oval(c, px + dir * 14, 112 - hop, 4, 8, '#8A5420'); circle(c, px + dir * 24, 114 - hop, 1.8, INK);
  for (const lx of [-12, 12]) rect(c, px + lx - 2, 134 - hop, 4, 10, '#A86A2A');
  c.strokeStyle = '#C98236'; c.lineWidth = 4; c.beginPath(); c.moveTo(px - dir * 20, 124 - hop); c.lineTo(px - dir * 28, 114 - hop + Math.sin(t * 16) * 3); c.stroke();
  // the kitten sits and watches, its tail swishing
  oval(c, 268, 128, 14, 12, '#F08A24'); circle(c, 268, 110, 10, '#F08A24');
  c.fillStyle = '#F08A24'; c.beginPath(); c.moveTo(260, 104); c.lineTo(262, 94); c.lineTo(266, 102); c.moveTo(276, 104); c.lineTo(274, 94); c.lineTo(270, 102); c.fill();
  circle(c, 264, 110, 1.6, INK); circle(c, 272, 110, 1.6, INK);
  c.strokeStyle = '#F08A24'; c.beginPath(); c.moveTo(280, 134); c.quadraticCurveTo(296, 130 + Math.sin(t * 3) * 8, 292, 112); c.stroke();
}

function traffic(c: C, t: number) {
  rect(c, 0, 0, TV_W, TV_H, '#BFE7F2');
  for (let i = 0; i < 6; i++) rect(c, i * 56 + 4, 40 - (i % 3) * 10, 46, 70, ['#E2432F', '#9A6FD6', '#FFC93C', '#5BB7FF', '#F2A65A', '#6DBE6A'][i]);
  rect(c, 0, 110, TV_W, 14, '#D9D2C5'); rect(c, 0, 124, TV_W, 76, '#4B4A57');
  for (let x = -((t * 60) % 40); x < TV_W; x += 40) rect(c, x, 160, 22, 4, '#FFF6E4');
  // the lights change: green, amber, red
  const ph = (t / 3) % 3, on = ph < 1.6 ? 2 : ph < 2 ? 1 : 0;
  rect(c, 268, 50, 6, 74, INK); rect(c, 260, 30, 22, 54, INK);
  ['#FF4433', '#FFC93C', '#3EC46D'].forEach((col, i) => circle(c, 271, 40 + i * 16, 6, i === on ? col : '#4A4558'));
  // taxis and cars go by (they wait while it's red)
  const go = on === 2 ? 1 : 0.2;
  for (let i = 0; i < 3; i++) {
    const x = ((t * 50 * go + i * 130) % (TV_W + 80)) - 60, col = i === 1 ? '#E2432F' : '#FFC21A';
    rect(c, x, 134, 56, 16, col); rect(c, x + 12, 124, 30, 12, '#D8F1FA');
    if (i !== 1) rect(c, x + 20, 120, 14, 5, INK);
    circle(c, x + 12, 152, 6, INK); circle(c, x + 44, 152, 6, INK);
  }
}

/** Draws one frame of a channel (t: seconds since it went on). */
export function drawTv(c: C, ch: ChannelId, t: number, info: TvInfo) {
  c.save();
  c.textBaseline = 'alphabetic';
  if (ch === 'news') news(c, t, info);
  else if (ch === 'cook') cook(c, t);
  else if (ch === 'beach') beach(c, t, info);
  else if (ch === 'pets') pets(c, t);
  else traffic(c, t);
  // the channel in the corner
  rect(c, 8, 8, 30, 20, 'rgba(0,0,0,0.55)');
  c.fillStyle = '#FFFFFF'; c.font = '800 14px Nunito, sans-serif'; c.textAlign = 'center'; c.fillText(String(info.num), 23, 23);
  // what's being said, along the bottom (two lines at most)
  rect(c, 0, 160, TV_W, 40, 'rgba(20,16,40,0.8)');
  c.fillStyle = '#FFFFFF'; c.font = '700 12px Nunito, sans-serif'; c.textAlign = 'left';
  const words = info.line.split(' ');
  const rows: string[] = [''];
  for (const w of words) {
    const tryRow = rows[rows.length - 1] ? rows[rows.length - 1] + ' ' + w : w;
    if (c.measureText(tryRow).width > TV_W - 16 && rows[rows.length - 1]) { if (rows.length === 2) { rows[1] += '…'; break; } rows.push(w); }
    else rows[rows.length - 1] = tryRow;
  }
  rows.forEach((r, i) => c.fillText(r, 8, 176 + i * 15));
  c.restore();
}
