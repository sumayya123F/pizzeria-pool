// Optional accounts. You never need one to play: signing in only keeps a copy of your game in the cloud so
// you can carry on on another device. Talks to Supabase Auth over plain fetch (no extra library). The save
// lives in the account's user metadata, so it needs no database table.
//
// Accounts are made in the game with a username and a secret code you make up: no real name, no real password, and an email
// only if you want one (it's the only way to reset a forgotten password). Supabase Auth logs in by email,
// so an account without one gets a stand-in login address built from the username, on LOGIN_DOMAIN,
// a domain that receives no mail. (Supabase's "Confirm email" setting must be off for those.)
import { SUPABASE_KEY, SUPABASE_URL } from '../mp/config';
import { lsDel, lsGet, lsSet } from './storage';
import { SITE_URL } from './site';

const AUTH = SUPABASE_URL + '/auth/v1';
const SESSION_KEY = 'pp-account';
const SYNCED_KEY = 'pp-account-synced';
/** Usernames this device knows sign in with a real email (so typing the username works here too). */
const LOGINS_KEY = 'pp-account-logins';
/** The stand-in login addresses of accounts without an email. Never receives mail. */
export const LOGIN_DOMAIN = 'players.pizzeria-pool.vercel.app';
/** 3 to 20 letters, numbers, dots or underscores, like a game username. */
export const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
export const cleanUsername = (u: string) => u.trim().replace(/^@/, '').toLowerCase();
/** The login address behind a username. */
export const loginFor = (username: string) => `${cleanUsername(username)}@${LOGIN_DOMAIN}`;
const isStandIn = (email: string) => email.toLowerCase().endsWith('@' + LOGIN_DOMAIN);

/** Everything that makes up your game on this device. */
export const SAVE_KEYS = [
  'pp-profile', 'pp-shop-day', 'pp-shop-best', 'pp-shop-earned', 'pp-shop-wallet', 'pp-shop-owned', 'pp-shop-stock',
  'pp-shop-candies', 'pp-shop-supplies', 'pp-order-no', 'pp-ordered-before', 'pp-hint-seen', 'pp-challenges-v1',
  'pp-chef-name', 'pp-mp-name', 'pp-mp-look', 'pp-gear', 'pp-drive-view', 'pp-world-style', 'pp-my-house', 'ss-sundae-shore-v1', 'bb-save-v1', 'pp-salon', 'pp-cafe', 'pp-garage', 'pp-town-life', 'pp-my-books', 'pp-pantry', 'pp-home-cooked', 'pp-arrests', 'pp-home', 'pp-school', 'pp-jobs', 'pp-career', 'pp-class-games', 'pp-lunchbox', 'pp-school-class', 'pp-deliveries',
] as const;
/** Keep the save well inside what an auth token comfortably carries. */
const SAVE_MAX = 14_000;

export interface GameSave { v: 1; at: number; data: Record<string, string> }
export interface AccountUser {
  id: string;
  /** the real email, or '' for an account without one */
  email: string;
  name: string;
  username: string;
}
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
  invalid_credentials: 'That username and secret code don’t match. Check them and try again.',
  invalid_grant: 'That username and secret code don’t match. Check them and try again.',
  email_not_confirmed: 'Confirm your email first: open the link we sent you, then sign in.',
  user_already_exists: 'There’s already an account with that email. Sign in instead.',
  email_exists: 'There’s already an account with that email. Sign in instead.',
  weak_password: 'Pick a longer secret code: at least 4 letters or numbers.',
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

const toUser = (u: RawUser): AccountUser => {
  const meta = u.user_metadata ?? {};
  const email = u.email ?? '';
  const username = typeof meta.username === 'string' ? meta.username : isStandIn(email) ? email.split('@')[0] : '';
  return { id: u.id, email: isStandIn(email) ? '' : email, name: typeof meta.name === 'string' ? meta.name.slice(0, 24) : '', username };
};
function rememberLogin(username: string, email: string) {
  try {
    const m = JSON.parse(lsGet(LOGINS_KEY) || '{}') as Record<string, string>;
    m[cleanUsername(username)] = email.trim();
    lsSet(LOGINS_KEY, JSON.stringify(m));
  } catch { /* fine */ }
}
function knownLogin(username: string): string | null {
  try { return (JSON.parse(lsGet(LOGINS_KEY) || '{}') as Record<string, string>)[cleanUsername(username)] ?? null; } catch { return null; }
}
const toSession = (s: RawSession, now = Date.now()): Session => ({
  access: s.access_token, refresh: s.refresh_token, user: toUser(s.user),
  expiresAt: s.expires_at ? s.expires_at * 1000 : now + (s.expires_in ?? 3600) * 1000,
});

/**
 * Make an account with a username and a secret code you make up, and a chef name (anything you like). The email is
 * optional. Returns a session, or null when an email has to be confirmed first.
 */
