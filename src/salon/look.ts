// Snip Lagoon, the hair salon: what a customer's hair looks like, what they ask for, and how well you did.
// Pure logic only (no React): looks, dye mixing, orders, grading, pay, the day plan and saved progress.
import type { Look } from '../game/shop';
import type { Rnd } from '../lib/svg';

export type ColourId = 'black' | 'brown' | 'auburn' | 'blonde' | 'ginger' | 'pink' | 'blue' | 'purple' | 'mint' | 'silver';
export type HairStyle = 'loose' | 'waves' | 'curls' | 'sleek' | 'braid' | 'bun' | 'ponytail' | 'spikes' | 'puffs';
export type AccId = 'bow' | 'flower' | 'clips' | 'band' | 'glitter';
export type NailArt = 'dots' | 'stars' | 'hearts';
export type Service = 'wash' | 'cut' | 'colour' | 'streaks' | 'style' | 'nails' | 'extras';

export interface HairLook {
  /** 0 (buzz) to 10 (very long) */
  length: number;
  fringe: boolean;
  colour: ColourId | 'mud';
  streaks: ColourId | 'mud' | null;
  style: HairStyle;
  /** 0..1: needs a wash */
  dirty: number;
  /** 0..1: tangles and frizz (brush and blow-dry them out) */
  messy: number;
  /** 0..1: wet after a rinse (blow-dry it) */
  wet: number;
  /** 0..1 shampoo bubbles */
  lather: number;
  acc: AccId[];
  nails: ColourId | null;
  nailArt: NailArt | null;
}

/** What the customer wants; anything left out means "leave it as it is". */
export interface Want {
  length?: number;
  fringe?: boolean;
  colour?: ColourId;
  streaks?: ColourId;
  style?: HairStyle;
  nails?: ColourId;
  nailArt?: NailArt;
  acc?: AccId[];
}

export interface SalonCustomer {
  id: number;
  name: string;
  kid: boolean;
  look: Look;
  start: HairLook;
  want: Want;
  services: Service[];
  says: string;
  /** seconds they'll wait in the waiting area */
  patience: number;
  maxPatience: number;
  regular?: boolean;
  /** who this is: an everyday customer, or someone special */
  kind?: 'normal' | 'regular' | 'critic' | 'influencer' | 'bride' | 'family';
  /** a regular's id (see people.ts) */
  regularId?: string;
  /** a kid who won't sit still: snips and dye wobble until you calm them */
  wriggly?: boolean;
  /** delicate hair: blow-dry on low heat only */
  delicate?: boolean;
  /** shows a picture of the look instead of saying it */
  picture?: boolean;
  /** arrived with a family or a wedding party */
  group?: number;
  /** came in during the rush */
  rush?: boolean;
  /** asked for the season's look (bonus pay) */
  seasonal?: boolean;
  /** extra words they say first (a regular's story, the critic's warning) */
  intro?: string;
}

export const COLOURS: Record<ColourId | 'mud', { name: string; hex: string; dark: string }> = {
  black: { name: 'black', hex: '#2B2118', dark: '#150F0B' },
  brown: { name: 'brown', hex: '#6B4226', dark: '#4A2C18' },
  auburn: { name: 'auburn', hex: '#9A3F2A', dark: '#6E2A1B' },
  blonde: { name: 'blonde', hex: '#F2D37A', dark: '#D9B24E' },
  ginger: { name: 'ginger', hex: '#E07A2E', dark: '#B85A1A' },
  pink: { name: 'pink', hex: '#F49AC1', dark: '#D9729E' },
  blue: { name: 'blue', hex: '#5B8DEF', dark: '#3E6BC9' },
  purple: { name: 'purple', hex: '#9B6BE0', dark: '#7547B8' },
  mint: { name: 'mint', hex: '#8EDCC0', dark: '#5FBC9C' },
  silver: { name: 'silver', hex: '#C9CED6', dark: '#9AA1AD' },
  mud: { name: 'a muddy colour', hex: '#7D6E4F', dark: '#5C5038' },
};
export const NATURAL: ColourId[] = ['black', 'brown', 'auburn', 'blonde', 'ginger'];
export const FUN: ColourId[] = ['pink', 'blue', 'purple', 'mint', 'silver'];

