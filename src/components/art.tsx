import { BLOBS_REG, BLOBS_XL, CHEESE_BY, CRUST_ART, CRUST_BY, SAUCE_BY, shapeVM, type ShapeVM } from '../data/ingredients';
import { pieceTf, sortByLayer } from '../lib/scatter';
import type { Pizza } from '../lib/types';

/** One ingredient piece: a base path plus an optional detail path. */
export function Shape({ v }: { v: ShapeVM }) {
  return (
    <g transform={v.tf}>
      <path className="ev" d={v.ad} fill={v.af} stroke={v.as} />
      {v.bd && <path className="ev" d={v.bd} fill={v.bf} />}
    </g>
  );
}

/** Crust, sauce and cheese layers of a pizza (no toppings). */
export function PizzaBase({ pizza, sauceCls, highlight = true }: { pizza: Pizza; sauceCls?: string; highlight?: boolean }) {
  const crust = CRUST_BY[pizza.crust];
  const art = CRUST_ART[pizza.crust];
  const ch = CHEESE_BY[pizza.cheese];
  const blobs = (pizza.cheese === 'extra' ? BLOBS_XL : BLOBS_REG).slice(0, ch.blobs);
  const sauce = <path d={art.sauceD} fill={SAUCE_BY[pizza.sauce].color} />;
  return (
    <>
      <circle r={crust.r} fill={crust.edge} />
      <circle r={crust.r - 3} fill={crust.fill} />
      {art.speckles.map((s, i) => <path key={i} d={s.d} fill={s.fill} />)}
      {highlight && <path className="ev" d={art.highlight} fill="rgba(255,255,255,0.18)" />}
      {art.stuffed.map((s, i) => <path key={i} d={s.d} fill="#FFD66B" />)}
      {sauceCls ? <g className={sauceCls}>{sauce}</g> : sauce}
      <path d={art.cheeseD} fill="#FFE29A" opacity={ch.op} />
      {blobs.map((b, i) => <path key={i} d={b.d} fill="#FFF1C6" opacity={0.92} />)}
    </>
  );
}

/** A static, non-interactive pizza drawing (review dialog). */
export function StaticPizza({ pizza, label }: { pizza: Pizza; label: string }) {
  return (
    <svg viewBox="-100 -100 200 200" role="img" aria-label={label}>
      <PizzaBase pizza={pizza} highlight={false} />
      {sortByLayer(pizza.pieces).map((p) => <Shape key={p.id} v={shapeVM(p.ingredientId, pieceTf(p))} />)}
    </svg>
  );
}

export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true">
      <circle r="46" fill="#D9A066" />
      <circle r="38" fill="#E63B2E" />
      <circle r="31" fill="#FFC94A" />
      <circle cx="-12" cy="-10" r="7" fill="#B3302A" />
      <circle cx="12" cy="4" r="7" fill="#B3302A" />
      <circle cx="-6" cy="16" r="6" fill="#B3302A" />
      <path d="M0 0 L46 -12 A46 46 0 0 1 30 35 Z" fill="var(--bg)" />
    </svg>
  );
}

export const Star = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z" />
  </svg>
);

export const CloseIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
