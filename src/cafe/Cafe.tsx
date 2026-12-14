// Latte Lagoon, the seaside café you run. Mornings: restock, buy upgrades and decorations. Then open up: take
// orders at the counter and make each one step by step (grind, tamp, pull the shot, steam the milk, pour latte
// art…), keep up with the rush, the chores and a grumpy machine, and see how the day went. Plus a book of
// levels, stickers, regulars and reviews, and challenges (with a daily one). Pay goes in the shared wallet.
import { townWeather, weatherShop } from '../game/today';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BusinessBridge } from '../businesses';
import { Customer, type Mood } from '../components/shop/Customer';
import { lsGet, lsSet } from '../lib/storage';
import { fmt } from '../lib/svg';
import {
  DECOR, DRINKS, SEASONS, SUPPLIES, THEMES, UPGRADES, eventOn, levelOf, levelPerks, levelProgress, nextLevel, orderBits, seasonOf, specialOn, stepsFor,
  type CafeOrder, type Level, type Season, type StepId,
} from './menu';
import { freshMade, gradeOrder, wasteOf, type Grade, type Made } from './grade';
import {
  BREAKS, CHALLENGES, CHALLENGE_BY, CHORES, blocked, challengeScore, closeDay, counterTime, dailyChallenge, dateKey, doChore, fixMachine, inRush, isOver, lowStock,
  recordChallenge, serveCounter, startChallenge, startDay, starsFor, takeOrder, tick, useStock, type DaySummary, type Session,
} from './day';
import { awardStickers, recordServe, recordWalkout, type Sticker } from './progress';
import { CAFE_KEY, SUPPLY_IDS, loadCafe, type CafeSave, type SupplyId } from './save';
import { CafeScene, CupView, LatteTop } from './art';
import { ArtStep, BlendStep, CupStep, ExtrasStep, FinishStep, FoodStep, GrindStep, MilkStep, ShotStep, TeaStep, type StationProps } from './Stations';
import { ChoreGame, FixGame } from './Chores';
import { Book, Reviews, Stars } from './Book';
import './cafe.css';

