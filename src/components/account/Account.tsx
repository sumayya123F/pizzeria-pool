// The optional account: a button on the title screen, the sign-in dialog, and the "which game do you want to
// keep?" question when this device and the account both have one. Nothing here ever stops you playing.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { HousePickerDialog } from '../room/HousePicker';
import { HOUSE_BY } from '../../game/drive';
import { getMyHouse, rememberHouseForAccount, useMyHouse } from '../../state/house';
import { CODE_MIN, cleanUsername, describeSave, USERNAME_RE, type GameSave } from '../../lib/account';
import { fmt } from '../../lib/svg';
import { levelOf } from '../../game/kitchen';
import { account, useAccount } from '../../state/account';
import { trapFocus } from '../checkout/ReviewDialog';
import { LOOK_KEY, LookPicker, lookFor, randomLooks, readLooks, saveLooks, type MyLooks } from '../mp/LookPicker';
import { CustomerBody } from '../shop/Customer';
import LookPreview3D from '../mp/LookPreview3D';
import { lsGet } from '../../lib/storage';
import './account.css';
import { SITE_URL } from '../../lib/site';

const WEBSITE_URL = SITE_URL;

const ago = (t: number) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  return s < 45 ? 'just now' : s < 90 ? 'a minute ago' : s < 3600 ? `${Math.round(s / 60)} minutes ago` : s < 7200 ? 'an hour ago' : `${Math.round(s / 3600)} hours ago`;
};

/** The title-screen button: "Sign in" (optional), or your name and whether your game is saved. */
export function AccountButton({ className = 'btn btn-soft btn-sm' }: { className?: string }) {
  const a = useAccount();
  const [open, setOpen] = useState(false);
  useEffect(() => { account.start(); }, []);
  const label = a.session ? `${a.session.user.name || a.session.user.username || a.session.user.email.split('@')[0]}${a.sync === 'saving' ? ' · saving…' : a.sync === 'saved' ? ' · saved' : a.sync === 'offline' ? ' · offline' : ''}` : 'Sign in';
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">{label}</button>
      {open && <AccountDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function Dialog({ title, onClose, children, label }: { title: string; onClose?: () => void; children: ReactNode; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLElement>('input, button.btn-primary, button')?.focus(); }, []);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, () => onClose?.());
  return (
    <div className="dlg-bd" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="dlg acc-dlg" role="dialog" aria-modal="true" aria-labelledby="acc-h" onKeyDown={onKey} ref={box}>
        <div className="dlg-h">
          <div>
            <p className="eyebrow">{label}</p>
            <h2 id="acc-h">{title}</h2>
          </div>
          {onClose && <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>✕ Close</button>}
        </div>
        <div className="acc-body">{children}</div>
      </div>
    </div>
  );
}

