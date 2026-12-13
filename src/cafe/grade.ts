// Latte Lagoon: how well each step went (the grind, the tamp, the shot, the milk, the latte art…) and what the
// customer thinks of the whole order: stars, pay and tip. Pure logic only.
import { ARTS, DRINKS, FILLINGS, FOODS, FRUITS, MILKS, SIZES, SYRUPS, TEAS, TOPPINGS, priceOf, type ArtId, type CafeOrder, type DrinkId, type Filling, type FoodId, type Fruit, type Milk, type Size, type SyrupId, type TeaId, type Topping } from './menu';

const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const r2 = (n: number) => Math.round(n * 100) / 100;

/* ---------- each step ---------- */

export const DOSE = 18;
export const DOSE_MAX = 26;
/** Grams of coffee in the basket: 18 g is right; the burr grinder is more forgiving. */
export function doseScore(g: number | null, wide = false): number {
  if (g == null) return 0;
  const d = Math.abs(g - DOSE), ok = wide ? 1.5 : 1;
  return d <= ok ? 1 : clamp(1 - (d - ok) / 4);
}
/** The tamp: how level it was (tilt -1..1). */
export function tampScore(tilt: number | null, wide = false): number {
  if (tilt == null) return 0;
  const t = Math.abs(tilt), ok = wide ? 0.25 : 0.15;
  return t <= ok ? 1 : clamp(1 - (t - ok) / 0.6);
}
/** A shot is best pulled for 25–30 seconds: shorter is watery, longer is bitter. */
export const SHOT_ZONE: [number, number] = [25, 30];
export const SHOT_MAX = 40;
export function shotScore(sec: number): number {
  const [lo, hi] = SHOT_ZONE;
  if (sec >= lo && sec <= hi) return 1;
  return sec < lo ? clamp((sec - 12) / (lo - 12)) : clamp((SHOT_MAX - sec) / (SHOT_MAX - hi));
}
/** Milk temperature: in the drink's range is perfect; over 75 °C it's scalded. */
export function tempScore(t: number, [lo, hi]: [number, number]): number {
  if (t > 75) return 0;
  if (t >= lo && t <= hi) return 1;
  return t < lo ? clamp(1 - (lo - t) / 20) : clamp(1 - (t - hi) / 10);
}
export function foamScore(f: number, [lo, hi]: [number, number]): number {
  if (f >= lo && f <= hi) return 1;
  return clamp(1 - (f < lo ? lo - f : f - hi) / 0.3);
}
export const STEEP_MAX = 8;
export function steepScore(min: number, tea: TeaId): number {
  const [lo, hi] = TEAS[tea].steep;
  if (min >= lo && min <= hi) return 1;
  return min < lo ? clamp(min / lo) : clamp(1 - (min - hi) / 3);
}
export const blendScore = (b: number) => clamp(b / 80);
/** A toastie: golden at 60–82; past 95 it's burnt. */
export function grillScore(g: number): number {
  if (g >= 60 && g <= 82) return 1;
  if (g > 95) return 0;
  return g < 60 ? clamp(g / 60) : clamp(1 - (g - 82) / 13);
}

/* ---------- latte art ---------- */

export type Pt = [number, number];
const heart = (): Pt[] => Array.from({ length: 49 }, (_, i) => {
  const t = (i / 48) * Math.PI * 2;
  return [0.04 * 16 * Math.sin(t) ** 3, -0.04 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) - 0.12] as Pt;
});
const circle = (cx: number, cy: number, r: number): Pt[] => Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt; });
/** The shapes you pour, as strokes in the cup (radius 1, y down). */
export function template(a: ArtId): Pt[][] {
  if (a === 'heart') return [heart()];
  if (a === 'leaf') {
    const zig: Pt[] = [];
    for (let i = 0; i <= 5; i++) { const y = 0.62 - i * 0.26, w = 0.64 - i * 0.08; zig.push([i % 2 ? w : -w, y]); }
    return [zig, [[0, -0.72], [0, 0.78]]];
  }
  return [circle(0, 0.36, 0.3), circle(0, -0.07, 0.22), circle(0, -0.38, 0.14), [[0, -0.6], [0, 0.75]]];
}
/** Points every `step` along a stroke. */
export function resample(stroke: Pt[], step = 0.04): Pt[] {
  if (stroke.length < 2) return stroke.slice();
  const out: Pt[] = [stroke[0]];
  let carry = 0;
  for (let i = 1; i < stroke.length; i++) {
    const [ax, ay] = stroke[i - 1], [bx, by] = stroke[i];
    const len = Math.hypot(bx - ax, by - ay);
    let d = step - carry;
    while (d <= len) { const k = d / len; out.push([ax + (bx - ax) * k, ay + (by - ay) * k]); d += step; }
    carry = len - (d - step);
  }
  return out;
}
const bbox = (pts: Pt[]) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
};
/**
 * How much a drawing looks like the pattern, 0..1, scored loosely: it's moved and resized to fit the pattern first,
 * then we check how much of the pattern it covers and how much of it is on the pattern.
 */
