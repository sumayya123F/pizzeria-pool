// Snip Lagoon: who comes in and when. Regulars with stories, the critic, influencers, families, wedding parties,
// wriggly kids, the weekly event days, the seasons, the daily special and how the day gets harder.
// Pure logic only (no React).
import type { Rnd } from '../lib/svg';
import {
  COLOURS, NAMES, SHIRTS, SKINS, freshLook, makeCustomer, pick, speech, styleFits, unlocked,
  type AccId, type ColourId, type HairLook, type HairStyle, type SalonCustomer, type Service, type Want,
} from './look';

/* ---------- levels (the perks people care about here; names and XP live in progress.ts) ---------- */

export const levelPerks = (n: number) => ({
  regulars: n >= 2,
  challenges: n >= 3,
  families: n >= 4,
  picture: n >= 5,
  critic: n >= 6,
  influencer: n >= 7,
  tipMult: 1 + (n >= 7 ? 0.1 : 0) + (n >= 8 ? 0.1 : 0),
});

/* ---------- difficulty ---------- */

export interface Difficulty {
  /** multiplies how long people wait */
  patience: number;
  /** seconds between arrivals */
  gap: number;
  /** extra chance of asking for each service */
  push: number;
}
/** How hard it is: `frac` is how far through the day (0 morning … 1 closing). Harder later in the day and over the days. */
export function difficulty(day: number, frac: number): Difficulty {
  const d = Math.max(0, day - 1);
  const f = Math.max(0, Math.min(1, frac));
  return {
    patience: Math.max(0.55, 1 - Math.min(0.3, d * 0.025) - f * 0.2),
    gap: Math.max(9, 24 - Math.min(10, d * 0.8) - f * 5),
    push: Math.min(0.25, d * 0.015 + f * 0.1),
  };
}
/** How many people come in on a day (before groups and events). */
export const peopleOn = (day: number) => Math.min(9, 4 + Math.floor((day + 1) / 2));

/* ---------- weekly events ---------- */

export type EventId = 'none' | 'kids' | 'prom' | 'wedding';
export interface SalonEvent { id: EventId; title: string; emoji: string; blurb: string; payMult: number; extra: number }
export const EVENTS: Record<EventId, SalonEvent> = {
  none: { id: 'none', title: 'An ordinary day', emoji: '☀️', blurb: '', payMult: 1, extra: 0 },
  kids: { id: 'kids', title: 'Kids’ club day', emoji: '🧒', blurb: 'School’s out! Lots of kids, and plenty of them can’t sit still. Keep the lollies handy.', payMult: 1, extra: 1 },
  prom: { id: 'prom', title: 'Prom night', emoji: '🪩', blurb: 'Everyone wants an updo and some sparkle for the dance. Prom looks pay 25% more.', payMult: 1.25, extra: 1 },
  wedding: { id: 'wedding', title: 'Wedding party', emoji: '💐', blurb: 'A bride and her bridesmaids arrive together and want matching looks. Do them all well for a big bonus!', payMult: 1, extra: 0 },
};
/** The week: day 3 is kids' club, day 5 prom night (from level 3), day 7 a wedding party (from level 5). */
export function eventFor(day: number, level: number): SalonEvent {
  const d = ((Math.max(1, day) - 1) % 7) + 1;
  if (d === 3) return EVENTS.kids;
  if (d === 5 && level >= 3) return EVENTS.prom;
  if (d === 7 && level >= 5) return EVENTS.wedding;
  return EVENTS.none;
}

/* ---------- seasons ---------- */

