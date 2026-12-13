// The game-only app (the version for the App Store). No real ordering here: the
// app links to the website for that. Built with `npm run build:app`.
import { lazy, Suspense, useEffect, useState } from 'react';
import { inviteFromHash } from './mp/nearby';
import { Logo } from './components/art';
import { Overlays } from './components/builder/DragGhost';
import { PizzaBuilder } from './components/builder/PizzaBuilder';
import { DrinksPicker } from './components/drinks/DrinksPicker';
import { SidesPicker } from './components/drinks/SidesPicker';
import { GiftBag } from './components/GiftBag';
import { CashRegister } from './components/shop/CashRegister';
import { Customer } from './components/shop/Customer';
import { MarketTrip } from './components/shop/MarketTrip';
import { ShopKitchen } from './components/kitchen/ShopKitchen';
import { PhotoMode } from './components/PhotoMode';
import { ChefBook, DecorateDialog, ProgressPopups } from './components/progress/ChefBook';
import { ShiftResults } from './components/shop/ShiftResults';
import { MenuBoard } from './components/shop/ShopCounter';
import { ChallengesHub } from './challenges/Challenges';
import { AccountButton, ChooseSave } from './components/account/Account';
import { FeedbackButton } from './components/feedback/Feedback';
import { account } from './state/account';
import { HomeButton, RoomButton, RoomHub } from './components/room';
import { fmt } from './lib/svg';
import { levelOf } from './game/kitchen';
import { BuilderStore, SITE_NAME } from './state/store';
import { StoreContext, usePizzaBuilder } from './state/usePizzaBuilder';
import { BUSINESSES, BUSINESS_BY, lastBusiness, rememberBusiness } from './businesses';

const MultiplayerHub = lazy(() => import('./components/mp/Multiplayer').then((m) => ({ default: m.MultiplayerHub })));

export const WEBSITE_URL = 'https://pizzeria-pool.vercel.app';

/** The title screen: play (or continue), and a link to order real pizza on the website. */
function TitleScreen({ onRun }: { onRun: (id: string) => void }) {
  const { s, store } = usePizzaBuilder();
  const [biz, setBiz] = useState(lastBusiness);
  const pick = BUSINESS_BY[biz];
  const day = pick.day();
  const returning = day > 1 || s.shopEarned > 0;
  const [challenges, setChallenges] = useState(false);
  const [party, setParty] = useState(() => !!inviteFromHash(window.location.hash)); // an invite scanned with the camera
  return (
    <main className="title">
      <div className="title-art" aria-hidden="true">
        <svg viewBox="-100 -100 200 200" className="title-pizza">
          <circle r="96" fill="#8B5A2B" /><circle r="84" fill="#C4883F" /><circle r="80" fill="#D9A066" />
          <circle r="68" fill="#C8321F" /><circle r="62" fill="#FFE29A" opacity=".8" />
          {[[-26, -28], [24, -32], [34, 12], [-36, 16], [0, 38], [2, -4]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="11" fill="#B3302A" />)}
          <path d="M-16-12C-8-22 6-20 12-12C6-4-8-2-16-12Z" fill="#2F8F46" /><path d="M16 26C24 16 38 18 44 26C38 34 24 36 16 26Z" fill="#2F8F46" />
        </svg>
        <div className="title-cust a"><Customer look={{ skin: '#E8B48F', hair: '#B23A2A', hairStyle: 3, shirt: '#3B6FB6' }} mood="happy" size={70} /></div>
        <div className="title-cust b"><Customer look={{ skin: '#7A4B2C', hair: '#2B2118', hairStyle: 2, shirt: '#E08A1E' }} mood="waiting" size={62} /></div>
        <div className="title-gift"><GiftBag size={70} /></div>
      </div>
      <p className="eyebrow">Home of Pizzeria Pool</p>
      <h1 className="title-h">Slice <span>Street</span></h1>
      <p className="title-tag">Shops, Snacks &amp; Smiles</p>
      <p className="title-sub">Pick a shop to run: take orders, make treats and keep your customers happy. Then drive around town to the market, or work and shop at the other stores.</p>
      <div className="title-biz" role="radiogroup" aria-label="Which shop do you want to run?">
        {BUSINESSES.map((b) => (
          <button key={b.id} type="button" role="radio" aria-checked={biz === b.id} className={'title-biz-b' + (biz === b.id ? ' on' : '')}
            onClick={() => { setBiz(b.id); rememberBusiness(b.id); store.sfx('pop'); }}>
            <span className="title-biz-i" aria-hidden="true">{b.icon}</span>
            <strong>{b.name}</strong>
            <small>{b.tagline} · Day {b.day()}</small>
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-primary btn-lg title-play" onClick={() => (pick.component ? onRun(pick.id) : store.startShift(day))}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" /></svg>
        {returning ? `${pick.component ? pick.name + ' · ' : 'Continue · '}Day ${day}` : 'Play'}
      </button>
      <div className="title-duo">
        <RoomButton size="lg" />
        <button type="button" className="btn btn-lg btn-drinks" onClick={() => setChallenges(true)}>🏆 Chef Challenges</button>
      </div>
      <button type="button" className="btn btn-ghost btn-lg title-order" onClick={() => setParty(true)}>👥 Play with friends</button>
      <div className="title-row">
        <button type="button" className="btn btn-soft btn-sm" onClick={() => store.openBook('levels')}>📖 Chef’s book · Lv {levelOf(s.profile.rep).n}</button>
        <button type="button" className="btn btn-soft btn-sm" onClick={store.openDecor}>🎨 Decorate</button>
        <button type="button" className="btn btn-soft btn-sm" onClick={store.toggleSound} aria-pressed={s.soundOn}>{s.soundOn ? '🔊 Sound on' : '🔇 Sound off'}</button>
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
      <a className="btn btn-ghost btn-lg title-order" href={WEBSITE_URL} target="_blank" rel="noopener">
        Order a real pizza on our website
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
  const Biz = run ? BUSINESS_BY[run]?.component : undefined;
  // a quick market run from the back room on the title screen isn't "playing"
  const playing = !!s.shop || (!!s.trip && !s.tripFromRoom);
  return (
    <div id="top" className="app-shell">
      <header className="hdr">
        <div className="wrap hdr-in">
          <span className="logo"><Logo /><span>{SITE_NAME}</span></span>
          {playing && <HomeButton />}
        </div>
      </header>
      {playing ? <main><PizzaBuilder /></main> : <TitleScreen onRun={setRun} />}
      {Biz && (
        <Suspense fallback={<p className="title-loading" role="status">Opening the shop…</p>}>
          <Biz wallet={s.wallet} earn={store.earnWallet} spend={store.spendWallet} sfx={(x) => store.sfx(x)} soundOn={s.soundOn} reduced={store.reduced()} onExit={() => setRun(null)} />
        </Suspense>
      )}
      <Overlays />
      <DrinksPicker />
      <SidesPicker />
      <ShiftResults />
      <CashRegister />
      <MarketTrip />
      <ShopKitchen />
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
    // dev builds only: lets browser checks reach the game (stripped from real builds)
    if (import.meta.env.DEV) (window as unknown as { __ppStore?: BuilderStore }).__ppStore = store;
    return () => store.unmount();
  }, [store]);
  return (
    <StoreContext.Provider value={store}>
      <Game />
    </StoreContext.Provider>
  );
}
