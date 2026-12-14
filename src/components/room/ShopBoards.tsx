// The reviews board and the trophy shelf at home show any of your shops: the one you work in now, or pick another.
import { useEffect, useState } from 'react';
import { BUSINESSES, BUSINESS_BY } from '../../businesses';
import type { ShopRecords } from '../../game/shopRecords';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Reviews, Stars } from './Reviews';

/** Which shop's reviews and challenges to show. */
export function ShopPicker({ value, onChange, what }: { value: string; onChange: (id: string) => void; what: string }) {
  return (
    <label className="rm-shop-pick">
      <span>{what} from</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {BUSINESSES.map((b) => <option key={b.id} value={b.id}>{b.icon} {b.name}</option>)}
      </select>
    </label>
  );
}

/** Reads one shop's reviews and challenges (lazily: it pulls in each shop's save code). */
function useShopRecords(biz: string): ShopRecords | null {
  const [rec, setRec] = useState<{ biz: string; r: ShopRecords } | null>(null);
  useEffect(() => {
    if (biz === 'pizzeria') return;
    let live = true;
    import('../../game/shopRecords').then((m) => { if (live) setRec({ biz, r: m.shopRecords(biz) }); }).catch(() => { if (live) setRec({ biz, r: { reviews: [], challenges: [] } }); });
    return () => { live = false; };
  }, [biz]);
  return rec?.biz === biz ? rec.r : null;
}

export function ShopReviews({ shop, onShop }: { shop: string; onShop: (id: string) => void }) {
  return (
    <>
      <ShopPicker value={shop} onChange={onShop} what="Reviews" />
      {shop === 'pizzeria' ? <Reviews /> : <OtherReviews biz={shop} />}
    </>
  );
}

function OtherReviews({ biz }: { biz: string }) {
  const rec = useShopRecords(biz);
  const b = BUSINESS_BY[biz];
  if (!rec) return <p className="muted" role="status">Fetching the reviews…</p>;
  const list = rec.reviews;
  const avg = list.length ? Math.round((list.reduce((t, r) => t + r.stars, 0) / list.length) * 10) / 10 : 0;
  return (
    <div className="rm-reviews">
      <div className="rv-top">
        <div className="rv-score">
          <p className="rv-avg"><strong>{list.length ? avg.toFixed(1) : '–'}</strong><span>/ 3</span></p>
          <Stars n={avg} big />
          <p className="muted">{list.length} {list.length === 1 ? 'review' : 'reviews'} of {b.name}</p>
        </div>
      </div>
      {!list.length ? (
        <div className="rm-empty">
          <p><strong>No reviews for {b.name} yet!</strong></p>
          <p className="muted">Work a shift there and your customers will start writing them.</p>
        </div>
      ) : (
        <ul className="rv-grid">
          {list.map((r, i) => (
            <li key={i} className={'rv-card s' + r.stars} style={{ ['--tilt' as string]: `${((i * 37) % 5) - 2}deg` }}>
              <span className="rv-pin" aria-hidden="true" />
              <div className="rv-face rv-face-e" aria-hidden="true">{r.critic ? '📰' : b.icon}</div>
              <div className="rv-body">
                <p className="rv-name"><strong>{r.name}</strong> <Stars n={r.stars} /></p>
                <blockquote>“{r.text}”</blockquote>
                <p className="rv-when">Day {r.day}{r.critic ? ' · the critic' : ''}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Your best go at every challenge in a shop, with a way to play. */
export function ShopChallenges({ shop, onShop, onPizza }: { shop: string; onShop: (id: string) => void; onPizza: () => void }) {
  const { store } = usePizzaBuilder();
  const rec = useShopRecords(shop);
  const b = BUSINESS_BY[shop];
  return (
    <div className="rm-chal">
      <ShopPicker value={shop} onChange={onShop} what="Challenges" />
      {shop === 'pizzeria' ? (
        <div className="rm-empty">
          <p className="rm-chal-e" aria-hidden="true">🍕🏆</p>
          <p><strong>Chef Challenges</strong></p>
          <p className="muted">Shop for ingredients, build the best pizza you can and see if the judges pick yours over the other chefs’.</p>
          <button type="button" className="btn btn-primary" onClick={onPizza}>🏆 Play Chef Challenges</button>
        </div>
      ) : !rec ? <p className="muted" role="status">Fetching your scores…</p> : (
        <>
          <p className="muted rm-chal-sum">{b.icon} {b.name}: {rec.challenges.filter((c) => c.best !== null).length} of {rec.challenges.length} played · {rec.challenges.reduce((t, c) => t + c.stars, 0)} ★ of {rec.challenges.length * 3}</p>
          <button type="button" className="btn btn-primary rm-chal-go" onClick={() => store.runBusiness(shop, 'challenges')}>{b.icon} Play {b.name} challenges</button>
          <ul className="rm-chal-list">
            {rec.challenges.map((c) => (
              <li key={c.id} className={'rm-chal-c' + (c.locked ? ' locked' : '')}>
                <span className="rm-chal-ce" aria-hidden="true">{c.emoji}</span>
                <div>
                  <h3>{c.name} <Stars n={c.stars} /></h3>
                  <p>{c.blurb}</p>
                  <p className="rm-chal-best">{c.locked ? `🔒 ${c.locked}` : c.best === null ? 'Not played yet' : `Your best: ${c.best} ${c.unit}`}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
