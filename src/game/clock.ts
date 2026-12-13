// The town's clock: a day in Slice Street lasts 24 real minutes (one town hour each real minute), so sometimes you
// drive in the sunshine, sometimes at sunset, and sometimes at night under the street lamps. It runs on the real
// clock, so everyone driving in town together has the same time of day.

export type DayPart = 'dawn' | 'day' | 'dusk' | 'night';
export type SkyWeather = 'clear' | 'rain' | 'night' | 'dusk';

/** Real milliseconds in one town hour. */
export const TOWN_HOUR_MS = 60_000;

/** The town's hour of the day, 0 to 24 (fractions are minutes). */
export function townHour(now = Date.now()): number {
  return (((now / TOWN_HOUR_MS) % 24) + 24) % 24;
}

/** Dawn 5–7, day 7–18, dusk 18–20, night 20–5. */
export function dayPart(h: number): DayPart {
  return h >= 20 || h < 5 ? 'night' : h < 7 ? 'dawn' : h < 18 ? 'day' : 'dusk';
}

/**
 * What the sky looks like for a drive: rain stays rain, and a shop's own "night" (a power cut) stays night;
 * otherwise it follows the clock (sunrise and sunset both get the warm low-sun look).
 */
export function skyFor(weather: 'clear' | 'rain' | 'night', h: number): SkyWeather {
  if (weather !== 'clear') return weather;
  const p = dayPart(h);
  return p === 'night' ? 'night' : p === 'day' ? 'clear' : 'dusk';
}

/** "7:45 pm" */
export function clockLabel(h: number): string {
  const hh = Math.floor(h) % 24, mm = Math.floor((h - Math.floor(h)) * 60);
  return `${hh % 12 === 0 ? 12 : hh % 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`;
}

export const PART_EMOJI: Record<DayPart, string> = { dawn: '🌅', day: '☀️', dusk: '🌇', night: '🌙' };

/** Real minutes until the next night starts (0 while it's night). */
export function minutesToNight(h: number): number {
  return dayPart(h) === 'night' ? 0 : ((20 - h + 24) % 24) * (TOWN_HOUR_MS / 60_000);
}
