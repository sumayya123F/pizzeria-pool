// Sundae Shore: how you grow. XP and parlour levels (each one unlocks something), stats, stickers, the
// collection of everything you've served, regulars' hearts and stories, and folding each served order or
// finished day into the save. Pure logic.
import { FLAVOURS, SERVE_STATIONS } from './data';
import { ICE_REGULARS, type Order } from './orders';
import type { IceSave } from './parlour';
import { DECOR, PIER_SET, addReview, flavoursIn, makeReview, type EventId } from './shopdays';

/* ---------- levels ---------- */

export interface IceLevel { n: number; name: string; xp: number; unlock: string }
export const LEVELS: IceLevel[] = [
  { n: 1, name: 'Beach Cart', xp: 0, unlock: 'A cart, a cooler and a dream.' },
  { n: 2, name: 'Pier Kiosk', xp: 60, unlock: 'Honeycomb Crunch flavour · a 4th spot in the queue · the sunset awning and fairy lights.' },
  { n: 3, name: 'Seaside Favourite', xp: 160, unlock: 'The food critic visits · the Pier decor set · tips 10% bigger.' },
  { n: 4, name: 'Boardwalk Gem', xp: 300, unlock: 'Sundae towers on ordinary days (big pay, harder orders).' },
  { n: 5, name: 'Promenade Parlour', xp: 480, unlock: 'Cookie Dough flavour · 2 more customers a day.' },
  { n: 6, name: 'Sunset Scoopery', xp: 700, unlock: 'Cool box: ice cream melts 25% slower · a 5th spot in the queue.' },
  { n: 7, name: 'Ocean Star', xp: 960, unlock: 'Lighthouse Swirl flavour · the Night lanterns awning · tips 20% bigger.' },
  { n: 8, name: 'Sundae Legend', xp: 1280, unlock: 'The Golden awning. You made it!' },
];
export function levelOf(xp: number): IceLevel {
  let l = LEVELS[0];
  for (const x of LEVELS) if (xp >= x.xp) l = x;
  return l;
}
export const nextLevel = (xp: number): IceLevel | null => LEVELS.find((l) => l.xp > xp) ?? null;
/** 0–1 of the way to the next level. */
export function levelProgress(xp: number): number {
  const a = levelOf(xp), b = nextLevel(xp);
  return b ? (xp - a.xp) / (b.xp - a.xp) : 1;
}
/** What a level gives you. */
export const levelPerks = (n: number) => ({
  queue: 3 + (n >= 2 ? 1 : 0) + (n >= 6 ? 1 : 0),
  tipMult: 1 + (n >= 3 ? 0.1 : 0) + (n >= 7 ? 0.1 : 0),
  extraCustomers: n >= 5 ? 2 : 0,
  meltMult: n >= 6 ? 0.75 : 1,
  critic: n >= 3,
  towers: n >= 4,
  flavours: FLAVOURS.filter((f) => f.level && f.level <= n).map((f) => f.id),
});

/** XP for one served order: stars, size, and bonuses for the hard stuff. */
export function xpForServe(o: { stars: number; items: number; remembered?: boolean; critic?: boolean; big?: boolean }): number {
  if (o.stars <= 0) return 0;
  return o.stars * 4 + Math.min(12, o.items) * 2 + (o.remembered ? 5 : 0) + (o.critic && o.stars === 3 ? 10 : 0) + (o.big && o.stars >= 2 ? 15 : 0);
}
/** XP for finishing a day: more for a good one. */
export const xpForDay = (stars: number, walked: number) => 10 + stars * 5 + (walked === 0 ? 5 : 0);

/* ---------- stats ---------- */

export interface IceStats {
  served: number; perfect: number; streak: number; bestStreak: number; days: number; earned: number; items: number;
  rushes: number; critics3: number; parties: number; towers: number; heatDays: number; fixes: number; sweeps: number;
  usuals: number; fans: number; noDripDays: number; vanTrips: number; challenges3: number; dailies: number; specials: number; walked: number;
}
export const emptyStats = (): IceStats => ({
  served: 0, perfect: 0, streak: 0, bestStreak: 0, days: 0, earned: 0, items: 0, rushes: 0, critics3: 0, parties: 0, towers: 0, heatDays: 0, fixes: 0, sweeps: 0,
  usuals: 0, fans: 0, noDripDays: 0, vanTrips: 0, challenges3: 0, dailies: 0, specials: 0, walked: 0,
});

/* ---------- the collection ---------- */

