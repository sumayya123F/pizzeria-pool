// How well each station went: pure scoring, 0 (a disaster) to 1 (perfect). The stations' drawings use the
// same curves (how golden a tray looks, how high the dough has risen) so what you see is what you're graded on.
import { TEMPS, type Product, type TempId } from './recipes';

export const clamp01 = (x: number) => (Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : 0);
const r2 = (n: number) => Math.round(n * 100) / 100;

/* ---------- mixing ---------- */

/** One measured ingredient: spot on (within 6%) is perfect; 45% out is worthless. */
export function measureScore(amount: number, target: number): number {
  if (target <= 0) return amount <= 0 ? 1 : 0;
  const off = Math.abs(amount - target) / target;
  return off <= 0.06 ? 1 : clamp01(1 - (off - 0.06) / 0.39);
}
/** A word for a measure. */
export function measureWord(amount: number, target: number): string {
  const s = measureScore(amount, target);
  if (s === 1) return 'Spot on!';
  return amount < target ? (s > 0.6 ? 'A little short' : 'Not enough!') : s > 0.6 ? 'A little much' : 'Way too much!';
}

/** The kneading gauge: how much a knead adds. In time with the beat counts double. */
export const kneadStep = (onBeat: boolean) => (onBeat ? 9 : 4.5);
/** The mixer widens the smooth zone. */
export function kneadZone(p: Product, mixer = false): [number, number] {
  const [a, b] = p.knead.zone;
  return mixer ? [a - 6, b + 6] : [a, b];
}
/** Kneaded to `g` (0–100): in the zone is smooth; short is lumpy, past it is tough. */
export function kneadScore(g: number, zone: [number, number]): number {
  const [a, b] = zone;
  if (g >= a && g <= b) return 1;
  if (g < a) return clamp01(1 - (a - g) / a) * 0.85;
  return clamp01(1 - (g - b) / (100 - b + 10)) * 0.85;
}
export const kneadWord = (g: number, zone: [number, number]) => (g < zone[0] ? (g < zone[0] * 0.6 ? 'Very lumpy' : 'A bit lumpy') : g > zone[1] ? (g > zone[1] + 12 ? 'Tough as a boot' : 'A bit tough') : 'Silky smooth');

/** The mixing bowl's score: mostly the measuring, a good part the kneading. */
export const mixScore = (measures: number[], knead: number) => clamp01((measures.length ? measures.reduce((a, b) => a + b, 0) / measures.length : 0) * 0.55 + knead * 0.45);

/* ---------- shaping ---------- */

/** Rolling pin: dough starts 10 thick; each pass takes 1 off. 4 is right; under 3 it tears. */
export const ROLL_START = 10;
export const ROLL_TARGET = 4;
export function rollScore(thick: number): number {
  const d = thick - ROLL_TARGET;
  if (d === 0) return 1;
  if (d < 0) return d === -1 ? 0.7 : 0.3; // too thin: it tears
  return clamp01(1 - d * 0.18);
}
export const rollWord = (thick: number) => (thick === ROLL_TARGET ? 'Just right' : thick < ROLL_TARGET ? 'Too thin, it tears!' : thick <= ROLL_TARGET + 2 ? 'A bit thick' : 'Far too thick');

