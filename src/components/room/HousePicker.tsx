import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAccount } from '../../state/account';
import { useMyHouse } from '../../state/house';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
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

const HomesApp = lazy(() => import('../phone/HomesApp').then((m) => ({ default: m.HomesApp })));
const HouseWalk = lazy(() => import('../house/HouseWalk'));

/**
 * "Choose your house", the first time you go home: the Homes app from the phone, where every house says Free (your
 * first house costs nothing). Look at each one's front, floor plan and what's in it, look round it in 3D, then move in.
 * Moving again later costs money, in Homes on your phone.
 */
export function HousePickerDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const signedIn = !!useAccount().session;
  const [sel, setSel] = useState<string | null>(null);
  const [tour, setTour] = useState<string | null>(null);
  const [askBuy, setAskBuy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // focus the heading when it opens, and again on each page (the list, a house)
  useEffect(() => {
    if (tour) return;
    const t = setInterval(() => { const h = box.current?.querySelector<HTMLElement>('#hm-h'); if (h) { h.focus(); clearInterval(t); } }, 50);
    return () => clearInterval(t);
  }, [sel, tour]);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => { e.stopPropagation(); if (e.key === 'Escape') onClose(); else trapFocus(e, onClose); };
  if (tour) {
    const end = (buy: boolean) => { setTour(null); setAskBuy(buy); };
    return createPortal(
      <div className="hm-tour hp-tour">
        <Suspense fallback={<div className="hm-tour-wait">Opening the front door…</div>}>
          <HouseWalk houseId={tour} onSpot={() => end(false)} viewing={{ price: 'Free', buy: 'Move in here', onBuy: () => end(true), onClose: () => end(false) }} />
        </Suspense>
      </div>,
      document.body,
    );
  }
  return createPortal(
    <div className="dlg-bd hp-bd" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg hp-dlg" ref={box} role="dialog" aria-modal="true" aria-label="Choose your house" onKeyDown={onKey}>
        <Suspense fallback={<p className="hp-wait" role="status">Opening Homes…</p>}>
          <div className="hp-homes">
            <HomesApp
              onClose={onClose}
              closeLabel="Close"
              sel={sel}
              setSel={(id) => { setSel(id); setAskBuy(false); }}
              onTour={setTour}
              askBuy={askBuy}
              note={<>Your room is in your house: your reviews, photos, menu, challenges and friends. {signedIn ? 'It’s saved with your account.' : 'Sign in to keep it on every device.'}</>}
              onMoved={onDone}
            />
          </div>
        </Suspense>
      </div>
    </div>,
    document.body,
  );
}

/** "My house" on the title screen: your room is in there. Asks which house first if you haven't chosen. */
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
