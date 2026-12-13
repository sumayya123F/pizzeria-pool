import { memo, type KeyboardEvent } from 'react';
import { HOUSES, HOUSE_BY, TOWN, carParkLot, footCorners, type Fillet, type Footprint, type Pt } from '../../game/drive';
import { PAL, mixHex, offset, trimmed } from './paint2d';
import './drive.css';

export interface DriveMapProps {
  /** The house to mark with a pin (the delivery target, or the house a customer picked). */
  houseId?: string;
  /** The delivery car, as DeliveryDrive's onCar reports it. */
  car?: { x: number; y: number; a: number } | null;
  /** Players driving round town (multiplayer): a coloured dot each, with their name. */
  others?: readonly { id: string; name: string; x: number; y: number; color: string }[];
  /** When given, every house is a button: click, tap, Enter or Space picks it. */
  onPickHouse?: (id: string) => void;
  /** Width in CSS px (height follows the town's shape). At least 400 is comfortable for picking a house by touch. */
  size?: number;
}

const PAD = 24;
const r1 = (v: number) => Math.round(v * 10) / 10;
const line = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${r1(p.x)} ${r1(p.y)}`).join('');
const fillet = (f: Fillet) => {
  const a1 = Math.atan2(f.t1.y - f.o.y, f.t1.x - f.o.x), a2 = Math.atan2(f.t2.y - f.o.y, f.t2.x - f.o.x);
  const d = Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1));
  return `M${r1(f.k.x)} ${r1(f.k.y)}L${r1(f.t1.x)} ${r1(f.t1.y)}A${f.r} ${f.r} 0 0 ${d > 0 ? 1 : 0} ${r1(f.t2.x)} ${r1(f.t2.y)}Z`;
};
/** A footprint's frame: x across its front, y towards the street. */
const frame = (f: Footprint) => `translate(${r1(f.cx)} ${r1(f.cy)}) rotate(${r1(((f.facing - Math.PI / 2) * 180) / Math.PI)})`;
const poly = (f: Footprint, pad: number) => footCorners(f, pad).map((p) => `${r1(p.x)},${r1(p.y)}`).join(' ');

/** Everything on the map that never changes, as path data (worked out once). */
const STATIC = (() => {
  const T = TOWN;
  const hwy = (k: string) => k === 'highway' || k === 'ramp';
  return {
    walks: T.edges.map((e) => ({ id: e.id, d: line(e.pts), w: 2 * (e.hw + T.walk), c: hwy(e.kind) ? PAL.grassDark : PAL.walk })),
    roads: T.edges.map((e) => ({ id: e.id, d: line(e.pts), w: 2 * e.hw, c: e.kind === 'highway' ? PAL.highway : PAL.road })),
    walkFillets: T.walkFillets.map(fillet).join(''),
    fillets: T.fillets.map(fillet).join(''),
    centre: T.edges.filter((e) => e.kind !== 'highway' && !e.oneway).map((e) => line(trimmed(e.pts, 56))).join(''),
    lanes: T.edges.filter((e) => e.kind === 'highway').map((e) => line(offset(e.pts, 33)) + line(offset(e.pts, -33))).join(''),
    barriers: [...T.barriers.map((b) => b.pts), ...T.tails].map(line).join(''),
    tails: T.tails.map(line).join(''),
    hwW: 2 * (T.edges.find((e) => e.kind === 'highway')?.hw ?? 70),
    sea: T.sea.length ? line(T.sea) + 'Z' : '',
    coast: line(T.coast),
  };
})();

/**
 * The town's ground, roads, parks and buildings (not the houses): everything on the map that never changes.
 * Drawn in world units, for an <svg> whose viewBox is in world units (DriveMap, the phone's maps app).
 */
const LOTS = carParkLot(TOWN);
export const TownGround = memo(function TownGround() {
  const T = TOWN;
  const P = T.pizzeria, S = T.school;
  return (
    <g aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={STATIC.coast} stroke={PAL.sand} strokeWidth={110} />
      <path d={STATIC.sea} fill={PAL.sea} />
      <path d={STATIC.tails} stroke={PAL.grassDark} strokeWidth={STATIC.hwW + 2 * T.walk} />
      <path d={STATIC.tails} stroke={PAL.highway} strokeWidth={STATIC.hwW} />
      {T.bulbs.map((c, i) => <circle key={'bw' + i} cx={c.x} cy={c.y} r={c.r + T.walk} fill={PAL.walk} />)}
      {STATIC.walks.map((r) => <path key={r.id} d={r.d} stroke={r.c} strokeWidth={r.w} />)}
      <path d={STATIC.walkFillets} fill={PAL.walk} />
      {T.park.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={PAL.meadow} />)}
      {STATIC.roads.map((r) => <path key={r.id} d={r.d} stroke={r.c} strokeWidth={r.w} />)}
      <path d={STATIC.fillets} fill={PAL.road} />
      {T.bulbs.map((c, i) => <circle key={'br' + i} cx={c.x} cy={c.y} r={c.r} fill={PAL.road} />)}
      {T.roundabouts.map((R, i) => (
        <g key={i}>
          <circle cx={R.x} cy={R.y} r={R.island} fill={PAL.walk} />
          <circle cx={R.x} cy={R.y} r={R.island - 6} fill={PAL.island} />
          <circle cx={R.x} cy={R.y} r={R.island * 0.32} fill={PAL.tree} />
        </g>
      ))}
      <path d={STATIC.centre} stroke={PAL.line} strokeWidth={5} strokeDasharray="22 22" strokeLinecap="butt" />
      <path d={STATIC.lanes} stroke="rgba(255,255,255,.8)" strokeWidth={4} strokeDasharray="26 28" strokeLinecap="butt" />
      <path d={STATIC.barriers} stroke={PAL.barrier} strokeWidth={10} />
      <ellipse cx={T.field.x} cy={T.field.y} rx={T.field.rx} ry={T.field.ry} fill="#FF9F7A" />
      <ellipse cx={T.field.x} cy={T.field.y} rx={T.field.rx - 16} ry={T.field.ry - 16} fill="#7DD35E" />
      <ellipse cx={T.pond.x} cy={T.pond.y} rx={T.pond.rx + 8} ry={T.pond.ry + 8} fill={PAL.walk} />
      <ellipse cx={T.pond.x} cy={T.pond.y} rx={T.pond.rx} ry={T.pond.ry} fill={PAL.water} />
      {LOTS && <g transform={frame(LOTS.drive)}><rect x={-LOTS.drive.hw} y={-LOTS.drive.hd} width={LOTS.drive.hw * 2} height={LOTS.drive.hd * 2} fill="#A9AED2" /></g>}
      <g transform={frame(T.carPark)}><rect x={-T.carPark.hw} y={-T.carPark.hd} width={T.carPark.hw * 2} height={T.carPark.hd * 2} rx={16} fill="#A9AED2" /></g>
      <g transform={frame(T.prison)}>
        <rect x={-T.prison.hw} y={-T.prison.hd} width={T.prison.hw * 2} height={T.prison.hd * 2} rx={6} fill="#D7D2C4" stroke="#6B7280" strokeWidth={4} strokeDasharray="8 5" />
        <rect x={-T.prison.hw * 0.65} y={-T.prison.hd * 0.8} width={T.prison.hw * 1.3} height={T.prison.hd * 0.9} rx={8} fill="#9CA3AF" />
      </g>
      {T.deco.filter((c) => c.x > 0 && c.x < T.w && c.y > 0 && c.y < T.h).map((c, i) => (
        <circle key={i} cx={r1(c.x)} cy={r1(c.y)} r={c.r} fill={c.k === 'pine' ? PAL.pine : c.k === 'bush' ? PAL.bush : PAL.tree} />
      ))}
      {T.trees.map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} fill={PAL.tree} />)}
      {T.shops.filter((s) => s.kind !== 'School').map((s) => (
        <g key={s.kind} transform={frame(s)}>
          <rect x={-s.hw} y={-s.hd} width={s.hw * 2} height={s.hd * 2} rx={14} fill="#FFF3E0" />
          <rect x={-s.hw + 4} y={s.hd - 14} width={s.hw * 2 - 8} height={12} rx={6} fill={s.color} />
        </g>
      ))}
      <g transform={frame(S)}>
        <rect x={-S.hw} y={-S.hd} width={S.hw * 2} height={S.hd * 2} rx={22} fill="#FFB45E" />
        <circle cy={-6} r={18} fill="#7FB8FF" />
      </g>
      <g transform={frame(P)}>
        <rect x={-P.hw} y={-P.hd} width={P.hw * 2} height={P.hd * 2} rx={24} fill="#FF5A4E" />
        <circle cy={-4} r={34} fill="#E8A45C" />
        <circle cy={-4} r={26} fill="#FFE08A" />
      </g>
      <text x={P.cx} y={P.cy - P.hd - 30} textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight={700} fontSize={50} fill="#fff" stroke="#2B2118" strokeWidth={10} paintOrder="stroke">Pizzeria</text>
    </g>
  );
});

/** A small top-down map of the delivery town, for spectators and for choosing a house. */
export function DriveMap({ houseId, car, others, onPickHouse, size = 320 }: DriveMapProps) {
  const T = TOWN;
  const target = houseId ? HOUSE_BY[houseId] : undefined;
  const pick = onPickHouse;
  const vb = `${-PAD} ${-PAD} ${T.w + 2 * PAD} ${T.h + 2 * PAD}`;
  const height = Math.round((size * (T.h + 2 * PAD)) / (T.w + 2 * PAD));
  const label = pick
    ? 'Town map. Pick your house.'
    : `Town map${target ? `: delivering to ${target.label}` : ''}${car ? ', the delivery car is on its way' : ''}${others?.length ? `${target || car ? ';' : ':'} driving now: ${others.map((o) => o.name).join(', ')}` : ''}.`;

  const onKey = (id: string) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick?.(id); }
  };

  return (
    <svg className="dv-map" width={size} height={height} viewBox={vb} role={pick ? 'group' : 'img'} aria-label={label}>
      <rect x={-PAD} y={-PAD} width={T.w + 2 * PAD} height={T.h + 2 * PAD} fill={PAL.grass} />
      <TownGround />

      {HOUSES.map((h) => {
        const sel = h.id === houseId;
        const body = (
          <>
            <g transform={frame(h)}>
              <rect x={-h.hw} y={-h.hd} width={h.hw * 2} height={h.hd * 2} rx={16} fill={h.color} stroke={sel ? '#FFC94A' : mixHex(h.color, '#000000', 0.2)} strokeWidth={sel ? 12 : 4} />
            </g>
            <text x={h.cx} y={h.cy} textAnchor="middle" dominantBaseline="central" fontFamily="Fredoka, sans-serif" fontWeight={700} fontSize={40} fill="#fff" stroke="rgba(43,33,24,.6)" strokeWidth={6} paintOrder="stroke">{h.num}</text>
          </>
        );
        if (!pick) return <g key={h.id} aria-hidden="true">{body}</g>;
        return (
          <g key={h.id} className={'dv-lot' + (sel ? ' sel' : '')} role="button" tabIndex={0} aria-label={h.label} aria-pressed={sel}
            onClick={() => pick(h.id)} onKeyDown={onKey(h.id)}>
            <polygon className="dv-lot-hit" points={poly(h, 22)} strokeLinejoin="round" />
            {body}
          </g>
        );
      })}

      {target && (
        <g aria-hidden="true" transform={`translate(${target.cx} ${target.cy}) scale(4.2)`} pointerEvents="none">
          <path d="M0 0C-1.5-4-9-8-9-15a9 9 0 0 1 18 0C9-8 1.5-4 0 0z" fill="#E63B2E" stroke="#fff" strokeWidth={1.6} />
          <circle cy={-15} r={4} fill="#fff" />
        </g>
      )}
      {others?.map((o) => (
        <g key={o.id} aria-hidden="true" transform={`translate(${r1(o.x)} ${r1(o.y)})`} pointerEvents="none">
          <circle r={38} fill={o.color} stroke="#fff" strokeWidth={10} />
          <text y={-58} textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight={700} fontSize={64} fill="#fff" stroke="#2B2118" strokeWidth={12} paintOrder="stroke">{o.name}</text>
        </g>
      ))}
      {car && (
        <g aria-hidden="true" transform={`translate(${car.x} ${car.y}) rotate(${(car.a * 180) / Math.PI})`} pointerEvents="none">
          <circle r={46} fill="rgba(255,255,255,.55)" />
          <path d="M34 0-22-24-12 0-22 24z" fill="#C42F20" stroke="#fff" strokeWidth={7} strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

export default DriveMap;
