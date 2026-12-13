// Upkeep at Bakery Bay: quick mini-games to sweep up a flour spill, scrub the oven and un-jam the mixer.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Sfx } from '../lib/sound';
import type { Chore } from './day';

const TITLES: Record<Chore, { name: string; emoji: string; tip: string }> = {
  spill: { name: 'Sweep up the flour', emoji: '🧹', tip: 'Flour all over the floor! Customers slip and grumble (they lose patience faster). Tap every white patch to sweep it up.' },
  grime: { name: 'Scrub the oven', emoji: '🧽', tip: 'The oven glass is grimy and trays bake unevenly. Rub back and forth over the door (or press Scrub) until it shines.' },
  jam: { name: 'Fix the mixer', emoji: '🔧', tip: 'The mixer has jammed! Nothing can be mixed until it’s fixed. Turn the gears in the order shown. A wrong turn starts again.' },
};

export function ChoreModal({ kind, sfx, reduced, onDone, onClose }: { kind: Chore; sfx: (s: Sfx) => void; reduced: boolean; onDone: () => void; onClose: () => void }) {
  const t = TITLES[kind];
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>('button:not(.bb-x)')?.focus(); }, []);
  return (
    <div className="bb-station-bd" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="bb-station bb-chore" role="dialog" aria-modal="true" aria-label={t.name} ref={ref}>
        <header className="bb-st-head">
          <span className="bb-st-ic" aria-hidden="true">{t.emoji}</span>
          <div><strong>{t.name}</strong><small>Upkeep</small></div>
          <button type="button" className="bb-x" onClick={onClose} aria-label="Leave it for now">✕</button>
        </header>
        <p className="bb-tip">{t.tip}</p>
        <div className="bb-st-body">
          {kind === 'spill' && <Sweep sfx={sfx} onDone={onDone} />}
          {kind === 'grime' && <Scrub sfx={sfx} reduced={reduced} onDone={onDone} />}
          {kind === 'jam' && <Fix sfx={sfx} onDone={onDone} />}
        </div>
      </div>
    </div>
  );
}

const PATCHES = [[18, 30], [44, 22], [72, 34], [28, 62], [56, 58], [82, 70]];
function Sweep({ sfx, onDone }: { sfx: (s: Sfx) => void; onDone: () => void }) {
  const [gone, setGone] = useState<number[]>([]);
  const sweep = (i: number) => {
    if (gone.includes(i)) return;
    const next = [...gone, i];
    setGone(next);
    sfx('whoosh');
    if (next.length >= PATCHES.length) window.setTimeout(onDone, 350);
  };
  return (
    <div className="bb-floorboards">
      {PATCHES.map(([x, y], i) => (
        <button key={i} type="button" className={'bb-patch' + (gone.includes(i) ? ' gone' : '')} style={{ left: `${x}%`, top: `${y}%` }} onClick={() => sweep(i)} onPointerEnter={(e) => { if (e.buttons) sweep(i); }}
          aria-label={gone.includes(i) ? `Patch ${i + 1}: swept` : `Sweep flour patch ${i + 1}`} disabled={gone.includes(i)}>
          <svg viewBox="0 0 60 40" aria-hidden="true"><path d="M6 22q4-14 18-12q8-8 18 0q14-2 12 12q4 12-14 12q-8 6-18 0q-18 2-16-12z" fill="#FFFDF6" stroke="#E2D6C2" strokeWidth="2" /></svg>
        </button>
      ))}
      <p className="bb-meta" aria-live="polite">{gone.length}/{PATCHES.length} swept</p>
    </div>
  );
}

