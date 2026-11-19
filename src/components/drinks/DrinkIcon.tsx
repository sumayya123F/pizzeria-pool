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
    </svg>
  );
}
