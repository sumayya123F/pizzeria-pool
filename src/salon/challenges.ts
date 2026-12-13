// Snip Lagoon challenges: short special rounds scored 1 to 3 stars, and a daily challenge that is the same for
// everyone on the same date. Pure logic only (no React).
import { seeded, type Rnd } from '../lib/svg';
import { makeCustomer, type SalonCustomer } from './look';
import { influencerCustomer, weddingParty, type Arrival } from './people';

export type ScoreKind = 'stars' | 'combo' | 'flawless' | 'time';
export interface ChallengeDef {
  id: string; title: string; emoji: string; blurb: string;
  /** salon level needed to play */
  level: number;
  /** the kit you get (customers ask for what this level opens) */
  kit: number;
  score: ScoreKind;
  /** score needed for 1, 2 and 3 stars (for 'time', seconds: less is better) */
  stars: [number, number, number];
  /** a time limit in seconds */
  limit?: number;
  unit: string;
}
export const CHALLENGES: ChallengeDef[] = [
  { id: 'rush', title: 'Rush hour', emoji: '🏃', blurb: 'Six customers pour in at once and keep coming. Earn as many stars as you can in 4 minutes.', level: 3, kit: 2, score: 'stars', stars: [5, 9, 13], limit: 240, unit: 'stars' },
  { id: 'flawless', title: 'No mistakes', emoji: '🎯', blurb: 'One mistake and it’s over! How many customers can you do without a single slip?', level: 3, kit: 3, score: 'flawless', stars: [1, 3, 5], unit: 'customers' },
  { id: 'combo', title: 'Combo streak', emoji: '🔥', blurb: 'Every 2-star-or-better look raises your combo. Stars × combo = points. Don’t break the chain!', level: 3, kit: 3, score: 'combo', stars: [8, 18, 30], unit: 'points' },
  { id: 'speed', title: 'Speed snip', emoji: '⏱️', blurb: 'Three quick wash-and-cuts. Finish fast! Each look under 2 stars adds 90 seconds.', level: 3, kit: 1, score: 'time', stars: [240, 160, 100], unit: 'seconds' },
  { id: 'chain', title: 'Tricky order chain', emoji: '🧩', blurb: 'Four customers with picture orders and lots to do. Read the pictures carefully!', level: 5, kit: 5, score: 'stars', stars: [5, 8, 11], unit: 'stars' },
  { id: 'wedding', title: 'Wedding party', emoji: '💐', blurb: 'The bride and three bridesmaids, all at once, all matching. 7 minutes till the ceremony!', level: 5, kit: 5, score: 'stars', stars: [5, 8, 11], limit: 420, unit: 'stars' },
  { id: 'influencer', title: 'Picky influencers', emoji: '📱', blurb: 'Two influencers with pictures, who want exactly that and nothing extra.', level: 4, kit: 4, score: 'stars', stars: [2, 4, 6], unit: 'stars' },
];
export const CHALLENGE_BY = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<string, ChallengeDef>;

/** The customers in a challenge and when they arrive. Seeded: the same seed gives the same customers. */
export function challengeArrivals(def: ChallengeDef, seed: number): Arrival[] {
  const r: Rnd = seeded(seed);
  const mk = (id: number, o: Parameters<typeof makeCustomer>[3] = {}) => makeCustomer(def.kit, id, r, o);
  switch (def.id) {
    case 'rush': return Array.from({ length: 9 }, (_, i) => ({ at: i < 4 ? 1 : 1 + (i - 3) * 18, c: { ...mk(i + 1, { patience: 1.2 }), rush: true } }));
    case 'flawless': return Array.from({ length: 8 }, (_, i) => ({ at: 1 + i * 25, c: mk(i + 1, { patience: 2 }) }));
    case 'combo': return Array.from({ length: 7 }, (_, i) => ({ at: 1 + i * 22, c: mk(i + 1, { patience: 1.6 }) }));
    case 'speed': return Array.from({ length: 3 }, (_, i) => {
      const c = mk(i + 1, { kid: 0, patience: 4 });
      return { at: 1, c: { ...c, want: { length: c.want.length ?? Math.max(1.5, c.start.length - 2) }, services: ['wash', 'cut'], says: 'Just a quick wash and cut, please. I’m in a hurry!' } as SalonCustomer };
    });
    case 'chain': return Array.from({ length: 4 }, (_, i) => {
      let c = mk(i + 1, { push: 0.35, patience: 3 });
      for (let k = 0; k < 6 && c.services.length < 4; k++) c = mk(i + 1, { push: 0.35, patience: 3 });
      return { at: 1 + i * 30, c: { ...c, picture: true } };
    });
    case 'wedding': return weddingParty(def.kit, 1, 1, r, 4).map((c) => ({ at: 1, c: { ...c, patience: 999, maxPatience: 999 } }));
    case 'influencer': return [1, 2].map((i) => ({ at: 1 + (i - 1) * 40, c: { ...influencerCustomer(def.kit, i, r), id: i, patience: 300, maxPatience: 300 } }));
  }
  return [];
}

/** Seconds added to a speed run for each look under 2 stars. */
export const SPEED_PENALTY = 90;
/** How each customer went, in order. */
export interface RunResult { stars: number; mistakes: number }
/** The challenge's score from the results so far. `elapsed`: seconds taken (for speed runs). */
export function challengeScore(def: ChallengeDef, res: readonly RunResult[], elapsed: number): number {
  switch (def.score) {
    case 'stars': return res.reduce((a, r) => a + r.stars, 0);
    case 'flawless': { let n = 0; for (const r of res) { if (r.mistakes > 0 || r.stars < 2) break; n++; } return n; }
    case 'combo': { let combo = 0, pts = 0; for (const r of res) { if (r.stars >= 2) { combo++; pts += r.stars * combo; } else combo = 0; } return pts; }
    case 'time': return Math.round(elapsed + res.filter((r) => r.stars < 2).length * SPEED_PENALTY);
  }
}
/** Is the run over early? (A mistake in "no mistakes".) */
export const challengeOver = (def: ChallengeDef, res: readonly RunResult[]) => def.score === 'flawless' && res.some((r) => r.mistakes > 0 || r.stars < 2);
export const lowerIsBetter = (def: ChallengeDef) => def.score === 'time';
/** 0 to 3 stars for a score. A time run must finish every customer to count. */
export function challengeStars(def: ChallengeDef, score: number): 0 | 1 | 2 | 3 {
  const [a, b, c] = def.stars;
  if (lowerIsBetter(def)) return score <= c ? 3 : score <= b ? 2 : score <= a ? 1 : 0;
  return score >= c ? 3 : score >= b ? 2 : score >= a ? 1 : 0;
}
export const isBetter = (def: ChallengeDef, score: number, best: number | undefined) => best == null || (lowerIsBetter(def) ? score < best : score > best);

/** The date as YYYY-MM-DD, in local time. */
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** A number from a date: the same for everyone that day. */
export function dateSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** Today's daily challenge: which challenge, and the seed for its customers. Only uses kits from level 3. */
export function dailyChallenge(d: Date): { def: ChallengeDef; seed: number; key: string } {
  const key = dateKey(d);
  const seed = dateSeed('snip-lagoon:' + key);
  const pool = CHALLENGES.filter((c) => c.level <= 3);
  return { def: pool[seed % pool.length], seed, key };
}
