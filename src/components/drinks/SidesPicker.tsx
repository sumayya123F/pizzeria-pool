import type { KeyboardEvent, MouseEvent } from 'react';
import { SIDE_GROUPS, SIDES, type Side } from '../../data/sides';
import { sideSupply, supplyUse } from '../../game/market';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';

/** Little drawings of each side and sauce pot. */
export function SideIcon({ side, size = 56 }: { side: Side; size?: number }) {
  const art: Record<string, JSX.Element> = {
    wedges: <><path d="M6 36h36l-4 8H10z" fill="#C42F20" /><g fill="#E8A94A" stroke="#B9782A" strokeWidth="1"><path d="M10 34c0-14 6-22 8-22s3 10 1 22z" /><path d="M18 34c0-16 7-24 9-24s2 12 0 24z" /><path d="M27 34c1-14 7-20 9-20s1 10-2 20z" /><path d="M34 34c2-10 6-14 7-14s0 8-3 14z" /></g></>,
    bread: <><g transform="rotate(-10 24 26)"><rect x="8" y="16" width="14" height="22" rx="4" fill="#E8B45A" /><rect x="18" y="14" width="14" height="22" rx="4" fill="#F0C46A" /><rect x="28" y="16" width="12" height="20" rx="4" fill="#E8B45A" /></g><g fill="#2F8F46"><circle cx="16" cy="24" r="1.4" /><circle cx="26" cy="22" r="1.4" /><circle cx="34" cy="26" r="1.4" /></g></>,
    wings: <><g fill="#B5552E" stroke="#8E3F1F" strokeWidth="1.2"><path d="M8 30c4-10 14-12 18-6s-4 14-12 12c-4-1-7-3-6-6z" /><path d="M22 18c6-8 16-6 18 0s-6 12-12 10-8-6-6-10z" /></g><path d="M14 34l-6 6M34 24l6 2" stroke="#F3EEDD" strokeWidth="3" strokeLinecap="round" /></>,
    sticks: <><g transform="rotate(-20 24 24)"><rect x="8" y="14" width="30" height="7" rx="3.5" fill="#E8A94A" /><rect x="10" y="23" width="30" height="7" rx="3.5" fill="#D9963A" /><rect x="6" y="32" width="30" height="7" rx="3.5" fill="#E8A94A" /></g><path d="M38 18h4M40 27h4" stroke="#FFF7DE" strokeWidth="3" strokeLinecap="round" /></>,
    dip: <><ellipse cx="24" cy="34" rx="16" ry="6" fill="#E9DCC6" /><path d="M8 22h32v12a16 6 0 0 1-32 0z" fill="#fff" stroke="#D8CFC2" strokeWidth="1.5" /><ellipse cx="24" cy="22" rx="16" ry="5" fill={side.color} /><ellipse cx="20" cy="21" rx="4" ry="1.5" fill="rgba(255,255,255,.35)" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="drink-ic">{art[side.kind]}</svg>;
}

/** The list of sides and extra sauces that opens from the Sides button. Tap one to add it. */
export function SidesPicker() {
  const { s, store } = usePizzaBuilder();
  if (!s.sidesOpen) return null;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.closeSides);
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closeSides(); };

  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg dlg-drinks" id="py-sides" role="dialog" aria-modal="true" aria-labelledby="sides-title" onKeyDown={onKey}>
        <div className="dlg-h">
          <div>
            <h2 id="sides-title">Sides &amp; extra sauces</h2>
            <p className="muted" style={{ fontSize: 14, marginTop: 4 }}>Tap as many as you like, then tap Done.</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close sides" onClick={store.closeSides}><CloseIcon /></button>
        </div>
        <div className="drinks-body">
          {SIDE_GROUPS.map((g) => (
            <div key={g} role="group" aria-labelledby={`sg-${g}`}>
              <h3 className="tray-h" id={`sg-${g}`}>{g}</h3>
              <div className="drink-grid">
                {SIDES.filter((d) => d.group === g).map((d) => {
                  const n = s.pizza.sides[d.id] ?? 0;
                  const sup = sideSupply(d.id);
                  const left = s.shop && sup ? Math.max(0, s.supplies[sup] - supplyUse(s.pizza.sides, s.pizza.drinks)[sup]) : null;
                  return (
                    <button key={d.id} type="button" className="drink" data-side={d.id} aria-label={`Add ${d.name}, ${d.size}, ${fmt(d.price)}${n ? `, ${n} already in your order` : ''}${left !== null ? `, ${left} left in stock` : ''}`} onClick={() => store.pickSide(d.id)}>
                      <SideIcon side={d} />
                      <span className="drink-n">{d.name}</span>
                      <span className="drink-s">{d.size}</span>
                      <span className="drink-p">{fmt(d.price)}</span>
                      {left !== null && <span className={'tile-stock' + (left <= 1 ? ' low' : '')}>{left === 0 ? 'Out!' : `${left} left`}</span>}
                      {n > 0 && <span className="tile-badge" aria-hidden="true">×{n}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="drinks-foot">
          <button type="button" className="btn btn-primary btn-lg" onClick={store.closeSides}>Done</button>
        </div>
      </div>
    </div>
  );
}

export function SidesButton({ full = false }: { full?: boolean }) {
  const { s, store } = usePizzaBuilder();
  const count = Object.values(s.pizza.sides).reduce((a, b) => a + b, 0);
  return (
    <button type="button" className={'btn btn-sides' + (full ? ' btn-lg' : ' btn-sm')} style={full ? { width: '100%' } : undefined} aria-haspopup="dialog" onClick={store.openSides}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 14h16l-2 6H6z" /><path d="M7 14c0-6 2-9 3-9s1 4 0 9M12 14c0-7 2-10 3-10s1 5 0 10M16 14c1-5 2-7 3-7" />
      </svg>
      Sides
      {count > 0 && <span className="drinks-count" aria-label={`${count} in order`}>{count}</span>}
    </button>
  );
}
