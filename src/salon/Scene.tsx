// The salon itself, drawn in SVG: the walls (your theme), the mirror and chair, decorations you bought, upgrades,
// the season's decor, and any hair on the floor.
import type { Season } from './people';

const WALLS: Record<string, [string, string]> = {
  blush: ['#FDE3EC', '#F8D2E0'], ocean: ['#CFE8FA', '#B4DAF4'], mint: ['#DDF5EA', '#C2EBD8'], sunset: ['#FFE0C7', '#FFC6B5'],
};

export function SalonScene({ decor, theme, season, floor = 0, small, className }: {
  decor: readonly string[]; theme: string; season: Season; floor?: number; small?: boolean; className?: string;
}) {
  const [w1, w2] = WALLS[theme] ?? WALLS.blush;
  const own = (id: string) => decor.includes(id);
  const clumps = Array.from({ length: Math.min(14, floor) }, (_, i) => ({ x: 30 + ((i * 53) % 260), y: 150 + ((i * 17) % 22), r: (i * 7) % 30 }));
  return (
    <svg className={'sl-art' + (small ? ' small' : '') + (className ? ' ' + className : '')} viewBox="0 0 320 180" role="img" aria-label="The salon">
      <rect width="320" height="180" rx="20" fill={w1} />
      {theme === 'mint' && Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 40 + 10} y="0" width="18" height="132" fill={w2} />)}
      {theme === 'ocean' && [30, 70, 110].map((y) => <path key={y} d={`M0 ${y}q20-10 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0`} stroke={w2} strokeWidth="6" fill="none" />)}
      {theme === 'sunset' && <circle cx="270" cy="40" r="28" fill="#FFB27A" opacity=".6" />}
      {theme === 'blush' && Array.from({ length: 6 }, (_, i) => <circle key={i} cx={20 + i * 56} cy={20 + (i % 2) * 30} r="6" fill={w2} />)}
      <path d="M0 132h320v48H0z" fill="#F5C6D6" />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 40} y="132" width="20" height="48" fill="#F0B4C8" />)}
      {/* mirror */}
      <ellipse cx="160" cy="62" rx="52" ry="46" fill={own('shell') ? '#F7E3C8' : '#E9C46A'} />
      {own('shell') && Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return <path key={i} d={`M${160 + Math.cos(a) * 50} ${62 + Math.sin(a) * 44}l-5 7h10z`} fill="#F3B9A5" stroke="#D98E7A" />; })}
      <ellipse cx="160" cy="62" rx="44" ry="38" fill="#CDEBF5" />
      <path d="M134 40q10-10 22-6" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".8" />
      {own('lights') && <g>{Array.from({ length: 9 }, (_, i) => <circle key={i} cx={112 + i * 12} cy={12 + Math.abs(i - 4) * 2} r="3" fill={['#FFD23F', '#FF8FB1', '#7FC4F5'][i % 3]} className="sl-twinkle" style={{ animationDelay: `${i * 0.2}s` }} />)}</g>}
      {/* chair: gold when comfy */}
      <rect x="120" y="104" width="80" height="34" rx="14" fill={own('comfy') ? '#E0A100' : '#2E9E8A'} />
      <rect x="112" y="92" width="96" height="16" rx="8" fill={own('comfy') ? '#F2C14E' : '#38B49D'} />
      <rect x="156" y="138" width="8" height="22" fill="#9AA1AD" />
      <ellipse cx="160" cy="164" rx="30" ry="6" fill="#9AA1AD" />
      {/* shelf of bottles */}
      <rect x="22" y="56" width="70" height="8" rx="3" fill="#C98F4E" />
      {[['#FF8FB1', 30], ['#7FC4F5', 48], ['#FFD36E', 66], ['#7FD8B5', 80]].map(([c, x], i) => <rect key={i} x={x as number} y={36 - (i % 2) * 6} width="12" height={20 + (i % 2) * 6} rx="4" fill={c as string} />)}
      {/* dryer hood: chrome when pro */}
      <path d="M232 70q22-26 44 0z" fill={own('prodryer') ? '#C9CED6' : '#F28DB2'} stroke="#7A6A80" strokeWidth="2" />
      <rect x="252" y="70" width="4" height="62" fill="#9AA1AD" />
      {own('basin') && <g><rect x="232" y="104" width="44" height="14" rx="7" fill="#FFFFFF" stroke="#9AA1AD" strokeWidth="2" /><circle cx="254" cy="104" r="4" fill="#7FC4F5" /></g>}
      {own('plant') && <g aria-hidden="true"><rect x="10" y="118" width="20" height="16" rx="3" fill="#C9784A" /><ellipse cx="14" cy="110" rx="7" ry="11" fill="#4FA35A" /><ellipse cx="26" cy="108" rx="7" ry="12" fill="#3E8A4A" /></g>}
      {own('fish') && <g><rect x="22" y="80" width="56" height="34" rx="6" fill="#8FD3FF" stroke="#3E7BEA" strokeWidth="2" /><g className="sl-swim"><ellipse cx="36" cy="98" rx="7" ry="4" fill="#F28C28" /><path d="M43 98l5-4v8z" fill="#F28C28" /></g><ellipse cx="58" cy="106" rx="5" ry="3" fill="#FFD23F" /></g>}
      {own('neon') && <text x="214" y="30" fontSize="20" fontWeight="900" fill="#FF4FA3" className="sl-neon" fontFamily="Fredoka, sans-serif">Snip!</text>}
      {own('disco') && <g><path d="M300 0v14" stroke="#9AA1AD" /><circle cx="300" cy="24" r="11" fill="#D9DEE6" stroke="#9AA1AD" /><path d="M290 22h20M292 28h16M300 13v22" stroke="#fff" strokeWidth="1.5" /></g>}
      {/* the season */}
      {season === 'winter' && <g fill="#fff" stroke="#9AC7E8">{[[20, 14], [70, 30], [290, 60], [200, 20], [250, 100]].map(([x, y]) => <path key={x} d={`M${x - 5} ${y}h10M${x} ${y - 5}v10M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8`} strokeWidth="2" />)}</g>}
      {season === 'winter' && <path d="M0 4q40 14 80 0t80 0t80 0t80 0" stroke="#2F8F46" strokeWidth="5" fill="none" />}
      {season === 'spring' && <g>{[[18, 18], [60, 40], [210, 14], [280, 90], [300, 40]].map(([x, y]) => <g key={x}>{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={x + Math.cos((a * Math.PI) / 180) * 4} cy={y + Math.sin((a * Math.PI) / 180) * 4} r="3.5" fill="#FFB3D1" />)}<circle cx={x} cy={y} r="2.5" fill="#FFD23F" /></g>)}</g>}
      {season === 'summer' && <g><circle cx="300" cy="20" r="12" fill="#FFD23F" /></g>}
      {season === 'halloween' && <g><circle cx="292" cy="122" r="10" fill="#F28C28" /><path d="M292 112v-4" stroke="#3E8A4A" strokeWidth="2" /><path d="M200 0v18M196 18l8 0" stroke="#2B2118" /></g>}
      {/* hair on the floor */}
      {clumps.map((c, i) => <path key={i} d={`M${c.x} ${c.y}q6-6 12 0q-4 4-12 0`} fill="none" stroke="#6B4226" strokeWidth="3" strokeLinecap="round" transform={`rotate(${c.r} ${c.x} ${c.y})`} />)}
    </svg>
  );
}
