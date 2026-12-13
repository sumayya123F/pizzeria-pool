// Snip Lagoon progress: XP and salon levels, stickers, the style book, regulars' hearts, reviews, decorations and
// upgrades, supplies, pay for each visit, and the saved game (version 2, read from the old version 1 save too).
// Pure logic only (no React).
import type { Rnd } from '../lib/svg';
import { ACCS, ARTS, COLOURS, STYLES, freshLook, pick, type AccId, type ColourId, type Grade, type HairLook, type HairStyle, type NailArt, type SalonCustomer, type Service } from './look';
import { FAMILY_BONUS, MAX_HEARTS, REGULARS, REMEMBER_BONUS, SEASON_BONUS, SPECIAL_BONUS, WEDDING_BONUS, type Season } from './people';

export const r2 = (n: number) => Math.round(n * 100) / 100;

/* ---------- levels and XP ---------- */

export interface Level { n: number; name: string; at: number; unlock: string }
export const LEVELS: Level[] = [
  { n: 1, name: 'Junior snipper', at: 0, unlock: 'Wash, cut and blow-dry.' },
  { n: 2, name: 'Shampoo star', at: 40, unlock: 'Colour! Mix dyes in the bowl. Regulars start dropping by.' },
  { n: 3, name: 'Curl captain', at: 110, unlock: 'Styling: curls, waves and sleek. Salon challenges and the daily challenge open. Prom nights begin.' },
  { n: 4, name: 'Polish pro', at: 200, unlock: 'Nails! Families come in together.' },
  { n: 5, name: 'Updo artist', at: 320, unlock: 'Braids, buns, ponytails, puffs, spikes and finishing touches. Picture orders and wedding parties.' },
  { n: 6, name: 'Colour wizard', at: 470, unlock: 'Streaks and nail art. The Lagoon Gazette’s critic visits.' },
  { n: 7, name: 'Trendsetter', at: 650, unlock: 'Influencers visit. Tips are 10% bigger.' },
  { n: 8, name: 'Salon legend', at: 860, unlock: 'Tips are 20% bigger. You’re the best in town!' },
];
export function levelOf(xp: number): Level {
  let l = LEVELS[0];
  for (const x of LEVELS) if (xp >= x.at) l = x;
  return l;
}
export const nextLevel = (xp: number): Level | null => LEVELS.find((l) => l.at > xp) ?? null;
/** 0..1 of the way to the next level (1 at the top level). */
export function levelProgress(xp: number): number {
  const a = levelOf(xp), b = nextLevel(xp);
  return b ? (xp - a.at) / (b.at - a.at) : 1;
}
/** XP for one visit: 5 a star, a bonus for perfect, more for special visitors. */
export function xpFor(stars: number, c: Pick<SalonCustomer, 'kind' | 'services'>): number {
  if (stars <= 0) return 0;
  const special = c.kind === 'critic' || c.kind === 'influencer' ? 5 : 0;
  return stars * 5 + (stars === 3 ? 5 : 0) + Math.max(0, c.services.length - 2) + special;
}
/** XP for a challenge run. */
export const challengeXp = (stars: number) => stars * 8;

/* ---------- stats and stickers ---------- */

export interface SalonStats {
  served: number; perfect: number; streak: number; bestStreak: number; walkouts: number; mistakes: number;
  rushes: number; swept: number; fixes: number; refills: number;
  regulars: number; remembered: number; critic3: number; viral: number; wriggly3: number; families: number; weddings: number; proms: number;
  days: number; challenges: number; dailies: number; seasonal: number;
}
export const emptyStats = (): SalonStats => ({
  served: 0, perfect: 0, streak: 0, bestStreak: 0, walkouts: 0, mistakes: 0, rushes: 0, swept: 0, fixes: 0, refills: 0,
  regulars: 0, remembered: 0, critic3: 0, viral: 0, wriggly3: 0, families: 0, weddings: 0, proms: 0, days: 0, challenges: 0, dailies: 0, seasonal: 0,
});

