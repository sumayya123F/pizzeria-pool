// School sports day (Wednesdays): the sprint (tap as fast as you can) and the egg-and-spoon race (step only when
// the egg is steady, or it falls off). You race three classmates; where you finish wins a medal and pocket money.

export type RaceId = 'sprint' | 'egg';
export interface Race { id: RaceId; emoji: string; name: string; /** in a sentence */ short: string; blurb: string }
export const RACES: Race[] = [
  { id: 'sprint', emoji: '🏃', name: 'The sprint', short: 'the sprint', blurb: 'Tap Run as fast as you can (or press the space bar). First to the tape wins!' },
  { id: 'egg', emoji: '🥚', name: 'Egg and spoon', short: 'the egg-and-spoon race', blurb: 'Take a step only when the egg is steady, in the green. Step when it wobbles and it falls off!' },
];

/** Taps to run the sprint. */
export const SPRINT_TAPS = 40;
/** Steps in the egg-and-spoon race, and the seconds you lose picking up a dropped egg. */
export const EGG_STEPS = 10;
export const EGG_DROP_S = 2;

export interface Rival { name: string; secs: number }
/** Your classmates' times: a fast one, a middling one and a slow one, different each race. */
export function rivals(race: RaceId, r: () => number): Rival[] {
  const base: [string, number][] = race === 'sprint'
    ? [['Amara', 6.2], ['Leo', 7.4], ['Priya', 8.8]]
    : [['Amara', 9], ['Leo', 11], ['Priya', 13.5]];
  return base.map(([name, s]) => ({ name, secs: Math.round((s + (r() - 0.5) * 1.6) * 10) / 10 }));
}

/** Where you finish (1 is first) with your time against theirs. A tie goes to you. */
export const placeOf = (secs: number, others: readonly Rival[]) => 1 + others.filter((o) => o.secs < secs).length;

export interface Medal { emoji: string; name: string; pay: number }
export function medalFor(place: number): Medal {
  return place === 1 ? { emoji: '🥇', name: 'Gold', pay: 5 }
    : place === 2 ? { emoji: '🥈', name: 'Silver', pay: 3 }
    : place === 3 ? { emoji: '🥉', name: 'Bronze', pay: 2 }
    : { emoji: '🎀', name: 'Well run', pay: 1 };
}

/** The egg's wobble at time t (seconds): -1 to 1. It sways at two speeds, so you can't just tap in a rhythm. */
export const wobble = (t: number) => 0.65 * Math.sin(t * 2.6) + 0.35 * Math.sin(t * 6.1 + 1);
/** The steady zone: step while the wobble is this close to the middle. */
export const STEADY = 0.3;
export const steady = (w: number) => Math.abs(w) <= STEADY;

/** Ordinal for a place: 1st, 2nd, 3rd, 4th. */
export const nth = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;
