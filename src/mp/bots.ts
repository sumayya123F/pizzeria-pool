// AI customers. The host plays them: runBots is a pure step the host calls about once a second. Bots walk in
// one at a time, order something off the menu, answer when their number is called, rate what they got and
// leave. Everything about them lives in the room state, so a new host carries on where the old one stopped.
import { PRESETS } from '../data/ingredients';
import { DRINKS } from '../data/drinks';
import { HOUSES } from '../game/drive';
import type { Look } from '../game/shop';
import { BOT_GAP_MS, BOT_MAX } from './config';
import type { BotPlayer, BotSay, OrderSpec, RoomState } from './protocol';
import { isOpen, reduceRoom, sanitizeLook, sanitizePlayer } from './room';

const NAMES = ['Nora', 'Omar', 'Priya', 'Theo', 'Lucia', 'Kenji', 'Zara', 'Felix', 'Amara', 'Diego', 'Hana', 'Oscar', 'Ines', 'Malik', 'Rosa', 'Yusuf'];
const SKINS = ['#F6D3B3', '#E8B48F', '#C68A5E', '#A0663F', '#7A4B2C', '#5A3520'];
const HAIRS = ['#2B2118', '#5B3A1E', '#B23A2A', '#D9A84A', '#8A8A8A', '#1E3A6B'];
const SHIRTS = ['#3B6FB6', '#2F8F46', '#E08A1E', '#7A4FB5', '#2A8C88', '#E86A9A'];
const HELLO = ['Hi! Something smells great!', 'Hello! I’m starving 😋', 'Hey there! Busy day?', 'Hi! I’ve heard good things.', 'Evening! One pizza, please.'];
const HERE = ['That’s me! 🙋', 'Mine! Thank you!', 'Ooh, that’s mine!', 'Number called, here I am!'];
const BYE = ['Bye! See you soon 👋', 'Thanks, have a good one!', 'Bye bye! 🍕'];
const REVIEW: Record<number, string[]> = {
  5: ['Wow, perfect! ⭐', 'Best pizza in town! 😍', 'Exactly what I wanted!'],
  4: ['Really good, thanks!', 'Yum! 😋', 'Very nice!'],
  3: ['It’s okay.', 'Not bad.', 'Hmm, pretty good.'],
  2: ['That’s not quite what I ordered…', 'Hmm, a bit off.'],
  1: ['Oh no… 😕', 'That’s not my pizza!'],
};
const SAYS_KEEP = 8;
/** A bot whose order nobody has started after this long cancels it and leaves. */
export const BOT_PATIENCE_MS = 240_000;

const pick = <T,>(xs: readonly T[], rnd: () => number) => xs[Math.floor(rnd() * xs.length) % xs.length];
const between = ([lo, hi]: readonly [number, number], rnd: () => number) => lo + (hi - lo) * rnd();

/** Something a bot might order: a pizza off the menu, sometimes a drink, mostly at the counter. */
export function botSpec(rnd: () => number): OrderSpec {
  const pz = pick(PRESETS, rnd);
  const toppings: Record<string, number> = {};
  for (const id of pz.tops) toppings[id] = Math.min(3, (toppings[id] ?? 0) + 1);
  const drinks: Record<string, number> = rnd() < 0.45 ? { [pick(DRINKS, rnd).id]: 1 } : {};
  const r = rnd();
  const kind = r < 0.72 ? 'counter' : r < 0.9 ? 'pickup' : 'delivery';
  const spec: OrderSpec = { ...pz.base, toppings, drinks, sides: {}, slices: rnd() < 0.7 ? 8 : 6, kind };
  if (kind === 'delivery') spec.houseId = pick(HOUSES, rnd).id;
  return spec;
}

function newBot(s: RoomState, now: number, rnd: () => number): BotPlayer {
  const taken = new Set((s.bots ?? []).map((b) => b.name));
  const free = NAMES.filter((n) => !taken.has(n));
  const look: Look = { skin: pick(SKINS, rnd), hair: pick(HAIRS, rnd), hairStyle: Math.floor(rnd() * 4) as Look['hairStyle'], shirt: pick(SHIRTS, rnd) };
  let id = `bot-${s.v.toString(36)}-${Math.floor(rnd() * 1e6).toString(36)}`;
  while ((s.bots ?? []).some((b) => b.id === id)) id += 'x';
  // walk in, look at the menu board, then order
  return { id, name: pick(free.length ? free : NAMES, rnd), role: 'customer', look, joinedAt: now, due: now + 2500 + rnd() * 2000 };
}

