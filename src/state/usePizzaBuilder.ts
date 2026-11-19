import { createContext, useContext, useSyncExternalStore } from 'react';
import type { BuilderState, BuilderStore } from './store';

export const StoreContext = createContext<BuilderStore | null>(null);

/** Returns the live builder state and the store that owns the actions. */
export function usePizzaBuilder(): { s: BuilderState; store: BuilderStore } {
  const store = useContext(StoreContext);
  if (!store) throw new Error('usePizzaBuilder must be used inside <StoreContext.Provider>');
  const s = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { s, store };
}
