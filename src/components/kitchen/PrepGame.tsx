import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { prepQuality } from '../../game/kitchen';
import type { Side } from '../../data/sides';
import type { Sfx } from '../../lib/sound';
import { trapFocus } from '../checkout/ReviewDialog';
import { SideIcon } from '../drinks/SidesPicker';
import { useTicker } from './BakedPizza';
import './kitchen.css';

const TEXT = {
  tie: { title: 'Tie the garlic knots', how: 'Press when the dough is in the green zone. Tie 3 knots.', act: 'Tie!' },
  toss: { title: 'Toss the salad', how: 'Tap Toss as fast as you can before time runs out!', act: 'Toss!' },
  fill: { title: 'Fill the cannoli', how: 'Hold the button to pipe the cream. Let go between the lines.', act: 'Hold to fill' },
  layer: { title: 'Layer the tiramisu', how: 'Drop each layer when it lines up with the pot. 3 layers.', act: 'Drop!' },
} as const;

const TOSS_GOAL = 12;
const TOSS_SECONDS = 4;

/** A quick prep mini-game for a made-to-order side. Calls onDone with a 0–100 score, or null to give up. */
export function PrepGame({ side, sfx, onDone }: { side: Side; sfx?: (s: Sfx) => void; onDone: (score: number | null) => void }) {
  const kind = side.prep!;
  const t = TEXT[kind];
  const [pos, setPos] = useState(0); // -1..1 sweeping marker (tie, layer)
  const [hits, setHits] = useState<number[]>([]);
  const [fill, setFill] = useState(0);
  const [holding, setHolding] = useState(false);
  const [taps, setTaps] = useState(0);
  const [left, setLeft] = useState(TOSS_SECONDS);
  const [done, setDone] = useState<number | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus(); }, []);

  useTicker((time, dt) => {
    if (done !== null) return;
    if (kind === 'tie' || kind === 'layer') setPos(Math.sin(time * (2.4 + hits.length * 0.6)));
    if (kind === 'fill' && holding) setFill((f) => Math.min(100, f + dt * 48));
    if (kind === 'toss') {
      const l = Math.max(0, TOSS_SECONDS - time);
      setLeft(l);
      if (l <= 0) finish(Math.min(100, Math.round((taps / TOSS_GOAL) * 100)));
    }
  }, done === null);

  function finish(score: number) {
    if (done !== null) return;
    setDone(score);
    sfx?.(score >= 80 ? 'ding' : 'tap');
    setTimeout(() => onDone(score), 1100);
  }
  const press = () => {
    if (done !== null) return;
    if (kind === 'tie' || kind === 'layer') {
      const score = Math.max(0, Math.round(100 * (1 - Math.abs(pos) / 0.8)));
      const next = [...hits, score];
      setHits(next);
      sfx?.(kind === 'tie' ? 'pop' : 'plop');
      if (next.length >= 3) finish(Math.round(next.reduce((a, b) => a + b, 0) / next.length));
    } else if (kind === 'toss') {
      setTaps((n) => n + 1);
      sfx?.('whoosh');
    }
  };
  const release = () => {
    if (kind !== 'fill' || !holding || done !== null) return;
    setHolding(false);
    finish(Math.max(0, Math.round(100 - Math.abs(fill - 80) * 5)));
  };
  const holdStart = () => {
    if (kind !== 'fill' || done !== null) return;
    setHolding(true);
    sfx?.('pour');
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (kind === 'fill' && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      if (e.type === 'keydown' && !e.repeat) holdStart();
      return;
    }
    trapFocus(e, () => onDone(null));
  };
  const onKeyUp = (e: KeyboardEvent<HTMLDivElement>) => { if (kind === 'fill' && (e.key === ' ' || e.key === 'Enter')) release(); };
  const q = done === null ? null : prepQuality(done);

  return (
    <div className="dlg-bd kt-bd">
      <div className="dlg kt-dlg kt-prep" role="dialog" aria-modal="true" aria-labelledby="prep-h" onKeyDown={onKey} onKeyUp={onKeyUp}>
        <div className="prep-top"><SideIcon side={side} size={64} /><div><h2 id="prep-h" className="kt-h">{t.title}</h2><p className="kt-sub">{t.how}</p></div></div>

        {(kind === 'tie' || kind === 'layer') && (
          <div className="prep-bar" aria-hidden="true">
            <span className="prep-zone" />
            <span className={'prep-marker ' + kind} style={{ left: `${50 + pos * 46}%` }} />
          </div>
        )}
        {(kind === 'tie' || kind === 'layer') && <p className="kt-verdict">{hits.length} of 3 {kind === 'tie' ? 'knots' : 'layers'}{hits.length ? ` · last one ${hits[hits.length - 1] >= 80 ? 'perfect!' : hits[hits.length - 1] >= 45 ? 'good' : 'wonky'}` : ''}</p>}

        {kind === 'fill' && (
          <div className="prep-tube" aria-hidden="true">
            <span className="prep-lines" />
            <span className="prep-cream" style={{ height: `${fill}%` }} />
          </div>
        )}
        {kind === 'toss' && (
          <div className="prep-toss" aria-hidden="true">
            <span className="prep-bowl" style={{ transform: `rotate(${(taps % 2 ? 1 : -1) * Math.min(12, taps * 2)}deg)` }}><svg width="84" height="60" viewBox="0 0 84 60"><ellipse cx="42" cy="14" rx="38" ry="10" fill="#5AAE5E" /><circle cx="26" cy="12" r="5" fill="#D7263D" /><circle cx="52" cy="10" r="5" fill="#F2C230" /><path d="M4 14q4 44 38 44t38-44z" fill="#E9E2D6" /></svg></span>
            <span className="prep-count">{taps}/{TOSS_GOAL} · {left.toFixed(1)}s</span>
          </div>
        )}

        <p className={'kt-verdict' + (q ? (q === 'perfect' ? ' good' : q === 'good' ? ' meh' : ' bad') : '')} aria-live="polite">
          {q ? (q === 'perfect' ? 'Perfect!' : q === 'good' ? 'Good job!' : 'A bit messy…') : ' '}
        </p>
        <div className="kt-row">
          <button ref={btn} type="button" className="btn btn-primary btn-lg kt-go" disabled={done !== null}
            onClick={kind === 'fill' ? undefined : press}
            onPointerDown={kind === 'fill' ? holdStart : undefined} onPointerUp={kind === 'fill' ? release : undefined} onPointerLeave={kind === 'fill' ? release : undefined}>
            {t.act}
          </button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={() => onDone(null)} disabled={done !== null}>Never mind</button>
        </div>
      </div>
    </div>
  );
}