/** Dye tubes, and what mixing them makes. */
export type Tube = 'red' | 'yellow' | 'blue' | 'white' | 'black' | 'brown';
export const TUBES: Record<Tube, string> = { red: '#E2412F', yellow: '#FFD23F', blue: '#3E7BEA', white: '#FFFFFF', black: '#2B2118', brown: '#7A4A2A' };
const RECIPES: [Tube[], ColourId][] = [
  [['black'], 'black'], [['brown'], 'brown'], [['blue'], 'blue'],
  [['red', 'brown'], 'auburn'], [['yellow', 'white'], 'blonde'], [['red', 'yellow'], 'ginger'],
  [['red', 'white'], 'pink'], [['red', 'blue'], 'purple'], [['blue', 'yellow', 'white'], 'mint'], [['black', 'white'], 'silver'],
];
/** The dye a set of tubes makes ('mud' for a mix that isn't a recipe; null for an empty bowl). */
export function mixDye(tubes: Tube[]): ColourId | 'mud' | null {
  const set = [...new Set(tubes)].sort();
  if (!set.length) return null;
  const hit = RECIPES.find(([r]) => r.length === set.length && [...r].sort().every((t, i) => t === set[i]));
  return hit ? hit[1] : 'mud';
}
export const recipeFor = (c: ColourId): Tube[] => RECIPES.find(([, x]) => x === c)![0];

export const STYLES: Record<HairStyle, { name: string; min: number; max: number; emoji: string }> = {
  loose: { name: 'loose', min: 0, max: 10, emoji: '💁' },
  waves: { name: 'wavy', min: 2.5, max: 10, emoji: '🌊' },
  curls: { name: 'curly', min: 1.5, max: 10, emoji: '🌀' },
  sleek: { name: 'sleek and straight', min: 2.5, max: 10, emoji: '📏' },
  braid: { name: 'in a braid', min: 4.5, max: 10, emoji: '🪢' },
  bun: { name: 'in a bun', min: 4.5, max: 10, emoji: '🍩' },
  ponytail: { name: 'in a ponytail', min: 4, max: 10, emoji: '🎀' },
  spikes: { name: 'spiky', min: 0.5, max: 3, emoji: '⚡' },
  puffs: { name: 'in two puffs', min: 2.5, max: 10, emoji: '☁️' },
};
export const styleFits = (s: HairStyle, length: number) => length >= STYLES[s].min && length <= STYLES[s].max;

export const ACCS: Record<AccId, { name: string; emoji: string }> = {
  bow: { name: 'a bow', emoji: '🎀' }, flower: { name: 'a flower', emoji: '🌸' }, clips: { name: 'sparkly clips', emoji: '✨' },
  band: { name: 'a headband', emoji: '👑' }, glitter: { name: 'glitter', emoji: '💫' },
};
export const ARTS: Record<NailArt, { name: string; emoji: string }> = { dots: { name: 'dots', emoji: '⚪' }, stars: { name: 'stars', emoji: '⭐' }, hearts: { name: 'hearts', emoji: '💗' } };

/** Lengths customers ask for, by name. */
export const LENGTHS: { at: number; name: string }[] = [
  { at: 1.5, name: 'short' }, { at: 3, name: 'chin length' }, { at: 6, name: 'shoulder length' }, { at: 8.5, name: 'long' },
];
export function lengthName(l: number): string {
  if (l < 0.75) return 'a buzz cut';
  if (l < 2.25) return 'short';
  if (l < 4.5) return 'chin length';
  if (l < 7.25) return 'shoulder length';
  if (l < 9.25) return 'long';
  return 'very long';
}

export const PRICES: Record<Service, number> = { wash: 4, cut: 8, colour: 10, streaks: 6, style: 6, nails: 7, extras: 3 };

/* ---------- the day ---------- */

