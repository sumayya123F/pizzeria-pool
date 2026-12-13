// Snug Harbour Homes on Cliff Road: buy beds, sofas, reading chairs, rugs, TVs, plants, lights, wallpaper and floors
// for your house (they're in it the next time you go home), work a shift helping customers find what they want, and
// look at houses for sale on the Homes app. The catalogue and the job are game/furniture.ts.

import { useEffect, useRef, useState } from 'react';
import { CATS, FURNITURE, FURN_BY, SHIFT_CUSTOMERS, decorOf, makeAsk, owns, payFor, type Ask, type FurnCat, type FurnItem } from '../../game/furniture';
import { fmt } from '../../lib/svg';
import { buyFurniture, getHome, putInHouse, useHome } from '../../state/myHome';
import { useMyHouse } from '../../state/house';
import { PhoneButton } from '../phone/PhoneButton';
import type { PlaceApi } from './Civic';
import { Card, L, Room, Says, Stage, type Person } from './kit';

const ROSA = L('#C68A5E', '#3A2418', 2, '#C2577A');
const SHOPPERS = [L('#F2CBA8', '#B5652E', 1, '#3B6FB6'), L('#8D5A3B', '#1E1E24', 3, '#F2C230'), L('#FFE0C4', '#F2C230', 0, '#2F8F46'), L('#5C3A24', '#1E1E24', 2, '#E0508A'), L('#E8B48C', '#6B3A1E', 0, '#7D3F98'), L('#F2CBA8', '#9AA0A6', 1, '#1F8A8A')];
const YOU = L('#F2CBA8', '#6B3A1E', 1, '#C2577A');

type Shift = { n: number; ask: Ask; tries: number; t0: number; earned: number; wrong: string[]; said: string; done: boolean };

