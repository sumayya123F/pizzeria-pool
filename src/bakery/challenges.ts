// Bakery Bay's challenges: short, sharp bits of a day with one goal each, scored 1 to 3 stars, and a daily
// challenge that is the same for everyone on the same date. Pure: they build a DayState and score it.
import { seeded, type Rnd } from '../lib/svg';
import { OPEN, REGULARS, emptyStock, familyOf, regularShopper, startDay, weddingSpec, WEDDING_TIERS, type Arrival, type DayState } from './day';
import { productsOn, type ProductId } from './recipes';

export type ChallengeId = 'rush' | 'perfect' | 'streak' | 'chain' | 'speed' | 'oven' | 'wedding';
export interface Challenge {
  id: ChallengeId;
  name: string;
  emoji: string;
  goal: string;
  /** game minutes it lasts */
  mins: number;
  /** star thresholds: [1★, 2★, 3★]; for `lower` challenges a smaller score is better */
  stars: [number, number, number];
  lower?: boolean;
  unit: string;
}

export const CHALLENGES: Challenge[] = [
  { id: 'rush', name: 'Dawn Rush', emoji: '🌅', goal: 'The doors open to a crowd. Serve as many as you can before the clock runs out.', mins: 100, stars: [6, 10, 14], unit: 'served' },
  { id: 'perfect', name: 'Not a Crumb Wrong', emoji: '🎯', goal: 'Every sale must be three stars. One mistake or one walk-out and it’s over.', mins: 140, stars: [3, 6, 9], unit: 'perfect sales' },
  { id: 'streak', name: 'Golden Streak', emoji: '🔥', goal: 'Build the longest run of three-star sales in a row.', mins: 130, stars: [4, 7, 10], unit: 'in a row' },
  { id: 'chain', name: 'Order Chain', emoji: '⛓️', goal: 'Families and regulars with tricky orders, one after another. Each must leave happy (2★+) or the chain breaks.', mins: 150, stars: [3, 5, 7], unit: 'orders' },
  { id: 'speed', name: 'Speed Bake', emoji: '⏱️', goal: 'Bake 12 croissants, from flour to the case, as fast as you can.', mins: 180, stars: [80, 60, 45], lower: true, unit: 'minutes' },
  { id: 'oven', name: 'Oven Juggler', emoji: '🔥', goal: 'Keep the oven full and take out as many golden trays as you can.', mins: 110, stars: [3, 5, 7], unit: 'golden trays' },
  { id: 'wedding', name: 'Big Day', emoji: '💒', goal: 'A three-tier wedding cake, and the shop is open too. The couple arrive at the end.', mins: 160, stars: [1, 2, 3], unit: 'stars from the couple' },
];
export const CHALLENGE_BY = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<ChallengeId, Challenge>;

/** Stars for a score (0 if it doesn't reach one star). */
export function challengeStars(c: Challenge, score: number): 0 | 1 | 2 | 3 {
  const [a, b, x] = c.stars;
  if (c.lower) return score <= 0 ? 0 : score <= x ? 3 : score <= b ? 2 : score <= a ? 1 : 0;
  return score >= x ? 3 : score >= b ? 2 : score >= a ? 1 : 0;
}
export const betterScore = (c: Challenge, a: number, b: number) => (c.lower ? (a > 0 && (b <= 0 || a < b)) : a > b);

/** A challenge's own day: starting at opening time, closing after `mins`, with its own crowd. */
export function startChallenge(id: ChallengeId, seed: number): DayState {
  const c = CHALLENGE_BY[id];
  const rnd = seeded(seed);
  const day = 6;
  const base = startDay(day, rnd, { level: 3, chores: false, event: id === 'rush' ? 'dawn' : null });
  const menu: ProductId[] = productsOn(day);
  const close = OPEN + c.mins;
  let arrivals: Arrival[] = base.arrivals.filter((a) => a.shopper && a.at < close - 8 && !a.phone);
  if (id === 'speed' || id === 'oven') arrivals = [];
  if (id === 'chain') arrivals = chainArrivals(rnd, menu, close);
  let d: DayState = { ...base, clock: OPEN - 1, phase: 'prep', close, arrivals, specials: [], pantry: null, menu, stock: id === 'speed' || id === 'oven' ? emptyStock() : base.stock };
  if (id === 'wedding') {
    d = { ...d, specials: [{ id: 'cw', kind: 'wedding', name: 'Ada & Kai', look: { skin: '#C98E62', hair: '#2B2118', hairStyle: 1, shirt: '#FFFFFF' }, due: close - 12, wants: [{ product: 'cake', n: WEDDING_TIERS }], cake: weddingSpec(rnd), status: 'open', tiers: WEDDING_TIERS, tiersMade: [] }],
      arrivals: arrivals.filter((_, i) => i % 3 === 0) };
  }
  return d;
}

function chainArrivals(rnd: Rnd, menu: ProductId[], close: number): Arrival[] {
  const out: Arrival[] = [];
  const base = startDay(6, rnd, { chores: false });
  const pool = base.arrivals.filter((a) => a.shopper && a.shopper.kind === 'walkin').map((a) => a.shopper!);
  let t = OPEN + 1;
  for (let i = 0; i < 9 && t < close - 10; i++) {
    const r = REGULARS[i % REGULARS.length];
    const s = i % 3 === 1 && r.usual.every((w) => menu.includes(w.product)) ? regularShopper(r, 'ch' + i) : familyOf({ ...pool[i % pool.length], id: 'ch' + i }, menu, rnd);
    out.push({ at: Math.round(t), shopper: s });
    t += 12;
  }
  return out;
}

/** The score so far. */
export function challengeScore(id: ChallengeId, d: DayState): number {
  const st = d.stats;
  switch (id) {
    case 'rush': return d.sales.filter((s) => !s.walked && !s.sorry && s.stars > 0).length;
    case 'perfect': return st.perfects;
    case 'streak': return st.bestCombo;
    case 'chain': { let n = 0; for (const s of d.sales) { if (s.stars >= 2) n++; else break; } return n; }
    case 'speed': return (d.baked.croissant ?? 0) >= 12 ? Math.ceil(d.clock - OPEN) : 0;
    case 'oven': return st.golden;
    case 'wedding': return d.sales.find((s) => s.kind === 'wedding')?.stars ?? 0;
  }
}
/** Is it over early (a mistake in a no-mistakes run, the goal reached in a race)? */
export function challengeOver(id: ChallengeId, d: DayState): boolean {
  if (d.phase === 'closed') return true;
  if (id === 'perfect') return d.stats.mistakes > 0;
  if (id === 'chain') return d.sales.some((s) => s.stars < 2);
  if (id === 'speed') return (d.baked.croissant ?? 0) >= 12;
  if (id === 'wedding') return d.sales.some((s) => s.kind === 'wedding') || d.specials.some((s) => s.kind === 'wedding' && s.status === 'missed');
  return false;
}

/* ---------- the daily challenge ---------- */

/** A date as YYYY-MM-DD in local time. */
export const dateKey = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
/** A whole number from a string (FNV-1a). */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** Today's challenge: the same kind and the same crowd for everyone on this date. */
export function dailyChallenge(date: string): { id: ChallengeId; seed: number; date: string } {
  const seed = hashString('bakery-bay:' + date);
  const id = CHALLENGES[seed % CHALLENGES.length].id;
  return { id, seed, date };
}
