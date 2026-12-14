// Snip Lagoon, the hair salon you run. Customers come in and wait; you seat one in the chair, then wash, cut,
// colour, style, do their nails and add finishing touches, and show them the mirror. Between customers there are
// chores: sweep the floor, refill bottles, fix the dryer. Level up, collect stickers and looks, meet regulars, take
// on challenges, and decorate the salon. Pay goes in the shared wallet.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BusinessBridge } from '../businesses';
import { lsGet, lsSet } from '../lib/storage';
import { fmt } from '../lib/svg';
import { Hand, SalonHead, type Mood } from './Hair';
import { COLOURS, PRICES, SALON_KEY, grade, unlocked, wantedLook, type Grade, type HairLook, type SalonCustomer, type Service } from './look';
import {
  REGULAR_BY, SEASON_BY, dailySpecial, eventFor, levelPerks, nextHearts, planDay, seasonOf, type Arrival, type SalonEvent, type Season,
} from './people';
import {
  DECOR_BY, EMERGENCY_MULT, STICKER_BY, SUPPLIES, SUPPLY_IDS, addReview, bookFrom, challengeXp, dayStars, groupBonus, levelOf, loadSalon,
  makeReview, newStickers, r2, settle, upgradePerks, xpFor, type Level, type PayLine, type SalonSave, type Supply,
} from './progress';
import {
  CHALLENGES, challengeArrivals, challengeOver, challengeScore, challengeStars, dailyChallenge, isBetter, lowerIsBetter, type ChallengeDef, type RunResult,
} from './challenges';
import { Colour, Cut, Extras, Nails, Style, Wash, emptyNails, type NailWork, type StationProps } from './Stations';
import { SalonBook, Reviews, XpBar } from './Book';
import { Cupboard, Decorate } from './Shop';
import { SalonScene } from './Scene';
import { Confetti, FixDryer, LevelUp, Refill, StickerToast, Sweep } from './Chores';
import './salon.css';

type StationId = 'wash' | 'cut' | 'colour' | 'style' | 'nails' | 'extras';
const STATIONS: { id: StationId; label: string; needs: Service }[] = [
  { id: 'wash', label: '🫧 Wash', needs: 'wash' },
  { id: 'cut', label: '✂️ Cut', needs: 'cut' },
  { id: 'colour', label: '🎨 Colour', needs: 'colour' },
  { id: 'style', label: '💨 Style', needs: 'wash' }, // brush and dryer are there from level 1
  { id: 'nails', label: '💅 Nails', needs: 'nails' },
  { id: 'extras', label: '🎀 Extras', needs: 'extras' },
];
const SERVICE_ICON: Record<Service, string> = { wash: '🫧', cut: '✂️', colour: '🎨', streaks: '🌈', style: '💨', nails: '💅', extras: '🎀' };
const SERVICE_NAME: Record<Service, string> = { wash: 'Wash', cut: 'Cut', colour: 'Colour', streaks: 'Streaks', style: 'Style', nails: 'Nails', extras: 'Extras' };
const KIND_BADGE: Partial<Record<NonNullable<SalonCustomer['kind']>, string>> = { regular: '👋 Regular', critic: '📰 Critic', influencer: '📱 Influencer', bride: '💐 Wedding party', family: '👨‍👧 Family' };

type Mode = { kind: 'day' } | { kind: 'challenge'; def: ChallengeDef; seed: number; daily?: string };
interface Chair { c: SalonCustomer; hair: HairLook; sat: number; nails: NailWork; station: StationId; ouch: boolean; hot: boolean; peeked: boolean; calmUntil: number }
interface Served { id: number; name: string; stars: number; total: number; left?: boolean; mistakes: number; kind?: SalonCustomer['kind'] }
interface Group { kind: SalonCustomer['kind']; size: number; stars: number[]; paid: boolean }
interface Day {
  mode: Mode; arrivals: Arrival[]; queue: SalonCustomer[]; chair: Chair | null; served: Served[]; t: number; end: number;
  floor: number; dryer: { heat: number; broken: null | 'jam' | 'hot' }; jamAt: number; rushAt: number; rushLost: boolean; hadRush: boolean;
  event: SalonEvent; special: Service | null; level: number; groups: Record<number, Group>; bonus: PayLine[];
  swept: number; fixes: number; refills: number; xp: number; stickers: string[]; results: RunResult[];
}
interface MirrorView { c: SalonCustomer; hair: HairLook; g: Grade; lines: PayLine[]; total: number; xp: number; remembered: boolean }
type Chore = null | { kind: 'sweep' } | { kind: 'fix' } | { kind: 'refill'; s: Supply };

