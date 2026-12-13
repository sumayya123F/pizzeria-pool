import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FEEDBACK_GAP_MS, flushFeedback, loadReviews, prepareFeedback, sendFeedback, setFeedbackFetch, waitBeforeNext } from '../src/lib/feedback';

let ls: Record<string, string>;
let rows: Record<string, unknown>[];
let mode: 'up' | 'down' | 'missing';
let seen: { url: string; method: string; headers: Record<string, string> }[];

beforeEach(() => {
  ls = {}; rows = []; mode = 'up'; seen = [];
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => ls[k] ?? null, setItem: (k: string, v: string) => { ls[k] = String(v); }, removeItem: (k: string) => { delete ls[k]; } } };
  setFeedbackFetch(async (url, init) => {
    seen.push({ url: String(url), method: init?.method ?? 'GET', headers: (init?.headers ?? {}) as Record<string, string> });
    if (mode === 'down') throw new TypeError('Failed to fetch');
    if (mode === 'missing') return new Response('{"code":"PGRST205"}', { status: 404 });
    if (init?.method === 'POST') { rows.push({ ...JSON.parse(String(init.body)), id: 'r' + rows.length, created_at: new Date(1000 * (rows.length + 1)).toISOString() }); return new Response(null, { status: 201 }); }
    const reviews = rows.filter((r) => r.kind === 'review').reverse();
    return new Response(JSON.stringify(reviews), { status: 200 });
  });
});
afterEach(() => { delete (globalThis as { window?: unknown }).window; });

describe('players’ comments', () => {
  it('needs stars for a review and some words for anything; tidies names and stars out rude words', () => {
    expect(() => prepareFeedback({ kind: 'review', message: 'Love it', source: 'web' })).toThrow(/stars/);
    expect(() => prepareFeedback({ kind: 'problem', message: ' ', source: 'web' })).toThrow(/what went wrong/);
    const r = prepareFeedback({ kind: 'review', stars: 5, name: '  ', message: 'This is shit good\u0007', tags: ['Fun to play', 'Fun to play', 'not a tag'], source: 'app' });
    expect(r).toMatchObject({ kind: 'review', stars: 5, name: 'A player', message: 'This is s*** good', tags: ['Fun to play'], source: 'app' });
    const p = prepareFeedback({ kind: 'problem', stars: 4, message: 'The car got stuck', tags: ['Fun to play'], source: 'web' });
    expect(p.stars).toBeNull();
    expect(p.tags).toEqual([]);
    expect(prepareFeedback({ kind: 'idea', message: 'x'.repeat(900), source: 'web' }).message).toHaveLength(500);
  });

  it('sends a review that then shows for everyone, and makes you wait a bit before the next one', async () => {
    expect(await sendFeedback({ kind: 'review', stars: 4, name: 'Chef Bo', message: 'Super fun!', tags: ['Cool driving'], source: 'web' }, 1_000_000)).toBe('sent');
    expect(seen[0].headers.apikey).toBeTruthy();
    expect(waitBeforeNext(1_000_000 + 5000)).toBeGreaterThan(0);
    await expect(sendFeedback({ kind: 'idea', message: 'More shops please', source: 'web' }, 1_000_000 + 5000)).rejects.toThrow(/another one in/);
    expect(await sendFeedback({ kind: 'idea', message: 'More shops please', source: 'web' }, 1_000_000 + FEEDBACK_GAP_MS)).toBe('sent');
    const reviews = await loadReviews();
    expect(reviews).toHaveLength(1); // ideas aren't shown
    expect(reviews![0]).toMatchObject({ stars: 4, name: 'Chef Bo', message: 'Super fun!', tags: ['Cool driving'] });
  });

  it('keeps a comment written offline (or before comments are switched on) and sends it later', async () => {
    mode = 'down';
    expect(await sendFeedback({ kind: 'problem', message: 'The oven froze', source: 'app' }, 5_000_000)).toBe('saved');
    expect(await loadReviews()).toBeNull();
    mode = 'missing';
    expect(await sendFeedback({ kind: 'review', stars: 5, message: 'Best game', source: 'app' }, 5_000_000 + FEEDBACK_GAP_MS)).toBe('saved');
    expect(await flushFeedback()).toBe(0);
    mode = 'up';
    expect(await flushFeedback()).toBe(2);
    expect(rows.map((r) => r.message)).toEqual(['The oven froze', 'Best game']);
    expect(await flushFeedback()).toBe(0);
  });

  it('ignores broken rows from the server', async () => {
    rows.push({ kind: 'review', id: 'x', stars: 9, message: 'bad', created_at: 'no' }, { kind: 'review', id: 'y', stars: 3, message: 'ok then', name: 42, tags: 'nope', created_at: new Date(5).toISOString() });
    const r = await loadReviews();
    expect(r).toEqual([{ id: 'y', at: 5, stars: 3, name: 'A player', message: 'ok then', tags: [] }]);
  });
});