export function artScore(strokes: Pt[][], a: ArtId): number {
  const drawn = strokes.flatMap((s) => resample(s));
  if (drawn.length < 8) return 0;
  const T = template(a).flatMap((s) => resample(s));
  const tb = bbox(T), db = bbox(drawn);
  const size = Math.max(db.w, db.h);
  if (size < 0.25) return 0;
  const k = clamp(Math.max(tb.w, tb.h) / size, 0.6, 1.8);
  const fit = drawn.map(([x, y]) => [(x - db.cx) * k + tb.cx, (y - db.cy) * k + tb.cy] as Pt);
  const tol = 0.11;
  const near = (p: Pt, set: Pt[]) => set.some(([x, y]) => Math.hypot(x - p[0], y - p[1]) <= tol);
  const cover = T.filter((p) => near(p, fit)).length / T.length;
  const prec = fit.filter((p) => near(p, T)).length / fit.length;
  // scribbling everywhere covers the pattern but uses far too much milk
  const ratio = (drawn.length * k) / T.length;
  const ink = ratio > 1.5 ? 1.5 / ratio : ratio < 0.5 ? ratio / 0.5 : 1;
  // and it should be about the right shape: wide like a heart, or tall and thin like a tulip
  const ta = tb.w / tb.h, da = db.w / Math.max(0.01, db.h);
  const shape = clamp((Math.min(ta, da) / Math.max(ta, da) - 0.45) / 0.35);
  return clamp(((Math.min(cover, prec) * 0.6 + Math.max(cover, prec) * 0.4 - 0.45) / 0.42) * ink * shape);
}
export const artWord = (s: number) => (s >= 0.85 ? 'Beautiful' : s >= 0.65 ? 'Lovely' : s >= 0.4 ? 'Wobbly but sweet' : 'A bit of a splodge');

/* ---------- what you made ---------- */

export interface Made {
  cup: { size: Size; toGo: boolean } | null;
  dose: number | null; tamp: number | null;
  shots: number[];
  milk: { kind: Milk; temp: number; foam: number; ice?: boolean } | null;
  art: Pt[][];
  tea: { kind: TeaId; steep: number } | null;
  blend: { fruits: Fruit[]; ice: boolean; smooth: number } | null;
  syrups: SyrupId[]; toppings: Topping[]; choc: boolean;
  lid: boolean; name: string | null;
  food: { item: FoodId; filling?: Filling; grill?: number } | null;
}
export const freshMade = (): Made => ({ cup: null, dose: null, tamp: null, shots: [], milk: null, art: [], tea: null, blend: null, syrups: [], toppings: [], choc: false, lid: false, name: null, food: null });

export interface Mark { part: number; ok: boolean; note: string }
export interface Grade { marks: Mark[]; score: number; stars: 0 | 1 | 2 | 3; pay: number; tip: number; price: number; art: number | null; perfectShots: number }
export interface GradeOpts {
  /** 0..1 of the counter time left */
  timeLeft?: number; tipMult?: number; special?: DrinkId | null;
  /** a regular's usual, made without peeking in the notebook */
  remembered?: boolean; grinder?: boolean;
  /** chores left undone: a messy café */
  messy?: boolean;
}
const same = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((x) => b.includes(x));

