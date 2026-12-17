import { MARKET_OFF, isOn } from '../../game/today';
import { getPets, walkedPets } from '../../state/pets';
import { walkers } from '../../game/pets';
import { levelOf } from '../../game/kitchen';
import { lazy, Suspense, useState, type KeyboardEvent } from 'react';
import { DEPTS, DEPT_BY, GROCERY_BY, deptKeys, lookOf, type DeptId } from '../../game/grocery';
import { GrocIcon } from '../market/GrocIcon';
import { webglAvailable } from '../drive/worldStyle';
import { lsGet, lsSet } from '../../lib/storage';
import { ICONS, ING, ING_BY } from '../../data/ingredients';
import { cartTotal, MARKET_BY, PACK_SIZE, packPrice, type Cart, type SupplyId } from '../../game/market';
import { Shape } from '../art';
import { Customer } from './Customer';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
import { CoinIcon } from './ShopCounter';
import { HomeButton } from '../room/RoomButton';
import { DeliveryDrive, type DriveResult } from '../drive/DeliveryDrive';
import { MARKET_STOP, PIZZERIA_PARK, SHOP_NAMES, SHOP_STOPS, leaveFrom, myHomeStop, stopById } from '../../game/drive';
import { useMyHouse } from '../../state/house';
import { HOUSE_BY } from '../../game/drive';
import { town } from '../../mp/town';
import { homeAt, homeStop, useHomes } from '../../mp/homes';
import { myCar } from '../../state/garage';
import { TOWN_SHOPS, kindOfStop } from '../../game/town';
import { InTown, placeStop, useTownStay } from '../drive/TownTogether';
import { ROAM_STOP } from '../drive/together';
import type { RideView } from '../drive/driveView';
import { playerLook } from '../drive/walkIn';

// Bakery Bay's website, and the town's buildings: only loaded when you go in.
const ShopVisit = lazy(() => import('./ShopVisit'));
const PlaceVisit = lazy(() => import('../places/Places'));
// walking round the market in 3D (three.js): only loaded when you go in
const MarketWalk = lazy(() => import('../market/MarketWalk'));
const HouseWalk = lazy(() => import('../house/HouseWalk'));

/** The name of whoever lives in a house, while they're in town (else "your friend"). */
const goName = (hid: string) => town().cars().find((c) => c.place === homeAt(hid))?.name ?? 'your friend';

/** Where you got out of a friend's car ('at:<x>,<y>,<heading>', the trip's `tripAt`), or null. */
export function tripPoint(at: string): { x: number; y: number; a: number } | null {
  const m = /^at:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/.exec(at);
  return m ? { x: Number(m[1]), y: Number(m[2]), a: Number(m[3]) } : null;
}

/** Riding in another player's car: the town from their car, wherever they drive (src/mp/rides.ts). */
function RideAlong({ driver }: { driver: string }) {
  const { store } = usePizzaBuilder();
  const [first] = useState(() => town().cars().find((c) => c.id === driver));
  const [name] = useState(() => first?.name ?? town().nameOf(driver) ?? 'your friend');
  const car = { color: first?.color ?? '#C42F20', roofSign: !!first?.roof, fast: false, model: first?.model, work: first?.work as 'pizza' | undefined };
  // who's in the car: your friend at the wheel (in their car's colour), you beside them
  const [view] = useState<RideView>(() => {
    let h = 0;
    for (const ch of driver) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const skins = ['#F2CBA8', '#E8B48F', '#C98E62', '#B5835A', '#7A4B2C'], hairs = ['#2B2118', '#6B3A1E', '#D9A441', '#5A3A22', '#C9C9C9'];
    return { key: 'friend:' + driver, paint: car.color, model: car.model, driver: { skin: skins[h % 5], hair: hairs[(h >> 3) % 5], hairStyle: ((h >> 6) % 4) as 0 | 1 | 2 | 3, shirt: car.color }, me: playerLook(), back: false };
  });
  const [ride] = useState(() => ({
    id: driver,
    view,
    pose() {
      const c = town().cars().find((x) => x.id === driver);
      return c ? { x: c.x, y: c.y, a: c.a, v: c.v } : null;
    },
  }));
  return (
    <InTown car={car} sfx={store.sfx.bind(store)}>
      {(together) => (
        <DeliveryDrive purpose="ride" ride={ride} customerName={name} houseId="" stop={ROAM_STOP} from={first ? { x: first.x, y: first.y, a: first.a } : undefined} car={car}
          reducedMotion={store.reduced()} sfx={store.sfx.bind(store)} onDone={() => {}} together={together} />
      )}
    </InTown>
  );
}

/** 'walk' (3D, you walk the shop floor) or 'list' (the shelves as a list). */
export const MARKET_VIEW_KEY = 'pp-market-view';

/** Shown for a moment while a shop's site loads. */
function ShopLoading() {
  return <div className="ss-loading" role="status"><span className="ss-loading-dot" aria-hidden="true" />Opening the shop…</div>;
}