/** What's open at a salon level: new things to do unlock as you level up (level n opens what day n used to). */
export function unlocked(day: number): Set<Service | 'art' | 'fancy'> {
  const u = new Set<Service | 'art' | 'fancy'>(['wash', 'cut']);
  if (day >= 2) u.add('colour');
  if (day >= 3) u.add('style');
  if (day >= 4) u.add('nails');
  if (day >= 5) { u.add('extras'); u.add('fancy'); } // braids, buns, ponytails, puffs, spikes
  if (day >= 6) { u.add('streaks'); u.add('art'); }
  return u;
}
export const NEW_ON: Record<number, string> = {
  2: 'Colour! Mix dyes in the bowl and paint them on.',
  3: 'Styling! Curl, wave or straighten.',
  4: 'Nails! Paint them and dry them under the lamp.',
  5: 'Braids, buns, ponytails, puffs and spikes, plus bows and clips!',
  6: 'Streaks and nail art!',
};
export const customersOn = (day: number) => Math.min(8, 4 + day);

/* ---------- customers ---------- */

export const NAMES = ['Ava', 'Leo', 'Mia', 'Noah', 'Zara', 'Ollie', 'Priya', 'Sam', 'Ivy', 'Kofi', 'Luna', 'Ben', 'Aisha', 'Tom', 'Rosa', 'Kai', 'Nell', 'Jude', 'Maya', 'Finn', 'Ruby', 'Omar', 'Lily', 'Theo'];
export const SKINS = ['#F5D0B0', '#E8B48F', '#C68B5E', '#A86F4C', '#7A4B2C', '#5A3820'];
export const SHIRTS = ['#3B6FB6', '#E08A1E', '#2F8F46', '#C42F20', '#8E4FA3', '#F28DB2', '#2E9E8A'];
export const pick = <T,>(r: Rnd, a: readonly T[]): T => a[Math.floor(r() * a.length)];

export function freshLook(over: Partial<HairLook> = {}): HairLook {
  return { length: 6, fringe: false, colour: 'brown', streaks: null, style: 'loose', dirty: 0, messy: 0, wet: 0, lather: 0, acc: [], nails: null, nailArt: null, ...over };
}

/** A new customer for this day: their hair as it is now, what they'd like, and how they say it. */
export function makeCustomer(day: number, id: number, r: Rnd, opts: { kid?: number; push?: number; patience?: number } = {}): SalonCustomer {
  const u = unlocked(day);
  const kid = r() < (opts.kid ?? 0.35);
  const more = opts.push ?? 0; // later in the day and later in the game, people ask for more
  const colour = pick(r, NATURAL);
  const curlyHair = r() < 0.3;
  const startLen = r() < 0.25 ? 2 + r() * 2 : 5 + r() * 5;
  const start = freshLook({ length: Math.round(startLen * 2) / 2, colour, style: curlyHair ? 'curls' : 'loose', dirty: 0.6 + r() * 0.4, messy: 0.5 + r() * 0.5 });
  const want: Want = {};
  const services: Service[] = ['wash'];
  // a cut: shorter than now, to a length they can name
  const cuts = LENGTHS.filter((x) => x.at <= start.length - 1);
  if (cuts.length && r() < 0.75) { want.length = pick(r, cuts).at; services.push('cut'); if (r() < 0.2) want.fringe = true; }
  const len = want.length ?? start.length;
  if (u.has('colour') && r() < (kid ? 0.5 : 0.4) + more) {
    const opts = (kid || r() < 0.4 ? FUN : NATURAL).filter((c) => c !== start.colour);
    want.colour = pick(r, opts); services.push('colour');
  }
  if (u.has('streaks') && r() < 0.25) {
    const base = want.colour ?? start.colour;
    want.streaks = pick(r, FUN.filter((c) => c !== base)); services.push('streaks');
  }
  if (u.has('style') && r() < 0.55 + more) {
    const basic: HairStyle[] = ['waves', 'curls', 'sleek'];
    const fancy: HairStyle[] = ['braid', 'bun', 'ponytail', 'spikes', 'puffs'];
    const opts = [...basic, ...(u.has('fancy') ? fancy : [])].filter((s) => s !== start.style && styleFits(s, len));
    if (opts.length) { want.style = pick(r, opts); services.push('style'); }
  }
  if (u.has('nails') && r() < (kid ? 0.45 : 0.3) + more) {
    want.nails = pick(r, [...FUN, 'auburn', 'black'] as ColourId[]); services.push('nails');
    if (u.has('art') && r() < 0.5) want.nailArt = pick(r, ['dots', 'stars', 'hearts'] as NailArt[]);
  }
  if (u.has('extras') && r() < (kid ? 0.6 : 0.2)) {
    const all: AccId[] = ['bow', 'flower', 'clips', 'band', 'glitter'];
    const n = r() < 0.3 ? 2 : 1;
    const acc: AccId[] = [];
    while (acc.length < n) { const a = pick(r, all); if (!acc.includes(a)) acc.push(a); }
    want.acc = acc; services.push('extras');
  }
  if (services.length === 1) { // at least one thing besides a wash: a tidy-up cut, or a style
    const c = LENGTHS.filter((x) => x.at <= start.length - 0.5);
    if (c.length) { want.length = c[c.length - 1].at; services.push('cut'); }
    else { want.style = start.style === 'curls' ? 'loose' : 'curls'; services.push('style'); }
  }
  const name = pick(r, NAMES);
  const patience = Math.max(25, (55 + r() * 30 - Math.min(20, day * 2)) * (opts.patience ?? 1));
  return {
    id, name, kid,
    look: { skin: pick(r, SKINS), hair: COLOURS[colour].hex, hairStyle: start.length < 3 ? 0 : curlyHair ? 2 : 3, shirt: pick(r, SHIRTS) },
    start, want, services, says: speech(want, kid, r), patience, maxPatience: patience,
  };
}