export interface Sticker { id: string; emoji: string; title: string; desc: string; test: (s: SalonSave) => boolean }
const has = (s: SalonSave, prefix: string, ids: readonly string[]) => ids.every((id) => s.book.includes(prefix + id));
export const STICKERS: Sticker[] = [
  { id: 'first', emoji: '✂️', title: 'First snip', desc: 'Finish your first customer.', test: (s) => s.stats.served >= 1 },
  { id: 'perfect', emoji: '⭐', title: 'Picture perfect', desc: 'Get your first 3-star look.', test: (s) => s.stats.perfect >= 1 },
  { id: 'perfect-10', emoji: '🌟', title: 'Star stylist', desc: 'Make 10 perfect looks.', test: (s) => s.stats.perfect >= 10 },
  { id: 'perfect-50', emoji: '💫', title: 'Superstar stylist', desc: 'Make 50 perfect looks.', test: (s) => s.stats.perfect >= 50 },
  { id: 'streak-5', emoji: '🔥', title: 'On a roll', desc: '5 perfect looks in a row.', test: (s) => s.stats.bestStreak >= 5 },
  { id: 'streak-10', emoji: '🌋', title: 'Unstoppable', desc: '10 perfect looks in a row.', test: (s) => s.stats.bestStreak >= 10 },
  { id: 'rush', emoji: '🏃', title: 'Rush survivor', desc: 'Get through a rush hour without anyone walking out.', test: (s) => s.stats.rushes >= 1 },
  { id: 'sweep', emoji: '🧹', title: 'Clean sweep', desc: 'Sweep the floor 10 times.', test: (s) => s.stats.swept >= 10 },
  { id: 'fixer', emoji: '🔧', title: 'Dryer doctor', desc: 'Fix the dryer 3 times.', test: (s) => s.stats.fixes >= 3 },
  { id: 'refill', emoji: '🧴', title: 'Fully stocked', desc: 'Refill 5 bottles on the shelf.', test: (s) => s.stats.refills >= 5 },
  { id: 'rainbow', emoji: '🌈', title: 'Rainbow maker', desc: 'Dye hair every colour in the style book.', test: (s) => has(s, 'colour:', Object.keys(COLOURS).filter((c) => c !== 'mud')) },
  { id: 'styles', emoji: '💇', title: 'Every style', desc: 'Make every hairstyle in the style book.', test: (s) => has(s, 'style:', Object.keys(STYLES)) },
  { id: 'nail-art', emoji: '💅', title: 'Nail artist', desc: 'Paint every kind of nail art.', test: (s) => has(s, 'art:', Object.keys(ARTS)) },
  { id: 'regular', emoji: '👋', title: 'A familiar face', desc: 'Look after a regular.', test: (s) => s.stats.regulars >= 1 },
  { id: 'remember', emoji: '🧠', title: 'I remember!', desc: 'Do a regular’s usual without peeking at the book.', test: (s) => s.stats.remembered >= 1 },
  { id: 'friends', emoji: '💖', title: 'Best friends', desc: 'Get a regular to 5 hearts.', test: (s) => Object.values(s.regulars).some((r) => r.hearts >= MAX_HEARTS) },
  { id: 'critic', emoji: '📰', title: 'Rave review', desc: 'Get 3 stars from the critic.', test: (s) => s.stats.critic3 >= 1 },
  { id: 'viral', emoji: '📱', title: 'Gone viral', desc: 'Give an influencer a perfect look.', test: (s) => s.stats.viral >= 1 },
  { id: 'wriggly', emoji: '🍭', title: 'Sit still, please!', desc: 'Give a wriggly kid a perfect look.', test: (s) => s.stats.wriggly3 >= 1 },
  { id: 'family', emoji: '👨‍👧‍👦', title: 'Family day', desc: 'Do a whole family well.', test: (s) => s.stats.families >= 1 },
  { id: 'wedding', emoji: '💐', title: 'Here comes the bride', desc: 'Do a whole wedding party well.', test: (s) => s.stats.weddings >= 1 },
  { id: 'week', emoji: '📅', title: 'One whole week', desc: 'Work 7 days in the salon.', test: (s) => s.stats.days >= 7 },
  { id: 'rich', emoji: '💰', title: 'Money maker', desc: 'Earn $300 in the salon.', test: (s) => s.earned >= 300 },
  { id: 'decorator', emoji: '🪴', title: 'Interior designer', desc: 'Own 4 decorations.', test: (s) => s.decor.filter((d) => DECOR_BY[d]?.kind === 'decor').length >= 4 },
  { id: 'challenger', emoji: '🏆', title: 'Challenge champ', desc: 'Get 3 stars in a challenge.', test: (s) => Object.values(s.challengeStars).some((v) => v >= 3) },
  { id: 'daily', emoji: '🗓️', title: 'Daily snipper', desc: 'Play a daily challenge.', test: (s) => s.stats.dailies >= 1 },
  { id: 'level-5', emoji: '🎖️', title: 'Updo artist', desc: 'Reach salon level 5.', test: (s) => levelOf(s.xp).n >= 5 },
  { id: 'level-8', emoji: '👑', title: 'Salon legend', desc: 'Reach the top salon level.', test: (s) => levelOf(s.xp).n >= 8 },
];
export const STICKER_BY = Object.fromEntries(STICKERS.map((s) => [s.id, s])) as Record<string, Sticker>;
/** Stickers newly earned. */
export const newStickers = (s: SalonSave) => STICKERS.filter((x) => !s.stickers.includes(x.id) && x.test(s));

