import type { KeyboardEvent, MouseEvent } from 'react';
import { DRINK_GROUPS, DRINKS } from '../../data/drinks';
import { supplyUse } from '../../game/market';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';
import { DrinkIcon } from './DrinkIcon';

/** The list of drinks that opens from the Drinks button. Tap one to add it. */
export function DrinksPicker() {
  const { s, store } = usePizzaBuilder();
  if (!s.drinksOpen) return null;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.closeDrinks);
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closeDrinks(); };

  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg dlg-drinks" id="py-drinks" role="dialog" aria-modal="true" aria-labelledby="drinks-title" onKeyDown={onKey}>
        <div className="dlg-h">
          <div>
            <h2 id="drinks-title">Pick a drink</h2>
            <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Tap as many as you like, then tap Done.</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close drinks" onClick={store.closeDrinks}><CloseIcon /></button>
        </div>
        <div className="drinks-body">
          {DRINK_GROUPS.map((g) => (
            <div key={g} role="group" aria-labelledby={`dg-${g}`}>
              <h3 className="tray-h" id={`dg-${g}`}>{g}</h3>
              <div className="drink-grid">
                {DRINKS.filter((d) => d.group === g).map((d) => {
                  const n = s.pizza.drinks[d.id] ?? 0;
                  const left = s.shop && d.group === 'Soda' ? Math.max(0, s.supplies.soda - supplyUse(s.pizza.sides, s.pizza.drinks).soda) : null;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      className="drink"
                      data-drink={d.id}
                      aria-label={`Add ${d.name}, ${d.size}, ${fmt(d.price)}${n ? `, ${n} already in your order` : ''}${left !== null ? `, ${left} left in stock` : ''}`}
                      onClick={() => store.pickDrink(d.id)}
                    >
                      <DrinkIcon drink={d} />
                      <span className="drink-n">{d.name}</span>
                      <span className="drink-s">{d.size}</span>
                      <span className="drink-p">{fmt(d.price)}</span>
                      {left !== null && <span className={'tile-stock' + (left <= 1 ? ' low' : '')}>{left === 0 ? 'Out!' : `${left} left`}</span>}
                      {n > 0 && <span className="tile-badge" aria-hidden="true">×{n}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="drinks-foot">
          <button type="button" className="btn btn-primary btn-lg" onClick={store.closeDrinks}>Done</button>
        </div>
      </div>
    </div>
  );
}

/** The Drinks button. `full` makes it a big full-width button. */
export function DrinksButton({ full = false }: { full?: boolean }) {
  const { s, store } = usePizzaBuilder();
  const count = Object.values(s.pizza.drinks).reduce((a, b) => a + b, 0);
  return (
    <button type="button" className={'btn btn-drinks' + (full ? ' btn-lg' : ' btn-sm')} style={full ? { width: '100%' } : undefined} aria-haspopup="dialog" onClick={store.openDrinks}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 7h14l-1.6 13.2A2 2 0 0 1 15.4 22H8.6a2 2 0 0 1-2-1.8z" />
        <path d="M13 7l2-5h3" />
        <path d="M6 12h12" />
      </svg>
      Drinks
      {count > 0 && <span className="drinks-count" aria-label={`${count} in order`}>{count}</span>}
    </button>
  );
}
