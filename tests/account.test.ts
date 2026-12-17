import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SAVE_KEYS, isFresh, loginFor, readSave, secretFor, setFetch, snapshot, takeLinkSession, type GameSave } from '../src/lib/account';
import { AccountStore } from '../src/state/account';

/** A fake browser storage, and a fake sign-in server keeping one account's metadata. */
let ls: Record<string, string>;
interface Srv { users: Record<string, { pw: string; meta: Record<string, unknown>; confirmed: boolean }>; calls: string[]; redirects: string[]; down: boolean; confirm: boolean }
let srv: Srv;

function fakeServer() {
  setFetch(async (url, init) => {
    const full = String(url).replace(/^.*\/auth\/v1/, '');
    const back = /[?&]redirect_to=([^&]*)/.exec(full);
    if (back) srv.redirects.push(decodeURIComponent(back[1]));
    const path = full.replace(/\?redirect_to=[^&]*$/, '');
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    srv.calls.push(`${init?.method ?? 'GET'} ${path}`);
    if (srv.down) throw new TypeError('Failed to fetch');
    const json = (status: number, x: unknown) => new Response(JSON.stringify(x), { status });
    const session = (email: string) => ({ access_token: 'tok-' + email, refresh_token: 'ref-' + email, expires_in: 3600, user: { id: 'u-' + email, email, user_metadata: srv.users[email].meta } });
    const who = String((init?.headers as Record<string, string>)?.Authorization ?? '').replace('Bearer tok-', '');
    if (path === '/signup') {
      if (srv.users[body.email]) return json(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' });
      srv.users[body.email] = { pw: body.password, meta: { ...body.data }, confirmed: !srv.confirm };
      return srv.confirm ? json(200, { id: 'u-' + body.email, email: body.email }) : json(200, session(body.email));
    }
    if (path === '/token?grant_type=password') {
      const u = srv.users[body.email];
      if (!u || u.pw !== body.password) return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      if (!u.confirmed) return json(400, { code: 400, error_code: 'email_not_confirmed', msg: 'Email not confirmed' });
      return json(200, session(body.email));
    }
    if (path === '/user' && (init?.method ?? 'GET') === 'GET') return json(200, session(who).user);
    if (path === '/user' && init?.method === 'PUT') { if (body.password) srv.users[who].pw = body.password; Object.assign(srv.users[who].meta, body.data ?? {}); return json(200, session(who).user); }
    if (path === '/logout') return new Response(null, { status: 204 });
    return json(404, { msg: 'nope' });
  });
}

beforeEach(() => {
  ls = {};
  (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => ls[k] ?? null, setItem: (k: string, v: string) => { ls[k] = String(v); }, removeItem: (k: string) => { delete ls[k]; } } };
  srv = { users: {}, calls: [], redirects: [], down: false, confirm: false };
  fakeServer();
});
afterEach(() => { delete (globalThis as { window?: unknown }).window; });

const play = (day: number, money: number) => { ls['pp-shop-day'] = String(day); ls['pp-shop-wallet'] = String(money); ls['pp-shop-earned'] = String(money); ls['pp-profile'] = JSON.stringify({ rep: day * 3, reviews: [] }); };
const newStore = () => { const a = new AccountStore(); let reloads = 0; a.reload = () => { reloads++; }; return { a, reloads: () => reloads }; };

describe('game saves', () => {
  it('snapshots only the game keys and reads them back safely', () => {
    play(4, 120);
    ls['pp-account'] = 'secret';
    ls['something-else'] = 'x';
    const s = snapshot(5);
    expect(Object.keys(s.data).every((k) => (SAVE_KEYS as readonly string[]).includes(k))).toBe(true);
    expect(s.data['pp-shop-day']).toBe('4');
    expect(readSave({ v: 1, at: 1, data: { 'pp-shop-day': '9', evil: 'x', 'pp-profile': 5 } })).toEqual({ v: 1, at: 1, data: { 'pp-shop-day': '9' } });
    expect(readSave({ v: 2 })).toBeNull();
    expect(isFresh(snapshot())).toBe(false);
    ls = {};
    expect(isFresh(snapshot())).toBe(true);
  });

  it('trims old reviews when the save would be too big', () => {
    play(2, 10);
    ls['pp-profile'] = JSON.stringify({ rep: 6, reviews: Array.from({ length: 200 }, (_, i) => ({ text: 'Lovely pizza, would come again! '.repeat(3), i })) });
    const s = snapshot();
    expect(JSON.stringify(s).length).toBeLessThanOrEqual(14_000);
    expect(JSON.parse(s.data['pp-profile']).rep).toBe(6);
  });
});

