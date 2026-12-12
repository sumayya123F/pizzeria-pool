import { describe, expect, it } from 'vitest';
import { Gallery, GALLERY_MAX, isQuotaError, memoryBackend, newestFirst, overflowIds, type PhotoBackend, type PhotoRecord } from '../src/components/room/gallery';
import { homeWarning } from '../src/components/room/home';
import { REVIEWS_MAX, sanitizeReviews, type Review } from '../src/game/menu';
import { addReview, makeReview, quoteOf, ratingLine, reviewSummary, WALKOUT_REVIEW } from '../src/game/reviews';
import type { BuilderState, ShopState } from '../src/state/store';

const look = { skin: '#E8B48F', hair: '#2B2118', hairStyle: 1 as const, shirt: '#3B6FB6' };
const blob = (n = 10) => ({ size: n, type: 'image/jpeg' }) as unknown as Blob;
const photo = (i: number): PhotoRecord => ({ id: 'p' + i, at: 1000 + i, name: 'Pizza ' + i, thumb: blob(), full: blob(100) });

/** A backend that holds at most `room` photos, then throws a quota error like a full browser. */
function tinyBackend(room: number, err: unknown = new DOMException('full', 'QuotaExceededError')): PhotoBackend & { ids: () => string[] } {
  const inner = memoryBackend();
  let ids: string[] = [];
  return {
    all: inner.all,
    put: async (r) => { if (ids.length >= room && !ids.includes(r.id)) throw err; ids = [...ids.filter((x) => x !== r.id), r.id]; await inner.put(r); },
    remove: async (id) => { ids = ids.filter((x) => x !== id); await inner.remove(id); },
    ids: () => ids,
  };
}

describe('photo album storage', () => {
  it('lists newest first and drops the oldest beyond the limit', async () => {
    const g = new Gallery(memoryBackend(), true, 3);
    for (let i = 0; i < 5; i++) expect(await g.add(photo(i))).toBe('saved');
    const list = await g.list();
    expect(list.map((p) => p.id)).toEqual(['p4', 'p3', 'p2']);
  });
  it('keeps GALLERY_MAX by default', async () => {
    const g = new Gallery(memoryBackend());
    for (let i = 0; i < GALLERY_MAX + 4; i++) await g.add(photo(i));
    expect((await g.list()).length).toBe(GALLERY_MAX);
    expect(overflowIds([photo(1), photo(3), photo(2)], 2)).toEqual(['p1']);
    expect(newestFirst([photo(1), photo(3)]).map((p) => p.id)).toEqual(['p3', 'p1']);
  });
  it('makes room by deleting old photos when storage is full', async () => {
    const b = tinyBackend(2);
    const g = new Gallery(b, true, 10);
    await g.add(photo(1));
    await g.add(photo(2));
    expect(await g.add(photo(3))).toBe('saved');
    expect(b.ids().sort()).toEqual(['p2', 'p3']);
  });
  it('reports a full album when nothing can be dropped, and other errors as failures', async () => {
    expect(await new Gallery(tinyBackend(0), true).add(photo(1))).toBe('full');
    expect(await new Gallery(tinyBackend(0, new Error('boom')), true).add(photo(1))).toBe('failed');
  });
  it('survives a backend that cannot even list (private mode)', async () => {
    const broken: PhotoBackend = { all: () => Promise.reject(new Error('no')), put: () => Promise.reject(new Error('no')), remove: () => Promise.reject(new Error('no')) };
    const g = new Gallery(broken, false);
    expect(await g.list()).toEqual([]);
    expect(await g.add(photo(1))).toBe('failed');
    expect(await g.remove('p1')).toBe(false);
  });
  it('tells listeners when photos change', async () => {
    const g = new Gallery(memoryBackend());
    let n = 0;
    const off = g.subscribe(() => n++);
    await g.add(photo(1));
    await g.remove('p1');
    off();
    await g.add(photo(2));
    expect(n).toBe(2);
  });
  it('recognises quota errors from different browsers', () => {
    expect(isQuotaError({ name: 'QuotaExceededError' })).toBe(true);
    expect(isQuotaError({ name: 'NS_ERROR_DOM_QUOTA_REACHED' })).toBe(true);
    expect(isQuotaError({ code: 22 })).toBe(true);
    expect(isQuotaError(new Error('nope'))).toBe(false);
    expect(isQuotaError(null)).toBe(false);
  });
});

describe('customer reviews', () => {
  it('pulls the customer’s own words out of a reaction line', () => {
    expect(quoteOf('“Almost! You forgot the ham.” (You forgot their welcome gift bag.) “Wow, that was fast!”')).toBe('Almost! You forgot the ham. Wow, that was fast!');
    expect(quoteOf('Mia got tired of waiting and left.')).toBe('Mia got tired of waiting and left.');
  });
  it('makes a tidy review card', () => {
    const r = makeReview({ name: 'Mia', look }, 3.4, '“Perfect, grazie!”', 0, 5);
    expect(r).toEqual({ at: 5, name: 'Mia', look, stars: 3, text: 'Perfect, grazie!', day: 1 });
    expect(makeReview({ name: 'Leo', look }, 0, WALKOUT_REVIEW, 2).text).toBe(WALKOUT_REVIEW);
    expect(sanitizeReviews([r])).toEqual([r]);
  });
  it('keeps only the newest reviews', () => {
    let list: Review[] = [];
    for (let i = 0; i < REVIEWS_MAX + 5; i++) list = addReview(list, makeReview({ name: 'C' + i, look }, 2, '“ok”', 1, i));
    expect(list).toHaveLength(REVIEWS_MAX);
    expect(list[list.length - 1].name).toBe(`C${REVIEWS_MAX + 4}`);
    expect(list[0].name).toBe('C5');
  });
  it('sums up the ratings', () => {
    const list = [3, 3, 2, 0].map((s, i) => makeReview({ name: 'C' + i, look }, s, '“hi”', 1, i));
    const sum = reviewSummary(list);
    expect(sum).toEqual({ count: 4, avg: 2, byStars: [1, 0, 1, 2] });
    expect(reviewSummary([]).avg).toBe(0);
    expect(ratingLine(reviewSummary([]))).toMatch(/No reviews/);
    expect(ratingLine(reviewSummary(list.slice(0, 2)))).toMatch(/LOVE/);
  });
});

describe('going home', () => {
  const base: Pick<BuilderState, 'shop' | 'trip' | 'cart' | 'marketPhase'> = { shop: null, trip: null, cart: {}, marketPhase: 'aisles' };
  const shop = (over: Partial<ShopState>) => ({ day: 3, queue: [{ name: 'Mia' }], over: false, reaction: null, ...over }) as unknown as ShopState;
  it('asks first while a customer is waiting', () => {
    expect(homeWarning({ ...base, shop: shop({}) })).toMatch(/Mia is still waiting/);
    expect(homeWarning({ ...base, shop: shop({}) })).toMatch(/Day 3/);
  });
  it('just goes when the day is over or nothing is at stake', () => {
    expect(homeWarning({ ...base, shop: shop({ over: true }) })).toBeNull();
    expect(homeWarning(base)).toBeNull();
    expect(homeWarning({ ...base, trip: 'market' })).toBeNull();
    expect(homeWarning({ ...base, trip: 'market', cart: { 'ing:ham': 1 } })).toMatch(/trolley/);
    expect(homeWarning({ ...base, trip: 'market', cart: { 'ing:ham': 1 }, marketPhase: 'paid' })).toBeNull();
  });
});
