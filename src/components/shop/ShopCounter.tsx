import { useEffect, useRef, useState, type FormEvent } from 'react';
import { knows, ticketLines, ticketSpeech, type Ticket } from '../../game/shop';
import { dailySpecial, eventPerks, EVENTS, MAX_HEARTS, REGULAR_BY, seasonOf, type Season } from '../../game/kitchen';
import { ING_BY, PRESETS } from '../../data/ingredients';
import { DRINK_BY } from '../../data/drinks';
import { SIDE_BY } from '../../data/sides';
import { SeasonDecor, EventDecor } from './Themes';
import './shop-extra.css';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { NEW_PIZZA } from '../../data/ingredients';
import { COUNTER_THINGS } from '../../game/market';
import { calculateTotals } from '../../lib/pricing';
import { buildPieces } from '../../lib/scatter';
import { fmt, seeded } from '../../lib/svg';
import { KIND_LABEL, KindIcon } from './Customer';
import { ItemIcon } from './MarketTrip';
import { GiftBag } from '../GiftBag';
import { HOUSE_BY } from '../../game/drive';
import { DriveMap } from '../drive/DriveMap';
import { FirstPersonScene, type BoardItem } from './FirstPersonScene';
import { MenuBoardDialog, type MenuLine } from './MenuBoardDialog';
import { RoomButton } from '../room';
import { Doorstep } from './Doorstep';
import type { MenuPizza } from '../../game/menu';
import type { Preset } from '../../data/ingredients';

export const CoinIcon = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#FFC94A" stroke="#8A5A00" strokeWidth="1.5" />
    <path d="M12 7v10M9.5 9.5h3.75a1.75 1.75 0 0 1 0 3.5h-2.5a1.75 1.75 0 0 0 0 3.5H14.5" stroke="#8A5A00" strokeWidth="1.6" fill="none" strokeLinecap="round" />
  </svg>
);

/** A Pizzeria Pool takeaway box. */
export function PizzaBox({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.62} viewBox="0 0 100 62" aria-hidden="true">
      <path d="M6 22h88v34a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="#D9A066" />
      <path d="M2 14l8-10h80l8 10v10H2z" fill="#E8BC82" />
      <path d="M2 24h96" stroke="#B9844C" strokeWidth="2" />
      <circle cx="50" cy="40" r="11" fill="#C42F20" />
      <circle cx="50" cy="40" r="7" fill="#FFC94A" />
      <circle cx="47" cy="38" r="2" fill="#B3302A" /><circle cx="53" cy="42" r="2" fill="#B3302A" />
      <text x="50" y="16" textAnchor="middle" fontFamily="Fredoka, sans-serif" fontWeight="700" fontSize="9" fill="#7A4A1E">PIZZERIA POOL</text>
    </svg>
  );
}

/** Toys and flowers from the market, sitting on the counter. */
function CounterThings({ owned, order, hidden }: { owned: string[]; order: string[]; hidden: string[] }) {
  const mine = COUNTER_THINGS.filter((id) => owned.includes(id) && !hidden.includes(id));
  const things = [...order.filter((id) => mine.includes(id)), ...mine.filter((id) => !order.includes(id))];
  if (!things.length) return null;
  return (
    <div className="counter-things" aria-hidden="true">
      {things.map((id) => <span key={id} className="counter-thing"><ItemIcon id={id} /></span>)}
    </div>
  );
}

/** Cash notes or a card, shown on the counter while the customer pays. */
function Money({ pays, amount }: { pays: 'cash' | 'card'; amount: string }) {
  return (
    <div className="money" aria-hidden="true">
      {pays === 'cash' ? (
        <svg width="74" height="46" viewBox="0 0 74 46">
          <rect x="6" y="2" width="64" height="36" rx="5" fill="#5E9C5A" transform="rotate(-6 37 20)" />
          <rect x="2" y="8" width="64" height="36" rx="5" fill="#7DBB72" stroke="#3F7A3B" strokeWidth="2" />
          <circle cx="34" cy="26" r="9" fill="none" stroke="#3F7A3B" strokeWidth="2" />
          <text x="34" y="30" textAnchor="middle" fontSize="11" fontWeight="800" fill="#2F5E2C">$</text>
        </svg>
      ) : (
        <svg width="70" height="46" viewBox="0 0 70 46">
          <rect x="2" y="2" width="66" height="42" rx="7" fill="#3B6FB6" />
          <rect x="2" y="10" width="66" height="7" fill="#24497E" />
          <rect x="10" y="24" width="12" height="9" rx="2" fill="#FFC94A" />
          <path d="M44 22a8 8 0 0 1 0 12M48 19a12 12 0 0 1 0 18" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      )}
      <span>{amount}</span>
    </div>
  );
}

