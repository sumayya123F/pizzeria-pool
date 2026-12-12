// Pizza edits as small operations, so several chefs can work on one pizza at once and their edits merge
// instead of overwriting each other. Applying is idempotent-safe: adding a portion whose pieces already
// exist, removing a portion that is gone, or moving a missing piece are all no-ops. Pure, no I/O.
import { DRINK_BY, MAX_PER_DRINK } from '../data/drinks';
import { MAX_PER_SIDE, SIDE_BY } from '../data/sides';
import { CHEESE_BY, CRUST_BY, ING_BY, SAUCE_BY, SIZE_BY, type CheeseId, type CrustId, type SauceId, type SizeId } from '../data/ingredients';
import type { PlacedPiece, Pizza } from '../lib/types';
import { MAX_OPS_PER_EDIT } from './config';

/** The pizza's plain fields an op can set. */
export interface BaseFields {
  size: SizeId;
  crust: CrustId;
  sauce: SauceId;
  cheese: CheeseId;
  name: string;
  nameEdited: boolean;
  quantity: number;
}
export type BaseKey = keyof BaseFields;
export const BASE_KEYS: readonly BaseKey[] = ['size', 'crust', 'sauce', 'cheese', 'name', 'nameEdited', 'quantity'];

/** One piece on the wire: [id, x, y, rotation, scale] (portion and ingredient are stored once per portion). */
export type PiecePack = [id: string, x: number, y: number, rot: number, scale: number];

/** Set a base field. */
export type SetOp = { [K in BaseKey]: { t: 'set'; k: K; v: BaseFields[K] } }[BaseKey];
/** Add one portion (all its pieces share `po` and ingredient `ing`). */
export interface AddOp { t: 'add'; po: string; ing: string; p: PiecePack[] }
/** Remove whole portions by portionId. */
export interface RemoveOp { t: 'rm'; po: string[] }
/** Move one piece. */
export interface MoveOp { t: 'mv'; id: string; x: number; y: number }
/** Set how many of a drink (0 removes it). */
export interface DrinkOp { t: 'drink'; id: string; n: number }
/** Set how many of a side (0 removes it). */
export interface SideOp { t: 'side'; id: string; n: number }
/** Take every piece off (the builder's Clear button). */
export interface ClearOp { t: 'clear' }

export type PizzaOp = SetOp | AddOp | RemoveOp | MoveOp | DrinkOp | SideOp | ClearOp;

/** A pizza packed for the wire: short keys, pieces grouped by portion. */
export interface PackedPizza {
  n: string;
  ne: 0 | 1;
  s: SizeId;
  c: CrustId;
  sa: SauceId;
  ch: CheeseId;
  q: number;
  d: Record<string, number>;
  sd: Record<string, number>;
  /** portions: [portionId, ingredientId, pieces] */
  pc: [po: string, ing: string, p: PiecePack[]][];
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

const packPiece = (p: PlacedPiece): PiecePack => [p.id, round3(p.x), round3(p.y), Math.round(p.rotation), round2(p.scale)];
const unpackPiece = (t: PiecePack, po: string, ing: string, i: number): PlacedPiece => ({
  id: t[0], ingredientId: ing, portionId: po, x: t[1], y: t[2], rotation: t[3], scale: t[4], delay: i * 28,
});

/** Groups pieces into portions, keeping first-seen order. Key = portionId + ingredient. */
function groupPortions(pieces: readonly PlacedPiece[]): { po: string; ing: string; pieces: PlacedPiece[] }[] {
  const out = new Map<string, { po: string; ing: string; pieces: PlacedPiece[] }>();
  for (const p of pieces) {
    const key = p.portionId + '\u0000' + p.ingredientId;
    let g = out.get(key);
    if (!g) out.set(key, (g = { po: p.portionId, ing: p.ingredientId, pieces: [] }));
    g.pieces.push(p);
  }
  return [...out.values()];
}

function countsDiffer(a: Record<string, number>, b: Record<string, number>): string[] {
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...ids].filter((id) => (a[id] ?? 0) !== (b[id] ?? 0));
}

