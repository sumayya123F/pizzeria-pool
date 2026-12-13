import { useState } from 'react';
import { starRude } from '../lib/rude';
import { LAB_COLORS, MIXINS, SWIRLS, type Flavour } from './data';
import { BitTile, Scoop } from './art';
import { Dot } from './kit';
import { INVENT_MAX, INVENT_MIXINS_MAX, INVENT_NAME_MAX, makeInvention, nameIdea, nameProblem } from './parlour';

/** Flavour Lab: pick a base, up to three mix-ins, a swirl and a colour, then name it. It goes on the board. */
export function Lab({ bases, inventions, sold, onSave, onDrop, onChurn }: {
  bases: Flavour[]; inventions: Flavour[]; sold: Record<string, number>;
  onSave: (f: Flavour) => boolean; onDrop: (id: string) => void; onChurn: (id: string) => void;
}) {
  const [base, setBase] = useState(bases[0]?.id ?? 'vanilla');
  const [bits, setBits] = useState<string[]>([]);
  const [swirl, setSwirl] = useState<string | null>(null);
  const [color, setColor] = useState(LAB_COLORS[7]);
  const [name, setName] = useState('');
  const [tried, setTried] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const clean = starRude(name.replace(/\s+/g, ' ').trim());
  const problem = nameProblem(clean, inventions);
  const full = inventions.length >= INVENT_MAX;
  const preview = { color, bits, ribbon: swirl ? SWIRLS.find((s) => s.id === swirl)?.color : undefined };

  const save = () => {
    setTried(true);
    if (problem || full) return;
    const f = makeInvention({ id: 'inv-' + Date.now().toString(36), name: clean, base, color, bits, ribbon: preview.ribbon });
    if (onSave(f)) { setFresh(f.id); setName(''); setBits([]); setSwirl(null); setTried(false); }
  };
  return (
    <div className="ic-lab">
      <div className="ic-lab-grid">
        <div className="ic-lab-preview">
          <svg viewBox="0 0 200 220" role="img" aria-label="Your new flavour">
            <circle cx="100" cy="100" r="92" fill="#fff" opacity=".5" />
            <path d="M62 140L100 214 138 140Z" fill="#E9B872" stroke="#B9844C" strokeWidth="3" strokeLinejoin="round" />
            <Scoop x={100} y={100} r={50} f={preview} seed={bits.length * 3 + (swirl ? 1 : 0)} />
          </svg>
          <p className="ic-lab-name">{clean || 'Your flavour'}</p>
        </div>
        <div className="ic-lab-opts">
          <h3>1. Base flavour</h3>
          <div className="ic-pick" role="group" aria-label="Base flavour">
            {bases.map((b) => <button key={b.id} type="button" className={'ic-tile' + (base === b.id ? ' on' : '')} aria-pressed={base === b.id} onClick={() => { setBase(b.id); setColor(b.color); }}><Dot color={b.color} /><span className="ic-tile-n">{b.name}</span></button>)}
          </div>
          <h3>2. Mix-ins <small>(up to {INVENT_MIXINS_MAX})</small></h3>
          <div className="ic-pick" role="group" aria-label="Mix-ins">
            {MIXINS.map((m) => {
              const on = bits.includes(m.id);
              return <button key={m.id} type="button" className={'ic-tile' + (on ? ' on' : '')} aria-pressed={on} disabled={!on && bits.length >= INVENT_MIXINS_MAX} onClick={() => setBits((x) => (on ? x.filter((y) => y !== m.id) : [...x, m.id]))}><BitTile id={'mix:' + m.id} size={34} /><span className="ic-tile-n">{m.name}</span></button>;
            })}
          </div>
          <h3>3. A swirl</h3>
          <div className="ic-pick" role="group" aria-label="Swirl">
            <button type="button" className={'ic-tile' + (!swirl ? ' on' : '')} aria-pressed={!swirl} onClick={() => setSwirl(null)}><Dot color="#EEEEEE" /><span className="ic-tile-n">No swirl</span></button>
            {SWIRLS.map((s) => <button key={s.id} type="button" className={'ic-tile' + (swirl === s.id ? ' on' : '')} aria-pressed={swirl === s.id} onClick={() => setSwirl(s.id)}><Dot color={s.color} /><span className="ic-tile-n">{s.name}</span></button>)}
          </div>
          <h3>4. Colour</h3>
          <div className="ic-swatches" role="group" aria-label="Colour">
            {LAB_COLORS.map((c) => <button key={c} type="button" className={'ic-swatch' + (color === c ? ' on' : '')} style={{ background: c }} aria-label={`Colour ${c}`} aria-pressed={color === c} onClick={() => setColor(c)} />)}
          </div>
          <h3>5. Name it</h3>
          <div className="ic-row">
            <input className="ic-input" value={name} maxLength={INVENT_NAME_MAX} placeholder="e.g. Sea Foam Dream" aria-label="Flavour name" onChange={(e) => setName(e.target.value)} />
            <button type="button" className="ic-btn alt" onClick={() => setName(nameIdea())}>🎲 Idea</button>
          </div>
          {tried && (problem || full) && <p className="ic-warn" role="alert">{full ? `Your board is full (${INVENT_MAX}). Take one off first.` : problem}</p>}
          <button type="button" className="ic-btn go" onClick={save}>🧪 Put it on the board</button>
        </div>
      </div>
      {inventions.length > 0 && (
        <div className="ic-inv-list">
          <h3>Your inventions</h3>
          <ul>
            {inventions.map((f) => (
              <li key={f.id} className={fresh === f.id ? 'fresh' : ''}>
                <svg width="44" height="44" viewBox="0 0 60 60" aria-hidden="true"><Scoop x={30} y={30} r={22} f={f} seed={2} /></svg>
                <span><strong>{f.name}</strong><small>{sold[f.id] ? `Sold ${sold[f.id]} so far` : 'Customers will ask for it by name!'}</small></span>
                <button type="button" className="ic-btn sm" onClick={() => onChurn(f.id)}>Churn a tub</button>
                <button type="button" className="ic-btn sm alt" aria-label={`Take ${f.name} off the board`} onClick={() => onDrop(f.id)}>✕</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
