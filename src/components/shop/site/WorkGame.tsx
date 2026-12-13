import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { GAMES } from '../../../game/shopgames';
import {
  SHIFT_CAP, SHIFT_CUSTOMERS, addPart, describeBuild, emptyBuild, gradeBuild, makeShift, orderLines, payFor, shiftStars, speechOf, whyFull, countIn,
  type Build, type Line, type ShiftCustomer,
} from '../../../game/shopgame';
import { TOWN_SHOPS } from '../../../game/town';
import { fmt, r2 } from '../../../lib/svg';
import { usePizzaBuilder } from '../../../state/usePizzaBuilder';
import { Customer, type Mood } from '../Customer';
import { CoinIcon } from '../ShopCounter';
import { ItemArt, OptIcon } from './art';

type Phase = 'intro' | 'play' | 'done';
interface Served { c: ShiftCustomer; stars: number; pay: number; tip: number; accuracy: number; walked: boolean; secs: number }
interface Reaction { mood: Mood; text: string; stars: number; pay: number; tip: number; walked: boolean }

const Stars = ({ n, label }: { n: number; label?: string }) => (
  <span className="sg-stars" role="img" aria-label={label ?? `${n} of 3 stars`}>
    {[0, 1, 2].map((i) => <span key={i} className={i < n ? 'on' : ''} aria-hidden="true">★</span>)}
  </span>
);

const PRAISE = ['Perfect! Exactly what I wanted!', 'Wow, that’s just right. Thank you!', 'Brilliant! You’re a natural!', 'Spot on. I’ll be back!'];

/**
 * Working a shift behind another shop's counter: the Pizzeria Pool shop game, for this shop's things.
 * Customers queue up and order, you build their order on the workspace from the tray (tap, or drag onto it),
 * then serve it. Graded like a pizza: right parts, nothing extra, and quick for a tip.
 */
