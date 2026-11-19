import type { KeyboardEvent } from 'react';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Star } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';
import { Customer } from './Customer';

/** End-of-shift summary: who you served, stars and coins. */
export function ShiftResults() {
  const { s, store } = usePizzaBuilder();
  const sh = s.shop;
  if (!sh || !sh.over) return null;
  const stars = sh.results.reduce((a, r) => a + r.stars, 0);
  const max = sh.results.length * 3;
  const tips = sh.results.reduce((a, r) => a + r.tip, 0);
  const isBest = sh.coins > 0 && sh.coins >= s.shopBest;
  const headline = stars >= max * 0.8 ? 'Amazing shift!' : stars >= max * 0.5 ? 'Nice work, chef!' : 'Tough day in the kitchen';
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.exitShop);

  return (
    <div className="dlg-bd">
      <div className="dlg dlg-shift" role="dialog" aria-modal="true" aria-labelledby="shift-h" onKeyDown={onKey}>
        <div className="done">
          <div className="done-h">
            <p className="eyebrow">Day {sh.day} · shift over</p>
            <h2 id="shift-h" tabIndex={-1}>{headline}</h2>
            <p className="shift-total">{fmt(sh.coins)}</p>
            <p className="muted" style={{ fontWeight: 700 }}>{stars} of {max} stars · {fmt(tips)} in tips{isBest ? ' · New best!' : ` · Best ${fmt(s.shopBest)}`}</p>
          </div>
          <ul className="shift-list">
            {sh.results.map((r) => (
              <li key={r.ticket.id}>
                <Customer look={r.ticket.look} mood={r.walkedOut || r.stars === 0 ? 'upset' : r.stars === 3 ? 'happy' : 'ok'} size={40} />
                <span className="shift-name">{r.ticket.name}<span className="muted"> · {r.walkedOut ? 'walked out' : r.ticket.kind}</span></span>
                <span className="shift-stars" role="img" aria-label={`${r.stars} of 3 stars`}>
                  {[0, 1, 2].map((i) => <span key={i} className={i < r.stars ? 'on' : ''}><Star /></span>)}
                </span>
                <strong>{fmt(r.pay + r.tip)}</strong>
              </li>
            ))}
          </ul>
          <div className="done-b">
            <button type="button" className="btn btn-lg btn-drinks" onClick={store.goToMarket}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 16v-4l2-5h11l4 5h1v4z" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></svg>
              Drive to the market
            </button>
            <button type="button" className="btn btn-primary btn-lg" onClick={() => store.startShift(sh.day + 1)}>Start day {sh.day + 1}</button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={() => store.startShift(sh.day)}>Replay day {sh.day}</button>
            <button type="button" className="btn btn-soft btn-lg" onClick={store.openRegister}>Open cash register</button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={store.exitShop}>Close shop</button>
          </div>
        </div>
      </div>
    </div>
  );
}
