import { describe, expect, it } from 'vitest';
import { GEAR, GEAR_BY, gearFor, gearTip, isWinter, readGear, umbrellaUp } from '../src/game/gear';
import { PICS } from '../src/components/ui/pics';
import { SAVE_KEYS } from '../src/lib/account';
import { HOUSES } from '../src/game/drive';
import { planFor, spotLabel } from '../src/game/home';

describe('weather gear', () => {
  it('has a picture for everything in the drawer', () => {
    for (const g of GEAR) expect(PICS[g.pic], g.id).toBeTruthy();
    expect(GEAR_BY.umbrella.name).toBe('Umbrella');
  });

  it('suggests an umbrella in the rain, sunglasses in the sun, a hat and scarf in winter', () => {
    expect(gearFor('rain', false)).toEqual(['umbrella']);
    expect(gearFor('sunny', false)).toEqual(['sunglasses']);
    expect(gearFor('cloudy', false)).toEqual([]);
    expect(gearFor('cloudy', true)).toEqual(['hat', 'scarf']);
    expect(gearFor('snow', true)).toEqual(['hat', 'scarf', 'umbrella']);
    expect(gearFor('rain', true)).toEqual(['umbrella', 'hat', 'scarf']);
    expect(gearFor('sunny', true)).toEqual(['sunglasses', 'hat', 'scarf']);
    for (const w of ['sunny', 'cloudy', 'rain', 'snow'] as const) for (const win of [false, true]) expect(gearTip(w, win).length).toBeGreaterThan(10);
  });

  it('knows winter is December to February', () => {
    expect(isWinter(new Date(2026, 11, 17).getTime())).toBe(true);
    expect(isWinter(new Date(2027, 1, 2).getTime())).toBe(true);
    expect(isWinter(new Date(2027, 2, 1).getTime())).toBe(false);
    expect(isWinter(new Date(2027, 6, 1).getTime())).toBe(false);
  });

  it('reads what you saved, ignoring anything odd', () => {
    expect(readGear(null)).toEqual([]);
    expect(readGear('nonsense')).toEqual([]);
    expect(readGear('{"a":1}')).toEqual([]);
    expect(readGear('["scarf","umbrella","boots",3,"scarf"]')).toEqual(['umbrella', 'scarf']);
  });

  it('puts the umbrella up only outside in the rain or snow', () => {
    expect(umbrellaUp(['umbrella'], true, 'rain')).toBe(true);
    expect(umbrellaUp(['umbrella'], true, 'snow')).toBe(true);
    expect(umbrellaUp(['umbrella'], false, 'rain')).toBe(false);
    expect(umbrellaUp(['umbrella'], true, 'sunny')).toBe(false);
    expect(umbrellaUp(['hat'], true, 'rain')).toBe(false);
  });

  it('is saved with your account', () => expect(SAVE_KEYS).toContain('pp-gear'));

  it('lives in a drawer in the bedroom of every house', () => {
    for (const h of HOUSES) {
      const plan = planFor(h.id);
      const d = plan.furn.filter((f) => f.spot === 'drawer');
      expect(d.length, h.id).toBeGreaterThan(0);
      for (const f of d) expect(f.kind).toBe('wardrobe');
    }
    expect(spotLabel('drawer')).toBe('Open the drawer');
  });
});