export async function signUp(username: string, code: string, name: string, email = ''): Promise<Session | null> {
  const u = cleanUsername(username);
  if (!USERNAME_RE.test(u)) throw new AccountError('Pick a username of 3 to 20 letters or numbers (dots and _ are OK too).', 'username');
  if (code.length < CODE_MIN) throw new AccountError(`Make up a secret code of at least ${CODE_MIN} letters or numbers.`, 'weak_password');
  const password = secretFor(code);
  const real = email.trim();
  let r: RawSession & Partial<RawUser>;
  try {
    r = await call<RawSession & Partial<RawUser>>('/signup' + (real ? comeBack() : ''), { body: { email: real || loginFor(u), password, data: { name: (name.trim() || u).slice(0, 24), username: u } } });
  } catch (e) {
    if (e instanceof AccountError && (e.code === 'user_already_exists' || e.code === 'email_exists')) {
      throw new AccountError(real ? 'There’s already an account with that email. Sign in instead.' : `The username “${u}” is taken. Try another one.`, e.code);
    }
    throw e;
  }
  if (real) rememberLogin(u, real);
  return r.access_token ? toSession(r) : null;
}

/** The shortest secret code you can make up. */
export const CODE_MIN = 4;
/**
 * The secret code you make up is not a real password: it's turned into the login's password here, so a short
 * code like "7777" is fine (the sign-in service wants at least 6 characters) and phones don't offer to fill or
 * save your real passwords.
 */
export const secretFor = (code: string) => 'pp-code:' + code;

/**
 * Where links in our emails (confirm your email, pick a new secret code) bring you back to: the page you're on, on the
 * website; the website from the App Store app. (Supabase only follows it if it's on the project's Redirect URLs list,
 * and uses the Site URL otherwise.)
 */
const comeBack = () => {
  const loc = typeof window !== 'undefined' ? window.location : undefined;
  const here = loc && /^https?:$/.test(loc.protocol) ? loc.origin + loc.pathname : SITE_URL + '/';
  return '?redirect_to=' + encodeURIComponent(here);
};

/** Sign in with your username (or the email you added) and your secret code. */
export async function signIn(who: string, code: string): Promise<Session> {
  const id = who.trim();
  const login = async (email: string) => {
    const tryCode = (password: string) => call<RawSession>('/token?grant_type=password', { body: { email, password } });
    try {
      return toSession(await tryCode(secretFor(code)));
    } catch (e) {
      // accounts made before secret codes used the password as typed
      if (code.length >= 6 && e instanceof AccountError && (e.code === 'invalid_credentials' || e.code === 'invalid_grant')) return toSession(await tryCode(code));
      throw e;
    }
  };
  if (id.includes('@')) return login(id);
  try {
    return await login(loginFor(id));
  } catch (e) {
    const known = knownLogin(id); // an account with an email, made on this device
    if (known && e instanceof AccountError && e.code !== 'network') return login(known);
    throw e;
  }
}

/**
 * Opening the link from a "forgot my code" email brings you back with a sign-in in the address (after #).
 * Takes it (and tidies the address). `recovery` means you came to pick a new secret code.
 */
export async function takeLinkSession(loc: { hash: string; pathname: string; search: string } = window.location): Promise<{ session: Session; recovery: boolean } | null> {
  const h = new URLSearchParams(loc.hash.replace(/^#/, ''));
  const access = h.get('access_token'), refresh = h.get('refresh_token');
  if (!access || !refresh) return null;
  try { window.history.replaceState(null, '', loc.pathname + loc.search); } catch { /* not in a browser */ }
  const user = await call<RawUser>('/user', { method: 'GET', token: access });
  const expiresAt = Number(h.get('expires_at')) || undefined;
  return {
    session: toSession({ access_token: access, refresh_token: refresh, expires_at: expiresAt, expires_in: Number(h.get('expires_in')) || 3600, user }),
    recovery: h.get('type') === 'recovery',
  };
}

/** Pick a new secret code for the signed-in account. */
export async function setNewCode(s: Session, code: string): Promise<void> {
  if (code.length < CODE_MIN) throw new AccountError(`Make up a secret code of at least ${CODE_MIN} letters or numbers.`, 'weak_password');
  await call('/user', { method: 'PUT', token: s.access, body: { password: secretFor(code) } });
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

/** Emails a link to pick a new password: only for accounts that added an email. */
export async function sendReset(who: string): Promise<void> {
  const email = who.includes('@') ? who.trim() : knownLogin(who);
  if (!email) throw new AccountError('Type the email you added to your account. Accounts without an email can’t reset a password, so make a new one if you’ve forgotten it.', 'no_email');
  await call('/recover' + comeBack(), { body: { email } });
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
