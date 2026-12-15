// A delivery, seen through your own eyes: you stand on the customer's porch holding the pizza box. Ring the
// doorbell, the door opens, the customer says hi, and you hand the order over, just like at the counter.
import { useEffect, useState, type ReactNode } from 'react';
import type { Ticket } from '../../game/shop';
import { CustomerBody, type Mood } from './Customer';
import './doorstep.css';

export interface DoorstepProps {
  t: Ticket;
  /** house number and street */
  num: number;
  street: string;
  /** the house's colour (its roof on the map), used for the trim */
  color: string;
  called: null | 'coming' | 'here';
  /** the order has been handed over */
  served: boolean;
  /** they paid and closed the door */
  collected: boolean;
  mood: Mood;
  anim: string;
  box: ReactNode;
  money?: ReactNode;
  weather?: 'clear' | 'rain' | 'night';
  onRing?: () => void;
}

export function Doorstep(p: DoorstepProps) {
  // after you hand it over they stand in the door with the box for a moment, then wave and close it
  const [handing, setHanding] = useState(false);
  useEffect(() => {
    if (!p.served) return;
    setHanding(true);
    const id = setTimeout(() => setHanding(false), 2800);
    return () => clearTimeout(id);
  }, [p.served]);
  const open = (p.called === 'here' && !p.served) || (p.served && (handing || !p.collected));
  const ringing = p.called === 'coming';
  const holding = !p.served;
  return (
    <div className={`ds-scene ds-${p.weather ?? 'clear'}` + (open ? ' open' : '')} role="img"
      aria-label={`${p.t.name}’s front door at ${p.num} ${p.street}. ${open ? `${p.t.name} opened the door.` : ringing ? 'You rang the doorbell.' : p.collected ? 'The door is closed. Time to drive back.' : 'You’re holding their pizza.'}`}>
      <div className="ds-sky" aria-hidden="true" />
      <div className="ds-wall" aria-hidden="true" style={{ ['--trim' as string]: p.color }}>
        <div className="ds-window l"><span /><i /></div>
        <div className="ds-window r"><span /><i /></div>
        <div className="ds-light"><span /></div>
        <div className="ds-plaque"><b>{p.num}</b><small>{p.street}</small></div>
        <div className="ds-frame">
          <div className="ds-inside">
            <span className="ds-lamp" />
            {open && (
              <div className={'ds-person' + p.anim}>
                <CustomerBody look={p.t.look} mood={p.mood} hold={p.served} />
              </div>
            )}
          </div>
          <div className="ds-door"><span className="ds-door-win" /><span className="ds-knob" /><span className="ds-wreath" /></div>
        </div>
        <button type="button" className={'ds-bell' + (ringing ? ' ring' : '')} onClick={p.onRing} disabled={!p.onRing} aria-label="Ring the doorbell">
          
        </button>
        {ringing && <span className="ds-ding" aria-hidden="true">Ding-dong!</span>}
      </div>
      <div className="ds-porch" aria-hidden="true"><span className="ds-mat">WELCOME</span></div>
      <div className="ds-plant l" aria-hidden="true"><svg viewBox="0 0 40 56" width="100%"><rect x="8" y="36" width="24" height="20" rx="3" fill="#C9784A" /><ellipse cx="14" cy="24" rx="8" ry="15" fill="#4FA35A" /><ellipse cx="27" cy="22" rx="8" ry="16" fill="#3E8A4A" /><ellipse cx="20" cy="16" rx="6" ry="14" fill="#5DB868" /></svg></div>
      <div className="ds-plant r" aria-hidden="true"><svg viewBox="0 0 40 56" width="100%"><rect x="8" y="36" width="24" height="20" rx="3" fill="#C9784A" /><ellipse cx="14" cy="24" rx="8" ry="15" fill="#4FA35A" /><ellipse cx="27" cy="22" rx="8" ry="16" fill="#3E8A4A" /><ellipse cx="20" cy="16" rx="6" ry="14" fill="#5DB868" /></svg></div>
      {p.money && <div className="ds-money">{p.money}</div>}
      {holding && (
        <div className="ds-hands" aria-hidden="true">
          <div className="ds-hands-box">{p.box}</div>
          <svg className="ds-hand l" viewBox="0 0 60 80"><path d="M10 80V40q0-14 14-18l16-4q10-2 12 8l-4 26H30v28z" fill="#E8B48F" /><path d="M0 80h40V64H0z" fill="#FFFFFF" /></svg>
          <svg className="ds-hand r" viewBox="0 0 60 80"><path d="M50 80V40q0-14-14-18l-16-4q-10-2-12 8l4 26h18v28z" fill="#E8B48F" /><path d="M60 80H20V64h40z" fill="#FFFFFF" /></svg>
        </div>
      )}
      {(p.weather === 'rain') && <div className="ds-rain" aria-hidden="true" />}
    </div>
  );
}
