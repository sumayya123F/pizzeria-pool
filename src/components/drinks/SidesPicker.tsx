import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { SIDE_GROUPS, SIDES, type Side } from '../../data/sides';
import { sideSupply, supplyUse } from '../../game/market';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { CloseIcon } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';
import { PickTile, totalOf } from './PickTile';

/** Little drawings of each side and sauce pot. */
export function SideIcon({ side, size = 56 }: { side: Side; size?: number }) {
  const art: Record<string, JSX.Element> = {
    wedges: <><path d="M6 36h36l-4 8H10z" fill="#C42F20" /><g fill="#E8A94A" stroke="#B9782A" strokeWidth="1"><path d="M10 34c0-14 6-22 8-22s3 10 1 22z" /><path d="M18 34c0-16 7-24 9-24s2 12 0 24z" /><path d="M27 34c1-14 7-20 9-20s1 10-2 20z" /><path d="M34 34c2-10 6-14 7-14s0 8-3 14z" /></g></>,
    bread: <><g transform="rotate(-10 24 26)"><rect x="8" y="16" width="14" height="22" rx="4" fill="#E8B45A" /><rect x="18" y="14" width="14" height="22" rx="4" fill="#F0C46A" /><rect x="28" y="16" width="12" height="20" rx="4" fill="#E8B45A" /></g><g fill="#2F8F46"><circle cx="16" cy="24" r="1.4" /><circle cx="26" cy="22" r="1.4" /><circle cx="34" cy="26" r="1.4" /></g></>,
    wings: <><g fill="#B5552E" stroke="#8E3F1F" strokeWidth="1.2"><path d="M8 30c4-10 14-12 18-6s-4 14-12 12c-4-1-7-3-6-6z" /><path d="M22 18c6-8 16-6 18 0s-6 12-12 10-8-6-6-10z" /></g><path d="M14 34l-6 6M34 24l6 2" stroke="#F3EEDD" strokeWidth="3" strokeLinecap="round" /></>,
    sticks: <><g transform="rotate(-20 24 24)"><rect x="8" y="14" width="30" height="7" rx="3.5" fill="#E8A94A" /><rect x="10" y="23" width="30" height="7" rx="3.5" fill="#D9963A" /><rect x="6" y="32" width="30" height="7" rx="3.5" fill="#E8A94A" /></g><path d="M38 18h4M40 27h4" stroke="#FFF7DE" strokeWidth="3" strokeLinecap="round" /></>,
    knots: <><ellipse cx="24" cy="38" rx="19" ry="5" fill="#E9DCC6" />{[[14, 28], [26, 24], [34, 32], [20, 35]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}><path d="M-7 0c0-6 8-6 7 0s-8 6-7 0zM0 0c1-6 8-6 7 0s-6 5-7 0" fill="#E8B45A" stroke="#B9782A" strokeWidth="1.2" /><circle cx="-2" cy="-2" r=".9" fill="#2F8F46" /><circle cx="3" cy="1" r=".9" fill="#2F8F46" /></g>)}</>,
    salad: <><path d="M5 24h38a19 16 0 0 1-38 0z" fill="#FFFFFF" stroke="#D8CFC2" strokeWidth="1.5" /><g fill="#5DAA3E"><path d="M10 24c2-9 8-11 12-6-4-1-7 1-12 6z" /><path d="M20 23c3-10 12-11 15-4-5-2-9 0-15 4z" /><path d="M30 24c3-7 9-8 11-3-4-1-6 0-11 3z" /></g><rect x="14" y="17" width="5" height="5" rx="1" fill="#E8C36A" transform="rotate(14 16 19)" /><rect x="27" y="15" width="5" height="5" rx="1" fill="#E8C36A" transform="rotate(-12 29 17)" /><path d="M22 20l4 2M33 20l3-1" stroke="#F6EBD0" strokeWidth="2.5" strokeLinecap="round" /></>,
    cannoli: <><ellipse cx="24" cy="40" rx="19" ry="4" fill="#E9DCC6" />{[[-12, 0], [12, 0]].map(([dy], i) => <g key={i} transform={`translate(24 ${27 + dy * 0.5}) rotate(${i ? -16 : 16})`}><rect x="-15" y="-6" width="30" height="12" rx="6" fill="#D9963A" stroke="#A86A26" strokeWidth="1.2" /><path d="M-9-6v12M-3-6v12M3-6v12M9-6v12" stroke="#B9782A" strokeWidth="1" opacity=".6" /><ellipse cx="-15" cy="0" rx="3.4" ry="5.6" fill="#FFF8E8" /><ellipse cx="15" cy="0" rx="3.4" ry="5.6" fill="#FFF8E8" /><circle cx="-16" cy="-1" r="1" fill="#2F8F46" /><circle cx="16" cy="1" r="1" fill="#6B3A1E" /></g>)}</>,
    tiramisu: <><path d="M10 14h28l-3 28H13z" fill="rgba(240,240,240,.85)" stroke="#D8CFC2" strokeWidth="1.3" /><path d="M11.4 26h25.2l-.9 7H12.3z" fill="#E9D7B4" /><path d="M12.3 33h23.4l-.8 8H13z" fill="#8A5A3A" /><path d="M10.6 20h26.8l-.8 6H11.4z" fill="#F7EFDC" /><path d="M10 14h28l-.5 6H10.6z" fill="#6B3A1E" /><circle cx="19" cy="16.5" r="1" fill="#4A2814" /><circle cx="28" cy="17" r="1.1" fill="#4A2814" /></>,
    dip: <><ellipse cx="24" cy="34" rx="16" ry="6" fill="#E9DCC6" /><path d="M8 22h32v12a16 6 0 0 1-32 0z" fill="#fff" stroke="#D8CFC2" strokeWidth="1.5" /><ellipse cx="24" cy="22" rx="16" ry="5" fill={side.color} /><ellipse cx="20" cy="21" rx="4" ry="1.5" fill="rgba(255,255,255,.35)" /></>,
  };
  return <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="drink-ic">{art[side.kind]}</svg>;
}