/** How the customer asks for it, in their own words. */
export function speech(w: Want, kid: boolean, r: Rnd = Math.random): string {
  const parts: string[] = [];
  if (w.length != null) parts.push(`${lengthName(w.length) === 'long' ? 'trim my hair, keeping it long' : `cut my hair ${lengthName(w.length)}`}${w.fringe ? ' with a fringe' : ''}`);
  else if (w.fringe) parts.push('give me a fringe');
  if (w.colour) parts.push(`dye it ${COLOURS[w.colour].name}`);
  if (w.streaks) parts.push(`add ${COLOURS[w.streaks].name} streaks`);
  if (w.style) parts.push(`${STYLES[w.style].name.startsWith('in ') ? 'put it' : 'make it'} ${STYLES[w.style].name}`);
  if (w.nails) parts.push(`paint my nails ${COLOURS[w.nails].name}${w.nailArt ? ` with ${ARTS[w.nailArt].name}` : ''}`);
  if (w.acc?.length) parts.push(`add ${w.acc.map((a) => ACCS[a].name).join(' and ')}`);
  const hello = kid ? pick(r, ['Hiya!', 'Hello!!', 'Guess what?']) : pick(r, ['Hi there!', 'Hello!', 'Morning!']);
  const please = kid ? pick(r, ['Pleeease!', 'It’ll look SO cool!', 'Thank you!']) : pick(r, ['Thanks so much.', 'If you can, please.', 'Lovely, thank you.']);
  if (!parts.length) return `${hello} Just a wash and blow-dry, please. ${please}`;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `${hello} Can you ${list}? ${please}`;
}

/* ---------- grading ---------- */

export interface Mark { ok: boolean; part: number; note: string }
export interface Grade { marks: Mark[]; score: number; stars: 0 | 1 | 2 | 3; pay: number; tip: number; mistakes: number; fine: number }
/** Each big mistake (a mark with nothing right) costs this much off the bill. */
export const MISTAKE_FINE = 1;

/** How close the finished hair is to what they asked for. `strict`: a critic or influencer, who wants it spot on.
 * `hot`: the dryer was on high heat. */
