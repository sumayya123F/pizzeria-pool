import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SAVE_KEYS } from '../src/lib/account';
import {
  DEFAULT_WORLD_STYLE, WORLD_STYLE_KEY, effectiveWorldStyle, loadWorldStyle, otherWorldStyle, parseWorldStyle, saveWorldStyle,
} from '../src/components/drive/worldStyle';

let ls: Record<string, string>;
beforeEach(() => {
  ls = {};
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => ls[k] ?? null, setItem: (k: string, v: string) => { ls[k] = String(v); }, removeItem: (k: string) => { delete ls[k]; } } };
});
afterEach(() => { delete (globalThis as { window?: unknown }).window; });

describe('world style preference', () => {
  it('defaults to the cartoon town', () => {
    expect(DEFAULT_WORLD_STYLE).toBe('cartoon');
    expect(loadWorldStyle()).toBe('cartoon');
  });

  it('saves and loads both styles under pp-world-style', () => {
    saveWorldStyle('satellite');
    expect(ls[WORLD_STYLE_KEY]).toBe('satellite');
    expect(WORLD_STYLE_KEY).toBe('pp-world-style');
    expect(loadWorldStyle()).toBe('satellite');
    saveWorldStyle('cartoon');
    expect(loadWorldStyle()).toBe('cartoon');
  });

  it('treats anything unknown as the default', () => {
    for (const bad of ['', 'Satellite', '3d', 'null', ' satellite']) {
      ls[WORLD_STYLE_KEY] = bad;
      expect(loadWorldStyle()).toBe('cartoon');
    }
    expect(parseWorldStyle(null)).toBe('cartoon');
    expect(parseWorldStyle(undefined)).toBe('cartoon');
    expect(parseWorldStyle(42)).toBe('cartoon');
    expect(parseWorldStyle('satellite')).toBe('satellite');
  });

  it('never saves an invalid value', () => {
    saveWorldStyle('sideways' as never);
    expect(ls[WORLD_STYLE_KEY]).toBe('cartoon');
  });

  it('copes with storage that throws (private mode)', () => {
    (globalThis as { window?: unknown }).window = { localStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } } };
    expect(loadWorldStyle()).toBe('cartoon');
    expect(() => saveWorldStyle('satellite')).not.toThrow();
  });

  it('forces satellite without WebGL', () => {
    expect(effectiveWorldStyle('cartoon', true)).toBe('cartoon');
    expect(effectiveWorldStyle('satellite', true)).toBe('satellite');
    expect(effectiveWorldStyle('cartoon', false)).toBe('satellite');
    expect(effectiveWorldStyle('satellite', false)).toBe('satellite');
  });

  it('switches to the other style', () => {
    expect(otherWorldStyle('cartoon')).toBe('satellite');
    expect(otherWorldStyle('satellite')).toBe('cartoon');
  });

  it('syncs with cloud saves', () => {
    expect((SAVE_KEYS as readonly string[]).includes('pp-world-style')).toBe(true);
  });
});
