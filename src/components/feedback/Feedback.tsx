// Players' comments: the reviews on the website (instead of made-up quotes) and a form to rate the game,
// report a problem or share an idea. Also opens as a dialog from the game's title screen.
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { FEEDBACK_TAGS, FeedbackError, MESSAGE_MAX, NAME_MAX, flushFeedback, loadReviews, sendFeedback, type FeedbackKind, type PlayerReview } from '../../lib/feedback';
import { IS_APP } from '../../lib/env';
import { trapFocus } from '../checkout/ReviewDialog';
import { Star } from '../art';
import './feedback.css';

const KINDS: { id: FeedbackKind; label: string; hint: string }[] = [
  { id: 'review', label: '⭐ Rate us', hint: 'Your review shows here for everyone.' },
  { id: 'problem', label: '🐞 Report a problem', hint: 'Only the Pizzeria Pool team sees problems.' },
  { id: 'idea', label: '💡 Share an idea', hint: 'Only the Pizzeria Pool team sees ideas.' },
];
const COLORS = ['#C42F20', '#23753A', '#8B5A2B', '#3B6FB6', '#8E4FA3', '#C98A00', '#2A8C88'];
const colorOf = (s: string) => COLORS[[...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % COLORS.length];
const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase() || '?';
const ago = (t: number) => {
  const d = Math.max(0, (Date.now() - t) / 1000);
  return d < 90 ? 'just now' : d < 3600 ? `${Math.round(d / 60)} min ago` : d < 86400 ? `${Math.round(d / 3600)} h ago` : d < 86400 * 30 ? `${Math.round(d / 86400)} days ago` : new Date(t).toLocaleDateString();
};

/** Reviews from the server, reloaded when one is sent. undefined = loading, null = can't load right now. */
function useReviews(limit: number) {
  const [reviews, setReviews] = useState<PlayerReview[] | null | undefined>(undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    void flushFeedback().finally(() => loadReviews(limit).then((r) => { if (live) setReviews(r); }));
    const online = () => setTick((t) => t + 1);
    window.addEventListener('online', online);
    return () => { live = false; window.removeEventListener('online', online); };
  }, [limit, tick]);
  return { reviews, reload: () => setTick((t) => t + 1) };
}

function Stars({ n, size = 20 }: { n: number; size?: number }) {
  return (
    <span className="fb-stars" role="img" aria-label={`${n} out of 5 stars`} style={{ ['--s' as string]: size + 'px' }}>
      {[1, 2, 3, 4, 5].map((i) => <span key={i} className={i <= n ? 'on' : ''}><Star /></span>)}
    </span>
  );
}

function ReviewCard({ r }: { r: PlayerReview }) {
  return (
    <figure className="quote fb-review">
      <Stars n={r.stars} />
      <blockquote>{r.message}</blockquote>
      {r.tags.length > 0 && <p className="fb-tags">{r.tags.map((t) => <span key={t} className="fb-tag">{t}</span>)}</p>}
      <figcaption className="who">
        <span className="av" style={{ background: colorOf(r.name) }} aria-hidden="true">{initials(r.name)}</span>
        <span><strong>{r.name}</strong><br /><span className="muted" style={{ fontSize: 14 }}>{ago(r.at)}</span></span>
      </figcaption>
    </figure>
  );
}

