import { useRef, type ReactNode } from 'react';
import { fmt } from '../../lib/svg';
import './pickers.css';

interface Props {
  /** 'drink' or 'side': sets the data-drink / data-side attribute on the tile */
  kind: 'drink' | 'side';
  id: string;
  name: string;
  size: string;
  price: number;
  /** how many are in the order */
  n: number;
  /** stock left in the shop game, or null */
  left: number | null;
  icon: ReactNode;
  onAdd: () => void;
  onRemove: () => void;
}

/** One drink or side in a picker: tap to add one, and a "−" to take one away once you have some. */
export function PickTile({ kind, id, name, size, price, n, left, icon, onAdd, onRemove }: Props) {
  const main = useRef<HTMLButtonElement>(null);
  const data = kind === 'drink' ? { 'data-drink': id } : { 'data-side': id };
  const remove = () => {
    // the "−" disappears when the last one goes, so keep focus on the tile
    if (n <= 1) main.current?.focus();
    onRemove();
  };
  return (
    <div className={'pick-cell' + (n ? ' picked' : '')}>
      <button
        ref={main}
        type="button"
        className="drink"
        {...data}
        aria-label={`Add ${name}, ${size}, ${fmt(price)}${n ? `, ${n} in your order` : ''}${left !== null ? `, ${left} left in stock` : ''}`}
        onClick={onAdd}
      >
        {icon}
        <span className="drink-n">{name}</span>
        <span className="drink-s">{size}</span>
        <span className="drink-p">{fmt(price)}</span>
        {left !== null && <span className={'tile-stock' + (left <= 1 ? ' low' : '')}>{left === 0 ? 'Out!' : `${left} left`}</span>}
        {n > 0 && <span className="tile-badge pick-badge" aria-hidden="true">×{n}</span>}
      </button>
      {n > 0 && (
        <button type="button" className="pick-minus" aria-label={`Take one ${name} away, ${n} in your order`} onClick={remove}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" /></svg>
        </button>
      )}
    </div>
  );
}

/** Total count in a drinks or sides record. */
export const totalOf = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
