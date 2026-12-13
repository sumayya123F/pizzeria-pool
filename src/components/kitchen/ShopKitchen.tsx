import { SIDE_BY } from '../../data/sides';
import { eventPerks } from '../../game/kitchen';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { OvenGame } from './OvenGame';
import { PrepGame } from './PrepGame';
import { SliceGame } from './SliceGame';
import { useEffect } from 'react';
import { DeliveryDrive, preloadDrive3D } from '../drive/DeliveryDrive';
import { InTown } from '../drive/TownTogether';
import { myCar } from '../../state/garage';

/** The shop game's kitchen steps: the oven, the cutting board and side prep, shown over the shop. */
export function ShopKitchen() {
  const { s, store } = usePizzaBuilder();
  const sh = s.shop;
  const sfx = store.sfx.bind(store);
  const prepSide = s.prep ? SIDE_BY[s.prep] : null;
  // a delivery is in the oven: start fetching the 3D town now, so the drive starts right away
  const delivery = !!sh && !sh.over && sh.arrived > 0 && sh.queue[0]?.kind === 'delivery' && sh.step !== 'build';
  useEffect(() => { if (delivery) preloadDrive3D().catch(() => {}); }, [delivery]);
  if (prepSide?.prep) return <PrepGame key={s.prep} side={prepSide} sfx={sfx} onDone={store.finishPrep} />;
  if (!sh || sh.over || sh.reaction) return null;
  if (sh.step === 'oven') {
    const ev = eventPerks(sh.event);
    return <OvenGame pizza={s.pizza} slow={ev.ovenSlow} zone={s.owned.includes('pizza-peel') ? 4 : 0} dark={sh.event === 'outage'} sfx={sfx} onDone={store.finishBake}
      title={sh.event === 'outage' ? 'Into the oven (by candlelight)' : 'Into the oven!'} />;
  }
  if (sh.step === 'drive') {
    const t = sh.queue[0];
    const car = myCar(s.owned);
    return (
      <InTown key={t.id} car={car} sfx={sfx}>
        {(together) => <DeliveryDrive customerName={t.name} houseId={t.houseId ?? ''} car={car} weather={eventPerks(sh.event).weather}
          reducedMotion={store.reduced()} sfx={sfx} onDone={store.finishDrive} together={together} />}
      </InTown>
    );
  }
  if (sh.step === 'slice') return <SliceGame pizza={s.pizza} heat={sh.bake?.heat ?? null} wanted={sh.queue[0].slices} sfx={sfx} onDone={store.finishSlice} reduced={store.reduced()} />;
  return null;
}
