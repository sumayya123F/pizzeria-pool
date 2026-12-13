// Gear Up Garage (a showroom of new cars, repairs and paint) and Pump Stop (fuel, and snacks from the kiosk).
import { useEffect, useRef, useState } from 'react';
import { fmt } from '../../lib/svg';
import {
  CARS, CAR_BY, PAINTS, PRICE_PER_LITRE, REPAINT_PRICE, bought, carPerformance, fillUp, paintOf, repainted, repairPrice, repaired, switched,
  updateGarage, useGarage, type CarId,
} from '../../state/garage';
import { useLife } from '../../state/townlife';
import type { PlaceApi } from './Civic';
import { Card, CarSide, L, Room, Says, Stage, StatBar } from './kit';

const MECHANIC = L('#C68B5E', '#2B2118', 2, '#F08A24');
const SELLER = L('#F5D0B0', '#B23A2A', 3, '#3B6FB6');
const TOP = Math.max(...CARS.map((c) => c.top));
const TANK = Math.max(...CARS.map((c) => c.tank));

export function Garage({ api }: { api: PlaceApi }) {
  const g = useGarage();
  const life = useLife();
  const perf = carPerformance(g);
  const [pick, setPick] = useState<Record<string, string>>({});
  const active = CAR_BY[g.active];
  const repair = () => {
    const cost = repairPrice(perf.damage);
    if (cost <= 0) return;
    if (!api.spend(cost, 'mending your car')) { api.say(`Mending the dents costs ${fmt(cost)}.`); return; }
    updateGarage(repaired);
    api.sfx('sizzle');
    api.say('Bang, bang, polish! Your car is as good as new.');
  };
  const repaint = (paint: string) => {
    if (paint === paintOf(g)) return;
    if (REPAINT_PRICE > 0 && !api.spend(REPAINT_PRICE, 'a new paint job')) { api.say(`A paint job costs ${fmt(REPAINT_PRICE)}.`); return; }
    updateGarage((x) => repainted(x, paint));
    api.sfx('pour');
  };
  const buy = (id: CarId) => {
    const car = CAR_BY[id];
    if (!life.licence) { api.say('You need a driving licence first. Take the driving test at the Town Hall.'); api.sfx('bump'); return; }
    if (!api.spend(car.price, `the ${car.name}`)) { api.say(`The ${car.name} costs ${fmt(car.price)}. Keep saving!`); return; }
    updateGarage((x) => bought(x, id, pick[id]));
    api.sfx('fanfare');
    api.say(`The ${car.name} is yours! It comes with a full tank.`);
  };
  return (
    <>
      <Stage label="Inside the garage: a car up on a lift, tools on the wall and a bright showroom with new cars" people={[{ look: MECHANIC, x: 10, size: 64, label: 'Mo the mechanic' }, { look: SELLER, x: 82, size: 62, label: 'Sal' }]}>
        <Room wall="#FFF1DC" floor="#9AA1AD" />
        <rect x="0" y="0" width="380" height="236" fill="#E9E1D2" />
        <g transform="translate(40 40)">{['🔧', '🪛', '🔨', '🪚'].map((t, i) => <text key={i} x={i * 50} y="30" fontSize="34">{t}</text>)}</g>
        <rect x="90" y="190" width="200" height="10" fill="#F2C230" /><rect x="100" y="200" width="12" height="36" fill="#7D838F" /><rect x="268" y="200" width="12" height="36" fill="#7D838F" />
        <g transform="translate(120 110) scale(0.7)"><path d="M18 72c0-10 6-16 16-18l22-4 18-20c4-4 8-6 14-6h40c6 0 10 2 14 6l18 22 16 4c8 2 12 8 12 16v14H18z" fill={paintOf(g)} /><circle cx="56" cy="92" r="15" fill="#2B2118" /><circle cx="154" cy="92" r="15" fill="#2B2118" /></g>
        <rect x="400" y="20" width="390" height="190" fill="#DFF3FF" stroke="#F08A24" strokeWidth="6" />
        <text x="595" y="60" textAnchor="middle" fontSize="26" fontWeight="800" fill="#F08A24" fontFamily="Fredoka, sans-serif">NEW CARS</text>
        {['#3B6FB6', '#2F8F46', '#1E1E24'].map((c, i) => <g key={c} transform={`translate(${420 + i * 122} 120) scale(0.5)`}><path d="M18 72c0-10 6-16 16-18l22-4 18-20c4-4 8-6 14-6h40c6 0 10 2 14 6l18 22 16 4c8 2 12 8 12 16v14H18z" fill={c} /><circle cx="56" cy="92" r="15" fill="#2B2118" /><circle cx="154" cy="92" r="15" fill="#2B2118" /></g>)}
      </Stage>

      <Card title={`Your car: the ${active.name}`}>
        <div className="pl-mycar">
          <CarSide model={g.active} paint={paintOf(g)} size={220} />
          <div className="pl-stats">
            <StatBar label="Speed" v={perf.top / TOP} />
            <StatBar label="Fuel" v={perf.fuel / perf.tank} tone={perf.low ? '#E2412F' : '#2F8F46'} />
            <StatBar label="Dents" v={perf.damage} tone="#9AA1AD" />
            <p className="pl-note">{Math.round(perf.fuel)} of {perf.tank} litres{perf.empty ? ' (empty! fill up at Pump Stop)' : ''}</p>
          </div>
        </div>
        <div className="pl-row">
          <button type="button" className="pl-btn go" disabled={perf.damage <= 0} onClick={repair}>🔧 {perf.damage > 0 ? `Mend the dents (${fmt(repairPrice(perf.damage))})` : 'No dents to mend'}</button>
        </div>
        {perf.damage > 0.2 && <Says who="Mo">All those bumps have slowed your car down. I can knock the dents out for you.</Says>}
        <h3>New paint {REPAINT_PRICE > 0 ? `(${fmt(REPAINT_PRICE)})` : '(free)'}</h3>
        <div className="pl-paints" role="radiogroup" aria-label="Paint colour">
          {PAINTS.map((p) => <button key={p} type="button" role="radio" aria-checked={paintOf(g) === p} aria-label={`Paint ${p}`} className={'pl-swatch' + (paintOf(g) === p ? ' on' : '')} style={{ background: p }} onClick={() => repaint(p)} />)}
        </div>
        {g.owned.length > 1 && (
          <>
            <h3>Your cars</h3>
            <div className="pl-row">{g.owned.map((id) => <button key={id} type="button" className={'pl-chip' + (g.active === id ? ' on' : '')} aria-pressed={g.active === id} onClick={() => { updateGarage((x) => switched(x, id)); api.sfx('start'); }}>{CAR_BY[id].name}</button>)}</div>
          </>
        )}
      </Card>

      <Card title="The showroom">
        {!life.licence && <Says who="Sal">Love a new car? You’ll need a driving licence from the Town Hall first.</Says>}
        <div className="pl-cars">
          {CARS.filter((c) => c.price > 0).map((c) => {
            const own = g.owned.includes(c.id);
            const paint = pick[c.id] ?? c.paint;
            return (
              <article key={c.id} className={'pl-carcard' + (own ? ' own' : '')}>
                <CarSide model={c.id} paint={own ? paintOf(g, c.id) : paint} size={190} />
                <h3>{c.name}</h3>
                <p className="pl-note">{c.blurb}</p>
                <StatBar label="Speed" v={c.top / TOP} />
                <StatBar label="Tank" v={c.tank / TANK} tone="#2F8F46" />
                <StatBar label="Thrifty" v={1 - c.use / 1.6} tone="#7FC4F5" />
                {!own && (
                  <div className="pl-paints small" role="radiogroup" aria-label={`Colour for the ${c.name}`}>
                    {PAINTS.slice(0, 6).concat(c.paint).filter((p, i, a) => a.indexOf(p) === i).map((p) => <button key={p} type="button" role="radio" aria-checked={paint === p} aria-label={`Paint ${p}`} className={'pl-swatch' + (paint === p ? ' on' : '')} style={{ background: p }} onClick={() => setPick({ ...pick, [c.id]: p })} />)}
                  </div>
                )}
                {own ? <button type="button" className="pl-btn" disabled={g.active === c.id} onClick={() => { updateGarage((x) => switched(x, c.id)); api.sfx('start'); }}>{g.active === c.id ? '✓ Driving this one' : 'Drive this one'}</button>
                  : <button type="button" className="pl-btn go" onClick={() => buy(c.id)}>Buy for {fmt(c.price)}</button>}
              </article>
            );
          })}
        </div>
      </Card>
    </>
  );
}

