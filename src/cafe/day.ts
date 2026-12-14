// Latte Lagoon: a day at the café (or a challenge). Who comes when, the rush hour, waiting and walking out,
// chores and the machine breaking down, supplies running low, and the day's results. Pure logic only.
import { seeded, type Rnd } from '../lib/svg';
import {
  DRINKS, FOODS, REGULARS, eventOn, levelOf, levelPerks, makeOrder, regularOrder, specialOn, stepsFor,
  type CafeEvent, type CafeOrder, type DrinkId, type OrderCtx, type Season, type StepId,
} from './menu';
import type { Made } from './grade';
import { awardStickers, type Sticker } from './progress';
import type { CafeSave, SupplyId } from './save';

export type ChoreId = 'tables' | 'spill' | 'bin' | 'cups';
export const CHORES: Record<ChoreId, { name: string; emoji: string; how: string }> = {
  tables: { name: 'Wipe the tables', emoji: '🧽', how: 'Tap every crumb to wipe it away.' },
  spill: { name: 'Mop up a spill', emoji: '💧', how: 'Tap every puddle to mop it up.' },
  bin: { name: 'Empty the coffee grounds', emoji: '🗑️', how: 'Tap every puck of old coffee to knock it out.' },
  cups: { name: 'Wash the mugs', emoji: '🫧', how: 'Tap every dirty mug to wash it.' },
};
export type BreakId = 'grinder' | 'wand';
export const BREAKS: Record<BreakId, { name: string; emoji: string; blocks: StepId[] }> = {
  grinder: { name: 'The grinder jammed!', emoji: '⚙️', blocks: ['grind'] },
  wand: { name: 'The steam wand is blocked!', emoji: '♨️', blocks: ['milk'] },
};

export interface Served {
  id: number; name: string; stars: number; pay: number; tip: number; waste: number;
  left?: boolean; regular?: string; remembered?: boolean; critic?: boolean; group?: number; kind?: DrinkId;
}
export interface Session {
  mode: 'day' | 'challenge';
  challenge?: string;
  t: number;
  /** a challenge's time limit, in seconds */
  limit: number | null;
  /** who's still to come, by arrival time */
  arrivals: { at: number; order: CafeOrder }[];
  queue: CafeOrder[];
  queueMax: number;
  counter: { order: CafeOrder; since: number; peeked: boolean } | null;
  served: Served[];
  chores: { id: number; kind: ChoreId }[];
  choreAt: number[];
  breakAt: number | null;
  broken: BreakId | null;
  rush: [number, number] | null;
  rushWalkouts: number;
  stock: Record<SupplyId, number>;
  choresDone: number; fixes: number;
  streak: number; bestStreak: number;
  special: DrinkId | null; event: CafeEvent | null; season: Season;
  /** a "no mistakes" challenge ends at the first slip */
  failed: boolean;
}

/** How long someone at the counter is happy to wait for their order: longer for bigger orders. */
export const counterTime = (o: CafeOrder) => 30 + stepsFor(o).length * 9;

export interface DayPlan { ctx: OrderCtx; count: number; rushSize: number }
export function planFor(save: CafeSave, season: Season, extra = 0): DayPlan {
  const level = levelOf(save.xp).n, perks = levelPerks(level), event = eventOn(save.day);
  const ctx: OrderCtx = { level, upgrades: save.upgrades, season, special: specialOn(save.day, level), event, progress: 0, day: save.day };
  return { ctx, count: Math.max(3, perks.customers + (event?.extra ?? 0) + Math.min(2, Math.floor(save.day / 8)) + extra), rushSize: 3 + (level >= 4 ? 1 : 0) + (event ? 1 : 0) };
}

const emptyStock = (): Record<SupplyId, number> => ({ beans: 99, milk: 99, oat: 99, cups: 99, choc: 99, tea: 99, fruit: 99, bread: 99, pastries: 99 });
const base = (o: Partial<Session>): Session => ({
  mode: 'day', t: 0, limit: null, arrivals: [], queue: [], queueMax: 3, counter: null, served: [], chores: [], choreAt: [], breakAt: null, broken: null,
  rush: null, rushWalkouts: 0, stock: emptyStock(), choresDone: 0, fixes: 0, streak: 0, bestStreak: 0, special: null, event: null, season: 'summer', failed: false, ...o,
});

