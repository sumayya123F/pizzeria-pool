import { useEffect, useState } from 'react';
import { Overlays } from './components/builder/DragGhost';
import { PizzaBuilder } from './components/builder/PizzaBuilder';
import { ReviewDialog } from './components/checkout/ReviewDialog';
import { DrinksPicker } from './components/drinks/DrinksPicker';
import { SidesPicker } from './components/drinks/SidesPicker';
import { CashRegister } from './components/shop/CashRegister';
import { MarketTrip } from './components/shop/MarketTrip';
import { ShopKitchen } from './components/kitchen/ShopKitchen';
import { PhotoMode } from './components/PhotoMode';
import { ChefBook, DecorateDialog, ProgressPopups } from './components/progress/ChefBook';
import { ShiftResults } from './components/shop/ShiftResults';
import { Footer } from './components/Footer';
import { RoomHub } from './components/room';
import { ChooseSave } from './components/account/Account';
import { account } from './state/account';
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

export default function App() {
  const [store] = useState(() => new BuilderStore());
  useEffect(() => {
    store.mount();
    account.start();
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
      <ShopKitchen />
      <PhotoMode />
      <ChefBook />
      <DecorateDialog />
      <ProgressPopups />
      <RoomHub />
      <ChooseSave />
      </div>
    </StoreContext.Provider>
  );
}
