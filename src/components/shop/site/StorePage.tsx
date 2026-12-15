import { didDeed } from '../../../state/today';
import { useEffect, useRef, useState } from 'react';
import { MARKET_BY } from '../../../game/market';
import { ING_BY } from '../../../data/ingredients';
import type { SiteBrand } from '../../../game/shopsites';
import { TOWN_SHOPS, oncePerTrip, type TownEffect, type TownGood } from '../../../game/town';
import { fmt, r2 } from '../../../lib/svg';
import { usePizzaBuilder } from '../../../state/usePizzaBuilder';
import { Customer } from '../Customer';
import { CoinIcon } from '../ShopCounter';
import { Initials } from '../../ui/Initials';

type Basket = Record<string, number>;
type Phase = 'browse' | 'till' | 'paid';

const SUPPLY_WORDS: Record<string, string> = { brownies: 'mini treats for gift bags', soda: 'cans for the drinks fridge', mozzarella: 'mozzarella portions for sides', potatoes: 'potatoes for wedges' };

/** What a good does for Pizzeria Pool, in a few words. */
export function effectText(e: TownEffect, n = 1): string {
  if (e.kind === 'candies') return `+${e.n * n} sweets for waiting customers`;
  if (e.kind === 'supply') return `+${e.n * n} ${SUPPLY_WORDS[e.id] ?? e.id}`;
  if (e.kind === 'stock') return `+${e.n * n} ${(ING_BY[e.id]?.name ?? e.id).toLowerCase()} for the kitchen`;
  if (e.kind === 'own') return `Yours to keep: ${(MARKET_BY[e.id]?.name ?? e.id).toLowerCase()}`;
  return `+${e.n} chef points`;
}