/** The day's customers, rush hour, chores and breakdown. */
/** `extra`: more (or fewer) customers today (the town's weather). */
export function startDay(save: CafeSave, season: Season, r: Rnd, extra = 0): Session {
  const { ctx, count, rushSize } = planFor(save, season, extra);
  const perks = levelPerks(ctx.level);
  const pm = save.upgrades.includes('stools') ? 1.2 : 1;
  const arrivals: Session['arrivals'] = [];
  const rushFrom = Math.max(2, Math.floor(count * 0.4));
  let at = 2, id = 1, group = 1;
  let rush: [number, number] | null = null;
  for (let i = 0; i < count; i++) {
    const c: OrderCtx = { ...ctx, progress: i / Math.max(1, count - 1) };
    if (i === rushFrom) {
      // rush hour: a bunch of people at once
      const from = at;
      for (let k = 0; k < rushSize; k++) { arrivals.push({ at, order: makeOrder(c, id++, r, { patienceMult: pm * 1.25 }) }); at += 2; }
      rush = [from, at + 40];
      at += 28;
      continue;
    }
    const groupChance = ctx.event ? ctx.event.groups : ctx.level >= 2 ? 0.12 : 0;
    if (r() < groupChance) {
      const n = ctx.level >= 5 || ctx.event ? 3 : 2, g = group++;
      for (let k = 0; k < n; k++) arrivals.push({ at, order: makeOrder(c, id++, r, { patienceMult: pm * 1.2, group: g, kid: k > 0 && r() < 0.5 }) });
    } else arrivals.push({ at, order: makeOrder(c, id++, r, { patienceMult: pm }) });
    at += Math.max(8, 18 - Math.min(6, save.day * 0.5) - ctx.level * 0.6 + r() * 8);
  }
  // regulars: Captain Marlow on day 1, then a couple of the ones you've unlocked
  const open = REGULARS.filter((x) => x.level <= ctx.level);
  const first = save.day === 1 ? open[0] : open[Math.floor(r() * open.length) % open.length];
  const regs = [first, ...open.filter((x) => x !== first && save.day > 1 && r() < 0.35)].filter(Boolean).slice(0, 2);
  for (const reg of regs) {
    const visits = save.regulars[reg.id]?.visits ?? 0;
    const k = Math.min(arrivals.length, 1 + Math.floor(r() * Math.max(1, arrivals.length - 1)));
    arrivals.splice(k, 0, { at: arrivals[Math.max(0, k - 1)]?.at ?? 2, order: regularOrder(reg, visits, id++, r, Math.round(95 * pm)) });
  }
  if (perks.critic && r() < 0.4) {
    const k = Math.floor(arrivals.length * (0.3 + r() * 0.5));
    arrivals.splice(k, 0, { at: arrivals[k]?.at ?? at, order: makeOrder({ ...ctx, progress: 0.8 }, id++, r, { critic: true }) });
  }
  arrivals.sort((a, b) => a.at - b.at);
  const end = arrivals.length ? arrivals[arrivals.length - 1].at : 60;
  const choreAt = [Math.round(end * 0.25), Math.round(end * 0.6)].concat(ctx.level >= 3 ? [Math.round(end * 0.85)] : []);
  const breakChance = (save.day === 2 ? 1 : save.day === 1 ? 0 : 0.6) * (save.upgrades.includes('service') ? 0.5 : 1);
  const breakAt = r() < breakChance ? Math.round(end * (0.3 + r() * 0.4)) : null;
  return base({ arrivals, queueMax: perks.queue, choreAt, breakAt, rush, stock: { ...save.supplies }, special: ctx.special, event: ctx.event, season });
}

export interface TickNews { arrived: number; left: CafeOrder[]; chore: boolean; broke: BreakId | null; rushStart: boolean }
/** One second passes. */
export function tick(s: Session, r: Rnd): { s: Session; news: TickNews } {
  const t = s.t + 1;
  const news: TickNews = { arrived: 0, left: [], chore: false, broke: null, rushStart: !!s.rush && s.rush[0] === t };
  const drain = s.chores.length ? 1.5 : 1;
  let queue = s.queue.map((o) => ({ ...o, patience: o.patience - drain }));
  const served = [...s.served];
  let { streak, rushWalkouts } = s;
  for (const o of queue.filter((x) => x.patience <= 0)) {
    news.left.push(o);
    served.push({ id: o.id, name: o.name, stars: 0, pay: 0, tip: 0, waste: 0, left: true, regular: o.regular, critic: o.critic, group: o.group });
    streak = 0;
    if (s.rush && t >= s.rush[0] && t <= s.rush[1]) rushWalkouts++;
  }
  queue = queue.filter((x) => x.patience > 0);
  const arrivals = [...s.arrivals];
  while (arrivals.length && arrivals[0].at <= t && queue.length < s.queueMax) { queue.push(arrivals.shift()!.order); news.arrived++; }
  let { choreAt, chores, broken, breakAt } = s;
  if (choreAt.length && t >= choreAt[0]) {
    const kinds = Object.keys(CHORES) as ChoreId[];
    chores = [...chores, { id: t, kind: kinds[Math.floor(r() * kinds.length) % kinds.length] }];
    choreAt = choreAt.slice(1);
    news.chore = true;
  }
  if (breakAt != null && t >= breakAt && !broken) { broken = r() < 0.5 ? 'grinder' : 'wand'; breakAt = null; news.broke = broken; }
  return { s: { ...s, t, queue, arrivals, served, streak, rushWalkouts, choreAt, chores, broken, breakAt }, news };
}

