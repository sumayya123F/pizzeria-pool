// The shop as each player sees it in a multiplayer room. Chefs stand behind the counter and see their
// customers (the same first-person view as the single-player shop); customers stand in front of the counter
// and see the chefs at work, their pizza being made on the counter, and the oven glowing. Everyone can talk:
// what a player says pops up in a speech bubble over their head and in the chat log.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { PRESETS } from '../../data/ingredients';
import { calculateTotals } from '../../lib/pricing';
import { buildPieces } from '../../lib/scatter';
import { fmt, seeded } from '../../lib/svg';
import type { Look, Ticket } from '../../game/shop';
import { SAY_MAX } from '../../mp/config';
import type { RoomState, RoomTicket, RosterPlayer } from '../../mp/protocol';
import { isOpen, needsCall, specToTicket } from '../../mp/room';
import { BakedPizza } from '../kitchen/BakedPizza';
import { Customer } from '../shop/Customer';
import { FirstPersonScene, type BoardItem } from '../shop/FirstPersonScene';
import { PizzaBox } from '../shop/ShopCounter';
import './mp-stage.css';

export interface SayLine { key: number; from: string; text: string; at: number }

const BUBBLE_MS = 5500;
const QUICK = ['Hi!', 'Hey! You’re my neighbor!', 'Thank you!', 'Yum!', 'Coming right up!', 'Take your time!'];

const BOARD: BoardItem[] = PRESETS.map((p) => ({
  name: p.name,
  price: fmt(calculateTotals({ ...p.base, pieces: buildPieces(p.tops, seeded(3)), quantity: 1 }, 'pickup').unit),
  tag: p.isNew ? 'New!' : undefined,
}));

const cutsFor = (count?: number) => (count && count >= 2 ? Array.from({ length: count / 2 }, (_, i) => (i * 180) / (count / 2)) : []);

/** The latest thing each player said, while it's still fresh. */
function useBubbles(says: SayLine[]): Map<string, string> {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const out = new Map<string, string>();
  for (const s of says) if (now - s.at < BUBBLE_MS) out.set(s.from, s.text);
  return out;
}

function Tag({ name, say, you }: { name: string; say?: string; you?: boolean }) {
  return (
    <span className="mps-tag">
      {say && <span className="mps-say">{say}</span>}
      <span className={'mps-name' + (you ? ' you' : '')}>{name}</span>
    </span>
  );
}

/** A player as a stand-in shop ticket, so the first-person scene can draw them. */
function asTicket(p: RosterPlayer, t?: RoomTicket): Ticket {
  if (t) return { ...specToTicket(t), id: t.id, name: p.shown, look: p.look };
  return {
    id: 'p-' + p.id, name: p.shown, kind: 'counter', size: 'M', crust: 'classic', sauce: 'tomato', cheese: 'regular', toppings: {}, drinks: {}, sides: {},
    firstVisit: false, patience: 0, look: p.look, vague: [], pays: 'card', slices: 8,
  };
}

/** Chefs: you look across the counter at the customers. */
export function ChefStage({ state, roster, me, focus, says }: { state: RoomState; roster: RosterPlayer[]; me: string; focus: string | null; says: SayLine[] }) {
  const bubbles = useBubbles(says);
  const custs = roster.filter((p) => p.role === 'customer');
  const open = state.tickets.filter(isOpen);
  // the focused ticket, else the next open one, else the one just handed over (they take the box)
  const ft = state.tickets.find((t) => t.id === focus) ?? open[0] ?? [...state.tickets].reverse().find((t) => t.stage === 'served') ?? null;
  const front = ft ? custs.find((p) => p.id === ft.customerId) ?? null : custs[0] ?? null;
  const t: Ticket = front ? asTicket(front, ft && ft.customerId === front.id ? ft : undefined) : asTicket({ id: 'nobody', shown: '', name: '', role: 'customer', look: { skin: '#E8B48F', hair: '#2B2118', hairStyle: 0, shirt: '#C42F20' }, joinedAt: 0, host: false, self: false });
  const waiting = custs.filter((p) => p !== front).slice(0, 3).map((p) => asTicket(p));
  const served = !!ft && (ft.stage === 'served' || ft.stage === 'rated');
  // with an order number: once a chef starts on it they step aside, and come back up when it's called
  const mineFront = !!ft && !!front && ft.customerId === front.id;
  const numbered = mineFront && needsCall(ft!) && isOpen(ft!);
  const tags: Record<string, ReactNode> = {};
  for (const w of waiting) {
    const pid = w.id.slice(2);
    tags[w.id] = <Tag name={w.name} say={bubbles.get(pid)} />;
  }
  return (
    <div className="mps mps-chef">
      <FirstPersonScene
        t={t} waiting={waiting} mood={served ? 'happy' : 'waiting'} anim={served && ft?.rating && ft.rating >= 4 ? ' dance' : ''} thought="Pizza!"
        served={served} collected={ft?.stage === 'rated'} walkedOut={false} gifted={false} menu={BOARD}
        empty={!front} box={<PizzaBox size={120} />}
        aside={numbered && ft!.stage !== 'queued'} called={mineFront ? ft!.called ?? null : null} nowServing={state.nowServing ?? null}
        frontTag={front ? <Tag name={front.shown} say={bubbles.get(front.id)} /> : undefined}
        waitingTags={tags}
      />
      <ChefsLine roster={roster} me={me} bubbles={bubbles} />
    </div>
  );
}