export type Season = 'none' | 'winter' | 'spring' | 'summer' | 'halloween';
export const SEASONS: { id: Season; label: string; emoji: string; look: string; want: Want }[] = [
  { id: 'none', label: 'No theme', emoji: '🏝️', look: '', want: {} },
  { id: 'winter', label: 'Winter frost', emoji: '❄️', look: 'Frosty silver with glitter', want: { colour: 'silver', acc: ['glitter'] } },
  { id: 'spring', label: 'Spring blossom', emoji: '🌸', look: 'Blossom pink with a flower', want: { colour: 'pink', acc: ['flower'] } },
  { id: 'summer', label: 'Summer lagoon', emoji: '🏖️', look: 'Mint beach waves', want: { colour: 'mint', style: 'waves' } },
  { id: 'halloween', label: 'Spooky season', emoji: '🎃', look: 'Purple spooky spikes', want: { colour: 'purple', style: 'spikes' } },
];
export const SEASON_BY = Object.fromEntries(SEASONS.map((s) => [s.id, s])) as Record<Season, (typeof SEASONS)[number]>;
export function seasonOf(date: Date): Season {
  const m = date.getMonth();
  if (m === 9) return 'halloween';
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'none';
}
export const SEASON_BONUS = 2;

/* ---------- daily special ---------- */

export const SPECIAL_BONUS = 3;
const SPECIAL_ORDER: Service[] = ['cut', 'colour', 'style', 'nails', 'extras', 'streaks'];
/** One service pays a bonus each day (only services you have). */
export function dailySpecial(day: number, level: number): Service {
  const u = unlocked(level);
  const list = SPECIAL_ORDER.filter((s) => u.has(s));
  return list[(Math.max(1, day) - 1) % list.length];
}

/* ---------- regulars ---------- */

export interface Regular {
  id: string; name: string; skin: string; shirt: string; kid: boolean;
  /** their hair when they walk in */
  start: Partial<HairLook>;
  /** the usual */
  usual: Want;
  /** the level they start visiting from */
  from: number;
  hello: string;
  /** one line per visit: their story unfolds */
  story: string[];
}
export const REGULARS: Regular[] = [
  { id: 'pearl', name: 'Granny Pearl', skin: '#F5D0B0', shirt: '#8E4FA3', kid: false, from: 2, hello: 'Hello, dearie!',
    start: { length: 7, colour: 'silver', style: 'loose' }, usual: { length: 6 },
    story: ['I’m new in town. My grandson said this is the best salon by the lagoon.', 'I joined the bowling club! I knocked down nine pins.', 'I won the bowling trophy! Can you believe it?', 'My grandson is getting married next month. I must look my best!', 'The wedding was wonderful. Everyone asked who does my hair. I told them: you!'] },
  { id: 'dez', name: 'Dez', skin: '#A86F4C', shirt: '#2B2B3A', kid: false, from: 5, hello: 'Yo! Ready to rock?',
    start: { length: 3, colour: 'black', style: 'loose' }, usual: { length: 2, style: 'spikes' },
    story: ['I play drums in a band. We’re called The Soggy Seagulls.', 'We got our first gig: at the pier café!', 'Someone threw a fish at us. I think it was a compliment.', 'We’re recording a song! It’s called “Snip Snip Lagoon”.', 'Our song is on the radio! I told the DJ about you.'] },
  { id: 'marisol', name: 'Marisol', skin: '#C68B5E', shirt: '#E08A1E', kid: false, from: 2, hello: 'Hi! Fresh flowers for the front desk!',
    start: { length: 9, colour: 'brown', style: 'loose' }, usual: { length: 8.5, colour: 'auburn' },
    story: ['I sell flowers at the market. These are for you!', 'A bee followed me all the way here today.', 'I’m growing a sunflower taller than the lighthouse. Nearly.', 'I’m opening my own flower shop! Next door to the bakery.', 'The flower shop is open! Come and pick a bunch, on me.'] },
  { id: 'juniper', name: 'Little Juniper', skin: '#7A4B2C', shirt: '#F28DB2', kid: true, from: 5, hello: 'Hiii! I lost a tooth!',
    start: { length: 6, colour: 'black', style: 'curls' }, usual: { style: 'puffs', acc: ['bow'] },
    story: ['I lost a tooth! The tooth fairy gave me a shiny coin.', 'I can do a cartwheel now. Watch! … Okay, maybe later.', 'I’m in the school play. I’m a jellyfish!', 'The play is tonight! Jellyfish need fancy hair.', 'I was the best jellyfish. Everyone clapped for my puffs!'] },
  { id: 'okafor', name: 'Mr Okafor', skin: '#5A3820', shirt: '#3B6FB6', kid: false, from: 4, hello: 'Good morning! The usual, if you please.',
    start: { length: 3.5, colour: 'black', style: 'loose' }, usual: { length: 1.5, nails: 'black' },
    story: ['I teach maths at the school. Tidy hair, tidy sums.', 'A student found a mistake in my sums today. I was very proud of her.', 'I’ve started learning the trumpet. The neighbours are… patient.', 'I’m playing the trumpet at the town fair!', 'The fair was a hit. I played in tune. Mostly.'] },
  { id: 'skye', name: 'Skye', skin: '#E8B48F', shirt: '#2E9E8A', kid: false, from: 5, hello: 'Hey! I skated all the way here.',
    start: { length: 8, colour: 'blonde', style: 'loose' }, usual: { colour: 'mint', style: 'braid' },
    story: ['I skate at the ramp by the beach. Mint hair goes faster. Science.', 'I landed my first kickflip!', 'I fell off the ramp into the lagoon. The fish were not impressed.', 'There’s a skate contest on Saturday!', 'I came second! My braid didn’t come undone even once.'] },
];
export const REGULAR_BY = Object.fromEntries(REGULARS.map((r) => [r.id, r])) as Record<string, Regular>;
export const MAX_HEARTS = 5;
/** Loyalty: a 3-star visit wins a heart, a bad one (or walking out) loses one. */
export const nextHearts = (hearts: number, stars: number, walkedOut: boolean) =>
  Math.max(0, Math.min(MAX_HEARTS, hearts + (walkedOut || stars <= 1 ? -1 : stars === 3 ? 1 : 0)));
