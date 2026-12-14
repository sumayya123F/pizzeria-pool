// Sundae Shore: the seaside ice cream parlour you run for a day. Morning prep (churn tubs, invent flavours,
// buy upgrades, supplies and decorations), open the doors and serve the queue (rush hour, chores, melting),
// then the day's results. Levels, stickers, the Shore Book and challenges sit on top. Loaded lazily.
import { townWeather, weatherShop } from '../game/today';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Customer, type Mood } from '../components/shop/Customer';
import { lsGet, lsSet } from '../lib/storage';
import { fmt } from '../lib/svg';
import type { BusinessBridge } from '../businesses';
import { FLAVOURS, STATIONS, STATION_BY, avail, newOn, type Flavour, type ServeStation } from './data';
import { Coin, Scoop, ScoopStack, Stars, TubArt } from './art';
import { itemPrice, payFor, reactionLine } from './grade';
import { hum } from './hum';
import { cap, type StationCtx, type StationResult } from './kit';
import { Lab } from './Lab';
import { customersOn, itemDetails, itemTitle, orderSpeech, planDay, type Order, type OrderItem } from './orders';
import {
  SAVE_KEY, UPGRADES, applyPurchase, closeDay, dayRecord, dropInvention, endDay, fillTub, front, hasUpgrade, inRush, loadSave, menuFor, priceOf, saveInvention, serveGuest,
  stationOpen, startDay, takeFromTub, tickDay, waiting, type DayState, type IceSave,
} from './parlour';
import {
  REMEMBER_BONUS, awardStickers, heartTip, levelOf, levelPerks, newChapter, recordDay, recordServe, recordWalk, type IceLevel, type Sticker,
} from './progress';
import {
  CHORES, CRITIC_NAME, FREEZER_GRACE, REMAKE_COST, RUSH_RESTOCK_MULT, SEASON_BY, SPECIAL_BONUS, SPILL_DRAIN, SUPPLY_BY, careBonus, dailySpecial, dressDay, eventFor,
  eventPerks, itemHas, lowSupplies, meltOf, meltPenalty, missingFor, planChores, rushWindow, seasonOf, spendSupplies, type ChoreId, type Decor, type EventId, type Season, type SupplyId,
} from './shopdays';
import { CHALLENGE_BY, CHALLENGE_MENU, bestCombo, better, challengeXp, dailyChallenge, dateKey, scoreRun, starsForScore, type ChallengeDef } from './challenges';
import {
  Book, ChallengeList, ChallengeResult, ChoreGame, DecorShelf, Hearts, LevelBar, LevelUp, ReviewList, ShoreScene, StickerToast, SuppliesShelf,
  type BookTab, type ChallengeOutcome,
} from './Extras';
import { ChurnStation } from './stations/ChurnStation';
import { StationView } from './stations/StationView';
import './icecream.css';
import './depth.css';

/** What Sundae Shore needs from the rest of the game: the shared wallet, sounds and a way home. */
export type Bridge = BusinessBridge;

type Phase = 'morning' | 'open' | 'results' | 'challenges' | 'chResult';
type MorningTab = 'freezer' | 'lab' | 'shop' | 'supplies' | 'decor';
type Work = { kind: 'item'; id: string } | { kind: 'churn'; flavour?: string } | { kind: 'chore'; id: ChoreId } | null;
type MadeItem = StationResult & { at: number };
interface Bonus { label: string; amount: number }
interface Reaction { order: Order; stars: number; pay: number; tip: number; bonus: Bonus[]; waste: number; total: number; text: string; chapter?: string }
interface Shift { event: EventId; special: string; plan: { at: number; id: ChoreId }[]; meltMult: number; tipMult: number; sundaeMult: number }
interface Chal { def: ChallengeDef; daily: boolean; orders: Order[] }
interface Log { drips: number; mistakes: number; specials: number; xp: number; fixes: number; sweeps: number; slow: number; remembered: number }
export interface DayExtra { xp: number; bonus: number; drips: number; mistakes: number; rushOk: boolean; event: EventId; specials: number; fixes: number; sweeps: number; remembered: number }
const freshLog = (): Log => ({ drips: 0, mistakes: 0, specials: 0, xp: 0, fixes: 0, sweeps: 0, slow: 0, remembered: 0 });

export const activeSeason = (s: IceSave): Season => (s.season === 'auto' ? seasonOf(new Date()) : s.season);
const shown = (s: IceSave) => s.decor.filter((d) => !s.hidden.includes(d));

