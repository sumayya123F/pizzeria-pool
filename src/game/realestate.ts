// Houses for sale in Slice Street (the Homes app on your phone, and Snug Harbour Homes on Cliff Road): what each
// house costs, what it's like, and what moving costs once you've sold the house you live in.

import { HOUSES, HOUSE_BY } from './drive';
import { planFor, type Plan, type PlanId } from './home';
import { houseStyle, type HouseStyle } from './houseStyle';

/** What each kind of house costs to start with. */
const BASE: Record<PlanId, number> = { flat: 110, cottage: 120, bungalow: 160, townhouse: 220, loft: 280, family: 320, villa: 380, manor: 440 };
/** Streets by the sea cost a bit more. */
const SEA_STREETS = new Set(['Seaside Walk', 'Cliff Road', 'Sugar Loaf Row', 'Espresso Row']);
/** When you move, you sell your old house for this much of what you paid for it. */
export const SELL_BACK = 0.7;

export interface Listing {
  id: string;
  address: string;
  street: string;
  plan: Plan;
  style: HouseStyle;
  price: number;
  seaView: boolean;
  /** "2 bedrooms", "Library", "Porch"… */
  features: string[];
}

export function housePrice(houseId: string): number {
  const h = HOUSE_BY[houseId];
  if (!h) return 0;
  const plan = planFor(houseId), st = houseStyle(houseId);
  let p = BASE[plan.id];
  if (SEA_STREETS.has(h.street)) p += 40;
  // a flat high up has the better view
  if (plan.flat) p += plan.flat.level * 10;
  if (!plan.flat) {
    if (st.porch) p += 15;
    if (st.chimney) p += 5;
    if (st.fence === 'picket' || st.fence === 'stone') p += 10;
    p += st.trees.length * 5;
  }
  return Math.round(p / 5) * 5;
}

export function listing(houseId: string): Listing | null {
  const h = HOUSE_BY[houseId];
  if (!h) return null;
  const plan = planFor(houseId), style = houseStyle(houseId);
  const beds = plan.rooms.filter((r) => r.kind === 'bedroom' || r.kind === 'guest' || r.kind === 'kids' || r.kind === 'parents').length;
  const has = (k: string) => plan.rooms.some((r) => r.kind === k);
  const features = [
    `${beds} bedroom${beds > 1 ? 's' : ''}`,
    ...(plan.flat ? [plan.flat.level ? `On floor ${plan.flat.level} of ${plan.flat.storeys}: up in the lift` : `On the ground floor of ${plan.flat.storeys}`] : []),
    plan.stairs?.round ? 'A round staircase' : plan.floors > 1 ? 'Stairs and an upstairs' : 'All on one floor',
    ...(plan.wings.length > 1 ? [plan.id === 'manor' ? 'Shaped like a U round a courtyard' : 'Shaped like an L'] : []),
    ...(has('kids') ? ['A kids’ room with a bunk bed'] : []),
    ...(plan.id === 'family' ? ['A dining table for six'] : []),
    ...(has('games') ? [plan.rooms.find((r) => r.kind === 'games')!.name] : []),
    plan.rooms.find((r) => r.kind === 'library')?.name ?? 'Library',
    // a flat has no garden of its own
    ...(plan.flat ? [] : [
      ...(style.porch ? ['A porch'] : []),
      ...(style.chimney ? ['A chimney'] : []),
      { hedge: 'A hedge round the garden', picket: 'A white picket fence', stone: 'A stone garden wall', none: 'An open garden' }[style.fence],
      ...(style.trees.length ? [`${style.trees.length} tree${style.trees.length > 1 ? 's' : ''} in the garden`] : []),
    ]),
    ...(SEA_STREETS.has(h.street) ? ['Near the sea'] : []),
  ];
  return { id: h.id, address: h.label, street: h.street, plan, style, price: housePrice(h.id), seaView: SEA_STREETS.has(h.street), features };
}

/** Every house for sale (all but yours), cheapest first. */
export function forSale(mine: string): Listing[] {
  return HOUSES.filter((h) => h.id !== mine).map((h) => listing(h.id)!).sort((a, b) => a.price - b.price || a.address.localeCompare(b.address));
}

/** Moving: the new house's price, less what you get for selling yours. `pay` below 0 means you get money back. */
export function moveCost(newId: string, paidForMine: number): { price: number; back: number; pay: number } {
  const price = housePrice(newId), back = Math.round(paidForMine * SELL_BACK);
  return { price, back, pay: price - back };
}

/** What moving to `newId` costs you: nothing at all for your first house (`first`: you haven't chosen one yet). */
export function homeCost(newId: string, first: boolean, paidForMine: number): { price: number; back: number; pay: number } {
  return first ? { price: 0, back: 0, pay: 0 } : moveCost(newId, paidForMine);
}