describe('accounts', () => {
  it('starting offline never overwrites a newer game saved from another device', async () => {
    play(5, 300);
    const first = newStore();
    await first.a.signUp('kim', 'pizza123', 'Kim');
    // meanwhile another phone plays on and saves day 9 to the account
    const meta = srv.users[loginFor('kim')].meta;
    meta.pp_save = { ...(meta.pp_save as GameSave), at: Date.now() + 1000, data: { ...(meta.pp_save as GameSave).data, 'pp-shop-day': '9' } };

    // this device opens the game with no connection and keeps playing
    srv.down = true;
    const { a } = newStore();
    a.start();
    await new Promise((r) => setTimeout(r, 0));
    expect(a.state.session?.user.username).toBe('kim');
    play(6, 340);
    await a.save(true);
    expect((meta.pp_save as GameSave).data['pp-shop-day']).toBe('9');

    // back online: the first save compares the games and asks, instead of overwriting day 9
    srv.down = false;
    await a.save();
    a.stop();
    expect((meta.pp_save as GameSave).data['pp-shop-day']).toBe('9');
    expect(a.state.choose?.cloud.data['pp-shop-day']).toBe('9');
    expect(a.state.choose?.local.data['pp-shop-day']).toBe('6');
  });

  it('a new account takes this device’s game, and another device picks it up', async () => {
    play(5, 300);
    const { a } = newStore();
    await a.signUp('sam', 'pizza123', 'Sam');
    expect(a.state.session?.user.name).toBe('Sam');
    expect(a.state.sync).toBe('saved');
    const cloud = srv.users[loginFor('sam')].meta.pp_save as GameSave;
    expect(cloud.data['pp-shop-day']).toBe('5');

    // a second, brand-new device: signs in and carries on from the account
    ls = {};
    const b = newStore();
    await b.a.signIn('Sam', 'pizza123');
    expect(b.reloads()).toBe(1);
    expect(ls['pp-shop-day']).toBe('5');
    expect(ls['pp-shop-wallet']).toBe('300');
  });

  it('asks which game to keep when both have one', async () => {
    play(5, 300);
    const { a } = newStore();
    await a.signUp('sam', 'pizza123', 'Sam');
    ls = {};
    play(2, 40); // another device with its own game
    const b = newStore();
    await b.a.signIn('Sam', 'pizza123');
    expect(b.a.state.choose?.cloud.data['pp-shop-day']).toBe('5');
    expect(b.a.state.choose?.local.data['pp-shop-day']).toBe('2');
    b.a.keepLocal();
    await new Promise((r) => setTimeout(r, 0));
    expect((srv.users[loginFor('sam')].meta.pp_save as GameSave).data['pp-shop-day']).toBe('2');
  });

  it('the character you choose while signing in wins over the account’s, and is saved to it', async () => {
    const OLD = JSON.stringify({ skin: '#F6D3B3', hair: '#2B2118', hairStyle: 0, shirt: '#C42F20', coat: '#FFFFFF' });
    const NEW = JSON.stringify({ skin: '#7A4B2C', hair: '#B23A2A', hairStyle: 3, shirt: '#7A4FB5', coat: '#FFFFFF' });
    play(5, 300);
    ls['pp-mp-look'] = OLD;
    const { a } = newStore();
    await a.signUp('sam', 'pizza123', 'Sam');
    const cloud = () => (srv.users[loginFor('sam')].meta.pp_save as GameSave).data;
    expect(cloud()['pp-mp-look']).toBe(OLD);

    // wrong code: nothing changes
    ls = {};
    const x = newStore();
    await x.a.signIn('sam', 'nope', { 'pp-mp-look': NEW });
    expect(x.a.state.error).not.toBe('');
    expect(ls['pp-mp-look']).toBeUndefined();

    // a brand-new device: the account's game comes over, with the character picked here
    const b = newStore();
    await b.a.signIn('sam', 'pizza123', { 'pp-mp-look': NEW });
    expect(b.reloads()).toBe(1);
    expect(ls['pp-shop-day']).toBe('5');
    expect(ls['pp-mp-look']).toBe(NEW);
    await b.a.save(); // after the reload, the next save takes it to the account
    expect(cloud()['pp-mp-look']).toBe(NEW);

    // the same game on both: saved to the account straight away
    const OTHER = JSON.stringify({ skin: '#C68A5E', hair: '#D9A84A', hairStyle: 1, shirt: '#2F8F46', coat: '#FFFFFF' });
    const c = newStore();
    await c.a.signIn('sam', 'pizza123', { 'pp-mp-look': OTHER });
    expect(c.reloads()).toBe(0);
    expect(cloud()['pp-mp-look']).toBe(OTHER);

    // both have a game: kept whichever you choose
    ls = {};
    play(2, 40);
    const d = newStore();
    await d.a.signIn('sam', 'pizza123', { 'pp-mp-look': NEW });
    expect(d.a.state.choose).toBeTruthy();
    expect(ls['pp-mp-look']).toBeUndefined(); // not until you answer
    d.a.useCloud();
    expect(ls['pp-shop-day']).toBe('5');
    expect(ls['pp-mp-look']).toBe(NEW);
  });

  it('saves only when something changed', async () => {
    play(3, 50);
    const { a } = newStore();
    await a.signUp('sam', 'pizza123', '');
    const puts = () => srv.calls.filter((c) => c.startsWith('PUT')).length;
    const before = puts();
    await a.save();
    expect(puts()).toBe(before);
    ls['pp-shop-wallet'] = '75';
    await a.save();
    expect(puts()).toBe(before + 1);
  });

  it('explains what went wrong, in plain words', async () => {
    const { a } = newStore();
    await a.signIn('nobody', 'x');
    expect(a.state.error).toMatch(/don’t match/);
    expect(a.state.session).toBeNull();
    srv.confirm = true;
    await a.signUp('neo', 'pizza123', 'Neo', 'new@example.com');
    expect(a.state.note).toMatch(/confirm your email/);
    // the link in that email brings you back to the game
    expect(srv.redirects[srv.redirects.length - 1]).toMatch(/^https?:\/\//);
    await a.signIn('new@example.com', 'pizza123');
    expect(a.state.error).toMatch(/Confirm your email/);
    srv.down = true;
    await a.signIn('new@example.com', 'pizza123');
    expect(a.state.error).toMatch(/keep playing/);
  });

  it('makes accounts with just a username (no real name or email needed)', async () => {
    const { a } = newStore();
    await a.signUp('@Pizza_Wizard7', 'secret1', '');
    expect(a.state.error).toBe('');
    expect(a.state.session?.user.username).toBe('pizza_wizard7');
    expect(a.state.session?.user.email).toBe(''); // the stand-in login address is never shown as an email
    expect(a.state.session?.user.name).toBe('pizza_wizard7');
    expect(Object.keys(srv.users)).toEqual(['pizza_wizard7@players.pizzeria-pool.vercel.app']);
    await a.signOut();
    // the same username can't be taken twice
    const b = newStore();
    await b.a.signUp('pizza_wizard7', 'other99', 'Copycat');
    expect(b.a.state.error).toMatch(/username “pizza_wizard7” is taken/);
    // usernames must look like usernames
    await b.a.signUp('no spaces!', 'other99', '');
    expect(b.a.state.error).toMatch(/3 to 20 letters/);
    // signing in again with the username
    await b.a.signIn('Pizza_Wizard7', 'secret1');
    expect(b.a.state.session?.user.username).toBe('pizza_wizard7');
  });

  it('an account with an email signs in with the email, or the username on the device that made it', async () => {
    const { a } = newStore();
    await a.signUp('chefmo', 'secret1', 'Mo', 'mo@example.com');
    expect(srv.users['mo@example.com'].meta.username).toBe('chefmo');
    expect(a.state.session?.user.email).toBe('mo@example.com');
    await a.signOut();
    await a.signIn('chefmo', 'secret1'); // this device remembers which email goes with the username
    expect(a.state.session?.user.username).toBe('chefmo');
    await a.signOut();
    await a.signIn('mo@example.com', 'secret1');
    expect(a.state.session?.user.username).toBe('chefmo');
    // password reset only for accounts with an email
    await a.signOut();
    await a.resetPassword('nobody-here');
    expect(a.state.error).toMatch(/can’t reset a password/);
  });

  it('signs out and deletes the saved game, keeping the game on this device', async () => {
    play(5, 300);
    const { a } = newStore();
    await a.signUp('sam', 'pizza123', 'Sam');
    await a.deleteAccount();
    expect(srv.users[loginFor('sam')].meta.pp_save).toBeNull();
    expect(a.state.session).toBeNull();
    expect(ls['pp-account']).toBeUndefined();
    expect(ls['pp-shop-day']).toBe('5');
  });

  it('uses a made-up secret code, never a real password: short codes work and phones see no password', async () => {
    const { a } = newStore();
    await a.signUp('tiny', '7777', 'Tiny');
    expect(a.state.error).toBe('');
    expect(srv.users[loginFor('tiny')].pw).toBe(secretFor('7777'));
    expect(srv.users[loginFor('tiny')].pw).not.toBe('7777');
    await a.signOut();
    await a.signIn('tiny', '7777');
    expect(a.state.session?.user.username).toBe('tiny');
    await a.signOut();
    await a.signUp('tinier', '12', 'Tinier');
    expect(a.state.error).toMatch(/at least 4/);
  });

  it('accounts made before secret codes still sign in with what they typed', async () => {
    srv.users[loginFor('oldie')] = { pw: 'oldpassword', meta: { username: 'oldie', name: 'Old' }, confirmed: true };
    const { a } = newStore();
    await a.signIn('oldie', 'oldpassword');
    expect(a.state.session?.user.username).toBe('oldie');
  });

  it('a "forgot my code" email link signs you in and lets you make a new code', async () => {
    srv.users['mo@example.com'] = { pw: secretFor('lost'), meta: { username: 'chefmo', name: 'Mo' }, confirmed: true };
    const got = await takeLinkSession({ hash: '#access_token=tok-mo@example.com&refresh_token=r1&expires_in=3600&type=recovery', pathname: '/', search: '' });
    expect(got?.recovery).toBe(true);
    expect(got?.session.user.username).toBe('chefmo');
    expect(await takeLinkSession({ hash: '#pizza=abc', pathname: '/', search: '' })).toBeNull();
    const { a } = newStore();
    a.state = { ...a.state, session: got!.session, newCode: true };
    await a.pickNewCode('found');
    expect(a.state.newCode).toBe(false);
    expect(srv.users['mo@example.com'].pw).toBe(secretFor('found'));
  });
});
