// The phone's Chat app: the town chat, where everyone out in town (driving, shopping, at home) talks to each
// other. The "Phone" button out in town opens the phone on this app when there are new messages. With no internet
// it says so: only friends linked up nearby (same wifi) and your other tabs get your messages then.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useOnline } from '../../lib/useOnline';
import { CHAT_MAX, town } from '../../mp/town';
import { markChatSeen, useTownChange } from '../walk/walkUi';
import { Pic } from '../ui/Pic';
import { rides, ridePose } from '../../mp/rides';
import { placeLabel } from '../drive/TownTogether';
import '../drive/ride.css';

const timeOf = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function ChatApp({ onClose, here }: { onClose: () => void; here?: number }) {
  useTownChange(2000);
  const t = town();
  const [text, setText] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const lines = t.chat();
  const status = t.status();
  const online = useOnline();
  // offline, the town is only friends linked up nearby: nobody to talk to without them
  const nearby = t.people();
  const canSay = status === 'online' && (online || nearby > 0);
  useEffect(() => { markChatSeen(lines.length); list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); }, [lines.length]);
  useEffect(() => { input.current?.focus(); }, []);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (t.say(text)) setText('');
  };
  const who = status === 'hidden' ? 'You’re hidden in town' : !online ? (nearby ? `Offline · ${nearby} nearby` : 'Offline') : status !== 'online' ? 'Connecting…'
    : here !== undefined ? `${here} here · ${Math.max(here, t.count() + 1)} in town` : `${t.count() + 1} in town`;
  return (
    <div className="hm-app ch-app">
      <div className="hm-head">
        <span className="hm-logo ch-logo" aria-hidden="true"><Pic id="smile" size="1em" /></span>
        <h2>Town chat<small className="ch-who">{who}</small></h2>
        <button type="button" className="sm-icon-btn" onClick={onClose} aria-label="Close the phone">✕</button>
      </div>
      {!online && status !== 'hidden' && (
        <p className="ch-off" role="status">
          <Pic id="nowifi" size="1.6em" />
          <span>
            <strong>You’re offline.</strong>{' '}
            {nearby
              ? `Only ${nearby === 1 ? 'the friend' : `the ${nearby} friends`} linked up nearby can see your messages. Everyone else will be back when you’re online.`
              : 'Town chat comes back when you’re online. No internet? Link up with friends on the same wifi: Friends nearby, when you’re out driving.'}
          </span>
        </p>
      )}
      <RideList canSay={canSay} />
      <ol ref={list} className="ch-list" aria-live="polite" aria-label="Messages">
        {lines.map((l, i) => {
          const first = i === 0 || lines[i - 1].name !== l.name || lines[i - 1].me !== l.me;
          return (
            <li key={l.id} className={(l.me ? 'me' : '') + (first ? ' first' : '')}>
              {first && !l.me && <strong>{l.name}</strong>}
              <span className="ch-text">{l.text}</span>
              <time className="ch-time">{timeOf(l.at)}</time>
            </li>
          );
        })}
        {!lines.length && (
          <li className="ch-empty">
            <Pic id="smile" size="2.4em" />
            {!online && status !== 'hidden' ? (nearby ? 'Say hello to your friends nearby!' : 'No messages while you’re offline.') : status === 'online' ? 'Say hello to everyone in town!' : status === 'hidden' ? 'Turn on “Show me in town” on a drive to chat.' : 'Can’t reach the town right now.'}
          </li>
        )}
      </ol>
      <form className="ch-form" onSubmit={send}>
        <label className="vh" htmlFor="ch-in">Message</label>
        <input id="ch-in" ref={input} value={text} maxLength={CHAT_MAX} onChange={(e) => setText(e.target.value)} placeholder={canSay || online ? 'Message the town…' : 'You’re offline'} autoComplete="off"
          enterKeyHint="send" disabled={!canSay} />
        <button type="submit" className="ch-send" disabled={!canSay || !text.trim()}>Send</button>
      </form>
    </div>
  );
}

/** Rides: ask someone out driving for a lift (or, at the wheel yourself, offer anyone one). */
function RideList({ canSay }: { canSay: boolean }) {
  const t = town();
  const st = rides().get();
  const me = ridePose();
  if (!canSay || st.ride || st.sent || st.invite) return null;
  const driving = !!me?.driving;
  const cars = t.cars(Date.now(), me ?? undefined).filter((c) => driving || !c.place);
  if (!cars.length) return null;
  return (
    <details className="ch-rides">
      <summary>{driving ? 'Give someone a ride' : `Get a ride · ${cars.length} driving`}</summary>
      <ul>
        {cars.map((c) => (
          <li key={c.id}>
            <span>{c.name} <small>{c.place ? `in ${placeLabel(c.place)}` : me ? `${Math.round(Math.hypot(c.x - me.x, c.y - me.y) / 10)} m away` : 'driving'}</small></span>
            <button type="button" className="dt-ride" onClick={() => (driving ? rides().offer(c.id) : rides().ask(c.id))}>{driving ? 'Offer a ride' : 'Ask for a ride'}</button>
          </li>
        ))}
      </ul>
    </details>
  );
}
