// The game-only app (the version for the App Store). No real ordering here: the
// app links to the website for that. Built with `npm run build:app`.
import { didDeed, onJobFinished } from './state/today';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { inviteFromHash } from './mp/nearby';
import { Logo } from './components/art';
import { Overlays } from './components/builder/DragGhost';
import { PizzaBuilder } from './components/builder/PizzaBuilder';
import { DrinksPicker } from './components/drinks/DrinksPicker';
import { SidesPicker } from './components/drinks/SidesPicker';
import { TitleTown, TownBadge } from './components/TownArt';
import { CashRegister } from './components/shop/CashRegister';
import { Customer } from './components/shop/Customer';
import { MarketTrip } from './components/shop/MarketTrip';
import { RideBar } from './components/drive/RideBar';
import { ShopKitchen } from './components/kitchen/ShopKitchen';
import { VanRoundHost } from './components/van/VanRoundHost';
import { addVanFlavours } from './game/vanServe';
import { PhotoMode } from './components/PhotoMode';
import { ChefBook, DecorateDialog, ProgressPopups } from './components/progress/ChefBook';
import { ShiftResults } from './components/shop/ShiftResults';
import { MenuBoard } from './components/shop/ShopCounter';
import { ChallengesHub } from './challenges/Challenges';
import { AccountButton, ChooseSave } from './components/account/Account';
import { FeedbackButton } from './components/feedback/Feedback';
import { account } from './state/account';
import { absorbOldSavings } from './state/coinBank';
import { HomeButton, MyHouseButton, RoomHub } from './components/room';
import { PhoneButton } from './components/phone/PhoneButton';
import { fmt } from './lib/svg';
import { levelOf } from './game/kitchen';
import { BuilderStore, SITE_NAME } from './state/store';
import { StoreContext, usePizzaBuilder } from './state/usePizzaBuilder';
import { SITE_URL } from './lib/site';
import { PIZZERIA_PATH, linkTo } from './lib/nav';
import { IS_APP } from './lib/env';
import { BUSINESSES, BUSINESS_BY, NO_WORK, TAXI_JOB, hasNoWork, isTaxiJob, lastBusiness, rememberBusiness } from './businesses';
import { wantTaxi } from './state/taxiIntent';
import { NO_WEBGL_REASON, WORLD_STYLE_LABEL, effectiveWorldStyle, loadWorldStyle, otherWorldStyle, saveWorldStyle, webglAvailable } from './components/drive/worldStyle';
import { onTownNews } from './state/townlife';
import { MyCarButton } from './components/places/MyCar';
import { Pic } from './components/ui/Pic';

const MultiplayerHub = lazy(() => import('./components/mp/Multiplayer').then((m) => ({ default: m.MultiplayerHub })));

export const WEBSITE_URL = SITE_URL;

/** How the town looks when you drive: satellite (from above) or the cartoon town. Cartoon needs WebGL. */
function WorldStyleButton({ onPick }: { onPick: () => void }) {
  const [gl] = useState(webglAvailable);
  const [style, setStyle] = useState(() => effectiveWorldStyle(loadWorldStyle(), gl));
  const L = WORLD_STYLE_LABEL[style];
  return (
    <>
      <button type="button" className="btn btn-soft btn-sm" disabled={!gl} aria-describedby={gl ? undefined : 'title-world-why'}
        aria-label={`Town style when driving: ${L.name}. ${gl ? `Switch to ${WORLD_STYLE_LABEL[otherWorldStyle(style)].name}.` : ''}`}
        onClick={() => { const next = otherWorldStyle(style); setStyle(next); saveWorldStyle(next); onPick(); }}>
        {L.name} town
      </button>
      {!gl && <span id="title-world-why" className="title-why">{NO_WEBGL_REASON}</span>}
    </>
  );
}

