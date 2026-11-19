import { CHEESES, CRUSTS, SAUCES, SIZES } from '../../data/ingredients';
import { fmt } from '../../lib/svg';
import type { Pizza } from '../../lib/types';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';

type Key = 'size' | 'crust' | 'sauce' | 'cheese';
interface Opt { id: string; label: string; price?: number; color?: string }

export function BaseOptions() {
  const { s, store } = usePizzaBuilder();
  const group = (key: Key, title: string, list: Opt[], price?: (o: Opt) => string) => (
    <div role="group" aria-labelledby={`g-${key}`}>
      <span className="grp-l" id={`g-${key}`}>{title}</span>
      <div className="chips">
        {list.map((o) => {
          const on = s.pizza[key] === o.id;
          return (
            <button key={o.id} type="button" className={'chip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => store.setBase(key, o.id as Pizza[Key])}>
              {o.color && <span className="sw" style={{ background: o.color }} aria-hidden="true" />}
              {o.label}
              {price && price(o) && <> <span className="chip-p">{price(o)}</span></>}
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <div className="panel base" id="py-base" tabIndex={-1} role="region" aria-label="Base options">
      {group('size', 'Size', SIZES, (o) => fmt(o.price!))}
      {group('crust', 'Crust', CRUSTS, (o) => '+' + fmt(o.price!))}
      {group('sauce', 'Sauce', SAUCES)}
      {group('cheese', 'Cheese', CHEESES, (o) => (o.price ? '+' + fmt(o.price) : ''))}
    </div>
  );
}
