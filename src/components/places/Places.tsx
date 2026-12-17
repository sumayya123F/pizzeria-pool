// Walking into one of the town's places from a drive: the hospital, bank, post office, town hall, office
// tower, garage, gas station, library, home store, school, taxi office, pet shop or the beach; or one of your own shops (the ice cream parlour, the salon, the café), where you
// can work a shift or be a customer. Loaded only when you go in.
import { Suspense, lazy } from 'react';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Bank, Hospital, Office, PostOffice, TownHall, type PlaceApi } from './Civic';
import { Garage, GasStation } from './Motors';
import { Library } from './Library';
import { HomeStore } from './HomeStore';
import { School } from './School';
import { OwnShop } from './OwnShop';
import { TaxiOffice } from './Taxi';
import { PetShop } from './PetShop';
import { OWN_SHOPS, isPlace } from '../../game/town';
import { PlaceShell } from './kit';
import './places.css';

// the beach is a walk in 3D (three.js): only loaded when you go
const BeachWalk = lazy(() => import('../beach/BeachWalk'));

export default function PlaceVisit({ kind, onLeave }: { kind: string; onLeave: () => void }) {
  const { s, store } = usePizzaBuilder();
  const api: PlaceApi = {
    wallet: s.wallet,
    rep: s.profile.rep,
    spend: store.spendWallet,
    earn: store.earnWallet,
    gift: store.townGift,
    sfx: (x) => store.sfx(x),
    say: (t) => store.say(t),
  };
  // one of your own shops: work a shift there, or go in as a customer
  if (kind === 'Beach') return <Suspense fallback={<p className="pl-note" role="status">Walking down to the beach…</p>}><BeachWalk api={api} onLeave={onLeave} /></Suspense>;
  if (!isPlace(kind)) return <PlaceShell kind={kind} wallet={s.wallet} onLeave={onLeave} onFoot={s.tripOnFoot}><OwnShop kind={kind} api={api} run={() => store.runBusiness(OWN_SHOPS[kind])} /></PlaceShell>;
  const body = {
    Hospital: <Hospital api={api} />,
    Bank: <Bank api={api} />,
    PostOffice: <PostOffice api={api} />,
    TownHall: <TownHall api={api} />,
    Office: <Office api={api} />,
    Garage: <Garage api={api} />,
    Gas: <GasStation api={api} />,
    Library: <Library api={api} />,
    Homes: <HomeStore api={api} />,
    School: <School api={api} />,
    Taxi: <TaxiOffice api={api} onLeave={onLeave} onFoot={s.tripOnFoot} />,
    Pets: <PetShop api={api} />,
  }[kind as Exclude<typeof kind, 'Beach'>];
  return <PlaceShell kind={kind} wallet={s.wallet} onLeave={onLeave} onFoot={s.tripOnFoot}>{body}</PlaceShell>;
}
