// The 📱 button that opens Slice Maps, the phone's maps app (title screen, your house). The app itself is
// fetched the first time it opens.

import { lazy, Suspense, useRef, useState } from 'react';
import type { PhoneApp, SliceMapsProps } from './SliceMaps';
import './hud.css';

/** Slice Maps, fetched on first use. */
export const LazySliceMaps = lazy(() => import('./SliceMaps'));

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Slice Maps over everything, while `open`. */
export function SliceMapsLayer(p: SliceMapsProps) {
  return <Suspense fallback={null}><LazySliceMaps reducedMotion={reducedMotion()} {...p} /></Suspense>;
}

export function PhoneButton({ className = 'btn btn-soft btn-sm', label = 'Maps', app }: { className?: string; label?: string; app?: PhoneApp }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} type="button" className={className + ' sm-open'} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <span className="sm-open-i" aria-hidden="true">📱</span> {label}
      </button>
      {open && <SliceMapsLayer app={app} onClose={() => { setOpen(false); requestAnimationFrame(() => btn.current?.focus()); }} />}
    </>
  );
}
