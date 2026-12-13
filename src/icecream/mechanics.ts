// Sundae Shore: how the machines behave. Gauges that fill while you hold, sweet spots, the churn curve,
// the soft-serve swirl, the spinning sauce and rolling in sprinkles. Pure maths, so it can be tested.

export type Band = readonly [number, number];

export const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/** 1 inside the band, falling to 0 over `soft` outside it. */
export function bandScore(v: number, band: Band, soft = 0.25): number {
  if (v >= band[0] && v <= band[1]) return 1;
  const off = v < band[0] ? band[0] - v : v - band[1];
  return clamp01(1 - off / soft);
}

/** Where a value sits against a band. */
export const sideOf = (v: number, band: Band): -1 | 0 | 1 => (v < band[0] ? -1 : v > band[1] ? 1 : 0);

/* ---------- the churn ---------- */

/** Thickness after `t` seconds of churning (0 = liquid, 1 = frozen solid). `speed` > 1 is a faster machine. */
export function churnGauge(t: number, speed = 1): number {
  return clamp01(1 - Math.exp((-Math.max(0, t) * speed) / 2.6));
}
/** The sweet spot: creamy. Below is runny, above is icy. A pro paddle makes it wider. */
export function churnBand(pro = false): Band {
  return pro ? [0.64, 0.88] : [0.7, 0.84];
}
export type ChurnTexture = 'runny' | 'creamy' | 'icy';
export function churnTexture(g: number, band: Band): ChurnTexture {
  const s = sideOf(g, band);
  return s < 0 ? 'runny' : s > 0 ? 'icy' : 'creamy';
}
/**
 * The tub's quality (0–1) from the three base pours (each 0–1), whether the right flavour went in
 * (fraction right, with a penalty for wrong things) and where the churn stopped.
 */
export function churnQuality(pours: number[], addsRight: number, stop: number, band: Band): number {
  const pour = pours.length ? pours.reduce((a, b) => a + b, 0) / pours.length : 0;
  const stopS = bandScore(stop, band, 0.22);
  return clamp01(pour * 0.3 + addsRight * 0.25 + stopS * 0.45);
}
/** How many servings a tub holds: a creamy one fills right up. */
export function churnServings(quality: number, bigTubs = false): number {
  return Math.max(3, Math.round(4 + quality * 5)) + (bigTubs ? 4 : 0);
}
/** Did the flavourings in the churn match the recipe? 1 = exactly, less for missing or wrong ones. */
export function addsScore(want: readonly string[], got: readonly string[]): number {
  if (!want.length) return got.length ? 0.5 : 1;
  const right = want.filter((w) => got.includes(w)).length;
  const wrong = got.filter((g) => !want.includes(g)).length;
  return clamp01(right / want.length - wrong * 0.25);
}

/* ---------- pouring to a line ---------- */

/** Level after holding the pour for `t` seconds, starting from `from`. */
export const pourLevel = (from: number, t: number, rate = 0.42) => Math.min(1.1, from + Math.max(0, t) * rate);
/** How close a pour came to its line. */
export const pourScore = (level: number, line: number) => bandScore(level, [line - 0.05, line + 0.05], 0.2);

/* ---------- scooping ---------- */

/** Scoop size while held: grows from nothing. 1 is a perfect ball. */
export const scoopSize = (t: number) => Math.min(1.7, Math.max(0, t) / 1.1);
export const SCOOP_BAND: Band = [0.78, 1.22];
export const scoopWord = (size: number) => (size < SCOOP_BAND[0] ? 'tiny' : size > SCOOP_BAND[1] ? 'huge' : 'just right');

/* ---------- blender ---------- */

/** Blend amount after `t` seconds: lumpy → smooth → thin. */
export const blendLevel = (t: number) => Math.min(1.2, Math.max(0, t) / 4.2);
export const BLEND_BAND: Band = [0.55, 0.78];
export const blendWord = (v: number) => (v < BLEND_BAND[0] ? 'lumpy' : v > BLEND_BAND[1] ? 'thin' : 'smooth');

/* ---------- lolly freezer ---------- */

export const freezeLevel = (t: number) => Math.min(1, Math.max(0, t) / 4.5);
/** When the stick goes in: half frozen holds it straight. */
export const STICK_BAND: Band = [0.35, 0.65];
export const stickWord = (v: number) => (v < STICK_BAND[0] ? 'too soon: it flopped over' : v > STICK_BAND[1] ? 'too late: it only went in a bit' : 'straight and snug');

/* ---------- whipped cream ---------- */

export const creamLevel = (t: number) => Math.min(1.3, Math.max(0, t) / 1.6);
export const CREAM_BAND: Band = [0.6, 0.95];

/* ---------- dip ---------- */

/** How deep the cone has gone in while held (0 = not touching, 1 = right down to the hand). */
export const dipStep = (d: number, dt: number) => Math.min(1, d + dt * 0.55);
export const DIP_BAND: Band = [0.5, 0.75];
export const dipWord = (d: number) => (d < 0.2 ? 'barely touched' : d < DIP_BAND[0] ? 'patchy' : d <= DIP_BAND[1] ? 'perfect' : 'dunked the cone');
/** Rolling in crunchy bits: every pixel the cone travels over the tray adds cover. */
export const rollStep = (cover: number, dx: number, width: number) => Math.min(1, cover + Math.abs(dx) / Math.max(1, width) * 0.45);

