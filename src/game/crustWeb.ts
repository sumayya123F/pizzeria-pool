// The town's own little web, for the phone's Search app: every shop and place in Slice Street has a site at a
// ".crust" address (bakery-bay.crust, golden-coin-bank.crust…), plus the weather, what's on, today's jobs and the
// recipe book. Every page is made from the game's own data, so it only ever tells you true things about the town.

import { BOOKS } from './books';
import { RANKS } from './career';
import { CLASS_GAMES } from './classGames';
import { SHOP_NAMES, TOWN } from './drive';
import { DEPTS } from './grocery';
import { RECIPES } from './recipes';
import { CLASSES, LUNCH, SCHOOL_END, SCHOOL_START } from './schoolDay';
import { clockLabel } from './clock';
import { TOWN_EVENTS, WEATHER, dayKey, eventsOn, jobsFor, townWeather, weatherShop } from './today';

export const TLD = '.crust';

export interface CrustRow { emoji?: string; text: string; note?: string; /** another page to open */ link?: string }
export interface CrustSection { title?: string; rows: CrustRow[] }
export interface CrustPage {
  addr: string;
  title: string;
  emoji: string;
  colour: string;
  tagline: string;
  /** what to search for on Maps ("Directions") */
  find?: string;
  sections: CrustSection[];
}