/** Type anything to the customer; they answer in the chat. */
function ChatBox({ name, chat, hint, onSend }: { name: string; chat: { from: 'you' | 'them'; text: string }[]; hint: string; onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [chat.length]);
  const send = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSend(text);
    setText('');
  };
  return (
    <div className="chat">
      {chat.length > 0 && (
        <div className="chat-log" ref={log} aria-label={`Conversation with ${name}`}>
          {chat.map((m, i) => (
            <p key={i} className={'chat-msg ' + m.from}><span className="vh">{m.from === 'you' ? 'You: ' : `${name}: `}</span>{m.text}</p>
          ))}
        </div>
      )}
      <form className="chat-form" onSubmit={send}>
        <label htmlFor="chat-in" className="vh">Say something to {name}</label>
        <input id="chat-in" className="chat-in" type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={hint} autoComplete="off" maxLength={200} />
        <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim()}>Ask</button>
      </form>
    </div>
  );
}

const BURST =
  '100,0 115.3,13.3 134.2,6 144,23.8 164.3,23.4 167.4,43.4 186.6,50 182.7,69.9 198.5,82.6 188,100 198.5,117.4 182.7,130.1 186.6,150 167.4,156.6 164.3,176.6 144,176.2 134.2,194 115.3,186.7 100,200 84.7,186.7 65.8,194 56,176.2 35.7,176.6 32.6,156.6 13.4,150 17.3,130.1 1.5,117.4 12,100 1.5,82.6 17.3,69.9 13.4,50 32.6,43.4 35.7,23.4 56,23.8 65.8,6 84.7,13.3';

/** The chalkboard menu on the shop wall: the newest pizza, drawn in chalk, with a NEW sticker. */
export function MenuBoard({ className = 'dc-chalk' }: { className?: string }) {
  const price = calculateTotals({ ...NEW_PIZZA.base, pieces: buildPieces(NEW_PIZZA.tops, seeded(3)), quantity: 1 }, 'pickup').unit;
  const chalk = { fill: 'none', stroke: '#F3EEDD', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg className={className} viewBox="0 0 200 150" role="img" aria-label={`Chalkboard menu: new on the menu, ${NEW_PIZZA.name}, ${fmt(price)}`}>
      <rect x="4" y="4" width="192" height="142" rx="6" fill="#2F3B33" stroke="#A0652A" strokeWidth="8" />
      <rect x="8" y="8" width="184" height="134" rx="3" fill="none" stroke="rgba(255,255,255,.05)" strokeWidth="6" />
      {/* chalk smudges */}
      <path d="M20 120q30-6 60 0M120 30q20-4 40 2" stroke="rgba(243,238,221,.08)" strokeWidth="10" fill="none" strokeLinecap="round" />
      <text x="84" y="27" textAnchor="middle" fontFamily="Caveat, 'Comic Sans MS', cursive" fontWeight="700" fontSize="16" fill="#F3EEDD" letterSpacing="1">New on the menu</text>
      <path d="M34 33q50 5 100 0" {...chalk} strokeWidth="1.6" opacity=".7" />
      {/* the pizza, drawn in chalk */}
      <g transform="translate(62 84)">
        <circle r="34" {...chalk} strokeWidth="3" />
        <circle r="28" fill="none" stroke="#9FD38A" strokeWidth="2.4" strokeDasharray="5 3" opacity=".9" />
        <circle r="26" fill="rgba(159,211,138,.12)" />
        {[[-11, -10], [10, -6], [-4, 12], [14, 12]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="5.5" fill="none" stroke="#F49A8E" strokeWidth="2.2" />)}
        {[[2, -16, 20], [-16, 4, -30], [6, 2, 60]].map(([x, y, r], i) => <path key={i} d="M-5 0q5-5 10 0q-5 5-10 0z" transform={`translate(${x} ${y}) rotate(${r})`} fill="none" stroke="#7BD394" strokeWidth="1.8" />)}
        {[[-14, 18], [18, -16], [-20, -4], [0, 22]].map(([x, y], i) => <rect key={i} x={x - 2.5} y={y - 2.5} width="5" height="5" fill="none" stroke="#F3EEDD" strokeWidth="1.6" transform={`rotate(15 ${x} ${y})`} />)}
        {[[-6, -2], [8, 18], [20, 2], [-12, -18]].map(([x, y], i) => <path key={i} d={`M${x} ${y}l3 1`} stroke="#FF8A6B" strokeWidth="2" strokeLinecap="round" />)}
        <path d="M-40 -30l6 6M40 -30l-6 6M-42 30l6-5" {...chalk} strokeWidth="1.5" opacity=".6" />
      </g>
      {/* name and price */}
      <text x="140" y="70" textAnchor="middle" fontFamily="Caveat, 'Comic Sans MS', cursive" fontWeight="700" fontSize="18" fill="#FFE29A">The Pool</text>
      <text x="140" y="88" textAnchor="middle" fontFamily="Caveat, 'Comic Sans MS', cursive" fontWeight="700" fontSize="18" fill="#FFE29A">Party</text>
      <text x="140" y="104" textAnchor="middle" fontFamily="Caveat, 'Comic Sans MS', cursive" fontSize="11" fill="#F3EEDD">pesto · tomato · feta</text>
      <text x="140" y="126" textAnchor="middle" fontFamily="Caveat, 'Comic Sans MS', cursive" fontWeight="700" fontSize="19" fill="#F3EEDD">{fmt(price)}</text>
      <path d="M122 130q18 4 36 0" {...chalk} strokeWidth="1.4" opacity=".7" />
      {/* the NEW! sticker */}
      <g transform="translate(150 2) rotate(14 25 25)">
        <g transform="scale(.25)"><polygon points={BURST} fill="#c00000" /></g>
        <text x="25" y="31" textAnchor="middle" fontFamily="Anton, Impact, 'Arial Narrow', sans-serif" fontSize="15" fill="#f6ede6">NEW!</text>
      </g>
    </svg>
  );
}

