// Shows the ice cream van round while one is being played (store.state.van). The round itself (three.js scene,
// serving panel) is fetched the first time it's needed. To start a round: store.startVanRound(stock).
import { lazy, Suspense } from 'react';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';

const VanRound = lazy(() => import('./VanRound'));

export function VanRoundHost() {
  const { s, store } = usePizzaBuilder();
  if (!s.van) return null;
  return (
    <Suspense fallback={<div className="dv-bd" role="status" aria-label="Loading the ice cream van" />}>
      <VanRound key={s.van.key} stock={s.van.stock} reducedMotion={store.reduced()} sfx={(n) => store.sfx(n)}
        onDone={(r) => store.endVanRound(r.earned)} />
    </Suspense>
  );
}