export const inRush = (s: Session) => !!s.rush && s.t >= s.rush[0] && s.t <= s.rush[1];
export function isOver(s: Session): boolean {
  if (s.mode === 'challenge' && (s.failed || (s.limit != null && s.t >= s.limit))) return true;
  return !s.arrivals.length && !s.queue.length && !s.counter;
}

export function takeOrder(s: Session, id: number): Session {
  const o = s.queue.find((x) => x.id === id);
  if (!o || s.counter) return s;
  return { ...s, queue: s.queue.filter((x) => x.id !== id), counter: { order: o, since: s.t, peeked: false } };
}
/** Hand the order over. */
export function serveCounter(s: Session, g: { stars: number; pay: number; tip: number; waste: number; remembered?: boolean }): Session {
  if (!s.counter) return s;
  const o = s.counter.order;
  const streak = g.stars === 3 ? s.streak + 1 : 0;
  const failed = s.challenge === 'perfect' && g.stars < 3;
  return {
    ...s, counter: null, streak, bestStreak: Math.max(s.bestStreak, streak), failed: s.failed || failed,
    served: [...s.served, { id: o.id, name: o.name, stars: g.stars, pay: g.pay, tip: g.tip, waste: g.waste, regular: o.regular, remembered: g.remembered, critic: o.critic, group: o.group, kind: o.drink.kind }],
  };
}
export const doChore = (s: Session, id: number): Session => ({ ...s, chores: s.chores.filter((c) => c.id !== id), choresDone: s.choresDone + 1 });
export const fixMachine = (s: Session): Session => (s.broken ? { ...s, broken: null, fixes: s.fixes + 1 } : s);
export const blocked = (s: Session, step: StepId) => !!s.broken && BREAKS[s.broken].blocks.includes(step);

/** Use some supplies; null if there isn't enough. */
export function useStock(s: Session, id: SupplyId, n = 1): Session | null {
  if (s.mode === 'challenge') return s;
  if ((s.stock[id] ?? 0) < n) return null;
  return { ...s, stock: { ...s.stock, [id]: s.stock[id] - n } };
}
/** What a step needs from the cupboard. */
export function supplyFor(step: StepId, m: Made, o: CafeOrder): SupplyId | null {
  if (step === 'grind') return 'beans';
  if (step === 'milk') return m.milk?.kind === 'oat' ? 'oat' : m.milk?.kind === 'whole' ? 'milk' : null;
  if (step === 'tea') return 'tea';
  if (step === 'blend') return 'fruit';
  if (step === 'cup') return m.cup?.toGo ? 'cups' : null;
  if (step === 'extras') return o.drink.kind === 'hotchoc' && m.choc ? 'choc' : null;
  if (step === 'food') return m.food ? FOODS[m.food.item].supply : null;
  return null;
}
/** Supplies that will run out soon (fewer than 3 left). */
export const lowStock = (stock: Record<SupplyId, number>) => (Object.keys(stock) as SupplyId[]).filter((k) => stock[k] < 3);

/* ---------- the end of the day ---------- */