/* ===================== the gas station ===================== */

const ATTENDANT = L('#7A4B2C', '#2B2118', 0, '#2F8F46');
const FILL_RATE = 9; // litres a second
const SNACKS = [{ id: 'gummies', emoji: '🍬', name: 'Bag of sweets', price: 2, candies: 3 }, { id: 'lolly', emoji: '🍭', name: 'Giant lolly', price: 3, candies: 5 }];

export function GasStation({ api }: { api: PlaceApi }) {
  const g = useGarage();
  const perf = carPerformance(g);
  const [filling, setFilling] = useState(false);
  const [added, setAdded] = useState(0);
  const pending = useRef(0);
  const timer = useRef<number | undefined>(undefined);
  const wallet = useRef(api.wallet);
  wallet.current = api.wallet;
  const room = perf.tank - perf.fuel;
  const stop = () => {
    clearInterval(timer.current);
    timer.current = undefined;
    setFilling(false);
    const litres = pending.current;
    pending.current = 0;
    if (litres <= 0) return;
    const cost = Math.round(litres * PRICE_PER_LITRE * 100) / 100;
    if (!api.spend(cost, `${litres.toFixed(1)} litres of fuel`)) return;
    updateGarage((x) => fillUp(x, litres).g);
    api.sfx('chaching');
  };
  const start = () => {
    if (timer.current) return;
    if (room <= 0.05) { api.say('Your tank is already full!'); return; }
    if (api.wallet < PRICE_PER_LITRE) { api.say('You need some money in your wallet to buy fuel.'); return; }
    setFilling(true);
    setAdded(0);
    pending.current = 0;
    api.sfx('pour');
    timer.current = window.setInterval(() => {
      const most = Math.min(room, wallet.current / PRICE_PER_LITRE);
      pending.current = Math.min(most, pending.current + FILL_RATE / 10);
      setAdded(pending.current);
      if (pending.current >= most - 0.01) { stop(); api.say(pending.current >= room - 0.01 ? 'Click! The tank is full.' : 'That’s all your money can buy.'); }
    }, 100);
  };
  useEffect(() => () => clearInterval(timer.current), []);
  const shown = Math.min(perf.tank, perf.fuel + (filling ? added : 0));
  const snack = (x: typeof SNACKS[number]) => {
    if (!api.spend(x.price, x.name.toLowerCase())) { api.say(`That costs ${fmt(x.price)}.`); return; }
    api.gift({ kind: 'candies', n: x.candies });
    api.sfx('pop');
  };
  return (
    <>
      <Stage label="The gas station: a big canopy over the pumps, a price board and a little kiosk shop" people={[{ look: ATTENDANT, x: 74, size: 62, label: 'Gus' }]}>
        <rect width="800" height="320" fill="#BFE6FF" />
        <rect y="236" width="800" height="84" fill="#8C939E" />
        {[120, 300, 480].map((x) => <path key={x} d={`M${x} 280h60`} stroke="#fff" strokeWidth="6" />)}
        <rect x="40" y="40" width="480" height="40" rx="6" fill="#2F8F46" /><text x="280" y="68" textAnchor="middle" fontSize="24" fontWeight="800" fill="#fff" fontFamily="Fredoka, sans-serif">PUMP STOP</text>
        {[90, 450].map((x) => <rect key={x} x={x} y="80" width="18" height="156" fill="#D9DEE5" />)}
        {[180, 330].map((x, i) => <g key={x}><rect x={x} y="150" width="56" height="86" rx="8" fill={i ? '#2F8F46' : '#E2412F'} /><rect x={x + 8} y="160" width="40" height="22" rx="3" fill="#1E1E24" /><text x={x + 28} y="176" textAnchor="middle" fill="#7FD394" fontSize="12" fontWeight="700">{i ? fmt(PRICE_PER_LITRE) : 'L'}</text><path d={`M${x + 56} 190q24 0 24 30`} stroke="#1E1E24" strokeWidth="5" fill="none" /></g>)}
        <g transform="translate(600 100)"><rect width="180" height="136" rx="6" fill="#FFF1DC" stroke="#2F8F46" strokeWidth="4" /><rect x="14" y="20" width="70" height="50" fill="#CFE8F2" /><rect x="110" y="60" width="50" height="76" fill="#CFE8F2" /><text x="90" y="-8" textAnchor="middle" fontSize="18" fontWeight="800" fill="#2F8F46">KIOSK</text></g>
        <g transform="translate(560 30)"><rect width="200" height="56" rx="6" fill="#1E1E24" /><text x="100" y="24" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">FUEL PRICE</text><text x="100" y="48" textAnchor="middle" fill="#FFD36E" fontSize="20" fontWeight="800">{fmt(PRICE_PER_LITRE)} a litre</text></g>
      </Stage>

      <Card title="⛽ Fill up">
        <div className="pl-pump">
          <div className="pl-gauge" role="meter" aria-label="Fuel in your tank" aria-valuemin={0} aria-valuemax={perf.tank} aria-valuenow={Math.round(shown)}>
            <svg viewBox="0 0 200 110" aria-hidden="true">
              <path d="M20 100a80 80 0 0 1 160 0" stroke="#E5E7EB" strokeWidth="18" fill="none" />
              <path d="M20 100a80 80 0 0 1 160 0" stroke={shown / perf.tank < 0.2 ? '#E2412F' : '#2F8F46'} strokeWidth="18" fill="none" strokeDasharray={`${(shown / perf.tank) * 251} 251`} />
              <text x="20" y="106" fontSize="14" fontWeight="800" fill="currentColor">E</text><text x="172" y="106" fontSize="14" fontWeight="800" fill="currentColor">F</text>
              <line x1="100" y1="100" x2={100 - 66 * Math.cos((shown / perf.tank) * Math.PI)} y2={100 - 66 * Math.sin((shown / perf.tank) * Math.PI)} stroke="#1E1E24" strokeWidth="5" strokeLinecap="round" />
              <circle cx="100" cy="100" r="8" fill="#1E1E24" />
            </svg>
            <p><strong>{Math.round(shown)}</strong> / {perf.tank} litres</p>
          </div>
          <div className="pl-pump-side">
            <p className="pl-big" aria-live="polite">{filling ? `${added.toFixed(1)} L · ${fmt(Math.round(added * PRICE_PER_LITRE * 100) / 100)}` : room > 0.05 ? `A full tank: ${fmt(Math.round(room * PRICE_PER_LITRE * 100) / 100)}` : 'Your tank is full'}</p>
            <button type="button" className={'pl-btn go big pl-nozzle' + (filling ? ' on' : '')} disabled={room <= 0.05}
              onPointerDown={start} onPointerUp={stop} onPointerLeave={() => filling && stop()} onPointerCancel={stop}
              onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(); } }} onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') stop(); }}>
              ⛽ {filling ? 'Filling…' : 'Hold to fill up'}
            </button>
            <p className="pl-note">Your {CAR_BY[g.active].name} holds {perf.tank} litres. When the tank is empty the car can only crawl along.</p>
          </div>
        </div>
      </Card>
      <Card title="🏪 The kiosk">
        <Says who="Gus">Fancy a treat for your customers?</Says>
        <div className="pl-row">{SNACKS.map((x) => <button key={x.id} type="button" className="pl-btn" onClick={() => snack(x)}><span aria-hidden="true">{x.emoji}</span> {x.name} · {fmt(x.price)}</button>)}</div>
      </Card>
    </>
  );
}