/** The shop's store page: a product grid, a basket, and the till with the shopkeeper. */
export function StorePage({ kind, name, brand, onWork }: { kind: string; name: string; brand: SiteBrand; onWork: () => void }) {
  const { s, store } = usePizzaBuilder();
  const shop = TOWN_SHOPS[kind];
  const [basket, setBasket] = useState<Basket>({});
  const [phase, setPhase] = useState<Phase>('browse');
  const [scanned, setScanned] = useState(0);
  const [receipt, setReceipt] = useState<{ basket: Basket; total: number } | null>(null);
  const [msg, setMsg] = useState('');
  const tillH = useRef<HTMLHeadingElement>(null);
  const lines = Object.entries(basket).filter(([, n]) => n > 0).map(([id, n]) => ({ g: shop.goods.find((x) => x.id === id)!, n })).filter((l) => l.g);
  const total = r2(lines.reduce((t, l) => t + l.g.price * l.n, 0));
  const count = lines.reduce((t, l) => t + l.n, 0);
  const short = total > s.wallet;

  const block = (g: TownGood) => store.townGoodBlock(g);
  const setN = (g: TownGood, n: number) => {
    const max = oncePerTrip(g) ? 1 : 9;
    const v = Math.max(0, Math.min(max, n));
    setBasket((b) => ({ ...b, [g.id]: v }));
    store.sfx(v > (basket[g.id] ?? 0) ? 'plop' : 'tap');
    setMsg(v ? `${g.name}: ${v} in your basket.` : `${g.name} taken out of your basket.`);
  };

  // the shopkeeper scans each thing at the till
  useEffect(() => {
    if (phase !== 'till') return;
    setScanned(0);
    const step = store.reduced() ? 60 : 420;
    const ids = lines.map((_, i) => window.setTimeout(() => { setScanned(i + 1); store.sfx('plop'); }, 300 + i * step));
    return () => ids.forEach((t) => window.clearTimeout(t));
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (phase !== 'browse') window.setTimeout(() => tillH.current?.focus(), 40); }, [phase]);

  const toTill = () => { if (count) { setPhase('till'); setMsg(`At the till. ${shop.keeper.name} is scanning ${count} ${count === 1 ? 'thing' : 'things'}. Total ${fmt(total)}.`); } };
  const pay = () => {
    if (store.checkoutInTown(kind, basket)) {
      didDeed({ kind: 'customer' });
      setReceipt({ basket, total });
      setBasket({});
      setPhase('paid');
    }
  };

  if (phase !== 'browse') {
    const done = phase === 'paid' || scanned >= lines.length;
    const rl = phase === 'paid' && receipt ? Object.entries(receipt.basket).filter(([, n]) => n > 0).map(([id, n]) => ({ g: shop.goods.find((x) => x.id === id)!, n })) : lines;
    const say = phase === 'paid' ? `Thank you! ${brand.thanks}` : !done ? 'Hello again! Let me ring those up…' : short ? `That’s ${fmt(total)}. Oh dear, you have ${fmt(s.wallet)}. Want to put something back, or bake some more first?` : total === 0 ? 'That one’s free! Just sign here.' : `That comes to ${fmt(total)}, please!`;
    return (
      <section className="ss-sec st-till" data-page="shop">
        <div className="ss-wrap st-till-in">
          <div>
            <p className="ss-eyebrow">{phase === 'paid' ? 'All paid' : 'The till'}</p>
            <h1 className="ss-h1" tabIndex={-1} ref={tillH}>{phase === 'paid' ? 'Thanks for shopping!' : `Paying at ${name}`}</h1>
            <div className="st-counter">
              <div className="st-keeper"><Customer look={shop.keeper.look} mood={short && done && phase === 'till' ? 'ok' : 'happy'} size={104} /></div>
              <p className="st-bubble" aria-live="polite">“{say}”</p>
              <div className="st-belt" aria-hidden="true">
                {rl.slice(0, phase === 'paid' ? rl.length : scanned).map((l) => <span key={l.g.id} className="st-belt-x"><Initials name={l.g.name} />{l.n > 1 && <small>×{l.n}</small>}</span>)}
              </div>
            </div>
          </div>
          <div className="st-receipt" aria-label="Receipt">
            <p className="st-receipt-h">{name.toUpperCase()}</p>
            <ul>
              {rl.map((l, i) => (
                <li key={l.g.id} className={phase === 'till' && i >= scanned ? 'wait' : ''}>
                  <span>{l.g.name}{l.n > 1 ? ` ×${l.n}` : ''}{phase === 'paid' && <small>{effectText(l.g.effect, l.n)}</small>}</span>
                  <span>{phase === 'till' && i >= scanned ? '…' : l.g.price ? fmt(l.g.price * l.n) : 'Free'}</span>
                </li>
              ))}
            </ul>
            <p className="st-tot"><span>Total</span><span>{done ? fmt(phase === 'paid' ? receipt?.total ?? 0 : total) : '…'}</span></p>
            <p className="st-wal"><span>{phase === 'paid' ? 'Left in your wallet' : 'In your wallet'}</span><span>{fmt(s.wallet)}</span></p>
            <div className="ss-row">
              {phase === 'till' ? (
                <>
                  <button type="button" className="ss-btn go" onClick={pay} disabled={!done || short}><CoinIcon size={20} /> Pay {fmt(total)}</button>
                  <button type="button" className="ss-btn alt" onClick={() => setPhase('browse')}>Back to the shelves</button>
                  {short && done && <button type="button" className="ss-btn alt" onClick={onWork}>Bake to earn more</button>}
                </>
              ) : (
                <>
                  <button type="button" className="ss-btn" onClick={() => setPhase('browse')}>Keep shopping</button>
                  <button type="button" className="ss-btn alt" onClick={onWork}>Bake to earn more</button>
                </>
              )}
            </div>
          </div>
        </div>
        <p className="vh" aria-live="polite">{msg}</p>
      </section>
    );
  }

  return (
    <section className="ss-sec st" data-page="shop">
      <div className="ss-wrap">
        <div className="st-head">
          <div>
            <p className="ss-eyebrow">Shop · {name}</p>
            <h1 className="ss-h1" tabIndex={-1}>Things for your pizzeria</h1>
            <p className="ss-lead">{brand.shopPitch} Everything you buy helps Pizzeria Pool straight away.</p>
          </div>
        </div>
        <div className="st-layout">
          <ul className="st-grid" aria-label="Products">
            {shop.goods.map((g, i) => {
              const why = block(g);
              const n = basket[g.id] ?? 0;
              const once = oncePerTrip(g);
              return (
                <li key={g.id} className={'st-card' + (why ? ' got' : '')}>
                  <div className={'st-pic v' + (i % 4)} aria-hidden="true"><Initials name={g.name} /></div>
                  <div className="st-body">
                    <h2 className="st-name">{g.name}</h2>
                    <p className="st-desc">{g.desc}</p>
                    <p className="st-eff">{effectText(g.effect)}</p>
                  </div>
                  <div className="st-buy">
                    <strong className="st-price">{g.price ? fmt(g.price) : 'Free'}</strong>
                    {why ? <span className="st-tag">{why === 'yours' ? 'Yours already' : 'Bought this trip'}</span>
                      : once ? (
                        <button type="button" className={'ss-btn sm' + (n ? ' alt' : '')} aria-pressed={n > 0} onClick={() => setN(g, n ? 0 : 1)} aria-label={`${n ? 'Remove' : 'Add'} ${g.name}${n ? ' from' : ' to'} your basket`}>{n ? 'In basket ✓' : 'Add to basket'}</button>
                      ) : (
                        <div className="st-step" role="group" aria-label={`${g.name}: how many`}>
                          <button type="button" onClick={() => setN(g, n - 1)} disabled={!n} aria-label={`One less ${g.name}`}>−</button>
                          <span aria-live="off">{n}</span>
                          <button type="button" onClick={() => setN(g, n + 1)} disabled={n >= 9} aria-label={`One more ${g.name}`}>+</button>
                        </div>
                      )}
                  </div>
                </li>
              );
            })}
          </ul>
          <aside className="st-basket" aria-label="Your basket">
            <h2 className="st-basket-h">Your basket</h2>
            {lines.length ? (
              <ul>
                {lines.map((l) => <li key={l.g.id}><span>{l.g.name}{l.n > 1 ? ` ×${l.n}` : ''}</span><span>{l.g.price ? fmt(l.g.price * l.n) : 'Free'}</span></li>)}
              </ul>
            ) : <p className="st-empty">Nothing yet. Add something from the shelves.</p>}
            <p className="st-tot"><span>Total</span><strong>{fmt(total)}</strong></p>
            <p className="st-wal"><span>Your wallet</span><span>{fmt(s.wallet)}</span></p>
            {short && <p className="st-short">That’s {fmt(r2(total - s.wallet))} more than you have. <button type="button" className="st-link" onClick={onWork}>Bake to earn it!</button></p>}
            <button type="button" className="ss-btn go wide" onClick={toTill} disabled={!count}>Go to the till →</button>
          </aside>
        </div>
      </div>
      {count > 0 && (
        <div className="st-mini" aria-hidden="true">
          <span>{count} in basket · <strong>{fmt(total)}</strong></span>
          <button type="button" className="ss-btn go sm" tabIndex={-1} onClick={toTill}>Till →</button>
        </div>
      )}
      <p className="vh" aria-live="polite">{msg}</p>
    </section>
  );
}