/* ---------- the style book: every look you've made ---------- */

export interface BookEntry { id: string; group: 'Styles' | 'Colours' | 'Nail art' | 'Finishing touches'; name: string; look: HairLook }
export const BOOK: BookEntry[] = [
  ...(Object.keys(STYLES) as HairStyle[]).map((s) => ({ id: 'style:' + s, group: 'Styles' as const, name: STYLES[s].name.replace(/^in (a |two )?/, ''), look: freshLook({ style: s, length: s === 'spikes' ? 2 : 7, colour: 'brown' }) })),
  ...(Object.keys(COLOURS).filter((c) => c !== 'mud') as ColourId[]).map((c) => ({ id: 'colour:' + c, group: 'Colours' as const, name: COLOURS[c].name, look: freshLook({ colour: c, style: 'waves' }) })),
  ...(Object.keys(ARTS) as NailArt[]).map((a) => ({ id: 'art:' + a, group: 'Nail art' as const, name: ARTS[a].name, look: freshLook({ nails: 'pink', nailArt: a }) })),
  ...(Object.keys(ACCS) as AccId[]).map((a) => ({ id: 'acc:' + a, group: 'Finishing touches' as const, name: ACCS[a].name.replace(/^an? /, ''), look: freshLook({ acc: [a], length: 6 }) })),
];
/** The style book entries this finished look adds (only things they asked for, done right). */
export function bookFrom(c: Pick<SalonCustomer, 'want'>, h: HairLook): string[] {
  const w = c.want, out: string[] = [];
  if (w.style && h.style === w.style) out.push('style:' + w.style);
  if (w.colour && h.colour === w.colour) out.push('colour:' + w.colour);
  if (w.streaks && h.streaks === w.streaks) out.push('colour:' + w.streaks);
  if (w.nailArt && h.nailArt === w.nailArt) out.push('art:' + w.nailArt);
  for (const a of w.acc ?? []) if (h.acc.includes(a)) out.push('acc:' + a);
  return out;
}

/* ---------- reviews ---------- */

