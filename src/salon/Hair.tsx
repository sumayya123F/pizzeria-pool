// Drawing a salon customer from the front: their face, a salon cape, and hair of any length, colour,
// streaks and style (plus wet, tangled, dirty and shampoo bubbles), accessories, and painted nails.
import { useId } from 'react';
import { seeded } from '../lib/svg';
import { ACCS, COLOURS, type AccId, type HairLook, type NailArt } from './look';

export const VB = { w: 240, h: 300 };
export const HEAD = { x: 120, y: 112, r: 56 };
/** Where the hair ends for a length (0 buzz … 10 very long), in drawing units. */
export const lengthY = (l: number) => 100 + Math.max(0, Math.min(10, l)) * 19.5;
export const yToLength = (y: number) => Math.max(0, Math.min(10, (y - 100) / 19.5));
/** The hair is painted, curled and straightened strand by strand: ten columns across it. */
export const STRANDS = 10;
const X0 = 52, X1 = 188;
export const strandAt = (x: number) => Math.floor(((x - X0) / (X1 - X0)) * STRANDS);
export const strandX = (i: number) => X0 + ((i + 0.5) * (X1 - X0)) / STRANDS;

export type Mood = 'waiting' | 'happy' | 'ok' | 'upset' | 'wince' | 'wow';
const TIED = new Set(['bun', 'ponytail', 'braid', 'puffs', 'spikes']);

function waveEdge(x: number, y0: number, y1: number, amp: number, step = 12, dir = 1): string {
  let d = '';
  for (let y = y0; y <= y1; y += step) d += ` L${(x + Math.sin(y / 9) * amp * dir).toFixed(1)} ${y}`;
  return d;
}

/** The long hair that hangs behind the head and shoulders. */
function backMass(h: HairLook): string | null {
  if (TIED.has(h.style) || h.length < 2) return null;
  const by = lengthY(h.length);
  if (h.style === 'sleek') return `M68 80L58 ${by}Q120 ${by + 4} 182 ${by}L172 80Z`;
  if (h.style === 'waves') {
    let d = `M66 80${waveEdge(52, 96, by - 6, 6)}`;
    for (let x = 56; x <= 184; x += 16) d += ` Q${x + 8} ${by + 12} ${x + 16} ${by}`;
    d += waveEdge(188, 96, by - 6, 6, 12, -1).split(' L').reverse().filter(Boolean).map((p) => ' L' + p).join('');
    return d + ' L174 80Z';
  }
  if (h.style === 'curls') return `M60 84C34 110 36 ${by - 20} 44 ${by}Q120 ${by + 22} 196 ${by}C204 ${by - 20} 206 110 180 84Z`;
  return `M64 80C44 110 46 ${by - 30} 52 ${by}Q120 ${by + 14} 188 ${by}C194 ${by - 30} 196 110 176 80Z`;
}

/** Puffy outline bumps for curly hair. */
function curlBumps(h: HairLook): { x: number; y: number; r: number }[] {
  if (h.style !== 'curls') return [];
  const by = lengthY(Math.max(h.length, 2.2));
  const out: { x: number; y: number; r: number }[] = [];
  for (let y = 70; y < by; y += 18) { out.push({ x: 50 - Math.min(10, (y - 70) / 6), y, r: 15 }, { x: 190 + Math.min(10, (y - 70) / 6), y, r: 15 }); }
  for (let x = 52; x <= 188; x += 20) out.push({ x, y: by, r: 15 });
  for (let a = -2.6; a <= -0.5; a += 0.32) out.push({ x: HEAD.x + Math.cos(a) * 60, y: HEAD.y + Math.sin(a) * 62, r: 14 });
  return out;
}

const CAP = 'M62 120C56 50 184 50 178 120C172 94 150 80 120 78C90 80 68 94 62 120Z';
const SPIKE_CAP = 'M62 118L60 70L74 78L76 44L92 62L100 30L114 54L122 24L132 54L144 32L150 62L166 46L166 78L180 70L178 118C170 94 150 80 120 78C90 80 70 94 62 118Z';
const FRINGE = 'M72 98Q84 84 96 98Q108 84 120 98Q132 84 144 98Q156 84 168 98L170 80Q120 62 70 80Z';

