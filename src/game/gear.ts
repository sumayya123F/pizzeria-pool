// Things to wear for the weather, from the drawer in your bedroom: an umbrella for the rain, sunglasses for the sun
// (the beach!), a woolly hat and a scarf for the cold. You wear what you take everywhere you walk: at home, round
// town, at the beach. The weather is game/today.ts.

import type { WeatherId } from './today';

export type GearId = 'umbrella' | 'sunglasses' | 'hat' | 'scarf';
export interface GearItem { id: GearId; name: string; /** what it's for */ why: string; pic: string }
export const GEAR: GearItem[] = [
  { id: 'umbrella', name: 'Umbrella', why: 'Stay dry in the rain.', pic: 'umbrella' },
  { id: 'sunglasses', name: 'Sunglasses', why: 'For sunny days and the beach.', pic: 'sunglasses' },
  { id: 'hat', name: 'Woolly hat', why: 'Keeps your head warm in winter.', pic: 'woollyhat' },
  { id: 'scarf', name: 'Scarf', why: 'Keeps you cosy when it’s cold.', pic: 'scarf' },
];
export const GEAR_BY = Object.fromEntries(GEAR.map((g) => [g.id, g])) as Record<GearId, GearItem>;
const IDS = new Set<string>(GEAR.map((g) => g.id));

/** Winter in Slice Street: December to February (when it can snow). */
export const isWinter = (now = Date.now()) => { const m = new Date(now).getMonth(); return m === 11 || m <= 1; };

/** What the weather calls for, most useful first. */
export function gearFor(w: WeatherId, winter: boolean): GearId[] {
  const out: GearId[] = [];
  if (w === 'rain') out.push('umbrella');
  if (w === 'sunny') out.push('sunglasses');
  if (w === 'snow' || winter) out.push('hat', 'scarf');
  if (w === 'snow') out.push('umbrella');
  return out;
}

/** A word about the weather and what to take, for the drawer and the Today app. */
export function gearTip(w: WeatherId, winter: boolean): string {
  if (w === 'rain') return winter ? 'It’s raining and cold: take an umbrella, and a hat and scarf.' : 'It’s raining: take an umbrella!';
  if (w === 'snow') return 'It’s snowing! Wrap up in a woolly hat and a scarf.';
  if (w === 'sunny') return winter ? 'Sunny but cold: sunglasses, a hat and a scarf.' : 'It’s sunny: take your sunglasses, especially to the beach!';
  return winter ? 'Grey and cold: a hat and scarf will keep you warm.' : 'A grey day. You don’t need anything special.';
}

/** Saved gear (a list of ids), checked; in the order of GEAR. */
export function readGear(raw: string | null): GearId[] {
  try {
    const a = JSON.parse(raw || '[]');
    if (!Array.isArray(a)) return [];
    const has = new Set(a.filter((x) => typeof x === 'string' && IDS.has(x)));
    return GEAR.map((g) => g.id).filter((id) => has.has(id));
  } catch { return []; }
}

/** Is the umbrella up? Only outside, when it's raining or snowing. */
export const umbrellaUp = (gear: readonly GearId[], outside: boolean, w: WeatherId) => outside && gear.includes('umbrella') && (w === 'rain' || w === 'snow');
