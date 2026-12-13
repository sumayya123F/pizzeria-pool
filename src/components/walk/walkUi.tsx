// What walking about (in the market, in a house) shares: the arrow keys and WASD, the stick on touch screens,
// being seen by everyone else in the same place, and the town chat.

import { useEffect, useRef, useState, type FormEvent, type PointerEvent as RPointerEvent } from 'react';
import { CHAT_MAX, town, type ChatLine } from '../../mp/town';
import { playerLook } from '../drive/walkIn';
import './walk.css';

/** A chat line shows as a bubble over the speaker's head this long. */
export const BUBBLE_MS = 6000;

const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

/** Walk with the keys; Enter or E does what the big button says. Paused while `paused` (a panel is open). */
/** Walks open now, newest last: only the newest one (a house tour over your house) listens to the keys. */
const walking: object[] = [];

export function useWalkKeys(move: (x: number, z: number) => void, act: () => void, paused: boolean) {
  const moveRef = useRef(move), actRef = useRef(act), me = useRef({});
  moveRef.current = move; actRef.current = act;
  useEffect(() => {
    const m = me.current;
    walking.push(m);
    return () => { walking.splice(walking.indexOf(m), 1); };
  }, []);
  useEffect(() => {
    const held = new Set<string>();
    const push = () => {
      let x = 0, z = 0;
      for (const k of held) { x += KEYS[k][0]; z += KEYS[k][1]; }
      moveRef.current(x, z);
    };
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest('input,select,textarea,[role="dialog"].mw-panel,.wk-chat-box');
    const down = (e: KeyboardEvent) => {
      if (paused || typing(e) || walking[walking.length - 1] !== me.current) return;
      if (KEYS[e.code]) { held.add(e.code); push(); e.preventDefault(); }
      else if ((e.code === 'Enter' || e.code === 'KeyE') && e.target === document.body) { actRef.current(); e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { if (held.delete(e.code)) push(); };
    const blur = () => { held.clear(); push(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    if (paused) moveRef.current(0, 0);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [paused]);
}

/** The walking stick for touch screens. */
export function Stick({ move }: { move: (x: number, z: number) => void }) {
  const pad = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const go = (e: RPointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    setAt({ x, y });
    move(x, y);
  };
  const end = () => { setAt(null); move(0, 0); };
  return (
    <div ref={pad} className="mw-stick" aria-hidden="true" onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); go(e); }} onPointerMove={(e) => at && go(e)} onPointerUp={end} onPointerCancel={end}>
      <span className="mw-knob" style={at ? { transform: `translate(${at.x * 34}px, ${at.y * 34}px)` } : undefined} />
    </div>
  );
}

/** Re-render when the town changes (people come and go, chat), and now and then anyway. */
export function useTownChange(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => {
    const off = town().subscribe(() => set((n) => n + 1));
    const id = window.setInterval(() => set((n) => n + 1), ms);
    return () => { off(); window.clearInterval(id); };
  }, [ms]);
}

/** Who said what in the last few seconds (speaker id → text; your own lines under 'me'). */
export function recentSaid(now = Date.now()): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of town().chat()) if (now - l.at < BUBBLE_MS) out.set(l.me ? 'me' : l.from, l.text);
  return out;
}

/**
 * Be seen walking in a place: `scene()` says where ('market', 'house:<id>:<floor>', null when nowhere), `pose()`
 * where you are. Returns what the 3D scene needs each frame: report yourself, and everyone else here.
 */
export function useWalkPresence() {
  const look = useRef(playerLook());
  useEffect(() => () => town().walkOff(), []);
  return {
    report(scene: string | null, p: { x: number; z: number; yaw: number; moving: boolean }) {
      if (!scene) { town().walkOff(); return; }
      town().walk(scene, { ...p, look: look.current });
    },
    people: (scene: string | null) => (scene ? town().walkers(scene) : []),
  };
}

/** "💬 Town chat": everyone out in town (driving, shopping, at home) can talk to each other. */
export function TownChat({ here, className = '' }: { here?: number; className?: string }) {
  useTownChange(2000);
  const t = town();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [seen, setSeen] = useState(() => t.chat().length);
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const lines = t.chat();
  const status = t.status();
  const unread = open ? 0 : Math.max(0, lines.filter((l) => !l.me).length - lines.slice(0, seen).filter((l) => !l.me).length);
  useEffect(() => { if (open) { setSeen(lines.length); list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); } }, [open, lines.length]);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (t.say(text)) setText('');
  };
  const latest: ChatLine | undefined = lines.filter((l) => !l.me).slice(-1)[0];
  return (
    <div className={'wk-chat ' + className}>
      {!open && latest && Date.now() - latest.at < BUBBLE_MS && (
        <p className="wk-chat-peek" aria-hidden="true"><strong>{latest.name}:</strong> {latest.text}</p>
      )}
      <button type="button" className="btn btn-soft btn-sm wk-chat-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        💬 Town chat{unread > 0 && <span className="wk-chat-n" aria-label={`${unread} new`}>{unread}</span>}
      </button>
      {open && (
        <section className="wk-chat-box" aria-label="Town chat">
          <header>
            <strong>💬 Town chat</strong>
            <span className="muted">{status === 'hidden' ? 'You’re hidden in town' : status !== 'online' ? 'Connecting…' : here !== undefined ? `${here} here · ${Math.max(here, t.count() + 1)} in town` : `${t.count() + 1} in town`}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="Close the chat">✕</button>
          </header>
          <ol ref={list} aria-live="polite">
            {lines.map((l) => <li key={l.id} className={l.me ? 'me' : ''}><strong>{l.name}</strong> {l.text}</li>)}
            {!lines.length && <li className="muted">{status === 'online' ? 'Say hello to everyone in town!' : status === 'hidden' ? 'Turn on “Show me in town” on a drive to chat.' : 'Can’t reach the town right now.'}</li>}
          </ol>
          <form onSubmit={send}>
            <label className="vh" htmlFor="wk-chat-in">Message</label>
            <input id="wk-chat-in" ref={input} value={text} maxLength={CHAT_MAX} onChange={(e) => setText(e.target.value)} placeholder="Say something…" autoComplete="off" disabled={status !== 'online'}
              onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); e.stopPropagation(); } }} />
            <button type="submit" className="btn btn-primary btn-sm" disabled={status !== 'online' || !text.trim()}>Send</button>
          </form>
        </section>
      )}
    </div>
  );
}