const STREAK_X = [80, 104, 136, 160];
function Streaks({ h, top = 40 }: { h: HairLook; top?: number }) {
  if (!h.streaks) return null;
  const by = lengthY(h.length) + 24;
  return <g>{STREAK_X.map((x) => <path key={x} d={`M${x} ${top}L${x + (x < 120 ? -8 : 8)} ${by}`} stroke={COLOURS[h.streaks!].hex} strokeWidth="9" strokeLinecap="round" opacity=".95" />)}</g>;
}

/** Hair behind the head and shoulders (drawn first). */
function HairBack({ h, sid }: { h: HairLook; sid: string }) {
  const c = COLOURS[h.colour];
  const mass = backMass(h);
  const bumps = curlBumps(h);
  if (!mass && !bumps.length) return null;
  return (
    <g className="sl-hair-back">
      <clipPath id={sid + 'm'}>{mass && <path d={mass} />}{bumps.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={b.r} />)}</clipPath>
      {mass && <path d={mass} fill={c.hex} stroke={c.dark} strokeWidth="2.5" strokeLinejoin="round" />}
      {bumps.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={b.r} fill={c.hex} stroke={c.dark} strokeWidth="2" />)}
      <g clipPath={`url(#${sid}m)`}><Streaks h={h} /></g>
    </g>
  );
}

/** Long hair falling over the shoulders, ponytails and braids: in front of the cape. */
function HairFront({ h, sid }: { h: HairLook; sid: string }) {
  const c = COLOURS[h.colour];
  const fill = c.hex;
  const mass = backMass(h);
  const bumps = curlBumps(h);
  const by = lengthY(h.length);
  const links = Math.max(3, Math.round((by - 130) / 18));
  const shortSides = !TIED.has(h.style) && h.length < 4.5;
  const sideBottom = Math.min(lengthY(Math.max(h.length, 1)), 178);
  return (
    <g className="sl-hair-front">
      <clipPath id={sid + 's'}><rect x="0" y="150" width="98" height="160" /><rect x="142" y="150" width="98" height="160" /></clipPath>
      {(mass || bumps.length > 0) && (
        <g clipPath={`url(#${sid}s)`}>
          {mass && <path d={mass} fill={fill} stroke={c.dark} strokeWidth="2.5" strokeLinejoin="round" />}
          {bumps.map((b, i) => <circle key={i} cx={b.x} cy={b.y} r={b.r} fill={fill} stroke={c.dark} strokeWidth="2" />)}
          <g clipPath={`url(#${sid}m)`}><Streaks h={h} /></g>
          {mass && h.style === 'sleek' && <g stroke="#fff" strokeOpacity=".35" strokeWidth="4" strokeLinecap="round"><path d={`M76 160L70 ${by - 16}`} /><path d={`M164 160L170 ${by - 16}`} /></g>}
        </g>
      )}
      {h.style === 'ponytail' && (
        <path d={`M150 62C196 70 210 ${70 + h.length * 10} 196 ${78 + h.length * 17}C190 ${86 + h.length * 17} 178 ${80 + h.length * 15} 182 ${70 + h.length * 12}C186 ${60 + h.length * 9} 176 84 150 78Z`} fill={fill} stroke={c.dark} strokeWidth="2.5" />
      )}
      {h.style === 'braid' && Array.from({ length: links }, (_, i) => (
        <ellipse key={i} cx={164 + (i % 2 ? 5 : -5)} cy={134 + i * 18} rx={13 - i * 0.25} ry="12" fill={i % 3 === 1 && h.streaks ? COLOURS[h.streaks].hex : fill} stroke={c.dark} strokeWidth="2" />
      ))}
      {h.style === 'braid' && <rect x="155" y={126 + links * 18} width="18" height="7" rx="3" fill="#F28DB2" />}
      {shortSides && h.length >= 0.75 && (
        <>
          <path d={`M58 112Q56 ${sideBottom} 70 ${sideBottom}L74 112Z`} fill={fill} stroke={c.dark} strokeWidth="2" />
          <path d={`M182 112Q184 ${sideBottom} 170 ${sideBottom}L166 112Z`} fill={fill} stroke={c.dark} strokeWidth="2" />
        </>
      )}
    </g>
  );
}

