import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { CRUST_BY } from '../../data/ingredients';
import { cutAngle, evenness, type SliceCount } from '../../game/kitchen';
import type { Sfx } from '../../lib/sound';
import type { Pizza } from '../../lib/types';
import { trapFocus } from '../checkout/ReviewDialog';
import { PizzaLayers, useTicker } from './BakedPizza';
import './kitchen.css';

const MAX_CUTS = 6;

/** Your hand holding the pizza wheel; it follows your finger while you swipe. */
function Cutter({ x, y, rolling }: { x: number; y: number; rolling: boolean }) {
  return (
    <g className={'cutter' + (rolling ? ' rolling' : '')} transform={`translate(${x} ${y})`} aria-hidden="true">
      <path d="M60 140L30 40l22-8 34 104z" fill="#FFFFFF" stroke="#E4DCCF" strokeWidth="2" />
      <path d="M4 6l26 30" stroke="#3E3A36" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="34" cy="40" rx="12" ry="10" fill="#E8B48F" />
      <g className="wheel"><circle r="11" fill="#D5DADF" stroke="#7A838C" strokeWidth="2.4" /><circle r="3" fill="#7A838C" /><path d="M-7 0h14M0 -7v14" stroke="#AAB2BA" strokeWidth="1.4" /></g>
    </g>
  );
}

/**
 * The cutting board: swipe straight through the middle of the pizza to cut it.
 * Without a swipe (keyboard, switch access), a guide line turns slowly and "Cut along the line" cuts there.
 */
export function SliceGame({ pizza, heat, wanted, sfx, onDone, reduced = false }: {
  pizza: Pizza; heat: number | null; wanted: SliceCount; sfx?: (s: Sfx) => void; onDone: (angles: number[]) => void; reduced?: boolean;
}) {
  const [cuts, setCuts] = useState<number[]>([]);
  const [trail, setTrail] = useState<null | { x1: number; y1: number; x2: number; y2: number }>(null);
  const [guide, setGuide] = useState(0);
  const [hint, setHint] = useState('');
  const svg = useRef<SVGSVGElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const cutBtn = useRef<HTMLButtonElement>(null);
  const r = CRUST_BY[pizza.crust].r;
  useTicker((t) => setGuide((t * (reduced ? 20 : 34)) % 180), true);
  useEffect(() => { cutBtn.current?.focus(); }, []);

  const toSvg = (e: PointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * 200 - 100, y: ((e.clientY - b.top) / b.height) * 200 - 100 };
  };
  const addCut = (deg: number) => {
    if (cuts.length >= MAX_CUTS) { setHint(`That’s ${MAX_CUTS * 2} slices already!`); return; }
    const a = Math.round(cutAngle(deg) * 10) / 10;
    if (cuts.some((c) => Math.abs(c - a) < 4 || Math.abs(c - a) > 176)) { setHint('You already cut there.'); return; }
    setCuts([...cuts, a]);
    setHint('');
    sfx?.('slice');
  };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toSvg(e);
    start.current = p;
    setTrail({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!start.current) return;
    const p = toSvg(e);
    setTrail({ x1: start.current.x, y1: start.current.y, x2: p.x, y2: p.y });
  };
  const up = (e: PointerEvent<SVGSVGElement>) => {
    const s = start.current;
    start.current = null;
    setTrail(null);
    if (!s) return;
    const p = toSvg(e);
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    const len = Math.hypot(dx, dy);
    if (len < 12) return; // a tap, not a swipe
    // distance from the pizza's centre to the swipe line
    const dist = Math.abs(dx * s.y - dy * s.x) / len;
    if (len < r * 0.9) { setHint('Swipe all the way across the pizza!'); return; }
    if (dist > r * 0.3) { setHint('Cut right through the middle!'); return; }
    addCut((Math.atan2(dy, dx) * 180) / Math.PI);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, () => onDone(cuts));
  const even = evenness(cuts);
  const n = cuts.length * 2;
  const rad = (guide * Math.PI) / 180;

  return (
    <div className="dlg-bd kt-bd">
      <div className="dlg kt-dlg" role="dialog" aria-modal="true" aria-labelledby="slice-h" onKeyDown={onKey}>
        <h2 id="slice-h" className="kt-h">Slice it! 🔪</h2>
        <p className="kt-sub">The customer wants <strong>{wanted === 4 ? '4 big slices' : `${wanted} slices`}</strong>. Swipe straight through the middle; each cut makes 2 slices.</p>
        <div className="board-cut">
          <svg ref={svg} viewBox="-100 -100 200 200" className="cut-svg" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = null; setTrail(null); }}>
            <circle r="98" fill="#B8783A" />
            <circle r="98" fill="none" stroke="#8B5A2B" strokeWidth="3" />
            <g transform="scale(.94)">
              <PizzaLayers pizza={pizza} heat={heat} cuts={cuts} />
            </g>
            {cuts.length < MAX_CUTS && <line x1={-Math.cos(rad) * 96} y1={-Math.sin(rad) * 96} x2={Math.cos(rad) * 96} y2={Math.sin(rad) * 96} className="cut-guide" />}
            {trail && <line x1={trail.x1} y1={trail.y1} x2={trail.x2} y2={trail.y2} className="cut-trail" />}
            <Cutter x={trail ? trail.x2 : 66} y={trail ? trail.y2 : 72} rolling={!!trail} />
          </svg>
        </div>
        <p className="kt-verdict" aria-live="polite">
          {hint || (n ? `${n} slices · ${even >= 0.7 ? 'nice and even' : even >= 0.35 ? 'a bit uneven' : 'very uneven'}` : 'No cuts yet')}
        </p>
        <div className="kt-row">
          <button ref={cutBtn} type="button" className="btn btn-soft btn-lg" onClick={() => addCut(guide)} disabled={cuts.length >= MAX_CUTS}>Cut along the line</button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => { setCuts(cuts.slice(0, -1)); sfx?.('tap'); }} disabled={!cuts.length}>Undo cut</button>
          <button type="button" className="btn btn-primary btn-lg" onClick={() => onDone(cuts)} disabled={!cuts.length}>Done: {n || 'no'} slices</button>
        </div>
      </div>
    </div>
  );
}
