// Sundae Shore challenges: short scripted shifts scored 1–3 stars, with best scores saved, and a daily
// challenge that is the same for everyone on the same date (seeded by the date). Pure logic.
import { seeded, type Rnd } from '../lib/svg';
import { makeItem, patienceFor, pick, randomLook, KID_NAMES, NAMES, type Menu, type Order, type OrderItem } from './orders';
import { freshSave, menuFor, type Served } from './parlour';
import { partyOrder, towerItem } from './shopdays';

export type ChallengeId = 'rush' | 'nodrop' | 'streak' | 'chain' | 'speed' | 'party' | 'tower' | 'meltdown';
export interface ChallengeDef {
  id: ChallengeId; name: string; emoji: string; blurb: string;
  /** what the score counts, e.g. "served" */
  unit: string;
  /** lower scores are better (a time) */
  lower?: boolean;
  /** scores for 1, 2 and 3 stars */
  stars: [number, number, number];
  /** time limit in seconds */
  time?: number;
  /** a mistake (under 2 stars, or a walk-out) ends the run */
  endOnMistake?: boolean;
  /** melting speed */
  melt?: number;
  /** tickets go blank a few seconds after the customer says their order */
  memory?: boolean;
  /** seconds between customers */
  gap: number;
  /** how many can queue */
  queue: number;
  orders: (rnd: Rnd, m: Menu) => Order[];
}

/** Everything open, every classic flavour: the same kitchen for everyone. */
export const CHALLENGE_MENU: Menu = menuFor({ ...freshSave(), day: 8 });

let cid = 0;
const id = (p: string) => `${p}${++cid}`;
function order(rnd: Rnd, m: Menu, kinds: OrderItem['kind'][], hard: number, kid = false): Order {
  const items = kinds.map((k) => makeItem(k as never, m, rnd, id('ci'), hard));
  return { id: id('co'), name: pick(kid ? KID_NAMES : NAMES, rnd), look: randomLook(rnd), who: kid ? 'kid' : 'adult', items, patience: patienceFor(items, 3, kid) };
}
const mixed = (rnd: Rnd, m: Menu, n: number, hard: number, two = 0.3) => Array.from({ length: n }, (_, i) => {
  const k = pick(m.stations, rnd);
  return order(rnd, m, rnd() < two && i > 1 ? [k, pick(m.stations, rnd)] : [k], hard);
});

export const CHALLENGES: ChallengeDef[] = [
  { id: 'rush', name: 'Rush Hour', emoji: '⏱️', blurb: 'The ferry just docked! Serve as many as you can (2 stars or better) in 2 minutes.', unit: 'served', stars: [3, 5, 7], time: 120, gap: 5, queue: 5,
    orders: (rnd, m) => mixed(rnd, { ...m, stations: m.stations.filter((s) => s !== 'shake' && s !== 'sundae') }, 12, 0.2, 0) },
  { id: 'nodrop', name: 'Not a Drop', emoji: '🎯', blurb: 'No mistakes allowed. One order under 2 stars and it’s over.', unit: 'in a row', stars: [3, 5, 8], endOnMistake: true, gap: 8, queue: 3,
    orders: (rnd, m) => mixed(rnd, m, 8, 0.45) },
  { id: 'streak', name: 'Combo Streak', emoji: '🔥', blurb: 'Chain perfect 3-star orders. Your best combo is your score.', unit: 'combo', stars: [2, 4, 6], gap: 8, queue: 3,
    orders: (rnd, m) => mixed(rnd, m, 8, 0.35, 0.15) },
  { id: 'chain', name: 'Memory Chain', emoji: '🧠', blurb: 'Listen carefully: each ticket goes blank after 6 seconds. Remember the order!', unit: 'stars', stars: [7, 11, 14], memory: true, gap: 10, queue: 2,
    orders: (rnd, m) => mixed(rnd, m, 5, 0.6, 0.4) },
  { id: 'speed', name: 'Speed Scoop', emoji: '🏁', blurb: 'Five cones, as fast as you can. Every walk-out or bad cone adds 20 seconds.', unit: 's', lower: true, stars: [150, 105, 75], gap: 2, queue: 5,
    orders: (rnd, m) => Array.from({ length: 5 }, () => order(rnd, m, ['scoop'], 0.3)) },
  { id: 'party', name: 'Party of Twelve', emoji: '🎈', blurb: 'A birthday party wants twelve cones, all at once. Keep them neat!', unit: '%', stars: [55, 72, 88], gap: 1, queue: 1,
    orders: (rnd, m) => [partyOrder(m, rnd, id('party'))] },
  { id: 'tower', name: 'Sundae Tower', emoji: '🗼', blurb: 'Build a seven-layer sundae tower, every layer in the right place.', unit: '%', stars: [55, 72, 88], gap: 1, queue: 1,
    orders: (rnd, m) => [{ id: id('co'), name: pick(NAMES, rnd), look: randomLook(rnd), who: 'adult', items: [towerItem(m, rnd, id('ci'), 7)], patience: 240, big: 'tower' }] },
  { id: 'meltdown', name: 'Meltdown', emoji: '🥵', blurb: 'It’s 40 degrees! Everything melts three times as fast. Serve before it drips.', unit: 'stars', stars: [8, 12, 16], melt: 3, gap: 7, queue: 3,
    orders: (rnd, m) => mixed(rnd, m, 6, 0.4, 0.5) },
];
export const CHALLENGE_BY = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<ChallengeId, ChallengeDef>;

