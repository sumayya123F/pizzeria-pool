import { useId } from 'react';
import type { Look } from '../../../../game/shop';
import type { Build, Opt } from '../../../../game/shopgame';
import type { ShopArt } from './common';
import { FOOD_ART } from './food';
import { GOODS_ART } from './goods';
import { PEOPLE_ART } from './people';

/** How every shop's things are drawn. */
export const ART: Record<string, ShopArt> = { ...FOOD_ART, ...GOODS_ART, ...PEOPLE_ART };

/** The thing being built, drawn in SVG. It changes with every part you add. */
export function ItemArt({ kind, b, look, className, label }: { kind: string; b: Build; look?: Look; className?: string; label?: string }) {
  const uid = useId().replace(/:/g, '');
  const art = ART[kind];
  if (!art) return null;
  return (
    <svg viewBox="0 0 200 200" className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {art.item(b, { look, uid })}
    </svg>
  );
}

/** A tray tile's picture. */
export function OptIcon({ kind, slot, opt, size = 44 }: { kind: string; slot: string; opt: Opt; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const art = ART[kind];
  if (!art) return null;
  return (
    <svg viewBox="-20 -20 40 40" width={size} height={size} aria-hidden="true" className="sg-icon">
      {art.icon(slot, opt, uid)}
    </svg>
  );
}
