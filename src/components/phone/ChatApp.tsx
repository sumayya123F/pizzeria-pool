// The phone's Chat app: the town chat, where everyone out in town (driving, shopping, at home) talks to each
// other. The "Phone" button out in town opens the phone on this app when there are new messages.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CHAT_MAX, town } from '../../mp/town';
import { markChatSeen, useTownChange } from '../walk/walkUi';
import { Pic } from '../ui/Pic';

const timeOf = (at: number) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

export default function ChatApp({ onClose, here }: { onClose: () => void; here?: number }) {
  useTownChange(2000);
  const t = town();
  const [text, setText] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const lines = t.chat();
  const status = t.status();
  useEffect(() => { markChatSeen(lines.length); list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); }, [lines.length]);
  useEffect(() => { input.current?.focus(); }, []);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (t.say(text)) setText('');
  };
  const who = status === 'hidden' ? 'You’re hidden in town' : status !== 'online' ? 'Connecting…'
    : here !== undefined ? `${here} here · ${Math.max(here, t.count() + 1)} in town` : `${t.count() + 1} in town`;
  return (
    <div className="hm-app ch-app">
      <div className="hm-head">
        <span className="hm-logo ch-logo" aria-hidden="true"><Pic id="smile" size="1em" /></span>
        <h2>Town chat<small className="ch-who">{who}</small></h2>
        <button type="button" className="sm-icon-btn" onClick={onClose} aria-label="Close the phone">✕</button>
      </div>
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
            {status === 'online' ? 'Say hello to everyone in town!' : status === 'hidden' ? 'Turn on “Show me in town” on a drive to chat.' : 'Can’t reach the town right now.'}
          </li>
        )}
      </ol>
      <form className="ch-form" onSubmit={send}>
        <label className="vh" htmlFor="ch-in">Message</label>
        <input id="ch-in" ref={input} value={text} maxLength={CHAT_MAX} onChange={(e) => setText(e.target.value)} placeholder="Message the town…" autoComplete="off"
          enterKeyHint="send" disabled={status !== 'online'} />
        <button type="submit" className="ch-send" disabled={status !== 'online' || !text.trim()}>Send</button>
      </form>
    </div>
  );
}
