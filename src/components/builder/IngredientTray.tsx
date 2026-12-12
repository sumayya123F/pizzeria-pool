import { useCallback, useEffect, useRef, useState } from 'react';
import { CATS, ING, type CategoryId } from '../../data/ingredients';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { DrinksButton } from '../drinks/DrinksPicker';
import { SidesButton } from '../drinks/SidesPicker';
import { IngredientSheet } from './IngredientSheet';
import { countsOf, stockLeft, TileFace, tileLabel } from './ToppingTile';
import './tray-phone.css';

const Chevron = ({ dir }: { dir: 'l' | 'r' }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dir === 'l' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
);

/**
 * The toppings. On a computer it's a tall list beside the pizza. On a phone it's a strip along the
 * bottom of the screen that scrolls sideways, with category buttons, ‹ › arrows and a "See all" sheet.
 */
export function IngredientTray() {
  const { s, store } = usePizzaBuilder();
  const countBy = countsOf(s);
  const scroller = useRef<HTMLDivElement>(null);
  const groups = useRef<Partial<Record<CategoryId, HTMLDivElement | null>>>({});
  const seeAll = useRef<HTMLButtonElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  const [cat, setCat] = useState<CategoryId>(CATS[0].id);
  const [sheet, setSheet] = useState(false);
  // in the shop game, toppings are done once the pizza goes in the oven
  const locked = !!s.shop && s.shop.step !== 'build';

  // Which ends of the strip can still scroll, and which category is showing at the left edge.
  const onScroll = useCallback(() => {
    const el = scroller.current;
    if (!el || el.scrollWidth <= el.clientWidth + 1) { setEdges({ start: true, end: true }); return; }
    const x = el.scrollLeft;
    setEdges({ start: x <= 4, end: x + el.clientWidth >= el.scrollWidth - 4 });
    const left = el.getBoundingClientRect().left;
    let now: CategoryId = CATS[0].id;
    for (const c of CATS) {
      const g = groups.current[c.id];
      if (g && g.getBoundingClientRect().left - left <= 24) now = c.id;
    }
    // at the very end, the last category may never reach the left edge
    if (x + el.clientWidth >= el.scrollWidth - 4) now = CATS[CATS.length - 1].id;
    setCat(now);
  }, []);

  useEffect(() => {
    onScroll();
    window.addEventListener('resize', onScroll);
    return () => window.removeEventListener('resize', onScroll);
  }, [onScroll]);

  // keep the lit-up category button in view
  const catRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = catRow.current;
    const chip = row?.querySelector<HTMLElement>('.tray-cat.on');
    if (!row || !chip || !row.clientWidth) return;
    const r = row.getBoundingClientRect();
    const c = chip.getBoundingClientRect();
    row.scrollTo({ left: row.scrollLeft + c.left - r.left - (r.width - c.width) / 2, behavior: 'auto' });
  }, [cat]);

  const behavior = (): ScrollBehavior => (store.reduced() ? 'auto' : 'smooth');
  const page = (dir: 1 | -1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: dir * Math.max(120, el.clientWidth * 0.8), behavior: behavior() });
  };
  const jump = (id: CategoryId) => {
    const el = scroller.current;
    const g = groups.current[id];
    if (!el || !g) return;
    setCat(id);
    el.scrollTo({ left: el.scrollLeft + g.getBoundingClientRect().left - el.getBoundingClientRect().left - 8, behavior: behavior() });
  };
  const closeSheet = useCallback(() => {
    setSheet(false);
    setTimeout(() => seeAll.current?.focus(), 30);
  }, []);

  return (
    <div className={'panel tray' + (locked ? ' locked' : '')} id="py-tray" tabIndex={-1} role="region" aria-label="Ingredient tray">
      {locked && (
        <div className="tray-locked">
          <p>The pizza’s baked, so the toppings are done. You can still add:</p>
          <div className="tray-locked-b"><DrinksButton /><SidesButton /></div>
        </div>
      )}
      <div className="tray-bar">
        <div className="tray-cats" ref={catRow} role="group" aria-label="Jump to a kind of topping">
          {CATS.map((c) => (
            <button key={c.id} type="button" className={'tray-cat' + (cat === c.id ? ' on' : '')} aria-pressed={cat === c.id} onClick={() => jump(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        <button ref={seeAll} type="button" className="tray-all" aria-haspopup="dialog" onClick={() => setSheet(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="3" y="3" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="2" />
            <rect x="3" y="13.5" width="7.5" height="7.5" rx="2" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" />
          </svg>
          See all
        </button>
      </div>
      <div className={'tray-strip' + (edges.start ? ' at-start' : '') + (edges.end ? ' at-end' : '')}>
        <button type="button" className="tray-arrow prev" aria-label="Scroll toppings back" tabIndex={-1} onClick={() => page(-1)} disabled={edges.start}>
          <Chevron dir="l" />
        </button>
        <div className="tray-scroll" ref={scroller} onScroll={onScroll}>
          {CATS.map((c) => (
            <div className="tray-group" role="group" aria-label={c.label} key={c.id} data-cat={c.id} ref={(el) => { groups.current[c.id] = el; }}>
              <h3 className="tray-h">{c.label}</h3>
              <div className="tray-grid">
                {ING.filter((i) => i.cat === c.id).map((i) => {
                  const count = countBy[i.id] || 0;
                  const left = stockLeft(s, i.id, count);
                  return (
                    <button
                      key={i.id}
                      type="button"
                      className={'tile' + (left === 0 ? ' empty' : '')}
                      data-ingredient={i.id}
                      aria-label={tileLabel(i, count, left)}
                      onPointerDown={(e) => store.tileDown(e, i.id)}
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
        <button type="button" className="tray-arrow next" aria-label="Scroll toppings on" tabIndex={-1} onClick={() => page(1)} disabled={edges.end}>
          <Chevron dir="r" />
        </button>
      </div>
      {sheet && <IngredientSheet onClose={closeSheet} />}
    </div>
  );
}
