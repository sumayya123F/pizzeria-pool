import { CHEESE_BY, CRUST_BY, PRESETS, SAUCE_BY, shapeVM } from '../data/ingredients';
import { calculateTotals } from '../lib/pricing';
import { buildPieces, pieceTf, sortByLayer } from '../lib/scatter';
import { fmt, seeded } from '../lib/svg';
import { usePizzaBuilder } from '../state/usePizzaBuilder';
import { Shape } from './art';

const COMBOS = PRESETS.map((pr, i) => {
  const pieces = sortByLayer(buildPieces(pr.tops, seeded(400 + i)));
  const crust = CRUST_BY[pr.base.crust];
  return {
    pr,
    pieces: pieces.map((p) => shapeVM(p.ingredientId, pieceTf(p))),
    crust,
    sauceFill: SAUCE_BY[pr.base.sauce].color,
    cheeseOp: CHEESE_BY[pr.base.cheese].op,
    price: fmt(calculateTotals({ ...pr.base, pieces, quantity: 1 }, 'pickup').unit),
  };
});

export function PopularCombos() {
  const { store } = usePizzaBuilder();
  return (
    <section id="favorites" className="sec" aria-labelledby="fav-h">
      <div className="wrap">
        <p className="eyebrow">Menu favorites</p>
        <h2 id="fav-h" className="sec-h">Popular combos</h2>
        <p className="sec-sub">Start from a crowd favorite, then make it yours. Every combo loads straight into the builder.</p>
        <div className="combos">
          {COMBOS.map((c, i) => (
            <article className={'combo' + (c.pr.isNew ? ' is-new' : '')} key={c.pr.id}>
              {c.pr.isNew && (
                <svg className="new-sticker" viewBox="0 0 200 200" role="img" aria-label="New">
                  <polygon fill="#c00000" points="100,0 115.3,13.3 134.2,6 144,23.8 164.3,23.4 167.4,43.4 186.6,50 182.7,69.9 198.5,82.6 188,100 198.5,117.4 182.7,130.1 186.6,150 167.4,156.6 164.3,176.6 144,176.2 134.2,194 115.3,186.7 100,200 84.7,186.7 65.8,194 56,176.2 35.7,176.6 32.6,156.6 13.4,150 17.3,130.1 1.5,117.4 12,100 1.5,82.6 17.3,69.9 13.4,50 32.6,43.4 35.7,23.4 56,23.8 65.8,6 84.7,13.3" />
                  <text x="100" y="122" textAnchor="middle" fontFamily="Anton, Impact, 'Arial Narrow', sans-serif" fontSize="62" fill="#f6ede6">NEW!</text>
                </svg>
              )}
              <div className="combo-art">
                <svg viewBox="-100 -100 200 200" aria-hidden="true">
                  <circle r="96" fill={c.crust.edge} />
                  <circle r="92" fill={c.crust.fill} />
                  <circle r={c.crust.sauceR} fill={c.sauceFill} />
                  <circle r={c.crust.sauceR - 6} fill="#FFE29A" opacity={c.cheeseOp} />
                  {c.pieces.map((v, k) => <Shape key={k} v={v} />)}
                </svg>
              </div>
              <h3>{c.pr.name}</h3>
              <p>{c.pr.desc}</p>
              <div className="combo-f">
                <span className="price">{c.price}</span>
                <button type="button" className="btn btn-primary btn-sm" aria-label={`Load ${c.pr.name} into the builder`} onClick={() => store.loadPreset(i)}>Load into builder</button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