/** Doing a regular's usual right without peeking at the book. */
export const REMEMBER_BONUS = 3;

const servicesFor = (w: Want): Service[] => {
  const s: Service[] = ['wash'];
  if (w.length != null || w.fringe) s.push('cut');
  if (w.colour) s.push('colour');
  if (w.streaks) s.push('streaks');
  if (w.style) s.push('style');
  if (w.nails) s.push('nails');
  if (w.acc?.length) s.push('extras');
  return s;
};

/** A regular walking in for a visit (`visits`: how many times they've been before). */
export function regularCustomer(r: Regular, id: number, visits: number, rnd: Rnd): SalonCustomer {
  const start = freshLook({ ...r.start, dirty: 0.7 + rnd() * 0.3, messy: 0.6 + rnd() * 0.4 });
  const story = r.story[Math.min(visits, r.story.length - 1)];
  return {
    id, name: r.name, kid: r.kid,
    look: { skin: r.skin, hair: COLOURS[start.colour].hex, hairStyle: 3, shirt: r.shirt },
    start, want: { ...r.usual }, services: servicesFor(r.usual),
    says: visits > 0 ? `${r.hello} The usual, please!` : speech(r.usual, r.kid, rnd),
    intro: story, patience: 95, maxPatience: 95, regular: true, kind: 'regular', regularId: r.id,
  };
}

/* ---------- special visitors ---------- */

const CRITICS = ['Rosalind Quill', 'Basil Primm', 'Ottoline Snoot'];
const INFLUENCERS = ['Kiki Glow', 'Jazz Sparkle', 'Milo Trend', 'Coco Shine'];

