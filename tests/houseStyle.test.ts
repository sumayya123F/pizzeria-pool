import { describe, expect, it } from 'vitest';
import { HOUSES } from '../src/game/drive';
import { houseStyle } from '../src/game/houseStyle';

describe('every house looks a bit different', () => {
  it('is the same every time for the same house', () => {
    for (const h of HOUSES.slice(0, 10)) expect(houseStyle(h.id)).toEqual(houseStyle(h.id));
  });
  it('gives the houses in town lots of different looks', () => {
    const key = (id: string) => { const s = houseStyle(id); return [s.roof, s.door, s.window, s.shutters, s.fence, s.porch, s.siding, s.trees.length].join('|'); };
    const looks = new Set(HOUSES.map((h) => key(h.id)));
    // almost no two houses the same outside
    expect(looks.size).toBeGreaterThan(HOUSES.length * 0.9);
    // and every kind of roof, fence and window turns up
    const all = HOUSES.map((h) => houseStyle(h.id));
    for (const roof of ['gable', 'hip', 'flat', 'twin']) expect(all.some((s) => s.roof === roof)).toBe(true);
    for (const fence of ['hedge', 'picket', 'stone', 'none']) expect(all.some((s) => s.fence === fence)).toBe(true);
    for (const w of ['square', 'arched', 'tall']) expect(all.some((s) => s.window === w)).toBe(true);
    expect(new Set(all.map((s) => s.wallpaper)).size).toBeGreaterThan(4);
    expect(new Set(all.map((s) => s.sofa)).size).toBeGreaterThan(4);
  });
  it('never puts a chimney on a flat roof', () => {
    for (const h of HOUSES) { const s = houseStyle(h.id); if (s.roof === 'flat') expect(s.chimney).toBe(false); }
  });
});
