// Bakery Bay: a cosy seaside bakery you run for a day. Loaded on its own (React.lazy) when you pick it on the
// title screen. The rules live in day.ts (and the scoring in skills.ts); this file draws the shop and
// turns taps into actions.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BusinessBridge } from '../businesses';
import { Customer } from '../components/shop/Customer';
import { DeliveryDrive, preloadDrive3D } from '../components/drive/DeliveryDrive';
import { HOUSE_BY, leaveFrom, pickHouse, stopById } from '../game/drive';
import { fmt, seeded } from '../lib/svg';
import type { Sfx } from '../lib/sound';
import { BakeIcon, PatienceRing, Rosa, SeaView, Tray } from './art';
import { finishDay, stickerCtx, type DayEnd } from './career';
import { CHALLENGE_BY, betterScore, challengeOver, challengeScore, challengeStars, startChallenge, type ChallengeId } from './challenges';
import { ChoreModal } from './Chores';
import {
  CLOSE, GRIMY, OPEN, PREP_START, REGULARS, RUSH_END, WEDDING_TIERS, askUsual, bagAdd, bagRemove, benchOf, binBatch, birthdayToday, cakeSpecText, canPack, cantStart, clockText, deliver, deliveriesToday,
  doChore, finishStep, handCake, isFresh, makeCakeSpec, nameToday, nextStation, ovenIn, ovenOut, pack, proofIn, proofOut, serveFront, setTemp, sorry, startBatch, startDay,
  takeOrder, tick, unitPrice, wantsText, type Batch, type Chore, type DayEvent, type DayState, type Sale, type Shopper, type Special,
} from './day';
import { Book, ChallengeEnd, ChallengeList, DecorScene, DecorShop, LevelBar, LevelUp, PantryPanel, ReviewsBoard, SeasonFx, StickerToast, TodayBoard, awningStyle, Confetti } from './Hub';
import { EVENTS, SEASONS, XP, benchMax, dailySpecial, eventOn, levelOf, newStickers, seasonOf, storyLine, unlocksAt, type Sticker } from './progress';
import { BakeryMark } from './Mark';
import {
  FLAVOURS, FROSTINGS, PRODUCTS, STATION_NAMES, TEMPS, TOPPINGS, UPGRADES, newOn, productsOn,
  type ProductId, type StationId, type TempId,
} from './recipes';
import { loadSave, writeSave, type BakerySave } from './save';
import { BURNT, COLLAPSE, GOLDEN, PROVED, bakeState, proofWord, qualityStars } from './skills';
import { DecorateStation, FillStation, GlazeStation, MixStation, ShapeStation, type StationResult } from './Stations';
import { carFor } from '../state/garage';
import './bakery.css';
import './depth.css';

type HandStation = Exclude<StationId, 'oven' | 'proof'>;
interface Toast { id: number; text: string; tone?: 'good' | 'bad' | 'info' }
interface Reaction { name: string; look: Shopper['look']; text: string; mood: 'happy' | 'ok' | 'upset'; stars: number; money: number; key: number }

const BAKERY_STOP = () => stopById('shop:Bakery');
const Stars = ({ n, of = 3 }: { n: number; of?: number }) => (
  <span className="bb-stars" aria-label={`${n} of ${of} stars`}>{Array.from({ length: of }, (_, i) => <span key={i} className={i < n ? 'on' : ''}>★</span>)}</span>
);
/** A face's mood from how much patience is left. */
const moodOf = (f: number): 'happy' | 'waiting' | 'ok' | 'upset' => (f > 0.7 ? 'happy' : f > 0.4 ? 'waiting' : f > 0.2 ? 'ok' : 'upset');
type Screen = 'intro' | 'day' | 'results' | 'book' | 'challenges' | 'cend';
interface Run { id: ChallengeId; seed: number; daily?: string }

