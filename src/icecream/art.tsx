// Sundae Shore drawings: scoops, cones, cups, tubs and little bits. Simple cartoon SVG, no images.
import { ADD_BY, MIXIN_BY, type BitShape, type Flavour } from './data';
import { seeded } from '../lib/svg';

const darker = (hex: string, k = 0.78) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(v * k).toString(16).padStart(2, '0');
  return '#' + c((n >> 16) & 255) + c((n >> 8) & 255) + c(n & 255);
};
export { darker };

/** One scoop of ice cream, centred at (x, y), radius r. Drips at the bottom; bits and a ribbon if it has them. */
export function Scoop({ x, y, r, f, seed = 1, squash = 1 }: { x: number; y: number; r: number; f: Pick<Flavour, 'color' | 'bits' | 'ribbon'>; seed?: number; squash?: number }) {
  const rnd = seeded(seed * 31 + 7);
  const edge = darker(f.color, 0.86);
  const rim = Array.from({ length: 5 }, (_, i) => ({ cx: x - r * 0.78 + i * r * 0.39, cy: y + r * (0.62 + rnd() * 0.12), r: r * (0.24 + rnd() * 0.06) }));
  const bits = (f.bits ?? []).flatMap((b, k) => Array.from({ length: 4 }, (_, i) => {
    const a = rnd() * Math.PI * 2;
    const d = rnd() * r * 0.7;
    return <BitShapeIcon key={`${k}-${i}`} shape={(MIXIN_BY[b] ?? ADD_BY[b])?.shape ?? 'chip'} color={(MIXIN_BY[b] ?? ADD_BY[b])?.color ?? '#3E2416'} x={x + Math.cos(a) * d} y={y - r * 0.1 + Math.sin(a) * d * 0.7} s={r * 0.13} rot={rnd() * 360} />;
  }));
  return (
    <g transform={squash !== 1 ? `translate(${x} ${y + r * 0.5}) scale(${1 / squash} ${squash}) translate(${-x} ${-y - r * 0.5})` : undefined}>
      {rim.map((c, i) => <circle key={i} cx={c.cx} cy={c.cy} r={c.r + r * 0.03} fill={edge} />)}
      <circle cx={x} cy={y} r={r} fill={f.color} stroke={edge} strokeWidth={r * 0.06} />
      {rim.map((c, i) => <circle key={'f' + i} cx={c.cx} cy={c.cy} r={c.r} fill={f.color} />)}
      {f.ribbon && <path d={`M${x - r * 0.7} ${y - r * 0.1} q${r * 0.35} ${-r * 0.45} ${r * 0.7} 0 t${r * 0.7} 0`} fill="none" stroke={f.ribbon} strokeWidth={r * 0.16} strokeLinecap="round" opacity=".85" />}
      {bits}
      <ellipse cx={x - r * 0.38} cy={y - r * 0.42} rx={r * 0.22} ry={r * 0.13} fill="#fff" opacity=".55" transform={`rotate(-30 ${x - r * 0.38} ${y - r * 0.42})`} />
    </g>
  );
}

