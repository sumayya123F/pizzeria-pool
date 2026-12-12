import type { KeyboardEvent, MouseEvent } from 'react';
import { DRINK_GROUPS, DRINKS } from '../../data/drinks';
import { supplyUse } from '../../game/market';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';
import { DrinkIcon } from './DrinkIcon';
import { PickTile, totalOf } from './PickTile';

/** The list of drinks that opens from the Drinks button. Tap one to add it, "−" to take one away, Done to close. */
export function DrinksPicker() {
  const { s, store } = usePizzaBuilder();
  if (!s.drinksOpen) return null;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.closeDrinks);
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closeDrinks(); };
  const total = totalOf(s.pizza.drinks);

  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg dlg-drinks dlg-pick" id="py-drinks" role="dialog" aria-modal="true" aria-labelledby="drinks-title" aria-describedby="drinks-sub" onKeyDown={onKey}>
        <div className="dlg-h pick-h">
          <div className="pick-h-t">
            <h2 id="drinks-title">Pick a drink</h2>
            <p className="muted pick-sub" id="drinks-sub">Tap to add one. Tap − to take one away. Tap Done when you’re finished.</p>
          </div>
          <button type="button" className="icon-btn pick-x" aria-label="Close drinks" onClick={store.closeDrinks}><CloseIcon /></button>
        </div>
        <div className="drinks-body pick-body">
          {DRINK_GROUPS.map((g) => (
            <div key={g} role="group" aria-labelledby={`dg-${g}`}>
              <h3 className="tray-h pick-gh" id={`dg-${g}`}>{g}</h3>
              <div className="drink-grid">
                {DRINKS.filter((d) => d.group === g).map((d) => {
                  const n = s.pizza.drinks[d.id] ?? 0;
                  const left = s.shop && d.group === 'Soda' ? Math.max(0, s.supplies.soda - supplyUse(s.pizza.sides, s.pizza.drinks).soda) : null;
                  return (
                    <PickTile key={d.id} kind="drink" id={d.id} name={d.name} size={d.size} price={d.price} n={n} left={left}
                      icon={<DrinkIcon drink={d} />} onAdd={() => store.pickDrink(d.id)} onRemove={() => store.setDrink(d.id, n - 1)} />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="drinks-foot pick-foot">
          <button type="button" className="btn btn-primary btn-lg" onClick={store.closeDrinks}>
            Done{total ? ` · ${total} drink${total === 1 ? '' : 's'}` : ''}
          </button>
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
