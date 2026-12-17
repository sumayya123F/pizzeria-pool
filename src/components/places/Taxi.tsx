// Seagull Cabs, the taxi office: take a cab anywhere in town (you watch it drive you there on the map, the meter
// ticking, and get out at the door; your own car is brought round for you), or work a shift as a cab driver:
// drive to each passenger's house, pick them up, and drive them where they want to go, for the fare and a tip.
import { useEffect, useMemo, useRef, useState } from 'react';
import { HOUSES, SHOP_NAMES, SHOP_STOPS, TOWN, leaveFrom, myHomeStop, stopById, type House, type Pt } from '../../game/drive';
import { routeBetween } from '../../game/directions';
import { driverPay, fareFor } from '../../game/taxi';
import { kindOfStop } from '../../game/town';
import { useMyHouse } from '../../state/house';
import { HOUSE_BY } from '../../game/drive';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { didDeed } from '../../state/today';
import { fmt } from '../../lib/svg';
import { DeliveryDrive, type DriveResult } from '../drive/DeliveryDrive';
import { PhoneMap, type PhoneMapHandle } from '../phone/PhoneMap';
import type { PlaceApi } from './Civic';
import { Card, L, Room, Says, Stage } from './kit';
import { Pic } from '../ui/Pic';
import { clearTaxiIntent, peekTaxiIntent } from '../../state/taxiIntent';
import '../phone/phone.css';

const DISPATCH = L('#C68B5E', '#2B2118', 3, '#FFC21A');
const DRIVER = L('#E8B48F', '#6B4226', 0, '#2B2118');
const ME = L('#F2CBA8', '#6B3A1E', 1, '#E0812B');
const CAB = { color: '#FFC21A', roofSign: false, fast: false, model: 'hatch', work: 'none' as const };

const PASSENGERS = [
  { name: 'Mrs Pebble', look: L('#F5D0B0', '#C9C9C9', 3, '#8E5BD0') },
  { name: 'Mr Okafor', look: L('#7A4B2C', '#2B2118', 0, '#2A8C88') },
  { name: 'Lily', look: L('#F2CBA8', '#D9A441', 2, '#FF8FB1') },
  { name: 'Grandpa Sal', look: L('#E8B48F', '#E8E4DA', 0, '#3C8CFF') },
  { name: 'Priya', look: L('#B5835A', '#2B2118', 3, '#F2C230') },
  { name: 'Coach Dan', look: L('#C98E62', '#5A3A22', 1, '#E2412F') },
  { name: 'Aunt Mei', look: L('#F0C8A0', '#2B2118', 1, '#3DBE6A') },
];
const CHAT = [
  'Lovely day for it, isn’t it?', 'Hold on tight, roundabout coming up.', 'Have you tried the pizza at Pizzeria Pool? Best in town.',
  'The traffic’s not bad today.', 'I drove the mayor yesterday, you know!', 'Nearly there now.', 'Did you see the boats out in the bay this morning?',
];

const stopName = (h: House) => (h.id.startsWith('shop:') ? SHOP_NAMES[kindOfStop(h.id)] ?? h.label : h.label);
const goalOf = (h: House) => ({ pt: h.curb, edge: h.edge });

type Mode = { m: 'choose' } | { m: 'pick' } | { m: 'ride'; to: House; fare: number; pts: Pt[]; secs: number } | { m: 'work' };

