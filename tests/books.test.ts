import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BOOKS, BOOK_BY, READ_BONUS } from '../src/game/books';
import { SHOP_NAMES, TOWN } from '../src/game/drive';
import { canVisit, isPlace } from '../src/game/town';
import { SAVE_KEYS } from '../src/lib/account';
import { BOOKS_KEY, buyBook, finishBook, freshShelf, getShelf, loadShelf, saveShelf } from '../src/state/books';

let ls: Record<string, string> = {};
beforeEach(() => {
  ls = {};
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => ls[k] ?? null, setItem: (k: string, v: string) => { ls[k] = String(v); }, removeItem: (k: string) => { delete ls[k]; } } };
});
afterEach(() => { delete (globalThis as { window?: unknown }).window; });

const paid = BOOKS.find((b) => b.price > 0)!;
const free = BOOKS.find((b) => b.price === 0)!;

describe('the library’s books', () => {
  it('has about ten books, each with a unique id, a title, an author, a cover and 4 to 8 pages', () => {
    expect(BOOKS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(BOOKS.map((b) => b.id)).size).toBe(BOOKS.length);
    expect(new Set(BOOKS.map((b) => b.title)).size).toBe(BOOKS.length);
    for (const b of BOOKS) {
      expect(BOOK_BY[b.id]).toBe(b);
      expect(b.title.trim(), b.id).toBeTruthy();
      expect(b.author.trim(), b.id).toBeTruthy();
      expect(b.blurb.trim(), b.id).toBeTruthy();
      expect(b.emoji, b.id).toBeTruthy();
      expect(b.cover, b.id).toMatch(/^#[0-9a-f]{6}$/i);
      expect(b.pages.length, b.id).toBeGreaterThanOrEqual(4);
      expect(b.pages.length, b.id).toBeLessThanOrEqual(8);
      for (const p of b.pages) {
        expect(p.pic, b.id).toBeTruthy();
        expect(p.text.trim().length, b.id).toBeGreaterThan(10);
        expect(p.text.length, b.id).toBeLessThan(240);
      }
    }
  });

  it('costs between nothing and $8, with a free one or two', () => {
    for (const b of BOOKS) { expect(b.price).toBeGreaterThanOrEqual(0); expect(b.price).toBeLessThanOrEqual(8); }
    const frees = BOOKS.filter((b) => b.price === 0).length;
    expect(frees).toBeGreaterThanOrEqual(1);
    expect(frees).toBeLessThanOrEqual(2);
  });

  it('has picture stories, jokes, a cookbook, a mystery, a sea story, a space story and a comic', () => {
    const kinds = new Set(BOOKS.map((b) => b.kind));
    for (const k of ['Picture story', 'Joke book', 'Cookbook', 'Mystery', 'Sea story', 'Space story', 'Comic'] as const) expect(kinds.has(k), k).toBe(true);
  });
});

describe('the library in town', () => {
  it('is on the high street with its own name, colour and parking bay, and you can go in', () => {
    const lib = TOWN.shops.find((s) => s.kind === 'Library')!;
    expect(lib).toBeTruthy();
    expect(lib.name).toBe(SHOP_NAMES.Library);
    expect(lib.bay).toBeTruthy();
    expect(isPlace('Library')).toBe(true);
    expect(canVisit('Library')).toBe(true);
  });
});

describe('buying books', () => {
  it('your library card gives you one book free, then you pay from your wallet', () => {
    let s = freshShelf();
    const r1 = buyBook(s, paid.id, 0, true);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.cost).toBe(0);
    expect(r1.free).toBe('card');
    s = r1.shelf;
    expect(s.card).toBe(true);
    expect(s.owned).toEqual([paid.id]);
    // the card is used up: the next one costs its price
    const other = BOOKS.find((b) => b.price > 0 && b.id !== paid.id)!;
    const poor = buyBook(s, other.id, other.price - 0.5, true);
    expect(poor).toEqual({ ok: false, why: 'money', need: 0.5 });
    const r2 = buyBook(s, other.id, 50, true);
    expect(r2.ok && r2.cost).toBe(other.price);
    expect(r2.ok && r2.shelf.owned).toEqual([paid.id, other.id]);
  });

  it('a book that’s free anyway doesn’t use up your library card', () => {
    const r = buyBook(freshShelf(), free.id, 0, true);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.cost).toBe(0);
    expect(r.free).toBe('price');
    expect(r.shelf.card).toBe(false);
  });

  it('you can’t buy the same book twice, or one that isn’t in the library', () => {
    const r = buyBook(freshShelf(), paid.id, 100);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(buyBook(r.shelf, paid.id, 100)).toEqual({ ok: false, why: 'have' });
    expect(buyBook(r.shelf, 'not-a-book', 100)).toEqual({ ok: false, why: 'unknown' });
  });

  it('chef points only the first time you finish a book, and only for books you own', () => {
    const r = buyBook(freshShelf(), paid.id, 100);
    if (!r.ok) throw new Error('could not buy');
    const a = finishBook(r.shelf, paid.id);
    expect(a.first).toBe(true);
    expect(a.shelf.read).toEqual([paid.id]);
    expect(finishBook(a.shelf, paid.id).first).toBe(false);
    expect(finishBook(a.shelf, free.id).first).toBe(false);
    expect(READ_BONUS).toBeGreaterThan(0);
  });

  it('is saved on the device and with your account', () => {
    expect(SAVE_KEYS).toContain(BOOKS_KEY);
    expect(getShelf()).toEqual(freshShelf());
    const r = buyBook(getShelf(), paid.id, 0, true);
    if (!r.ok) throw new Error('could not buy');
    saveShelf(r.shelf);
    expect(JSON.parse(ls[BOOKS_KEY]).owned).toEqual([paid.id]);
    // a fresh start (the game was closed and opened again) reads it back
    expect(loadShelf(ls[BOOKS_KEY])).toEqual(r.shelf);
    ls[BOOKS_KEY] = JSON.stringify({ ...r.shelf, owned: [...r.shelf.owned, free.id] });
    expect(getShelf().owned).toEqual([paid.id, free.id]);
  });

  it('tidies up odd saves', () => {
    expect(loadShelf(null)).toEqual(freshShelf());
    expect(loadShelf('not json')).toEqual(freshShelf());
    const s = loadShelf(JSON.stringify({ owned: [paid.id, paid.id, 'gone', 7], read: [paid.id, free.id], card: 1 }));
    expect(s).toEqual({ v: 1, owned: [paid.id], read: [paid.id], card: true });
  });
});
