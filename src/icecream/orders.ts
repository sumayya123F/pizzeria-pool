// Sundae Shore: what customers order. Each order is a list of items; each item is made at one station.
// The items, the customers who order them (kids, families, regulars, fans of your inventions) and the
// words they say. Pure logic, no React: a van window can reuse every bit of it.
import type { Look } from '../game/shop';
import type { Rnd } from '../lib/svg';
import {
  CRUNCH_BY, FLAVOUR_BY, JUICE_BY, SAUCE_BY, SHAKE_TOP_BY, SHELL_BY, SOFT_BY, SYRUP_BY, VESSEL_NAME,
  type Flavour, type ServeStation, type Thing, type Vessel,
} from './data';
import type { Amount, Pattern } from './mechanics';

/* ---------- order items ---------- */

export interface ScoopItem { kind: 'scoop'; vessel: Vessel; /** bottom to top */ scoops: string[] }
export interface SwirlItem { kind: 'swirl'; mix: string; vessel: 'cone' | 'cup'; /** layers tall: 3 small, 4 regular, 5 tall */ height: 3 | 4 | 5 }
export interface SauceItem { kind: 'sauce'; flavour: string; sauce: string; pattern: Pattern; amount: Amount }
export interface DipItem { kind: 'dip'; mix: string; shell: string; /** crunchy bits to roll in, or none */ coat: string | null }
export type SundaeLayer = { t: 'scoop'; id: string } | { t: 'sauce'; id: string } | { t: 'crunch'; id: string };
export interface SundaeItem { kind: 'sundae'; style: 'sundae' | 'split'; layers: SundaeLayer[]; cream: boolean; cherry: boolean }
export interface ShakeItem { kind: 'shake'; flavour: string; syrup: string | null; tops: string[] }
export interface LollyItem { kind: 'lolly'; /** juice stripes, bottom (tip) to top (stick end) */ stripes: string[] }

export type OrderItem = (ScoopItem | SwirlItem | SauceItem | DipItem | SundaeItem | ShakeItem | LollyItem) & { id: string };
export type ItemKind = OrderItem['kind'];
export type ItemOf<K extends ItemKind> = Extract<OrderItem, { kind: K }>;

/* ---------- customers ---------- */

export type Who = 'adult' | 'kid' | 'family' | 'regular';
export interface Order {
  id: string;
  name: string;
  look: Look;
  who: Who;
  items: OrderItem[];
  /** seconds they'll wait */
  patience: number;
  /** family and friends who came along */
  party?: Look[];
  /** a regular (id from ICE_REGULARS) */
  regular?: string;
  /** the regular just says "the usual" */
  usual?: boolean;
  /** an invention they ask for by name */
  fan?: string;
  /** the food critic: picky, and writes a review */
  critic?: boolean;
  /** a big-event order */
  big?: 'party' | 'tower';
}

export interface IceRegular { id: string; name: string; look: Look; hello: string; quirk: string; /** first day they come */ day: number; usual: ItemSpec[] }
/** An order item before it gets its id. */
export type ItemSpec = OrderItem extends infer T ? T extends OrderItem ? Omit<T, 'id'> : never : never;