/** The other chefs in the kitchen with you, and what they're saying. */
function ChefsLine({ roster, me, bubbles }: { roster: RosterPlayer[]; me: string; bubbles: Map<string, string> }) {
  const chefs = roster.filter((p) => p.role === 'chef');
  return (
    <div className="mps-team" aria-label="Chefs in the kitchen">
      <span className="mps-team-h">In the kitchen:</span>
      {chefs.map((c) => (
        <div key={c.id} className="mps-teammate">
          <span className="mps-who">
            <ChefFace look={c.look} size={40} />
            <span className={'mps-name small' + (c.id === me ? ' you' : '')}>{c.id === me ? 'You' : c.shown}</span>
          </span>
          {bubbles.get(c.id) && <span className="mps-say small">{bubbles.get(c.id)}</span>}
        </div>
      ))}
    </div>
  );
}

/** A chef: their face under a white hat, in their chef coat (the shirt colour of their look). */
export function ChefFace({ look, size }: { look: Look; size: number }) {
  return (
    <span className="mps-chefface" style={{ width: size }}>
      <svg className="mps-hat" viewBox="0 0 60 40" aria-hidden="true"><path d="M10 34V18a9 9 0 0 1 8-9 12 12 0 0 1 24 0 9 9 0 0 1 8 9v16z" fill="#fff" stroke="#E4DCCF" strokeWidth="2" /><rect x="10" y="30" width="40" height="8" rx="2" fill="#fff" stroke="#E4DCCF" strokeWidth="2" /></svg>
      <Customer look={look} mood="happy" size={size} />
    </span>
  );
}