export function grade(c: Pick<SalonCustomer, 'want' | 'services' | 'start'> & { delicate?: boolean }, h: HairLook, chairLeft = 1, opts: { strict?: boolean; hot?: boolean } = {}): Grade {
  const w = c.want;
  const marks: Mark[] = [];
  const add = (part: number, ok: boolean, note: string) => marks.push({ ok, part, note });
  // clean, dry and tidy, always
  add(h.dirty < 0.15 && h.lather < 0.15 ? 1 : h.dirty < 0.5 ? 0.4 : 0, h.dirty < 0.15 && h.lather < 0.15, h.lather >= 0.15 ? 'There’s still shampoo in it!' : h.dirty >= 0.15 ? 'It still needs a proper wash.' : 'Squeaky clean');
  add(h.wet < 0.15 ? 1 : h.wet < 0.5 ? 0.5 : 0, h.wet < 0.15, h.wet >= 0.15 ? 'Still wet!' : 'Dried nicely');
  add(h.messy < 0.25 ? 1 : h.messy < 0.6 ? 0.5 : 0, h.messy < 0.25, h.messy >= 0.25 ? 'A bit tangled and frizzy' : 'Smooth and tidy');
  if (w.length != null) {
    const d = h.length - w.length;
    const part = Math.abs(d) <= 0.6 ? 1 : Math.abs(d) <= 1.25 ? 0.5 : 0;
    add(part, part === 1, part === 1 ? `Just the right length` : d < 0 ? 'A bit too short…' : 'Still too long');
  }
  if (w.fringe) add(h.fringe ? 1 : 0, h.fringe, h.fringe ? 'Love the fringe' : 'Where’s my fringe?');
  if (w.colour) add(h.colour === w.colour ? 1 : 0, h.colour === w.colour, h.colour === w.colour ? `Perfect ${COLOURS[w.colour].name}` : `I wanted ${COLOURS[w.colour].name}, not ${COLOURS[h.colour].name}`);
  else if (h.colour !== c.start.colour) add(0, false, 'I didn’t ask for a new colour!');
  if (w.streaks) add(h.streaks === w.streaks ? 1 : 0, h.streaks === w.streaks, h.streaks === w.streaks ? 'Cool streaks' : 'The streaks aren’t right');
  else if (h.streaks) add(0.5, false, 'Streaks? I didn’t ask for those');
  if (w.style) add(h.style === w.style ? 1 : 0, h.style === w.style, h.style === w.style ? `Love it ${STYLES[w.style].name}` : `I wanted it ${STYLES[w.style].name}`);
  if (w.nails) {
    const ok = h.nails === w.nails && (!w.nailArt || h.nailArt === w.nailArt);
    add(h.nails === w.nails ? (ok ? 1 : 0.6) : 0, ok, ok ? 'Gorgeous nails' : h.nails === w.nails ? 'The nail art isn’t right' : 'Not the nails I asked for');
  }
  if (w.acc?.length) {
    const have = w.acc.filter((a) => h.acc.includes(a)).length;
    add(have / w.acc.length, have === w.acc.length, have === w.acc.length ? 'Sparkly finishing touch' : `Missing ${w.acc.filter((a) => !h.acc.includes(a)).map((a) => ACCS[a].name).join(' and ')}`);
  }
  const extras = h.acc.filter((a) => !(w.acc ?? []).includes(a)).length + (h.nails && !w.nails ? 1 : 0);
  if (extras) add(Math.max(0, 1 - extras * (opts.strict ? 1 : 0.5)), false, 'A few extras I didn’t ask for');
  if (c.delicate && opts.hot) add(0, false, 'Ouch, that dryer was too hot for my delicate hair');

  const score = marks.reduce((a, m) => a + m.part, 0) / marks.length;
  const stars = (opts.strict
    ? (score >= 0.99 ? 3 : score >= 0.85 ? 2 : score >= 0.55 ? 1 : 0)
    : (score >= 0.95 ? 3 : score >= 0.75 ? 2 : score >= 0.45 ? 1 : 0)) as Grade['stars'];
  const price = c.services.reduce((a, s) => a + PRICES[s], 0);
  const full = Math.round(price * [0, 0.5, 0.8, 1][stars] * 100) / 100;
  const mistakes = marks.filter((m) => m.part === 0).length;
  const fine = Math.min(full, mistakes * MISTAKE_FINE);
  const pay = Math.round((full - fine) * 100) / 100;
  const tip = stars === 3 ? Math.round(price * 0.3 * Math.max(0, Math.min(1, chairLeft)) * 100) / 100 : 0;
  return { marks, score, stars, pay, tip, mistakes, fine };
}

/** The finished look the customer asked for (for the "I want this" picture). */
export function wantedLook(c: Pick<SalonCustomer, 'want' | 'start'>): HairLook {
  const w = c.want;
  return freshLook({
    length: w.length ?? c.start.length, fringe: w.fringe ?? c.start.fringe, colour: w.colour ?? c.start.colour, streaks: w.streaks ?? null,
    style: w.style ?? c.start.style, acc: w.acc ?? [], nails: w.nails ?? null, nailArt: w.nailArt ?? null,
  });
}

/* ---------- saved progress: see progress.ts ---------- */
export const SALON_KEY = 'pp-salon';
