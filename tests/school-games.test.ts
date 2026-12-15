import { describe, expect, it } from 'vitest';
import {
  artMarks, beeWords, BEE_LEN, checkTyped, hintOf, loadClass, freshClass, mathsPay, memoryDeck, memoryStars, MEMORY_PAIRS,
  musicPay, NOTES, recordGame, seeded, seedOf, spellRight, sumAt, tuneNext,
} from '../src/game/classGames';
import { arrival, CLASSES, eaten, isClass, loadLunch, LUNCH_MAX, mmss, msToBell, packed, schoolTime, SCHOOL_START } from '../src/game/schoolDay';
import { TOWN_HOUR_MS } from '../src/game/clock';
import { parseWire } from '../src/mp/protocol';

describe('speed maths', () => {
  it('gives everyone in a race the same sums', () => {
    const a = seeded(seedOf('race-1')), b = seeded(seedOf('race-1'));
    for (let n = 0; n < 30; n++) expect(sumAt(a, n)).toEqual(sumAt(b, n));
  });
  it('every sum has a whole, non-negative answer', () => {
    const r = seeded(7);
    for (let n = 0; n < 400; n++) {
      const s = sumAt(r, n % 40);
      expect(Number.isInteger(s.answer)).toBe(true);
      expect(s.answer).toBeGreaterThanOrEqual(0);
    }
  });
  it('checks typed answers as you go', () => {
    expect(checkTyped('1', 12)).toBe('more');
    expect(checkTyped('12', 12)).toBe('right');
    expect(checkTyped('13', 12)).toBe('wrong');
    expect(checkTyped('', 5)).toBe('more');
    expect(checkTyped('x', 5)).toBe('wrong');
  });
  it('pays a quarter a sum, at most $5', () => {
    expect(mathsPay(4)).toBe(1);
    expect(mathsPay(100)).toBe(5);
  });
});

describe('art, spelling, memory, music', () => {
  it('art: colours and a full page earn stars', () => {
    expect(artMarks({ colours: 1, cover: 0.01, strokes: 1 }).stars).toBe(1);
    expect(artMarks({ colours: 4, cover: 0.05, strokes: 3 }).stars).toBe(2);
    expect(artMarks({ colours: 6, cover: 0.5, strokes: 20 }).stars).toBe(3);
  });
  it('spelling bee: eight different words, easy ones first', () => {
    const w = beeWords(seeded(3));
    expect(w).toHaveLength(BEE_LEN);
    expect(new Set(w.map((x) => x.word)).size).toBe(BEE_LEN);
    for (let i = 1; i < w.length; i++) expect(w[i].level).toBeGreaterThanOrEqual(w[i - 1].level);
    expect(spellRight('  TREE ', { word: 'tree', emoji: '🌳', clue: '', level: 1 })).toBe(true);
    expect(hintOf({ word: 'tree', emoji: '🌳', clue: '', level: 1 })).toBe('t _ _ e');
  });
  it('memory: every picture twice', () => {
    const d = memoryDeck(seeded(9));
    expect(d).toHaveLength(MEMORY_PAIRS * 2);
    for (const f of new Set(d)) expect(d.filter((x) => x === f)).toHaveLength(2);
    expect(memoryStars(MEMORY_PAIRS)).toBe(3);
    expect(memoryStars(100)).toBe(1);
  });
  it('music: the tune grows one note at a time, never three the same', () => {
    const r = seeded(11);
    let t: number[] = [];
    for (let i = 0; i < 60; i++) t = tuneNext(r, t);
    expect(t).toHaveLength(60);
    for (const n of t) expect(n >= 0 && n < NOTES.length).toBe(true);
    for (let i = 2; i < t.length; i++) expect(t[i] === t[i - 1] && t[i] === t[i - 2]).toBe(false);
    expect(musicPay(2)).toBe(0);
    expect(musicPay(50)).toBe(5);
  });
});

describe('class save', () => {
  it('keeps bests (fewer goes is better at memory)', () => {
    let s = freshClass();
    s = recordGame(s, 'maths', 10).save;
    expect(recordGame(s, 'maths', 8).best).toBe(false);
    s = recordGame(s, 'memory', 14).save;
    const r = recordGame(s, 'memory', 11, false);
    expect(r.best).toBe(true);
    expect(r.save.best.memory).toBe(11);
    expect(recordGame(s, 'maths', 12, true).save.wins).toBe(1);
  });
  it('survives junk', () => {
    expect(loadClass('nope')).toEqual(freshClass());
    expect(loadClass(JSON.stringify({ v: 1, best: { maths: -3, art: 2.7 }, wins: 'x' })).best).toEqual({ art: 2 });
  });
});

describe('the school day', () => {
  it('has four classes', () => {
    expect(CLASSES).toHaveLength(4);
    expect(isClass('rockets')).toBe(true);
    expect(isClass('pirates')).toBe(false);
  });
  it('knows lessons, lunch and home time', () => {
    expect(schoolTime(7)).toBe('before');
    expect(schoolTime(9)).toBe('lessons');
    expect(schoolTime(12.5)).toBe('lunch');
    expect(schoolTime(16)).toBe('after');
  });
  it('on time, late or closed', () => {
    expect(arrival(8)).toBe('early');
    expect(arrival(8.6)).toBe('ontime');
    expect(arrival(10)).toBe('late');
    expect(arrival(20)).toBe('closed');
  });
  it('counts down to the 8:30 bell', () => {
    const at = (h: number) => h * TOWN_HOUR_MS; // town hour h on day 0
    expect(msToBell(at(8))).toBe(0.5 * TOWN_HOUR_MS);
    expect(msToBell(at(SCHOOL_START + 1))).toBe(23 * TOWN_HOUR_MS);
    expect(mmss(65_000)).toBe('1:05');
    expect(mmss(-5)).toBe('0:00');
  });
  it('lunchbox: newest first, at most three', () => {
    let box: string[] = [];
    for (const d of ['a', 'b', 'c', 'd']) box = packed(box, d);
    expect(box).toEqual(['d', 'c', 'b']);
    expect(box).toHaveLength(LUNCH_MAX);
    expect(eaten(box, 1)).toEqual(['d', 'b']);
    expect(loadLunch(JSON.stringify(['x', 'nope', 'y', 'z', 'w']), (id) => id !== 'nope')).toEqual(['x', 'y', 'z']);
    expect(loadLunch('bad', () => true)).toEqual([]);
  });
});

describe('class race messages', () => {
  it('accepts a score and rejects junk', () => {
    expect(parseWire({ k: 'cls', g: 'maths', s: 4, r: 'r1', c: 5000 })).toBeTruthy();
    expect(parseWire({ k: 'cls', off: 1 })).toBeTruthy();
    expect(parseWire({ k: 'cls', g: 'maths', s: -1 })).toBeNull();
    expect(parseWire({ k: 'cls', g: 'maths', s: 3, c: 99999 })).toBeNull();
  });
});
