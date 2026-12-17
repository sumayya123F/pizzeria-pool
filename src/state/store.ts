import { submitOrder } from '../api/order';
import { DRINK_BY, MAX_PER_DRINK } from '../data/drinks';
import { MAX_PER_SIDE, SIDE_BY } from '../data/sides';
import { GROCERY_BY, addToPantry, isGrocery, type Pantry } from '../game/grocery';
import { COOK_AGAIN, COOK_FIRST, RECIPE_BY, cookFrom } from '../game/recipes';
import { CANDY_PATIENCE, CANDY_TIP, GIFT_TIP, cartTotal, MARKET_BY, PACK_SIZE, packPrice, perks, START_STOCK, START_SUPPLY, SUPPLY_IDS, sideSupply, supplyUse, type Cart, type SupplyId } from '../game/market';
import { applyEffects, arrivalGap, arrivalGroup, calledNumber, coinsFor, customersToday, nextOrderNo, effectNote, generateTicket, gradeOrder, regularTicket, replyTo, type OrderKind, type Question, type Ticket } from '../game/shop';
import {
  bakeResult, dailySpecial, eventFor, eventPerks, finalStars, levelOf, levelPerks, loyaltyTipMult, newAchievements, nextHearts, PREP_TIP, prepQuality,
  REGULARS, sliceResult, SPECIAL_BONUS, type BakeResult, type EventId, type Level, type PrepQuality, type SliceCount, type SliceResult, type Stats,
} from '../game/kitchen';
import { loadProfile, saveProfile, type Profile } from '../game/profile';
import { MENU_MAX, sanitizeMenu, type MenuPizza } from '../game/menu';
import { addReview, makeReview, WALKOUT_REVIEW } from '../game/reviews';
import { SoundBoard, type Sfx } from '../lib/sound';
import { HOUSE_BY, MY_HOME_STOP, SHOP_NAMES, pickHouse } from '../game/drive';
import { OWN_SHOPS, TOWN_SHOPS, canVisit, kindOfStop, oncePerTrip, type TownGood } from '../game/town';
import type { Gift } from './townlife';
import { vanTotal } from '../game/vanServe';
import { IS_APP } from '../lib/env';
import { CHEESE_BY, CRUST_BY, ING, ING_BY, PRESETS, RT, SAUCE_BY, SIZE_BY } from '../data/ingredients';
import { badgesOf, genName } from '../lib/combos';
import { calculateTotals, portionsOf } from '../lib/pricing';
import { clampUnit, makePortion, uid, type Pt } from '../lib/scatter';
import {
  HINT_KEY, STORE_KEY, decodeShare, defaultForm, defaultPizza, encodeShare, loadSaved, lsDel, lsGet, lsSet, timeSlots, validate,
} from '../lib/storage';
import { fmt, r2, rnd3, seeded } from '../lib/svg';
import { onPolice, type PoliceNews } from '../game/police';
import { myHouse } from './house';
import { didDeed } from './today';
import { marketPrice } from '../game/today';
import { packLunch } from './lunch';
import { RIDE_MS, arrivals, basketCount, feeFor, loadOrders, makeOrder, subtotal, type Basket, type DeliveryOrder } from '../game/delivery';
import type { CheckoutForm, OrderPayload, Pizza, PlacedPiece } from '../lib/types';

export const SITE_NAME = 'Pizzeria Pool';
export const MAX_PORTIONS = 3;
export const MAX_TOPPINGS = 10;
export const MAX_QTY = 10;
/** A small steady number from some text (the same address always drives to the same house). */
export function hashText(t: string): number {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return h >>> 0;
}
const CONFETTI_COLORS = ['#E63B2E', '#FFC94A', '#2F8F46', '#D9A066', '#FFFFFF', '#8B5A2B'];

export interface DragState { id: string; x: number; y: number; over: boolean; back: boolean }
export interface PieceDrag { pid: string; x: number; y: number; out: boolean }
export interface Confetto { key: string; left: number; bg: string; delay: number; w: number }
export interface Order {
  id: string; at: Date; step: number; payload: OrderPayload;
  /** delivery orders: the house on Slice Street you drive the pizza to */
  house?: string;
  /** how your drive went (or that our driver took it) */
  drive?: { seconds: number; bumps: number; stars: number; skipped: boolean };
}

export interface ServeResult { ticket: Ticket; stars: number; pay: number; tip: number; walkedOut: boolean }
/** Where the pizza is: on the counter being built, in the oven, on the cutting board, ready, or out for delivery. */
export type KitchenStep = 'build' | 'oven' | 'slice' | 'ready' | 'drive';
export interface DriveResult { seconds: number; bumps: number; stars: number; tipMult: number; skipped: boolean }
export interface ShopState {
  day: number;
  /** queue[0] is the customer you are serving now (once they have come in) */
  queue: Ticket[];
  /** how many of the queue have come into the shop so far (0: nobody at the counter yet) */
  arrived: number;
  /** seconds until the next customer comes through the door */
  nextIn: number;
  /** the order is ready and you called the number: they're on their way to the counter, or there */
  called: null | 'coming' | 'here';
  /** the last order number you called (shown on the "Now serving" sign) */
  nowServing: number | null;
  results: ServeResult[];
  coins: number;
  /** seconds left before the current customer gives up */
  patienceLeft: number;
  /** questions you have asked the current customer */
  asked: Question[];
  /** what you and the current customer have said to each other */
  chat: { from: 'you' | 'them'; text: string }[];
  /** an order handed over whose money is waiting on the counter */
  pending: ServeResult | null;
  /** you gave the current customer a candy */
  sweetened: boolean;
  /** you gave this first-time customer the mini gift bag */
  gifted: boolean;
  /** shown after you hand over an order (or they walk out) */
  reaction: null | { mood: 'happy' | 'ok' | 'upset'; text: string; pay: number; tip: number; kind: OrderKind; collected: boolean; stars: number };
  over: boolean;
  /** customers today */
  total: number;
  /** today's event (rain, festival, power cut) */
  event: EventId;
  /** id of today's special (a menu preset) */
  special: string;
  step: KitchenStep;
  bake: BakeResult | null;
  /** angles of the cuts made on the current pizza */
  cuts: number[];
  slice: SliceResult | null;
  drive: DriveResult | null;
  /** quality of each side prepared for the current order */
  preps: PrepQuality[];
  /** questions asked today (for the "good listener" sticker) */
  questions: number;
  /** a regular's loyalty hearts before and after this visit, for the reaction */
  hearts: null | { id: string; before: number; after: number };
}
const SHOP_BEST_KEY = 'pp-shop-best';
/** the day you reached in the shop game */
export const DAY_KEY = 'pp-shop-day';
const SHOP_EARNED_KEY = 'pp-shop-earned';
const WALLET_KEY = 'pp-shop-wallet';
/** How many times you've been arrested (taken to the Town Prison). */
const ARREST_KEY = 'pp-arrests';
const OWNED_KEY = 'pp-shop-owned';
const STOCK_KEY = 'pp-shop-stock';
const CANDY_KEY = 'pp-shop-candies';
const ORDER_NO_KEY = 'pp-order-no';
const SUPPLY_KEY = 'pp-shop-supplies';
const FIRST_ORDER_KEY = 'pp-ordered-before';
export const PANTRY_KEY = 'pp-pantry';
export const DELIVERY_KEY = 'pp-deliveries';
/** recipe id → how many times you've cooked it at home */
export const COOKED_KEY = 'pp-home-cooked';
const pickReply = (xs: string[]) => xs[Math.floor(Math.random() * xs.length)];
function loadStock(): Record<string, number> {
  let saved: Record<string, number> = {};
  try { saved = JSON.parse(lsGet(STOCK_KEY) || '{}') ?? {}; } catch { /* start fresh */ }
  return Object.fromEntries(ING.map((i) => [i.id, Number.isFinite(saved[i.id]) ? Math.max(0, saved[i.id]) : START_STOCK]));
}
function loadSupplies(): Record<SupplyId, number> {
  let saved: Record<string, number> = {};
  try { saved = JSON.parse(lsGet(SUPPLY_KEY) || '{}') ?? {}; } catch { /* start fresh */ }
  return Object.fromEntries(SUPPLY_IDS.map((id) => [id, Number.isFinite(saved[id]) ? Math.max(0, saved[id]) : START_SUPPLY])) as Record<SupplyId, number>;
}
function loadPantry(): Pantry {
  try {
    const p = JSON.parse(lsGet(PANTRY_KEY) || '{}');
    const out: Pantry = {};
    if (p && typeof p === 'object') for (const [k, v] of Object.entries(p)) if (GROCERY_BY[k] && Number(v) > 0) out[k] = Math.min(99, Math.floor(Number(v)));
    return out;
  } catch { return {}; }
}
function loadOwned(): string[] {
  try {
    const v = JSON.parse(lsGet(OWNED_KEY) || '[]');
    return Array.isArray(v) ? v.filter((id) => MARKET_BY[id]) : [];
  } catch {
    return [];
  }
}
type Field = keyof CheckoutForm;

export interface BuilderState {
  pizza: Pizza;
  past: Pizza[];
  future: Pizza[];
  drag: DragState | null;
  pdrag: PieceDrag | null;
  poofs: { key: string; x: number; y: number }[];
  confetti: Confetto[];
  badge: string;
  toast: string;
  announce: string;
  spread: boolean;
  bump: boolean;
  bumped: boolean;
  shownTotal: number;
  hintSeen: boolean;
  soundOn: boolean;
  menuOpen: boolean;
  sheetOpen: boolean;
  confirmClear: boolean;
  drinksOpen: boolean;
  sidesOpen: boolean;
  /** false while the device has no connection; the game still works, ordering waits */
  online: boolean;
  /** the shop game, while a shift is being played; null = ordering a real pizza */
  shop: ShopState | null;
  shopBest: number;
  /** money earned in the shop across every day played */
  shopEarned: number;
  registerOpen: boolean;
  /** this customer has never ordered before: their first order comes with the mini gift bag */
  firstOrder: boolean;
  /** money you can spend at the market */
  wallet: number;
  /** market items you've bought */
  owned: string[];
  /** the trip to the market: driving there, shopping, driving back, or stopped at another shop in town */
  trip: null | 'there' | 'market' | 'back' | 'visit';
  /** where your car is parked on this trip: '' (the pizzeria), 'market' or 'shop:<kind>' */
  tripAt: string;
  /** a drive to visit a player at home ('house:<id>'): their house is where the drive goes ('' otherwise) */
  tripTo: string;
  /** stopped at a building in town: whether you were on the way to the market or back, to carry on after */
  tripWas: 'there' | 'back';
  /** a business to open on top of everything (one of your own shops, from a drive past it): see GameApp */
  openBiz: string | null;
  /** open the business on this screen (its challenges, from the trophy shelf at home) */
  openBizAt: 'challenges' | null;
  /** shops you've worked a shift at and once-only things you bought on this trip (`work:<kind>`, `good:<id>`) */
  tripDone: string[];
  /** at the market: walking the aisles, at the checkout, or paid */
  marketPhase: 'aisles' | 'cashier' | 'paid';
  /** your trolley: `ing:<id>` packs of toppings, `item:<id>` upgrades */
  cart: Cart;
  /** the shelf item you last took (where you are standing) */
  shopperAt: string;
  /** how many trolley lines the cashier has scanned */
  scanned: number;
  lastReceipt: null | { cart: Cart; total: number };
  /** topping portions left in your shop's kitchen */
  stock: Record<string, number>;
  /** potatoes, mozzarella, soda and brownies in the kitchen */
  supplies: Record<SupplyId, number>;
  /** groceries you took home from the market (fruit, milk, soap…): id → how many */
  pantry: Pantry;
  /** deliveries on their way to your house (phone Delivery app) */
  deliveries: DeliveryOrder[];
  /** candies bought at the market, to give waiting customers */
  candies: number;
  checkout: null | 'review' | 'done';
  /** saved progress: reputation, stats, stickers, recipe book, regulars, decorations */
  profile: Profile;
  /** a side being prepared in its mini-game (shop game only) */
  prep: string | null;
  /** the Chef's book dialog and its open tab */
  book: null | 'levels' | 'stickers' | 'recipes' | 'regulars';
  decorOpen: boolean;
  photoOpen: boolean;
  /** the back room (reviews, photos, your menu…) and the page it's on; null = closed */
  room: RoomTab | null;
  /** this market trip was a quick one from the back room: the shop day carries on after */
  tripFromRoom: boolean;
  /** out in town on foot (no car), for this whole trip */
  tripOnFoot: boolean;
  /** riding in another player's car (their id in town): you see the drive from their car (src/mp/rides.ts) */
  tripRide: string;
  /** stickers just earned, shown one after another */
  stickers: string[];
  levelUp: Level | null;
  form: CheckoutForm;
  touched: Partial<Record<Field, boolean>>;
  submitted: boolean;
  submitting: boolean;
  submitError: string;
  slots: { value: string; label: string }[];
  order: Order | null;
  /** driving a website delivery order yourself */
  orderDrive: boolean;
  /** an ice cream van round being played (its stock, and a key that changes each round) */
  van: null | { stock: Record<string, number>; key: number; from?: string };
}

