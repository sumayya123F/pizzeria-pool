import type { KeyboardEvent } from 'react';
import { HOUSES, HOUSE_BY, TOWN } from '../../game/drive';
import './drive.css';

export interface DriveMapProps {
  /** The house to mark with a pin (the delivery target, or the house a customer picked). */
  houseId?: string;
  /** The delivery car, as DeliveryDrive's onCar reports it. */
  car?: { x: number; y: number; a: number } | null;
  /** When given, every house is a button: click, tap, Enter or Space picks it. */
  onPickHouse?: (id: string) => void;
  /** Width in CSS px (height follows the town's shape). At least 400 is comfortable for picking a house by touch. */
  size?: number;
}

const PAD = 24;

/** A small top-down map of the delivery town, for spectators and for choosing a house. */
export function DriveMap({ houseId, car, onPickHouse, size = 320 }: DriveMapProps) {
  const T = TOWN;
  const target = houseId ? HOUSE_BY[houseId] : undefined;
  const pick = onPickHouse;
  const P = T.pizzeria;
  const vb = `${-PAD} ${-PAD} ${T.w + 2 * PAD} ${T.h + 2 * PAD}`;
  const height = Math.round((size * (T.h + 2 * PAD)) / (T.w + 2 * PAD));
  const label = pick
    ? 'Town map. Pick your house.'
    : `Town map${target ? `: delivering to ${target.label}` : ''}${car ? ', the delivery car is on its way' : ''}.`;

  const onKey = (id: string) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick?.(id); }
  };

  return (
    <svg className="dv-map" width={size} height={height} viewBox={vb} role={pick ? 'group' : 'img'} aria-label={label}>
      <rect x={-PAD} y={-PAD} width={T.w + 2 * PAD} height={T.h + 2 * PAD} fill="#93C764" />
      <rect x={-6} y={-6} width={T.w + 12} height={T.h + 12} rx={10} fill="#D8CCB6" />
      <rect width={T.w} height={T.h} fill="#6E737B" />
      <g aria-hidden="true">
        {T.edges.map((e) => {
          const a = T.nodes[e.a], b = T.nodes[e.b], k = T.road / 2 + 4;
          return e.horizontal
            ? <line key={e.id} x1={a.x + k} y1={a.y} x2={b.x - k} y2={b.y} stroke="#F2D16B" strokeWidth={4} strokeDasharray="22 18" />
            : <line key={e.id} x1={a.x} y1={a.y + k} x2={b.x} y2={b.y - k} stroke="#F2D16B" strokeWidth={4} strokeDasharray="22 18" />;
        })}
        {T.blocks.filter((b) => b.kind !== 'park').map((b) => (
          <g key={`${b.c}-${b.r}`}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={12} fill="#D8CCB6" />
            <rect x={b.x + 9} y={b.y + 9} width={b.w - 18} height={b.h - 18} rx={8} fill={b.kind === 'shops' ? '#E9DECA' : b.kind === 'field' ? '#7DBE55' : '#A6D47C'} />
          </g>
        ))}
        <rect x={T.park.x} y={T.park.y} width={T.park.w} height={T.park.h} rx={14} fill="#86C25A" />
        <ellipse cx={T.pond.x} cy={T.pond.y} rx={T.pond.rx} ry={T.pond.ry} fill="#4FA3D1" />
        {[...T.trees, ...T.deco.filter((c) => c.x > 0 && c.x < T.w && c.y > 0 && c.y < T.h)].map((c, i) => <circle key={i} cx={c.x} cy={c.y} r={c.r} fill="#3E8A3A" />)}
        {T.shops.map((s, i) => <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} fill="#C9B99B" />)}
        <rect x={T.school.x} y={T.school.y} width={T.school.w} height={T.school.h} fill="#C77B52" />
        <rect x={P.x} y={P.y} width={P.w} height={P.h} fill="#D94A35" />
        <circle cx={P.x + P.w / 2 - 10} cy={P.y + P.h / 2} r={34} fill="#D9A066" />
        <circle cx={P.x + P.w / 2 - 10} cy={P.y + P.h / 2} r={26} fill="#FFE29A" />
        <text x={P.x + P.w / 2} y={P.y - 22} textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight={700} fontSize={50} fill="#fff" stroke="#2B2118" strokeWidth={10} paintOrder="stroke">Pizzeria</text>
      </g>

      {HOUSES.map((h) => {
        const sel = h.id === houseId;
        const body = (
          <>
            <rect x={h.x} y={h.y} width={h.w} height={h.h} fill={h.color} stroke={sel ? '#FFC94A' : h.trim} strokeWidth={sel ? 12 : 4} />
            <text x={h.x + h.w / 2} y={h.y + h.h / 2} textAnchor="middle" dominantBaseline="central" fontFamily="Fredoka, sans-serif" fontWeight={700} fontSize={44} fill="#fff" stroke="rgba(43,33,24,.6)" strokeWidth={6} paintOrder="stroke">{h.num}</text>
          </>
        );
        if (!pick) return <g key={h.id} aria-hidden="true">{body}</g>;
        return (
          <g key={h.id} className={'dv-lot' + (sel ? ' sel' : '')} role="button" tabIndex={0} aria-label={h.label} aria-pressed={sel}
            onClick={() => pick(h.id)} onKeyDown={onKey(h.id)}>
            <rect className="dv-lot-hit" x={h.lot.x + 4} y={h.lot.y + 4} width={h.lot.w - 8} height={h.lot.h - 8} rx={16} />
            {body}
          </g>
        );
      })}

      {target && (
        <g aria-hidden="true" transform={`translate(${target.x + target.w / 2} ${target.y + target.h / 2}) scale(4.2)`} pointerEvents="none">
          <path d="M0 0C-1.5-4-9-8-9-15a9 9 0 0 1 18 0C9-8 1.5-4 0 0z" fill="#E63B2E" stroke="#fff" strokeWidth={1.6} />
          <circle cy={-15} r={4} fill="#fff" />
        </g>
      )}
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
