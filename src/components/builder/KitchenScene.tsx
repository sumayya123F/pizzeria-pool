import './kitchen.css';

/** The kitchen around "Build your own pizza": a chalkboard, hanging pans and herbs, and the wood-fired oven. */
export function KitchenStrip({ reduced }: { reduced: boolean }) {
  return (
    <div className={'kit-strip' + (reduced ? '' : ' anim')} aria-hidden="true">
      <div className="kit-board">
        <p className="kit-board-h">Today at Pizzeria Pool</p>
        <p>Oven at 420°</p>
        <p>Basil picked this morning</p>
        <p className="kit-board-s">Build it · we bake it · you drive it</p>
      </div>

      <svg className="kit-rail" viewBox="0 0 360 120" preserveAspectRatio="xMidYMin meet">
        <rect x="6" y="8" width="348" height="6" rx="3" fill="#8A8F96" />
        {/* a copper pan, a ladle, garlic and herbs drying */}
        <g transform="translate(46 14)"><path d="M0 0v14" stroke="#6B6F75" strokeWidth="2" /><circle cy="40" r="26" fill="#C8733A" /><circle cy="40" r="20" fill="#A9582A" /><rect x="-4" y="-2" width="8" height="18" rx="3" fill="#7A3F1C" /></g>
        <g transform="translate(112 14)"><path d="M0 0v40" stroke="#9AA0A6" strokeWidth="4" strokeLinecap="round" /><ellipse cy="52" rx="12" ry="9" fill="#B9BEC4" /></g>
        <g transform="translate(160 14)"><path d="M0 0v18" stroke="#6B5A3A" strokeWidth="2" />
          {[0, 1, 2].map((i) => <ellipse key={i} cx={(i - 1) * 9} cy={30 + (i % 2) * 6} rx="8" ry="10" fill="#F3EBDD" stroke="#D8CDB9" />)}
        </g>
        <g transform="translate(214 14)"><path d="M0 0v12" stroke="#6B5A3A" strokeWidth="2" />
          <path d="M0 12C-14 30-12 52-4 70M0 12c10 22 12 40 4 60M0 12c-4 24-2 44 0 62" stroke="#3E7A3A" strokeWidth="3" fill="none" />
          {[[-10, 34], [8, 40], [-6, 54], [6, 58], [-2, 24], [4, 70]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="6" ry="3.4" fill="#4E9A46" transform={`rotate(${i * 37} ${x} ${y})`} />)}
        </g>
        <g transform="translate(268 14)"><path d="M0 0v16" stroke="#6B6F75" strokeWidth="2" /><rect x="-22" y="16" width="44" height="34" rx="6" fill="#3B3F45" /><rect x="-4" y="50" width="8" height="26" rx="3" fill="#2B2E33" /></g>
        <g transform="translate(320 14)"><path d="M0 0v10" stroke="#6B5A3A" strokeWidth="2" /><path d="M0 10c-8 10-8 22 0 30 8-8 8-20 0-30z" fill="#D63A2A" /><path d="M0 40c-7 8-7 18 0 26 7-8 7-18 0-26z" fill="#C42F20" /><path d="M0 66c-5 6-5 13 0 19 5-6 5-13 0-19z" fill="#E04A2E" /></g>
      </svg>

      <div className="kit-oven">
        <svg viewBox="0 0 220 150">
          <path d="M14 150V78C14 34 58 10 110 10s96 24 96 68v72z" fill="#9C4E2B" />
          <clipPath id="kit-dome"><path d="M14 150V78C14 34 58 10 110 10s96 24 96 68v72z" /></clipPath>
          {/* bricks */}
          <g clipPath="url(#kit-dome)">{Array.from({ length: 5 }, (_, r) => Array.from({ length: 7 }, (_, c) => (
            <rect key={r + '-' + c} x={18 + c * 28 + (r % 2) * 14} y={26 + r * 22} width="26" height="20" rx="2" fill={(r + c) % 3 ? '#B4603A' : '#A55634'} opacity=".55" />
          )))}</g>
          <path d="M14 150V78C14 34 58 10 110 10s96 24 96 68v72z" fill="none" stroke="#6E3219" strokeWidth="6" />
          <path d="M56 150v-36a54 46 0 0 1 108 0v36z" fill="#2B1810" />
          <g className="kit-fire">
            <path d="M66 150c4-22 14-18 18-36 6 14 10 8 14 26 4-18 12-22 16-38 6 18 12 20 16 48z" fill="#FF8A2A" />
            <path d="M80 150c3-14 9-12 12-24 4 10 7 6 10 18 3-12 8-14 11-24 4 12 8 14 10 30z" fill="#FFC94A" />
          </g>
          <circle className="kit-glow" cx="110" cy="132" r="44" fill="#FF8A2A" opacity=".25" />
          <rect x="40" y="146" width="140" height="6" rx="3" fill="#6E3219" />
          <rect x="96" y="0" width="28" height="14" rx="3" fill="#6E3219" />
        </svg>
        <svg className="kit-boxes" viewBox="0 0 90 70">
          {[0, 1, 2].map((i) => <g key={i} transform={`translate(${i % 2 ? 4 : 0} ${50 - i * 18})`}><rect width="84" height="16" rx="2" fill="#E8C895" stroke="#B9935A" /><text x="42" y="11.5" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#B3291B" fontFamily="Fredoka, sans-serif">PIZZERIA POOL</text></g>)}
        </svg>
      </div>
    </div>
  );
}

/** Flour, basil and tomatoes lying around the pizza on the counter. */
export function CounterProps() {
  return (
    <div className="kit-props" aria-hidden="true">
      <svg className="kit-p tl" viewBox="0 0 80 60"><ellipse cx="40" cy="30" rx="36" ry="22" fill="#fff" opacity=".55" /><ellipse cx="30" cy="26" rx="16" ry="9" fill="#fff" opacity=".6" /></svg>
      <svg className="kit-p tr" viewBox="0 0 70 70">
        <circle cx="30" cy="38" r="22" fill="#D63A2A" /><circle cx="30" cy="38" r="16" fill="#E8574A" /><g fill="#F6D6A0">{[0, 1, 2, 3, 4].map((i) => <ellipse key={i} cx={30 + Math.cos(i * 1.26) * 9} cy={38 + Math.sin(i * 1.26) * 9} rx="2.6" ry="1.8" />)}</g>
        <circle cx="52" cy="18" r="12" fill="#C42F20" /><path d="M52 6c-4-4-10-2-10-2s6 2 10 6c4-4 10-6 10-6s-6-2-10 2z" fill="#3E7A3A" />
      </svg>
      <svg className="kit-p bl" viewBox="0 0 80 50">
        {[[20, 24, -20], [40, 18, 30], [58, 30, -50]].map(([x, y, r], i) => <g key={i} transform={`rotate(${r} ${x} ${y})`}><ellipse cx={x} cy={y} rx="14" ry="7" fill="#3E8A3A" /><path d={`M${x - 12} ${y}h24`} stroke="#2E6A2C" strokeWidth="1.2" /></g>)}
      </svg>
      <svg className="kit-p br" viewBox="0 0 90 60">
        <path d="M8 50c10-6 28-8 42-6 14 2 26 0 34-6" stroke="#E9DCC6" strokeWidth="10" strokeLinecap="round" fill="none" />
        <ellipse cx="44" cy="22" rx="20" ry="12" fill="#F3EBDD" stroke="#D8CDB9" /><path d="M34 14q10 -10 20 0" stroke="#D8CDB9" fill="none" />
      </svg>
    </div>
  );
}