/** Everything you can collect: every flavour served, every kind of treat, and the special ones. */
export interface CollectEntry { id: string; name: string; group: 'flavour' | 'treat' | 'special' }
export const SPECIAL_TREATS: CollectEntry[] = [
  { id: 'x:split', name: 'Banana split', group: 'special' },
  { id: 'x:tower', name: 'Sundae tower', group: 'special' },
  { id: 'x:party', name: 'Party of twelve', group: 'special' },
  { id: 'x:critic', name: 'The critic’s order', group: 'special' },
];
const TREAT_NAME: Record<string, string> = { scoop: 'Scooped cone', swirl: 'Soft swirl', sauce: 'Sauced dish', dip: 'Dipped cone', sundae: 'Sundae', shake: 'Milkshake', lolly: 'Ice lolly' };
export const COLLECTION: CollectEntry[] = [
  ...FLAVOURS.map((f) => ({ id: 'f:' + f.id, name: f.name, group: 'flavour' as const })),
  ...SERVE_STATIONS.map((k) => ({ id: 'k:' + k, name: TREAT_NAME[k] ?? k, group: 'treat' as const })),
  ...SPECIAL_TREATS,
];
/** The collection keys an order adds (only items made well enough count). */
export function collectFrom(o: Order, scores: readonly number[]): string[] {
  const out = new Set<string>();
  o.items.forEach((it, i) => {
    if ((scores[i] ?? 0) < 0.45) return;
    out.add('k:' + it.kind);
    for (const f of flavoursIn(it)) out.add('f:' + f);
    if (it.kind === 'sundae' && it.style === 'split') out.add('x:split');
  });
  if (o.big === 'tower' && Math.min(...scores) >= 0.45) out.add('x:tower');
  if (o.big === 'party' && scores.every((s) => s >= 0.45)) out.add('x:party');
  if (o.critic && scores.every((s) => s >= 0.45)) out.add('x:critic');
  return [...out];
}

/* ---------- regulars: hearts and stories ---------- */

export const MAX_HEARTS = 5;
/** A great visit wins a heart; a bad one (or walking out) loses one. */
export const nextHearts = (h: number, stars: number, walked: boolean) => Math.max(0, Math.min(MAX_HEARTS, h + (walked || stars <= 1 ? -1 : stars === 3 ? 1 : 0)));
/** Bonus for remembering a regular's usual without peeking. */
export const REMEMBER_BONUS = 2;
/** Each heart makes a regular tip 10% more. */
export const heartTip = (h: number) => 1 + h * 0.1;

/** Chapters of each regular's story, told a bit more on each visit (visits needed, then the line). */
export const STORIES: Record<string, [number, string][]> = {
  pearl: [[1, 'Granny Pearl has walked her dog Biscuit down this pier every afternoon for forty years.'], [3, 'She ran this very parlour when she was young. “The freezer was a box of ice back then!”'], [5, 'She brought her old scoop to show you: silver, worn smooth.'], [8, 'She gave you the old scoop. “It belongs behind this counter, dearie.”']],
  jo: [[1, 'Surfer Jo is training for the big Shore Cup surf contest.'], [3, 'Jo wiped out on the big wave. Ice cream helps.'], [5, 'Jo made the final! The whole pier is cheering.'], [8, 'Jo won the Shore Cup and named the winning wave “The Twist” after the usual.']],
  bloom: [[1, 'Mr Bloom sells flowers by the pier gates.'], [3, 'He is growing a rose the exact pink of strawberry sauce.'], [5, 'The rose won a ribbon at the town show!'], [8, 'Now there is a little vase of those roses on your counter, every Friday.']],
  finn: [[1, 'Little Finn saves pocket money for one lolly a week.'], [3, 'Finn lost a tooth on a lolly stick. Worth it, says Finn.'], [5, 'Finn drew you a picture of the parlour. You are the one with the biggest smile.'], [8, 'Finn wants to run an ice cream parlour when grown up. “Just like yours!”']],
  dee: [[1, 'Coach Dee runs the beach volleyball team.'], [3, 'The team has lost three games in a row. Shakes for everyone.'], [5, 'They won! Coach Dee says the shakes did it.'], [8, 'The team now wears pink shirts with a little cone on the back.']],
  sam: [[1, 'Lifeguard Sam has five minutes for a break. Exactly five.'], [3, 'Sam rescued a lost beach ball and a very surprised seagull today.'], [5, 'Sam is teaching the kids to swim on Saturdays.'], [8, 'Sam put up a sign on the tower: “Best ice cream: end of the pier.”']],
  nell: [[1, 'Captain Nell sails the little ferry out to Gull Island.'], [3, 'The ferry engine coughed all morning. “She needs caramel, like me.”'], [5, 'Nell takes tubs of your ice cream to the island café now.'], [8, 'Nell renamed the ferry. It’s called the “Sundae Shore” now.']],
};
/** The chapters you've heard so far. */
export const storySoFar = (id: string, visits: number) => (STORIES[id] ?? []).filter(([at]) => visits >= at).map(([, t]) => t);
/** A new chapter starts on exactly this visit? */
export const newChapter = (id: string, visits: number) => (STORIES[id] ?? []).find(([at]) => at === visits)?.[1];