export const ICE_REGULARS: IceRegular[] = [
  { id: 'pearl', name: 'Granny Pearl', look: { skin: '#F5D0B0', hair: '#D8D8D8', hairStyle: 2, shirt: '#7FB7E8' }, hello: 'Hello, dearie!', quirk: 'Walks her dog on the pier every afternoon.', day: 1,
    usual: [{ kind: 'scoop', vessel: 'waffle', scoops: ['vanilla', 'strawberry'] }] },
  { id: 'jo', name: 'Surfer Jo', look: { skin: '#C98E62', hair: '#F2C14E', hairStyle: 3, shirt: '#2AA6A0' }, hello: 'Waves are gnarly today!', quirk: 'Always straight off the board, always the tallest twist.', day: 1,
    usual: [{ kind: 'swirl', mix: 'twist', vessel: 'cone', height: 5 }] },
  { id: 'bloom', name: 'Mr Bloom', look: { skin: '#7A4B2C', hair: '#2B2118', hairStyle: 0, shirt: '#E07A9A' }, hello: 'Good afternoon!', quirk: 'Runs the flower stall. Loves a proper sundae.', day: 2,
    usual: [{ kind: 'sundae', style: 'sundae', layers: [{ t: 'scoop', id: 'vanilla' }, { t: 'sauce', id: 'chocolate' }, { t: 'scoop', id: 'chocolate' }], cream: true, cherry: true }] },
  { id: 'finn', name: 'Little Finn', look: { skin: '#F5D0B0', hair: '#B23A2A', hairStyle: 1, shirt: '#FFC94A' }, hello: 'Hiii! I got my pocket money!', quirk: 'Six years old. Stripes are the best.', day: 3,
    usual: [{ kind: 'lolly', stripes: ['cherry', 'orange', 'lemon'] }] },
  { id: 'dee', name: 'Coach Dee', look: { skin: '#A06A42', hair: '#5A3A22', hairStyle: 0, shirt: '#C42F20' }, hello: 'Big practice today!', quirk: 'Coaches the beach volleyball team. Needs a shake after.', day: 3,
    usual: [{ kind: 'shake', flavour: 'chocolate', syrup: 'banana', tops: ['cream', 'straw'] }] },
  { id: 'sam', name: 'Lifeguard Sam', look: { skin: '#E8B48F', hair: '#A0652A', hairStyle: 3, shirt: '#E8475F' }, hello: 'Quick, before my break ends!', quirk: 'Watches the beach from the red tower. Always in a hurry.', day: 4,
    usual: [{ kind: 'dip', mix: 'vanilla', shell: 'choc', coat: 'sprinkles' }] },
  { id: 'nell', name: 'Captain Nell', look: { skin: '#5A3520', hair: '#D8D8D8', hairStyle: 0, shirt: '#3B6FB6' }, hello: 'Ahoy there, scooper!', quirk: 'Sails the little ferry to the island and back.', day: 5,
    usual: [{ kind: 'sauce', flavour: 'caramel', sauce: 'chocolate', pattern: 'spiral', amount: 'lots' }] },
];
export const ICE_REGULAR_BY = Object.fromEntries(ICE_REGULARS.map((r) => [r.id, r])) as Record<string, IceRegular>;

export const NAMES = ['Coral', 'Marina', 'Skip', 'Pearl', 'Reef', 'Sandy', 'Ollie', 'Ada', 'Bodhi', 'Ivy', 'Kenji', 'Lola', 'Nadia', 'Oscar', 'Priya', 'Ravi', 'Tess', 'Umar', 'Vera', 'Wren', 'Yara', 'Zed', 'Hana', 'Felix'];
export const KID_NAMES = ['Pip', 'Mo', 'Tilly', 'Bo', 'Juno', 'Kit', 'Nell', 'Remy', 'Suki', 'Tam', 'Lulu', 'Ozzy'];
const SKIN = ['#F5D0B0', '#E8B48F', '#C98E62', '#A06A42', '#7A4B2C', '#5A3520'];
const HAIR = ['#2B2118', '#5A3A22', '#A0652A', '#D9A441', '#B23A2A', '#6B6B6B', '#F2C14E'];
const SHIRT = ['#7FB7E8', '#F7A1B5', '#9FE0C0', '#FFD36E', '#C3A6F0', '#FF9E7A', '#5FB3B3', '#3B6FB6', '#E8475F'];

export const pick = <T,>(list: readonly T[], rnd: Rnd): T => list[Math.floor(rnd() * list.length)];
export const randomLook = (rnd: Rnd): Look => ({ skin: pick(SKIN, rnd), hair: pick(HAIR, rnd), hairStyle: Math.floor(rnd() * 4) as Look['hairStyle'], shirt: pick(SHIRT, rnd) });

/* ---------- what's on offer today ---------- */

export interface Menu {
  stations: ServeStation[];
  /** flavours on the board, built-ins and inventions */
  flavours: Flavour[];
  sauces: Thing[];
  crunch: Thing[];
  shells: Thing[];
  syrups: Thing[];
  juices: Thing[];
  soft: Thing[];
  shakeTops: Thing[];
}

/* ---------- making items ---------- */

