import type { Drink } from '../../data/drinks';

/** Simple bottle, can or cup drawing tinted with the drink's colour. */
export function DrinkIcon({ drink, size = 56 }: { drink: Drink; size?: number }) {
  const c = drink.color;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="drink-ic">
      {drink.kind === 'can' && (
        <>
          <rect x="13" y="7" width="22" height="36" rx="5" fill={c} />
          <rect x="15" y="4" width="18" height="5" rx="2" fill="#C9CED3" />
          <rect x="15" y="40" width="18" height="4" rx="2" fill="#C9CED3" />
          <rect x="13" y="18" width="22" height="12" fill="rgba(255,255,255,.85)" />
          <rect x="17" y="21.5" width="14" height="2" rx="1" fill={c} />
          <rect x="19" y="25" width="10" height="2" rx="1" fill={c} opacity=".6" />
          <rect x="16" y="10" width="3" height="28" rx="1.5" fill="rgba(255,255,255,.3)" />
        </>
      )}
      {drink.kind === 'bottle' && (
        <>
          <rect x="20" y="3" width="8" height="5" rx="1.5" fill="#3B6FB6" />
          <path d="M20 8h8v5c0 2 6 4 6 9v19a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V22c0-5 6-7 6-9z" fill="rgba(200,230,245,.55)" stroke="rgba(60,90,120,.35)" strokeWidth="1" />
          <path d="M14.5 24h19v17a3.5 3.5 0 0 1-3.5 3.5H18a3.5 3.5 0 0 1-3.5-3.5z" fill={c} />
          <rect x="14" y="27" width="20" height="8" fill="rgba(255,255,255,.85)" />
          <rect x="18" y="30" width="12" height="2" rx="1" fill={c} />
          <rect x="17" y="14" width="2.5" height="26" rx="1.25" fill="rgba(255,255,255,.4)" />
        </>
      )}
      {drink.kind === 'cup' && (
        <>
          <path d="M27 2l-3 9" stroke="#E63B2E" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M11 11h26l-3.5 31a3 3 0 0 1-3 2.6H17.5a3 3 0 0 1-3-2.6z" fill="rgba(255,255,255,.9)" stroke="rgba(0,0,0,.15)" strokeWidth="1" />
          <path d="M13.3 19h21.4l-2.6 22.6a2 2 0 0 1-2 1.8H18a2 2 0 0 1-2-1.8z" fill={c} />
          <rect x="18" y="23" width="5" height="5" rx="1" fill="rgba(255,255,255,.55)" transform="rotate(12 20 25)" />
          <rect x="25" y="28" width="5" height="5" rx="1" fill="rgba(255,255,255,.45)" transform="rotate(-10 27 30)" />
          <rect x="9" y="8.5" width="30" height="4" rx="2" fill="#E9DCC6" />
        </>
      )}
      {drink.kind === 'glass' && (
        <>
          <path d="M30 2l-5 12" stroke="#2F8F46" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M13 9h22l-2 33a3 3 0 0 1-3 2.8H18a3 3 0 0 1-3-2.8z" fill="rgba(230,245,250,.7)" stroke="rgba(60,90,120,.3)" strokeWidth="1" />
          <path d="M14.2 22h19.6l-1.3 19.6a2 2 0 0 1-2 1.9H17.5a2 2 0 0 1-2-1.9z" fill={drink.color} />
          <path d="M14.6 16h18.8l-.4 6H15z" fill={drink.color} opacity=".45" />
          <circle cx="20" cy="30" r="1.5" fill="rgba(255,255,255,.7)" /><circle cx="27" cy="35" r="1.2" fill="rgba(255,255,255,.6)" /><circle cx="24" cy="26" r="1" fill="rgba(255,255,255,.6)" />
          <path d="M30 9a4 4 0 1 0 6 3" fill="#F4C430" />
        </>
      )}
      {drink.kind === 'shake' && (
        <>
          <path d="M29 1l-4 12" stroke="#E63B2E" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M12 14c0-5 4-7 6-6 1-4 5-5 7-3 2-3 7-2 8 2 3 0 5 3 3 7z" fill="#FFFDF7" stroke="rgba(0,0,0,.1)" />
          <circle cx="25" cy="6" r="3" fill="#C42F20" />
          <path d="M12 15h24l-3 27a3 3 0 0 1-3 2.6H18a3 3 0 0 1-3-2.6z" fill={drink.color} stroke="rgba(0,0,0,.12)" />
          <path d="M13.5 22h21M14.3 30h19.4" stroke="rgba(255,255,255,.55)" strokeWidth="2" />
        </>
      )}
      {drink.kind === 'mug' && (
        <>
          <path d="M17 8c-2-3 2-4 0-7M24 8c-2-3 2-4 0-7M31 8c-2-3 2-4 0-7" stroke="rgba(120,110,100,.55)" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <path d="M36 20h3a5 5 0 0 1 0 10h-3" stroke="#C42F20" strokeWidth="3.5" fill="none" />
          <rect x="9" y="12" width="28" height="31" rx="5" fill="#C42F20" />
          <ellipse cx="23" cy="13" rx="13" ry="3" fill={drink.color} />
          <circle cx="19" cy="12.5" r="2" fill="#FFF4F0" /><circle cx="25" cy="13" r="1.8" fill="#FFF4F0" /><circle cx="22" cy="14" r="1.5" fill="#FFF4F0" />
          <path d="M14 22h18M14 34h18" stroke="rgba(255,255,255,.75)" strokeWidth="2" strokeDasharray="3 2" />
        </>
      )}
    </svg>
  );
}
