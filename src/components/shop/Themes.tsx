import type { EventId, Season } from '../../game/kitchen';

/** Seasonal decorations in the shop scene: snow and a garland, blossoms, summer sun, or pumpkins and bats. */
export function SeasonDecor({ season, reduced }: { season: Season; reduced: boolean }) {
  if (season === 'none') return null;
  const fall = (n: number, char: string, cls: string) =>
    reduced ? null : Array.from({ length: n }, (_, i) => (
      <span key={i} className={'fall ' + cls} style={{ left: `${(i * 97) % 100}%`, animationDelay: `${(i * 0.73) % 6}s`, animationDuration: `${6 + (i % 5)}s`, fontSize: 10 + (i % 3) * 5 }}>{char}</span>
    ));
  return (
    <div className="season" aria-hidden="true">
      {season === 'winter' && (
        <>
          {fall(18, '❄', 'snow')}
          <svg className="garland" viewBox="0 0 400 34" preserveAspectRatio="none">
            <path d="M0 6 Q50 30 100 6 T200 6 T300 6 T400 6" stroke="#2F7A3E" strokeWidth="9" fill="none" />
            {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={18 + i * 33} cy={10 + Math.abs(Math.sin((i + 0.5) * 1.57)) * 12} r="4.5" fill={['#E63B2E', '#FFC94A', '#8DB6FF'][i % 3]} />)}
          </svg>
          <svg className="snowman" viewBox="0 0 60 90"><circle cx="30" cy="66" r="22" fill="#fff" stroke="#D6E4EE" /><circle cx="30" cy="30" r="15" fill="#fff" stroke="#D6E4EE" /><path d="M30 31l12 3-12 2z" fill="#F08A24" /><circle cx="25" cy="26" r="2" fill="#2B2118" /><circle cx="35" cy="26" r="2" fill="#2B2118" /><path d="M16 42h28" stroke="#C42F20" strokeWidth="5" /><path d="M18 16h24l-3-14H21z" fill="#2B2118" /></svg>
        </>
      )}
      {season === 'spring' && (
        <>
          {fall(14, '🌸', 'petal')}
          <svg className="garland" viewBox="0 0 400 30" preserveAspectRatio="none">
            <path d="M0 6 Q100 26 200 6 T400 6" stroke="#6E9F4A" strokeWidth="3" fill="none" />
            {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={14 + i * 28} cy={9 + Math.abs(Math.sin((i + 0.5) / 14 * Math.PI * 2)) * 9} r="6" fill={i % 2 ? '#FFB3D1' : '#FFF0F6'} />)}
          </svg>
        </>
      )}
      {season === 'summer' && (
        <>
          <svg className="sun" viewBox="0 0 80 80"><g stroke="#FFC94A" strokeWidth="5" strokeLinecap="round">{Array.from({ length: 8 }, (_, i) => <path key={i} d="M40 6v10" transform={`rotate(${i * 45} 40 40)`} />)}</g><circle cx="40" cy="40" r="18" fill="#FFD84A" /></svg>
          <svg className="beachball" viewBox="0 0 50 50"><circle cx="25" cy="25" r="22" fill="#fff" /><path d="M25 3a22 22 0 0 1 21 15L25 25z" fill="#E63B2E" /><path d="M46 32a22 22 0 0 1-14 14L25 25z" fill="#3B6FB6" /><path d="M18 46A22 22 0 0 1 4 30l21-5z" fill="#FFC94A" /><circle cx="25" cy="25" r="22" fill="none" stroke="#D8CFC2" /></svg>
        </>
      )}
      {season === 'halloween' && (
        <>
          <svg className="pumpkin" viewBox="0 0 70 56"><path d="M35 10c2-6 6-8 10-8" stroke="#2F8F46" strokeWidth="4" fill="none" /><ellipse cx="22" cy="34" rx="16" ry="19" fill="#E8742A" /><ellipse cx="48" cy="34" rx="16" ry="19" fill="#E8742A" /><ellipse cx="35" cy="33" rx="16" ry="21" fill="#F08A24" /><path d="M26 28l5 4h-6zM44 28l-5 4h6zM24 40q11 9 22 0l-4 3-3-3-4 4-4-4-3 3z" fill="#3A1A00" /></svg>
          {!reduced && Array.from({ length: 3 }, (_, i) => <span key={i} className="bat" style={{ top: `${12 + i * 10}%`, animationDelay: `${i * 2.1}s` }}>🦇</span>)}
        </>
      )}
    </div>
  );
}

/** What today's event looks like: rain on the window, festival bunting, or a power cut by candlelight. */
export function EventDecor({ event, reduced }: { event: EventId; reduced: boolean }) {
  if (event === 'none') return null;
  return (
    <div className={'event-fx fx-' + event} aria-hidden="true">
      {event === 'rain' && !reduced && Array.from({ length: 30 }, (_, i) => <span key={i} className="drop" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i * 0.13) % 1}s` }} />)}
      {event === 'festival' && (
        <svg className="bunting" viewBox="0 0 400 40" preserveAspectRatio="none">
          <path d="M0 4 Q200 30 400 4" stroke="#6A5341" strokeWidth="1.5" fill="none" />
          {Array.from({ length: 16 }, (_, i) => { const x = 10 + i * 24.5; const y = 4 + Math.sin((x / 400) * Math.PI) * 13; return <path key={i} d={`M${x} ${y}l10 0-5 14z`} fill={['#E63B2E', '#FFC94A', '#2F8F46', '#3B6FB6', '#E0508A'][i % 5]} />; })}
        </svg>
      )}
      {event === 'outage' && (
        <>
          <div className="dark-veil" />
          {[18, 62, 86].map((x, i) => (
            <svg key={i} className="candle" style={{ left: `${x}%` }} viewBox="0 0 20 50"><ellipse cx="10" cy="10" rx="5" ry="9" fill="#FFC94A" className={reduced ? '' : 'flame'} /><ellipse cx="10" cy="12" rx="2.5" ry="5" fill="#FFF4C2" /><rect x="5" y="18" width="10" height="30" rx="2" fill="#FFF8E8" /></svg>
          ))}
        </>
      )}
    </div>
  );
}