export interface DaySummary {
  served: number; walkouts: number; perfect: number; avgStars: number; pay: number; tips: number; waste: number; total: number;
  /** 1..3 for the whole day */
  dayStars: number; rushSurvived: boolean; families: number; chores: number; fixes: number;
}
export function summarise(s: Session): DaySummary {
  const got = s.served.filter((x) => !x.left);
  const pay = got.reduce((a, x) => a + x.pay, 0), tips = got.reduce((a, x) => a + x.tip, 0), waste = s.served.reduce((a, x) => a + x.waste, 0);
  const avg = got.length ? got.reduce((a, x) => a + x.stars, 0) / got.length : 0;
  const walkouts = s.served.length - got.length;
  const groups = new Map<number, Served[]>();
  for (const x of s.served) if (x.group) groups.set(x.group, [...(groups.get(x.group) ?? []), x]);
  const families = [...groups.values()].filter((g) => g.length >= 2 && g.every((x) => !x.left && x.stars >= 2)).length;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const dayStars = !got.length ? 0 : avg >= 2.6 && walkouts === 0 ? 3 : avg >= 2 && walkouts <= 1 ? 2 : 1;
  return {
    served: got.length, walkouts, perfect: got.filter((x) => x.stars === 3).length, avgStars: Math.round(avg * 10) / 10, pay: r2(pay), tips: r2(tips), waste: r2(waste),
    total: r2(Math.max(0, pay + tips - waste)), dayStars, rushSurvived: !!s.rush && s.t > s.rush[1] - 20 && s.rushWalkouts === 0, families, chores: s.choresDone, fixes: s.fixes,
  };
}
/** Close up: tomorrow comes (if you played the whole day), supplies left over go back in the cupboard. */
export function closeDay(save: CafeSave, s: Session, finished: boolean): { save: CafeSave; sum: DaySummary; got: Sticker[] } {
  const sum = summarise(s);
  const next: CafeSave = {
    ...save,
    day: finished ? save.day + 1 : save.day,
    best: Math.max(save.best, sum.total),
    earned: Math.round((save.earned + sum.total) * 100) / 100,
    supplies: { ...s.stock },
    stats: {
      ...save.stats, rushes: save.stats.rushes + (finished && sum.rushSurvived ? 1 : 0), chores: save.stats.chores + sum.chores, fixes: save.stats.fixes + sum.fixes,
      families: save.stats.families + sum.families, events: save.stats.events + (finished && s.event ? 1 : 0), bestDayTotal: Math.max(save.stats.bestDayTotal, sum.total),
    },
  };
  const { save: out, got } = awardStickers(next);
  return { save: out, sum, got };
}

/* ---------- challenges ---------- */

export interface Challenge { id: string; name: string; emoji: string; blurb: string; limit: number | null; unit: string; stars: [number, number, number]; lower?: boolean }
export const CHALLENGES: Challenge[] = [
  { id: 'rush', name: 'Morning rush', emoji: '⏱️', blurb: 'Serve as many good orders (2+ stars) as you can in 3 minutes.', limit: 180, unit: 'orders', stars: [2, 4, 6] },
  { id: 'perfect', name: 'No mistakes', emoji: '🎯', blurb: 'Three-star orders only. One slip and it’s over.', limit: null, unit: 'perfect', stars: [2, 4, 6] },
  { id: 'combo', name: 'Combo streak', emoji: '🔥', blurb: 'Your longest run of three-star orders in 4 minutes.', limit: 240, unit: 'in a row', stars: [2, 3, 5] },
  { id: 'chain', name: 'Tricky chain', emoji: '🧩', blurb: 'Four fussy orders in a row, full of extras. Score every star.', limit: null, unit: 'stars', stars: [6, 9, 11] },
  { id: 'speed', name: 'Speed run', emoji: '⚡', blurb: 'Three drinks, as fast as you can (2 stars or more each, or +20 s).', limit: null, unit: 'seconds', stars: [120, 75, 50], lower: true },
  { id: 'regatta', name: 'Regatta crew', emoji: '⛵', blurb: 'A whole boat crew walks in at once. Earn as much as you can in 4 minutes.', limit: 240, unit: 'dollars', stars: [10, 17, 23] },
  { id: 'gallery', name: 'Art gallery', emoji: '🖼️', blurb: 'A heart, a leaf and a tulip. Your average latte art score.', limit: null, unit: '% art', stars: [50, 70, 85] },
];
export const CHALLENGE_BY = Object.fromEntries(CHALLENGES.map((c) => [c.id, c])) as Record<string, Challenge>;
export const DAILY_POOL = ['rush', 'combo', 'chain', 'regatta', 'gallery', 'speed'];

