// Bakery Bay's drawings: cartoon bakes in warm pastels, Rosa in her hat, and the sea outside.
import type { ReactNode } from 'react';
import { Customer, type Mood } from '../components/shop/Customer';
import type { Look } from '../game/shop';
import { PRODUCTS, type ProductId } from './recipes';
import { crustColor, mixHex } from './skills';

export const INK = '#5A3418';
const st = { stroke: INK, strokeWidth: 2.4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
const thin = { ...st, strokeWidth: 1.5 };
const SPRINKLE = ['#FF6FA8', '#5BC0EB', '#FFD24A', '#7BD394', '#B68CFF'];

/**
 * One bake, in a 100 × 100 box. `d` is how baked it is (0 raw dough, 1 golden, more is darker);
 * `tint` is its frosting or glaze; `plain` leaves the decoration off (still in the kitchen).
 */
export function Bake({ id, d = 1, tint, plain = false, rise = 1 }: { id: ProductId; d?: number; tint?: string; plain?: boolean; rise?: number }) {
  const p = PRODUCTS[id];
  const c = crustColor(p, d);
  const hi = mixHex(c, '#FFFFFF', 0.35);
  const sh = mixHex(c, '#3A1A08', 0.22);
  const s = 0.82 + 0.18 * Math.min(1, rise);
  const deco = !plain;
  let g: ReactNode = null;
  switch (id) {
    case 'loaf':
      g = (
        <g>
          <path d="M12 66q-4-22 18-28q20-10 40 0q22 6 18 28q-2 12-38 12t-38-12z" fill={c} {...st} />
          <path d="M26 46q8 14 2 28M44 40q8 16 2 36M62 40q8 16 2 36M78 48q6 12 0 24" fill="none" stroke={sh} strokeWidth="3" strokeLinecap="round" />
          <path d="M22 52q6-8 14-10M40 46q6-6 14-6" stroke={hi} strokeWidth="3" fill="none" strokeLinecap="round" opacity=".8" />
          {d > 0.6 && [20, 34, 52, 68, 30, 58].map((x, i) => <ellipse key={i} cx={x} cy={i < 4 ? 50 + (i % 2) * 4 : 60} rx="1.6" ry="1" fill="#FFF6E0" opacity=".9" />)}
        </g>
      );
      break;
    case 'croissant':
      g = (
        <g>
          <path d="M10 64q-2-16 14-18l8 18z" fill={c} {...st} />
          <path d="M90 64q2-16-14-18l-8 18z" fill={c} {...st} />
          <path d="M22 48q8-16 20-16l4 32-16 4z" fill={mixHex(c, '#FFFFFF', 0.08)} {...st} />
          <path d="M78 48q-8-16-20-16l-4 32 16 4z" fill={mixHex(c, '#FFFFFF', 0.08)} {...st} />
          <path d="M38 32q12-10 24 0l-2 36h-20z" fill={mixHex(c, '#FFFFFF', 0.16)} {...st} />
          <path d="M42 42q8-3 16 0M41 52q9-3 18 0" stroke={hi} strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </g>
      );
      break;
    case 'cookie':
      g = (
        <g>
          <circle cx="50" cy="52" r="34" fill={c} {...st} />
          <circle cx="50" cy="52" r="27" fill={tint && deco ? tint : 'none'} opacity={tint && deco ? 0.95 : 0} />
          {deco && tint && (<><circle cx="40" cy="46" r="3.4" fill={INK} /><circle cx="60" cy="46" r="3.4" fill={INK} /><path d="M38 60q12 10 24 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" /></>)}
          {!tint && [[36, 40], [60, 38], [66, 58], [44, 64], [52, 50]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2.6" fill={sh} />)}
          <path d="M26 44q6-16 22-18" stroke={hi} strokeWidth="3" fill="none" strokeLinecap="round" opacity=".7" />
        </g>
      );
      break;
    case 'cake': {
      const f = deco ? tint ?? '#FFFDF6' : undefined;
      g = (
        <g>
          <ellipse cx="50" cy="84" rx="42" ry="7" fill="#E9EEF3" {...thin} />
          <path d="M14 46v32q36 12 72 0V46z" fill={c} {...st} />
          {f && <path d="M14 46v32q36 12 72 0V46z" fill={f} opacity=".95" />}
          <path d="M15 62q35 10 70 0" stroke={f ? mixHex(f, '#000000', 0.12) : '#FFF2D8'} strokeWidth="4" fill="none" />
          <ellipse cx="50" cy="46" rx="36" ry="10" fill={f ?? hi} {...st} />
          {f && [22, 36, 50, 64, 78].map((x, i) => <circle key={i} cx={x} cy={54 + Math.abs(i - 2) * -1.6} r="4.2" fill={f} {...thin} />)}
          {deco && [[36, 42], [50, 38], [64, 42]].map(([x, y], i) => <g key={i}><path d={`M${x} ${y - 4}q2-8 7-9`} fill="none" stroke="#3E7A2A" strokeWidth="1.6" /><circle cx={x} cy={y} r="5" fill="#D7263D" {...thin} /></g>)}
        </g>
      );
      break;
    }
    case 'cupcake': {
      const f = deco ? tint ?? '#FF9EC4' : undefined;
      g = (
        <g>
          <path d="M22 54h56l-8 34H30z" fill="#9CD3F2" {...st} />
          <path d="M34 56l2 30M46 56v30M58 56l-1 30M68 56l-3 30" stroke="#fff" strokeWidth="2.4" opacity=".8" />
          <path d="M20 56q0-20 30-22q30 2 30 22z" fill={c} {...st} />
          {f && <path d="M22 54q-4-14 12-16q-2-12 16-14q18 2 16 14q16 2 12 16q-28 6-56 0z" fill={f} {...st} />}
          {f && <path d="M38 34q12-8 24 0M32 46q18 6 36 0" stroke={mixHex(f, '#FFFFFF', 0.5)} strokeWidth="2.6" fill="none" strokeLinecap="round" />}
          {f && [[36, 42], [50, 30], [62, 44], [44, 50], [58, 36]].map(([x, y], i) => <rect key={i} x={x - 3} y={y - 1} width="6" height="2.4" rx="1.2" fill={SPRINKLE[i % 5]} transform={`rotate(${i * 40} ${x} ${y})`} />)}
          {f && <circle cx="50" cy="20" r="5" fill="#D7263D" {...thin} />}
        </g>
      );
      break;
    }
    case 'doughnut': {
      const f = deco ? tint ?? '#FF8DB8' : undefined;
      g = (
        <g>
          <circle cx="50" cy="52" r="36" fill={c} {...st} />
          {f && <path d="M50 20a32 32 0 1 1-0.1 0zM50 40a12 12 0 1 0 0.1 0z" fill={f} fillRule="evenodd" />}
          {f && <path d="M20 58q4 8 8 4t6 6 8-2" stroke={f} strokeWidth="6" fill="none" strokeLinecap="round" />}
          <circle cx="50" cy="52" r="12" fill="var(--bb-hole, #FFF4E6)" {...st} />
          {f && [[30, 40], [64, 32], [72, 56], [36, 70], [58, 74], [26, 54], [48, 30]].map(([x, y], i) => <rect key={i} x={x - 3.5} y={y - 1.2} width="7" height="2.6" rx="1.3" fill={SPRINKLE[i % 5]} transform={`rotate(${i * 50} ${x} ${y})`} />)}
          <path d="M26 36q10-12 24-14" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".45" />
        </g>
      );
      break;
    }
    case 'eclair': {
      const f = deco ? tint ?? '#5A341C' : undefined;
      g = (
        <g>
          <rect x="8" y="40" width="84" height="28" rx="14" fill={c} {...st} />
          {f && <path d="M12 46q0-6 10-6h56q10 0 10 6v4q-4 4-8 2t-8 2-8-2-8 2-8-2-8 2-8-2-8 2-8-2z" fill={f} {...thin} />}
          {f && <path d="M22 44h40" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".45" />}
          {!f && <path d="M18 48h64M18 56h64" stroke={sh} strokeWidth="2" strokeDasharray="5 5" />}
        </g>
      );
      break;
    }
  }
  return <g transform={`translate(50 ${id === 'cake' ? 64 : 56}) scale(${s}) translate(-50 ${id === 'cake' ? -64 : -56})`}>{g}</g>;
}

export function BakeIcon({ id, size = 44, d, tint, plain, className }: { id: ProductId; size?: number; d?: number; tint?: string; plain?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className={className}>
      <Bake id={id} d={d} tint={tint} plain={plain} />
    </svg>
  );
}

/** A tray of one batch, as it sits in the oven (0 0 120 60). */
export function Tray({ id, d, rise = 1 }: { id: ProductId; d: number; rise?: number }) {
  const n = id === 'cake' ? 1 : id === 'loaf' ? 2 : 3;
  const w = 120 / n;
  return (
    <svg viewBox="0 0 120 64" className="bb-tray-svg" aria-hidden="true">
      <rect x="2" y="52" width="116" height="8" rx="3" fill="#9AA3AD" stroke="#5B636C" strokeWidth="1.5" />
      {Array.from({ length: n }, (_, i) => (
        <svg key={i} x={i * w + (w - 56) / 2} y={0} width={56} height={56} viewBox="0 0 100 100">
          <Bake id={id} d={d} plain rise={rise} />
        </svg>
      ))}
    </svg>
  );
}

/** Rosa, the head baker, in her tall white hat. */
export function Rosa({ size = 72, mood = 'happy' }: { size?: number; mood?: Mood }) {
  return (
    <span className="bb-rosa" style={{ width: size, height: size * 1.2 }} aria-hidden="true">
      <Customer look={ROSA_LOOK} mood={mood} size={size} />
      <svg viewBox="0 0 100 120" className="bb-hat">
        <circle cx="36" cy="16" r="12" fill="#fff" stroke="#D8CBB8" strokeWidth="2" />
        <circle cx="64" cy="16" r="12" fill="#fff" stroke="#D8CBB8" strokeWidth="2" />
        <circle cx="50" cy="9" r="13" fill="#fff" stroke="#D8CBB8" strokeWidth="2" />
        <rect x="29" y="18" width="42" height="12" rx="4" fill="#fff" stroke="#D8CBB8" strokeWidth="2" />
      </svg>
    </span>
  );
}
export const ROSA_LOOK: Look = { skin: '#E8B48F', hair: '#5A3A22', hairStyle: 3, shirt: '#F2E3C6' };

/** The sea through the shop window. */
export function SeaView() {
  return (
    <svg className="bb-sea" viewBox="0 0 400 120" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="bbsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--bb-sky1)" /><stop offset="1" stopColor="var(--bb-sky2)" /></linearGradient>
      </defs>
      <rect width="400" height="120" fill="url(#bbsky)" />
      <circle cx="330" cy="34" r="16" fill="var(--bb-sun)" />
      <g fill="var(--bb-cloud)"><ellipse cx="80" cy="30" rx="26" ry="9" /><ellipse cx="96" cy="24" rx="16" ry="9" /><ellipse cx="230" cy="18" rx="20" ry="7" /></g>
      <path className="bb-gull" d="M160 40q6-6 12 0q6-6 12 0" fill="none" stroke="var(--bb-gullc)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M0 74q25-8 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0v46H0z" fill="var(--bb-sea1)" />
      <path className="bb-wave" d="M-50 86q25-8 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0v34H-50z" fill="var(--bb-sea2)" />
      <g transform="translate(250 56)"><path d="M0 18h34l-6 8H6z" fill="#E0403A" /><path d="M16 0v18" stroke="#fff" strokeWidth="2" /><path d="M17 2l12 12H17z" fill="#fff" /></g>
      <rect x="0" y="104" width="400" height="16" fill="var(--bb-sand)" />
    </svg>
  );
}

/** A shopper's patience as a little ring around a number of seconds. */
export function PatienceRing({ frac, size = 30 }: { frac: number; size?: number }) {
  const f = Math.max(0, Math.min(1, frac));
  const c = f > 0.5 ? '#3DAA6A' : f > 0.25 ? '#F0A92E' : '#E0403A';
  const r = 12;
  const len = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 30 30" width={size} height={size} className={'bb-ring' + (f < 0.25 ? ' low' : '')} aria-hidden="true">
      <circle cx="15" cy="15" r={r} fill="var(--bb-card)" stroke="var(--bb-line)" strokeWidth="4" />
      <circle cx="15" cy="15" r={r} fill="none" stroke={c} strokeWidth="4" strokeDasharray={`${len * f} ${len}`} transform="rotate(-90 15 15)" strokeLinecap="round" />
      <text x="15" y="19" textAnchor="middle" fontSize="11" fontWeight="900" fill="currentColor">{f > 0.5 ? '☺' : f > 0.25 ? '😐' : '!'}</text>
    </svg>
  );
}