/** Your car, side view. Paint and roof sign come from the market. */
export function Car({ owned, size = 220 }: { owned: string[]; size?: number }) {
  const paint = owned.includes('car-yellow') ? '#F2C230' : '#C42F20';
  const dark = owned.includes('car-yellow') ? '#C99A10' : '#8E2015';
  return (
    <svg width={size} height={size * 0.55} viewBox="0 0 200 110" aria-hidden="true" className="car">
      {owned.includes('car-roof') && (
        <g transform="translate(92 6)">
          <rect x="-2" y="18" width="4" height="10" fill="#555" />
          <circle r="17" cy="4" fill="#D9A066" /><circle r="13" cy="4" fill="#C8321F" /><circle r="10" cy="4" fill="#FFE29A" />
          <circle cx="-4" cy="1" r="3" fill="#B3302A" /><circle cx="4" cy="7" r="3" fill="#B3302A" />
        </g>
      )}
      <path d="M20 70c0-10 6-16 16-18l22-4 18-20c4-4 8-6 14-6h40c6 0 10 2 14 6l18 22 16 4c8 2 12 8 12 16v14H20z" fill={paint} />
      <path d="M80 32h28v20H64zM114 32h22c3 0 5 1 7 3l14 17h-43z" fill="#BFE3F2" />
      <rect x="20" y="78" width="168" height="8" fill={dark} />
      <rect x="168" y="66" width="12" height="6" rx="2" fill="#FFE29A" />
      <rect x="20" y="66" width="8" height="6" rx="2" fill="#F26B5B" />
      <text x="118" y="72" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight="700" fontSize="11" fill="#fff">PIZZERIA POOL</text>
      <g className="wheel"><circle cx="58" cy="88" r="15" fill="#2B2118" /><circle cx="58" cy="88" r="6" fill="#C9CED3" /><path d="M58 76v24M46 88h24" stroke="#8B8F94" strokeWidth="2" /></g>
      <g className="wheel"><circle cx="152" cy="88" r="15" fill="#2B2118" /><circle cx="152" cy="88" r="6" fill="#C9CED3" /><path d="M152 76v24M140 88h24" stroke="#8B8F94" strokeWidth="2" /></g>
    </svg>
  );
}