/** The same number for everyone on the same date. */
export function dailySeed(d: Date): number {
  const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  let h = 2166136261;
  for (const ch of 'latte-lagoon:' + key) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dailyChallenge = (d: Date) => { const seed = dailySeed(d); return { id: DAILY_POOL[seed % DAILY_POOL.length], seed }; };

/** A challenge's customers. The menu is fixed (level 4, no upgrades) so the daily is the same for everyone. */
export function startChallenge(id: string, seed: number, season: Season): Session {
  const r = seeded(seed);
  const ctx: OrderCtx = { level: 4, upgrades: [], season, special: null, event: null, progress: 0.3, day: 4 };
  const c = CHALLENGE_BY[id] ?? CHALLENGES[0];
  const arrivals: Session['arrivals'] = [];
  let nid = 1;
  const add = (at: number, o: CafeOrder) => arrivals.push({ at, order: { ...o, patience: 200, maxPatience: 200 } });
  if (id === 'gallery') {
    for (const [i, art] of (['heart', 'leaf', 'tulip'] as const).entries()) {
      const o = makeOrder({ ...ctx, level: 1 }, nid++, r);
      o.drink = { kind: 'latte', size: 'M', milk: 'whole', shots: 1, syrup: null, toppings: [], art };
      o.food = null; o.says = `Could I have a medium latte with ${art === 'heart' ? 'a heart' : art === 'leaf' ? 'a leaf' : 'a tulip'} on top, please?`;
      add(1 + i, o);
    }
  } else if (id === 'chain') {
    for (let i = 0; i < 4; i++) add(1 + i, makeOrder({ ...ctx, progress: 1, day: 30 }, nid++, r));
  } else if (id === 'speed') {
    for (let i = 0; i < 3; i++) add(1, makeOrder({ ...ctx, level: 1, progress: 0 }, nid++, r));
  } else if (id === 'regatta') {
    const ev = { id: 'regatta', name: 'Regatta', emoji: '⛵', blurb: '', drinks: ['espresso', 'cappuccino', 'hotchoc'] as DrinkId[], extra: 0, tipMult: 1.3, groups: 0, looks: ['#FFFFFF', '#3B6FB6'] };
    for (let i = 0; i < 6; i++) add(1, makeOrder({ ...ctx, level: 2, event: ev }, nid++, r));
  } else {
    // rush, perfect, combo: a steady stream
    const n = id === 'perfect' ? 7 : 12;
    for (let i = 0; i < n; i++) add(1 + i * (id === 'perfect' ? 3 : 14), makeOrder({ ...ctx, level: id === 'perfect' ? 2 : 3, progress: i / n }, nid++, r));
  }
  return base({ mode: 'challenge', challenge: id, limit: c.limit, arrivals, queueMax: 4, season });
}

/** A challenge's score from its session (and the art scores of the gallery). */
export function challengeScore(id: string, s: Session, arts: number[] = []): number {
  const got = s.served.filter((x) => !x.left);
  switch (id) {
    case 'rush': return got.filter((x) => x.stars >= 2).length;
    case 'perfect': return got.filter((x) => x.stars === 3).length;
    case 'combo': return s.bestStreak;
    case 'chain': return got.reduce((a, x) => a + x.stars, 0);
    case 'speed': return got.length < 3 ? 999 : s.t + got.filter((x) => x.stars < 2).length * 20;
    case 'regatta': return Math.round(got.reduce((a, x) => a + x.pay + x.tip, 0));
    case 'gallery': return arts.length ? Math.round((arts.reduce((a, x) => a + x, 0) / 3) * 100) : 0;
    default: return 0;
  }
}
export function starsFor(id: string, score: number): number {
  const c = CHALLENGE_BY[id];
  if (!c) return 0;
  return c.stars.filter((x) => (c.lower ? score <= x : score >= x)).length;
}
const better = (id: string, a: number, b: number) => (CHALLENGE_BY[id]?.lower ? a < b : a > b);
/** Keep a challenge's best (and the daily's, by date). */
export function recordChallenge(save: CafeSave, id: string, score: number, daily: string | null): CafeSave {
  const stars = starsFor(id, score);
  const keep = (old: { best: number; stars: number } | undefined) => (!old || better(id, score, old.best) ? { best: score, stars: Math.max(stars, old?.stars ?? 0) } : { ...old, stars: Math.max(old.stars, stars) });
  const next: CafeSave = daily
    ? { ...save, daily: { ...save.daily, [daily]: keep(save.daily[daily]) }, stats: { ...save.stats, dailies: save.stats.dailies + 1 } }
    : { ...save, challenges: { ...save.challenges, [id]: keep(save.challenges[id]) } };
  const total = Object.values(next.challenges).reduce((a, c) => a + c.stars, 0);
  return { ...next, stats: { ...next.stats, challengeStars: total } };
}
export const drinkName = (k: DrinkId) => DRINKS[k].name;
