import { CHEESE_BY, CRUST_BY, ING_BY, SAUCE_BY, SIZE_BY } from '../../data/ingredients';
import { badgesOf, genName } from '../../lib/combos';
import { MAX_PER_DRINK } from '../../data/drinks';
import { MAX_PER_SIDE } from '../../data/sides';
import { calculateTotals, drinkLines, portionsOf, sideLines } from '../../lib/pricing';
import { SidesButton } from '../drinks/SidesPicker';
import { DrinksButton } from '../drinks/DrinksPicker';
import { fmt } from '../../lib/svg';
import type { Pizza } from '../../lib/types';
import { MAX_PORTIONS, MAX_QTY, MAX_TOPPINGS } from '../../state/store';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';

export function baseLines(pz: Pizza) {
  const crust = CRUST_BY[pz.crust];
  const ch = CHEESE_BY[pz.cheese];
  return [
    { k: 'Size', v: SIZE_BY[pz.size].label, p: fmt(SIZE_BY[pz.size].price) },
    { k: 'Crust', v: crust.label, p: crust.price ? '+' + fmt(crust.price) : 'incl.' },
    { k: 'Sauce', v: SAUCE_BY[pz.sauce].label, p: 'incl.' },
    { k: 'Cheese', v: ch.label, p: ch.price ? '+' + fmt(ch.price) : 'incl.' },
  ];
}

