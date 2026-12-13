import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HOUSES } from '../src/game/drive';
import { SAVE_KEYS } from '../src/lib/account';
import { account } from '../src/state/account';
import { getMyHouse, MY_HOUSE_KEY, rememberHouseForAccount, resetHouseForTests, setMyHouse } from '../src/state/house';

let ls: Record<string, string> = {};
const signIn = (on: boolean) => {
  account.state = { ...account.state, session: on ? { access: 'a', refresh: 'r', expiresAt: Date.now() + 1e6, user: { id: 'u', email: '', name: '', username: 'chef' } } : null };
};

beforeEach(() => {
  ls = {};
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => ls[k] ?? null, setItem: (k: string, v: string) => { ls[k] = String(v); }, removeItem: (k: string) => { delete ls[k]; } } };
  signIn(false);
  resetHouseForTests();
});
afterEach(() => { signIn(false); delete (globalThis as { window?: unknown }).window; });

describe('your house', () => {
  const a = HOUSES[3].id, b = HOUSES[7].id;

  it('not signed in: you choose it each visit, and it isn’t kept on the device', () => {
    expect(getMyHouse()).toBe('');
    setMyHouse(a);
    expect(getMyHouse()).toBe(a);
    expect(ls[MY_HOUSE_KEY]).toBeUndefined();
    resetHouseForTests(); // the game was closed and opened again
    expect(getMyHouse()).toBe('');
  });

  it('signed in: it’s saved with your account', () => {
    expect(SAVE_KEYS).toContain(MY_HOUSE_KEY);
    signIn(true);
    expect(getMyHouse()).toBe('');
    setMyHouse(b);
    expect(ls[MY_HOUSE_KEY]).toBe(b);
    resetHouseForTests();
    expect(getMyHouse()).toBe(b);
    signIn(false);
    expect(getMyHouse()).toBe(''); // signed out: choose again
  });

  it('a new account keeps the house picked on the sign-up form', () => {
    rememberHouseForAccount(a);
    signIn(true);
    expect(getMyHouse()).toBe(a);
  });

  it('ignores houses that aren’t in town', () => {
    setMyHouse('h-nowhere');
    expect(getMyHouse()).toBe('');
    signIn(true);
    ls[MY_HOUSE_KEY] = 'h-gone';
    expect(getMyHouse()).toBe('');
    // a house saved from before the town was rebuilt: you're asked to choose again
    ls[MY_HOUSE_KEY] = '14-basil-lane';
    expect(getMyHouse()).toBe('');
  });
});
