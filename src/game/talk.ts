// Free talk with shop customers: small talk, offers of another pizza, "sorry, X is
// sold out", and telling real words from keyboard mash. Pure logic only: the same
// ticket, text and context always give the same reply (variety comes from a hash of
// the ticket id and the text, not from Math.random).
import { DRINK_BY, DRINKS } from '../data/drinks';
import { SIDE_BY, SIDES } from '../data/sides';
import { CRUSTS, ING, ING_BY, NEW_PIZZA, PRESETS, SAUCES, type CheeseId, type CrustId, type Preset, type SauceId, type SizeId } from '../data/ingredients';
import { seeded } from '../lib/svg';
import { REGULAR_BY, REGULARS } from './kitchen';
import type { MenuPizza } from './menu';
import { ASK_COST, SIDE_WORDS, cap, lower, orderReply, slicesFor, ticketSpeech, type Question, type Reply, type Ticket } from './shop';

/* ---------- API ---------- */

export type ItemKind = 'side' | 'drink' | 'topping';

/** A change to the order (or the customer's patience) that a reply brings. */
export type TalkEffect =
  /** the customer took the offered pizza: this is their new ticket */
  | { kind: 'switch'; ticket: Ticket }
  /** take this item off the order (it ran out) */
  | { kind: 'drop'; what: ItemKind; id: string }
  /** they took something else instead of an item that ran out */
  | { kind: 'swap'; what: ItemKind; from: string; to: string }
  /** seconds added to (or taken from) the customer's patience */
  | { kind: 'patience'; delta: number };

export interface TalkContext {
  /** your own menu pizzas (customers can be offered them by name) */
  menu?: readonly MenuPizza[];
  /** today's special (a PRESETS id) */
  special?: string;
  /** the pizza is already in the oven or baked: the pizza itself can't change any more */
  locked?: boolean;
  /** what the player already said to this customer, oldest first */
  earlier?: readonly string[];
  /** today's event id ('rain', 'festival'…) */
  event?: string;
}

/** Applies a reply's effects to a ticket. Returns the new ticket and the patience change (seconds). */
export function applyEffects(t: Ticket, effects: readonly TalkEffect[] = []): { ticket: Ticket; patience: number } {
  let ticket = t;
  let patience = 0;
  for (const e of effects) {
    if (e.kind === 'patience') patience += e.delta;
    else if (e.kind === 'switch') ticket = e.ticket;
    else {
      const key = e.what === 'side' ? 'sides' : e.what === 'drink' ? 'drinks' : 'toppings';
      const bag = { ...ticket[key] };
      if (e.kind === 'drop') delete bag[e.id];
      else {
        const n = bag[e.from] ?? 1;
        delete bag[e.from];
        bag[e.to] = (bag[e.to] ?? 0) + n;
      }
      ticket = { ...ticket, [key]: bag };
    }
  }
  return { ticket, patience };
}

/** A short note for the player about how the order changed ("Order changed: no tiramisu"), or '' if it didn't. */
export function effectNote(effects: readonly TalkEffect[] = []): string {
  const notes = effects.flatMap((e) => {
    if (e.kind === 'switch') return [`now ${e.ticket.special}`];
    if (e.kind === 'drop') return [`no ${itemName(e.what, e.id)}`];
    if (e.kind === 'swap') return [`${itemName(e.what, e.to)} instead of ${itemName(e.what, e.from)}`];
    return [];
  });
  return notes.length ? `Order changed: ${notes.join(', ')}.` : '';
}

/** Patience the customer gives back when you say sorry for the wait (once per customer). */
export const SORRY_BONUS = 5;
/** Patience it costs when a customer agrees to wait for something that ran out. */
export const WAIT_COST = 6;

/* ---------- little helpers ---------- */

