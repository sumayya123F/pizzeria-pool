import type { MenuPizza } from '../../game/menu';

export type Spot = 'reviews' | 'photos' | 'menu' | 'market' | 'trophy';

/** Tap targets over the picture, in % of the scene (800 × 360). Shortcuts only: the tiles below are the real buttons. */
const SPOTS: { id: Spot; label: string; x: number; y: number; w: number; h: number }[] = [
  { id: 'reviews', label: 'Reviews board', x: 170, y: 34, w: 190, h: 160 },
  { id: 'menu', label: 'Menu chalkboard', x: 392, y: 104, w: 150, h: 100 },
  { id: 'trophy', label: 'Trophy shelf', x: 392, y: 30, w: 172, h: 66 },
  { id: 'photos', label: 'Fridge photos', x: 580, y: 56, w: 104, h: 244 },
  { id: 'market', label: 'Door out to your car: drive out into town', x: 698, y: 40, w: 96, h: 262 },
];
const pct = (v: number, of: number) => `${(v / of) * 100}%`;

const NOTE_COLORS = ['#FFFDF2', '#FFF0A8', '#FFD6E0', '#D9F0FF', '#E3F6D3', '#FFE3C2'];
const clip = (t: string, n: number) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
const chalk = { fontFamily: "Caveat, 'Comic Sans MS', cursive", fill: '#F3EEDD' };

