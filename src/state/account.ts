// Your (optional) account on this device: signing in and out, and keeping the game saved to it. The game never
// waits for any of this: it all happens on the side, and if the server can't be reached you just keep playing.
import { useSyncExternalStore } from 'react';
import {
  AccountError, applySave, changedSinceSync, fetchAccount, isFresh, loadSession, markSynced, pushSave, refreshSession,
  sendReset, setNewCode, signIn, signOutRemote, signUp, snapshot, storeSession, takeLinkSession, type GameSave, type Session,
} from '../lib/account';
import { lsSet } from '../lib/storage';

export interface AccountState {
  session: Session | null;
  /** a sign-in step is running */
  busy: boolean;
  error: string;
  /** a message after signing up (check your email) or asking for a new password */
  note: string;
  /** offline: no connection, so saving waits until you're back online */
  sync: 'idle' | 'saving' | 'saved' | 'error' | 'offline';
  savedAt: number;
  /** this device and the account both have a game: which one to keep? */
  choose: { cloud: GameSave; local: GameSave } | null;
  /** you came back from a "forgot my code" email: pick a new secret code */
  newCode: boolean;
}

const AUTOSAVE_MS = 45_000;
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

export class AccountStore {
  state: AccountState = { session: null, busy: false, error: '', note: '', sync: 'idle', savedAt: 0, choose: null, newCode: false };
  private subs = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private started = false;
  /** this device's game has been compared with the account's since signing in (needs a connection) */
  private checked = false;
  /** reloads the page so the game picks up a save (tests replace it) */
  reload: () => void = () => window.location.reload();

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  get = () => this.state;
  private set(patch: Partial<AccountState>) {
    this.state = { ...this.state, ...patch };
    for (const f of this.subs) f();
  }

