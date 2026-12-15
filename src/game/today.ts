// Today in Slice Street: the weather (it changes every few hours, the same for everyone), what's on in town
// (the weekend market, fireworks night, school sports day) and three small jobs a day for the jobs board.

/* ---------- the weather ---------- */

export type WeatherId = 'sunny' | 'cloudy' | 'rain' | 'snow';
export interface Weather { id: WeatherId; emoji: string; name: string; blurb: string }
export const WEATHER: Record<WeatherId, Weather> = {
  sunny: { id: 'sunny', emoji: '☀️', name: 'Sunny', blurb: 'Beach weather! Sundae Shore gets a crowd.' },
  cloudy: { id: 'cloudy', emoji: '⛅', name: 'Cloudy', blurb: 'A grey, quiet day in town.' },
  rain: { id: 'rain', emoji: '🌧️', name: 'Rain', blurb: 'Slippery roads: drive gently! Everyone wants a hot drink at Latte Lagoon.' },
  snow: { id: 'snow', emoji: '❄️', name: 'Snow', blurb: 'Icy roads! Hot drinks sell fast at Latte Lagoon; Sundae Shore is quiet.' },
};
/** The weather holds for this long (real time), then it may change. */
export const WEATHER_MS = 3 * 60 * 60 * 1000;

