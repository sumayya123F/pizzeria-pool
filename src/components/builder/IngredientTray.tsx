import { CATS, ICONS, ING } from '../../data/ingredients';
import { portionsOf } from '../../lib/pricing';
import { fmt } from '../../lib/svg';
import { MAX_PORTIONS } from '../../state/store';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Shape } from '../art';

export function IngredientTray() {
  const { s, store } = usePizzaBuilder();
  const countBy: Record<string, number> = {};
  for (const p of portionsOf(s.pizza.pieces)) countBy[p.id] = p.count;

  return (
    <div className="panel tray" id="py-tray" tabIndex={-1} role="region" aria-label="Ingredient tray">
      {CATS.map((c) => (
        <div className="tray-group" role="group" aria-label={c.label} key={c.id}>
          <h3 className="tray-h">{c.label}</h3>
          <div className="tray-grid">
            {ING.filter((i) => i.cat === c.id).map((i) => {
              const count = countBy[i.id] || 0;
              const left = s.shop ? Math.max(0, (s.stock[i.id] ?? 0) - count) : null;
              return (
                <button
                  key={i.id}
                  type="button"
                  className={'tile' + (left === 0 ? ' empty' : '')}
                  data-ingredient={i.id}
                  aria-label={`Add ${i.name}, ${fmt(i.price)}${count ? `, ${count} of ${MAX_PORTIONS} portions on pizza` : ''}${left !== null ? `, ${left} left in stock` : ''}`}
                  onPointerDown={(e) => store.tileDown(e, i.id)}
                  onClick={() => store.tapIngredient(i.id)}
                >
                  <svg className="tile-ic" viewBox="-14 -14 28 28" aria-hidden="true">
                    {ICONS[i.id].map((v, k) => <Shape key={k} v={v} />)}
                  </svg>
                  <span className="tile-name">{i.name}</span>
                  {left === null ? (
                    <span className="tile-price">{fmt(i.price)}</span>
                  ) : (
                    <span className={'tile-stock' + (left <= 1 ? ' low' : '')}>{left === 0 ? 'Out!' : `${left} left`}</span>
                  )}
                  {count > 0 && <span className="tile-badge" aria-hidden="true">×{count}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