export function OrderSummary() {
  const { s, store } = usePizzaBuilder();
  const pz = s.pizza;
  const tot = calculateTotals(pz, 'delivery');
  const portions = portionsOf(pz.pieces);
  const badges = badgesOf(pz.pieces);
  const name = pz.nameEdited ? pz.name : genName(pz.pieces);

  return (
    <>
      <button type="button" className="btn btn-primary sheet-btn" aria-expanded={s.sheetOpen} aria-controls="py-summary" onClick={() => store.setState({ sheetOpen: !s.sheetOpen })}>
        <span>View order · {fmt(tot.total)}</span>
        <span aria-hidden="true">{s.sheetOpen ? '▼' : '▲'}</span>
      </button>
      <aside className={'panel summary' + (s.sheetOpen ? ' open' : '')} id="py-summary" aria-label="Order summary">
        <div>
          <label htmlFor="py-name" className="grp-l">Your pizza's name</label>
          <div className="name-row">
            <input id="py-name" className="name-in" type="text" maxLength={48} value={name} onChange={(e) => store.setName(e.target.value)} onBlur={() => store.nameBlur()} />
            <button type="button" className="icon-btn" aria-label="Generate a new name" onClick={store.regenName}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="4" />
                <circle cx="8" cy="8" r="1.4" fill="currentColor" />
                <circle cx="16" cy="16" r="1.4" fill="currentColor" />
                <circle cx="12" cy="12" r="1.4" fill="currentColor" />
              </svg>
            </button>
          </div>
        </div>
        {badges.length > 0 && (
          <div className="badges">{badges.map((b) => <span className="bchip" key={b.id}>{b.label}</span>)}</div>
        )}
        <ul className="lines">
          {baseLines(pz).map((l) => (
            <li key={l.k}><span><span className="k">{l.k}</span> {l.v}</span><span>{l.p}</span></li>
          ))}
        </ul>
        <div>
          <h3 className="sum-h"><span>Toppings</span><span className="muted" style={{ font: '700 13px Nunito, sans-serif' }}>{portions.length}/{MAX_TOPPINGS}</span></h3>
          {portions.length === 0 && <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>Nothing yet. Drag something tasty onto the pizza.</p>}
          <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0 }} data-testid="topping-rows">
            {portions.map((p) => {
              const ing = ING_BY[p.id];
              const lower = ing.name.toLowerCase();
              return (
                <li className="trow" key={p.id}>
                  <span className="trow-n">{ing.name} <span className="muted">×{p.count}</span></span>
                  <span className="trow-p">{fmt(p.count * ing.price)}</span>
                  <span className="steppers">
                    <button type="button" className="stp" aria-label={`Remove one portion of ${ing.name}`} onClick={() => store.removePortions([p.portionIds[p.portionIds.length - 1]], `a portion of ${lower}`)}>−</button>
                    <button type="button" className="stp" aria-label={`Add a portion of ${ing.name}`} disabled={p.count >= MAX_PORTIONS} onClick={() => store.addPortion(p.id, null)}>+</button>
                    <button type="button" className="stp" aria-label={`Remove all ${ing.name}`} onClick={() => store.removePortions(p.portionIds, `all ${lower}`)}>✕</button>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3 className="sum-h"><span>Drinks</span></h3>
          <ul style={{ listStyle: 'none', margin: '6px 0 8px', padding: 0 }} data-testid="drink-rows">
            {drinkLines(pz.drinks).map(({ drink: d, count, price }) => (
              <li className="trow" key={d.id}>
                <span className="trow-n">{d.name} <span className="muted">×{count}</span></span>
                <span className="trow-p">{fmt(price)}</span>
                <span className="steppers">
                  <button type="button" className="stp" aria-label={`One less ${d.name}`} onClick={() => store.setDrink(d.id, count - 1)}>−</button>
                  <button type="button" className="stp" aria-label={`One more ${d.name}`} disabled={count >= MAX_PER_DRINK} onClick={() => store.setDrink(d.id, count + 1)}>+</button>
                  <button type="button" className="stp" aria-label={`Remove ${d.name}`} onClick={() => store.setDrink(d.id, 0)}>✕</button>
                </span>
              </li>
            ))}
          </ul>
          <DrinksButton full />
        </div>
        <div>
          <h3 className="sum-h"><span>Sides &amp; sauces</span></h3>
          <ul style={{ listStyle: 'none', margin: '6px 0 8px', padding: 0 }} data-testid="side-rows">
            {sideLines(pz.sides).map(({ side: d, count, price }) => (
              <li className="trow" key={d.id}>
                <span className="trow-n">{d.name} <span className="muted">×{count}</span></span>
                <span className="trow-p">{fmt(price)}</span>
                <span className="steppers">
                  <button type="button" className="stp" aria-label={`One less ${d.name}`} onClick={() => store.setSide(d.id, count - 1)}>−</button>
                  <button type="button" className="stp" aria-label={`One more ${d.name}`} disabled={count >= MAX_PER_SIDE} onClick={() => store.setSide(d.id, count + 1)}>+</button>
                  <button type="button" className="stp" aria-label={`Remove ${d.name}`} onClick={() => store.setSide(d.id, 0)}>✕</button>
                </span>
              </li>
            ))}
          </ul>
          <SidesButton full />
        </div>
        <div className="qty">
          <span id="qty-l" style={{ fontWeight: 800 }}>Pizzas</span>
          <div className="qty-c" role="group" aria-labelledby="qty-l">
            <button type="button" className="stp" id="py-qty" aria-label="Fewer pizzas" disabled={pz.quantity <= 1} onClick={() => store.setQty(pz.quantity - 1)}>−</button>
            <span className="qty-v" aria-live="polite">{pz.quantity}</span>
            <button type="button" className="stp" aria-label="More pizzas" disabled={pz.quantity >= MAX_QTY} onClick={() => store.setQty(pz.quantity + 1)}>+</button>
          </div>
        </div>
        <div className="totals">
          <div><span className="muted">Subtotal</span><span>{fmt(tot.subtotal)}</span></div>
          <div><span className="muted">Delivery</span>{tot.delivery === 0 ? <span className="free">Free</span> : <span>{fmt(tot.delivery)}</span>}</div>
          {tot.delivery !== 0 && <p className="muted" style={{ fontSize: 13 }}>Free delivery on orders over $30.</p>}
          <div className="grand"><span>Total</span><span data-testid="total">{fmt(s.shownTotal)}</span></div>
        </div>
        {s.shop ? (
          s.shop.pending ? (
            <button type="button" className="btn btn-lg btn-collect" style={{ width: '100%' }} onClick={store.collect}>
              Collect {fmt(s.shop.pending.pay + s.shop.pending.tip)}
            </button>
          ) : (
            <button type="button" className="btn btn-primary btn-lg" style={{ width: '100%' }} onClick={store.serve} disabled={!!s.shop.reaction || s.shop.over || !s.shop.arrived}>
              {s.shop.arrived ? `Serve ${s.shop.queue[0]?.name ?? 'customer'} →` : 'Waiting for a customer…'}
            </button>
          )
        ) : (
          <button type="button" className="btn btn-primary btn-lg" style={{ width: '100%' }} onClick={store.openReview}>Review &amp; Order →</button>
        )}
      </aside>
    </>
  );
}
