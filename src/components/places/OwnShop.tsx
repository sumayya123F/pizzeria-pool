// One of your own shops in town (Sundae Shore, Snip Lagoon, Latte Lagoon), from a drive: work a shift (open up and
// run it), or be a customer (somebody else is on the counter today: buy a treat with your wallet).
import { Suspense, lazy, useState } from 'react';
import { BUSINESS_BY } from '../../businesses';
import { OWN_SHOPS } from '../../game/town';
import { COUNTERS, giftOf, type CounterShop } from '../../game/treats';
import type { CounterApi, TakeAway } from '../shop/counter/CounterShell';
import { didDeed } from '../../state/today';
import type { PlaceApi } from './Civic';
import { Card, L, OWN_INFO, Room, Says, Stage, soonInfo } from './kit';
import { Initials } from '../ui/Initials';

const ShopCounter = lazy(() => import('../shop/counter/Counters').then((m) => ({ default: m.ShopCounter })));

const ME = L('#F2CBA8', '#6B3A1E', 1, '#E0812B');

export function OwnShop({ kind, api, run }: { kind: string; api: PlaceApi; run: () => void }) {
  const info = OWN_INFO[kind] ?? soonInfo(kind);
  const biz = BUSINESS_BY[OWN_SHOPS[kind]];
  const counter = COUNTERS[kind];
  const [mode, setMode] = useState<'choose' | 'customer'>('choose');
  // a new shop that's on the map before its inside is finished
  if (!biz) return (
    <Card title={`${info.name} is opening soon!`} className="pl-own">
      <Says who="Sign on the door">Sorry, we’re still getting ready. Come back soon!</Says>
    </Card>
  );
  if (mode === 'customer' && counter) return <Customer shop={counter} api={api} back={() => setMode('choose')} />;
  const day = biz.day();
  return (
    <>
      <ShopFront kind={kind} colour={info.colour} people={counter ? [{ look: counter.keeper.look, x: 30, size: 62, label: counter.keeper.name }, { look: ME, x: 72, size: 52, label: 'You', mood: 'happy' }] : []} label={`Inside ${info.name}`} />
      <Card title={`${info.name}: your shop`} className="ow-choose">
        <Says who={counter?.keeper.name ?? 'You'}>{counter ? `Hi boss! Are you working today, or just popping in for a treat?` : 'Shall I open up?'}</Says>
        <div className="ow-opts">
          <button type="button" className="ow-opt" onClick={run}>
            <Initials className="ow-opt-e" name="Work shift" />
            <strong>Work a shift</strong>
            <span>{day > 1 ? `Open up for day ${day}` : 'Open up for the very first time'}: serve customers and keep what you earn. Close up to get back to your car.</span>
          </button>
          {counter && (
            <button type="button" className="ow-opt" onClick={() => { setMode('customer'); api.sfx('bell'); api.say(`${counter.keeper.name} says: ${counter.hello}`); }}>
              <Initials className="ow-opt-e" name="Be customer" />
              <strong>Be a customer</strong>
              <span>{counter.keeper.name} is on the counter today. Buy {counter.treats.slice(0, 3).map((t) => t.name.toLowerCase()).join(', ')} and more with your wallet.</span>
            </button>
          )}
        </div>
      </Card>
    </>
  );
}

/** At the counter as a customer: the shop in its own look, from the other side of the counter. */
function Customer({ shop, api, back }: { shop: CounterShop; api: PlaceApi; back: () => void }) {
  const takeaway: TakeAway[] = shop.treats.filter((t) => t.gift?.kind === 'candies').map((t) => ({
    id: t.id, name: t.name, price: t.price, desc: t.desc,
    buy: () => { if (!api.spend(t.price, t.name)) return false; const g = giftOf(t, false); if (g) api.gift(g); didDeed({ kind: 'customer' }); return true; },
  }));
  const capi: CounterApi = { wallet: api.wallet, spend: api.spend, rep: (n) => api.gift({ kind: 'rep', n }), sfx: api.sfx, say: api.say };
  return (
    <Suspense fallback={<p className="pl-note" role="status">Going in…</p>}>
      <ShopCounter kind={shop.kind} api={capi} onLeave={back} leaveLabel="← Done" takeaway={takeaway} />
    </Suspense>
  );
}