const builtIn = (m: Menu) => m.flavours.filter((f) => !f.invented);
/** A flavour for an item: sometimes one of your inventions. */
function flavourFor(m: Menu, rnd: Rnd, fan?: string): string {
  if (fan && m.flavours.some((f) => f.id === fan)) return fan;
  const inv = m.flavours.filter((f) => f.invented);
  if (inv.length && rnd() < 0.18) return pick(inv, rnd).id;
  return pick(builtIn(m), rnd).id;
}

/** One item for a station. `hard` (0–1) grows through the day and over the days. */
export function makeItem(kind: ServeStation, m: Menu, rnd: Rnd, id: string, hard: number, fan?: string): OrderItem {
  const n = (max: number) => 1 + Math.min(max - 1, Math.floor(rnd() * (1 + hard * max)));
  switch (kind) {
    case 'scoop': {
      const count = n(3);
      const scoops = Array.from({ length: count }, (_, i) => (i === 0 && fan ? fan : flavourFor(m, rnd)));
      return { id, kind, vessel: pick(['waffle', 'sugar', 'cup'] as const, rnd), scoops };
    }
    case 'swirl':
      return { id, kind, mix: pick(m.soft, rnd).id, vessel: rnd() < 0.7 ? 'cone' : 'cup', height: hard < 0.3 ? pick([3, 4] as const, rnd) : pick([3, 4, 5] as const, rnd) };
    case 'sauce':
      return { id, kind, flavour: flavourFor(m, rnd, fan), sauce: pick(m.sauces, rnd).id, pattern: pick(['spiral', 'zigzag', 'rings'] as const, rnd), amount: rnd() < 0.5 ? 'light' : 'lots' };
    case 'dip':
      return { id, kind, mix: pick(m.soft, rnd).id, shell: pick(m.shells, rnd).id, coat: rnd() < 0.25 ? null : pick(m.crunch, rnd).id };
    case 'sundae': {
      const split = rnd() < 0.35;
      const layers: SundaeLayer[] = [];
      if (split) {
        for (let i = 0; i < 3; i++) layers.push({ t: 'scoop', id: i === 0 && fan ? fan : flavourFor(m, rnd) });
        layers.push({ t: 'sauce', id: pick(m.sauces, rnd).id });
        if (hard > 0.4) layers.push({ t: 'crunch', id: pick(m.crunch, rnd).id });
      } else {
        const count = 2 + Math.min(2, Math.floor(rnd() * (1 + hard * 2)));
        for (let i = 0; i < count; i++) {
          const t = i % 2 === 0 ? 'scoop' : rnd() < 0.6 ? 'sauce' : 'crunch';
          layers.push(t === 'scoop' ? { t, id: i === 0 && fan ? fan : flavourFor(m, rnd) } : t === 'sauce' ? { t, id: pick(m.sauces, rnd).id } : { t, id: pick(m.crunch, rnd).id });
        }
      }
      return { id, kind, style: split ? 'split' : 'sundae', layers, cream: rnd() < 0.85, cherry: rnd() < 0.8 };
    }
    case 'shake': {
      const tops = m.shakeTops.filter(() => rnd() < 0.4 + hard * 0.2).map((t) => t.id).slice(0, 1 + Math.floor(hard * 3));
      return { id, kind, flavour: flavourFor(m, rnd, fan), syrup: rnd() < 0.7 ? pick(m.syrups, rnd).id : null, tops: tops.length ? tops : ['straw'] };
    }
    case 'lolly':
      return { id, kind, stripes: Array.from({ length: n(3) }, () => pick(m.juices, rnd).id).filter((x, i, a) => i === 0 || x !== a[i - 1]) };
  }
}

/** Which stations an item needs flavour tubs for (and how many servings). */
export function servingsFor(it: OrderItem): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (f: string, k = 1) => { out[f] = (out[f] ?? 0) + k; };
  switch (it.kind) {
    case 'scoop': it.scoops.forEach((f) => add(f)); break;
    case 'sauce': add(it.flavour); break;
    case 'shake': add(it.flavour, 2); break;
    case 'sundae': it.layers.forEach((l) => { if (l.t === 'scoop') add(l.id); }); break;
  }
  return out;
}

/** The station that makes an item. */
export const stationOf = (it: Pick<OrderItem, 'kind'>): ServeStation => it.kind;

/* ---------- words ---------- */

