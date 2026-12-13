// Sundae Shore: what you actually made, how close it is to the order, and what the customer pays.
// Every station reports a `Made`; `gradeItem` compares it with the order item. Pure logic.
import { CRUNCH_BY, JUICE_BY, SAUCE_BY, SHAKE_TOP_BY, SHELL_BY, SOFT_BY, SYRUP_BY, VESSEL_NAME, type Flavour, type Vessel } from './data';
import {
  BLEND_BAND, CREAM_BAND, DIP_BAND, SCOOP_BAND, STICK_BAND, bandScore, blendWord, clamp01, dipWord, drizzleScore, stickWord, type ChurnTexture, type Drip,
} from './mechanics';
import { flavourName, type ItemOf, type ItemKind, type OrderItem, type SundaeLayer } from './orders';

export interface MadeScoop { kind: 'scoop'; vessel: Vessel | null; scoops: { f: string; size: number; tex?: ChurnTexture }[] }
export interface MadeSwirl { kind: 'swirl'; mix: string; vessel: 'cone' | 'cup'; flow: number; neat: number }
export interface MadeSauce { kind: 'sauce'; flavour: string; sauce: string | null; drips: Drip[] }
export interface MadeDip { kind: 'dip'; mix: string; shell: string | null; depth: number; coat: string | null; cover: number }
export interface MadeSundae { kind: 'sundae'; style: 'sundae' | 'split'; banana: boolean; layers: SundaeLayer[]; cream: number; cherry: boolean }
export interface MadeShake { kind: 'shake'; flavour: string | null; scoops: number; milk: number; syrup: string | null; blend: number; tops: string[] }
export interface MadeLolly { kind: 'lolly'; /** juice and the level it was poured up to (0–1 of the mould) */ stripes: { j: string; to: number }[]; stick: number }
export type Made = MadeScoop | MadeSwirl | MadeSauce | MadeDip | MadeSundae | MadeShake | MadeLolly;
export type MadeOf<K extends ItemKind> = Extract<Made, { kind: K }>;

export interface Check { label: string; ok: boolean }
export interface ItemGrade { score: number; checks: Check[]; /** what went wrong, said kindly (empty if perfect) */ note: string }

const lc = (s: string) => s.toLowerCase();
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
function result(parts: { label: string; s: number; w?: number; miss?: string }[]): ItemGrade {
  const total = parts.reduce((a, p) => a + (p.w ?? 1), 0);
  const score = clamp01(parts.reduce((a, p) => a + p.s * (p.w ?? 1), 0) / Math.max(1e-6, total));
  const checks = parts.map((p) => ({ label: p.label, ok: p.s >= 0.8 }));
  const worst = parts.filter((p) => p.s < 0.8 && p.miss).sort((a, b) => a.s - b.s)[0];
  return { score: Math.round(score * 100) / 100, checks, note: worst?.miss ?? '' };
}
/** Same things in the same order? 1 for exact; partial credit by position. */
export function orderMatch<T>(want: readonly T[], got: readonly T[], eq: (a: T, b: T) => boolean = (a, b) => a === b): number {
  if (!want.length) return got.length ? 0 : 1;
  let hit = 0;
  for (let i = 0; i < want.length; i++) if (got[i] !== undefined && eq(want[i], got[i])) hit++;
  return clamp01((hit - Math.max(0, got.length - want.length) * 0.5) / want.length);
}