/* ---------- scoring ---------- */

export interface RunSummary { served: Served[]; secs: number; bestCombo: number }
/** The score for a finished run. */
export function scoreRun(def: ChallengeDef, r: RunSummary): number {
  const real = r.served.filter((x) => !x.walked);
  switch (def.id) {
    case 'rush': return real.filter((x) => x.stars >= 2).length;
    case 'nodrop': { let n = 0; for (const x of r.served) { if (x.walked || x.stars < 2) break; n++; } return n; }
    case 'streak': return r.bestCombo;
    case 'chain': case 'meltdown': return real.reduce((a, x) => a + x.stars, 0);
    case 'speed': return Math.round(r.secs + r.served.filter((x) => x.walked || x.stars < 2).length * 20);
    case 'party': case 'tower': return real.length ? Math.round(real[0].score * 100) : 0;
  }
}
/** Stars (0–3) for a score. */
export function starsForScore(def: ChallengeDef, score: number): 0 | 1 | 2 | 3 {
  const ok = (t: number) => (def.lower ? score <= t : score >= t);
  return ok(def.stars[2]) ? 3 : ok(def.stars[1]) ? 2 : ok(def.stars[0]) ? 1 : 0;
}
/** Is `a` a better score than `b`? */
export const better = (def: ChallengeDef, a: number, b: number | undefined) => b === undefined || (def.lower ? a < b : a > b);
/** The longest run of 3-star orders. */
export function bestCombo(served: readonly Served[]): number {
  let best = 0, run = 0;
  for (const x of served) { run = !x.walked && x.stars === 3 ? run + 1 : 0; best = Math.max(best, run); }
  return best;
}

/* ---------- the daily challenge ---------- */

/** "YYYY-MM-DD" in local time. */
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** A number from a date key: the same for everyone on that day. */
export const dateSeed = (key: string) => [...key].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7);
/** Today's challenge and its orders: the same for everyone who plays on that date. */
export function dailyChallenge(key: string): { def: ChallengeDef; orders: Order[] } {
  const seed = dateSeed(key);
  const def = CHALLENGES[Math.abs(seed) % CHALLENGES.length];
  return { def, orders: def.orders(seeded(seed), CHALLENGE_MENU) };
}
/** XP for a challenge: a little for playing, more for each new star. */
export const challengeXp = (stars: number, before: number) => 5 + Math.max(0, stars - before) * 20;