export function ItemIcon({ id }: { id: string }) {
  const icons: Record<string, JSX.Element> = {
    'brick-oven': <><path d="M8 40V22a16 14 0 0 1 32 0v18z" fill="#B5552E" /><path d="M16 40V28a8 7 0 0 1 16 0v12z" fill="#2B1810" /><path d="M18 40c2-6 4-4 6-9 2 5 4 3 6 9z" fill="#FF8A2A" /><path d="M10 26h28M12 18h24" stroke="#8E3F1F" strokeWidth="1.5" /></>,
    bench: <><rect x="6" y="20" width="36" height="6" rx="2" fill="#A0652A" /><rect x="6" y="12" width="36" height="5" rx="2" fill="#B8783A" /><path d="M10 26v12M38 26v12" stroke="#6B4320" strokeWidth="3" strokeLinecap="round" /></>,
    'tip-jar': <><path d="M14 14h20v4c3 2 4 5 4 9v9a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4v-9c0-4 1-7 4-9z" fill="#CFE8F2" stroke="#7FA8BA" strokeWidth="1.5" /><circle cx="20" cy="32" r="4" fill="#FFC94A" stroke="#8A5A00" /><circle cx="28" cy="34" r="4" fill="#FFC94A" stroke="#8A5A00" /><rect x="15" y="22" width="18" height="6" rx="1" fill="#fff" /><text x="24" y="27" textAnchor="middle" fontSize="5" fontWeight="800" fill="#2B2118">TIPS</text></>,
    scooter: <><circle cx="12" cy="36" r="6" fill="#2B2118" /><circle cx="36" cy="36" r="6" fill="#2B2118" /><path d="M8 32h20l5-10h5l4 14H30l-4-4" fill="#2A8C88" /><rect x="8" y="18" width="14" height="12" rx="2" fill="#FFC94A" /></>,
    plants: <><path d="M14 30h12l-2 12h-8z" fill="#B5552E" /><path d="M20 30c-6-4-8-10-4-14 2 4 4 6 4 14zm0 0c6-4 8-10 4-14-2 4-4 6-4 14z" fill="#2F8F46" /><path d="M28 34h10l-2 8h-6z" fill="#B5552E" /><path d="M33 34c-4-3-5-7-2-10 1 3 2 4 2 10zm0 0c4-3 5-7 2-10-1 3-2 4-2 10z" fill="#3E9A3E" /></>,
    lights: <><path d="M4 14q20 14 40 0" stroke="#2B2118" strokeWidth="1.5" fill="none" /><circle cx="10" cy="18" r="3.5" fill="#FFC94A" /><circle cx="18" cy="21" r="3.5" fill="#F26B5B" /><circle cx="26" cy="21" r="3.5" fill="#7BD394" /><circle cx="34" cy="19" r="3.5" fill="#8DB6FF" /><circle cx="41" cy="16" r="3" fill="#FFC94A" /></>,
    'green-awning': <><path d="M4 10h40v10a5 5 0 0 1-10 0 5 5 0 0 1-10 0 5 5 0 0 1-10 0 5 5 0 0 1-10 0z" fill="#6E7F21" /><path d="M14 10v10M24 10v10M34 10v10" stroke="#FFF4E0" strokeWidth="5" /></>,
    chalkboard: <><rect x="6" y="8" width="36" height="30" rx="2" fill="#2F3B33" stroke="#A0652A" strokeWidth="3" /><path d="M12 16h14M12 22h20M12 28h10" stroke="#F3EEDD" strokeWidth="2" strokeLinecap="round" /><circle cx="34" cy="28" r="4" fill="none" stroke="#FFC94A" strokeWidth="1.5" /></>,
    neon: <><path d="M24 8L40 36H8z" fill="none" stroke="#FF5FA2" strokeWidth="3" strokeLinejoin="round" /><circle cx="22" cy="26" r="2.5" fill="#FF5FA2" /><circle cx="28" cy="30" r="2" fill="#FF5FA2" /><path d="M8 36q16 6 32 0" stroke="#FFC94A" strokeWidth="3" fill="none" /></>,
    'car-yellow': <><path d="M8 30c0-4 3-6 6-7l6-1 6-8h10l6 8 4 2c2 1 3 3 3 5v5H8z" fill="#F2C230" /><circle cx="16" cy="36" r="4" fill="#2B2118" /><circle cx="38" cy="36" r="4" fill="#2B2118" /></>,
    'car-roof': <><path d="M8 34c0-4 3-6 6-7l6-1 6-8h10l6 8 4 2c2 1 3 3 3 5v3H8z" fill="#C42F20" /><circle cx="28" cy="10" r="8" fill="#D9A066" /><circle cx="28" cy="10" r="5.5" fill="#FFE29A" /><circle cx="16" cy="38" r="4" fill="#2B2118" /><circle cx="38" cy="38" r="4" fill="#2B2118" /></>,
    lollipop: <><path d="M24 26v18" stroke="#E9DCC6" strokeWidth="3" strokeLinecap="round" /><circle cx="24" cy="16" r="12" fill="#FF7AA8" /><path d="M24 16m-8 0a8 8 0 1 0 8-8 5 5 0 1 0-5 5 2.5 2.5 0 1 0 2.5-2.5" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" /></>,
    gummies: <><path d="M10 10h28l-2 32H12z" fill="#FFF0C7" stroke="#E0B84A" strokeWidth="1.5" /><circle cx="18" cy="22" r="4" fill="#F26B5B" /><circle cx="28" cy="26" r="4" fill="#7BD394" /><circle cx="21" cy="33" r="4" fill="#FFC94A" /><circle cx="30" cy="36" r="3.5" fill="#8DB6FF" /><path d="M14 22a2 2 0 0 1 2-3M24 26a2 2 0 0 1 2-3" stroke="#fff" strokeWidth="1" /></>,
    chocolate: <><rect x="8" y="10" width="32" height="28" rx="3" fill="#6B3A1E" transform="rotate(-8 24 24)" /><path d="M8 26h34" stroke="#4A2614" strokeWidth="2" transform="rotate(-8 24 24)" /><rect x="6" y="24" width="36" height="16" rx="2" fill="#C42F20" transform="rotate(-8 24 24)" /><text x="24" y="35" textAnchor="middle" fontSize="7" fontWeight="800" fill="#fff" transform="rotate(-8 24 24)">CHOCO</text></>,
    'cotton-candy': <><path d="M24 30l-3 16h6z" fill="#E9DCC6" /><circle cx="18" cy="18" r="9" fill="#FFB3D1" /><circle cx="30" cy="16" r="10" fill="#C9B6FF" /><circle cx="24" cy="24" r="9" fill="#FF9EC4" /></>,
    'candy-jar': <><rect x="12" y="6" width="24" height="5" rx="2" fill="#E0508A" /><path d="M10 12h28v26a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6z" fill="#E6F4FA" stroke="#9CC3D2" strokeWidth="1.5" /><circle cx="17" cy="34" r="3.5" fill="#F26B5B" /><circle cx="25" cy="37" r="3.5" fill="#FFC94A" /><circle cx="31" cy="31" r="3.5" fill="#7BD394" /><circle cx="21" cy="26" r="3.5" fill="#8DB6FF" /><circle cx="30" cy="22" r="3" fill="#FF7AA8" /></>,
    'potato-sack': <><path d="M12 14h24l4 26a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" fill="#C9A26B" stroke="#8E6B3A" strokeWidth="1.5" /><path d="M16 14l2-6h12l2 6" fill="#B58B55" /><ellipse cx="20" cy="30" rx="5" ry="4" fill="#E8C98A" /><ellipse cx="29" cy="33" rx="5" ry="4" fill="#D9B574" /><text x="24" y="24" textAnchor="middle" fontSize="6" fontWeight="800" fill="#5A3A22">SPUDS</text></>,
    'mozz-block': <><path d="M6 24l18-10 18 10v12L24 46 6 36z" fill="#FFF3C9" stroke="#D9B84A" strokeWidth="1.5" /><path d="M6 24l18 10 18-10M24 34v12" stroke="#D9B84A" strokeWidth="1.5" fill="none" /><circle cx="16" cy="30" r="1.6" fill="#E8D28A" /><circle cx="32" cy="32" r="1.6" fill="#E8D28A" /></>,
    'soda-crate': <><rect x="6" y="26" width="36" height="16" rx="2" fill="#B8783A" stroke="#6B4320" strokeWidth="1.5" /><path d="M6 34h36" stroke="#6B4320" /><rect x="10" y="10" width="9" height="18" rx="2" fill="#C42F20" /><rect x="20" y="8" width="9" height="20" rx="2" fill="#3E9A3E" /><rect x="30" y="10" width="9" height="18" rx="2" fill="#F08A24" /><path d="M10 15h9M20 14h9M30 15h9" stroke="#fff" strokeWidth="1.5" /></>,
    'brownie-box': <><rect x="6" y="20" width="36" height="22" rx="3" fill="#E8B45A" stroke="#B9782A" strokeWidth="1.5" /><rect x="10" y="8" width="12" height="12" rx="2" fill="#5A3A22" /><rect x="24" y="10" width="12" height="10" rx="2" fill="#6B3A1E" /><path d="M13 12h6M27 14h6" stroke="#8E5A2A" strokeWidth="1.5" /><text x="24" y="35" textAnchor="middle" fontSize="7" fontWeight="800" fill="#5A3A22">BROWNIES</text></>,
    teddy: <><circle cx="14" cy="12" r="5" fill="#A0652A" /><circle cx="34" cy="12" r="5" fill="#A0652A" /><circle cx="24" cy="18" r="11" fill="#B8783A" /><ellipse cx="24" cy="36" rx="12" ry="10" fill="#B8783A" /><ellipse cx="24" cy="22" rx="5" ry="3.5" fill="#E8C49A" /><circle cx="20" cy="16" r="1.6" fill="#2B2118" /><circle cx="28" cy="16" r="1.6" fill="#2B2118" /><circle cx="24" cy="21" r="1.4" fill="#2B2118" /><path d="M18 28l6 3 6-3" stroke="#C42F20" strokeWidth="2.5" fill="none" strokeLinecap="round" /></>,
    plushie: <><path d="M24 6L42 40H6z" fill="#FFE29A" stroke="#D9A066" strokeWidth="3" strokeLinejoin="round" /><circle cx="20" cy="26" r="3" fill="#C8321F" /><circle cx="29" cy="32" r="3" fill="#C8321F" /><circle cx="19" cy="20" r="1.4" fill="#2B2118" /><circle cx="27" cy="20" r="1.4" fill="#2B2118" /><path d="M20 24q3 3 6 0" stroke="#2B2118" strokeWidth="1.4" fill="none" strokeLinecap="round" /></>,
    'toy-car': <><path d="M8 32c0-3 2-5 5-6l5-1 5-7h9l5 7 3 1c2 1 3 3 3 5v4H8z" fill="#C42F20" /><path d="M20 25l3-5h8l3 5z" fill="#BFE3F2" /><circle cx="16" cy="37" r="4" fill="#2B2118" /><circle cx="36" cy="37" r="4" fill="#2B2118" /></>,
    balloons: <><path d="M16 26q4 8 8 18M32 24q-4 10-8 20M24 22v22" stroke="#6B6B6B" strokeWidth="1" fill="none" /><ellipse cx="16" cy="16" rx="8" ry="10" fill="#F26B5B" /><ellipse cx="32" cy="14" rx="8" ry="10" fill="#8DB6FF" /><ellipse cx="24" cy="12" rx="8" ry="10" fill="#FFC94A" /></>,
    sunflowers: <><path d="M16 36h16l-2 10H18z" fill="#3B6FB6" /><path d="M20 36V20M28 36V18" stroke="#2F8F46" strokeWidth="2.5" /><g fill="#FFC94A"><circle cx="20" cy="16" r="7" /><circle cx="30" cy="13" r="7" /></g><circle cx="20" cy="16" r="3" fill="#6B3A1E" /><circle cx="30" cy="13" r="3" fill="#6B3A1E" /></>,
    'pizza-peel': <><rect x="22" y="24" width="4" height="22" rx="2" fill="#8B5A2B" /><path d="M10 6h28v14a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6z" fill="#D9A066" stroke="#A0652A" strokeWidth="1.5" /><path d="M16 12h16" stroke="#B8783A" strokeWidth="1.2" /></>,
    'pizza-wheel': <><path d="M30 30l12 12" stroke="#2B2118" strokeWidth="5" strokeLinecap="round" /><circle cx="20" cy="20" r="14" fill="#C9CED3" stroke="#6B6B6B" strokeWidth="2" /><circle cx="20" cy="20" r="3" fill="#6B6B6B" /><path d="M20 8v24M8 20h24" stroke="#A9AEB3" strokeWidth="1" /></>,
    'disco-ball': <><path d="M24 2v8" stroke="#6B6B6B" strokeWidth="1.5" /><circle cx="24" cy="26" r="16" fill="#B9C2CC" /><path d="M8 26h32M10 18h28M10 34h28M24 10v32M16 12q-4 14 0 28M32 12q4 14 0 28" stroke="#E9EEF3" strokeWidth="1.2" fill="none" /><circle cx="18" cy="20" r="3" fill="#fff" opacity=".9" /><path d="M40 8l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#FFC94A" /></>,
    'sports-car': <><path d="M4 32c0-3 3-5 7-6l9-2 6-6h10l7 7 3 1c1 1 2 2 2 4v4H4z" fill="#C42F20" /><path d="M6 30h38" stroke="#fff" strokeWidth="2" /><circle cx="13" cy="36" r="4.5" fill="#2B2118" /><circle cx="37" cy="36" r="4.5" fill="#2B2118" /><path d="M2 22l8 2M0 27l7 1" stroke="#F08A24" strokeWidth="2" strokeLinecap="round" /></>,
    roses: <><path d="M17 34h14l-2 12H19z" fill="#E6F4FA" stroke="#9CC3D2" /><path d="M21 34V22M27 34V20M24 34V24" stroke="#2F8F46" strokeWidth="2" /><circle cx="20" cy="19" r="5" fill="#C42F20" /><circle cx="28" cy="17" r="5" fill="#E0304A" /><circle cx="24" cy="22" r="4.5" fill="#B3291B" /></>,
  };
  return <svg width="56" height="56" viewBox="0 0 48 48" aria-hidden="true">{icons[id]}</svg>;
}

