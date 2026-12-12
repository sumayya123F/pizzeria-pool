import { ICONS, type Ingredient } from '../../data/ingredients';
import { portionsOf } from '../../lib/pricing';
import { fmt } from '../../lib/svg';
import { MAX_PORTIONS, type BuilderState } from '../../state/store';
import { Shape } from '../art';

/** How many portions of each topping are on the pizza. */
export function countsOf(s: BuilderState) {
  const countBy: Record<string, number> = {};
  for (const p of portionsOf(s.pizza.pieces)) countBy[p.id] = p.count;
  return countBy;
}

/** What's left in the kitchen (shop game only; null on the website). */
export function stockLeft(s: BuilderState, id: string, count: number) {
  return s.shop ? Math.max(0, (s.stock[id] ?? 0) - count) : null;
}

export function tileLabel(i: Ingredient, count: number, left: number | null) {
  return `Add ${i.name}, ${fmt(i.price)}${count ? `, ${count} of ${MAX_PORTIONS} portions on pizza` : ''}${left !== null ? `, ${left} left in stock` : ''}`;
}

/** The inside of a topping tile: picture, name, price or stock, and the ×N badge. */
export function TileFace({ i, count, left }: { i: Ingredient; count: number; left: number | null }) {
  return (
    <>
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
    </>
  );
}
