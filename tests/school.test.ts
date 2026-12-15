import { describe, expect, it } from 'vitest';
import { HOUSES, SHOP_STOPS, TOWN, inBay } from '../src/game/drive';
import { FACTS, LESSON_LEN, SUBJECTS, WORDS, afterLesson, freshSchool, lesson, lessonPay, loadSchool, misspell } from '../src/game/school';
import { PLACES, searchPlaces } from '../src/game/places';
import { canVisit } from '../src/game/town';
import { SAVE_KEYS } from '../src/lib/account';

const seq = (seed: number) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

describe('going into the school', () => {
  it('has a parking bay outside the school door, and you can go in', () => {
    const sc = TOWN.shops.find((s) => s.kind === 'School')!;
    expect(sc.name).toBe('Slice Street School');
    expect(sc.cx).toBe(TOWN.school.cx);
    expect(sc.cy).toBe(TOWN.school.cy);
    expect(Math.hypot(sc.bay.x - sc.door.x, sc.bay.y - sc.door.y)).toBeLessThan(80);
    expect(canVisit('School')).toBe(true);
    expect(SHOP_STOPS.some((s) => s.id === 'shop:School')).toBe(true);
    // nothing else is parked in its bay
    for (const o of TOWN.shops) if (o.kind !== 'School') expect(Math.hypot(o.bay.x - sc.bay.x, o.bay.y - sc.bay.y)).toBeGreaterThan(sc.bay.hl * 2);
    for (const h of HOUSES) expect(inBay({ x: h.cx, y: h.cy }, sc.bay, h.hw)).toBe(false);
  });
  it('kept every house where it was', () => {
    expect(HOUSES.length).toBeGreaterThanOrEqual(43);
    expect(HOUSES.slice(0, 3).map((h) => h.id)).toEqual(['7-station-road', '6-station-road', '18-station-road']);
  });
  it('is one place on Slice Maps', () => {
    expect(PLACES.filter((p) => p.name === 'Slice Street School')).toHaveLength(1);
    expect(searchPlaces('school', { from: { x: 0, y: 0 } }, PLACES).hits[0]?.place.id).toBe('shop:School');
    expect(searchPlaces('maths', { from: { x: 0, y: 0 } }, PLACES).hits[0]?.place.id).toBe('shop:School');
  });
  it('saves your report card with your account', () => { expect(SAVE_KEYS).toContain('pp-school'); });
});

describe('lessons', () => {
  it('has five different questions with four different answers, one right', () => {
    const rnd = seq(11);
    for (const s of SUBJECTS) for (let n = 0; n < 40; n++) {
      const qs = lesson(s.id, rnd);
      expect(qs).toHaveLength(LESSON_LEN);
      expect(new Set(qs.map((q) => q.text + q.answer)).size).toBe(LESSON_LEN);
      for (const q of qs) {
        expect(q.choices).toHaveLength(4);
        expect(new Set(q.choices).size).toBe(4);
        expect(q.choices).toContain(q.answer);
      }
    }
  });
  it('gets the maths right', () => {
    const rnd = seq(5);
    for (let n = 0; n < 50; n++) for (const q of lesson('maths', rnd)) {
      const m = q.why!.match(/^(\d+) ([+−×÷]) (\d+) = (\d+)$/)!;
      const [a, op, b, r] = [Number(m[1]), m[2], Number(m[3]), Number(m[4])];
      expect(op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : a / b).toBe(r);
      expect(q.answer).toBe(String(r));
      expect(q.choices.every((c) => Number(c) > 0)).toBe(true);
    }
  });
  it('asks about the real town', () => {
    const rnd = seq(9);
    for (let n = 0; n < 30; n++) for (const q of lesson('town', rnd)) {
      const shop = TOWN.shops.find((s) => q.text.includes(s.name) || s.name === q.answer)!;
      expect(shop).toBeDefined();
      expect(q.why).toBe(`${shop.name} is on ${shop.street}.`);
    }
  });
  it('misspells words, and never the right way', () => {
    const rnd = seq(3);
    for (const w of WORDS) for (let i = 0; i < 20; i++) expect(misspell(w, rnd)).not.toBe(w);
    for (const f of FACTS) expect(f.wrong).not.toContain(f.a);
  });
  it('pays pocket money, and stars a perfect lesson', () => {
    expect(lessonPay(0)).toBe(0);
    expect(lessonPay(3)).toBe(6);
    expect(lessonPay(5)).toBe(15);
    let s = freshSchool();
    let r = afterLesson(s, 'maths', 4);
    expect(r.firstStar).toBe(false);
    s = r.save;
    r = afterLesson(s, 'maths', 5);
    expect(r.firstStar).toBe(true);
    s = r.save;
    r = afterLesson(s, 'maths', 5);
    expect(r.firstStar).toBe(false);
    expect(r.save).toMatchObject({ lessons: 3, best: { maths: 5 }, stars: { maths: 2 } });
    expect(loadSchool(JSON.stringify(r.save))).toEqual(r.save);
    expect(loadSchool('rubbish')).toEqual(freshSchool());
    expect(loadSchool(JSON.stringify({ stars: { maths: -2, art: 3 }, best: { town: 99 }, lessons: 'x' }))).toEqual(freshSchool());
  });
});