  /** Picks up a sign-in from last time and starts saving in the background. */
  start() {
    if (this.started) return;
    this.started = true;
    const s = loadSession();
    if (s) { this.set({ session: s }); void this.afterSignIn(s, false); }
    if (typeof window !== 'undefined' && window.location?.hash.includes('access_token=')) void this.takeLink();
    this.timer = setInterval(() => { void this.save(); }, AUTOSAVE_MS);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void this.save(false, true); });
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('online', () => { if (this.state.sync === 'offline') this.set({ sync: 'idle' }); void this.save(); });
      window.addEventListener('offline', () => { if (this.state.session) this.set({ sync: 'offline' }); });
    }
  }
  stop() { clearInterval(this.timer); this.started = false; }

  /** A session that is good for a while longer (refreshed if it's about to run out). */
  private async fresh(): Promise<Session | null> {
    const s = this.state.session;
    if (!s) return null;
    if (s.expiresAt - Date.now() > 60_000) return s;
    try {
      const n = await refreshSession(s);
      storeSession(n);
      this.set({ session: n });
      return n;
    } catch (e) {
      if (e instanceof AccountError && e.code !== 'network') this.forget(); // the sign-in ran out: signed out
      return null;
    }
  }

  private forget() {
    this.checked = false;
    this.keep = null;
    storeSession(null);
    this.set({ session: null, sync: 'idle', choose: null });
  }

  private async run(f: () => Promise<void>) {
    this.set({ busy: true, error: '', note: '' });
    try { await f(); } catch (e) {
      this.set({ error: e instanceof AccountError ? e.message : 'Something went wrong. Try again in a moment.' });
    } finally { this.set({ busy: false }); }
  }

  /**
   * Things you chose while signing in (your character, say: { 'pp-mp-look': … }). They win over the account's saved
   * game, which otherwise replaces this device's: they're put back after it and saved to the account.
   */
  private keep: Record<string, string> | null = null;
  private putKept(): boolean {
    const k = this.keep;
    if (!k) return false;
    this.keep = null;
    for (const [key, v] of Object.entries(k)) lsSet(key, v);
    return true;
  }

  signIn = (email: string, password: string, keep?: Record<string, string>) => this.run(async () => {
    const s = await signIn(email, password);
    storeSession(s);
    this.set({ session: s });
    this.keep = keep && Object.keys(keep).length ? keep : null;
    await this.afterSignIn(s, true);
    // no "which game?" question waiting: put them back now (else when you answer it)
    if (!this.state.choose && this.putKept()) await this.save(true);
  });

  /** A new account: a username and a secret code you make up, a chef name, and an email only if you want one. */
  signUp = (username: string, password: string, name: string, email = '') => this.run(async () => {
    const s = await signUp(username, password, name, email);
    if (!s) {
      this.set({ note: email.trim() ? `Nearly there! We sent a link to ${email.trim()}. Open it to confirm your email, then sign in here.` : 'Your account was made, but the game’s server wants it confirmed first. Ask whoever runs the game to turn off email confirmation.' });
      return;
    }
    storeSession(s);
    this.set({ session: s });
    await this.afterSignIn(s, true);
  });

  resetPassword = (email: string) => this.run(async () => {
    await sendReset(email);
    this.set({ note: `If there's an account for ${email.trim()}, we sent it a link to make a new secret code.` });
  });

  /** Signs in from an email link; a "forgot my code" link then asks for a new secret code. */
  private async takeLink() {
    try {
      const got = await takeLinkSession();
      if (!got) return;
      storeSession(got.session);
      this.set({ session: got.session, newCode: got.recovery });
      await this.afterSignIn(got.session, true);
    } catch { /* an old or broken link: carry on signed out */ }
  }

  /** Saves the new secret code you picked after a "forgot my code" email. */
  pickNewCode = (code: string) => this.run(async () => {
    const s = await this.fresh();
    if (!s) throw new AccountError('Your link ran out. Ask for a new one.', 'expired');
    await setNewCode(s, code);
    this.set({ newCode: false, note: 'Your new secret code is saved. Use it next time you sign in.' });
  });
  skipNewCode = () => this.set({ newCode: false });

  /** Joins this device's game with the account's. */
  private async afterSignIn(s: Session, fresh: boolean): Promise<void> {
    let acc;
    try { acc = await fetchAccount(s); } catch (e) {
      if (e instanceof AccountError && e.code === '401') { const n = await this.fresh(); if (n) return this.afterSignIn(n, fresh); }
      if (this.state.session && isOffline()) this.set({ sync: 'offline' });
      return; // offline: compare again on the next save
    }
    this.checked = true;
    const session = { ...s, user: acc.user };
    storeSession(session);
    this.set({ session });
    const local = snapshot();
    if (!acc.save) { await this.save(true); return; } // a new account: it gets this device's game
    if (JSON.stringify(acc.save.data) === JSON.stringify(local.data)) { markSynced(local); this.set({ sync: 'saved', savedAt: acc.save.at }); return; }
    if (isFresh(local)) { this.useSave(acc.save); return; } // nothing here yet: carry on from the account
    if (!fresh && !changedSinceSync(acc.save)) {
      // this device moved on since it last synced and the account didn't: just save
      await this.save(true);
      return;
    }
    this.set({ choose: { cloud: acc.save, local } });
  }

  private useSave(save: GameSave) {
    applySave(save);
    this.putKept(); // differs from the account's game now, so it's saved after the reload
    this.set({ choose: null, sync: 'saved', savedAt: save.at });
    this.reload();
  }

  /** Keep the account's game (this device's is replaced). */
  useCloud = () => { if (this.state.choose) this.useSave(this.state.choose.cloud); };
  /** Keep this device's game (the account's is replaced). */
  keepLocal = () => { this.set({ choose: null }); this.putKept(); void this.save(true); };

  /** Saves the game to the account if it changed (or always with `force`). */
  save = async (force = false, keepalive = false) => {
    if (!this.state.session || this.state.choose || this.state.sync === 'saving') return;
    if (isOffline()) { this.set({ sync: 'offline' }); return; }
    // Started offline? Then compare with the account first, so a newer game saved from another device isn't overwritten.
    if (!this.checked) {
      const s = await this.fresh();
      if (s) await this.afterSignIn(s, false);
      return;
    }
    const snap = snapshot();
    if (!force && !changedSinceSync(snap)) return;
    const s = await this.fresh();
    if (!s) return;
    this.set({ sync: 'saving' });
    try {
      await pushSave(s, snap, keepalive);
      markSynced(snap);
      this.set({ sync: 'saved', savedAt: snap.at });
    } catch {
      this.set({ sync: isOffline() ? 'offline' : 'error' });
    }
  };

  /** Signs out on this device. Your game stays here too. */
  signOut = async () => {
    const s = this.state.session;
    await this.save();
    this.forget();
    if (s) void signOutRemote(s);
  };

  /** Deletes the game saved in the account and signs out. (Removing the login itself is done on request.) */
  deleteAccount = () => this.run(async () => {
    const s = await this.fresh();
    if (!s) throw new AccountError('Can’t reach the sign-in server. Try again when you’re online.', 'network');
    await pushSave(s, null);
    void signOutRemote(s);
    this.forget();
    this.set({ note: 'Your saved game was deleted from the account and you’re signed out. Your game on this device is still here.' });
  });

  clearMessages = () => this.set({ error: '', note: '' });
}

export const account = new AccountStore();

export function useAccount(): AccountState {
  return useSyncExternalStore(account.subscribe, account.get, account.get);
}
