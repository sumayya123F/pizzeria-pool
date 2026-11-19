import { submitOrder } from '../api/order';
import { DRINK_BY, MAX_PER_DRINK } from '../data/drinks';
import { MAX_PER_SIDE, SIDE_BY } from '../data/sides';
import { CANDY_PATIENCE, CANDY_TIP, GIFT_TIP, cartTotal, MARKET_BY, PACK_SIZE, packPrice, perks, START_STOCK, START_SUPPLY, SUPPLY_IDS, sideSupply, supplyUse, type Cart, type SupplyId } from '../game/market';
import { coinsFor, CUSTOMERS_PER_SHIFT, generateTicket, gradeOrder, replyTo, type OrderKind, type Question, type Ticket } from '../game/shop';
import { CHEESE_BY, CRUST_BY, ING, ING_BY, PRESETS, RT, SAUCE_BY, SIZE_BY } from '../data/ingredients';
import { badgesOf, genName } from '../lib/combos';
import { calculateTotals, portionsOf } from '../lib/pricing';
import { clampUnit, makePortion, uid, type Pt } from '../lib/scatter';
import {
  HINT_KEY, STORE_KEY, decodeShare, defaultForm, defaultPizza, encodeShare, loadSaved, lsDel, lsGet, lsSet, timeSlots, validate,
} from '../lib/storage';
import { fmt, r2, rnd3 } from '../lib/svg';
import type { CheckoutForm, OrderPayload, Pizza, PlacedPiece } from '../lib/types';

export const SITE_NAME = 'Pizzeria Pool';
export const MAX_PORTIONS = 3;
export const MAX_TOPPINGS = 10;
export const MAX_QTY = 10;
const CONFETTI_COLORS = ['#E63B2E', '#FFC94A', '#2F8F46', '#D9A066', '#FFFFFF', '#8B5A2B'];

export interface DragState { id: string; x: number; y: number; over: boolean; back: boolean }
export interface PieceDrag { pid: string; x: number; y: number; out: boolean }
export interface Confetto { key: string; left: number; bg: string; delay: number; w: number }
export interface Order { id: string; at: Date; step: number; payload: OrderPayload }