export const flavourName = (id: string, inv: readonly Flavour[] = []) => inv.find((f) => f.id === id)?.name ?? FLAVOUR_BY[id]?.name ?? id;
const lc = (s: string) => s.toLowerCase();
const fl = (id: string, inv: readonly Flavour[]) => {
  const f = inv.find((x) => x.id === id);
  return f ? f.name : lc(flavourName(id));
};
export const listJoin = (xs: string[]) => (xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]);
const HEIGHT_WORD = { 3: 'small', 4: 'regular', 5: 'tall' } as const;
const PATTERN_WORD: Record<Pattern, string> = { spiral: 'a spiral', zigzag: 'a zig-zag', rings: 'rings' };
const layerWord = (l: SundaeLayer, inv: readonly Flavour[]) => (l.t === 'scoop' ? fl(l.id, inv) : l.t === 'sauce' ? `${lc(SAUCE_BY[l.id]?.name ?? l.id)} sauce` : lc(CRUNCH_BY[l.id]?.name ?? l.id));

/** A short line for the order ticket. */
export function itemTitle(it: OrderItem, inv: readonly Flavour[] = []): string {
  switch (it.kind) {
    case 'scoop': return `${it.scoops.length} scoop${it.scoops.length > 1 ? 's' : ''} · ${VESSEL_NAME[it.vessel]}`;
    case 'swirl': return `${HEIGHT_WORD[it.height]} ${lc(SOFT_BY[it.mix]?.name ?? it.mix)} swirl · ${it.vessel}`;
    case 'sauce': return `${flavourName(it.flavour, inv)} with ${lc(SAUCE_BY[it.sauce]?.name ?? it.sauce)} sauce`;
    case 'dip': return `${SHELL_BY[it.shell]?.name ?? it.shell} cone`;
    case 'sundae': return it.style === 'split' ? 'Banana split' : 'Sundae';
    case 'shake': return `${flavourName(it.flavour, inv)} shake`;
    case 'lolly': return `${it.stripes.length}-stripe lolly`;
  }
}
/** The details under the title on the ticket. */
export function itemDetails(it: OrderItem, inv: readonly Flavour[] = []): string[] {
  switch (it.kind) {
    case 'scoop': return it.scoops.length === 1 ? [`Flavour: ${flavourName(it.scoops[0], inv)}`] : it.scoops.map((f, i) => `${i === 0 ? 'Bottom' : i === it.scoops.length - 1 ? 'Top' : 'Middle'}: ${flavourName(f, inv)}`);
    case 'swirl': return [`${it.height} turns high`, 'Neat rings'];
    case 'sauce': return [`Pattern: ${PATTERN_WORD[it.pattern]}`, `Sauce: ${it.amount === 'lots' ? 'lots' : 'a little'}`];
    case 'dip': return [`${SOFT_BY[it.mix]?.name ?? it.mix} soft serve`, it.coat ? `Rolled in ${lc(CRUNCH_BY[it.coat]?.name ?? it.coat)}` : 'No roll'];
    case 'sundae': return [...(it.style === 'split' ? ['Banana first'] : []), ...it.layers.map((l, i) => `${i + 1}. ${layerWord(l, inv)}`), ...(it.cream ? ['Whipped cream'] : []), ...(it.cherry ? ['A cherry'] : [])];
    case 'shake': return [`Syrup: ${it.syrup ? lc(SYRUP_BY[it.syrup]?.name ?? it.syrup) : 'none'}`, ...it.tops.map((t) => SHAKE_TOP_BY[t]?.name ?? t)];
    case 'lolly': return it.stripes.map((j, i) => `${i === 0 ? 'Tip' : i === it.stripes.length - 1 ? 'Top' : 'Middle'}: ${JUICE_BY[j]?.name ?? j}`);
  }
}