/** Things bought at the market, shown in the shop. */
function Decor({ owned, hidden }: { owned: string[]; hidden: string[] }) {
  const has = (id: string) => owned.includes(id) && !hidden.includes(id);
  return (
    <div aria-hidden="true">
      {has('lights') && (
        <svg className="dc-lights" viewBox="0 0 400 30" preserveAspectRatio="none">
          <path d="M0 6 Q100 26 200 6 T400 6" stroke="#2B2118" strokeWidth="1.5" fill="none" />
          {Array.from({ length: 13 }, (_, i) => <circle key={i} cx={15 + i * 30} cy={10 + Math.abs(Math.sin((i + 0.5) / 13 * Math.PI * 2)) * 8} r="5" fill={['#FFC94A', '#F26B5B', '#7BD394', '#8DB6FF'][i % 4]} className="bulb" />)}
        </svg>
      )}
      <MenuBoard />
      {has('neon') && (
        <svg className="dc-neon" viewBox="0 0 70 70"><path d="M35 8L62 58H8z" fill="none" stroke="#FF5FA2" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="32" cy="40" r="4" fill="#FF5FA2" /><circle cx="42" cy="48" r="3" fill="#FF5FA2" /><path d="M8 58q27 10 54 0" stroke="#FFC94A" strokeWidth="4" fill="none" /></svg>
      )}
      {has('plants') && (
        <svg className="dc-plants" viewBox="0 0 60 60"><path d="M18 40h24l-3 18H21z" fill="#B5552E" />
          <path d="M30 40c-12-6-16-18-8-26 4 8 8 12 8 26zm0 0c12-6 16-18 8-26-4 8-8 12-8 26zm0 0c0-12-2-20 0-30 2 10 0 18 0 30z" fill="#2F8F46" /></svg>
      )}
      {has('tip-jar') && (
        <svg className="dc-jar" viewBox="0 0 40 48"><path d="M10 6h20v5c4 3 5 6 5 11v18a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5V22c0-5 1-8 5-11z" fill="#CFE8F2" stroke="#7FA8BA" strokeWidth="1.5" />
          <circle cx="15" cy="36" r="5" fill="#FFC94A" stroke="#8A5A00" /><circle cx="25" cy="38" r="5" fill="#FFC94A" stroke="#8A5A00" />
          <rect x="9" y="18" width="22" height="9" rx="1.5" fill="#fff" /><text x="20" y="25" textAnchor="middle" fontSize="7" fontWeight="800" fill="#2B2118">TIPS</text></svg>
      )}
      {has('brick-oven') && (
        <svg className="dc-oven" viewBox="0 0 90 70"><path d="M5 70V36a40 32 0 0 1 80 0v34z" fill="#B5552E" />
          <path d="M5 46h80M5 58h80M25 36v10M45 30v16M65 36v10M15 58v12M35 58v12M55 58v12M75 58v12" stroke="#8E3F1F" strokeWidth="2" />
          <path d="M27 70V50a18 14 0 0 1 36 0v20z" fill="#2B1810" /><path d="M32 70c3-10 7-7 9-14 3 8 6 5 8 14z" fill="#FF8A2A" className="flame" /></svg>
      )}
      {has('disco-ball') && (
        <svg className="dc-disco" viewBox="0 0 60 80"><path d="M30 0v18" stroke="#6B6B6B" strokeWidth="2" /><circle cx="30" cy="44" r="24" fill="#B9C2CC" />
          <g className="disco-spin"><path d="M6 44h48M8 32h44M8 56h44M30 20v48M20 22q-8 22 0 44M40 22q8 22 0 44" stroke="#E9EEF3" strokeWidth="1.5" fill="none" /></g>
          <circle cx="22" cy="36" r="4" fill="#fff" className="sparkle" /><circle cx="40" cy="52" r="3" fill="#fff" className="sparkle s2" /></svg>
      )}
      {has('bench') && (
        <svg className="dc-bench" viewBox="0 0 90 40"><rect x="2" y="14" width="86" height="8" rx="3" fill="#A0652A" /><rect x="2" y="4" width="86" height="7" rx="3" fill="#B8783A" />
          <path d="M10 22v16M80 22v16" stroke="#6B4320" strokeWidth="5" strokeLinecap="round" /></svg>
      )}
    </div>
  );
}