/** Pages of the back room. */
export type RoomTab = 'hub' | 'reviews' | 'photos' | 'menu' | 'books' | 'challenges';

type Patch = Partial<BuilderState> | null;

interface Pointer {
  kind: 'ing' | 'piece';
  id?: string;
  pid?: string;
  portionId?: string;
  ing?: string;
  sx: number;
  sy: number;
  home?: Pt;
  started: boolean;
}

const totalOf = (p: Pizza) => calculateTotals(p, 'delivery').total;

/**
 * All builder and checkout state lives here, outside React, so timers, pointer
 * listeners and chained actions (presets, Surprise Me) always see the latest state.
 * Components read it through usePizzaBuilder().
 */
export class BuilderStore {
  state: BuilderState;
  private listeners = new Set<() => void>();
  private timers: Record<string, ReturnType<typeof setTimeout>> = {};
  private trackTimer?: ReturnType<typeof setInterval>;
  private raf = 0;
  private lastTotal: number;
  private ptr: Pointer | null = null;
  private suppressClick = false;
  private lastFocus: Element | null = null;
  private drinksFocus: Element | null = null;
  private shopTimer?: ReturnType<typeof setInterval>;
  private sounds = new SoundBoard();

  constructor() {
    const saved = loadSaved();
    const profile = loadProfile();
    const pizza = saved || defaultPizza();
    this.lastTotal = totalOf(pizza);
    this.state = {
      pizza, past: [], future: [], drag: null, pdrag: null, poofs: [], confetti: [], badge: '', toast: '', announce: '',
      spread: false, bump: false, bumped: false, shownTotal: this.lastTotal, hintSeen: lsGet(HINT_KEY) === '1',
      soundOn: profile.sound ?? IS_APP, menuOpen: false, sheetOpen: false, confirmClear: false, drinksOpen: false, sidesOpen: false, online: navigator.onLine, shop: null, shopBest: Number(lsGet(SHOP_BEST_KEY)) || 0, shopEarned: Number(lsGet(SHOP_EARNED_KEY)) || 0, registerOpen: false, firstOrder: !lsGet(FIRST_ORDER_KEY),
      wallet: Number(lsGet(WALLET_KEY) ?? lsGet(SHOP_EARNED_KEY)) || 0, owned: loadOwned(), trip: null, tripAt: '', tripTo: '', tripWas: 'there', tripOnFoot: false, tripRide: '', openBiz: null, openBizAt: null, tripDone: [],
      marketPhase: 'aisles', cart: {}, shopperAt: '', scanned: 0, lastReceipt: null, stock: loadStock(), supplies: loadSupplies(), pantry: loadPantry(), deliveries: loadOrders(lsGet(DELIVERY_KEY)), candies: Number(lsGet(CANDY_KEY)) || 0, checkout: null, form: defaultForm(),
      touched: {}, submitted: false, submitting: false, submitError: '', slots: [], order: null, orderDrive: false,
      profile, prep: null, book: null, decorOpen: false, photoOpen: false, stickers: [], levelUp: null, room: null, tripFromRoom: false,
      van: null,
    };
    // deliveries ordered before the game was closed: they arrive when they're due (or now)
    for (const o of this.state.deliveries) this.later('deliv-' + o.id, this.checkDeliveries, Math.max(0, o.arrives - Date.now()) + 200);
  }

