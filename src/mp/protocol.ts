// Wire types for online rooms. Customers and chefs send requests to the elected host; the host owns the
// authoritative RoomState and broadcasts it (ticket meta snapshots plus packed pizzas only for tickets whose
// pizza changed). `car`, `drv` and `emote` go straight from peer to peer.
import type { CheeseId, CrustId, SauceId, SizeId } from '../data/ingredients';
import type { Look, OrderKind } from '../game/shop';
import type { Pizza } from '../lib/types';
import type { PackedPizza, PizzaOp } from './pizzaOps';

export type Role = 'chef' | 'customer';

export interface Player {
  id: string;
  name: string;
  role: Role;
  look: Look;
  /** ms timestamp of joining; the oldest chef is the host */
  joinedAt: number;
}

/** A roster entry as the session hands it to the UI. */
export interface RosterPlayer extends Player {
  /** display name, unique in the room ("Sam #2") */
  shown: string;
  host: boolean;
  self: boolean;
  /** an AI customer the host runs */
  bot?: boolean;
}

/** An AI customer: a customer the host plays. `due` is when it next does something (host clock). */
export interface BotPlayer extends Player { due: number }
/** Something an AI customer said. */
export interface BotSay { id: string; text: string; at: number }

export interface OrderSpec {
  size: SizeId;
  crust: CrustId;
  sauce: SauceId;
  cheese: CheeseId;
  /** ingredient id → portions wanted */
  toppings: Record<string, number>;
  drinks: Record<string, number>;
  sides: Record<string, number>;
  slices: 4 | 6 | 8;
  kind: OrderKind;
  houseId?: string;
}

export type Stage = 'queued' | 'cooking' | 'baking' | 'slicing' | 'delivering' | 'served' | 'rated';
export const STAGES: readonly Stage[] = ['queued', 'cooking', 'baking', 'slicing', 'delivering', 'served', 'rated'];

/** Results a chef reports while moving a ticket along. */
export interface StageResults {
  /** oven doneness, 0 (raw) … 1 (burnt) */
  bakeHeat?: number;
  /** bake quality, 0 … 3 */
  bakeScore?: number;
  /** count = slices cut, evenness 0 … 1 */
  slices?: { count: number; evenness: number };
  /** delivery run: seconds, bumps, stars 0 … 3 */
  drive?: { seconds: number; bumps: number; stars: number };
}

export interface RoomTicket extends StageResults {
  id: string;
  customerId: string;
  customerName: string;
  look: Look;
  spec: OrderSpec;
  pizza: Pizza;
  /** pizza revision: bumped by the host on every applied edit */
  pv: number;
  stage: Stage;
  /** order number (1 … 99) the host gave it when it was placed */
  no?: number;
  /** a chef called the number: the customer is on their way up ('coming') or at the counter ('here') */
  called?: 'coming' | 'here';
  calledAt?: number;
  /** ids of chefs working on it */
  chefs: string[];
  /** a chef holding it at a station (oven, cutting board, car); others can't move its stage meanwhile */
  busyBy?: string;
  /** 0 … 3, set by the serving chef */
  stars?: number;
  /** 1 … 5 from the customer */
  rating?: number;
  tip?: number;
  createdAt: number;
  servedAt?: number;
}

export interface FeedLine { at: number; text: string }
export interface TeamStats { served: number; stars: number; ratings: number; ratingSum: number; tips: number }

export interface RoomState {
  code: string;
  hostId: string;
  /** bumped on every change; clients ignore older state from the same host */
  v: number;
  tickets: RoomTicket[];
  feed: FeedLine[];
  team: TeamStats;
  /** player id → highest edit sequence number the host has processed (lets clients drop optimistic edits) */
  acks: Record<string, number>;
  /** the next order number to give out */
  nextNo?: number;
  /** the last order number a chef called */
  nowServing?: number;
  /** AI customers come in */
  botsOn?: boolean;
  /** AI customers in the shop now, and when the next one walks in */
  bots?: BotPlayer[];
  botNextAt?: number;
  botSays?: BotSay[];
}

/* ---------- client → host requests ---------- */

export interface OrderMsg { k: 'order'; spec: OrderSpec }
export interface CancelMsg { k: 'cancel'; tid: string }
export interface ClaimMsg { k: 'claim'; tid: string }
export interface UnclaimMsg { k: 'unclaim'; tid: string }
/** `n` is filled in by the session (edit sequence number). */
export interface EditMsg { k: 'edit'; tid: string; ops: PizzaOp[]; n?: number }
/** Move a ticket to a stage (forward only) and/or report results. `busy` true holds the ticket, false releases it. */
export interface StageMsg extends StageResults { k: 'stage'; tid: string; stage: Stage; busy?: boolean }
export interface ServeMsg { k: 'serve'; tid: string; stars: number }
export interface RateMsg { k: 'rate'; tid: string; rating: number; tip: number }
/** A chef calls the ticket's order number ("Number 26!"); counter and pickup orders only, once it's ready. */
export interface CallMsg { k: 'call'; tid: string }
/** The ticket's customer answers the call ("That's me!") and comes up to the counter. */
export interface HereMsg { k: 'here'; tid: string }
/** A chef lets AI customers in (or stops letting new ones in). */
export interface BotsMsg { k: 'bots'; on: boolean }

