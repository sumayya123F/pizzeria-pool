import { describe, expect, it } from 'vitest';
import { TOWN_HOUR_MS, clockLabel, dayPart, minutesToNight, skyFor, townHour } from '../src/game/clock';

describe('the town clock', () => {
  it('runs a 24-minute day on the real clock, the same for everyone', () => {
    const t0 = Date.UTC(2026, 11, 13, 9, 0, 0);
    expect(townHour(t0)).toBeCloseTo(townHour(t0), 9);
    expect(townHour(t0 + TOWN_HOUR_MS) - townHour(t0)).toBeCloseTo(1, 6);
    expect(townHour(t0 + 24 * TOWN_HOUR_MS)).toBeCloseTo(townHour(t0), 6);
    for (let k = 0; k < 50; k++) { const h = townHour(t0 + k * 997_123); expect(h).toBeGreaterThanOrEqual(0); expect(h).toBeLessThan(24); }
  });

  it('has dawn, day, sunset and night, with night a good part of each day', () => {
    expect(dayPart(6)).toBe('dawn');
    expect(dayPart(12)).toBe('day');
    expect(dayPart(19)).toBe('dusk');
    expect(dayPart(23)).toBe('night');
    expect(dayPart(2)).toBe('night');
    let night = 0;
    for (let h = 0; h < 24; h += 0.25) if (dayPart(h) === 'night') night++;
    expect(night / 96).toBeGreaterThan(0.3);
    expect(night / 96).toBeLessThan(0.45);
  });

  it('sets the sky for a drive: rain and power cuts stay, clear follows the clock', () => {
    expect(skyFor('clear', 12)).toBe('clear');
    expect(skyFor('clear', 19)).toBe('dusk');
    expect(skyFor('clear', 6)).toBe('dusk');
    expect(skyFor('clear', 22)).toBe('night');
    expect(skyFor('rain', 22)).toBe('rain');
    expect(skyFor('night', 12)).toBe('night');
  });

  it('reads like a clock', () => {
    expect(clockLabel(0)).toBe('12:00 am');
    expect(clockLabel(12.5)).toBe('12:30 pm');
    expect(clockLabel(19.75)).toBe('7:45 pm');
    expect(clockLabel(9.05)).toBe('9:03 am');
    expect(minutesToNight(19)).toBe(1);
    expect(minutesToNight(21)).toBe(0);
  });
});