/** A number from 0 to 1 that's the same for everyone for the same key. */
export function hash01(key: number): number {
  let x = (key | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** The town's weather now: snow only in winter (December to February), more sun in summer. */
export function townWeather(now = Date.now()): Weather {
  const r = hash01(Math.floor(now / WEATHER_MS));
  const m = new Date(now).getMonth();
  const winter = m === 11 || m <= 1, summer = m >= 5 && m <= 7;
  const id: WeatherId = winter ? (r < 0.25 ? 'snow' : r < 0.5 ? 'rain' : r < 0.75 ? 'cloudy' : 'sunny')
    : summer ? (r < 0.6 ? 'sunny' : r < 0.8 ? 'cloudy' : 'rain')
    : r < 0.4 ? 'sunny' : r < 0.7 ? 'cloudy' : 'rain';
  return WEATHER[id];
}

/** How the weather changes the roads: grip (1 is dry), and what you see. */
export function weatherRoad(w: WeatherId): { sky: 'clear' | 'rain'; snow: boolean; grip: number } {
  return w === 'rain' ? { sky: 'rain', snow: false, grip: 0.45 } : w === 'snow' ? { sky: 'rain', snow: true, grip: 0.6 } : { sky: 'clear', snow: false, grip: 1 };
}

/** How the weather changes a day in one of your shops: more (or fewer) customers, and a word about why. */
export function weatherShop(w: WeatherId, biz: string): { extra: number; note: string } | null {
  if (biz === 'icecream' && w === 'sunny') return { extra: 2, note: '☀️ Sunny: a beach crowd is on its way! 2 more customers today.' };
  if (biz === 'icecream' && w === 'snow') return { extra: -1, note: '❄️ Snow: it’s a bit cold for ice cream. One fewer customer today.' };
  if (biz === 'cafe' && (w === 'rain' || w === 'snow')) return { extra: 2, note: `${WEATHER[w].emoji} ${WEATHER[w].name}: everyone wants something hot! 2 more customers today.` };
  return null;
}

/* ---------- what's on in town ---------- */

export type TownEventId = 'market' | 'fireworks' | 'sports';
export interface TownEvent { id: TownEventId; emoji: string; name: string; when: string; blurb: string }
export const TOWN_EVENTS: Record<TownEventId, TownEvent> = {
  market: { id: 'market', emoji: '🧺', name: 'Weekend market', when: 'Saturdays and Sundays', blurb: 'Green Basket Market has 20% off everything.' },
  fireworks: { id: 'fireworks', emoji: '🎆', name: 'Fireworks night', when: 'Friday and Saturday nights', blurb: 'Drive round town after dark and look up at the sky over the sea!' },
  sports: { id: 'sports', emoji: '🏅', name: 'School sports day', when: 'Wednesdays', blurb: 'Race in the sprint and the egg-and-spoon at Slice Street School. Medals and pocket money!' },
};
/** The market discount on weekend market days. */
export const MARKET_OFF = 0.2;

/** Today's events (by your own calendar day). Fireworks are today's even before it's dark. */
export function eventsOn(now = Date.now()): TownEvent[] {
  const d = new Date(now).getDay();
  const out: TownEvent[] = [];
  if (d === 0 || d === 6) out.push(TOWN_EVENTS.market);
  if (d === 5 || d === 6) out.push(TOWN_EVENTS.fireworks);
  if (d === 3) out.push(TOWN_EVENTS.sports);
  return out;
}
export const isOn = (id: TownEventId, now = Date.now()) => eventsOn(now).some((e) => e.id === id);
/** A market price on a weekend market day. */
export const marketPrice = (price: number, now = Date.now()) => (isOn('market', now) ? Math.round(price * (1 - MARKET_OFF) * 100) / 100 : price);

/* ---------- the daily jobs board ---------- */

/** Things you do round town that jobs look for. */
export type Deed =
  | { kind: 'visit'; place: string }
  | { kind: 'shift'; biz: string }
  | { kind: 'lesson'; right: number }
  | { kind: 'customer' }
  | { kind: 'cook' }
  | { kind: 'market' }
  | { kind: 'race'; place: number }
  | { kind: 'game'; game: string }
  | { kind: 'taxi' }
  | { kind: 'pet' };

export interface Job { id: string; emoji: string; text: string; need: number; pay: number; rep: number; match: (d: Deed) => boolean; /** at most one job a day from a group */ group?: string }

const visit = (id: string, emoji: string, place: string, text: string): Job => ({ id, emoji, text, need: 1, pay: 3, rep: 1, group: 'visit', match: (d) => d.kind === 'visit' && d.place === place });
const shift = (biz: string, emoji: string, name: string): Job => ({ id: 'shift-' + biz, emoji, text: `Work a shift at ${name}`, need: 1, pay: 6, rep: 2, group: 'shift', match: (d) => d.kind === 'shift' && d.biz === biz });

export const JOBS: Job[] = [
  visit('library', '📚', 'Library', 'Visit Willow Lane Library'),
  visit('hospital', '🏥', 'Hospital', 'Pop into the hospital'),
  visit('bank', '🏦', 'Bank', 'Go to the bank'),
  visit('post', '📮', 'PostOffice', 'Go to the post office'),
  visit('homes', '🛋️', 'Homes', 'Look round Snug Harbour Homes'),
  visit('school', '🏫', 'School', 'Go to Slice Street School'),
  { id: 'lesson-star', emoji: '🌟', text: 'Get 5 out of 5 in a school lesson', need: 1, pay: 6, rep: 2, group: 'lesson', match: (d) => d.kind === 'lesson' && d.right >= 5 },
  { id: 'lessons-2', emoji: '✏️', text: 'Go to 2 lessons at school', need: 2, pay: 5, rep: 2, group: 'lesson', match: (d) => d.kind === 'lesson' },
  { id: 'class-game', emoji: '🎲', text: 'Play a class game at school', need: 1, pay: 4, rep: 1, group: 'lesson', match: (d) => d.kind === 'game' },
  { id: 'art', emoji: '🎨', text: 'Hand in a picture in art class', need: 1, pay: 4, rep: 1, group: 'lesson', match: (d) => d.kind === 'game' && d.game === 'art' },
  shift('pizzeria', '🍕', 'Pizzeria Pool'),
  shift('bakery', '🥐', 'Bakery Bay'),
  shift('icecream', '🍦', 'Sundae Shore'),
  shift('salon', '💇', 'Snip Lagoon'),
  shift('cafe', '☕', 'Latte Lagoon'),
  { id: 'customer', emoji: '🛍️', text: 'Be a customer at one of your shops', need: 1, pay: 4, rep: 1, match: (d) => d.kind === 'customer' },
  { id: 'cook', emoji: '🍳', text: 'Cook a recipe at home', need: 1, pay: 4, rep: 2, match: (d) => d.kind === 'cook' },
  { id: 'market', emoji: '🛒', text: 'Do the shopping at Green Basket Market', need: 1, pay: 4, rep: 1, match: (d) => d.kind === 'market' },
];
export const JOB_BY = Object.fromEntries(JOBS.map((j) => [j.id, j])) as Record<string, Job>;
/** A bonus for finishing all three. */
export const ALL_DONE_BONUS = 10;

/** Your calendar day, e.g. "2026-12-14". */
export const dayKey = (now = Date.now()) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Today's three jobs: the same all day, a different mix each day; never two of a kind (two shifts, two visits…). */
export function jobsFor(key: string, pool: readonly Job[] = JOBS): Job[] {
  let seed = 0;
  for (const ch of key) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
  const left = [...pool];
  const out: Job[] = [];
  for (let i = 0; out.length < 3 && left.length; i++) {
    const j = left.splice(Math.floor(hash01(seed + i * 7919) * left.length), 1)[0];
    if (j.group && out.some((o) => o.group === j.group)) continue;
    out.push(j);
  }
  return out;
}

export interface JobsSave { v: 1; day: string; done: Record<string, number>; paid: string[]; bonus: boolean }
export const freshJobs = (day: string): JobsSave => ({ v: 1, day, done: {}, paid: [], bonus: false });
export function loadJobs(raw: string | null, day: string): JobsSave {
  try {
    const o = JSON.parse(raw ?? '');
    if (!o || o.v !== 1 || o.day !== day) return freshJobs(day);
    const done: Record<string, number> = {};
    for (const [k, v] of Object.entries(o.done ?? {})) if (JOB_BY[k] && typeof v === 'number') done[k] = Math.max(0, Math.min(99, Math.floor(v)));
    return { v: 1, day, done, paid: Array.isArray(o.paid) ? o.paid.filter((x: unknown) => typeof x === 'string' && JOB_BY[x as string]) : [], bonus: o.bonus === true };
  } catch { return freshJobs(day); }
}
/** Count a deed towards today's jobs. Returns the new save and the jobs it just finished. */
export function recordDeed(s: JobsSave, d: Deed): { save: JobsSave; finished: Job[] } {
  const finished: Job[] = [];
  const done = { ...s.done };
  for (const j of jobsFor(s.day)) {
    if (!j.match(d)) continue;
    const before = done[j.id] ?? 0;
    if (before >= j.need) continue;
    done[j.id] = before + 1;
    if (done[j.id] >= j.need) finished.push(j);
  }
  return { save: { ...s, done }, finished };
}