/** How well something you made matches the order item. */
export function gradeItem(it: OrderItem, m: Made, inv: readonly Flavour[] = []): ItemGrade {
  if (it.kind !== m.kind) return { score: 0, checks: [{ label: 'Right thing', ok: false }], note: 'That’s not what I ordered!' };
  switch (it.kind) {
    case 'scoop': return gradeScoop(it, m as MadeScoop, inv);
    case 'swirl': {
      const x = m as MadeSwirl;
      const h = bandScore(x.flow, [it.height - 0.4, it.height + 0.4], 1.2);
      return result([
        { label: `${SOFT_BY[it.mix]?.name ?? it.mix} mix`, s: x.mix === it.mix ? 1 : 0, w: 1.2, miss: `I wanted ${lc(SOFT_BY[it.mix]?.name ?? it.mix)}.` },
        { label: `In a ${it.vessel}`, s: x.vessel === it.vessel ? 1 : 0, w: 0.6, miss: `I asked for a ${it.vessel}.` },
        { label: `${it.height} turns high`, s: h, miss: x.flow < it.height ? 'It’s a bit short.' : 'Whoa, that’s too tall!' },
        { label: 'Neat swirl', s: clamp01(x.neat / 0.85), w: 1.2, miss: 'It’s a bit wonky.' },
      ]);
    }
    case 'sauce': {
      const x = m as MadeSauce;
      const d = drizzleScore(x.drips, it.pattern, it.amount);
      const pat = { spiral: 'a spiral', zigzag: 'a zig-zag', rings: 'rings' }[it.pattern];
      return result([
        { label: flavourName(it.flavour, inv), s: x.flavour === it.flavour ? 1 : 0, miss: `That’s not ${flavourName(it.flavour, inv)}!` },
        { label: `${SAUCE_BY[it.sauce]?.name ?? it.sauce} sauce`, s: x.sauce === it.sauce ? 1 : 0, miss: `I asked for ${lc(SAUCE_BY[it.sauce]?.name ?? it.sauce)} sauce.` },
        { label: `In ${pat}`, s: d.shape === it.pattern ? 1 : d.shape === 'blob' ? 0 : 0.3, w: 1.3, miss: `I wanted ${pat}${d.shape === 'blob' ? '' : `, not ${{ spiral: 'a spiral', zigzag: 'a zig-zag', rings: 'rings' }[d.shape]}`}.` },
        { label: it.amount === 'lots' ? 'Lots of sauce' : 'A little sauce', s: d.amount === it.amount ? 1 : 0.35, w: 0.8, miss: it.amount === 'lots' ? 'More sauce next time!' : 'Too much sauce for me.' },
      ]);
    }
    case 'dip': {
      const x = m as MadeDip;
      return result([
        { label: `${SOFT_BY[it.mix]?.name ?? it.mix} soft serve`, s: x.mix === it.mix ? 1 : 0, w: 0.8, miss: `I wanted ${lc(SOFT_BY[it.mix]?.name ?? it.mix)}.` },
        { label: SHELL_BY[it.shell]?.name ?? it.shell, s: x.shell === it.shell ? 1 : 0, w: 1.2, miss: `Wrong shell! I asked for ${lc(SHELL_BY[it.shell]?.name ?? it.shell)}.` },
        { label: 'Dipped just right', s: bandScore(x.depth, DIP_BAND, 0.3), miss: `The dip is ${dipWord(x.depth)}.` },
        it.coat
          ? { label: `Rolled in ${lc(CRUNCH_BY[it.coat]?.name ?? it.coat)}`, s: x.coat === it.coat ? clamp01(x.cover / 0.8) : 0, miss: x.coat === it.coat ? 'It needs more rolling.' : `I wanted ${lc(CRUNCH_BY[it.coat]?.name ?? it.coat)}.` }
          : { label: 'No roll', s: x.coat ? 0.2 : 1, w: 0.6, miss: 'I didn’t want it rolled.' },
      ]);
    }
    case 'sundae': {
      const x = m as MadeSundae;
      const same = (a: SundaeLayer, b: SundaeLayer) => a.t === b.t && a.id === b.id;
      return result([
        ...(it.style === 'split' ? [{ label: 'Banana first', s: x.banana ? 1 : 0, miss: 'Where’s the banana?' }] : [{ label: 'No banana', s: x.banana ? 0.4 : 1, w: 0.3, miss: 'Why is there a banana in it?' }]),
        { label: 'Layers in order', s: orderMatch(it.layers, x.layers, same), w: 2.4, miss: x.layers.length < it.layers.length ? 'Some layers are missing.' : 'The layers are mixed up.' },
        it.cream ? { label: 'Whipped cream', s: x.cream > 0 ? bandScore(x.cream, CREAM_BAND, 0.35) : 0, miss: x.cream <= 0 ? 'No cream?' : x.cream < CREAM_BAND[0] ? 'A bit more cream!' : 'That’s a mountain of cream!' }
          : { label: 'No cream', s: x.cream > 0 ? 0.2 : 1, w: 0.5, miss: 'I didn’t want cream.' },
        it.cherry ? { label: 'Cherry on top', s: x.cherry ? 1 : 0, w: 0.6, miss: 'You forgot the cherry!' } : { label: 'No cherry', s: x.cherry ? 0.3 : 1, w: 0.4, miss: 'No cherry for me, thanks.' },
      ]);
    }
    case 'shake': {
      const x = m as MadeShake;
      const want = new Set(it.tops);
      const got = new Set(x.tops);
      const topS = clamp01(([...want].filter((t) => got.has(t)).length - [...got].filter((t) => !want.has(t)).length * 0.5) / Math.max(1, want.size));
      return result([
        { label: `${flavourName(it.flavour, inv)} ice cream`, s: x.flavour === it.flavour ? (x.scoops >= 2 ? 1 : 0.6) : 0, w: 1.2, miss: x.flavour === it.flavour ? 'It needs two scoops.' : `I wanted ${flavourName(it.flavour, inv)}.` },
        { label: 'Milk to the line', s: bandScore(x.milk, [0.55, 0.75], 0.3), w: 0.6, miss: x.milk < 0.55 ? 'Too thick, more milk!' : 'Too much milk.' },
        { label: it.syrup ? SYRUP_BY[it.syrup]?.name ?? it.syrup : 'No syrup', s: x.syrup === it.syrup ? 1 : 0, w: 0.8, miss: it.syrup ? `I asked for ${lc(SYRUP_BY[it.syrup]?.name ?? it.syrup)}.` : 'I didn’t want syrup.' },
        { label: 'Blended smooth', s: bandScore(x.blend, BLEND_BAND, 0.3), w: 1.3, miss: `It’s ${blendWord(x.blend)}.` },
        { label: it.tops.map((t) => SHAKE_TOP_BY[t]?.name ?? t).join(', ') || 'No toppings', s: topS, miss: 'The toppings aren’t right.' },
      ]);
    }
    case 'lolly': {
      const x = m as MadeLolly;
      const n = it.stripes.length;
      const evenS = mean(x.stripes.map((s, i) => bandScore(s.to, [(i + 1) / n - 0.07, (i + 1) / n + 0.07], 0.25)));
      return result([
        { label: 'Stripes in order', s: orderMatch(it.stripes, x.stripes.map((s) => s.j)), w: 2, miss: 'The stripes are the wrong way round.' },
        { label: 'Even stripes', s: x.stripes.length ? evenS : 0, miss: 'The stripes are a bit uneven.' },
        { label: 'Stick in straight', s: bandScore(x.stick, STICK_BAND, 0.2), miss: `The stick went in ${stickWord(x.stick)}.` },
      ]);
    }
  }
}