export interface Review { who: string; stars: number; text: string; critic?: boolean; day: number }
export const MAX_REVIEWS = 12;
const GOOD = ['Best haircut I’ve ever had!', 'I can’t stop looking in the mirror!', 'Exactly what I asked for. Lovely!', 'So friendly, and my hair looks amazing.', 'Five stars. Well, three. The most stars!'];
const OK = ['Pretty good, not quite what I asked for.', 'Nice, but a little off.', 'It’s fine. I’ll be back… probably.'];
const BAD = ['Not what I wanted at all.', 'Hmm. My hair has seen better days.', 'I’ll wear a hat for a while.'];
const CRITIC_GOOD = ['“A triumph of the scissors.”', '“Snip Lagoon is the jewel of the seafront.”', '“Flawless. I wept a little.”'];
const CRITIC_MID = ['“Competent, but where is the magic?”', '“Promising. Room to grow, like my fringe.”'];
const CRITIC_BAD = ['“A tangle of disappointment.”', '“I have had better haircuts from a seagull.”'];
export function makeReview(c: Pick<SalonCustomer, 'name' | 'kind'>, stars: number, day: number, r: Rnd, walkedOut = false): Review {
  const critic = c.kind === 'critic';
  if (walkedOut) return { who: c.name, stars: 0, day, critic, text: critic ? '“I waited and waited, then I left.”' : 'Waited ages and gave up. Too busy!' };
  const text = critic ? pick(r, stars === 3 ? CRITIC_GOOD : stars === 2 ? CRITIC_MID : CRITIC_BAD) : pick(r, stars === 3 ? GOOD : stars >= 2 ? OK : BAD);
  return { who: c.name, stars, text, day, critic };
}
export const addReview = (list: Review[], r: Review) => [r, ...list].slice(0, MAX_REVIEWS);
/** The salon's rating: the average stars of its reviews (critics count double). */
export function rating(list: readonly Review[]): number {
  if (!list.length) return 0;
  let sum = 0, n = 0;
  for (const r of list) { const w = r.critic ? 2 : 1; sum += r.stars * w; n += w; }
  return Math.round((sum / n) * 10) / 10;
}

/* ---------- decorations, themes and upgrades ---------- */

export type DecorKind = 'decor' | 'theme' | 'upgrade';
export interface DecorItem { id: string; kind: DecorKind; name: string; emoji: string; price: number; note: string }
export const DECOR: DecorItem[] = [
  { id: 'plant', kind: 'decor', name: 'Potted palm', emoji: '🌴', price: 8, note: 'A bit of the lagoon indoors.' },
  { id: 'lights', kind: 'decor', name: 'Star lights', emoji: '✨', price: 10, note: 'Twinkly lights over the mirror.' },
  { id: 'neon', kind: 'decor', name: 'Neon “Snip!” sign', emoji: '💡', price: 15, note: 'Glows pink in the window.' },
  { id: 'fish', kind: 'decor', name: 'Fish tank', emoji: '🐠', price: 20, note: 'Fish to watch while you wait.' },
  { id: 'shell', kind: 'decor', name: 'Shell mirror', emoji: '🐚', price: 18, note: 'A mirror framed in seashells.' },
  { id: 'disco', kind: 'decor', name: 'Disco ball', emoji: '🪩', price: 25, note: 'For prom nights (and every night).' },
  { id: 'blush', kind: 'theme', name: 'Blush pink walls', emoji: '🩷', price: 0, note: 'The salon’s first coat of paint.' },
  { id: 'ocean', kind: 'theme', name: 'Ocean blue walls', emoji: '🌊', price: 12, note: 'Waves on the wallpaper.' },
  { id: 'mint', kind: 'theme', name: 'Mint stripes', emoji: '🍃', price: 12, note: 'Fresh mint stripes.' },
  { id: 'sunset', kind: 'theme', name: 'Sunset glow', emoji: '🌅', price: 15, note: 'Warm orange and pink.' },
  { id: 'comfy', kind: 'upgrade', name: 'Comfy chair', emoji: '💺', price: 25, note: 'People stay happy in the chair 25% longer.' },
  { id: 'prodryer', kind: 'upgrade', name: 'Pro dryer', emoji: '🌬️', price: 30, note: 'Dries faster and heats up half as much.' },
  { id: 'basin', kind: 'upgrade', name: 'Deluxe basin', emoji: '🛁', price: 20, note: 'Lather and rinse twice as fast.' },
  { id: 'seat', kind: 'upgrade', name: 'Extra waiting seat', emoji: '🪑', price: 25, note: 'One more seat in the waiting area.' },
];
export const DECOR_BY = Object.fromEntries(DECOR.map((d) => [d.id, d])) as Record<string, DecorItem>;
export const upgradePerks = (owned: readonly string[]) => ({
  chairTime: owned.includes('comfy') ? 1.25 : 1,
  dryerSpeed: owned.includes('prodryer') ? 1.35 : 1,
  dryerHeat: owned.includes('prodryer') ? 0.5 : 1,
  wash: owned.includes('basin') ? 2 : 1,
  seats: 4 + (owned.includes('seat') ? 1 : 0),
});