/** The hair that sits on top of the head (drawn after the face). */
function HairTop({ h, sid }: { h: HairLook; sid: string }) {
  const c = COLOURS[h.colour];
  const fill = h.length < 0.75 ? c.hex + '99' : c.hex;
  return (
    <g className="sl-hair-top">
      <path d={h.style === 'spikes' ? SPIKE_CAP : CAP} fill={fill} stroke={c.dark} strokeWidth="2.5" strokeLinejoin="round" />
      {h.style === 'curls' && [80, 100, 120, 140, 160].map((x) => <circle key={x} cx={x} cy={64 + Math.abs(x - 120) / 4} r="12" fill={fill} stroke={c.dark} strokeWidth="1.8" />)}
      {h.fringe && <path d={FRINGE} fill={fill} stroke={c.dark} strokeWidth="2.2" strokeLinejoin="round" />}
      {h.style === 'bun' && (
        <g><circle cx="120" cy={42 - h.length} r={18 + h.length * 1.3} fill={fill} stroke={c.dark} strokeWidth="2.5" /><path d={`M108 ${42 - h.length}q12-12 24 0q-12 10-20 2`} fill="none" stroke={c.dark} strokeWidth="2" /></g>
      )}
      {h.style === 'puffs' && [66, 174].map((x) => <circle key={x} cx={x} cy="60" r={16 + h.length * 1.4} fill={fill} stroke={c.dark} strokeWidth="2.5" />)}
      {h.style === 'ponytail' && <rect x="142" y="56" width="16" height="10" rx="4" fill="#5BC0EB" transform="rotate(20 150 61)" />}
      <clipPath id={sid + 'c'}><path d={h.style === 'spikes' ? SPIKE_CAP : CAP} />{h.fringe && <path d={FRINGE} />}</clipPath>
      {h.streaks && <g clipPath={`url(#${sid}c)`}><Streaks h={h} top={20} /></g>}
      {h.streaks && h.style === 'bun' && <path d={`M110 ${30 - h.length}l18 22`} stroke={COLOURS[h.streaks].hex} strokeWidth="6" strokeLinecap="round" />}
    </g>
  );
}

/** Wet, dirty, frizzy and soapy: drawn over the hair. */
function HairState({ h, seed }: { h: HairLook; seed: number }) {
  const r = seeded(seed);
  const by = lengthY(Math.max(h.length, 1.5));
  const inHair = () => ({ x: 64 + r() * 112, y: 56 + r() * (Math.min(by, 220) - 56) });
  const smudges = Array.from({ length: Math.round(h.dirty * 8) }, inHair);
  const frizz = Array.from({ length: Math.round(h.messy * 16) }, () => { const a = -Math.PI * (0.05 + r() * 0.9); return { x: HEAD.x + Math.cos(a) * 64, y: HEAD.y + Math.sin(a) * 66, a }; });
  const sideFrizz = h.length >= 2 && !TIED.has(h.style) ? Array.from({ length: Math.round(h.messy * 10) }, () => ({ x: r() < 0.5 ? 52 + r() * 6 : 182 + r() * 6, y: 110 + r() * (by - 110) })) : [];
  const bubbles = Array.from({ length: Math.round(h.lather * 22) }, () => ({ ...inHair(), y: 50 + r() * 70, r: 5 + r() * 9 }));
  const drops = Array.from({ length: Math.round(h.wet * 6) }, () => ({ x: 70 + r() * 100, y: Math.min(by, 240) - r() * 30 }));
  return (
    <g className="sl-state" pointerEvents="none">
      {h.wet > 0.05 && <path d={CAP} fill="#1B2A4A" opacity={h.wet * 0.25} />}
      {smudges.map((p, i) => <ellipse key={i} cx={p.x} cy={p.y} rx="8" ry="5" fill="#6B5A3A" opacity={0.25 + h.dirty * 0.3} />)}
      {frizz.map((p, i) => <path key={i} d={`M${p.x} ${p.y}q${Math.cos(p.a) * 6 - 4} ${Math.sin(p.a) * 6} ${Math.cos(p.a) * 12} ${Math.sin(p.a) * 12 - 2}`} stroke={COLOURS[h.colour].dark} strokeWidth="2" fill="none" strokeLinecap="round" />)}
      {sideFrizz.map((p, i) => <path key={'s' + i} d={`M${p.x} ${p.y}q${p.x < 120 ? -8 : 8} -3 ${p.x < 120 ? -12 : 12} 4`} stroke={COLOURS[h.colour].dark} strokeWidth="2" fill="none" strokeLinecap="round" />)}
      {drops.map((p, i) => <path key={i} d={`M${p.x} ${p.y}q-4 7 0 10q4-3 0-10z`} fill="#8FD3FF" stroke="#4FA8D8" strokeWidth="1" />)}
      {bubbles.map((b, i) => <g key={i}><circle cx={b.x} cy={b.y} r={b.r} fill="#fff" fillOpacity=".85" stroke="#BFE6FF" strokeWidth="1.5" /><circle cx={b.x - b.r / 3} cy={b.y - b.r / 3} r={b.r / 4} fill="#fff" /></g>)}
    </g>
  );
}

