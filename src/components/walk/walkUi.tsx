// What walking about (in the market, in a house) shares: the arrow keys and WASD, the stick on touch screens,
// being seen by everyone else in the same place, and the town chat.

import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { town, type ChatLine } from '../../mp/town';
import { SliceMapsLayer } from '../phone/PhoneButton';
import { lastPhoneApp } from '../phone/lastApp';
import { Pic } from '../ui/Pic';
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
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest('input,select,textarea,[role="dialog"].mw-panel,.sm-phone');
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

/** How many town chat lines you've seen (on the phone's Chat app), so the button can count the new ones. */
let seenLines = -1;
export const chatSeen = () => (seenLines < 0 ? (seenLines = town().chat().length) : seenLines);
export const markChatSeen = (n: number) => { seenLines = n; };

/** The "Phone" button: opens your phone where you left it (on its Chat app when there are new messages: everyone
 *  out in town, driving, shopping or at home, can talk to each other). A new chat line peeks out beside the
 *  button for a few seconds. */
export function TownChat({ here, className = '' }: { here?: number; className?: string }) {
  useTownChange(2000);
  const t = town();
  const [open, setOpen] = useState<null | 'chat' | ReturnType<typeof lastPhoneApp>>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const lines = t.chat();
  const seen = Math.min(chatSeen(), lines.length);
  const unread = open ? 0 : lines.slice(seen).filter((l) => !l.me).length;
  const latest: ChatLine | undefined = lines.filter((l) => !l.me).slice(-1)[0];
  return (
    <div className={'wk-chat ' + className}>
      {!open && latest && Date.now() - latest.at < BUBBLE_MS && (
        <p className="wk-chat-peek" aria-hidden="true"><strong>{latest.name}:</strong> {latest.text}</p>
      )}
      <button ref={btn} type="button" className="btn btn-soft btn-sm wk-chat-btn" aria-haspopup="dialog" onClick={() => setOpen(unread > 0 ? 'chat' : lastPhoneApp() ?? 'chat')}>
        <Pic id="phone" size="1.1em" /> Phone{unread > 0 && <span className="wk-chat-n" aria-label={`${unread} new ${unread === 1 ? 'message' : 'messages'}`}>{unread}</span>}
      </button>
      {open && <SliceMapsLayer app={open} chatHere={here} onClose={() => { markChatSeen(t.chat().length); setOpen(null); requestAnimationFrame(() => btn.current?.focus()); }} />}
    </div>
  );
}
