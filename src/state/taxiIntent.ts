// What you came to Seagull Cabs for, when you didn't walk in through the door: a shift as a cab driver (the
// "Taxi driver" job on the start screen), or a ride you've already paid for (Take a taxi, on your phone's map:
// the cab picks you up and takes you there). The taxi office reads it when it opens, then clears it.
import type { Pt } from '../game/drive';

export type TaxiIntent = { m: 'work' } | { m: 'ride'; to: string; from: Pt; fare: number };
let next: TaxiIntent | null = null;
export const wantTaxi = (m: TaxiIntent) => { next = m; };
export const peekTaxiIntent = (): TaxiIntent | null => next;
export const clearTaxiIntent = () => { next = null; };
