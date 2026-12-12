// The shop seen through your own eyes: you stand behind the counter. Customers come in through the door,
// wait in line, step up to order, and families sit down at the tables to eat. A big menu board stands on the
// counter, the fridge with the brownies is at your side, and your hands hand over the pizza box.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Look, Ticket } from '../../game/shop';
import { Customer, KindIcon, type Mood } from './Customer';
import { GiftBag } from '../GiftBag';
import './fp.css';

/** A spot in the scene, in % of its width (x) and height (y), feet at (x, y). */
type Spot = { x: number; y: number; w: number };

const DOOR: Spot = { x: 88, y: 56, w: 5 };
const FRONT: Spot = { x: 55, y: 81, w: 19 };
const QUEUE: Spot[] = [{ x: 74, y: 64, w: 9.5 }, { x: 81, y: 61, w: 8.4 }, { x: 88, y: 59, w: 7.6 }];
const TABLES: { x: number; y: number; s: number }[] = [{ x: 13, y: 70, s: 1 }, { x: 35, y: 66, s: 0.86 }, { x: 22, y: 58, s: 0.7 }];
const SEAT_GAP = 5;
const EAT_MS = 32_000;

export interface SeatGroup { id: string; table: number; looks: Look[]; eating: boolean; until: number; leaving?: boolean }

function seatSpot(table: number, i: number, n: number, kid: boolean): Spot {
  const t = TABLES[table];
  const x = t.x + (i - (n - 1) / 2) * SEAT_GAP * t.s;
  return { x, y: t.y - 3.6 * t.s, w: (kid ? 5.6 : 7.2) * t.s };
}

/** Someone who walks from `from` to `to` (left/top/width transitions). */
function Walker({ to, from, z, className = '', children }: { to: Spot; from?: Spot; z: number; className?: string; children: ReactNode }) {
  const [at, setAt] = useState<Spot>(from ?? to);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current && from) {
      first.current = false;
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setAt(to)));
      return () => cancelAnimationFrame(id);
    }
    first.current = false;
    setAt(to);
  }, [to.x, to.y, to.w]); // eslint-disable-line react-hooks/exhaustive-deps
  const moving = at.x !== to.x || at.y !== to.y;
  return (
    <div className={'fp-person ' + className + (moving ? ' walking' : '')} style={{ left: `${at.x}%`, top: `${at.y}%`, width: `${at.w}cqw`, zIndex: z }}>
      {children}
    </div>
  );
}

function Table({ table, eating, reserved, z }: { table: number; eating: boolean; reserved: boolean; z: number }) {
  const t = TABLES[table];
  return (
    <svg className="fp-table" viewBox="0 0 120 60" style={{ left: `${t.x}%`, top: `${t.y}%`, width: `${21 * t.s}cqw`, zIndex: z }} aria-hidden="true">
      <path d="M22 26v32M98 26v32M40 26v26M80 26v26" stroke="#6B4320" strokeWidth="5" strokeLinecap="round" />
      <ellipse cx="60" cy="22" rx="58" ry="13" fill="#B8783A" />
      <ellipse cx="60" cy="19" rx="58" ry="13" fill="#D9A066" />
      <ellipse cx="60" cy="19" rx="50" ry="9" fill="#FFF4E0" opacity=".55" />
      {eating ? (
        <g>
          <ellipse cx="60" cy="18" rx="22" ry="7" fill="#C4883F" />
          <ellipse cx="60" cy="17" rx="18" ry="5.4" fill="#C8321F" />
          <ellipse cx="60" cy="16.6" rx="16" ry="4.6" fill="#FFE29A" />
          {[[-8, -1], [4, 1], [10, -1.5], [-2, -2.5]].map(([x, y], i) => <circle key={i} cx={60 + x} cy={17 + y} r="1.8" fill="#B3302A" />)}
          <path d="M60 17l-15 3M60 17l15 3M60 17l0-5" stroke="#C4883F" strokeWidth=".8" />
          <rect x="16" y="12" width="7" height="9" rx="1.5" fill="#CFE8F2" /><rect x="98" y="12" width="7" height="9" rx="1.5" fill="#F2B5C4" />
        </g>
      ) : reserved ? (
        <g><rect x="49" y="12" width="22" height="7" rx="2" fill="#fff" /><text x="60" y="17.4" textAnchor="middle" fontSize="4.4" fontWeight="800" fill="#C42F20">RESERVED</text></g>
      ) : (
        <g><circle cx="60" cy="16" r="3.4" fill="#fff" stroke="#C9B79C" /><path d="M58 14l4 4M62 14l-4 4" stroke="#E0C9A6" strokeWidth=".8" /></g>
      )}
    </svg>
  );
}

