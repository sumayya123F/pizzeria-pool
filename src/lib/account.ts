// Optional accounts. You never need one to play: signing in only keeps a copy of your game in the cloud so
// you can carry on on another device. Talks to Supabase Auth over plain fetch (no extra library). The save
// lives in the account's user metadata, so it needs no database table.
import { SUPABASE_KEY, SUPABASE_URL } from '../mp/config';
import { lsDel, lsGet, lsSet } from './storage';

const AUTH = SUPABASE_URL + '/auth/v1';
const SESSION_KEY = 'pp-account';
const SYNCED_KEY = 'pp-account-synced';

/** Everything that makes up your game on this device. */
export const SAVE_KEYS = [
  'pp-profile', 'pp-shop-day', 'pp-shop-best', 'pp-shop-earned', 'pp-shop-wallet', 'pp-shop-owned', 'pp-shop-stock',
  'pp-shop-candies', 'pp-shop-supplies', 'pp-order-no', 'pp-ordered-before', 'pp-hint-seen', 'pp-challenges-v1',
  'pp-chef-name', 'pp-mp-name', 'pp-mp-look', 'pp-drive-view',
] as const;
/** Keep the save well inside what an auth token comfortably carries. */
const SAVE_MAX = 14_000;

export interface GameSave { v: 1; at: number; data: Record<string, string> }
export interface AccountUser { id: string; email: string; name: string }
export interface Session { access: string; refresh: string; expiresAt: number; user: AccountUser }

/* ---------- the save ---------- */

/** Your game on this device as a save. Old reviews are dropped if it would be too big. */
export function snapshot(now = Date.now()): GameSave {
  const data: Record<string, string> = {};
  for (const k of SAVE_KEYS) {
    const v = lsGet(k);
    if (v !== null) data[k] = v;
  }
  let save: GameSave = { v: 1, at: now, data };
  if (JSON.stringify(save).length > SAVE_MAX && data['pp-profile']) {
    try {
      const p = JSON.parse(data['pp-profile']);
      for (const keep of [12, 4, 0]) {
        if (Array.isArray(p.reviews)) p.reviews = p.reviews.slice(-keep);
        save = { ...save, data: { ...data, 'pp-profile': JSON.stringify(p) } };
        if (JSON.stringify(save).length <= SAVE_MAX) break;
      }
    } catch { /* leave it */ }
  }
  return save;
}

/** True if a save holds no real progress (a brand-new game). */
export function isFresh(save: GameSave | null): boolean {
  if (!save) return true;
  const d = save.data;
  const day = Number(d['pp-shop-day'] || 1);
  const earned = Number(d['pp-shop-earned'] || 0);
  let rep = 0;
  try { rep = Number(JSON.parse(d['pp-profile'] || '{}').rep) || 0; } catch { /* no profile */ }
  return day <= 1 && earned <= 0 && rep <= 0;
}

/** A short line about a save, to choose between two. */
export function describeSave(save: GameSave): { day: number; money: number; rep: number } {
  const d = save.data;
  let rep = 0;
  try { rep = Number(JSON.parse(d['pp-profile'] || '{}').rep) || 0; } catch { /* no profile */ }
  return { day: Math.max(1, Number(d['pp-shop-day']) || 1), money: Number(d['pp-shop-wallet'] ?? d['pp-shop-earned']) || 0, rep };
}

/** A save from untrusted data (the account), or null. Only known keys, only strings. */
export function readSave(x: unknown): GameSave | null {
  if (!x || typeof x !== 'object') return null;
  const s = x as Record<string, unknown>;
  if (s.v !== 1 || typeof s.at !== 'number' || !s.data || typeof s.data !== 'object') return null;
  const data: Record<string, string> = {};
  for (const k of SAVE_KEYS) {
    const v = (s.data as Record<string, unknown>)[k];
    if (typeof v === 'string' && v.length < SAVE_MAX) data[k] = v;
  }
  return { v: 1, at: s.at, data };
}

/** Put a save on this device (the page then reloads to pick it up). */
export function applySave(save: GameSave) {
  for (const k of SAVE_KEYS) {
    if (k in save.data) lsSet(k, save.data[k]);
    else lsDel(k);
  }
  markSynced(save);
}

/** What was last saved to (or loaded from) the account, to skip saving when nothing changed. */
export function markSynced(save: GameSave) { lsSet(SYNCED_KEY, JSON.stringify(save.data)); }
export function changedSinceSync(save: GameSave): boolean { return lsGet(SYNCED_KEY) !== JSON.stringify(save.data); }

/* ---------- talking to the server ---------- */

export class AccountError extends Error {
  constructor(message: string, readonly code = '') { super(message); }
}

