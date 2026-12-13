// Sundae Shore: the seaside ice cream parlour you run for a day. Morning prep (churn tubs, invent flavours,
// buy upgrades), open the doors and serve the queue, then the day's results. Loaded lazily from the title screen.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  SAVE_KEY, UPGRADES, applyPurchase, closeDay, dayRecord, dropInvention, endDay, fillTub, front, hasUpgrade, loadSave, menuFor, priceOf, saveInvention, serveGuest,
  stationOpen, startDay, takeFromTub, tickDay, waiting, type DayState, type IceSave,
} from './parlour';
import { ChurnStation } from './stations/ChurnStation';
import { StationView } from './stations/StationView';
import './icecream.css';

/** What Sundae Shore needs from the rest of the game: the shared wallet, sounds and a way home. */
export type Bridge = BusinessBridge;

type Phase = 'morning' | 'open' | 'results';
type Work = { kind: 'item'; id: string } | { kind: 'churn'; flavour?: string } | null;
interface Reaction { order: Order; stars: number; pay: number; tip: number; text: string; collected: boolean }

export default function SundaeShore(b: Bridge) {
  const [save, setSave] = useState<IceSave>(() => loadSave(lsGet(SAVE_KEY)));
  const [phase, setPhase] = useState<Phase>('morning');
  const [tab, setTab] = useState<'freezer' | 'lab' | 'shop'>('freezer');
  const [day, setDay] = useState<DayState | null>(null);
  const [work, setWork] = useState<Work>(null);
  const [made, setMade] = useState<Record<string, StationResult>>({});
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [toast, setToast] = useState('');
  const [say, setSay] = useState('');
  const saveRef = useRef(save);
  saveRef.current = save;
  const dayRef = useRef(day);
  dayRef.current = day;

  useEffect(() => { lsSet(SAVE_KEY, JSON.stringify(save)); }, [save]);
  useEffect(() => () => hum(false), []);
  const sfx = b.sfx;
  const sound = useCallback((on: boolean, pitch?: number) => { if (b.soundOn || !on) hum(on, pitch); }, [b.soundOn]);
  const pop = useCallback((msg: string) => { setToast(msg); setSay(msg); window.setTimeout(() => setToast((t) => (t === msg ? '' : t)), 2600); }, []);

  const menu = useMemo(() => menuFor(save), [save]);
  const tubs = useMemo(() => Object.fromEntries(Object.entries(save.tubs).map(([k, t]) => [k, t.n])), [save.tubs]);
  const ctx: StationCtx = {
    sfx, hum: sound, reduced: b.reduced, menu, tubs,
    take: (f, k = 1) => {
      const s = takeFromTub(saveRef.current, f, k);
      if (!s) return null;
      const tex = saveRef.current.tubs[f].tex;
      saveRef.current = s;
      setSave(s);
      if (!s.tubs[f]) pop(`The ${menu.flavours.find((x) => x.id === f)?.name ?? f} tub is empty! Churn some more.`);
      return tex;
    },
    needChurn: (f) => { setWork({ kind: 'churn', flavour: f }); pop('That tub is empty: churn a fresh one!'); },
  };

  /* ---------- the day ---------- */
  const open = () => {
    const s = saveRef.current;
    const orders = planDay({ day: s.day, menu: menuFor(s), count: customersOn(s.day, hasUpgrade(s, 'radio') ? 2 : 0), visits: s.visits, patienceMult: hasUpgrade(s, 'parasols') ? 1.15 : 1 }, Math.random);
    setDay(startDay(s.day, orders));
    setPhase('open');
    setWork(null);
    setMade({});
    setReaction(null);
    sfx('bell');
    pop(`Doors open! Day ${s.day}: about ${orders.length} customers.`);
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
      const { d: next, events } = tickDay(d, dt);
      for (const e of events) {
        if (e.type === 'arrive') { sfx('bell'); setSay(`${e.guest.order.name} came in.`); }
        else { sfx('aww'); pop(`${e.guest.order.name} got tired of waiting and left.`); }
      }
      dayRef.current = next;
      setDay(next);
    }, 250);
    return () => window.clearInterval(id);
  }, [running, sfx, pop]);

  const guest = day ? front(day) : undefined;
  const order = guest?.order;
  // a new customer at the front: forget what was made for someone who left
  const lastFront = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (order?.id === lastFront.current) return;
    lastFront.current = order?.id;
    setMade({});
    setWork((w) => (w?.kind === 'item' ? null : w));
  }, [order?.id]);

  // on a phone the station sits below the counter: bring it into view when it opens
  const workRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!work || !window.matchMedia('(max-width: 860px)').matches) return;
    workRef.current?.scrollIntoView({ block: 'start', behavior: b.reduced ? 'auto' : 'smooth' });
  }, [work, b.reduced]);
  const itemDone = (r: StationResult) => {
    setMade((m) => ({ ...m, [r.item.id]: r }));
    setWork(null);
    if (window.matchMedia('(max-width: 860px)').matches) document.querySelector('.ic-ticket')?.scrollIntoView({ block: 'center', behavior: b.reduced ? 'auto' : 'smooth' });
    sfx(r.grade.score >= 0.88 ? 'ding' : 'tap');
    setSay(`${itemTitle(r.item, save.inventions)} made. ${r.grade.note || 'Looks perfect!'}`);
  };
  const allMade = !!order && order.items.every((it) => made[it.id]);
  const handOver = () => {
    if (!day || !order || !guest) return;
    const s = saveRef.current;
    const scores = order.items.map((it) => made[it.id]?.grade.score ?? 0);
    const prices = order.items.map((it) => itemPrice(it, s.inventions));
    const p = payFor(scores, prices, guest.left / order.patience, hasUpgrade(s, 'tipjar') ? 1.25 : 1, order.who === 'kid');
    const worst = order.items.map((it) => made[it.id]?.grade).filter(Boolean).sort((x, y) => x!.score - y!.score)[0];
    const next = serveGuest(day, order.id, { stars: p.stars, score: p.score, pay: p.pay, tip: p.tip });
    dayRef.current = next;
    setDay(next);
    setReaction({ order, stars: p.stars, pay: p.pay, tip: p.tip, text: reactionLine(p.stars, worst?.note ?? '', order.who === 'kid', [...order.id].reduce((a, c) => a + c.charCodeAt(0), 0)), collected: false });
    sfx(p.stars === 3 ? 'cheer' : p.stars >= 2 ? 'ding' : 'aww');
    setSay(`${order.name}: ${p.stars} of 3 stars. Pays ${fmt(p.pay)}${p.tip ? ` plus a ${fmt(p.tip)} tip` : ''}.`);
  };
  const collect = () => {
    if (!reaction) return;
    const total = Math.round((reaction.pay + reaction.tip) * 100) / 100;
    if (total > 0) { b.earn(total); sfx('chaching'); }
    setReaction(null);
    setMade({});
  };
  // the day ends once everyone has been and gone (and the last money is collected)
  useEffect(() => {
    if (phase !== 'open' || !day?.over || reaction) return;
    setSave((s) => endDay(s, day));
    setPhase('results');
    setWork(null);
    hum(false);
    sfx('fanfare');
  }, [phase, day, reaction, sfx]);
  const closeEarly = () => { if (day) { const d = closeDay(day); dayRef.current = d; setDay(d); } };
  const exit = () => {
    if (phase === 'open' && day && !day.over) {
      if (reaction) collect();
      lsSet(SAVE_KEY, JSON.stringify(endDay(saveRef.current, closeDay(day))));
    } else lsSet(SAVE_KEY, JSON.stringify(saveRef.current));
    hum(false);
    b.onExit();
  };

  /** Load every tub onto the ice cream van and drive it round town. What doesn't sell comes back to the freezer. */
  const loadVan = () => {
    const stock: Record<string, number> = {};
    for (const [f, t] of Object.entries(saveRef.current.tubs)) if (t.n > 0) stock[f] = t.n;
    if (!Object.keys(stock).length || !b.van) return;
    const flavours = ctx.menu.flavours.map((f) => ({ id: f.id, name: f.name, color: f.color }));
    lsSet(SAVE_KEY, JSON.stringify({ ...saveRef.current, tubs: {} }));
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

  // dev builds only: lets browser checks reach the parlour (stripped from real builds)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __sundae?: unknown }).__sundae = {
      save: () => saveRef.current,
      day: () => dayRef.current,
      menu: () => menuFor(saveRef.current),
      patch: (p: Partial<IceSave>) => setSave((s) => ({ ...s, ...p })),
      fillAll: (n = 12) => setSave((s) => ({ ...s, tubs: Object.fromEntries(menuFor(s).flavours.map((f) => [f.id, { n, tex: 'creamy' as const }])) })),
      /** put this order at the front of the line now */
      push: (items: Omit<OrderItem, 'id'>[], name = 'Tester') => {
        const d = dayRef.current;
        if (!d) return;
        const o: Order = { id: 'dev' + Date.now(), name, look: { skin: '#E8B48F', hair: '#2B2118', hairStyle: 1, shirt: '#7FB7E8' }, who: 'adult', items: items.map((x, i) => ({ ...x, id: 'dv' + Date.now() + i }) as OrderItem), patience: 600 };
        const nd = { ...d, guests: [{ order: o, state: 'waiting' as const, left: 600 }, ...d.guests], over: false };
        dayRef.current = nd;
        setDay(nd);
      },
    };
  }, []);

  const hdr = (
    <header className="ic-bar">
      <span className="ic-logo"><span aria-hidden="true">🍦</span> Sundae Shore</span>
      <span className="ic-day">Day {phase === 'results' ? save.day - 1 : save.day}</span>
      <span className="ic-wallet" aria-label={`Wallet ${fmt(b.wallet)}`}><Coin size={18} /> {fmt(b.wallet)}</span>
      <button type="button" className="ic-btn sm home" onClick={exit}><span aria-hidden="true">🏠</span> Home</button>
    </header>
  );

  return (
    <div className="ic-root">
      {hdr}
      <main className="ic-main">
        {phase === 'morning' && (
          <Morning save={save} tab={tab} setTab={setTab} ctx={ctx} work={work} setWork={setWork} onOpen={open} onChurned={churned}
            onInvent={(f) => { const s = saveInvention(save, f); if (!s) return false; setSave(s); sfx('fanfare'); pop(`${f.name} is on the board! Churn a tub so you can serve it.`); return true; }}
            onDrop={(id) => setSave((s) => dropInvention(s, id))} onBuy={buy} wallet={b.wallet} onVan={b.van ? loadVan : undefined} />
        )}
        {phase === 'open' && day && (
          <div className="ic-open">
            <Counter day={day} order={order} inv={save.inventions} made={made} reaction={reaction} onPick={(id) => setWork({ kind: 'item', id })} active={work?.kind === 'item' ? work.id : null}
              onHand={handOver} allMade={allMade} onCollect={collect} onClose={closeEarly} />
            <div className="ic-work" ref={workRef}>
              <div className="ic-quick">
                <button type="button" className={'ic-btn sm' + (work?.kind === 'churn' ? ' on' : '')} onClick={() => setWork({ kind: 'churn' })}>❄️ Churn a tub</button>
                <span className="ic-freezer-mini" aria-label="Freezer">
                  {menu.flavours.map((f) => <span key={f.id} className={'ic-fm' + ((tubs[f.id] ?? 0) <= 2 ? ' low' : '')} title={`${f.name}: ${tubs[f.id] ?? 0}`} style={{ background: f.color }}>{tubs[f.id] ?? 0}</span>)}
                </span>
              </div>
              {work?.kind === 'churn' ? (
                <ChurnStation key={'churn' + (work.flavour ?? '')} ctx={ctx} start={work.flavour} pro={hasUpgrade(save, 'paddle')} big={hasUpgrade(save, 'bigtubs')} onDone={(r) => churned(r.flavour, r.n, r.tex)} onClose={() => setWork(null)} />
              ) : work?.kind === 'item' && order?.items.find((it) => it.id === work.id) ? (
                <StationView key={work.id} item={order.items.find((it) => it.id === work.id)!} ctx={ctx} onDone={itemDone} />
              ) : (
                <div className="ic-idle">
                  <p>{reaction ? 'Collect the money: the next customer is waiting!' : !order ? 'Waiting for the next customer… churn a tub while it’s quiet!' : allMade ? 'All made! Hand it over.' : 'Tap something on the ticket to make it.'}</p>
                  <MenuBoard flavours={menu.flavours} tubs={tubs} onChurn={(f) => setWork({ kind: 'churn', flavour: f })} />
                </div>
              )}
            </div>
          </div>
        )}
        {phase === 'results' && <Results save={save} day={day} onNext={() => { setPhase('morning'); setTab('freezer'); setDay(null); }} onHome={exit} />}
      </main>
      {toast && <div className="ic-toast" role="status">{toast}</div>}
      <p className="vh" aria-live="polite">{say}</p>
    </div>
  );
}

