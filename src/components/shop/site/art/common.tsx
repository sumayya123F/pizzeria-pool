import type { ReactNode } from 'react';
import type { Look } from '../../../../game/shop';
import { GAMES } from '../../../../game/shopgames';
import { optOf, slotOf, type Build, type Opt } from '../../../../game/shopgame';

/** Drawing one shop's things: the item as it's built (viewBox 0 0 200 200) and the tray icons (viewBox -20 -20 40 40). */
export interface ShopArt {
  item: (b: Build, x: { look?: Look; uid: string }) => ReactNode;
  icon: (slot: string, opt: Opt, uid: string) => ReactNode;
}

const hex = (c: string) => {
  const h = c.replace('#', '');
  const f = h.length === 3 ? h.split('').map((x) => x + x).join('') : h;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16));
};
/** Blend two colours: t = 0 is a, 1 is b. */
export function mix(a: string, b: string, t: number): string {
  const [x, y] = [hex(a), hex(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export const dark = (c: string, t = 0.25) => mix(c, '#000000', t);
export const light = (c: string, t = 0.35) => mix(c, '#FFFFFF', t);

/** The colour of an option, by shop, slot and id. */
export function col(kind: string, slot: string, id: string | undefined, which: 'color' | 'color2' = 'color'): string {
  const o = id ? optOf(slotOf(GAMES[kind], slot), id) : undefined;
  return (o && (o[which] ?? o.color)) || '#CCCCCC';
}

export const INK = '#2B2118';
export const ST = { stroke: INK, strokeWidth: 2.2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
export const thin = { stroke: INK, strokeWidth: 1.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** Where something goes before it's picked: a dashed outline. */
export const ghost = { fill: 'rgba(43,33,24,.05)', stroke: 'rgba(43,33,24,.35)', strokeWidth: 2, strokeDasharray: '6 5' };

/** Fill patterns for cloth and paper. Give each instance its own id. */
export function Pat({ id, kind, bg, fg, size = 14 }: { id: string; kind: 'stripes' | 'dots' | 'checks' | 'stars' | 'diag' | 'plain'; bg: string; fg: string; size?: number }) {
  const z = size;
  return (
    <pattern id={id} width={z} height={z} patternUnits="userSpaceOnUse" patternTransform={kind === 'diag' ? 'rotate(45)' : undefined}>
      <rect width={z} height={z} fill={bg} />
      {kind === 'stripes' && <rect width={z / 2.4} height={z} fill={fg} />}
      {kind === 'diag' && <rect width={z / 2} height={z} fill={fg} />}
      {kind === 'dots' && <circle cx={z / 2} cy={z / 2} r={z / 5} fill={fg} />}
      {kind === 'checks' && (<><rect width={z / 2} height={z} fill={fg} opacity=".45" /><rect width={z} height={z / 2} fill={fg} opacity=".45" /></>)}
      {kind === 'stars' && <path d={star(z / 2, z / 2, z / 3.2, z / 7.5)} fill={fg} />}
    </pattern>
  );
}

/** A five-pointed star path. */
export function star(cx: number, cy: number, R: number, r: number, n = 5): string {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2;
    const k = i % 2 ? r : R;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * k).toFixed(1)} ${(cy + Math.sin(a) * k).toFixed(1)}`;
  }
  return d + 'Z';
}

/** A heart path centred on (cx, cy). */
export const heart = (cx: number, cy: number, s: number) =>
  `M${cx} ${cy + s * 0.9}C${cx - s * 1.6} ${cy - s * 0.1} ${cx - s * 0.9} ${cy - s * 1.3} ${cx} ${cy - s * 0.45}C${cx + s * 0.9} ${cy - s * 1.3} ${cx + s * 1.6} ${cy - s * 0.1} ${cx} ${cy + s * 0.9}Z`;

/** A plain colour swatch tile icon, with an optional second colour as stripes. */
export function Swatch({ c, c2, shape = 'round', kind }: { c: string; c2?: string; shape?: 'round' | 'circle'; kind?: 'stripes' | 'dots' }) {
  return (
    <g>
      {shape === 'circle' ? <circle r="15" fill={c} {...ST} /> : <rect x="-15" y="-15" width="30" height="30" rx="8" fill={c} {...ST} />}
      {c2 && kind === 'stripes' && <path d="M-9-13v26M0-14v28M9-13v26" stroke={c2} strokeWidth="4" />}
      {c2 && kind === 'dots' && <><circle cx="-6" cy="-6" r="3" fill={c2} /><circle cx="6" cy="6" r="3" fill={c2} /><circle cx="6" cy="-6" r="3" fill={c2} /><circle cx="-6" cy="6" r="3" fill={c2} /></>}
    </g>
  );
}

/** A little bow (two loops and a knot), centred on (x, y). */
export function Bow({ x, y, c, s = 1 }: { x: number; y: number; c: string; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0C-8-12-22-12-20 0C-22 12-8 12 0 0Z" fill={c} {...ST} />
      <path d="M0 0C8-12 22-12 20 0C22 12 8 12 0 0Z" fill={c} {...ST} />
      <path d="M-2 2l-8 16M2 2l8 16" stroke={c} strokeWidth="5" strokeLinecap="round" />
      <path d="M-2 2l-8 16M2 2l8 16" stroke={INK} strokeWidth="1" strokeLinecap="round" fill="none" opacity=".5" />
      <circle r="5" fill={dark(c, 0.15)} {...ST} />
    </g>
  );
}

/** A tiny sticker/tag face: heart, star or smiley. */
export function Badge({ kind, c, x = 0, y = 0, s = 1 }: { kind: string; c: string; x?: number; y?: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {kind === 'heart' && <path d={heart(0, 0, 9)} fill={c} {...ST} />}
      {kind === 'star' && <path d={star(0, 0, 12, 5.5)} fill={c} {...ST} />}
      {(kind === 'smile' || kind === 'smiley') && (<><circle r="10" fill={c} {...ST} /><circle cx="-3.5" cy="-2" r="1.4" fill={INK} /><circle cx="3.5" cy="-2" r="1.4" fill={INK} /><path d="M-4 3q4 4 8 0" fill="none" {...thin} /></>)}
    </g>
  );
}

/** Spread n spots over a rectangle, nicely, the same every time. */
export function spots(n: number, x0: number, y0: number, w: number, h: number, cols?: number): [number, number][] {
  const c = cols ?? Math.max(1, Math.ceil(Math.sqrt((n * w) / h)));
  const rows = Math.max(1, Math.ceil(n / c));
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / c);
    const k = i % c;
    const inRow = r === rows - 1 ? n - r * c : c;
    const dx = w / Math.max(1, inRow);
    out.push([x0 + dx * (k + 0.5) + (r % 2 ? 3 : -3), y0 + h - (h / rows) * (r + 0.5)]);
  }
  return out;
}

export const has = (b: Build, slot: string) => (b[slot] ?? []).length > 0;
export const first = (b: Build, slot: string) => b[slot]?.[0];
