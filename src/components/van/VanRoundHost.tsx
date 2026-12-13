// Shows the ice cream van round while one is being played (store.state.van). The round itself (three.js scene,
// serving panel) is fetched the first time it's needed. To start a round: store.startVanRound(stock).
import { lazy, Suspense } from 'react';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';

const VanRound = lazy(() => import('./VanRound'));

/** Whatever the van didn't sell goes back into Sundae Shore's freezer. */
async function backToFreezer(left: Record<string, number>) {
  const { SAVE_KEY, loadSave, fillTub } = await import('../../icecream/parlour');
  const { lsGet, lsSet } = await import('../../lib/storage');
  let save = loadSave(lsGet(SAVE_KEY));
  for (const [f, n] of Object.entries(left)) if (n > 0) save = fillTub(save, f, n, 'creamy');
  lsSet(SAVE_KEY, JSON.stringify(save));
}

export function VanRoundHost() {
  const { s, store } = usePizzaBuilder();
  if (!s.van) return null;
  return (
    <Suspense fallback={<div className="dv-bd" role="status" aria-label="Loading the ice cream van" />}>
      <VanRound key={s.van.key} stock={s.van.stock} reducedMotion={store.reduced()} sfx={(n) => store.sfx(n)}
        onDone={(r) => {
          // put the unsold ice cream back before going back into the shop
          if (s.van?.from === 'icecream') void backToFreezer(r.stockLeft).catch(() => undefined).finally(() => store.endVanRound(r.earned));
          else store.endVanRound(r.earned);
        }} />
    </Suspense>
  );
}