/** Closing up, driving to the market, shopping, and driving back. */
export function MarketTrip() {
  const { s, store } = usePizzaBuilder();
  const houseId = useMyHouse();
  const home = s.tripFromRoom ? HOUSE_BY[houseId] : undefined;
  // players at home: their houses are stops on the way, to pull up at and visit (walking round needs 3D)
  const homes = useHomes(houseId);
  const friends = webglAvailable() ? homes.map(homeStop) : [];
  // in a shop (or the market) you're still out in town: your car waits in its bay for everyone to see
  // (on foot there's no car to leave anywhere)
  useTownStay(s.tripOnFoot ? null : s.trip === 'visit' ? s.tripAt || null : s.trip === 'market' ? 'market' : null, myCar(s.owned));
  const pets = s.tripOnFoot ? walkers(getPets()) : [];
  const [walk, setWalk] = useState(() => lsGet(MARKET_VIEW_KEY) !== 'list' && webglAvailable());
  const pickView = (w: boolean) => { setWalk(w); lsSet(MARKET_VIEW_KEY, w ? 'walk' : 'list'); };
  if (!s.trip) return null;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, () => s.trip === 'market' && store.driveBack());

  if (s.trip === 'visit' && s.tripAt.startsWith('house:')) {
    // visiting a friend at home: walk round their house with them
    const hid = s.tripAt.slice(6);
    const cars = town().cars();
    const who = (cars.find((c) => c.place === homeAt(hid)) ?? cars.find((c) => c.place === s.tripAt))?.name ?? 'your friend';
    return (
      <Suspense fallback={<ShopLoading />}>
        <HouseWalk key={hid} houseId={hid} visitor={who} onSpot={(k) => { if (k === 'out') store.leaveVisit(); }} />
      </Suspense>
    );
  }
  if (s.trip === 'visit') {
    const kind = kindOfStop(s.tripAt);
    return <Suspense fallback={<ShopLoading />}>{TOWN_SHOPS[kind] ? <ShopVisit /> : <PlaceVisit key={kind} kind={kind} onLeave={store.leaveVisit} />}</Suspense>;
  }
  if (s.trip !== 'market' && s.tripRide) return <RideAlong key={s.tripRide} driver={s.tripRide} />;
  if (s.trip !== 'market') {
    // you drive there and back yourself, the same as a delivery, and can pull up at any shop on the way
    const back = s.trip === 'back';
    const car = myCar(s.owned);
    // out of a friend's car: on foot from where it stopped
    const dropped = tripPoint(s.tripAt);
    const parked = dropped ? undefined : placeStop(s.tripAt || (back ? 'market' : '')) ?? (!back ? home : undefined);
    // on the way to see a player at home: their house is where this drive goes
    const goHid = back && s.tripTo.startsWith('house:') ? s.tripTo.slice(6) : '';
    const friend = goHid ? homes.find((h) => h.house.id === goHid) : undefined;
    const friendName = friend?.name ?? goName(goHid);
    // or to a place in town you picked on your phone (Slice Maps: Go there)
    const place = back && s.tripTo.startsWith('shop:') ? stopById(s.tripTo) ?? null : null;
    const placeName = place ? SHOP_NAMES[kindOfStop(place.id)] ?? place.label : '';
    const goal = goHid && HOUSE_BY[goHid] ? { ...HOUSE_BY[goHid], id: s.tripTo, label: `${friendName}’s house, ${HOUSE_BY[goHid].label}` } : place;
    const done = (r: DriveResult) => {
      // a walk with your pets: a heart each (once a day)
      if (pets.length && !r.skipped) walkedPets(pets.map((p) => p.id));
      return arrive(r);
    };
    const arrive = (r: DriveResult) => (r.at ? store.pullUpAt(r.at) : goal ? store.pullUpAt(s.tripTo) : back ? store.arriveBack() : store.arriveAtMarket());
    // your own house is always on the way: stop by its door to go home (unless home is where this drive goes)
    const mine = HOUSE_BY[houseId];
    const homeStops = mine && !(back && home && !goal) ? [myHomeStop(mine)] : [];
    return (
      <InTown key={s.trip + s.tripAt} car={car} sfx={store.sfx.bind(store)} onFoot={s.tripOnFoot}>
        {(together) => (
          <DeliveryDrive purpose={place ? 'place' : goal ? 'friend' : back ? (home ? 'house' : 'home') : 'market'} customerName={place ? placeName : goal ? friendName : back ? (home ? 'Home' : 'Your team') : 'The shopkeeper'} houseId=""
            stop={goal ?? (back ? home ?? PIZZERIA_PARK : MARKET_STOP)} from={dropped ?? (parked ? leaveFrom(parked) : undefined)} car={car} stops={[PIZZERIA_PARK, ...SHOP_STOPS, ...friends, ...homeStops]}
            reducedMotion={store.reduced()} sfx={store.sfx.bind(store)} onDone={done} together={together} onFoot={s.tripOnFoot} pets={pets} />
        )}
      </InTown>
    );
  }

  if (s.marketPhase === 'aisles' && walk) {
    return <Suspense fallback={<div className="dlg-bd"><ShopLoading /></div>}><MarketWalk onList={() => pickView(false)} /></Suspense>;
  }

  return (
    <div className="dlg-bd">
      <div className="dlg dlg-market" role="dialog" aria-modal="true" aria-labelledby="mk-h" onKeyDown={onKey}>
        <div className="mk-awning" aria-hidden="true" />
        <div className="dlg-h">
          <div>
            <p className="eyebrow">{s.tripFromRoom ? 'A quick shopping trip' : 'Your day off'}</p>
            <h2 id="mk-h">Green Basket Market</h2>
            {isOn('market') && <p className="mk-sale">Weekend market: {MARKET_OFF * 100}% off everything!</p>}
          </div>
          <HomeButton className="btn btn-ghost btn-sm" />
          <span className="mk-wallet" aria-label={`You have ${fmt(s.wallet)} to spend`}><CoinIcon size={22} /> {fmt(s.wallet)}</span>
        </div>
        {s.marketPhase === 'aisles' && <Aisles onWalk={webglAvailable() ? () => pickView(true) : undefined} />}
        {s.marketPhase === 'cashier' && <Checkout />}
        {s.marketPhase === 'paid' && <Paid />}
      </div>
    </div>
  );
}

