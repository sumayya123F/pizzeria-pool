import type { Look } from './shop';
import { randomLook } from './shop';
import { r2, type Rnd } from '../lib/svg';

// The "build to order" engine behind every shop's game in town. It is the pizza shop game, made general:
// customers queue up and say what they want, you build it on a workspace from a tray of parts, then serve it.
// Each shop only describes its parts (slots and options) and how its orders are made; the engine does the rest:
// orders, the live order ticket, grading, pay and tips.

/**
 * How a slot is filled:
 * - `one`: pick exactly one option (a sponge, a wrapping paper). Picking another swaps it.
 * - `many`: any number of each option, order doesn't matter (3 roses and 2 tulips).
 * - `seq`: a list where the order matters (scoops bottom to top, sandwich layers).
 */
export type SlotKind = 'one' | 'many' | 'seq';

export interface Opt {
  id: string;
  /** short name on the tray tile: "Chocolate" */
  name: string;
  /** main colour (the art uses it, and the tile) */
  color: string;
  /** a second colour for the art (pattern, shine…) */
  color2?: string;
  /** just one of it, in words: "a cherry" (default "1 cherries") */
  one?: string;
}

export interface Slot {
  id: string;
  /** tray tab and ticket heading: "Sponge" */
  label: string;
  kind: SlotKind;
  /** what to do, on the tray: "Pick the sponge" */
  hint: string;
  opts: Opt[];
  /** `one` slots: customers don't always want one ("no ribbon") */
  optional?: boolean;
  /** `many`/`seq`: most parts in total */
  max?: number;
  /** `many`: most of any one option */
  maxEach?: number;
  /** `seq`: each option at most once */
  unique?: boolean;
  /** the word for one part, for the ticket and screen readers: "scoop", "candle" */
  unit?: string;
  /** `seq`: how a position reads on the ticket, bottom first: "Scoop 1" */
  pos?: (i: number) => string;
  /**
   * How customers order from this slot, by difficulty level 0 (first customer) to 4:
   * `one` optional slots: the chance they ask for one; `many`/`seq`: [fewest, most] parts and how many different kinds.
   */
  gen?: { chance?: readonly number[]; n?: readonly (readonly [number, number])[]; kinds?: readonly number[] };
}

/** What's on the workspace, or what was ordered: the option ids in each slot (a `one` slot holds 0 or 1). */
export type Build = Record<string, string[]>;

export interface GameDef {
  kind: string;
  /** what you're making: "cake" */
  thing: string;
  /** the job's title on the site: "Decorate the cakes" */
  title: string;
  /** one line on how to play */
  how: string;
  /** the verb on the serve button: "Box it up" */
  serve: string;
  slots: Slot[];
  /** what a customer says when they order */
  speech: (o: Build, n: Namer) => string;
  /** price of an order before tips: base plus a little per part */
  price: { base: number; per: number };
  /** a finished example (the logo mark and the "about the job" picture) */
  sample: Build;
  /** tidies a random order so it makes sense (a kitten gets fish, not carrots) */
  fix?: (o: Build, rnd: Rnd) => Build;
}

/** Looks up option names, for speech. */
export interface Namer {
  /** the option's name in lower case */
  name: (slot: string, id: string) => string;
  /** a `many` slot as words: "2 roses and a tulip" */
  counts: (slot: string, words?: (id: string, n: number) => string) => string;
  /** a `seq` slot as words: "strawberry, then mint" */
  list: (slot: string, joiner?: string) => string;
  /** the one option picked in a slot, or '' */
  one: (slot: string) => string;
  /** how many parts in a slot */
  n: (slot: string) => number;
}

export const SHIFT_CUSTOMERS = 5;
/** Most a shift can pay, tips included. */
export const SHIFT_CAP = 25;
/** Tips: up to this share of the price, for a perfect order served quickly. */
export const TIP_SHARE = 0.4;

const DEFAULT_N: readonly (readonly [number, number])[] = [[1, 2], [2, 3], [2, 4], [3, 5], [3, 6]];
const DEFAULT_KINDS = [1, 2, 2, 3, 3];
const DEFAULT_CHANCE = [0.2, 0.4, 0.6, 0.75, 0.85];