export type RequestMsg = OrderMsg | CancelMsg | ClaimMsg | UnclaimMsg | EditMsg | StageMsg | ServeMsg | RateMsg | CallMsg | HereMsg | BotsMsg;

/**
 * Ask for the full state. `need`: sent by a newly elected host that has no state yet (asks for a handover);
 * `none`: the reply of a player who has no state to hand over either.
 */
export interface SyncMsg { k: 'sync'; need?: boolean; none?: boolean }

/* ---------- peer → peer (not through the host) ---------- */

/** Delivery car position (~5 Hz): x, y in map units, a = heading in radians. */
export interface CarMsg { k: 'car'; tid: string; x: number; y: number; a: number }
/**
 * A player driving round town (src/mp/drivers.ts packs and reads it), about 8 times a second.
 * `p` = [x, y, heading, speed]: whole map units, heading in 1/1024 turns, forward speed in units/s.
 * `c` = "<car model>:<paint rrggbb>[:r][:<work>]" (r: a sign on the roof; work: whose logo, e.g. bakery). `h`
 * counts honks (mod 64): a new value is a honk. `t`: the ticket a chef is delivering. `w`: parked and gone into
 * a place (its stop id; `p` is then its bay). `off`: stopped driving (the car goes away).
 */
export interface DriveMsg { k: 'drv'; p?: number[]; c?: string; h?: number; t?: string; w?: string; off?: 1 }
export interface EmoteMsg { k: 'emote'; e: string }
/** Something a player says out loud in the shop (everyone in the room hears it). */
export interface SayMsg { k: 'say'; text: string }
/**
 * Someone walking about inside a place in town (src/mp/town.ts): `s` the place ('market', 'house:<id>'),
 * `p` = [x, z in centimetres, heading in 1/1024 turns, 1 if walking], `l` their look ("skin.hair.style.shirt",
 * hex colours without #). `off`: they left the place.
 */
export interface WalkMsg { k: 'wlk'; s?: string; p?: number[]; l?: string; off?: 1 }
/** A line in the town chat (everyone out in town hears it). */
export interface TownSayMsg { k: 'tsay'; text: string }
/**
 * A class game race at school (src/mp/town.ts): `g` the game ('maths'), `s` my score so far. `r` the race's id
 * once one starts, and `c` the milliseconds until it starts (so clocks on different devices don't matter).
 * `d`: I've finished. `off`: I left the classroom.
 */
export interface ClassMsg { k: 'cls'; g?: string; s?: number; r?: string; c?: number; d?: 1; off?: 1 }

/**
 * Rides between players in town (src/mp/rides.ts). Everyone hears it; only `to` (a player id) acts on it.
 * `offer`: I'll drive you. `ask`: will you drive me? `yes` / `no`: the answer. `in`: (driver) you're in my car now.
 * `drop`: (driver) we're there: get out at `p` (a place id, or none: here on the street). `out`: (passenger) I got
 * out. `cancel`: called off.
 */
export interface RideMsg { k: 'ride'; t: RideWord; to: string; p?: string }
export type RideWord = 'offer' | 'ask' | 'yes' | 'no' | 'in' | 'drop' | 'out' | 'cancel';
export const RIDE_WORDS: readonly RideWord[] = ['offer', 'ask', 'yes', 'no', 'in', 'drop', 'out', 'cancel'];

/**
 * Using something in a friend's house, for one player (`to`): `s` is the thing (a SpotId, e.g. 'drawer').
 * `ask`: (guest) can I use it? `yes`: (owner) go ahead, just this once. `mine`: (owner) I'll open it for you (they walk
 * over to it). `open`: (owner) there, I've opened it. `no`: no. `cancel`: (guest) never mind.
 */
export interface UseMsg { k: 'use'; t: UseWord; to: string; s: string }
export type UseWord = 'ask' | 'yes' | 'mine' | 'open' | 'no' | 'cancel';
export const USE_WORDS: readonly UseWord[] = ['ask', 'yes', 'mine', 'open', 'no', 'cancel'];

/* ---------- host → all ---------- */