/* ---------- inside the market ---------- */

const ME = { skin: '#E8B48F', hair: '#2B2118', hairStyle: 0 as const, shirt: '#FFFFFF' };
const CASHIER = { skin: '#C98E62', hair: '#5A3A22', hairStyle: 3 as const, shirt: '#2A8C88' };

/** You, in a chef's hat, pushing the trolley. The trolley shows what's in it. */
function Shopper({ cart }: { cart: Cart }) {
  const lines = Object.keys(cart);
  return (
    <div className="shopper" aria-hidden="true">
      <div className="shopper-me">
        <svg className="chef-hat" viewBox="0 0 60 36"><path d="M10 30V18a10 10 0 0 1 8-16 12 12 0 0 1 24 0 10 10 0 0 1 8 16v12z" fill="#fff" stroke="#D8CFC2" strokeWidth="2" /><rect x="10" y="26" width="40" height="8" rx="2" fill="#fff" stroke="#D8CFC2" strokeWidth="2" /></svg>
        <Customer look={ME} mood="happy" size={70} />
      </div>
      <div className="trolley">
        <div className="trolley-basket">
          {lines.slice(-8).map((k) => <span key={k} className="trolley-thing"><LineIcon k={k} size={26} /></span>)}
        </div>
        <svg viewBox="0 0 120 70" className="trolley-frame"><path d="M2 6h14l12 40h76l10-30" fill="none" stroke="#6B7280" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><circle cx="38" cy="60" r="7" fill="#2B2118" /><circle cx="92" cy="60" r="7" fill="#2B2118" /></svg>
      </div>
    </div>
  );
}