function gradeScoop(it: ItemOf<'scoop'>, x: MadeScoop, inv: readonly Flavour[]): ItemGrade {
  const sizes = x.scoops.map((s) => bandScore(s.size, SCOOP_BAND, 0.35));
  const tex = x.scoops.filter((s) => s.tex && s.tex !== 'creamy').length;
  const orderS = orderMatch(it.scoops, x.scoops.map((s) => s.f));
  const wrongWhere = it.scoops.findIndex((f, i) => x.scoops[i]?.f !== f);
  return result([
    { label: VESSEL_NAME[it.vessel], s: x.vessel === it.vessel ? 1 : 0, w: 0.7, miss: `I asked for a ${VESSEL_NAME[it.vessel]}.` },
    { label: it.scoops.map((f) => flavourName(f, inv)).join(' → '), s: orderS, w: 2.2, miss: x.scoops.length < it.scoops.length ? 'There’s a scoop missing.' : x.scoops.length > it.scoops.length ? 'That’s too many scoops!' : wrongWhere >= 0 ? `The ${flavourName(it.scoops[wrongWhere], inv)} is in the wrong place.` : '' },
    { label: 'Nice round scoops', s: sizes.length ? mean(sizes) : 0, miss: x.scoops.some((s) => s.size < SCOOP_BAND[0]) ? 'The scoops are a bit tiny.' : 'Those scoops are huge!' },
    ...(tex ? [{ label: 'Creamy ice cream', s: 0.5, w: 0.5, miss: 'The ice cream is a bit icy.' }] : []),
  ]);
}