/** The title screen: play (or continue), and a link to order real pizza on the website. */
function TitleScreen({ onRun }: { onRun: (id: string) => void }) {
  const { s, store } = usePizzaBuilder();
  const [biz, setBiz] = useState(() => (hasNoWork() ? NO_WORK : isTaxiJob() ? TAXI_JOB : lastBusiness()));
  const none = biz === NO_WORK, taxi = biz === TAXI_JOB;
  const pick = BUSINESS_BY[none || taxi ? lastBusiness() : biz];
  const day = pick.day();
  const returning = day > 1 || s.shopEarned > 0;
  const [challenges, setChallenges] = useState(false);
  const [party, setParty] = useState(() => !!inviteFromHash(window.location.hash)); // an invite scanned with the camera
  return (
    <main className="title">
      <div className="title-art" aria-hidden="true">
        <TitleTown className="title-town" />
        <div className="title-cust a"><Customer look={{ skin: '#E8B48F', hair: '#B23A2A', hairStyle: 3, shirt: '#3B6FB6' }} mood="happy" size={70} /></div>
        <div className="title-cust b"><Customer look={{ skin: '#7A4B2C', hair: '#2B2118', hairStyle: 2, shirt: '#E08A1E' }} mood="waiting" size={62} /></div>
      </div>
      <p className="eyebrow">A town full of shops</p>
      <h1 className="title-h">Slice <span>Street</span></h1>
      <p className="title-tag">Shops, Snacks &amp; Smiles</p>
      <p className="title-sub">Pick a shop to run: take orders, make treats and keep your customers happy. Then drive around town: the market, the bank, the hospital, the garage for a new car…</p>
      <div className="title-biz" role="radiogroup" aria-label="Which shop do you want to run?">
        {BUSINESSES.map((b) => (
          <button key={b.id} type="button" role="radio" aria-checked={biz === b.id} className={'title-biz-b' + (biz === b.id ? ' on' : '')}
            onClick={() => { setBiz(b.id); rememberBusiness(b.id); store.sfx('pop'); }}>
            <Pic className="title-biz-i" name={b.name} />
            <strong>{b.name}</strong>
            <small>{b.tagline} · Day {b.day()}</small>
          </button>
        ))}
        <button type="button" role="radio" aria-checked={taxi} className={'title-biz-b' + (taxi ? ' on' : '')}
          onClick={() => { setBiz(TAXI_JOB); rememberBusiness(TAXI_JOB); store.sfx('pop'); }}>
          <Pic className="title-biz-i" name="Seagull Cabs" />
          <strong>Taxi driver</strong>
          <small>Drive a yellow cab for Seagull Cabs and pick up fares</small>
        </button>
        <button type="button" role="radio" aria-checked={none} className={'title-biz-b' + (none ? ' on' : '')}
          onClick={() => { setBiz(NO_WORK); rememberBusiness(NO_WORK); store.sfx('pop'); }}>
          <Pic className="title-biz-i" name="None" />
          <strong>None</strong>
          <small>No job: explore town, school and friends</small>
        </button>
      </div>
      {none ? (
        <MyHouseButton className="btn btn-primary btn-lg title-play">Go home and explore</MyHouseButton>
      ) : taxi ? (
        <button type="button" className="btn btn-primary btn-lg title-play" onClick={() => { wantTaxi({ m: 'work' }); store.visitPlace('shop:Taxi'); }}>
          <Pic id="taxi" size="1.4em" /> Start a taxi shift
        </button>
      ) : (
        <button type="button" className="btn btn-primary btn-lg title-play" onClick={() => (pick.component ? onRun(pick.id) : store.startShift(day))}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" /></svg>
          {returning ? `${pick.component ? pick.name + ' · ' : 'Continue · '}Day ${day}` : 'Play'}
        </button>
      )}
      <div className="title-duo">
        <MyHouseButton size="lg" />
        <MyCarButton />
        <button type="button" className="btn btn-lg btn-drinks" onClick={() => setChallenges(true)}>Chef Challenges</button>
      </div>
      <button type="button" className="btn btn-ghost btn-lg title-order" onClick={() => setParty(true)}>Play with friends</button>
      <div className="title-row">
        <button type="button" className="btn btn-soft btn-sm" onClick={() => store.openBook('levels')}>Chef’s book · Lv {levelOf(s.profile.rep).n}</button>
        <button type="button" className="btn btn-soft btn-sm" onClick={store.openDecor}>Decorate</button>
        <PhoneButton className="btn btn-soft btn-sm" label="Slice Maps" />
        <button type="button" className="btn btn-soft btn-sm" onClick={store.toggleSound} aria-pressed={s.soundOn}>{s.soundOn ? 'Sound on' : 'Sound off'}</button>
        <WorldStyleButton onPick={() => store.sfx('pop')} />
        <AccountButton />
        <FeedbackButton />
      </div>
      {challenges && <ChallengesHub onClose={() => setChallenges(false)} />}
      {party && <Suspense fallback={null}><MultiplayerHub onClose={() => setParty(false)} /></Suspense>}
      {returning && (
        <p className="title-stats">
          <span>Money <strong>{fmt(s.wallet)}</strong></span>
          <span>Earned <strong>{fmt(s.shopEarned)}</strong></span>
          <span>Best day <strong>{fmt(s.shopBest)}</strong></span>
        </p>
      )}
      <MenuBoard className="title-board" />
      <a className="btn btn-ghost btn-lg title-order" {...(IS_APP ? { href: WEBSITE_URL + PIZZERIA_PATH, target: '_blank', rel: 'noopener' } : { href: PIZZERIA_PATH, onClick: linkTo(PIZZERIA_PATH) })}>
        Order a real pizza from Pizzeria Pool
      </a>
      <p className="title-foot">
        <a href={`${WEBSITE_URL}/privacy.html`} target="_blank" rel="noopener">Privacy</a> · <a href={`${WEBSITE_URL}/support.html`} target="_blank" rel="noopener">Help</a>
      </p>
    </main>
  );
}