/** What the customer says for one item. */
export function itemSpeech(it: OrderItem, inv: readonly Flavour[] = [], kid = false): string {
  switch (it.kind) {
    case 'scoop': {
      const fs = it.scoops.map((f) => fl(f, inv));
      if (fs.length === 1) return `a ${VESSEL_NAME[it.vessel]} with ${fs[0]}`;
      return `a ${VESSEL_NAME[it.vessel]} with ${fs[0]} on the bottom, then ${listJoin(fs.slice(1))}${fs.length > 2 ? ' on top' : ''}`;
    }
    case 'swirl': return `a ${HEIGHT_WORD[it.height]} ${lc(SOFT_BY[it.mix]?.name ?? it.mix)} swirl in a ${it.vessel}`;
    case 'sauce': return `a dish of ${fl(it.flavour, inv)} with ${it.amount === 'lots' ? 'lots of' : 'a little'} ${lc(SAUCE_BY[it.sauce]?.name ?? it.sauce)} sauce in ${PATTERN_WORD[it.pattern]}`;
    case 'dip': return `a ${lc(SOFT_BY[it.mix]?.name ?? it.mix)} cone dipped in ${lc(SHELL_BY[it.shell]?.name ?? it.shell).replace(' shell', '')}${it.coat ? `, rolled in ${lc(CRUNCH_BY[it.coat]?.name ?? it.coat)}` : ''}`;
    case 'sundae': return `${it.style === 'split' ? 'a banana split' : 'a sundae'} with ${listJoin(it.layers.map((l) => layerWord(l, inv)))}${it.cream ? ', cream' : ''}${it.cherry ? ' and a cherry on top' : ''}`;
    case 'shake': return `a ${fl(it.flavour, inv)} shake${it.syrup ? ` with ${lc(SYRUP_BY[it.syrup]?.name ?? it.syrup)}` : ''}, topped with ${listJoin(it.tops.map((t) => lc(SHAKE_TOP_BY[t]?.name ?? t)))}`;
    case 'lolly': return `${kid ? 'an ice lolly' : 'a lolly'} with ${listJoin(it.stripes.map((j) => lc(JUICE_BY[j]?.name ?? j)))} stripes`;
  }
}

const HELLO = ['Hi there!', 'Hello!', 'Afternoon!', 'Ooh, it’s hot today!', 'What a view!', 'Hiya!'];
const KID_HELLO = ['Hiii!', 'Can I pleeease have', 'Mum said I can have', 'I want'];

/** Everything the customer says at the counter. */
export function orderSpeech(o: Order, inv: readonly Flavour[] = []): string {
  if (o.big === 'party') {
    const n: Record<string, number> = {};
    for (const it of o.items) if (it.kind === 'scoop') n[it.scoops[0]] = (n[it.scoops[0]] ?? 0) + 1;
    const list = Object.entries(n).sort((a, b) => b[1] - a[1]).map(([f, k]) => `${k} ${fl(f, inv)}`);
    return `It’s a birthday party! ${o.items.length} sugar cones, one scoop each: ${listJoin(list)}, please!`;
  }
  if (o.usual && o.regular) return `${ICE_REGULAR_BY[o.regular]?.hello ?? 'Hello!'} The usual, please!`;
  const kid = o.who === 'kid';
  const parts = o.items.map((it) => itemSpeech(it, inv, kid));
  const seed = o.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  if (kid) {
    const h = KID_HELLO[seed % KID_HELLO.length];
    return `${h === 'Hiii!' ? 'Hiii! I want' : h} ${listJoin(parts)}! ${seed % 2 ? 'Pleeease!' : 'Yay!'}`;
  }
  const fan = o.fan ? inv.find((f) => f.id === o.fan) : undefined;
  const lead = fan ? `I heard about your ${fan.name}! ` : o.who === 'family' ? 'One for each of us: ' : '';
  return `${HELLO[seed % HELLO.length]} ${lead}${o.who === 'family' ? '' : 'Can I get '}${listJoin(parts)}${o.who === 'family' ? '.' : ', please?'}`;
}

/* ---------- a day of customers ---------- */

export interface DayPlanOpts {
  day: number;
  menu: Menu;
  /** how many customers come */
  count: number;
  /** regulars' visits so far (id → count) */
  visits?: Record<string, number>;
  /** extra patience from upgrades (1 = none) */
  patienceMult?: number;
}