export function TaxiOffice({ api, onLeave, onFoot }: { api: PlaceApi; onLeave: () => void; onFoot?: boolean }) {
  // straight into a shift (the Taxi driver job), or a ride you paid for on your phone's map
  const [mode, setMode] = useState<Mode>(() => {
    const m = peekTaxiIntent();
    if (m?.m === 'work') return { m: 'work' };
    const to = m?.m === 'ride' ? stopById(m.to) : undefined;
    if (m?.m === 'ride' && to) {
      const r = routeBetween(m.from, goalOf(to));
      return { m: 'ride', to, fare: m.fare, pts: r?.pts ?? [m.from, to.curb], secs: r?.seconds ?? 30 };
    }
    return { m: 'choose' };
  });
  useEffect(() => { clearTaxiIntent(); }, []);
  const office = stopById('shop:Taxi');
  if (mode.m === 'ride') return <Ride to={mode.to} fare={mode.fare} pts={mode.pts} secs={mode.secs} onFoot={onFoot} />;
  if (mode.m === 'work' && office) return <Shift api={api} office={office} done={() => setMode({ m: 'choose' })} />;
  return (
    <>
      <Stage label="Inside Seagull Cabs: the booking desk, and yellow cabs waiting outside the window" people={[{ look: DISPATCH, x: 18, size: 64, label: 'Dispatcher Rosie' }, { look: ME, x: 62, size: 52, label: 'You' }]}>
        <Room wall="#FFF4D6" floor="#C9B48A" />
        <rect x="20" y="36" width="260" height="46" rx="8" fill="#2B2118" />
        <text x="150" y="68" textAnchor="middle" fontSize="26" fontWeight="800" fill="#FFC21A" fontFamily="Fredoka, sans-serif">SEAGULL CABS</text>
        <rect x="40" y="176" width="200" height="60" rx="8" fill="#FFC21A" stroke="#C99A10" strokeWidth="4" />
        <rect x="330" y="40" width="440" height="150" rx="10" fill="#BFE3F2" stroke="#FFFFFF" strokeWidth="8" />
        <rect x="330" y="160" width="440" height="30" fill="#8C8A86" />
        <g transform="translate(350 88) scale(0.85)"><CabArt /></g>
        <g transform="translate(560 88) scale(0.85)"><CabArt /></g>
        <rect x="610" y="200" width="150" height="34" rx="6" fill="#2B2118" />
        <text x="685" y="223" textAnchor="middle" fontSize="15" fontWeight="800" fill="#7FD394">CABS FREE: 2</text>
      </Stage>
      {mode.m === 'pick' ? <Pick api={api} back={() => setMode({ m: 'choose' })} go={(to, fare, pts, secs) => setMode({ m: 'ride', to, fare, pts, secs })} />
        : (
          <Card title="Seagull Cabs" className="ow-choose">
            <Says who="Dispatcher Rosie">Hello love! Need a cab, or are you here to drive one today?</Says>
            <div className="ow-opts">
              <button type="button" className="ow-opt" onClick={() => { setMode({ m: 'pick' }); api.sfx('tap'); }}>
                <Pic className="ow-opt-e" id="taxi" />
                <strong>Take a taxi</strong>
                <span>Sit back and ride anywhere in town. Pay the fare and get out at the door.{onFoot ? '' : ' Your car is brought round for you.'}</span>
              </button>
              <button type="button" className="ow-opt" onClick={() => { setMode({ m: 'work' }); api.sfx('bell'); }}>
                <Pic className="ow-opt-e" id="apron" />
                <strong>Drive a taxi</strong>
                <span>Work a shift in a yellow cab: drive to each passenger, pick them up and take them where they’re going. Keep the fare and the tips.</span>
              </button>
            </div>
            <div className="pl-row"><button type="button" className="pl-btn" onClick={onLeave}>{onFoot ? 'Back outside' : 'Back to the car'}</button></div>
          </Card>
        )}
    </>
  );
}

/** A yellow cab, side on, with its roof sign (for drawing inside the stage's <svg>). */
function CabArt() {
  return (
    <g>
      <path d="M18 72c0-10 6-16 16-18l22-4 18-20c4-4 8-6 14-6h40c6 0 10 2 14 6l18 22 16 4c8 2 12 8 12 16v14H18z" fill="#FFC21A" />
      <path d="M80 32h28v20H64zM114 32h22c3 0 5 1 7 3l14 17h-43z" fill="#BFE3F2" />
      <rect x="86" y="10" width="44" height="14" rx="4" fill="#fff" stroke="#2B2118" strokeWidth="2" />
      <text x="108" y="21" textAnchor="middle" fontSize="10" fontWeight="800" fill="#2B2118">TAXI</text>
      <path d="M22 66h176" stroke="#2B2118" strokeWidth="5" strokeDasharray="8 8" />
      {[56, 154].map((x) => <g key={x}><circle cx={x} cy="88" r="15" fill="#2B2118" /><circle cx={x} cy="88" r="6" fill="#C9CED3" /></g>)}
    </g>
  );
}