export function AccountDialog({ onClose }: { onClose: () => void }) {
  const a = useAccount();
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [who, setWho] = useState(''); // username (or email) to sign in with
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [uErr, setUErr] = useState('');
  const [house, setHouse] = useState(getMyHouse);
  const [hErr, setHErr] = useState('');
  const myHouse = HOUSE_BY[useMyHouse()];
  const [moving, setMoving] = useState(false);
  const [sure, setSure] = useState(false);
  // your character (optional): the one on this device to start with; nothing changes unless you pick something
  const [looks, setLooks] = useState<MyLooks>(() => readLooks(lsGet(LOOK_KEY)) ?? randomLooks());
  const [lookOpen, setLookOpen] = useState(false);
  const [lookPicked, setLookPicked] = useState(false);
  useEffect(() => () => account.clearMessages(), []);
  const pick = (m: typeof mode) => { setMode(m); account.clearMessages(); };

  if (a.session) {
    const u = a.session.user;
    return (
      <Dialog title={u.name ? `Hi, ${u.name}!` : 'You’re signed in'} label="Your account" onClose={onClose}>
        <p className="acc-who">Signed in as <strong>{u.username ? '@' + u.username : u.email}</strong>{u.username && u.email ? <> · {u.email}</> : null}</p>
        <p className={'acc-sync st-' + a.sync} role="status">
          {a.sync === 'saving' ? 'Saving your game…' : a.sync === 'saved' ? `Your game is saved to your account (${ago(a.savedAt)}).`
            : a.sync === 'offline' ? 'You’re offline. Keep playing: your game is safe on this device and saves to your account when you’re back online.'
            : a.sync === 'error' ? 'Couldn’t save just now. We’ll try again soon. Your game is safe on this device.' : 'Your game saves to your account by itself as you play.'}
        </p>
        <p className="acc-home">{myHouse ? <>Your house: <strong>{myHouse.label}</strong></> : 'You haven’t chosen your house yet.'}{' '}
          {myHouse ? 'To move, buy a new house in Homes on your phone.' : <button type="button" className="acc-link" onClick={() => setMoving(true)}>Choose your house (your first one is free)</button>}
        </p>
        {moving && !myHouse && <HousePickerDialog onClose={() => setMoving(false)} onDone={() => setMoving(false)} />}
        <p className="muted">Sign in with the same username and secret code on another phone or computer to carry on from where you are.</p>
        {a.error && <p className="acc-err" role="alert">{a.error}</p>}
        <div className="acc-actions">
          <button type="button" className="btn btn-primary" onClick={() => void account.save(true)} disabled={a.sync === 'saving'}>Save now</button>
          <button type="button" className="btn btn-soft" onClick={() => { void account.signOut(); }}>Sign out</button>
        </div>
        <details className="acc-danger" open={sure} onToggle={(e) => setSure((e.target as HTMLDetailsElement).open)}>
          <summary>Delete my account</summary>
          <p>This deletes the game saved in your account and signs you out. Your game on this device stays. To have your username and login removed too, contact us from the <a href={`${WEBSITE_URL}/support.html`} target="_blank" rel="noopener">Help page</a>.</p>
          <button type="button" className="btn btn-ghost acc-del" onClick={() => void account.deleteAccount()} disabled={a.busy}>Delete my saved game and sign out</button>
        </details>
      </Dialog>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'in') void account.signIn(who, password, lookPicked ? { [LOOK_KEY]: JSON.stringify(looks) } : undefined);
    else if (mode === 'up') {
      if (!USERNAME_RE.test(cleanUsername(username))) { setUErr('Use 3 to 20 letters or numbers (dots and _ are OK too).'); return; }
      if (!house) { setHErr('Choose your house first: it’s free.'); document.getElementById('acc-house')?.scrollIntoView({ block: 'center' }); return; }
      rememberHouseForAccount(house);
      if (lookPicked) saveLooks(looks);
      void account.signUp(username, password, name, email);
    } else void account.resetPassword(email);
  };
  return (
    <Dialog title={mode === 'up' ? 'Make an account' : mode === 'reset' ? 'Forgot your secret code?' : 'Sign in'} label="Optional" onClose={onClose}>
      <p className="acc-why">
        You don’t need an account to play. An account keeps your shop, money and progress safe, so you can carry on on another device. Just make up a username and a secret code: no real name, email or password needed.
      </p>
      {mode !== 'reset' && (
        <div className="acc-tabs" role="tablist" aria-label="Sign in or make an account">
          <button type="button" role="tab" aria-selected={mode === 'in'} className={'chip' + (mode === 'in' ? ' on' : '')} onClick={() => pick('in')}>I have an account</button>
          <button type="button" role="tab" aria-selected={mode === 'up'} className={'chip' + (mode === 'up' ? ' on' : '')} onClick={() => pick('up')}>I’m new here</button>
        </div>
      )}
      {/* autoComplete off everywhere: phones mustn't offer (or ask your passcode for) your real logins here */}
      <form className="acc-form" onSubmit={submit} autoComplete="off">
        {mode === 'up' && (
          <label className="acc-field">
            <span>Pick a username</span>
            <input className="input" required value={username} onChange={(e) => { setUsername(e.target.value); setUErr(''); }} maxLength={21} name="pp-chef-handle" autoComplete="off" autoCorrect="off" data-1p-ignore data-lpignore="true" autoCapitalize="none" spellCheck={false} placeholder="e.g. pizzawizard7" aria-describedby="acc-u-hint" />
            <small id="acc-u-hint" className={uErr ? 'acc-bad' : 'muted'}>{uErr || 'Anything you like, it doesn’t have to be your real name.'}</small>
          </label>
        )}
        {mode === 'in' && (
          <label className="acc-field">
            <span>Username</span>
            <input className="input" required value={who} onChange={(e) => setWho(e.target.value)} name="pp-chef-handle" autoComplete="off" autoCorrect="off" data-1p-ignore data-lpignore="true" autoCapitalize="none" spellCheck={false} placeholder="Your username (or the email you added)" />
          </label>
        )}
        {mode !== 'reset' && (
          <label className="acc-field">
            <span>{mode === 'up' ? 'Make up a secret code' : 'Your secret code'}</span>
            <SecretCode value={password} onChange={setPassword} hint={mode === 'up' ? 'Any 4 or more letters or numbers, like 7777 or pizza. Not a real password!' : ''} />
          </label>
        )}
        {mode === 'up' && (
          <>
            <label className="acc-field">
              <span>Chef name <small className="muted">(optional)</small></span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="off" placeholder="What friends see, e.g. Chef Pepper" />
            </label>
            <label className="acc-field">
              <span>Email <small className="muted">(optional)</small></span>
              <input className="input" type="text" value={email} onChange={(e) => setEmail(e.target.value)} name="pp-reset-mail" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} data-1p-ignore data-lpignore="true" inputMode="email" placeholder="Only if you forget your code" />
            </label>
            <fieldset className="acc-field acc-house" id="acc-house">
              <legend>Choose your house</legend>
              <p className="muted">Your room is in your house in town. It’s saved with your account.{house ? '' : ' Your first house is free!'}</p>
              <div className="acc-house-pick">
                {house ? <span>Your house: <strong>{HOUSE_BY[house]?.label}</strong></span> : <button type="button" className="btn btn-soft" onClick={() => setMoving(true)}>Choose your house</button>}
              </div>
              {moving && !house && <HousePickerDialog onClose={() => setMoving(false)} onDone={(h) => { setMoving(false); setHouse(h); setHErr(''); }} />}
              {hErr && <p className="acc-err" role="alert">{hErr}</p>}
            </fieldset>
          </>
        )}
        {mode !== 'reset' && (
          <div className={'acc-look' + (lookOpen ? ' open' : '')}>
            <button type="button" className="acc-look-btn" aria-expanded={lookOpen} aria-controls="acc-look-pick" onClick={() => setLookOpen((o) => !o)}>
              <span className="acc-look-mini" aria-hidden="true">{lookOpen ? <CustomerBody look={lookFor(looks, 'customer')} mood="happy" /> : <LookPreview3D look={lookFor(looks, 'customer')} close />}</span>
              <span className="acc-look-t">
                <strong>Choose your character <small>(optional)</small></strong>
                <small>{lookPicked ? 'This is you in town, at home and at school.' : mode === 'in' ? 'Skip it to keep the character saved with your account.' : 'Skip it and you can change it later in Play with friends.'}</small>
              </span>
              <span className="acc-look-arrow" aria-hidden="true">{lookOpen ? '▴' : '▾'}</span>
            </button>
            {lookOpen && (
              <div id="acc-look-pick">
                <LookPicker looks={looks} title="Your character" onChange={(l) => { setLooks(l); setLookPicked(true); }} />
              </div>
            )}
          </div>
        )}
        {mode === 'reset' && (
          <>
            <p className="muted">If you added an email to your account, we’ll send it a link to make a new secret code. Accounts without an email can’t be reset, so make a new account if you’ve forgotten it.</p>
            <label className="acc-field">
              <span>The email you added</span>
              <input className="input" type="text" required value={email} onChange={(e) => setEmail(e.target.value)} name="pp-reset-mail" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} data-1p-ignore data-lpignore="true" inputMode="email" placeholder="you@example.com" />
            </label>
          </>
        )}
        {a.error && <p className="acc-err" role="alert">{a.error}</p>}
        {a.note && <p className="acc-note" role="status">{a.note}</p>}
        <div className="acc-actions">
          <button type="submit" className="btn btn-primary" disabled={a.busy}>
            {a.busy ? 'One moment…' : mode === 'up' ? 'Make my account' : mode === 'reset' ? 'Send me a link' : 'Sign in'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Not now, just play</button>
        </div>
        {mode === 'in' && <button type="button" className="acc-link" onClick={() => pick('reset')}>Forgot your secret code?</button>}
        {mode === 'reset' && <button type="button" className="acc-link" onClick={() => pick('in')}>Back to sign in</button>}
      </form>
    </Dialog>
  );
}

