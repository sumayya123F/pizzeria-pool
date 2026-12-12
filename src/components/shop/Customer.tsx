import type { Look } from '../../game/shop';

export type Mood = 'waiting' | 'happy' | 'ok' | 'upset';

/** A simple, friendly shop customer drawn in SVG. */
export function Customer({ look, mood = 'waiting', size = 120 }: { look: Look; mood?: Mood; size?: number }) {
  const mouth = {
    waiting: 'M42 64q8 5 16 0',
    happy: 'M38 60q12 14 24 0',
    ok: 'M42 64h16',
    upset: 'M40 68q10 -8 20 0',
  }[mood];
  const brows = mood === 'upset' ? ['M33 40l10 3', 'M67 40l-10 3'] : ['M33 41q5 -3 10 0', 'M57 41q5 -3 10 0'];
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 100 120" aria-hidden="true" className={'cust cust-' + mood}>
      {/* body */}
      <path d="M14 120c0-24 16-38 36-38s36 14 36 38z" fill={look.shirt} />
      <path d="M40 84l10 12 10-12" fill="rgba(255,255,255,.85)" />
      {/* neck + head */}
      <rect x="43" y="72" width="14" height="12" rx="4" fill={look.skin} />
      <circle cx="50" cy="50" r="27" fill={look.skin} />
      {/* hair styles */}
      {look.hairStyle === 0 && <path d="M23 48c0-18 12-26 27-26s27 8 27 26c-6-8-14-12-27-12s-21 4-27 12z" fill={look.hair} />}
      {look.hairStyle === 1 && <path d="M22 54c-2-22 10-33 28-33s30 11 28 33l-4-12c-8 4-30 4-48 0z" fill={look.hair} />}
      {look.hairStyle === 2 && (<><circle cx="50" cy="22" r="9" fill={look.hair} /><path d="M24 46c0-16 12-23 26-23s26 7 26 23c-8-6-16-9-26-9s-18 3-26 9z" fill={look.hair} /></>)}
      {look.hairStyle === 3 && <path d="M20 70c-6-30 6-49 30-49s36 19 30 49l-6-22c-4-6-12-10-24-10s-20 4-24 10z" fill={look.hair} />}
      {/* face */}
      <circle cx="39" cy="50" r="3.2" fill="#2B2118" />
      <circle cx="61" cy="50" r="3.2" fill="#2B2118" />
      <path d={brows[0]} stroke="#2B2118" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d={brows[1]} stroke="#2B2118" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <path d={mouth} stroke="#2B2118" strokeWidth="3" strokeLinecap="round" fill={mood === 'happy' ? '#fff' : 'none'} />
      {mood === 'happy' && (<><circle cx="32" cy="58" r="4" fill="#F28B82" opacity=".55" /><circle cx="68" cy="58" r="4" fill="#F28B82" opacity=".55" /></>)}
    </svg>
  );
}

export const KindIcon = ({ kind }: { kind: 'counter' | 'pickup' | 'delivery' }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === 'counter' && <><path d="M3 10h18v10H3z" /><path d="M5 10l2-6h10l2 6" /><path d="M10 20v-5h4v5" /></>}
    {kind === 'pickup' && <><path d="M6 7h12l-1 13H7z" /><path d="M9 7a3 3 0 0 1 6 0" /></>}
    {kind === 'delivery' && <><circle cx="6" cy="18" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.5 18h7M3 12h8l2-5h3l3 8" /><path d="M14 7h3" /></>}
  </svg>
);

export const KIND_LABEL = { counter: 'At the counter', pickup: 'Pickup order', delivery: 'Delivery order' } as const;

