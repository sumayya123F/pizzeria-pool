// The Pizzeria Pool mini gift bag, drawn from the "Pizzeria Pool Mini Gift Bag" design:
// cream bag, red THANK YOU, a pizza, a red "A sweet treat inside!" sticker, a green
// "Come back soon!" sticker, red side gusset and black handles, with a mini brownie
// and a slice of Swiss roll peeking out.

const BURST =
  '100,0 115.3,13.3 134.2,6 144,23.8 164.3,23.4 167.4,43.4 186.6,50 182.7,69.9 198.5,82.6 188,100 198.5,117.4 182.7,130.1 186.6,150 167.4,156.6 164.3,176.6 144,176.2 134.2,194 115.3,186.7 100,200 84.7,186.7 65.8,194 56,176.2 35.7,176.6 32.6,156.6 13.4,150 17.3,130.1 1.5,117.4 12,100 1.5,82.6 17.3,69.9 13.4,50 32.6,43.4 35.7,23.4 56,23.8 65.8,6 84.7,13.3';

export function GiftBag({ size = 120, label = 'Pizzeria Pool mini gift bag with a mini brownie and a slice of Swiss roll' }: { size?: number; label?: string }) {
  return (
    <svg width={size} height={size * 1.15} viewBox="0 0 200 230" role="img" aria-label={label} className="gift-bag">
      <ellipse cx="100" cy="222" rx="74" ry="7" fill="rgba(6,2,0,.12)" />
      {/* handles */}
      <path d="M78 66C78 26 118 26 118 66" fill="none" stroke="#3a2a22" strokeWidth="5" strokeLinecap="round" />
      <path d="M66 72C66 28 110 28 110 72" fill="none" stroke="#060200" strokeWidth="5" strokeLinecap="round" />
      {/* the treats peeking out */}
      <g transform="rotate(-8 78 62)"><rect x="58" y="44" width="40" height="32" fill="#3b2016" /><rect x="58" y="44" width="40" height="7" fill="#5a3322" /><circle cx="68" cy="48" r="1.8" fill="#2a160e" /><circle cx="84" cy="47" r="1.5" fill="#2a160e" /></g>
      <circle cx="118" cy="58" r="19" fill="#b06a32" /><circle cx="118" cy="58" r="16.5" fill="#c98a4b" />
      <path d="M118 58a3 3 0 0 1 5 0 6 6 0 0 1-10 0 9 9 0 0 1 15 0 12 12 0 0 1-20 0" fill="none" stroke="#f6ede6" strokeWidth="2.4" strokeLinecap="round" />
      {/* bag top edge, side gusset and front */}
      <path d="M30 70h120l20-8H50z" fill="#e6dbd2" />
      <path d="M150 70l20-8v148l-20 10z" fill="#c00000" />
      <path d="M150 70l20-8v148l-20 10z" fill="rgba(6,2,0,.18)" />
      <text x="161" y="150" transform="rotate(-90 161 150)" textAnchor="middle" fontFamily="'Bagel Fat One', 'Cooper Black', Georgia, serif" fontSize="15" fill="#f6ede6">THANKS</text>
      <rect x="30" y="70" width="120" height="150" fill="#f6ede6" stroke="rgba(6,2,0,.08)" />
      <text x="90" y="88" textAnchor="middle" fontFamily="Poppins, 'Helvetica Neue', Arial, sans-serif" fontWeight="700" fontSize="6.2" letterSpacing="1.9" fill="#060200">PIZZERIA POOL</text>
      <text x="90" y="111" textAnchor="middle" fontFamily="'Bagel Fat One', 'Cooper Black', Georgia, serif" fontSize="21" fill="#c00000">THANK</text>
      <text x="90" y="130" textAnchor="middle" fontFamily="'Bagel Fat One', 'Cooper Black', Georgia, serif" fontSize="21" fill="#c00000">YOU</text>
      {/* the pizza */}
      <g transform="translate(90 172)">
        <circle r="30" fill="#C4883F" /><circle r="27" fill="#D9A066" /><circle r="23" fill="#C8321F" /><circle r="20" fill="#FFE29A" opacity=".85" />
        <circle cx="-8" cy="-7" r="4.5" fill="#B3302A" /><circle cx="8" cy="-3" r="4.5" fill="#B3302A" /><circle cx="-2" cy="9" r="4.5" fill="#B3302A" />
        <path d="M2 -14c3-3 7-3 9 0-2 3-6 3-9 0z" fill="#2F8F46" /><circle cx="12" cy="9" r="3" fill="#DCC6A6" />
      </g>
      {/* stickers */}
      <g transform="translate(32 134) rotate(-12) scale(.2)"><polygon points={BURST} fill="#c00000" /></g>
      <text x="52" y="152" transform="rotate(-12 52 152)" textAnchor="middle" fontFamily="Anton, Impact, 'Arial Narrow', sans-serif" fontSize="6.4" fill="#f6ede6">
        <tspan x="52" dy="-4">A SWEET</tspan><tspan x="52" dy="7">TREAT INSIDE!</tspan>
      </text>
      <g transform="translate(112 180) rotate(13) scale(.19)"><polygon points={BURST} fill="#6e7f21" /></g>
      <text x="129" y="200" transform="rotate(13 129 200)" textAnchor="middle" fontFamily="Anton, Impact, 'Arial Narrow', sans-serif" fontSize="6.4" fill="#f6ede6">
        <tspan x="129" dy="-4">COME BACK</tspan><tspan x="129" dy="7">SOON!</tspan>
      </text>
    </svg>
  );
}