function Acc({ id, h }: { id: AccId; h: HairLook }) {
  switch (id) {
    case 'bow': return <g transform="translate(160 66) rotate(18)"><path d="M0 0l-18-12v24zM0 0l18-12v24z" fill="#F2558A" stroke="#B8335E" strokeWidth="2" strokeLinejoin="round" /><circle r="5" fill="#B8335E" /></g>;
    case 'flower': return <g transform="translate(78 70)">{[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 8} cy={Math.sin((a * Math.PI) / 180) * 8} r="7" fill="#FFB3D1" stroke="#E07AA5" strokeWidth="1.2" />)}<circle r="5" fill="#FFD23F" /></g>;
    case 'clips': return <g>{[[92, 78, -20], [148, 76, 20], [128, 70, 8]].map(([x, y, a], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${a})`}><rect x="-9" y="-3" width="18" height="6" rx="3" fill="#7FD3F0" stroke="#3E9BC9" strokeWidth="1.2" /><path d="M-4 0h8" stroke="#fff" strokeWidth="1.5" /></g>)}</g>;
    case 'band': return <path d={h.style === 'bun' ? 'M66 92Q120 52 174 92' : 'M64 96Q120 56 176 96'} fill="none" stroke="#9B6BE0" strokeWidth="8" strokeLinecap="round" />;
    case 'glitter': {
      const r = seeded(7);
      return <g>{Array.from({ length: 16 }, (_, i) => { const x = 70 + r() * 100, y = 54 + r() * 46; return <path key={i} d={`M${x} ${y - 4}l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z`} fill={['#FFD23F', '#FFFFFF', '#F49AC1', '#8EDCC0'][i % 4]} />; })}</g>;
    }
  }
}

export function SalonHead({ h, skin, mood = 'waiting', cape = '#2E9E8A', seed = 1, className, title }: { h: HairLook; skin: string; mood?: Mood; cape?: string; seed?: number; className?: string; title?: string }) {
  const sid = 'sl' + useId().replace(/:/g, '');
  const mouth = { waiting: 'M110 142q10 6 20 0', happy: 'M104 136q16 18 32 0', ok: 'M110 142h20', upset: 'M108 148q12-9 24 0', wince: 'M108 144l6-4 6 4 6-4 6 4', wow: 'M114 140a6 7 0 1 0 12 0a6 7 0 1 0-12 0' }[mood];
  const eyes = mood === 'wince' ? <><path d="M92 112l10 4-10 4" /><path d="M148 112l-10 4 10 4" /></> : mood === 'happy' ? <><path d="M90 116q7-8 14 0" /><path d="M136 116q7-8 14 0" /></> : null;
  return (
    <svg viewBox={`0 0 ${VB.w} ${VB.h}`} className={'sl-head ' + (className ?? '')} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <HairBack h={h} sid={sid} />
      {/* neck and cape */}
      <rect x="104" y="160" width="32" height="34" rx="10" fill={skin} />
      <path d="M26 300C26 236 66 204 120 204S214 236 214 300Z" fill={cape} />
      <path d="M96 204q24 22 48 0" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".85" />
      <g fill="#fff" opacity=".28">{[[64, 262], [92, 240], [150, 240], [178, 262], [120, 280], [80, 290], [162, 290]].map(([x, y]) => <circle key={x + '-' + y} cx={x} cy={y} r="5" />)}</g>
      <HairFront h={h} sid={sid} />
      {/* head */}
      <circle cx="62" cy="118" r="10" fill={skin} /><circle cx="178" cy="118" r="10" fill={skin} />
      <circle cx={HEAD.x} cy={HEAD.y} r={HEAD.r} fill={skin} />
      <HairTop h={h} sid={sid} />
      <g stroke="#2B2118" strokeWidth="3.5" strokeLinecap="round" fill="none">
        {eyes ?? <><circle cx="97" cy="116" r="4.5" fill="#2B2118" stroke="none" /><circle cx="143" cy="116" r="4.5" fill="#2B2118" stroke="none" /></>}
        <path d={mouth} fill={mood === 'happy' ? '#fff' : mood === 'wow' ? '#7A2E2E' : 'none'} />
      </g>
      {(mood === 'happy' || mood === 'wow') && <><circle cx="86" cy="134" r="7" fill="#F28B82" opacity=".5" /><circle cx="154" cy="134" r="7" fill="#F28B82" opacity=".5" /></>}
      <HairState h={h} seed={seed} />
      {h.acc.map((a) => <Acc key={a} id={a} h={h} />)}
    </svg>
  );
}

/** A hand with five nails (for the nails station and the order card). */
export function Hand({ skin, nails, art, onNail, size = 220 }: { skin: string; nails: (string | null)[]; art: (NailArt | null)[]; onNail?: (i: number) => void; size?: number }) {
  // finger: [x, top, height, width, angle]; the thumb sticks out to the left
  const fingers = [[50, 128, 70, 30, -38], [84, 52, 104, 28, -8], [118, 36, 118, 28, 0], [152, 46, 108, 28, 8], [184, 74, 84, 26, 16]] as const;
  return (
    <svg viewBox="0 0 240 250" width={size} height={size} className="sl-hand" aria-label={onNail ? 'Hand: tap a nail to paint it' : 'Nails'} role="group">
      <g fill={skin} stroke="#8A5A3A" strokeWidth="2.5">
        {fingers.map(([x, top, h, w, a], i) => <rect key={i} x={x - w / 2} y={top} width={w} height={h + 40} rx={w / 2} transform={`rotate(${a} ${x} ${top + h})`} />)}
        <path d="M62 150C60 214 84 244 122 244S194 214 194 156L196 140H60Z" />
      </g>
      <path d="M64 144H194" stroke={skin} strokeWidth="8" />
      {fingers.map(([x, top, h, w, a], i) => {
        const col = nails[i];
        const nail = (
          <g transform={`rotate(${a} ${x} ${top + h})`}>
            <rect x={x - w / 2 + 5} y={top + 4} width={w - 10} height={w - 4} rx={(w - 10) / 2} fill={col ?? '#FBE3D6'} stroke={col ? '#00000033' : '#D9B8A6'} strokeWidth="2" />
            {col && <rect x={x - 6} y={top + 8} width="4" height="12" rx="2" fill="#fff" opacity=".5" />}
            {art[i] === 'dots' && <g fill="#fff"><circle cx={x - 3} cy={top + 12} r="2.2" /><circle cx={x + 4} cy={top + 17} r="2.2" /><circle cx={x - 2} cy={top + 22} r="2.2" /></g>}
            {art[i] === 'stars' && <path d={`M${x} ${top + 8}l2 5h5l-4 3 2 5-5-3-5 3 2-5-4-3h5z`} fill="#FFD23F" />}
            {art[i] === 'hearts' && <path d={`M${x} ${top + 22}c-6-4-8-7-6-10 2-2 5-1 6 1 1-2 4-3 6-1 2 3 0 6-6 10z`} fill="#fff" />}
          </g>
        );
        return onNail
          ? <g key={i} role="button" tabIndex={0} aria-label={`Nail ${i + 1}${col ? ', painted' : ''}`} className="sl-nail" onClick={() => onNail(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNail(i); } }}>{nail}<circle cx={x} cy={top + 16} r="22" fill="transparent" /></g>
          : <g key={i}>{nail}</g>;
      })}
    </svg>
  );
}

export const accEmoji = (a: AccId) => ACCS[a].emoji;