const PANTS = ['#3B4A6B', '#2B2118', '#5A6B3B', '#6B4A3B', '#4A5560', '#7A5A9A'];
const SHOES = ['#2B2118', '#FFFFFF', '#C42F20', '#3B4A6B'];
const pick = (arr: string[], seed: string) => arr[[...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % arr.length];

/**
 * A whole customer, head to shoes, for the shop scene: they walk in through the door, wait in line and sit at
 * the tables. `pose="sit"` draws them from the hips up, sitting on a chair behind a table.
 * The head is the same drawing as `Customer`, so the face, hair and mood match.
 */
export function CustomerBody({ look, mood = 'waiting', pose = 'stand', hold = false }: { look: Look; mood?: Mood; pose?: 'stand' | 'sit'; /** carrying their pizza box */ hold?: boolean }) {
  const pants = pick(PANTS, look.shirt + look.hair);
  const shoes = pick(SHOES, look.skin + look.shirt);
  const sit = pose === 'sit';
  const mouth = { waiting: 'M42 64q8 5 16 0', happy: 'M38 60q12 14 24 0', ok: 'M42 64h16', upset: 'M40 68q10 -8 20 0' }[mood];
  const brows = mood === 'upset' ? ['M33 40l10 3', 'M67 40l-10 3'] : ['M33 41q5 -3 10 0', 'M57 41q5 -3 10 0'];
  const up = mood === 'happy' && !sit && !hold;
  const glad = mood === 'happy';
  return (
    <svg viewBox={sit ? '0 0 60 96' : '0 0 60 152'} className={'cust cust-body cust-' + mood + (sit ? ' sitting' : '') + (hold ? ' holding' : '')} aria-hidden="true">
      {!sit && (
        <g className="legs">
          <g className="leg leg-l"><path d="M21 90h9v50h-9z" fill={pants} /><path d="M17 139h14v7h-16q-2 0-2-2t4-5z" fill={shoes} /></g>
          <g className="leg leg-r"><path d="M30 90h9v50h-9z" fill={pants} /><path d="M29 139h14q4 3 4 5t-2 2H29z" fill={shoes} /></g>
        </g>
      )}
      {sit && <path d="M14 92h32v4H14z" fill={pants} />}
      {/* arms behind the body */}
      {hold ? (
        <>
          <path d="M15 42q-9 14 -7 28" stroke={look.shirt} strokeWidth="8" strokeLinecap="round" fill="none" />
          <path d="M45 42q9 14 7 28" stroke={look.shirt} strokeWidth="8" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <g className="arm arm-l"><path d={up ? 'M15 42q-9 -4 -11 -18' : 'M15 42q-5 18 -3 34'} stroke={look.shirt} strokeWidth="8" strokeLinecap="round" fill="none" /><circle cx={up ? 4 : 12} cy={up ? 22 : 78} r="4.4" fill={look.skin} /></g>
          <g className="arm arm-r"><path d={up ? 'M45 42q9 -4 11 -18' : 'M45 42q5 18 3 34'} stroke={look.shirt} strokeWidth="8" strokeLinecap="round" fill="none" /><circle cx={up ? 56 : 48} cy={up ? 22 : 78} r="4.4" fill={look.skin} /></g>
        </>
      )}
      {/* body */}
      <path d="M13 50q0-14 17-14t17 14v42H13z" fill={look.shirt} />
      <path d="M24 37l6 7 6-7" fill="rgba(255,255,255,.85)" />
      <path d="M13 84h34v8H13z" fill={pants} />
      {/* head: the bust drawing, scaled down */}
      <g transform="translate(4.07 -3.93) scale(.5185)">
        <rect x="43" y="72" width="14" height="12" rx="4" fill={look.skin} />
        <circle cx="50" cy="50" r="27" fill={look.skin} />
        {look.hairStyle === 0 && <path d="M23 48c0-18 12-26 27-26s27 8 27 26c-6-8-14-12-27-12s-21 4-27 12z" fill={look.hair} />}
        {look.hairStyle === 1 && <path d="M22 54c-2-22 10-33 28-33s30 11 28 33l-4-12c-8 4-30 4-48 0z" fill={look.hair} />}
        {look.hairStyle === 2 && (<><circle cx="50" cy="22" r="9" fill={look.hair} /><path d="M24 46c0-16 12-23 26-23s26 7 26 23c-8-6-16-9-26-9s-18 3-26 9z" fill={look.hair} /></>)}
        {look.hairStyle === 3 && <path d="M20 70c-6-30 6-49 30-49s36 19 30 49l-6-22c-4-6-12-10-24-10s-20 4-24 10z" fill={look.hair} />}
        <circle cx="39" cy="50" r="3.2" fill="#2B2118" />
        <circle cx="61" cy="50" r="3.2" fill="#2B2118" />
        <path d={brows[0]} stroke="#2B2118" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <path d={brows[1]} stroke="#2B2118" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        <path d={mouth} stroke="#2B2118" strokeWidth="3" strokeLinecap="round" fill={glad ? '#fff' : 'none'} />
        {glad && (<><circle cx="32" cy="58" r="4" fill="#F28B82" opacity=".55" /><circle cx="68" cy="58" r="4" fill="#F28B82" opacity=".55" /></>)}
      </g>
      {hold && (
        <g className="held-box">
          <path d="M7 62h46v18a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z" fill="#D9A066" />
          <path d="M5 58l4-4h42l4 4v5H5z" fill="#E8BC82" />
          <path d="M5 63h50" stroke="#B9844C" strokeWidth="1.2" />
          <circle cx="30" cy="72" r="5" fill="#C42F20" /><circle cx="30" cy="72" r="3.2" fill="#FFC94A" />
          <circle cx="8" cy="70" r="4.4" fill={look.skin} /><circle cx="52" cy="70" r="4.4" fill={look.skin} />
        </g>
      )}
    </svg>
  );
}
