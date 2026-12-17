import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SAVE_KEYS, applySave, snapshot } from '../src/lib/account';
import {
  BANK_KEY, absorbOldSavings, bankInterest, deposit, freshBank, getBank, loadBank, moveOldSavings, saveBank, withdraw,
} from '../src/state/coinBank';
import { LIFE_KEY, freshLife, getLife } from '../src/state/townlife';

const DAY = 24 * 3600 * 1000;
let ls: Record<string, string>;
beforeEach(() => {
  ls = {};
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => ls[k] ?? null, setItem: (k: string, v: string) => { ls[k] = String(v); }, removeItem: (k: string) => { delete ls[k]; } } };
});
afterEach(() => { delete (globalThis as { window?: unknown }).window; });

describe('the Golden Coin Bank on this device', () => {
  it('is not part of the account save', () => {
    expect((SAVE_KEYS as readonly string[]).includes(BANK_KEY)).toBe(false);
    saveBank({ ...freshBank(0), coins: 40 });
    expect(BANK_KEY in snapshot().data).toBe(false);
  });

  it('keeps its money when an account game is put on the device, or a new account starts empty', () => {
    ls['pp-shop-wallet'] = '75';
    saveBank({ ...freshBank(0), coins: 40 });
    applySave({ v: 1, at: 1, data: { 'pp-shop-wallet': '3' } }); // another account's game
    expect(ls['pp-shop-wallet']).toBe('3');
    expect(getBank().coins).toBe(40);
    applySave({ v: 1, at: 2, data: {} }); // a brand-new account: everything else is wiped
    expect(ls['pp-shop-wallet']).toBeUndefined();
    expect(getBank().coins).toBe(40);
  });

  it('moves old savings out of the town life once, and not the same copy twice', () => {
    ls[LIFE_KEY] = JSON.stringify({ ...freshLife(0), savings: 30, interestAt: 7 });
    expect(absorbOldSavings(10)).toBe(30);
    expect(getBank().coins).toBe(30);
    expect(getBank().interestAt).toBe(7);
    expect(getLife().savings).toBe(0);
    expect(absorbOldSavings(10)).toBe(0); // nothing left to move
    // the account's old copy of the same savings comes back onto the device: not counted again
    ls[LIFE_KEY] = JSON.stringify({ ...freshLife(0), savings: 30, interestAt: 7 });
    expect(absorbOldSavings(10)).toBe(0);
    expect(getBank().coins).toBe(30);
    expect(getLife().savings).toBe(0);
    // other savings (another account's, say) are added
    ls[LIFE_KEY] = JSON.stringify({ ...freshLife(0), savings: 12.5, interestAt: 99 });
    expect(absorbOldSavings(10)).toBe(12.5);
    expect(getBank().coins).toBe(42.5);
  });

  it('puts in, takes out no more than there is, and adds daily interest', () => {
    let b = deposit(freshBank(0), 100);
    const w = withdraw(b, 150);
    expect(w.out).toBe(100);
    expect(w.b.coins).toBe(0);
    expect(withdraw(b, -5).out).toBe(0);
    expect(bankInterest(b, DAY / 2).gained).toBe(0);
    const i = bankInterest(b, 2 * DAY + 5);
    expect(i.gained).toBeCloseTo(4.04, 2);
    expect(i.b.interestAt).toBe(2 * DAY);
    b = moveOldSavings(null, 0, 0, 5).b;
    expect(b.coins).toBe(0);
  });

  it('reads a broken bank safely', () => {
    expect(loadBank('nope', 5)).toBeNull();
    expect(loadBank(null, 5)).toBeNull();
    expect(loadBank(JSON.stringify({ coins: -4, interestAt: 'x', moved: [1, 'a'] }), 5)).toEqual({ v: 1, coins: 0, interestAt: 5, moved: ['a'] });
  });
});