export default function BakeryBay({ onExit, wallet, earn, spend, sfx: bridgeSfx, reduced, start }: BusinessBridge) {
  const [save, setSave] = useState<BakerySave>(loadSave);
  const saveRef = useRef(save);
  const [day, setDay] = useState<DayState | null>(null);
  const dayRef = useRef<DayState | null>(null);
  const [screen, setScreen] = useState<Screen>(start === 'challenges' ? 'challenges' : 'intro');
  const [tab, setTab] = useState<'counter' | 'kitchen'>('counter');
  const [station, setStation] = useState<{ id: string; kind: HandStation } | null>(null);
  const [chore, setChore] = useState<Chore | null>(null);
  const [driving, setDriving] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [rosa, setRosa] = useState('');
  const [result, setResult] = useState<(DayEnd & { sales: Sale[] }) | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [sticker, setSticker] = useState<Sticker | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const runRef = useRef<Run | null>(null);
  const [cend, setCend] = useState<{ score: number; best: number; newBest: boolean; xp: number } | null>(null);
  /** a burst of confetti (its key) after a perfect order */
  const [party, setParty] = useState(0);
  const speed = useRef(1);
  const all = useRef(false);
  const forceBirthday = useRef(false);
  const forceEvent = useRef<string | null>(null);
  const sfx = bridgeSfx;
  const level = levelOf(save.xp);

  const update = useCallback((fn: (d: DayState) => DayState) => {
    const d = dayRef.current;
    if (!d) return;
    const next = fn(d);
    if (next === d) return;
    dayRef.current = next;
    setDay(next);
  }, []);
  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = Math.random();
    setToasts((t) => [...t.slice(-1), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3000);
  }, []);
  const persist = useCallback((n: BakerySave) => { saveRef.current = n; setSave(n); writeSave(n); }, []);
  const pay = useCallback((sale: Sale) => {
    const total = sale.pay + sale.tip;
    if (total > 0) { earn(total); sfx('chaching'); }
  }, [earn, sfx]);

  /* ----- start the day ----- */
  const begin = () => {
    const rnd = Math.random;
    const lv = levelOf(save.xp);
    const birthday = forceBirthday.current || birthdayToday(save.day, save.lastBirthday, rnd);
    const ev = forceEvent.current && forceEvent.current in EVENTS ? EVENTS[forceEvent.current as keyof typeof EVENTS] : eventOn(save.day, lv);
    const menuNow = startDay(save.day, seeded(1), { all: all.current }).menu;
    const d = startDay(save.day, rnd, {
      upgrades: save.upgrades, hearts: save.hearts, known: save.known, birthday: birthday && ev?.id !== 'wedding', deliveries: deliveriesToday(save.day, rnd), house: pickHouse, all: all.current,
      level: lv, special: dailySpecial(save.day, menuNow), season: seasonOf(save.day), event: ev?.id ?? null, decor: Object.values(save.decor.placed), pantry: { ...save.pantry },
    });
    runRef.current = null;
    setRun(null);
    dayRef.current = d;
    setDay(d);
    setScreen('day');
    setTab('kitchen');
    setResult(null);
    setRosa(save.day === 1 ? 'It’s 5:30, the doors open at 7. I baked a few trays overnight. Start a batch of croissants: tap them under “Bake something”.'
      : ev ? `${ev.emoji} ${ev.name}! ${ev.desc}` : `Day ${save.day}! Let’s get some trays in the oven before the morning rush.`);
    sfx('start');
  };
  const playChallenge = (id: ChallengeId, seed: number, daily?: string) => {
    const d = startChallenge(id, seed);
    const r = { id, seed, daily };
    runRef.current = r;
    setRun(r);
    dayRef.current = d;
    setDay(d);
    setScreen('day');
    setTab(id === 'speed' || id === 'oven' || id === 'wedding' ? 'kitchen' : 'counter');
    setCend(null);
    setRosa(`${CHALLENGE_BY[id].emoji} ${CHALLENGE_BY[id].goal}`);
    sfx('start');
  };

  /* ----- XP, levels and stickers as you play ----- */
  const award = useCallback((got: Sticker[]) => {
    if (!got.length) return;
    const s = saveRef.current;
    persist({ ...s, stickers: [...s.stickers, ...got.map((x) => x.id)], xp: s.xp + got.length * XP.sticker });
    setSticker(got[0]);
    sfx('fanfare');
    window.setTimeout(() => setSticker((x) => (x?.id === got[0].id ? null : x)), 3200);
  }, [persist, sfx]);
  const dayXp = day?.xp ?? 0;
  useEffect(() => {
    const d = dayRef.current;
    if (!d || screen !== 'day' || runRef.current) return;
    const s = saveRef.current;
    const lv = levelOf(s.xp + d.xp);
    if (lv > s.seenLevel) { persist({ ...s, seenLevel: lv }); setLevelUp(lv); sfx('levelup'); }
    award(newStickers(saveRef.current.stickers, stickerCtx(saveRef.current, d)));
  }, [dayXp, day?.stats, screen, persist, sfx, award]);

  /* ----- the clock ----- */
  const onEvents = useCallback((ev: DayEvent[]) => {
    for (const e of ev) {
      switch (e.kind) {
        case 'open': sfx('bell'); toast('☀️ Doors open! Here comes the morning rush.'); setRosa('The rush! Folk want bread and croissants, quick. Tap what they want in the case.'); break;
        case 'rush-over': toast('🌤️ The rush is over. Afternoons are for cakes and treats.'); setRosa('Phew! Afternoon folk want cakes, cupcakes and cookies. Bake some!'); break;
        case 'closing': toast('⏰ Half an hour to closing time!'); break;
        case 'arrive': sfx('bell'); if (e.regular) toast(`👋 ${e.name}, a regular, came in!`); break;
        case 'walkout': sfx('aww'); toast(`😞 ${e.name} got tired of waiting and left.`, 'bad'); break;
        case 'pickup': sfx('fanfare'); toast(`🎂 ${e.name} ${e.name.includes('&') ? 'are' : 'is'} here to collect the cake!`); break;
        case 'phone': sfx('ding'); toast(`📞 Delivery order from ${e.special.name}: ${wantsText(e.special.wants)}, by ${clockText(e.special.due)}.`); setRosa('A delivery! When the case has everything, pack the basket on the orders board and drive it over.'); break;
        case 'golden': sfx('timer'); toast(`🔥 The ${PRODUCTS[e.product].plural} are golden! Take them out.`, 'good'); break;
        case 'dark': sfx('alarm'); toast(`⚠️ The ${PRODUCTS[e.product].plural} are going dark!`, 'bad'); break;
        case 'burnt': sfx('alarm'); toast(`💨 Oh no, the ${PRODUCTS[e.product].plural} are burning!`, 'bad'); break;
        case 'proved': sfx('pop'); toast(`🫧 The ${PRODUCTS[e.product].name.toLowerCase()} dough has doubled. Time for the oven!`, 'good'); break;
        case 'collapsed': sfx('aww'); toast(`🫠 The ${PRODUCTS[e.product].name.toLowerCase()} dough over-proved and sank.`, 'bad'); break;
        case 'missed': toast(e.special.kind === 'delivery' ? `📦 ${e.special.name}’s delivery never went out.` : `🎂 ${e.special.name}’s cake was never collected.`, 'bad'); break;
        case 'spill': sfx('bump'); toast('🌾 A sack of flour split all over the floor! Sweep it up.', 'bad'); setRosa('Flour everywhere! Folk slip and grumble. Sweep it up when you can (the 🧹 button).'); break;
        case 'jam': sfx('alarm'); toast('🔧 The mixer has jammed! Fix it before you can mix again.', 'bad'); setRosa('Clunk! The mixer’s jammed. Tap “Fix the mixer” in the kitchen.'); break;
        case 'closed': break;
      }
    }
  }, [sfx, toast]);

  const closeDay = useCallback(() => {
    const d = dayRef.current;
    if (!d) return;
    const r = runRef.current;
    setStation(null);
    setChore(null);
    if (r) {
      const c = CHALLENGE_BY[r.id];
      const score = challengeScore(r.id, d);
      const stars = challengeStars(c, score);
      const s = saveRef.current;
      const old = s.challenges[r.id];
      const newBest = !old || betterScore(c, score, old.best);
      const best = newBest ? score : old.best;
      const xp = XP.challenge(stars) + Math.floor(d.xp / 2);
      const next: BakerySave = { ...s, xp: s.xp + xp, challenges: { ...s.challenges, [r.id]: { best, stars: Math.max(stars, old?.stars ?? 0) } }, daily: r.daily ? { ...s.daily, [r.daily]: Math.max(stars, s.daily[r.daily] ?? 0) } : s.daily };
      const got = newStickers(next.stickers, stickerCtx(next));
      persist({ ...next, stickers: [...next.stickers, ...got.map((x) => x.id)], xp: next.xp + got.length * XP.sticker });
      if (got.length) { setSticker(got[0]); window.setTimeout(() => setSticker(null), 3200); }
      const lv = levelOf(next.xp);
      if (lv > s.seenLevel) { persist({ ...saveRef.current, seenLevel: lv }); setLevelUp(lv); }
      setCend({ score, best, newBest: newBest && score > 0, xp });
      setScreen('cend');
      sfx(stars >= 2 ? 'cheer' : 'fanfare');
      return;
    }
    const end = finishDay(saveRef.current, d, Math.random);
    // wasted ingredients are paid for; Rosa pays a bonus for a careful day
    if (end.sum.losses > 0) spend(Math.min(end.sum.losses, wallet + end.sum.total), 'wasted ingredients');
    if (end.care > 0) earn(end.care);
    const lv = end.levelTo;
    const seen = end.save.seenLevel;
    persist({ ...end.save, seenLevel: Math.max(seen, lv) });
    if (lv > seen) { setLevelUp(lv); sfx('levelup'); }
    if (end.stickers.length) { setSticker(end.stickers[0]); window.setTimeout(() => setSticker(null), 3200); }
    setResult({ ...end, sales: d.sales });
    setScreen('results');
    sfx(end.stars >= 3 ? 'cheer' : 'fanfare');
  }, [persist, sfx, spend, earn, wallet]);

  const paused = screen !== 'day' || !!driving || leaving || !!chore || levelUp !== null;
  useEffect(() => {
    if (paused) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = document.hidden ? 0 : Math.min(0.5, (now - last) / 1000) * speed.current;
      last = now;
      const d = dayRef.current;
      if (!d || !dt) return;
      const r = tick(d, dt);
      dayRef.current = r.d;
      setDay(r.d);
      if (r.ev.length) onEvents(r.ev);
      const ch = runRef.current;
      if (r.d.phase === 'closed' || (ch && challengeOver(ch.id, r.d))) closeDay();
    }, 200);
    return () => window.clearInterval(id);
  }, [paused, onEvents, closeDay]);

  // a delivery is packed: start fetching the 3D town now so the drive starts at once
  const packedOne = day?.specials.some((x) => x.status === 'packed');
  useEffect(() => { if (packedOne) preloadDrive3D().catch(() => {}); }, [packedOne]);

  /* ----- dev-only hooks for browser checks (stripped from real builds) ----- */
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __bakery?: unknown };
    w.__bakery = {
      get day() { return dayRef.current; },
      get save() { return saveRef.current; },
      speed: (x: number) => { speed.current = x; },
      unlockAll: () => { all.current = true; update((d) => ({ ...d, menu: productsOn(d.day, true) })); },
      forceBirthday: () => { forceBirthday.current = true; },
      forceEvent: (e: string) => { forceEvent.current = e; },
      xp: (n: number) => update((d) => ({ ...d, xp: d.xp + n })),
      chore: (k: 'spill' | 'jam') => update((d) => ({ ...d, chorePlan: [{ at: d.clock, kind: k }, ...d.chorePlan] })),
      grime: () => update((d) => ({ ...d, chores: { ...d.chores, grime: GRIMY }, stats: { ...d.stats, choresNeeded: d.stats.choresNeeded + 1 } })),
      regularNow: (id = 'finn') => update((d) => {
        const r = REGULARS.find((x) => x.id === id) ?? REGULARS[0];
        const sh: Shopper = { id: 'devr' + d.nextId, name: r.name, look: r.look, kind: 'regular', wants: r.usual.map((w) => ({ ...w })), patience: 90, left: 90, fresh: false, regular: r.id, line: `${r.hello} The usual, please!` };
        return { ...d, nextId: d.nextId + 1, queue: [sh, ...d.queue] };
      }),
      birthdayNow: (dueIn = 30) => update((d) => {
        const cake = makeCakeSpec(Math.random, d.upgrades);
        const id = 'devb' + d.nextId;
        const sp: Special = { id, kind: 'birthday', name: 'Auntie Bea', look: { skin: '#C98E62', hair: '#B23A2A', hairStyle: 3, shirt: '#8E4FA3' }, due: Math.min(CLOSE - 5, d.clock + dueIn), wants: [{ product: 'cake', n: 1 }], cake, status: 'waiting' };
        const shopper: Shopper = { id: id + 'c', name: sp.name, look: sp.look, kind: 'birthday', wants: [], patience: 110, left: 110, fresh: false, orderId: id, line: `It’s ${cake.name}’s birthday! Could you make ${cakeSpecText(cake)}? I’ll collect it at ${clockText(sp.due)}.` };
        return { ...d, nextId: d.nextId + 1, queue: [shopper, ...d.queue], specials: [...d.specials, sp] };
      }),
      deliveryNow: () => update((d) => {
        const sp: Special = { id: 'devd' + d.nextId, kind: 'delivery', name: 'Skip', look: { skin: '#F5D0B0', hair: '#2B2118', hairStyle: 0, shirt: '#2A8C88' }, due: Math.min(CLOSE - 5, d.clock + 90), wants: [{ product: 'croissant', n: 2 }, { product: 'loaf', n: 1 }], houseId: pickHouse(Math.random), status: 'open' };
        return { ...d, nextId: d.nextId + 1, specials: [...d.specials, sp] };
      }),
      stock: (p: ProductId, n = 4) => update((d) => ({ ...d, stock: { ...d.stock, [p]: [...d.stock[p], ...Array.from({ length: n }, () => ({ q: 1, at: d.clock }))] } })),
      clock: (m: number) => update((d) => ({ ...d, clock: m })),
      closeNow: () => update((d) => ({ ...d, clock: (d.close ?? CLOSE) - 0.05 })),
    };
    return () => { delete w.__bakery; };
  }, [update]);

  /* ----- actions ----- */
  const open = (id: string) => {
    const d = dayRef.current;
    const b = d?.batches.find((x) => x.id === id);
    if (!b) return;
    const st = nextStation(b);
    if (st === 'oven') { update((x) => ovenIn(x, id)); sfx('sizzle'); toast(`🔥 ${PRODUCTS[b.product].plural} in the oven at ${TEMPS[d!.temp].c}°.`); return; }
    if (st === 'proof') { update((x) => proofIn(x, id)); sfx('whoosh'); toast(`🫧 ${PRODUCTS[b.product].name} dough is proving.`); return; }
    setStation({ id, kind: st as HandStation });
  };
  const bake = (p: ProductId, orderId?: string) => {
    const d = dayRef.current;
    if (!d) return;
    const why = cantStart(d, p);
    if (why) { toast(why, 'bad'); sfx('bump'); if (d.chores.jam) setChore('jam'); return; }
    const r = startBatch(d, p, orderId);
    if (!r) return;
    dayRef.current = r.d;
    setDay(r.d);
    sfx('tap');
    setStation({ id: r.id, kind: 'mix' });
  };
  const stationDone = (r: StationResult) => {
    if (!station) return;
    const d = dayRef.current!;
    const b = d.batches.find((x) => x.id === station.id);
    update((x) => finishStep(x, station.id, r.score, { flavour: r.flavour, layers: r.layers, tint: r.tint, made: r.made, note: r.word }));
    setStation(null);
    if (!b) return;
    const p = PRODUCTS[b.product];
    const next = p.steps[b.step + 1];
    const stars = qualityStars(r.score);
    toast(`${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} ${r.word}${next ? ` Next: ${STATION_NAMES[next].name.toLowerCase()}.` : b.orderId ? ' The cake is ready!' : ` ${p.yield} ${p.yield > 1 ? p.plural : p.name.toLowerCase()} into the case!`}`, stars >= 2 ? 'good' : 'bad');
    if (!next) sfx('cheer');
    setTab('kitchen');
  };
  const takeOut = (slot: number) => {
    const d = dayRef.current;
    if (!d) return;
    const r = ovenOut(d, slot);
    if (!r) return;
    dayRef.current = r.d;
    setDay(r.d);
    const b = d.batches.find((x) => x.id === d.oven[slot])!;
    const p = PRODUCTS[b.product];
    const last = p.steps[p.steps.length - 1] === 'oven';
    sfx(r.burnt ? 'aww' : r.score >= 0.9 ? 'ding' : 'tap');
    toast(r.burnt ? `💨 ${r.word} Into the bin they go (-$2 of ingredients).` : `${r.word}${last ? ` ${p.yield} warm ${p.plural} into the case!` : ` Next: ${STATION_NAMES[p.steps[b.step + 1]].name.toLowerCase()}.`}`, r.burnt ? 'bad' : r.score >= 0.85 ? 'good' : 'info');
    if (r.d.chores.grime === GRIMY) { toast('🧽 The oven glass is grimy: trays will bake unevenly until you scrub it.', 'bad'); setRosa('The oven needs a scrub! Tap “Scrub the oven” in the kitchen.'); }
  };
  const proofTake = (slot: number) => {
    const d = dayRef.current;
    if (!d) return;
    const r = proofOut(d, slot);
    if (!r) return;
    dayRef.current = r.d;
    setDay(r.d);
    sfx(r.score === 1 ? 'ding' : 'tap');
    toast(`${r.word} Now into the oven!`, r.score === 1 ? 'good' : 'info');
  };
  const react = (name: string, look: Shopper['look'], text: string, mood: Reaction['mood'], stars: number, money: number) => {
    setReaction({ name, look, text, mood, stars, money, key: Math.random() });
    window.setTimeout(() => setReaction((r) => (r && r.text === text ? null : r)), reduced ? 2600 : 3200);
  };
  const handOver = () => {
    const d = dayRef.current;
    if (!d) return;
    const front = d.queue[0];
    const r = front?.kind === 'pickup' ? handCake(d) : serveFront(d);
    if (!r || !front) return;
    dayRef.current = r.d;
    setDay(r.d);
    pay(r.sale);
    sfx(r.sale.stars === 3 ? 'cheer' : r.sale.stars >= 2 ? 'ding' : 'aww');
    if (front.kind === 'pickup' && r.sale.stars >= 2) sfx('fanfare');
    if (r.sale.stars === 3 || (front.kind === 'pickup' && r.sale.stars >= 2)) { setParty(Math.random()); window.setTimeout(() => setParty(0), 1800); }
    if (r.d.stats.combo >= 3 && r.sale.stars === 3) toast(`🔥 ${r.d.stats.combo} perfect in a row!`, 'good');
    if (front.critic) toast(r.sale.stars >= 3 ? '🧐 The critic is impressed! Watch for the review.' : '🧐 The critic scribbles something in a notebook…', r.sale.stars >= 3 ? 'good' : 'bad');
    react(front.name, front.look, r.text, r.mood, r.sale.stars, r.sale.pay + r.sale.tip);
  };
  const doDeliver = (id: string, drive: { stars: number; tipMult: number; skipped: boolean }) => {
    const d = dayRef.current;
    setDriving(null);
    if (!d) return;
    const r = deliver(d, id, drive);
    if (!r) return;
    dayRef.current = r.d;
    setDay(r.d);
    pay(r.sale);
    toast(`📦 Delivered to ${r.sale.name}! ${fmt(r.sale.pay + r.sale.tip)}${r.late ? ' (late)' : ''}`, 'good');
    react(r.sale.name, r.sale.look, r.sale.note, r.sale.stars >= 2 ? 'happy' : 'ok', r.sale.stars, r.sale.pay + r.sale.tip);
    setTab('counter');
  };
  const choreDone = () => {
    const k = chore;
    if (!k) return;
    update((x) => doChore(x, k));
    setChore(null);
    sfx('cheer');
    toast(k === 'spill' ? '🧹 Swept clean! +6 XP' : k === 'grime' ? '🧽 The oven sparkles! +6 XP' : '🔧 The mixer whirrs again! +8 XP', 'good');
  };

  const overlays = (
    <>
      {levelUp !== null && <LevelUp level={levelUp} unlocks={unlocksAt(levelUp)} reduced={reduced} onClose={() => setLevelUp(null)} />}
      {sticker && <StickerToast s={sticker} />}
    </>
  );

  /* ----- screens ----- */
  if (screen === 'book') return <>{<Book save={save} onClose={() => setScreen('intro')} />}{overlays}</>;
  if (screen === 'challenges') return <><ChallengeList save={save} onPlay={playChallenge} onClose={() => setScreen('intro')} />{overlays}</>;
  if (screen === 'cend' && cend && run) {
    return <><ChallengeEnd id={run.id} score={cend.score} best={cend.best} daily={run.daily} newBest={cend.newBest} xp={cend.xp} reduced={reduced}
      onAgain={() => playChallenge(run.id, Math.floor(Math.random() * 1e9))} onBack={() => { setRun(null); runRef.current = null; setScreen('challenges'); }} />{overlays}</>;
  }
  if (screen === 'intro' || !day) {
    return <><Intro save={save} level={level} wallet={wallet} onStart={begin} onExit={onExit} persist={persist} spend={spend} sfx={sfx} go={setScreen} />{overlays}</>;
  }
  if (screen === 'results' && result) {
    return <><Results save={save} level={level} wallet={wallet} r={result} persist={persist} spend={spend} sfx={sfx} reduced={reduced} onNext={() => setScreen('intro')} onExit={onExit} />{overlays}</>;
  }

  const d = day;
  const front = d.queue[0];
  const today = d.sales.reduce((t, x) => t + x.pay + x.tip, 0);
  const alerts = d.oven.filter((id) => { const b = id && d.batches.find((x) => x.id === id); return b && b.heat >= GOLDEN[0]; }).length
    + d.proof.filter((id) => { const b = id && d.batches.find((x) => x.id === id); return b && b.rise >= PROVED[0]; }).length
    + (d.chores.jam ? 1 : 0) + (d.chores.grime >= GRIMY ? 1 : 0);
  const stBatch = station ? d.batches.find((x) => x.id === station.id) : undefined;
  const stSp = stBatch?.orderId ? d.specials.find((x) => x.id === stBatch.orderId) : undefined;
  const stSpec = stSp?.cake;
  const drivingSp = driving ? d.specials.find((x) => x.id === driving) : undefined;
  const from = BAKERY_STOP();
  const c = run ? CHALLENGE_BY[run.id] : null;

  return (
    <div className={'bb' + (reduced ? ' bb-reduced' : '')} data-tab={tab} style={awningStyle(save.decor.placed)}>
      <Top d={d} today={today} wallet={wallet} onExit={() => setLeaving(true)} />
      {c && run && <ChallengeHud id={run.id} d={d} daily={run.daily} />}
      {!c && <div className="bb-hud"><LevelBar xp={save.xp + d.xp} compact />{d.stats.combo >= 2 && <span className="bb-combo">🔥 {d.stats.combo} in a row</span>}{d.event && <span className="bb-evtag">{EVENTS[d.event].emoji} {EVENTS[d.event].name}</span>}</div>}
      <div className="bb-tabs" role="tablist" aria-label="Where you are">
        <button type="button" role="tab" aria-selected={tab === 'counter'} className={tab === 'counter' ? 'on' : ''} onClick={() => setTab('counter')}>
          🧺 Counter{d.queue.length > 0 && <span className="bb-badge">{d.queue.length}</span>}
        </button>
        <button type="button" role="tab" aria-selected={tab === 'kitchen'} className={tab === 'kitchen' ? 'on' : ''} onClick={() => setTab('kitchen')}>
          🔥 Kitchen{alerts > 0 && <span className="bb-badge hot">{alerts}</span>}
        </button>
      </div>
      <main className="bb-main">
        <section className="bb-counter" aria-label="The counter">
          <ShopFloor d={d} front={front} reaction={reaction} rosa={rosa} placed={save.decor.placed} visits={save.visits} onSweep={() => setChore('spill')} />
          <CounterDesk d={d} front={front} onHand={handOver} onSorry={() => { update(sorry); sfx('aww'); }} onAsk={() => { update(askUsual); sfx('tap'); }}
            onTakeOrder={() => { update(takeOrder); sfx('ding'); toast('🎂 Birthday order taken! Start the cake from the orders board.', 'good'); setRosa('A birthday cake! Bake it, then decorate it exactly as they asked. It pays very well.'); }}
            onRemove={(i) => { update((x) => bagRemove(x, i)); sfx('tap'); }} />
          {!c && d.special && d.season && <TodayBoard special={d.special} season={d.season} event={d.event ? EVENTS[d.event] : null} priceOf={(p) => unitPrice(d, p)} />}
          <DisplayCase d={d} onPick={(p) => { update((x) => bagAdd(x, p)); sfx('plop'); }} canPick={!!front && (front.kind === 'walkin' || front.kind === 'regular')} />
          <Orders d={d} onBake={(id) => bake('cake', id)} onPack={(id) => { update((x) => pack(x, id)); sfx('ding'); toast('🧺 Basket packed. Off you go!'); }} onDrive={(id) => { setDriving(id); sfx('start'); }} />
        </section>
        <section className="bb-kitchen" aria-label="The kitchen">
          <Upkeep d={d} onChore={setChore} />
          <Recipes d={d} onBake={(p) => bake(p)} />
          <Bench d={d} onGo={open} onBin={(id) => { update((x) => binBatch(x, id)); sfx('bump'); }} />
          <Oven d={d} onTemp={(t: TempId) => { update((x) => setTemp(x, t)); sfx('tap'); }} onOut={takeOut} />
          <Proofer d={d} onOut={proofTake} />
        </section>
      </main>

      {party > 0 && !reduced && <div className="bb-confetti" key={party} aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.05}s`, background: ['#FF6FA8', '#5BC0EB', '#FFD24A', '#7BD394', '#B68CFF'][i % 5] }} />)}</div>}
      <div className="bb-toasts" aria-live="polite">{toasts.map((t) => <p key={t.id} className={'bb-toast ' + (t.tone ?? '')}>{t.text}</p>)}</div>

      {station && stBatch && (
        <div className="bb-station-bd">
          <div className="bb-station" role="dialog" aria-modal="true" aria-label={`${STATION_NAMES[station.kind].name}: ${PRODUCTS[stBatch.product].plural}`}>
            <header className="bb-st-head">
              <span className="bb-st-ic" aria-hidden="true">{STATION_NAMES[station.kind].emoji}</span>
              <div><strong>{STATION_NAMES[station.kind].name}</strong><small>{PRODUCTS[stBatch.product].plural}{stSpec ? (stSp?.kind === 'wedding' ? ` · 💒 tier ${(stSp.tiersMade?.length ?? 0) + 1} for ${stSp.name}` : ` · 🎂 for ${stSpec.name}`) : ''}</small></div>
              <button type="button" className="bb-x" onClick={() => setStation(null)} aria-label="Leave this station (start the step again later)">✕</button>
            </header>
            <Strip d={d} onOut={takeOut} onProof={proofTake} />
            {stSpec && <p className="bb-spec">{stSp?.kind === 'wedding' ? '💒' : '🎂'} The order: {cakeSpecText(stSpec)}.</p>}
            <div className="bb-st-body">
              {station.kind === 'mix' && <MixStation key={stBatch.id + 'm'} batch={stBatch} upgrades={d.upgrades} spec={stSpec} sfx={sfx} onDone={stationDone} />}
              {station.kind === 'shape' && <ShapeStation key={stBatch.id + 's'} batch={stBatch} upgrades={d.upgrades} spec={stSpec} sfx={sfx} onDone={stationDone} />}
              {station.kind === 'decorate' && <DecorateStation key={stBatch.id + 'd'} batch={stBatch} upgrades={d.upgrades} spec={stSpec} sfx={sfx} onDone={stationDone} />}
              {station.kind === 'glaze' && <GlazeStation key={stBatch.id + 'g'} batch={stBatch} upgrades={d.upgrades} sfx={sfx} onDone={stationDone} />}
              {station.kind === 'fill' && <FillStation key={stBatch.id + 'f'} batch={stBatch} upgrades={d.upgrades} sfx={sfx} onDone={stationDone} />}
            </div>
          </div>
        </div>
      )}
      {chore && <ChoreModal kind={chore} sfx={sfx} reduced={reduced} onDone={choreDone} onClose={() => setChore(null)} />}

      {drivingSp && (
        <DeliveryDrive key={drivingSp.id} goods="bakes" customerName={drivingSp.name} houseId={drivingSp.houseId ?? ''} car={carFor('bakery')} reducedMotion={reduced} sfx={sfx}
          from={from ? leaveFrom(from) : undefined} onDone={(r) => doDeliver(drivingSp.id, r)} />
      )}

      {leaving && (
        <div className="bb-confirm-bd">
          <div className="bb-confirm" role="alertdialog" aria-modal="true" aria-labelledby="bb-leave-h">
            <h2 id="bb-leave-h">{c ? 'Stop the challenge?' : 'Close up early?'}</h2>
            <p>{c ? 'This run won’t count.' : `What you’ve earned today stays in your wallet, but the day won’t count and you’ll start Day ${d.day} again next time.`}</p>
            <div className="bb-actions">
              <button type="button" className="bb-btn" onClick={() => setLeaving(false)} autoFocus>Keep baking</button>
              {c ? <button type="button" className="bb-btn alt" onClick={() => { setLeaving(false); setRun(null); runRef.current = null; setScreen('challenges'); }}>Back to challenges</button>
                : <button type="button" className="bb-btn alt" onClick={() => { setLeaving(false); setScreen('intro'); }}>Back to the bakery door</button>}
              <button type="button" className="bb-btn bb-ghost" onClick={onExit}>Title screen</button>
            </div>
          </div>
        </div>
      )}
      {overlays}
    </div>
  );
}

function ChallengeHud({ id, d, daily }: { id: ChallengeId; d: DayState; daily?: string }) {
  const c = CHALLENGE_BY[id];
  const score = id === 'speed' ? Math.max(0, Math.ceil(d.clock - OPEN)) : challengeScore(id, d);
  const left = Math.max(0, (d.close ?? CLOSE) - d.clock);
  return (
    <div className="bb-hud chal" role="status">
      <span><b>{c.emoji} {c.name}</b>{daily ? ' · daily' : ''}</span>
      <span>{id === 'speed' ? `🥐 ${d.baked.croissant ?? 0}/12 · ${score} min` : `${score} ${c.unit}`}</span>
      <span>⏳ {Math.ceil(left)} min left</span>
      {id === 'wedding' && <span>💒 tiers {d.specials[0]?.tiersMade?.length ?? 0}/{WEDDING_TIERS}</span>}
    </div>
  );
}

/** Chores in the kitchen: what needs doing now. */
function Upkeep({ d, onChore }: { d: DayState; onChore: (c: Chore) => void }) {
  const { spill, grime, jam } = d.chores;
  const dirty = grime >= GRIMY;
  if (!spill && !dirty && !jam) return <div className="bb-upkeep calm"><span aria-hidden="true">✨</span> The kitchen is spotless. <small>Oven grime {Math.min(grime, GRIMY)}/{GRIMY}</small></div>;
  return (
    <div className="bb-upkeep" role="group" aria-label="Chores">
      <b>Chores:</b>
      {jam && <button type="button" className="bb-btn sm bb-glow" onClick={() => onChore('jam')}>🔧 Fix the mixer</button>}
      {dirty && <button type="button" className="bb-btn sm" onClick={() => onChore('grime')}>🧽 Scrub the oven</button>}
      {spill && <button type="button" className="bb-btn sm" onClick={() => onChore('spill')}>🧹 Sweep the flour</button>}
    </div>
  );
}

/* ---------- the top bar: day, clock and money ---------- */

function Top({ d, today, wallet, onExit }: { d: DayState; today: number; wallet: number; onExit: () => void }) {
  const span = CLOSE - PREP_START;
  const pc = (m: number) => `${((m - PREP_START) / span) * 100}%`;
  const part = d.phase === 'prep' ? 'Early prep' : d.clock < RUSH_END ? 'Morning rush' : d.clock >= CLOSE - 30 ? 'Closing soon' : 'Afternoon';
  return (
    <header className="bb-top">
      <button type="button" className="bb-back" onClick={onExit} aria-label="Leave the bakery">‹</button>
      <span className="bb-logo"><BakeryMark size={34} /><span>Bakery <b>Bay</b></span></span>
      <div className="bb-clock" aria-label={`Day ${d.day}, ${clockText(d.clock)}, ${part}`}>
        <span className="bb-clock-t"><b>Day {d.day}</b> · {clockText(d.clock)} <em>{part}</em></span>
        <span className="bb-sky" aria-hidden="true">
          <span className="bb-sky-prep" style={{ width: pc(OPEN) }} />
          <span className="bb-sky-rush" style={{ left: pc(OPEN), width: `calc(${pc(RUSH_END)} - ${pc(OPEN)})` }} />
          <span className="bb-sun" style={{ left: pc(d.clock) }}>{d.phase === 'prep' ? '🌅' : '☀️'}</span>
        </span>
      </div>
      <span className="bb-money"><span title="Today">Today <b>{fmt(today)}</b></span><span title="Your wallet">💰 <b>{fmt(wallet)}</b></span></span>
    </header>
  );
}

/* ---------- the counter ---------- */

function ShopFloor({ d, front, reaction, rosa, placed, visits, onSweep }: { d: DayState; front?: Shopper; reaction: Reaction | null; rosa: string; placed: Record<string, string>; visits: Record<string, number>; onSweep: () => void }) {
  const known = (x: Shopper) => !x.regular || d.known.includes(x.regular);
  const bagged = (p: ProductId) => d.bag.filter((b) => b.product === p).length;
  const story = front?.regular ? storyLine(front.regular, visits[front.regular] ?? 0) : '';
  return (
    <div className="bb-floor">
      <SeaView />
      {d.season && <SeasonFx season={d.season} />}
      <div className="bb-awning" aria-hidden="true" />
      <DecorScene placed={placed} />
      {d.chores.spill && <button type="button" className="bb-spill" onClick={onSweep} aria-label="Flour on the floor! Sweep it up"><svg viewBox="0 0 120 30" aria-hidden="true"><path d="M8 18q10-14 30-8q14-10 30 0q20-6 30 4q16 6-6 12q-30 6-60 2q-30-2-24-10z" fill="#FFFDF6" stroke="#E2D6C2" strokeWidth="2" /></svg><span>🧹 Sweep</span></button>}
      <div className="bb-people">
        {reaction && (
          <div className="bb-person front leaving" key={reaction.key}>
            <div className="bb-bubble react" role="status">
              <Stars n={reaction.stars} />
              <p>{reaction.text}</p>
              {reaction.money > 0 && <span className="bb-coin">+{fmt(reaction.money)}</span>}
            </div>
            <Customer look={reaction.look} mood={reaction.mood} size={92} />
            <span className="bb-name">{reaction.name}</span>
          </div>
        )}
        {!reaction && front && (
          <div className="bb-person front" key={front.id}>
            <div className="bb-bubble">
              {(front.critic || front.picky || front.group) && <span className="bb-who">{front.critic ? '🧐 Food critic' : front.picky ? '🎩 Picky customer' : `👨‍👩‍👧 Family of ${(front.group?.length ?? 0) + 1}`}</span>}
              <p>{front.line}</p>
              {story && <p className="bb-story">“{story}”</p>}
              {(front.kind === 'walkin' || front.kind === 'regular') && (
                <ul className="bb-wants">
                  {front.wants.map((w) => {
                    const hidden = !known(front);
                    const have = bagged(w.product);
                    return (
                      <li key={w.product} className={!hidden && have >= w.n ? 'ok' : ''}>
                        {hidden ? <span className="bb-q">?</span> : <BakeIcon id={w.product} size={34} />}
                        <b>{hidden ? '?' : `${Math.min(have, w.n)}/${w.n}`}</b>
                        <span className="vh">{hidden ? 'their usual' : `${PRODUCTS[w.product].plural}: ${have} of ${w.n} in the bag`}</span>
                      </li>
                    );
                  })}
                  {front.fresh && <li className="warm">♨️ warm</li>}
                </ul>
              )}
            </div>
            <span className="bb-group">
              <Customer look={front.look} mood={moodOf(front.left / front.patience)} size={92} />
              {front.group?.map((g, i) => <Customer key={i} look={g} mood={moodOf(front.left / front.patience)} size={56} />)}
            </span>
            <span className="bb-name">{front.name}{front.regular ? ' ♥'.repeat(Math.max(1, Math.min(5, d.hearts[front.regular] ?? 0))) : ''}</span>
            <span className="bb-pat"><PatienceRing frac={front.left / front.patience} /></span>
          </div>
        )}
        {!front && !reaction && (
          <div className="bb-rosa-say">
            <Rosa size={70} />
            <p className="bb-bubble"><strong>Rosa</strong> {rosa || (d.phase === 'prep' ? 'The doors open at 7. Bake while it’s quiet!' : 'Nobody at the counter. Bake something for the case!')}</p>
          </div>
        )}
        <div className="bb-line">
          {d.queue.slice(reaction ? 0 : 1, 5).map((x) => (
            <div key={x.id} className="bb-person small">
              <Customer look={x.look} mood={moodOf(x.left / x.patience)} size={44} />
              {x.group && <span className="bb-tag">+{x.group.length}</span>}
              {x.critic && <span className="bb-tag">🧐</span>}
              <span className="bb-pat"><PatienceRing frac={x.left / x.patience} size={22} /></span>
              {x.kind === 'pickup' && <span className="bb-tag">🎂</span>}
            </div>
          ))}
          {d.arrivals.some((a) => a.shopper && a.at <= d.clock) && <span className="bb-outside">+ more outside</span>}
        </div>
      </div>
      {(rosa && (front || reaction)) && <p className="bb-rosa-line"><Rosa size={30} /><span>{rosa}</span></p>}
    </div>
  );
}

function CounterDesk({ d, front, onHand, onSorry, onAsk, onTakeOrder, onRemove }: {
  d: DayState; front?: Shopper; onHand: () => void; onSorry: () => void; onAsk: () => void; onTakeOrder: () => void; onRemove: (i: number) => void;
}) {
  if (!front) return <div className="bb-desk empty"><p>{d.phase === 'prep' ? `Opening at ${clockText(OPEN)}.` : 'The counter is quiet.'}</p></div>;
  if (front.kind === 'birthday') {
    const sp = d.specials.find((x) => x.id === front.orderId);
    return (
      <div className="bb-desk special">
        <div className="bb-order-card">
          <h3>🎂 Birthday cake order</h3>
          {sp?.cake && <CakeSpecList c={sp.cake} />}
          <p>Collect at <b>{clockText(sp?.due ?? CLOSE)}</b> · pays about <b>{fmt(22 + (sp?.cake?.layers ?? 1) * 4)}</b> + tip</p>
        </div>
        <div className="bb-actions"><button type="button" className="bb-btn big" onClick={onTakeOrder}>✍️ Take the order</button></div>
      </div>
    );
  }
  if (front.kind === 'pickup') {
    const sp = d.specials.find((x) => x.id === front.orderId);
    return (
      <div className="bb-desk special">
        <p>{sp?.status === 'ready' ? `${sp.cake?.name}’s cake is on the order shelf, boxed with a ribbon.` : `The cake isn’t ready yet! ${front.name} will wait a little.`}</p>
        <div className="bb-actions"><button type="button" className="bb-btn big" disabled={sp?.status !== 'ready'} onClick={onHand}>🎁 Hand over the cake</button></div>
      </div>
    );
  }
  const unknown = !!front.regular && !d.known.includes(front.regular);
  return (
    <div className="bb-desk">
      <div className="bb-bag" aria-label="The paper bag">
        <span className="bb-bag-l">Bag</span>
        {d.bag.length === 0 && <span className="bb-bag-hint">{unknown ? 'Ask what their usual is…' : 'Tap what they want in the case ↓'}</span>}
        {d.bag.map((b, i) => (
          <button key={i} type="button" className="bb-bag-item" onClick={() => onRemove(i)} aria-label={`Take the ${PRODUCTS[b.product].name.toLowerCase()} out of the bag`}>
            <BakeIcon id={b.product} tint={b.item.tint} size={36} />
          </button>
        ))}
      </div>
      <div className="bb-actions">
        {unknown && <button type="button" className="bb-btn alt" onClick={onAsk}>“What’s your usual?”</button>}
        <button type="button" className="bb-btn big" disabled={!d.bag.length} onClick={onHand}>🛍️ Hand it over</button>
        <button type="button" className="bb-btn bb-ghost" onClick={onSorry}>Sorry, it’s all gone</button>
      </div>
    </div>
  );
}

const CakeSpecList = ({ c }: { c: NonNullable<Special['cake']> }) => (
  <ul className="bb-spec-list">
    <li><span className="bb-dot" style={{ background: FLAVOURS[c.flavour].sponge }} />{FLAVOURS[c.flavour].name} sponge</li>
    <li>🍰 {c.layers} layer{c.layers > 1 ? 's' : ''}</li>
    <li><span className="bb-dot" style={{ background: FROSTINGS[c.frosting].color }} />{FROSTINGS[c.frosting].name} frosting</li>
    <li>{TOPPINGS[c.topping].emoji} {TOPPINGS[c.topping].name}</li>
    <li>🕯️ {c.candles} candles</li>
    <li>✍️ “{c.name}”</li>
  </ul>
);

function DisplayCase({ d, onPick, canPick }: { d: DayState; onPick: (p: ProductId) => void; canPick: boolean }) {
  return (
    <div className="bb-case">
      <h2 className="bb-h">The display case</h2>
      <div className="bb-case-grid">
        {d.menu.map((p) => {
          const xs = d.stock[p];
          const fresh = xs.filter((x) => isFresh(x, d.clock, d.upgrades)).length;
          const tint = xs.find((x) => x.tint)?.tint;
          const name = nameToday(d, p);
          const tag = d.special === p ? '⭐ Special' : name !== PRODUCTS[p].name && d.season ? `${SEASONS[d.season].emoji} Seasonal` : '';
          return (
            <button key={p} type="button" className={'bb-tile' + (!xs.length ? ' out' : '') + (fresh ? ' fresh' : '') + (tag ? ' star' : '')} disabled={!canPick || !xs.length} onClick={() => onPick(p)}
              aria-label={`${name}: ${xs.length} left${fresh ? `, ${fresh} fresh` : ''}, ${fmt(unitPrice(d, p))} each${tag ? `, ${tag.replace(/^\S+ /, '').toLowerCase()}` : ''}`}>
              {fresh > 0 && <span className="bb-steam" aria-hidden="true"><i /><i /><i /></span>}
              {tag && <span className="bb-tile-tag" aria-hidden="true">{tag}</span>}
              <BakeIcon id={p} tint={tint} plain={!tint && (p === 'cupcake' || p === 'doughnut' || p === 'eclair')} size={52} />
              <span className="bb-tile-n">{name}</span>
              <span className="bb-tile-c">{xs.length ? `×${xs.length}` : 'Sold out'}</span>
              <span className="bb-tile-p">{fmt(unitPrice(d, p))}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Orders({ d, onBake, onPack, onDrive }: { d: DayState; onBake: (id: string) => void; onPack: (id: string) => void; onDrive: (id: string) => void }) {
  const list = d.specials.filter((x) => x.status !== 'waiting');
  if (!list.length) return null;
  return (
    <div className="bb-orders">
      <h2 className="bb-h">Orders</h2>
      {list.map((sp) => {
        const late = d.clock > sp.due;
        const baking = d.batches.filter((b) => b.orderId === sp.id).length;
        const wed = sp.kind === 'wedding';
        const tiers = sp.tiersMade?.length ?? 0;
        return (
          <article key={sp.id} className={'bb-ticket ' + sp.kind + ' st-' + sp.status}>
            <header>
              <span aria-hidden="true">{wed ? '💒' : sp.kind === 'birthday' ? '🎂' : '🚐'}</span>
              <strong>{wed ? `Wedding cake for ${sp.name}` : sp.kind === 'birthday' ? `${sp.cake?.name}’s birthday cake` : `Delivery for ${sp.name}`}</strong>
              <em className={late && sp.status !== 'done' ? 'late' : ''}>{sp.status === 'done' ? 'Done ✓' : sp.status === 'missed' ? 'Missed' : `${sp.kind === 'delivery' ? 'Due' : 'Collect'} ${clockText(sp.due)}`}</em>
            </header>
            {wed && sp.status !== 'done' && <p className="bb-meta">Three tiers, each one a cake decorated exactly like this. Pays {fmt(95)} for a perfect cake! Tiers done: <b>{tiers}/{sp.tiers ?? WEDDING_TIERS}</b></p>}
            {(sp.kind === 'birthday' || wed) && sp.cake && sp.status !== 'done' && <CakeSpecList c={sp.cake} />}
            {sp.kind === 'delivery' && (
              <>
                <p className="bb-addr">📍 {HOUSE_BY[sp.houseId ?? '']?.label ?? 'A house in town'}</p>
                <ul className="bb-basket">
                  {sp.wants.map((w) => <li key={w.product} className={sp.status !== 'open' || d.stock[w.product].length >= w.n ? 'ok' : ''}><BakeIcon id={w.product} size={28} /> {w.n} {w.n > 1 ? PRODUCTS[w.product].plural : PRODUCTS[w.product].name.toLowerCase()}{sp.status === 'open' && <small> ({d.stock[w.product].length} in case)</small>}</li>)}
                </ul>
              </>
            )}
            <div className="bb-actions">
              {sp.kind === 'birthday' && sp.status === 'open' && (baking ? <span className="bb-meta">In the kitchen…</span> : <button type="button" className="bb-btn" onClick={() => onBake(sp.id)}>🥣 Start the cake</button>)}
              {wed && sp.status === 'open' && (tiers + baking < (sp.tiers ?? WEDDING_TIERS) ? <button type="button" className="bb-btn" onClick={() => onBake(sp.id)}>🥣 Start tier {tiers + baking + 1}</button> : <span className="bb-meta">All tiers in the kitchen…</span>)}
              {wed && sp.status === 'ready' && <span className="bb-meta">Assembled and on the order shelf ✓</span>}
              {sp.kind === 'birthday' && sp.status === 'ready' && <span className="bb-meta">Boxed on the order shelf ✓ {sp.arrived ? '' : `(${sp.name} comes at ${clockText(sp.due)})`}</span>}
              {sp.kind === 'delivery' && sp.status === 'open' && <button type="button" className="bb-btn" disabled={!canPack(d, sp)} onClick={() => onPack(sp.id)}>🧺 Pack the basket</button>}
              {sp.kind === 'delivery' && sp.status === 'packed' && <button type="button" className="bb-btn big" onClick={() => onDrive(sp.id)}>🚐 Drive it over</button>}
            </div>
          </article>
        );
      })}
    </div>
  );
}

/* ---------- the kitchen ---------- */

function Recipes({ d, onBake }: { d: DayState; onBake: (p: ProductId) => void }) {
  return (
    <div className="bb-recipes">
      <h2 className="bb-h">Bake something{d.pantry && <small>🌾 {d.pantry.flour} · 🧈 {d.pantry.butter} · 🥚 {d.pantry.eggs} scoops left</small>}</h2>
      <div className="bb-rec-grid">
        {d.menu.map((p) => {
          const why = cantStart(d, p);
          const out = !!why && why.startsWith('Out of');
          return (
            <button key={p} type="button" className={'bb-rec' + (out ? ' out' : '')} onClick={() => onBake(p)} aria-label={`Bake ${PRODUCTS[p].plural}: makes ${PRODUCTS[p].yield}. ${d.stock[p].length} in the case.${out ? ' ' + why : ''}`}>
              <BakeIcon id={p} plain={p !== 'cake'} size={46} />
              <span><b>{nameToday(d, p)}</b><small>{out ? why!.replace(/!.*/, '') : `makes ${PRODUCTS[p].yield} · ${d.stock[p].length} in case`}</small></span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const ICON: Record<StationId, string> = { mix: '🥣', shape: '🪵', proof: '🫧', oven: '🔥', decorate: '🎂', glaze: '🍯', fill: '🧁' };

function Bench({ d, onGo, onBin }: { d: DayState; onGo: (id: string) => void; onBin: (id: string) => void }) {
  const bench = benchOf(d);
  return (
    <div className="bb-bench">
      <h2 className="bb-h">On the bench <small>{bench.length}/{benchMax(d.level ?? 1)}</small></h2>
      {!bench.length && <p className="bb-empty">Nothing on the bench. Start a batch above!</p>}
      {bench.map((b) => <BenchCard key={b.id} b={b} d={d} onGo={onGo} onBin={onBin} />)}
    </div>
  );
}

function BenchCard({ b, d, onGo, onBin }: { b: Batch; d: DayState; onGo: (id: string) => void; onBin: (id: string) => void }) {
  const p = PRODUCTS[b.product];
  const st = nextStation(b);
  const full = st === 'oven' ? !d.oven.includes(null) : st === 'proof' ? !d.proof.includes(null) : false;
  const sp = b.orderId ? d.specials.find((x) => x.id === b.orderId) : undefined;
  const label = st === 'oven' ? 'Into the oven' : st === 'proof' ? 'Into the cupboard' : STATION_NAMES[st].verb;
  return (
    <div className="bb-batch">
      <BakeIcon id={b.product} d={b.step > p.steps.indexOf('oven') ? 1 : 0} plain size={44} tint={b.tint} />
      <div className="bb-batch-t">
        <b>{p.plural}{sp ? ` · 🎂 ${sp.cake?.name}` : ''}</b>
        <ol className="bb-trail" aria-label="Steps">
          {p.steps.map((x, i) => <li key={x} className={i < b.step ? 'bb-done' : i === b.step ? 'on' : ''} title={STATION_NAMES[x].name}>{ICON[x]}</li>)}
        </ol>
        {b.note && <small>{b.note}</small>}
      </div>
      <div className="bb-batch-a">
        <button type="button" className="bb-btn sm" disabled={full} onClick={() => onGo(b.id)}>{ICON[st]} {full ? 'Full' : label}</button>
        <button type="button" className="bb-bin" onClick={() => onBin(b.id)} aria-label={`Bin the ${p.plural}`}>🗑</button>
      </div>
    </div>
  );
}

function Oven({ d, onTemp, onOut }: { d: DayState; onTemp: (t: TempId) => void; onOut: (slot: number) => void }) {
  return (
    <div className={'bb-oven t-' + d.temp}>
      <div className="bb-oven-head">
        <h2 className="bb-h">The oven</h2>
        <div className="bb-temp" role="radiogroup" aria-label="Oven temperature">
          {(Object.keys(TEMPS) as TempId[]).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={d.temp === t} className={d.temp === t ? 'on' : ''} onClick={() => onTemp(t)}>{TEMPS[t].label}<small>{TEMPS[t].c}°</small></button>
          ))}
        </div>
      </div>
      {d.chores.grime >= GRIMY && <p className="bb-oven-hint bad">🧽 The glass is grimy: everything bakes unevenly until you scrub it.</p>}
      <p className="bb-oven-hint">Bread, croissants and éclairs like it <b>hot</b>. Cookies, cakes, cupcakes and doughnuts like <b>medium</b>.</p>
      <div className="bb-oven-body">
        {d.oven.map((id, i) => {
          const b = id ? d.batches.find((x) => x.id === id) : undefined;
          if (!b) return <div key={i} className="bb-slot empty"><span>Empty shelf</span></div>;
          const state = bakeState(b.heat);
          const p = PRODUCTS[b.product];
          return (
            <div key={i} className={'bb-slot s-' + state}>
              <div className="bb-window">
                <Tray id={b.product} d={b.heat} rise={Math.min(1, b.heat / 0.8)} />
                {(state === 'dark' || state === 'burnt') && <span className="bb-smoke" aria-hidden="true"><i /><i /><i /></span>}
              </div>
              <div className="bb-slot-t">
                <b>{p.plural}</b>
                <Bar v={b.heat} max={BURNT + 0.15} zone={GOLDEN} />
                <small>{{ raw: 'Raw', pale: 'Rising…', golden: 'Golden! Take it out', dark: 'Getting dark!', burnt: 'Burnt!' }[state]}{p.temp !== d.temp ? ` · likes ${TEMPS[p.temp].label.toLowerCase()}` : ''}</small>
              </div>
              <button type="button" className={'bb-btn sm' + (state === 'golden' ? ' bb-glow' : '')} onClick={() => onOut(i)}>Take out</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Proofer({ d, onOut }: { d: DayState; onOut: (slot: number) => void }) {
  return (
    <div className="bb-proof">
      <h2 className="bb-h">Proving cupboard</h2>
      <div className="bb-proof-body">
        {d.proof.map((id, i) => {
          const b = id ? d.batches.find((x) => x.id === id) : undefined;
          if (!b) return <div key={i} className="bb-slot empty"><span>Empty shelf</span></div>;
          const p = PRODUCTS[b.product];
          const sc = 0.55 + Math.min(b.rise, COLLAPSE) * 0.45;
          const sunk = b.rise >= COLLAPSE;
          return (
            <div key={i} className={'bb-slot' + (b.rise >= PROVED[0] && b.rise <= PROVED[1] ? ' s-golden' : '')}>
              <svg viewBox="0 0 100 60" className="bb-dough" aria-hidden="true">
                <ellipse cx="50" cy="54" rx="40" ry="5" fill="#C8CFD6" />
                <path d={sunk ? 'M16 54q4-10 34-10t34 10z' : 'M14 54q0-30 36-30t36 30z'} fill={p.dough} stroke="#C9A46A" strokeWidth="2.5" style={{ transform: `scale(${sunk ? 1 : sc})`, transformOrigin: '50px 54px', transition: 'transform .25s' }} />
              </svg>
              <div className="bb-slot-t"><b>{p.name} dough</b><Bar v={b.rise} max={COLLAPSE + 0.1} zone={PROVED} /><small>{proofWord(b.rise)}</small></div>
              <button type="button" className={'bb-btn sm' + (b.rise >= PROVED[0] && b.rise <= PROVED[1] ? ' bb-glow' : '')} onClick={() => onOut(i)}>Take out</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Bar({ v, max, zone }: { v: number; max: number; zone: [number, number] }) {
  const pc = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  return (
    <span className="bb-bar" aria-hidden="true">
      <span className="bb-bar-z" style={{ left: pc(zone[0]), width: `calc(${pc(zone[1])} - ${pc(zone[0])})` }} />
      <span className="bb-bar-f" style={{ width: pc(v) }} />
    </span>
  );
}

/** At the top of a station: the clock, the queue and the oven, so you can grab a tray in time. */
function Strip({ d, onOut, onProof }: { d: DayState; onOut: (i: number) => void; onProof: (i: number) => void }) {
  const front = d.queue[0];
  return (
    <div className="bb-strip">
      <span className="bb-strip-c">🕐 {clockText(d.clock)}</span>
      <span className="bb-strip-q">{front ? <><PatienceRing frac={front.left / front.patience} size={22} /> {d.queue.length} waiting</> : 'No queue'}</span>
      {d.oven.map((id, i) => {
        const b = id ? d.batches.find((x) => x.id === id) : undefined;
        if (!b) return null;
        const st = bakeState(b.heat);
        return (
          <button key={'o' + i} type="button" className={'bb-chipo s-' + st} onClick={() => onOut(i)} aria-label={`Oven: ${PRODUCTS[b.product].plural}, ${st}. Take out.`}>
            🔥 <BakeIcon id={b.product} d={b.heat} plain size={20} /> {st === 'golden' ? 'Take out!' : st === 'raw' ? 'Baking' : st[0].toUpperCase() + st.slice(1)}
          </button>
        );
      })}
      {d.proof.map((id, i) => {
        const b = id ? d.batches.find((x) => x.id === id) : undefined;
        if (!b) return null;
        const st = b.rise < PROVED[0] ? 'rising' : b.rise <= PROVED[1] ? 'golden' : 'dark';
        const word = st === 'rising' ? 'Rising' : st === 'golden' ? 'Take out!' : 'Too puffy!';
        return (
          <button key={'p' + i} type="button" className={'bb-chipo s-' + st} onClick={() => onProof(i)} aria-label={`Proving: ${PRODUCTS[b.product].plural}, ${word}`}>
            🫧 <BakeIcon id={b.product} d={0} plain size={20} /> {word}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- before and after the day ---------- */

interface Shop { save: BakerySave; level: number; wallet: number; persist: (s: BakerySave) => void; spend: (n: number, what: string) => boolean; sfx: (s: Sfx) => void }

function Upgrades({ save, wallet, persist, spend, sfx }: Shop) {
  const list = UPGRADES.filter((u) => u.from <= save.day);
  return (
    <section className="bb-shop" aria-labelledby="bb-shop-h">
      <h2 id="bb-shop-h" className="bb-h">Kit for the bakery <small>💰 {fmt(wallet)}</small></h2>
      <div className="bb-shop-grid">
        {list.map((u) => {
          const own = save.upgrades.includes(u.id);
          return (
            <div key={u.id} className={'bb-up' + (own ? ' own' : '')}>
              <span className="bb-up-e" aria-hidden="true">{u.emoji}</span>
              <div><b>{u.name}</b><small>{u.desc}</small></div>
              <button type="button" className="bb-btn sm" disabled={own || wallet < u.price} onClick={() => {
                if (spend(u.price, u.name.toLowerCase())) { persist({ ...save, upgrades: [...save.upgrades, u.id] }); sfx('chaching'); }
              }}>{own ? 'Yours ✓' : fmt(u.price)}</button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Between days: the pantry, decorations and kit, in tabs. */
function BetweenDays(p: Shop) {
  const [t, setT] = useState<'pantry' | 'decor' | 'kit'>('pantry');
  const low = Object.values(p.save.pantry).some((n) => n <= 3);
  return (
    <div className="bb-between">
      <div className="bb-book-tabs" role="tablist" aria-label="Get ready for tomorrow">
        <button type="button" role="tab" aria-selected={t === 'pantry'} className={t === 'pantry' ? 'on' : ''} onClick={() => setT('pantry')}>🧺 Pantry{low && <span className="bb-badge hot">!</span>}</button>
        <button type="button" role="tab" aria-selected={t === 'decor'} className={t === 'decor' ? 'on' : ''} onClick={() => setT('decor')}>🎨 Decorate</button>
        <button type="button" role="tab" aria-selected={t === 'kit'} className={t === 'kit' ? 'on' : ''} onClick={() => setT('kit')}>🛠️ Kit</button>
      </div>
      <div role="tabpanel">
        {t === 'pantry' && <PantryPanel {...p} />}
        {t === 'decor' && <DecorShop {...p} />}
        {t === 'kit' && <Upgrades {...p} />}
      </div>
    </div>
  );
}

function Intro({ go, onStart, onExit, ...p }: Shop & { onStart: () => void; onExit: () => void; go: (s: Screen) => void }) {
  const { save, wallet } = p;
  const fresh = newOn(save.day);
  const first = save.day === 1;
  const season = seasonOf(save.day);
  const ev = eventOn(save.day, p.level);
  const special = dailySpecial(save.day, productsOn(save.day));
  return (
    <div className="bb bb-page" style={awningStyle(save.decor.placed)}>
      <div className="bb-intro">
        <div className="bb-intro-art"><SeaView /><SeasonFx season={season} /><div className="bb-awning" aria-hidden="true" /><DecorScene placed={save.decor.placed} /><span className="bb-intro-rosa"><Rosa size={120} /></span><span className="bb-intro-bakes" aria-hidden="true"><BakeIcon id="loaf" size={70} /><BakeIcon id="croissant" size={60} /><BakeIcon id="cupcake" size={64} /></span></div>
        <p className="bb-eyebrow">Day {save.day} · 5:30am</p>
        <h1 className="bb-title">Bakery <span>Bay</span></h1>
        <LevelBar xp={save.xp} />
        <div className="bb-bubble big">
          <p><strong>Rosa:</strong> {first
            ? 'Good morning, and welcome to Bakery Bay! I’m Rosa, the head baker. I’ll teach you everything. We bake before dawn, sell through the morning rush, then cakes and treats in the afternoon.'
            : ev ? `Big day today: ${ev.emoji} ${ev.name}! ${ev.desc}`
              : fresh.length ? `Morning! Today I’ll teach you ${fresh.map((x) => PRODUCTS[x].plural).join(' and ')}. Ready?` : 'Morning! The ovens are warm and the sea is calm. Let’s bake!'}</p>
        </div>
        <TodayBoard special={special} season={season} event={ev} />
        {first && (
          <ul className="bb-how">
            <li><b>🥣 Bake:</b> mix, shape, prove and bake batches. Watch the oven: take trays out when they’re golden!</li>
            <li><b>🧺 Sell:</b> tap what customers want in the case, then hand over the bag. Faces show how patient they are.</li>
            <li><b>🧹 Keep it tidy:</b> sweep spills, scrub the oven and fix the mixer when it jams. Restock the pantry after closing.</li>
            <li><b>⭐ Grow:</b> earn XP to level up and unlock new things, collect stickers, and try the challenges.</li>
          </ul>
        )}
        <div className="bb-actions">
          <button type="button" className="bb-btn big" onClick={onStart} autoFocus>{first ? 'Let’s bake! 🥐' : `Open for day ${save.day} 🥐`}</button>
        </div>
        <div className="bb-hub" role="group" aria-label="More">
          <button type="button" className="bb-hub-b" onClick={() => go('challenges')}><span aria-hidden="true">🏅</span><b>Challenges</b><small>{Object.keys(save.challenges).length}/7 played · daily</small></button>
          <button type="button" className="bb-hub-b" onClick={() => go('book')}><span aria-hidden="true">📖</span><b>Baker’s Book</b><small>{save.stickers.length} stickers</small></button>
        </div>
        <div className="bb-intro-stats">
          <span>Best day <b>{fmt(save.bestDay)}</b></span><span>Earned here <b>{fmt(save.earned)}</b></span><span>Wallet <b>{fmt(wallet)}</b></span>
        </div>
        <ReviewsBoard reviews={save.reviews} max={3} />
        {save.day > 1 && <BetweenDays {...p} />}
        <button type="button" className="bb-btn bb-ghost" onClick={onExit}>Back to the title screen</button>
      </div>
    </div>
  );
}

function Results({ r, reduced, onNext, onExit, ...p }: Shop & { r: DayEnd & { sales: Sale[] }; reduced: boolean; onNext: () => void; onExit: () => void }) {
  const { save } = p;
  const { sum } = r;
  const tomorrow = newOn(save.day);
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  return (
    <div className="bb bb-page" style={awningStyle(save.decor.placed)}>
      {r.stars === 3 && !reduced && <Confetti />}
      <div className="bb-results">
        <div className="bb-sunset" aria-hidden="true"><SeaView /></div>
        <p className="bb-eyebrow">Closing time · 2:00pm</p>
        <h1 className="bb-title" ref={h} tabIndex={-1}>Day {sum.day} done!</h1>
        {r.newBest && <p className="bb-best">🏆 Your best day at Bakery Bay!</p>}
        <div className="bb-big-stars"><Stars n={r.stars} /><span>Day rating · {sum.avgStars} stars a customer on average</span></div>
        <LevelBar xp={save.xp} />
        <p className="bb-meta">+{r.xp} XP today{r.levelTo > r.levelFrom ? ` · Level up to ${r.levelTo}!` : ''}</p>
        <dl className="bb-sum">
          <div><dt>Takings</dt><dd>{fmt(sum.takings)}</dd></div>
          <div><dt>Tips</dt><dd>{fmt(sum.tips)}</dd></div>
          {r.care > 0 && <div><dt>Rosa’s care bonus</dt><dd>+{fmt(r.care)}</dd></div>}
          {sum.losses > 0 && <div className="bad"><dt>Wasted ingredients</dt><dd>-{fmt(sum.losses)}</dd></div>}
          <div className="tot"><dt>Into your wallet</dt><dd>{fmt(Math.max(0, sum.total + r.care - sum.losses))}</dd></div>
          <div><dt>Customers served</dt><dd>{sum.served}</dd></div>
          <div><dt>Walked out</dt><dd>{sum.walkouts}</dd></div>
          <div><dt>Baked</dt><dd>{sum.baked}</dd></div>
          {sum.best && <div><dt>Best seller</dt><dd>{PRODUCTS[sum.best].name}</dd></div>}
          {sum.deliveries > 0 && <div><dt>Deliveries</dt><dd>{sum.deliveries}</dd></div>}
          {sum.birthdays > 0 && <div><dt>Birthday cakes</dt><dd>{sum.birthdays} 🎂</dd></div>}
          {sum.weddings > 0 && <div><dt>Wedding cakes</dt><dd>{sum.weddings} 💒</dd></div>}
          {sum.burnt > 0 && <div><dt>Burnt trays</dt><dd>{sum.burnt} 💨</dd></div>}
        </dl>
        {r.stickers.length > 0 && <div className="bb-new-stk"><h2 className="bb-h">New stickers</h2><ul>{r.stickers.map((x) => <li key={x.id}><span className="bb-stk" aria-hidden="true">{x.emoji}</span><b>{x.name}</b><small>{x.desc}</small></li>)}</ul></div>}
        <ul className="bb-faces" aria-label="Today’s customers">
          {r.sales.slice(-24).map((x) => (
            <li key={x.id} title={`${x.name}: ${x.note}`}><Customer look={x.look} mood={x.walked ? 'upset' : x.stars >= 2 ? 'happy' : x.stars === 1 ? 'ok' : 'upset'} size={34} /><Stars n={x.stars} /></li>
          ))}
        </ul>
        <ReviewsBoard reviews={r.reviews} />
        {tomorrow.length > 0 && <p className="bb-next">Tomorrow Rosa teaches you: {tomorrow.map((x) => <span key={x}><BakeIcon id={x} size={34} /> {PRODUCTS[x].plural}</span>)}</p>}
        <div className="bb-actions">
          <button type="button" className="bb-btn big" onClick={onNext}>On to day {save.day} ☀️</button>
          <button type="button" className="bb-btn bb-ghost" onClick={onExit}>Back to the title screen</button>
        </div>
        <BetweenDays {...p} />
      </div>
    </div>
  );
}