export const lvl = (level: number) => Math.max(0, Math.min(4, Math.floor(level)));
const pick = <T,>(xs: readonly T[], rnd: Rnd): T => xs[Math.floor(rnd() * xs.length) % xs.length];
const shuffled = <T,>(xs: readonly T[], rnd: Rnd): T[] => {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const emptyBuild = (def: GameDef): Build => Object.fromEntries(def.slots.map((s) => [s.id, []]));
export const slotOf = (def: GameDef, id: string) => def.slots.find((s) => s.id === id);
export const optOf = (slot: Slot | undefined, id: string) => slot?.opts.find((o) => o.id === id);
export const countIn = (xs: readonly string[] = [], id: string) => xs.reduce((n, x) => n + (x === id ? 1 : 0), 0);

/** Makes one customer's order. Level 0 is the easiest (the first customer of a shift), 4 the hardest. */
export function makeOrder(def: GameDef, level: number, rnd: Rnd): Build {
  const L = lvl(level);
  const out: Build = {};
  for (const s of def.slots) {
    if (s.kind === 'one') {
      const chance = s.optional ? (s.gen?.chance ?? DEFAULT_CHANCE)[L] : 1;
      out[s.id] = rnd() < chance ? [pick(s.opts, rnd).id] : [];
      continue;
    }
    const [lo, hi] = (s.gen?.n ?? DEFAULT_N)[L];
    let total = lo + Math.floor(rnd() * (hi - lo + 1));
    total = Math.min(total, s.max ?? 99);
    if (s.unique) total = Math.min(total, s.opts.length);
    if (total <= 0) { out[s.id] = []; continue; }
    const kinds = Math.max(1, Math.min(s.opts.length, total, (s.gen?.kinds ?? DEFAULT_KINDS)[L]));
    const chosen = shuffled(s.opts, rnd).slice(0, kinds).map((o) => o.id);
    const each = s.maxEach ?? 99;
    if (s.kind === 'seq' && s.unique) { out[s.id] = shuffled(s.opts, rnd).slice(0, total).map((o) => o.id); continue; }
    // every chosen kind at least once, then the rest spread over them (never more than maxEach of one)
    const parts = chosen.slice(0, total);
    let guard = 0;
    while (parts.length < total && guard++ < 200) {
      const id = pick(chosen, rnd);
      if (countIn(parts, id) < each) parts.push(id);
      else if (chosen.every((c) => countIn(parts, c) >= each)) break;
    }
    out[s.id] = s.kind === 'seq' ? shuffled(parts, rnd) : chosen.flatMap((c) => parts.filter((p) => p === c));
  }
  return def.fix ? def.fix(out, rnd) : out;
}

/** How many parts an order has (how hard it is, and what it's worth). */
export const partsIn = (o: Build) => Object.values(o).reduce((n, xs) => n + xs.length, 0);

/** Price of an order before tips. */
export const orderPrice = (def: GameDef, o: Build) => r2(def.price.base + def.price.per * partsIn(o));

/** What one tap on a tray tile does to the build. Returns the same build when it can't (full up). */
export function addPart(def: GameDef, b: Build, slotId: string, optId: string): Build {
  const s = slotOf(def, slotId);
  if (!s || !optOf(s, optId)) return b;
  const cur = b[slotId] ?? [];
  if (s.kind === 'one') return cur[0] === optId ? b : { ...b, [slotId]: [optId] };
  if (cur.length >= (s.max ?? 99)) return b;
  if (s.kind === 'many' && countIn(cur, optId) >= (s.maxEach ?? 99)) return b;
  if (s.kind === 'seq' && s.unique && cur.includes(optId)) return b;
  return { ...b, [slotId]: [...cur, optId] };
}

/** Why a tap did nothing, for the toast. */
export function whyFull(def: GameDef, b: Build, slotId: string, optId: string): string {
  const s = slotOf(def, slotId);
  if (!s) return '';
  const cur = b[slotId] ?? [];
  const unit = s.unit ?? 'part';
  if (s.kind === 'one') return '';
  if (cur.length >= (s.max ?? 99)) return `That’s the most ${unit}s that fit (${s.max}).`;
  if (s.kind === 'many' && countIn(cur, optId) >= (s.maxEach ?? 99)) return `No more than ${s.maxEach} of those.`;
  if (s.kind === 'seq' && s.unique && cur.includes(optId)) return 'That one’s already there.';
  return '';
}

export interface Line {
  key: string;
  slot: string;
  /** the option asked for ('' for "nothing extra") */
  opt: string;
  label: string;
  ok: boolean;
  /** `many` lines: how many you've put on so far, and how many they want */
  have?: number;
  want?: number;
}

/** The order ticket: one line per thing asked for, ticked off live as you build. Plus "nothing extra". */
export function orderLines(def: GameDef, o: Build, b: Build): Line[] {
  const lines: Line[] = [];
  for (const s of def.slots) {
    const want = o[s.id] ?? [];
    const have = b[s.id] ?? [];
    if (s.kind === 'one') {
      if (!want.length) continue;
      lines.push({ key: s.id, slot: s.id, opt: want[0], label: `${s.label}: ${optOf(s, want[0])?.name ?? want[0]}`, ok: have[0] === want[0] && have.length === 1 });
    } else if (s.kind === 'many') {
      const ids = want.filter((x, i) => want.indexOf(x) === i);
      for (const id of ids) {
        const w = countIn(want, id);
        const h = countIn(have, id);
        const nm = optOf(s, id)?.name ?? id;
        lines.push({ key: s.id + ':' + id, slot: s.id, opt: id, label: w > 1 || s.opts.length === 1 ? `${nm} ×${w}` : nm, ok: h === w, have: h, want: w });
      }
    } else {
      want.forEach((id, i) => {
        lines.push({ key: s.id + ':' + i, slot: s.id, opt: id, label: `${s.pos ? s.pos(i) : `${s.label} ${i + 1}`}: ${optOf(s, id)?.name ?? id}`, ok: have[i] === id });
      });
    }
  }
  lines.push({ key: '_extra', slot: '', opt: '', label: 'Nothing extra', ok: extras(def, o, b).length === 0 });
  return lines;
}

/** Parts on the workspace that weren't asked for: unwanted options, too many of one, or a layer too many. */
export function extras(def: GameDef, o: Build, b: Build): string[] {
  const out: string[] = [];
  for (const s of def.slots) {
    const want = o[s.id] ?? [];
    const have = b[s.id] ?? [];
    if (s.kind === 'one') { if (have.length && !want.length) out.push(s.id); continue; }
    if (s.kind === 'many') {
      for (const id of new Set(have)) if (countIn(have, id) > countIn(want, id)) out.push(s.id + ':' + id);
      continue;
    }
    if (have.length > want.length) out.push(s.id);
  }
  return out;
}

export interface Grade {
  lines: Line[];
  correct: number;
  /** correct ÷ lines, 0…1 */
  accuracy: number;
  stars: 0 | 1 | 2 | 3;
  /** what the customer says about the first thing that's wrong, or '' */
  mistake: string;
}

/** Compares the build with the order, the same way the pizza shop does: all right is 3 stars. */
export function gradeBuild(def: GameDef, o: Build, b: Build): Grade {
  const lines = orderLines(def, o, b);
  const correct = lines.filter((l) => l.ok).length;
  const accuracy = correct / lines.length;
  const stars = accuracy === 1 ? 3 : accuracy >= 0.75 ? 2 : accuracy >= 0.5 ? 1 : 0;
  let mistake = '';
  const miss = lines.find((l) => !l.ok && l.slot);
  if (miss) {
    const s = slotOf(def, miss.slot)!;
    const label = miss.label.replace(/^[^:]*: /, '').toLowerCase();
    if (s.kind === 'many' && miss.have !== undefined && miss.want !== undefined) {
      const nm = (optOf(s, miss.key.split(':')[1])?.name ?? '').toLowerCase();
      mistake = miss.have === 0 ? `You forgot the ${nm}!` : miss.have < miss.want ? `I wanted ${miss.want} ${nm}, not ${miss.have}.` : `That’s too many ${nm}: I said ${miss.want}.`;
    } else if (s.kind === 'seq') mistake = (b[s.id] ?? []).length < (o[s.id] ?? []).length ? `Something’s missing: ${miss.label.toLowerCase()}.` : `That’s not the right order: ${miss.label.toLowerCase()}.`;
    else mistake = (b[s.id] ?? []).length ? `I asked for ${label}.` : `You forgot the ${s.label.toLowerCase()}: ${label}.`;
  } else if (!lines[lines.length - 1].ok) {
    const x = extras(def, o, b)[0];
    const s = slotOf(def, x.split(':')[0])!;
    const id = x.split(':')[1];
    mistake = id ? `I didn’t ask for ${(optOf(s, id)?.name ?? '').toLowerCase()}.` : s.kind === 'one' ? `I didn’t want any ${s.label.toLowerCase()}.` : `There’s an extra ${s.unit ?? 'layer'} on there.`;
  }
  return { lines, correct, accuracy, stars, mistake };
}

/** Pay for one order: nothing for a bad one, part price for so-so, full price plus a speed tip for perfect. */
export function payFor(def: GameDef, o: Build, stars: number, patienceLeft: number): { pay: number; tip: number } {
  const price = orderPrice(def, o);
  const pay = r2(price * [0, 0.5, 0.8, 1][Math.max(0, Math.min(3, stars))]);
  const tip = stars === 3 ? r2(price * TIP_SHARE * Math.max(0, Math.min(1, patienceLeft))) : 0;
  return { pay, tip };
}

/** What a shift pays into your wallet: everything you earned, up to the cap. */
export const shiftTotal = (earned: number) => r2(Math.max(0, Math.min(SHIFT_CAP, Number.isFinite(earned) ? earned : 0)));

/* ---------- the customers of a shift ---------- */

export interface ShiftCustomer {
  id: string;
  name: string;
  look: Look;
  order: Build;
  /** seconds before they give up */
  patience: number;
  level: number;
}

const FOLK = ['Ada', 'Bram', 'Cleo', 'Dino', 'Effie', 'Fen', 'Gus', 'Hattie', 'Ivo', 'Jojo', 'Kit', 'Lulu', 'Moss', 'Nell', 'Otto', 'Pip', 'Quinn', 'Rory', 'Suki', 'Tam', 'Uma', 'Vic', 'Wren', 'Xavi', 'Yara', 'Zed'];

/** Patience in seconds: plenty for little orders, more for big ones. Kids' game: generous. */
export const patienceFor = (o: Build, level: number) => Math.round(38 + partsIn(o) * 6 - lvl(level) * 2);

/** A shift: SHIFT_CUSTOMERS customers, easiest first, all with different names. */
export function makeShift(def: GameDef, rnd: Rnd): ShiftCustomer[] {
  const names = shuffled(FOLK, rnd);
  return Array.from({ length: SHIFT_CUSTOMERS }, (_, i) => {
    const order = makeOrder(def, i, rnd);
    return { id: `${def.kind}-${i}`, name: names[i], look: randomLook(rnd), order, patience: patienceFor(order, i), level: i };
  });
}

/** Names for speech. */
export function namer(def: GameDef, o: Build): Namer {
  const nm = (slot: string, id: string) => (optOf(slotOf(def, slot), id)?.name ?? id).toLowerCase();
  const join = (xs: string[]) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
  return {
    name: nm,
    one: (slot) => (o[slot]?.[0] ? nm(slot, o[slot][0]) : ''),
    n: (slot) => o[slot]?.length ?? 0,
    list: (slot, joiner = ', then ') => (o[slot] ?? []).map((id) => nm(slot, id)).join(joiner),
    counts: (slot, words) => {
      const xs = o[slot] ?? [];
      const ids = xs.filter((x, i) => xs.indexOf(x) === i);
      const one = (id: string) => optOf(slotOf(def, slot), id)?.one;
      return join(ids.map((id) => {
        const n = countIn(xs, id);
        return words ? words(id, n) : n === 1 && one(id) ? one(id)! : `${n} ${nm(slot, id)}`;
      }));
    },
  };
}

export const speechOf = (def: GameDef, o: Build) => def.speech(o, namer(def, o));

/** The build in words, for screen readers. */
export function describeBuild(def: GameDef, b: Build): string {
  const bits: string[] = [];
  for (const s of def.slots) {
    const xs = b[s.id] ?? [];
    if (!xs.length) continue;
    const nm = (id: string) => (optOf(s, id)?.name ?? id).toLowerCase();
    if (s.kind === 'one') bits.push(`${s.label.toLowerCase()}: ${nm(xs[0])}`);
    else if (s.kind === 'seq') bits.push(`${s.label.toLowerCase()}: ${xs.map(nm).join(', then ')}`);
    else {
      const ids = xs.filter((x, i) => xs.indexOf(x) === i);
      bits.push(`${s.label.toLowerCase()}: ${ids.map((id) => `${countIn(xs, id)} ${nm(id)}`).join(', ')}`);
    }
  }
  return bits.length ? `Your ${def.thing}. ${bits.join('; ')}.` : `Nothing on the workspace yet. Start your ${def.thing}.`;
}

/** Stars for the whole shift's results screen, from average accuracy. */
export const shiftStars = (accuracies: number[]) => {
  if (!accuracies.length) return 0;
  const a = accuracies.reduce((x, y) => x + y, 0) / accuracies.length;
  return a >= 0.95 ? 3 : a >= 0.75 ? 2 : a >= 0.5 ? 1 : 0;
};