export type TicketMeta = Omit<RoomTicket, 'pizza'>;
export interface PizzaUpdate { tid: string; pv: number; p: PackedPizza }
export interface MetaSnapshot {
  tickets: TicketMeta[]; feed: FeedLine[]; team: TeamStats; acks: Record<string, number>; nextNo?: number; nowServing?: number;
  botsOn?: boolean; bots?: BotPlayer[]; botNextAt?: number; botSays?: BotSay[];
}
/**
 * Room state from the host. A change goes out as one or more messages with the same `v`: pizza updates
 * first, then the meta snapshot (always a complete list of tickets, without pizzas). `full` marks a snapshot
 * whose preceding messages carried every pizza.
 */
export interface StateMsg { k: 'st'; v: number; hostId: string; pz?: PizzaUpdate[]; meta?: MetaSnapshot; full?: boolean }

/** Anything the UI may send through a session. */
export type ClientMsg = RequestMsg | SyncMsg | CarMsg | DriveMsg | EmoteMsg | SayMsg;
/**
 * Chef Challenges with friends (their own rooms, never mixed with kitchen rooms): the room's leader starts a
 * challenge for everyone (`go`, the same seed so everyone gets the same quiz, road or basket), and each
 * player reports their result when done (`done`). `bk` is what a baking chef made, so every device can judge
 * the pizzas the same way.
 */
export interface CxMsg {
  k: 'cx';
  t: 'go' | 'done';
  /** round id (when it started) */
  r: number;
  game?: string;
  seed?: number;
  /** players taking part */
  who?: string[];
  score?: number;
  extra?: string;
  bk?: { g?: Record<string, string>; x?: string[]; k?: number; o?: number };
}

/** Anything on the wire. */
export type WireMsg = ClientMsg | StateMsg | CxMsg | WalkMsg | TownSayMsg | ClassMsg | RideMsg | UseMsg;

export type TransportStatus = 'connecting' | 'online' | 'offline' | 'full';

const KINDS = new Set<WireMsg['k']>(['order', 'cancel', 'claim', 'unclaim', 'edit', 'stage', 'serve', 'rate', 'call', 'here', 'bots', 'sync', 'car', 'drv', 'emote', 'say', 'st', 'cx', 'wlk', 'tsay', 'cls', 'ride', 'use']);
const NEEDS_TID = new Set<WireMsg['k']>(['cancel', 'claim', 'unclaim', 'edit', 'stage', 'serve', 'rate', 'call', 'here', 'car']);

/** Cheap shape check for anything received; deep validation happens in the reducer. */
export function parseWire(x: unknown): WireMsg | null {
  if (!x || typeof x !== 'object') return null;
  const m = x as Record<string, unknown>;
  if (typeof m.k !== 'string' || !KINDS.has(m.k as WireMsg['k'])) return null;
  if (NEEDS_TID.has(m.k as WireMsg['k']) && (typeof m.tid !== 'string' || m.tid.length > 40)) return null;
  if (m.k === 'st' && (typeof m.v !== 'number' || typeof m.hostId !== 'string')) return null;
  if (m.k === 'drv' && m.off !== 1 && (!Array.isArray(m.p) || m.p.length !== 4)) return null;
  if (m.k === 'say' && (typeof m.text !== 'string' || m.text.length > 400)) return null;
  if (m.k === 'cls' && m.off !== 1 && (typeof m.g !== 'string' || !m.g || m.g.length > 20 || typeof m.s !== 'number' || !Number.isFinite(m.s) || m.s < 0 || m.s > 9999
    || (m.r !== undefined && (typeof m.r !== 'string' || !m.r || m.r.length > 24)) || (m.c !== undefined && (typeof m.c !== 'number' || !(m.c >= 0 && m.c <= 15000))) || (m.d !== undefined && m.d !== 1))) return null;
  if (m.k === 'tsay' && (typeof m.text !== 'string' || !m.text.trim() || m.text.length > 200)) return null;
  if (m.k === 'wlk' && m.off !== 1 && (typeof m.s !== 'string' || m.s.length > 40 || !Array.isArray(m.p) || m.p.length !== 4 || !m.p.every((v) => typeof v === 'number' && Number.isFinite(v)))) return null;
  if (m.k === 'ride' && (typeof m.t !== 'string' || !RIDE_WORDS.includes(m.t as RideWord) || typeof m.to !== 'string' || !m.to || m.to.length > 64
    || (m.p !== undefined && (typeof m.p !== 'string' || m.p.length > 40)))) return null;
  if (m.k === 'use' && (typeof m.t !== 'string' || !USE_WORDS.includes(m.t as UseWord) || typeof m.to !== 'string' || !m.to || m.to.length > 64
    || typeof m.s !== 'string' || !m.s || m.s.length > 20)) return null;
  if (m.k === 'cx' && ((m.t !== 'go' && m.t !== 'done') || typeof m.r !== 'number')) return null;
  return m as unknown as WireMsg;
}

/** Message size in bytes as sent (UTF-8 JSON). */
export function wireBytes(msg: unknown): number {
  return new TextEncoder().encode(JSON.stringify(msg)).length;
}