export default function SundaeShore(b: Bridge) {
  const [save, setSave] = useState<IceSave>(() => loadSave(lsGet(SAVE_KEY)));
  const [phase, setPhase] = useState<Phase>(b.start === 'challenges' ? 'challenges' : 'morning');
  const [tab, setTab] = useState<MorningTab>('freezer');
  const [day, setDay] = useState<DayState | null>(null);
  const [work, setWork] = useState<Work>(null);
  const [made, setMade] = useState<Record<string, MadeItem>>({});
  const [remakes, setRemakes] = useState(0);
  const [peeked, setPeeked] = useState(false);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [toast, setToast] = useState('');
  const [say, setSay] = useState('');
  const [shift, setShift] = useState<Shift | null>(null);
  const [chores, setChores] = useState<Partial<Record<ChoreId, number>>>({});
  const [chal, setChal] = useState<Chal | null>(null);
  const [outcome, setOutcome] = useState<ChallengeOutcome | null>(null);
  const [extra, setExtra] = useState<DayExtra | null>(null);
  const [book, setBook] = useState<BookTab | null>(null);
  const [levelUp, setLevelUp] = useState<IceLevel | null>(null);
  const [stickerQ, setStickerQ] = useState<Sticker[]>([]);
  const saveRef = useRef(save);
  saveRef.current = save;
  const dayRef = useRef(day);
  dayRef.current = day;
  const choresRef = useRef(chores);
  choresRef.current = chores;
  const logRef = useRef<Log>(freshLog());
  const fired = useRef<Set<number>>(new Set());
  const spoiled = useRef(false);
  const ended = useRef(false);
  const frontAt = useRef(0);

  useEffect(() => { lsSet(SAVE_KEY, JSON.stringify(save)); }, [save]);
  useEffect(() => () => hum(false), []);
  const sfx = b.sfx;
  const sound = useCallback((on: boolean, pitch?: number) => { if (b.soundOn || !on) hum(on, pitch); }, [b.soundOn]);
  const pop = useCallback((msg: string) => { setToast(msg); setSay(msg); window.setTimeout(() => setToast((t) => (t === msg ? '' : t)), 2800); }, []);

  // stickers and level-ups, whenever the save changes
  const lvRef = useRef(levelOf(save.xp).n);
  useEffect(() => {
    const { save: s2, got } = awardStickers(save);
    if (got.length) { setSave(s2); setStickerQ((q) => [...q, ...got]); sfx('fanfare'); }
    const lv = levelOf(save.xp);
    if (lv.n > lvRef.current) { setLevelUp(lv); window.setTimeout(() => sfx('levelup'), 400); }
    lvRef.current = lv.n;
  }, [save, sfx]);
  const dropSticker = useCallback(() => setStickerQ((q) => q.slice(1)), []);

  const season = activeSeason(save);
  const level = levelOf(save.xp).n;
  const menu = useMemo(() => (chal ? CHALLENGE_MENU : menuFor(save, season)), [save, season, chal]);
  const tubs = useMemo(() => (chal ? Object.fromEntries(CHALLENGE_MENU.flavours.map((f) => [f.id, 99])) : Object.fromEntries(Object.entries(save.tubs).map(([k, t]) => [k, t.n]))), [save.tubs, chal]);
  const ctx: StationCtx = {
    sfx, hum: sound, reduced: b.reduced, menu, tubs,
    take: (f, k = 1) => {
      if (chal) return 'creamy';
      const s = takeFromTub(saveRef.current, f, k);
      if (!s) return null;
      const tex = saveRef.current.tubs[f].tex;
      saveRef.current = s;
      setSave(s);
      if (!s.tubs[f]) pop(`The ${menu.flavours.find((x) => x.id === f)?.name ?? f} tub is empty! Churn some more.`);
      return tex;
    },
    needChurn: (f) => { if (chal) return; setWork({ kind: 'churn', flavour: f }); pop('That tub is empty: churn a fresh one!'); },
  };

  /* ---------- the day ---------- */
  const resetFloor = () => {
    setWork(null); setMade({}); setReaction(null); setRemakes(0); setPeeked(false); setChores({});
    logRef.current = freshLog(); fired.current = new Set(); spoiled.current = false; ended.current = false; frontAt.current = 0;
  };
  const open = () => {
    const s = saveRef.current;
    const lv = levelOf(s.xp).n;
    const perks = levelPerks(lv);
    const ev = eventFor(s.day);
    const evp = eventPerks(ev.id);
    const m = menuFor(s, activeSeason(s));
    const special = dailySpecial(s.day, m.flavours);
    // the town's weather: a beach crowd on sunny days, hardly anyone in the snow
    const wx = weatherShop(townWeather().id, 'icecream');
    const count = Math.max(3, customersOn(s.day, (hasUpgrade(s, 'radio') ? 2 : 0) + evp.extraCustomers + perks.extraCustomers) + (wx?.extra ?? 0));
    const planned = planDay({ day: s.day, menu: m, count, visits: s.visits, patienceMult: hasUpgrade(s, 'parasols') ? 1.15 : 1 }, Math.random);
    const orders = dressDay(planned, { day: s.day, menu: m, special, event: ev.id, level: lv }, Math.random);
    setChal(null);
    setShift({ event: ev.id, special, plan: planChores(s.day, orders.length, Math.random), meltMult: evp.meltMult * perks.meltMult, tipMult: evp.tipMult * perks.tipMult, sundaeMult: evp.sundaeMult });
    setDay(startDay(s.day, orders, { rush: rushWindow(orders.length), cap: perks.queue }));
    setPhase('open');
    resetFloor();
    sfx('bell');
    const sp = m.flavours.find((f) => f.id === special)?.name ?? special;
    pop(`${wx ? wx.note + ' ' : ''}Doors open! Day ${s.day}${ev.id !== 'none' ? ` · ${ev.title}` : ''}. Special: ${sp}. About ${orders.length} customers.`);
  };
  const startChallenge = (id: string, daily: boolean) => {
    const dl = daily ? dailyChallenge(dateKey(new Date())) : null;
    const def = dl ? dl.def : CHALLENGE_BY[id as keyof typeof CHALLENGE_BY];
    const orders = dl ? dl.orders : def.orders(Math.random, CHALLENGE_MENU);
    setChal({ def, daily, orders });
    setShift(null);
    setDay(startDay(0, orders, { cap: def.queue, gap: def.gap }));
    setOutcome(null);
    setPhase('open');
    resetFloor();
    sfx('start');
    pop(`${def.name}: ${def.blurb}`);
  };

  const running = phase === 'open' && !!day && !day.over;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = document.hidden ? 0 : Math.min(1, (now - last) / 1000);
      last = now;
      const d = dayRef.current;
      if (!d) return;
      const { d: next, events } = tickDay(d, dt, Math.random, choresRef.current.spill !== undefined ? SPILL_DRAIN : 1);
      for (const e of events) {
        if (e.type === 'arrive') { sfx('bell'); setSay(`${e.guest.order.name} came in.`); }
        else {
          sfx('aww'); pop(`${e.guest.order.name} got tired of waiting and left.`);
          if (!chal) setSave((s) => recordWalk(s, e.guest.order, d.day));
        }
      }
      if (!inRush(d) && inRush(next) && !chal) { pop('🏃 Rush hour! A crowd is coming up the pier!'); sfx('alarm'); }
      const fz = choresRef.current.freezer;
      if (fz !== undefined && !spoiled.current && next.clock - fz > FREEZER_GRACE) {
        spoiled.current = true;
        setSave((s) => ({ ...s, tubs: Object.fromEntries(Object.entries(s.tubs).map(([k, t]) => [k, { ...t, tex: 'runny' as const }])) }));
        pop('The freezer got too warm: every tub has gone runny!');
      }
      dayRef.current = next;
      setDay(next);
    }, 250);
    return () => window.clearInterval(id);
  }, [running, sfx, pop, chal]);

  const guest = day ? front(day) : undefined;
  const order = guest?.order;
  // a new customer at the front: forget what was made for someone who left
  const lastFront = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (order?.id === lastFront.current) return;
    lastFront.current = order?.id;
    frontAt.current = dayRef.current?.clock ?? 0;
    setMade({}); setRemakes(0); setPeeked(false);
    setWork((w) => (w?.kind === 'item' ? null : w));
  }, [order?.id]);

  // on a phone the station sits below the counter: bring it into view when it opens
  const workRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!work || !window.matchMedia('(max-width: 860px)').matches) return;
    workRef.current?.scrollIntoView({ block: 'start', behavior: b.reduced ? 'auto' : 'smooth' });
  }, [work, b.reduced]);

  const meltMult = (chal?.def.melt ?? 1) * (shift?.meltMult ?? 1) * (chores.freezer !== undefined ? 1.5 : 1);
  const pick = (id: string) => {
    const it = order?.items.find((x) => x.id === id);
    if (!it) return;
    if (!chal) {
      if (it.kind === 'scoop' && chores.jam !== undefined) { pop('The scooper is jammed! Fix it first.'); sfx('aww'); setWork({ kind: 'chore', id: 'jam' }); return; }
      const miss = missingFor(save.supplies, it);
      if (miss) { pop(`Out of ${SUPPLY_BY[miss].name.toLowerCase()}! Use the rush restock button.`); sfx('aww'); return; }
    }
    setWork({ kind: 'item', id });
  };
  const itemDone = (r: StationResult) => {
    const again = !!made[r.item.id];
    setMade((m) => ({ ...m, [r.item.id]: { ...r, at: dayRef.current?.clock ?? 0 } }));
    if (again) setRemakes((n) => n + 1);
    if (!chal) setSave((s) => ({ ...s, supplies: spendSupplies(s.supplies, r.item) }));
    setWork(null);
    if (window.matchMedia('(max-width: 860px)').matches) document.querySelector('.ic-ticket')?.scrollIntoView({ block: 'center', behavior: b.reduced ? 'auto' : 'smooth' });
    sfx(r.grade.score >= 0.88 ? 'ding' : 'tap');
    setSay(`${itemTitle(r.item, save.inventions)} made. ${r.grade.note || 'Looks perfect!'} Hand it over before it melts!`);
  };
  const allMade = !!order && order.items.every((it) => made[it.id]);
  const meltNow = (it: OrderItem) => (made[it.id] && day ? meltOf(it.kind, day.clock - made[it.id].at, meltMult) : 0);
  const handOver = () => {
    if (!day || !order || !guest) return;
    const s = saveRef.current;
    const melts = order.items.map(meltNow);
    const scores = order.items.map((it, i) => Math.max(0, (made[it.id]?.grade.score ?? 0) - meltPenalty(melts[i])));
    const prices = order.items.map((it) => itemPrice(it, s.inventions) * (it.kind === 'sundae' ? shift?.sundaeMult ?? 1 : 1));
    const hearts = order.regular ? s.hearts[order.regular] ?? 0 : 0;
    const tipMult = (hasUpgrade(s, 'tipjar') ? 1.25 : 1) * (shift?.tipMult ?? 1) * heartTip(hearts);
    const p = payFor(scores, prices, guest.left / order.patience, tipMult, order.who === 'kid');
    const drips = melts.filter((m) => m >= 1).length;
    const bonus: Bonus[] = [];
    const specials = shift && p.stars >= 2 ? order.items.filter((it) => itemHas(it, shift.special)).length : 0;
    if (specials) bonus.push({ label: `Today’s special ×${specials}`, amount: specials * SPECIAL_BONUS });
    const remembered = !!order.usual && !peeked && p.stars >= 2;
    if (remembered) bonus.push({ label: 'Remembered the usual', amount: REMEMBER_BONUS });
    if (order.critic && p.stars === 3) bonus.push({ label: 'Rave review', amount: 5 });
    const waste = Math.round(remakes * REMAKE_COST * 100) / 100;
    const total = chal ? 0 : Math.max(0, Math.round((p.pay + p.tip + bonus.reduce((a, x) => a + x.amount, 0) - waste) * 100) / 100);
    const next = serveGuest(day, order.id, { stars: p.stars, score: p.score, pay: chal ? 0 : p.pay, tip: chal ? 0 : p.tip });
    dayRef.current = next;
    setDay(next);
    const lg = logRef.current;
    lg.drips += drips; lg.specials += specials;
    if (p.stars < 2) lg.mistakes++;
    if (remembered) lg.remembered++;
    let chapter: string | undefined;
    if (!chal) {
      const r = recordServe(s, { order, stars: p.stars, scores, paid: total, day: day.day, remembered, specials });
      lg.xp += r.xp;
      if (order.regular) chapter = newChapter(order.regular, (s.visits[order.regular] ?? 0) + 1);
      saveRef.current = r.save;
      setSave(r.save);
      // chores: after so many customers, something goes wrong
      const servedN = next.served.filter((x) => !x.walked).length;
      shift?.plan.forEach((c, i) => {
        if (c.at !== servedN || fired.current.has(i) || choresRef.current[c.id] !== undefined) return;
        fired.current.add(i);
        window.setTimeout(() => { setChores((ch) => ({ ...ch, [c.id]: dayRef.current?.clock ?? 0 })); pop(CHORES[c.id].alert); sfx('alarm'); }, 900);
      });
    }
    const worst = drips ? 'It’s dripping everywhere!' : order.items.map((it) => made[it.id]?.grade).filter(Boolean).sort((x, y) => x!.score - y!.score)[0]?.note ?? '';
    const text = order.critic ? (p.stars === 3 ? 'Exquisite. I shall write about this.' : p.stars === 2 ? 'Hmm. Competent.' : 'I expected better.') : reactionLine(p.stars, worst, order.who === 'kid', [...order.id].reduce((a, c) => a + c.charCodeAt(0), 0));
    setReaction({ order, stars: p.stars, pay: chal ? 0 : p.pay, tip: chal ? 0 : p.tip, bonus: chal ? [] : bonus, waste: chal ? 0 : waste, total, text, chapter });
    sfx(p.stars === 3 ? 'cheer' : p.stars >= 2 ? 'ding' : 'aww');
    setSay(`${order.name}: ${p.stars} of 3 stars.${chal ? '' : ` Pays ${fmt(total)}.`}${chapter ? ' ' + chapter : ''}`);
  };
  const collect = () => {
    if (!reaction) return;
    if (reaction.total > 0) { b.earn(reaction.total); sfx('chaching'); }
    setReaction(null);
    setMade({});
  };
  const fixChore = (id: ChoreId) => {
    const at = choresRef.current[id];
    const d = dayRef.current;
    if (at !== undefined && d && d.clock - at > 25) logRef.current.slow++;
    if (id === 'spill') logRef.current.sweeps++; else logRef.current.fixes++;
    setChores((c) => { const n = { ...c }; delete n[id]; return n; });
    if (id === 'freezer') spoiled.current = false;
    setWork(null);
    sfx('levelup');
    pop(CHORES[id].fix);
  };
  const rushRestock = (id: SupplyId) => {
    const u = SUPPLY_BY[id];
    const price = u.price * RUSH_RESTOCK_MULT;
    if (!b.spend(price, `${u.name} (rush restock)`)) { pop(`That’s ${fmt(price)}, but you only have ${fmt(b.wallet)}.`); return; }
    setSave((s) => ({ ...s, supplies: { ...s.supplies, [id]: s.supplies[id] + u.pack } }));
    sfx('chaching');
    pop(`+${u.pack} ${u.name.toLowerCase()}.`);
  };

  // challenges end on time, on a mistake, or when everyone has been
  useEffect(() => {
    if (!chal || phase !== 'open' || !day || reaction) return;
    const def = chal.def;
    const last = day.served[day.served.length - 1];
    const timeUp = def.time !== undefined && day.clock >= def.time;
    const mistake = def.endOnMistake && !!last && (last.walked || last.stars < 2);
    if (!day.over && !timeUp && !mistake) return;
    if (ended.current) return;
    ended.current = true;
    const score = scoreRun(def, { served: day.served, secs: Math.round(day.clock), bestCombo: bestCombo(day.served) });
    const stars = starsForScore(def, score);
    const s = saveRef.current;
    const prev = chal.daily ? (s.daily?.date === dateKey(new Date()) ? s.daily : null) : s.challenges[def.id];
    const isBest = better(def, score, prev?.best);
    const xp = challengeXp(stars, prev?.stars ?? 0);
    const rec = { best: isBest ? score : prev!.best, stars: Math.max(stars, prev?.stars ?? 0) };
    setSave({
      ...s, xp: s.xp + xp,
      stats: { ...s.stats, challenges3: s.stats.challenges3 + (stars === 3 ? 1 : 0), dailies: s.stats.dailies + (chal.daily ? 1 : 0) },
      ...(chal.daily ? { daily: { date: dateKey(new Date()), ...rec } } : { challenges: { ...s.challenges, [def.id]: rec } }),
    });
    setOutcome({ def, daily: chal.daily, score, stars, best: isBest, xp });
    setPhase('chResult');
    setWork(null);
    hum(false);
    sfx(stars >= 2 ? 'fanfare' : 'aww');
  }, [chal, phase, day, reaction, sfx]);

  // the day ends once everyone has been and gone (and the last money is collected)
  useEffect(() => {
    if (chal || phase !== 'open' || !day?.over || reaction || ended.current) return;
    ended.current = true;
    const rec = dayRecord(day);
    const lg = logRef.current;
    const left = Object.keys(choresRef.current).length;
    const r0 = day.rush;
    const rushOk = !!r0 && r0[1] > r0[0] && day.guests.slice(r0[0], r0[1]).every((g) => g.state === 'done');
    const bonus = careBonus({ walked: rec.walked, choresLeft: left, slowChores: lg.slow, perfect: rec.perfect });
    if (bonus > 0) b.earn(bonus);
    let s = endDay(saveRef.current, day);
    const r = recordDay(s, { stars: rec.stars, walked: rec.walked, event: shift?.event ?? 'none', rushOk, drips: lg.drips, bonus, fixes: lg.fixes, sweeps: lg.sweeps });
    s = r.save;
    setSave(s);
    setExtra({ xp: lg.xp + r.xp, bonus, drips: lg.drips, mistakes: lg.mistakes, rushOk, event: shift?.event ?? 'none', specials: lg.specials, fixes: lg.fixes, sweeps: lg.sweeps, remembered: lg.remembered });
    setChores({});
    setPhase('results');
    setWork(null);
    hum(false);
    sfx('fanfare');
  }, [chal, phase, day, reaction, sfx, shift, b]);

  const closeEarly = () => { if (day) { const d = closeDay(day); dayRef.current = d; setDay(d); } };
  const exit = () => {
    if (phase === 'open' && day && !day.over && !chal) {
      if (reaction) collect();
      lsSet(SAVE_KEY, JSON.stringify(endDay(saveRef.current, closeDay(day))));
    } else lsSet(SAVE_KEY, JSON.stringify(saveRef.current));
    hum(false);
    b.onExit();
  };
  const backToParlour = () => { setChal(null); setDay(null); setPhase('morning'); setOutcome(null); hum(false); };

  /** Load every tub onto the ice cream van and drive it round town. What doesn't sell comes back to the freezer. */
  const loadVan = () => {
    const stock: Record<string, number> = {};
    for (const [f, t] of Object.entries(saveRef.current.tubs)) if (t.n > 0) stock[f] = t.n;
    if (!Object.keys(stock).length || !b.van) return;
    const flavours = menu.flavours.map((f) => ({ id: f.id, name: f.name, color: f.color }));
    const s = saveRef.current;
    const after = awardStickers({ ...s, tubs: {}, stats: { ...s.stats, vanTrips: s.stats.vanTrips + 1 } }).save;
    lsSet(SAVE_KEY, JSON.stringify(after));
    hum(false);
    b.van(stock, flavours);
    b.onExit();
  };
  const churned = (f: string, n: number, tex: 'runny' | 'creamy' | 'icy') => {
    setSave((s) => fillTub(s, f, n, tex));
    setWork(null);
    pop(`+${n} servings in the freezer.`);
  };
  const buy = (what: string, label: string) => {
    const price = priceOf(save, what);
    if (!price) return;
    if (!b.spend(price, label)) { pop(`That’s ${fmt(price)}, but you only have ${fmt(b.wallet)}.`); return; }
    setSave((s) => applyPurchase(s, what));
    sfx('levelup');
    pop(`${label} is yours!`);
  };
  const buySupply = (id: string) => {
    const u = SUPPLY_BY[id as SupplyId];
    if (!b.spend(u.price, u.name)) { pop(`That’s ${fmt(u.price)}, but you only have ${fmt(b.wallet)}.`); return; }
    setSave((s) => ({ ...s, supplies: { ...s.supplies, [u.id]: s.supplies[u.id] + u.pack } }));
    sfx('chaching');
  };
  const buyDecor = (d: Decor) => {
    if (save.decor.includes(d.id) || d.level > level) return;
    if (d.price && !b.spend(d.price, d.name)) { pop(`That’s ${fmt(d.price)}, but you only have ${fmt(b.wallet)}.`); return; }
    setSave((s) => ({ ...s, decor: [...s.decor, d.id], ...(d.slot === 'theme' ? { theme: d.id } : {}) }));
    sfx('cheer');
    pop(`${d.name} is up in the parlour!`);
  };

  // dev builds only: lets browser checks reach the parlour (stripped from real builds)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __sundae?: unknown }).__sundae = {
      save: () => saveRef.current,
      day: () => dayRef.current,
      menu: () => menuFor(saveRef.current),
      patch: (p: Partial<IceSave>) => setSave((s) => ({ ...s, ...p })),
      fillAll: (n = 12) => setSave((s) => ({ ...s, tubs: Object.fromEntries(menuFor(s, activeSeason(s)).flavours.map((f) => [f.id, { n, tex: 'creamy' as const }])) })),
      /** put this order at the front of the line now */
      push: (items: Omit<OrderItem, 'id'>[], name = 'Tester') => {
        const d = dayRef.current;
        if (!d) return;
        const o: Order = { id: 'dev' + Date.now(), name, look: { skin: '#E8B48F', hair: '#2B2118', hairStyle: 1, shirt: '#7FB7E8' }, who: 'adult', items: items.map((x, i) => ({ ...x, id: 'dv' + Date.now() + i }) as OrderItem), patience: 600 };
        const nd = { ...d, guests: [{ order: o, state: 'waiting' as const, left: 600 }, ...d.guests], over: false };
        dayRef.current = nd;
        setDay(nd);
      },
      /** make everything on the front ticket (score 0–1) */
      makeAll: (score = 1) => {
        const d = dayRef.current;
        const g = d && front(d);
        if (!g) return;
        setMade(Object.fromEntries(g.order.items.map((it) => [it.id, { item: it, made: { kind: it.kind } as never, grade: { score, checks: [], note: score >= 0.88 ? '' : 'A bit messy.' }, at: d.clock }])));
      },
      chore: (id: ChoreId) => setChores((c) => ({ ...c, [id]: dayRef.current?.clock ?? 0 })),
    };
  }, []);

  const hdr = (
    <header className="ic-bar">
      <span className="ic-logo"><span aria-hidden="true">🍦</span> <span className="ic-logo-t">Sundae Shore</span></span>
      <span className="ic-day">{chal ? chal.def.name : `Day ${phase === 'results' ? save.day - 1 : save.day}`}</span>
      <button type="button" className="ic-lv-chip btn" onClick={() => setBook('levels')} aria-label={`Level ${level}. Open the Shore Book`}>Lv {level}</button>
      <span className="ic-wallet" aria-label={`Wallet ${fmt(b.wallet)}`}><Coin size={18} /> {fmt(b.wallet)}</span>
      <button type="button" className="ic-btn sm home" onClick={exit}><span aria-hidden="true">🏠</span> Home</button>
    </header>
  );
  const low = lowSupplies(save.supplies).filter((id) => save.supplies[id] === 0);
  const ev = shift ? eventFor(day?.day ?? save.day) : null;

  return (
    <div className={'ic-root' + (b.reduced ? ' ic-reduced' : '')}>
      {hdr}
      <main className="ic-main">
        {phase === 'morning' && (
          <Morning save={save} tab={tab} setTab={setTab} ctx={ctx} work={work} setWork={setWork} onOpen={open} onChurned={churned} season={season} level={level}
            onInvent={(f) => { const s = saveInvention(save, f); if (!s) return false; setSave(s); sfx('fanfare'); pop(`${f.name} is on the board! Churn a tub so you can serve it.`); return true; }}
            onDrop={(id) => setSave((s) => dropInvention(s, id))} onBuy={buy} wallet={b.wallet} onVan={b.van ? loadVan : undefined}
            onBook={() => setBook('levels')} onChallenges={() => setPhase('challenges')} onSupply={buySupply} onDecor={buyDecor}
            onTheme={(id) => setSave((s) => ({ ...s, theme: id }))} onToggle={(id) => setSave((s) => ({ ...s, hidden: s.hidden.includes(id) ? s.hidden.filter((x) => x !== id) : [...s.hidden, id] }))} />
        )}
        {phase === 'challenges' && <ChallengeList save={save} daily={{ def: dailyChallenge(dateKey(new Date())).def, date: dateKey(new Date()) }} onPlay={startChallenge} onBack={backToParlour} />}
        {phase === 'chResult' && outcome && <ChallengeResult r={outcome} reduced={b.reduced} onAgain={() => startChallenge(outcome.def.id, outcome.daily)} onList={() => { setChal(null); setPhase('challenges'); }} onHome={backToParlour} />}
        {phase === 'open' && day && (
          <div className="ic-open">
            <Counter day={day} order={order} inv={save.inventions} made={made} reaction={reaction} onPick={pick} active={work?.kind === 'item' ? work.id : null}
              onHand={handOver} allMade={allMade} onCollect={collect} onClose={closeEarly} melt={meltNow} hearts={save.hearts}
              hide={!!order && ((!!order.usual && !peeked) || (!!chal?.def.memory && day.clock - frontAt.current > 6))} canPeek={!!order?.usual && !peeked} onPeek={() => setPeeked(true)}
              scene={<ShoreScene sun={Math.min(1, day.served.length / Math.max(1, day.guests.length))} theme={save.theme} decor={shown(save)} season={chal ? undefined : season} heat={shift?.event === 'heatwave' || (chal?.def.melt ?? 0) > 1} />}
              banner={chal ? `${chal.def.emoji} ${chal.def.name}${chal.def.time ? ` · ⏱ ${Math.max(0, Math.ceil(chal.def.time - day.clock))}s` : ''}` : `${ev?.emoji ?? ''} ${inRush(day) ? 'Rush hour!' : ev?.id !== 'none' ? ev?.title : 'Open'}`}
              rush={inRush(day)} special={shift?.special} remakes={remakes} challenge={!!chal} />
            <div className="ic-work" ref={workRef}>
              {!chal && (
                <div className="ic-quick">
                  <button type="button" className={'ic-btn sm' + (work?.kind === 'churn' ? ' on' : '')} onClick={() => setWork({ kind: 'churn' })}>❄️ Churn a tub</button>
                  {(Object.keys(chores) as ChoreId[]).map((id) => <button key={id} type="button" className="ic-btn sm ic-chore-btn" onClick={() => setWork({ kind: 'chore', id })}>{CHORES[id].emoji} {CHORES[id].name}</button>)}
                  {low.map((id) => <button key={id} type="button" className="ic-btn sm alt" onClick={() => rushRestock(id)}>🚚 Rush restock {SUPPLY_BY[id].name.toLowerCase()} · {fmt(SUPPLY_BY[id].price * RUSH_RESTOCK_MULT)}</button>)}
                  <span className="ic-freezer-mini" aria-label="Freezer">
                    {menu.flavours.map((f) => <span key={f.id} className={'ic-fm' + ((tubs[f.id] ?? 0) <= 2 ? ' low' : '')} title={`${f.name}: ${tubs[f.id] ?? 0}`} style={{ background: f.color }}>{tubs[f.id] ?? 0}</span>)}
                  </span>
                </div>
              )}
              {work?.kind === 'chore' ? (
                <ChoreGame key={work.id} id={work.id} sfx={sfx} reduced={b.reduced} onDone={() => fixChore(work.id)} onClose={() => setWork(null)} />
              ) : work?.kind === 'churn' ? (
                <ChurnStation key={'churn' + (work.flavour ?? '')} ctx={ctx} start={work.flavour} pro={hasUpgrade(save, 'paddle')} big={hasUpgrade(save, 'bigtubs')} onDone={(r) => churned(r.flavour, r.n, r.tex)} onClose={() => setWork(null)} />
              ) : work?.kind === 'item' && order?.items.find((it) => it.id === work.id) ? (
                <StationView key={work.id} item={order.items.find((it) => it.id === work.id)!} ctx={ctx} onDone={itemDone} />
              ) : (
                <div className="ic-idle">
                  <p>{reaction ? 'Collect the money: the next customer is waiting!' : !order ? (chal ? 'Get ready…' : 'Waiting for the next customer… churn a tub while it’s quiet!') : allMade ? 'All made! Hand it over before it melts.' : 'Tap something on the ticket to make it.'}</p>
                  {!chal && <MenuBoard flavours={menu.flavours} tubs={tubs} special={shift?.special} onChurn={(f) => setWork({ kind: 'churn', flavour: f })} />}
                </div>
              )}
            </div>
          </div>
        )}
        {phase === 'results' && <Results save={save} day={day} extra={extra} reduced={b.reduced} onNext={() => { setPhase('morning'); setTab('freezer'); setDay(null); setShift(null); }} onHome={exit} onBook={() => setBook('stickers')} />}
      </main>
      {book && <Book save={save} tab={book} setTab={setBook} onClose={() => setBook(null)} onSeason={(s) => setSave((x) => ({ ...x, season: s }))} />}
      {levelUp && <LevelUp level={levelUp} reduced={b.reduced} onClose={() => setLevelUp(null)} />}
      {stickerQ[0] && !levelUp && <StickerToast key={stickerQ[0].id} s={stickerQ[0]} onDone={dropSticker} />}
      {toast && <div className="ic-toast" role="status">{toast}</div>}
      <p className="vh" aria-live="polite">{say}</p>
    </div>
  );
}

