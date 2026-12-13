// Walking into one of the town's places from a drive: the hospital, bank, post office, town hall, office
// tower, garage, gas station, library, home store or school; or one of your own shops (the ice cream parlour, the salon), which you can open
// up and run right there. Loaded only when you go in.
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Bank, Hospital, Office, PostOffice, TownHall, type PlaceApi } from './Civic';
import { Garage, GasStation } from './Motors';
import { Library } from './Library';
import { HomeStore } from './HomeStore';
import { School } from './School';
import { BUSINESS_BY } from '../../businesses';
import { OWN_SHOPS, isPlace } from '../../game/town';
import { Card, OWN_INFO, PlaceShell, Says, soonInfo } from './kit';
import './places.css';

export default function PlaceVisit({ kind, onLeave }: { kind: string; onLeave: () => void }) {
  const { s, store } = usePizzaBuilder();
  if (!isPlace(kind)) return <PlaceShell kind={kind} wallet={s.wallet} onLeave={onLeave}><OwnShop kind={kind} run={() => store.runBusiness(OWN_SHOPS[kind])} /></PlaceShell>;
  const api: PlaceApi = {
    wallet: s.wallet,
    rep: s.profile.rep,
    spend: store.spendWallet,
    earn: store.earnWallet,
    gift: store.townGift,
    sfx: (x) => store.sfx(x),
    say: (t) => store.say(t),
  };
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
  }[kind];
  return <PlaceShell kind={kind} wallet={s.wallet} onLeave={onLeave}>{body}</PlaceShell>;
}

/** Outside one of your own shops: the door is yours, so go in and open up. */
function OwnShop({ kind, run }: { kind: string; run: () => void }) {
  const info = OWN_INFO[kind] ?? soonInfo(kind);
  const biz = BUSINESS_BY[OWN_SHOPS[kind]];
  // a new shop that's on the map before its inside is finished
  if (!biz) return (
    <Card title={`${info.name} is opening soon!`} className="pl-own">
      <p className="pl-own-emoji" aria-hidden="true">🚧</p>
      <Says who="Sign on the door">Sorry, we’re still getting ready. Come back soon!</Says>
    </Card>
  );
  const day = biz?.day() ?? 1;
  return (
    <Card title={`This is ${info.name}: your shop!`} className="pl-own">
      <p className="pl-own-emoji" aria-hidden="true">{info.emoji}</p>
      <Says who="You">{day > 1 ? `Day ${day} is waiting. Shall I open up?` : 'My very own shop. Shall I open up for the first time?'}</Says>
      <p className="pl-note">Run it now and come back to your car when you close. Money you make goes in your wallet.</p>
      <div className="pl-row"><button type="button" className="pl-btn go big" onClick={run}>{info.emoji} Open {info.name}</button></div>
    </Card>
  );
}