/** The illustrated back room: cork board, shelf, desk with the menu chalkboard, fridge and the back door. */
export function RoomScene({ onSpot, reviews, menu }: { onSpot: (s: Spot) => void; reviews: number; menu: readonly MenuPizza[] }) {
  const notes = Math.min(6, Math.max(3, reviews));
  return (
    <div className="rm-scene">
      <svg viewBox="0 0 800 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="rm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8EC9E8" /><stop offset="1" stopColor="#FFE3B0" /></linearGradient>
          <pattern id="rm-cork" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#C99A5E" /><circle cx="2" cy="3" r="1" fill="#B5854A" /><circle cx="7" cy="8" r=".9" fill="#DDB27A" /><circle cx="8" cy="2" r=".7" fill="#A97A40" /></pattern>
          <pattern id="rm-paper" width="40" height="40" patternUnits="userSpaceOnUse"><rect width="40" height="40" fill="#F7DDB0" /><rect width="18" height="40" fill="#F2D3A0" /><circle cx="29" cy="12" r="2" fill="#EFC88E" /><circle cx="29" cy="32" r="2" fill="#EFC88E" /></pattern>
        </defs>

        {/* wall, wood panelling and floor */}
        <rect width="800" height="270" fill="url(#rm-paper)" />
        <rect y="206" width="800" height="64" fill="#B97A43" />
        {Array.from({ length: 10 }, (_, i) => <rect key={i} x={10 + i * 80} y="218" width="64" height="42" rx="4" fill="none" stroke="#9C6634" strokeWidth="3" />)}
        <rect y="200" width="800" height="10" fill="#8B5A2B" />
        <rect y="270" width="800" height="90" fill="#9C6634" />
        {Array.from({ length: 6 }, (_, i) => <path key={i} d={`M0 ${284 + i * 15}H800`} stroke="#865428" strokeWidth="2" />)}
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M${(i * 97) % 800} ${270 + (i % 6) * 15}v15`} stroke="#865428" strokeWidth="2" />)}
        <ellipse cx="380" cy="322" rx="190" ry="30" fill="#C8321F" />
        <ellipse cx="380" cy="322" rx="170" ry="24" fill="none" stroke="#FFE29A" strokeWidth="4" strokeDasharray="14 10" />

        {/* fairy lights */}
        <path d="M0 14Q200 44 400 16T800 18" fill="none" stroke="#2B2118" strokeWidth="1.6" />
        {Array.from({ length: 16 }, (_, i) => {
          const x = 25 + i * 50;
          const y = 14 + Math.abs(Math.sin(((x % 400) / 400) * Math.PI)) * (x < 400 ? 22 : 10) + 6;
          return <circle key={i} className={'rm-bulb b' + (i % 3)} cx={x} cy={y} r="5" fill={['#FFC94A', '#F26B5B', '#7BD394', '#8DB6FF'][i % 4]} />;
        })}

        {/* window */}
        <g transform="translate(26 46)">
          <rect width="124" height="118" rx="6" fill="#8B5A2B" />
          <rect x="8" y="8" width="108" height="102" rx="3" fill="url(#rm-sky)" />
          <circle cx="86" cy="34" r="13" fill="#FFE29A" />
          <path d="M8 88h22V70h14v18h12V62l12-10 12 10v26h14V76h22v34H8z" fill="#C98E62" opacity=".7" />
          <path d="M62 8v102M8 58h108" stroke="#8B5A2B" strokeWidth="5" />
          <path d="M-6 -4h40c-6 40-6 80 4 126H-6z" fill="#E63B2E" />
          <path d="M130 -4H90c6 40 6 80-4 126h44z" fill="#E63B2E" />
          <path d="M-6 -4h40M90 -4h40" stroke="#B3291B" strokeWidth="6" />
          {[10, 30, 50, 70, 90, 110].map((y) => <path key={y} d={`M0 ${y}h28M96 ${y}h28`} stroke="#FFF4E0" strokeWidth="3" strokeDasharray="5 5" opacity=".8" />)}
          <rect x="-4" y="112" width="132" height="10" rx="3" fill="#6B4320" />
          <path d="M14 112c0-12 6-18 10-18s10 6 10 18z" fill="#B5552E" /><path d="M24 96c-6-6-8-14-2-18 2 6 4 8 2 18zm0 0c6-6 8-14 2-18-2 6-4 8-2 18z" fill="#2F8F46" />
        </g>

        {/* cork board with review notes */}
        <g transform="translate(176 40)">
          <rect width="180" height="150" rx="8" fill="#8B5A2B" />
          <rect x="8" y="8" width="164" height="134" rx="4" fill="url(#rm-cork)" />
          {Array.from({ length: notes }, (_, i) => {
            const col = i % 3;
            const row = Math.floor(i / 3);
            const x = 18 + col * 52;
            const y = 30 + row * 56;
            const st = 3 - (i % 4 === 3 ? 1 : 0);
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${((i * 29) % 11) - 5} 22 22)`}>
                <rect width="44" height="46" rx="2" fill={NOTE_COLORS[i % NOTE_COLORS.length]} stroke="rgba(0,0,0,.12)" />
                <text x="22" y="16" textAnchor="middle" fontSize="11" fill="#E0A100">{'★'.repeat(st)}<tspan fill="#D8CFC2">{'★'.repeat(3 - st)}</tspan></text>
                <path d="M7 25h30M7 32h24M7 39h28" stroke="#9A8A7A" strokeWidth="2" strokeLinecap="round" />
                <circle cx="22" cy="2" r="4" fill={['#E63B2E', '#3B6FB6', '#2F8F46'][i % 3]} />
              </g>
            );
          })}
          <g transform="translate(46 -8) rotate(-3)">
            <rect width="88" height="24" rx="3" fill="#FFFDF2" stroke="rgba(0,0,0,.12)" />
            <text x="44" y="18" textAnchor="middle" fontFamily="Caveat, 'Comic Sans MS', cursive" fontWeight="700" fontSize="19" fill="#B3291B">Reviews!</text>
          </g>
        </g>

        {/* shelf with jars and the challenge trophy */}
        <g transform="translate(392 30)">
          <rect y="58" width="172" height="8" rx="2" fill="#6B4320" />
          <path d="M14 66l8 12M158 66l-8 12" stroke="#6B4320" strokeWidth="5" strokeLinecap="round" />
          <path d="M8 58V30c0-6 4-10 10-10h12c6 0 10 4 10 10v28z" fill="#FFF4E0" stroke="#D8CFC2" strokeWidth="2" />
          <text x="24" y="46" textAnchor="middle" fontSize="9" fontWeight="800" fill="#8B5A2B" fontFamily="Nunito, sans-serif">FLOUR</text>
          <rect x="48" y="28" width="26" height="30" rx="5" fill="#E6F4FA" stroke="#9CC3D2" strokeWidth="2" />
          <circle cx="56" cy="46" r="6" fill="#E63B2E" /><circle cx="66" cy="40" r="5" fill="#C8321F" /><circle cx="64" cy="51" r="4.5" fill="#E63B2E" />
          <rect x="46" y="22" width="30" height="7" rx="2" fill="#B3291B" />
          <path d="M84 58V30h8V20h6v10h8v28z" fill="#9DBA3B" stroke="#6E7F21" strokeWidth="2" />
          <rect x="88" y="38" width="14" height="12" rx="2" fill="#FFF4E0" />
          <g transform="translate(122 4)"><g className="rm-trophy">
            <path d="M8 10h28v10a14 14 0 0 1-28 0z" fill="#FFC94A" stroke="#C98A00" strokeWidth="2" />
            <path d="M8 14H2a6 8 0 0 0 8 10M36 14h6a6 8 0 0 1-8 10" fill="none" stroke="#C98A00" strokeWidth="3" />
            <rect x="18" y="33" width="8" height="10" fill="#C98A00" /><rect x="10" y="43" width="24" height="10" rx="2" fill="#8B5A2B" />
            <path d="M22 14l2 4 4 .5-3 3 1 4-4-2-4 2 1-4-3-3 4-.5z" fill="#FFF4E0" />
          </g></g>
        </g>

        {/* desk, lamp and the menu chalkboard */}
        <g>
          <g transform="translate(400 108) rotate(-2 70 46)">
            <rect width="140" height="94" rx="5" fill="#8B5A2B" />
            <rect x="6" y="6" width="128" height="82" rx="3" fill="#2F3B33" />
            <text x="70" y="26" textAnchor="middle" fontSize="16" fontWeight="700" {...chalk}>~ Menu ~</text>
            {(menu.length ? menu.slice(0, 3).map((m) => clip(m.name, 18)) : ['Write your', 'own pizza!']).map((t, i) => (
              <text key={i} x="16" y={46 + i * 16} fontSize="14" {...chalk} fill={menu.length ? '#FFE29A' : '#F3EEDD'}>{t}</text>
            ))}
            {menu.length > 3 && <text x="124" y="84" textAnchor="end" fontSize="12" {...chalk}>+{menu.length - 3} more</text>}
          </g>
          <rect x="380" y="198" width="200" height="12" rx="3" fill="#A0652A" />
          <rect x="390" y="210" width="180" height="40" fill="#8B5A2B" />
          <rect x="470" y="220" width="56" height="18" rx="3" fill="#A0652A" /><circle cx="498" cy="229" r="3" fill="#FFC94A" />
          <rect x="390" y="250" width="12" height="44" fill="#6B4320" /><rect x="558" y="250" width="12" height="44" fill="#6B4320" />
          <rect x="548" y="168" width="20" height="30" rx="3" fill="#3B6FB6" />
          <path d="M552 168l-4-22M558 168v-24M563 168l5-20" stroke="#FFC94A" strokeWidth="3" strokeLinecap="round" />
          <path d="M548 144l-1-4M558 144v-4M568 148l1-4" stroke="#E63B2E" strokeWidth="3" strokeLinecap="round" />
        </g>

        {/* fridge with photos */}
        <g transform="translate(584 58)">
          <rect width="96" height="240" rx="12" fill="#EEF3F5" stroke="#B9C6CC" strokeWidth="3" />
          <path d="M2 76h92" stroke="#B9C6CC" strokeWidth="3" />
          <rect x="80" y="26" width="6" height="34" rx="3" fill="#B9C6CC" /><rect x="80" y="92" width="6" height="56" rx="3" fill="#B9C6CC" />
          {[[12, 96, -8, '#F26B5B'], [44, 106, 6, '#7BD394'], [18, 148, 4, '#8DB6FF'], [48, 160, -5, '#FFC94A']].map(([x, y, r, c], i) => (
            <g key={i} transform={`translate(${x} ${y}) rotate(${r} 15 18)`}>
              <rect width="30" height="36" rx="1.5" fill="#fff" stroke="rgba(0,0,0,.15)" />
              <rect x="3" y="3" width="24" height="24" fill={c as string} />
              <circle cx="15" cy="15" r="7" fill="#D9A066" /><circle cx="15" cy="15" r="5" fill="#E63B2E" /><circle cx="13" cy="13" r="1.4" fill="#FFE29A" />
              <circle cx="15" cy="-1" r="3" fill={['#3B6FB6', '#E63B2E', '#2F8F46', '#E0508A'][i]} />
            </g>
          ))}
          <g transform="translate(16 18)">
            <circle r="10" fill="#D9A066" /><circle r="7.5" fill="#E63B2E" /><circle cx="-2" cy="-2" r="2" fill="#FFE29A" /><circle cx="3" cy="2" r="1.8" fill="#FFE29A" />
          </g>
          <text x="48" y="56" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight="700" fontSize="13" fill="#3B6FB6">PHOTOS</text>
          <rect x="10" y="236" width="14" height="8" rx="2" fill="#8A969C" /><rect x="72" y="236" width="14" height="8" rx="2" fill="#8A969C" />
        </g>

        {/* the door out to your car */}
        <g transform="translate(704 44)">
          <rect x="-6" y="-6" width="96" height="262" rx="4" fill="#6B4320" />
          <rect width="84" height="256" rx="3" fill="#A0652A" />
          <rect x="12" y="14" width="60" height="50" rx="4" fill="#BFE3F2" stroke="#6B4320" strokeWidth="4" />
          <path d="M42 14v50M12 39h60" stroke="#6B4320" strokeWidth="3" />
          <rect x="12" y="84" width="60" height="70" rx="4" fill="none" stroke="#8B5A2B" strokeWidth="4" />
          <rect x="12" y="168" width="60" height="70" rx="4" fill="none" stroke="#8B5A2B" strokeWidth="4" />
          <circle cx="70" cy="148" r="6" fill="#FFC94A" stroke="#C98A00" strokeWidth="2" />
          <g transform="translate(14 96)">
            <rect width="56" height="34" rx="5" fill="#2A8C88" />
            <path d="M0 0h56v8c-4 4-10 4-14 0-4 4-10 4-14 0-4 4-10 4-14 0-4 4-10 4-14 0z" fill="#FFF4E0" opacity=".9" />
            <text x="28" y="27" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight="700" fontSize="11" fill="#fff" textLength="50" lengthAdjust="spacingAndGlyphs">DRIVE OUT</text>
          </g>
          <g transform="translate(14 140) scale(.7)">
            {/* a little car */}
            <path d="M4 30v-8l8-3 8-11h24l10 11 6 3v8z" fill="none" stroke="#FFF4E0" strokeWidth="4" strokeLinejoin="round" />
            <path d="M22 19l5-7h15l6 7" fill="none" stroke="#FFF4E0" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="18" cy="32" r="5" fill="#FFF4E0" /><circle cx="48" cy="32" r="5" fill="#FFF4E0" />
          </g>
        </g>

        {/* the shop cat, fast asleep */}
        <g transform="translate(250 292)">
          <ellipse cx="0" cy="14" rx="54" ry="16" fill="#8B5A2B" />
          <ellipse cx="0" cy="8" rx="50" ry="14" fill="#B8783A" />
          <path d="M-40 6h80" stroke="#8B5A2B" strokeWidth="2" strokeDasharray="6 4" />
          <ellipse cx="-2" cy="0" rx="34" ry="16" fill="#F08A24" />
          <path d="M-18-12q8 6 0 14M-2-14q8 6 0 14M14-12q8 6 0 14" stroke="#C96A10" strokeWidth="3" fill="none" />
          <circle cx="28" cy="-4" r="14" fill="#F08A24" />
          <path d="M18-14l2-12 8 8zM32-16l8-10 2 12z" fill="#F08A24" />
          <path d="M22-4q3 3 6 0M31-4q3 3 6 0" stroke="#2B2118" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <circle cx="30" cy="2" r="1.6" fill="#E0508A" />
          <path d="M-34 6q-24 4-14 -14" stroke="#F08A24" strokeWidth="7" fill="none" strokeLinecap="round" />
          <g className="rm-z" fontFamily="Fredoka, sans-serif" fontWeight="700" fill="#6A5341">
            <text x="44" y="-22" fontSize="14">z</text><text x="56" y="-36" fontSize="18">z</text><text x="70" y="-54" fontSize="22">Z</text>
          </g>
        </g>
      </svg>
      {SPOTS.map((sp) => (
        <button key={sp.id} type="button" tabIndex={-1} aria-hidden="true" className={'rm-spot sp-' + sp.id} title={sp.label}
          style={{ left: pct(sp.x, 800), top: pct(sp.y, 360), width: pct(sp.w, 800), height: pct(sp.h, 360) }} onClick={() => onSpot(sp.id)} />
      ))}
    </div>
  );
}