/* ---------- supplies ---------- */

export type Supply = 'shampoo' | 'dye' | 'polish' | 'spray';
export const SUPPLIES: Record<Supply, { name: string; emoji: string; uses: number; price: number; for: Service[] }> = {
  shampoo: { name: 'Shampoo', emoji: '🧴', uses: 3, price: 2, for: ['wash'] },
  dye: { name: 'Dye', emoji: '🎨', uses: 3, price: 3, for: ['colour', 'streaks'] },
  polish: { name: 'Nail polish', emoji: '💅', uses: 4, price: 2, for: ['nails'] },
  spray: { name: 'Hairspray', emoji: '💨', uses: 4, price: 2, for: ['style'] },
};
export const SUPPLY_IDS = Object.keys(SUPPLIES) as Supply[];
/** An emergency bottle mid-day costs double. */
export const EMERGENCY_MULT = 2;
const full = (n: number) => Object.fromEntries(SUPPLY_IDS.map((s) => [s, n === -1 ? SUPPLIES[s].uses : n])) as Record<Supply, number>;

/* ---------- pay for a visit ---------- */

export interface PayLine { label: string; amount: number }
export interface SettleCtx {
  special: Service | null; level: number; tipMult: number; eventMult: number;
  /** a regular's usual, done without peeking */
  remembered: boolean;
  /** clean floor, comfortable water and heat */
  care: boolean;
}
/** Everything a customer pays: the bill (minus mistakes), the tip and any bonuses. */
export function settle(c: SalonCustomer, g: Grade, x: SettleCtx): { lines: PayLine[]; total: number } {
  const lines: PayLine[] = [];
  const add = (label: string, amount: number) => { if (amount) lines.push({ label, amount: r2(amount) }); };
  add('The bill', r2((g.pay + g.fine) * x.eventMult));
  if (g.fine) add(`Mistakes (${g.mistakes})`, -g.fine);
  add(c.kind === 'influencer' && g.stars === 3 ? 'Tip (gone viral!)' : 'Tip', g.tip * x.tipMult * (c.kind === 'influencer' && g.stars === 3 ? 2 : 1));
  if (g.stars >= 2 && x.special && c.services.includes(x.special)) add('Daily special', SPECIAL_BONUS);
  if (g.stars >= 2 && c.seasonal) add('Season’s look', SEASON_BONUS);
  if (g.stars === 3 && x.remembered) add('Remembered the usual', REMEMBER_BONUS);
  if (g.stars >= 2 && x.care) add('Care bonus', 1);
  const total = r2(Math.max(0, lines.reduce((a, l) => a + l.amount, 0)));
  return { lines, total };
}
/** A group (family or wedding party) pays a bonus when everyone got 2 stars or more. */
export function groupBonus(kind: SalonCustomer['kind'], stars: number[], size: number): number {
  if (stars.length < size || stars.some((s) => s < 2)) return 0;
  return kind === 'bride' ? WEDDING_BONUS : kind === 'family' ? FAMILY_BONUS : 0;
}
/** The day's rating out of 3 from the average stars (walk-outs count as 0). */
export function dayStars(stars: number[]): 0 | 1 | 2 | 3 {
  if (!stars.length) return 0;
  const avg = stars.reduce((a, s) => a + s, 0) / stars.length;
  return (avg >= 2.6 ? 3 : avg >= 1.9 ? 2 : avg >= 1 ? 1 : 0);
}

/* ---------- saved progress ---------- */