/** The big menu on the counter, facing you. */
export interface BoardItem { name: string; price: string; tag?: string }
function CounterMenu({ items, onOpen }: { items: BoardItem[]; onOpen?: () => void }) {
  return (
    <button type="button" className="fp-menu" onClick={onOpen} aria-label="Open the menu board" disabled={!onOpen}>
      <svg viewBox="0 0 160 130" aria-hidden="true">
        <path d="M20 126l12-30M140 126l-12-30" stroke="#6B4320" strokeWidth="6" strokeLinecap="round" />
        <rect x="6" y="4" width="148" height="104" rx="8" fill="#6B4320" />
        <rect x="12" y="10" width="136" height="92" rx="4" fill="#2F3B33" />
        <text x="80" y="27" textAnchor="middle" fontFamily="Caveat, 'Comic Sans MS', cursive" fontWeight="700" fontSize="17" fill="#FFE29A">Menu</text>
        <path d="M54 31q26 4 52 0" stroke="#F3EEDD" strokeWidth="1.2" fill="none" opacity=".7" />
        {items.slice(0, items.length > 5 ? 4 : 5).map((it, i) => (
          <g key={i} transform={`translate(0 ${44 + i * 13})`}>
            <text x="20" y="0" fontFamily="Caveat, 'Comic Sans MS', cursive" fontSize="11.5" fontWeight="700" fill={it.tag ? '#9FD38A' : '#F3EEDD'}>{it.name.length > 20 ? it.name.slice(0, 19) + '…' : it.name}</text>
            <text x="140" y="0" textAnchor="end" fontFamily="Caveat, 'Comic Sans MS', cursive" fontSize="11.5" fontWeight="700" fill="#FFE29A">{it.price}</text>
          </g>
        ))}
        {items.length > 5 && <text x="80" y="99" textAnchor="middle" fontFamily="Caveat, 'Comic Sans MS', cursive" fontSize="10" fill="#F3EEDD">+ {items.length - 4} more · tap to read</text>}
      </svg>
    </button>
  );
}

/** The fridge at your side, with brownies on the shelf. */
function Fridge({ open }: { open: boolean }) {
  return (
    <div className={'fp-fridge' + (open ? ' open' : '')} aria-hidden="true">
      <svg className="fp-fridge-body" viewBox="0 0 60 200">
        <rect x="0" y="0" width="60" height="200" rx="6" fill="#DDE6EC" />
        <rect x="4" y="6" width="52" height="188" rx="4" fill="#F4FAFD" />
        {[50, 95, 140].map((y) => <rect key={y} x="6" y={y} width="48" height="3" fill="#BFD0DA" />)}
        {[0, 1, 2].map((i) => <rect key={i} x={10 + i * 15} y="38" width="12" height="12" rx="1.5" fill="#4A2A1C" />)}
        <rect x="10" y="80" width="14" height="15" rx="3" fill="#F2C230" /><rect x="30" y="78" width="10" height="17" rx="3" fill="#E85A4F" />
        <rect x="10" y="122" width="38" height="18" rx="4" fill="#9FD38A" />
      </svg>
      <div className="fp-fridge-door">
        <svg viewBox="0 0 60 200"><rect x="0" y="0" width="60" height="200" rx="6" fill="#E9F0F4" stroke="#C5D3DC" strokeWidth="2" />
          <rect x="48" y="60" width="5" height="60" rx="2.5" fill="#9AAAB5" />
          <text x="30" y="40" textAnchor="middle" fontSize="9" fontWeight="800" fill="#C42F20">🍫 TREATS</text></svg>
      </div>
    </div>
  );
}

/** Your hands, holding a pizza box out to the customer. */
function Hands({ box }: { box: ReactNode }) {
  return (
    <div className="fp-hands" aria-hidden="true">
      <div className="fp-hands-box">{box}</div>
      <svg className="fp-hand l" viewBox="0 0 60 80"><path d="M10 80V40q0-14 14-18l16-4q10-2 12 8l-4 26H30v28z" fill="#E8B48F" /><path d="M0 80h40V64H0z" fill="#FFFFFF" /></svg>
      <svg className="fp-hand r" viewBox="0 0 60 80"><path d="M50 80V40q0-14-14-18l-16-4q-10-2-12 8l4 26h18v28z" fill="#E8B48F" /><path d="M60 80H20V64h40z" fill="#FFFFFF" /></svg>
    </div>
  );
}