export function LineIcon({ k, size = 40 }: { k: string; size?: number }) {
  const [kind, id] = k.split(':');
  if (kind === 'item') return <span style={{ display: 'inline-flex', width: size, height: size }}><ItemIcon id={id} /></span>;
  if (kind === 'groc' || !ICONS[id]) return <GrocIcon look={lookOf(k)} size={size} />;
  return <svg width={size} height={size} viewBox="-14 -14 28 28">{ICONS[id].map((v, i) => <Shape key={i} v={v} />)}</svg>;
}

export const lineName = (k: string) => {
  const [kind, id] = k.split(':');
  return kind === 'ing' ? `${ING_BY[id].name} ×${PACK_SIZE}` : kind === 'groc' ? GROCERY_BY[id]?.name ?? id : MARKET_BY[id]?.name ?? id;
};

/** A product on the shelf: what it's called, what it costs, and where it goes when you've bought it. */
export interface Product { key: string; name: string; price: number; note: string; own: boolean; desc?: string; locked?: number; goes: string }
export function productOf(key: string, s: { stock: Record<string, number>; supplies: Record<SupplyId, number>; owned: string[]; pantry: Record<string, number> }, lvl: number, price: (k: string) => number): Product {
  const [kind, id] = key.split(':');
  if (kind === 'ing') return { key, name: ING_BY[id].name, price: packPrice(ING_BY[id].price), note: `${PACK_SIZE} portions · you have ${s.stock[id] ?? 0}`, own: false, goes: 'for your pizzeria' };
  if (kind === 'groc') {
    const g = GROCERY_BY[id];
    const have = s.pantry[id] ?? 0;
    return { key, name: g.name, price: g.price, note: [g.size, have ? `${have} at home` : ''].filter(Boolean).join(' · '), own: false, goes: 'for your house' };
  }
  const m = MARKET_BY[id];
  return {
    key, name: m.name, price: price(key), desc: m.desc, goes: m.candies ? 'treats for customers' : m.supply ? 'for your pizzeria' : m.cat === 'Your car' ? 'for your car' : 'for your pizzeria',
    note: m.candies ? `${m.candies} ${m.candies === 1 ? 'candy' : 'candies'}` : m.supply ? `${m.supply.qty} portions · you have ${s.supplies[m.supply.id]}` : '',
    own: !m.candies && !m.supply && s.owned.includes(m.id), locked: m.level && m.level > lvl ? m.level : undefined,
  };
}