/**
 * The ops that turn `prev` into `next`. Removals are sent as the portions the editor saw disappear (never
 * as a blanket clear), so a portion another chef added concurrently survives.
 */
export function diffPizza(prev: Pizza, next: Pizza): PizzaOp[] {
  const ops: PizzaOp[] = [];
  for (const k of BASE_KEYS) {
    if (prev[k] !== next[k]) ops.push({ t: 'set', k, v: next[k] } as SetOp);
  }
  const nextIds = new Set(next.pieces.map((p) => p.id));
  const prevById = new Map(prev.pieces.map((p) => [p.id, p]));
  const nextPortions = new Set(next.pieces.map((p) => p.portionId));
  const gone = new Set<string>();
  const partly: string[] = [];
  for (const p of prev.pieces) {
    if (nextIds.has(p.id)) continue;
    if (nextPortions.has(p.portionId)) partly.push(p.id);
    else gone.add(p.portionId);
  }
  // a portion that lost only some pieces: remove it and add back what is left (rare; the builder removes whole portions)
  const rebuilt = new Set(partly.map((id) => prevById.get(id)!.portionId));
  if (gone.size || rebuilt.size) ops.push({ t: 'rm', po: [...gone, ...rebuilt] });
  for (const g of groupPortions(next.pieces)) {
    const fresh = rebuilt.has(g.po) ? g.pieces : g.pieces.filter((p) => !prevById.has(p.id));
    if (fresh.length) ops.push({ t: 'add', po: g.po, ing: g.ing, p: fresh.map(packPiece) });
  }
  for (const p of next.pieces) {
    const before = prevById.get(p.id);
    if (before && !rebuilt.has(p.portionId) && (before.x !== p.x || before.y !== p.y)) ops.push({ t: 'mv', id: p.id, x: round3(p.x), y: round3(p.y) });
  }
  for (const id of countsDiffer(prev.drinks ?? {}, next.drinks ?? {})) ops.push({ t: 'drink', id, n: next.drinks?.[id] ?? 0 });
  for (const id of countsDiffer(prev.sides ?? {}, next.sides ?? {})) ops.push({ t: 'side', id, n: next.sides?.[id] ?? 0 });
  return ops;
}

const setCount = (rec: Record<string, number>, id: string, n: number): Record<string, number> => {
  if ((rec[id] ?? 0) === n) return rec;
  const out = { ...rec };
  if (n > 0) out[id] = n;
  else delete out[id];
  return out;
};

/**
 * Applies ops in order and returns the new pizza (the same object when nothing changed). Safe to apply the
 * same ops twice, or ops made against an older copy of the pizza: they merge rather than overwrite.
 */
export function applyPizzaOps(p: Pizza, ops: readonly PizzaOp[]): Pizza {
  let out = p;
  let pieces = p.pieces;
  let ids: Set<string> | null = null;
  const touch = () => { if (out === p) out = { ...p }; };
  for (const op of ops) {
    switch (op.t) {
      case 'set':
        if (out[op.k] !== op.v) { touch(); (out as unknown as Record<string, unknown>)[op.k] = op.v; }
        break;
      case 'add': {
        ids ??= new Set(pieces.map((x) => x.id));
        const known = ids;
        const fresh = op.p.filter((t) => !known.has(t[0])).map((t, i) => unpackPiece(t, op.po, op.ing, i));
        if (fresh.length) {
          pieces = pieces.concat(fresh);
          for (const f of fresh) known.add(f.id);
        }
        break;
      }
      case 'rm': {
        const drop = new Set(op.po);
        const kept = pieces.filter((x) => !drop.has(x.portionId));
        if (kept.length !== pieces.length) { pieces = kept; ids = null; }
        break;
      }
      case 'mv': {
        const i = pieces.findIndex((x) => x.id === op.id);
        if (i >= 0 && (pieces[i].x !== op.x || pieces[i].y !== op.y)) {
          pieces = pieces.slice();
          pieces[i] = { ...pieces[i], x: op.x, y: op.y, delay: 0 };
        }
        break;
      }
      case 'drink': {
        const d = setCount(out.drinks ?? {}, op.id, op.n);
        if (d !== out.drinks) { touch(); out.drinks = d; }
        break;
      }
      case 'side': {
        const s = setCount(out.sides ?? {}, op.id, op.n);
        if (s !== out.sides) { touch(); out.sides = s; }
        break;
      }
      case 'clear':
        if (pieces.length) { pieces = []; ids = null; }
        break;
    }
  }
  if (pieces !== p.pieces) { touch(); out.pieces = pieces; }
  return out;
}