/** The brownie gift: open the fridge, take a brownie, pop it in the gift bag, hand it over. */
function GiftMoment() {
  return (
    <div className="fp-gift" aria-hidden="true">
      <div className="fp-gift-bag"><GiftBag size={64} /></div>
      <div className="fp-gift-hand">
        <svg viewBox="0 0 50 70"><path d="M8 70V36q0-12 12-15l12-3q9-2 10 7l-3 22H25v23z" fill="#E8B48F" /><path d="M0 70h34V58H0z" fill="#FFFFFF" /></svg>
        <span className="fp-gift-brownie"><svg viewBox="0 0 24 18"><rect x="1" y="2" width="22" height="15" rx="2" fill="#4A2A1C" /><rect x="1" y="2" width="22" height="4" rx="2" fill="#6B3D27" /><circle cx="7" cy="9" r="1.2" fill="#2a160e" /><circle cx="15" cy="12" r="1.2" fill="#2a160e" /></svg></span>
      </div>
    </div>
  );
}

export interface FirstPersonSceneProps {
  t: Ticket;
  waiting: Ticket[];
  mood: Mood;
  /** extra animation class for the customer at the front (' dance', ' tap'…) */
  anim: string;
  thought: string;
  /** the order was handed over (or they walked out) */
  served: boolean;
  /** they took their order and are on their way */
  collected: boolean;
  walkedOut: boolean;
  gifted: boolean;
  menu: BoardItem[];
  onOpenMenu?: () => void;
  className?: string;
  /** wall decorations, counter things, season and event layers */
  decor?: ReactNode;
  /** weather and season effects over everything */
  overlay?: ReactNode;
  counter?: ReactNode;
  box: ReactNode;
  money?: ReactNode;
  /** nobody at the counter (multiplayer, before any customer comes in) */
  empty?: boolean;
  /** name tag / speech bubble over the person at the counter, and over people in line (by ticket id) */
  frontTag?: ReactNode;
  waitingTags?: Record<string, ReactNode>;
}