/** FNV-1a: a tiny string hash, so replies vary but tests stay stable. */
export function hashOf(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const roll = (seed: string) => hashOf(seed) / 4294967296;
const choose = <T,>(xs: readonly T[], seed: string): T => xs[hashOf(seed) % xs.length];

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’'`]/g, '');
/** Lower case, no apostrophes, only letters, digits and sentence punctuation. */
export const normalize = (s: string) => fold(s).replace(/[^a-z0-9?!.,;\s-]/g, ' ').replace(/\s+/g, ' ').trim();
const wordsOf = (s: string): string[] => fold(s).match(/[a-z]+/g) ?? [];

interface Span { start: number; end: number }
const sentencesOf = (s: string): (Span & { text: string })[] => {
  const out: (Span & { text: string })[] = [];
  const re = /[^.!?;]+[.!?;]*/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
  return out;
};
const blank = (s: string, spans: Span[]) => {
  let out = s;
  for (const sp of spans) out = out.slice(0, sp.start) + ' '.repeat(sp.end - sp.start) + out.slice(sp.end);
  return out;
};

function lev(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
/** Same word, give or take a plural or a typo. */
const tokMatch = (a: string, b: string) => {
  if (a === b || a === b + 's' || b === a + 's') return true;
  const n = Math.min(a.length, b.length);
  const d = n >= 5 ? lev(a, b) : 9;
  return d <= 1 || (n >= 8 && d <= 2);
};

const itemName = (what: ItemKind, id: string) => lower(what === 'drink' ? DRINK_BY[id].name : what === 'side' ? SIDE_BY[id].name : ING_BY[id].name);

/* ---------- real words or keyboard mash? ---------- */

const COMMON = `a about above across after again ago ah all almost alone along already also always am amazing an and angry animal another answer any anybody anyone anything anyway
apple are area arent arm around art as ask asked at aunt auntie away awesome baby back bad bag ball banana be beach bear beautiful because bed been before behind being believe below
best better between big bike bird birthday bit black blue boat book bored boring both bottle box boy brave bread break breakfast bring brother brown bus busy but buy by bye cake call
called came can cant cap car card care careful cat catch cause chair change cheap check chef chicken child children chips chocolate choose city class clean close clothes coat coffee
cold color colour come comes coming cook cookie cookies cool corner could couldnt cousin cream cut cute dad daddy dance dark day days dear delicious did didnt different dinner do does
doesnt dog doing dollar dollars done dont door down draw dream dress drink drive dry each ear early easy eat eating egg eight else end enjoy enough even evening ever every everybody
everyone everything excited eye eyes face family famous fancy far fast fat favorite favourite feel feet few fifteen film find fine finger finish finished fire first fish five floor fly
follow food foot football for forget forgot four free friend friendly friends from front fruit full fun funny game games garden gave get gets getting gift girl give glad glass glasses go
goes going gone good goodbye got grandma grandpa granny grass great green grow guess guy guys had hair half hand happy hard has hat hate have havent having he head hear heard hello help
her here heres hers hey hi him his hold holiday home homework hope horse hot hour house how however hows hug huge hungry hurry hurt i ice idea if ill im important in inside instead
interesting into is isnt it its itself job joke jokes jump just keep kid kids kind king kitchen knew know knows lady large last late later laugh learn least leave left leg less let lets
letter life like liked likes line lion listen little live lives living long look looking looks lose lost lot lots loud love loved lovely lucky lunch mad made make makes making man many
may maybe me mean meet meeting men met might milk mind mine minute minutes miss mom mommy money monkey month moon more morning most mother mouse mouth move movie much mum mummy music must
my myself name named names near need needs neighbor neighbors neighbour neighbours never new news next nice night nine no nobody noise none nope nose not nothing now number of off often oh
ok okay old on once one only open or orange order other our ours out outside over own paint pancake paper park party pay pen pencil people perfect person pet pets phone pick picture
pink place plan plane play playing please pool poor present pretty prince princess probably problem puppy put queen question quick quickly quiet quite rabbit rain rainbow raining
rainy read ready real really red remember rest rich ride right river road robot room round run sad said same sandwich saw say says school sea second see seen sell send seven shall
she shes ship shirt shoe shoes shop short should shouldnt show shy sick side silly since sing sister sit six sixteen size sky sleep sleepy slow slowly small smart smell smile snack snow
so soccer some somebody someone something sometimes son song soon sorry sound soup space speak special spoon sport sports spring star start stay still stop store story strange
street strong student study stuff such sugar summer sun sunny super sure surprise sweet swim swimming table take talk tall tea teacher team teeth tell ten than thank thanks that thats
the their them then there theres these they theyre thing things think third thirsty thirteen this those though thought three through throw time tiny tired to today together told
tomorrow tonight too took top town toy toys train tree tried true try trying turn twelve twenty two ugly uncle under understand until up upon us use used very visit wait waiting
wake walk want wanted wants warm was wash wasnt watch water way we wear weather week weekend weird welcome well went were what whats when where wheres which while white who whole whos
why wife will win wind window winter wish with without woman wonderful wont word work world worry would wouldnt wow write wrong yeah year years yellow yes yesterday yet you youd youll
young your youre yours yourself youve yummy yum zero ive id hes theyve weve wed shed lot bro sis mate pal buddy dude u r ur pls plz thx ty gonna wanna gotta kinda yea ya nah cuz coz bc
blah meh omg btw idk tbh cya brb gm gn hii hiii heyy heyyy ok k neighbour nice meet sir madam miss mister mr mrs ms chef boss pizza pizzas pizzeria slice slices crust toppings topping sauce
cheese cheesy drink drinks sides dessert desserts pickup delivery deliver delivered cancel sold instead stock gone menu oven bake baked baking hot cold weather rain sunny cloud cloudy
snow windy storm knock joke riddle hobby hobbies tall grade year week holiday birthday christmas halloween easter summer autumn fall winter spring school class lesson homework
burger fries pasta spaghetti icecream sandwich cake cookie candy chocolate popcorn salad soup taco tacos noodles rice apple banana grape grapes strawberry cherry lemon lime peach
mango melon watermelon carrot potato potatoes broccoli bean beans egg eggs bread butter jam honey cereal juice milk tea soda lemonade dog cat puppy kitten hamster rabbit bunny horse
pony fish bird parrot turtle dragon dinosaur unicorn monster shark lion tiger bear panda monkey elephant giraffe red blue green yellow purple pink orange black white grey gray brown
gold silver rainbow football soccer basketball tennis swim swimming draw drawing paint painting lego minecraft roblox video games game play played player`;

const GAME_WORDS = [
  ...ING.map((i) => i.name), ...DRINKS.map((d) => d.name), ...SIDES.map((s) => s.name), ...PRESETS.map((p) => p.name),
  ...CRUSTS.map((c) => c.label), ...SAUCES.map((s) => s.label), ...REGULARS.map((r) => r.name),
  'small medium large regular thin thick classic stuffed gluten free bbq pepperoni margherita hawaiian veggie meat lovers wings wedges knots cannoli tiramisu caesar dip dips',
  'coke cola fanta sprite water sparkling shake milkshake cocoa jalapeno jalapenos tomatoes mushroom olive olives onion onions pepper peppers',
  'rosa milo juniper ari noor theo lena kai sami ines omar bea yuki dev mara leo zara hugo nia pablo nonna gina pip max luna captain ciao bello grazie ahoy',
];
const WORDS = new Set(wordsOf([COMMON, ...GAME_WORDS].join(' ')));

/** Is this a word we know (allowing plurals and -ing/-ed/-ly endings)? */
function known(w: string, extra: ReadonlySet<string>): boolean {
  if (WORDS.has(w) || extra.has(w)) return true;
  for (const suf of ['s', 'es', 'ed', 'd', 'ing', 'ly', 'er', 'est', 'y', 'ies']) {
    if (w.length <= suf.length + 2 || !w.endsWith(suf)) continue;
    const b = w.slice(0, -suf.length);
    if (WORDS.has(b) || WORDS.has(b + 'e') || WORDS.has(b + 'y') || (b.length > 2 && b[b.length - 1] === b[b.length - 2] && WORDS.has(b.slice(0, -1)))) return true;
  }
  return false;
}

/** Interjections, laughs and stretched-out words: "hmm", "lol", "yayyy", "hahaha", "wowww". */
const INTERJECTION = /^(a*h+a+(h+a+)*h*|h+e+(h+e+)*h*|h+i+(h+i+)*|l+o+l+|lmf?ao+|rofl|x+d+|h+m+|u+m+|u+h+|a+h+|a+|o+h+|o+|o+o+h+|w+o+w+|y+a+y+|y+e+s+|y+e+a+h*|y+e+p+|y+u+p+|n+o+p+e+|n+a+h+|n+o+|a+w+|e+w+|o+k+|o+k+a+y+|k+|o+o+p+s+|y+u+m+|m+m+|h+e+y+|y+o+|b+r+r+|z+|s+h+|y+a+|w+h+a+t+|p+l+e+a+s+e+|y+e+e+t+|w+e+e+|w+h+e+e+|b+o+o+|g+r+r+|h+u+h+|e+h+|m+e+h+|u+g+h+|o+m+g+)$/;
const KEYBOARD = ['qwer', 'wert', 'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl', 'zxcv', 'xcvb', 'cvbn', 'vbnm', 'uiop', 'yuio', 'lkjh', 'fdsa', 'poiu', 'mnbv'];

/** Looks like keyboard mash: no vowels, long consonant runs, keyboard rows, the same letter again and again. */
export function mashy(w: string): boolean {
  if (w.length >= 2 && !/[aeiouy]/.test(w)) return true;
  if (w.length < 4) return false;
  if (/[bcdfghjklmnpqrstvwxz]{4,}/.test(w)) return true;
  if (KEYBOARD.some((k) => w.includes(k))) return true;
  if (/(.)\1\1/.test(w)) return true;
  if (w.length >= 7 && (w.match(/[aeiouy]/g)?.length ?? 0) / w.length < 0.2) return true;
  return false;
}

/**
 * Real gibberish ("hbjhebfcljhbdk jh"): no word we know, no interjection or name,
 * and either keyboard mash or several made-up words. Emoji, numbers, "ok", "lol",
 * "hmm" and names like "Sam" are not gibberish.
 */
export function isGibberish(raw: string, extraWords: Iterable<string> = []): boolean {
  const toks = wordsOf(raw);
  if (!toks.length) return false;
  const extra = new Set(wordsOf([...extraWords].join(' ')));
  if (toks.some((w) => known(w, extra) || INTERJECTION.test(w))) return false;
  const names = raw.normalize('NFD').replace(/[̀-ͯ]/g, '').match(/\b[A-Z][a-z]{1,11}\b/g) ?? [];
  if (names.some((n) => !mashy(n.toLowerCase()))) return false;
  if (toks.some(mashy)) return true;
  return toks.length >= 2;
}

/* ---------- items named in a sentence ---------- */

interface Hit extends Span { what: ItemKind; id: string }

const TOP_RE: Record<string, RegExp> = Object.fromEntries(ING.map((i) => {
  const own: Record<string, string> = {
    tomato: 'tomato(?:es)?(?: slices?)?', 'chili-flakes': 'chill?i(?: flakes?)?', jalapenos: 'jalapenos?', mozzarella: '(?:extra )?mozzarella',
    'red-onion': '(?:red )?onions?', 'green-peppers': '(?:green )?peppers?', 'black-olives': '(?:black )?olives?',
  };
  const full = fold(i.name);
  const last = full.split(' ').pop()!.replace(/s$/, '');
  return [i.id, new RegExp(`\\b(?:${own[i.id] ?? `${full}|${last}s?`})\\b`, 'g')];
}));

/** Every drink, side and topping named in `s`, in order (overlaps: the longest name wins, so "chicken wings" is a side). */
function itemsIn(s: string, t: Ticket): Hit[] {
  const hits: Hit[] = [];
  const scan = (what: ItemKind, id: string, re: RegExp) => {
    const g = new RegExp(re.source, 'g');
    let m: RegExpExecArray | null;
    while ((m = g.exec(s))) {
      if (!m[0].length) { g.lastIndex++; continue; }
      hits.push({ what, id, start: m.index, end: m.index + m[0].length });
    }
  };
  for (const d of DRINKS) scan('drink', d.id, d.match);
  for (const d of SIDES) {
    if (d.kind !== 'dip') { scan('side', d.id, SIDE_WORDS[d.kind]); continue; }
    const w = d.id.slice(4) === 'chili' ? 'chill?i' : d.id.slice(4);
    scan('side', d.id, t.sides[d.id] ? new RegExp(`\\b(?:extra )?${w} (?:sauce|dip)s?\\b`) : new RegExp(`\\bextra ${w} (?:sauce|dip)s?\\b|\\b${w} dips?\\b`));
  }
  for (const i of ING) scan('topping', i.id, TOP_RE[i.id]);
  hits.sort((a, b) => a.start - b.start || b.end - b.start - (a.end - a.start));
  const out: Hit[] = [];
  for (const h of hits) {
    const o = out.find((x) => h.start < x.end && x.start < h.end);
    if (!o) out.push(h);
    else if (h.end - h.start > o.end - o.start) out.splice(out.indexOf(o), 1, h);
  }
  return out.sort((a, b) => a.start - b.start);
}

/* ---------- "sorry, X is sold out" ---------- */

const STOCK_BEFORE = /\b(?:(?:all |totally |completely |just |run |ran |running )?out of|no more|(?:dont|do not|didnt|cant|cannot|wont) (?:have|make|got|get|sell)|have no|got no|havent got|(?:theres|there is|there are|there isnt|there arent) (?:no|any))\b/g;
const STOCK_AFTER = /\b(?:finish|finishd|finished|sold out|all gone|gone|run out|ran out|running out|out of stock|(?:is|are|its) (?:all )?out|all out|empty|used up|not available|unavailable|none left|not left|no more left|all finished)\b/g;
const FILL_BEFORE = new Set(['any', 'more', 'the', 'our', 'fresh', 'of', 'those', 'that', 'some', 'a', 'an', 'your']);
const FILL_AFTER = new Set(['is', 'are', 'its', 'has', 'have', 'been', 'all', 'just', 'now', 'completely', 'totally', 'already', 'got', 'today', 'sadly', 'unfortunately', 'kind', 'of', 'a', 'bit', 'was', 'were']);
const CHAIN = new Set(['and', 'or', 'the', 'any', 'more', 'also', 'both']);
const gapOk = (gap: string, fill: ReadonlySet<string>, max: number) => {
  const w = gap.replace(/[,]/g, ' ').trim().split(/\s+/).filter(Boolean);
  return w.length <= max && w.every((x) => fill.has(x));
};
const CANCEL_HINT = /\b(cancel|skip|remove|without|take (it|that|them) off|leave it|forget (it|about it)|no (side|drink|dessert)|change (your|the) order)\b/;
const WAIT_HINT = /\b(wait|waiting|until|ready (soon|in)|making (more|it|some|a new|new)|(few|couple|two|five|ten) (minutes|mins|seconds|secs)|be ready|soon|later|in the oven|baking)\b/;
const SWAP_HINT = /\b(instead|rather|swap|change|replace|give you|get you|offer you|how about|what about|would you like|do you want|you want|can i|could i|have a|try)\b/;

interface Said { lines: string[]; effects: TalkEffect[]; used: Span[] }

function outOfStock(cur: Ticket, s: string, ctx: TalkContext, seed: string): Said {
  const out: Said = { lines: [], effects: [], used: [] };
  const hits = itemsIn(s, cur);
  const targets: (Hit & { gone: boolean })[] = [];
  const sentences = sentencesOf(s);
  const sentenceOf = (pos: number) => sentences.find((x) => pos >= x.start && pos < x.end) ?? { start: 0, end: s.length, text: s };
  const add = (h: Hit, gone: boolean) => { if (!targets.some((x) => x.start === h.start)) targets.push({ ...h, gone }); };
  for (const m of s.matchAll(STOCK_BEFORE)) {
    const end = m.index! + m[0].length;
    const sen = sentenceOf(m.index!);
    let from = end;
    for (const h of hits) {
      if (h.start < from || h.start >= sen.end) continue;
      if (!gapOk(s.slice(from, h.start), from === end ? FILL_BEFORE : CHAIN, 3)) break;
      add(h, true);
      from = h.end;
    }
  }
  for (const m of s.matchAll(STOCK_AFTER)) {
    const sen = sentenceOf(m.index!);
    const gone = !/finish|run|ran|empty|used/.test(m[0]);
    let to = m.index!;
    for (const h of [...hits].reverse()) {
      if (h.end > to || h.start < sen.start) continue;
      if (!gapOk(s.slice(h.end, to), to === m.index! ? FILL_AFTER : CHAIN, 4)) break;
      add(h, gone);
      to = h.start;
    }
  }
  if (!targets.length) return out;
  targets.sort((a, b) => a.start - b.start);

  // the sentences about it (and "you could cancel it or wait") are dealt with here
  for (const sen of sentences) {
    const hint = !APOLOGY.test(sen.text) && (CANCEL_HINT.test(sen.text) || WAIT_HINT.test(sen.text));
    if (targets.some((h) => h.start >= sen.start && h.start < sen.end) || hint) out.used.push(sen);
  }
  const used = new Set(targets.map((h) => h.start));
  const plain = s.replace(new RegExp(APOLOGY.source, 'g'), ' ');
  const cancelHint = CANCEL_HINT.test(plain);
  const waitHint = WAIT_HINT.test(plain);
  for (const x of targets.slice(0, 3)) {
    const key = x.what === 'side' ? 'sides' : x.what === 'drink' ? 'drinks' : 'toppings';
    const name = itemName(x.what, x.id);
    const k = `${seed}|${x.id}`;
    if (!cur[key][x.id]) { out.lines.push('That’s okay, I didn’t order that.'); continue; }
    // "we're out of cola, can I give you lemonade instead?"
    const sameKind = targets.filter((h) => h.what === x.what).length === 1;
    const y = sameKind ? hits.find((h) => h.what === x.what && h.start > x.start && !used.has(h.start) && h.id !== x.id && SWAP_HINT.test(sentenceOf(h.start).text)) : undefined;
    if (y) {
      out.used.push(sentenceOf(y.start));
      const yName = itemName(y.what, y.id);
      if (x.what === 'topping' && ctx.locked) out.lines.push('Oh, my pizza’s already made, so that’s okay!');
      else if (roll(k + 'swap') < 0.8) {
        out.lines.push(choose([`Sure, ${yName} instead is fine!`, `Ooh, okay! ${cap(yName)} instead, please.`, `${cap(yName)}? Yes please!`], k));
        out.effects.push({ kind: 'swap', what: x.what, from: x.id, to: y.id });
      } else {
        out.lines.push(`No thanks, I’ll just skip the ${name} then.`);
        out.effects.push({ kind: 'drop', what: x.what, id: x.id });
      }
      continue;
    }
    if (x.what === 'topping') {
      if (ctx.locked) out.lines.push('Oh, it’s already on my pizza, so that’s okay!');
      else {
        out.lines.push(choose([`Okay, no ${name} then.`, `Aww. Okay, no ${name} then.`, `That’s fine! Okay, no ${name} then.`], k));
        out.effects.push({ kind: 'drop', what: 'topping', id: x.id });
      }
      continue;
    }
    const wait = cancelHint && !waitHint ? false : waitHint && !cancelHint ? true : roll(k + 'wait') < (cancelHint || !x.gone ? 0.5 : 0.15);
    if (wait) {
      out.lines.push(choose(['That’s okay, I’ll wait!', 'No problem, I’ll wait for it!', `Oh, I’ll wait! I really want the ${name}.`], k));
      out.effects.push({ kind: 'patience', delta: -WAIT_COST });
    } else {
      out.lines.push(choose([`Oh no! That’s okay, no ${name} then.`, `Aww. Okay, just cancel the ${name}, please.`, `That’s fine, I’ll skip the ${name}.`], k));
      out.effects.push({ kind: 'drop', what: x.what, id: x.id });
    }
  }
  return out;
}

/* ---------- offering another pizza ---------- */

interface OfferPizza {
  name: string;
  size: SizeId;
  crust: CrustId;
  sauce: SauceId;
  cheese: CheeseId;
  toppings: Record<string, number>;
  menuId?: string;
  daily?: boolean;
}
const fromPreset = (p: Preset, ctx: TalkContext): OfferPizza => {
  const toppings: Record<string, number> = {};
  for (const id of p.tops) toppings[id] = (toppings[id] ?? 0) + 1;
  return { name: p.name, ...p.base, toppings, ...(p.id === ctx.special ? { daily: true } : {}) };
};
const fromMenu = (m: MenuPizza): OfferPizza => ({ name: m.name, size: m.size, crust: m.crust, sauce: m.sauce, cheese: m.cheese, toppings: { ...m.toppings }, menuId: m.id });

/** Words that only describe an order ("BBQ Chicken"): such names need "the"/"a"/"try" in front to count as a pizza. */
const ORDER_VOCAB = new Set(wordsOf([...ING.map((i) => i.name), ...SAUCES.map((s) => s.label), ...CRUSTS.map((c) => c.label), 'classic small medium large pizza the bbq extra double'].join(' ')));
const OFFER_WORDS = /\b(try|want|like|how about|what about|recommend|suggest|should (get|have|order)|instead|switch|change|have|get|order|fancy|wanna|maybe|offer|taste|love)\b|\?/;
const NEW_ALIAS = /\b(?:the |our |my )?(?:new pizza|new one|newest pizza|chalkboard(?: pizza)?)\b/;
const SPECIAL_ALIAS = /\b(?:todays |the |our |daily )?special(?: of the day| pizza)?\b|\bpizza of the day\b/;
const UNKNOWN_OFFER = /\b(try|recommend|suggest)\b|\b(want|like|how about|what about)\b.*\b(new|special|my|our|house|secret|homemade|own) (pizza|one|recipe|creation)\b/;

interface Tok extends Span { w: string }
const toksOf = (s: string): Tok[] => [...s.matchAll(/[a-z0-9]+/g)].map((m) => ({ w: m[0], start: m.index!, end: m.index! + m[0].length }));

/** Where a pizza name is in the text: exact or a typo away ("margarita"), with or without "the" and "pizza". */
function findName(toks: Tok[], name: string): Span | null {
  const nt = wordsOf(name.replace(/[^A-Za-z0-9\s]/g, ' '));
  if (!nt.length) return null;
  const variants = [nt];
  const noThe = nt[0] === 'the' ? nt.slice(1) : nt;
  if (noThe !== nt && noThe.length) variants.push(noThe);
  const trimmed = noThe.filter((w, i) => !(w === 'pizza' && (i === 0 || i === noThe.length - 1)));
  if (trimmed.length && trimmed.length < noThe.length && trimmed.some((w) => w.length >= 4)) variants.push(trimmed);
  const strict = nt.every((w) => ORDER_VOCAB.has(w));
  for (const v of variants) {
    for (let i = 0; i + v.length <= toks.length; i++) {
      if (!v.every((w, j) => tokMatch(toks[i + j].w, w))) continue;
      if (strict && !(['the', 'a', 'an', 'our', 'my', 'try', 'one', 'some'].includes(toks[i - 1]?.w ?? '') || toks[i + v.length]?.w === 'pizza')) continue;
      return { start: toks[i].start, end: toks[i + v.length - 1].end };
    }
  }
  return null;
}

function offers(cur: Ticket, s: string, ctx: TalkContext, seed: string, asked: readonly Question[], raw: string): Said & { ticket: Ticket } {
  const out = { lines: [] as string[], effects: [] as TalkEffect[], used: [] as Span[], ticket: cur };
  const menu = ctx.menu ?? [];
  const named: OfferPizza[] = [...menu.map(fromMenu), ...PRESETS.map((p) => fromPreset(p, ctx))];
  for (const sen of sentencesOf(s)) {
    if (!OFFER_WORDS.test(sen.text)) continue;
    const toks = toksOf(s).filter((x) => x.start >= sen.start && x.end <= sen.end);
    let best: { p: OfferPizza; at: Span } | null = null;
    for (const p of named) {
      const at = findName(toks, p.name);
      if (at && (!best || at.end - at.start > best.at.end - best.at.start)) best = { p, at };
    }
    // "our new pizza", "today's special"
    if (!best) {
      const m = sen.text.match(NEW_ALIAS) ?? sen.text.match(SPECIAL_ALIAS);
      const offerVerb = /\b(try|want|like|how about|what about|recommend|suggest|have|get|fancy|wanna)\b/.test(sen.text);
      if (m && offerVerb) {
        const isNew = NEW_ALIAS.test(sen.text);
        const newest = [...menu].sort((a, b) => b.created - a.created)[0];
        const preset = isNew ? null : PRESETS.find((p) => p.id === ctx.special);
        const p = isNew ? (newest ? fromMenu(newest) : fromPreset(NEW_PIZZA, ctx)) : preset ? fromPreset(preset, ctx) : null;
        if (p) best = { p, at: { start: sen.start + m.index!, end: sen.start + m.index! + m[0].length } };
      }
    }
    if (!best) {
      // "do you want to try my volcano pizza?": a pizza we've never heard of
      const rawHasName = /\b(try|recommend|suggest)\b[^.?!]*\b[A-Z][a-z]/.test(raw);
      if (UNKNOWN_OFFER.test(sen.text) && (/\b(pizza|one|recipe|special|creation|slice)\b/.test(sen.text) || rawHasName) && !orderReply(cur, sen.text, asked).questions) {
        out.used.push(sen);
        out.lines.push(choose(['Hmm, what’s in it?', 'Ooh, a new one? What’s in it?', 'Maybe! What’s on it?'], seed + 'unknown'));
      }
      continue;
    }
    // swallow "do you want to try our new pizza" along with the name, so its words aren't read as order questions
    const verb = [...sen.text.matchAll(/\b(do you|would you|want|wanna|like|try|how about|what about|recommend|suggest|have|get|fancy)\b/g)].find((m) => sen.start + m.index! < best!.at.start);
    out.used.push({ start: verb ? sen.start + verb.index! : best.at.start, end: best.at.end });
    const p = best.p;
    const t = out.ticket;
    const k = `${seed}|offer|${p.name}`;
    if (t.special && fold(t.special) === fold(p.name)) { out.lines.push('That’s what I ordered! Yes, please!'); continue; }
    if (ctx.locked) { out.lines.push(choose([`Ooh, ${p.name}? Mine’s already in the oven, though! Next time.`, 'Maybe next time! My pizza’s already cooking.'], k)); continue; }
    let chance = 0.45;
    if (p.menuId) chance += 0.3;
    if (p.daily) chance += 0.1;
    if (Object.keys(t.toppings).length <= 1 && !t.special) chance += 0.2;
    if (t.special) chance -= 0.15;
    if (t.usual) chance = 0.15;
    if (roll(k) < Math.min(0.9, Math.max(0.05, chance))) {
      out.lines.push(choose([`Ooh, ${p.name}? Yes please, I’ll have that instead!`, `${cap(p.name)}? That sounds yummy! Let’s do it.`, `Okay, you talked me into it! ${cap(p.name)}, please.`], k));
      const next: Ticket = {
        ...t, size: p.size, crust: p.crust, sauce: p.sauce, cheese: p.cheese, toppings: { ...p.toppings },
        slices: slicesFor(p.size, seeded(hashOf(t.id + p.name))), special: p.name, vague: t.vague.filter((q) => q === 'drinks'),
      };
      delete next.menuItem;
      delete next.daily;
      delete next.usual;
      if (p.menuId) next.menuItem = p.menuId;
      if (p.daily) next.daily = true;
      out.effects.push({ kind: 'switch', ticket: next });
      out.ticket = next;
    } else if (t.usual) {
      out.lines.push(choose(['Ha, no thanks! I always have the usual.', 'Nice try! But nothing beats my usual.'], k));
    } else {
      out.lines.push(choose([`Hmm, ${p.name} sounds nice, but I’ll stick with my order.`, 'Maybe next time! Today I really want what I ordered.', 'No thanks, I’m happy with mine. It does sound good, though!'], k));
    }
  }
  return out;
}

/* ---------- small talk ---------- */

const WORK: Record<string, string> = {
  pip: 'I’m in year three! Art is my favourite.', max: 'I just came from the gym!', luna: 'I paint pictures all day!',
  theo: 'I used to sail the seven seas!', nonna: 'I look after my grandkids!',
};
const JOKES = [
  'Why did the pizza maker go broke? He kneaded the dough!',
  'What’s a pizza’s favourite movie? Slice of Life!',
  'Why don’t pizzas tell secrets? They might spill the sauce!',
  'What do you call a sleepy pizza? A piz-zzz-a!',
  'Why did the tomato blush? It saw the salad dressing!',
  'How do you fix a broken pizza? With tomato paste!',
];
const NUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const APOLOGY = /\b(sorry (for|about) (the |your |all the |keeping you )?(long )?(wait|waiting|delay)|sorry (it|its|this|that) (is )?(taking|slow|late)|sorry (to keep|for keeping|to make|for making) you|sorry (for being|im|i am) (so )?slow|thanks? (you )?for waiting|thanks? (you )?for (your|being) patien(ce|t)|wont be long|will not be long|almost (ready|done|there)|nearly (ready|done)|just a (minute|moment|sec|second|bit)|one (minute|moment|sec|second)|give me a (minute|sec|second|moment)|hang on|hold on|be right with you|coming right up|on its way)\b/;

interface Intent { id: string; re: RegExp; say: (t: Ticket, s: string, k: string, ctx: TalkContext, raw: string) => string }

const INTENTS: Intent[] = [
  { id: 'knock', re: /\bknock,? knock\b/, say: () => 'Who’s there?' },
  { id: 'neighbour', re: /\bn[ei]{1,2}ghbou?rs?\b|\bnext door\b|\blive (near|nearby|close to|next to|down the|on the same)\b|\bsame street\b/, say: (t, _s, k) =>
    t.regular === 'luna' ? 'Hi neighbour! I’m in the blue house, come say hi!'
      : choose(['Oh hi neighbour! I thought I recognised you!', 'Hey, neighbour! I knew your face looked familiar!', 'Hi neighbour! Small world, isn’t it?'], k) },
  { id: 'sayshi', re: /\b(says|said|say) (hi|hello)\b/, say: (_t, _s, k) => choose(['Aww, say hi back from me!', 'Hi back! That’s so nice.'], k) },
  { id: 'told', re: /\bmy (\w+ )?(friend|friends|mum|mom|dad|mother|father|brother|sister|cousin|teacher|grandma|grandpa|nana|nonna|aunt|auntie|uncle|neighbou?r)s? (told|said|says|tells|recommended|showed)\b/, say: (_t, _s, k) =>
    choose(['Really? That’s so nice! Tell them I said hi!', 'Ooh, word gets around! I heard the pizza here is amazing.', 'That’s how I found this place too!'], k) },
  { id: 'know', re: /\b(you(re| are) my (best |new )?friend|be (my )?friends?|we(re| are) (best )?friends|i know you|i knew you|ive seen you|i have seen you|seen you before|you look familiar|remember me|do you remember|do i know you|we met)\b/, say: (t, s, k) =>
    t.regular ? `Of course! I’m ${t.name}, I come here all the time!`
      : /friend/.test(s) ? choose(['Aww, you’re my friend too!', 'Best friends! Hehe.', 'Aww, that makes me so happy!'], k)
        : choose(['Yes! I remember you! You make the best pizza.', 'Hehe, I thought you looked familiar!'], k) },
  { id: 'sum', re: /\b(\d{1,3}) (plus|and|times|minus|x) (\d{1,3})\b/, say: (_t, s) => {
    const [, a, op, b] = s.match(/\b(\d{1,3}) (plus|and|times|minus|x) (\d{1,3})\b/)!;
    const n = op === 'times' || op === 'x' ? +a * +b : op === 'minus' ? +a - +b : +a + +b;
    return `Easy! It’s ${n}.`;
  } },
  { id: 'again', re: /\b(nice to see you|good to see you|great to see you|you again|back again|welcome back|long time no see|missed you)\b/, say: (t, _s, k) =>
    t.regular ? `${REGULAR_BY[t.regular]?.hello ?? 'Hi!'} Always happy to be back!` : t.firstVisit ? 'Hehe, it’s actually my first time here!' : choose(['Nice to see you too!', 'You too! I love coming here.'], k) },
  { id: 'welcome', re: /\b(welcome|first time|first visit|been here before|new here|new customer|come here often)\b/, say: (t, _s, k) =>
    t.firstVisit ? choose(['Thank you! It’s my first time here, it looks amazing!', 'Thanks! First time here, and it smells so good!'], k)
      : t.regular ? 'Thanks! It’s always nice to be back!' : choose(['Thank you! It’s nice to be back!', 'Thanks! I love this place.'], k) },
  { id: 'apology', re: APOLOGY, say: (_t, _s, k) => choose(['No problem, take your time!', 'That’s okay! Good pizza is worth the wait.', 'No worries, I’m not in a rush!'], k) },
  { id: 'howareyou', re: /\b(how are (you|u|ya)|how r (u|you)|hows it going|how is it going|how do you do|how(s| is| was) your day|how you doing|how are things|whats up|wassup|sup|are you (ok|okay|good|alright|well)|you (ok|okay|alright))\b/, say: (_t, _s, k) =>
    choose(['I’m great, thanks! A bit hungry, though!', 'Pretty good! Even better once I get my pizza.', 'Really good, thanks for asking!'], k) },
  { id: 'loveyou', re: /\bi (love|like) (you|u)\b/, say: (_t, _s, k) => choose(['Aww, that’s sweet! I love your pizza!', 'Hehe, thank you! You’re very kind.'], k) },
  { id: 'myname', re: /\b(my name is|my names|im called|call me) [a-z]+/, say: (t, s) => {
    const n = s.match(/\b(?:my name is|my names|im called|call me) ([a-z]+)/)![1];
    return `Nice to meet you, ${cap(n)}! I’m ${t.name}.`;
  } },
  { id: 'name', re: /\b(whats your name|what is your name|whats ur name|who are you|is your name|are you called)\b/, say: (t) =>
    (t.regular && t.usual ? `It’s me, ${t.name}! You know me!` : `I’m ${t.name}! Nice to meet you.`) },
  { id: 'compliment', re: /\b(nice|cool|love|like|great|pretty|beautiful|awesome|lovely|cute|amazing|fancy|good|wonderful|stylish|fab|fabulous|best)\b.*\b(your|ur|that|those) (\w+ )?(hair|shirt|t-?shirt|smile|name|shoes|hat|glasses|outfit|clothes|style|jacket|dress|jumper|sweater|hoodie|eyes|voice|bag|cap|scarf)\b|\b(hair|shirt|smile|name|shoes|hat|glasses|outfit|jacket|dress) (is|are|looks?) (so |really |very )?(nice|cool|great|pretty|beautiful|awesome|lovely|cute|amazing|fancy|good)\b|\b(nice|cool|great|pretty|beautiful|awesome|lovely|cute|amazing|fancy) (hair|shirt|t-?shirt|smile|name|shoes|hat|glasses|outfit|clothes|jacket|dress|jumper|sweater|hoodie|cap|scarf)\b|\byou(re| are| look) (so |really |very )?(nice|cool|great|pretty|lovely|awesome|amazing|kind|funny|smart|beautiful|cute)\b/, say: (t, s, k) => {
    const thing = s.match(/\b(hair|shirt|t-?shirt|smile|name|shoes|hat|glasses|outfit|clothes|style|jacket|dress|jumper|sweater|hoodie|eyes|voice|bag|cap|scarf)\b/)?.[1];
    if (thing === 'hair') return choose(['Thank you! I just had it cut!', 'Aww, thanks! It took ages this morning.'], k);
    if (thing === 'smile') return 'Aww, now I’m smiling even more!';
    if (thing === 'name') return `Thank you! ${t.name} is a good name, right?`;
    if (thing && /shirt|top|outfit|clothes|style|jacket|dress|jumper|sweater|hoodie|scarf/.test(thing)) return choose(['Thanks! It’s my lucky shirt.', 'Aww, thank you! I picked it myself.'], k);
    if (thing && /shoes|hat|glasses|bag|cap/.test(thing)) return `Thanks! I love my ${thing} too!`;
    return choose(['Aww, thank you! That’s so kind!', 'You’re sweet! Thank you!'], k);
  } },
  { id: 'joke', re: /\b(joke|jokes|make me laugh|riddle|something funny)\b/, say: (_t, _s, k) => choose(JOKES, k) },
  { id: 'weather', re: /\b(weather|sunny|sunshine|raining|rainy|rain|snow|snowing|snowy|freezing|chilly|windy|cloudy|storm|stormy|foggy|(hot|cold|warm) (today|outside|out there)|(?<!have a )(nice|lovely|beautiful|hot|cold) day|its (so )?(hot|cold|warm)|so (hot|cold|warm) (today|outside))\b/, say: (_t, s, k, ctx) => {
    if (ctx.event === 'rain' || /\brain/.test(s)) return choose(['Yes, it’s pouring out there! Perfect pizza weather.', 'I got soaked on the way here!'], k);
    if (/\b(snow|cold|freezing|chilly)/.test(s)) return choose(['Brr! I’m glad it’s warm in here.', 'So cold! A hot pizza is just what I need.'], k);
    if (/\b(sun|hot|warm)/.test(s)) return choose(['It’s lovely and sunny! Perfect for a pool party.', 'So sunny! I might eat my pizza in the park.'], k);
    return choose(['Perfect pizza weather, if you ask me!', 'It’s not bad out today!'], k);
  } },
  { id: 'age', re: /\b(how old are you|how old r u|your age|whats your age|what age are you)\b/, say: (t, _s, k) =>
    t.regular === 'pip' ? 'I’m eight and three quarters!' : t.regular === 'nonna' ? 'Old enough to know good pizza, bello!' : choose(['Old enough to love pizza!', 'That’s a secret! Hehe.', 'Old enough to order my own pizza!'], k) },
  { id: 'live', re: /\b(where do (you|u) live|where are you from|where you live|where you from|your address|where is your house|wheres your house)\b/, say: (t, _s, k) =>
    t.regular === 'luna' ? 'In the blue house, of course!' : t.regular === 'theo' ? 'By the harbour, near my old boat!' : t.kind === 'delivery' ? 'You’re bringing my pizza there, remember? Hehe!'
      : choose(['Just around the corner!', 'Not far! Just down the road.', 'Over by the park!'], k) },
  { id: 'work', re: /\b(school|class|teacher|homework|your job|do you work|what do you do|at work|after work|from work|your work|what grade|what year are you)\b/, say: (t, s, k) =>
    (t.regular && WORK[t.regular]) || (/school|class|teacher|homework|grade|year/.test(s)
      ? choose(['I just finished school for the day!', 'Yes! Art and PE are my favourites.', 'Yep! We had a spelling test today.'], k)
      : choose(['I work at the library. It’s quiet, so I get hungry!', 'I’m on my lunch break!', 'I’m a firefighter! Hungry work.'], k)) },
  { id: 'favpizza', re: /\b(favou?rite (pizza|food|thing to eat|meal)|(what|which) pizza do you like|best pizza|do you like pizza|love pizza|like pizza|whats good here)\b/, say: (t) => {
    if (t.usual) return 'My usual, of course!';
    if (t.special) return `${cap(t.special)}! That’s why I ordered it.`;
    const top = Object.keys(t.toppings)[0];
    return top ? `Anything with ${lower(ING_BY[top].name)}! That’s why I ordered it.` : 'Plain and cheesy, the classic!';
  } },
  { id: 'hobby', re: /\b(hobby|hobbies|for fun|free time|do you (like|play|have) (to )?(sports?|games?|football|soccer|basketball|video games|draw|drawing|read|reading|swim|swimming|music|dance|dancing)|favou?rite (game|sport|colou?r|animal|movie|film|song|book|show|subject|team)|do you have (a |any )?(pets?|dogs?|cats?|hamsters?|fish)|pets?)\b/, say: (_t, s, k) => {
    if (/colou?r/.test(s)) return choose(['Blue, like a swimming pool!', 'Red, like tomato sauce!', 'Green, like fresh basil!'], k);
    if (/animal|pet|dog|cat|hamster|fish/.test(s)) return choose(['I have a cat called Pepperoni!', 'I love dogs! I have a puppy at home.', 'I have a goldfish called Bubbles!'], k);
    return choose(['I love drawing and swimming!', 'Football! And eating pizza, of course.', 'I like building things with blocks.', 'Reading comics! And pizza.'], k);
  } },
  { id: 'family', re: /\b(family|families|kids|children|your (son|daughter|brother|sister|mum|mom|dad|parents|grandma|grandpa|husband|wife|friends|grandkids)|who is with you|whos with you|who are they|who came with you|table for|how many (of you|people|are you)|are you (alone|by yourself|on your own)|just you)\b/, say: (t, s, k) => {
    const n = (t.party?.length ?? 0) + 1;
    const m = s.match(/\btable for (\d+|one|two|three|four|five|six|seven|eight)\b/);
    if (m) {
      const want = NUM[m[1]] ?? Number(m[1]);
      if (n === 1) return want === 1 ? 'Yes, just me!' : 'Oh, it’s just me today!';
      return want === n ? `Yes, a table for ${n}, please!` : `Actually, we’re ${n}!`;
    }
    if (n > 1) return choose([`Yes! This is my family. We’re a table for ${n}.`, `They’re with me! We’re ${n} hungry people.`], k);
    if (t.regular === 'nonna') return 'My grandkids are at home waiting for this pizza!';
    return choose(['It’s just me today!', 'Just me! My family is at home.'], k);
  } },
  { id: 'hungry', re: /\b(hungry|starving|tummy|rumbling)\b/, say: (t) =>
    (t.size === 'L' ? 'So hungry! I could eat a whole pizza by myself!' : t.size === 'S' ? 'Just a little bit!' : 'Yes! My tummy is rumbling!') },
  { id: 'bye', re: /\b(bye|goodbye|(?<!to |nice |good )see (you|ya)\b(?! again| before)|cya|have a (nice|good|great|lovely|wonderful) (day|night|evening|one|time|weekend|meal)|take care|come (back|again)|enjoy (your|the) (pizza|meal|food|day)|enjoy it|enjoy)\b/, say: (_t, _s, k) =>
    choose(['Thanks, you too!', 'You too! I’ll be back for sure.', 'Thank you! See you next time!'], k) },
  { id: 'ready', re: /\b(here you go|here it is|its ready|pizza is ready|coming up|right away|got it|no problem|sure thing|will do|you got it)\b/, say: (_t, _s, k) => choose(['Yay, thank you!', 'Great, thanks!', 'Yummy, can’t wait!'], k) },
  { id: 'friend', re: /\b(friend|buddy|pal|mate)\b/, say: (_t, _s, k) => choose(['Hi, friend!', 'Hehe, hello friend!'], k) },
];

/* ---------- putting it together ---------- */

const CONFUSED = ['Sorry, I didn’t catch that!', 'Huh? Sorry, I didn’t catch that!', 'Oops, I didn’t catch that!'];
const GENERIC = ['Ha, that’s nice!', 'Oh really? Cool!', 'Hehe, I like that!', 'Ooh, fun!', 'Oh, nice!'];
const GENERIC_Q = ['Hmm, good question! I’m not sure.', 'Ooh, maybe!', 'Hehe, I don’t know!', 'Hmm, I’ll have to think about that!'];
const STRONG_REPEAT = /\b(repeat|pardon|say (that|it) again|didnt (hear|catch)|what was (your|the) order|whats your order|your order)\b/;
const KNOCK = /\bknock,? knock\b/;

const reply = (text: string, learned: Question[] = [], cost = 0, effects: TalkEffect[] = []): Reply =>
  (effects.length ? { text, learned, cost, effects } : { text, learned, cost });

/** A short reaction for a few words that need no real answer: "ok", "lol", "yes", "hmm", "😀". */
function reaction(s: string, raw: string, t: Ticket, k: string): string | null {
  const w = s.replace(/[?!.,;]/g, ' ').trim();
  if (!w) return /\p{Extended_Pictographic}/u.test(raw) ? choose(['Hehe! 😊', 'Hehe! 😄'], k) : 'Hmm?';
  if (/^(y+a+y+|w+o+o+h*o+|h+o+o+r+a+y+)( \w+)?$/.test(w)) return choose(['Yay!', 'Woohoo!', 'Hehe, yay!'], k);
  if (/^(y+e+s+|y+e+a+h*|y+e+p+|y+u+p+|sure|ok+|okay+|o+k+a+y+|k+|cool|great|alright|fine|good|awesome|perfect)( \w+)?$/.test(w)) return choose(['Great!', 'Okay!', 'Cool!'], k);
  if (/^(no+|nope|nah|no way)$/.test(w)) return choose(['Oh, okay!', 'Hmm, okay then!'], k);
  if (/^(a*h+a+(h+a+)*h*|h+e+(h+e+)*h*|l+o+l+|lmf?ao+|rofl|x+d+)( \w+)?$/.test(w)) return choose(['Haha!', 'Hehe, you’re funny!'], k);
  if (/^(h+m+|u+m+|u+h+|e+r+m*)$/.test(w)) return 'Take your time!';
  if (/^(w+o+w+|o+m+g+|o+o+h+|a+w+)$/.test(w)) return choose(['I know, right?', 'Hehe!'], k);
  if (/^sorry$/.test(w)) return 'That’s okay!';
  if (/^(what|huh|eh|wait)$/.test(w)) return choose(['Hehe, nothing!', 'Oh, nothing!'], k);
  // a name on its own: "Sam"
  const name = raw.trim().match(/^([A-Z][a-z]{1,11})[!.]?$/);
  if (name && !WORDS.has(name[1].toLowerCase())) return `Nice to meet you, ${name[1]}! I’m ${t.name}.`;
  return null;
}

/**
 * The customer's whole reply to what the player typed: small talk first, then out-of-stock
 * news and offers, then the order questions. See `replyTo` in shop.ts.
 */
export function converse(t: Ticket, raw: string, asked: readonly Question[], ctx: TalkContext = {}): Reply {
  const s = normalize(raw);
  const k = `${t.id}|${s}`;
  const earlier = ctx.earlier ?? [];

  // knock knock jokes over several messages
  const last = earlier[earlier.length - 1] ?? '';
  if (KNOCK.test(normalize(last)) && !KNOCK.test(s) && s && s.split(' ').length <= 4) return reply(`${cap(raw.trim().replace(/[?!.,]+$/, ''))} who?`);
  if (KNOCK.test(normalize(earlier[earlier.length - 2] ?? '')) && !KNOCK.test(normalize(last)) && !KNOCK.test(s)) return reply(choose(['Hahaha! That’s a good one!', 'Hehe! I get it!', 'Haha, you’re so funny!'], k));

  if (isGibberish(raw, (ctx.menu ?? []).map((m) => m.name))) return reply(choose(CONFUSED, k));

  // things that change the order: "sorry, the tiramisu is finished", "want to try Pizza on the Go?"
  const stock = outOfStock(t, s, ctx, k);
  const cur = applyEffects(t, stock.effects).ticket;
  const offer = offers(cur, blank(s, stock.used), ctx, k, asked, raw);
  const rest = blank(s, [...stock.used, ...offer.used]);
  const ticket = offer.ticket;

  const order = orderReply(ticket, rest, asked);
  const effects = [...stock.effects, ...offer.effects];

  // small talk (two things at most, so replies stay short)
  const small: string[] = [];
  for (const it of INTENTS) {
    if (small.length >= 2 || !it.re.test(rest)) continue;
    if (it.id === 'friend' && small.length) continue;
    if (it.id === 'apology') {
      const before = earlier.some((e) => APOLOGY.test(normalize(e)));
      if (!before) effects.push({ kind: 'patience', delta: SORRY_BONUS });
    }
    small.push(it.say(ticket, rest, `${k}|${it.id}`, ctx, raw));
  }

  const special = [...stock.lines, ...offer.lines];
  const parts = [...order.parts];
  if (order.repeat && !order.questions && (!small.length || STRONG_REPEAT.test(rest)) && !special.length) parts.push(`Sure! ${ticketSpeech(ticket, asked).replace(/^Hi! /, '')}`);
  const out = [...small, ...special, ...parts];
  if (order.greet) {
    if (!out.length) out.push(`Hi there! ${ticketSpeech(ticket, asked).replace(/^(Hi! )/, '')}`);
    else if (/\b(hi|hello|hey|good (morning|afternoon|evening)|howdy)\b/.test(rest) && !/^(oh )?(hi|hey|hello|ciao|ahoy|yo|hiii)\b/i.test(out[0])) out.unshift('Hi!');
  }
  if (order.thanks && !order.questions && !small.length && !special.length) out.push('You’re welcome!');
  if (!out.length) out.push(reaction(s, raw, t, k) ?? choose(/\?/.test(s) ? GENERIC_Q : GENERIC, k));

  return reply(out.join(' '), order.learned, Math.min(order.questions, 3) * ASK_COST, effects);
}