const TOPPING_IDS = ING.map((i) => i.id);
/** The department you were last looking at (so the list opens there again). */
const LAST_DEPT: { id: DeptId } = { id: 'fruit' };
export const deptName = (id: DeptId) => DEPT_BY[id].name;

const SHOPPERS = [
  { skin: '#F5D0B0', hair: '#B23A2A', hairStyle: 3 as const, shirt: '#8E4FA3' },
  { skin: '#7A4B2C', hair: '#2B2118', hairStyle: 2 as const, shirt: '#E08A1E' },
  { skin: '#E8B48F', hair: '#D9A441', hairStyle: 1 as const, shirt: '#3B6FB6' },
];

/** Walk the market aisle by aisle; tap anything on the shelves to put it in your trolley. */
function Aisles({ onWalk }: { onWalk?: () => void }) {
  const { s, store } = usePizzaBuilder();
  const [ai, setAi] = useState(() => Math.max(0, DEPTS.findIndex((d) => d.id === LAST_DEPT.id)));
  const aisle = { ...DEPTS[ai], sign: DEPTS[ai].sign };
  LAST_DEPT.id = aisle.id;
  const total = cartTotal(s.cart, store.priceOf);
  const count = Object.values(s.cart).reduce((a, b) => a + b, 0);
  const over = total > s.wallet;

  // the products on this aisle's shelves
  const lvl = levelOf(s.profile.rep).n;
  const products = deptKeys(aisle.id, TOPPING_IDS).map((k) => productOf(k, s, lvl, store.priceOf));
  const small = aisle.id === 'fruit' || aisle.id === 'veg';
  const perShelf = small ? 6 : 5;
  const shelves = Array.from({ length: Math.ceil(products.length / perShelf) }, (_, r) => products.slice(r * perShelf, r * perShelf + perShelf));
  // where you stand: under the last thing you took on this aisle
  const idx = products.findIndex((p) => p.key === s.shopperAt);
  const x = idx < 0 ? 6 : 6 + ((idx % perShelf) / Math.max(1, perShelf - 1)) * 70;

  return (
    <div className="mk-body">
      {onWalk && <button type="button" className="btn btn-soft btn-sm mk-walk-btn" onClick={onWalk}>Walk round the shop instead</button>}
      <nav className="aisle-nav" aria-label="Market aisles">
        {DEPTS.map((a, i) => (
          <button key={a.id} type="button" className={'aisle-tab' + (i === ai ? ' on' : '')} style={{ ['--ac' as string]: a.color }} aria-current={i === ai} onClick={() => setAi(i)}>{a.sign}</button>
        ))}
      </nav>

      <section className="aisle" aria-labelledby="aisle-h" style={{ ['--ac' as string]: aisle.color }} key={aisle.id}>
        <div className="aisle-sign"><span id="aisle-h">Aisle {ai + 1} · {aisle.sign}</span></div>
        <div className="aisle-people" aria-hidden="true">
          {SHOPPERS.slice(0, 1 + (ai % 2)).map((p, i) => <div key={i} className={'aisle-person p' + i}><Customer look={p} size={54} /></div>)}
        </div>
        <div className="aisle-shelves">
          {shelves.map((row, r) => (
            <div key={r} className="aisle-shelf">
              {row.map((p) => {
                const inCart = s.cart[p.key] ?? 0;
                return (
                  <button key={p.key} type="button" className={'product' + (p.own ? ' own' : '') + (p.locked ? ' locked' : '')} onClick={() => store.addToCart(p.key)} title={p.desc}
                    aria-label={`${p.name}, ${fmt(p.price)}${p.note ? `, ${p.note}` : ''}${p.desc ? `. ${p.desc}` : ''}${p.own ? '. You own this.' : ''}${p.locked ? `. Locked until shop level ${p.locked}.` : '. Tap to put it in your trolley.'}`}>
                    <span className="product-art"><LineIcon k={p.key} size={small ? 44 : 56} /></span>
                    <span className="price-tag"><strong>{p.own ? 'Yours' : p.locked ? `Level ${p.locked}` : fmt(p.price)}</strong>{p.name}{p.note && <small>{p.note}</small>}</span>
                    {inCart > 0 && <span className="tile-badge" aria-hidden="true">×{inCart}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="aisle-floor" aria-hidden="true">
          <div className="mk-walk" style={{ left: `${x}%` }}><Shopper cart={s.cart} /></div>
        </div>
        <div className="aisle-arrows">
          <button type="button" className="btn btn-soft btn-sm" disabled={ai === 0} onClick={() => setAi(ai - 1)}>← {ai > 0 ? DEPTS[ai - 1].sign : 'Entrance'}</button>
          <button type="button" className="btn btn-soft btn-sm" disabled={ai === DEPTS.length - 1} onClick={() => setAi(ai + 1)}>{ai < DEPTS.length - 1 ? DEPTS[ai + 1].sign : 'End'} →</button>
        </div>
      </section>

      <div className="mk-bar">
        <div className="mk-bar-in">
          <details className="mk-cart">
            <summary>Trolley · {count} {count === 1 ? 'thing' : 'things'} · <strong>{fmt(total)}</strong></summary>
            <ul>
              {Object.entries(s.cart).map(([k, n]) => (
                <li key={k}>
                  <span>{lineName(k)}{n > 1 ? ` · ${n}` : ''}</span>
                  <span>{fmt(store.priceOf(k) * n)}</span>
                  <button type="button" className="stp" aria-label={`Put one ${lineName(k)} back`} onClick={() => store.removeFromCart(k)}>−</button>
                </li>
              ))}
              {!count && <li className="muted">Empty. Tap something on a shelf.</li>}
            </ul>
          </details>
          {over && <span className="mk-over">{fmt(total - s.wallet)} more than you have</span>}
          <button type="button" className="btn btn-primary btn-lg" onClick={store.goToCashier} disabled={!count}>Go to the cashier →</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={store.driveBack}>{s.tripFromRoom ? 'Back to the Room' : 'Leave without buying'}</button>
        </div>
      </div>
    </div>
  );
}

function Checkout() {
  const { s, store } = usePizzaBuilder();
  const lines = Object.entries(s.cart);
  const total = cartTotal(s.cart, store.priceOf);
  const done = s.scanned >= lines.length;
  const short = total > s.wallet;
  const say = !done ? 'Hi! Let me scan those for you…' : short ? `That’s ${fmt(total)}. Hmm, you only have ${fmt(s.wallet)}. Want to put something back?` : `That comes to ${fmt(total)}, please!`;
  return (
    <div className="mk-body">
      <div className="till-scene">
        <div className="till-cashier"><Customer look={CASHIER} mood={short && done ? 'ok' : 'happy'} size={96} /></div>
        <div className="till-bubble" aria-live="polite">“{say}”</div>
        <div className="till-belt" aria-hidden="true">
          {lines.slice(0, s.scanned).map(([k]) => <span key={k} className="belt-thing"><LineIcon k={k} size={34} /></span>)}
        </div>
        <div className="till-me"><Shopper cart={Object.fromEntries(lines.slice(s.scanned))} /></div>
      </div>
      <div className="receipt" aria-label="Receipt">
        <p className="receipt-h">GREEN BASKET MARKET</p>
        <ul>
          {lines.map(([k, n], i) => (
            <li key={k} className={i < s.scanned ? '' : 'wait'}>
              <span>{lineName(k)}{n > 1 ? ` · ${n}` : ''}</span><span>{i < s.scanned ? fmt(store.priceOf(k) * n) : '…'}</span>
            </li>
          ))}
        </ul>
        <p className="receipt-t"><span>Total</span><span>{done ? fmt(total) : '…'}</span></p>
        <p className="receipt-w"><span>In your wallet</span><span>{fmt(s.wallet)}</span></p>
      </div>
      <div className="mk-actions">
        <button type="button" className="btn btn-lg btn-collect" onClick={store.pay} disabled={!done || short}>
          <CoinIcon size={22} /> Pay {fmt(total)}
        </button>
        <button type="button" className="btn btn-ghost btn-lg" onClick={store.backToAisles}>Back to the shelves</button>
      </div>
    </div>
  );
}

function Paid() {
  const { s, store } = usePizzaBuilder();
  const r = s.lastReceipt;
  return (
    <div className="mk-body">
      <div className="till-scene">
        <div className="till-cashier"><Customer look={CASHIER} mood="happy" size={96} /></div>
        <div className="till-bubble">“Thanks for shopping! Good luck at the restaurant!”</div>
        <div className="till-me"><Shopper cart={r?.cart ?? {}} /></div>
      </div>
      {r && (
        <div className="receipt">
          <p className="receipt-h">PAID · {fmt(r.total)}</p>
          <ul>
            {Object.entries(r.cart).map(([k, n]) => {
              const [kind] = k.split(':');
              const sweet = kind === 'item' ? MARKET_BY[k.slice(5)]?.candies : 0;
              const sup = kind === 'item' ? MARKET_BY[k.slice(5)]?.supply : undefined;
              return <li key={k}><span>{kind === 'groc' ? `+${n} ${lineName(k).toLowerCase()} for your house` : kind === 'ing' ? `+${n * PACK_SIZE} ${ING_BY[k.slice(4)].name.toLowerCase()} for the kitchen` : sup ? `+${sup.qty * n} ${sup.id} for the kitchen` : sweet ? `+${sweet * n} candies (${lineName(k).toLowerCase()})` : `${lineName(k)}: yours now`}</span><span>{fmt(store.priceOf(k) * n)}</span></li>;
            })}
          </ul>
          <p className="receipt-w"><span>Left in your wallet</span><span>{fmt(s.wallet)}</span></p>
        </div>
      )}
      <div className="mk-actions">
        <button type="button" className="btn btn-primary btn-lg" onClick={store.driveBack}>{s.tripFromRoom ? 'Drive back to the shop' : <>Drive back &amp; open the restaurant</>}</button>
        <button type="button" className="btn btn-ghost btn-lg" onClick={store.backToAisles}>Keep shopping</button>
      </div>
    </div>
  );
}
