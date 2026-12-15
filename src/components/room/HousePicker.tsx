import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { HOUSE_BY, TOWN } from '../../game/drive';
import { useAccount } from '../../state/account';
import { setMyHouse, useMyHouse } from '../../state/house';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
import { DriveMap } from '../drive/DriveMap';
import './room.css';

/** A little house with a heart in the window. */
export const HouseIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="house-ic">
    <path d="M3 11.5 12 3.5l9 8" fill="none" stroke="#B85A40" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M5.5 10.5V20a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5v-9.5L12 5z" fill="#FFD9A8" stroke="#8B5A2B" strokeWidth="1.4" strokeLinejoin="round" />
    <rect x="10" y="14" width="4" height="7.5" rx="1.2" fill="#8B5A2B" />
    <path d="M8.6 10.4c.6-.9 2-.6 2 .5 0 1-1.4 1.8-2 2.3-.6-.5-2-1.3-2-2.3 0-1.1 1.4-1.4 2-.5z" fill="#E63B2E" transform="translate(3.4 0)" />
  </svg>
);

/** The town map with every house a button, and the chosen one pinned. Scrolls sideways on small screens. */
export function HouseMap({ value, onPick }: { value: string; onPick: (id: string) => void }) {
  const h = HOUSE_BY[value];
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // open with the chosen house (or the middle of town) in view
    const el = scroller.current;
    if (!el) return;
    const at = HOUSE_BY[value] ? { x: HOUSE_BY[value].cx, y: HOUSE_BY[value].cy } : { x: TOWN.w / 2, y: TOWN.h / 2 };
    el.scrollLeft = (at.x / TOWN.w) * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = (at.y / TOWN.h) * el.scrollHeight - el.clientHeight / 2;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="hp-map">
      <div className="hp-scroll" ref={scroller}><DriveMap houseId={value || undefined} onPickHouse={onPick} size={760} /></div>
      <p className="hp-pick" aria-live="polite">{h ? <>🏠 <strong>{h.label}</strong></> : 'Tap a house on the map (slide it around to see the whole town).'}</p>
    </div>
  );
}

/** "Choose your house": pick a house on the town map and move in. */
export function HousePickerDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const current = useMyHouse();
  const signedIn = !!useAccount().session;
  const [id, setId] = useState(current);
  const ok = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>('h2')?.focus(); }, []);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => { e.stopPropagation(); if (e.key === 'Escape') onClose(); else trapFocus(e, onClose); };
  const pick = (h: string) => { setId(h); requestAnimationFrame(() => ok.current?.scrollIntoView({ block: 'nearest' })); };
  return createPortal(
    <div className="dlg-bd hp-bd" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg hp-dlg" ref={box} role="dialog" aria-modal="true" aria-labelledby="hp-h" onKeyDown={onKey}>
        <div className="dlg-h">
          <div>
            <p className="eyebrow">{current ? 'Moving house' : 'Welcome to Slice Street'}</p>
            <h2 id="hp-h" tabIndex={-1}>Choose your house</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
        </div>
        <p className="muted hp-why">
          Your room is in your house: your reviews, photos, menu, challenges and friends.{' '}
          {signedIn ? 'It’s saved with your account.' : 'You’re not signed in, so you choose it each time you open the game.'}
        </p>
        <HouseMap value={id} onPick={pick} />
        <div className="hp-acts">
          <button ref={ok} type="button" className="btn btn-primary btn-lg" disabled={!id} onClick={() => { setMyHouse(id); onDone(id); }}>
            {id && id === current ? 'Stay here' : 'Move in here'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** "🏠 My house" on the title screen: your room is in there. Asks which house first if you haven't chosen. */
export function MyHouseButton({ size = 'lg', className, children }: { size?: 'sm' | 'lg'; className?: string; children?: ReactNode }) {
  const { store } = usePizzaBuilder();
  const house = useMyHouse();
  const [choose, setChoose] = useState(false);
  return (
    <>
      <button type="button" className={className ?? `btn room-btn btn-${size}`} onClick={() => (house ? store.openRoom('hub') : setChoose(true))} aria-haspopup="dialog">
        {children ?? <><HouseIcon size={size === 'lg' ? 28 : 22} /> My house</>}
      </button>
      {choose && <HousePickerDialog onClose={() => setChoose(false)} onDone={() => { setChoose(false); store.openRoom('hub'); }} />}
    </>
  );
}