export function HomeStore({ api }: { api: PlaceApi }) {
  const home = useHome();
  const hasHouse = !!useMyHouse();
  const [mode, setMode] = useState<'shop' | 'work'>('shop');
  const [cat, setCat] = useState<FurnCat>('bed');
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>({ text: '' });
  const [shift, setShift] = useState<Shift | null>(null);
  const seen = useRef<string[]>([]);
  const dec = decorOf(home);
  const tell = (text: string, bad = false) => { setMsg({ text, bad }); api.say(text); };

  const buy = (f: FurnItem) => {
    if (owns(getHome(), f.id)) { putInHouse(f.id); api.sfx('pop'); tell(`${f.emoji} ${f.name}: it’s in your house now.`); return; }
    if (api.wallet < f.price) { api.sfx('aww'); tell(`${f.name} costs ${fmt(f.price)}. You need ${fmt(f.price - api.wallet)} more. Why not work a shift?`, true); return; }
    if (!api.spend(f.price, f.name)) { api.sfx('aww'); return; }
    buyFurniture(f.id);
    api.sfx('chaching');
    tell(`🎉 ${f.name}: it’s yours! We’ve delivered it, so it’s in your house already.`);
  };

  /* the job */
  const next = (n: number, earned: number): Shift => {
    const ask = makeAsk(Math.random, seen.current.slice(-4));
    seen.current.push(ask.answer);
    return { n, ask, tries: 0, t0: Date.now(), earned, wrong: [], said: '', done: false };
  };
  const startShift = () => { setMode('work'); setShift(next(0, 0)); setMsg({ text: '' }); };
  const pick = (id: string) => {
    if (!shift || shift.done) return;
    const tries = shift.tries + 1;
    if (id !== shift.ask.answer) {
      api.sfx('aww');
      setShift({ ...shift, tries, wrong: [...shift.wrong, id], said: `Hmm, not that one (${FURN_BY[id].name}). ${tries >= 2 ? 'Read what I said again?' : 'Something else?'}` });
      return;
    }
    const pay = payFor(tries, (Date.now() - shift.t0) / 1000);
    api.sfx('chaching');
    setShift({ ...shift, tries, done: true, earned: shift.earned + pay, said: `Yes! ${FURN_BY[id].name}, perfect. Thank you! (${fmt(pay)}${tries === 1 ? '' : ', it took a couple of tries'})` });
  };
  const after = () => {
    if (!shift) return;
    if (shift.n + 1 < SHIFT_CUSTOMERS) { setShift(next(shift.n + 1, shift.earned)); return; }
    api.earn(shift.earned);
    tell(`Shift done! You earned ${fmt(shift.earned)}. It’s in your wallet.`);
    setShift(null);
  };
  // the next customer after a moment
  useEffect(() => {
    if (!shift?.done) return;
    const t = window.setTimeout(after, 1600);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shift?.done, shift?.n]);

  const working = mode === 'work' && shift;
  const people: Person[] = working
    ? [{ look: YOU, x: 30, size: 60, label: 'You' }, { look: SHOPPERS[shift.n % SHOPPERS.length], x: 62, size: 62, mood: shift.done ? 'happy' : shift.tries ? 'ok' : 'waiting' }]
    : [{ look: ROSA, x: 18, size: 64, label: 'Rosa' }, { look: SHOPPERS[0], x: 70, size: 54, mood: 'happy' }];

  const items = FURNITURE.filter((f) => f.cat === cat);
  return (
    <>
      <Stage label="Inside Snug Harbour Homes: a showroom with a bed, a sofa, lamps, rugs and plants, and Rosa at the till" people={people}>
        <Showroom />
      </Stage>

      {working ? (
        <Card title={`Customer ${shift.n + 1} of ${SHIFT_CUSTOMERS}`} className="hs-work">
          <Says who="Customer">{shift.ask.text}</Says>
          <p className="hs-earned">Earned this shift: <strong>{fmt(shift.earned)}</strong></p>
          <ul className="hs-choices">
            {shift.ask.choices.map((id) => {
              const f = FURN_BY[id], wrong = shift.wrong.includes(id), right = shift.done && id === shift.ask.answer;
              return (
                <li key={id}>
                  <button type="button" className={'hs-choice' + (wrong ? ' wrong' : '') + (right ? ' right' : '')} disabled={wrong || shift.done} onClick={() => pick(id)}>
                    <Swatch f={f} />
                    <strong>{f.name}</strong>
                    <small>{f.desc}</small>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className={'hs-said' + (shift.done ? ' good' : shift.tries ? ' bad' : '')} role="status">{shift.said || 'Pick the one they want.'}</p>
          <div className="pl-row">
            {shift.done && <button type="button" className="pl-btn go" onClick={after}>{shift.n + 1 < SHIFT_CUSTOMERS ? 'Next customer ▶' : 'Finish the shift'}</button>}
            <button type="button" className="pl-btn" onClick={() => { if (shift.earned > 0) { api.earn(shift.earned); tell(`You stopped early and earned ${fmt(shift.earned)}.`); } setShift(null); setMode('shop'); }}>Stop working</button>
          </div>
        </Card>
      ) : (
        <Card>
          <Says who="Rosa">Welcome to Snug Harbour Homes! Everything here is delivered straight to your house, so it’s there the next time you go home. Need some coins? I could do with a hand on the shop floor.</Says>
          {!hasHouse && <p className="pl-note">Choose a house first, and what you buy goes in it.</p>}
          <div className="pl-row">
            <button type="button" className={'pl-btn' + (mode === 'shop' ? ' go' : '')} aria-pressed={mode === 'shop'} onClick={() => setMode('shop')}>🛒 Shop</button>
            <button type="button" className="pl-btn" onClick={startShift}>🧑‍💼 Work a shift (6 customers)</button>
          </div>
          <p className={'hs-msg' + (msg.bad ? ' bad' : '')} role="status">{msg.text}</p>
        </Card>
      )}

      {!working && (
        <Card title="For your house">
          <div className="hs-cats" role="tablist" aria-label="Kinds of things">
            {CATS.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={cat === c.id} className={'hs-cat' + (cat === c.id ? ' on' : '')} onClick={() => setCat(c.id)}>
                <span aria-hidden="true">{c.emoji}</span> {c.name}
              </button>
            ))}
          </div>
          <ul className="hs-items" role="tabpanel" aria-label={CATS.find((c) => c.id === cat)?.name}>
            {items.map((f) => {
              const have = owns(home, f.id), inUse = dec[f.cat] === f.id;
              return (
                <li key={f.id} className={'hs-item' + (inUse ? ' using' : '')}>
                  <Swatch f={f} />
                  <div>
                    <h3>{f.name}</h3>
                    <p>{f.desc}</p>
                    <div className="hs-buy">
                      {inUse ? <span className="hs-in">✓ In your house</span> : have ? (
                        <button type="button" className="pl-btn sm" onClick={() => buy(f)}>Use this one</button>
                      ) : (
                        <>
                          <span className="hs-price">{fmt(f.price)}</span>
                          <button type="button" className="pl-btn go sm" onClick={() => buy(f)} aria-label={`Buy the ${f.name} for ${fmt(f.price)}`}>🛒 Buy</button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {!working && (
        <Card title="Houses for sale" className="hs-houses">
          <Says who="Rosa">Fancy a bigger place, or one by the sea? Every house in Slice Street is on the Homes app on your phone. Look round in 3D before you buy, and we’ll sell your old house for you.</Says>
          <div className="pl-row"><PhoneButton app="homes" label="Open the Homes app" className="pl-btn go" /></div>
        </Card>
      )}
    </>
  );
}

function Swatch({ f }: { f: FurnItem }) {
  const flat = f.cat === 'wallpaper' || f.cat === 'floor';
  return (
    <span className={'hs-sw' + (flat ? ' flat' : '')} style={{ ['--sw' as string]: f.color }} aria-hidden="true">
      {flat ? (f.cat === 'floor' ? <i className="hs-boards" /> : <i className="hs-paper" />) : f.emoji}
    </span>
  );
}

/** The showroom: a bed, a sofa, lamps, rugs on the wall and plants. */
function Showroom() {
  return (
    <>
      <Room wall="#FCEFF3" floor="#C9A27A" />
      {/* the sign */}
      <g transform="translate(400 30)">
        <rect x="-150" y="-18" width="300" height="40" rx="20" fill="#C2577A" />
        <text y="9" textAnchor="middle" fontSize="20" fontWeight="800" fill="#FFF6F9" fontFamily="Fredoka, sans-serif">Snug Harbour Homes</text>
      </g>
      {/* rugs hanging on the wall */}
      {[['#E8304A', 90], ['#3B6FB6', 150], ['#F2C230', 210]].map(([c, x]) => (
        <g key={x as number}><rect x={x as number} y="70" width="48" height="110" rx="4" fill={c as string} /><rect x={(x as number) + 6} y="78" width="36" height="94" rx="3" fill="none" stroke="#FFFFFF" strokeWidth="3" strokeDasharray="6 5" /></g>
      ))}
      {/* a big window */}
      <rect x="300" y="70" width="200" height="120" rx="8" fill="#BFE3F2" stroke="#FFFFFF" strokeWidth="8" />
      <path d="M400 70v120M300 130h200" stroke="#FFFFFF" strokeWidth="6" />
      {/* the canopy bed */}
      <g transform="translate(540 150)">
        <rect x="0" y="40" width="200" height="46" rx="8" fill="#FFFFFF" />
        <rect x="0" y="50" width="200" height="30" fill="#F7A6C8" />
        <rect x="10" y="30" width="50" height="20" rx="8" fill="#FFF0F6" />
        {[0, 194].map((x) => <rect key={x} x={x} y="-40" width="6" height="126" fill="#FFFFFF" />)}
        <rect x="0" y="-44" width="200" height="8" fill="#FFFFFF" />
        <path d="M6 -36q30 40 0 80M194 -36q-30 40 0 80" fill="#F7C8DC" opacity=".8" />
      </g>
      {/* a sofa */}
      <g transform="translate(250 190)">
        <rect x="0" y="0" width="180" height="40" rx="12" fill="#7D3F98" />
        <rect x="-10" y="18" width="200" height="34" rx="10" fill="#8E4FAA" />
        {[20, 160].map((x) => <rect key={x} x={x} y="52" width="8" height="10" fill="#2B2118" />)}
        <rect x="30" y="8" width="40" height="26" rx="6" fill="#FFE29A" transform="rotate(-8 50 20)" />
      </g>
      {/* lamps and a plant */}
      <g transform="translate(470 120)"><rect x="-3" y="0" width="6" height="120" fill="#2B2E33" /><path d="M-24 0h48l-12 -30h-24z" fill="#FFE29A" /><rect x="-18" y="118" width="36" height="6" rx="3" fill="#2B2E33" /></g>
      <g transform="translate(60 190)"><path d="M-22 0h44l-6 46h-32z" fill="#E8B45A" />{[-30, -10, 10, 30].map((a) => <path key={a} d={`M0 0q${a} -40 ${a * 1.4} -60`} stroke="#2F8F46" strokeWidth="9" fill="none" strokeLinecap="round" />)}</g>
      {/* price tags */}
      <g transform="translate(700 210)"><rect width="56" height="26" rx="6" fill="#FFFFFF" stroke="#C2577A" strokeWidth="2" /><text x="28" y="18" textAnchor="middle" fontSize="14" fontWeight="800" fill="#C2577A">🪙 60</text></g>
    </>
  );
}
