// Serving at the ice cream van's hatch. Pure logic for the built-in default serve: the customer asks for 1–3
// scoops of flavours the van has, and you tap the flavours in order. All right = 3 stars, then 2 / 1 / 0 by
// how much was right; paid by the stars, with a tip for quick perfect serves.
//
// THE SERVING CONTRACT (for Sundae Shore's stations, or any other serve to plug in):
//
//   orderFor(seed, stock) → VanOrder
//     Make the order a walker wants from their `orderSeed` (stable: same seed, same order) and what the van has
//     left (`stock`: flavour id → servings). Return anything with a `label` (shown on the ticket); extra fields
//     are yours, the van passes the order back to your serve unchanged.
//
//   renderServe({ walker, order, stock, patience }, done) → ReactNode   (see components/van/VanRound.tsx)
//     Draw the serving panel for the customer at the front of the queue. When the serve is finished, call
//     done({ need, pay, stars }) exactly once:
//       need:  flavour id → servings it used from the van's tubs (must not be more than `stock` has);
//       pay:   money the customer pays (price plus tip, already graded; ignored when stars is 0);
//       stars: 0–3. 0 = the customer walks off sad (tubs still used, no pay); 1–3 = they leave happy.
//     Or call done(null) to say sorry, can't make it: the customer leaves sad and nothing is used.
//
// The van round itself (game/van.ts) never looks inside an order: it only takes need / pay / stars.

import { r2, seeded } from '../lib/svg';

/** Tips: up to this share of the price, for a perfect order served quickly. */
export const TIP_SHARE = 0.4;
/** Most one van round can pay, tips included. */
export const VAN_CAP = 25;

export interface VanOrder { label: string; [k: string]: unknown }
export interface ServeResult { need: Record<string, number>; pay: number; stars: number }
export type OrderFor<O extends VanOrder = VanOrder> = (seed: number, stock: Record<string, number>) => O;

/** The flavours the van knows how to show. Unknown ids get a colour from their name. */
export const FLAVOURS: Record<string, { name: string; color: string; dark: string; emoji?: string }> = {
  vanilla: { name: 'Vanilla', color: '#FFF1C9', dark: '#E2C98A' },
  strawberry: { name: 'Strawberry', color: '#FFB3C7', dark: '#E57A98' },
  chocolate: { name: 'Chocolate', color: '#A8684A', dark: '#7A452E' },
  mint: { name: 'Mint choc chip', color: '#BFF0D8', dark: '#6CC79F' },
};
export function flavour(id: string) {
  const f = FLAVOURS[id];
  if (f) return f;
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hue = h % 360;
  return { name: id.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase()), color: `hsl(${hue} 80% 82%)`, dark: `hsl(${hue} 55% 55%)` };
}

/** Teach the van the names and colours of a shop's flavours (Sundae Shore's own, inventions included). */
export function addVanFlavours(list: { id: string; name: string; color: string }[]) {
  for (const f of list) if (!FLAVOURS[f.id]) FLAVOURS[f.id] = { name: f.name, color: f.color, dark: f.color };
}

/** The default round's van: four tubs, 8 servings each. */
export const DEFAULT_VAN_STOCK: Record<string, number> = { vanilla: 8, strawberry: 8, chocolate: 8, mint: 8 };

/** A scoop order: flavours from the bottom of the cone up. */
export interface ScoopOrder extends VanOrder { scoops: string[] }

/** A price per scoop, plus the cone. */
export const CONE_PRICE = 1;
export const SCOOP_PRICE = 1.5;
export const priceOf = (o: ScoopOrder) => r2(CONE_PRICE + SCOOP_PRICE * o.scoops.length);

/**
 * What a walker wants: 1–3 scoops (mostly 1 or 2) of flavours the van still has, never more of a flavour than
 * is left. An empty van gets an empty order.
 */
export const scoopOrder: OrderFor<ScoopOrder> = (seed, stock) => {
  const rnd = seeded(seed);
  const left = { ...stock };
  const n = 1 + (rnd() < 0.45 ? 1 : 0) + (rnd() < 0.2 ? 1 : 0);
  const scoops: string[] = [];
  for (let i = 0; i < n; i++) {
    const have = Object.keys(left).filter((id) => left[id] > 0).sort();
    if (!have.length) break;
    const id = have[Math.floor(rnd() * have.length) % have.length];
    left[id]--;
    scoops.push(id);
  }
  const names = scoops.map((id) => flavour(id).name.toLowerCase());
  const label = !scoops.length ? 'Nothing left!' : scoops.length === 1 ? `a scoop of ${names[0]}` : `${scoops.length} scoops: ${names.join(' + ')}`;
  return { label, scoops };
};

/** Servings a list of scoops uses, by flavour. */
export function needOf(scoops: string[]): Record<string, number> {
  const need: Record<string, number> = {};
  for (const id of scoops) need[id] = (need[id] ?? 0) + 1;
  return need;
}

export interface ScoopGrade extends ServeResult { correct: number; accuracy: number; mistake: string }

/**
 * Grade what you scooped (`taps`, bottom first) against the order: each place in the cone is a line, plus one
 * for "nothing extra". All right is 3 stars; ≥ 75 % 2; ≥ 50 % 1; worse 0. Pay: full price for 3 stars plus a tip
 * for speed (`patienceLeft` 0..1), 80 % for 2, half for 1, nothing for 0 (the same scale as the shop games).
 */
export function gradeScoops(order: ScoopOrder, taps: string[], patienceLeft = 1): ScoopGrade {
  const want = order.scoops;
  const lines = want.length + 1;
  let correct = 0, mistake = '';
  want.forEach((id, i) => {
    if (taps[i] === id) correct++;
    else if (!mistake) mistake = taps[i] ? `Scoop ${i + 1} should be ${flavour(id).name.toLowerCase()}, not ${flavour(taps[i]).name.toLowerCase()}.` : `You forgot the ${flavour(id).name.toLowerCase()}!`;
  });
  if (taps.length <= want.length) correct++;
  else if (!mistake) mistake = `I only wanted ${want.length} scoop${want.length === 1 ? '' : 's'}.`;
  const accuracy = correct / lines;
  const stars = accuracy === 1 ? 3 : accuracy >= 0.75 ? 2 : accuracy >= 0.5 ? 1 : 0;
  const price = priceOf(order);
  const pay = r2(price * [0, 0.5, 0.8, 1][stars] + (stars === 3 ? price * TIP_SHARE * Math.max(0, Math.min(1, patienceLeft)) : 0));
  return { need: needOf(taps), pay, stars, correct, accuracy, mistake };
}

/** A van round's takings, as they go into the wallet: rounded to the cent and capped at VAN_CAP. */
export const vanTotal = (earned: number) => r2(Math.max(0, Math.min(VAN_CAP, Number.isFinite(earned) ? earned : 0)));
