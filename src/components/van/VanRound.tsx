// An ice cream van round: drive the van round Slice Street from 10am to 7pm (4 minutes), park, beep, and serve the
// people who come out at the hatch. The driving is DeliveryDrive in its 'van' mode; the round's logic is
// game/van.ts (in van tiles; game/vanTown.ts maps the town onto it). Lazy-loaded (see VanRoundHost).
//
// Serving is pluggable, so Sundae Shore's own stations can take over the hatch later:
//   <VanRound stock={...} orderFor={myOrderFor} renderServe={(ctx, done) => <MyStation {...ctx} onDone={done} />} />
// The contract (what orderFor returns, what done() takes) is written out in game/vanServe.ts. Without those
// props the van uses the built-in scoop serve below (tap the flavours in order).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PIZZERIA_STOP, speedOf, type CarState } from '../../game/drive';
import { randomLook } from '../../game/shop';
import {
  ROUND_S, beep, canServe, clockLabel, front, hourAt, moveVan, newVan, roundOver, serveFront, soldOut, spotCrowd, step, turnAway,
  type VanState, type Walker,
} from '../../game/van';
import { CREEP, PARK_SPEED, hourLabel, peakHour, toTile, townSpots, vanHouses, vanSpots, vanStart, TILE } from '../../game/vanTown';
import { flavour, gradeScoops, scoopOrder, vanTotal, type OrderFor, type ScoopOrder, type ServeResult, type VanOrder } from '../../game/vanServe';
import { HOUSE_BY, leaveFrom } from '../../game/drive';
import { fmt, seeded } from '../../lib/svg';
import { Customer } from '../shop/Customer';
import { DeliveryDrive, type DriveSfx, type VanDriveMode } from '../drive/DeliveryDrive';
import type { VanView } from '../drive/driveView';
import './van.css';

/** What a serve is given: the customer at the hatch, their order, the van's tubs, how patient they still are (0..1). */
export interface ServeContext<O extends VanOrder = VanOrder> { walker: Walker; order: O; stock: Record<string, number>; patience: number }
/** Finish a serve: a graded result, or null for "sorry, can't make that" (they leave sad, nothing used). */
export type ServeDone = (r: ServeResult | null) => void;

export interface VanRoundResult { served: number; sad: number; earned: number; stockLeft: Record<string, number> }

export interface VanRoundProps<O extends VanOrder = VanOrder> {
  /** Servings loaded in the van, by flavour id. */
  stock: Record<string, number>;
  /** The round is over and the results card was closed. */
  onDone: (r: VanRoundResult) => void;
  /** The order a customer wants, from their stable seed and what's left. Default: 1–3 scoops (game/vanServe.ts). */
  orderFor?: OrderFor<O>;
  /** Draw the serving panel for the customer at the hatch; call done() once. Default: the built-in scoop serve. */
  renderServe?: (ctx: ServeContext<O>, done: ServeDone) => ReactNode;
  sfx?: (name: DriveSfx | 'jingle' | 'chaching' | 'aww' | 'pop' | 'ding' | 'bell') => void;
  reducedMotion?: boolean;
  weather?: 'clear' | 'rain' | 'night';
}

const HOUSES = vanHouses();
const SPOTS = vanSpots();
const SPOTS_W = townSpots();
const BUSY = Object.fromEntries(SPOTS_W.map((s) => [s.id, hourLabel(peakHour(s.kind))]));
const NO_CAR = { color: '#8FE3CF', roofSign: false, fast: false };

interface Toast { id: number; text: string; tone: 'info' | 'good' | 'bad' | 'phone' }

interface Round {
  vs: VanState;
  rnd: () => number;
  /** where the van parked (world units), while parked */
  parkAt: { x: number; y: number } | null;
  /** seconds of round time the jingle started at */
  jingleAt: number;
  /** stopped at the hatch for this walker (the serve panel is up) */
  serving: number | null;
  over: boolean;
  view: VanView | null;
  viewAt: number;
  speed: number;
  warnAt: number;
  /** phone orders already announced */
  rang: Set<number>;
}