/** Stars the kitchen earned → what the bot thinks of it (1 … 5). */
function ratingFor(stars: number, rnd: () => number): number {
  const base = [2, 3, 4, 5][Math.max(0, Math.min(3, Math.round(stars)))];
  return Math.max(1, Math.min(5, base - (rnd() < 0.15 ? 1 : 0)));
}

/**
 * One step of every AI customer at time `now`. Returns `state` itself when nothing happened. `rnd` returns
 * [0, 1). Bots only act through the room's own rules (reduceRoom), as customers.
 */
export function runBots(state: RoomState, now: number, rnd: () => number = Math.random): RoomState {
  if (!state.botsOn && !state.bots?.length) return state;
  let s = state;
  let bots = [...(s.bots ?? [])];
  let says = [...(s.botSays ?? [])];
  let changed = false;
  const say = (id: string, text: string) => { says = [...says, { id, text, at: now }].slice(-SAYS_KEEP); changed = true; };

  // someone new walks in
  if (s.botsOn && bots.length < BOT_MAX && now >= (s.botNextAt ?? 0)) {
    const b = newBot(s, now, rnd);
    bots.push(b);
    s = { ...s, botNextAt: now + between(BOT_GAP_MS, rnd) };
    changed = true;
  }

  const gone = new Set<string>();
  bots = bots.map((b) => {
    if (now < b.due) return b;
    const mine = s.tickets.filter((t) => t.customerId === b.id);
    const open = mine.find(isOpen);
    const served = mine.find((t) => t.stage === 'served');
    if (served) {
      if (now - (served.servedAt ?? 0) < 2500) return b; // look at it first
      const rating = ratingFor(served.stars ?? 0, rnd);
      const tip = rating >= 4 ? (rating === 5 ? 3 : 1) : 0;
      const next = reduceRoom(s, { k: 'rate', tid: served.id, rating, tip }, b, now);
      if (next !== s) { s = next; say(b.id, pick(REVIEW[rating], rnd)); }
      changed = true;
      return { ...b, due: now + 3500 };
    }
    if (open) {
      if (open.called === 'coming' && now - (open.calledAt ?? 0) >= 1800) {
        const next = reduceRoom(s, { k: 'here', tid: open.id }, b, now);
        if (next !== s) { s = next; say(b.id, pick(HERE, rnd)); }
        changed = true;
      } else if (open.stage === 'queued' && now - open.createdAt > BOT_PATIENCE_MS) {
        // nobody started on it: give up
        const next = reduceRoom(s, { k: 'cancel', tid: open.id }, b, now);
        if (next !== s) { s = next; say(b.id, 'I can’t wait any longer… bye.'); gone.add(b.id); }
        changed = true;
      }
      return b;
    }
    if (!mine.length && s.botsOn) {
      const next = reduceRoom(s, { k: 'order', spec: botSpec(rnd) }, b, now);
      changed = true;
      if (next === s) return { ...b, due: now + 6000 }; // the room is full of orders: wait
      s = next;
      say(b.id, pick(HELLO, rnd));
      return { ...b, due: now + 1000 };
    }
    // done (or the doors closed before they ordered): leave
    if (mine.length) say(b.id, pick(BYE, rnd));
    gone.add(b.id);
    changed = true;
    return b;
  });
  if (gone.size) bots = bots.filter((b) => !gone.has(b.id));
  if (!changed) return state;
  return { ...s, bots, botSays: says, v: Math.max(s.v, state.v + 1) };
}

/** AI customers from untrusted state (a snapshot from the host). */
export function readBots(x: unknown): BotPlayer[] {
  if (!Array.isArray(x)) return [];
  const out: BotPlayer[] = [];
  for (const b of x.slice(0, BOT_MAX * 2)) {
    const p = sanitizePlayer(b);
    if (!p || p.role !== 'customer' || !p.id.startsWith('bot-')) continue;
    const due = (b as { due?: unknown }).due;
    out.push({ ...p, look: sanitizeLook(p.look), due: typeof due === 'number' && Number.isFinite(due) ? due : 0 });
  }
  return out;
}

/** Bot speech from untrusted state. `clean` makes a line safe to show. */
export function readBotSays(x: unknown, clean: (s: unknown) => string): BotSay[] {
  if (!Array.isArray(x)) return [];
  const out: BotSay[] = [];
  for (const l of x.slice(-SAYS_KEEP)) {
    if (!l || typeof l !== 'object') continue;
    const { id, text, at } = l as Record<string, unknown>;
    const t = clean(text);
    if (typeof id === 'string' && t && typeof at === 'number' && Number.isFinite(at)) out.push({ id, text: t, at });
  }
  return out;
}