/**
 * Shrinks a batch of ops before sending: a later move of the same piece replaces an earlier one, and a later
 * set of the same field / drink / side replaces an earlier one (unless an add/rm/clear sits in between).
 */
export function compactOps(ops: readonly PizzaOp[]): PizzaOp[] {
  const out: (PizzaOp | null)[] = [];
  const last = new Map<string, number>();
  for (const op of ops) {
    if (op.t === 'add' || op.t === 'rm' || op.t === 'clear') {
      if (op.t !== 'add') last.clear();
      out.push(op);
      continue;
    }
    const key = op.t === 'set' ? 's:' + op.k : op.t === 'mv' ? 'm:' + op.id : op.t[0] + ':' + op.id;
    const at = last.get(key);
    if (at !== undefined) out[at] = null;
    last.set(key, out.length);
    out.push(op);
  }
  return out.filter((x): x is PizzaOp => x !== null);
}

/** Packs a pizza for the wire (lossless for builder-made pieces, except the plop animation delay). */
export function packPizza(p: Pizza): PackedPizza {
  return {
    n: p.name, ne: p.nameEdited ? 1 : 0, s: p.size, c: p.crust, sa: p.sauce, ch: p.cheese, q: p.quantity,
    d: { ...(p.drinks ?? {}) }, sd: { ...(p.sides ?? {}) },
    pc: groupPortions(p.pieces).map((g) => [g.po, g.ing, g.pieces.map(packPiece)]),
  };
}

/** Reads a packed pizza back. Unknown ingredients and malformed pieces are dropped. */
export function unpackPizza(x: PackedPizza): Pizza {
  const pieces: PlacedPiece[] = [];
  for (const portion of Array.isArray(x.pc) ? x.pc : []) {
    if (!Array.isArray(portion)) continue;
    const [po, ing, list] = portion;
    if (typeof po !== 'string' || typeof ing !== 'string' || !ING_BY[ing] || !Array.isArray(list)) continue;
    list.forEach((t, i) => { const c = cleanPiece(t); if (c) pieces.push(unpackPiece(c, po, ing, i)); });
  }
  return {
    name: typeof x.n === 'string' ? x.n : '', nameEdited: x.ne === 1,
    size: SIZE_BY[x.s] ? x.s : 'M', crust: CRUST_BY[x.c] ? x.c : 'classic', sauce: SAUCE_BY[x.sa] ? x.sa : 'tomato',
    cheese: CHEESE_BY[x.ch] ? x.ch : 'regular', quantity: cleanInt(x.q, 1, 10) ?? 1,
    drinks: cleanCounts(x.d, DRINK_BY, MAX_PER_DRINK), sides: cleanCounts(x.sd, SIDE_BY, MAX_PER_SIDE), pieces,
  };
}

/* ---------- validation of untrusted ops (host side) ---------- */