/** "Bakery Bay" → "bakery-bay" */
export const slug = (s: string) => s.toLowerCase().replace(/[’']/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const addrOf = (name: string) => slug(name) + TLD;

/** The street a building is on. */
const streetOf = (kind: string) => TOWN.shops.find((s) => s.kind === kind)?.street;

/** Your shops: business id → building kind on the map. */
const BIZ: { id: string; kind?: string; name: string; emoji: string; colour: string; tagline: string; about: string }[] = [
  { id: 'pizzeria', name: 'Pizzeria Pool', emoji: '🍕', colour: '#D9412B', tagline: 'Build pizzas to order', about: 'Pizzas made to order: pick the sauce, the cheese and the toppings, bake them in the oven, slice and serve. Families and regulars come in every day.' },
  { id: 'icecream', kind: 'IceCream', name: SHOP_NAMES.IceCream, emoji: '🍨', colour: '#E0557F', tagline: 'Churn, scoop & swirl by the sea', about: 'Ice cream by the sea: churn your own flavours, scoop cones and cups, and swirl sundaes with toppings.' },
  { id: 'bakery', kind: 'Bakery', name: SHOP_NAMES.Bakery, emoji: '🥐', colour: '#3DBE6A', tagline: 'Knead, bake and decorate by the sea', about: 'Bread, croissants and cakes: knead the dough, bake it golden, then decorate cakes the way customers ask.' },
  { id: 'salon', kind: 'Salon', name: SHOP_NAMES.Salon, emoji: '💇', colour: '#1F9A94', tagline: 'Wash, cut, colour & style', about: 'The hair salon on Curly Lane: wash, cut, colour and style every customer’s hair just how they want it.' },
  { id: 'cafe', kind: 'Cafe', name: SHOP_NAMES.Cafe, emoji: '☕', colour: '#1F8A8A', tagline: 'Pull shots, steam milk & pour latte art', about: 'The seaside café: pull espresso shots, steam the milk and pour latte art hearts and leaves.' },
];

/** Places in town that aren't yours. */
const PLACES: { kind: string; emoji: string; colour: string; tagline: string; about: string }[] = [
  { kind: 'Market', emoji: '🛒', colour: '#FF5A4E', tagline: 'Everything for your kitchen and your home', about: 'The town supermarket. Fill a trolley with toppings and supplies for your shop, or food for your cupboards at home.' },
  { kind: 'Hospital', emoji: '🏥', colour: '#E2412F', tagline: 'Doctors and nurses, ready to help', about: 'Doctors and nurses look after anyone who feels poorly.' },
  { kind: 'Bank', emoji: '🏦', colour: '#B8860B', tagline: 'Keep your money safe, and watch it grow', about: 'Put your money in the bank to keep it safe.' },
  { kind: 'PostOffice', emoji: '📮', colour: '#D93A2B', tagline: 'Parcels, letters and postcards', about: 'Send a parcel, a letter or a postcard.' },
  { kind: 'TownHall', emoji: '🏛️', colour: '#3B6FB6', tagline: 'Driving licences, and the mayor’s office', about: 'Get your driving licence here. The mayor’s office is upstairs.' },
  { kind: 'Office', emoji: '🏢', colour: '#2A8C88', tagline: 'Eight floors of busy offices', about: 'The tall tower on Cliff Road, with eight floors of offices and a view of the sea.' },
  { kind: 'Garage', emoji: '🔧', colour: '#F08A24', tagline: 'New cars, repairs and paint', about: 'Buy a new car, or get yours repaired and painted.' },
  { kind: 'Gas', emoji: '⛽', colour: '#2F8F46', tagline: 'Fuel up, and grab a snack', about: 'Fill up the tank before a long drive. Keep an eye on your fuel gauge!' },
  { kind: 'Library', emoji: '📚', colour: '#6C4BB4', tagline: 'Books to buy, and to read at home', about: 'Buy a book and read it on the shelf at home.' },
  { kind: 'Homes', emoji: '🛋️', colour: '#C2577A', tagline: 'Furniture, and houses for sale', about: 'Furniture for every room, and houses for sale all over town. Open the Homes app on your phone to look round.' },
  { kind: 'School', emoji: '🏫', colour: '#E0812B', tagline: 'Lessons, gold stars and a playground', about: 'Choose your class, sit at your desk, and play class games. Bring a lunch you cooked at home!' },
];

const money = (n: number) => (n === 0 ? 'Free' : `$${n.toFixed(2)}`);
const where = (kind?: string) => { const st = kind ? streetOf(kind) : undefined; return st ? `On ${st}` : undefined; };

function bizPage(b: (typeof BIZ)[number], now: number): CrustPage {
  const w = townWeather(now);
  const ws = weatherShop(w.id, b.id);
  const recipes = RECIPES.filter((r) => r.shop === b.id);
  const sections: CrustSection[] = [
    { rows: [{ emoji: 'ℹ️', text: b.about }, ...(where(b.kind) ? [{ emoji: '📍', text: where(b.kind)! }] : b.id === 'pizzeria' ? [{ emoji: '📍', text: 'At the start of town, with its own car park' }] : [])] },
  ];
  if (ws) sections.push({ title: 'Today', rows: [{ emoji: w.emoji, text: ws.note }] });
  sections.push({ title: 'Work here', rows: RANKS.map((r, i) => ({ emoji: r.emoji, text: r.name, note: i === 0 ? 'Where everyone starts' : i === RANKS.length - 1 ? 'The top job' : undefined })) });
  if (recipes.length) sections.push({ title: 'Make it at home', rows: recipes.map((r) => ({ emoji: r.emoji, text: r.name, note: r.blurb, link: `recipes${TLD}/${r.id}` })) });
  return { addr: addrOf(b.name), title: b.name, emoji: b.emoji, colour: b.colour, tagline: b.tagline, find: b.name, sections };
}

function placePage(p: (typeof PLACES)[number], now: number): CrustPage {
  const name = SHOP_NAMES[p.kind] ?? p.kind;
  const sections: CrustSection[] = [{ rows: [{ emoji: 'ℹ️', text: p.about }, ...(where(p.kind) ? [{ emoji: '📍', text: where(p.kind)! }] : [])] }];
  if (p.kind === 'Market') {
    const on = eventsOn(now).some((e) => e.id === 'market');
    sections.push({ title: 'Offers', rows: [{ emoji: '🧺', text: on ? 'Weekend market today: 20% off everything!' : 'Weekend market: 20% off everything on Saturdays and Sundays.' }] });
    sections.push({ title: 'Aisles', rows: DEPTS.map((d) => ({ text: d.sign })) });
  }
  if (p.kind === 'Library') sections.push({ title: 'Books', rows: BOOKS.map((b) => ({ emoji: b.emoji, text: `${b.title} by ${b.author}`, note: `${b.kind} · ${money(b.price)}` })) });
  if (p.kind === 'School') {
    sections.push({ title: 'The school day', rows: [
      { emoji: '🔔', text: `School starts at ${clockLabel(SCHOOL_START)}`, note: 'Be on time for a sticker!' },
      { emoji: '🍱', text: `Lunch ${clockLabel(LUNCH[0])} to ${clockLabel(LUNCH[1])}` },
      { emoji: '🎒', text: `Home time at ${clockLabel(SCHOOL_END)}` },
    ] });
    sections.push({ title: 'Classes', rows: CLASSES.map((c) => ({ emoji: c.emoji, text: c.name, note: `${c.teacher} · ${c.blurb}` })) });
    sections.push({ title: 'Class games', rows: CLASS_GAMES.map((g) => ({ emoji: g.emoji, text: g.name, note: g.blurb })) });
    sections.push({ title: 'Sports day', rows: [{ emoji: TOWN_EVENTS.sports.emoji, text: TOWN_EVENTS.sports.when, note: TOWN_EVENTS.sports.blurb }] });
  }
  return { addr: addrOf(name), title: name, emoji: p.emoji, colour: p.colour, tagline: p.tagline, find: name, sections };
}

/** Every site in town, as it is right now. */
export function crustPages(now = Date.now()): CrustPage[] {
  const w = townWeather(now);
  const today = eventsOn(now);
  const jobs = jobsFor(dayKey(now));
  const shops = BIZ.map((b) => bizPage(b, now));
  const places = PLACES.map((p) => placePage(p, now));
  const info: CrustPage[] = [
    {
      addr: `weather${TLD}`, title: 'Slice Street Weather', emoji: w.emoji, colour: '#3B8CC9', tagline: 'The weather in town right now',
      sections: [
        { title: 'Now', rows: [{ emoji: w.emoji, text: w.name, note: w.blurb }] },
        { title: 'All kinds of weather', rows: Object.values(WEATHER).map((x) => ({ emoji: x.emoji, text: x.name, note: x.blurb })) },
      ],
    },
    {
      addr: `whats-on${TLD}`, title: 'What’s on', emoji: '📅', colour: '#8C4BB4', tagline: 'Events in town this week',
      sections: [
        { title: 'Today', rows: today.length ? today.map((e) => ({ emoji: e.emoji, text: e.name, note: e.blurb })) : [{ emoji: '😌', text: 'Nothing special today' }] },
        { title: 'Every week', rows: Object.values(TOWN_EVENTS).map((e) => ({ emoji: e.emoji, text: e.name, note: `${e.when}. ${e.blurb}` })) },
      ],
    },
    {
      addr: `jobs${TLD}`, title: 'Jobs board', emoji: '📋', colour: '#2F8F46', tagline: 'Today’s three jobs (open the Today app to get paid)',
      sections: [{ title: 'Today', rows: jobs.map((j) => ({ emoji: j.emoji, text: j.text, note: `Pays $${j.pay.toFixed(2)}` })) }],
    },
    {
      addr: `recipes${TLD}`, title: 'Recipes', emoji: '📖', colour: '#C98236', tagline: 'Everything you can cook at home',
      sections: [{ rows: RECIPES.map((r) => ({ emoji: r.emoji, text: r.name, note: r.blurb, link: `recipes${TLD}/${r.id}` })) }],
    },
  ];
  const recipes: CrustPage[] = RECIPES.map((r) => ({
    addr: `recipes${TLD}/${r.id}`, title: r.name, emoji: r.emoji, colour: '#C98236', tagline: r.blurb,
    sections: [{ title: 'Steps', rows: r.steps.map((s, i) => ({ emoji: s.emoji, text: `${i + 1}. ${s.text}` })) }],
  }));
  const all = [...shops, ...places, ...info];
  const home: CrustPage = {
    addr: `slice-street${TLD}`, title: 'Slice Street', emoji: '🏘️', colour: '#E0812B', tagline: 'The town’s home page',
    sections: [
      { title: 'Today', rows: [{ emoji: w.emoji, text: w.name, link: `weather${TLD}` }, ...today.map((e) => ({ emoji: e.emoji, text: e.name, link: `whats-on${TLD}` }))] },
      { title: 'Your shops', rows: shops.map((p) => ({ emoji: p.emoji, text: p.title, note: p.addr, link: p.addr })) },
      { title: 'Around town', rows: places.map((p) => ({ emoji: p.emoji, text: p.title, note: p.addr, link: p.addr })) },
      { title: 'Handy', rows: info.map((p) => ({ emoji: p.emoji, text: p.title, note: p.addr, link: p.addr })) },
    ],
  };
  return [home, ...all, ...recipes];
}

/** What someone typed, as an address: "HTTPS://www.Bakery-Bay.crust/" → "bakery-bay.crust". Null if it isn't one. */
export function asAddr(typed: string): string | null {
  const t = typed.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
  return /^[a-z0-9-]+\.crust(\/[a-z0-9-]+)?$/.test(t) ? t : null;
}

/** The page at an address, if there is one. */
export const pageAt = (pages: readonly CrustPage[], addr: string) => pages.find((p) => p.addr === addr) ?? null;

/** Search results, best first. Every word has to match somewhere. */
export function searchCrust(pages: readonly CrustPage[], q: string): CrustPage[] {
  const words = q.toLowerCase().replace(/\.crust\b/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
  if (!words.length) return [];
  const scored: { p: CrustPage; s: number }[] = [];
  for (const p of pages) {
    const title = p.title.toLowerCase(), addr = p.addr, tag = p.tagline.toLowerCase();
    const body = p.sections.flatMap((s) => [s.title ?? '', ...s.rows.flatMap((r) => [r.text, r.note ?? ''])]).join(' ').toLowerCase();
    let s = 0, all = true;
    for (const w of words) {
      const t = title.includes(w) ? 10 : addr.includes(w) ? 8 : tag.includes(w) ? 4 : body.includes(w) ? 1 : 0;
      if (!t) { all = false; break; }
      s += t + (title.split(/\W+/).includes(w) ? 3 : 0);
    }
    if (all) scored.push({ p, s: s - (p.addr.includes('/') ? 2 : 0) });
  }
  return scored.sort((a, b) => b.s - a.s).map((x) => x.p);
}