/** A small bit: chip, nut, berry, leaf… */
export function BitShapeIcon({ shape, color, x, y, s, rot = 0 }: { shape: BitShape; color: string; x: number; y: number; s: number; rot?: number }) {
  const t = `translate(${x} ${y}) rotate(${rot}) scale(${s})`;
  const ink = darker(color, 0.7);
  switch (shape) {
    case 'berry': return <g transform={t}><circle r="1" fill={color} stroke={ink} strokeWidth=".15" /><circle cx="-.3" cy="-.3" r=".25" fill="#fff" opacity=".5" /></g>;
    case 'leaf': return <g transform={t}><path d="M-1.2 0Q0-1.2 1.2 0Q0 1.2-1.2 0Z" fill={color} stroke={ink} strokeWidth=".15" /></g>;
    case 'chip': return <g transform={t}><path d="M-.9 .6L0-1 .9 .6Z" fill={color} /></g>;
    case 'nut': return <g transform={t}><ellipse rx="1.1" ry=".75" fill={color} stroke={ink} strokeWidth=".15" /></g>;
    case 'drop': return <g transform={t}><path d="M0-1.2Q1 .2 0 1Q-1 .2 0-1.2Z" fill={color} /></g>;
    case 'sprinkle': return <g transform={t}><rect x="-1" y="-.3" width="2" height=".6" rx=".3" fill={color} /></g>;
    case 'puff': return <g transform={t}><rect x="-.9" y="-.7" width="1.8" height="1.4" rx=".5" fill={color} stroke={ink} strokeWidth=".15" /></g>;
    case 'cube': return <g transform={t}><rect x="-.8" y="-.8" width="1.6" height="1.6" rx=".25" fill={color} stroke={ink} strokeWidth=".15" /></g>;
    case 'slice': return <g transform={t}><circle r="1" fill={color} stroke={ink} strokeWidth=".15" /><circle r=".25" fill={ink} opacity=".5" /></g>;
    case 'pod': return <g transform={t}><path d="M-1.3 .2Q0-.6 1.3 .2" stroke={color} strokeWidth=".5" fill="none" strokeLinecap="round" /></g>;
    case 'powder': return <g transform={t}><circle r=".5" fill={color} /><circle cx=".8" cy=".4" r=".35" fill={color} /><circle cx="-.7" cy=".5" r=".4" fill={color} /></g>;
    case 'chunk': return <g transform={t}><path d="M-1-.6L.4-1 1 .3 0 1-1 .4Z" fill={color} stroke={ink} strokeWidth=".15" /></g>;
  }
}

/** A cone or a cup, its top edge centred at (x, y), `w` wide. */
export function Vessel({ x, y, w, kind }: { x: number; y: number; w: number; kind: 'waffle' | 'sugar' | 'cup' | 'cone' | null }) {
  if (!kind) return <ellipse cx={x} cy={y + 4} rx={w / 2} ry={w * 0.1} fill="rgba(0,0,0,.08)" />;
  if (kind === 'cup') {
    const h = w * 0.62;
    return (
      <g>
        <path d={`M${x - w / 2} ${y}L${x - w * 0.36} ${y + h}H${x + w * 0.36}L${x + w / 2} ${y}Z`} fill="#FF9EB7" stroke="#D9668A" strokeWidth="2.5" strokeLinejoin="round" />
        {[0.2, 0.5, 0.8].map((k) => <path key={k} d={`M${x - w / 2 + w * k - 4} ${y + 2}l${w * -0.03} ${h - 4}`} stroke="#fff" strokeWidth="5" opacity=".55" />)}
        <rect x={x - w / 2 - 3} y={y - 4} width={w + 6} height="8" rx="4" fill="#FFC2D3" stroke="#D9668A" strokeWidth="2" />
      </g>
    );
  }
  const h = w * 1.25;
  const waffle = kind === 'waffle' || kind === 'cone';
  return (
    <g>
      <path d={`M${x - w / 2} ${y}L${x} ${y + h}L${x + w / 2} ${y}Z`} fill={waffle ? '#E9B872' : '#F2CF8E'} stroke="#B9844C" strokeWidth="2.5" strokeLinejoin="round" />
      {waffle && <g stroke="#C98F4E" strokeWidth="2" opacity=".8">
        {[0.25, 0.5, 0.75].map((k) => <line key={'a' + k} x1={x - w / 2 + w * k} y1={y} x2={x + (w * k) / 4} y2={y + h * (1 - k * 0.2)} />)}
        {[0.25, 0.5, 0.75].map((k) => <line key={'b' + k} x1={x + w / 2 - w * k} y1={y} x2={x - (w * k) / 4} y2={y + h * (1 - k * 0.2)} />)}
      </g>}
      {!waffle && <rect x={x - w / 2 - 2} y={y - 3} width={w + 4} height={w * 0.22} rx="3" fill="#F2CF8E" stroke="#B9844C" strokeWidth="2" />}
    </g>
  );
}

