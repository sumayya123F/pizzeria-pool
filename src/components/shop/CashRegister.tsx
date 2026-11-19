import type { KeyboardEvent, MouseEvent } from 'react';
import { ticketPrice } from '../../game/shop';
import { fmt, r2 } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';
import { Customer } from './Customer';

/** The till: what every customer paid today, tips, and everything you've earned so far. */
export function CashRegister() {
  const { s, store } = usePizzaBuilder();
  const sh = s.shop;
  if (!s.registerOpen || !sh) return null;
  const paid = sh.results.filter((r) => r.pay + r.tip > 0);
  const orders = r2(sh.results.reduce((a, r) => a + r.pay, 0));
  const tips = r2(sh.results.reduce((a, r) => a + r.tip, 0));
  const lost = r2(sh.results.filter((r) => r.pay + r.tip === 0).reduce((a, r) => a + ticketPrice(r.ticket), 0));
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.closeRegister);
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closeRegister(); };

  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg dlg-register" role="dialog" aria-modal="true" aria-labelledby="reg-h" onKeyDown={onKey}>
        <div className="dlg-h">
          <h2 id="reg-h">Cash register</h2>
          <button type="button" className="icon-btn" aria-label="Close cash register" onClick={store.closeRegister}><CloseIcon /></button>
        </div>
        <div className="reg-body">
          <div className="reg-till">
            <p className="reg-l">In the till today · Day {sh.day}</p>
            <p className="reg-big">{fmt(sh.coins)}</p>
            <div className="reg-split">
              <span>Orders <strong>{fmt(orders)}</strong></span>
              <span>Tips <strong>{fmt(tips)}</strong></span>
              <span>Customers paid <strong>{paid.length} of {sh.results.length}</strong></span>
            </div>
          </div>

          <h3 className="tray-h">Today’s customers</h3>
          {sh.results.length === 0 ? (
            <p className="muted" style={{ fontWeight: 700 }}>No one has paid yet. Serve your first customer and collect their money.</p>
          ) : (
            <ul className="reg-list">
              {sh.results.map((r) => (
                <li key={r.ticket.id}>
                  <Customer look={r.ticket.look} mood={r.pay + r.tip > 0 ? (r.stars === 3 ? 'happy' : 'ok') : 'upset'} size={36} />
                  <span className="reg-name">
                    {r.ticket.name}
                    <span className="muted"> · {r.walkedOut ? 'walked out' : r.pay + r.tip === 0 ? 'refused to pay' : `${r.ticket.pays} · ${r.ticket.kind}`}</span>
                  </span>
                  <span className="reg-amt">
                    {fmt(r.pay + r.tip)}
                    {r.tip > 0 && <small> incl. {fmt(r.tip)} tip</small>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {lost > 0 && <p className="reg-lost">Missed out on {fmt(lost)} from unhappy customers.</p>}

          <div className="reg-all">
            <div><span className="reg-l">Money to spend</span><strong>{fmt(s.wallet)}</strong></div>
            <div><span className="reg-l">Earned on all days</span><strong>{fmt(s.shopEarned)}</strong></div>
            <div><span className="reg-l">Best single day</span><strong>{fmt(Math.max(s.shopBest, sh.coins))}</strong></div>
          </div>
          <button type="button" className="btn btn-primary btn-lg" style={{ width: '100%' }} onClick={store.closeRegister}>Back to the counter</button>
        </div>
      </div>
    </div>
  );
}