/* ---------- the whole order ---------- */

export const starsFor = (score: number): 0 | 1 | 2 | 3 => (score >= 0.88 ? 3 : score >= 0.68 ? 2 : score >= 0.45 ? 1 : 0);

/** Menu price of one item. Inventions are a dollar more. */
export function itemPrice(it: OrderItem, inv: readonly Flavour[] = []): number {
  const base = { scoop: 2.5, swirl: 3, sauce: 3.5, dip: 4, sundae: 6, shake: 5, lolly: 3 }[it.kind];
  const extra = it.kind === 'scoop' ? (it.scoops.length - 1) * 1.25 + (it.vessel === 'waffle' ? 0.5 : 0) : it.kind === 'sundae' ? (it.style === 'split' ? 1.5 : 0) + Math.max(0, it.layers.length - 3) * 0.75 : 0;
  const invented = JSON.stringify(it).match(/"(inv-[^"]+)"/) && inv.length ? 1 : 0;
  return Math.round((base + extra + invented) * 100) / 100;
}

export interface Pay { stars: 0 | 1 | 2 | 3; score: number; pay: number; tip: number }
/**
 * What a customer pays for their order: nothing for a mess, part price for so-so, full price for good.
 * Tips grow with quality and with how much patience they still had; upgrades can boost tips.
 */
export function payFor(scores: number[], prices: number[], patienceLeft: number, tipMult = 1, kid = false): Pay {
  const score = mean(scores);
  const stars = starsFor(score);
  const price = prices.reduce((a, b) => a + b, 0);
  const pay = Math.round(price * [0, 0.6, 0.85, 1][stars] * 100) / 100;
  const q = clamp01((score - 0.6) / 0.4);
  const tip = stars >= 2 ? Math.round(price * 0.35 * q * (0.35 + 0.65 * clamp01(patienceLeft)) * tipMult * (kid ? 0.5 : 1) * 100) / 100 : 0;
  return { stars, score: Math.round(score * 100) / 100, pay, tip };
}

/** A happy (or not) thing to say back. */
export function reactionLine(stars: number, note: string, kid = false, seed = 0): string {
  if (stars === 3) return (kid ? ['WOW! This is the best day ever!', 'Yummy yummy yummy!', 'It’s SO big! Thank you!'] : ['Perfect! Just like I pictured it!', 'Oh, that’s gorgeous. Thank you!', 'Now THAT is an ice cream!', 'Spot on! I’ll be back tomorrow.', 'Better than the seaside postcards!'])[seed % (kid ? 3 : 5)];
  if (stars === 2) return `Lovely! ${note}`.trim();
  if (stars === 1) return `Hmm. ${note}`.trim();
  return note ? `Oh no! ${note}` : 'Oh no, that’s not right at all.';
}

/** Names of the bits used, for screen-reader summaries. */
export const thingName = (id: string) => SAUCE_BY[id]?.name ?? CRUNCH_BY[id]?.name ?? SHELL_BY[id]?.name ?? JUICE_BY[id]?.name ?? id;