export function FirstPersonScene(p: FirstPersonSceneProps) {
  const { t } = p;
  const [groups, setGroups] = useState<SeatGroup[]>([]);
  const [giftAnim, setGiftAnim] = useState(false);
  const [giving, setGiving] = useState(false);
  useEffect(() => {
    if (!p.served || p.walkedOut) return;
    setGiving(true);
    const id = setTimeout(() => setGiving(false), 1800);
    return () => clearTimeout(id);
  }, [p.served, p.walkedOut, t.id]);
  const prevGift = useRef({ id: t.id, gifted: p.gifted });

  // a family sits down as soon as they come in; the one ordering joins them with the pizza
  useEffect(() => {
    if (t.kind !== 'counter' || !t.party?.length) return;
    setGroups((gs) => {
      if (gs.some((g) => g.id === t.id)) return gs;
      const table = freeTable(gs);
      const list = table === null ? evictOldest(gs) : gs;
      const tb = table ?? freeTable(list);
      if (tb === null) return gs;
      return [...list, { id: t.id, table: tb, looks: t.party!, eating: false, until: Infinity }];
    });
  }, [t.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!p.served) return;
    if (p.walkedOut) { setGroups((gs) => gs.map((g) => (g.id === t.id ? { ...g, leaving: true, until: Date.now() + 1200 } : g))); return; }
    if (!p.collected || t.kind !== 'counter') return;
    setGroups((gs) => {
      const mine = gs.find((g) => g.id === t.id);
      if (mine) return gs.map((g) => (g.id === t.id ? { ...g, looks: [...g.looks, t.look], eating: true, until: Date.now() + EAT_MS } : g));
      const tb = freeTable(gs);
      if (tb === null) return gs;
      return [...gs, { id: t.id, table: tb, looks: [t.look], eating: true, until: Date.now() + EAT_MS * 0.7 }];
    });
  }, [p.served, p.collected, p.walkedOut, t.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // finished eating: wave goodbye and go
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      setGroups((gs) => {
        let changed = false;
        const next = gs.flatMap((g) => {
          if (g.until <= now) { changed = true; return g.leaving ? [] : [{ ...g, leaving: true, until: now + 1200 }]; }
          return [g];
        });
        return changed ? next : gs;
      });
    }, 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const prev = prevGift.current;
    if (prev.id === t.id && !prev.gifted && p.gifted) {
      setGiftAnim(true);
      const id = setTimeout(() => setGiftAnim(false), 3000);
      prevGift.current = { id: t.id, gifted: p.gifted };
      return () => clearTimeout(id);
    }
    prevGift.current = { id: t.id, gifted: p.gifted };
  }, [t.id, p.gifted]);

  const mine = groups.find((g) => g.id === t.id);
  const goSit = p.collected && t.kind === 'counter' && !p.walkedOut;
  const frontTo: Spot = goSit && mine ? seatSpot(mine.table, mine.looks.length, mine.looks.length + 1, false)
    : p.collected ? DOOR : FRONT;

  return (
    <div className={'fp-scene ' + (p.className ?? '')} role="img" aria-label={sceneLabel(p, groups.length)}>
      <div className="fp-wall" aria-hidden="true">
        <div className="fp-window"><span className="fp-sun" /><span className="fp-hill" /></div>
        <div className={'fp-door' + (p.collected || p.waiting.length ? ' busy' : '')}><span className="fp-door-glass" /><span className="fp-door-sign">OPEN</span></div>
        <div className="fp-pictures"><span>🍕</span><span>🌊</span></div>
        {p.decor}
      </div>
      <div className="fp-floor" aria-hidden="true" />

      {TABLES.map((_, i) => {
        const g = groups.find((x) => x.table === i);
        return <Table key={i} table={i} eating={!!g?.eating} reserved={!!g && !g.eating} z={Math.round(TABLES[i].y * 10) + 2} />;
      })}
      {groups.map((g) => g.looks.map((look, i) => {
        const orderer = g.eating ? g.looks.length - 1 : -1;
        const kid = i !== orderer && i % 2 === 1;
        const n = g.looks.length + (g.id === t.id && !g.eating ? 1 : 0);
        return (
          <Walker key={`${g.id}-${i}`} from={g.id === t.id && !g.eating ? DOOR : undefined} to={g.leaving ? DOOR : seatSpot(g.table, i, n, kid)}
            z={Math.round(TABLES[g.table].y * 10)} className={'seated' + (g.leaving ? ' leaving' : '')}>
            <Customer look={look} mood={g.eating ? 'happy' : 'waiting'} size={60} />
          </Walker>
        );
      }))}

      {p.waiting.slice(0, 3).map((q, i) => (
        <Walker key={q.id} from={DOOR} to={QUEUE[i]} z={600 - i} className="queued">
          {p.waitingTags?.[q.id]}
          <Customer look={q.look} size={60} />
        </Walker>
      ))}

      {p.empty ? null : t.kind === 'counter' ? (
        <Walker key={t.id} from={QUEUE[0]} to={frontTo} z={goSit ? 700 : 760} className={'front' + (p.collected ? ' going' : '')}>
          {p.frontTag}
          {!p.collected && !p.frontTag && <span className="thought fp-thought" aria-hidden="true">{p.thought}</span>}
          <div className={'cust-anim' + p.anim}><Customer look={t.look} mood={p.mood} size={120} /></div>
        </Walker>
      ) : (
        <div className={'fp-call' + (p.collected ? ' done' : '')} aria-hidden="true">
          {p.frontTag ?? <span className="thought fp-thought">{p.thought}</span>}
          <div className={'cust-anim' + p.anim}><Customer look={t.look} mood={p.mood} size={70} /></div>
          <span className="fp-call-badge"><KindIcon kind={t.kind} /></span>
        </div>
      )}

      <div className="fp-counter" aria-hidden="true"><span className="fp-counter-top" /></div>
      {!p.empty && t.kind !== 'counter' && <div className={'fp-phone' + (p.served ? '' : ' ringing')} aria-hidden="true">📞</div>}
      {giftAnim && <Fridge open />}
      <CounterMenu items={p.menu} onOpen={p.onOpenMenu} />
      <div className="fp-register" aria-hidden="true">
        <svg viewBox="0 0 80 60"><path d="M6 58l6-26h56l6 26z" fill="#3E3A36" /><rect x="14" y="8" width="52" height="24" rx="4" fill="#59534D" /><rect x="20" y="13" width="40" height="12" rx="2" fill="#9FD38A" /><path d="M18 40h44M18 47h44" stroke="#7A736C" strokeWidth="3" strokeDasharray="6 4" /></svg>
      </div>
      {p.counter}
      {p.money}
      {p.served && !p.walkedOut && (giving || !p.collected) && <Hands box={p.box} />}
      {giftAnim && <GiftMoment />}
      {p.overlay && <div className="fp-overlay" aria-hidden="true">{p.overlay}</div>}
    </div>
  );
}

function freeTable(gs: SeatGroup[]): number | null {
  for (let i = 0; i < TABLES.length; i++) if (!gs.some((g) => g.table === i)) return i;
  return null;
}
function evictOldest(gs: SeatGroup[]): SeatGroup[] {
  const eating = gs.filter((g) => g.eating).sort((a, b) => a.until - b.until);
  return eating.length ? gs.filter((g) => g !== eating[0]) : gs;
}

function sceneLabel(p: FirstPersonSceneProps, tables: number): string {
  const who = p.t.kind === 'counter' ? `${p.t.name} is at the counter${p.t.party?.length ? ` with ${p.t.party.length} more, who sat down at a table` : ''}` : `${p.t.name} is on the phone`;
  return `Your pizzeria, seen from behind the counter. ${who}. ${p.waiting.length} waiting in line. ${tables} table${tables === 1 ? '' : 's'} taken.`;
}
