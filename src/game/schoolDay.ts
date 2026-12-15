// A school day at Slice Street School: which class you're in (your classroom, your teacher, friends in the same
// class sit with you), the school bell by the town's clock (school starts at 8:30 town time), and the lunchbox you
// pack when you cook at home.

import { TOWN_HOUR_MS, townHour } from './clock';

export type ClassId = 'sunflowers' | 'dolphins' | 'rockets' | 'foxes';
export interface SchoolClass { id: ClassId; name: string; emoji: string; teacher: string; wall: string; trim: string; blurb: string }
export const CLASSES: SchoolClass[] = [
  { id: 'sunflowers', name: 'Sunflowers', emoji: '🌻', teacher: 'Mrs Adeyemi', wall: '#FFF1C9', trim: '#F2C230', blurb: 'A sunny room with a reading corner and a class hamster.' },
  { id: 'dolphins', name: 'Dolphins', emoji: '🐬', teacher: 'Mr Okafor', wall: '#DDF0FA', trim: '#3BA7C9', blurb: 'A room by the sea window, with a fish tank.' },
  { id: 'rockets', name: 'Rockets', emoji: '🚀', teacher: 'Ms Rivera', wall: '#E8E2F7', trim: '#7D3F98', blurb: 'Planets on the ceiling and a big telescope.' },
  { id: 'foxes', name: 'Foxes', emoji: '🦊', teacher: 'Dr Patel', wall: '#FBE3D6', trim: '#E0812B', blurb: 'Plants on every shelf and a science table.' },
];
export const CLASS_BY = Object.fromEntries(CLASSES.map((c) => [c.id, c])) as Record<ClassId, SchoolClass>;
export const isClass = (x: unknown): x is ClassId => typeof x === 'string' && x in CLASS_BY;

/** Seats in a classroom: 3 rows of 4. You sit in the back row; seat numbers go row by row from the front. */
export const ROWS = 3, COLS = 4, SEATS = ROWS * COLS;
export const MY_SEAT = 9;

/* ---------- the school bell (town time) ---------- */

export const SCHOOL_START = 8.5;
export const SCHOOL_END = 15;
export const LUNCH = [12, 13] as const;
/** Arrive this long after the bell and you're still on time (town hours). */
export const LATE_AFTER = 0.25;

export type SchoolTime = 'before' | 'lessons' | 'lunch' | 'after';
export function schoolTime(h: number): SchoolTime {
  if (h < SCHOOL_START) return 'before';
  if (h >= SCHOOL_END) return 'after';
  return h >= LUNCH[0] && h < LUNCH[1] ? 'lunch' : 'lessons';
}
/** Real milliseconds until the next school bell (8:30 town time). */
export function msToBell(now = Date.now()): number {
  const h = townHour(now);
  const hours = h < SCHOOL_START ? SCHOOL_START - h : 24 - h + SCHOOL_START;
  return Math.round(hours * TOWN_HOUR_MS);
}
/** On time, late, or no school (after school / at night). */
export function arrival(h: number): 'early' | 'ontime' | 'late' | 'closed' {
  if (h >= SCHOOL_START - 1.5 && h < SCHOOL_START) return 'early';
  if (h >= SCHOOL_START && h < SCHOOL_START + LATE_AFTER) return 'ontime';
  if (h >= SCHOOL_START + LATE_AFTER && h < SCHOOL_END) return 'late';
  return 'closed';
}
/** Which town day it is (a new one every 24 real minutes): you get one on-time sticker a day. */
export const townDay = (now = Date.now()) => Math.floor(now / (24 * TOWN_HOUR_MS));
export const ON_TIME_PAY = 1;

/** "4:05" (minutes:seconds) */
export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/* ---------- your bag and your lunchbox ---------- */

/** What's in your school bag. Books from the library come along too. */
export const BAG = [
  { id: 'pencils', emoji: '✏️', name: 'Pencil case', blurb: 'Pencils, a rubber and a ruler.' },
  { id: 'maths-book', emoji: '📘', name: 'Maths book', blurb: 'Your sums, with ticks from Mr Okafor.' },
  { id: 'writing-book', emoji: '📗', name: 'Writing book', blurb: 'Stories and spellings.' },
  { id: 'bottle', emoji: '🧃', name: 'Water bottle', blurb: 'Keep drinking water!' },
  { id: 'lunchbox', emoji: '🍱', name: 'Lunchbox', blurb: 'What you cooked at home.' },
] as const;
export type BagId = (typeof BAG)[number]['id'];

/** Most dishes the lunchbox holds. */
export const LUNCH_MAX = 3;
export function loadLunch(raw: string | null, known: (id: string) => boolean): string[] {
  try {
    const a = JSON.parse(raw ?? '[]');
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string' && known(x)).slice(0, LUNCH_MAX) : [];
  } catch { return []; }
}
/** Something you cooked goes in (newest first; the oldest comes out when it's full). */
export const packed = (box: readonly string[], id: string) => [id, ...box].slice(0, LUNCH_MAX);
export const eaten = (box: readonly string[], i: number) => box.filter((_, k) => k !== i);