/** A stack of scoops on a vessel. Scoops bottom to top. */
export function ScoopStack({ x, y, w, vessel, scoops, seed = 3 }: { x: number; y: number; w: number; vessel: 'waffle' | 'sugar' | 'cup' | null; scoops: { f: Pick<Flavour, 'color' | 'bits' | 'ribbon'>; size: number }[]; seed?: number }) {
  let top = y + (vessel === 'cup' ? 6 : 2);
  const balls = scoops.map((s, i) => {
    const r = (w / 2) * 0.82 * Math.max(0.45, Math.min(1.35, s.size));
    const cy = top - r * 0.62;
    top = cy - r * 0.55;
    return <Scoop key={i} x={x + (i % 2 ? 2 : -2)} y={cy} r={r} f={s.f} seed={seed + i} />;
  });
  return <g>{vessel === 'cup' ? <>{balls}<Vessel x={x} y={y} w={w} kind="cup" /></> : <><Vessel x={x} y={y} w={w} kind={vessel} />{balls}</>}</g>;
}

/** A tub in the freezer, filled to `n` of `max`. */
export function TubArt({ f, n, max = 12, size = 64 }: { f: Pick<Flavour, 'color' | 'bits' | 'ribbon'>; n: number; max?: number; size?: number }) {
  const fill = Math.max(0, Math.min(1, n / max));
  return (
    <svg width={size} height={size * 0.8} viewBox="0 0 80 64" aria-hidden="true">
      <path d="M8 14h64l-6 46H14z" fill="#E8F1F8" stroke="#9DB6CC" strokeWidth="2.5" strokeLinejoin="round" />
      {fill > 0 && <path d={`M${8 + 6 * (1 - fill)} ${60 - 46 * fill}h${64 - 12 * (1 - fill)}l-${6 * fill} ${46 * fill}H14z`} fill={f.color} />}
      {fill > 0 && <path d={`M${10 + 6 * (1 - fill)} ${60 - 46 * fill} q8 -6 16 0 t16 0 t16 0 t16 0`} fill={f.color} stroke={darker(f.color, 0.85)} strokeWidth="1.5" />}
      {f.ribbon && fill > 0.2 && <path d={`M18 ${60 - 30 * fill} q12 -8 24 0 t24 0`} stroke={f.ribbon} strokeWidth="3" fill="none" opacity=".8" />}
      <rect x="4" y="8" width="72" height="8" rx="4" fill="#CFE0EE" stroke="#9DB6CC" strokeWidth="2" />
    </svg>
  );
}

/** A little bottle or jar for the shelves. */
export function Jar({ color, label, size = 44 }: { color: string; label?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <rect x="9" y="4" width="22" height="6" rx="2" fill={darker(color, 0.75)} />
      <path d="M8 12q0-3 4-3h16q4 0 4 3v20q0 5-5 5H13q-5 0-5-5z" fill={color} stroke={darker(color, 0.7)} strokeWidth="1.8" />
      <rect x="11" y="18" width="18" height="10" rx="3" fill="#fff" opacity=".85" />
      {label && <text x="20" y="26" textAnchor="middle" fontSize="8" fontWeight="800" fill="#5A3A22" fontFamily="Nunito,sans-serif">{label}</text>}
      <path d="M12 14v14" stroke="#fff" strokeWidth="2.5" opacity=".35" strokeLinecap="round" />
    </svg>
  );
}

/** A churn ingredient or mix-in as a tile picture. */
export function BitTile({ id, size = 40 }: { id: string; size?: number }) {
  const b = ADD_BY[id] ?? MIXIN_BY[id.replace(/^mix:/, '')];
  if (!b) return null;
  return (
    <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden="true">
      <circle r="18" fill="#fff" opacity=".7" />
      {[[-6, -4, 0], [6, -3, 40], [0, 7, 80], [-8, 7, 120], [8, 8, 160]].map(([x, y, r], i) => <BitShapeIcon key={i} shape={b.shape} color={b.color} x={x} y={y} s={4.2} rot={r} />)}
    </svg>
  );
}

/** A little speech-free coin. */
export const Coin = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#FFC94A" stroke="#C98A00" strokeWidth="2" /><path d="M10 5v10M7.5 7.5h4a1.6 1.6 0 0 1 0 3.2h-3a1.6 1.6 0 0 0 0 3.2h4" stroke="#8A5A00" strokeWidth="1.6" fill="none" strokeLinecap="round" /></svg>
);

export const Stars = ({ n, label }: { n: number; label?: string }) => (
  <span className="ic-stars" role="img" aria-label={label ?? `${n} of 3 stars`}>
    {[0, 1, 2].map((i) => <span key={i} className={i < n ? 'on' : ''} aria-hidden="true">★</span>)}
  </span>
);