function SaveCard({ save, title, onPick, cta }: { save: GameSave; title: string; onPick: () => void; cta: string }) {
  const d = describeSave(save);
  return (
    <div className="acc-save">
      <h3>{title}</h3>
      <ul>
        <li>Day <strong>{d.day}</strong></li>
        <li>Level <strong>{levelOf(d.rep).n}</strong></li>
        <li>Money <strong>{fmt(d.money)}</strong></li>
      </ul>
      <p className="muted">Saved {ago(save.at)}</p>
      <button type="button" className="btn btn-primary" onClick={onPick}>{cta}</button>
    </div>
  );
}

/** When this device and the account both have a game: pick one. */
/**
 * The made-up secret code. It's a plain text box hidden with dots (not a password box), so phones don't offer
 * your saved passwords or ask for your passcode. "Show" lets you check what you typed.
 */
function SecretCode({ value, onChange, hint, id }: { value: string; onChange: (v: string) => void; hint?: string; id?: string }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <span className="acc-code">
        <input id={id} className={'input' + (show ? '' : ' acc-dots')} type="text" required minLength={CODE_MIN} maxLength={40} value={value} onChange={(e) => onChange(e.target.value)}
          name="pp-chef-code" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} data-1p-ignore data-lpignore="true" data-form-type="other"
          placeholder="Your made-up code" aria-describedby={hint ? 'acc-code-hint' : undefined} />
        <button type="button" className="btn btn-soft btn-sm" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
      </span>
      {hint && <small id="acc-code-hint" className="muted">{hint}</small>}
    </>
  );
}

