import { useMemo, useState } from 'react';
import type { Review } from '../../game/menu';
import { ratingLine, reviewSummary } from '../../game/reviews';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Customer, type Mood } from '../shop/Customer';

/** ★★☆ out of 3, read out as words. */
export function Stars({ n, max = 3, big = false }: { n: number; max?: number; big?: boolean }) {
  const whole = Math.round(n);
  return (
    <span className={'rm-stars' + (big ? ' big' : '')} role="img" aria-label={`${n} out of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => <span key={i} className={i < whole ? 'on' : ''} aria-hidden="true">★</span>)}
    </span>
  );
}

const moodOf = (stars: number): Mood => (stars >= 2 ? 'happy' : stars === 1 ? 'ok' : 'upset');
type Filter = 'all' | 'happy' | 'grumpy';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'happy', label: '😊 Happy' },
  { id: 'grumpy', label: '😟 Grumpy' },
];

function when(r: Review) {
  if (!r.at) return `Day ${r.day}`;
  const d = new Date(r.at);
  return `Day ${r.day} · ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

/** What customers said about their visits: average rating, counts and review cards. */
export function Reviews() {
  const { s } = usePizzaBuilder();
  const list = s.profile.reviews;
  const sum = useMemo(() => reviewSummary(list), [list]);
  const [filter, setFilter] = useState<Filter>('all');
  const shown = list.slice().reverse().filter((r) => filter === 'all' || (filter === 'happy' ? r.stars >= 2 : r.stars < 2));
  const maxBar = Math.max(1, ...sum.byStars);

  return (
    <div className="rm-reviews">
      <div className="rv-top">
        <div className="rv-score">
          <p className="rv-avg"><strong>{sum.count ? sum.avg.toFixed(1) : '–'}</strong><span>/ 3</span></p>
          <Stars n={sum.avg} big />
          <p className="muted">{sum.count} {sum.count === 1 ? 'review' : 'reviews'}</p>
        </div>
        <div className="rv-bars">
          <p className="rv-line">{ratingLine(sum)}</p>
          <ul aria-label="Reviews by stars">
            {[3, 2, 1, 0].map((n) => (
              <li key={n}>
                <span className="rv-bar-l">{n ? '★'.repeat(n) : 'Left'}<span className="vh">{n ? ` ${n} stars` : ' (walked out or 0 stars)'}</span></span>
                <span className="rv-bar" aria-hidden="true"><span style={{ width: `${(sum.byStars[n] / maxBar) * 100}%` }} className={'s' + n} /></span>
                <span className="rv-bar-n">{sum.byStars[n]}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {list.length > 0 && (
        <div className="chips rv-filter" role="radiogroup" aria-label="Show reviews">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} className={'chip' + (filter === f.id ? ' on' : '')} onClick={() => setFilter(f.id)}>{f.label}</button>
          ))}
        </div>
      )}

      {!list.length ? (
        <div className="rm-empty">
          <div className="rm-empty-faces" aria-hidden="true">
            <Customer look={{ skin: '#E8B48F', hair: '#B23A2A', hairStyle: 3, shirt: '#3B6FB6' }} mood="waiting" size={64} />
            <Customer look={{ skin: '#7A4B2C', hair: '#2B2118', hairStyle: 2, shirt: '#E08A1E' }} mood="happy" size={64} />
          </div>
          <p><strong>No reviews yet!</strong></p>
          <p className="muted">Every customer you serve pins a note on this board. Make yummy pizzas to get ★★★.</p>
        </div>
      ) : !shown.length ? (
        <p className="rm-empty muted">No {filter} reviews. {filter === 'grumpy' ? 'Nice work! 🎉' : ''}</p>
      ) : (
        <ul className="rv-grid">
          {shown.map((r, i) => (
            <li key={`${r.at}-${i}`} className={'rv-card s' + r.stars} style={{ ['--tilt' as string]: `${((i * 37) % 5) - 2}deg` }}>
              <span className="rv-pin" aria-hidden="true" />
              <div className="rv-face" aria-hidden="true"><Customer look={r.look} mood={moodOf(r.stars)} size={56} /></div>
              <div className="rv-body">
                <p className="rv-name"><strong>{r.name}</strong> <Stars n={r.stars} /></p>
                <blockquote>“{r.text}”</blockquote>
                <p className="rv-when">{when(r)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