  /* ---------- store plumbing ---------- */
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };
  getSnapshot = () => this.state;

  setState(update: Patch | ((s: BuilderState) => Patch), cb?: () => void) {
    const prev = this.state;
    const patch = typeof update === 'function' ? update(prev) : update;
    if (!patch) return;
    this.state = { ...prev, ...patch };
    this.listeners.forEach((l) => l());
    if (prev.pizza !== this.state.pizza) this.onPizzaChange();
    cb?.();
  }

  private onPizzaChange() {
    if (this.state.checkout !== 'done') lsSet(STORE_KEY, JSON.stringify(this.state.pizza));
    const t = totalOf(this.state.pizza);
    if (t !== this.lastTotal) {
      this.lastTotal = t;
      this.animateTotal(t);
      this.setState((s) => ({ bump: !s.bump, bumped: true }));
    }
  }

  mount() {
    this.loadFromHash();
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
    window.addEventListener('pp-offline-ready', this.onOfflineReady);
    this.offPolice?.();
    this.offPolice = onPolice(this.onPolice);
  }
  /* ---------- the police: red light tickets come out of the wallet ---------- */
  private offPolice?: () => void;
  private onPolice = (n: PoliceNews) => {
    if (n.kind === 'fine') this.payFine(n.amount);
    else if (n.kind === 'arrest') lsSet(ARREST_KEY, String((Number(lsGet(ARREST_KEY)) || 0) + 1));
  };
  /** A ticket: the fine comes out of your wallet (all you have, if that's less). Returns what was paid. */
  payFine = (amount: number): number => {
    const { wallet } = this.state;
    const paid = r2(Math.max(0, Math.min(amount, wallet)));
    const next = r2(wallet - paid);
    lsSet(WALLET_KEY, String(next));
    this.setState({ wallet: next });
    this.toast(paid < amount
      ? `Red light ticket: ${fmt(amount)}. You only had ${fmt(paid)}, so they took that.`
      : `Red light ticket: ${fmt(amount)} fine paid. ${fmt(next)} left in your wallet.`);
    return paid;
  };
  private onOfflineReady = () => this.toast('✓ Ready to play offline. The whole game is saved on this device.');
  private onOnline = () => {
    this.setState({ online: true, submitError: '' });
    this.toast('You’re back online. Ordering works again.');
  };
  private onOffline = () => {
    this.setState({ online: false });
    this.toast('You’re offline. The whole game still works.');
  };
  unmount() {
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
    window.removeEventListener('pp-offline-ready', this.onOfflineReady);
    this.offPolice?.(); this.offPolice = undefined;
    clearInterval(this.shopTimer);
    this.unbindWin();
    Object.values(this.timers).forEach(clearTimeout);
    clearInterval(this.trackTimer);
    cancelAnimationFrame(this.raf);
    document.body.style.overflow = '';
  }

  /* ---------- helpers ---------- */
  private later(key: string, fn: () => void, ms: number) {
    clearTimeout(this.timers[key]);
    this.timers[key] = setTimeout(fn, ms);
  }
  reduced(): boolean {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
  }
  /** Announces a message to screen readers via the polite live region. */
  say(msg: string) {
    this.setState((s) => ({ announce: s.announce === msg ? msg + ' ' : msg }));
  }
  toast(msg: string) {
    this.setState({ toast: msg });
    this.later('toast', () => this.setState({ toast: '' }), 2600);
    this.say(msg);
  }
  scrollToId(id: string, focus = false) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: this.reduced() ? 'auto' : 'smooth', block: 'start' });
    if (focus) el.focus({ preventScroll: true });
  }
  private animateTotal(to: number) {
    cancelAnimationFrame(this.raf);
    const from = this.state.shownTotal;
    if (this.reduced()) { this.setState({ shownTotal: to }); return; }
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 450);
      const e = 1 - Math.pow(1 - k, 3);
      this.setState({ shownTotal: from + (to - from) * e });
      if (k < 1) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  sfx(kind: Sfx) {
    if (this.state.soundOn) this.sounds.play(kind);
  }
  toggleSound = () => {
    const on = !this.state.soundOn;
    this.setState({ soundOn: on });
    this.updateProfile((p) => ({ ...p, sound: on }), false);
    if (on) this.sounds.play('ding');
    this.say(on ? 'Sound on.' : 'Sound off.');
  };

  /* ---------- progress: reputation, stats, stickers, recipe book ---------- */
  /** Changes the saved profile, then checks for new stickers and level-ups. */
  updateProfile(fn: (p: Profile) => Profile, check = true) {
    const before = this.state.profile;
    const next = fn(before);
    saveProfile(next);
    this.setState({ profile: next });
    if (!check) return;
    const got = newAchievements({ ...next, owned: this.state.owned }, Object.keys(next.achievements));
    if (got.length) {
      const at = Date.now();
      const withStickers = { ...next, achievements: { ...next.achievements, ...Object.fromEntries(got.map((a) => [a.id, at])) } };
      saveProfile(withStickers);
      this.setState((s) => ({ profile: withStickers, stickers: [...s.stickers, ...got.map((a) => a.id)] }));
      this.sfx('fanfare');
      this.say(`Sticker earned: ${got.map((a) => a.title).join(', ')}!`);
    }
    const lv = levelOf(next.rep);
    if (lv.n > levelOf(before.rep).n) {
      this.setState({ levelUp: lv });
      this.later('levelup-snd', () => this.sfx('levelup'), 700);
      this.say(`Level up! Your shop is now a ${lv.name}. ${lv.perk}`);
    }
  }
  bumpStats(add: Partial<Stats>, extra: Partial<Profile> = {}) {
    this.updateProfile((p) => {
      const stats = { ...p.stats };
      for (const [k, v] of Object.entries(add) as [keyof Stats, number][]) stats[k] = (stats[k] ?? 0) + v;
      return { ...p, ...extra, stats };
    });
  }
  /** Adds entries to the recipe book (combos you've made, menu pizzas you've served perfectly). */
  private learnRecipes(ids: string[]) {
    const fresh = ids.filter((id) => !this.state.profile.recipes.includes(id));
    if (!fresh.length) return;
    this.updateProfile((p) => ({ ...p, recipes: [...p.recipes, ...fresh] }));
    this.later('recipe-toast', () => this.toast(`New in your recipe book!`), 900);
  }
  dismissSticker = () => this.setState((s) => ({ stickers: s.stickers.slice(1) }));
  dismissLevelUp = () => this.setState({ levelUp: null });
  openBook = (tab: NonNullable<BuilderState['book']> = 'levels') => this.setState({ book: tab });
  closeBook = () => this.setState({ book: null });
  openDecor = () => this.setState({ decorOpen: true });
  closeDecor = () => this.setState({ decorOpen: false });
  setSeason = (season: Profile['season']) => this.updateProfile((p) => ({ ...p, season }), false);
  toggleHidden = (id: string) => this.updateProfile((p) => ({ ...p, hidden: p.hidden.includes(id) ? p.hidden.filter((x) => x !== id) : [...p.hidden, id] }), false);
  moveCounterThing = (id: string, dir: -1 | 1, all: string[]) => this.updateProfile((p) => {
    const order = [...p.counterOrder.filter((x) => all.includes(x)), ...all.filter((x) => !p.counterOrder.includes(x))];
    const i = order.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= order.length) return p;
    [order[i], order[j]] = [order[j], order[i]];
    return { ...p, counterOrder: order };
  }, false);
  openPhoto = () => this.setState({ photoOpen: true });
  closePhoto = () => this.setState({ photoOpen: false });
  photoTaken = () => { this.sfx('shutter'); this.bumpStats({ photos: 1 }); };

  private celebrate(label: string) {
    const confetti: Confetto[] = [];
    if (!this.reduced()) {
      for (let i = 0; i < 40; i++) {
        confetti.push({ key: uid('cf'), left: r2(Math.random() * 100), bg: CONFETTI_COLORS[i % CONFETTI_COLORS.length], delay: Math.round(Math.random() * 350), w: 6 + Math.round(Math.random() * 6) });
      }
    }
    this.setState({ confetti, badge: label });
    this.later('confetti', () => this.setState({ confetti: [] }), 2200);
    if (label) {
      this.later('badge', () => this.setState({ badge: '' }), 2600);
      this.say(label.replace(/^\S+\s/, '') + ' badge unlocked.');
    }
  }
  private markHintSeen() {
    if (!this.state.hintSeen) { lsSet(HINT_KEY, '1'); this.setState({ hintSeen: true }); }
  }

  /* ---------- history ---------- */
  commit(next: Pizza, noHistory = false) {
    this.setState((s) => (noHistory ? { pizza: next } : { pizza: next, past: s.past.concat([s.pizza]).slice(-60), future: [], confirmClear: false }));
  }
  undo = () => {
    const s = this.state;
    if (!s.past.length || this.locked()) return;
    const prev = s.past[s.past.length - 1];
    this.setState({ pizza: prev, past: s.past.slice(0, -1), future: [s.pizza, ...s.future] });
    this.say(`Undone. Total ${fmt(totalOf(prev))}.`);
    this.sfx('whoosh');
  };
  redo = () => {
    const s = this.state;
    if (!s.future.length || this.locked()) return;
    const next = s.future[0];
    this.setState({ pizza: next, past: s.past.concat([s.pizza]), future: s.future.slice(1) });
    this.say(`Redone. Total ${fmt(totalOf(next))}.`);
    this.sfx('plop');
  };

  /* ---------- pizza actions ---------- */
  addPortion(id: string, point: Pt | null, quiet = false): boolean {
    if (this.locked()) return false;
    const pz = this.state.pizza;
    const ing = ING_BY[id];
    const portions = portionsOf(pz.pieces);
    const mine = portions.find((p) => p.id === id);
    if (mine && mine.count >= MAX_PORTIONS) { this.toast(`Whoa, that’s a lot of ${ing.name.toLowerCase()}! Max ${MAX_PORTIONS} portions.`); return false; }
    // in the shop game, toppings come out of your kitchen stock
    if (this.state.shop && (this.state.stock[id] ?? 0) - (mine?.count ?? 0) <= 0) {
      this.toast(`Out of ${ing.name.toLowerCase()}! Close up and buy more at the market.`);
      return false;
    }
    if (!mine && portions.length >= MAX_TOPPINGS) { this.toast(`Easy, chef! Max ${MAX_TOPPINGS} different toppings per pizza.`); return false; }
    const next = { ...pz, pieces: pz.pieces.concat(makePortion(id, point, pz.pieces, Math.random)) };
    this.commit(next);
    if (!quiet) this.say(`Added ${ing.name.toLowerCase()}. Total ${fmt(totalOf(next))}.`);
    this.sfx('plop');
    try { navigator.vibrate?.(10); } catch { /* not supported */ }
    const before = badgesOf(pz.pieces).map((b) => b.id);
    const fresh = badgesOf(next.pieces).find((b) => !before.includes(b.id));
    if (fresh) { this.celebrate(fresh.label); this.learnRecipes(['combo:' + fresh.id]); }
    this.markHintSeen();
    return true;
  }
  tapIngredient(id: string) {
    if (this.suppressClick) return;
    this.addPortion(id, null);
  }
  removePortions(portionIds: string[], label: string) {
    if (this.locked()) return;
    const pz = this.state.pizza;
    const next = { ...pz, pieces: pz.pieces.filter((p) => !portionIds.includes(p.portionId)) };
    this.commit(next);
    this.sfx('whoosh');
    this.say(`Removed ${label}. Total ${fmt(totalOf(next))}.`);
  }
  setBase<K extends 'size' | 'crust' | 'sauce' | 'cheese'>(key: K, val: Pizza[K]) {
    const pz = this.state.pizza;
    if (pz[key] === val || this.locked()) return;
    const next = { ...pz, [key]: val };
    this.commit(next);
    if (key === 'sauce') this.setState((s) => ({ spread: !s.spread }));
    const label =
      key === 'size' ? SIZE_BY[val].label
        : key === 'crust' ? CRUST_BY[val].label + ' crust'
          : key === 'sauce' ? SAUCE_BY[val].label + (val === 'none' ? '' : ' sauce')
            : CHEESE_BY[val].label + ' cheese';
    this.say(`${label}. Total ${fmt(totalOf(next))}.`);
  }
  clearPizza = () => {
    if (this.locked()) return;
    const next = { ...this.state.pizza, pieces: [] };
    this.commit(next);
    this.setState({ confirmClear: false });
    this.sfx('whoosh');
    this.say(`Pizza cleared. Total ${fmt(totalOf(next))}.`);
  };
  setName(name: string) {
    this.commit({ ...this.state.pizza, name, nameEdited: true }, true);
  }
  nameBlur() {
    const pz = this.state.pizza;
    if (pz.nameEdited && !pz.name.trim()) this.commit({ ...pz, name: '', nameEdited: false }, true);
  }
  regenName = () => {
    const pz = this.state.pizza;
    this.commit({ ...pz, name: '', nameEdited: false }, true);
    this.say(`Name: ${genName(pz.pieces)}.`);
  };
  /* ---------- shop game ---------- */
  /** Opens the shop: a line of customers, each ordering a pizza (counter, pickup or delivery). */
  startShift = (day = 1) => {
    lsSet(DAY_KEY, String(day));
    didDeed({ kind: 'shift', biz: 'pizzeria' });
    const rnd = Math.random;
    const pk = perks(this.state.owned);
    const ev = eventFor(day);
    const evp = eventPerks(ev.id);
    const lv = levelPerks(levelOf(this.state.profile.rep).n);
    const special = dailySpecial(day);
    const total = customersToday(lv.customers + evp.extraCustomers, rnd);
    const opts = { special, deliveryShare: evp.deliveryShare, house: pickHouse, menu: this.state.profile.menu };
    const queue: Ticket[] = Array.from({ length: total }, (_, i) => generateTicket(day, rnd, uid('tk' + i), opts));
    // regulars drop by once the shop is a neighbourhood spot
    if (lv.regulars) {
      const who = REGULARS.slice().sort(() => rnd() - 0.5).slice(0, rnd() < 0.5 ? 1 : 2);
      who.forEach((r, i) => {
        const at = 1 + Math.floor(rnd() * (queue.length - 1));
        const base = queue[at];
        queue[at] = regularTicket(r, uid('rg' + i), this.state.profile.visits[r.id] ?? 0, base.patience + 15, pickHouse(rnd));
      });
    }
    // upgrades from the market: a brick oven and a bench keep customers happy for longer
    const line = queue.map((t) => ({ ...t, patience: Math.round(t.patience * pk.patienceMult + (t.kind === 'counter' ? pk.counterBonus : 0)) }));
    this.setState({
      shop: {
        day, queue: line, arrived: 0, nextIn: arrivalGap(0, rnd), called: null, nowServing: null, results: [], coins: 0, patienceLeft: line[0].patience, asked: [], chat: [], pending: null, sweetened: false, gifted: false, reaction: null, over: false,
        total, event: ev.id, special: special.id, step: 'build', bake: null, cuts: [], slice: null, drive: null, preps: [], questions: 0, hearts: null,
      },
      pizza: { ...defaultPizza() }, past: [], future: [], confirmClear: false, sheetOpen: false,
    });
    clearInterval(this.shopTimer);
    this.shopTimer = setInterval(this.shopTick, 250);
    this.scrollToId('build');
    this.sfx('bell');
    const evText = ev.id === 'none' ? '' : ` ${ev.title}! ${ev.blurb}`;
    if (ev.id !== 'none') this.toast(`${ev.title}! ${ev.blurb}`);
    this.say(`Shop open! Day ${day}.${evText} Today’s special is ${special.name}. About ${line.length} customers today: the first one is on the way.`);
  };
  exitShop = () => {
    clearInterval(this.shopTimer);
    this.setState({ shop: null, pizza: defaultPizza(), past: [], future: [] });
    this.say('Shop closed.');
  };
  private shopTick = () => {
    let sh = this.state.shop;
    // the clock pauses while you drive, a dialog is open or the tab is hidden
    if (!sh || sh.over || sh.step === 'drive' || this.state.checkout || this.state.registerOpen || this.state.book || this.state.room || this.state.trip || document.hidden) return;
    // customers keep coming in, one or two at a time
    if (sh.arrived < sh.queue.length) {
      const nextIn = sh.nextIn - 0.25;
      sh = nextIn > 0 ? { ...sh, nextIn } : this.arrive(sh);
    }
    // the patience clock runs only while someone is waiting for their order and no reaction shows
    if (sh.reaction || !sh.arrived || sh.called) { if (sh !== this.state.shop) this.setState({ shop: sh }); return; }
    const left = Math.max(0, sh.patienceLeft - 0.25);
    if (left > 0) { this.setState({ shop: { ...sh, patienceLeft: left } }); return; }
    const t = sh.queue[0];
    this.finishCustomer({ ticket: t, stars: 0, pay: 0, tip: 0, walkedOut: true }, 'upset', `${t.name} got tired of waiting and left.`);
  };
  /** The next one or two customers come in (or phone in). */
  private arrive(sh: ShopState): ShopState {
    const n = arrivalGroup(sh.queue.length - sh.arrived);
    // each one gets the next order number
    let no = Number(lsGet(ORDER_NO_KEY)) || 20;
    const queue = sh.queue.map((t, i) => {
      if (i < sh.arrived || i >= sh.arrived + n || t.no) return t;
      no = nextOrderNo(no);
      return { ...t, no };
    });
    lsSet(ORDER_NO_KEY, String(no));
    sh = { ...sh, queue };
    const fresh = sh.queue.slice(sh.arrived, sh.arrived + n);
    const arrived = sh.arrived + n;
    const first = sh.arrived === 0;
    const walkIns = fresh.filter((t) => t.kind === 'counter');
    const calls = fresh.filter((t) => t.kind !== 'counter');
    if (walkIns.length) this.sfx('bell');
    else if (calls.length) this.sfx('pop');
    const said = [
      walkIns.length ? `${walkIns.map((t) => t.name + ` (number ${t.no})` + (t.party?.length ? ` and ${t.party.length === 1 ? 'a friend' : `their family of ${t.party.length + 1}`}` : '')).join(' and ')} came in.` : '',
      calls.length ? `The phone is ringing: ${calls.map((t) => t.name).join(' and ')}.` : '',
    ].join(' ').trim();
    if (said) this.say(said);
    return { ...sh, arrived, nextIn: arrivalGap(arrived), patienceLeft: first ? sh.queue[0].patience : sh.patienceLeft };
  }
  /** The order is ready: call out its number. The customer comes up to the counter to get it. */
  callNumber = (no?: number) => {
    const sh = this.state.shop;
    if (!sh || sh.over || sh.reaction || !sh.arrived || sh.step !== 'ready' || sh.called) return;
    const t = sh.queue[0];
    if (t.kind === 'delivery' && !sh.drive) { this.toast('This one goes to their house: drive it there!'); return; }
    if (t.kind === 'delivery') {
      // at their front door: ring the bell and wait for them to open
      this.setState({ shop: { ...sh, called: 'coming', chat: [...sh.chat, { from: 'you' as const, text: `Ding-dong! Pizza delivery for number ${t.no}!` }].slice(-8) } });
      this.sfx('bell');
      this.say(`You ring the doorbell at ${HOUSE_BY[t.houseId ?? '']?.label ?? 'the house'}.`);
      this.later('called-here', () => {
        const now = this.state.shop;
        if (!now || now.queue[0]?.id !== t.id || now.called !== 'coming') return;
        const reply = pickReply(['Pizza’s here! Yay! Thank you for bringing it!', `Hi! Number ${t.no}, that’s us! Thank you!`, 'Ooh, it smells so good! Come in from the cold, ha ha!']);
        this.setState({ shop: { ...now, called: 'here', chat: [...now.chat, { from: 'them' as const, text: reply }].slice(-8) } });
        this.sfx('pop');
        this.say(`${t.name} opens the door: ${reply} Give them their order.`);
      }, this.reduced() ? 400 : 2200);
      return;
    }
    const mine = no === undefined || no === t.no;
    const shout = `Number ${no ?? t.no}! Order number ${no ?? t.no} is ready!`;
    if (!mine) {
      // a pickup customer isn't in the shop yet: nobody answers. Someone at the counter tells you their number.
      const said = t.kind === 'pickup' ? [] : [{ from: 'them' as const, text: `That’s not me. I’m number ${t.no}!` }];
      this.setState({ shop: { ...sh, chat: [...sh.chat, { from: 'you' as const, text: shout }, ...said].slice(-8) } });
      this.sfx('pop');
      this.say(`Nobody answers. ${t.name} is number ${t.no}.`);
      return;
    }
    this.setState({ shop: { ...sh, called: 'coming', nowServing: t.no ?? null, chat: [...sh.chat, { from: 'you' as const, text: shout }].slice(-8) } });
    this.sfx('ding');
    this.say(`You call number ${t.no}. ${t.name} is coming to the counter.`);
    this.later('called-here', () => {
      const now = this.state.shop;
      if (!now || now.queue[0]?.id !== t.id || now.called !== 'coming') return;
      const reply = t.kind === 'pickup' ? `Hi! I’m here to pick up number ${t.no}.` : pickReply([`That’s me! Number ${t.no}!`, `Yay, ${t.no} is me!`, `Here! That’s mine!`]);
      this.setState({ shop: { ...now, called: 'here', chat: [...now.chat, { from: 'them' as const, text: reply }].slice(-8) } });
      this.say(`${t.name}: ${reply} Give them their order.`);
    }, this.reduced() ? 400 : t.kind === 'pickup' ? 2400 : 1900);
  };
  /** Say something to the customer at the front (typed by the player). Questions cost a little patience. */
  talk = (message: string) => {
    const sh = this.state.shop;
    const text = message.trim().slice(0, 200);
    if (!sh || sh.over || sh.reaction || !sh.arrived || !text) return;
    const t = sh.queue[0];
    const callNo = calledNumber(text);
    if (callNo !== null && sh.step === 'ready' && !sh.called && (t.kind !== 'delivery' || sh.drive)) { this.callNumber(callNo); return; }
    const r = replyTo(t, text, sh.asked, {
      menu: this.state.profile.menu, special: sh.special, locked: sh.step !== 'build', event: sh.event,
      earlier: sh.chat.filter((m) => m.from === 'you').map((m) => m.text),
    });
    // what was said can change the order: a different pizza, something that ran out, a little patience
    const fx = applyEffects(t, r.effects);
    const queue = fx.ticket === t ? sh.queue : [fx.ticket, ...sh.queue.slice(1)];
    const asked = [...new Set([...sh.asked, ...r.learned])];
    const patienceLeft = Math.max(1, Math.min(Math.max(t.patience, sh.patienceLeft), sh.patienceLeft - r.cost + fx.patience));
    const chat = [...sh.chat, { from: 'you' as const, text }, { from: 'them' as const, text: r.text }].slice(-8);
    this.setState({ shop: { ...sh, queue, asked, chat, patienceLeft, questions: sh.questions + (r.cost > 0 ? 1 : 0) } });
    const note = effectNote(r.effects);
    if (note) this.toast(note);
    this.say(`${t.name}: ${r.text}${note ? ` ${note}` : ''}`);
  };
  /* ---------- oven, knife and delivery ---------- */
  /** Is the pizza past the build step? Then it can't be changed any more. */
  private locked(): boolean {
    const sh = this.state.shop;
    if (!sh || sh.step === 'build') return false;
    this.toast(sh.step === 'oven' ? 'It’s in the oven!' : 'It’s already baked! You can still add drinks and sides.');
    return true;
  }
  /** Slide the pizza into the oven. */
  startBake = () => {
    const sh = this.state.shop;
    if (!sh || sh.over || sh.reaction || !sh.arrived || sh.step !== 'build') return;
    this.setState({ shop: { ...sh, step: 'oven' } });
    this.sfx('sizzle');
    this.say('Into the oven! Take it out when the crust is golden.');
  };
  /** Take the pizza out at this heat (0–100). */
  finishBake = (heat: number) => {
    const sh = this.state.shop;
    if (!sh || sh.step !== 'oven') return;
    const res = bakeResult(heat, this.state.owned.includes('pizza-peel') ? 4 : 0);
    this.setState({ shop: { ...sh, step: 'slice', bake: res, cuts: [] } });
    this.sfx(res.perfect ? 'ding' : res.penalty === 2 ? 'alarm' : 'tap');
    this.bumpStats(res.perfect ? { goldenBakes: 1 } : res.heat >= 99 ? { burnt: 1 } : {});
    this.say(`${res.verdict} Now slice it: ${sh.queue[0].slices} slices.`);
  };
  /** Cut the baked pizza; `angles` are the cuts through the middle, in degrees. */
  finishSlice = (angles: number[]) => {
    const sh = this.state.shop;
    if (!sh || sh.step !== 'slice') return;
    const res = sliceResult(angles, sh.queue[0].slices as SliceCount, this.state.owned.includes('pizza-wheel') ? 0.15 : 0);
    this.setState({ shop: { ...sh, step: 'ready', cuts: angles, slice: res } });
    this.sfx(res.perfect ? 'ding' : 'tap');
    if (res.perfect) this.bumpStats({ perfectSlices: 1 });
    const t = sh.queue[0];
    this.say(`${res.verdict} ${t.kind === 'delivery' ? 'Ready to drive it over.' : 'Ready to hand over.'}`);
  };
  /** The delivery drive is done (or skipped). */
  finishDrive = (r: DriveResult) => {
    const sh = this.state.shop;
    if (!sh || sh.step !== 'drive') return;
    this.setState({ shop: { ...sh, step: 'ready', drive: r } });
    const ev = sh.event;
    this.bumpStats({ deliveries: 1, fastDeliveries: r.stars === 3 && !r.skipped ? 1 : 0, rainDeliveries: ev === 'rain' ? 1 : 0 });
    const t = sh.queue[0];
    this.say(`You’re at ${t.name}’s front door at ${HOUSE_BY[t.houseId ?? '']?.label ?? 'their house'} with order ${t.no}. Ring the doorbell!`);
  };
  /** Hand over what you built to the customer at the front (bakes, slices and drives it first if needed). */
  serve = () => {
    const sh = this.state.shop;
    if (!sh || sh.over || sh.reaction) return;
    if (!sh.arrived) { this.toast('Nobody’s at the counter yet. Someone will come in soon!'); return; }
    if (sh.step === 'build') { this.startBake(); return; }
    if (sh.step !== 'ready') return;
    const t = sh.queue[0];
    if (t.kind === 'delivery' && !sh.drive) {
      this.setState({ shop: { ...sh, step: 'drive' } });
      this.sfx('start');
      this.say(`Driving to ${t.name}’s house.`);
      return;
    }
    // call their number (or, at a delivery, ring the doorbell); they come to get it
    if (!sh.called) { this.callNumber(); return; }
    if (sh.called === 'coming') { this.toast(t.kind === 'delivery' ? `${t.name} is coming to the door!` : `${t.name} is on the way to the counter!`); return; }
    const g = gradeOrder(this.state.pizza, t, sh.asked);
    const stars = finalStars(g.stars, sh.bake, sh.slice);
    // the toppings on the pizza you hand over are used up
    const stock = { ...this.state.stock };
    for (const p of portionsOf(this.state.pizza.pieces)) stock[p.id] = Math.max(0, (stock[p.id] ?? 0) - p.count);
    lsSet(STOCK_KEY, JSON.stringify(stock));
    // the sides and sodas on the order are used up too
    const used = supplyUse(this.state.pizza.sides, this.state.pizza.drinks);
    const supplies = { ...this.state.supplies };
    for (const id of SUPPLY_IDS) supplies[id] = Math.max(0, supplies[id] - used[id]);
    lsSet(SUPPLY_KEY, JSON.stringify(supplies));
    this.setState({ stock, supplies });
    const prof = this.state.profile;
    const heartsBefore = t.regular ? prof.hearts[t.regular] ?? 0 : 0;
    const tipMult = eventPerks(sh.event).tipMult * levelPerks(levelOf(prof.rep).n).tipMult * (t.regular ? loyaltyTipMult(heartsBefore) : 1) * (sh.drive ? sh.drive.tipMult : 1);
    const coins = coinsFor(t, stars, sh.patienceLeft / t.patience, perks(this.state.owned));
    const pay = r2(coins.pay + (t.daily && stars >= 2 ? SPECIAL_BONUS : 0));
    // a candy earlier, or a welcome gift bag for a first-timer, makes happy customers tip more; so do perfect sides
    const prepTip = stars >= 2 ? sh.preps.filter((q) => q === 'perfect').length * PREP_TIP : 0;
    const tip = r2(coins.tip * tipMult + (sh.sweetened && stars >= 2 ? CANDY_TIP : 0) + (t.firstVisit && sh.gifted && stars >= 1 ? GIFT_TIP : 0) + prepTip);
    const done = { counter: 'Here you go!', pickup: 'Bagged up for pickup.', delivery: 'Here’s your pizza, enjoy!' }[t.kind];
    const giftLine = t.firstVisit ? (sh.gifted ? ' “A gift bag for me? I’ll definitely come back!”' : ' (You forgot their welcome gift bag.)') : '';
    const kitchenMistake = sh.bake && sh.bake.penalty ? `${sh.bake.verdict}` : sh.slice && sh.slice.penalty ? sh.slice.verdict : '';
    const mistake = g.stars < 3 ? g.mistake : kitchenMistake;
    const said0 = stars === 3 ? (sh.bake?.perfect ? '“Perfect, grazie! That crust is golden!”' : '“Perfect, grazie!”') : stars === 2 ? `“Almost! ${mistake}”` : stars === 1 ? `“Hmm. ${mistake}”` : `“That’s not what I ordered! ${mistake}”`;
    const said = said0 + giftLine + (sh.drive && !sh.drive.skipped ? (sh.drive.stars === 3 ? ' “Wow, that was fast!”' : sh.drive.stars <= 1 ? ' “Finally! What took so long?”' : '') : '');
    const mood = stars >= 2 ? 'happy' : stars === 1 ? 'ok' : 'upset';
    const res = { ticket: t, stars, pay, tip, walkedOut: false };
    this.recordReview(t, stars, said, sh.day);
    const heartsAfter = t.regular ? nextHearts(heartsBefore, stars, false) : 0;
    const hearts = t.regular ? { id: t.regular, before: heartsBefore, after: heartsAfter } : null;
    this.sfx(stars === 3 ? 'cheer' : stars >= 2 ? 'ding' : 'aww');
    if (stars === 3) this.celebrate('');
    // progress: reputation, stats, regulars and the recipe book
    const streak = stars === 3 ? prof.stats.streak + 1 : 0;
    const shakes = Object.entries(t.drinks).filter(([id]) => id.startsWith('shake-')).reduce((a, [, n]) => a + n, 0);
    const desserts = Object.entries(t.sides).filter(([id]) => SIDE_BY[id]?.group === 'Desserts').reduce((a, [, n]) => a + n, 0);
    this.updateProfile((p) => ({
      ...p,
      rep: p.rep + stars,
      hearts: t.regular ? { ...p.hearts, [t.regular]: heartsAfter } : p.hearts,
      visits: t.regular ? { ...p.visits, [t.regular]: (p.visits[t.regular] ?? 0) + 1 } : p.visits,
      stats: {
        ...p.stats, served: p.stats.served + 1, perfect: p.stats.perfect + (stars === 3 ? 1 : 0), streak, bestStreak: Math.max(p.stats.bestStreak, streak),
        regularsServed: p.stats.regularsServed + (t.regular ? 1 : 0), specials: p.stats.specials + (t.daily && stars >= 2 ? 1 : 0),
        shakes: p.stats.shakes + (stars >= 1 ? shakes : 0), desserts: p.stats.desserts + (stars >= 1 ? desserts : 0),
      },
    }));
    if (stars === 3 && t.special) {
      const preset = PRESETS.find((x) => x.name === t.special);
      if (preset) this.learnRecipes(['pizza:' + preset.id]);
    }
    if (pay + tip === 0) {
      this.finishCustomer(res, mood, `${done} ${said} ${t.name} won’t pay for this one.`, hearts);
      return;
    }
    // the customer puts their money on the counter; you collect it
    const how = t.pays === 'cash' ? 'hands you cash' : 'taps their card';
    const where = t.kind === 'delivery' ? ' You bring the money back to the shop.' : t.kind === 'pickup' ? ` ${t.name} picks it up and pays.` : '';
    this.setState({ shop: { ...sh, step: 'ready', pending: res, hearts, reaction: { mood, text: `${done} ${said}${where}`, pay, tip, kind: t.kind, collected: false, stars } } });
    this.say(`${done} ${said} ${t.name} ${how}: ${fmt(pay + tip)}. Tap Collect to put it in the till.`);
  };
  /** Take the customer's money and put it in the till. */
  collect = () => {
    const sh = this.state.shop;
    if (!sh || !sh.pending || !sh.reaction) return;
    const res = sh.pending;
    const total = r2(res.pay + res.tip);
    const shopEarned = r2(this.state.shopEarned + total);
    const wallet = r2(this.state.wallet + total);
    lsSet(SHOP_EARNED_KEY, String(shopEarned));
    lsSet(WALLET_KEY, String(wallet));
    this.bumpStats({ earned: total });
    this.setState({
      shopEarned,
      wallet,
      shop: { ...sh, coins: r2(sh.coins + total), results: [...sh.results, res], pending: null, reaction: { ...sh.reaction, collected: true } },
    });
    this.sfx('chaching');
    this.say(`Ka-ching! ${fmt(total)} in the till. Today: ${fmt(r2(sh.coins + total))}.`);
    this.later('next-customer', () => this.nextCustomer(), this.reduced() ? 900 : 1400);
  };
  openRegister = () => this.setState({ registerOpen: true });
  closeRegister = () => this.setState({ registerOpen: false });

  /* ---------- the market trip ---------- */
  private tripDay = 2;
  /** Close the restaurant for the day and drive to the market. */
  goToMarket = () => {
    const sh = this.state.shop;
    if (sh?.pending) this.collect(); // don't leave money on the counter
    clearInterval(this.shopTimer);
    clearTimeout(this.timers['next-customer']);
    this.tripDay = (this.state.shop?.day ?? 0) + 1;
    lsSet(SHOP_BEST_KEY, String(Math.max(this.state.shopBest, sh?.coins ?? 0)));
    document.body.style.overflow = 'hidden';
    this.setState({ trip: 'there', tripAt: '', tripDone: [], tripOnFoot: false, registerOpen: false, shop: null, shopBest: Math.max(this.state.shopBest, sh?.coins ?? 0), cart: {}, marketPhase: 'aisles', shopperAt: '', scanned: 0, lastReceipt: null });
    this.say(`Restaurant closed. Drive to the market with ${fmt(this.state.wallet)}: follow the yellow arrow.`);
  };
  /** You drove to the market (or skipped the drive). */
  arriveAtMarket = () => {
    if (this.state.trip !== 'there' && this.state.trip !== 'back' && this.state.trip !== 'visit') return;
    this.setState({ trip: 'market', tripAt: 'market', marketPhase: 'aisles', shopperAt: '', scanned: 0 });
    this.say(`You’re at the market. You have ${fmt(this.state.wallet)} to spend.`);
  };
  /** You drove back from the market: the back room, or the restaurant opens for the next day. */
  arriveBack = () => {
    if (this.state.trip !== 'back') return;
    if (this.state.tripFromRoom) {
      this.setState((s) => ({ trip: null, tripTo: '', tripFromRoom: false, room: s.room ?? 'hub' }));
      this.say('Back in the room.');
      return;
    }
    document.body.style.overflow = '';
    this.setState({ trip: null, tripTo: '' });
    this.startShift(this.tripDay);
  };
  /** Price of one trolley line (a topping pack or a market item). */
  priceOf = (key: string) => {
    const [kind, id] = key.split(':');
    // weekend market on High Street: everything's cheaper
    return marketPrice(kind === 'ing' ? packPrice(ING_BY[id]?.price ?? 0) : kind === 'groc' ? GROCERY_BY[id]?.price ?? 0 : MARKET_BY[id]?.price ?? 0);
  };
  /** Give the waiting customer a candy: more patience, and a bigger tip if the pizza's good. */
  giveCandy = () => {
    const sh = this.state.shop;
    if (!sh || sh.over || sh.reaction || !sh.arrived) return;
    if (this.state.candies <= 0) { this.toast('No candies left. Buy some in the sweets aisle at the market.'); return; }
    if (sh.sweetened) { this.toast(`${sh.queue[0].name} already has a candy!`); return; }
    const candies = this.state.candies - 1;
    lsSet(CANDY_KEY, String(candies));
    const t = sh.queue[0];
    const reply = pickReply(['Ooh, for me? Thank you!', 'Yum! You’re the best.', 'Aww, that’s so sweet!']);
    this.setState({
      candies,
      shop: { ...sh, sweetened: true, patienceLeft: Math.min(t.patience + CANDY_PATIENCE, sh.patienceLeft + CANDY_PATIENCE), chat: [...sh.chat, { from: 'you' as const, text: 'Here’s a candy while you wait!' }, { from: 'them' as const, text: reply }].slice(-8) },
    });
    this.sfx('plop');
    this.say(`${t.name}: ${reply} (+${CANDY_PATIENCE} seconds of patience.)`);
  };
  /** Give a first-time customer the Pizzeria Pool mini gift bag (a mini brownie or Swiss roll inside). */
  giveGift = () => {
    const sh = this.state.shop;
    if (!sh || sh.over || sh.reaction || !sh.arrived || sh.gifted) return;
    const t = sh.queue[0];
    if (!t.firstVisit) { this.toast(`${t.name} has been here before. Gift bags are for first-time customers.`); return; }
    if (this.state.supplies.brownies <= 0) { this.toast('Out of brownies! Close up and buy a brownie box at the market.'); return; }
    const supplies = { ...this.state.supplies, brownies: this.state.supplies.brownies - 1 };
    lsSet(SUPPLY_KEY, JSON.stringify(supplies));
    const reply = pickReply(['A gift? For me? That’s so kind!', 'Oh wow, a brownie! Thank you!', 'What a lovely welcome. Thank you!']);
    this.setState({ supplies, shop: { ...sh, gifted: true, patienceLeft: Math.min(t.patience + 10, sh.patienceLeft + 10), chat: [...sh.chat, { from: 'you' as const, text: 'Welcome! Here’s a little gift bag for your first visit.' }, { from: 'them' as const, text: reply }].slice(-8) } });
    this.sfx('ding');
    this.say(`${t.name}: ${reply}`);
  };
  /** Take something off the shelf and put it in your trolley. */
  addToCart = (key: string) => {
    const [kind, id] = key.split(':');
    const { cart, owned } = this.state;
    if (kind === 'groc' ? !GROCERY_BY[id] : kind === 'item' ? !MARKET_BY[id] : !ING_BY[id]) return;
    const sweet = kind === 'item' && !!(MARKET_BY[id]?.candies || MARKET_BY[id]?.supply); // sweets and supplies can be bought again and again
    const need = kind === 'item' ? MARKET_BY[id]?.level ?? 0 : 0;
    if (need > levelOf(this.state.profile.rep).n) { this.toast(`Reach shop level ${need} to unlock the ${MARKET_BY[id].name.toLowerCase()}. Earn stars by serving great pizzas!`); return; }
    if (kind === 'item' && !sweet && (owned.includes(id) || cart[key])) {
      this.toast(owned.includes(id) ? `You already own the ${MARKET_BY[id].name.toLowerCase()}.` : 'That’s already in your trolley.');
      return;
    }
    if ((cart[key] ?? 0) >= 10) { this.toast('Your trolley can’t fit any more of those!'); return; }
    this.setState({ cart: { ...cart, [key]: (cart[key] ?? 0) + 1 }, shopperAt: key });
    this.sfx('plop');
    const name = kind === 'ing' ? `${ING_BY[id].name} (pack of ${PACK_SIZE})` : kind === 'groc' ? GROCERY_BY[id].name : MARKET_BY[id].name;
    this.say(`${name} in your trolley. Trolley total ${fmt(cartTotal({ ...cart, [key]: (cart[key] ?? 0) + 1 }, this.priceOf))}.`);
  };
  removeFromCart = (key: string) => {
    const cart = { ...this.state.cart };
    if (!cart[key]) return;
    if (cart[key] > 1) cart[key]--;
    else delete cart[key];
    this.setState({ cart });
  };
  /** Push the trolley to the checkout; the cashier scans everything. */
  goToCashier = () => {
    const lines = Object.keys(this.state.cart);
    if (!lines.length) { this.toast('Your trolley is empty. Tap something on the shelves first.'); return; }
    this.setState({ marketPhase: 'cashier', scanned: 0 });
    const step = this.reduced() ? 80 : 450;
    lines.forEach((_, i) => this.later('scan' + i, () => { this.setState({ scanned: i + 1 }); this.sfx('plop'); }, 500 + i * step));
    this.say(`At the checkout. The cashier is scanning ${lines.length} things. Total ${fmt(cartTotal(this.state.cart, this.priceOf))}.`);
  };
  backToAisles = () => this.setState({ marketPhase: 'aisles' });
  /** Pay the cashier: money leaves your wallet, toppings go in your stock and upgrades become yours. */
  pay = () => {
    const { cart, wallet, owned, stock } = this.state;
    const total = cartTotal(cart, this.priceOf);
    if (total > wallet) { this.toast(`That’s ${fmt(total)} but you only have ${fmt(wallet)}. Take something out of the trolley.`); return; }
    const nextStock = { ...stock };
    const nextOwned = [...owned];
    const nextSupplies = { ...this.state.supplies };
    let candies = this.state.candies;
    for (const [key, n] of Object.entries(cart)) {
      const [kind, id] = key.split(':');
      if (kind === 'ing') nextStock[id] = (nextStock[id] ?? 0) + n * PACK_SIZE;
      else if (kind === 'groc') continue; // groceries go home: the pantry, below
      else if (MARKET_BY[id]?.supply) nextSupplies[MARKET_BY[id].supply!.id] += MARKET_BY[id].supply!.qty * n;
      else if (MARKET_BY[id]?.candies) candies += MARKET_BY[id].candies! * n;
      else if (!nextOwned.includes(id)) nextOwned.push(id);
    }
    const nextWallet = r2(wallet - total);
    lsSet(WALLET_KEY, String(nextWallet));
    lsSet(OWNED_KEY, JSON.stringify(nextOwned));
    lsSet(STOCK_KEY, JSON.stringify(nextStock));
    lsSet(SUPPLY_KEY, JSON.stringify(nextSupplies));
    lsSet(CANDY_KEY, String(candies));
    const pantry = Object.keys(cart).some(isGrocery) ? addToPantry(this.state.pantry, cart) : this.state.pantry;
    if (pantry !== this.state.pantry) lsSet(PANTRY_KEY, JSON.stringify(pantry));
    this.setState({ wallet: nextWallet, owned: nextOwned, stock: nextStock, supplies: nextSupplies, pantry, candies, cart: {}, marketPhase: 'paid', lastReceipt: { cart, total } });
    this.sfx('ding');
    this.say(`Paid ${fmt(total)}. ${fmt(nextWallet)} left in your wallet.`);
    didDeed({ kind: 'market' });
  };
  /** Drive back and open the restaurant for the next day. */
  driveBack = () => {
    this.setState({ trip: 'back' });
    this.say('Drive back to Pizzeria Pool: follow the yellow arrow. You can stop at any shop on the way.');
  };
  /** From a shop in town: drive on to the market. */
  driveToMarket = () => {
    if (this.state.trip !== 'visit') return;
    this.setState({ trip: 'there' });
    this.say('Drive to the market: follow the yellow arrow.');
  };
  /** You pulled up at a shop on a drive: the market, Bakery Bay, one of your own shops, or a building in town. */
  pullUpAt = (id: string) => {
    const was = this.state.trip;
    if (!was || was === 'market' || was === 'visit') return;
    if (id === 'market') { this.arriveAtMarket(); return; }
    if (id === 'pizzeria') { this.enterPizzeria(); return; }
    if (id === MY_HOME_STOP) { this.comeHome(); return; }
    if (id.startsWith('house:')) {
      // a friend's house: MarketTrip shows it (components/house/HouseWalk)
      if (!HOUSE_BY[id.slice(6)]) return;
      this.setState({ trip: 'visit', tripAt: id, tripWas: was, tripTo: '' });
      this.sfx('bell');
      this.say(`You’re at ${HOUSE_BY[id.slice(6)].label}. Ring the bell and go in!`);
      return;
    }
    const kind = kindOfStop(id);
    if (!canVisit(kind)) return;
    didDeed({ kind: 'visit', place: kind });
    // got where you were going (a place from your phone): after this, home
    this.setState({ trip: 'visit', tripAt: id, tripWas: was, ...(this.state.tripTo === id ? { tripTo: '' } : {}) });
    this.sfx('bell');
    const shop = TOWN_SHOPS[kind];
    const name = SHOP_NAMES[kind] ?? kind;
    this.say(shop ? `You’re at ${name}. ${shop.keeper.name} says: ${shop.hello}` : OWN_SHOPS[kind] ? `You’re at ${name}, your own shop.` : `You’re at ${name}.`);
  };
  /**
   * Go and see a player who's at home (Slice Maps: their house, "Drive there"): from your house (or the pizzeria)
   * to theirs. After the visit you drive back home.
   */
  driveToFriend = (houseId: string, name: string) => {
    if (this.state.trip || !HOUSE_BY[houseId]) return;
    const mine = myHouse();
    document.body.style.overflow = 'hidden';
    this.setState({ trip: 'back', tripAt: mine ? 'home:' + mine.id : '', tripTo: 'house:' + houseId, tripDone: [], tripFromRoom: true, tripOnFoot: false, registerOpen: false });
    this.say(`Drive to ${name}’s house: follow the yellow arrow, and stop by their door.`);
  };
  /** Go to a place in town (Slice Maps: "Go there"): out to your car and drive there, from your house (or the
   *  pizzeria). After that, the drive goes home. */
  driveToPlace = (id: string) => {
    if (this.state.trip || !kindOfStop(id) || !canVisit(kindOfStop(id))) return;
    const mine = myHouse();
    const name = SHOP_NAMES[kindOfStop(id)] ?? 'there';
    document.body.style.overflow = 'hidden';
    this.setState({ trip: 'back', tripAt: mine ? 'home:' + mine.id : '', tripTo: id, tripDone: [], tripFromRoom: true, tripOnFoot: false, registerOpen: false });
    this.say(`Drive to ${name}: follow the yellow arrow, and park in the bay outside.`);
  };
  /** Straight in at a place in town, without the drive (a taxi drops you at the door, or you start work there). Leaving,
   *  you drive home from there. */
  visitPlace = (id: string) => {
    if (this.state.trip || !kindOfStop(id) || !canVisit(kindOfStop(id))) return;
    const mine = myHouse();
    this.setState({ trip: 'back', tripAt: mine ? 'home:' + mine.id : '', tripTo: '', tripDone: [], tripFromRoom: true, tripOnFoot: false, registerOpen: false });
    this.pullUpAt(id);
  };
  /** Picked up by another player (src/mp/rides.ts): whatever you were doing in town, you're in their car now. */
  rideAlong = (driver: string, name: string) => {
    document.body.style.overflow = 'hidden';
    this.setState({ trip: 'back', tripAt: '', tripTo: '', tripDone: [], tripFromRoom: true, tripOnFoot: true, tripRide: driver, registerOpen: false, cart: {}, marketPhase: 'aisles', shopperAt: '', scanned: 0, lastReceipt: null });
    this.say(`You’re in ${name}’s car. Sit back and enjoy the ride!`);
  };
  /**
   * Out of their car: into the place they went into with you (a shop, the market, a house; their house is a visit,
   * yours is home), or on foot from where the car stopped (`x`, `y`, `a`).
   */
  rideDrop = (d: { place: string; x?: number; y?: number; a?: number }) => {
    if (!this.state.trip && !this.state.tripRide) return;
    const mine = myHouse();
    let place = d.place.startsWith('home:') ? 'house:' + d.place.slice(5) : d.place;
    if (mine && place === 'house:' + mine.id) place = MY_HOME_STOP;
    if (place === 'pizzeria') place = '';
    const at = d.x !== undefined && d.y !== undefined && Number.isFinite(d.x) && Number.isFinite(d.y) ? `at:${Math.round(d.x)},${Math.round(d.y)},${(d.a ?? 0).toFixed(2)}` : '';
    document.body.style.overflow = 'hidden';
    this.setState({ trip: 'back', tripAt: at, tripTo: '', tripDone: [], tripFromRoom: true, tripOnFoot: true, tripRide: '', registerOpen: false });
    if (place) this.pullUpAt(place);
    if (!place || this.state.trip === 'back') this.say('Out of the car, on foot. Walk anywhere you like, or follow the arrow home.');
  };
  /** You parked at Pizzeria Pool on a drive and went in: the trip's over, and the shop opens for the day. */
  enterPizzeria = () => {
    const was = this.state.trip;
    if (!was || was === 'market' || was === 'visit') return;
    const day = this.state.tripFromRoom ? Math.max(1, Number(lsGet(DAY_KEY)) || 1) : this.tripDay;
    document.body.style.overflow = '';
    this.setState({ trip: null, tripAt: '', tripTo: '', tripFromRoom: false, room: null });
    this.startShift(day);
  };
  /** You stopped by your own front door on a drive and went in: the trip's over, and you're in your house. */
  comeHome = () => {
    const was = this.state.trip;
    if (!was || was === 'market' || was === 'visit') return;
    // closed the pizzeria for a trip: the next shift is still waiting for you
    if (!this.state.tripFromRoom) lsSet(DAY_KEY, String(this.tripDay));
    document.body.style.overflow = '';
    this.setState({ trip: null, tripAt: '', tripTo: '', tripFromRoom: false, room: 'hub', registerOpen: false });
    this.say('Home! Your front door’s open.');
  };
  /** Out of a building in town and back in the car: carry on to the market, or home. */
  leaveVisit = () => {
    if (this.state.trip !== 'visit') return;
    this.setState({ trip: this.state.tripWas });
    this.say(this.state.tripWas === 'there' ? `Back in the car. Follow the yellow arrow to the market${myHouse() ? ', or stop by your front door to go home' : ''}.` : 'Back in the car. Follow the yellow arrow home.');
  };
  /** A taxi ride from wherever you are (a shop in town) to another stop: you're dropped off there, and your car is
   *  brought round for you. */
  taxiTo = (id: string) => {
    if (this.state.trip !== 'visit') return;
    this.setState({ trip: this.state.tripWas || 'back' });
    this.pullUpAt(id);
  };
  /** Open one of your own businesses on top of the drive (you parked outside it). Closing it brings you back. */
  runBusiness = (id: string, at: 'challenges' | null = null) => this.setState({ openBiz: id, openBizAt: at });
  /** GameApp has opened it. */
  businessOpened = () => this.setState({ openBiz: null, openBizAt: null });
  /** Something from the town (a parcel, a bank gift, a snack): money, candies for customers, or chef points. */
  townGift = (g: Gift) => {
    if (!(g.n > 0)) return;
    if (g.kind === 'cash') this.earnWallet(g.n);
    else if (g.kind === 'candies') {
      const candies = this.state.candies + Math.floor(g.n);
      lsSet(CANDY_KEY, String(candies));
      this.setState({ candies });
    } else this.updateProfile((p) => ({ ...p, rep: p.rep + Math.floor(g.n) }));
  };
  /** Cook a recipe at home from the pantry: uses up the groceries and gives chef points (lots the first time).
   *  False if something's missing. */
  cookAtHome = (id: string): boolean => {
    const r = RECIPE_BY[id];
    if (!r) return false;
    const pantry = cookFrom(r, this.state.pantry);
    if (!pantry) return false;
    lsSet(PANTRY_KEY, JSON.stringify(pantry));
    let cooked: Record<string, number> = {};
    try { cooked = JSON.parse(lsGet(COOKED_KEY) || '{}') ?? {}; } catch { /* start fresh */ }
    const first = !(cooked[id] > 0);
    cooked[id] = (Number(cooked[id]) || 0) + 1;
    lsSet(COOKED_KEY, JSON.stringify(cooked));
    this.setState({ pantry });
    this.townGift({ kind: 'rep', n: first ? COOK_FIRST : COOK_AGAIN });
    didDeed({ kind: 'cook' });
    // a portion goes in your lunchbox for school
    packLunch(id);
    return true;
  };
  /* ---------- deliveries (phone Delivery app) ---------- */
  /** Pay for a basket and send a rider: groceries go in your cupboards, takeaway in your lunchbox. */
  orderDelivery = (b: Basket): boolean => {
    if (!basketCount(b)) return false;
    const sub = subtotal(b, (id) => this.priceOf('groc:' + id));
    const total = r2(sub + feeFor(sub));
    const { wallet } = this.state;
    if (total > wallet) { this.toast(`That’s ${fmt(total)} but you only have ${fmt(wallet)}.`); return false; }
    const next = r2(wallet - total);
    const o = makeOrder(b, total, Date.now());
    const deliveries = [...this.state.deliveries, o];
    lsSet(WALLET_KEY, String(next));
    lsSet(DELIVERY_KEY, JSON.stringify(deliveries));
    this.setState({ wallet: next, deliveries });
    this.later('deliv-' + o.id, this.checkDeliveries, RIDE_MS + 200);
    this.sfx('chaching');
    this.say(`Paid ${fmt(total)}. A rider is on the way to your house.`);
    return true;
  };
  /** Anything that's arrived goes in: groceries to the pantry, takeaway to the lunchbox. */
  checkDeliveries = () => {
    const { here, coming } = arrivals(this.state.deliveries, Date.now());
    if (!here.length) return;
    let pantry = this.state.pantry;
    for (const o of here) {
      pantry = addToPantry(pantry, Object.fromEntries(Object.entries(o.groc).map(([id, n]) => ['groc:' + id, n])));
      for (const f of o.food) packLunch(f);
    }
    lsSet(PANTRY_KEY, JSON.stringify(pantry));
    lsSet(DELIVERY_KEY, JSON.stringify(coming));
    this.setState({ pantry, deliveries: coming });
    const food = here.some((o) => o.food.length), groc = here.some((o) => Object.keys(o.groc).length);
    this.toast(`Ding dong! Your delivery is at your house${groc ? ': the shopping is in your cupboards' : ''}${food ? (groc ? ', and the takeaway is in your lunchbox' : ': the takeaway is in your lunchbox') : ''}.`);
    this.sfx('ding');
  };
  /** Money earned running another business (Sundae Shore): straight into the shared wallet. */
  earnWallet = (amount: number) => {
    if (!(amount > 0)) return;
    const wallet = r2(this.state.wallet + amount);
    lsSet(WALLET_KEY, String(wallet));
    this.setState({ wallet });
  };
  /** Pay for something from the shared wallet. False (and nothing paid) if there isn't enough. */
  spendWallet = (amount: number, what: string): boolean => {
    const { wallet } = this.state;
    if (!(amount > 0) || amount > wallet) return false;
    const next = r2(wallet - amount);
    lsSet(WALLET_KEY, String(next));
    this.setState({ wallet: next });
    this.say(`Paid ${fmt(amount)} for ${what}. ${fmt(next)} left in your wallet.`);
    return true;
  };
  /* ---------- the ice cream van ---------- */
  /** Start an ice cream van round with this stock (flavour id → servings). Shows components/van/VanRound. */
  startVanRound = (stock: Record<string, number>, from?: string) => {
    if (this.state.van) return;
    document.body.style.overflow = 'hidden';
    this.setState({ van: { stock: { ...stock }, key: Date.now(), from } });
    this.say('The ice cream van is ready. Park, then beep the horn: people come out for ice cream.');
  };
  /** The van round is over: its takings go into the wallet (capped at VAN_CAP). Returns the pay. */
  endVanRound = (earned: number) => {
    if (!this.state.van) return 0;
    const pay = vanTotal(earned);
    const wallet = r2(this.state.wallet + pay);
    lsSet(WALLET_KEY, String(wallet));
    document.body.style.overflow = '';
    this.setState({ van: null, wallet });
    if (pay > 0) this.sfx('chaching');
    this.say(pay > 0 ? `Van round done! You earned ${fmt(pay)}. You have ${fmt(wallet)}.` : 'Van round over. No takings this time.');
    return pay;
  };

  /**
   * Another business you run (Bakery Bay…) pays into the shared wallet (delta > 0) or spends from it (delta < 0).
   * Spending more than you have does nothing and returns false.
   */
  changeWallet = (delta: number): boolean => {
    if (!Number.isFinite(delta)) return false;
    const wallet = r2(this.state.wallet + delta);
    if (wallet < 0) return false;
    lsSet(WALLET_KEY, String(wallet));
    this.setState({ wallet });
    return true;
  };
  /** Can this good go in a basket now? '' if yes, otherwise why not. */
  townGoodBlock = (good: TownGood, n = 1): string => {
    const e = good.effect;
    if (e.kind === 'own' && this.state.owned.includes(e.id)) return 'yours';
    if (oncePerTrip(good) && this.state.tripDone.includes('good:' + good.id)) return 'done';
    if (oncePerTrip(good) && n > 1) return 'once';
    return '';
  };
  /** Buy something in a shop in town: it's paid from your wallet and helps the pizzeria straight away. */
  buyInTown = (kind: string, goodId: string): boolean => this.checkoutInTown(kind, { [goodId]: 1 });
  /**
   * Pay for a whole basket in a shop in town (good id → how many). All or nothing: if anything can't be
   * bought, or it costs more than your wallet, nothing is bought.
   */
  checkoutInTown = (kind: string, basket: Record<string, number>): boolean => {
    const shop = TOWN_SHOPS[kind];
    if (!shop || this.state.trip !== 'visit') return false;
    const lines = Object.entries(basket).filter(([, n]) => n > 0).map(([id, n]) => ({ good: shop.goods.find((g) => g.id === id), n: Math.floor(n) }));
    if (!lines.length || lines.some((l) => !l.good)) return false;
    for (const { good, n } of lines) {
      const why = this.townGoodBlock(good!, n);
      if (why) { this.toast(why === 'yours' ? `You already have the ${good!.name.toLowerCase()}.` : 'Once is enough for this trip!'); return false; }
    }
    const total = r2(lines.reduce((t, l) => t + l.good!.price * l.n, 0));
    const { wallet } = this.state;
    if (total > wallet) { this.toast(`That’s ${fmt(total)} but you only have ${fmt(wallet)}. Run one of your shops to earn some more!`); return false; }
    let candies = this.state.candies;
    const supplies = { ...this.state.supplies };
    const stock = { ...this.state.stock };
    const owned = [...this.state.owned];
    const done = [...this.state.tripDone];
    let rep = 0;
    for (const { good, n } of lines) {
      const e = good!.effect;
      if (oncePerTrip(good!)) done.push('good:' + good!.id);
      if (e.kind === 'candies') candies += e.n * n;
      else if (e.kind === 'supply') supplies[e.id] += e.n * n;
      else if (e.kind === 'stock') stock[e.id] = (stock[e.id] ?? 0) + e.n * n;
      else if (e.kind === 'own') { if (!owned.includes(e.id)) owned.push(e.id); }
      else rep += e.n;
    }
    const nextWallet = r2(wallet - total);
    lsSet(WALLET_KEY, String(nextWallet));
    lsSet(CANDY_KEY, String(candies));
    lsSet(SUPPLY_KEY, JSON.stringify(supplies));
    lsSet(STOCK_KEY, JSON.stringify(stock));
    lsSet(OWNED_KEY, JSON.stringify(owned));
    this.setState({ wallet: nextWallet, candies, supplies, stock, owned, tripDone: done });
    if (rep) this.updateProfile((p) => ({ ...p, rep: p.rep + rep }));
    this.sfx('chaching');
    const names = lines.map((l) => (l.n > 1 ? `${l.n} × ${l.good!.name}` : l.good!.name)).join(', ');
    this.say(`Bought ${names}${total ? ` for ${fmt(total)}` : ''}. ${fmt(nextWallet)} left.`);
    return true;
  };
  private finishCustomer(res: ServeResult, mood: 'happy' | 'ok' | 'upset', text: string, hearts: ShopState['hearts'] = null) {
    const sh = this.state.shop!;
    const t = res.ticket;
    let h = hearts;
    if (res.walkedOut) {
      this.sfx('aww');
      this.recordReview(t, 0, WALKOUT_REVIEW, sh.day);
      this.updateProfile((p) => ({ ...p, stats: { ...p.stats, streak: 0 } }), false);
      if (t.regular) {
        const before = this.state.profile.hearts[t.regular] ?? 0;
        h = { id: t.regular, before, after: nextHearts(before, 0, true) };
        this.updateProfile((p) => ({ ...p, hearts: { ...p.hearts, [t.regular!]: h!.after }, visits: { ...p.visits, [t.regular!]: (p.visits[t.regular!] ?? 0) + 1 } }), false);
      }
    }
    this.setState({ shop: { ...sh, results: [...sh.results, res], pending: null, hearts: h, reaction: { mood, text, pay: 0, tip: 0, kind: t.kind, collected: true, stars: res.stars } } });
    this.say(`${text} No money this time.`);
    this.later('next-customer', () => this.nextCustomer(), this.reduced() ? 1400 : 2600);
  }
  private nextCustomer() {
    const sh = this.state.shop;
    if (!sh) return;
    const queue = sh.queue.slice(1);
    if (!queue.length) {
      clearInterval(this.shopTimer);
      const best = Math.max(this.state.shopBest, sh.coins);
      lsSet(SHOP_BEST_KEY, String(best));
      this.setState({ shop: { ...sh, queue, reaction: null, over: true }, shopBest: best });
      this.bumpStats({ days: 1, festivalDays: sh.event === 'festival' ? 1 : 0, outageDays: sh.event === 'outage' ? 1 : 0, noQuestionDays: sh.questions === 0 ? 1 : 0 });
      this.updateProfile((p) => ({ ...p, stats: { ...p.stats, bestDay: Math.max(p.stats.bestDay, sh.coins) } }), false);
      this.sfx('fanfare');
      this.say(`Shift over! You earned ${fmt(sh.coins)}.`);
      return;
    }
    const arrived = Math.max(0, sh.arrived - 1);
    this.setState({
      shop: { ...sh, queue, arrived, nextIn: arrived ? sh.nextIn : Math.min(sh.nextIn, arrivalGap(0)), called: null, reaction: null, asked: [], chat: [], pending: null, sweetened: false, gifted: false, patienceLeft: queue[0].patience, step: 'build', bake: null, cuts: [], slice: null, drive: null, preps: [], hearts: null },
      pizza: { ...defaultPizza() }, past: [], future: [],
    });
    const q = queue[0];
    if (!arrived) { this.say('Nobody at the counter right now. Someone will come in soon.'); return; }
    this.sfx('bell');
    this.say(`Next: ${q.name}${q.regular ? ' (a regular!)' : ''}, ${q.kind === 'counter' ? 'at the counter' : q.kind + ' order'}.`);
  }

  /* ---------- the back room ---------- */
  /** Opens the back room (the shop clock waits while you're in there). */
  openRoom = (tab: RoomTab = 'hub') => {
    this.setState({ room: tab, registerOpen: false });
    if (tab === 'hub') this.say('You’re in the back room. The shop waits for you.');
  };
  closeRoom = () => this.setState({ room: null });
  setRoomTab = (tab: RoomTab) => this.setState({ room: tab });
  /** Pop out to the market from the back room: the day doesn't end, and you come back to the room. */
  openRoomMarket = () => {
    if (this.state.trip) return;
    this.setState({ trip: 'there', tripAt: '', tripDone: [], tripFromRoom: true, tripOnFoot: false, cart: {}, marketPhase: 'aisles', shopperAt: '', scanned: 0, lastReceipt: null });
    this.say(`Popping out to the market with ${fmt(this.state.wallet)}. Drive there: follow the yellow arrow.`);
  };
  /** Out of the front door on foot, no car (your pets come too): walk anywhere in town, and go into any place. */
  walkOut = () => {
    if (this.state.trip) return;
    this.setState({ trip: 'there', tripAt: '', tripDone: [], tripFromRoom: true, tripOnFoot: true, cart: {}, marketPhase: 'aisles', shopperAt: '', scanned: 0, lastReceipt: null });
    this.say('Out for a walk. Go anywhere you like: walk into any place on the way, or follow the arrow to the market.');
  };
  /** Adds or changes one of your own menu pizzas. False if it couldn't be saved. */
  saveMenuPizza = (m: MenuPizza): boolean => {
    const menu = this.state.profile.menu;
    const exists = menu.some((x) => x.id === m.id);
    if (!exists && menu.length >= MENU_MAX) { this.toast(`Your menu is full (${MENU_MAX} pizzas). Rub one off first!`); return false; }
    const next = sanitizeMenu(exists ? menu.map((x) => (x.id === m.id ? m : x)) : [...menu, m]);
    if (!next.some((x) => x.id === m.id)) { this.toast('Give your pizza a name first.'); return false; }
    this.updateProfile((p) => ({ ...p, menu: next }), false);
    this.sfx('ding');
    this.say(`${m.name.trim()} is on your menu!`);
    return true;
  };
  deleteMenuPizza = (id: string) => {
    const gone = this.state.profile.menu.find((x) => x.id === id);
    if (!gone) return;
    this.updateProfile((p) => ({ ...p, menu: p.menu.filter((x) => x.id !== id) }), false);
    this.say(`${gone.name} is off the menu.`);
  };
  private recordReview(t: Ticket, stars: number, said: string, day: number) {
    const r = makeReview(t, stars, said, day);
    this.updateProfile((p) => ({ ...p, reviews: addReview(p.reviews, r) }), false);
  }
  /** Back to the start (title screen in the app, top of the page on the website), without losing money. */
  goHome = () => {
    const sh = this.state.shop;
    if (sh?.pending) this.collect(); // don't leave money on the counter
    clearTimeout(this.timers['trip']);
    clearTimeout(this.timers['next-customer']);
    clearInterval(this.shopTimer);
    if (this.state.trip && !this.state.tripFromRoom) lsSet(DAY_KEY, String(this.tripDay));
    else if (sh?.over) lsSet(DAY_KEY, String(sh.day + 1));
    document.body.style.overflow = '';
    this.setState((s) => ({
      shop: null, trip: null, tripAt: '', tripTo: '', tripFromRoom: false, room: null, registerOpen: false, drinksOpen: false, sidesOpen: false, prep: null, book: null, decorOpen: false, photoOpen: false,
      ...(sh ? { pizza: defaultPizza(), past: [], future: [] } : { pizza: s.pizza }),
    }));
    try { window.scrollTo({ top: 0 }); } catch { /* no window */ }
    this.say('Home! Your money and your shop are saved.');
  };

  /* ---------- drinks ---------- */
  openDrinks = () => {
    this.drinksFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    this.setState({ drinksOpen: true });
    setTimeout(() => document.querySelector<HTMLElement>('#py-drinks .drink')?.focus(), 60);
  };
  closeDrinks = () => {
    if (!this.state.checkout) document.body.style.overflow = '';
    this.setState({ drinksOpen: false });
    const lf = this.drinksFocus as HTMLElement | null;
    if (lf) setTimeout(() => lf.focus?.(), 30);
  };
  /** In the shop game, sides and sodas come out of your kitchen supplies: is there enough for this order? */
  private hasSupplies(sides: Record<string, number>, drinks: Record<string, number>) {
    if (!this.state.shop) return true;
    const use = supplyUse(sides, drinks);
    return SUPPLY_IDS.every((id) => use[id] <= this.state.supplies[id]);
  }
  /** Sets how many of one drink are in the order (0 removes it). */
  setDrink(id: string, n: number) {
    const d = DRINK_BY[id];
    if (!d) return;
    const pz = this.state.pizza;
    const count = Math.max(0, Math.min(MAX_PER_DRINK, n));
    if ((pz.drinks[id] ?? 0) === count) {
      if (n > MAX_PER_DRINK) this.toast(`That’s plenty of ${d.name.toLowerCase()}! Max ${MAX_PER_DRINK} each.`);
      return;
    }
    const drinks = { ...pz.drinks };
    if (count) drinks[id] = count;
    else delete drinks[id];
    if (count > (pz.drinks[id] ?? 0) && !this.hasSupplies(pz.sides, drinks)) { this.toast(`Out of soda! Close up and buy a soda crate at the market.`); return; }
    const next = { ...pz, drinks };
    this.commit(next);
    this.say(`${count ? `${d.name} ×${count}` : `Removed ${d.name.toLowerCase()}`}. Total ${fmt(totalOf(next))}.`);
  }
  /** Tapping a drink in the picker: add one. The picker stays open until you tap Done. */
  pickDrink(id: string) {
    const d = DRINK_BY[id];
    const had = this.state.pizza.drinks[id] ?? 0;
    this.setDrink(id, had + 1);
    if (had < MAX_PER_DRINK) { this.toast(`Added ${d.name}. Cheers!`); this.sfx('plop'); }
  }

  /* ---------- sides & extra sauces ---------- */
  openSides = () => {
    this.drinksFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    this.setState({ sidesOpen: true });
    setTimeout(() => document.querySelector<HTMLElement>('#py-sides .drink')?.focus(), 60);
  };
  closeSides = () => {
    if (!this.state.checkout) document.body.style.overflow = '';
    this.setState({ sidesOpen: false });
    const lf = this.drinksFocus as HTMLElement | null;
    if (lf) setTimeout(() => lf.focus?.(), 30);
  };
  /** Sets how many of one side or extra sauce are in the order (0 removes it). */
  setSide(id: string, n: number) {
    const d = SIDE_BY[id];
    if (!d) return;
    const pz = this.state.pizza;
    const count = Math.max(0, Math.min(MAX_PER_SIDE, n));
    if ((pz.sides[id] ?? 0) === count) {
      if (n > MAX_PER_SIDE) this.toast(`That’s plenty of ${d.name.toLowerCase()}! Max ${MAX_PER_SIDE} each.`);
      return;
    }
    const sides = { ...pz.sides };
    if (count) sides[id] = count;
    else delete sides[id];
    if (count > (pz.sides[id] ?? 0) && !this.hasSupplies(sides, pz.drinks)) { this.toast(`Out of ${sideSupply(id) ?? d.name.toLowerCase()}! Close up and buy more at the market.`); return; }
    const next = { ...pz, sides };
    this.commit(next);
    this.say(`${count ? `${d.name} ×${count}` : `Removed ${d.name.toLowerCase()}`}. Total ${fmt(totalOf(next))}.`);
  }
  pickSide(id: string) {
    const d = SIDE_BY[id];
    const had = this.state.pizza.sides[id] ?? 0;
    // in the shop game, made-to-order sides need a quick prep mini-game first
    if (this.state.shop && d.prep && had < MAX_PER_SIDE) {
      this.setState({ prep: id });
      this.sfx('pop');
      return;
    }
    this.setSide(id, had + 1);
    if (had < MAX_PER_SIDE) { this.toast(`Added ${d.name}. Yum!`); this.sfx('plop'); }
  }

  /** The prep mini-game is over: `score` 0–100, or null if you gave up. */
  finishPrep = (score: number | null) => {
    const id = this.state.prep;
    this.setState({ prep: null });
    if (!id || score === null) return;
    const q = prepQuality(score);
    const d = SIDE_BY[id];
    this.setSide(id, (this.state.pizza.sides[id] ?? 0) + 1);
    const sh = this.state.shop;
    if (sh) this.setState({ shop: { ...sh, preps: [...sh.preps, q] } });
    if (q === 'perfect') this.bumpStats({ perfectPreps: 1 });
    this.sfx(q === 'messy' ? 'tap' : 'ding');
    this.toast(q === 'perfect' ? `Perfect ${d.name.toLowerCase()}! Customers tip more for that.` : q === 'good' ? `${d.name} ready.` : `${d.name} ready… a bit messy, but it’ll do.`);
  };

  setQty(q: number) {
    this.commit({ ...this.state.pizza, quantity: Math.max(1, Math.min(MAX_QTY, q)) }, true);
  }
  private loadTops(base: Partial<Pizza> | null, tops: string[], name: string, announce: string) {
    this.commit({ ...this.state.pizza, ...(base || {}), pieces: [], name, nameEdited: !!name });
    const gap = this.reduced() ? 40 : 170;
    tops.forEach((id, i) => {
      setTimeout(() => {
        this.addPortion(id, null, true);
        if (i === tops.length - 1 && announce) this.say(`${announce} Total ${fmt(totalOf(this.state.pizza))}.`);
      }, 380 + i * gap);
    });
  }
  surprise = () => {
    if (this.locked()) return;
    const r = Math.random;
    const pick = (cat: string, n: number) => ING.filter((i) => i.cat === cat && i.id !== 'pineapple').map((i) => i.id).sort(() => r() - 0.5).slice(0, n);
    let tops = [...pick('meats', Math.floor(r() * 3)), ...pick('veggies', 2 + Math.floor(r() * 2)), ...pick('finishing', r() < 0.6 ? 1 : 0), ...pick('cheese', r() < 0.4 ? 1 : 0)];
    if (tops.includes('ham') && r() < 0.5) tops.push('pineapple');
    while (tops.length < 3) {
      const extra = ING[Math.floor(r() * ING.length)].id;
      if (!tops.includes(extra)) tops.push(extra);
    }
    tops = tops.slice(0, 5);
    this.loadTops(null, tops, '', `Surprise! Added ${tops.map((id) => ING_BY[id].name.toLowerCase()).join(', ')}.`);
  };
  /** Puts one of your own menu pizzas on the board. */
  loadMenuPizza = (m: MenuPizza) => {
    if (this.locked()) return;
    const tops = Object.entries(m.toppings).flatMap(([id, n]) => (ING_BY[id] ? Array.from({ length: n }, () => id) : []));
    this.loadTops({ size: m.size, crust: m.crust, sauce: m.sauce, cheese: m.cheese }, tops, m.name, `Loaded ${m.name} from your menu.`);
  };
  loadPreset(i: number) {
    const pr = PRESETS[i];
    this.scrollToId('build');
    this.loadTops(pr.base, pr.tops, pr.name, `Loaded ${pr.name}.`);
  }
  private loadFromHash() {
    const pizza = decodeShare(window.location.hash);
    if (!pizza) return;
    this.setState({ pizza });
    this.toast('Loaded a shared pizza. Make it yours!');
  }

  /* ---------- drag & drop (pointer events: mouse, touch and pen) ---------- */
  private bindWin() {
    window.addEventListener('pointermove', this.onWinMove, { passive: false });
    window.addEventListener('pointerup', this.onWinUp);
    window.addEventListener('pointercancel', this.onWinCancel);
  }
  private unbindWin() {
    window.removeEventListener('pointermove', this.onWinMove);
    window.removeEventListener('pointerup', this.onWinUp);
    window.removeEventListener('pointercancel', this.onWinCancel);
  }
  /** Maps a screen point to pizza space. `inside` = drop target, `out` = off the pizza. */
  private hit(x: number, y: number) {
    const el = document.getElementById('py-pizza');
    if (!el) return { inside: false, out: true, nx: 0, ny: 0 };
    const r = el.getBoundingClientRect();
    const half = r.width / 2;
    const ux = ((x - (r.left + half)) / half) * 100;
    const uy = ((y - (r.top + r.height / 2)) / half) * 100;
    const d = Math.hypot(ux, uy);
    return { inside: d <= 97, out: d > 104, nx: ux / RT, ny: uy / RT };
  }
  tileDown(e: React.PointerEvent<HTMLElement>, id: string) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const r = e.currentTarget.getBoundingClientRect();
    this.ptr = { kind: 'ing', id, sx: e.clientX, sy: e.clientY, home: { x: r.left + r.width / 2, y: r.top + r.height / 2 }, started: false };
    this.bindWin();
  }
  pieceDown(e: React.PointerEvent<SVGGElement>, piece: PlacedPiece) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.state.shop && this.state.shop.step !== 'build') return;
    e.stopPropagation();
    e.preventDefault();
    this.ptr = { kind: 'piece', pid: piece.id, portionId: piece.portionId, ing: piece.ingredientId, sx: e.clientX, sy: e.clientY, started: false };
    this.bindWin();
  }
  private onWinMove = (e: PointerEvent) => {
    const p = this.ptr;
    if (!p) return;
    if (!p.started) {
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 6) return;
      p.started = true;
    }
    if (e.cancelable) e.preventDefault();
    const h = this.hit(e.clientX, e.clientY);
    if (p.kind === 'ing') this.setState({ drag: { id: p.id!, x: e.clientX, y: e.clientY, over: h.inside, back: false } });
    else {
      const c = h.out ? { x: h.nx, y: h.ny } : clampUnit(h.nx, h.ny);
      this.setState({ pdrag: { pid: p.pid!, x: c.x, y: c.y, out: h.out } });
    }
  };
  private onWinUp = (e: PointerEvent) => {
    const p = this.ptr;
    this.ptr = null;
    this.unbindWin();
    if (!p || !p.started) return;
    // a drag ends with a click on the tile; ignore it so we don't add a second portion
    this.suppressClick = true;
    setTimeout(() => { this.suppressClick = false; }, 80);
    const h = this.hit(e.clientX, e.clientY);
    if (p.kind === 'ing') {
      if (h.inside) {
        this.setState({ drag: null });
        this.addPortion(p.id!, clampUnit(h.nx, h.ny));
      } else {
        this.setState({ drag: { id: p.id!, x: p.home!.x, y: p.home!.y, over: false, back: true } });
        this.later('ghost', () => this.setState({ drag: null }), 320);
      }
      return;
    }
    if (h.out) {
      const pf = { key: uid('pf'), x: e.clientX, y: e.clientY };
      this.setState((s) => ({ pdrag: null, poofs: s.poofs.concat([pf]) }));
      setTimeout(() => this.setState((s) => ({ poofs: s.poofs.filter((q) => q.key !== pf.key) })), 520);
      this.removePortions([p.portionId!], `a portion of ${ING_BY[p.ing!].name.toLowerCase()}`);
    } else {
      const c = clampUnit(h.nx, h.ny);
      const pz = this.state.pizza;
      this.setState({ pdrag: null });
      this.commit({ ...pz, pieces: pz.pieces.map((q) => (q.id === p.pid ? { ...q, x: rnd3(c.x), y: rnd3(c.y), delay: 0 } : q)) });
    }
  };
  private onWinCancel = () => {
    this.ptr = null;
    this.unbindWin();
    this.setState({ drag: null, pdrag: null });
  };

  /* ---------- checkout ---------- */
  openReview = () => {
    this.lastFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    this.setState({ checkout: 'review', submitError: '', submitted: false, touched: {}, slots: timeSlots(), sheetOpen: false });
    setTimeout(() => document.getElementById('f-name')?.focus(), 80);
  };
  closeDialog = (restore = true) => {
    if (this.state.submitting) return;
    document.body.style.overflow = '';
    if (this.state.checkout === 'done') { this.resetAll(); return; }
    this.setState({ checkout: null });
    const lf = this.lastFocus as HTMLElement | null;
    if (restore && lf) setTimeout(() => lf.focus?.(), 30);
  };
  editSection(id: string) {
    this.closeDialog(false);
    setTimeout(() => this.scrollToId(id, true), 60);
  }
  resetAll = () => {
    clearInterval(this.trackTimer);
    lsDel(STORE_KEY);
    document.body.style.overflow = '';
    if (window.location.hash.startsWith('#pizza=')) history.replaceState(null, '', window.location.pathname + window.location.search);
    this.setState({ pizza: defaultPizza(), past: [], future: [], checkout: null, order: null, orderDrive: false, form: defaultForm(), touched: {}, submitted: false, submitError: '' });
    setTimeout(() => this.scrollToId('build'), 40);
    this.say('Fresh dough, ready for a new pizza.');
  };
  setField<K extends Field>(k: K, v: CheckoutForm[K]) {
    this.setState((s) => ({ form: { ...s.form, [k]: v } }));
  }
  touch(k: Field) {
    this.setState((s) => ({ touched: { ...s.touched, [k]: true } }));
  }
  placeOrder = () => {
    if (this.state.submitting) return;
    const f = this.state.form;
    const errs = validate(f);
    const first = (['name', 'phone', 'address'] as const).find((k) => errs[k]);
    if (first) {
      this.setState({ submitted: true });
      setTimeout(() => document.getElementById('f-' + first)?.focus(), 30);
      this.say('Please fix the highlighted fields.');
      return;
    }
    if (!navigator.onLine) {
      this.setState({ online: false, submitError: 'You’re offline right now. Your order is saved here; connect to the internet and tap Try again.' });
      return;
    }
    const pz = this.state.pizza;
    const t = calculateTotals(pz, f.fulfillment);
    const payload: OrderPayload = {
      pizza: { ...pz, name: pz.nameEdited && pz.name.trim() ? pz.name : genName(pz.pieces) },
      customer: { name: f.name.trim(), phone: f.phone.trim(), address: f.fulfillment === 'delivery' ? f.address.trim() : undefined, notes: f.notes.trim() || undefined },
      fulfillment: f.fulfillment, time: f.time, payment: f.payment,
      totals: { subtotal: t.subtotal, delivery: t.delivery, total: t.total },
      welcomeGift: this.state.firstOrder || undefined,
    };
    this.setState({ submitting: true, submitError: '' });
    submitOrder(payload)
      .then((res) => {
        const at = f.time === 'asap' ? new Date(Date.now() + res.etaMinutes * 60000) : new Date(f.time);
        lsDel(STORE_KEY);
        lsSet(FIRST_ORDER_KEY, '1');
        if (this.state.firstOrder) this.setState({ firstOrder: false });
        const house = payload.fulfillment === 'delivery' ? pickHouse(seeded(hashText(payload.customer.address ?? res.orderId))) : undefined;
        this.setState({ submitting: false, checkout: 'done', orderDrive: false, order: { id: res.orderId, at, step: 0, payload, house } });
        this.sfx('ding');
        this.celebrate('');
        this.say(`Order placed! Order number ${res.orderId}.`);
        clearInterval(this.trackTimer);
        this.trackTimer = setInterval(() => {
          this.setState((s) => {
            // a delivery waits at "out for delivery" for you to drive it there yourself
            const stop = s.order?.house ? 2 : 3;
            if (!s.order || s.order.step >= stop) { clearInterval(this.trackTimer); return null; }
            if (s.order.step + 1 === 2 && s.order.house) this.later('drive-say', () => this.say('Your pizza is out of the oven. Drive it there yourself!'), 50);
            return { order: { ...s.order, step: s.order.step + 1 } };
          });
        }, 6000);
        setTimeout(() => document.getElementById('dlg-title')?.focus(), 60);
      })
      .catch(() => this.setState({ submitting: false, submitError: 'Our oven hiccupped, please try again.' }));
  };
  /** Drive the ordered pizza to the customer's house yourself. */
  startOrderDrive = () => { if (this.state.order?.house && this.state.order.step >= 2 && !this.state.order.drive) this.setState({ orderDrive: true }); };
  /** The drive is over (or you let our driver take it): the order is delivered. */
  finishOrderDrive = (r: { seconds: number; bumps: number; stars: number; skipped: boolean }) => {
    const o = this.state.order;
    if (!o) return;
    clearInterval(this.trackTimer);
    this.setState({ orderDrive: false, order: { ...o, step: 3, drive: { seconds: r.seconds, bumps: r.bumps, stars: r.stars, skipped: r.skipped } } });
    this.sfx('cheer');
    this.say(r.skipped ? 'Delivered by our driver. Enjoy!' : `Delivered! ${r.stars} of 3 stars.`);
    setTimeout(() => document.getElementById('dlg-title')?.focus(), 60);
  };
  sharePizza = () => {
    const o = this.state.order;
    const pz = o ? o.payload.pizza : this.state.pizza;
    const url = window.location.href.split('#')[0] + '#pizza=' + encodeShare({ ...pz, nameEdited: true });
    const data = { title: `My ${SITE_NAME} creation`, text: `I built “${pz.name}” at ${SITE_NAME}. Build your own!`, url };
    try {
      if (navigator.share) { navigator.share(data).catch(() => {}); return; }
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).then(
          () => this.toast('Link copied! Send it to a hungry friend.'),
          () => this.toast('Couldn’t copy the link automatically.'),
        );
        return;
      }
    } catch { /* fall through */ }
    this.toast('Sharing isn’t available in this browser.');
  };
}
