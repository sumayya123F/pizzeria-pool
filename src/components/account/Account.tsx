// The optional account: a button on the title screen, the sign-in dialog, and the "which game do you want to
// keep?" question when this device and the account both have one. Nothing here ever stops you playing.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { describeSave, type GameSave } from '../../lib/account';
import { fmt } from '../../lib/svg';
import { levelOf } from '../../game/kitchen';
import { account, useAccount } from '../../state/account';
import { trapFocus } from '../checkout/ReviewDialog';
import './account.css';

const WEBSITE_URL = 'https://pizzeria-pool.vercel.app';

const ago = (t: number) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  return s < 45 ? 'just now' : s < 90 ? 'a minute ago' : s < 3600 ? `${Math.round(s / 60)} minutes ago` : s < 7200 ? 'an hour ago' : `${Math.round(s / 3600)} hours ago`;
};

/** The title-screen button: "Sign in" (optional), or your name and whether your game is saved. */
export function AccountButton({ className = 'btn btn-soft btn-sm' }: { className?: string }) {
  const a = useAccount();
  const [open, setOpen] = useState(false);
  useEffect(() => { account.start(); }, []);
  const label = a.session ? `👤 ${a.session.user.name || a.session.user.email.split('@')[0]}${a.sync === 'saving' ? ' · saving…' : a.sync === 'saved' ? ' · ☁️ saved' : a.sync === 'offline' ? ' · 📴 offline' : ''}` : '👤 Sign in';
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [sure, setSure] = useState(false);
  useEffect(() => () => account.clearMessages(), []);
  const pick = (m: typeof mode) => { setMode(m); account.clearMessages(); };

  if (a.session) {
    const u = a.session.user;
    return (
      <Dialog title={u.name ? `Hi, ${u.name}!` : 'You’re signed in'} label="Your account" onClose={onClose}>
        <p className="acc-who">Signed in as <strong>{u.email}</strong></p>
        <p className={'acc-sync st-' + a.sync} role="status">
          {a.sync === 'saving' ? '☁️ Saving your game…' : a.sync === 'saved' ? `☁️ Your game is saved to your account (${ago(a.savedAt)}).`
            : a.sync === 'offline' ? '📴 You’re offline. Keep playing: your game is safe on this device and saves to your account when you’re back online.'
            : a.sync === 'error' ? '⚠️ Couldn’t save just now. We’ll try again soon. Your game is safe on this device.' : '☁️ Your game saves to your account by itself as you play.'}
        </p>
        <p className="muted">Sign in with the same email on another phone or computer to carry on from where you are.</p>
        {a.error && <p className="acc-err" role="alert">{a.error}</p>}
        <div className="acc-actions">
          <button type="button" className="btn btn-primary" onClick={() => void account.save(true)} disabled={a.sync === 'saving'}>☁️ Save now</button>
          <button type="button" className="btn btn-soft" onClick={() => { void account.signOut(); }}>Sign out</button>
        </div>
        <details className="acc-danger" open={sure} onToggle={(e) => setSure((e.target as HTMLDetailsElement).open)}>
          <summary>Delete my account</summary>
          <p>This deletes the game saved in your account and signs you out. Your game on this device stays. To have your email and login removed too, contact us from the <a href={`${WEBSITE_URL}/support.html`} target="_blank" rel="noopener">Help page</a>.</p>
          <button type="button" className="btn btn-ghost acc-del" onClick={() => void account.deleteAccount()} disabled={a.busy}>Delete my saved game and sign out</button>
        </details>
      </Dialog>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'in') void account.signIn(email, password);
    else if (mode === 'up') void account.signUp(email, password, name);
    else void account.resetPassword(email);
  };
  return (
    <Dialog title={mode === 'up' ? 'Make an account' : mode === 'reset' ? 'New password' : 'Sign in'} label="Optional" onClose={onClose}>
      <p className="acc-why">
        You don’t need an account to play. Signing in keeps your shop, money and progress safe in the cloud, so you can carry on on another device.
      </p>
      {mode !== 'reset' && (
        <div className="acc-tabs" role="tablist" aria-label="Sign in or make an account">
          <button type="button" role="tab" aria-selected={mode === 'in'} className={'chip' + (mode === 'in' ? ' on' : '')} onClick={() => pick('in')}>I have an account</button>
          <button type="button" role="tab" aria-selected={mode === 'up'} className={'chip' + (mode === 'up' ? ' on' : '')} onClick={() => pick('up')}>I’m new here</button>
        </div>
      )}
      <form className="acc-form" onSubmit={submit}>
        {mode === 'up' && (
          <label className="acc-field">
            <span>Your chef name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={24} autoComplete="nickname" placeholder="e.g. Sam" />
          </label>
        )}
        <label className="acc-field">
          <span>Email</span>
          <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" placeholder="you@example.com" />
        </label>
        {mode !== 'reset' && (
          <label className="acc-field">
            <span>Password</span>
            <input className="input" type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} placeholder="At least 6 characters" />
          </label>
        )}
        {a.error && <p className="acc-err" role="alert">{a.error}</p>}
        {a.note && <p className="acc-note" role="status">{a.note}</p>}
        <div className="acc-actions">
          <button type="submit" className="btn btn-primary" disabled={a.busy}>
            {a.busy ? 'One moment…' : mode === 'up' ? 'Make my account' : mode === 'reset' ? 'Send me a link' : 'Sign in'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Not now, just play</button>
        </div>
        {mode === 'in' && <button type="button" className="acc-link" onClick={() => pick('reset')}>Forgot your password?</button>}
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
export function ChooseSave() {
  const a = useAccount();
  if (!a.choose) return null;
  return (
    <Dialog title="Which game do you want to keep?" label="Your account">
      <p>This device and your account both have a game. Pick the one to carry on with. The other one is replaced.</p>
      <div className="acc-saves">
        <SaveCard save={a.choose.cloud} title="☁️ In your account" cta="Use this one" onPick={account.useCloud} />
        <SaveCard save={a.choose.local} title="📱 On this device" cta="Keep this one" onPick={account.keepLocal} />
      </div>
    </Dialog>
  );
}
