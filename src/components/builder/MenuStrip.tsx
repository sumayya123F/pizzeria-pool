import { useMemo } from 'react';
import { CHEESE_BY, CRUST_BY, ING_BY, PRESETS, SAUCE_BY, shapeVM, type CheeseId, type CrustId, type SauceId } from '../../data/ingredients';
import type { MenuPizza } from '../../game/menu';
import { calculateTotals } from '../../lib/pricing';
import { buildPieces, pieceTf, sortByLayer } from '../../lib/scatter';
import { fmt, seeded } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Shape } from '../art';
import './menu-strip.css';

interface Line {
  key: string;
  name: string;
  price: string;
  tops: string[];
  base: { crust: CrustId; sauce: SauceId; cheese: CheeseId };
  tag?: string;
  mine: boolean;
  load: () => void;
}

const topsList = (t: Record<string, number>) => Object.entries(t).flatMap(([id, n]) => Array.from({ length: n }, () => id));

function Mini({ line, seed }: { line: Line; seed: number }) {
  const pieces = useMemo(() => sortByLayer(buildPieces(line.tops, seeded(900 + seed))).map((p) => shapeVM(p.ingredientId, pieceTf(p))), [line.tops, seed]);
  const crust = CRUST_BY[line.base.crust];
  return (
    <svg className="ms-pz" viewBox="-100 -100 200 200" aria-hidden="true">
      <circle r="96" fill={crust.edge} />
      <circle r="92" fill={crust.fill} />
      <circle r={crust.sauceR} fill={SAUCE_BY[line.base.sauce].color} />
      <circle r={crust.sauceR - 6} fill="#FFE29A" opacity={CHEESE_BY[line.base.cheese].op} />
      {pieces.map((v, k) => <Shape key={k} v={v} />)}
    </svg>
  );
}

/**
 * The menu, right under the pizza you're building: your own pizzas first (the newest one marked NEW), then the
 * house pizzas. On the website you tap one to put it on the board; in the shop game it's there to read, so you
 * still build each customer's order yourself.
 */
export function MenuStrip() {
  const { s, store } = usePizzaBuilder();
  const inShop = !!s.shop;
  const mine = [...s.profile.menu].sort((a, b) => b.created - a.created);
  const lines: Line[] = [
    ...mine.map((m: MenuPizza, i): Line => ({
      key: 'm-' + m.id, name: m.name, price: fmt(m.price), tops: topsList(m.toppings), base: m, mine: true, tag: i === 0 ? 'NEW' : 'Yours',
      load: () => store.loadMenuPizza(m),
    })),
    ...PRESETS.map((pr, i): Line => ({
      key: 'p-' + pr.id, name: pr.name, tops: pr.tops, base: pr.base, mine: false, tag: pr.isNew && !mine.length ? 'NEW' : undefined,
      price: fmt(calculateTotals({ ...pr.base, pieces: buildPieces(pr.tops, seeded(3)), quantity: 1 }, 'pickup').unit),
      load: () => store.loadPreset(i),
    })),
  ];
  const describe = (l: Line) => {
    const counts = l.tops.reduce<Record<string, number>>((m, id) => ({ ...m, [id]: (m[id] ?? 0) + 1 }), {});
    return Object.entries(counts).map(([id, n]) => (n > 1 ? `double ${ING_BY[id]?.name.toLowerCase()}` : ING_BY[id]?.name.toLowerCase())).join(', ') || 'cheese';
  };

  return (
    <section className="ms" aria-labelledby="ms-h">
      <div className="ms-head">
        <h3 id="ms-h">📋 On the menu</h3>
        {inShop ? <span className="ms-sub">What customers can order</span> : <span className="ms-sub">Tap one to put it on your pizza</span>}
        {!mine.length && <button type="button" className="btn btn-soft btn-sm ms-write" onClick={() => store.openRoom('menu')}>✏️ Add your own</button>}
      </div>
      <ul className="ms-list">
        {lines.map((l, i) => {
          const body = (
            <>
              {l.tag && <span className={'ms-tag' + (l.tag === 'NEW' ? ' new' : '')}>{l.tag}</span>}
              <Mini line={l} seed={i} />
              <span className="ms-name">{l.name}</span>
              <span className="ms-tops">{describe(l)}</span>
              <span className="ms-price">{l.price}</span>
            </>
          );
          return (
            <li key={l.key} className={'ms-item' + (l.mine ? ' mine' : '')}>
              {inShop
                ? <div className="ms-card">{body}</div>
                : <button type="button" className="ms-card" onClick={l.load} aria-label={`Put ${l.name} on your pizza: ${describe(l)}, ${l.price}`}>{body}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
