// Shared bits for the town's places (hospital, bank, post office, town hall, office tower, garage, gas
// station): the frame round each one, the room you look into, the people in it and a side view of a car.
import type { ReactNode } from 'react';
import { Customer } from '../shop/Customer';
import type { Look } from '../../game/shop';
import { fmt } from '../../lib/svg';
import type { CarId } from '../../state/garage';

import { SHOP_NAMES } from '../../game/drive';
import type { PlaceKind } from '../../game/town';
export { PLACE_KINDS, isPlace, type PlaceKind } from '../../game/town';

export const PLACE_INFO: Record<PlaceKind, { name: string; colour: string; tagline: string }> = {
  Hospital: { name: SHOP_NAMES.Hospital, colour: '#E2412F', tagline: 'Doctors and nurses, ready to help' },
  Bank: { name: SHOP_NAMES.Bank, colour: '#B8860B', tagline: 'Keep your money safe, and watch it grow' },
  PostOffice: { name: SHOP_NAMES.PostOffice, colour: '#D93A2B', tagline: 'Parcels, letters and postcards' },
  TownHall: { name: SHOP_NAMES.TownHall, colour: '#3B6FB6', tagline: 'Driving licences, and the mayor’s office' },
  Office: { name: SHOP_NAMES.Office, colour: '#2A8C88', tagline: 'Eight floors of busy offices' },
  Garage: { name: SHOP_NAMES.Garage, colour: '#F08A24', tagline: 'New cars, repairs and paint' },
  Gas: { name: SHOP_NAMES.Gas, colour: '#2F8F46', tagline: 'Fuel up, and grab a snack' },
  Library: { name: SHOP_NAMES.Library, colour: '#6C4BB4', tagline: 'Books to buy, and to read at home' },
  Homes: { name: SHOP_NAMES.Homes, colour: '#C2577A', tagline: 'Furniture, and houses for sale' },
  School: { name: SHOP_NAMES.School, colour: '#E0812B', tagline: 'Lessons, gold stars and a playground' },
  Beach: { name: SHOP_NAMES.Beach, colour: '#E8A21A', tagline: 'Sand, sea and ice cream' },
  Taxi: { name: SHOP_NAMES.Taxi, colour: '#D9A000', tagline: 'Take a cab, or drive one' },
  Pets: { name: SHOP_NAMES.Pets, colour: '#8E5BD0', tagline: 'Puppies, kittens, food and toys' },
};
/** Your own shops on the high street, as you see them from the pavement. */
export const OWN_INFO: Record<string, { name: string; colour: string; tagline: string }> = {
  IceCream: { name: SHOP_NAMES.IceCream, colour: '#E0557F', tagline: 'Your ice cream parlour' },
  Salon: { name: SHOP_NAMES.Salon, colour: '#1F9A94', tagline: 'Your hair salon' },
  Cafe: { name: SHOP_NAMES.Cafe, colour: '#1F8A8A', tagline: 'Your seaside café' },
};

export const L = (skin: string, hair: string, hairStyle: 0 | 1 | 2 | 3, shirt: string): Look => ({ skin, hair, hairStyle, shirt });

/** A building in town whose inside isn't ready yet: its name from the map, a shop sign. */
export const soonInfo = (kind: string) => ({ name: (SHOP_NAMES as Record<string, string>)[kind] ?? 'This shop', colour: '#7A4A2E', tagline: 'Opening soon' });

/** The frame round a place: its sign, your wallet and the way back to your car. */
export function PlaceShell({ kind, wallet, onLeave, children, onFoot }: { kind: string; wallet: number; onLeave: () => void; children: ReactNode; /** you walked here: out of the door, not back to a car */ onFoot?: boolean }) {
  const p = PLACE_INFO[kind as PlaceKind] ?? OWN_INFO[kind] ?? soonInfo(kind);
  const back = onFoot ? 'Back outside' : 'Back to the car';
  return (
    <div className="pl-root" role="dialog" aria-modal="true" aria-labelledby="pl-h" style={{ ['--pl-c' as string]: p.colour }}>
      <header className="pl-bar">
        <span className="pl-sign"><span id="pl-h">{p.name}</span></span>
        <span className="pl-wallet" aria-label={`Wallet ${fmt(wallet)}`}>{fmt(wallet)}</span>
        <button type="button" className="pl-btn sm dark" onClick={onLeave} aria-label={back}><span className="pl-long"> {back}</span><span className="pl-short" aria-hidden="true"> {onFoot ? 'Out' : 'Car'}</span></button>
      </header>
      <main className="pl-main">{children}</main>
    </div>
  );
}

/** Someone standing in the room: x is % from the left, size in px. */
export interface Person { look: Look; x: number; size?: number; mood?: 'happy' | 'waiting' | 'ok' | 'upset'; label?: string; bottom?: number }

/** The room you look into: a drawn backdrop with people standing in it. */
export function Stage({ children, people = [], label, className = '' }: { children: ReactNode; people?: Person[]; label: string; className?: string }) {
  return (
    <figure className={'pl-stage ' + className} aria-label={label}>
      <svg viewBox="0 0 800 320" preserveAspectRatio="xMidYMax slice" aria-hidden="true">{children}</svg>
      {people.map((p, i) => (
        <div key={i} className="pl-person" style={{ left: `${p.x}%`, bottom: `${p.bottom ?? 4}%` }} aria-hidden="true">
          <Customer look={p.look} mood={p.mood ?? 'happy'} size={p.size ?? 64} />
          {p.label && <span className="pl-name">{p.label}</span>}
        </div>
      ))}
    </figure>
  );
}