/** Where to? Every place in town, and your house, with its fare. */
function Pick({ api, back, go }: { api: PlaceApi; back: () => void; go: (to: House, fare: number, pts: Pt[], secs: number) => void }) {
  const hid = useMyHouse();
  const office = stopById('shop:Taxi');
  const from = office ? office.curb : TOWN.start;
  const places = useMemo(() => {
    const list: House[] = [...(HOUSE_BY[hid] ? [myHomeStop(HOUSE_BY[hid])] : []), ...SHOP_STOPS.filter((s) => s.id !== 'shop:Taxi')];
    return list.map((to) => {
      const r = routeBetween(from, goalOf(to));
      const len = r?.length ?? Math.hypot(to.curb.x - from.x, to.curb.y - from.y);
      return { to, fare: fareFor(len), pts: r?.pts ?? [from, to.curb], secs: r?.seconds ?? 30, mins: Math.max(1, Math.round((r?.seconds ?? 30) / 60)) };
    }).sort((a, b) => a.fare - b.fare);
  }, [hid, from]);
  return (
    <Card title="Where to?" className="tx-pick">
      <Says who="Dispatcher Rosie">Pick where you’re going and I’ll call your cab. You pay when you get in.</Says>
      <ul className="tx-list">
        {places.map((p) => {
          const name = stopName(p.to);
          return (
            <li key={p.to.id}>
              <button type="button" className="tx-dest" disabled={api.wallet < p.fare}
                onClick={() => { if (api.spend(p.fare, `Taxi to ${name}`)) { api.sfx('ding'); go(p.to, p.fare, p.pts, p.secs); } }}>
                <Pic name={p.to.id === 'myhome' ? 'Homes' : name} size="1.6em" />
                <span className="tx-dest-n">{name}<small>about {p.mins} min</small></span>
                <strong>{fmt(p.fare)}</strong>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="pl-row"><button type="button" className="pl-btn" onClick={back}>Back</button></div>
    </Card>
  );
}

/** Along a polyline: the point and heading a fraction k of the way. */
function along(pts: Pt[], k: number): { x: number; y: number; a: number } {
  const seg: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); seg.push(d); total += d; }
  let want = Math.max(0, Math.min(1, k)) * total;
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const t = seg[i] ? Math.min(1, want / seg[i]) : 0, a = pts[i], b = pts[i + 1];
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    want -= seg[i];
  }
  return { x: pts[0].x, y: pts[0].y, a: 0 };
}

/** In the back of the cab: the map with your cab moving along the way, the meter, and the driver chatting. */
function Ride({ to, fare, pts, secs, onFoot }: { to: House; fare: number; pts: Pt[]; secs: number; onFoot?: boolean }) {
  const { store } = usePizzaBuilder();
  const reduced = store.reduced();
  const dur = reduced ? 3 : Math.max(9, Math.min(22, secs * 0.35));
  const [k, setK] = useState(0);
  const map = useRef<PhoneMapHandle>(null);
  const name = stopName(to);
  useEffect(() => {
    requestAnimationFrame(() => map.current?.fit(pts, { pad: 40 }));
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const v = Math.min(1, (now - t0) / 1000 / dur);
      setK(v);
      if (v < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [dur, pts]);
  const car = along(pts, k);
  const line = CHAT[Math.min(CHAT.length - 1, Math.floor(k * 4) + (to.id.length % 3))];
  const there = k >= 1;
  return (
    <div className="tx-ride">
      <div className="tx-map">
        <PhoneMap ref={map} car={car} route={pts.slice(Math.max(0, Math.floor(k * (pts.length - 1))))} destination={{ name, at: to.curb }} reducedMotion={reduced} label={`Your taxi driving to ${name}`} />
      </div>
      <div className="tx-panel">
        <div className="tx-meter" aria-label={`Meter ${fmt(fare * k)}`}><small>Meter</small><strong>{fmt(Math.round(fare * k * 10) / 10)}</strong></div>
        <Stage label="In the back of the cab" people={[{ look: DRIVER, x: 20, size: 54, label: 'Your driver, Gus' }, { look: ME, x: 64, size: 50, label: 'You' }]} className="tx-inside">
          <rect width="800" height="320" fill="#3A3330" />
          <rect x="40" y="30" width="720" height="140" rx="30" fill="#BFE3F2" />
          <rect x="60" y={150 - (k * 60) % 40} width="120" height="40" fill="#8FD86B" opacity=".7" />
          <rect x="0" y="236" width="800" height="84" fill="#2B2420" />
        </Stage>
        <Says who="Gus">{there ? `Here we are: ${name}! That’s ${fmt(fare)}, paid.${onFoot ? '' : ' Your car will be waiting outside.'}` : line}</Says>
        <div className="pl-row">
          {there
            ? <button type="button" className="pl-btn go" onClick={() => { store.sfx('bell'); store.taxiTo(to.id); }}>Get out at {name}</button>
            : <p className="pl-note" role="status"><Pic name={name} /> Taking you to {name}…</p>}
        </div>
      </div>
    </div>
  );
}

interface Fare { who: (typeof PASSENGERS)[number]; at: House; to: House }

/** A fare: someone waiting at a house, going to a place in town. */
function newFare(seed: number, from: Pt): Fare {
  const rnd = (n: number) => Math.floor(Math.abs(Math.sin(seed * 9301 + n * 49297)) * 1e6);
  const near = HOUSES.filter((h) => { const d = Math.hypot(h.curb.x - from.x, h.curb.y - from.y); return d > 300 && d < 1500; });
  const at = (near.length ? near : HOUSES)[rnd(1) % (near.length || HOUSES.length)];
  const places = SHOP_STOPS.filter((s) => s.id !== 'shop:Taxi' && Math.hypot(s.curb.x - at.curb.x, s.curb.y - at.curb.y) > 300);
  return { who: PASSENGERS[rnd(2) % PASSENGERS.length], at, to: places[rnd(3) % places.length] };
}

/** Working a shift: fare after fare, until you clock off. */
function Shift({ api, office, done }: { api: PlaceApi; office: House; done: () => void }) {
  const { store } = usePizzaBuilder();
  const [seed] = useState(() => Math.floor(Math.random() * 1e5));
  const [n, setN] = useState(0);
  const [fare, setFare] = useState<Fare>(() => newFare(seed, office.curb));
  const [leg, setLeg] = useState<'brief' | 'pickup' | 'fare' | 'paid'>('brief');
  const [from, setFrom] = useState(() => leaveFrom(office));
  const [earned, setEarned] = useState({ total: 0, last: 0, stars: 0 });
  const toLen = useMemo(() => routeBetween(fare.at.curb, goalOf(fare.to))?.length ?? 1500, [fare]);
  const price = fareFor(toLen);

  if (leg === 'pickup') return (
    <DeliveryDrive key={`p${n}`} purpose="pickup" customerName={fare.who.name} houseId="" stop={fare.at} from={from} car={CAB} reducedMotion={store.reduced()} sfx={store.sfx.bind(store)}
      onDone={() => { setFrom(leaveFrom(fare.at)); setLeg('fare'); }} />
  );
  if (leg === 'fare') return (
    <DeliveryDrive key={`f${n}`} purpose="fare" customerName={fare.who.name} houseId="" stop={fare.to} from={from} car={CAB} reducedMotion={store.reduced()} sfx={store.sfx.bind(store)}
      onDone={(r: DriveResult) => {
        const pay = driverPay(price, r.skipped ? 0 : r.stars);
        api.earn(pay);
        didDeed({ kind: 'taxi' });
        setEarned((e) => ({ total: e.total + pay, last: pay, stars: r.skipped ? 0 : r.stars }));
        setFrom(leaveFrom(fare.to));
        setLeg('paid');
      }} />
  );
  const toName = stopName(fare.to);
  return (
    <>
      <Stage label="Your cab at the rank" people={[{ look: fare.who.look, x: 66, size: 58, label: fare.who.name, mood: leg === 'paid' ? 'happy' : 'waiting' }]}>
        <Room wall="#CFEAF6" floor="#8C8A86" />
        <rect y="200" width="800" height="36" fill="#BDB7A8" />
        <g transform="translate(140 120)"><CabArt /></g>
      </Stage>
      {leg === 'brief' ? (
        <Card title={n ? `Fare ${n + 1}` : 'Your first fare'}>
          <Says who="Radio">Calling cab 7! {fare.who.name} is waiting at {fare.at.label}, going to {toName}. The fare is {fmt(price)}.</Says>
          <p className="pl-note"><Pic id="taxi" /> Drive to {fare.at.label} to pick them up, then take them to {toName}. A quick, smooth drive earns a bigger tip.</p>
          <div className="pl-row">
            <button type="button" className="pl-btn go" onClick={() => { api.sfx('tap'); setLeg('pickup'); }}>Start the meter</button>
            <button type="button" className="pl-btn" onClick={done}>{n ? 'Clock off' : 'Not today'}</button>
          </div>
        </Card>
      ) : (
        <Card title={`${fare.who.name} paid!`}>
          <Says who={fare.who.name}>{earned.stars >= 3 ? 'What a smooth ride! Keep the change.' : earned.stars >= 2 ? 'Thanks, that was quick!' : earned.stars >= 1 ? 'We got there in the end. Thank you!' : 'Phew, a bumpy one! Thanks anyway.'}</Says>
          <p className="pl-note"><Pic id="coin" /> You earned {fmt(earned.last)} (the fare and a tip). This shift: {fmt(earned.total)}.</p>
          <div className="pl-row">
            <button type="button" className="pl-btn go" onClick={() => { const nx = n + 1; setN(nx); setFare(newFare(seed + nx, fare.to.curb)); setLeg('brief'); api.sfx('bell'); }}>Next fare</button>
            <button type="button" className="pl-btn" onClick={() => { api.say(`Shift over: you earned ${fmt(earned.total)} driving a cab.`); done(); }}>Clock off</button>
          </div>
        </Card>
      )}
    </>
  );
}

