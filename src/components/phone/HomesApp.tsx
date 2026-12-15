// Homes: the house-buying app on your phone. Every house in Slice Street is for sale (all but yours): see what it
// looks like from the front, its floor plan, what's in it and what it costs, take a look round it in 3D, then buy
// it and move in. You sell your old house as you go (for most of what you paid), so moving costs the difference.
// The prices are game/realestate.ts.

import { useMemo, useState } from 'react';
import { HOUSE_BY } from '../../game/drive';
import type { PlanId } from '../../game/home';
import { SELL_BACK, forSale, listing, moveCost, type Listing } from '../../game/realestate';
import { fmt } from '../../lib/svg';
import { setMyHouse, useMyHouse } from '../../state/house';
import { paidForHouse, useHome } from '../../state/myHome';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { leftHouse } from '../house/HouseWalk';
import { FloorPlan, HouseFront } from './houseArt';
import { Pic } from '../ui/Pic';

type Filter = 'all' | PlanId | 'sea';
const FILTERS: [Filter, string][] = [
  ['all', 'All'], ['flat', 'Flats'], ['cottage', 'Cottages'], ['bungalow', 'Bungalows'], ['townhouse', 'Townhouses'], ['family', 'Family houses'],
  ['loft', 'Lofts'], ['villa', 'Big houses'], ['manor', 'Villas'], ['sea', 'Near the sea'],
];

export interface HomesAppProps {
  onClose(): void;
  /** the house you're looking at (kept by the phone, so it's still open after a 3D look round) */
  sel: string | null;
  setSel(id: string | null): void;
  /** look round a house in 3D */
  onTour(id: string): void;
  /** you're driving: you can look, but stop first to look round or move */
  driving?: boolean;
  /** back from a look round with "Buy this house": ask straight away */
  askBuy?: boolean;
}