function Game() {
  const { s, store } = usePizzaBuilder();
  const [run, setRun] = useState<string | null>(null);
  // the screen to open it on (its challenges, from the trophy shelf at home)
  const [start, setStart] = useState<'challenges' | undefined>();
  const Biz = run ? BUSINESS_BY[run]?.component : undefined;
  // after a van round, go back to the shop that loaded the van
  const vanFrom = useRef<string | null>(null);
  useEffect(() => {
    if (!s.van && vanFrom.current) { setRun(vanFrom.current); vanFrom.current = null; }
  }, [s.van]);
  // a shift in one of your shops counts on the jobs board (not a challenge run)
  useEffect(() => { if (run && !start) didDeed({ kind: 'shift', biz: run }); }, [run, start]);
  // a finished job: say so (collect the pay in the phone's Today app)
  useEffect(() => { onJobFinished((j) => store.toast(`✓ Job done: ${j.text}! Collect your pay in the phone’s Today app.`)); return () => onJobFinished(null); }, [store]);
  // news from town after a drive (a parcel, a cold, a meeting at the office tower)
  useEffect(() => onTownNews((news) => store.toast(news)), [store]);
  // you parked outside one of your own shops on a drive and opened it: it runs on top, and closing it puts you
  // back on the pavement outside
  useEffect(() => {
    if (s.openBiz) { setStart(s.openBizAt ?? undefined); setRun(s.openBiz); rememberBusiness(s.openBiz); store.businessOpened(); }
  }, [s.openBiz, s.openBizAt, store]);
  const van = (stock: Record<string, number>, flavours: { id: string; name: string; color: string }[]) => {
    addVanFlavours(flavours);
    vanFrom.current = run;
    store.startVanRound(stock, run ?? undefined);
  };
  // a quick market run from the back room on the title screen isn't "playing"
  const playing = !!s.shop || (!!s.trip && !s.tripFromRoom);
  return (
    <div id="top" className="app-shell">
      <header className="hdr">
        <div className="wrap hdr-in">
          <span className="logo">{playing ? <><Logo /><span>{SITE_NAME}</span></> : <><TownBadge /><span>Slice Street</span></>}</span>
          {playing && <HomeButton />}
        </div>
      </header>
      {playing ? <main><PizzaBuilder /></main> : <TitleScreen onRun={(id) => { setStart(undefined); setRun(id); }} />}
      {Biz && (
        <Suspense fallback={<p className="title-loading" role="status">Opening the shop…</p>}>
          <div className={s.trip || s.room ? 'biz-over' : undefined}><Biz key={run + (start ?? '')} wallet={s.wallet} earn={store.earnWallet} spend={store.spendWallet} sfx={(x) => store.sfx(x)} soundOn={s.soundOn} reduced={store.reduced()} onExit={() => setRun(null)} van={s.trip || s.room ? undefined : van} start={start} /></div>
        </Suspense>
      )}
      <Overlays />
      <DrinksPicker />
      <SidesPicker />
      <ShiftResults />
      <CashRegister />
      <MarketTrip />
      <RideBar />
      <ShopKitchen />
      <VanRoundHost />
      <PhotoMode />
      <ChefBook />
      <DecorateDialog />
      <ProgressPopups />
      <RoomHub />
      <ChooseSave />
    </div>
  );
}

export default function GameApp() {
  const [store] = useState(() => new BuilderStore());
  useEffect(() => {
    document.documentElement.classList.add('is-app');
    store.mount();
    account.start();
    absorbOldSavings(); // the bank's savings live on this device, out of the account's reach
    // dev builds only: lets browser checks reach the game (stripped from real builds)
    if (import.meta.env.DEV) (window as unknown as { __ppStore?: BuilderStore }).__ppStore = store;
    // on the website the game is #play: leaving it goes back to the website, which doesn't use the app look
    return () => { store.unmount(); if (!IS_APP) document.documentElement.classList.remove('is-app'); };
  }, [store]);
  return (
    <StoreContext.Provider value={store}>
      <Game />
    </StoreContext.Provider>
  );
}