/* ---------- morning: freezer, lab, upgrades, supplies, decor ---------- */

function Morning({ save, tab, setTab, ctx, work, setWork, onOpen, onChurned, onInvent, onDrop, onBuy, wallet, onVan, season, level, onBook, onChallenges, onSupply, onDecor, onTheme, onToggle }: {
  save: IceSave; tab: MorningTab; setTab: (t: MorningTab) => void; ctx: StationCtx; work: Work; setWork: (w: Work) => void;
  onOpen: () => void; onChurned: (f: string, n: number, tex: 'runny' | 'creamy' | 'icy') => void; onInvent: (f: Flavour) => boolean; onDrop: (id: string) => void; onBuy: (what: string, label: string) => void; wallet: number; onVan?: () => void;
  season: Season; level: number; onBook: () => void; onChallenges: () => void; onSupply: (id: string) => void; onDecor: (d: Decor) => void; onTheme: (id: string) => void; onToggle: (id: string) => void;
}) {
  const total = Object.values(save.tubs).reduce((a, t) => a + t.n, 0);
  if (work?.kind === 'churn') {
    return <div className="ic-morning-work"><ChurnStation ctx={ctx} start={work.flavour} pro={hasUpgrade(save, 'paddle')} big={hasUpgrade(save, 'bigtubs')} onDone={(r) => onChurned(r.flavour, r.n, r.tex)} onClose={() => setWork(null)} /></div>;
  }
  const stations = STATIONS.filter((s) => s.id !== 'churn' && s.id !== 'lab');
  const ev = eventFor(save.day);
  const special = dailySpecial(save.day, ctx.menu.flavours);
  const sp = ctx.menu.flavours.find((f) => f.id === special);
  const out = lowSupplies(save.supplies);
  return (
    <div className="ic-morning">
      <section className="ic-hero">
        <div className="ic-hero-art" aria-hidden="true">
          <ShoreScene theme={save.theme} decor={shown(save)} season={season} heat={ev.id === 'heatwave'} />
          <svg className="ic-hero-cone" viewBox="0 0 120 200"><ScoopStack x={60} y={110} w={64} vessel="waffle" scoops={[{ f: FLAVOURS[2], size: 1 }, { f: FLAVOURS[3], size: 0.95 }, { f: FLAVOURS[1], size: 0.9 }]} /></svg>
        </div>
        <div className="ic-hero-txt">
          <p className="ic-eyebrow">Good morning! · Day {save.day}</p>
          <h1>Sundae Shore</h1>
          <LevelBar xp={save.xp} />
          <ul className="ic-chips" aria-label="Today">
            <li>{ev.emoji} {ev.title}{ev.blurb ? `: ${ev.blurb}` : ''}</li>
            {sp && <li>⭐ Special: <strong>{sp.name}</strong> (+{fmt(SPECIAL_BONUS)} each)</li>}
            <li>{SEASON_BY[season].emoji} {SEASON_BY[season].label}</li>
          </ul>
          <p>{total ? `${total} servings in the freezer.` : 'The freezer is empty: churn a tub or two first!'}{out.length ? ` Low on ${out.map((id) => SUPPLY_BY[id].name.toLowerCase()).join(', ')}!` : ''}</p>
          <div className="ic-row">
            <button type="button" className="ic-btn go big" onClick={onOpen}>☀️ Open the shop</button>
            {onVan && <button type="button" className="ic-btn alt ic-van-btn" disabled={!total} onClick={onVan} title={total ? undefined : 'Churn some tubs first'}>🚐 Take the van out</button>}
          </div>
          <div className="ic-row">
            <button type="button" className="ic-btn" onClick={onBook}>📖 Shore Book</button>
            <button type="button" className="ic-btn" onClick={onChallenges}>🏆 Challenges</button>
          </div>
          {save.best > 0 && <p className="ic-stat">Best day <strong>{fmt(save.best)}</strong> · Earned here <strong>{fmt(save.earned)}</strong> · Served <strong>{save.served}</strong></p>}
        </div>
      </section>
      <div className="ic-tabs big" role="tablist" aria-label="Morning jobs">
        {([['freezer', '❄️ Freezer'], ['lab', '🧪 Lab'], ['shop', '⭐ Upgrades'], ['supplies', '📦 Supplies'], ['decor', '🎨 Decorate']] as const).map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} type="button" className={'ic-tab' + (tab === id ? ' on' : '') + (id === 'supplies' && out.length ? ' warn' : '')} onClick={() => setTab(id)}>{l}</button>)}
      </div>
      {tab === 'freezer' && (
        <section className="ic-panel">
          <div className="ic-freezer">
            {ctx.menu.flavours.map((f) => (
              <div key={f.id} className="ic-tubcard">
                <TubArt f={f} n={ctx.tubs[f.id] ?? 0} size={70} />
                <strong>{f.name}{f.season ? ' ' + SEASON_BY[f.season as Season].emoji : f.level ? ' ✨' : ''}</strong>
                <small>{ctx.tubs[f.id] ? `${ctx.tubs[f.id]} servings${save.tubs[f.id]?.tex !== 'creamy' ? ` · ${save.tubs[f.id]?.tex}` : ''}` : 'Empty'}</small>
                <button type="button" className="ic-btn sm" onClick={() => setWork({ kind: 'churn', flavour: f.id })}>Churn</button>
              </div>
            ))}
          </div>
          <h3 className="ic-sub">Stations</h3>
          <ul className="ic-stations">
            {stations.map((s) => {
              const on = stationOpen(save, s.id);
              return <li key={s.id} className={on ? '' : 'locked'}><span aria-hidden="true">{s.emoji}</span><span><strong>{s.name}</strong><small>{on ? s.blurb : `Opens on day ${s.day}`}</small></span></li>;
            })}
          </ul>
        </section>
      )}
      {tab === 'lab' && (
        <section className="ic-panel">
          <Lab bases={avail(FLAVOURS, save.day)} inventions={save.inventions} sold={save.sold} onSave={onInvent} onDrop={onDrop} onChurn={(id) => setWork({ kind: 'churn', flavour: id })} />
        </section>
      )}
      {tab === 'shop' && (
        <section className="ic-panel">
          <p className="ic-note">Upgrades are paid from your wallet ({fmt(wallet)}), the same money you spend around town.</p>
          <ul className="ic-shop">
            {UPGRADES.map((u) => {
              const owned = hasUpgrade(save, u.id);
              return <li key={u.id}><span className="ic-shop-e" aria-hidden="true">{u.emoji}</span><span><strong>{u.name}</strong><small>{u.blurb}</small></span>
                {owned ? <span className="ic-owned">✓ Yours</span> : <button type="button" className="ic-btn sm" disabled={wallet < u.price} onClick={() => onBuy('up:' + u.id, u.name)}>{fmt(u.price)}</button>}</li>;
            })}
            {stations.filter((s) => !stationOpen(save, s.id)).map((s) => (
              <li key={s.id}><span className="ic-shop-e" aria-hidden="true">{s.emoji}</span><span><strong>Open {s.name} now</strong><small>{s.blurb} (Free on day {s.day}.)</small></span>
                <button type="button" className="ic-btn sm" disabled={wallet < s.price} onClick={() => onBuy('st:' + s.id, s.name)}>{fmt(s.price)}</button></li>
            ))}
          </ul>
        </section>
      )}
      {tab === 'supplies' && <SuppliesShelf save={save} wallet={wallet} onBuy={onSupply} />}
      {tab === 'decor' && <DecorShelf save={save} wallet={wallet} level={level} onBuy={onDecor} onTheme={onTheme} onToggle={onToggle} />}
      <section className="ic-panel">
        <h3 className="ic-sub">📝 What people are saying</h3>
        <ReviewList reviews={save.reviews} max={3} />
      </section>
    </div>
  );
}