/** The form: rate us (stars, what you like, a few words), report a problem or share an idea. */
export function FeedbackForm({ onSent, compact = false }: { onSent?: () => void; compact?: boolean }) {
  const [kind, setKind] = useState<FeedbackKind>('review');
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const k = KINDS.find((x) => x.id === kind)!;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setErr(''); setDone('');
    setBusy(true);
    try {
      const res = await sendFeedback({ kind, stars, name, message, tags, source: IS_APP ? 'app' : 'web' });
      setDone(res === 'saved'
        ? 'Thanks! You’re offline right now, so we saved it. It sends by itself when you’re back online.'
        : kind === 'review' ? 'Thanks for rating us! 🍕' : kind === 'problem' ? 'Thanks for telling us! We’ll look into it.' : 'Thanks for the idea! 💡');
      setMessage(''); setStars(0); setTags([]);
      onSent?.();
    } catch (x) {
      setErr(x instanceof FeedbackError ? x.message : 'Something went wrong. Try again in a moment.');
    } finally { setBusy(false); }
  };

  return (
    <form className={'fb-form' + (compact ? ' compact' : '')} onSubmit={submit} autoComplete="off">
      <div className="fb-kinds" role="radiogroup" aria-label="What do you want to tell us?">
        {KINDS.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={kind === x.id} className={'chip' + (kind === x.id ? ' on' : '')} onClick={() => { setKind(x.id); setErr(''); setDone(''); }}>{x.label}</button>
        ))}
      </div>
      {kind === 'review' && (
        <>
          <div className="fb-rate" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map((i) => (
              <button key={i} type="button" role="radio" aria-checked={stars === i} aria-label={`${i} ${i === 1 ? 'star' : 'stars'}`}
                className={'fb-star' + (i <= stars ? ' on' : '')} onClick={() => setStars(i)}><Star /></button>
            ))}
          </div>
          <div className="fb-likes" role="group" aria-label="What do you like? (optional)">
            {FEEDBACK_TAGS.map((t) => {
              const on = tags.includes(t);
              return <button key={t} type="button" aria-pressed={on} className={'chip fb-like' + (on ? ' on' : '')} onClick={() => setTags(on ? tags.filter((x) => x !== t) : [...tags, t])}>{on ? '✓ ' : ''}{t}</button>;
            })}
          </div>
        </>
      )}
      <label className="fb-field">
        <span>{kind === 'review' ? 'Your review' : kind === 'problem' ? 'What went wrong?' : 'Your idea'}</span>
        <textarea className="in" rows={compact ? 3 : 4} maxLength={MESSAGE_MAX} value={message} onChange={(e) => setMessage(e.target.value)}
          placeholder={kind === 'review' ? 'What do you think of the game?' : kind === 'problem' ? 'What happened, and what were you doing?' : 'What should we add?'} />
        <small className="muted">{message.length}/{MESSAGE_MAX}</small>
      </label>
      {kind === 'review' && (
        <label className="fb-field">
          <span>Name to show <small className="muted">(optional, a nickname is best)</small></span>
          <input className="in" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} name="pp-review-nick" autoComplete="off" data-1p-ignore data-lpignore="true" placeholder="A player" />
        </label>
      )}
      <p className="fb-safe muted">{k.hint} Please don’t write your real name, address, phone or email.</p>
      {err && <p className="fb-err" role="alert">{err}</p>}
      {done && <p className="fb-done" role="status">{done}</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : kind === 'review' ? 'Send my review' : 'Send'}</button>
    </form>
  );
}

/** The website's reviews section: real reviews from players, and the form. */
export function PlayerReviews() {
  const { reviews, reload } = useReviews(9);
  const avg = reviews?.length ? reviews.reduce((s, r) => s + r.stars, 0) / reviews.length : 0;
  return (
    <section id="reviews" className="sec" aria-labelledby="t-h" style={{ paddingTop: 24 }}>
      <div className="wrap">
        <p className="eyebrow">From our players</p>
        <h2 id="t-h" className="sec-h">What players are saying</h2>
        {reviews && reviews.length > 0 && (
          <p className="fb-avg"><Stars n={Math.round(avg)} size={24} /> <strong>{avg.toFixed(1)}</strong> <span className="muted">from {reviews.length} recent {reviews.length === 1 ? 'review' : 'reviews'}</span></p>
        )}
        <div className="fb-layout">
          <div className="fb-list" aria-live="polite">
            {reviews === undefined && <p className="muted">Loading reviews…</p>}
            {reviews === null && <p className="fb-empty">Reviews show here when you’re online. You can still write one: it sends when you’re back.</p>}
            {reviews && reviews.length === 0 && <p className="fb-empty">No reviews yet. Be the first to rate us! ⭐</p>}
            {reviews && reviews.length > 0 && <div className="quotes fb-quotes">{reviews.map((r) => <ReviewCard key={r.id} r={r} />)}</div>}
          </div>
          <div className="panel fb-box">
            <h3>Tell us what you think</h3>
            <FeedbackForm onSent={reload} />
          </div>
        </div>
      </div>
    </section>
  );
}

/** The game's "Tell us" button and dialog: the form and the newest reviews. */
export function FeedbackButton({ className = 'btn btn-soft btn-sm' }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">💬 Tell us</button>
      {open && <FeedbackDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function FeedbackDialog({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const { reviews, reload } = useReviews(3);
  useEffect(() => { box.current?.querySelector<HTMLElement>('button')?.focus(); }, []);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, onClose);
  return (
    <div className="dlg-bd" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg fb-dlg" role="dialog" aria-modal="true" aria-labelledby="fb-h" onKeyDown={onKey} ref={box}>
        <div className="dlg-h">
          <div><p className="eyebrow">Comments</p><h2 id="fb-h">Tell us what you think</h2></div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>✕ Close</button>
        </div>
        <div className="fb-dlg-body">
          <FeedbackForm onSent={reload} compact />
          {reviews && reviews.length > 0 && (
            <div className="fb-recent">
              <h3>What players are saying</h3>
              {reviews.map((r) => <ReviewCard key={r.id} r={r} />)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