/** What a customer is thinking about, shown in a little thought bubble. */
function thought(t: Ticket, frac: number, mood: string | null): string {
  if (mood) return mood === 'happy' ? '😍' : mood === 'ok' ? '😐' : '😠';
  if (frac < 0.2) return '😤';
  if (frac < 0.4) return '⏰';
  if (t.usual) return '❤️';
  const first = Object.keys(t.toppings)[0];
  const d = Object.keys(t.drinks)[0];
  const pics: Record<string, string> = { pepperoni: '🍕', sausage: '🌭', ham: '🍖', bacon: '🥓', chicken: '🍗', mushrooms: '🍄', 'green-peppers': '🫑', 'red-onion': '🧅', 'black-olives': '🫒', tomato: '🍅', jalapenos: '🌶️', spinach: '🥬', corn: '🌽', pineapple: '🍍', mozzarella: '🧀', parmesan: '🧀', feta: '🧀', basil: '🌿', 'chili-flakes': '🌶️', oregano: '🌿' };
  if (d && DRINK_BY[d]?.kind === 'shake' && frac > 0.7) return '🥤';
  return (first && pics[first]) || '🍕';
}

/** Loyalty hearts for a regular. */
export function Hearts({ n, label }: { n: number; label?: string }) {
  return (
    <span className="hearts" role="img" aria-label={label ?? `${n} of ${MAX_HEARTS} loyalty hearts`}>
      {Array.from({ length: MAX_HEARTS }, (_, i) => <span key={i} className={i < n ? 'on' : ''}>♥</span>)}
    </span>
  );
}

const presetPrice = (pr: Preset) => calculateTotals({ ...pr.base, pieces: buildPieces(pr.tops, seeded(3)), quantity: 1 }, 'pickup').unit;
const topsOf = (tops: Record<string, number>) => Object.entries(tops).map(([id, n]) => (n > 1 ? `double ${ING_BY[id].name.toLowerCase()}` : ING_BY[id].name.toLowerCase()));
const countTops = (ids: string[]) => ids.reduce<Record<string, number>>((m, id) => ({ ...m, [id]: (m[id] ?? 0) + 1 }), {});