/** The list of sides and extra sauces that opens from the Sides button. Tap one to add it, "−" to take one away, Done to close. */
export function SidesPicker() {
  const { s, store } = usePizzaBuilder();
  // After a side's prep mini-game, you're back in the picker: put focus back on the side you made.
  const lastPrep = useRef<string | null>(null);
  useEffect(() => {
    if (s.prep) { lastPrep.current = s.prep; return; }
    const id = lastPrep.current;
    lastPrep.current = null;
    if (id && s.sidesOpen) setTimeout(() => document.querySelector<HTMLElement>(`#py-sides [data-side="${id}"]`)?.focus(), 30);
  }, [s.prep, s.sidesOpen]);
  if (!s.sidesOpen) return null;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.closeSides);
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closeSides(); };
  const total = totalOf(s.pizza.sides);

  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg dlg-drinks dlg-pick" id="py-sides" role="dialog" aria-modal="true" aria-labelledby="sides-title" aria-describedby="sides-sub" onKeyDown={onKey}>
        <div className="dlg-h pick-h">
          <div className="pick-h-t">
            <h2 id="sides-title">Sides &amp; extra sauces</h2>
            <p className="muted pick-sub" id="sides-sub">Tap to add one. Tap − to take one away. Tap Done when you’re finished.</p>
          </div>
          <button type="button" className="icon-btn pick-x" aria-label="Close sides" onClick={store.closeSides}><CloseIcon /></button>
        </div>
        <div className="drinks-body pick-body">
          {SIDE_GROUPS.map((g) => (
            <div key={g} role="group" aria-labelledby={`sg-${g}`}>
              <h3 className="tray-h pick-gh" id={`sg-${g}`}>{g}</h3>
              <div className="drink-grid">
                {SIDES.filter((d) => d.group === g).map((d) => {
                  const n = s.pizza.sides[d.id] ?? 0;
                  const sup = sideSupply(d.id);
                  const left = s.shop && sup ? Math.max(0, s.supplies[sup] - supplyUse(s.pizza.sides, s.pizza.drinks)[sup]) : null;
                  return (
                    <PickTile key={d.id} kind="side" id={d.id} name={d.name} size={d.size} price={d.price} n={n} left={left}
                      icon={<SideIcon side={d} />} onAdd={() => store.pickSide(d.id)} onRemove={() => store.setSide(d.id, n - 1)} />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="drinks-foot pick-foot">
          <button type="button" className="btn btn-primary btn-lg" onClick={store.closeSides}>
            Done{total ? ` · ${total} side${total === 1 ? '' : 's'}` : ''}
          </button>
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
