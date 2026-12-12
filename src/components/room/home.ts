import type { BuilderState } from '../../state/store';

type HomeState = Pick<BuilderState, 'shop' | 'trip' | 'cart' | 'marketPhase'>;

/** What the player would leave behind by going home now, or null if it's safe to just go. */
export function homeWarning(s: HomeState): string | null {
  const sh = s.shop;
  if (sh && !sh.over && sh.queue.length) {
    const who = sh.queue[0].name;
    const waiting = sh.reaction ? 'There are still customers in the line!' : sh.arrived === 0 ? 'Customers are on their way to the shop!' : `${who} is still waiting for their pizza!`;
    return `${waiting} If you go home now, Day ${sh.day} starts again next time. Your money is safe.`;
  }
  if (s.trip && s.marketPhase !== 'paid' && Object.keys(s.cart).length) return 'The things in your trolley will go back on the shelves. Your money is safe.';
  return null;
}