export function WorkGame({ kind, name, active, worked, onPlaying, onShop, onHome }: {
  kind: string; name: string; active: boolean; worked: boolean;
  onPlaying: (b: boolean) => void; onShop: () => void; onHome: () => void;
}) {
  const { store } = usePizzaBuilder();
  const def = GAMES[kind];
  const shop = TOWN_SHOPS[kind];
  const [phase, setPhase] = useState<Phase>('intro');
  const [practice, setPractice] = useState(worked);
  const [shift, setShift] = useState<ShiftCustomer[]>([]);
  const [idx, setIdx] = useState(0);
  const [build, setBuild] = useState<Build>(() => emptyBuild(def));
  const [history, setHistory] = useState<Build[]>([]);
  const [tab, setTab] = useState(def.slots[0].id);
  const [left, setLeft] = useState(60);
  const [arriving, setArriving] = useState(false);
  const [reaction, setReaction] = useState<Reaction | null>(null);
  const [served, setServed] = useState<Served[]>([]);
  const [paid, setPaid] = useState(0);
  const [msg, setMsg] = useState('');
  const [drag, setDrag] = useState<{ slot: string; opt: string; x: number; y: number; over: boolean } | null>(null);
  const work = useRef<HTMLDivElement>(null);
  const collectBtn = useRef<HTMLButtonElement>(null);
  const resultsH = useRef<HTMLHeadingElement>(null);
  const reduced = store.reduced();

  const cust = shift[idx];
  const order = cust?.order;
  const lines = useMemo(() => (order ? orderLines(def, order, build) : []), [def, order, build]);
  const till = r2(served.reduce((t, x) => t + x.pay + x.tip, 0));

  useEffect(() => { onPlaying(phase === 'play'); }, [phase, onPlaying]);
  useEffect(() => () => onPlaying(false), [onPlaying]);

  /* ----- a new customer walks up to the counter ----- */
  // On a phone the counter scrolls out of view while you build; bring the customer back for news.
  const counter = useRef<HTMLDivElement>(null);
  const showCustomer = useCallback(() => {
    const el = counter.current;
    if (!el || !window.matchMedia('(max-width: 680px)').matches) return;
    const r = el.getBoundingClientRect();
    if (r.top >= 0 && r.top < window.innerHeight * 0.4) return;
    el.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
  }, [reduced]);

  const meet = useCallback((list: ShiftCustomer[], i: number) => {
    const c = list[i];
    showCustomer();
    setIdx(i);
    setBuild(emptyBuild(def));
    setHistory([]);
    setReaction(null);
    setLeft(c.patience);
    setTab(def.slots[0].id);
    setArriving(true);
    store.sfx('bell');
    window.setTimeout(() => {
      setArriving(false);
      setMsg(`Customer ${i + 1} of ${SHIFT_CUSTOMERS}, ${c.name}, says: ${speechOf(def, c.order)}`);
    }, reduced ? 50 : 700);
  }, [def, reduced, store, showCustomer]);

  const start = (forFun: boolean) => {
    const list = makeShift(def, Math.random);
    setPractice(forFun);
    setShift(list);
    setServed([]);
    setPaid(0);
    setPhase('play');
    meet(list, 0);
  };

  /* ----- patience: ticks while you're on this page and the customer is waiting ----- */
  const running = phase === 'play' && active && !reaction && !arriving;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = document.hidden ? 0 : (now - last) / 1000;
      last = now;
      setLeft((l) => Math.max(0, l - dt));
    }, 200);
    return () => window.clearInterval(id);
  }, [running]);

  const finishCustomer = useCallback((r: Reaction, accuracy: number) => {
    setReaction(r);
    setServed((xs) => [...xs, { c: cust, stars: r.stars, pay: r.pay, tip: r.tip, accuracy, walked: r.walked, secs: Math.round(cust.patience - left) }]);
    setMsg(`${cust.name}: ${r.text} ${r.walked ? '' : `${r.stars} of 3 stars. ${r.pay + r.tip > 0 ? `Pays ${fmt(r.pay)}${r.tip ? ` plus a ${fmt(r.tip)} tip` : ''}.` : 'No pay for this one.'}`}`);
    showCustomer();
    window.setTimeout(() => collectBtn.current?.focus({ preventScroll: true }), 40);
  }, [cust, left, showCustomer]);

  // out of patience: they walk out
  useEffect(() => {
    if (!running || left > 0 || !cust) return;
    store.sfx('aww');
    finishCustomer({ mood: 'upset', text: 'I can’t wait any longer. Bye!', stars: 0, pay: 0, tip: 0, walked: true }, 0);
  }, [running, left, cust, finishCustomer, store]);

  /* ----- building ----- */
  const add = (slotId: string, optId: string) => {
    if (phase !== 'play' || reaction || arriving) return;
    const next = addPart(def, build, slotId, optId);
    if (next === build) {
      const why = whyFull(def, build, slotId, optId);
      if (why) { store.toast(why); setMsg(why); store.sfx('tap'); }
      return;
    }
    setHistory((h) => [...h, build]);
    setBuild(next);
    store.sfx('plop');
    const s = def.slots.find((x) => x.id === slotId)!;
    const o = s.opts.find((x) => x.id === optId)!;
    setMsg(s.kind === 'one' ? `${s.label}: ${o.name}.` : s.kind === 'many' ? `Added ${o.name.toLowerCase()}. ${countIn(next[slotId], optId)} now.` : `Added ${o.name.toLowerCase()}, ${s.unit ?? 'part'} ${next[slotId].length}.`);
  };
  const undo = () => {
    if (!history.length || reaction) return;
    setBuild(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
    store.sfx('whoosh');
    setMsg('Took the last thing back off.');
  };
  const clear = () => {
    if (reaction) return;
    setHistory((h) => [...h, build]);
    setBuild(emptyBuild(def));
    setMsg('Cleared the workspace.');
  };

  const serve = () => {
    if (!cust || reaction || arriving) return;
    const g = gradeBuild(def, cust.order, build);
    const { pay, tip } = payFor(def, cust.order, g.stars, left / cust.patience);
    const text = g.stars === 3 ? PRAISE[(idx + served.length) % PRAISE.length] : g.stars === 2 ? `Nearly! ${g.mistake} Thanks anyway.` : g.stars === 1 ? `Hmm. ${g.mistake}` : `Oh no! ${g.mistake || 'That’s not what I asked for at all.'}`;
    store.sfx(g.stars === 3 ? 'cheer' : g.stars === 2 ? 'ding' : 'aww');
    finishCustomer({ mood: g.stars === 3 ? 'happy' : g.stars === 2 ? 'ok' : 'upset', text, stars: g.stars, pay, tip, walked: false }, g.accuracy);
  };

  const next = () => {
    if (!reaction) return;
    if (reaction.pay + reaction.tip > 0) store.sfx('chaching');
    if (idx + 1 < shift.length) { meet(shift, idx + 1); return; }
    // end of the shift: pay day (unless this one was just for fun)
    const total = r2(served.reduce((t, x) => t + x.pay + x.tip, 0));
    const got = practice ? 0 : store.earnShift(kind, total);
    setPaid(got);
    setPhase('done');
    const st = shiftStars(served.map((x) => x.accuracy));
    if (st === 3) store.sfx('fanfare');
    setMsg(`Shift over! ${served.filter((x) => x.stars === 3).length} of ${served.length} orders perfect. ${practice ? 'This one was just for fun.' : `You earned ${fmt(got)}.`}`);
    window.setTimeout(() => resultsH.current?.focus(), 60);
  };

  /* ----- drag a part from the tray onto the workspace ----- */
  const ptr = useRef<{ slot: string; opt: string; sx: number; sy: number; started: boolean } | null>(null);
  const suppress = useRef(false);
  const addRef = useRef(add);
  addRef.current = add;
  useEffect(() => {
    const overWork = (x: number, y: number) => {
      const r = work.current?.getBoundingClientRect();
      return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };
    const move = (e: PointerEvent) => {
      const p = ptr.current;
      if (!p) return;
      if (!p.started) {
        if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 8) return;
        p.started = true;
      }
      setDrag({ slot: p.slot, opt: p.opt, x: e.clientX, y: e.clientY, over: overWork(e.clientX, e.clientY) });
    };
    const up = (e: PointerEvent) => {
      const p = ptr.current;
      ptr.current = null;
      if (!p?.started) return;
      setDrag(null);
      // the drag ends with a click on the tile: don't add it twice
      suppress.current = true;
      window.setTimeout(() => { suppress.current = false; }, 80);
      if (overWork(e.clientX, e.clientY)) addRef.current(p.slot, p.opt);
    };
    const cancel = () => { ptr.current = null; setDrag(null); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }, []);
  const tileDown = (e: RPointerEvent<HTMLButtonElement>, slot: string, opt: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    ptr.current = { slot, opt, sx: e.clientX, sy: e.clientY, started: false };
  };

  const onKey = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  };

  /* ---------- intro ---------- */
  if (phase === 'intro') {
    return (
      <section className="ss-sec sg-intro">
        <div className="ss-wrap sg-intro-in">
          <div>
            <p className="ss-eyebrow">Work here · {name}</p>
            <h1 className="ss-h1" tabIndex={-1}>{def.title}</h1>
            <p className="ss-lead">{shop.keeper.name}: “Can you help me out? {SHIFT_CUSTOMERS} customers are on their way. {def.how}”</p>
            <ol className="sg-how">
              <li><strong>Listen.</strong> Each customer tells you their order. It’s on the ticket too.</li>
              <li><strong>Build it.</strong> Tap things on the tray, or drag them onto the workspace. Made a mistake? Undo.</li>
              <li><strong>Serve it.</strong> Everything right is 3 stars. Be quick for a bigger tip!</li>
            </ol>
            <p className="sg-pay">{practice || worked ? 'You already worked here this trip, so this shift is just for fun (no pay). Come back on your next trip to earn more.' : `You keep what you earn, up to ${fmt(SHIFT_CAP)} a shift. Customers get pickier as the shift goes on.`}</p>
            <div className="ss-row">
              <button type="button" className="ss-btn" onClick={() => start(worked)}>{worked ? 'Play for fun' : 'Start the shift'}</button>
              <button type="button" className="ss-btn alt" onClick={onHome}>Not now</button>
            </div>
          </div>
          <figure className="sg-intro-art">
            <ItemArt kind={kind} b={def.sample} label={`An example ${def.thing}`} />
            <figcaption>An example {def.thing}</figcaption>
          </figure>
        </div>
      </section>
    );
  }

  /* ---------- results ---------- */
  if (phase === 'done') {
    const st = shiftStars(served.map((x) => x.accuracy));
    const perfect = served.filter((x) => x.stars === 3).length;
    const acc = Math.round((served.reduce((t, x) => t + x.accuracy, 0) / Math.max(1, served.length)) * 100);
    const tips = r2(served.reduce((t, x) => t + x.tip, 0));
    return (
      <section className="ss-sec sg-done">
        <div className="ss-wrap">
          <div className="sg-res">
            <p className="ss-eyebrow">Shift report</p>
            <h1 className="ss-h1" tabIndex={-1} ref={resultsH}>{st === 3 ? 'Superstar shift!' : st === 2 ? 'Great shift!' : st === 1 ? 'Good effort!' : 'Tough shift!'}</h1>
            <Stars n={st} label={`${st} of 3 stars for the shift`} />
            <div className="sg-res-nums">
              <p><strong>{perfect}/{served.length}</strong><span>perfect orders</span></p>
              <p><strong>{acc}%</strong><span>accuracy</span></p>
              <p><strong>{fmt(tips)}</strong><span>in tips</span></p>
              <p className="big"><strong><CoinIcon size={22} /> {practice ? fmt(0) : fmt(paid)}</strong><span>{practice ? 'just for fun' : 'into your wallet'}</span></p>
            </div>
            {!practice && till > SHIFT_CAP && <p className="sg-note">You took {fmt(till)}! {shop.keeper.name} can pay up to {fmt(SHIFT_CAP)} a shift.</p>}
            <ul className="sg-res-list">
              {served.map((x, i) => (
                <li key={i}>
                  <span className="sg-res-face" aria-hidden="true"><Customer look={x.c.look} mood={x.walked ? 'upset' : x.stars === 3 ? 'happy' : x.stars === 2 ? 'ok' : 'upset'} size={38} /></span>
                  <span className="sg-res-n"><strong>{x.c.name}</strong><small>{x.walked ? 'Walked out' : `${Math.round(x.accuracy * 100)}% right · ${x.secs}s`}</small></span>
                  <Stars n={x.stars} />
                  <span className="sg-res-m">{fmt(x.pay)}{x.tip > 0 && <small>+{fmt(x.tip)} tip</small>}</span>
                </li>
              ))}
            </ul>
            <p className="ss-say flat"><strong>{shop.keeper.name}</strong>“{st >= 2 ? 'You’re a natural! Come back any time.' : 'Thanks for the help! It gets easier with practice.'}”</p>
            <div className="ss-row">
              <button type="button" className="ss-btn" onClick={() => start(true)}>Play again for fun</button>
              <button type="button" className="ss-btn alt" onClick={onShop}>Spend it in the shop</button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ---------- the shift ---------- */
  const frac = cust ? left / cust.patience : 1;
  const mood: Mood = reaction ? reaction.mood : frac < 0.25 ? 'upset' : frac < 0.5 ? 'waiting' : 'ok';
  const slot = def.slots.find((x) => x.id === tab) ?? def.slots[0];
  const slotDone = (id: string) => {
    const ls = lines.filter((l) => l.slot === id);
    return ls.length > 0 && ls.every((l) => l.ok);
  };
  const wanted = (id: string) => (order?.[id] ?? []).length > 0;
  const empty = Object.values(build).every((x) => !x.length);
  const owed = reaction ? r2(reaction.pay + reaction.tip) : 0;

  return (
    <section className="sg" aria-labelledby="sg-h" onKeyDown={onKey}>
      <div className="ss-wrap">
        <div className="sg-top">
          <h1 id="sg-h" className="ss-h1 sg-h" tabIndex={-1}>{def.title}</h1>
          <p className="sg-prog">Customer {idx + 1} of {SHIFT_CUSTOMERS}{practice ? ' · just for fun' : ''}</p>
          <p className="sg-till"><CoinIcon size={18} /> <span className="vh">Earned so far: </span>{fmt(till)}</p>
        </div>

        <div className="sg-grid">
          <div className="sg-counter" ref={counter}>
            <div className="sg-scene" aria-hidden="true">
              <div className="sg-queue">
                {shift.slice(idx + 1, idx + 3).map((c) => <span key={c.id} className="sg-q"><Customer look={c.look} mood="waiting" size={46} /></span>)}
              </div>
              {cust && <div key={cust.id} className={'sg-cust' + (arriving ? ' walkin' : '') + (reaction ? (reaction.stars === 3 ? ' yay' : reaction.walked ? ' out' : '') : frac < 0.3 ? ' tap' : '')}><Customer look={cust.look} mood={mood} size={104} /></div>}
              <div className="sg-desk" />
            </div>
            <div className="sg-bubble">
              {cust && (arriving ? <p className="sg-say muted">{cust.name} is coming to the counter…</p> : reaction ? (
                <>
                  <p className="sg-who">{cust.name}</p>
                  <p className={'sg-say mood-' + reaction.mood}>“{reaction.text}”</p>
                  {!reaction.walked && <Stars n={reaction.stars} />}
                  {owed > 0 && <p className="sg-pays">Pays {fmt(reaction.pay)}{reaction.tip > 0 && <> + <strong>{fmt(reaction.tip)} tip</strong></>}</p>}
                </>
              ) : (
                <>
                  <p className="sg-who">{cust.name}</p>
                  <p className="sg-say">“{speechOf(def, cust.order)}”</p>
                </>
              ))}
            </div>
            <div className="sg-patience" role="progressbar" aria-label={cust ? `${cust.name}’s patience` : 'Patience'} aria-valuemin={0} aria-valuemax={cust?.patience ?? 1} aria-valuenow={Math.ceil(left)} aria-valuetext={`${Math.ceil(left)} seconds left`}>
              <span style={{ width: `${Math.max(0, frac * 100)}%`, background: frac > 0.5 ? '#3E9B55' : frac > 0.25 ? '#D89A00' : '#C42F20' }} />
            </div>
            <Ticket lines={lines} n={cust ? idx + 1 : 0} started={!empty} />
          </div>

          <div className="sg-workcol">
            <div ref={work} className={'sg-work' + (drag ? (drag.over ? ' dz on' : ' dz') : '')}>
              <ItemArt kind={kind} b={build} look={cust?.look} label={describeBuild(def, build)} className="sg-item" />
              {drag && <p className="sg-drop-l" aria-hidden="true">Drop it here</p>}
            </div>
            <div className="sg-actions">
              <button type="button" className="ss-btn alt sm" onClick={undo} disabled={!history.length || !!reaction}>↶ Undo</button>
              <button type="button" className="ss-btn alt sm" onClick={clear} disabled={empty || !!reaction}>Start over</button>
              {reaction ? (
                <button ref={collectBtn} type="button" className="ss-btn go" onClick={next}>
                  {owed > 0 ? <><CoinIcon size={20} /> Collect {fmt(owed)}</> : idx + 1 < shift.length ? 'Next customer →' : 'See the shift report →'}
                </button>
              ) : (
                <button type="button" className="ss-btn go" onClick={serve} disabled={empty || arriving}>{def.serve} ✓</button>
              )}
            </div>
          </div>

          <div className="sg-tray" role="region" aria-label="Parts tray">
            <div className="sg-tabs" role="group" aria-label="What to add">
              {def.slots.map((sl) => (
                <button key={sl.id} data-slot={sl.id} type="button" className={'sg-tab' + (tab === sl.id ? ' on' : '') + (slotDone(sl.id) ? ' fin' : wanted(sl.id) ? ' need' : '')} aria-pressed={tab === sl.id} onClick={() => setTab(sl.id)}>
                  {sl.label}{slotDone(sl.id) ? <span aria-label=" (done)"> ✓</span> : null}
                </button>
              ))}
            </div>
            <p className="sg-hint">{slot.hint}{slot.kind === 'seq' ? ' (in order)' : slot.kind === 'one' ? ' (pick one)' : ''}</p>
            <div className="sg-tiles">
              {slot.opts.map((o) => {
                const n = countIn(build[slot.id], o.id);
                const picked = slot.kind === 'one' && n > 0;
                return (
                  <button key={o.id} data-opt={o.id} type="button" className={'sg-tile' + (picked ? ' on' : '')} aria-pressed={slot.kind === 'one' ? picked : undefined}
                    aria-label={`${o.name}${slot.kind === 'one' ? '' : `, ${slot.label.toLowerCase()}`}${slot.kind !== 'one' && n ? `, ${n} on` : ''}`}
                    disabled={!!reaction || arriving}
                    onPointerDown={(e) => tileDown(e, slot.id, o.id)}
                    onClick={() => { if (!suppress.current) add(slot.id, o.id); }}>
                    <OptIcon kind={kind} slot={slot.id} opt={o} size={46} />
                    <span className="sg-tile-n">{o.name}</span>
                    {slot.kind !== 'one' && n > 0 && <span className="sg-tile-c" aria-hidden="true">×{n}</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {drag && (
        <div className={'sg-ghost' + (drag.over ? ' over' : '')} style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <OptIcon kind={kind} slot={drag.slot} opt={def.slots.find((x) => x.id === drag.slot)!.opts.find((o) => o.id === drag.opt)!} size={56} />
        </div>
      )}
      <p className="vh" aria-live="polite" aria-atomic="true">{active ? msg : ''}</p>
    </section>
  );
}

function Ticket({ lines, n, started }: { lines: Line[]; n: number; started: boolean }) {
  const real = lines.filter((l) => l.slot);
  const done = real.filter((l) => l.ok).length;
  return (
    <div className="sg-ticket">
      <h2 className="sg-ticket-h"><span>Order #{n}</span><span>{done}/{real.length} done</span></h2>
      <ul>
        {lines.map((l) => !l.slot ? (
          <li key={l.key} className={'extra' + (!l.ok ? ' bad' : started && done === real.length ? ' ok' : '')}>
            <span className="sg-tick" aria-hidden="true">{!l.ok ? '!' : started && done === real.length ? '✓' : ''}</span>
            <span className="sg-tl">{l.ok ? 'Nothing extra' : 'Something extra is on there!'}</span>
          </li>
        ) : (
          <li key={l.key} data-slot={l.slot} data-opt={l.opt} data-want={l.want ?? 1} className={l.ok ? 'ok' : l.have !== undefined && l.have > (l.want ?? 0) ? 'bad' : ''}>
            <span className="sg-tick" aria-hidden="true">{l.ok ? '✓' : ''}</span>
            <span className="sg-tl">{l.label}</span>
            {l.have !== undefined && <span className="sg-cnt" aria-hidden="true">{l.have}/{l.want}</span>}
            <span className="vh">{l.ok ? ' (done)' : l.have !== undefined ? ` (${l.have} of ${l.want})` : ' (not yet)'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