/** A speech bubble from someone who works there. */
export const Says = ({ who, children }: { who: string; children: ReactNode }) => (
  <p className="pl-says"><strong>{who}:</strong> {children}</p>
);

export const Card = ({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) => (
  <section className={'pl-card ' + className}>
    {title && <h2>{title}</h2>}
    {children}
  </section>
);

/** Floor, back wall and skirting for a room. */
export function Room({ wall, floor, tiles = false }: { wall: string; floor: string; tiles?: boolean }) {
  return (
    <>
      <rect width="800" height="320" fill={wall} />
      <rect y="236" width="800" height="84" fill={floor} />
      {tiles && Array.from({ length: 20 }, (_, i) => <path key={i} d={`M${i * 40} 236l-${20 + i * 2} 84`} stroke="#00000014" strokeWidth="2" />)}
      <rect y="230" width="800" height="8" fill="#00000018" />
    </>
  );
}

/** A side view of one of the town's cars, in any paint. */
/** Each shop's logo for the side of a car: an emoji on a round badge, in the shop's colour. */
const CAR_BADGE: Record<string, [string, string]> = { pizza: ['P', '#E8A45C'], icecream: ['S', '#FF9DB8'], bakery: ['B', '#C98236'], salon: ['S', '#1F9A94'], cafe: ['L', '#1F8A8A'] };

export function CarSide({ model, paint, size = 200, work, sign }: { model: CarId; paint: string; size?: number; /** whose logo is on the door */ work?: string; /** and on a roof sign */ sign?: boolean }) {
  const badge = work ? CAR_BADGE[work] : undefined;
  const roofY: Record<CarId, number> = { hatch: 24, bean: 22, loaf: 24, pod: 24, sport: 32 };
  const dark = shade(paint, -0.3);
  const glass = '#BFE3F2';
  const body: Record<CarId, ReactNode> = {
    hatch: <><path d="M18 72c0-10 6-16 16-18l22-4 18-20c4-4 8-6 14-6h40c6 0 10 2 14 6l18 22 16 4c8 2 12 8 12 16v14H18z" fill={paint} /><path d="M80 32h28v20H64zM114 32h22c3 0 5 1 7 3l14 17h-43z" fill={glass} /></>,
    bean: <><path d="M30 80c0-30 24-58 70-58s70 28 70 58v6H30z" fill={paint} /><path d="M64 52c6-14 20-22 36-22s30 8 36 22z" fill={glass} /><path d="M100 30v22" stroke={paint} strokeWidth="4" /></>,
    loaf: <><path d="M16 86V40c0-10 6-16 16-16h120c10 0 16 4 22 14l12 20c4 6 6 12 6 18v10z" fill={paint} /><path d="M30 34h36v22H30zM74 34h36v22H74zM118 34h30c4 0 6 2 8 4l10 18h-48z" fill={glass} /></>,
    pod: <><path d="M14 78c0-10 8-16 18-18l30-6 22-24c4-4 10-6 16-6h28c8 0 14 3 20 9l18 20 22 4c8 2 12 8 12 16v9H14z" fill={paint} /><path d="M88 32h24v22H66zM118 32h10c5 0 9 2 12 5l15 17h-37z" fill={glass} /></>,
    sport: <><path d="M8 80c0-8 6-12 14-14l40-8 26-18c6-4 12-6 20-6h22c8 0 14 3 20 8l20 16 18 4c8 2 12 6 12 12v10H8z" fill={paint} /><path d="M96 38h18v18H78zM120 38c6 0 10 2 14 6l12 12h-26z" fill={glass} /><path d="M8 74h192" stroke="#fff" strokeWidth="3" opacity=".7" /><path d="M170 46h24v6h-24z" fill={dark} /></>,
  };
  return (
    <svg width={size} height={size * 0.55} viewBox="0 0 210 116" aria-hidden="true" className="pl-car">
      <ellipse cx="105" cy="106" rx="92" ry="7" fill="#00000022" />
      {body[model]}
      <rect x="16" y="84" width="178" height="6" rx="3" fill={dark} />
      <rect x="182" y="70" width="10" height="6" rx="2" fill="#FFE29A" />
      <rect x="16" y="70" width="8" height="6" rx="2" fill="#F26B5B" />
      {[56, 154].map((x) => <g key={x}><circle cx={x} cy="92" r="15" fill="#2B2118" /><circle cx={x} cy="92" r="6" fill="#C9CED3" /></g>)}
      {badge && <g><circle cx="104" cy="70" r="12" fill="#FFF8EE" stroke={badge[1]} strokeWidth="3" /><text x="104" y="75" textAnchor="middle" fontSize="13" fontWeight="800" fill={badge[1]}>{badge[0]}</text></g>}
      {badge && sign && <g><rect x="102" y={roofY[model] - 10} width="4" height="10" fill="#3B3550" /><circle cx="104" cy={roofY[model] - 18} r="11" fill="#FFF8EE" stroke={badge[1]} strokeWidth="3" /><text x="104" y={roofY[model] - 13.5} textAnchor="middle" fontSize="12">{badge[0]}</text></g>}
    </svg>
  );
}

/** Mix a #rrggbb colour towards black (k < 0) or white (k > 0). */
export function shade(hex: string, k: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const ch = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return '#' + ch.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** A bar for a car's stats. */
export const StatBar = ({ label, v, tone = 'var(--pl-c)' }: { label: string; v: number; tone?: string }) => (
  <div className="pl-stat"><span>{label}</span><div className="pl-stat-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}><i style={{ width: `${Math.max(0, Math.min(1, v)) * 100}%`, background: tone }} /></div></div>
);
