// Players' comments: star reviews (everyone can read them), problem reports and ideas (only the team sees
// those). Talks to the Supabase table set up by supabase/feedback.sql over plain fetch. With no connection,
// a comment waits on the device and is sent the next time you're online.
import { SUPABASE_KEY, SUPABASE_URL } from '../mp/config';
import { starRude } from './rude';
import { lsGet, lsSet } from './storage';

const TABLE = SUPABASE_URL + '/rest/v1/feedback';
const QUEUE_KEY = 'pp-feedback-queue';
const LAST_KEY = 'pp-feedback-last';
/** Wait this long between two comments from one device. */
export const FEEDBACK_GAP_MS = 45_000;
export const MESSAGE_MAX = 500;
export const NAME_MAX = 24;
const QUEUE_MAX = 10;

export type FeedbackKind = 'review' | 'problem' | 'idea';
/** Quick things players can say they like, as tags on a review. */
export const FEEDBACK_TAGS = ['Fun to play', 'Yummy pizzas', 'Cool driving', 'Great with friends', 'Cute shops', 'Easy to learn'] as const;

export interface FeedbackIn { kind: FeedbackKind; stars?: number; name?: string; message: string; tags?: string[]; source: 'web' | 'app' }
interface Row { kind: FeedbackKind; stars: number | null; name: string; message: string; tags: string[]; source: 'web' | 'app' }
export interface PlayerReview { id: string; at: number; stars: number; name: string; message: string; tags: string[] }

export class FeedbackError extends Error {
  constructor(message: string, readonly code: string) { super(message); }
}

let doFetch: typeof fetch = (...a) => fetch(...a);
/** Tests swap in a fake server. */
export function setFeedbackFetch(f: typeof fetch) { doFetch = f; }

const oneLine = (s: string, max: number) =>
  // eslint-disable-next-line no-control-regex
  [...s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()].slice(0, max).join('').trim();

/** Checks and tidies a comment before it's sent. Throws a FeedbackError with a friendly message. */
export function prepareFeedback(f: FeedbackIn): Row {
  const message = starRude(oneLine(f.message ?? '', MESSAGE_MAX));
  if (message.length < 3) throw new FeedbackError(f.kind === 'problem' ? 'Tell us what went wrong in a few words.' : 'Write a few words first.', 'empty');
  const stars = f.kind === 'review' ? Math.round(Number(f.stars)) : null;
  if (f.kind === 'review' && !(stars! >= 1 && stars! <= 5)) throw new FeedbackError('Tap the stars to rate us first.', 'stars');
  const name = starRude(oneLine((f.name ?? '').replace(/\n/g, ' '), NAME_MAX)) || 'A player';
  const tags = f.kind === 'review' ? [...new Set(f.tags ?? [])].filter((t) => (FEEDBACK_TAGS as readonly string[]).includes(t)).slice(0, 6) : [];
  return { kind: f.kind, stars, name, message, tags, source: f.source === 'app' ? 'app' : 'web' };
}

const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' };

async function post(row: Row): Promise<void> {
  let r: Response;
  try {
    r = await doFetch(TABLE, { method: 'POST', headers: { ...headers, Prefer: 'return=minimal' }, body: JSON.stringify(row) });
  } catch {
    throw new FeedbackError('No connection', 'network');
  }
  if (r.ok) return;
  // the table isn't set up yet: keep it and try again later
  if (r.status === 404) throw new FeedbackError('Comments aren’t switched on yet', 'not_ready');
  if (r.status >= 500) throw new FeedbackError('The server had a hiccup', 'network');
  throw new FeedbackError('That comment couldn’t be sent. Try shortening it.', 'refused');
}

const readQueue = (): Row[] => { try { const q = JSON.parse(lsGet(QUEUE_KEY) || '[]'); return Array.isArray(q) ? q : []; } catch { return []; } };
const writeQueue = (q: Row[]) => lsSet(QUEUE_KEY, JSON.stringify(q.slice(-QUEUE_MAX)));

/** Seconds to wait before this device can send another comment (0 = now). */
export function waitBeforeNext(now = Date.now()): number {
  const last = Number(lsGet(LAST_KEY)) || 0;
  return Math.max(0, Math.ceil((last + FEEDBACK_GAP_MS - now) / 1000));
}

/**
 * Sends a comment: 'sent', or 'saved' when there's no connection (it goes out later, by itself).
 * Throws a FeedbackError for something the player should fix.
 */
export async function sendFeedback(f: FeedbackIn, now = Date.now()): Promise<'sent' | 'saved'> {
  const row = prepareFeedback(f);
  const wait = waitBeforeNext(now);
  if (wait > 0) throw new FeedbackError(`Thanks! You can send another one in ${wait} seconds.`, 'slow_down');
  lsSet(LAST_KEY, String(now));
  try {
    await post(row);
    void flushFeedback();
    return 'sent';
  } catch (e) {
    if (e instanceof FeedbackError && (e.code === 'network' || e.code === 'not_ready')) { writeQueue([...readQueue(), row]); return 'saved'; }
    lsSet(LAST_KEY, '0');
    throw e;
  }
}

/** Sends comments that were saved while offline. */
export async function flushFeedback(): Promise<number> {
  const q = readQueue();
  let sent = 0;
  while (q.length) {
    try { await post(q[0]); } catch (e) {
      if (e instanceof FeedbackError && e.code === 'refused') { q.shift(); continue; } // never going to work: drop it
      break;
    }
    q.shift();
    sent++;
  }
  writeQueue(q);
  return sent;
}

/** The newest approved reviews, or null if they can't be loaded (offline, or not switched on yet). */
export async function loadReviews(limit = 12): Promise<PlayerReview[] | null> {
  try {
    const r = await doFetch(`${TABLE}?select=id,created_at,stars,name,message,tags&kind=eq.review&order=created_at.desc&limit=${limit}`, { headers });
    if (!r.ok) return null;
    const rows = await r.json();
    if (!Array.isArray(rows)) return null;
    return rows.flatMap((x): PlayerReview[] => {
      if (!x || typeof x !== 'object') return [];
      const stars = Math.round(Number(x.stars));
      const message = typeof x.message === 'string' ? starRude(oneLine(x.message, MESSAGE_MAX)) : '';
      if (!(stars >= 1 && stars <= 5) || !message) return [];
      return [{
        id: String(x.id), at: Date.parse(x.created_at) || 0, stars, message,
        name: typeof x.name === 'string' ? starRude(oneLine(x.name, NAME_MAX)) || 'A player' : 'A player',
        tags: Array.isArray(x.tags) ? x.tags.filter((t: unknown) => (FEEDBACK_TAGS as readonly string[]).includes(t as string)) : [],
      }];
    });
  } catch {
    return null;
  }
}