const SCRUBS = 14;
function Scrub({ sfx, reduced, onDone }: { sfx: (s: Sfx) => void; reduced: boolean; onDone: () => void }) {
  const [n, setN] = useState(0);
  const lastX = useRef<number | null>(null);
  const dir = useRef(0);
  const done = useRef(false);
  const add = () => {
    if (done.current) return;
    setN((v) => {
      const next = Math.min(SCRUBS, v + 1);
      if (next >= SCRUBS && !done.current) { done.current = true; sfx('ding'); window.setTimeout(onDone, 350); } else if (next % 3 === 0) sfx('tap');
      return next;
    });
  };
  const grime = 1 - n / SCRUBS;
  return (
    <div className="bb-scrub">
      <div className={'bb-ovendoor' + (reduced ? '' : ' wiggle')} onPointerMove={(e) => {
        if (!e.buttons && e.pointerType === 'mouse') return;
        const x = e.clientX;
        if (lastX.current !== null) {
          const d = Math.sign(x - lastX.current);
          if (d && d !== dir.current && Math.abs(x - lastX.current) > 2) { dir.current = d; add(); }
        }
        lastX.current = x;
      }} onPointerUp={() => { lastX.current = null; }} style={{ touchAction: 'none' }} aria-hidden="true">
        <svg viewBox="0 0 200 120"><rect x="4" y="4" width="192" height="112" rx="14" fill="#9AA3AD" stroke="#5B636C" strokeWidth="4" /><rect x="22" y="20" width="156" height="72" rx="8" fill="#3A2A22" />
          <rect x="22" y="20" width="156" height="72" rx="8" fill="#5A4A2A" opacity={grime * 0.95} />
          {grime > 0.1 && [[50, 40], [120, 70], [150, 36], [80, 76]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={10 * grime + 4} fill="#2A1A0A" opacity={grime * 0.7} />)}
          {grime < 0.3 && <path d="M40 30l20 30M140 30l-10 20" stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity=".6" />}
          <rect x="60" y="100" width="80" height="8" rx="4" fill="#5B636C" /></svg>
      </div>
      <div className="bb-actions">
        <button type="button" className="bb-btn" onClick={add}>🧽 Scrub</button>
        <span className="bb-meta" aria-live="polite">{Math.round((n / SCRUBS) * 100)}% clean</span>
      </div>
    </div>
  );
}

type Arrow = '←' | '↑' | '→' | '↓';
const ARROWS: Arrow[] = ['←', '↑', '→', '↓'];
const KEY: Record<string, Arrow> = { ArrowLeft: '←', ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓' };
function Fix({ sfx, onDone }: { sfx: (s: Sfx) => void; onDone: () => void }) {
  const seq = useMemo(() => Array.from({ length: 5 }, () => ARROWS[Math.floor(Math.random() * 4)]), []);
  const [at, setAt] = useState(0);
  const [clunk, setClunk] = useState(false);
  const press = (a: Arrow) => {
    if (at >= seq.length) return;
    if (seq[at] === a) {
      const next = at + 1;
      setAt(next);
      sfx(next >= seq.length ? 'ding' : 'tap');
      if (next >= seq.length) window.setTimeout(onDone, 450);
    } else { setAt(0); setClunk(true); sfx('bump'); window.setTimeout(() => setClunk(false), 400); }
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => { const a = KEY[e.key]; if (a) { e.preventDefault(); press(a); } };
  return (
    <div className="bb-fix" onKeyDown={onKey}>
      <svg viewBox="0 0 120 90" className={'bb-mixer' + (clunk ? ' clunk' : '') + (at >= seq.length ? ' spin' : '')} aria-hidden="true">
        <rect x="20" y="70" width="80" height="12" rx="5" fill="#E5617F" /><path d="M30 70V30q0-14 30-14h20q14 0 14 12v8H60v34z" fill="#F2A1B4" stroke="#B5405E" strokeWidth="3" />
        <g className="bb-gear"><circle cx="78" cy="48" r="12" fill="#C8CFD6" stroke="#5B636C" strokeWidth="3" /><circle cx="78" cy="48" r="4" fill="#5B636C" /></g>
        <path d="M66 54q0 18 12 18t12-18z" fill="#E8EEF3" stroke="#5B636C" strokeWidth="2" />
      </svg>
      <ol className="bb-seq" aria-label="Gear order">
        {seq.map((a, i) => <li key={i} className={i < at ? 'ok' : i === at ? 'on' : ''}>{a}</li>)}
      </ol>
      <div className="bb-pad" role="group" aria-label="Turn the gears (arrow keys work too)">
        {ARROWS.map((a) => <button key={a} type="button" className="bb-btn alt" onClick={() => press(a)} aria-label={{ '←': 'Left', '↑': 'Up', '→': 'Right', '↓': 'Down' }[a]}>{a}</button>)}
      </div>
      <p className="bb-meta" aria-live="polite">{at >= seq.length ? 'Whirrr! Fixed.' : clunk ? 'Clunk! Start again.' : `${at}/${seq.length} turns`}</p>
    </div>
  );
}