/* ---------- stickers ---------- */

export interface StickerView { stats: IceStats; level: number; collection: readonly string[]; hearts: Record<string, number>; decor: readonly string[]; inventions: number }
export interface Sticker { id: string; emoji: string; title: string; desc: string; test: (v: StickerView) => boolean }
const has = (v: StickerView, k: string) => v.collection.includes(k);
export const STICKERS: Sticker[] = [
  { id: 'first', emoji: '🍦', title: 'First cone', desc: 'Serve your first customer.', test: (v) => v.stats.served >= 1 },
  { id: 'perfect', emoji: '⭐', title: 'Picture perfect', desc: 'Serve a 3-star order.', test: (v) => v.stats.perfect >= 1 },
  { id: 'perfect-25', emoji: '🌟', title: 'Star scooper', desc: 'Serve 25 perfect orders.', test: (v) => v.stats.perfect >= 25 },
  { id: 'streak-10', emoji: '🔥', title: 'Ten in a row', desc: '10 perfect orders in a row.', test: (v) => v.stats.bestStreak >= 10 },
  { id: 'rush', emoji: '🏃', title: 'Rush survived', desc: 'Get through a rush hour with nobody walking out.', test: (v) => v.stats.rushes >= 1 },
  { id: 'stations', emoji: '🧰', title: 'Every station', desc: 'Serve something from every station.', test: (v) => SERVE_STATIONS.every((k) => has(v, 'k:' + k)) },
  { id: 'flavours', emoji: '🌈', title: 'Full board', desc: 'Serve all ten classic flavours.', test: (v) => FLAVOURS.filter((f) => f.day < 99).every((f) => has(v, 'f:' + f.id)) },
  { id: 'inventor', emoji: '🧪', title: 'Mad scientist', desc: 'Invent your own flavour.', test: (v) => v.inventions >= 1 },
  { id: 'fan', emoji: '📣', title: 'Fan club', desc: 'A fan buys your invention.', test: (v) => v.stats.fans >= 1 },
  { id: 'usual', emoji: '🧠', title: 'Remembered!', desc: 'Make a regular’s usual from memory.', test: (v) => v.stats.usuals >= 1 },
  { id: 'friends', emoji: '💖', title: 'Best of friends', desc: 'Get a regular to 5 hearts.', test: (v) => Object.values(v.hearts).some((h) => h >= MAX_HEARTS) },
  { id: 'critic', emoji: '🎩', title: 'Critic’s choice', desc: 'Get 3 stars from the food critic.', test: (v) => v.stats.critics3 >= 1 },
  { id: 'party', emoji: '🎈', title: 'Party planner', desc: 'Serve the twelve-cone birthday party.', test: (v) => v.stats.parties >= 1 },
  { id: 'tower', emoji: '🗼', title: 'Sky-high sundae', desc: 'Serve a sundae tower.', test: (v) => v.stats.towers >= 1 },
  { id: 'heat', emoji: '🥵', title: 'Heatwave hero', desc: 'Finish a heatwave day.', test: (v) => v.stats.heatDays >= 1 },
  { id: 'fixer', emoji: '🔧', title: 'Handy fixer', desc: 'Fix a jammed scooper or a broken freezer.', test: (v) => v.stats.fixes >= 1 },
  { id: 'sweep', emoji: '🧹', title: 'Clean sweep', desc: 'Sweep up 5 sprinkle spills.', test: (v) => v.stats.sweeps >= 5 },
  { id: 'nodrip', emoji: '💧', title: 'Not a drip', desc: 'Finish a day without a single dripping treat.', test: (v) => v.stats.noDripDays >= 1 },
  { id: 'week', emoji: '📅', title: 'One whole week', desc: 'Run the parlour for 7 days.', test: (v) => v.stats.days >= 7 },
  { id: 'rich', emoji: '💰', title: 'Sweet money', desc: 'Earn $300 at the parlour.', test: (v) => v.stats.earned >= 300 },
  { id: 'pier', emoji: '⚓', title: 'Pier perfect', desc: 'Own the whole Pier decor set.', test: (v) => PIER_SET.every((d) => v.decor.includes(d)) },
  { id: 'decor', emoji: '🎨', title: 'Seaside stylist', desc: 'Own 5 decorations.', test: (v) => v.decor.filter((d) => DECOR.some((x) => x.id === d && x.price > 0)).length >= 5 },
  { id: 'challenger', emoji: '🏆', title: 'Challenger', desc: 'Earn 3 stars in a challenge.', test: (v) => v.stats.challenges3 >= 1 },
  { id: 'daily', emoji: '📆', title: 'Daily dipper', desc: 'Play a daily challenge.', test: (v) => v.stats.dailies >= 1 },
  { id: 'van', emoji: '🚐', title: 'Van tunes', desc: 'Take the ice cream van out.', test: (v) => v.stats.vanTrips >= 1 },
  { id: 'level-5', emoji: '🏅', title: 'Promenade famous', desc: 'Reach level 5.', test: (v) => v.level >= 5 },
];
export const STICKER_BY = Object.fromEntries(STICKERS.map((s) => [s.id, s])) as Record<string, Sticker>;
export const viewOf = (s: IceSave): StickerView => ({ stats: s.stats, level: levelOf(s.xp).n, collection: s.collection, hearts: s.hearts, decor: s.decor, inventions: s.inventions.length });
export const newStickers = (v: StickerView, have: Record<string, number>) => STICKERS.filter((x) => !(x.id in have) && x.test(v));
/** Adds any stickers just earned; returns the save and the new ones. */
export function awardStickers(s: IceSave, at = Date.now()): { save: IceSave; got: Sticker[] } {
  const got = newStickers(viewOf(s), s.stickers);
  if (!got.length) return { save: s, got };
  return { save: { ...s, stickers: { ...s.stickers, ...Object.fromEntries(got.map((g) => [g.id, at])) } }, got };
}

