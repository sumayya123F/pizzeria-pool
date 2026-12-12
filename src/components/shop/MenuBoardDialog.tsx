import { useEffect, useRef, type KeyboardEvent } from 'react';
import { CloseIcon } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';

export interface MenuLine { name: string; price: string; tops: string[]; tag?: string }

/** The counter menu board, up close: every pizza with what's on it and the price. */
export function MenuBoardDialog({ items, onClose, onWrite }: { items: MenuLine[]; onClose: () => void; onWrite?: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => prev?.focus?.();
  }, []);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, onClose);
  const groups: [string, MenuLine[]][] = [
    ['Today’s special', items.filter((i) => i.tag === 'Today’s special')],
    ['Your pizzas', items.filter((i) => i.tag === 'Your pizza')],
    ['Our pizzas', items.filter((i) => i.tag !== 'Today’s special' && i.tag !== 'Your pizza')],
  ];
  return (
    <div className="dlg-bd" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg menu-dlg" role="dialog" aria-modal="true" aria-labelledby="menu-h" onKeyDown={onKey}>
        <div className="dlg-h">
          <h2 id="menu-h">🍕 Menu board</h2>
          <button ref={close} type="button" className="icon-btn" aria-label="Close the menu" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="menu-body">
          {groups.map(([title, list]) => (
            <section key={title} className="menu-sec" aria-label={title}>
              <h3>{title}</h3>
              {list.length ? (
                <ul className="menu-list">
                  {list.map((it) => (
                    <li key={it.name}>
                      <strong>{it.name}{it.tag === 'New!' ? ' ✨' : ''}</strong>
                      <span className="menu-price">{it.price}</span>
                      <span className="menu-tops">{it.tops.length ? it.tops.join(' · ') : 'cheese and tomato'}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">You haven’t written any pizzas yet. {onWrite ? '' : 'Go to the Room to write your own menu!'}</p>
              )}
              {title === 'Your pizzas' && onWrite && <button type="button" className="btn btn-soft btn-sm" style={{ marginTop: 10 }} onClick={onWrite}>✏️ Write a new pizza</button>}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