let seq = 0;
const nid = (p: string) => `${p}${(++seq).toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;

/** Patience for an order: more items, more time; later days, a little less. */
export function patienceFor(items: readonly OrderItem[], day: number, kid = false): number {
  let t = 40;
  for (const it of items) t += { scoop: 14 + (it.kind === 'scoop' ? it.scoops.length * 6 : 0), swirl: 26, sauce: 26, dip: 34, sundae: 44, shake: 40, lolly: 40 }[it.kind];
  return Math.round(Math.max(45, t - Math.min(5, day - 1) * 3) * (kid ? 0.9 : 1));
}

/** The stations a kid likes most. */
const KID_LIKES: ServeStation[] = ['lolly', 'swirl', 'scoop', 'dip'];

/** How hard an order is (0–1): it grows over the days and through each day (customer `i` of `count`). */
export const hardness = (day: number, i: number, count: number) => Math.min(1, Math.max(0, day - 1) * 0.12 + (i / Math.max(1, count - 1)) * 0.5);

/**
 * Everyone who comes to the parlour today, in order. Orders get harder through the day; kids, families,
 * regulars and fans of your inventions mix in. Every invention on the board is asked for at least once.
 */
export function planDay(o: DayPlanOpts, rnd: Rnd): Order[] {
  const { day, menu, count } = o;
  const st = menu.stations;
  const inventions = menu.flavours.filter((f) => f.invented);
  const fans = new Set<number>();
  // fans of your inventions come early-ish so you see it work
  inventions.slice(0, Math.max(1, Math.ceil(count / 4))).forEach((_, i) => fans.add(Math.min(count - 1, 1 + i * 2)));
  const out: Order[] = [];
  for (let i = 0; i < count; i++) {
    const hard = hardness(day, i, count);
    const r = rnd();
    const who: Who = r < 0.22 ? 'kid' : r < 0.36 && hard > 0.2 ? 'family' : 'adult';
    const fanInv = fans.has(i) ? inventions[[...fans].indexOf(i) % inventions.length] : undefined;
    let items: OrderItem[];
    if (fanInv) {
      const canFan = st.filter((s) => s === 'scoop' || s === 'sauce' || s === 'shake' || s === 'sundae');
      items = [makeItem(pick(canFan.length ? canFan : ['scoop'], rnd), menu, rnd, nid('it'), hard, fanInv.id)];
    } else if (who === 'kid') {
      const likes = KID_LIKES.filter((k) => st.includes(k));
      items = [makeItem(pick(likes.length ? likes : st, rnd), menu, rnd, nid('it'), hard * 0.6)];
    } else if (who === 'family') {
      const n = 2 + Math.floor(rnd() * (hard > 0.6 ? 3 : 2));
      items = Array.from({ length: n }, () => makeItem(pick(st, rnd), menu, rnd, nid('it'), hard * 0.7));
    } else {
      const n = rnd() < hard * 0.6 ? 2 : 1;
      items = Array.from({ length: n }, () => makeItem(pick(st, rnd), menu, rnd, nid('it'), hard));
    }
    const kid = who === 'kid';
    out.push({
      id: nid('or'), name: pick(kid ? KID_NAMES : NAMES, rnd), look: randomLook(rnd), who, items,
      patience: Math.round(patienceFor(items, day, kid) * (o.patienceMult ?? 1)),
      ...(who === 'family' ? { party: Array.from({ length: items.length - 1 }, () => randomLook(rnd)) } : {}),
      ...(fanInv ? { fan: fanInv.id } : {}),
    });
  }
  // regulars drop by: anyone whose usual can be made today
  const can = ICE_REGULARS.filter((g) => g.day <= day && g.usual.every((u) => st.includes(u.kind as ServeStation) && Object.keys(servingsFor({ ...u, id: '' } as OrderItem)).every((f) => menu.flavours.some((x) => x.id === f))));
  const come = can.slice().sort(() => rnd() - 0.5).slice(0, Math.min(2, Math.max(1, Math.floor(count / 5))));
  come.forEach((g, k) => {
    const at = Math.min(out.length - 1, 2 + k * 3);
    if (fans.has(at) || at < 0) return;
    const items = g.usual.map((u) => ({ ...u, id: nid('it') }) as OrderItem);
    out[at] = { id: nid('or'), name: g.name, look: g.look, who: 'regular', items, regular: g.id, usual: (o.visits?.[g.id] ?? 0) > 0, patience: Math.round(patienceFor(items, day) * 1.2 * (o.patienceMult ?? 1)) };
  });
  return out;
}

/** How many customers come on a day. */
export const customersOn = (day: number, extra = 0) => Math.min(14, 5 + day) + extra;