/** What's on the counter menu board: today's special, your own pizzas, then the house pizzas. */
function boardMenu(special: Preset, mine: MenuPizza[]): { items: BoardItem[]; details: MenuLine[] } {
  const details: MenuLine[] = [
    { name: special.name, price: fmt(presetPrice(special)), tops: topsOf(countTops(special.tops)), tag: 'Today’s special' },
    ...mine.map((m) => ({ name: m.name, price: fmt(m.price), tops: topsOf(m.toppings), tag: 'Your pizza' })),
    ...PRESETS.filter((p) => p.id !== special.id).map((p) => ({ name: p.name, price: fmt(presetPrice(p)), tops: topsOf(countTops(p.tops)), tag: p.isNew ? 'New!' : undefined })),
  ];
  return { items: details.map((d) => ({ name: d.name, price: d.price, tag: d.tag })), details };
}

/** The theme on show: the player's choice, or the calendar's. */
export const activeSeason = (pick: Season | 'auto'): Season => (pick === 'auto' ? seasonOf(new Date()) : pick);

/** The shop: the customer in front of you, the line behind them, and their order ticket. */
export function ShopCounter() {
  const { s, store } = usePizzaBuilder();
  const [menuOpen, setMenuOpen] = useState(false);
  const sh = s.shop;
  if (!sh || sh.over) return null;
  const t = sh.queue[0];
  const r = sh.reaction;
  const here = sh.arrived > 0;
  const inLine = sh.queue.slice(1, Math.max(1, sh.arrived));
  const lines = ticketLines(s.pizza, t, sh.asked);
  const known = lines.filter((l) => !l.unknown);
  const done = known.filter((l) => l.ok).length;
  const unknown = lines.filter((l) => l.unknown).length;
  const frac = sh.patienceLeft / t.patience;
  const barColor = frac > 0.5 ? '#6E7F21' : frac > 0.25 ? '#D89A00' : '#C42F20';
  const served = sh.results.length + (sh.pending ? 1 : 0);
  const owed = r && !r.collected ? r.pay + r.tip : 0;
  const lastRes = sh.results[sh.results.length - 1];
  const walkedOut = !sh.pending && !!lastRes && lastRes.ticket.id === t.id && lastRes.walkedOut;
  const atDoor = here && t.kind === 'delivery' && !!sh.drive && (sh.step === 'ready' || !!r);
  const house = HOUSE_BY[t.houseId ?? ''];
  const lastReply = [...sh.chat].reverse().find((m) => m.from === 'them')?.text ?? '';
  const missing = (['size', 'crust', 'drinks'] as const).filter((q) => !knows(t, q, sh.asked));
  const unknownHint = missing.length ? `e.g. “What ${missing[0] === 'drinks' ? 'would you like to drink' : missing[0] + ' would you like'}?”` : t.usual ? 'e.g. “What’s the usual?”' : 'Type a message…';
  const ev = EVENTS[sh.event];
  const special = PRESETS.find((p) => p.id === sh.special) ?? dailySpecial(sh.day);
  const { items: boardItems, details: boardDetails } = boardMenu(special, s.profile.menu);
  const reg = t.regular ? REGULAR_BY[t.regular] : null;
  const hearts = sh.hearts && sh.hearts.id === t.regular ? sh.hearts.after : reg ? s.profile.hearts[reg.id] ?? 0 : 0;
  const season = activeSeason(s.profile.season);
  const mood = r ? r.mood : frac < 0.25 ? 'upset' : 'waiting';
  const anim = r ? (r.stars === 3 ? ' dance' : r.mood === 'upset' ? ' sad' : '') : frac < 0.35 ? ' tap' : s.owned.includes('disco-ball') && !s.profile.hidden.includes('disco-ball') ? ' sway' : '';
  const step = sh.step;
  const sliceOk = !!sh.slice && sh.slice.count === t.slices;
  const extraLines = [
    { key: 'bake', label: sh.bake ? `Baked: ${sh.bake.verdict.toLowerCase().replace(/!$/, '')}` : 'Bake until golden', ok: !!sh.bake && sh.bake.penalty === 0, bad: !!sh.bake && sh.bake.penalty > 0 },
    { key: 'slice', label: sh.slice ? `Cut into ${sh.slice.count} slices${sliceOk ? '' : ` (wanted ${t.slices})`}` : `Cut into ${t.slices} slices`, ok: sliceOk && sh.slice!.penalty === 0, bad: !!sh.slice && sh.slice.penalty > 0 },
    ...(t.kind === 'delivery' ? [{ key: 'drive', label: sh.drive ? (sh.drive.skipped ? 'Delivered (drive skipped)' : `Delivered in ${Math.round(sh.drive.seconds)}s`) : `Drive to ${HOUSE_BY[t.houseId ?? '']?.label ?? 'their house'}`, ok: !!sh.drive, bad: false }] : []),
  ];
  const serveLabel = step === 'build' ? '🔥 Bake it' : step === 'oven' ? 'In the oven…' : step === 'slice' ? 'Slicing…' : step === 'drive' ? 'Driving…'
    : t.kind === 'delivery' && !sh.drive ? '🚗 Drive it there'
    : t.kind === 'delivery' ? (!sh.called ? '🔔 Ring the doorbell' : sh.called === 'coming' ? 'Waiting at the door…' : `Give order ${t.no ?? ''} to ${t.name}`)
    : !sh.called ? `📣 Call number ${t.no ?? ''}`
    : sh.called === 'coming' ? `Number ${t.no ?? ''} is coming…`
    : t.kind === 'counter' ? `Give order ${t.no ?? ''} to ${t.name}` : `Bag order ${t.no ?? ''} for ${t.name}`;

  return (
    <div className={`shop ev-${sh.event}`} aria-labelledby="shop-h">
      <div className="shop-top">
        <h3 id="shop-h" className="shop-day">Day {sh.day} · {here || r ? `Customer ${Math.min(served + (r ? 0 : 1), sh.total)} of ${sh.total}` : `${served} of ${sh.total} served`}</h3>
        <button type="button" className="btn btn-soft btn-sm" onClick={store.toggleSound} aria-pressed={s.soundOn} aria-label={s.soundOn ? 'Sound on. Turn sound off' : 'Sound off. Turn sound on'}>{s.soundOn ? '🔊' : '🔇'}</button>
        <RoomButton size="sm" />
        <button type="button" className="btn btn-soft btn-sm" onClick={() => store.openBook('levels')} aria-haspopup="dialog">📖 Chef’s book</button>
        <button type="button" className="btn btn-soft btn-sm register-btn" onClick={store.openRegister} aria-haspopup="dialog">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="10" rx="2" /><path d="M6 11V6h9v5M15 8h3l2 3" /><path d="M7 15h2M11 15h2M15 15h2M7 18h10" /></svg>
          Cash register
          <span className="register-amt"><CoinIcon size={18} />{fmt(sh.coins)}</span>
        </button>
        <button type="button" className="btn btn-sm btn-drinks" onClick={store.goToMarket}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 16v-4l2-5h11l4 5h1v4z" /><circle cx="7" cy="17" r="2" /><circle cx="17" cy="17" r="2" /></svg>
          Close up &amp; go to market
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={store.exitShop}>Exit game</button>
      </div>
      <div className="shop-today">
        <div className="special-card">
          <span className="special-tag">Today’s special</span>
          <strong>{special.name}</strong>
          <span className="special-tops">{special.tops.filter((x, i, a) => a.indexOf(x) === i).map((id) => ING_BY[id].name).join(' · ')}</span>
          <span className="special-bonus">+$3 bonus</span>
        </div>
        {ev.id !== 'none' && <div className={'event-card ev-' + ev.id}><span aria-hidden="true">{ev.emoji}</span><div><strong>{ev.title}</strong><span>{ev.blurb}</span></div></div>}
      </div>

      <div className={'shop-scene-wrap' + (s.owned.includes('green-awning') && !s.profile.hidden.includes('green-awning') ? ' awning-green' : '') + ` season-${season}`}>
        <div className="scene-stack">
        <FirstPersonScene
          t={t} waiting={inLine} empty={!here} mood={mood} called={sh.called} aside={here && !r && step !== 'build'} nowServing={sh.nowServing} anim={anim} thought={thought(t, frac, r ? r.mood : null)}
          served={!!r} collected={!!r?.collected} walkedOut={walkedOut} gifted={sh.gifted}
          menu={boardItems} onOpenMenu={() => setMenuOpen(true)}
          decor={<Decor owned={s.owned} hidden={s.profile.hidden} />}
          overlay={<><SeasonDecor season={season} reduced={store.reduced()} /><EventDecor event={sh.event} reduced={store.reduced()} /></>}
          counter={<CounterThings owned={s.owned} order={s.profile.counterOrder} hidden={s.profile.hidden} />}
          money={owed > 0 && !atDoor ? <Money pays={t.pays} amount={fmt(owed)} /> : null}
          box={<><PizzaBox size={120} />{t.no && <span className="box-no">#{t.no}</span>}{t.firstVisit && sh.gifted && <span className="handoff-gift"><GiftBag size={44} /></span>}</>}
        />
        {atDoor && (
          <div className="scene-over">
            <Doorstep t={t} num={house?.num ?? 1} street={house?.street ?? ''} color={house?.color ?? '#C42F20'} called={sh.called} served={!!r} collected={!!r?.collected}
              mood={mood} anim={anim} weather={eventPerks(sh.event).weather} box={<><PizzaBox size={140} />{t.no && <span className="box-no">#{t.no}</span>}</>}
              money={owed > 0 ? <Money pays={t.pays} amount={fmt(owed)} /> : null}
              onRing={!r && !sh.called ? store.serve : undefined} />
          </div>
        )}
        </div>
          <div className="shop-bubble" aria-live="polite">
          {!here ? (
            <>
              <p className="shop-who">🚪 {served ? 'Nobody at the counter' : 'The shop is open!'}</p>
              <p className="shop-say">{served ? 'The counter is empty for a moment. Someone will come in soon…' : 'Waiting for the first customer to come in…'}</p>
            </>
          ) : (<>
          <p className="shop-who"><KindIcon kind={t.kind} /> {t.name} · {KIND_LABEL[t.kind]}{t.no && <span className="first-badge no-badge">No. {t.no}</span>}{t.firstVisit && <span className="first-badge">First visit</span>}{reg && <span className="first-badge regular-badge">Regular <Hearts n={hearts} /></span>}{t.daily && <span className="first-badge special-badge">Special</span>}</p>
          {r ? (
            <>
              <p className={'shop-say mood-' + r.mood}>{r.text}</p>
              {sh.hearts && sh.hearts.after !== sh.hearts.before && <p className="heart-change">{sh.hearts.after > sh.hearts.before ? `💖 ${t.name} likes you more!` : `💔 ${t.name} is disappointed.`}</p>}
              {owed > 0 && (
                <p className="shop-pay">
                  {t.pays === 'cash' ? 'Pays cash' : 'Pays by card'}: {fmt(r.pay)}{r.tip ? ` + ${fmt(r.tip)} tip` : ''}
                </p>
              )}
              {r.collected && r.pay + r.tip > 0 && <p className="shop-earn">+{fmt(r.pay + r.tip)} in the till</p>}
            </>
          ) : (
            <>
              <p className="shop-say">“{ticketSpeech(t, sh.asked)}”</p>
              {lastReply && <p className="shop-answer">“{lastReply}”</p>}
            </>
          )}
          </>)}
        </div>
      </div>
      {menuOpen && <MenuBoardDialog items={boardDetails} onClose={() => setMenuOpen(false)} onWrite={() => { setMenuOpen(false); store.openRoom('menu'); }} />}

      {!here ? (
        <div className="shop-ticket shop-ticket-wait">
          <div className="shop-ticket-h"><span>Order ticket</span><span className="muted">{sh.total - served} still to come</span></div>
          <p className="wait-door" aria-hidden="true">🚪🚶</p>
          <p className="patience-l">No order yet. When a customer comes in, their order shows up here. Customers come in one or two at a time, and the phone rings for pickup and delivery orders.</p>
        </div>
      ) : (
      <div className="shop-ticket">
        <div className="shop-ticket-h">
          <span>{t.no ? <span className="order-no">#{t.no}</span> : null}{t.usual ? 'The usual' : 'Order ticket'}</span>
          <span className="muted">{unknown ? `${unknown} to ask about` : `${done}/${known.length} done`}</span>
        </div>
        {reg && <p className="ticket-regular">{reg.quirk}</p>}
        {t.kind === 'delivery' && t.houseId && !sh.drive && (
          <div className="ticket-map"><DriveMap houseId={t.houseId} size={220} /><span>📍 {HOUSE_BY[t.houseId]?.label}</span></div>
        )}
        <ul className="shop-checks">
          {lines.map((c) => (
            <li key={c.key} className={c.unknown ? 'ask' : c.ok ? 'ok' : ''}>
              <span className="tick" aria-hidden="true">{c.unknown ? '?' : c.ok ? '✓' : ''}</span>
              {c.label}
              <span className="vh">{c.unknown ? ' (ask the customer)' : c.ok ? ' (done)' : ' (not yet)'}</span>
            </li>
          ))}
          {extraLines.map((c) => (
            <li key={c.key} className={'kitchen-line' + (c.ok ? ' ok' : c.bad ? ' bad' : '')}>
              <span className="tick" aria-hidden="true">{c.ok ? '✓' : c.bad ? '!' : ''}</span>
              {c.label}
              <span className="vh">{c.ok ? ' (done)' : c.bad ? ' (not quite right)' : ' (not yet)'}</span>
            </li>
          ))}
        </ul>
        {Object.keys(t.sides).some((id) => SIDE_BY[id]?.prep) && !r && <p className="prep-note">🧑‍🍳 Some sides are made to order: tap Sides to prepare them.</p>}

        {!r && <ChatBox name={t.name} chat={sh.chat} hint={unknownHint} onSend={store.talk} />}
        {!r && t.firstVisit && (
          <div className={'gift-row' + (sh.gifted ? ' given' : '')}>
            <GiftBag size={46} />
            <div>
              <p className="gift-t">{sh.gifted ? 'Gift bag given!' : `${t.name} is new here`}</p>
              <p className="gift-s">{sh.gifted ? 'A mini brownie or Swiss roll inside.' : 'Welcome them with the Pizzeria Pool mini gift bag.'}</p>
            </div>
            {!sh.gifted && <button type="button" className="btn btn-primary btn-sm" onClick={store.giveGift} disabled={s.supplies.brownies <= 0}>{s.supplies.brownies > 0 ? `Give gift bag (${s.supplies.brownies} left)` : 'Out of brownies'}</button>}
          </div>
        )}
        {!r && (
          <button type="button" className="btn btn-soft btn-sm candy-btn" onClick={store.giveCandy} disabled={s.candies <= 0 || sh.sweetened}>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l3 1-1 3zM21 16l-3-1 1-3z" fill="#E0508A" /><circle cx="12" cy="12" r="6" fill="#FF7AA8" /><path d="M9 10q3 4 6 0" stroke="#fff" strokeWidth="1.6" fill="none" /></svg>
            {sh.sweetened ? `${t.name} has a candy` : s.candies > 0 ? `Give a candy (${s.candies} left)` : 'No candies: buy some at the market'}
          </button>
        )}

        <div className="patience" role="progressbar" aria-label={`${t.name}’s patience`} aria-valuemin={0} aria-valuemax={t.patience} aria-valuenow={Math.ceil(sh.patienceLeft)}>
          <span style={{ width: `${Math.max(0, frac * 100)}%`, background: barColor }} />
        </div>
        <p className="patience-l">
          {r ? (owed > 0 ? `${t.name} is waiting for you to take the money.` : 'Next customer coming up…') : step === 'drive' ? 'The clock stops while you drive.' : atDoor && !sh.called ? `You’re at ${t.name}’s front door. Ring the doorbell!` : sh.called ? `You called number ${t.no}. The clock has stopped.` : step === 'ready' && t.kind !== 'delivery' ? `Ready! Call number ${t.no} (or type “Number ${t.no}!”) so ${t.name} comes to get it.` : `${Math.ceil(sh.patienceLeft)}s before ${t.name} gives up · each question costs 3s`}
        </p>

        {owed > 0 ? (
          <button type="button" className="btn btn-lg btn-collect" onClick={store.collect}>
            <CoinIcon size={24} /> Collect {fmt(owed)}
          </button>
        ) : (
          <button type="button" className={'btn btn-primary btn-lg shop-serve step-' + step} onClick={store.serve} disabled={!!r || step === 'oven' || step === 'slice' || step === 'drive' || sh.called === 'coming'}>
            {serveLabel}
          </button>
        )}
        {!r && step === 'build' && <p className="patience-l">Build it, then bake it, slice it and hand it over.</p>}
        {!r && step === 'ready' && <button type="button" className="btn btn-ghost btn-sm" onClick={store.openPhoto}>📸 Take a photo first</button>}
      </div>
      )}
    </div>
  );
}