/* ---------- soft serve ---------- */

/** How fast the mix comes out while the lever is held, in turns' worth of mix per second. */
export const SWIRL_RATE = 0.85;
export interface SwirlState {
  /** mix out so far, in layers (one turn's worth each) */
  flow: number;
  /** how much off-beat the turning was, summed (0 = perfect) */
  err: number;
  /** per layer: how far it bulges to one side (-1..1) */
  wob: number[];
  /** turning minus flow so far (negative: turning too slowly), kept within ±1 */
  bal: number;
  /** last turning direction (1 or -1, 0 at the start) */
  dir: number;
}
export const swirlStart = (): SwirlState => ({ flow: 0, err: 0, wob: [], bal: 0, dir: 0 });
/** How far the turning can drift from the flow (in turns) before the swirl gets messy. */
const SWIRL_SLACK = 0.2;
/**
 * One moment at the swirl tap: `dt` seconds with the lever down (0 if up) and `dTurn` turns of the cone
 * (positive or negative). Keeping the turning in step with the flow lays a neat ring each turn.
 */
export function swirlStep(s: SwirlState, dt: number, dTurn: number): SwirlState {
  if (dt <= 0) return s;
  const dFlow = dt * SWIRL_RATE;
  const dir = dTurn === 0 ? s.dir : Math.sign(dTurn);
  // turning back the other way smudges the layer
  const flip = s.dir !== 0 && dir !== s.dir ? 0.12 : 0;
  const bal = Math.max(-1, Math.min(1, s.bal + Math.abs(dTurn) - dFlow));
  const off = Math.max(0, Math.abs(bal) - SWIRL_SLACK);
  const layer = Math.floor(s.flow);
  const wob = s.wob.slice();
  // too slow piles it up to one side; too fast stretches it to the other
  wob[layer] = Math.max(-1, Math.min(1, (wob[layer] ?? 0) + (off > 0 ? (bal < 0 ? 1 : -1) * dFlow * 0.6 : 0)));
  return { flow: s.flow + dFlow, err: s.err + off * dFlow * 2 + flip, wob, bal, dir };
}
/** 0–1: how neat the swirl is. */
export const swirlNeat = (s: SwirlState) => (s.flow <= 0 ? 0 : clamp01(1 - s.err / s.flow / 0.8));
/** 0–1: how close the height is to the layers wanted. */
export const swirlHeight = (s: SwirlState, want: number) => bandScore(s.flow, [want - 0.4, want + 0.4], 1.2);

/* ---------- spinning sauce ---------- */

export type Pattern = 'spiral' | 'zigzag' | 'rings';
export type Amount = 'light' | 'lots';
/** A drop of sauce: where the nozzle was (0 = centre, 1 = rim) at time t (seconds of pouring). */
export interface Drip { r: number; t: number }

/** Sauce out: light is a little drizzle, lots is a good soak. */
export const AMOUNT_BANDS: Record<Amount, Band> = { light: [0.9, 2.2], lots: [2.8, 5] };
export const amountOf = (secs: number): Amount => (secs < (AMOUNT_BANDS.light[1] + AMOUNT_BANDS.lots[0]) / 2 ? 'light' : 'lots');

/** What shape did the drizzle make on the spinning dish? */
export function drizzleShape(drips: readonly Drip[]): Pattern | 'blob' {
  if (drips.length < 4) return 'blob';
  const rs = drips.map((d) => d.r);
  const lo = Math.min(...rs);
  const hi = Math.max(...rs);
  const range = hi - lo;
  if (range < 0.18) return 'rings';
  // count the back-and-forths, ignoring tiny jitters
  let turns = 0;
  let dir = 0;
  let pivot = rs[0];
  for (const r of rs) {
    if (dir >= 0 && r < pivot - 0.08) { if (dir > 0) turns++; dir = -1; pivot = r; }
    else if (dir <= 0 && r > pivot + 0.08) { if (dir < 0) turns++; dir = 1; pivot = r; }
    else if ((dir > 0 && r > pivot) || (dir < 0 && r < pivot)) pivot = r;
  }
  if (turns >= 3) return 'zigzag';
  if (turns <= 1 && range >= 0.3) return 'spiral';
  return turns >= 2 ? 'zigzag' : 'blob';
}
/** Score a drizzle against what was asked: shape counts more than amount. */
export function drizzleScore(drips: readonly Drip[], want: Pattern, amount: Amount): { shape: Pattern | 'blob'; amount: Amount; secs: number; score: number } {
  const secs = drips.length ? drips[drips.length - 1].t : 0;
  const shape = drizzleShape(drips);
  const shapeS = shape === want ? 1 : shape === 'blob' ? 0 : 0.25;
  const amtS = bandScore(secs, AMOUNT_BANDS[amount], 1.2);
  return { shape, amount: amountOf(secs), secs, score: clamp01(shapeS * 0.65 + amtS * 0.35) };
}