export function VanRound<O extends VanOrder = ScoopOrder>({ stock, onDone, orderFor, renderServe, sfx, reducedMotion = false, weather = 'clear' }: VanRoundProps<O>) {
  const start = useMemo(() => vanStart(), []);
  const R = useRef<Round | null>(null);
  if (!R.current) {
    R.current = {
      vs: newVan(stock, { at: toTile(start), a: start.a, heat: 'warm' }), rnd: seeded(Math.floor(Math.random() * 1e9)),
      parkAt: null, jingleAt: -99, serving: null, over: false, view: null, viewAt: -1, speed: 0, warnAt: -99, rang: new Set(),
    };
  }
  const [, setTick] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [hidden, setHidden] = useState<number | null>(null); // the serve panel tucked away for this walker
  const [over, setOver] = useState(false);
  const cb = useRef({ sfx, onDone });
  cb.current = { sfx, onDone };
  const order = (orderFor ?? (scoopOrder as unknown as OrderFor<O>));
  const orderRef = useRef(order);
  orderRef.current = order;

  const toastId = useRef(0);
  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = ++toastId.current;
    setToasts((ts) => [...ts.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((x) => x.id !== id)), tone === 'phone' ? 4200 : 2600);
  }, []);

  const view = useCallback((): VanView => {
    const r = R.current!, s = r.vs;
    if (r.view && r.viewAt === s.t) return r.view;
    const hour = hourAt(s.t);
    r.view = {
      parked: s.parked,
      people: s.walkers.map((w) => ({ id: w.id, x: w.x * TILE, y: w.y * TILE, state: w.state, seed: w.orderSeed })),
      spots: SPOTS_W.map((sp) => ({
        id: sp.id, kind: sp.kind, label: sp.label, x: sp.at.x, y: sp.at.y, crowd: spotCrowd(sp.kind, hour), busy: BUSY[sp.id],
        resting: s.t - (s.spotRested[sp.id] ?? -1e9) < 45,
      })),
      calls: s.phone.filter((p) => !p.done).flatMap((p) => { const h = HOUSE_BY[p.houseId]; return h ? [{ houseId: h.id, door: h.door, curb: h.curb, left: Math.max(0, p.deadline - s.t) }] : []; }),
      jingle: s.t - r.jingleAt,
      hatch: s.parked && s.queue.length > 0,
    };
    r.viewAt = s.t;
    return r.view;
  }, []);

  const tick = useCallback((car: CarState, dt: number, _gas: boolean): boolean => {
    const r = R.current!;
    if (r.over) return true;
    const before = r.vs;
    const speed = speedOf(car);
    r.speed = speed;
    // parked when stopped; a van with a queue may creep a little (to straighten up) before it counts as driving off
    let parked: boolean;
    if (speed < PARK_SPEED) { parked = true; r.parkAt = { x: car.x, y: car.y }; }
    else if (before.parked && before.queue.length > 0 && r.parkAt && Math.hypot(car.x - r.parkAt.x, car.y - r.parkAt.y) < CREEP) {
      parked = true;
      if (before.t - r.warnAt > 3) { r.warnAt = before.t; toast(`Don’t drive off: ${before.queue.length} ${before.queue.length === 1 ? 'person is' : 'people are'} waiting!`, 'bad'); }
    } else { parked = false; r.parkAt = null; }
    let s = moveVan(before, toTile(car), parked, car.a);
    s = step(s, dt, r.rnd, HOUSES);
    // what happened this step
    if (before.parked && !parked && before.queue.length) {
      const n = before.queue.length;
      toast(`Oh no! ${n} ${n === 1 ? 'person' : 'people'} in the queue walked off sad.`, 'bad');
      cb.current.sfx?.('aww');
    }
    for (const p of s.phone) {
      const was = before.phone.find((x) => x.id === p.id);
      if (!r.rang.has(p.id)) {
        r.rang.add(p.id);
        const o = orderRef.current(p.orderSeed, s.stock);
        toast(`☎ Ring ring! ${p.label.split(',')[0]} wants ${o.label}. Drive there and park!`, 'phone');
        cb.current.sfx?.('bell');
      } else if (!was) continue;
      else if (!was.done && p.done === 'delivered') { toast(`Phone order: they’re coming out of ${p.label.split(',')[0]}!`, 'good'); cb.current.sfx?.('ding'); }
      else if (!was.done && p.done === 'late') { toast(`Too late for ${p.label.split(',')[0]}: they gave up waiting.`, 'bad'); }
    }
    if (before.parked && parked && before.queue.some((id) => s.walkers.find((w) => w.id === id)?.state === 'sad')) {
      toast('Someone got tired of waiting and went home.', 'bad');
    }
    r.vs = s;
    // the front of the queue: nothing they can have? sorry, sold out
    const f = front(s);
    if (f && parked) {
      const o = orderRef.current(f.orderSeed, s.stock);
      const empty = Array.isArray((o as unknown as ScoopOrder).scoops) && !(o as unknown as ScoopOrder).scoops.length;
      if (empty || soldOut(s)) { r.vs = turnAway(s); toast('Sorry, sold out!', 'bad'); }
    }
    r.serving = f && parked ? f.id : null;
    // the end: closing time, or sold out with nobody left to serve
    const done = roundOver(r.vs) || (soldOut(r.vs) && !r.vs.queue.length && !r.vs.walkers.some((w) => w.state === 'coming'));
    if (done && !r.over) {
      r.over = true;
      setOver(true);
      cb.current.sfx?.('arrive');
    }
    if (Math.floor(r.vs.t * 5) !== Math.floor(before.t * 5) || done) setTick((n) => n + 1);
    return done;
  }, [toast]);

  const doBeep = useCallback(() => {
    const r = R.current!;
    if (r.over) return;
    const res = beep(r.vs, HOUSES, SPOTS, r.rnd);
    r.vs = res.s;
    if (res.came) {
      r.jingleAt = r.vs.t;
      cb.current.sfx?.('jingle');
      toast(`🎵 ${res.came} ${res.came === 1 ? 'person' : 'people'} coming!${r.vs.parked ? '' : ' Stop so they can queue.'}`, 'good');
    } else if (res.why === 'too-soon') toast('Too soon: give them a moment!');
    else if (res.why === 'sold-out') toast('You’re sold out!', 'bad');
    else if (res.why === 'nobody') {
      const nearSpot = SPOTS.find((sp) => Math.hypot(sp.at.x - r.vs.van.x, sp.at.y - r.vs.van.y) < 5);
      toast(nearSpot && !r.vs.parked ? `Stop the van to call the ${nearSpot.label.toLowerCase()} crowd.` : nearSpot ? `Nobody at the ${nearSpot.label.toLowerCase()} right now. Busy at ${BUSY[nearSpot.id]}.` : 'Nobody’s home right now. Try another street!');
    }
  }, [toast]);

  const quit = useCallback(() => {
    const r = R.current!;
    if (r.over) return;
    r.over = true;
    setOver(true);
  }, []);

  // the serve panel's answer
  const serveDone = useCallback((id: number, res: ServeResult | null) => {
    const r = R.current!;
    const f = front(r.vs);
    if (!f || f.id !== id) return;
    if (!res || !canServe(r.vs, res.need)) { r.vs = turnAway(r.vs); toast('They walk off sad.', 'bad'); cb.current.sfx?.('aww'); }
    else {
      r.vs = serveFront(r.vs, res.need, res.pay, res.stars);
      if (res.stars > 0) { toast(`${'★'.repeat(res.stars)}${'☆'.repeat(3 - res.stars)}  +${fmt(res.pay)}`, 'good'); cb.current.sfx?.('chaching'); }
      else { toast('That’s not what they asked for…', 'bad'); cb.current.sfx?.('aww'); }
    }
    r.serving = null;
    setTick((n) => n + 1);
  }, [toast]);

  // dev builds only: let browser checks steer the round (stripped from real builds)
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __van?: unknown };
    w.__van = {
      get state() { return R.current!.vs; },
      setTime(t: number) { const v = R.current!.vs; R.current!.vs = { ...v, t, lastBeep: Math.min(v.lastBeep, t - 5), spotRested: {}, rested: {} }; },
      phone(houseId?: string) {
        const s = R.current!.vs, h = houseId ? HOUSES.find((x) => x.id === houseId)! : HOUSES[Math.floor(Math.random() * HOUSES.length)];
        R.current!.vs = { ...s, nextId: s.nextId + 1, phone: [...s.phone, { id: s.nextId, houseId: h.id, label: h.label ?? h.id, orderSeed: 12345, at: s.t, deadline: s.t + 60 }] };
        return h.id;
      },
      spots: SPOTS_W, start,
      /** where to stop for a house: its kerb, hatch towards the door */
      kerb(houseId: string) { const h = HOUSE_BY[houseId]; return h ? leaveFrom(h) : null; },
      houses: HOUSES.map((h) => h.id),
    };
    return () => { delete w.__van; };
  }, [start]);

  const r = R.current;
  const s = r.vs;
  const f = front(s);
  const serving = !over && f && r.serving === f.id ? f : null;
  const showServe = !!serving && hidden !== serving.id;
  const coming = s.walkers.filter((w) => w.state === 'coming').length;
  const total = Object.values(stock).reduce((a, n) => a + n, 0) || 1;
  const pay = vanTotal(s.earned);

  const stats = (
    <dl className="dv-stats vr-stats">
      <div><dt>Time</dt><dd>{clockLabel(s.t)}</dd></div>
      <div><dt>Queue</dt><dd>{s.queue.length}{coming ? <small> +{coming}</small> : null}</dd></div>
      <div><dt>Served</dt><dd>{s.served}</dd></div>
      <div className="vr-sad"><dt>Sad</dt><dd>{s.sad}</dd></div>
      <div><dt>Earned</dt><dd>{fmt(s.earned)}</dd></div>
    </dl>
  );

  const hud = (
    <>
      <div className="vr-stock" aria-label="Ice cream left">
        <div className="vr-day" aria-hidden="true"><span style={{ width: `${(s.t / ROUND_S) * 100}%` }} /></div>
        {Object.keys(stock).map((id) => {
          const fl = flavour(id), n = Math.max(0, s.stock[id] ?? 0);
          return (
            <div key={id} className="vr-tub" title={`${fl.name}: ${n} left`}>
              <span className="vr-dot" style={{ background: fl.color, borderColor: fl.dark }} />
              <span className="vr-bar"><span style={{ width: `${(n / Math.max(1, stock[id])) * 100}%`, background: fl.dark }} /></span>
              <b>{n}</b>
            </div>
          );
        })}
        <p className="vr-left">{Object.values(s.stock).reduce((a, n) => a + Math.max(0, n), 0)}/{total} left</p>
        <p className={'vr-park' + (s.parked ? ' on' : '')}>{s.parked ? 'Parked' : 'Driving'}</p>
      </div>
      <div className="vr-toasts" aria-live="polite">
        {toasts.map((t) => <p key={t.id} className={'vr-toast ' + t.tone + (reducedMotion ? '' : ' anim')}>{t.text}</p>)}
      </div>
      {serving && !showServe && (
        <button type="button" className="vr-reopen btn btn-primary" onClick={() => setHidden(null)}>🍦 Serve ({s.queue.length} waiting)</button>
      )}
      {showServe && serving && (
        <section className={'vr-serve' + (reducedMotion ? '' : ' anim')} aria-label="Serving hatch" key={serving.id}>
          <button type="button" className="vr-tuck" onClick={() => setHidden(serving.id)} aria-label="Hide the serving panel (to drive off)">▾</button>
          {(renderServe ?? (defaultServe as unknown as NonNullable<VanRoundProps<O>['renderServe']>))(
            { walker: serving, order: orderRef.current(serving.orderSeed, s.stock), stock: s.stock, patience: serving.maxPatience ? serving.patience / serving.maxPatience : 1 },
            (res) => serveDone(serving.id, res),
          )}
        </section>
      )}
      {over && (
        <div className="dv-layer">
          <div className="dv-card dv-result vr-result" role="group" aria-labelledby="vr-res-h">
            <h3 id="vr-res-h">{roundOver(s) ? 'Closing time!' : soldOut(s) ? 'Sold out!' : 'Round over'}</h3>
            <p className="vr-cone" aria-hidden="true">🍦</p>
            <dl className="dv-res">
              <div><dt>Served</dt><dd>{s.served}</dd></div>
              <div><dt>Sad</dt><dd>{s.sad}</dd></div>
              <div><dt>Earned</dt><dd>{fmt(s.earned)}</dd></div>
            </dl>
            <p>{pay > 0 ? `${fmt(pay)} goes into your wallet${pay < s.earned ? ' (the most one round pays)' : ''}.` : 'No takings this time: beep near houses, and park at busy spots when they’re busy.'}</p>
            <button type="button" className="btn btn-primary btn-lg" autoFocus
              onClick={() => cb.current.onDone({ served: s.served, sad: s.sad, earned: s.earned, stockLeft: { ...s.stock } })}>Continue</button>
          </div>
        </div>
      )}
    </>
  );

  const mode: VanDriveMode = { tick, beep: doBeep, view, stats, hud, busy: showServe, quit };
  return (
    <DeliveryDrive purpose="van" van={mode} customerName="" houseId="" stop={PIZZERIA_STOP} from={start} car={NO_CAR}
      weather={weather} reducedMotion={reducedMotion} sfx={sfx} onDone={() => {}} />
  );
}

