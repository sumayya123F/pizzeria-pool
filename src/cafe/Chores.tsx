// Latte Lagoon's quick jobs: a chore (wipe, mop, knock out, wash: tap every spot) and fixing the machine
// (tighten the bolts in order). Both are buttons, so they work by touch, mouse and keyboard.
import { useMemo, useState } from 'react';
import type { Sfx } from '../lib/sound';
import { seeded } from '../lib/svg';
import { BREAKS, CHORES, type BreakId, type ChoreId } from './day';
import { Initials } from '../components/ui/Initials';

const SPOT: Record<ChoreId, { label: string; colour: string }> = {
  tables: { label: 'Crumbs', colour: '#C9935A' }, spill: { label: 'Puddle', colour: '#8A5A3A' }, bin: { label: 'Old coffee puck', colour: '#4A2F22' }, cups: { label: 'Dirty mug', colour: '#E8DCCB' },
};

export function ChoreGame({ kind, seed, sfx, onDone, onClose }: { kind: ChoreId; seed: number; sfx: (s: Sfx) => void; onDone: () => void; onClose: () => void }) {
  // one spot in each of 5 of the 6 squares of a 3×2 grid, nudged about a bit, so they never overlap
  const spots = useMemo(() => {
    const r = seeded(seed), skip = Math.floor(r() * 6);
    return [0, 1, 2, 3, 4, 5].filter((c) => c !== skip).map((c, i) => ({ i, x: 17 + (c % 3) * 33 + (r() - 0.5) * 14, y: 27 + Math.floor(c / 3) * 46 + (r() - 0.5) * 16 }));
  }, [seed]);
  const [left, setLeft] = useState(spots.map((s) => s.i));
  const c = CHORES[kind];
  return (
    <div className="cf-modal" role="dialog" aria-modal="true" aria-labelledby="cf-chore-h">
      <div className="cf-card">
        <h2 id="cf-chore-h">{c.name}</h2>
        <p className="cf-hint">{c.how} {left.length} left.</p>
        <div className={'cf-chorefield ' + kind}>
          {spots.filter((s) => left.includes(s.i)).map((s) => (
            <button key={s.i} type="button" className="cf-spot" style={{ left: `${s.x}%`, top: `${s.y}%` }} aria-label={`${SPOT[kind].label} ${s.i + 1}`}
              onClick={() => { const n = left.filter((x) => x !== s.i); setLeft(n); sfx(n.length ? 'pop' : 'ding'); if (!n.length) onDone(); }}><i aria-hidden="true" style={{ display: 'block', width: 22, height: 18, margin: 'auto', borderRadius: '50% 45% 55% 40%', background: SPOT[kind].colour }} /></button>
          ))}
          {!left.length && <p className="cf-sparkle">Spotless!</p>}
        </div>
        <button type="button" className="cf-btn" onClick={onClose}>{left.length ? 'Later' : 'Back to work'}</button>
      </div>
    </div>
  );
}

export function FixGame({ kind, seed, sfx, onDone, onClose }: { kind: BreakId; seed: number; sfx: (s: Sfx) => void; onDone: () => void; onClose: () => void }) {
  const bolts = useMemo(() => { const r = seeded(seed); const pos = [[18, 22], [72, 20], [22, 70], [74, 68], [46, 44]].sort(() => r() - 0.5); return [1, 2, 3, 4].map((n, i) => ({ n, x: pos[i][0], y: pos[i][1] })); }, [seed]);
  const [done, setDone] = useState(0);
  const [oops, setOops] = useState(false);
  const fixed = done >= 4;
  return (
    <div className="cf-modal" role="dialog" aria-modal="true" aria-labelledby="cf-fix-h">
      <div className="cf-card">
        <h2 id="cf-fix-h">{BREAKS[kind].name}</h2>
        <p className="cf-hint">Tighten the bolts in order: 1, 2, 3, 4. {oops ? 'Oops! Wrong bolt, start again.' : ''}</p>
        <div className={'cf-fixfield' + (oops ? ' oops' : '')}>
          <Initials className="cf-fixpart" name={BREAKS[kind].name} />
          {bolts.map((b) => (
            <button key={b.n} type="button" className={'cf-bolt' + (b.n <= done ? ' tight' : '')} style={{ left: `${b.x}%`, top: `${b.y}%` }} aria-label={`Bolt ${b.n}${b.n <= done ? ', tight' : ''}`} disabled={fixed}
              onClick={() => {
                if (b.n === done + 1) { setDone(b.n); setOops(false); sfx(b.n === 4 ? 'fanfare' : 'tap'); if (b.n === 4) onDone(); }
                else if (b.n > done) { setDone(0); setOops(true); sfx('bump'); }
              }}>{b.n}</button>
          ))}
          {fixed && <p className="cf-sparkle">✓ Fixed! Back to work.</p>}
        </div>
        <button type="button" className="cf-btn" onClick={onClose}>{fixed ? 'Back to work' : 'Later'}</button>
      </div>
    </div>
  );
}