const FRIENDLY: Record<string, string> = {
  invalid_credentials: 'That email and password don’t match. Check them and try again.',
  invalid_grant: 'That email and password don’t match. Check them and try again.',
  email_not_confirmed: 'Confirm your email first: open the link we sent you, then sign in.',
  user_already_exists: 'There’s already an account with that email. Sign in instead.',
  email_exists: 'There’s already an account with that email. Sign in instead.',
  weak_password: 'Pick a longer password: at least 6 characters.',
  validation_failed: 'Check the email address: it doesn’t look right.',
  email_address_invalid: 'Check the email address: it doesn’t look right.',
  over_email_send_rate_limit: 'Too many emails just now. Wait a minute and try again.',
  over_request_rate_limit: 'Too many tries just now. Wait a minute and try again.',
  signup_disabled: 'New accounts can’t be made right now. You can keep playing without one.',
};

type Fetch = typeof fetch;
let doFetch: Fetch = (...a) => fetch(...a);
/** Tests swap the network for a fake. */
export function setFetch(f: Fetch) { doFetch = f; }

async function call<T>(path: string, init: { method?: string; body?: unknown; token?: string; keepalive?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  let r: Response;
  try {
    r = await doFetch(AUTH + path, { method: init.method ?? 'POST', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body), keepalive: init.keepalive });
  } catch {
    throw new AccountError('Can’t reach the sign-in server. Check your internet. You can keep playing and sign in later.', 'network');
  }
  const text = await r.text();
  let json: Record<string, unknown> = {};
  try { json = text ? JSON.parse(text) : {}; } catch { /* not JSON */ }
  if (!r.ok) {
    const code = String(json.error_code ?? json.code ?? json.error ?? '');
    const msg = String(json.msg ?? json.error_description ?? json.message ?? '');
    throw new AccountError(FRIENDLY[code] ?? (msg ? `Couldn’t do that: ${msg}` : 'Something went wrong. Try again in a moment.'), code || String(r.status));
  }
  return json as T;
}

interface RawUser { id: string; email?: string; user_metadata?: Record<string, unknown> }
interface RawSession { access_token: string; refresh_token: string; expires_in?: number; expires_at?: number; user: RawUser }

const toUser = (u: RawUser): AccountUser => ({
  id: u.id, email: u.email ?? '', name: typeof u.user_metadata?.name === 'string' ? (u.user_metadata.name as string).slice(0, 24) : '',
});
const toSession = (s: RawSession, now = Date.now()): Session => ({
  access: s.access_token, refresh: s.refresh_token, user: toUser(s.user),
  expiresAt: s.expires_at ? s.expires_at * 1000 : now + (s.expires_in ?? 3600) * 1000,
});

/** Make an account. Returns a session, or null when the email has to be confirmed first. */
export async function signUp(email: string, password: string, name: string): Promise<Session | null> {
  const r = await call<RawSession & Partial<RawUser>>('/signup', { body: { email: email.trim(), password, data: { name: name.trim().slice(0, 24) } } });
  return r.access_token ? toSession(r) : null;
}

export async function signIn(email: string, password: string): Promise<Session> {
  return toSession(await call<RawSession>('/token?grant_type=password', { body: { email: email.trim(), password } }));
}

export async function refreshSession(s: Session): Promise<Session> {
  return toSession(await call<RawSession>('/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } }));
}

/** The account's save (null if it has none yet) and its current details. */
export async function fetchAccount(s: Session): Promise<{ user: AccountUser; save: GameSave | null }> {
  const u = await call<RawUser>('/user', { method: 'GET', token: s.access });
  return { user: toUser(u), save: readSave(u.user_metadata?.pp_save) };
}

/** Save the game to the account (`save` null wipes it). */
export async function pushSave(s: Session, save: GameSave | null, keepalive = false): Promise<void> {
  await call('/user', { method: 'PUT', token: s.access, body: { data: { pp_save: save } }, keepalive });
}

export async function sendReset(email: string): Promise<void> {
  await call('/recover', { body: { email: email.trim() } });
}

export async function signOutRemote(s: Session): Promise<void> {
  try { await call('/logout', { token: s.access }); } catch { /* signed out here anyway */ }
}

/* ---------- the session on this device ---------- */

export function loadSession(): Session | null {
  try {
    const s = JSON.parse(lsGet(SESSION_KEY) || 'null');
    if (s && typeof s.access === 'string' && typeof s.refresh === 'string' && s.user && typeof s.user.id === 'string') return s as Session;
  } catch { /* none */ }
  return null;
}
export function storeSession(s: Session | null) {
  if (s) lsSet(SESSION_KEY, JSON.stringify(s));
  else { lsDel(SESSION_KEY); lsDel(SYNCED_KEY); }
}
