// Salon chores, as quick mini-games: sweep the hair off the floor, fix the dryer, refill a bottle on the shelf.
// Plus the little celebrations: confetti, the level-up card and sticker toasts.
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type { Sfx } from '../lib/sound';
import type { Level, Sticker, Supply } from './progress';
import { SUPPLIES } from './progress';
import { Initials } from '../components/ui/Initials';

function Modal({ title, children, onClose, id }: { title: string; id: string; children: ReactNode; onClose?: () => void }) {
  useEffect(() => {
    if (!onClose) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="sl-modal" role="dialog" aria-modal="true" aria-labelledby={id}>
      <div className="sl-card sl-chore">
        <h2 id={id}>{title}</h2>
        {children}
        {onClose && <button type="button" className="sl-link" onClick={onClose}>Not now</button>}
      </div>
    </div>
  );
}

/* ---------- sweep: brush every clump of hair into the dustpan ---------- */

export function Sweep({ n, sfx, onDone, onClose }: { n: number; sfx: (s: Sfx) => void; onDone: (n: number) => void; onClose: () => void }) {
  const [left, setLeft] = useState(() => Array.from({ length: Math.max(1, Math.min(14, n)) }, (_, i) => ({ id: i, x: 30 + ((i * 67) % 240), y: 30 + ((i * 41) % 110), r: (i * 37) % 180 })));
  const svg = useRef<SVGSVGElement>(null);
  const [broom, setBroom] = useState<{ x: number; y: number } | null>(null);
  const total = useRef(left.length);
  const clear = (id: number) => { setLeft((l) => l.filter((c) => c.id !== id)); sfx('whoosh'); };
  const empty = left.length === 0;
  useEffect(() => {
    if (!empty) return;
    const t = setTimeout(() => onDone(total.current), 250);
    return () => clearTimeout(t);
  }, [empty]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e: RPointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 300, y: ((e.clientY - r.top) / r.height) * 170 };
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const p = at(e);
    setBroom(p);
    if (e.buttons === 0 && e.pointerType === 'mouse') return;
    const hit = left.filter((c) => Math.hypot(c.x - p.x, c.y - p.y) < 24);
    if (hit.length) { setLeft((l) => l.filter((c) => !hit.some((h) => h.id === c.id))); sfx('whoosh'); }
  };
  return (
    <Modal title="Sweep the floor" id="sl-sweep-h" onClose={onClose}>
      <p className="sl-hint">Drag the broom over the hair, or tap each clump. {left.length} left.</p>
      <svg ref={svg} viewBox="0 0 300 170" className="sl-floor" role="group" aria-label="The floor"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerLeave={() => setBroom(null)}>
        <rect width="300" height="170" rx="14" fill="#F5C6D6" />
        {Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 40} y="0" width="20" height="170" fill="#F0B4C8" />)}
        <path d="M250 140h40l-6 22h-28z" fill="#5BC0EB" stroke="#2F7FA8" strokeWidth="2" />
        {left.map((c) => (
          <g key={c.id} role="button" tabIndex={0} aria-label="Hair clump: sweep it" className="sl-clump" onClick={() => clear(c.id)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); clear(c.id); } }}>
            <circle cx={c.x} cy={c.y} r="16" fill="transparent" />
            <path d={`M${c.x - 10} ${c.y}q6-8 12 0t10 0M${c.x - 8} ${c.y + 4}q6-6 14 0`} stroke="#6B4226" strokeWidth="3" fill="none" strokeLinecap="round" transform={`rotate(${c.r} ${c.x} ${c.y})`} />
          </g>
        ))}
        {broom && <circle cx={broom.x} cy={broom.y} r="14" fill="rgba(255,255,255,.4)" stroke="#8A5A3A" strokeWidth="3" pointerEvents="none" aria-hidden="true" />}
      </svg>
    </Modal>
  );
}

/* ---------- fix the dryer: pick the fluff out of the filter, then reset it on green ---------- */

