// The Town Prison: you ran a red light and didn't stop for the police. Sit out your time in the cell (good
// behaviour takes a little off it) or pay bail; then you walk out of the gate to your car and drive on.

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BAIL, PRISON_SECONDS } from '../../game/police';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';

/** Each thing you do in the cell takes this many seconds off, and then needs a short rest. */
const GOOD = 4;
const REST = 2;

const BOOK = [
  'The Road Code, page 1: “Red means stop. Every time, even when the road looks empty.”',
  'Page 2: “Amber means stop if you safely can. It doesn’t mean speed up.”',
  'Page 3: “If a police car flashes its lights behind you, pull over and stop.”',
  'Page 4: “Cameras at the lights never blink. Well, they do: when they catch you.”',
  'Page 5: “A delivery that arrives a minute late is better than one that never arrives.”',
];
const GUARD = [
  'Guard: “Red light, was it? You’re the third today.”',
  'Guard: “Behave yourself and you’ll be out before your pizza goes cold.”',
  'Guard: “The camera on Main Street catches everyone. Everyone.”',
  'Guard: “My cousin runs the bakery. She always stops at red lights.”',
  'Guard: “Nearly done. Drive carefully out there, OK?”',
];

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;

export function Jail({ reducedMotion, onRelease }: { reducedMotion: boolean; onRelease: (paid: boolean) => void }) {
  const { s, store } = usePizzaBuilder();
  const [left, setLeft] = useState(PRISON_SECONDS);
  const [ups, setUps] = useState(0);
  const [page, setPage] = useState(-1);
  const [talk, setTalk] = useState(-1);
  const [line, setLine] = useState('The cell door clangs shut. Wait out your time, or pay bail to leave now.');
  const [rest, setRest] = useState<Record<string, number>>({});
  const firstRef = useRef<HTMLButtonElement>(null);
  const outRef = useRef<HTMLButtonElement>(null);
  const free = left <= 0;

  // the clock on the wall (it waits while the game is in the background)
  useEffect(() => {
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (document.hidden) return;
      setLeft((l) => Math.max(0, l - dt));
      setRest((r) => (Object.keys(r).length ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v - dt]).filter(([, v]) => (v as number) > 0)) : r));
    }, 200);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => { firstRef.current?.focus(); }, []);
  useEffect(() => { if (free) { setLine('The guard unlocks the door: “You’re free to go. Your car is outside the gate.”'); outRef.current?.focus(); } }, [free]);

  const behave = (what: 'ups' | 'read' | 'talk') => {
    if (rest[what] || free) return;
    setRest((r) => ({ ...r, [what]: REST }));
    setLeft((l) => Math.max(0, l - GOOD));
    if (what === 'ups') { const n = ups + 10; setUps(n); setLine(`You do 10 push-ups (${n} so far). Good behaviour: ${GOOD} seconds off.`); }
    if (what === 'read') { const p = (page + 1) % BOOK.length; setPage(p); setLine(BOOK[p]); }
    if (what === 'talk') { const t = (talk + 1) % GUARD.length; setTalk(t); setLine(GUARD[t]); }
  };
  const bail = () => {
    if (store.spendWallet(BAIL, 'bail at the Town Prison')) onRelease(true);
  };
  const canBail = s.wallet >= BAIL;

  return (
    <div className="dv-layer dv-jail-bd">
      <div className="dv-card dv-jail" role="alertdialog" aria-modal="true" aria-labelledby="dv-jail-h" aria-describedby="dv-jail-p"
        onKeyDown={(e: KeyboardEvent<HTMLDivElement>) => { e.stopPropagation(); trapFocus(e, () => {}); }}>
        <Cell reducedMotion={reducedMotion} ups={ups} free={free} />
        <h3 id="dv-jail-h">🚔 Town Prison</h3>
        <p id="dv-jail-p">You ran a red light and didn’t stop for the police, so you were arrested.</p>
        <div className="dv-jail-time" role="timer" aria-live="off">
          <span>{free ? 'Time served' : `Time left ${clock(left)}`}</span>
          <span className="dv-jail-bar" aria-hidden="true"><i style={{ width: `${(1 - left / PRISON_SECONDS) * 100}%` }} /></span>
        </div>
        <p className="dv-jail-line" aria-live="polite">{line}</p>
        {!free && (
          <div className="dv-jail-do">
            <button ref={firstRef} type="button" className="btn btn-ghost" onClick={() => behave('ups')} aria-disabled={!!rest.ups}>💪 Push-ups</button>
            <button type="button" className="btn btn-ghost" onClick={() => behave('read')} aria-disabled={!!rest.read}>📖 Read</button>
            <button type="button" className="btn btn-ghost" onClick={() => behave('talk')} aria-disabled={!!rest.talk}>🗣️ Talk to the guard</button>
          </div>
        )}
        <div className="dv-actions">
          {free
            ? <button ref={outRef} type="button" className="btn btn-primary" onClick={() => onRelease(false)}>🚶 Walk out to your car</button>
            : <button type="button" className="btn btn-primary" onClick={bail} disabled={!canBail}>Pay bail {fmt(BAIL)}</button>}
        </div>
        {!free && <p className="dv-jail-note">{canBail ? `You have ${fmt(s.wallet)}. Bail gets you out now.` : `You have ${fmt(s.wallet)}: not enough for bail. Sit out your time.`}</p>}
      </div>
    </div>
  );
}