/** The critic: picky about everything, and writes a review for the Lagoon Gazette. */
export function criticCustomer(level: number, id: number, r: Rnd): SalonCustomer {
  const c = makeCustomer(level, id, r, { kid: 0, push: 0.2, patience: 0.8 });
  return { ...c, name: pick(r, CRITICS), kind: 'critic', intro: 'I write for the Lagoon Gazette. Impress me.', says: c.says.replace(/^(Hi there!|Hello!|Morning!)/, 'Good day.') };
}
/** An influencer: shows a picture, wants exactly that and nothing else. A perfect look goes viral. */
export function influencerCustomer(level: number, id: number, r: Rnd): SalonCustomer {
  let c = makeCustomer(level, id, r, { kid: 0, push: 0.3, patience: 0.85 });
  for (let i = 0; i < 5 && c.services.length < 3; i++) c = makeCustomer(level, id, r, { kid: 0, push: 0.3, patience: 0.85 });
  return { ...c, name: pick(r, INFLUENCERS), kind: 'influencer', picture: true, intro: 'Hiii followers! Getting my hair done at Snip Lagoon!', says: 'Make me look EXACTLY like this picture. Nothing extra!' };
}

/** A wedding party: the bride, and bridesmaids who all want the same look. */
export function weddingParty(level: number, firstId: number, group: number, r: Rnd, size = 4): SalonCustomer[] {
  const u = unlocked(level);
  const updos: HairStyle[] = (['braid', 'bun', 'ponytail', 'curls', 'waves'] as HairStyle[]).filter((s) => u.has('fancy') || s === 'curls' || s === 'waves');
  const style = pick(r, updos);
  const acc: AccId[] = u.has('extras') ? ['flower'] : [];
  const out: SalonCustomer[] = [];
  for (let i = 0; i < size; i++) {
    const bride = i === 0;
    const startLen = 7 + Math.round(r() * 3);
    const start = freshLook({ length: startLen, colour: pick(r, ['brown', 'blonde', 'black', 'auburn'] as ColourId[]), dirty: 0.6 + r() * 0.4, messy: 0.5 + r() * 0.5 });
    const want: Want = { style: styleFits(style, startLen) ? style : 'waves', ...(acc.length ? { acc: bride ? ['flower', 'band'] as AccId[] : acc } : {}) };
    if (bride && u.has('nails')) want.nails = 'pink';
    const name = bride ? 'The bride, ' + pick(r, NAMES) : pick(r, NAMES);
    out.push({
      id: firstId + i, name, kid: false, kind: 'bride', group,
      look: { skin: pick(r, SKINS), hair: COLOURS[start.colour].hex, hairStyle: 3, shirt: bride ? '#FFFFFF' : '#F49AC1' },
      start, want, services: servicesFor(want), says: speech(want, false, r), intro: bride ? 'It’s my wedding day!' : 'I’m a bridesmaid! We all match.',
      patience: 160, maxPatience: 160,
    });
  }
  return out;
}

/** A family: a grown-up and two kids, who come in together. */
export function family(level: number, firstId: number, group: number, r: Rnd): SalonCustomer[] {
  return [0, 1, 2].map((i) => ({ ...makeCustomer(level, firstId + i, r, { kid: i === 0 ? 0 : 1 }), kind: 'family' as const, group, patience: 110, maxPatience: 110 }));
}

/* ---------- the day plan ---------- */

export interface Arrival { at: number; c: SalonCustomer }
export interface PlanOpts {
  day: number; level: number; rnd: Rnd;
  season?: Season;
  /** regulars you have met: id → visits */
  visits?: Record<string, number>;
  /** an influencer made you go viral: one extra customer */
  viral?: boolean;
}
export const FAMILY_BONUS = 4;
export const WEDDING_BONUS = 10;

