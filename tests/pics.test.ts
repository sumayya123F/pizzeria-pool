import { describe, expect, it } from 'vitest';
import { PICS } from '../src/components/ui/pics';
import { PIC_OF } from '../src/components/ui/picNames';
import { picFor } from '../src/components/ui/Pic';

const EMOJI = /\p{Extended_Pictographic}/u;

describe('pictures', () => {
  it('every name points at a drawing that exists', () => {
    for (const [name, id] of Object.entries(PIC_OF)) expect(PICS[id], name).toBeTruthy();
  });
  it('drawings are SVG shapes, with no emoji in them', () => {
    for (const [id, svg] of Object.entries(PICS)) {
      expect(svg, id).toMatch(/^<(path|circle|rect|ellipse|g)\b/);
      expect(EMOJI.test(svg), id).toBe(false);
    }
  });
  it('finds a picture by name, by any case, or by a word in it', () => {
    expect(picFor('Pizzeria Pool')).toBe('pizza');
    expect(picFor('pizzeria pool')).toBe('pizza');
    expect(picFor('Hoot Can’t Sleep')).toBe('owl');
    expect(picFor('Work a shift at Bakery Bay')).toBe('croissant');
    expect(picFor('A bowl of strawberries')).toBe('strawberry');
    expect(picFor('zzzz')).toBe('sparkles');
  });
});