export interface Pt { x: number; y: number }
/** Cutting shapes from a rolled sheet (0–100 square): wasted overlaps and cuts off the edge cost marks. */
export function cutScore(cuts: Pt[], want: number, r = 11, sheet = { x: 8, y: 8, w: 84, h: 84 }): number {
  if (!cuts.length) return 0;
  let good = 0;
  cuts.slice(0, want).forEach((c, i) => {
    const inside = c.x - r * 0.6 >= sheet.x && c.x + r * 0.6 <= sheet.x + sheet.w && c.y - r * 0.6 >= sheet.y && c.y + r * 0.6 <= sheet.y + sheet.h;
    const clash = cuts.slice(0, i).some((o) => Math.hypot(o.x - c.x, o.y - c.y) < r * 1.6);
    good += inside && !clash ? 1 : inside ? 0.4 : 0.2;
  });
  return clamp01(good / want);
}
/** Plaiting: the strands cross left, right, left… A wrong side is a lump. */
export const plaitNext = (i: number): 'L' | 'R' => (i % 2 === 0 ? 'L' : 'R');
export const plaitScore = (moves: ('L' | 'R')[], want = 6) => clamp01(moves.slice(0, want).filter((m, i) => m === plaitNext(i)).length / want);
/** Rolling up a croissant: a full swipe makes a tight roll. */
export const twistScore = (swipes: number[]) => (swipes.length ? clamp01(swipes.reduce((a, s) => a + clamp01(s / 0.85), 0) / swipes.length) : 0);
/** Filling a cup, a tin or a choux finger to the line: the green zone is 0.62–0.82 full. Over 1 spills or bursts. */
export const FILL_ZONE: [number, number] = [0.62, 0.82];
export function fillScore(f: number, zone: [number, number] = FILL_ZONE): number {
  const [a, b] = zone;
  if (f >= a && f <= b) return 1;
  if (f > 1) return 0.15;
  if (f < a) return clamp01(f / a) * 0.8;
  return clamp01(1 - (f - b) / (1 - b)) * 0.7 + 0.15;
}
export const fillWord = (f: number, zone: [number, number] = FILL_ZONE) => (f > 1 ? 'Splat! Overflowed' : f < zone[0] ? (f < zone[0] * 0.6 ? 'Hardly any' : 'A bit low') : f > zone[1] ? 'A bit full' : 'Perfect!');
/** How fast a hold fills (per second): slow at first, then faster, so a careful release is possible. */
export const fillRate = (held: number) => 0.32 + Math.min(1, held / 1.2) * 0.5;
export const avg = (xs: number[]) => (xs.length ? clamp01(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

/* ---------- oven and proving ---------- */

/** How much doneness a second at `temp` adds: 1 is golden after `bake` seconds at the right temperature. Hotter is faster. */
export const heatRate = (p: Product, temp: TempId) => TEMPS[temp].speed / (p.bake * TEMPS[p.temp].speed);
/** How done a tray is after `t` seconds at one temperature. */
export const doneness = (p: Product, t: number, temp: TempId) => Math.max(0, t * heatRate(p, temp));
/** Baking at the wrong temperature makes it uneven: this much off the score per second spent there (as a share). */
export const tempPenalty = (temp: TempId, p: Product) => (temp === p.temp ? 0 : temp === 'hot' || p.temp === 'hot' ? 0.25 : 0.15);
export const GOLDEN: [number, number] = [0.9, 1.2];
export const BURNT = 1.6;
export type Bake = 'raw' | 'pale' | 'golden' | 'dark' | 'burnt';
export function bakeState(d: number): Bake {
  if (d < 0.7) return 'raw';
  if (d < GOLDEN[0]) return 'pale';
  if (d <= GOLDEN[1]) return 'golden';
  return d < BURNT ? 'dark' : 'burnt';
}
/** The oven's score: golden is perfect; `penalty` is how uneven the wrong temperature made it (0–0.25). */
export function bakeScore(d: number, penalty = 0): number {
  const st = bakeState(d);
  const base = st === 'golden' ? 1 : st === 'pale' ? 0.5 + ((d - 0.7) / (GOLDEN[0] - 0.7)) * 0.35 : st === 'dark' ? 0.75 - ((d - GOLDEN[1]) / (BURNT - GOLDEN[1])) * 0.45 : st === 'raw' ? 0.1 : 0;
  return clamp01(base - (st === 'burnt' ? 0 : penalty));
}
/** A word for a bake. `hot`: the oven ran hotter than the recipe wants (negative: cooler). */
export function bakeWord(d: number, penalty = 0, hot = 0): string {
  const st = bakeState(d);
  if (st === 'golden' && penalty > 0.05) return `Golden, but ${hot > 0 ? 'the oven was too hot: crisp outside, soft inside' : 'the oven was too cool: a bit dry'}`;
  return { raw: 'Still raw inside!', pale: 'A bit pale', golden: 'Golden brown!', dark: 'A bit dark', burnt: 'Burnt to a crisp!' }[st];
}

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** Blend two #rrggbb colours: t = 0 is a, 1 is b. */
export function mixHex(a: string, b: string, t: number): string {
  const [x, y] = [hex(a), hex(b)];
  const k = clamp01(t);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('');
}
/** The colour of a tray at doneness d: dough, golden, dark brown, then charcoal. */
export function crustColor(p: Product, d: number): string {
  if (d <= 1) return mixHex(p.dough, p.baked, d);
  if (d <= BURNT) return mixHex(p.baked, '#6B3A1A', (d - 1) / (BURNT - 1));
  return mixHex('#6B3A1A', '#2A1A12', Math.min(1, (d - BURNT) / 0.3));
}
/** How much it has puffed up in the oven, 0–1. */
export const ovenRise = (d: number) => clamp01(d / 0.8);

/** Proving: 1 is doubled in size. Take it out between 0.9 and 1.35; past 1.8 it collapses. */
export const PROVED: [number, number] = [0.9, 1.35];
export const COLLAPSE = 1.8;
export const proofLevel = (p: Product, t: number) => Math.max(0, t / (p.proof ?? 8));
export function proofScore(r: number): number {
  if (r >= PROVED[0] && r <= PROVED[1]) return 1;
  if (r < PROVED[0]) return clamp01(0.25 + (r / PROVED[0]) * 0.6);
  if (r >= COLLAPSE) return 0.25;
  return clamp01(0.85 - ((r - PROVED[1]) / (COLLAPSE - PROVED[1])) * 0.5);
}
export const proofWord = (r: number) => (r < PROVED[0] ? (r < 0.6 ? 'Hardly risen' : 'Nearly there') : r <= PROVED[1] ? 'Doubled!' : r < COLLAPSE ? 'Over-proved' : 'Collapsed!');

/* ---------- decorating ---------- */

/** Spreading frosting on the turntable: 12 slices of the cake, each needs two passes to be smooth. */
export const FROST_BINS = 12;
export const frostScore = (passes: number[]) => clamp01(passes.reduce((a, n) => a + Math.min(2, n) / 2, 0) / FROST_BINS);
/** Piping the border: 16 spots round the rim. Piping off the rim makes blobs. */
export const BORDER_BINS = 16;
export const borderScore = (bins: boolean[], blobs: number) => clamp01(bins.filter(Boolean).length / BORDER_BINS - blobs * 0.05);
/** Writing a name: letters in the right order; every wrong letter is a smudge. */
export function nameScore(target: string, written: string, smudges: number): number {
  const t = target.toUpperCase();
  if (!t) return 1;
  let ok = 0;
  for (let i = 0; i < t.length; i++) if (written.toUpperCase()[i] === t[i]) ok++;
  return clamp01(ok / t.length - smudges * 0.08);
}
/** Glaze: hold the dip between 0.6 and 1.1 seconds. */
export const DIP_ZONE: [number, number] = [0.6, 1.1];
export function dipScore(secs: number): number {
  const [a, b] = DIP_ZONE;
  if (secs >= a && secs <= b) return 1;
  if (secs < a) return clamp01(secs / a) * 0.8;
  return clamp01(1 - (secs - b) / 1.2) * 0.75 + 0.1;
}
export const dipWord = (secs: number) => (secs < DIP_ZONE[0] ? (secs < 0.3 ? 'Barely dipped' : 'A bit patchy') : secs <= DIP_ZONE[1] ? 'Shiny and smooth!' : 'Drippy and soggy');

/** A batch's quality: the average of its stations. */
export const batchQuality = (scores: number[]) => r2(avg(scores));
export const qualityStars = (q: number): 0 | 1 | 2 | 3 => (q >= 0.85 ? 3 : q >= 0.6 ? 2 : q >= 0.3 ? 1 : 0);
export const qualityWord = (q: number) => (q >= 0.85 ? 'Perfect' : q >= 0.6 ? 'Good' : q >= 0.3 ? 'Wonky' : 'A mess');