/* ---------- the counter: customers, bubble, patience, ticket ---------- */

const moodOf = (frac: number): Mood => (frac < 0.25 ? 'upset' : frac < 0.5 ? 'waiting' : frac < 0.8 ? 'ok' : 'happy');

function Counter({ day, order, inv, made, reaction, onPick, active, onHand, allMade, onCollect, onClose, melt, hearts, hide, canPeek, onPeek, scene, banner, rush, special, remakes, challenge }: {
  day: DayState; order?: Order; inv: Flavour[]; made: Record<string, MadeItem>; reaction: Reaction | null; onPick: (id: string) => void; active: string | null;
  onHand: () => void; allMade: boolean; onCollect: () => void; onClose: () => void; melt: (it: OrderItem) => number; hearts: Record<string, number>;
  hide: boolean; canPeek: boolean; onPeek: () => void; scene: ReactNode; banner: string; rush: boolean; special?: string; remakes: number; challenge: boolean;
}) {
  const line = waiting(day);
  const g = line[0];
  const frac = g ? g.left / g.order.patience : 1;
  const mood = moodOf(frac);
  const left = day.guests.filter((x) => x.state === 'coming').length;
  const rec = dayRecord(day);
  const back = line.slice(1);
  return (
    <div className="ic-counter">
      <div className={'ic-scene' + (rush ? ' rush' : '')}>
        {scene}
        <p className="ic-banner">{banner}</p>
        <div className="ic-line">
          {back.length > 4 && <span className="ic-more">+{back.length - 4}</span>}
          {back.slice(0, 4).reverse().map((x) => (
            <div key={x.order.id} className="ic-q">
              <Customer look={x.order.look} mood={moodOf(x.left / x.order.patience)} size={46} />
              <span className="ic-pbar sm"><span style={{ width: `${(x.left / x.order.patience) * 100}%` }} /></span>
            </div>
          ))}
          {reaction ? (
            <div key={reaction.order.id} className={'ic-front ' + (reaction.stars === 3 ? 'yay' : '')}>
              {reaction.order.party?.slice(0, 4).map((l, i) => <span key={i} className="ic-party"><Customer look={l} mood={reaction.stars >= 2 ? 'happy' : 'ok'} size={52} /></span>)}
              <Customer look={reaction.order.look} mood={reaction.stars === 3 ? 'happy' : reaction.stars === 2 ? 'ok' : 'upset'} size={reaction.order.who === 'kid' ? 82 : 100} />
            </div>
          ) : g && (
            <div key={g.order.id} className={'ic-front walkin' + (frac < 0.25 ? ' tap' : '')}>
              {g.order.party?.slice(0, 4).map((l, i) => <span key={i} className="ic-party"><Customer look={l} mood="waiting" size={52} /></span>)}
              <Customer look={g.order.look} mood={mood} size={g.order.who === 'kid' ? 82 : 100} />
              {frac < 0.25 && <span className="ic-fume" aria-hidden="true">💢</span>}
              {g.order.critic && <span className="ic-fume" aria-hidden="true">🎩</span>}
            </div>
          )}
        </div>
        <div className="ic-desk" />
        <p className="ic-scene-stats">{!challenge && <span>Till <strong>{fmt(rec.earned)}</strong></span>}<span>{left ? `${left} still to come` : 'Last customers!'}</span></p>
      </div>
      <div className="ic-bubble">
        {reaction ? (
          <>
            <p className="ic-who">{reaction.order.name}</p>
            <p className={'ic-say mood-' + reaction.stars}>“{reaction.text}”</p>
            <Stars n={reaction.stars} />
            {reaction.chapter && <p className="ic-chapter">📖 {reaction.chapter}</p>}
            {(reaction.bonus.length > 0 || reaction.waste > 0) && (
              <ul className="ic-bonus">
                {reaction.bonus.map((x) => <li key={x.label}>+{fmt(x.amount)} {x.label}</li>)}
                {reaction.waste > 0 && <li className="bad">−{fmt(reaction.waste)} wasted on remakes</li>}
              </ul>
            )}
            <button type="button" className="ic-btn go big" onClick={onCollect} autoFocus>{reaction.total > 0 ? <><Coin size={20} /> Collect {fmt(reaction.total)}{reaction.tip > 0 ? ` (tip ${fmt(reaction.tip)})` : ''}</> : 'Next customer →'}</button>
          </>
        ) : g ? (
          <>
            <p className="ic-who">{g.order.name}{g.order.critic ? ' · food critic 🎩' : g.order.big === 'party' ? ` · party of ${g.order.items.length}!` : g.order.big === 'tower' ? ' · sundae tower!' : g.order.who === 'kid' ? ' · kid' : g.order.who === 'family' ? ` · family of ${g.order.items.length}` : g.order.regular ? ' · regular' : ''}{g.order.regular && <> <Hearts n={hearts[g.order.regular] ?? 0} /></>}{g.order.fan ? ' · fan of your flavour!' : ''}</p>
            <p className="ic-say">“{hide && !g.order.usual ? '…(you have to remember!)' : g.order.critic ? `I am ${CRITIC_NAME}. ${orderSpeech(g.order, inv)} Impress me.` : orderSpeech(g.order, inv)}”</p>
            <div className="ic-pbar" role="progressbar" aria-label={`${g.order.name}’s patience`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frac * 100)}>
              <span style={{ width: `${frac * 100}%`, background: frac > 0.5 ? '#3E9B55' : frac > 0.25 ? '#E0A000' : '#D9334A' }} />
            </div>
          </>
        ) : (
          <p className="ic-say muted">{day.over ? 'That’s everyone!' : 'The next customer is strolling up the pier…'}</p>
        )}
      </div>
      {order && !reaction && (
        <div className="ic-ticket">
          <h2><span>Order · {order.name}</span><span>{order.items.filter((it) => made[it.id]).length}/{order.items.length}</span></h2>
          {order.usual && (canPeek ? <p className="ic-usual">“The usual!” Remember what {order.name} has? Make it from memory for a {fmt(REMEMBER_BONUS)} bonus. <button type="button" className="ic-btn sm alt" onClick={onPeek}>Remind me</button></p> : <p className="ic-usual">“The usual” for {order.name}: here’s what that is ♥</p>)}
          {remakes > 0 && <p className="ic-usual">Remakes: {remakes} (−{fmt(remakes * REMAKE_COST)})</p>}
          <ul>
            {order.items.map((it) => {
              const r = made[it.id];
              const m = melt(it);
              return (
                <li key={it.id} className={(r ? 'done' : '') + (active === it.id ? ' active' : '')}>
                  <button type="button" onClick={() => onPick(it.id)} aria-pressed={active === it.id}>
                    <span className="ic-tk-st" aria-hidden="true">{STATION_BY[it.kind as ServeStation].emoji}</span>
                    <span className="ic-tk-t">
                      <strong>{hide ? STATION_BY[it.kind as ServeStation].name : cap(itemTitle(it, inv))}{special && itemHas(it, special) && !hide ? ' ⭐' : ''}</strong>
                      <small>{hide ? '???' : itemDetails(it, inv).join(' · ')}</small>
                      {r && r.grade.note && <em>{r.grade.note}</em>}
                      {r && <span className={'ic-melt' + (m >= 1 ? ' drip' : m > 0.4 ? ' soft' : '')} role="meter" aria-label="Melting" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(m * 100)}><span style={{ width: `${m * 100}%` }} /><b>{m >= 1 ? 'Dripping!' : m > 0.4 ? 'Melting…' : 'Cold'}</b></span>}
                    </span>
                    {r ? <Stars n={r.grade.score >= 0.88 ? 3 : r.grade.score >= 0.68 ? 2 : r.grade.score >= 0.45 ? 1 : 0} /> : <span className="ic-tk-go">{active === it.id ? 'Making…' : 'Make'}</span>}
                  </button>
                  {r && <button type="button" className="ic-tk-redo" onClick={() => onPick(it.id)}>Remake</button>}
                </li>
              );
            })}
          </ul>
          <button type="button" className="ic-btn go big" disabled={!allMade} onClick={onHand}>Hand it over ✓</button>
        </div>
      )}
      <button type="button" className="ic-btn alt sm ic-close" onClick={onClose}>{challenge ? 'Give up' : 'Close for the day'}</button>
    </div>
  );
}