/** How close the finished order is to what they asked for, and what they pay. */
export function gradeOrder(o: CafeOrder, m: Made, g: GradeOpts = {}): Grade {
  const d = o.drink, D = DRINKS[d.kind];
  const marks: Mark[] = [];
  const add = (part: number, note: string, ok = part >= 0.99) => marks.push({ part: clamp(part), ok, note });
  // the cup
  if (!m.cup) add(0, 'No cup?!');
  else {
    const sizeOk = d.kind === 'espresso' ? m.cup.size === 'S' : m.cup.size === d.size;
    add((sizeOk ? 0.6 : 0.15) + (m.cup.toGo === o.toGo ? 0.4 : 0), !sizeOk ? `Wrong size: I asked for ${SIZES[d.size].name}` : m.cup.toGo !== o.toGo ? (o.toGo ? 'I wanted it to go!' : 'I’m drinking it here: a mug, please') : 'Right cup');
  }
  let perfectShots = 0, art: number | null = null;
  if (D.steps.includes('grind')) {
    const s = (doseScore(m.dose, g.grinder) + tampScore(m.tamp, g.grinder)) / 2;
    add(s, m.dose == null ? 'No coffee in it!' : s >= 0.99 ? 'Ground and tamped just right' : doseScore(m.dose, g.grinder) < 0.9 ? `The grind was off (${Math.round(m.dose)} g, not 18 g)` : 'A wonky tamp');
    const want = Math.max(1, d.shots);
    const got = m.shots.slice(0, want);
    perfectShots = got.filter((x) => shotScore(x) >= 1).length;
    const avg = got.reduce((a, x) => a + shotScore(x), 0) / want;
    const worst = got.length ? got.reduce((a, x) => (Math.abs(x - 27.5) > Math.abs(a - 27.5) ? x : a), got[0]) : 0;
    add(m.shots.length > want ? avg * 0.6 : avg, m.shots.length < want ? (m.shots.length ? 'Missing a shot!' : 'Where’s the espresso?') : m.shots.length > want ? 'Way too strong: an extra shot!' : avg >= 0.99 ? 'A rich, golden shot' : worst < SHOT_ZONE[0] ? 'A bit watery (shot too short)' : 'A bit bitter (shot too long)');
  }
  if (D.milk === 'steam') {
    if (!m.milk || m.milk.kind === 'none') add(0, 'No milk!');
    else {
      add(m.milk.kind === d.milk ? 1 : 0, m.milk.kind === d.milk ? `Lovely ${MILKS[d.milk].name}` : `I asked for ${MILKS[d.milk].name}!`);
      const ts = tempScore(m.milk.temp, D.temp!);
      add(ts, m.milk.temp > 75 ? 'Ouch! The milk is scalded' : ts >= 0.99 ? 'Just the right warmth' : m.milk.temp < D.temp![0] ? 'A bit lukewarm' : 'Too hot!');
      if (D.foam) { const fs = foamScore(m.milk.foam, D.foam); add(fs, fs >= 0.99 ? (d.kind === 'cappuccino' ? 'Big fluffy foam' : 'Silky smooth milk') : m.milk.foam < D.foam[0] ? 'Not enough foam' : 'Too foamy for a ' + D.name.toLowerCase()); }
    }
  } else if (D.milk === 'cold' || D.milk === 'splash') {
    const k = m.milk?.kind ?? 'none';
    add(k === d.milk ? 1 : 0, k === d.milk ? (d.milk === 'none' ? 'No milk, just right' : `Right milk: ${MILKS[d.milk].name}`) : d.milk === 'none' ? 'I wanted it without milk' : `I asked for ${MILKS[d.milk].name}`);
    if (D.milk === 'cold') add(m.milk?.ice ? 1 : 0, m.milk?.ice ? 'Nice and icy' : 'Iced coffee needs ice!');
  }
  if (d.art) {
    art = m.art.length ? artScore(m.art, d.art) : 0;
    add(m.art.length ? Math.max(0.2, art) : 0, m.art.length ? `${artWord(art)} ${ARTS[d.art].name.replace(/^a /, '')}` : `I asked for ${ARTS[d.art].name}!`, art >= 0.65);
  }
  if (d.kind === 'hotchoc') add(m.choc ? 1 : 0, m.choc ? 'So chocolatey' : 'That’s just hot milk!');
  else if (m.choc) add(0.4, 'Chocolate? I didn’t ask for that');
  if (d.kind === 'tea') {
    if (!m.tea) add(0, 'Where’s the tea?');
    else {
      add(m.tea.kind === d.tea ? 1 : 0.2, m.tea.kind === d.tea ? `Right tea` : `That’s ${TEAS[m.tea.kind].name}, not ${TEAS[d.tea!].name}`);
      const s = steepScore(m.tea.steep, m.tea.kind);
      add(s, s >= 0.99 ? 'Brewed perfectly' : m.tea.steep < TEAS[m.tea.kind].steep[0] ? 'A bit weak' : 'Stewed and bitter');
    }
  }
  if (d.kind === 'smoothie') {
    const want = d.fruits ?? [], got = m.blend?.fruits ?? [];
    const hit = want.filter((f) => got.includes(f)).length, wrong = got.filter((f) => !want.includes(f)).length;
    add(want.length ? Math.max(0, hit / want.length - wrong * 0.3) : 1, hit === want.length && !wrong ? 'Fruity!' : `I wanted ${want.map((f) => FRUITS[f].name).join(' and ')}`);
    const bs = m.blend ? blendScore(m.blend.smooth) * (m.blend.ice ? 1 : 0.7) : 0;
    add(bs, !m.blend ? 'Not blended!' : !m.blend.ice ? 'Needs ice' : bs >= 0.99 ? 'Smooth and frosty' : 'Still lumpy');
  }
  if (d.syrup || m.syrups.length) {
    const ok = d.syrup ? m.syrups.length === 1 && m.syrups[0] === d.syrup : !m.syrups.length;
    add(ok ? 1 : d.syrup && m.syrups.includes(d.syrup) ? 0.6 : 0, ok ? `Sweet ${SYRUPS[d.syrup!].name}` : d.syrup ? `I wanted ${SYRUPS[d.syrup].name} syrup` : 'Syrup? I didn’t ask for that');
  }
  if (d.toppings.length || m.toppings.length) {
    const hit = d.toppings.filter((t) => m.toppings.includes(t)).length, extra = m.toppings.filter((t) => !d.toppings.includes(t)).length;
    const part = d.toppings.length ? hit / d.toppings.length - extra * 0.25 : 1 - extra * 0.4;
    add(part, same(d.toppings, m.toppings) ? 'Tasty toppings' : hit < d.toppings.length ? `Missing ${d.toppings.filter((t) => !m.toppings.includes(t)).map((t) => TOPPINGS[t].name).join(' and ')}` : 'Toppings I didn’t ask for');
  }
  if (o.toGo) {
    add(m.lid ? 1 : 0, m.lid ? 'Lid on tight' : 'No lid? It’ll spill!');
    if (o.nameOnCup) add(m.name === o.name ? 1 : m.name ? 0.3 : 0, m.name === o.name ? 'My name on the cup!' : m.name ? `I’m not ${m.name}!` : 'You forgot my name on the cup');
  } else if (m.lid) add(0.6, 'A lid? I’m drinking it here');
  if (o.food) {
    const f = m.food;
    if (!f || f.item !== o.food.item) add(0, `Where’s my ${FOODS[o.food.item].name}?`);
    else if (f.item === 'toastie') {
      add(f.filling === o.food.filling ? 1 : 0.3, f.filling === o.food.filling ? 'Right filling' : `I wanted ${FILLINGS[o.food.filling ?? 'cheese']}`);
      const gs = grillScore(f.grill ?? 0);
      add(gs, (f.grill ?? 0) > 95 ? 'Burnt toastie!' : gs >= 0.99 ? 'Golden and melty' : (f.grill ?? 0) < 60 ? 'Not toasted enough' : 'A bit dark');
    } else add(1, `Yum, a ${FOODS[f.item].name}`);
  } else if (m.food) add(0.7, 'I didn’t order food…');

  const score = marks.reduce((a, x) => a + x.part, 0) / Math.max(1, marks.length);
  const strict = !!o.critic;
  const stars = (score >= (strict ? 0.97 : 0.95) ? 3 : score >= (strict ? 0.85 : 0.75) ? 2 : score >= 0.45 ? 1 : 0) as Grade['stars'];
  const price = priceOf(o, g.special ?? null);
  const pay = r2(price * [0, 0.5, 0.8, 1][stars]);
  const t = clamp(g.timeLeft ?? 1);
  let tip = stars >= 2 ? price * (stars === 3 ? 0.3 : 0.1) * (0.4 + 0.6 * t) * (g.tipMult ?? 1) * (g.messy ? 0.7 : 1) : 0;
  if (g.remembered && stars >= 2) tip += 1.5;
  return { marks, score, stars, pay, tip: r2(tip), price, art, perfectShots };
}

/** What a mistake costs: ingredients for a drink nobody wanted (0 or 1 star). */
export const wasteOf = (o: CafeOrder, stars: number) => (stars <= 1 ? r2(DRINKS[o.drink.kind].price * 0.35) : 0);

/** A short review from a customer. */
export function reviewText(o: CafeOrder, gr: Grade): string {
  const best = gr.marks.find((m) => m.ok)?.note ?? 'Nice spot';
  const worst = gr.marks.find((m) => !m.ok)?.note;
  if (o.critic) return gr.stars === 3 ? `“A triumph. ${best}. Latte Lagoon is the jewel of the coast.”` : gr.stars === 2 ? `“Charming, though: ${worst?.toLowerCase() ?? 'small slips'}.”` : `“Disappointing. ${worst ?? 'Not up to scratch'}.”`;
  if (gr.stars === 3) return `${best}! Best café by the sea.`;
  if (gr.stars === 2) return `${best}. ${worst ? worst + ', but' : ''} I’ll be back.`;
  return `${worst ?? 'Hmm'}. Not my favourite visit.`;
}
