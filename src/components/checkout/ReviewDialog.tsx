import type { KeyboardEvent, MouseEvent } from 'react';
import { ING_BY } from '../../data/ingredients';
import { describe, genName } from '../../lib/combos';
import { calculateTotals, drinkLines, portionsOf, sideLines } from '../../lib/pricing';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon, StaticPizza } from '../art';
import { baseLines } from '../builder/OrderSummary';
import { Confirmation } from './Confirmation';
import { DeliveryForm } from './DeliveryForm';
import { GiftBag } from '../GiftBag';

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])';

/** Dialog keyboard handling: Esc closes; Tab and Shift+Tab stay inside the dialog. */
export function trapFocus(e: KeyboardEvent<HTMLDivElement>, close: () => void) {
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key !== 'Tab') return;
  const root = e.currentTarget;
  const list = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((n) => n.getClientRects().length || (n as HTMLInputElement).type === 'radio');
  if (!list.length) return;
  const first = list[0];
  const last = list[list.length - 1];
  const a = document.activeElement;
  if (e.shiftKey && (a === first || a === root || !root.contains(a))) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
}

export function ReviewDialog() {
  const { s, store } = usePizzaBuilder();
  if (!s.checkout) return null;
  const pz = s.pizza;
  const co = calculateTotals(pz, s.form.fulfillment);
  const name = pz.nameEdited ? pz.name : genName(pz.pieces);
  const portions = portionsOf(pz.pieces);
  const drinks = drinkLines(pz.drinks);
  const sides = sideLines(pz.sides);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, () => store.closeDialog());
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closeDialog(); };

  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg" id="py-dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-title" onKeyDown={onKey}>
        {s.checkout === 'done' ? <Confirmation /> : (
          <>
            <div className="dlg-h">
              <h2 id="dlg-title">Review your order</h2>
              <button type="button" className="icon-btn" aria-label="Close and keep building" onClick={() => store.closeDialog()}><CloseIcon /></button>
            </div>
            <div className="dlg-g">
              <div>
                <div className="oven">
                  <div className="oven-mouth" aria-hidden="true" />
                  <StaticPizza pizza={pz} label={describe(pz)} />
                  <p className="oven-l">{name}</p>
                </div>
                <div className="rc">
                  <div className="rc-s">
                    <div className="rc-h"><span>Base</span><button type="button" className="link" onClick={() => store.editSection('py-base')}>Edit<span className="vh"> base</span></button></div>
                    <ul>{baseLines(pz).map((l) => <li key={l.k}><span>{l.k} · {l.v}</span><span>{l.p}</span></li>)}</ul>
                  </div>
                  <div className="rc-s">
                    <div className="rc-h"><span>Toppings</span><button type="button" className="link" onClick={() => store.editSection('py-tray')}>Edit<span className="vh"> toppings</span></button></div>
                    <ul>
                      {!portions.length && <li className="muted">Plain and proud, no toppings.</li>}
                      {portions.map((p) => <li key={p.id}><span>{ING_BY[p.id].name} ×{p.count}</span><span>{fmt(p.count * ING_BY[p.id].price)}</span></li>)}
                    </ul>
                  </div>
                  <div className="rc-s">
                    <div className="rc-h"><span>Drinks</span><button type="button" className="link" onClick={store.openDrinks}>{drinks.length ? 'Add more' : 'Add a drink'}<span className="vh"> drinks</span></button></div>
                    <ul>
                      {!drinks.length && <li className="muted">No drinks yet.</li>}
                      {drinks.map((l) => <li key={l.drink.id}><span>{l.drink.name} ×{l.count}</span><span>{fmt(l.price)}</span></li>)}
                    </ul>
                  </div>
                  <div className="rc-s">
                    <div className="rc-h"><span>Sides &amp; sauces</span><button type="button" className="link" onClick={store.openSides}>{sides.length ? 'Add more' : 'Add a side'}<span className="vh"> sides</span></button></div>
                    <ul>
                      {!sides.length && <li className="muted">No sides yet.</li>}
                      {sides.map((l) => <li key={l.side.id}><span>{l.side.name} ×{l.count}</span><span>{fmt(l.price)}</span></li>)}
                    </ul>
                  </div>
                  <div className="rc-s">
                    <div className="rc-h"><span>Quantity · {pz.quantity}</span><button type="button" className="link" onClick={() => store.editSection('py-qty')}>Edit<span className="vh"> quantity</span></button></div>
                    <ul>
                      <li><span>Subtotal</span><span>{fmt(co.subtotal)}</span></li>
                      <li><span>{s.form.fulfillment === 'pickup' ? 'Pickup' : 'Delivery'}</span><span>{co.delivery ? fmt(co.delivery) : 'Free'}</span></li>
                      <li style={{ font: '700 18px Fredoka, sans-serif' }}><span>Total</span><span>{fmt(co.total)}</span></li>
                    </ul>
                  </div>
                </div>
              </div>
              <div className="form-col">
                {s.firstOrder && (
                  <div className="first-gift">
                    <GiftBag size={70} />
                    <p><strong>A gift for your first order!</strong>Your pizza comes with a Pizzeria Pool mini gift bag: a mini brownie or a slice of Swiss roll, on us.</p>
                  </div>
                )}
                <DeliveryForm />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