/** The cell: a brick wall with a little barred window, a bunk, you, and the bars in front. */
function Cell({ reducedMotion, ups, free }: { reducedMotion: boolean; ups: number; free: boolean }) {
  const bars = Array.from({ length: 9 }, (_, i) => 14 + i * 26);
  return (
    <svg className="dv-cell" viewBox="0 0 240 120" aria-hidden="true">
      <rect width="240" height="120" fill="#8C939C" />
      {Array.from({ length: 6 }, (_, r) => Array.from({ length: 9 }, (_, c) => (
        <rect key={`${r}-${c}`} x={(r % 2 ? -14 : 0) + c * 28 + 1} y={r * 16 + 1} width="26" height="14" rx="2" fill={(r + c) % 3 ? '#9AA1AA' : '#A3AAB2'} />
      )))}
      <rect y="96" width="240" height="24" fill="#5F6670" />
      {/* the window, with the sky outside */}
      <rect x="150" y="16" width="44" height="30" rx="3" fill="#BFE3FF" stroke="#4B5563" strokeWidth="3" />
      {[160, 172, 184].map((x) => <rect key={x} x={x} y="16" width="3" height="30" fill="#4B5563" />)}
      {/* the bunk */}
      <rect x="18" y="74" width="80" height="10" rx="3" fill="#E5E7EB" />
      <rect x="18" y="82" width="80" height="6" fill="#6B7280" />
      <rect x="22" y="88" width="5" height="10" fill="#4B5563" /><rect x="89" y="88" width="5" height="10" fill="#4B5563" />
      <rect x="22" y="68" width="20" height="8" rx="4" fill="#FFFFFF" />
      {/* you, in stripes (doing push-ups when you do them) */}
      <g className={'dv-me' + (!reducedMotion && ups % 20 === 10 ? ' down' : '')} transform="translate(124 62)">
        <circle cx="0" cy="0" r="9" fill="#F2C9A0" />
        <rect x="-10" y="9" width="20" height="24" rx="5" fill="#F8FAFC" />
        {[13, 19, 25].map((y) => <rect key={y} x="-10" y={y} width="20" height="3" fill="#1F2937" />)}
        <rect x="-9" y="33" width="7" height="2" fill="#1F2937" /><rect x="2" y="33" width="7" height="2" fill="#1F2937" />
        <circle cx="-3" cy="-1" r="1.3" fill="#2B2118" /><circle cx="3" cy="-1" r="1.3" fill="#2B2118" />
        <path d={free ? 'M-4 4 Q0 8 4 4' : 'M-4 6 Q0 3 4 6'} stroke="#2B2118" strokeWidth="1.5" fill="none" />
      </g>
      {/* the bars (slid open when you're free) */}
      <g className={'dv-bars' + (free ? ' open' : '')}>
        <rect y="4" width="240" height="5" fill="#374151" /><rect y="104" width="240" height="5" fill="#374151" />
        {bars.map((x) => <rect key={x} x={x} y="4" width="5" height="105" rx="2" fill="#374151" />)}
      </g>
    </svg>
  );
}