export function FixDryer({ why, sfx, onDone, onClose }: { why: 'jam' | 'hot'; sfx: (s: Sfx) => void; onDone: () => void; onClose: () => void }) {
  const [fluff, setFluff] = useState([true, true, true, true, true]);
  const [green, setGreen] = useState(false);
  const [msg, setMsg] = useState('');
  const clean = fluff.every((f) => !f);
  useEffect(() => {
    if (!clean) return;
    const iv = setInterval(() => setGreen((g) => !g), 750);
    return () => clearInterval(iv);
  }, [clean]);
  const reset = () => {
    if (!green) { sfx('bump'); setMsg('Bzzt! Wait for the green light.'); return; }
    sfx('ding'); onDone();
  };
  return (
    <Modal title={why === 'hot' ? 'The dryer overheated!' : 'The dryer is jammed!'} id="sl-fix-h" onClose={onClose}>
      <p className="sl-hint">{clean ? 'Filter clean! Press Reset when the light turns green.' : 'Tap the fluff to pull it out of the filter.'}</p>
      <div className="sl-dryer">
        <svg viewBox="0 0 200 120" aria-hidden="true"><rect x="10" y="10" width="180" height="100" rx="20" fill="#C9CED6" stroke="#7A6A80" strokeWidth="3" />{Array.from({ length: 7 }, (_, i) => <path key={i} d={`M30 ${24 + i * 12}h140`} stroke="#9AA1AD" strokeWidth="3" />)}</svg>
        <div className="sl-fluffs">
          {fluff.map((f, i) => f && <button key={i} type="button" className="sl-fluff" style={{ left: `${12 + i * 17}%`, top: `${25 + (i % 2) * 30}%` }} aria-label="Fluff: pull it out" onClick={() => { setFluff(fluff.map((x, k) => (k === i ? false : x))); sfx('pop'); }}><i aria-hidden="true" style={{ display: 'block', width: 34, height: 24, borderRadius: '50%', background: '#FFFFFF', boxShadow: '0 2px 0 rgba(0,0,0,.12)' }} /></button>)}
        </div>
      </div>
      {clean && (
        <div className="sl-row">
          <span className={'sl-light' + (green ? ' go' : '')} role="status" aria-label={green ? 'Green light' : 'Red light'} />
          <button type="button" className="sl-btn go big" onClick={reset}>Reset</button>
        </div>
      )}
      {msg && <p className="sl-hint" role="status">{msg}</p>}
    </Modal>
  );
}

/* ---------- refill a bottle: hold to pour, let go at the line ---------- */

export function Refill({ supply, stock, sfx, onDone, onBuy, onClose, price }: {
  supply: Supply; stock: number; price: number; sfx: (s: Sfx) => void;
  onDone: (spilt: boolean) => void; onBuy: () => void; onClose: () => void;
}) {
  const s = SUPPLIES[supply];
  const [fill, setFill] = useState(0);
  const [msg, setMsg] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const fillRef = useRef(0);
  useEffect(() => () => clearInterval(timer.current), []);
  const start = () => {
    if (stock <= 0) return;
    clearInterval(timer.current);
    sfx('pour');
    timer.current = window.setInterval(() => { fillRef.current = Math.min(1.25, fillRef.current + 0.035); setFill(fillRef.current); }, 50);
  };
  const stop = () => {
    if (timer.current == null) return;
    clearInterval(timer.current);
    timer.current = undefined;
    const f = fillRef.current;
    if (f < 0.8) { if (f > 0) setMsg('Keep pouring: up to the line!'); return; }
    if (f > 1.02) { sfx('aww'); onDone(true); return; }
    sfx('ding'); onDone(false);
  };
  return (
    <Modal title={`${s.name} is empty!`} id="sl-refill-h" onClose={onClose}>
      {stock > 0 ? (
        <>
          <p className="sl-hint">Hold the button to pour a new bottle in. Let go at the line. Don’t overflow! ({stock} in the cupboard)</p>
          <div className="sl-bottle-big" aria-hidden="true">
            <div className="sl-bottle-fill" style={{ height: `${Math.min(100, (fill / 1.25) * 100)}%` }} />
            <div className="sl-bottle-line" style={{ bottom: `${(1 / 1.25) * 100}%` }} />
          </div>
          <button type="button" className="sl-btn go big sl-dry" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop}
            onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); start(); } }} onKeyUp={stop}>
            Hold to pour {Math.round(Math.min(fill, 1.25) * 100)}%
          </button>
          {msg && <p className="sl-hint" role="status">{msg}</p>}
        </>
      ) : (
        <>
          <p className="sl-hint">The cupboard is empty! Buy more in the supply cupboard after closing, or get an emergency bottle now for double.</p>
          <button type="button" className="sl-btn go" onClick={onBuy}>Emergency bottle ${price.toFixed(2)}</button>
        </>
      )}
    </Modal>
  );
}

/* ---------- celebrations ---------- */

export function Confetti({ reduced }: { reduced: boolean }) {
  if (reduced) return null;
  return (
    <div className="sl-confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, background: ['#FF7F6E', '#FFD23F', '#2E9E8A', '#9B6BE0', '#5B8DEF', '#F49AC1'][i % 6], animationDelay: `${(i % 9) * 0.12}s`, animationDuration: `${1.6 + (i % 5) * 0.3}s` }} />)}
    </div>
  );
}

export function LevelUp({ level, reduced, onClose }: { level: Level; reduced: boolean; onClose: () => void }) {
  return (
    <div className="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-lvl-h">
      <Confetti reduced={reduced} />
      <div className="sl-card sl-levelup">
        <p className="sl-eyebrow">Level up!</p>
        <h2 id="sl-lvl-h">Level {level.n}: {level.name}</h2>
        <p className="sl-new"><strong>Unlocked:</strong> {level.unlock}</p>
        <button type="button" className="sl-btn go big" onClick={onClose} autoFocus>Hooray!</button>
      </div>
    </div>
  );
}

export function StickerToast({ s, onDone }: { s: Sticker; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [s, onDone]);
  return (
    <button type="button" className="sl-toast" role="status" onClick={onDone}>
      <Initials className="sl-toast-emoji" name={s.title} />
      <span><strong>New sticker: {s.title}</strong><br /><small>{s.desc}</small></span>
    </button>
  );
}