/** The built-in serve: the customer, their order, the cone so far, and a button per flavour. */
function defaultServe(ctx: ServeContext<ScoopOrder>, done: ServeDone) {
  return <ScoopServe ctx={ctx} done={done} />;
}

function ScoopServe({ ctx, done }: { ctx: ServeContext<ScoopOrder>; done: ServeDone }) {
  const { walker, order, stock, patience } = ctx;
  const [taps, setTaps] = useState<string[]>([]);
  const look = useMemo(() => randomLook(seeded(walker.orderSeed)), [walker.orderSeed]);
  const ids = Object.keys(stock);
  const left = (id: string) => (stock[id] ?? 0) - taps.filter((x) => x === id).length;
  const add = (id: string) => { if (left(id) > 0 && taps.length < 4) setTaps((t) => [...t, id]); };
  const hand = () => { if (taps.length) done(gradeScoops(order, taps, patience)); };
  const keys = useRef({ add, hand, undo: () => setTaps((t) => t.slice(0, -1)) });
  keys.current = { add, hand, undo: () => setTaps((t) => t.slice(0, -1)) };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= ids.length) { e.preventDefault(); keys.current.add(ids[n - 1]); }
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); keys.current.hand(); }
      else if (e.key === 'Backspace') { e.preventDefault(); keys.current.undo(); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [ids.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const mood = patience < 0.3 ? 'upset' : patience < 0.6 ? 'ok' : 'waiting';
  return (
    <div className="vr-scoop">
      <div className="vr-who">
        <Customer look={look} mood={mood} size={84} />
        <span className="vr-patience" aria-label="Patience"><span style={{ width: `${Math.max(0, patience) * 100}%` }} /></span>
        {walker.phone && <span className="vr-tag">☎ phone order</span>}
      </div>
      <div className="vr-order">
        <p className="vr-bubble">
          {order.scoops.length} scoop{order.scoops.length === 1 ? '' : 's'} please: {order.scoops.map((id, i) => (
            <span key={i} className="vr-chip" style={{ background: flavour(id).color, borderColor: flavour(id).dark }}>{flavour(id).name}</span>
          ))}
          {order.scoops.length > 1 && <small> (bottom first)</small>}
        </p>
        <div className="vr-make">
          <ConeStack scoops={taps} />
          <div className="vr-flavours">
            {ids.map((id, i) => {
              const fl = flavour(id), n = left(id);
              return (
                <button key={id} type="button" className="vr-flav" disabled={n <= 0} onClick={() => add(id)}
                  style={{ background: fl.color, borderColor: fl.dark }} aria-label={`${fl.name}, ${n} left`}>
                  <span>{fl.name}</span><small>{i + 1} · {n} left</small>
                </button>
              );
            })}
          </div>
        </div>
        <div className="vr-acts">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTaps((t) => t.slice(0, -1))} disabled={!taps.length}>Undo</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => done(null)}>Sorry, can’t</button>
          <button type="button" className="btn btn-primary" onClick={hand} disabled={!taps.length}>Hand it over</button>
        </div>
      </div>
    </div>
  );
}

/** The cone you're making: scoops stacked bottom first. */
function ConeStack({ scoops }: { scoops: string[] }) {
  return (
    <svg className="vr-cone-svg" width="76" height="120" viewBox="0 0 76 120" aria-label={scoops.length ? `Your cone: ${scoops.map((id) => flavour(id).name).join(', ')}` : 'An empty cone'} role="img">
      <path d="M18 64 38 116 58 64z" fill="#E8A45C" stroke="#B8752E" strokeWidth="2" strokeLinejoin="round" />
      <path d="M24 72l26 0M28 84l18 0M32 96l10 0" stroke="#C98A44" strokeWidth="2" />
      {scoops.slice(0, 4).map((id, i) => {
        const f = flavour(id);
        return <circle key={i} cx={38 + (i % 2 ? 2 : -2)} cy={58 - i * 17} r="17" fill={f.color} stroke={f.dark} strokeWidth="2" />;
      })}
    </svg>
  );
}

export default VanRound;
