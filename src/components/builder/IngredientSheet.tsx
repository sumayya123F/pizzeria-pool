import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { CATS, ING, type CategoryId } from '../../data/ingredients';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon, StaticPizza } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';
import '../drinks/pickers.css';
import { countsOf, stockLeft, TileFace, tileLabel } from './ToppingTile';

/**
 * "See all": every topping on one full-screen sheet, grouped by kind. Tapping one adds a portion,
 * just like tapping it in the tray, and the sheet stays open for more until you tap Done.
 */
export function IngredientSheet({ onClose }: { onClose: () => void }) {
  const { s, store } = usePizzaBuilder();
  const countBy = countsOf(s);
  const body = useRef<HTMLDivElement>(null);
  const dlg = useRef<HTMLDivElement>(null);
  const kinds = Object.keys(countBy).length;

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => dlg.current?.querySelector<HTMLElement>('.tile')?.focus(), 60);
    return () => { clearTimeout(t); document.body.style.overflow = prev; };
  }, []);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation(); // keep Ctrl+Z and friends from reaching the builder behind
    if (e.key === 'Escape' || e.key === 'Tab') trapFocus(e, onClose);
  };
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) onClose(); };
  const jump = (id: CategoryId) => {
    const h = body.current?.querySelector<HTMLElement>(`[data-sheet-cat="${id}"]`);
    if (h && body.current) body.current.scrollTo({ top: h.offsetTop - body.current.offsetTop - 8, behavior: store.reduced() ? 'auto' : 'smooth' });
  };

  return createPortal(
    <div className="dlg-bd ing-sheet-bd" onClick={onBackdrop}>
      <div ref={dlg} className="dlg dlg-pick ing-sheet" id="py-all-toppings" role="dialog" aria-modal="true" aria-labelledby="all-tops-title" aria-describedby="all-tops-sub" onKeyDown={onKey}>
        <div className="dlg-h pick-h">
          <div className="ing-sheet-pz" aria-hidden="true"><StaticPizza pizza={s.pizza} label="" /></div>
          <div className="pick-h-t">
            <h2 id="all-tops-title">All toppings</h2>
            <p className="muted pick-sub" id="all-tops-sub">
              Tap to add. {kinds ? `${kinds} topping${kinds === 1 ? '' : 's'} on your pizza.` : 'Tap as many as you like.'}
            </p>
          </div>
          <button type="button" className="icon-btn pick-x" aria-label="Close all toppings" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="ing-sheet-cats" role="group" aria-label="Jump to a kind of topping">
          {CATS.map((c) => (
            <button key={c.id} type="button" className="tray-cat" onClick={() => jump(c.id)}>{c.label}</button>
          ))}
        </div>
        <div className="pick-body" ref={body}>
          {CATS.map((c) => (
            <div key={c.id} role="group" aria-labelledby={`all-${c.id}`} className="ing-sheet-g">
              <h3 className="pick-gh" id={`all-${c.id}`} data-sheet-cat={c.id}>{c.label}</h3>
              <div className="ing-sheet-grid">
                {ING.filter((i) => i.cat === c.id).map((i) => {
                  const count = countBy[i.id] || 0;
                  const left = stockLeft(s, i.id, count);
                  return (
                    <button
                      key={i.id}
                      type="button"
                      className={'tile' + (left === 0 ? ' empty' : '') + (count ? ' picked' : '')}
                      data-ingredient={i.id}
                      aria-label={tileLabel(i, count, left)}
                      onClick={() => store.tapIngredient(i.id)}
                    >
                      <TileFace i={i} count={count} left={left} />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="pick-foot">
          <button type="button" className="btn btn-primary btn-lg" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
