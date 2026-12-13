// Latte Lagoon's pictures, all drawn here in SVG: the café by the sea (with your decorations, wall colour and the
// season), the chalkboard, and the cup you're making as it fills up.
import { useId } from 'react';
import { DRINKS, FRUITS, SYRUPS, TEAS, THEMES, type CafeOrder, type DrinkId, type Season } from './menu';
import type { Made, Pt } from './grade';

/** The café, from the beach: awning, counter, espresso machine and whatever you've decorated it with. */
export function CafeScene({ decor = [], theme = 'lagoon', season, special, small, label }: { decor?: string[]; theme?: string; season: Season; special?: DrinkId | null; small?: boolean; label?: string }) {
  const th = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  const has = (d: string) => decor.includes(d);
  const night = theme === 'night';
  return (
    <svg className={'cf-scene' + (small ? ' small' : '')} viewBox="0 0 360 200" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <rect width="360" height="200" rx="20" fill={night ? '#1B2A44' : '#BDE8F2'} />
      {night ? <circle cx="300" cy="30" r="12" fill="#FFF3C4" /> : <circle cx="306" cy="30" r="16" fill="#FFE28A" />}
      <path d="M0 70q30-8 60 0t60 0 60 0 60 0 60 0 60 0v14H0z" fill={night ? '#22507A' : '#3FB5C4'} />
      {/* the café wall */}
      <rect x="20" y="58" width="320" height="142" fill={th.wall} />
      {/* awning */}
      {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${20 + i * 32} 48h32v20q-16 10-32 0z`} fill={i % 2 ? '#FFF4E6' : th.trim} />)}
      <rect x="20" y="40" width="320" height="10" rx="4" fill={th.trim} />
      <text x="180" y="35" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight="700" fontSize="20" fill={night ? '#FFE9B0' : '#14524F'}>Latte Lagoon</text>
      {/* window to the sea */}
      <rect x="40" y="84" width="92" height="58" rx="10" fill={night ? '#1E3B5E' : '#DDF4F8'} stroke="#6B4226" strokeWidth="5" />
      <path d="M42 120q22-8 44 0t44 0v20H42z" fill={night ? '#2C6A8E' : '#6CCFD8'} />
      {/* chalkboard */}
      <rect x="250" y="80" width="74" height="60" rx="6" fill="#2F3A36" stroke="#8B5E3C" strokeWidth="4" />
      <text x="287" y="98" textAnchor="middle" fontSize="10" fill="#FFF4E6" fontWeight="700">TODAY</text>
      <text x="287" y="114" textAnchor="middle" fontSize="11" fill="#FFE28A" fontWeight="800">{special ? DRINKS[special].name : 'Coffee'}</text>
      <text x="287" y="130" textAnchor="middle" fontSize="16">{special ? DRINKS[special].emoji : '☕'}</text>
      {/* counter and machine */}
      <rect x="20" y="150" width="320" height="50" fill="#6B4226" />
      <rect x="20" y="146" width="320" height="8" rx="3" fill="#8B5E3C" />
      <rect x="150" y="104" width="76" height="44" rx="8" fill="#C9CED6" stroke="#7D838F" strokeWidth="3" />
      <rect x="160" y="112" width="56" height="10" rx="4" fill={th.trim} />
      <rect x="170" y="128" width="10" height="12" fill="#3B3550" /><rect x="196" y="128" width="10" height="12" fill="#3B3550" />
      <path d="M168 138h40l-4 10h-32z" fill="#FFF4E6" />
      {/* cups on the counter */}
      {[56, 88, 250, 286].map((x, i) => <g key={x} transform={`translate(${x} 128)`}><path d="M0 0h18l-2 18H2z" fill={i % 2 ? '#FFF4E6' : '#E7D3B8'} /><rect x="-1" y="-3" width="20" height="4" rx="2" fill="#6B4226" /></g>)}
      {/* decorations */}
      {has('plants') && <g><rect x="24" y="168" width="20" height="18" rx="3" fill="#C9823F" /><path d="M34 168q-16-22-22-8M34 168q16-24 22-10M34 168q0-30 4-34" stroke="#2F8F46" strokeWidth="5" fill="none" strokeLinecap="round" /></g>}
      {has('lights') && Array.from({ length: 12 }, (_, i) => <circle key={i} className="cf-bulb" style={{ animationDelay: `${i * 0.2}s` }} cx={30 + i * 27} cy={62 + (i % 2) * 5} r="3.2" fill={['#FFE28A', '#FF8FB1', '#7FD8B5'][i % 3]} />)}
      {has('surfboard') && <g transform="rotate(-12 150 90)"><ellipse cx="150" cy="86" rx="8" ry="26" fill="#FF8F6B" /><path d="M150 62v48" stroke="#FFF4E6" strokeWidth="2" /></g>}
      {has('chime') && <g><path d="M236 58v10" stroke="#8B5E3C" strokeWidth="2" />{[228, 236, 244].map((x) => <path key={x} d={`M${x} 68v8`} stroke="#8B5E3C" strokeWidth="1.5" />)}{[228, 236, 244].map((x) => <circle key={'s' + x} cx={x} cy={80} r="3" fill="#FFD9C9" />)}</g>}
      {has('tank') && <g><rect x="96" y="156" width="46" height="30" rx="4" fill="#7FD3E8" stroke="#FFF4E6" strokeWidth="2" opacity=".95" /><path className="cf-fish" d="M110 170q6-6 12 0q-6 6-12 0zm12 0l5-4v8z" fill="#F28B2F" /></g>}
      {has('records') && <g><rect x="300" y="156" width="30" height="22" rx="3" fill="#8B5E3C" /><circle cx="315" cy="162" r="9" fill="#232529" /><circle cx="315" cy="162" r="3" fill="#E0674F" /></g>}
      {has('lifebuoy') && <g><circle cx="230" cy="96" r="11" fill="none" stroke="#E2412F" strokeWidth="6" /><circle cx="230" cy="96" r="11" fill="none" stroke="#FFF" strokeWidth="6" strokeDasharray="6 11" /></g>}
      {/* the season */}
      {season === 'winter' && Array.from({ length: 14 }, (_, i) => <circle key={i} cx={(i * 53) % 360} cy={8 + ((i * 37) % 60)} r="2.4" fill="#FFF" opacity=".9" />)}
      {season === 'spring' && Array.from({ length: 8 }, (_, i) => <circle key={i} cx={30 + i * 42} cy={52 + (i % 2) * 8} r="4" fill="#FFB7D0" />)}
      {season === 'summer' && <g><path d="M346 200V120" stroke="#8B5E3C" strokeWidth="6" /><path d="M346 120q-26-6-34 8M346 120q26-8 34 6M346 120q-8-20-24-22" stroke="#2F8F46" strokeWidth="6" fill="none" strokeLinecap="round" /></g>}
      {season === 'autumn' && <g>{[60, 120, 200, 320].map((x, i) => <ellipse key={x} cx={x} cy={188 + (i % 2) * 4} rx="6" ry="4" fill={['#E07A2E', '#C9452F', '#E9B33D', '#B85A1A'][i]} />)}<circle cx="38" cy="140" r="9" fill="#F28B2F" /><rect x="36" y="128" width="4" height="5" fill="#2F8F46" /></g>}
    </svg>
  );
}

const CUP_H: Record<string, number> = { S: 0.78, M: 0.9, L: 1 };
/** The cup as it fills up: mug or to-go cup, coffee, milk, foam, cream, toppings and the lid. */
export function CupView({ o, m, size = 150 }: { o: CafeOrder; m: Made; size?: number }) {
  const cid = 'cfc' + useId().replace(/:/g, '');
  const k = CUP_H[m.cup?.size ?? 'M'];
  const clear = o.drink.kind === 'iced' || o.drink.kind === 'smoothie';
  const toGo = m.cup?.toGo ?? o.toGo;
  const w = 64 * k, h = 82 * k, x = 60 - w / 2, top = 112 - h;
  const layers: { c: string; f: number }[] = [];
  if (m.shots.length) layers.push({ c: DRINKS.espresso.colour, f: 0.18 * Math.min(2, m.shots.length) });
  if (m.choc) layers.push({ c: '#5A2E18', f: 0.1 });
  if (m.tea) layers.push({ c: TEAS[m.tea.kind].colour, f: 0.75 });
  if (m.blend) layers.push({ c: m.blend.fruits.length ? FRUITS[m.blend.fruits[0]].colour : '#ddd', f: 0.85 });
  if (m.milk && m.milk.kind !== 'none') { layers.push({ c: m.choc ? '#8A5333' : m.milk.kind === 'oat' ? '#F1E4CC' : '#FBF6EE', f: o.drink.kind === 'tea' ? 0.12 : 0.5 }); if (m.milk.foam > 0.1) layers.push({ c: '#FFFDF8', f: Math.min(0.3, m.milk.foam * 0.3) }); }
  const syrup = m.syrups[0];
  let y = 112;
  const fill = (f: number) => Math.min(h - 6, f * h);
  return (
    <svg className="cf-cup" width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <ellipse cx="60" cy="114" rx="42" ry="5" fill="#00000022" />
      {!m.cup ? <text x="60" y="70" textAnchor="middle" fontSize="34">🫙</text> : (
        <>
          {!toGo && <path d={`M${x + w - 2} ${top + 18 * k}q${20 * k} 0 ${18 * k} ${22 * k}t${-18 * k} ${20 * k}`} stroke="#E9E2D3" strokeWidth={7 * k} fill="none" />}
          <clipPath id={cid}><path d={toGo ? `M${x} ${top}h${w}l-${6 * k} ${h}h-${w - 12 * k}z` : `M${x} ${top}h${w}v${h - 8}q0 8-8 8h-${w - 16}q-8 0-8-8z`} /></clipPath>
          <path d={toGo ? `M${x} ${top}h${w}l-${6 * k} ${h}h-${w - 12 * k}z` : `M${x} ${top}h${w}v${h - 8}q0 8-8 8h-${w - 16}q-8 0-8-8z`} fill={clear ? '#E6F6FA' : toGo ? '#FFF4E6' : '#FFFFFF'} stroke="#6B4226" strokeWidth="2" />
          <g clipPath={`url(#${cid})`}>
            {layers.map((l, i) => { const hh = fill(l.f); y -= hh; return <rect key={i} x={x} y={y} width={w} height={hh + 0.5} fill={l.c} />; })}
            {syrup && <rect x={x} y={y - 2} width={w} height="4" fill={SYRUPS[syrup].colour} opacity=".8" />}
            {m.milk?.ice && [0, 1, 2].map((i) => <rect key={i} x={x + 8 + i * 16 * k} y={y + 6 + (i % 2) * 8} width="10" height="10" rx="2" fill="#FFFFFFAA" stroke="#BFE3F2" />)}
            {toGo && !clear && <rect x={x} y={top + h * 0.38} width={w} height={h * 0.3} fill="#8B5E3C" />}
            {toGo && !clear && <path d={`M${x + 8} ${top + h * 0.53}q8-8 16 0t16 0`} stroke="#BFE6E0" strokeWidth="3" fill="none" />}
          </g>
          {m.toppings.includes('cream') && <path d={`M${x + 4} ${top + 2}q4-14 14-10q6-12 16-2q10-8 14 6q8 0 6 6z`} fill="#FFFDF8" stroke="#EADFCB" />}
          {m.toppings.includes('marshmallows') && [0, 1, 2].map((i) => <rect key={i} x={x + 8 + i * 14 * k} y={top - 6} width="9" height="8" rx="2" fill={i % 2 ? '#FFD1E0' : '#FFFFFF'} stroke="#EADFCB" />)}
          {m.toppings.includes('drizzle') && <path d={`M${x + 6} ${top}q6 6 12 0t12 0 12 0`} stroke="#C97A2A" strokeWidth="2.5" fill="none" />}
          {(m.toppings.includes('cocoa') || m.toppings.includes('cinnamon')) && [0, 1, 2, 3, 4].map((i) => <circle key={i} cx={x + 10 + i * 10 * k} cy={top + 3} r="1.6" fill={m.toppings.includes('cocoa') ? '#5A2E18' : '#A0522D'} />)}
          {m.lid && <path d={`M${x - 3} ${top + 1}h${w + 6}v-6q0-6-6-6h-${w - 6}q-6 0-6 6z`} fill={clear ? '#FFFFFFCC' : '#FFFFFF'} stroke="#6B4226" strokeWidth="2" />}
          {m.lid && clear && <path d={`M${60 + 4} ${top - 8}l6 -24`} stroke="#FF5A8A" strokeWidth="4" strokeLinecap="round" />}
          {m.name && <text x="60" y={top + h * 0.3} textAnchor="middle" fontFamily="Caveat, cursive" fontSize="12" fill="#3A2A1A">{m.name}</text>}
        </>
      )}
      {m.food && <text x="104" y="110" textAnchor="middle" fontSize="22">{m.food.item === 'toastie' ? '🥪' : m.food.item === 'croissant' ? '🥐' : m.food.item === 'muffin' ? '🧁' : m.food.item === 'cookie' ? '🍪' : '🌀'}</text>}
    </svg>
  );
}

/** Latte art strokes as SVG paths (cup coordinates, radius 1). */
export const strokePath = (s: Pt[]) => s.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join('');

/** A finished latte from above, for the serve card. */
export function LatteTop({ art, size = 90 }: { art: Pt[][]; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-1.2 -1.2 2.4 2.4" aria-hidden="true">
      <circle r="1.15" fill="#FFFFFF" stroke="#6B4226" strokeWidth="0.05" />
      <circle r="1" fill="#B9773F" />
      {art.map((s, i) => <path key={i} d={strokePath(s)} stroke="#FFF6E6" strokeWidth="0.13" fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  );
}