const STEP_LABEL: Record<StepId, string> = { cup: '🥤 Cup', grind: '⚙️ Grind', shot: '☕ Shot', milk: '🥛 Milk', art: '🎨 Art', tea: '🫖 Tea', blend: '🌀 Blend', extras: '🍯 Extras', finish: '🛎️ Serve', food: '🥪 Food' };
type Phase = 'morning' | 'open' | 'results' | 'challenges' | 'chResults';
interface ServeCard { o: CafeOrder; g: Grade; xp: number; remembered: boolean; made: Made }
interface Popup { kind: 'level'; level: Level }
const moodOf = (f: number): Mood => (f > 0.6 ? 'happy' : f > 0.35 ? 'waiting' : f > 0.15 ? 'ok' : 'upset');
const clock = (t: number) => { const m = 8 * 60 + Math.floor(t * 2); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

export default function Cafe(b: BusinessBridge) {
  const [save, setSave] = useState<CafeSave>(() => loadCafe(lsGet(CAFE_KEY)));
  const [phase, setPhase] = useState<Phase>(b.start === 'challenges' ? 'challenges' : 'morning');
  const [tab, setTab] = useState<'supplies' | 'upgrades' | 'decor' | 'reviews'>('supplies');
  const [s, setS] = useState<Session | null>(null);
  const [made, setMade] = useState<Made>(freshMade);
  const [step, setStep] = useState(0);
  const [card, setCard] = useState<ServeCard | null>(null);
  const [popup, setPopup] = useState<Popup | null>(null);
  const [toasts, setToasts] = useState<{ k: number; text: string }[]>([]);
  const [bubble, setBubble] = useState<{ text: string; k: number } | null>(null);
  const [job, setJob] = useState<{ kind: 'chore'; id: number } | { kind: 'fix' } | null>(null);
  const [book, setBook] = useState(false);
  const [supplier, setSupplier] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [sum, setSum] = useState<DaySummary | null>(null);
  const [ch, setCh] = useState<{ id: string; daily: string | null; seed: number; arts: number[]; score?: number; best?: boolean } | null>(null);
  const [banner, setBanner] = useState('');
  const { sfx } = b;
  const sRef = useRef(s);
  sRef.current = s;

  useEffect(() => { lsSet(CAFE_KEY, JSON.stringify(save)); }, [save]);
  const season: Season = save.season === 'auto' ? seasonOf(new Date()) : (save.season as Season);
  const lv = levelOf(save.xp), perks = levelPerks(lv.n);
  const say = useCallback((text: string) => setBubble({ text, k: Date.now() }), []);
  useEffect(() => { if (!bubble) return; const t = setTimeout(() => setBubble(null), 2800); return () => clearTimeout(t); }, [bubble]);
  const toast = useCallback((text: string) => { const k = Date.now() + Math.random(); setToasts((t) => [...t, { k, text }]); setTimeout(() => setToasts((t) => t.filter((x) => x.k !== k)), 3600); }, []);
  const stickers = useCallback((got: Sticker[]) => { for (const x of got) { toast(`${x.emoji} Sticker: ${x.name}!`); } if (got.length) sfx('levelup'); }, [toast, sfx]);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(''), 3500); return () => clearTimeout(t); }, [banner]);

  /* ---------- opening up ---------- */
  const openDay = () => {
    // the town's weather: rain and snow bring people in for something hot
    const wx = weatherShop(townWeather().id, 'cafe');
    const ns = startDay(save, season, Math.random, wx?.extra ?? 0);
    if (wx) toast(wx.note);
    setS(ns); setMade(freshMade()); setStep(0); setSum(null); setCh(null);
    setPhase('open');
    sfx('bell');
    const ev = ns.event;
    say(ev ? `${ev.emoji} ${ev.name}! ${ev.blurb}` : `Doors open! Today’s special: ${DRINKS[ns.special!].name}.`);
  };
  const playChallenge = (id: string, daily: string | null, seed: number) => {
    setS(startChallenge(id, seed, season)); setMade(freshMade()); setStep(0); setCh({ id, daily, seed, arts: [] });
    setPhase('open'); sfx('start');
    say(`${CHALLENGE_BY[id].emoji} ${CHALLENGE_BY[id].name}: ${CHALLENGE_BY[id].blurb}`);
  };

  // the clock: people arrive, wait, walk out; chores and breakdowns turn up
  const paused = !!card || phase !== 'open';
  useEffect(() => {
    if (paused) return;
    const iv = setInterval(() => {
      const cur = sRef.current;
      if (!cur) return;
      const { s: ns, news } = tick(cur, Math.random);
      sRef.current = ns;
      setS(ns);
      if (news.arrived) sfx('bell');
      if (news.left.length) {
        sfx('aww');
        say(`${news.left.map((o) => o.name).join(' and ')} got fed up and left.`);
        if (ns.mode === 'day') setSave((sv) => news.left.reduce((a, o) => recordWalkout(a, o), sv));
      }
      if (news.chore) { sfx('timer'); say('A job needs doing! Customers get grumpy in a messy café.'); }
      if (news.broke) { sfx('alarm'); say(`${BREAKS[news.broke].emoji} ${BREAKS[news.broke].name} Fix it to keep going.`); }
      if (news.rushStart) { setBanner('🌊 Rush hour! Here they come…'); sfx('whoosh'); }
    }, 1000);
    return () => clearInterval(iv);
  }, [paused, sfx, say]);

  // the end of the day (or the challenge)
  useEffect(() => {
    if (phase !== 'open' || !s || card || !isOver(s)) return;
    if (s.mode === 'challenge' && ch) {
      const score = challengeScore(ch.id, s, ch.arts);
      const old = ch.daily ? save.daily[ch.daily] : save.challenges[ch.id];
      const nx = recordChallenge(save, ch.id, score, ch.daily);
      const best = !old || (CHALLENGE_BY[ch.id].lower ? score < old.best : score > old.best);
      const { save: withStickers, got } = awardStickers(nx);
      setSave(withStickers); stickers(got);
      setCh({ ...ch, score, best });
      setPhase('chResults');
      sfx(starsFor(ch.id, score) >= 2 ? 'fanfare' : 'ding');
      return;
    }
    const { save: nx, sum: summary, got } = closeDay(save, s, true);
    setSave(nx); setSum(summary); stickers(got);
    if (summary.total > 0) b.earn(summary.total);
    setPhase('results');
    sfx('fanfare');
  }, [phase, s, card]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- the counter ---------- */
  const counter = s?.counter ?? null;
  const steps = counter ? stepsFor(counter.order) : [];
  const take = (o: CafeOrder) => {
    if (!s) return;
    if (s.counter) { say(`Finish ${s.counter.order.name}’s order first.`); return; }
    setS(takeOrder(s, o.id)); setMade(freshMade()); setStep(0); sfx('plop');
  };
  const use = (id: SupplyId) => {
    const cur = sRef.current;
    if (!cur) return false;
    const ns = useStock(cur, id);
    if (!ns) return false;
    sRef.current = ns; setS(ns);
    return true;
  };
  const timeLeft = counter && s ? Math.max(0, 1 - (s.t - counter.since) / counterTime(counter.order)) : 1;
  const serve = () => {
    if (!s || !counter) return;
    const o = counter.order;
    const remembered = !!o.usual && !counter.peeked;
    const ev = s.event;
    const g = gradeOrder(o, made, {
      timeLeft, special: s.special, remembered, grinder: save.upgrades.includes('grinder'), messy: s.chores.length > 0,
      tipMult: perks.tipMult * (save.upgrades.includes('jar') ? 1.25 : 1) * (ev?.tipMult ?? 1),
    });
    const waste = wasteOf(o, g.stars);
    setS(serveCounter(s, { stars: g.stars, pay: g.pay, tip: g.tip, waste, remembered }));
    if (ch && ch.id === 'gallery' && g.art != null) setCh({ ...ch, arts: [...ch.arts, g.art] });
    let xp = 0;
    if (s.mode === 'day') {
      const r = recordServe(save, o, g, { remembered, day: save.day, review: g.stars === 3 ? Math.random() < 0.5 : Math.random() < 0.3 });
      setSave(r.save); xp = r.xp; stickers(r.got);
      if (r.levelUp) setPopup({ kind: 'level', level: levelOf(r.save.xp) });
    }
    setCard({ o, g, xp, remembered, made });
    sfx(g.stars === 3 ? 'cheer' : g.stars === 0 ? 'aww' : 'ding');
  };
  const goodbye = () => { if (card && card.g.pay + card.g.tip > 0) sfx('chaching'); setCard(null); setMade(freshMade()); setStep(0); };
  const startOver = () => { setMade(freshMade()); setStep(0); sfx('plop'); say('Binned it. Starting again (the ingredients are gone).'); };

  /* ---------- buying things ---------- */
  const buy = (price: number, what: string, then: (sv: CafeSave) => CafeSave) => {
    if (price > 0 && !b.spend(price, what)) { say(`That’s ${fmt(price)}, but you only have ${fmt(b.wallet)}.`); sfx('aww'); return; }
    const nx = awardStickers(then(save));
    setSave(nx.save); stickers(nx.got);
    sfx('chaching');
  };
  const buyDecor = (id: string, price: number, name: string) => buy(price, `Latte Lagoon: ${name}`, (sv) => ({ ...sv, decor: [...sv.decor, id] }));
  const restock = (id: SupplyId, mult: number) => {
    const sp = SUPPLIES[id], price = Math.round(sp.price * mult * 100) / 100;
    if (!b.spend(price, `Latte Lagoon: ${sp.name}`)) { say(`That’s ${fmt(price)}, but you only have ${fmt(b.wallet)}.`); sfx('aww'); return; }
    sfx('chaching');
    if (mult > 1 && s) setS({ ...s, stock: { ...s.stock, [id]: s.stock[id] + sp.pack } });
    else setSave((sv) => ({ ...sv, supplies: { ...sv.supplies, [id]: sv.supplies[id] + sp.pack } }));
  };

  const exit = () => { if (phase === 'open') { setLeaving(true); return; } b.onExit(); };
  const closeNow = () => {
    if (s && s.mode === 'day') {
      const { save: nx, sum: summary } = closeDay(save, s, false);
      setSave(nx);
      if (summary.total > 0) b.earn(summary.total);
    }
    setLeaving(false); b.onExit();
  };

  const station: StationProps | null = counter ? {
    o: counter.order, m: made, set: (f) => setMade(f), level: s?.mode === 'challenge' ? 4 : lv.n, upgrades: s?.mode === 'challenge' ? [] : save.upgrades, season,
    sfx, reduced: b.reduced, say, use, next: () => { setStep((i) => Math.min(steps.length - 1, i + 1)); sfx('tap'); },
  } : null;
  const cur = steps[step];
  const ev = eventOn(save.day);
  const special = specialOn(save.day, lv.n);
  const low = lowStock(save.supplies);
  const daily = useMemo(() => { const d = new Date(); return { ...dailyChallenge(d), key: dateKey(d) }; }, []);
  const total = s ? s.served.reduce((a, x) => a + x.pay + x.tip - x.waste, 0) : 0;

  return (
    <div className={'cf-root' + (b.reduced ? ' reduced' : '')} data-theme={save.theme}>
      <header className="cf-bar">
        <span className="cf-logo"><span aria-hidden="true">☕</span> <span className="cf-name">Latte Lagoon</span></span>
        <span className="cf-lvl" title={lv.name}>Lv {lv.n}</span>
        <span className="cf-day">Day {phase === 'results' ? save.day - 1 : save.day}</span>
        <span className="cf-wallet" aria-label={`Wallet ${fmt(b.wallet)}`}>🪙 {fmt(b.wallet)}</span>
        <button type="button" className="cf-btn sm dark" onClick={() => setBook(true)} aria-label="Barista’s book">📖<span className="cf-long"> Book</span></button>
        <button type="button" className="cf-btn sm dark" onClick={exit} aria-label="Home"><span aria-hidden="true">🏠</span><span className="cf-long"> Home</span></button>
      </header>

      <main className="cf-main">
        {phase === 'morning' && (
          <>
            <section className="cf-hero">
              <CafeScene decor={save.decor} theme={save.theme} season={season} special={special} label="Your café by the lagoon" />
              <div className="cf-hero-txt">
                <p className="cf-eyebrow">{SEASONS[season].emoji} {SEASONS[season].name} · Day {save.day}</p>
                <h1>Latte Lagoon</h1>
                <p><strong>Level {lv.n}: {lv.name}.</strong> {nextLevel(save.xp) ? <>Next: <em>{nextLevel(save.xp)!.name}</em>, {nextLevel(save.xp)!.at - save.xp} XP to go.</> : 'Top level!'}</p>
                <div className="cf-xpbar" role="progressbar" aria-label="XP to the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(levelProgress(save.xp) * 100)}><i style={{ width: `${levelProgress(save.xp) * 100}%` }} /></div>
                {nextLevel(save.xp) && <p className="cf-hint sm">🔓 Next unlock: {nextLevel(save.xp)!.unlock}</p>}
                {ev && <p className="cf-event"><strong>{ev.emoji} Event day: {ev.name}!</strong> {ev.blurb}</p>}
                <p className="cf-special">📝 Today’s special: <strong>{DRINKS[special].emoji} {DRINKS[special].name}</strong> (+50% pay) · Season’s syrup: <strong>{SEASONS[season].drink}</strong>{lv.n < 3 ? ' (from level 3)' : ''}</p>
                {low.length > 0 && <p className="cf-warn">⚠️ Running low: {low.map((k) => SUPPLIES[k].name.toLowerCase()).join(', ')}. Restock below!</p>}
                <div className="cf-row">
                  <button type="button" className="cf-btn go big" onClick={openDay}>☕ Open the café</button>
                  <button type="button" className="cf-btn" onClick={() => setPhase('challenges')}>🏆 Challenges</button>
                </div>
                {save.best > 0 && <p className="cf-stat">Best day <strong>{fmt(save.best)}</strong> · Earned here <strong>{fmt(save.earned)}</strong> · Stickers <strong>{save.stickers.length}</strong></p>}
              </div>
            </section>
            <section className="cf-shop">
              <div className="cf-tabs" role="tablist" aria-label="Before you open">
                {([['supplies', '📦 Supplies'], ['upgrades', '⚙️ Upgrades'], ['decor', '🎨 Decorate'], ['reviews', '📰 Reviews']] as const).map(([id, l]) => <button key={id} type="button" role="tab" aria-selected={tab === id} className={'cf-tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>{l}</button>)}
              </div>
              <div role="tabpanel" className="cf-shop-page">
                {tab === 'supplies' && <SupplyList stock={save.supplies} mult={1} onBuy={(id) => restock(id, 1)} wallet={b.wallet} />}
                {tab === 'upgrades' && (
                  <ul className="cf-cards">
                    {UPGRADES.map((u) => { const own = save.upgrades.includes(u.id); return (
                      <li key={u.id} className={own ? 'own' : ''}><span className="cf-ico" aria-hidden="true">{u.emoji}</span><div><strong>{u.name}</strong><small>{u.what}</small></div>
                        <button type="button" className="cf-btn sm go" disabled={own || b.wallet < u.price} onClick={() => buy(u.price, `Latte Lagoon: ${u.name}`, (sv) => ({ ...sv, upgrades: [...sv.upgrades, u.id] }))}>{own ? '✅ Owned' : `Buy ${fmt(u.price)}`}</button></li>
                    ); })}
                  </ul>
                )}
                {tab === 'decor' && (
                  <>
                    <h3>Decorations</h3>
                    <ul className="cf-cards">
                      {DECOR.map((d) => { const own = save.decor.includes(d.id); return (
                        <li key={d.id} className={own ? 'own' : ''}><span className="cf-ico" aria-hidden="true">{d.emoji}</span><div><strong>{d.name}</strong></div>
                          <button type="button" className="cf-btn sm go" disabled={own || b.wallet < d.price} onClick={() => buyDecor(d.id, d.price, d.name)}>{own ? '✅ Up' : `Buy ${fmt(d.price)}`}</button></li>
                      ); })}
                    </ul>
                    <h3>Wall colour</h3>
                    <div className="cf-row">
                      {THEMES.map((t) => { const own = t.price === 0 || save.decor.includes('theme:' + t.id); return (
                        <button key={t.id} type="button" className={'cf-chip' + (save.theme === t.id ? ' on' : '')} aria-pressed={save.theme === t.id}
                          onClick={() => (own ? setSave((sv) => ({ ...sv, theme: t.id })) : buy(t.price, `Latte Lagoon: ${t.name} walls`, (sv) => ({ ...sv, theme: t.id, decor: [...sv.decor, 'theme:' + t.id] })))}>
                          <i className="cf-dot" style={{ background: t.wall, borderColor: t.trim }} /> {t.name}{own ? '' : ` ${fmt(t.price)}`}</button>
                      ); })}
                    </div>
                    <h3>Season</h3>
                    <div className="cf-row">
                      {(['auto', 'winter', 'spring', 'summer', 'autumn'] as const).map((x) => <button key={x} type="button" className={'cf-chip' + (save.season === x ? ' on' : '')} aria-pressed={save.season === x} onClick={() => setSave((sv) => ({ ...sv, season: x }))}>{x === 'auto' ? '📅 Follow the calendar' : `${SEASONS[x].emoji} ${SEASONS[x].name}`}</button>)}
                    </div>
                  </>
                )}
                {tab === 'reviews' && <Reviews save={save} />}
              </div>
            </section>
          </>
        )}

        {phase === 'challenges' && (
          <section className="cf-panel cf-chal">
            <div className="cf-book-top"><h1>🏆 Café challenges</h1><button type="button" className="cf-btn sm" onClick={() => setPhase('morning')}>Back</button></div>
            <div className="cf-daily">
              <p className="cf-eyebrow">📅 Daily challenge · {daily.key}</p>
              <p><strong>{CHALLENGE_BY[daily.id].emoji} {CHALLENGE_BY[daily.id].name}</strong>: {CHALLENGE_BY[daily.id].blurb} The same customers for everyone today!</p>
              {save.daily[daily.key] && <p>Your best today: <strong>{save.daily[daily.key].best} {CHALLENGE_BY[daily.id].unit}</strong> <Stars n={save.daily[daily.key].stars} /></p>}
              <button type="button" className="cf-btn go" onClick={() => playChallenge(daily.id, daily.key, daily.seed)}>▶️ Play today’s challenge</button>
            </div>
            <ul className="cf-cards">
              {CHALLENGES.map((c) => { const best = save.challenges[c.id]; return (
                <li key={c.id}><span className="cf-ico" aria-hidden="true">{c.emoji}</span><div><strong>{c.name}</strong><small>{c.blurb} ★ {c.stars.join(' / ')} {c.unit}</small>{best && <small>Best: <strong>{best.best} {c.unit}</strong> <Stars n={best.stars} /></small>}</div>
                  <button type="button" className="cf-btn sm go" onClick={() => playChallenge(c.id, null, (Date.now() & 0xffffff) ^ c.id.length)}>Play</button></li>
              ); })}
            </ul>
          </section>
        )}

        {phase === 'chResults' && ch && (
          <section className="cf-results">
            <h1>{CHALLENGE_BY[ch.id].emoji} {CHALLENGE_BY[ch.id].name}{ch.daily ? ' (daily)' : ''}</h1>
            <p className="cf-total">{ch.score} {CHALLENGE_BY[ch.id].unit}</p>
            <p className="cf-bigstars"><Stars n={starsFor(ch.id, ch.score ?? 0)} /></p>
            {ch.best && <p className="cf-new">🎉 New best!</p>}
            <div className="cf-row">
              <button type="button" className="cf-btn go big" onClick={() => playChallenge(ch.id, ch.daily, ch.daily ? ch.seed : (Date.now() & 0xffffff))}>🔁 Try again</button>
              <button type="button" className="cf-btn" onClick={() => setPhase('challenges')}>🏆 Challenges</button>
            </div>
          </section>
        )}

        {phase === 'open' && s && (
          <>
            <section className="cf-status" aria-label="How the day is going">
              <span className="cf-clock">{s.mode === 'challenge' ? (s.limit ? `⏱️ ${Math.max(0, s.limit - s.t)} s` : `⏱️ ${s.t} s`) : `🕗 ${clock(s.t)}`}</span>
              <span>💰 {fmt(total)}</span>
              {s.streak >= 2 && <span className="cf-streak">🔥 {s.streak} in a row</span>}
              {inRush(s) && <span className="cf-rush">🌊 Rush hour!</span>}
              {s.event && <span>{s.event.emoji} {s.event.name}</span>}
              {s.chores.map((c) => <button key={c.id} type="button" className="cf-btn sm warn" onClick={() => setJob({ kind: 'chore', id: c.id })}>{CHORES[c.kind].emoji} {CHORES[c.kind].name}</button>)}
              {s.broken && <button type="button" className="cf-btn sm stop" onClick={() => setJob({ kind: 'fix' })}>🔧 Fix: {BREAKS[s.broken].name}</button>}
              {s.mode === 'day' && <button type="button" className="cf-btn sm" onClick={() => setSupplier(true)}>📞 Supplier{lowStock(s.stock).length ? ' ⚠️' : ''}</button>}
            </section>
            {banner && <p className="cf-banner" role="status">{banner}</p>}

            <section className="cf-queue" aria-label="Queue">
              <h2>Queue <small>{s.arrivals.length ? `${s.arrivals.length} more coming` : 'nobody else coming'}</small></h2>
              <div className="cf-seats" style={{ ['--n' as string]: s.queueMax }}>
                {s.queue.map((o) => { const f = o.patience / o.maxPatience; return (
                  <button key={o.id} type="button" className={'cf-wait' + (f < 0.25 ? ' cross' : '')} onClick={() => take(o)} aria-label={`${o.name}${o.regular ? ' (a regular)' : ''}${o.critic ? ' (the food critic)' : ''}${o.group ? ` (with group ${o.group})` : ''}. ${f < 0.25 ? 'Getting cross! ' : ''}Tap to take their order.`}>
                    <Customer look={o.look} mood={moodOf(f)} size={50} />
                    <span className="cf-wait-name">{o.regular ? '⭐ ' : ''}{o.critic ? '📝 ' : ''}{o.name}</span>
                    {o.group && <span className="cf-group">👪 {o.group}</span>}
                    <span className="cf-pat" aria-hidden="true"><i style={{ width: `${f * 100}%` }} /></span>
                  </button>
                ); })}
                {Array.from({ length: Math.max(0, s.queueMax - s.queue.length) }, (_, i) => <span key={'e' + i} className="cf-wait empty" aria-hidden="true">🪑</span>)}
              </div>
            </section>

            {counter && station ? (
              <section className="cf-work">
                <div className="cf-ticket">
                  <div className="cf-ticket-who">
                    <Customer look={counter.order.look} mood={moodOf(timeLeft)} size={56} />
                    <div>
                      <strong>{counter.order.name}</strong>{counter.order.critic && <span className="cf-badge">📝 Food critic</span>}{counter.order.regular && <span className="cf-badge">⭐ Regular</span>}
                      <span className="cf-pat big" role="progressbar" aria-label="How long they'll wait for it" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(timeLeft * 100)}><i style={{ width: `${timeLeft * 100}%` }} /></span>
                    </div>
                  </div>
                  <p className="cf-says">“{counter.order.says}”</p>
                  {counter.order.usual && !counter.peeked
                    ? <div className="cf-row"><span className="cf-usual">❓ The usual (remember it for a bonus!)</span><button type="button" className="cf-btn sm" onClick={() => setS({ ...s, counter: { ...counter, peeked: true } })}>📓 Peek in the notebook</button></div>
                    : <ul className="cf-bits">{orderBits(counter.order).map((x) => <li key={x}>{x}</li>)}</ul>}
                  <div className="cf-row"><button type="button" className="cf-btn sm go" onClick={serve}>🛎️ Serve now</button><button type="button" className="cf-btn sm" onClick={startOver}>🗑️ Start over</button></div>
                </div>
                <div className="cf-steps cf-tabs" role="tablist" aria-label="Steps">
                  {steps.map((st, i) => <button key={st} type="button" role="tab" aria-selected={i === step} className={'cf-tab' + (i === step ? ' on' : '') + (blocked(s, st) ? ' broke' : '')} onClick={() => { setStep(i); sfx('tap'); }}>{i + 1}. {STEP_LABEL[st]}{blocked(s, st) ? ' 🔧' : ''}</button>)}
                </div>
                <div className="cf-bench">
                  <div className="cf-cupwrap"><CupView o={counter.order} m={made} /></div>
                  <div className="cf-station">
                    {blocked(s, cur) ? (
                      <div className="cf-panel"><h3>🔧 {BREAKS[s.broken!].name}</h3><p className="cf-hint">You can’t use this until it’s fixed.</p><button type="button" className="cf-btn go" onClick={() => setJob({ kind: 'fix' })}>🔧 Fix it now</button></div>
                    ) : (
                      <>
                        {cur === 'cup' && <CupStep {...station} />}
                        {cur === 'grind' && <GrindStep {...station} />}
                        {cur === 'shot' && <ShotStep {...station} />}
                        {cur === 'milk' && <MilkStep {...station} />}
                        {cur === 'art' && <ArtStep {...station} />}
                        {cur === 'tea' && <TeaStep {...station} />}
                        {cur === 'blend' && <BlendStep {...station} />}
                        {cur === 'extras' && <ExtrasStep {...station} />}
                        {cur === 'food' && <FoodStep {...station} />}
                        {cur === 'finish' && <FinishStep {...station} serve={serve} />}
                      </>
                    )}
                  </div>
                </div>
              </section>
            ) : (
              <section className="cf-empty">
                <CafeScene decor={save.decor} theme={save.theme} season={season} special={s.special} small />
                <p>{s.queue.length ? 'Tap someone in the queue to take their order.' : 'Waiting for the next customer…'}</p>
              </section>
            )}
            {bubble && <p key={bubble.k} className="cf-bubble" role="status">{bubble.text}</p>}
          </>
        )}

        {phase === 'results' && sum && (
          <section className="cf-results">
            <h1>Closing time!</h1>
            <p className="cf-bigstars"><Stars n={sum.dayStars} /></p>
            <p className="cf-total">You took <strong>{fmt(sum.total)}</strong> today. It’s in your wallet.</p>
            <ul className="cf-sumstats">
              <li><strong>{sum.served}</strong> served</li><li><strong>{sum.perfect}</strong> perfect</li><li><strong>{sum.avgStars}</strong> avg stars</li>
              <li><strong>{sum.walkouts}</strong> walked out</li><li><strong>{fmt(sum.pay)}</strong> pay</li><li><strong>{fmt(sum.tips)}</strong> tips</li>
              <li><strong>−{fmt(sum.waste)}</strong> wasted</li><li><strong>{sum.chores}</strong> chores</li><li><strong>{sum.fixes}</strong> fixes</li>
              {sum.rushSurvived && <li>🌊 Rush survived!</li>}{sum.families > 0 && <li>👪 {sum.families} happy group{sum.families > 1 ? 's' : ''}</li>}
            </ul>
            <ul className="cf-served">
              {s?.served.map((x) => <li key={x.id}><span>{x.regular ? '⭐ ' : ''}{x.critic ? '📝 ' : ''}{x.name}</span>{x.left ? <span>🚪 walked out</span> : <Stars n={x.stars} />}<span>{x.left ? '' : `${fmt(x.pay)}${x.tip > 0 ? ` + ${fmt(x.tip)}` : ''}`}</span></li>)}
            </ul>
            {low.length > 0 && <p className="cf-warn">⚠️ Restock before tomorrow: {low.map((k) => SUPPLIES[k].name.toLowerCase()).join(', ')}.</p>}
            <div className="cf-row">
              <button type="button" className="cf-btn go big" onClick={() => { setPhase('morning'); setS(null); setTab(low.length ? 'supplies' : 'upgrades'); }}>☀️ Next morning</button>
              <button type="button" className="cf-btn" onClick={b.onExit}>🏠 Home</button>
            </div>
          </section>
        )}
      </main>

      {card && (
        <div className="cf-modal" role="dialog" aria-modal="true" aria-labelledby="cf-serve-h">
          <div className="cf-card cf-serve">
            <h2 id="cf-serve-h">{card.o.name} takes a sip…</h2>
            <div className="cf-serve-pics">
              <Customer look={card.o.look} mood={card.g.stars === 3 ? 'happy' : card.g.stars === 2 ? 'happy' : card.g.stars === 1 ? 'ok' : 'upset'} size={80} />
              <CupView o={card.o} m={card.made} size={110} />
              {card.made.art.length > 0 && <LatteTop art={card.made.art} />}
            </div>
            <p className="cf-bigstars"><Stars n={card.g.stars} /></p>
            {card.remembered && card.g.stars >= 2 && <p className="cf-new">🧠 “You remembered my usual!” +{fmt(1.5)} tip</p>}
            <ul className="cf-marks">{card.g.marks.map((m, i) => <li key={i} className={m.ok ? 'ok' : 'no'}><span aria-hidden="true">{m.ok ? '✅' : m.part > 0.3 ? '🤏' : '❌'}</span> {m.note}</li>)}</ul>
            <p className="cf-total">{fmt(card.g.pay)}{card.g.tip > 0 ? ` + ${fmt(card.g.tip)} tip` : ''}{card.xp ? ` · +${card.xp} XP` : ''}</p>
            {card.g.stars <= 1 && <p className="cf-hint">Mistakes cost: the ingredients ({fmt(wasteOf(card.o, card.g.stars))}) come out of today’s takings.</p>}
            <button type="button" className="cf-btn go big" onClick={goodbye} autoFocus>👋 Next customer</button>
          </div>
        </div>
      )}

      {popup && !card && (
        <div className="cf-modal" role="dialog" aria-modal="true" aria-labelledby="cf-lvl-h">
          {!b.reduced && <div className="cf-confetti" aria-hidden="true">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 6) * 0.12}s`, background: ['#1F8A8A', '#E0674F', '#F2C14E', '#8B5E3C'][i % 4] }} />)}</div>}
          <div className="cf-card cf-levelup">
            <p className="cf-eyebrow">Level up!</p>
            <h2 id="cf-lvl-h">⭐ Level {popup.level.n}: {popup.level.name}</h2>
            <p>{popup.level.unlock}</p>
            <button type="button" className="cf-btn go big" onClick={() => { setPopup(null); sfx('pop'); }} autoFocus>Brilliant!</button>
          </div>
        </div>
      )}

      {job && s && (job.kind === 'fix'
        ? (s.broken ? <FixGame kind={s.broken} seed={s.t} sfx={sfx} onDone={() => { const ns = fixMachine(sRef.current!); sRef.current = ns; setS(ns); }} onClose={() => setJob(null)} /> : <FixDone onClose={() => setJob(null)} />)
        : (() => { const c = s.chores.find((x) => x.id === job.id); return c ? <ChoreGame kind={c.kind} seed={c.id} sfx={sfx} onDone={() => { const ns = doChore(sRef.current!, c.id); sRef.current = ns; setS(ns); }} onClose={() => setJob(null)} /> : <FixDone onClose={() => setJob(null)} />; })())}

      {supplier && s && (
        <div className="cf-modal" role="dialog" aria-modal="true" aria-labelledby="cf-sup-h">
          <div className="cf-card">
            <h2 id="cf-sup-h">📞 Call the supplier</h2>
            <p className="cf-hint">A rush delivery costs double. Restock in the morning to save money!</p>
            <SupplyList stock={s.stock} mult={2} onBuy={(id) => restock(id, 2)} wallet={b.wallet} />
            <button type="button" className="cf-btn" onClick={() => setSupplier(false)} autoFocus>Hang up</button>
          </div>
        </div>
      )}

      {book && <Book save={save} onClose={() => setBook(false)} />}

      {leaving && (
        <div className="cf-modal" role="dialog" aria-modal="true" aria-labelledby="cf-leave-h">
          <div className="cf-card">
            <h2 id="cf-leave-h">{s?.mode === 'challenge' ? 'Stop the challenge?' : 'Close the café early?'}</h2>
            <p>{s?.mode === 'challenge' ? 'Your score won’t count.' : `Everyone waiting goes home. You keep the ${fmt(total)} you’ve taken, but you’ll play Day ${save.day} again.`}</p>
            <div className="cf-row">
              <button type="button" className="cf-btn" onClick={() => setLeaving(false)} autoFocus>Keep working</button>
              {s?.mode === 'challenge' && <button type="button" className="cf-btn" onClick={() => { setLeaving(false); setS(null); setPhase('challenges'); }}>Back to challenges</button>}
              <button type="button" className="cf-btn go" onClick={closeNow}>Close and go home</button>
            </div>
          </div>
        </div>
      )}

      <div className="cf-toasts" aria-live="polite">{toasts.map((t) => <p key={t.k} className="cf-toast">{t.text}</p>)}</div>
    </div>
  );
}

const FixDone = ({ onClose }: { onClose: () => void }) => (
  <div className="cf-modal" role="dialog" aria-modal="true" aria-label="All done"><div className="cf-card"><p>✨ All done!</p><button type="button" className="cf-btn go" onClick={onClose} autoFocus>Back to work</button></div></div>
);

function SupplyList({ stock, mult, onBuy, wallet }: { stock: Record<SupplyId, number>; mult: number; onBuy: (id: SupplyId) => void; wallet: number }) {
  return (
    <ul className="cf-cards cf-supplies">
      {SUPPLY_IDS.map((id) => { const sp = SUPPLIES[id], price = Math.round(sp.price * mult * 100) / 100; return (
        <li key={id} className={stock[id] < 3 ? 'low' : ''}><span className="cf-ico" aria-hidden="true">{sp.emoji}</span><div><strong>{sp.name}</strong><small>{stock[id]} left{stock[id] < 3 ? ' ⚠️ low' : ''}</small></div>
          <button type="button" className="cf-btn sm go" disabled={wallet < price} onClick={() => onBuy(id)} aria-label={`Buy ${sp.pack} ${sp.name.toLowerCase()} for ${fmt(price)}`}>+{sp.pack} · {fmt(price)}</button></li>
      ); })}
    </ul>
  );
}