/** Customers: you stand at the counter and watch the chefs make your pizza. */
export function CustomerStage({ state, roster, me, says, onHere, taken, onTake }: {
  state: RoomState; roster: RosterPlayer[]; me: string; says: SayLine[]; onHere?: (t: RoomTicket) => void;
  /** tickets whose box you've taken off the counter (and opened), and taking one */
  taken?: ReadonlySet<string>; onTake?: (t: RoomTicket) => void;
}) {
  const bubbles = useBubbles(says);
  const chefs = roster.filter((p) => p.role === 'chef');
  const others = roster.filter((p) => p.role === 'customer' && p.id !== me);
  const mine = state.tickets.filter((t) => t.customerId === me);
  const cur = [...mine].reverse().find(isOpen) ?? mine[mine.length - 1] ?? null;
  const baking = state.tickets.some((t) => t.stage === 'baking' && t.bakeHeat === undefined);
  const onMine = new Set(cur?.chefs ?? []);
  const calledMe = !!cur && isOpen(cur) && cur.called === 'coming';
  const label = `The pizzeria counter. ${chefs.length ? `${chefs.length} chef${chefs.length === 1 ? '' : 's'} at work` : 'No chefs yet'}. ${cur ? `Your pizza: ${cur.stage}.` : ''}${cur?.no !== undefined ? ` Your order number is ${cur.no}.` : ''}${state.nowServing ? ` Now serving ${state.nowServing}.` : ''}`;
  return (
    <div className="mps mps-cust">
      <div className="cpov" role="img" aria-label={label}>
        <div className="cpov-wall" aria-hidden="true">
          <div className={'cpov-oven' + (baking ? ' hot' : '')}><span className="cpov-oven-mouth"><span className="cpov-fire" /></span><span className="cpov-oven-sign">OVEN</span></div>
          <div className="cpov-board">
            <strong>Menu</strong>
            {BOARD.slice(0, 5).map((b) => <span key={b.name}><em>{b.name}</em><b>{b.price}</b></span>)}
          </div>
          <div className="cpov-shelf"></div>
          <div className={'cpov-now' + (calledMe ? ' me' : '')} key={state.nowServing ?? 'none'}><small>NOW SERVING</small><b>{state.nowServing ?? '--'}</b></div>
        </div>
        <div className="cpov-floor" aria-hidden="true" />
        <div className="cpov-chefs">
          {chefs.length === 0 && <p className="cpov-empty">Waiting for a chef to come in…</p>}
          {chefs.map((c, i) => (
            <div key={c.id} className={'cpov-chef' + (onMine.has(c.id) ? ' busy' : '')} style={{ left: `${chefs.length === 1 ? 50 : 18 + (i * 64) / (chefs.length - 1)}%` }}>
              <Tag name={c.shown} say={bubbles.get(c.id)} />
              <ChefFace look={c.look} size={110} />
            </div>
          ))}
        </div>
        <div className="cpov-counter" aria-hidden="true"><span className="cpov-counter-top" /></div>
        {cur && (cur.stage === 'served' || cur.stage === 'rated') && cur.spec.kind !== 'delivery' && (taken?.has(cur.id) || cur.stage === 'rated') ? (
          // you took the box and opened it: there's your pizza
          <div className="cpov-mine cpov-open" aria-hidden="true">
            <BakedPizza pizza={cur.pizza} heat={cur.bakeHeat === undefined ? null : cur.bakeHeat * 100} cuts={cutsFor(cur.slices?.count)} label="" />
            <span className="cpov-take-tag">Enjoy!</span>
          </div>
        ) : cur && cur.stage === 'served' && cur.spec.kind !== 'delivery' && onTake ? (
          // it's on the counter for you: take it
          <button type="button" className="cpov-mine cpov-take" onClick={() => onTake(cur)}>
            <PizzaBox size={140} />
            <span className="cpov-take-tag">Take your pizza</span>
          </button>
        ) : cur && (
          <div className={'cpov-mine' + (cur.stage === 'served' || cur.stage === 'rated' || cur.stage === 'delivering' ? '' : ' flat')} aria-hidden="true">
            {cur.stage === 'served' || cur.stage === 'rated' ? <PizzaBox size={140} />
              : cur.stage === 'delivering' ? <span className="cpov-away">On its way to your house!</span>
                : <BakedPizza pizza={cur.pizza} heat={cur.bakeHeat === undefined ? null : cur.bakeHeat * 100} cuts={cutsFor(cur.slices?.count)} label="" />}
          </div>
        )}
        {others.slice(0, 4).map((o, i) => (
          <div key={o.id} className={'cpov-other ' + (i % 2 ? 'r' : 'l')} style={{ [i % 2 ? 'right' : 'left']: `${2 + Math.floor(i / 2) * 12}%` }}>
            <Tag name={o.shown} say={bubbles.get(o.id)} />
            <Customer look={o.look} mood="happy" size={80} />
          </div>
        ))}
        {cur?.no !== undefined && isOpen(cur) && (
          <div className={'cpov-ticket' + (calledMe ? ' called' : '')} aria-hidden="true"><small>Your No.</small><b>{cur.no}</b></div>
        )}
        {calledMe && onHere && (
          <div className="cpov-call">
            <p>“Number {cur!.no}!”</p>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onHere(cur!)}>That’s me!</button>
          </div>
        )}
        {bubbles.get(me) && <div className="cpov-me"><span className="mps-name you">You</span><span className="mps-say">{bubbles.get(me)}</span></div>}
      </div>
    </div>
  );
}

/** Talk to everyone in the room. */
export function SayBar({ says, roster, me, onSay }: { says: SayLine[]; roster: RosterPlayer[]; me: string; onSay: (text: string) => boolean }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [says.length]);
  const name = (id: string) => (id === me ? 'You' : roster.find((p) => p.id === id)?.shown ?? 'Someone');
  const send = (t: string) => {
    if (!t.trim()) return;
    if (onSay(t)) setText('');
    else { setBusy(true); setTimeout(() => setBusy(false), 800); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); send(text); };
  return (
    <div className="mps-chat">
      {says.length > 0 && (
        <div className="mps-log" ref={log} aria-label="What everyone said" aria-live="polite">
          {says.slice(-12).map((s) => <p key={s.key} className={s.from === me ? 'me' : ''}><strong>{name(s.from)}:</strong> {s.text}</p>)}
        </div>
      )}
      <div className="mps-quick" aria-label="Quick things to say">
        {QUICK.map((q) => <button key={q} type="button" className="chip" onClick={() => send(q)}>{q}</button>)}
      </div>
      <form className="mps-form" onSubmit={submit}>
        <label htmlFor="mps-in" className="vh">Say something to everyone in the room</label>
        <input id="mps-in" className="chat-in" value={text} maxLength={SAY_MAX} onChange={(e) => setText(e.target.value)} placeholder="Say something… e.g. “Hey! You’re my neighbor!”" autoComplete="off" />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim()}>{busy ? 'Wait…' : 'Say'}</button>
      </form>
    </div>
  );
}
