import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { RoomTab } from '../../state/store';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
import { homeWarning } from './home';
import './room.css';

/** A little wooden door. */
export const DoorIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="door-ic">
    <rect x="5" y="2" width="14" height="20" rx="2" fill="#8B5A2B" stroke="#5A3A1C" strokeWidth="1.4" />
    <rect x="7.5" y="4.5" width="9" height="6" rx="1" fill="#A0652A" />
    <rect x="7.5" y="12.5" width="9" height="7" rx="1" fill="#A0652A" />
    <circle cx="16" cy="12" r="1.3" fill="#FFC94A" />
  </svg>
);

/**
 * “🚪 Room”: opens the shop's back room (reviews, market, photos, your menu, challenges…).
 * Put it anywhere inside the StoreContext; the RoomHub itself is mounted once per app.
 */
export function RoomButton({ size = 'sm', tab = 'hub', className = '', label = 'Room' }: { size?: 'sm' | 'lg'; tab?: RoomTab; className?: string; label?: string }) {
  const { store } = usePizzaBuilder();
  return (
    <button type="button" className={`btn room-btn btn-${size} ${className}`.trim()} onClick={() => store.openRoom(tab)} aria-haspopup="dialog">
      <DoorIcon size={size === 'lg' ? 28 : 22} /> {label}
    </button>
  );
}

/** “↩ Title”: back to the title screen (or the top of the website). Asks first if a customer is waiting. */
export function HomeButton({ className = 'btn btn-soft btn-sm', label = 'Title screen' }: { className?: string; label?: string }) {
  const { s, store } = usePizzaBuilder();
  const [ask, setAsk] = useState<string | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const go = () => {
    const warn = homeWarning(s);
    if (warn) setAsk(warn);
    else store.goHome();
  };
  return (
    <>
      <button ref={btn} type="button" className={className + ' home-btn'} onClick={go}>
        <span aria-hidden="true">↩</span> {label}
      </button>
      {ask && <HomeConfirm text={ask} onStay={() => { setAsk(null); btn.current?.focus(); }} onGo={() => { setAsk(null); store.goHome(); }} />}
    </>
  );
}

function HomeConfirm({ text, onStay, onGo }: { text: string; onStay: () => void; onGo: () => void }) {
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => { stay.current?.focus(); }, []);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => { e.stopPropagation(); trapFocus(e, onStay); };
  return createPortal(
    <div className="dlg-bd home-bd" onClick={(e) => { if (e.target === e.currentTarget) onStay(); }}>
      <div className="dlg home-dlg" role="alertdialog" aria-modal="true" aria-labelledby="home-h" aria-describedby="home-p" onKeyDown={onKey}>
        <div className="home-art" aria-hidden="true">↩</div>
        <h2 id="home-h">Back to the title screen?</h2>
        <p id="home-p">{text}</p>
        <div className="home-acts">
          <button ref={stay} type="button" className="btn btn-primary btn-lg" onClick={onStay}>Keep playing</button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={onGo}>↩ Title screen</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