const ID_RE = /^[\w.:-]{1,40}$/;
/** A short wire-safe id (letters, digits, _ . : -, at most 40). */
export const isWireId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v);
const isId = isWireId;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** `v` if it is an integer in [lo, hi], else null. */
export function cleanInt(v: unknown, lo: number, hi: number): number | null {
  return isNum(v) && Number.isInteger(v) && v >= lo && v <= hi ? v : null;
}
/** id → count map keeping only ids in `known` with integer counts 1…max. */
export function cleanCounts(v: unknown, known: Record<string, unknown>, max: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, n] of Object.entries(v as Record<string, unknown>)) {
    const c = cleanInt(n, 1, max);
    if (known[id] && c !== null) out[id] = c;
  }
  return out;
}
function cleanPiece(t: unknown): PiecePack | null {
  if (!Array.isArray(t) || t.length < 5) return null;
  const [id, x, y, r, s] = t as unknown[];
  if (!isId(id) || !isNum(x) || !isNum(y) || !isNum(r) || !isNum(s)) return null;
  return [id, round3(clamp(x, -1.2, 1.2)), round3(clamp(y, -1.2, 1.2)), Math.round(r) % 360, round2(clamp(s, 0.3, 3))];
}

/** Keeps only well-formed ops with known ids and sane values (at most MAX_OPS_PER_EDIT). */
export function sanitizeOps(raw: unknown): PizzaOp[] {
  if (!Array.isArray(raw)) return [];
  const out: PizzaOp[] = [];
  for (const o of raw.slice(0, MAX_OPS_PER_EDIT)) {
    if (!o || typeof o !== 'object') continue;
    const op = o as Record<string, unknown>;
    switch (op.t) {
      case 'set': {
        const v = op.v;
        if (op.k === 'size' && typeof v === 'string' && SIZE_BY[v]) out.push({ t: 'set', k: 'size', v: v as SizeId });
        else if (op.k === 'crust' && typeof v === 'string' && CRUST_BY[v]) out.push({ t: 'set', k: 'crust', v: v as CrustId });
        else if (op.k === 'sauce' && typeof v === 'string' && SAUCE_BY[v]) out.push({ t: 'set', k: 'sauce', v: v as SauceId });
        else if (op.k === 'cheese' && typeof v === 'string' && CHEESE_BY[v]) out.push({ t: 'set', k: 'cheese', v: v as CheeseId });
        else if (op.k === 'name' && typeof v === 'string') out.push({ t: 'set', k: 'name', v: cleanLine(v, 40) });
        else if (op.k === 'nameEdited' && typeof v === 'boolean') out.push({ t: 'set', k: 'nameEdited', v });
        else if (op.k === 'quantity' && cleanInt(v, 1, 10) !== null) out.push({ t: 'set', k: 'quantity', v: v as number });
        break;
      }
      case 'add': {
        if (!isId(op.po) || typeof op.ing !== 'string' || !ING_BY[op.ing] || !Array.isArray(op.p)) break;
        const p = op.p.slice(0, 60).map(cleanPiece).filter((x): x is PiecePack => !!x);
        if (p.length) out.push({ t: 'add', po: op.po, ing: op.ing, p });
        break;
      }
      case 'rm': {
        const po = Array.isArray(op.po) ? op.po.filter(isId).slice(0, 200) : [];
        if (po.length) out.push({ t: 'rm', po });
        break;
      }
      case 'mv':
        if (isId(op.id) && isNum(op.x) && isNum(op.y)) out.push({ t: 'mv', id: op.id, x: round3(clamp(op.x, -1.2, 1.2)), y: round3(clamp(op.y, -1.2, 1.2)) });
        break;
      case 'drink': {
        const n = cleanInt(op.n, 0, MAX_PER_DRINK);
        if (typeof op.id === 'string' && DRINK_BY[op.id] && n !== null) out.push({ t: 'drink', id: op.id, n });
        break;
      }
      case 'side': {
        const n = cleanInt(op.n, 0, MAX_PER_SIDE);
        if (typeof op.id === 'string' && SIDE_BY[op.id] && n !== null) out.push({ t: 'side', id: op.id, n });
        break;
      }
      case 'clear':
        out.push({ t: 'clear' });
        break;
    }
  }
  return out;
}

/** Strips control characters, collapses whitespace and trims to `max` characters. */
export function cleanLine(s: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  return [...s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();
}
