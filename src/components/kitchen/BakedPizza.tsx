import { useEffect, useRef } from 'react';
import { CRUST_BY, shapeVM } from '../../data/ingredients';
import { bakeTint } from '../../game/kitchen';
import { pieceTf, sortByLayer } from '../../lib/scatter';
import type { Pizza } from '../../lib/types';
import { PizzaBase, Shape } from '../art';

/** Calls `cb(elapsedSeconds, dtSeconds)` every animation frame while `active`. */
export function useTicker(cb: (t: number, dt: number) => void, active: boolean) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    let t = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!document.hidden) {
        t += dt;
        ref.current(t, dt);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

/** The cut lines drawn over a pizza: each cut goes right through the middle. */
export function CutLines({ angles, r, fresh = -1 }: { angles: readonly number[]; r: number; fresh?: number }) {
  return (
    <g className="cuts" aria-hidden="true">
      {angles.map((a, i) => {
        const rad = (a * Math.PI) / 180;
        const x = Math.cos(rad) * r;
        const y = Math.sin(rad) * r;
        return (
          <g key={i} className={i === fresh ? 'cut fresh' : 'cut'}>
            <line x1={-x} y1={-y} x2={x} y2={y} stroke="rgba(60,30,10,.45)" strokeWidth="3.4" strokeLinecap="round" />
            <line x1={-x} y1={-y} x2={x} y2={y} stroke="rgba(255,240,210,.55)" strokeWidth="1" strokeLinecap="round" />
          </g>
        );
      })}
    </g>
  );
}

/** The layers of a baked, sliced pizza, centred on 0,0 in a -100..100 space (for use inside another SVG). */
export function PizzaLayers({ pizza, heat, cuts = [] }: { pizza: Pizza; heat: number | null; cuts?: readonly number[] }) {
  const r = CRUST_BY[pizza.crust].r;
  const tint = heat === null ? null : bakeTint(heat);
  return (
    <g>
      <PizzaBase pizza={pizza} highlight={false} />
      {sortByLayer(pizza.pieces).map((p) => <Shape key={p.id} v={shapeVM(p.ingredientId, pieceTf(p))} />)}
      {tint && <circle r={r} fill={tint.color} opacity={tint.opacity} style={{ mixBlendMode: 'multiply' }} />}
      {tint && heat !== null && heat > 60 && heat < 92 && <circle r={r - 1.5} fill="none" stroke="rgba(150,80,20,.35)" strokeWidth="4" />}
      <CutLines angles={cuts} r={r - 1} />
    </g>
  );
}

/** A pizza drawing with its oven colour (heat 0–100) and slices. */
export function BakedPizza({ pizza, heat, cuts = [], label, className }: { pizza: Pizza; heat: number | null; cuts?: readonly number[]; label: string; className?: string }) {
  return (
    <svg viewBox="-100 -100 200 200" role="img" aria-label={label} aria-hidden={label ? undefined : true} className={className}>
      <PizzaLayers pizza={pizza} heat={heat} cuts={cuts} />
    </svg>
  );
}