/* ---------- morning: freezer, lab, upgrades ---------- */

function Morning({ save, tab, setTab, ctx, work, setWork, onOpen, onChurned, onInvent, onDrop, onBuy, wallet, onVan }: {
  save: IceSave; tab: 'freezer' | 'lab' | 'shop'; setTab: (t: 'freezer' | 'lab' | 'shop') => void; ctx: StationCtx; work: Work; setWork: (w: Work) => void;
  onOpen: () => void; onChurned: (f: string, n: number, tex: 'runny' | 'creamy' | 'icy') => void; onInvent: (f: Flavour) => boolean; onDrop: (id: string) => void; onBuy: (what: string, label: string) => void; wallet: number; onVan?: () => void;
}) {
  const total = Object.values(save.tubs).reduce((a, t) => a + t.n, 0);
  if (work?.kind === 'churn') {
    return <div className="ic-morning-work"><ChurnStation ctx={ctx} start={work.flavour} pro={hasUpgrade(save, 'paddle')} big={hasUpgrade(save, 'bigtubs')} onDone={(r) => onChurned(r.flavour, r.n, r.tex)} onClose={() => setWork(null)} /></div>;
  }
  const stations = STATIONS.filter((s) => s.id !== 'churn' && s.id !== 'lab');
  return (
    <div className="ic-morning">
      <section className="ic-hero">
        <div className="ic-hero-art" aria-hidden="true">
          <SeaScene />
          <svg className="ic-hero-cone" viewBox="0 0 120 200"><ScoopStack x={60} y={110} w={64} vessel="waffle" scoops={[{ f: FLAVOURS[2], size: 1 }, { f: FLAVOURS[3], size: 0.95 }, { f: FLAVOURS[1], size: 0.9 }]} /></svg>
        </div>
        <div className="ic-hero-txt">
          <p className="ic-eyebrow">Good morning! · Day {save.day}</p>
          <h1>Sundae Shore</h1>
          <p>Churn your tubs, dream up a new flavour, then open the doors. {total ? `${total} servings in the freezer.` : 'The freezer is empty: churn a tub or two first!'}</p>
          <button type="button" className="ic-btn go big" onClick={onOpen}>☀️ Open the shop</button>
          {onVan && <button type="button" className="ic-btn alt ic-van-btn" disabled={!total} onClick={onVan} title={total ? undefined : 'Churn some tubs first'}>🚐 Take the van out</button>}
          {save.best > 0 && <p className="ic-stat">Best day <strong>{fmt(save.best)}</strong> · Earned here <strong>{fmt(save.earned)}</strong> · Served <strong>{save.served}</strong></p>}
        </div>
      </section>
      <div className="ic-tabs big" role="tablist" aria-label="Morning jobs">
        {([['freezer', '❄️ Freezer'], ['lab', '🧪 Flavour Lab'], ['shop', '⭐ Upgrades']] as const).map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} type="button" className={'ic-tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>{l}</button>)}
      </div>
      {tab === 'freezer' && (
        <section className="ic-panel">
          <div className="ic-freezer">
            {ctx.menu.flavours.map((f) => (
              <div key={f.id} className="ic-tubcard">
                <TubArt f={f} n={ctx.tubs[f.id] ?? 0} size={70} />
                <strong>{f.name}</strong>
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
    </div>
  );
}

/* ---------- the counter: customers, bubble, patience, ticket ---------- */

function Counter({ day, order, inv, made, reaction, onPick, active, onHand, allMade, onCollect, onClose }: {
  day: DayState; order?: Order; inv: Flavour[]; made: Record<string, StationResult>; reaction: Reaction | null; onPick: (id: string) => void; active: string | null;
  onHand: () => void; allMade: boolean; onCollect: () => void; onClose: () => void;
}) {
  const line = waiting(day);
  const g = line[0];
  const frac = g ? g.left / g.order.patience : 1;
  const mood: Mood = frac < 0.25 ? 'upset' : frac < 0.55 ? 'waiting' : 'ok';
  const left = day.guests.filter((x) => x.state === 'coming').length;
  const rec = dayRecord(day);
  const sun = Math.min(1, (day.served.length) / Math.max(1, day.guests.length));
  return (
    <div className="ic-counter">
      <div className="ic-scene">
        <SeaScene sun={sun} />
        <div className="ic-line">
          {line.slice(1).reverse().map((x) => (
            <div key={x.order.id} className="ic-q">
              <Customer look={x.order.look} mood={x.left / x.order.patience < 0.3 ? 'upset' : 'waiting'} size={50} />
              <span className="ic-pbar sm"><span style={{ width: `${(x.left / x.order.patience) * 100}%` }} /></span>
            </div>
          ))}
          {reaction ? (
            <div key={reaction.order.id} className={'ic-front ' + (reaction.stars === 3 ? 'yay' : '')}>
              {reaction.order.party?.map((l, i) => <span key={i} className="ic-party"><Customer look={l} mood={reaction.stars >= 2 ? 'happy' : 'ok'} size={52} /></span>)}
              <Customer look={reaction.order.look} mood={reaction.stars === 3 ? 'happy' : reaction.stars === 2 ? 'ok' : 'upset'} size={reaction.order.who === 'kid' ? 82 : 100} />
            </div>
          ) : g && (
            <div key={g.order.id} className={'ic-front walkin' + (frac < 0.25 ? ' tap' : '')}>
              {g.order.party?.map((l, i) => <span key={i} className="ic-party"><Customer look={l} mood="waiting" size={52} /></span>)}
              <Customer look={g.order.look} mood={mood} size={g.order.who === 'kid' ? 82 : 100} />
            </div>
          )}
        </div>
        <div className="ic-desk" />
        <p className="ic-scene-stats"><span>Till <strong>{fmt(rec.earned)}</strong></span><span>{left ? `${left} still to come` : 'Last customers!'}</span></p>
      </div>
      <div className="ic-bubble">
        {reaction ? (
          <>
            <p className="ic-who">{reaction.order.name}</p>
            <p className={'ic-say mood-' + reaction.stars}>“{reaction.text}”</p>
            <Stars n={reaction.stars} />
            <button type="button" className="ic-btn go big" onClick={onCollect} autoFocus>{reaction.pay + reaction.tip > 0 ? <><Coin size={20} /> Collect {fmt(reaction.pay + reaction.tip)}{reaction.tip > 0 ? ` (tip ${fmt(reaction.tip)})` : ''}</> : 'Next customer →'}</button>
          </>
        ) : g ? (
          <>
            <p className="ic-who">{g.order.name}{g.order.who === 'kid' ? ' · kid' : g.order.who === 'family' ? ` · family of ${g.order.items.length}` : g.order.regular ? ' · regular ♥' : ''}{g.order.fan ? ' · fan of your flavour!' : ''}</p>
            <p className="ic-say">“{orderSpeech(g.order, inv)}”</p>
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
          {order.usual && <p className="ic-usual">“The usual” for {order.name}: here’s what that is ♥</p>}
          <ul>
            {order.items.map((it) => {
              const r = made[it.id];
              return (
                <li key={it.id} className={(r ? 'done' : '') + (active === it.id ? ' active' : '')}>
                  <button type="button" onClick={() => onPick(it.id)} aria-pressed={active === it.id}>
                    <span className="ic-tk-st" aria-hidden="true">{STATION_BY[it.kind as ServeStation].emoji}</span>
                    <span className="ic-tk-t">
                      <strong>{cap(itemTitle(it, inv))}</strong>
                      <small>{itemDetails(it, inv).join(' · ')}</small>
                      {r && r.grade.note && <em>{r.grade.note}</em>}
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
      <button type="button" className="ic-btn alt sm ic-close" onClick={onClose}>Close for the day</button>
    </div>
  );
}

/** The board behind the counter: every flavour, how much is left, and a quick way to churn more. */
function MenuBoard({ flavours, tubs, onChurn }: { flavours: Flavour[]; tubs: Record<string, number>; onChurn: (f: string) => void }) {
  return (
    <div className="ic-board">
      <h2>Today’s flavours</h2>
      <ul>
        {flavours.map((f) => (
          <li key={f.id} className={(tubs[f.id] ?? 0) <= 2 ? 'low' : ''}>
            <svg width="40" height="40" viewBox="0 0 60 60" aria-hidden="true"><Scoop x={30} y={30} r={22} f={f} seed={3} /></svg>
            <span><strong>{f.name}{f.invented && <em> NEW</em>}</strong><small>{tubs[f.id] ? `${tubs[f.id]} left` : 'All gone!'}</small></span>
            {(tubs[f.id] ?? 0) <= 2 && <button type="button" className="ic-btn sm" onClick={() => onChurn(f.id)}>Churn</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The seaside backdrop: sky, sun, sea, a striped awning. `sun` moves it across the sky through the day. */
function SeaScene({ sun = 0.2 }: { sun?: number }) {
  return (
    <svg className="ic-sea" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="ic-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="ic-sky-a" /><stop offset="1" className="ic-sky-b" /></linearGradient>
      </defs>
      <rect width="400" height="200" fill="url(#ic-sky)" />
      <circle cx={40 + sun * 320} cy={70 - Math.sin(sun * Math.PI) * 40} r="20" className="ic-sun" />
      <g className="ic-cloud"><ellipse cx="90" cy="40" rx="26" ry="9" /><ellipse cx="104" cy="34" rx="16" ry="10" /></g>
      <g className="ic-cloud b"><ellipse cx="300" cy="28" rx="22" ry="8" /><ellipse cx="312" cy="23" rx="13" ry="8" /></g>
      <rect y="110" width="400" height="40" className="ic-sea-a" />
      <path d="M0 118q20-6 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0v10H0z" className="ic-sea-b ic-wave" />
      <rect y="146" width="400" height="54" className="ic-sand" />
      <path d="M0 0h400v22H0z" fill="#FF9EB7" />
      {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${i * 40} 0h20v22q-10 12-20 0z`} fill="#FFFFFF" />)}
      {Array.from({ length: 10 }, (_, i) => <path key={'p' + i} d={`M${i * 40 + 20} 22q10 12 20 0z`} fill="#FF9EB7" />)}
    </svg>
  );
}

/* ---------- results ---------- */

function Results({ save, day, onNext, onHome }: { save: IceSave; day: DayState | null; onNext: () => void; onHome: () => void }) {
  const r = save.last;
  const fresh = newOn(save.day);
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  if (!r) return null;
  const st = r.stars;
  return (
    <section className="ic-results ic-panel">
      <p className="ic-eyebrow">Day {r.day} · closing time</p>
      <h1 ref={h} tabIndex={-1}>{st === 3 ? 'Superstar day!' : st === 2 ? 'Lovely day!' : st === 1 ? 'Not bad!' : 'Tough day!'}</h1>
      <Stars n={st} label={`${st} of 3 stars for the day`} />
      <div className="ic-res-nums">
        <p><strong>{r.served}</strong><span>served</span></p>
        <p><strong>{r.perfect}</strong><span>perfect</span></p>
        <p><strong>{r.walked}</strong><span>walked out</span></p>
        <p><strong>{fmt(r.tips)}</strong><span>in tips</span></p>
        <p className="big"><strong><Coin size={22} /> {fmt(r.earned)}</strong><span>into your wallet{r.earned >= save.best && r.earned > 0 ? ' · best day!' : ''}</span></p>
      </div>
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
      {(fresh.stations.length > 0 || fresh.flavours.length > 0 || fresh.extras.length > 0) && (
        <div className="ic-unlock">
          <h2>New tomorrow!</h2>
          <ul>
            {fresh.stations.map((s) => <li key={s.id}><span aria-hidden="true">{s.emoji}</span> {s.name}: {s.blurb}</li>)}
            {fresh.flavours.map((f) => <li key={f.id}><span aria-hidden="true">🍨</span> New flavour: {f.name}</li>)}
            {fresh.extras.length > 0 && <li><span aria-hidden="true">✨</span> {fresh.extras.map((x) => x.name).join(', ')}</li>}
          </ul>
        </div>
      )}
      <div className="ic-row center">
        <button type="button" className="ic-btn go big" onClick={onNext}>Next day: Day {save.day} →</button>
        <button type="button" className="ic-btn alt" onClick={onHome}>🏠 Home</button>
      </div>
    </section>
  );
}