export function HomesApp({ onClose, sel, setSel, onTour, driving, askBuy = false }: HomesAppProps) {
  const { s, store } = usePizzaBuilder();
  const mine = useMyHouse();
  const home = useHome();
  const [filter, setFilter] = useState<Filter>('all');
  const [sure, setSure] = useState(askBuy);
  const [moved, setMoved] = useState('');
  const [msg, setMsg] = useState('');
  const all = useMemo(() => forSale(mine), [mine]);
  const shown = all.filter((l) => filter === 'all' || (filter === 'sea' ? l.seaView : l.plan.id === filter));
  const myAddress = HOUSE_BY[mine]?.label;
  const l = sel ? listing(sel) : null;

  const open = (id: string) => { setSel(id); setSure(false); setMsg(''); };
  const buy = (x: Listing) => {
    const { price, pay } = moveCost(x.id, home.paid);
    if (pay > 0 && !store.spendWallet(pay, `your new house at ${x.address}`)) {
      setMsg(`You need ${fmt(pay)} and you have ${fmt(s.wallet)}. Work a few shifts and come back!`);
      setSure(false);
      return;
    }
    if (pay < 0) store.earnWallet(-pay);
    setMyHouse(x.id);
    paidForHouse(price);
    leftHouse();
    setMoved(x.id);
    setSel(null);
    setSure(false);
  };

  if (moved) {
    const x = listing(moved);
    return (
      <div className="hm-app">
        <Head title="Homes" onClose={onClose} />
        <div className="hm-moved" role="status">
          <span className="hm-moved-i" aria-hidden="true">✓</span>
          <h3>Welcome home!</h3>
          <p>You live at <strong>{x?.address}</strong> now. Your things have moved with you.</p>
          {x && <HouseFront id={x.id} plan={x.plan} style={x.style} className="hm-front hm-front-big" />}
          <button type="button" className="sm-btn sm-btn-go" onClick={() => setMoved('')}>Back to Homes</button>
        </div>
      </div>
    );
  }

  if (l) {
    const { price, back, pay } = moveCost(l.id, home.paid);
    const floors = Array.from({ length: l.plan.floors }, (_, i) => i);
    return (
      <div className="hm-app">
        <Head title={l.address.split(',')[0]} onBack={() => { setSel(null); setSure(false); setMsg(''); }} onClose={onClose} />
        <div className="hm-scroll">
          <HouseFront id={l.id} plan={l.plan} style={l.style} className="hm-front hm-front-big" />
          <div className="hm-detail-h">
            <div>
              <h3>{l.plan.name}</h3>
              <p>{l.address}</p>
            </div>
            <span className="hm-price">{fmt(price)}</span>
          </div>
          <p className="hm-blurb">{l.plan.blurb}</p>
          <h4 className="hm-sub">Floor plan</h4>
          <div className={'hm-plans' + (floors.length > 1 ? ' two' : '')}>
            {floors.map((f) => (
              <figure key={f}>
                <FloorPlan plan={l.plan} floor={f} className="hm-plan" />
                {floors.length > 1 && <figcaption>{f ? 'Upstairs' : 'Downstairs'}</figcaption>}
              </figure>
            ))}
          </div>
          <h4 className="hm-sub">What’s here</h4>
          <ul className="hm-features">{l.features.map((f) => <li key={f}>{f}</li>)}</ul>
          <h4 className="hm-sub">Moving</h4>
          <dl className="hm-sums">
            <div><dt>This house</dt><dd>{fmt(price)}</dd></div>
            {mine && <div><dt>You sell {myAddress?.split(',')[0] ?? 'yours'} for</dt><dd>− {fmt(back)}</dd></div>}
            <div className="hm-total"><dt>{pay >= 0 ? 'You pay' : 'You get back'}</dt><dd>{fmt(Math.abs(pay))}</dd></div>
          </dl>
          {mine && <p className="hm-small">You get {Math.round(SELL_BACK * 100)}% of what you paid for your house back when you sell it{home.paid ? '' : ' (your first house was free, so it sells for nothing)'}.</p>}
          {msg && <p className="hm-msg" role="alert">{msg}</p>}
        </div>
        <div className="hm-acts">
          {driving ? <p className="hm-small">Stop driving to look round or move.</p> : sure ? (
            <>
              <button type="button" className="sm-btn sm-btn-go" onClick={() => buy(l)}>Yes, move in!</button>
              <button type="button" className="sm-btn" onClick={() => setSure(false)}>Not yet</button>
            </>
          ) : (
            <>
              <button type="button" className="sm-btn" onClick={() => onTour(l.id)}>Look round in 3D</button>
              <button type="button" className="sm-btn sm-btn-go" onClick={() => setSure(true)}>Buy and move in</button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="hm-app">
      <Head title="Homes" onClose={onClose} />
      <div className="hm-scroll">
        <p className="hm-you">{myAddress ? <>You live at <strong>{myAddress}</strong>. {fmt(s.wallet)} in your wallet.</> : <>Find a home in Slice Street! {fmt(s.wallet)} in your wallet.</>}</p>
        <div className="hm-filters" role="group" aria-label="Show">
          {FILTERS.map(([f, name]) => <button key={f} type="button" className={'sm-chip' + (filter === f ? ' on' : '')} aria-pressed={filter === f} onClick={() => setFilter(f)}>{name}</button>)}
        </div>
        <ul className="hm-list">
          {shown.map((x) => {
            const { pay } = moveCost(x.id, home.paid);
            return (
              <li key={x.id}>
                <button type="button" className="hm-item" onClick={() => open(x.id)}>
                  <HouseFront id={x.id} plan={x.plan} style={x.style} className="hm-front" />
                  <span className="hm-item-t">
                    <strong>{x.address.split(',')[0]}</strong>
                    <small>{x.plan.name}{x.plan.flat ? (x.plan.flat.level ? `, floor ${x.plan.flat.level}` : ', ground floor') : ''} · {x.features[0]}{x.seaView ? ' · near the sea' : ''}</small>
                    <span className="hm-item-p">{fmt(x.price)}{mine && pay !== x.price ? <small> · {pay >= 0 ? `you pay ${fmt(pay)}` : `you get ${fmt(-pay)} back`}</small> : null}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function Head({ title, onBack, onClose }: { title: string; onBack?(): void; onClose(): void }) {
  return (
    <div className="hm-head">
      {onBack ? <button type="button" className="sm-icon-btn" onClick={onBack} aria-label="Back to the houses">‹</button> : <span className="hm-logo" aria-hidden="true"><Pic id="house" size="1em" /></span>}
      <h2>{title}</h2>
      <button type="button" className="sm-icon-btn" onClick={onClose} aria-label="Close the phone">✕</button>
    </div>
  );
}