/** How long someone is happy to sit in the chair: longer for bigger jobs. */
const chairTime = (c: SalonCustomer, mult: number) => (70 + c.services.length * 35) * mult;
const DAY_OPEN_H = 9, DAY_CLOSE_H = 18;
const clock = (frac: number) => {
  const m = Math.round((DAY_OPEN_H + Math.min(1, frac) * (DAY_CLOSE_H - DAY_OPEN_H)) * 60);
  const h = Math.floor(m / 60), mm = m % 60;
  return `${((h + 11) % 12) + 1}:${String(mm - (mm % 5)).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
};

export default function Salon(b: BusinessBridge) {
  const { sfx, reduced } = b;
  const [save, setSave] = useState<SalonSave>(() => loadSalon(lsGet(SALON_KEY)));
  const saveRef = useRef(save);
  const [phase, setPhase] = useState<'morning' | 'open' | 'results' | 'challenges'>(b.start === 'challenges' ? 'challenges' : 'morning');
  const [day, setDayState] = useState<Day | null>(null);
  const dayRef = useRef<Day | null>(null);
  const [mood, setMood] = useState<Mood>('waiting');
  const [mirror, setMirror] = useState<MirrorView | null>(null);
  const [bubble, setBubble] = useState<{ text: string; k: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [paid, setPaid] = useState(false);
  const [chore, setChore] = useState<Chore>(null);
  const [book, setBook] = useState(false);
  const [deco, setDeco] = useState(false);
  const [levelUp, setLevelUp] = useState<Level | null>(null);
  const [toasts, setToasts] = useState<string[]>([]);
  const [party, setParty] = useState(false);
  const [msg, setMsg] = useState('');
  const moodT = useRef<number | undefined>(undefined);
  const usedRef = useRef(new Set<string>());

  const season: Season = save.season === 'auto' ? seasonOf(new Date()) : save.season;
  const level = levelOf(save.xp);
  const perks = levelPerks(level.n);
  const up = upgradePerks(save.decor);

  const setDay = useCallback((d: Day | null) => { dayRef.current = d; setDayState(d); }, []);
  const upd = useCallback((f: (d: Day) => Day) => { const d = dayRef.current; if (d) { const n = f(d); dayRef.current = n; setDayState(n); } }, []);

  /** Changes the save (and keeps it), then hands out new stickers and level-ups. */
  const commit = useCallback((f: (s: SalonSave) => SalonSave) => {
    const prev = saveRef.current;
    let next = f(prev);
    const got = newStickers(next);
    if (got.length) next = { ...next, stickers: [...next.stickers, ...got.map((g) => g.id)] };
    saveRef.current = next;
    setSave(next);
    lsSet(SALON_KEY, JSON.stringify(next));
    if (got.length) {
      setToasts((t) => [...t, ...got.map((g) => g.id)]);
      if (dayRef.current) upd((d) => ({ ...d, stickers: [...d.stickers, ...got.map((g) => g.id)] }));
      sfx('jingle');
    }
    if (levelOf(next.xp).n > levelOf(prev.xp).n) { setLevelUp(levelOf(next.xp)); sfx('levelup'); }
  }, [sfx, upd]);

  const say = useCallback((text: string) => setBubble({ text, k: Date.now() }), []);
  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => setBubble(null), 2600);
    return () => clearTimeout(t);
  }, [bubble]);
  const react = useCallback((m: Mood) => {
    setMood(m);
    clearTimeout(moodT.current);
    moodT.current = window.setTimeout(() => setMood('waiting'), 1400);
  }, []);
  useEffect(() => () => clearTimeout(moodT.current), []);
  useEffect(() => {
    if (!party) return;
    const t = setTimeout(() => setParty(false), 2200);
    return () => clearTimeout(t);
  }, [party]);

  /* ---------- opening up ---------- */

  const begin = (mode: Mode) => {
    const s = saveRef.current;
    let arrivals: Arrival[], rushAt = -1, event: SalonEvent, lvl: number;
    if (mode.kind === 'day') {
      const visits = Object.fromEntries(Object.entries(s.regulars).map(([k, v]) => [k, v.visits]));
      const plan = planDay({ day: s.day, level: level.n, rnd: Math.random, season, visits, viral: s.viral });
      ({ arrivals, rushAt, event } = plan);
      lvl = level.n;
    } else {
      arrivals = challengeArrivals(mode.def, mode.seed);
      event = { id: 'none', title: mode.def.title, emoji: mode.def.emoji, blurb: mode.def.blurb, payMult: 1, extra: 0 };
      lvl = mode.def.kit;
    }
    const groups: Record<number, Group> = {};
    for (const a of arrivals) if (a.c.group != null) { const g = (groups[a.c.group] ??= { kind: a.c.kind, size: 0, stars: [], paid: false }); g.size++; }
    const end = arrivals.length ? arrivals[arrivals.length - 1].at : 60;
    usedRef.current = new Set();
    setDay({
      mode, arrivals, queue: [], chair: null, served: [], t: 0, end: mode.kind === 'challenge' && mode.def.limit ? mode.def.limit : end + 90,
      floor: 0, dryer: { heat: 0, broken: null }, jamAt: mode.kind === 'day' ? Math.round(end * (0.35 + Math.random() * 0.3)) + 10 : -1,
      rushAt, rushLost: false, hadRush: rushAt >= 0 || arrivals.some((a) => a.c.rush), event,
      special: mode.kind === 'day' ? dailySpecial(s.day, lvl) : null, level: lvl, groups, bonus: [],
      swept: 0, fixes: 0, refills: 0, xp: 0, stickers: [], results: [],
    });
    setPhase('open');
    setPaid(false);
    setMirror(null);
    sfx('bell');
  };

  /* ---------- the clock ---------- */

  useEffect(() => {
    if (phase !== 'open') return;
    const iv = setInterval(() => {
      if (mirror || levelUp) return;
      const d = dayRef.current;
      if (!d) return;
      const seats = d.mode.kind === 'day' ? up.seats : 6;
      const drain = d.floor >= 8 ? 1.5 : 1;
      let queue = d.queue.map((c) => ({ ...c, patience: c.patience - drain }));
      const gone = queue.filter((c) => c.patience <= 0);
      queue = queue.filter((c) => c.patience > 0);
      let arrivals = d.arrivals;
      let came = 0;
      while (arrivals.length && arrivals[0].at <= d.t && queue.length < seats) { queue = [...queue, arrivals[0].c]; arrivals = arrivals.slice(1); came++; }
      const dryer = { ...d.dryer };
      if (!dryer.broken) dryer.heat = Math.max(0, dryer.heat - 0.02);
      let jammed = false;
      if (d.jamAt >= 0 && d.t >= d.jamAt && !dryer.broken) { dryer.broken = 'jam'; jammed = true; }
      const served = [...d.served, ...gone.map((c) => ({ id: c.id, name: c.name, stars: 0, total: 0, left: true, mistakes: 0, kind: c.kind }))];
      const groups = { ...d.groups };
      for (const c of gone) if (c.group != null && groups[c.group]) groups[c.group] = { ...groups[c.group], stars: [...groups[c.group].stars, 0] };
      upd(() => ({ ...d, queue, arrivals, dryer, jamAt: jammed ? -1 : d.jamAt, served, groups, rushLost: d.rushLost || gone.some((c) => c.rush), t: d.t + 1 }));
      if (came) sfx('bell');
      if (came >= 3) say('Rush hour! Everyone at once!');
      if (jammed) { sfx('alarm'); say('Uh-oh, the dryer jammed! Fix it with the 🔧 button.'); }
      if (gone.length) {
        sfx('aww');
        if (d.mode.kind === 'day') {
          commit((s) => {
            let reviews = s.reviews;
            const regulars = { ...s.regulars };
            for (const c of gone) {
              reviews = addReview(reviews, makeReview(c, 0, s.day, Math.random, true));
              if (c.regularId) { const r = regulars[c.regularId] ?? { visits: 0, hearts: 0 }; regulars[c.regularId] = { ...r, hearts: nextHearts(r.hearts, 0, true) }; }
            }
            return { ...s, reviews, regulars, stats: { ...s.stats, walkouts: s.stats.walkouts + gone.length, streak: 0 } };
          });
        } else upd((x) => ({ ...x, results: [...x.results, ...gone.map(() => ({ stars: 0, mistakes: 1 }))] }));
      }
    }, 1000);
    return () => clearInterval(iv);
  }, [phase, mirror, levelUp, up.seats, sfx, say, commit, upd]);

  // closing time: everyone's been seen (or the challenge is over)
  useEffect(() => {
    if (phase !== 'open' || !day || mirror) return;
    const done = !day.arrivals.length && !day.queue.length && !day.chair;
    const ch = day.mode.kind === 'challenge' ? day.mode.def : null;
    const out = ch && ((ch.limit && day.t >= ch.limit) || challengeOver(ch, day.results));
    if (done || out) { setPhase('results'); setChore(null); sfx('fanfare'); }
  }, [phase, day, mirror, sfx]);

  /* ---------- the chair ---------- */

  const seat = (c: SalonCustomer) => {
    if (!day || day.chair) { say('Finish with the person in the chair first.'); return; }
    upd((d) => ({ ...d, queue: d.queue.filter((x) => x.id !== c.id), chair: { c, hair: { ...c.start }, sat: d.t, nails: emptyNails(), station: 'wash', ouch: false, hot: false, peeked: false, calmUntil: 0 } }));
    setMood('waiting');
    sfx('plop');
    if (c.intro) say(`${c.name}: “${c.intro}”`);
  };
  const setHair = useCallback((f: (h: HairLook) => HairLook) => upd((d) => {
    if (!d.chair) return d;
    const before = d.chair.hair, after = f(before);
    const cutOff = before.length - after.length;
    const floor = d.floor + (cutOff > 0.2 ? Math.ceil(cutOff / 1.5) + 1 : 0) + (after.fringe && !before.fringe ? 1 : 0);
    return { ...d, floor, chair: { ...d.chair, hair: after } };
  }), [upd]);
  const setNails = useCallback((n: NailWork) => upd((d) => (d.chair ? { ...d, chair: { ...d.chair, nails: n } } : d)), [upd]);
  const setStation = (s: StationId) => upd((d) => (d.chair ? { ...d, chair: { ...d.chair, station: s } } : d));

  const chair = day?.chair ?? null;
  const chairLeft = chair ? Math.max(0, 1 - (day!.t - chair.sat) / chairTime(chair.c, up.chairTime)) : 1;

  /** Take from the bottle on the shelf (once per customer). Challenges bring their own kit. */
  const use = useCallback((s: Supply) => {
    const d = dayRef.current;
    if (!d?.chair || d.mode.kind === 'challenge') return true;
    const key = d.chair.c.id + ':' + s;
    if (usedRef.current.has(key)) return true;
    const sv = saveRef.current;
    if (sv.shelf[s] <= 0) { say(`The ${SUPPLIES[s].name.toLowerCase()} is empty! Refill the bottle.`); setChore({ kind: 'refill', s }); return false; }
    usedRef.current.add(key);
    commit((x) => ({ ...x, shelf: { ...x.shelf, [s]: x.shelf[s] - 1 } }));
    return true;
  }, [commit, say]);
  const heatDryer = useCallback((n: number) => {
    const d = dayRef.current;
    if (!d || d.dryer.broken) return;
    const heat = Math.max(0, Math.min(1, d.dryer.heat + (n > 0 ? n * up.dryerHeat : n)));
    if (heat >= 1) { upd((x) => ({ ...x, dryer: { heat: 1, broken: 'hot' } })); sfx('alarm'); say('The dryer overheated! Fix it with the 🔧 button.'); return; }
    upd((x) => ({ ...x, dryer: { ...x.dryer, heat } }));
  }, [upd, up.dryerHeat, sfx, say]);

  const showMirror = () => {
    if (!chair || !day) return;
    const c = chair.c;
    const strict = c.kind === 'critic' || c.kind === 'influencer';
    const g = grade(c, chair.hair, chairLeft, { strict, hot: chair.hot });
    const reg = c.regularId ? save.regulars[c.regularId] : undefined;
    const remembered = !!reg && reg.visits > 0 && !chair.peeked;
    const care = day.floor < 5 && !chair.ouch;
    const { lines, total } = day.mode.kind === 'day'
      ? settle(c, g, { special: day.special, level: level.n, tipMult: perks.tipMult, eventMult: day.event.payMult, remembered, care })
      : { lines: [], total: 0 };
    setMirror({ c, hair: chair.hair, g, lines, total, xp: xpFor(g.stars, c), remembered });
    sfx(g.stars === 3 ? 'cheer' : g.stars === 0 ? 'aww' : 'ding');
    if (g.stars === 3) setParty(true);
  };

  const goodbye = () => {
    if (!mirror || !day) return;
    const { c, g, total, xp, hair, remembered } = mirror;
    const isDay = day.mode.kind === 'day';
    // groups: a bonus when everyone did well
    let bonus: PayLine | null = null;
    const groups = { ...day.groups };
    if (c.group != null && groups[c.group]) {
      const gr = { ...groups[c.group], stars: [...groups[c.group].stars, g.stars] };
      const amt = groupBonus(gr.kind, gr.stars, gr.size);
      if (amt && !gr.paid && isDay) { gr.paid = true; bonus = { label: gr.kind === 'bride' ? 'Wedding party bonus' : 'Family bonus', amount: amt }; }
      groups[c.group] = gr;
    }
    upd((d) => ({
      ...d, chair: null, groups, bonus: bonus ? [...d.bonus, bonus] : d.bonus, xp: d.xp + xp,
      served: [...d.served, { id: c.id, name: c.name, stars: g.stars, total, mistakes: g.mistakes, kind: c.kind }],
      results: [...d.results, { stars: g.stars, mistakes: g.mistakes }],
    }));
    setMirror(null);
    if (bonus) { say(`${bonus.label}: +${fmt(bonus.amount)}!`); setParty(true); }
    if (total > 0) sfx('chaching');
    commit((s) => {
      const st = { ...s.stats };
      st.served++; st.mistakes += g.mistakes;
      if (g.stars === 3) { st.perfect++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } else st.streak = 0;
      if (c.kind === 'critic' && g.stars === 3) st.critic3++;
      if (c.kind === 'influencer' && g.stars === 3) st.viral++;
      if (c.wriggly && g.stars === 3) st.wriggly3++;
      if (c.seasonal && g.stars >= 2) st.seasonal++;
      if (bonus && c.kind === 'family') st.families++;
      if (bonus && c.kind === 'bride') st.weddings++;
      const regulars = { ...s.regulars };
      if (c.regularId) {
        st.regulars++;
        if (remembered && g.stars === 3) st.remembered++;
        const r = regulars[c.regularId] ?? { visits: 0, hearts: 0 };
        regulars[c.regularId] = { visits: r.visits + 1, hearts: nextHearts(r.hearts, g.stars, false) };
      }
      const add = g.stars >= 2 ? bookFrom(c, hair).filter((id) => !s.book.includes(id)) : [];
      return {
        ...s, xp: s.xp + xp, stats: st, regulars, book: [...s.book, ...add],
        perfect: s.perfect + (g.stars === 3 && isDay ? 1 : 0),
        reviews: isDay ? addReview(s.reviews, makeReview(c, g.stars, s.day, Math.random)) : s.reviews,
        viral: s.viral || (c.kind === 'influencer' && g.stars === 3),
      };
    });
  };

  /* ---------- chores ---------- */

  const swept = (n: number) => {
    upd((d) => ({ ...d, floor: 0, swept: d.swept + 1 }));
    setChore(null);
    say(`Spotless! (${n} clumps swept)`);
    commit((s) => ({ ...s, stats: { ...s.stats, swept: s.stats.swept + 1 } }));
  };
  const fixed = () => {
    upd((d) => ({ ...d, dryer: { heat: 0, broken: null }, fixes: d.fixes + 1 }));
    setChore(null);
    say('The dryer is working again!');
    commit((s) => ({ ...s, stats: { ...s.stats, fixes: s.stats.fixes + 1 } }));
  };
  const refilled = (s: Supply, spilt: boolean) => {
    commit((x) => ({ ...x, stock: { ...x.stock, [s]: x.stock[s] - 1 }, shelf: { ...x.shelf, [s]: SUPPLIES[s].uses }, stats: { ...x.stats, refills: x.stats.refills + 1 } }));
    upd((d) => ({ ...d, refills: d.refills + 1, floor: d.floor + (spilt ? 2 : 0) }));
    setChore(null);
    say(spilt ? 'Oops, it overflowed! Refilled, but the floor needs a mop.' : 'Bottle refilled!');
  };
  const emergency = (s: Supply) => {
    const price = SUPPLIES[s].price * EMERGENCY_MULT;
    if (!b.spend(price, `Snip Lagoon: emergency ${SUPPLIES[s].name.toLowerCase()}`)) { say('Not enough money in your wallet!'); return; }
    commit((x) => ({ ...x, stock: { ...x.stock, [s]: x.stock[s] + 1 } }));
    sfx('chaching');
  };
  const buySupply = (s: Supply, n: number) => {
    const price = r2(SUPPLIES[s].price * n);
    if (!b.spend(price, `Snip Lagoon: ${n} × ${SUPPLIES[s].name.toLowerCase()}`)) { setMsg('Not enough money in your wallet.'); sfx('bump'); return; }
    commit((x) => ({ ...x, stock: { ...x.stock, [s]: x.stock[s] + n } }));
    setMsg(`Bought ${n} ${SUPPLIES[s].name.toLowerCase()}.`);
    sfx('chaching');
  };
  const buyDecor = (id: string) => {
    const it = DECOR_BY[id];
    if (!it || save.decor.includes(id)) return;
    if (!b.spend(it.price, `Snip Lagoon: ${it.name}`)) { setMsg('Not enough money in your wallet.'); sfx('bump'); return; }
    commit((x) => ({ ...x, decor: [...x.decor, id], theme: it.kind === 'theme' ? id : x.theme }));
    sfx('chaching'); setParty(true);
  };

  /* ---------- closing ---------- */

  const dayTotal = day ? r2(day.served.reduce((a, s) => a + s.total, 0) + day.bonus.reduce((a, x) => a + x.amount, 0)) : 0;
  const dayStarList = day ? day.served.map((s) => s.stars) : [];
  const ch = day?.mode.kind === 'challenge' ? day.mode : null;
  const chScore = ch && day ? challengeScore(ch.def, day.results, day.t) : 0;
  const chFinished = ch && day ? (lowerIsBetter(ch.def) ? !day.arrivals.length && !day.queue.length && !day.chair && day.results.length > 0 : true) : false;
  const chStars = ch && chFinished ? challengeStars(ch.def, chScore) : 0;
  const [newBest, setNewBest] = useState(false);

  /** Pay out the day (or record the challenge) and save. `finished`: the whole day was played, so tomorrow comes. */
  const payOut = (finished: boolean) => {
    if (paid || !day) return;
    setPaid(true);
    if (day.mode.kind === 'challenge') {
      const { def, daily } = day.mode;
      const better = chFinished && isBetter(def, chScore, saveRef.current.challengeBest[def.id]);
      setNewBest(better && finished);
      if (!finished) return;
      commit((s) => ({
        ...s, xp: s.xp + challengeXp(chStars),
        challengeBest: better ? { ...s.challengeBest, [def.id]: chScore } : s.challengeBest,
        challengeStars: { ...s.challengeStars, [def.id]: Math.max(s.challengeStars[def.id] ?? 0, chStars) },
        daily: daily ? { date: daily, best: s.daily?.date === daily && !isBetter(def, chScore, s.daily.best) ? s.daily.best : chScore, stars: Math.max(s.daily?.date === daily ? s.daily.stars : 0, chStars) } : s.daily,
        stats: { ...s.stats, challenges: s.stats.challenges + 1, dailies: s.stats.dailies + (daily ? 1 : 0) },
      }));
      if (chStars >= 2) setParty(true);
      return;
    }
    const ds = dayStars(dayStarList);
    commit((s) => ({
      ...s,
      day: finished ? s.day + 1 : s.day,
      best: Math.max(s.best, dayTotal),
      earned: r2(s.earned + dayTotal),
      xp: s.xp + (finished ? ds * 5 : 0),
      viral: finished ? false : s.viral,
      stats: {
        ...s.stats, days: s.stats.days + (finished ? 1 : 0),
        rushes: s.stats.rushes + (finished && day.hadRush && !day.rushLost ? 1 : 0),
        proms: s.stats.proms + (finished && day.event.id === 'prom' ? 1 : 0),
      },
    }));
    if (dayTotal > 0) b.earn(dayTotal);
    if (finished && ds >= 2) setParty(true);
  };
  useEffect(() => { if (phase === 'results') payOut(true); }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const exit = () => {
    if (phase === 'open') { setLeaving(true); return; }
    b.onExit();
  };
  const closeNow = (home: boolean) => {
    payOut(false); setLeaving(false); setChore(null);
    if (home) b.onExit(); else { setDay(null); setPhase(ch ? 'challenges' : 'morning'); }
  };

  const wriggle = !!chair?.c.wriggly && !!day && day.t >= chair.calmUntil;
  const props: StationProps | null = chair && day ? {
    c: chair.c, hair: chair.hair, setHair, day: day.level, sfx, say, react, mood: mood === 'waiting' ? (chairLeft < 0.3 ? 'upset' : chairLeft < 0.6 ? 'ok' : 'waiting') : mood,
    nails: chair.nails, setNails, use, ouch: () => upd((d) => (d.chair ? { ...d, chair: { ...d.chair, ouch: true } } : d)),
    wriggle, perks: { wash: up.wash, dryerSpeed: up.dryerSpeed, dryerHeat: up.dryerHeat }, dryer: day.dryer, heatDryer,
    setHot: () => upd((d) => (d.chair ? { ...d, chair: { ...d.chair, hot: true } } : d)),
  } : null;
  const u = unlocked(day?.level ?? level.n);
  const daily = dailyChallenge(new Date());
  const reg = chair?.c.regularId ? REGULAR_BY[chair.c.regularId] : null;
  const regVisits = chair?.c.regularId ? save.regulars[chair.c.regularId]?.visits ?? 0 : 0;
  const hideOrder = !!chair && ((chair.c.picture) || (!!reg && regVisits > 0 && !chair.peeked));
  const toast = toasts.length ? STICKER_BY[toasts[0]] : null;
  const dismissToast = useCallback(() => setToasts((t) => t.slice(1)), []);
  const emptyShelf = SUPPLY_IDS.filter((s) => save.shelf[s] <= 0);
  const morningEvent = eventFor(save.day, level.n);

  return (
    <div className={'sl-root' + (reduced ? ' sl-reduced' : '')}>
      <header className="sl-bar">
        <span className="sl-logo"><span aria-hidden="true">💇</span> Snip Lagoon</span>
        <span className="sl-day">{ch ? `${ch.def.emoji} ${ch.def.title}` : `Day ${phase === 'results' && paid ? save.day - 1 : save.day}`}</span>
        <span className="sl-lvl" title={`${save.xp} XP`}>Lv {level.n}</span>
        <span className="sl-wallet" aria-label={`Wallet ${fmt(b.wallet)}`}>🪙 {fmt(b.wallet)}</span>
        <button type="button" className="sl-btn sm" onClick={exit}><span aria-hidden="true">🏠</span> Home</button>
      </header>

      <main className="sl-main">
        {phase === 'morning' && (
          <>
            <section className="sl-hero">
              <SalonScene decor={save.decor} theme={save.theme} season={season} />
              <div className="sl-hero-txt">
                <p className="sl-eyebrow">Good morning! · Day {save.day}{season !== 'none' ? ` · ${SEASON_BY[season].emoji} ${SEASON_BY[season].label}` : ''}</p>
                <h1>Snip Lagoon</h1>
                <XpBar xp={save.xp} />
                {morningEvent.id !== 'none' && <p className="sl-event"><strong>{morningEvent.emoji} {morningEvent.title}!</strong> {morningEvent.blurb}</p>}
                <p className="sl-special"><strong>📋 Today’s special:</strong> {SERVICE_ICON[dailySpecial(save.day, level.n)]} {SERVICE_NAME[dailySpecial(save.day, level.n)]} pays {fmt(3)} extra.
                  {season !== 'none' && <> <strong>{SEASON_BY[season].emoji} Season’s look:</strong> {SEASON_BY[season].look} (+{fmt(2)}).</>}</p>
                {save.viral && <p className="sl-new">📱 You went viral! One more customer is coming today.</p>}
                {emptyShelf.length > 0 && <p className="sl-warn">⚠️ Empty on the shelf: {emptyShelf.map((s) => SUPPLIES[s].name).join(', ')}. You’ll need to refill during the day.</p>}
                <div className="sl-row start">
                  <button type="button" className="sl-btn go big" onClick={() => begin({ kind: 'day' })}>✂️ Open the salon</button>
                  <button type="button" className="sl-btn" onClick={() => setPhase('challenges')} disabled={!perks.challenges} title={perks.challenges ? undefined : 'Opens at level 3'}>🏆 Challenges{perks.challenges ? '' : ' (level 3)'}</button>
                  <button type="button" className="sl-btn" onClick={() => setBook(true)}>📒 Salon book</button>
                  <button type="button" className="sl-btn" onClick={() => setDeco(true)}>🪄 Decorate</button>
                </div>
                {save.best > 0 && <p className="sl-stat">Best day <strong>{fmt(save.best)}</strong> · Earned here <strong>{fmt(save.earned)}</strong> · Perfect looks <strong>{save.perfect}</strong> · Stickers <strong>{save.stickers.length}</strong></p>}
                <ul className="sl-prices" aria-label="Price list">
                  {(Object.keys(PRICES) as Service[]).filter((s) => unlocked(level.n).has(s)).map((s) => <li key={s}><span aria-hidden="true">{SERVICE_ICON[s]}</span> {SERVICE_NAME[s]} <strong>{fmt(PRICES[s])}</strong></li>)}
                </ul>
              </div>
            </section>
            {msg && <p className="sl-hint" role="status">{msg}</p>}
            <div className="sl-two">
              <Cupboard save={save} buy={buySupply} />
              <section className="sl-panel" aria-labelledby="sl-rev-h"><h3 id="sl-rev-h">📰 Reviews wall</h3><Reviews save={save} few={4} /></section>
            </div>
          </>
        )}

        {phase === 'challenges' && (
          <section className="sl-challenges" aria-labelledby="sl-ch-h">
            <div className="sl-book-top"><h1 id="sl-ch-h">🏆 Salon challenges</h1><button type="button" className="sl-btn sm" onClick={() => setPhase('morning')}>← Back</button></div>
            <div className="sl-ch-card daily">
              <div>
                <p className="sl-eyebrow">Daily challenge · {daily.key}</p>
                <h2>{daily.def.emoji} {daily.def.title}</h2>
                <p>{daily.def.blurb} Everyone gets the same customers today.</p>
                {save.daily?.date === daily.key && <p className="sl-stat">Today’s best: <strong>{save.daily.best} {daily.def.unit}</strong> <span className="sl-stars">{'★'.repeat(save.daily.stars)}{'☆'.repeat(3 - save.daily.stars)}</span></p>}
              </div>
              <button type="button" className="sl-btn go" onClick={() => begin({ kind: 'challenge', def: daily.def, seed: daily.seed, daily: daily.key })}>Play the daily</button>
            </div>
            <ul className="sl-ch-list">
              {CHALLENGES.map((c) => {
                const open = level.n >= c.level;
                const st = save.challengeStars[c.id] ?? 0;
                return (
                  <li key={c.id} className={'sl-ch-card' + (open ? '' : ' locked')}>
                    <div>
                      <h2>{c.emoji} {c.title}</h2>
                      <p>{c.blurb}</p>
                      <p className="sl-stat"><span className="sl-stars" aria-label={`${st} of 3 stars`}>{'★'.repeat(st)}{'☆'.repeat(3 - st)}</span> {save.challengeBest[c.id] != null ? <>Best: <strong>{save.challengeBest[c.id]} {c.unit}</strong></> : 'Not played yet'} · ★ {c.stars.join(' / ')} {c.unit}</p>
                    </div>
                    <button type="button" className="sl-btn go" disabled={!open} onClick={() => begin({ kind: 'challenge', def: c, seed: Math.floor(Math.random() * 1e9) })}>{open ? 'Play' : `🔒 Level ${c.level}`}</button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {phase === 'open' && day && (
          <>
            <div className="sl-status">
              <span className="sl-clock" aria-label="Time">{ch ? (ch.def.limit ? `⏱️ ${Math.max(0, ch.def.limit - day.t)}s left` : `⏱️ ${day.t}s`) : `🕘 ${clock(day.t / day.end)}`}</span>
              {ch && <span className="sl-chip on">Score: {chScore} {ch.def.unit}</span>}
              {day.event.id !== 'none' && !ch && <span className="sl-chip">{day.event.emoji} {day.event.title}</span>}
              {day.special && <span className="sl-chip">📋 {SERVICE_NAME[day.special]} special</span>}
              {day.rushAt >= 0 && day.t >= day.rushAt && day.t < day.rushAt + 60 && <span className="sl-chip rush" role="status">🏃 Rush hour!</span>}
              <span className="sl-chores" role="group" aria-label="Chores">
                <button type="button" className={'sl-chore-btn' + (day.floor >= 5 ? ' warn' : '')} onClick={() => setChore({ kind: 'sweep' })} disabled={day.floor === 0} aria-label={`Sweep the floor: ${day.floor} clumps of hair`}>🧹 {day.floor}</button>
                <button type="button" className={'sl-chore-btn' + (day.dryer.broken ? ' warn' : '')} onClick={() => setChore({ kind: 'fix' })} disabled={!day.dryer.broken} aria-label={day.dryer.broken ? 'Fix the dryer' : 'The dryer is working'}>🔧 {day.dryer.broken ? 'Fix!' : `${Math.round(day.dryer.heat * 100)}°`}</button>
                {day.mode.kind === 'day' && SUPPLY_IDS.map((s) => (
                  <button key={s} type="button" className={'sl-chore-btn' + (save.shelf[s] <= 0 ? ' warn' : '')} onClick={() => setChore({ kind: 'refill', s })} disabled={save.shelf[s] > 0} aria-label={`${SUPPLIES[s].name}: ${save.shelf[s]} uses left${save.shelf[s] <= 0 ? ', refill it' : ''}`}>{SUPPLIES[s].emoji} {save.shelf[s]}</button>
                ))}
              </span>
            </div>
            <section className="sl-waiting" aria-label="Waiting area">
              <h2>Waiting <small>{day.arrivals.length > 0 ? `${day.arrivals.length} more coming` : 'nobody else coming'}</small></h2>
              <div className="sl-seats" style={{ gridTemplateColumns: `repeat(${Math.max(4, day.mode.kind === 'day' ? up.seats : 6)},1fr)` }}>
                {day.queue.map((c) => {
                  const p = c.patience / c.maxPatience;
                  const m: Mood = p < 0.3 ? 'upset' : p < 0.6 ? 'ok' : 'waiting';
                  return (
                    <button key={c.id} type="button" className={'sl-wait' + (p < 0.3 ? ' cross' : '') + (c.kind && c.kind !== 'normal' ? ' special' : '')} onClick={() => seat(c)} aria-label={`${c.name}${c.kind && KIND_BADGE[c.kind] ? ' (' + KIND_BADGE[c.kind] + ')' : ''}: ${p < 0.3 ? 'getting cross. ' : ''}Tap to seat them.`}>
                      <SalonHead h={c.start} skin={c.look.skin} mood={m} seed={c.id} cape={c.look.shirt} className="sl-wait-head" />
                      <span className="sl-wait-name">{c.name.replace(/^The bride, /, '👰 ')}</span>
                      {c.kind && KIND_BADGE[c.kind] && <span className="sl-badge">{KIND_BADGE[c.kind]!.split(' ')[0]}</span>}
                      {c.wriggly && <span className="sl-badge l" title="Can’t sit still">🌀</span>}
                      <span className="sl-pat" aria-hidden="true"><i style={{ width: `${p * 100}%` }} /></span>
                    </button>
                  );
                })}
                {Array.from({ length: Math.max(0, (day.mode.kind === 'day' ? up.seats : 6) - day.queue.length) }, (_, i) => <span key={'e' + i} className="sl-wait empty" aria-hidden="true">🪑</span>)}
              </div>
            </section>

            {chair && props ? (
              <section className="sl-work">
                <div className="sl-ticket">
                  <div className="sl-ticket-who">
                    <strong>{chair.c.name}</strong>
                    {chair.c.kind && KIND_BADGE[chair.c.kind] && <span className="sl-badge in">{KIND_BADGE[chair.c.kind]}</span>}
                    <button type="button" className="sl-btn go sm sl-mirror-btn" onClick={showMirror}>🪞 Mirror: all done</button>
                    <span className="sl-pat big" role="progressbar" aria-label="Time in the chair" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(chairLeft * 100)}><i style={{ width: `${chairLeft * 100}%` }} /></span>
                  </div>
                  {chair.c.picture ? (
                    <div className="sl-picture">
                      <figure><SalonHead h={wantedLook(chair.c)} skin={chair.c.look.skin} mood="happy" seed={chair.c.id} cape={chair.c.look.shirt} title="The picture they want" />
                        {chair.c.want.nails && <Hand skin={chair.c.look.skin} nails={Array(5).fill(COLOURS[chair.c.want.nails].hex)} art={Array(5).fill(chair.c.want.nailArt ?? null)} size={70} />}
                      </figure>
                      <p className="sl-says">“{chair.c.says}” <small>(They show you a picture. Match it!)</small></p>
                    </div>
                  ) : hideOrder ? (
                    <p className="sl-says">“{chair.c.says}” <button type="button" className="sl-link" onClick={() => upd((d) => (d.chair ? { ...d, chair: { ...d.chair, peeked: true } } : d))}>📒 Peek at the book (no remember bonus)</button></p>
                  ) : <p className="sl-says">“{chair.c.says}”</p>}
                  {!hideOrder && !chair.c.picture && <ul className="sl-jobs">{chair.c.services.map((s) => <li key={s}><span aria-hidden="true">{SERVICE_ICON[s]}</span> {SERVICE_NAME[s]}</li>)}</ul>}
                  {(chair.c.wriggly || chair.c.delicate) && (
                    <div className="sl-row start">
                      {chair.c.wriggly && (wriggle
                        ? <button type="button" className="sl-btn sm" onClick={() => { upd((d) => (d.chair ? { ...d, chair: { ...d.chair, calmUntil: d.t + 30 } } : d)); sfx('pop'); react('happy'); say('Mmm, a lolly! They’re sitting still now.'); }}>🍭 Give a lolly (they can’t sit still!)</button>
                        : <span className="sl-chip">🍭 Sitting still for {Math.max(0, chair.calmUntil - day.t)}s</span>)}
                      {chair.c.delicate && <span className="sl-chip">🪶 Delicate hair: low heat</span>}
                    </div>
                  )}
                </div>
                <div className="sl-tabs" role="tablist" aria-label="Stations">
                  {STATIONS.filter((s) => u.has(s.needs)).map((s) => (
                    <button key={s.id} type="button" role="tab" aria-selected={chair.station === s.id} className={'sl-tab' + (chair.station === s.id ? ' on' : '')} onClick={() => { setStation(s.id); sfx('tap'); }}>{s.label}</button>
                  ))}
                </div>
                <div className={wriggle ? 'sl-wriggle' : undefined}>
                  {chair.station === 'wash' && <Wash {...props} />}
                  {chair.station === 'cut' && <Cut {...props} />}
                  {chair.station === 'colour' && <Colour {...props} />}
                  {chair.station === 'style' && <Style {...props} />}
                  {chair.station === 'nails' && <Nails {...props} />}
                  {chair.station === 'extras' && <Extras {...props} />}
                </div>
              </section>
            ) : (
              <section className="sl-empty-chair">
                <SalonScene decor={save.decor} theme={save.theme} season={season} floor={day.floor} small />
                <p>{day.queue.length ? 'Tap someone in the waiting area to seat them in the chair.' : 'Waiting for the next customer… a good time for chores!'}</p>
              </section>
            )}
            {bubble && <p key={bubble.k} className="sl-bubble" role="status">{bubble.text}</p>}
          </>
        )}

        {phase === 'results' && day && (
          <section className="sl-results">
            {ch ? (
              <>
                <h1>{ch.def.emoji} {ch.def.title}: done!</h1>
                <p className="sl-total">Score: <strong>{chScore} {ch.def.unit}</strong>{!chFinished && ' (not finished)'}</p>
                <p className="sl-stars big" aria-label={`${chStars} out of 3 stars`}>{'★'.repeat(chStars)}{'☆'.repeat(3 - chStars)}</p>
                {newBest && <p className="sl-new">🏅 New best score!</p>}
                <p className="sl-hint">★ {ch.def.stars.join(' / ')} {ch.def.unit}{lowerIsBetter(ch.def) ? ' (lower is better)' : ''} · +{challengeXp(chStars)} XP</p>
              </>
            ) : (
              <>
                <h1>Closing time!</h1>
                <p className="sl-stars big" aria-label={`Today: ${dayStars(dayStarList)} out of 3 stars`}>{'★'.repeat(dayStars(dayStarList))}{'☆'.repeat(3 - dayStars(dayStarList))}</p>
                <p className="sl-total">You earned <strong>{fmt(dayTotal)}</strong> today. It’s gone in your wallet.</p>
                <ul className="sl-daystats">
                  <li><strong>{day.served.filter((s) => !s.left).length}</strong> customers</li>
                  <li><strong>{day.served.filter((s) => s.stars === 3).length}</strong> perfect</li>
                  <li><strong>{day.served.filter((s) => s.left).length}</strong> walked out</li>
                  <li><strong>{day.served.reduce((a, s) => a + s.mistakes, 0)}</strong> mistakes</li>
                  <li><strong>{day.swept}</strong> sweeps</li>
                  <li><strong>{day.fixes}</strong> dryer fixes</li>
                  <li><strong>{day.refills}</strong> refills</li>
                  <li><strong>+{day.xp + dayStars(dayStarList) * 5}</strong> XP</li>
                </ul>
                {day.hadRush && <p className={day.rushLost ? 'sl-warn' : 'sl-new'}>{day.rushLost ? '🏃 Someone walked out in the rush.' : '🏃 You survived the rush hour!'}</p>}
                {day.bonus.map((x, i) => <p key={i} className="sl-new">🎉 {x.label}: +{fmt(x.amount)}</p>)}
              </>
            )}
            <ul className="sl-served">
              {day.served.map((s) => (
                <li key={s.id + (s.left ? 'x' : '')}>
                  <span>{s.name}</span>
                  <span className="sl-stars" aria-label={s.left ? 'walked out' : `${s.stars} stars`}>{s.left ? '🚪 walked out' : '★'.repeat(s.stars) + '☆'.repeat(3 - s.stars)}</span>
                  <span>{ch ? (s.mistakes ? `${s.mistakes} slip${s.mistakes > 1 ? 's' : ''}` : '') : fmt(s.total)}</span>
                </li>
              ))}
            </ul>
            {day.stickers.length > 0 && <p className="sl-new">⭐ New stickers: {day.stickers.map((id) => STICKER_BY[id]?.emoji + ' ' + STICKER_BY[id]?.title).join(', ')}</p>}
            <XpBar xp={save.xp} />
            {!ch && <p className="sl-hint">Tomorrow: {(() => { const e = eventFor(save.day, level.n); return e.id !== 'none' ? `${e.emoji} ${e.title}. ` : ''; })()}Special: {SERVICE_NAME[dailySpecial(save.day, level.n)]}.</p>}
            <div className="sl-row">
              {ch
                ? <button type="button" className="sl-btn go big" onClick={() => { setPhase('challenges'); setDay(null); }}>🏆 Back to challenges</button>
                : <button type="button" className="sl-btn go big" onClick={() => { setPhase('morning'); setDay(null); }}>☀️ Next day</button>}
              <button type="button" className="sl-btn" onClick={b.onExit}>🏠 Home</button>
            </div>
          </section>
        )}
      </main>

      {mirror && (
        <div className="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-mirror-h">
          {mirror.g.stars === 3 && <Confetti reduced={reduced} />}
          <div className="sl-card sl-mirror">
            <h2 id="sl-mirror-h">🪞 {mirror.c.name} takes a look…</h2>
            <div className="sl-compare">
              <figure><SalonHead h={mirror.c.start} skin={mirror.c.look.skin} mood="waiting" seed={mirror.c.id} /><figcaption>Before</figcaption></figure>
              <figure className="after"><SalonHead h={{ ...mirror.hair, dirty: 0, lather: 0 }} skin={mirror.c.look.skin} mood={mirror.g.stars === 3 ? 'wow' : mirror.g.stars === 2 ? 'happy' : mirror.g.stars === 1 ? 'ok' : 'upset'} seed={mirror.c.id} cape={mirror.c.look.shirt} /><figcaption>After</figcaption></figure>
              <figure className="wanted"><SalonHead h={wantedLook(mirror.c)} skin={mirror.c.look.skin} mood="happy" seed={mirror.c.id} cape={mirror.c.look.shirt} /><figcaption>What they wanted</figcaption></figure>
            </div>
            <p className="sl-stars big" aria-label={`${mirror.g.stars} out of 3 stars`}>{'★'.repeat(mirror.g.stars)}{'☆'.repeat(3 - mirror.g.stars)}</p>
            <ul className="sl-marks">{mirror.g.marks.map((m, i) => <li key={i} className={m.ok ? 'ok' : 'no'}><span aria-hidden="true">{m.ok ? '✅' : m.part > 0 ? '🤏' : '❌'}</span> {m.note}</li>)}</ul>
            {mirror.lines.length > 0 && <ul className="sl-bill">{mirror.lines.map((l, i) => <li key={i} className={l.amount < 0 ? 'minus' : ''}><span>{l.label}</span><strong>{l.amount < 0 ? '−' + fmt(-l.amount) : fmt(l.amount)}</strong></li>)}</ul>}
            <p className="sl-total">{day?.mode.kind === 'day' ? fmt(mirror.total) : ''} {mirror.xp > 0 && <small>+{mirror.xp} XP</small>}</p>
            {mirror.remembered && mirror.g.stars === 3 && <p className="sl-new">🧠 You remembered the usual!</p>}
            <button type="button" className="sl-btn go big" onClick={goodbye} autoFocus>👋 Say goodbye</button>
          </div>
        </div>
      )}

      {chore?.kind === 'sweep' && day && <Sweep n={day.floor} sfx={sfx} onDone={swept} onClose={() => setChore(null)} />}
      {chore?.kind === 'fix' && day?.dryer.broken && <FixDryer why={day.dryer.broken} sfx={sfx} onDone={fixed} onClose={() => setChore(null)} />}
      {chore?.kind === 'refill' && <Refill supply={chore.s} stock={save.stock[chore.s]} price={SUPPLIES[chore.s].price * EMERGENCY_MULT} sfx={sfx} onDone={(sp) => refilled(chore.s, sp)} onBuy={() => emergency(chore.s)} onClose={() => setChore(null)} />}

      {book && <SalonBook save={save} onClose={() => setBook(false)} />}
      {deco && <Decorate save={save} season={season} buy={buyDecor} setTheme={(id) => commit((s) => ({ ...s, theme: id }))} setSeason={(x) => commit((s) => ({ ...s, season: x }))} onClose={() => setDeco(false)} />}
      {levelUp && <LevelUp level={levelUp} reduced={reduced} onClose={() => setLevelUp(null)} />}
      {toast && <StickerToast key={toast.id} s={toast} onDone={dismissToast} />}
      {party && !levelUp && !mirror && <Confetti reduced={reduced} />}

      {leaving && (
        <div className="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-leave-h">
          <div className="sl-card">
            <h2 id="sl-leave-h">{ch ? 'Stop the challenge?' : 'Close the salon early?'}</h2>
            <p>{ch ? 'Your score won’t count.' : `Anyone still waiting or in the chair will go home. You keep the ${fmt(dayTotal)} you've earned, but you'll play Day ${save.day} again.`}</p>
            <div className="sl-row">
              <button type="button" className="sl-btn" onClick={() => setLeaving(false)} autoFocus>Keep working</button>
              <button type="button" className="sl-btn" onClick={() => closeNow(false)}>{ch ? 'Back to challenges' : 'Close up'}</button>
              <button type="button" className="sl-btn go" onClick={() => closeNow(true)}>Go home</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