/** The board behind the counter: every flavour, how much is left, and a quick way to churn more. */
function MenuBoard({ flavours, tubs, special, onChurn }: { flavours: Flavour[]; tubs: Record<string, number>; special?: string; onChurn: (f: string) => void }) {
  return (
    <div className="ic-board">
      <h2>Today’s flavours</h2>
      <ul>
        {flavours.map((f) => (
          <li key={f.id} className={(tubs[f.id] ?? 0) <= 2 ? 'low' : ''}>
            <svg width="40" height="40" viewBox="0 0 60 60" aria-hidden="true"><Scoop x={30} y={30} r={22} f={f} seed={3} /></svg>
            <span><strong>{f.name}{f.invented && <em> NEW</em>}{special === f.id && <em className="sp"> ★ SPECIAL</em>}</strong><small>{tubs[f.id] ? `${tubs[f.id]} left` : 'All gone!'}</small></span>
            {(tubs[f.id] ?? 0) <= 2 && <button type="button" className="ic-btn sm" onClick={() => onChurn(f.id)}>Churn</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------- results ---------- */

function Results({ save, day, extra, reduced, onNext, onHome, onBook }: { save: IceSave; day: DayState | null; extra: DayExtra | null; reduced: boolean; onNext: () => void; onHome: () => void; onBook: () => void }) {
  const r = save.last;
  const fresh = newOn(save.day);
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  if (!r) return null;
  const st = r.stars;
  const tomorrow = eventFor(save.day);
  return (
    <section className="ic-results ic-panel">
      {st === 3 && !reduced && <div className="ic-confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <span key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 6) * 0.1}s`, background: ['#FF8FB1', '#7FD8B5', '#FFD36E', '#7FC4F5'][i % 4] }} />)}</div>}
      <p className="ic-eyebrow">Day {r.day} · closing time{extra && extra.event !== 'none' ? ` · ${eventFor(r.day).title}` : ''}</p>
      <h1 ref={h} tabIndex={-1}>{st === 3 ? 'Superstar day!' : st === 2 ? 'Lovely day!' : st === 1 ? 'Not bad!' : 'Tough day!'}</h1>
      <Stars n={st} label={`${st} of 3 stars for the day`} />
      <div className="ic-res-nums">
        <p><strong>{r.served}</strong><span>served</span></p>
        <p><strong>{r.perfect}</strong><span>perfect</span></p>
        <p><strong>{r.walked}</strong><span>walked out</span></p>
        {extra && <p><strong>{extra.mistakes}</strong><span>mistakes</span></p>}
        {extra && <p><strong>{extra.drips}</strong><span>drippy treats</span></p>}
        <p><strong>{fmt(r.tips)}</strong><span>in tips</span></p>
        <p className="big"><strong><Coin size={22} /> {fmt(r.earned + (extra?.bonus ?? 0))}</strong><span>into your wallet{r.earned >= save.best && r.earned > 0 ? ' · best day!' : ''}</span></p>
      </div>
      {extra && (
        <ul className="ic-res-extra">
          <li>✨ <strong>+{extra.xp} XP</strong></li>
          <li>{extra.rushOk ? '🏃 Rush hour survived: nobody walked out!' : '🏃 Rush hour: some customers gave up.'}</li>
          {extra.specials > 0 && <li>⭐ {extra.specials} special{extra.specials > 1 ? 's' : ''} served</li>}
          {extra.remembered > 0 && <li>🧠 {extra.remembered} usual{extra.remembered > 1 ? 's' : ''} from memory</li>}
          {(extra.fixes > 0 || extra.sweeps > 0) && <li>🔧 {extra.fixes} fix{extra.fixes === 1 ? '' : 'es'} · 🧹 {extra.sweeps} sweep{extra.sweeps === 1 ? '' : 's'}</li>}
          <li>{extra.bonus > 0 ? `🧽 Tidy-shop bonus: +${fmt(extra.bonus)}` : '🧽 No tidy-shop bonus (chores left, or someone walked out).'}</li>
        </ul>
      )}
      <LevelBar xp={save.xp} />
      {day && (
        <ul className="ic-res-list">
          {day.served.map((x, i) => (
            <li key={i}>
              <span aria-hidden="true"><Customer look={x.order.look} mood={x.walked ? 'upset' : x.stars === 3 ? 'happy' : x.stars === 2 ? 'ok' : 'upset'} size={36} /></span>
              <span><strong>{x.order.name}</strong><small>{x.walked ? 'Walked out' : `${x.order.items.length} item${x.order.items.length > 1 ? 's' : ''} · ${x.secs}s`}{x.order.fan ? ' · ordered your flavour' : ''}</small></span>
              <Stars n={x.stars} />
              <span className="ic-res-m">{fmt(x.pay)}{x.tip > 0 && <small>+{fmt(x.tip)}</small>}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="ic-unlock">
        <h2>Tomorrow</h2>
        <ul>
          <li><span aria-hidden="true">{tomorrow.emoji}</span> {tomorrow.title}{tomorrow.blurb ? `: ${tomorrow.blurb}` : ''}</li>
          {fresh.stations.map((s) => <li key={s.id}><span aria-hidden="true">{s.emoji}</span> {s.name}: {s.blurb}</li>)}
          {fresh.flavours.map((f) => <li key={f.id}><span aria-hidden="true">🍨</span> New flavour: {f.name}</li>)}
          {fresh.extras.length > 0 && <li><span aria-hidden="true">✨</span> {fresh.extras.map((x) => x.name).join(', ')}</li>}
          {lowSupplies(save.supplies).length > 0 && <li><span aria-hidden="true">📦</span> Restock: {lowSupplies(save.supplies).map((id) => SUPPLY_BY[id].name.toLowerCase()).join(', ')} running low.</li>}
        </ul>
      </div>
      <div className="ic-row center">
        <button type="button" className="ic-btn go big" onClick={onNext}>Next day: Day {save.day} →</button>
        <button type="button" className="ic-btn" onClick={onBook}>📖 Shore Book</button>
        <button type="button" className="ic-btn alt" onClick={onHome}>🏠 Home</button>
      </div>
    </section>
  );
}