/** Inside the shop: the counter, and something that says which shop it is. */
function ShopFront({ kind, colour, people, label, holding }: { kind: string; colour: string; people: Parameters<typeof Stage>[0]['people']; label: string; holding?: string }) {
  const wall = kind === 'IceCream' ? '#FCE7EE' : kind === 'Salon' ? '#E2F4F2' : '#F4ECE2';
  const floor = kind === 'IceCream' ? '#E7C2CF' : kind === 'Salon' ? '#9AC9C4' : '#B98A5E';
  return (
    <Stage label={label} people={people}>
      <Room wall={wall} floor={floor} tiles={kind !== 'Cafe'} />
      {/* bunting along the top */}
      {/* (the stage is cut off at the top on small screens: keep everything below y≈110) */}
      <path d="M0 112Q400 136 800 112" fill="none" stroke={colour} strokeWidth="3" />
      {Array.from({ length: 13 }, (_, i) => <path key={i} d={`M${23 + i * 60} ${114 + Math.sin((i / 12) * Math.PI) * 11}l14 0l-7 16z`} fill={i % 2 ? colour : '#F2C230'} />)}
      {kind === 'IceCream' && (
        <g>
          {/* the ice cream counter: tubs under glass */}
          <rect x="150" y="150" width="300" height="86" rx="10" fill="#FFF8F0" stroke={colour} strokeWidth="5" />
          <rect x="160" y="132" width="280" height="30" rx="8" fill="#BFE3F2" opacity=".7" />
          {['#F7C6D9', '#7A4A2E', '#FFF2B8', '#B7E4C7', '#C9B6F2'].map((c, i) => <ellipse key={c} cx={190 + i * 55} cy="160" rx="22" ry="9" fill={c} />)}
          <g transform="translate(570 140)"><rect width="170" height="86" rx="10" fill="#3B2A2A" /><text x="85" y="28" textAnchor="middle" fill="#fff" fontFamily="Fredoka,sans-serif" fontSize="20">Flavours</text><text x="85" y="62" textAnchor="middle" fill="#FFE7A8" fontFamily="Nunito,sans-serif" fontWeight="800" fontSize="13">Strawberry · Lemon</text></g>
        </g>
      )}
      {kind === 'Salon' && (
        <g>
          {/* mirrors and a salon chair */}
          {[480, 630].map((x) => <g key={x}><ellipse cx={x + 50} cy="180" rx="44" ry="52" fill="#fff" stroke={colour} strokeWidth="6" /><ellipse cx={x + 50} cy="180" rx="35" ry="43" fill="#CFEDEB" /></g>)}
          <rect x="140" y="170" width="300" height="66" rx="10" fill="#FFFFFF" stroke={colour} strokeWidth="5" />
          <g transform="translate(160 140)"><rect width="16" height="30" rx="4" fill="#E0557F" /><rect x="26" y="6" width="14" height="24" rx="4" fill="#F2C230" /><rect x="50" width="16" height="30" rx="4" fill="#6C4BB4" /></g>
        </g>
      )}
      {kind === 'Cafe' && (
        <g>
          {/* a wooden counter and the coffee machine */}
          <rect x="140" y="160" width="320" height="76" rx="8" fill="#8B5A2B" />
          <rect x="130" y="152" width="340" height="12" rx="4" fill="#6B4320" />
          <g transform="translate(360 112)"><rect width="80" height="42" rx="8" fill="#B8BEC6" /><rect x="10" y="10" width="60" height="16" rx="4" fill="#4A4F57" /><rect x="34" y="26" width="12" height="12" fill="#4A4F57" /><circle cx="16" cy="32" r="5" fill={colour} /></g>
          <g transform="translate(570 140)"><rect width="170" height="86" rx="10" fill="#2E3B33" /><text x="85" y="28" textAnchor="middle" fill="#fff" fontFamily="Fredoka,sans-serif" fontSize="20">Today</text><text x="85" y="62" textAnchor="middle" fill="#FFE7A8" fontFamily="Nunito,sans-serif" fontWeight="800" fontSize="13">Latte · Croissant</text></g>
        </g>
      )}
      {holding && <text x="520" y="250" textAnchor="middle" fontSize="40">{holding}</text>}
    </Stage>
  );
}
