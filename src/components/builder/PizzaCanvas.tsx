import { CRUST_BY, SIZE_BY, shapeVM } from '../../data/ingredients';
import { describe } from '../../lib/combos';
import { bakeTint } from '../../game/kitchen';
import { CutLines } from '../kitchen/BakedPizza';
import { pieceTf, sortByLayer } from '../../lib/scatter';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { PizzaBase } from '../art';
import { DrinksButton } from '../drinks/DrinksPicker';
import { SidesButton } from '../drinks/SidesPicker';

export function PizzaCanvas() {
  const { s, store } = usePizzaBuilder();
  const pz = s.pizza;
  const pd = s.pdrag;
  const empty = pz.pieces.length === 0;
  const glow = !!(s.drag && s.drag.over && !s.drag.back);

  return (
    <div className="board-wrap">
      <div className="board">
        <svg id="py-pizza" className="pz" viewBox="-100 -100 200 200" role="img" aria-label={describe(pz)} style={{ width: `${SIZE_BY[pz.size].width}%` }}>
          <PizzaBase pizza={pz} sauceCls={s.spread ? 'spread-a' : 'spread-b'} />
          {empty && <circle className="dash" r="70" />}
          {sortByLayer(pz.pieces).map((p) => {
            const lifted = pd?.pid === p.id;
            const v = shapeVM(p.ingredientId, pieceTf(lifted ? { ...p, x: pd.x, y: pd.y } : p));
            return (
              <g key={p.id} transform={v.tf} className={'pg' + (lifted ? ' lift' + (pd.out ? ' out' : '') : '')} data-piece={p.ingredientId} onPointerDown={(e) => store.pieceDown(e, p)}>
                <g className="pc" style={{ animationDelay: `${p.delay || 0}ms` }}>
                  <path className="ev" d={v.ad} fill={v.af} stroke={v.as} />
                  {v.bd && <path className="ev" d={v.bd} fill={v.bf} />}
                </g>
              </g>
            );
          })}
          {s.shop?.bake && <circle r={CRUST_BY[pz.crust].r} fill={bakeTint(s.shop.bake.heat).color} opacity={bakeTint(s.shop.bake.heat).opacity} style={{ mixBlendMode: 'multiply', pointerEvents: 'none' }} />}
          {s.shop && s.shop.cuts.length > 0 && <CutLines angles={s.shop.cuts} r={CRUST_BY[pz.crust].r - 1} />}
          {glow && <circle className="glow" r={CRUST_BY[pz.crust].r + 3} />}
        </svg>
        {empty && (
          <div className="hint" aria-hidden="true">
            <span>Drag toppings here!</span>
            <span style={{ font: '700 14px Nunito, sans-serif' }}>or tap one to add it</span>
            {!s.hintSeen && (
              <svg className="hand" viewBox="0 0 24 24" fill="#fff" stroke="#2B2118" strokeWidth="1.3" strokeLinejoin="round">
                <path d="M9 11V4.5a1.8 1.8 0 0 1 3.6 0V10l.4-1.2a1.8 1.8 0 0 1 3.4 0v1.6a1.8 1.8 0 0 1 3.4.4V15a7 7 0 0 1-7 7h-1.4a6 6 0 0 1-4.8-2.4L3.4 15.4a1.8 1.8 0 0 1 2.8-2.3L9 15.5z" />
              </svg>
            )}
          </div>
        )}
      </div>
      {pd && (
        <div className={'trash' + (pd.out ? ' hot' : '')} aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
          <span>{pd.out ? 'Let go to remove this portion' : 'Drag off the pizza to remove'}</span>
        </div>
      )}
    </div>
  );
}

export function PizzaTools() {
  const { s, store } = usePizzaBuilder();
  return (
    <div className="tools" role="toolbar" aria-label="Pizza tools">
      <DrinksButton />
      <SidesButton />
      <button type="button" className="btn btn-soft btn-sm" onClick={store.undo} disabled={!s.past.length} aria-keyshortcuts="Control+Z Meta+Z">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5" /><path d="M4 9h11a5 5 0 0 1 0 10h-3" /></svg>
        Undo
      </button>
      <button type="button" className="btn btn-soft btn-sm" onClick={store.redo} disabled={!s.future.length} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 14l5-5-5-5" /><path d="M20 9H9a5 5 0 0 0 0 10h3" /></svg>
        Redo
      </button>
      <button type="button" className="btn btn-soft btn-sm" onClick={store.surprise}>Surprise Me 🎲</button>
      <button type="button" className="btn btn-soft btn-sm" onClick={store.openPhoto} aria-haspopup="dialog">📸 Photo</button>
      {s.confirmClear ? (
        <span className="confirm" role="group" aria-label="Confirm clear">
          Clear the whole pizza?
          <button type="button" className="btn btn-primary btn-sm" onClick={store.clearPizza}>Yes, clear</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => store.setState({ confirmClear: false })}>Keep it</button>
        </span>
      ) : (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => store.setState({ confirmClear: true })} disabled={!s.pizza.pieces.length}>Clear pizza</button>
      )}
      <button type="button" className="btn btn-ghost btn-sm" aria-pressed={s.soundOn} onClick={store.toggleSound}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9h4l5-4v14l-5-4H4z" />
          {s.soundOn ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}
        </svg>
        {s.soundOn ? 'Sound on' : 'Sound off'}
      </button>
    </div>
  );
}
