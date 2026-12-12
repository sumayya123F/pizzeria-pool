import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { bakeResult, OVEN_GOLD, OVEN_SECONDS } from '../../game/kitchen';
import type { Sfx } from '../../lib/sound';
import type { Pizza } from '../../lib/types';
import { trapFocus } from '../checkout/ReviewDialog';
import { BakedPizza, useTicker } from './BakedPizza';
import './kitchen.css';

/**
 * The oven: the pizza bakes and the heat gauge rises. Take it out when the needle is in the golden zone.
 * `slow` stretches the bake (a power cut), `zone` widens the golden window (the pizza peel).
 */
export function OvenGame({ pizza, slow = 1, zone = 0, dark = false, sfx, onDone, title = 'Into the oven!' }: {
  pizza: Pizza; slow?: number; zone?: number; dark?: boolean; sfx?: (s: Sfx) => void; onDone: (heat: number) => void; title?: string;
}) {
  const [heat, setHeat] = useState(0);
  const [out, setOut] = useState<number | null>(null);
  const warned = useRef({ gold: false, hot: false });
  const btn = useRef<HTMLButtonElement>(null);
  const gold = 7 + zone;
  // the heat climbs a little unevenly, like a real wood fire (more so in a power cut)
  useTicker((t) => {
    if (out !== null) return;
    const base = (t / (OVEN_SECONDS * slow)) * 100;
    const wobble = slow > 1 ? Math.sin(t * 2.3) * 3 : Math.sin(t * 1.7) * 1.2;
    const h = Math.max(0, Math.min(100, base + wobble));
    setHeat(h);
    if (!warned.current.gold && h >= OVEN_GOLD - gold) { warned.current.gold = true; sfx?.('timer'); }
    if (!warned.current.hot && h >= OVEN_GOLD + gold + 4) { warned.current.hot = true; sfx?.('alarm'); }
    if (h >= 100) take(100);
  }, out === null);
  useEffect(() => { btn.current?.focus(); }, []);

  function take(h = heat) {
    if (out !== null) return;
    setOut(h);
    sfx?.('whoosh');
    setTimeout(() => onDone(h), 1300);
  }
  const res = out === null ? null : bakeResult(out, zone);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, () => take());
  const pct = (v: number) => `${Math.max(0, Math.min(100, v))}%`;

  return (
    <div className="dlg-bd kt-bd">
      <div className={'dlg kt-dlg' + (dark ? ' kt-dark' : '')} role="dialog" aria-modal="true" aria-labelledby="oven-h" onKeyDown={onKey}>
        <h2 id="oven-h" className="kt-h">{title}</h2>
        <p className="kt-sub">Take it out when the needle is in the <strong>golden zone</strong>.</p>
        <div className={'kt-oven' + (out !== null ? ' open' : '')} aria-hidden="true">
          <svg className="oven-bricks" viewBox="0 0 300 220">
            <path d="M10 220V110a140 100 0 0 1 280 0v110z" fill="#B5552E" />
            {[150, 175, 200].map((y) => <path key={y} d={`M10 ${y}h280`} stroke="#8E3F1F" strokeWidth="3" />)}
            {[40, 90, 140, 190, 240].map((x, i) => <path key={x} d={`M${x + (i % 2) * 20} 150v25M${x + 10} 175v25`} stroke="#8E3F1F" strokeWidth="3" />)}
            <path d="M60 220V128a90 70 0 0 1 180 0v92z" fill="#2B1810" />
            <g className="flames">
              <path d="M70 218c6-26 16-18 18-40 10 22 18 16 16 40z" fill="#FF8A2A" />
              <path d="M200 218c6-22 14-14 16-34 10 18 16 14 14 34z" fill="#FFC94A" />
              <path d="M222 218c4-16 10-10 12-26 7 14 12 10 10 26z" fill="#FF8A2A" />
            </g>
          </svg>
          <div className="oven-ledge" />
          {/* your hands on the pizza peel: slide it in, and pull it back out */}
          <svg className="oven-peel" viewBox="0 0 300 300">
            <ellipse cx="150" cy="171" rx="66" ry="60" fill="#D9A066" stroke="#B8783A" strokeWidth="3" />
            <path d="M136 226q14 8 28 0l-6 14h-16z" fill="#C4883F" />
            <rect x="144" y="236" width="12" height="80" rx="4" fill="#A0652A" />
            <path d="M-10 320l124-62 16 18-100 52z" fill="#FFFFFF" stroke="#E4DCCF" strokeWidth="2" />
            <ellipse cx="146" cy="262" rx="16" ry="12" fill="#E8B48F" />
            <path d="M310 330l-142-48-10 18 112 44z" fill="#FFFFFF" stroke="#E4DCCF" strokeWidth="2" />
            <ellipse cx="156" cy="290" rx="16" ry="12" fill="#E8B48F" />
          </svg>
          <div className="oven-pizza" style={{ transform: out !== null ? 'translateY(79%)' : undefined }}>
            <BakedPizza pizza={pizza} heat={heat} label="" />
          </div>
          <div className="oven-glow" style={{ opacity: 0.25 + heat / 160 }} />
        </div>
        <div className="gauge" role="meter" aria-label="Oven heat" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(heat)} aria-valuetext={res ? res.verdict : heat < OVEN_GOLD - gold ? 'Not ready yet' : heat <= OVEN_GOLD + gold ? 'Golden: take it out now!' : 'Burning!'}>
          <span className="gauge-gold" style={{ left: pct(OVEN_GOLD - gold), width: pct(gold * 2) }} />
          <span className="gauge-burn" style={{ left: pct(OVEN_GOLD + gold + 12) }} />
          <span className="gauge-needle" style={{ left: pct(heat) }} />
          <span className="gauge-l raw">Raw</span><span className="gauge-l gold" style={{ left: pct(OVEN_GOLD) }}>Golden</span><span className="gauge-l burnt">Burnt</span>
        </div>
        <p className={'kt-verdict' + (res ? (res.perfect ? ' good' : res.penalty === 2 ? ' bad' : ' meh') : '')} aria-live="polite">
          {res ? res.verdict : heat >= OVEN_GOLD - gold && heat <= OVEN_GOLD + gold ? 'Golden! Take it out!' : ' '}
        </p>
        <button ref={btn} type="button" className="btn btn-primary btn-lg kt-go" onClick={() => take()} disabled={out !== null}>
          🧤 Take it out!
        </button>
        <p className="kt-keys">Tap the button, or press Space or Enter.</p>
      </div>
    </div>
  );
}
