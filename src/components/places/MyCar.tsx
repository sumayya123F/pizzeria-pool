// Choosing your car: which one you drive, its colour, and which shop you work for (that shop's logo goes on the
// doors and the roof sign). Open from the title screen, any time. The three starter cars are yours from the
// start; the bigger ones are bought at Gear Up Garage in town.
import { useEffect, useRef, useState } from 'react';
import { fmt } from '../../lib/svg';
import { CARS, PAINTS, STARTERS, WORKS, carPerformance, paintOf, repainted, signed, switched, updateGarage, useGarage, workOf, working, type CarId, type Work } from '../../state/garage';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
import { CarSide } from './kit';
import './places.css';

const COLOUR_NAMES: Record<string, string> = {
  '#C42F20': 'Red', '#F2C230': 'Yellow', '#F08A24': 'Orange', '#2F8F46': 'Green', '#2A8C88': 'Teal', '#3B6FB6': 'Blue', '#8E4FA3': 'Purple',
  '#F28DB2': 'Pink', '#1E1E24': 'Black', '#F4F1EA': 'White',
};

/** The "My car" button for the title screen, and the screen it opens. */
export function MyCarButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-lg btn-mycar" onClick={() => setOpen(true)} aria-haspopup="dialog">🚗 My car</button>
      {open && <MyCar onClose={() => setOpen(false)} />}
    </>
  );
}

export function MyCar({ onClose }: { onClose: () => void }) {
  const { s, store } = usePizzaBuilder();
  const g = useGarage();
  const root = useRef<HTMLDivElement>(null);
  const work = workOf(g.work);
  const paint = paintOf(g);
  useEffect(() => { root.current?.querySelector<HTMLElement>('.pl-btn.sm')?.focus(); }, []);
  const pick = (id: CarId) => { updateGarage((x) => switched(x, id)); store.sfx('start'); };
  const perf = carPerformance(g);
  const spec = CARS.find((c) => c.id === g.active)!;

  return (
    <div ref={root} className="pl-root mc-root" role="dialog" aria-modal="true" aria-labelledby="mc-h" style={{ ['--pl-c' as string]: '#3B6FB6' }}
      onKeyDown={(e) => trapFocus(e, onClose)}>
      <header className="pl-bar">
        <span className="pl-sign"><span aria-hidden="true">🚗</span> <span id="mc-h">My car</span></span>
        <span className="pl-wallet" aria-label={`Wallet ${fmt(s.wallet)}`}>🪙 {fmt(s.wallet)}</span>
        <button type="button" className="pl-btn sm dark" onClick={onClose}>Done</button>
      </header>
      <main className="pl-main">
        <section className="pl-card mc-show">
          <div className="mc-car"><CarSide model={g.active} paint={paint} size={300} work={work} sign={g.sign} /></div>
          <div>
            <h2>{spec.name}</h2>
            <p className="pl-note">{spec.blurb}</p>
            <p className="mc-stats"><span>Top speed <strong>{Math.round(spec.top)}</strong></span><span>Tank <strong>{Math.round(perf.fuel)} / {spec.tank} L</strong></span></p>
          </div>
        </section>

        <section className="pl-card">
          <h3>Which car?</h3>
          <div className="mc-cars" role="radiogroup" aria-label="Which car do you drive?">
            {CARS.map((c) => {
              const own = g.owned.includes(c.id);
              return (
                <button key={c.id} type="button" role="radio" aria-checked={g.active === c.id} disabled={!own}
                  className={'mc-pick' + (g.active === c.id ? ' on' : '')} onClick={() => pick(c.id)}>
                  <CarSide model={c.id} paint={own ? paintOf(g, c.id) : '#B9B4AA'} size={120} />
                  <strong>{c.name}</strong>
                  <small>{own ? (STARTERS.includes(c.id) ? 'Starter car' : 'Yours') : `${fmt(c.price)} at Gear Up Garage`}</small>
                </button>
              );
            })}
          </div>
          <p className="pl-note">The bigger cars are sold at Gear Up Garage in town. You’ll need a driving licence from the Town Hall.</p>
        </section>

        <section className="pl-card">
          <h3>Colour</h3>
          <div className="mc-paints" role="radiogroup" aria-label="Car colour">
            {PAINTS.map((p) => (
              <button key={p} type="button" role="radio" aria-checked={paint === p} aria-label={COLOUR_NAMES[p] ?? p}
                className={'mc-paint' + (paint === p ? ' on' : '')} style={{ background: p }}
                onClick={() => { updateGarage((x) => repainted(x, p)); store.sfx('pop'); }} />
            ))}
          </div>
        </section>

        <section className="pl-card">
          <h3>I work for…</h3>
          <p className="pl-note">Their logo goes on your doors and roof sign, and their things ride on the seat.</p>
          <div className="pl-row" role="radiogroup" aria-label="Whose logo is on your car?">
            {WORKS.map((w) => (
              <button key={w.id} type="button" role="radio" aria-checked={g.work === w.id} className={'pl-chip' + (g.work === w.id ? ' on' : '')}
                onClick={() => { updateGarage((x) => working(x, w.id as Work)); store.sfx('pop'); }}>
                <span aria-hidden="true">{w.icon}</span> {w.name}{w.id === 'auto' ? ` (${WORKS.find((x) => x.id === workOf('auto'))?.name})` : ''}
              </button>
            ))}
          </div>
          <label className="pl-field mc-sign">
            <input type="checkbox" checked={g.sign} disabled={work === 'none'} onChange={(e) => updateGarage((x) => signed(x, e.target.checked))} />
            A sign on the roof
          </label>
        </section>
      </main>
    </div>
  );
}

