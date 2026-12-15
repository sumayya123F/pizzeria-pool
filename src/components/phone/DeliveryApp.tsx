// The phone's Delivery app: shop without driving. Groceries from Green Basket Market (they go in your cupboards at
// home) and takeaway from the town's shops (it goes in your lunchbox). A rider brings it to your house.
import { useEffect, useMemo, useRef, useState } from 'react';
import { BUSINESS_BY } from '../../businesses';
import { DELIVERY_FEE, FREE_OVER, TAKEAWAY, basketCount, bump, emptyBasket, feeFor, missingFor, rideProgress, subtotal, type Basket } from '../../game/delivery';
import { HOUSE_BY } from '../../game/drive';
import { DEPTS, GROCERY, type DeptId } from '../../game/grocery';
import { RECIPES, RECIPE_BY } from '../../game/recipes';
import { mmss } from '../../game/schoolDay';
import { isOn } from '../../game/today';
import { fmt } from '../../lib/svg';
import { useMyHouse } from '../../state/house';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';

type Tab = 'groc' | 'food';

export default function DeliveryApp({ onClose }: { onClose: () => void }) {
  const { s, store } = usePizzaBuilder();
  const house = HOUSE_BY[useMyHouse()] ?? null;
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  const [tab, setTab] = useState<Tab>('groc');
  const [dept, setDept] = useState<DeptId>('fruit');
  const [basket, setBasket] = useState<Basket>(emptyBasket);
  const [msg, setMsg] = useState('');
  const scroll = useRef<HTMLDivElement>(null);
  const sale = isOn('market', now);
  const price = (id: string) => store.priceOf('groc:' + id);
  const sub = subtotal(basket, price);
  const fee = feeFor(sub);
  const total = Math.round((sub + fee) * 100) / 100;
  const count = basketCount(basket);
  const items = useMemo(() => GROCERY.filter((g) => g.dept === dept), [dept]);
  const shops = useMemo(() => [...new Set(TAKEAWAY.map((t) => t.shop))], []);
  const cookable = useMemo(() => RECIPES.filter((r) => Object.keys(missingFor(r.id, s.pantry)).length), [s.pantry]);

  const add = (kind: keyof Basket, id: string, by: number) => { setBasket((b) => bump(b, kind, id, by)); setMsg(''); };
  const forRecipe = (id: string) => {
    const need = missingFor(id, s.pantry);
    setBasket((b) => Object.entries(need).reduce((acc, [g, n]) => bump(acc, 'groc', g, Math.max(0, n - (acc.groc[g] ?? 0))), b));
    setMsg(`Added what you need for ${RECIPE_BY[id].name}.`);
    setTab('groc');
  };
  const order = () => {
    if (!house) return;
    if (store.orderDelivery(basket)) { setBasket(emptyBasket()); setMsg('🛵 Ordered! Watch the rider on the way to your house.'); scroll.current?.scrollTo({ top: 0, behavior: 'smooth' }); }
  };

  return (
    <div className="hm-app dl-app">
      <div className="hm-head">
        <span className="hm-logo dl-logo" aria-hidden="true">🛵</span>
        <h2>Delivery</h2>
        <span className="dl-wallet">🪙 {fmt(s.wallet)}</span>
        <button type="button" className="sm-icon-btn" onClick={onClose} aria-label="Close the phone">✕</button>
      </div>
      <div className="hm-scroll" ref={scroll}>
        {msg && <p className="dl-msg" role="status">{msg}</p>}
        {s.deliveries.length > 0 && (
          <section className="dl-coming" aria-label="On the way">
            {s.deliveries.map((o) => {
              const p = rideProgress(o, now), n = Object.values(o.groc).reduce((a, b) => a + b, 0) + o.food.length;
              return (
                <div key={o.id} className="dl-ride">
                  <p className="dl-ride-t"><b>{p >= 1 ? 'Arriving now!' : `On the way · ${mmss(o.arrives - now)}`}</b> <span className="hm-small">{n} {n === 1 ? 'thing' : 'things'} · {fmt(o.paid)}</span></p>
                  <div className="dl-road" role="progressbar" aria-label="The rider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p * 100)}>
                    <span className="dl-from" aria-hidden="true">🏪</span>
                    <span className="dl-scooter" style={{ left: `calc(${(p * 100).toFixed(1)}% - ${(p * 30).toFixed(1)}px)` }} aria-hidden="true">🛵</span>
                    <span className="dl-to" aria-hidden="true">🏠</span>
                  </div>
                </div>
              );
            })}
          </section>
        )}
        {!house && <p className="dl-note">🏠 Choose your house first (My house on the title screen): the rider needs to know where to bring it.</p>}

        <div className="dl-tabs" role="tablist" aria-label="What to order">
          <button type="button" role="tab" aria-selected={tab === 'groc'} className={tab === 'groc' ? 'on' : ''} onClick={() => setTab('groc')}>🛒 Groceries</button>
          <button type="button" role="tab" aria-selected={tab === 'food'} className={tab === 'food' ? 'on' : ''} onClick={() => setTab('food')}>🍽️ Takeaway</button>
        </div>

        {tab === 'groc' ? (
          <>
            <p className="hm-small">From Green Basket Market, into your cupboards at home.{sale ? ' 🧺 Weekend market: 20% off!' : ''}</p>
            {cookable.length > 0 && (
              <>
                <h3 className="hm-sub">Shop for a recipe</h3>
                <div className="dl-chips">
                  {cookable.map((r) => <button key={r.id} type="button" className="dl-chip" onClick={() => forRecipe(r.id)}>{r.emoji} {r.name}</button>)}
                </div>
              </>
            )}
            <h3 className="hm-sub">Aisles</h3>
            <div className="dl-chips" role="group" aria-label="Aisles">
              {DEPTS.map((d) => <button key={d.id} type="button" aria-pressed={dept === d.id} className={'dl-chip' + (dept === d.id ? ' on' : '')} onClick={() => setDept(d.id)}>{d.sign}</button>)}
            </div>
            <ul className="dl-list">
              {items.map((g) => (
                <Line key={g.id} name={g.name} sub={g.size} price={price(g.id)} was={sale ? g.price : undefined} n={basket.groc[g.id] ?? 0} have={s.pantry[g.id] ?? 0}
                  onAdd={() => add('groc', g.id, 1)} onTake={() => add('groc', g.id, -1)} />
              ))}
            </ul>
          </>
        ) : (
          <>
            <p className="hm-small">Hot from the town’s shops, packed in your lunchbox for school.</p>
            {shops.map((id) => (
              <section key={id}>
                <h3 className="hm-sub">{BUSINESS_BY[id]?.icon} {BUSINESS_BY[id]?.name}</h3>
                <ul className="dl-list">
                  {TAKEAWAY.filter((t) => t.shop === id).map((t) => (
                    <Line key={t.id} emoji={RECIPE_BY[t.id].emoji} name={RECIPE_BY[t.id].name} sub={RECIPE_BY[t.id].blurb} price={t.price} n={basket.food[t.id] ?? 0}
                      onAdd={() => add('food', t.id, 1)} onTake={() => add('food', t.id, -1)} />
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
      {count > 0 && (
        <div className="dl-basket">
          <div className="dl-sum">
            <span>{count} {count === 1 ? 'thing' : 'things'} · {fmt(sub)}</span>
            <span className="hm-small">{fee ? `Delivery ${fmt(DELIVERY_FEE)} (free over ${fmt(FREE_OVER)})` : 'Free delivery'}</span>
          </div>
          <button type="button" className="btn btn-primary dl-order" onClick={order} disabled={!house || total > s.wallet}>
            {total > s.wallet ? `Need ${fmt(total)}` : `Order · ${fmt(total)}`}
          </button>
        </div>
      )}
    </div>
  );
}

function Line({ emoji, name, sub, price, was, n, have, onAdd, onTake }: { emoji?: string; name: string; sub?: string; price: number; was?: number; n: number; have?: number; onAdd: () => void; onTake: () => void }) {
  return (
    <li className={'dl-line' + (n ? ' in' : '')}>
      {emoji && <span className="dl-e" aria-hidden="true">{emoji}</span>}
      <span className="dl-name">
        <b>{name}</b>
        <span className="hm-small">{[sub, have ? `${have} at home` : ''].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="dl-price">{was !== undefined && was !== price && <s>{fmt(was)}</s>} {fmt(price)}</span>
      <span className="dl-qty">
        {n > 0 && <><button type="button" onClick={onTake} aria-label={`One less ${name}`}>−</button><span aria-live="polite">{n}</span></>}
        <button type="button" onClick={onAdd} aria-label={`Add ${name}`}>+</button>
      </span>
    </li>
  );
}