/** Everyone who comes in today and when (in seconds after opening). There's a rush hour in the middle. */
export function planDay(o: PlanOpts): { arrivals: Arrival[]; rushAt: number; event: SalonEvent } {
  const { day, level, rnd } = o;
  const perks = levelPerks(level);
  const ev = eventFor(day, level);
  const n = peopleOn(day) + ev.extra + (o.viral ? 1 : 0);
  const out: Arrival[] = [];
  let id = 1, t = 2, group = 1;
  const rushIdx = n >= 4 ? Math.floor(n * 0.45) : -1;
  let rushAt = -1;
  const season = o.season ?? 'none';
  const seasonal = SEASON_BY[season].want;
  for (let i = 0; i < n; i++) {
    const frac = i / Math.max(1, n - 1);
    const dif = difficulty(day, frac);
    const kidShare = ev.id === 'kids' ? 0.8 : 0.35;
    let c = makeCustomer(level, id, rnd, { kid: kidShare, push: dif.push, patience: dif.patience });
    if (c.kid && day >= 2 && rnd() < (ev.id === 'kids' ? 0.6 : 0.35)) c = { ...c, wriggly: true };
    if (!c.kid && rnd() < 0.2) c = { ...c, delicate: true };
    if (perks.picture && rnd() < 0.25) c = { ...c, picture: true };
    if (ev.id === 'prom' && !c.kid) c = promify(c, level, rnd);
    else if (season !== 'none' && rnd() < 0.2) c = seasonify(c, seasonal, level, rnd);
    if (i === rushIdx) {
      rushAt = t;
      for (let k = 0; k < 3 && i < n; k++, i++) { out.push({ at: t, c: { ...c, id, rush: true } }); id++; c = makeCustomer(level, id, rnd, { kid: kidShare, push: dif.push, patience: dif.patience * 1.1 }); }
      i--;
      t += dif.gap * 1.5;
      continue;
    }
    out.push({ at: t, c: { ...c, id } });
    id++;
    t += dif.gap * (0.75 + rnd() * 0.5);
  }
  const put = (at: number, list: SalonCustomer[]) => { for (const c of list) out.push({ at, c: { ...c, id: id++ } }); };
  // a regular (or two) drop by
  if (perks.regulars) {
    const can = REGULARS.filter((r) => r.from <= level);
    const r = can[(day + Math.floor(rnd() * can.length)) % can.length];
    put(6 + rnd() * t * 0.5, [regularCustomer(r, 0, o.visits?.[r.id] ?? 0, rnd)]);
  }
  if (perks.families && day % 3 === 0) put(t * 0.7, family(level, 0, group++, rnd));
  if (perks.critic && day % 4 === 2) put(t * 0.6, [criticCustomer(level, 0, rnd)]);
  if (perks.influencer && day % 3 === 1) put(t * 0.4, [influencerCustomer(level, 0, rnd)]);
  if (ev.id === 'wedding') put(t * 0.3, weddingParty(level, 0, group++, rnd));
  out.sort((a, b) => a.at - b.at);
  return { arrivals: out, rushAt, event: ev };
}

function promify(c: SalonCustomer, level: number, r: Rnd): SalonCustomer {
  const u = unlocked(level);
  const len = c.want.length ?? c.start.length;
  const opts = (['bun', 'braid', 'ponytail', 'curls', 'waves'] as HairStyle[]).filter((s) => (u.has('fancy') || s === 'curls' || s === 'waves') && styleFits(s, len) && s !== c.start.style);
  if (!opts.length || !u.has('style')) return c;
  const want: Want = { ...c.want, style: pick(r, opts), ...(u.has('extras') ? { acc: ['glitter'] as AccId[] } : {}) };
  return { ...c, want, services: servicesFor(want), says: speech(want, false, r), intro: 'It’s prom tonight!' };
}
function seasonify(c: SalonCustomer, sw: Want, level: number, r: Rnd): SalonCustomer {
  const u = unlocked(level);
  const want: Want = { ...c.want };
  if (sw.colour && u.has('colour') && c.start.colour !== sw.colour) want.colour = sw.colour;
  if (sw.style && u.has('fancy') && styleFits(sw.style, want.length ?? c.start.length)) want.style = sw.style;
  if (sw.acc && u.has('extras')) want.acc = sw.acc;
  if (JSON.stringify(want) === JSON.stringify(c.want)) return c;
  delete want.streaks;
  return { ...c, want, services: servicesFor(want), says: speech(want, c.kid, r), seasonal: true, intro: 'I want the season’s look!' };
}

export { servicesFor, SHIRTS };