export interface ServeResult { ticket: Ticket; stars: number; pay: number; tip: number; walkedOut: boolean }
export interface ShopState {
  day: number;
  /** queue[0] is the customer you are serving now */
  queue: Ticket[];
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
  reaction: null | { mood: 'happy' | 'ok' | 'upset'; text: string; pay: number; tip: number; kind: OrderKind; collected: boolean };
  over: boolean;
}
const SHOP_BEST_KEY = 'pp-shop-best';
/** the day you reached in the shop game */
export const DAY_KEY = 'pp-shop-day';
const SHOP_EARNED_KEY = 'pp-shop-earned';
const WALLET_KEY = 'pp-shop-wallet';
const OWNED_KEY = 'pp-shop-owned';
const STOCK_KEY = 'pp-shop-stock';
const CANDY_KEY = 'pp-shop-candies';
const SUPPLY_KEY = 'pp-shop-supplies';
const FIRST_ORDER_KEY = 'pp-ordered-before';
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
  /** the trip to the market: driving there, shopping, driving back */
  trip: null | 'there' | 'market' | 'back';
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
  /** candies bought at the market, to give waiting customers */
  candies: number;
  checkout: null | 'review' | 'done';
  form: CheckoutForm;
  touched: Partial<Record<Field, boolean>>;
  submitted: boolean;
  submitting: boolean;
  submitError: string;
  slots: { value: string; label: string }[];
  order: Order | null;
}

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
  private ac?: AudioContext;

  constructor() {
    const saved = loadSaved();
    const pizza = saved || defaultPizza();
    this.lastTotal = totalOf(pizza);
    this.state = {
      pizza, past: [], future: [], drag: null, pdrag: null, poofs: [], confetti: [], badge: '', toast: '', announce: '',
      spread: false, bump: false, bumped: false, shownTotal: this.lastTotal, hintSeen: lsGet(HINT_KEY) === '1',
      soundOn: false, menuOpen: false, sheetOpen: false, confirmClear: false, drinksOpen: false, sidesOpen: false, online: navigator.onLine, shop: null, shopBest: Number(lsGet(SHOP_BEST_KEY)) || 0, shopEarned: Number(lsGet(SHOP_EARNED_KEY)) || 0, registerOpen: false, firstOrder: !lsGet(FIRST_ORDER_KEY),
      wallet: Number(lsGet(WALLET_KEY) ?? lsGet(SHOP_EARNED_KEY)) || 0, owned: loadOwned(), trip: null,
      marketPhase: 'aisles', cart: {}, shopperAt: '', scanned: 0, lastReceipt: null, stock: loadStock(), supplies: loadSupplies(), candies: Number(lsGet(CANDY_KEY)) || 0, checkout: null, form: defaultForm(),
      touched: {}, submitted: false, submitting: false, submitError: '', slots: [], order: null,
    };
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
  }
  private onOnline = () => {
    this.setState({ online: true, submitError: '' });
    this.toast('You’re back online. Ordering works again.');
  };
  private onOffline = () => {
    this.setState({ online: false });
    this.toast('You’re offline. Keep building, your pizza is saved.');
  };
  unmount() {
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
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
  sfx(kind: 'plop' | 'whoosh' | 'ding') {
    if (!this.state.soundOn) return;
    try {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!C) return;
      if (!this.ac) this.ac = new C();
      const ac = this.ac;
      const t = ac.currentTime;
      const tone = (type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at: number) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = type;
        o.frequency.setValueAtTime(f0, t + at);
        o.frequency.exponentialRampToValueAtTime(f1, t + at + dur);
        g.gain.setValueAtTime(vol, t + at);
        g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur);
        o.connect(g);
        g.connect(ac.destination);
        o.start(t + at);
        o.stop(t + at + dur + 0.02);
      };
      if (kind === 'plop') tone('sine', 520, 160, 0.14, 0.25, 0);
      if (kind === 'whoosh') tone('triangle', 900, 120, 0.22, 0.12, 0);
      if (kind === 'ding') { tone('sine', 880, 870, 0.6, 0.2, 0); tone('sine', 1320, 1300, 0.5, 0.12, 0.08); }
    } catch { /* audio unavailable */ }
  }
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
    if (!s.past.length) return;
    const prev = s.past[s.past.length - 1];
    this.setState({ pizza: prev, past: s.past.slice(0, -1), future: [s.pizza, ...s.future] });
    this.say(`Undone. Total ${fmt(totalOf(prev))}.`);
    this.sfx('whoosh');
  };
  redo = () => {
    const s = this.state;
    if (!s.future.length) return;
    const next = s.future[0];
    this.setState({ pizza: next, past: s.past.concat([s.pizza]), future: s.future.slice(1) });
    this.say(`Redone. Total ${fmt(totalOf(next))}.`);
    this.sfx('plop');
  };

  /* ---------- pizza actions ---------- */
  addPortion(id: string, point: Pt | null, quiet = false): boolean {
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
    if (fresh) this.celebrate(fresh.label);
    this.markHintSeen();
    return true;
  }
  tapIngredient(id: string) {
    if (this.suppressClick) return;
    this.addPortion(id, null);
  }
  removePortions(portionIds: string[], label: string) {
    const pz = this.state.pizza;
    const next = { ...pz, pieces: pz.pieces.filter((p) => !portionIds.includes(p.portionId)) };
    this.commit(next);
    this.sfx('whoosh');
    this.say(`Removed ${label}. Total ${fmt(totalOf(next))}.`);
  }
  setBase<K extends 'size' | 'crust' | 'sauce' | 'cheese'>(key: K, val: Pizza[K]) {
    const pz = this.state.pizza;
    if (pz[key] === val) return;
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
    const rnd = Math.random;
    const pk = perks(this.state.owned);
    const queue = Array.from({ length: CUSTOMERS_PER_SHIFT }, (_, i) => {
      const t = generateTicket(day, rnd, uid('tk' + i));
      // upgrades from the market: a brick oven and a bench keep customers happy for longer
      return { ...t, patience: Math.round(t.patience * pk.patienceMult + (t.kind === 'counter' ? pk.counterBonus : 0)) };
    });
    this.setState({
      shop: { day, queue, results: [], coins: 0, patienceLeft: queue[0].patience, asked: [], chat: [], pending: null, sweetened: false, gifted: false, reaction: null, over: false },
      pizza: { ...defaultPizza() }, past: [], future: [], confirmClear: false, sheetOpen: false,
    });
    clearInterval(this.shopTimer);
    this.shopTimer = setInterval(this.shopTick, 250);
    this.scrollToId('build');
    this.say(`Shop open! Day ${day}. ${queue[0].name} is at the front: ${queue.length} customers today.`);
  };
  exitShop = () => {
    clearInterval(this.shopTimer);
    this.setState({ shop: null, pizza: defaultPizza(), past: [], future: [] });
    this.say('Shop closed.');
  };
  private shopTick = () => {
    const sh = this.state.shop;
    // the clock pauses while a reaction shows, a dialog is open or the tab is hidden
    if (!sh || sh.over || sh.reaction || this.state.checkout || this.state.registerOpen || document.hidden) return;
    const left = Math.max(0, sh.patienceLeft - 0.25);
    if (left > 0) { this.setState({ shop: { ...sh, patienceLeft: left } }); return; }
    const t = sh.queue[0];
    this.finishCustomer({ ticket: t, stars: 0, pay: 0, tip: 0, walkedOut: true }, 'upset', `${t.name} got tired of waiting and left.`);
  };
  /** Say something to the customer at the front (typed by the player). Questions cost a little patience. */
  talk = (message: string) => {
    const sh = this.state.shop;
    const text = message.trim().slice(0, 200);
    if (!sh || sh.over || sh.reaction || !text) return;
    const t = sh.queue[0];
    const r = replyTo(t, text, sh.asked);
    const asked = [...new Set([...sh.asked, ...r.learned])];
    const patienceLeft = Math.max(1, sh.patienceLeft - r.cost);
    const chat = [...sh.chat, { from: 'you' as const, text }, { from: 'them' as const, text: r.text }].slice(-8);
    this.setState({ shop: { ...sh, asked, chat, patienceLeft } });
    this.say(`${t.name}: ${r.text}`);
  };
  /** Hand over what you built to the customer at the front. */
  serve = () => {
    const sh = this.state.shop;
    if (!sh || sh.over || sh.reaction) return;
    const t = sh.queue[0];
    const g = gradeOrder(this.state.pizza, t, sh.asked);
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
    const coins = coinsFor(t, g.stars, sh.patienceLeft / t.patience, perks(this.state.owned));
    const pay = coins.pay;
    // a candy earlier makes a happy customer tip a little more
    // a candy earlier, or a welcome gift bag for a first-timer, makes happy customers tip more
    const tip = r2(coins.tip + (sh.sweetened && g.stars >= 2 ? CANDY_TIP : 0) + (t.firstVisit && sh.gifted && g.stars >= 1 ? GIFT_TIP : 0));
    const done = { counter: 'Here you go!', pickup: 'Bagged up for pickup.', delivery: 'Out for delivery!' }[t.kind];
    const giftLine = t.firstVisit ? (sh.gifted ? ' “A gift bag for me? I’ll definitely come back!”' : ' (You forgot their welcome gift bag.)') : '';
    const said0 = g.stars === 3 ? `“Perfect, grazie!”` : g.stars === 2 ? `“Almost! ${g.mistake}”` : g.stars === 1 ? `“Hmm. ${g.mistake}”` : `“That’s not what I ordered! ${g.mistake}”`;
    const said = said0 + giftLine;
    const mood = g.stars >= 2 ? 'happy' : g.stars === 1 ? 'ok' : 'upset';
    const res = { ticket: t, stars: g.stars, pay, tip, walkedOut: false };
    this.sfx(g.stars >= 2 ? 'ding' : 'whoosh');
    if (g.stars === 3) this.celebrate('');
    if (pay + tip === 0) {
      this.finishCustomer(res, mood, `${done} ${said} ${t.name} won’t pay for this one.`);
      return;
    }
    // the customer puts their money on the counter; you collect it
    const how = t.pays === 'cash' ? 'hands you cash' : 'taps their card';
    const where = t.kind === 'delivery' ? ' The driver brings back the money.' : t.kind === 'pickup' ? ` ${t.name} picks it up and pays.` : '';
    this.setState({ shop: { ...sh, pending: res, reaction: { mood, text: `${done} ${said}${where}`, pay, tip, kind: t.kind, collected: false } } });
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
    this.setState({
      shopEarned,
      wallet,
      shop: { ...sh, coins: r2(sh.coins + total), results: [...sh.results, res], pending: null, reaction: { ...sh.reaction, collected: true } },
    });
    this.sfx('ding');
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
    this.setState({ trip: 'there', registerOpen: false, shop: null, shopBest: Math.max(this.state.shopBest, sh?.coins ?? 0), cart: {}, marketPhase: 'aisles', shopperAt: '', scanned: 0, lastReceipt: null });
    this.say(`Restaurant closed. Driving to the market with ${fmt(this.state.wallet)}.`);
    this.later('trip', () => {
      this.setState({ trip: 'market' });
      this.say(`You’re at the market. You have ${fmt(this.state.wallet)} to spend.`);
    }, this.reduced() ? 300 : 2800);
  };
  /** Price of one trolley line (a topping pack or a market item). */
  priceOf = (key: string) => {
    const [kind, id] = key.split(':');
    return kind === 'ing' ? packPrice(ING_BY[id]?.price ?? 0) : MARKET_BY[id]?.price ?? 0;
  };
  /** Give the waiting customer a candy: more patience, and a bigger tip if the pizza's good. */
  giveCandy = () => {
    const sh = this.state.shop;
    if (!sh || sh.over || sh.reaction) return;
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
    if (!sh || sh.over || sh.reaction || sh.gifted) return;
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
    const sweet = kind === 'item' && !!(MARKET_BY[id]?.candies || MARKET_BY[id]?.supply); // sweets and supplies can be bought again and again
    if (kind === 'item' && !sweet && (owned.includes(id) || cart[key])) {
      this.toast(owned.includes(id) ? `You already own the ${MARKET_BY[id].name.toLowerCase()}.` : 'That’s already in your trolley.');
      return;
    }
    if ((cart[key] ?? 0) >= 10) { this.toast('Your trolley can’t fit any more of those!'); return; }
    this.setState({ cart: { ...cart, [key]: (cart[key] ?? 0) + 1 }, shopperAt: key });
    this.sfx('plop');
    const name = kind === 'ing' ? `${ING_BY[id].name} (pack of ${PACK_SIZE})` : MARKET_BY[id].name;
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
    this.setState({ wallet: nextWallet, owned: nextOwned, stock: nextStock, supplies: nextSupplies, candies, cart: {}, marketPhase: 'paid', lastReceipt: { cart, total } });
    this.sfx('ding');
    this.say(`Paid ${fmt(total)}. ${fmt(nextWallet)} left in your wallet.`);
  };
  /** Drive back and open the restaurant for the next day. */
  driveBack = () => {
    this.setState({ trip: 'back' });
    this.say('Driving back to Pizzeria Pool.');
    this.later('trip', () => {
      document.body.style.overflow = '';
      this.setState({ trip: null });
      this.startShift(this.tripDay);
    }, this.reduced() ? 300 : 2800);
  };
  private finishCustomer(res: ServeResult, mood: 'happy' | 'ok' | 'upset', text: string) {
    const sh = this.state.shop!;
    this.setState({ shop: { ...sh, results: [...sh.results, res], pending: null, reaction: { mood, text, pay: 0, tip: 0, kind: res.ticket.kind, collected: true } } });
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
      this.say(`Shift over! You earned ${fmt(sh.coins)}.`);
      return;
    }
    this.setState({ shop: { ...sh, queue, reaction: null, asked: [], chat: [], pending: null, sweetened: false, gifted: false, patienceLeft: queue[0].patience }, pizza: { ...defaultPizza() }, past: [], future: [] });
    this.say(`Next: ${queue[0].name}, ${queue[0].kind === 'counter' ? 'at the counter' : queue[0].kind + ' order'}.`);
  }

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
    this.setSide(id, had + 1);
    if (had < MAX_PER_SIDE) { this.toast(`Added ${d.name}. Yum!`); this.sfx('plop'); }
  }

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
    this.setState({ pizza: defaultPizza(), past: [], future: [], checkout: null, order: null, form: defaultForm(), touched: {}, submitted: false, submitError: '' });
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
        this.setState({ submitting: false, checkout: 'done', order: { id: res.orderId, at, step: 0, payload } });
        this.sfx('ding');
        this.celebrate('');
        this.say(`Order placed! Order number ${res.orderId}.`);
        clearInterval(this.trackTimer);
        this.trackTimer = setInterval(() => {
          this.setState((s) => {
            if (!s.order || s.order.step >= 3) { clearInterval(this.trackTimer); return null; }
            return { order: { ...s.order, step: s.order.step + 1 } };
          });
        }, 6000);
        setTimeout(() => document.getElementById('dlg-title')?.focus(), 60);
      })
      .catch(() => this.setState({ submitting: false, submitError: 'Our oven hiccupped, please try again.' }));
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