/** Back from a "forgot my code" email: make up a new secret code. */
function NewCode() {
  const a = useAccount();
  const [code, setCode] = useState('');
  return (
    <Dialog title="Make a new secret code" label="Your account" onClose={account.skipNewCode}>
      <form className="acc-form" autoComplete="off" onSubmit={(e) => { e.preventDefault(); void account.pickNewCode(code); }}>
        <label className="acc-field">
          <span>New secret code</span>
          <SecretCode value={code} onChange={setCode} hint="Any 4 or more letters or numbers." />
        </label>
        {a.error && <p className="acc-err" role="alert">{a.error}</p>}
        <div className="acc-actions">
          <button type="submit" className="btn btn-primary" disabled={a.busy}>{a.busy ? 'One moment…' : 'Save my new code'}</button>
        </div>
      </form>
    </Dialog>
  );
}

export function ChooseSave() {
  const a = useAccount();
  if (a.newCode && !a.choose) return <NewCode />;
  if (!a.choose) return null;
  return (
    <Dialog title="Which game do you want to keep?" label="Your account">
      <p>This device and your account both have a game. Pick the one to carry on with. The other one is replaced.</p>
      <div className="acc-saves">
        <SaveCard save={a.choose.cloud} title="In your account" cta="Use this one" onPick={account.useCloud} />
        <SaveCard save={a.choose.local} title="On this device" cta="Keep this one" onPick={account.keepLocal} />
      </div>
    </Dialog>
  );
}
