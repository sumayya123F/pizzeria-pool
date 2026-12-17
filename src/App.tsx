import { Suspense, useEffect, useState } from 'react';
import { BUSINESS_BY, rememberBusiness } from './businesses';
import { Overlays } from './components/builder/DragGhost';
import { PizzaBuilder } from './components/builder/PizzaBuilder';
import { ReviewDialog } from './components/checkout/ReviewDialog';
import { DrinksPicker } from './components/drinks/DrinksPicker';
import { SidesPicker } from './components/drinks/SidesPicker';
import { CashRegister } from './components/shop/CashRegister';
import { MarketTrip } from './components/shop/MarketTrip';
import { RideBar } from './components/drive/RideBar';
import { ShopKitchen } from './components/kitchen/ShopKitchen';
import { PhotoMode } from './components/PhotoMode';
import { ChefBook, DecorateDialog, ProgressPopups } from './components/progress/ChefBook';
import { ShiftResults } from './components/shop/ShiftResults';
import { Footer } from './components/Footer';
import { RoomHub } from './components/room';
import { ChooseSave } from './components/account/Account';
import { account } from './state/account';
import { absorbOldSavings } from './state/coinBank';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { HowItWorks } from './components/HowItWorks';
import { PopularCombos } from './components/PopularCombos';
import { PlayerReviews } from './components/feedback/Feedback';
import { BuilderStore } from './state/store';
import { StoreContext, usePizzaBuilder } from './state/usePizzaBuilder';

/** A strip under the header while there's no connection. */
function OfflineBanner() {
  const { s } = usePizzaBuilder();
  if (s.online) return null;
  return (
    <div className="offline" role="status">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.2-2.8M19 13a10 10 0 0 0-2.4-1.7M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8A15 15 0 0 0 11 5" />
        <circle cx="12" cy="20" r="1" fill="currentColor" />
      </svg>
      You’re offline. The game still works and your pizza is saved; ordering comes back when you reconnect.
    </div>
  );
}

/**
 * One of your own shops (Sundae Shore, Bakery Bay, Snip Lagoon, Latte Lagoon) opened from town on a drive: it runs on top, and
 * closing it puts you back on the pavement outside, as in the app.
 */
function OwnShopHost() {
  const { s, store } = usePizzaBuilder();
  const [run, setRun] = useState<string | null>(null);
  useEffect(() => {
    if (s.openBiz) { setRun(s.openBiz); rememberBusiness(s.openBiz); store.businessOpened(); }
  }, [s.openBiz, store]);
  const Biz = run ? BUSINESS_BY[run]?.component : undefined;
  if (!Biz) return null;
  return (
    <Suspense fallback={<p className="title-loading" role="status">Opening the shop…</p>}>
      <div className={s.trip ? 'biz-over' : undefined}><Biz wallet={s.wallet} earn={store.earnWallet} spend={store.spendWallet} sfx={(x) => store.sfx(x)} soundOn={s.soundOn} reduced={store.reduced()} onExit={() => setRun(null)} /></div>
    </Suspense>
  );
}

export default function App() {
  const [store] = useState(() => new BuilderStore());
  useEffect(() => {
    store.mount();
    // dev builds only: lets browser checks reach the game (stripped from real builds)
    if (import.meta.env.DEV) (window as unknown as { __ppStore?: BuilderStore }).__ppStore = store;
    account.start();
    absorbOldSavings(); // the bank's savings live on this device, out of the account's reach
    return () => store.unmount();
  }, [store]);

  return (
    <StoreContext.Provider value={store}>
      <div id="top" style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text)', overflowX: 'clip' }}>
        <Header />
        <OfflineBanner />
        <main>
          <Hero />
          <HowItWorks />
          <PizzaBuilder />
          <PopularCombos />
          <PlayerReviews />
        </main>
        <Footer />
        <Overlays />
        <ReviewDialog />
        <DrinksPicker />
        <SidesPicker />
        <ShiftResults />
        <CashRegister />
        <MarketTrip />
        <RideBar />
      <ShopKitchen />
      <PhotoMode />
      <ChefBook />
      <DecorateDialog />
      <ProgressPopups />
      <RoomHub />
      <OwnShopHost />
      <ChooseSave />
      </div>
    </StoreContext.Provider>
  );
}