export const SAVE_VERSION = 2;
export interface SalonSave {
  v: 2;
  day: number; best: number; earned: number; perfect: number;
  xp: number;
  stats: SalonStats;
  stickers: string[];
  book: string[];
  regulars: Record<string, { visits: number; hearts: number }>;
  reviews: Review[];
  /** decorations, themes and upgrades you own */
  decor: string[];
  theme: string;
  season: 'auto' | Season;
  /** bottles in the cupboard */
  stock: Record<Supply, number>;
  /** uses left in the bottle on the shelf */
  shelf: Record<Supply, number>;
  /** best score and stars for each challenge */
  challengeBest: Record<string, number>;
  challengeStars: Record<string, number>;
  daily: { date: string; best: number; stars: number } | null;
  /** an influencer posted about you: one more customer tomorrow */
  viral: boolean;
}
export const START_STOCK = 2;
export function freshSave(): SalonSave {
  return {
    v: 2, day: 1, best: 0, earned: 0, perfect: 0, xp: 0, stats: emptyStats(), stickers: [], book: [], regulars: {}, reviews: [],
    decor: ['blush'], theme: 'blush', season: 'auto', stock: full(START_STOCK), shelf: full(-1), challengeBest: {}, challengeStars: {}, daily: null, viral: false,
  };
}
const num = (x: unknown, lo = 0) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, x) : lo);
const strs = (x: unknown) => (Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []);
const numMap = (x: unknown): Record<string, number> => {
  const out: Record<string, number> = {};
  if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return out;
};

/** Reads the save. A version 1 save (day, best, earned, perfect) becomes version 2: your day carries on, and you
 * start at the level that opens everything you had by that day, with your perfect looks counted. */
export function loadSalon(raw: string | null): SalonSave {
  let v: Record<string, unknown>;
  try { v = JSON.parse(raw ?? ''); } catch { return freshSave(); }
  if (!v || typeof v !== 'object') return freshSave();
  const s = freshSave();
  s.day = Math.floor(num(v.day, 1));
  s.best = num(v.best);
  s.earned = num(v.earned);
  s.perfect = Math.floor(num(v.perfect));
  if (v.v !== 2) {
    // version 1: level n used to open on day n
    s.xp = LEVELS[Math.min(s.day, 6) - 1].at;
    s.stats.perfect = s.perfect;
    s.stats.days = s.day - 1;
    return s;
  }
  s.xp = num(v.xp);
  const st = (v.stats ?? {}) as Record<string, unknown>;
  for (const k of Object.keys(s.stats) as (keyof SalonStats)[]) s.stats[k] = Math.floor(num(st[k]));
  s.stickers = strs(v.stickers);
  s.book = strs(v.book);
  if (v.regulars && typeof v.regulars === 'object') {
    for (const [k, r] of Object.entries(v.regulars as Record<string, { visits?: unknown; hearts?: unknown }>)) {
      if (REGULARS.some((x) => x.id === k)) s.regulars[k] = { visits: Math.floor(num(r?.visits)), hearts: Math.min(MAX_HEARTS, Math.floor(num(r?.hearts))) };
    }
  }
  s.reviews = Array.isArray(v.reviews) ? (v.reviews as Review[]).filter((r) => r && typeof r.who === 'string' && typeof r.text === 'string').slice(0, MAX_REVIEWS) : [];
  s.decor = [...new Set(['blush', ...strs(v.decor).filter((d) => DECOR_BY[d])])];
  s.theme = typeof v.theme === 'string' && s.decor.includes(v.theme) && DECOR_BY[v.theme].kind === 'theme' ? v.theme : 'blush';
  s.season = (['auto', 'none', 'winter', 'spring', 'summer', 'halloween'] as const).find((x) => x === v.season) ?? 'auto';
  const stock = numMap(v.stock), shelf = numMap(v.shelf);
  for (const k of SUPPLY_IDS) { s.stock[k] = Math.floor(num(stock[k] ?? START_STOCK)); s.shelf[k] = Math.min(SUPPLIES[k].uses, Math.floor(num(shelf[k] ?? SUPPLIES[k].uses))); }
  s.challengeBest = numMap(v.challengeBest);
  s.challengeStars = numMap(v.challengeStars);
  const d = v.daily as SalonSave['daily'];
  s.daily = d && typeof d.date === 'string' ? { date: d.date, best: num(d.best), stars: Math.floor(num(d.stars)) } : null;
  s.viral = v.viral === true;
  return s;
}