/* ---------- folding play into the save ---------- */

export interface ServeInfo {
  order: Order; stars: number; scores: number[]; paid: number; day: number;
  /** the usual, made from memory */
  remembered?: boolean; specials?: number;
}
/** One order served: XP, stats, the collection, a regular's hearts, maybe a review. */
export function recordServe(s: IceSave, x: ServeInfo): { save: IceSave; xp: number } {
  const o = x.order;
  const xp = xpForServe({ stars: x.stars, items: o.items.length, remembered: x.remembered, critic: o.critic, big: !!o.big });
  const st = { ...s.stats };
  st.served++; st.items += o.items.length; st.earned = Math.round((st.earned + x.paid) * 100) / 100;
  if (x.stars === 3) { st.perfect++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } else st.streak = 0;
  if (o.critic && x.stars === 3) st.critics3++;
  if (o.big === 'party' && x.stars >= 1) st.parties++;
  if (o.big === 'tower' && x.stars >= 1) st.towers++;
  if (x.remembered && x.stars >= 2) st.usuals++;
  if (o.fan && x.stars >= 1) st.fans++;
  st.specials += x.specials ?? 0;
  const hearts = o.regular ? { ...s.hearts, [o.regular]: nextHearts(s.hearts[o.regular] ?? 0, x.stars, false) } : s.hearts;
  const collection = [...new Set([...s.collection, ...collectFrom(o, x.scores)])];
  const seed = [...o.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const review = o.critic || seed % 3 === 0 || x.stars <= 1 || o.big;
  const reviews = review ? addReview(s.reviews, makeReview({ name: o.name, stars: x.stars, day: x.day, critic: o.critic, seed })) : s.reviews;
  return { save: { ...s, xp: s.xp + xp, stats: st, hearts, collection, reviews }, xp };
}
/** Someone walked out. */
export function recordWalk(s: IceSave, o: Order, day: number): IceSave {
  const seed = [...o.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  return {
    ...s, stats: { ...s.stats, streak: 0, walked: s.stats.walked + 1 },
    hearts: o.regular ? { ...s.hearts, [o.regular]: nextHearts(s.hearts[o.regular] ?? 0, 0, true) } : s.hearts,
    reviews: o.critic || seed % 2 === 0 ? addReview(s.reviews, makeReview({ name: o.name, stars: 0, day, critic: o.critic, seed })) : s.reviews,
  };
}
export interface DayInfo { stars: number; walked: number; event: EventId; rushOk: boolean; drips: number; bonus: number; fixes: number; sweeps: number }
/** The end of a day: day stats and XP. */
export function recordDay(s: IceSave, x: DayInfo): { save: IceSave; xp: number } {
  const xp = xpForDay(x.stars, x.walked);
  const st = { ...s.stats };
  st.days++;
  if (x.rushOk) st.rushes++;
  if (x.event === 'heatwave') st.heatDays++;
  if (x.drips === 0) st.noDripDays++;
  st.earned = Math.round((st.earned + x.bonus) * 100) / 100;
  st.fixes += x.fixes; st.sweeps += x.sweeps;
  return { save: { ...s, xp: s.xp + xp, stats: st }, xp };
}
/** Regulars you've met (and how many visits). */
export const metRegulars = (s: IceSave) => ICE_REGULARS.filter((r) => (s.visits[r.id] ?? 0) > 0);
