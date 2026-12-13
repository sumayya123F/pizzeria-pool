// Sundae Shore: the extra screens. The seaside scene with decorations and seasons, level-up and sticker
// celebrations, the Shore Book, the chore mini-games, the supplies and decor shelves and the challenges.
import { useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent } from 'react';
import { Customer } from '../components/shop/Customer';
import { fmt } from '../lib/svg';
import { FLAVOUR_BY } from './data';
import { Scoop, Stars } from './art';
import { useFrame, cap } from './kit';
import { ICE_REGULARS, itemSpeech, type OrderItem } from './orders';
import type { IceSave } from './parlour';
import {
  COLLECTION, LEVELS, MAX_HEARTS, STICKERS, levelOf, levelProgress, nextLevel, storySoFar, type IceLevel, type Sticker,
} from './progress';
import {
  DECOR, DIAL_ZONE, JAM_WIGGLES, SEASONS, SUPPLIES, dialAt, inZone, wiggle, type ChoreId, type Decor, type Review, type Season,
} from './shopdays';
import { CHALLENGES, type ChallengeDef } from './challenges';

/* ---------- the seaside scene ---------- */

const THEMES: Record<string, [string, string]> = {
  'theme-candy': ['#FF9EB7', '#FFFFFF'],
  'theme-mint': ['#7FD8B5', '#5A3220'],
  'theme-sunset': ['#FF9A4C', '#FFE07A'],
  'theme-lantern': ['#2B3A6E', '#8DB6FF'],
  'theme-gold': ['#E8B830', '#FFF6D0'],
};
/** The seaside backdrop: sky, sun, sea, the awning, your decorations and the season. `sun` moves through the day. */
export function ShoreScene({ sun = 0.2, theme = 'theme-candy', decor = [], season, heat = false }: { sun?: number; theme?: string; decor?: readonly string[]; season?: Season; heat?: boolean }) {
  const [a, b] = THEMES[theme] ?? THEMES['theme-candy'];
  const on = (id: string) => decor.includes(id);
  return (
    <svg className={'ic-sea' + (heat ? ' heat' : '')} viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="ic-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="ic-sky-a" /><stop offset="1" className="ic-sky-b" /></linearGradient>
      </defs>
      <rect width="400" height="200" fill="url(#ic-sky)" />
      {heat && <rect width="400" height="200" fill="#FF8A3C" opacity=".18" />}
      <circle cx={40 + sun * 320} cy={70 - Math.sin(sun * Math.PI) * 40} r={heat ? 26 : 20} className="ic-sun" />
      <g className="ic-cloud"><ellipse cx="90" cy="40" rx="26" ry="9" /><ellipse cx="104" cy="34" rx="16" ry="10" /></g>
      <g className="ic-cloud b"><ellipse cx="300" cy="28" rx="22" ry="8" /><ellipse cx="312" cy="23" rx="13" ry="8" /></g>
      {on('lighthouse') && <g transform="translate(330 70)"><path d="M6 40h16l-3-38h-10z" fill="#fff" /><path d="M7 30h14v5H7zM8 18h12v5H8z" fill="#E8475F" /><rect x="9" y="-6" width="10" height="8" fill="#FFD36E" className="ic-blink" /><path d="M7 -6h14l-7-7z" fill="#3A3A4A" /><path d="M0 42h30v4H0z" fill="#6B6B6B" /></g>}
      <rect y="110" width="400" height="40" className="ic-sea-a" />
      <path d="M0 118q20-6 40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0t40 0v10H0z" className="ic-sea-b ic-wave" />
      <rect y="146" width="400" height="54" className="ic-sand" />
      {on('kite') && <g className="ic-kite" transform="translate(60 52)"><path d="M0 0q14-10 28 0q-14 10-28 0z" fill="#FFB52E" /><circle cx="22" cy="-1" r="2" fill="#3A2A3F" /><path d="M0 0l-8 6M-8 6l-4 26" stroke="#7A6680" strokeWidth="1" fill="none" /></g>}
      {on('palm') && <g transform="translate(14 120)"><path d="M10 60q-2-30 4-46" stroke="#8A5A33" strokeWidth="5" fill="none" /><path d="M14 14q-16-10-26 2M14 14q14-14 28-2M14 14q-4-16 8-20M14 14q-12 4-16 14M14 14q12 2 18 14" stroke="#3FAF6A" strokeWidth="6" fill="none" strokeLinecap="round" /></g>}
      {on('pier-sign') && <g transform="translate(16 128)"><rect x="8" y="10" width="5" height="40" fill="#8A5A33" /><rect x="0" y="0" width="56" height="20" rx="3" fill="#C98F4E" stroke="#8A5A33" strokeWidth="2" /><text x="28" y="14" textAnchor="middle" fontSize="8" fontWeight="800" fill="#3A1A00">PIER END</text></g>}
      {on('surfboard') && <g transform="translate(360 112) rotate(10)"><ellipse cx="10" cy="34" rx="9" ry="34" fill="#7FC4F5" stroke="#3B6FB6" strokeWidth="2" /><path d="M10 2v64" stroke="#FFF" strokeWidth="3" /></g>}
      {on('lifebuoy') && <g transform="translate(338 150)"><circle r="12" fill="none" stroke="#E8475F" strokeWidth="7" /><circle r="12" fill="none" stroke="#fff" strokeWidth="7" strokeDasharray="9.4 9.4" /></g>}
      {on('ropes') && <g>{[60, 150, 250, 340].map((x) => <rect key={x} x={x} y="168" width="7" height="28" rx="2" fill="#8A5A33" />)}<path d="M64 172q45 16 90 0q50 16 100 0q45 16 90 0" stroke="#D9B98A" strokeWidth="4" fill="none" /></g>}
      <path d="M0 0h400v22H0z" fill={a} />
      {Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${i * 40} 0h20v22q-10 12-20 0z`} fill={b} />)}
      {Array.from({ length: 10 }, (_, i) => <path key={'p' + i} d={`M${i * 40 + 20} 22q10 12 20 0z`} fill={a} />)}
      {theme === 'theme-lantern' && [50, 150, 250, 350].map((x) => <g key={x} transform={`translate(${x} 34)`}><path d="M0-6v6" stroke="#3A3A4A" /><ellipse rx="6" ry="8" cy="6" fill="#FF7A4C" className="ic-blink" /></g>)}
      {on('bunting') && <g><path d="M0 40q100 16 200 0q100 16 200 0" stroke="#7A6680" fill="none" />{Array.from({ length: 16 }, (_, i) => { const x = i * 25 + 6; const y = 40 + Math.sin(((x % 200) / 200) * Math.PI) * 8; return <path key={i} d={`M${x} ${y}l10 0l-5 11z`} fill={['#FF8FB1', '#7FD8B5', '#FFD36E', '#7FC4F5'][i % 4]} />; })}</g>}
      {on('lights') && <g>{Array.from({ length: 20 }, (_, i) => <circle key={i} cx={i * 20 + 10} cy={28 + (i % 2) * 3} r="2.6" fill={['#FFE07A', '#FF8FB1', '#9FE0E8'][i % 3]} className={i % 2 ? 'ic-blink' : 'ic-blink b'} />)}</g>}
      {on('shells') && <g>{Array.from({ length: 12 }, (_, i) => <path key={i} transform={`translate(${i * 34 + 10} 186)`} d="M0 6q6-14 12 0z" fill={['#FFD3C4', '#FFF1C9', '#F7A1B5'][i % 3]} stroke="#C98F4E" strokeWidth="1" />)}</g>}
      {season && <SeasonBits season={season} />}
    </svg>
  );
}
function SeasonBits({ season }: { season: Season }) {
  const color = { winter: '#FFFFFF', spring: '#FFB7CF', summer: '#FFE07A', autumn: '#E08A3C' }[season];
  return (
    <g className={'ic-season ' + season}>
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`translate(${(i * 71) % 400} ${(i * 37) % 90})`}>
          <g className="ic-fall" style={{ animationDelay: `${(i % 6) * 0.9}s` }}>
            {season === 'winter' ? <circle r="2.6" fill={color} /> : season === 'summer' ? <circle r="1.6" fill={color} opacity=".8" /> : <ellipse rx="3.4" ry="2" fill={color} transform={`rotate(${i * 40})`} />}
          </g>
        </g>
      ))}
    </g>
  );
}

/* ---------- celebrations ---------- */

const CONFETTI = ['#FF8FB1', '#7FD8B5', '#FFD36E', '#7FC4F5', '#C3A6F0'];
export function Confetti({ off }: { off?: boolean }) {
  if (off) return null;
  return <div className="ic-confetti" aria-hidden="true">{Array.from({ length: 30 }, (_, i) => <span key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.12}s`, background: CONFETTI[i % CONFETTI.length] }} />)}</div>;
}

export function LevelUp({ level, reduced, onClose }: { level: IceLevel; reduced: boolean; onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="ic-modal-bd" role="presentation" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="ic-modal ic-levelup" role="dialog" aria-modal="true" aria-labelledby="ic-lv-h">
        <Confetti off={reduced} />
        <p className="ic-lv-badge" aria-hidden="true">Lv {level.n}</p>
        <p className="ic-eyebrow">Level up!</p>
        <h2 id="ic-lv-h">{level.name}</h2>
        <p className="ic-lv-unlock"><strong>Unlocked:</strong> {level.unlock}</p>
        <button ref={ref} type="button" className="ic-btn go big" onClick={onClose}>Brilliant! ✨</button>
      </div>
    </div>
  );
}

export function StickerToast({ s, onDone }: { s: Sticker; onDone: () => void }) {
  useEffect(() => { const t = window.setTimeout(onDone, 3200); return () => window.clearTimeout(t); }, [s.id, onDone]);
  return (
    <div className="ic-sticker-toast" role="status">
      <span className="ic-stk-art" aria-hidden="true">{s.emoji}</span>
      <span><small>Sticker earned!</small><strong>{s.title}</strong></span>
      <button type="button" className="ic-x" aria-label="Dismiss" onClick={onDone}>×</button>
    </div>
  );
}

/** The level badge with a bar to the next level and what it unlocks. */
export function LevelBar({ xp, compact }: { xp: number; compact?: boolean }) {
  const lv = levelOf(xp);
  const nx = nextLevel(xp);
  const pct = Math.round(levelProgress(xp) * 100);
  return (
    <div className={'ic-lvbar' + (compact ? ' compact' : '')}>
      <span className="ic-lv-chip">Lv {lv.n}</span>
      <div>
        <strong>{lv.name}</strong>
        <span className="ic-xpbar" role="progressbar" aria-label="Progress to the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><span style={{ width: `${pct}%` }} /></span>
        {!compact && <small>{nx ? `${nx.xp - xp} XP to Lv ${nx.n}: ${nx.unlock}` : 'Top level! You are a Sundae Legend.'}</small>}
      </div>
    </div>
  );
}

/* ---------- the Shore Book ---------- */

export type BookTab = 'levels' | 'stickers' | 'collection' | 'regulars' | 'reviews';
const BOOK_TABS: [BookTab, string][] = [['levels', '🏅 Levels'], ['stickers', '⭐ Stickers'], ['collection', '🍨 Collection'], ['regulars', '👋 Regulars'], ['reviews', '📝 Reviews']];

export function Book({ save, tab, setTab, onClose, onSeason }: { save: IceSave; tab: BookTab; setTab: (t: BookTab) => void; onClose: () => void; onSeason: (s: IceSave['season']) => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus(); }, []);
  const tabKeys = (e: RKeyboardEvent) => {
    const i = BOOK_TABS.findIndex(([t]) => t === tab);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const n = BOOK_TABS[(i + (e.key === 'ArrowRight' ? 1 : BOOK_TABS.length - 1)) % BOOK_TABS.length][0];
      setTab(n);
      (document.getElementById('ic-bt-' + n) as HTMLButtonElement | null)?.focus();
    }
  };
  return (
    <div className="ic-modal-bd" role="presentation" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ic-modal ic-book" role="dialog" aria-modal="true" aria-labelledby="ic-book-h">
        <header className="ic-book-h">
          <h2 id="ic-book-h">📖 The Shore Book</h2>
          <button ref={close} type="button" className="ic-btn sm alt" onClick={onClose}>Close ✕</button>
        </header>
        <div className="ic-tabs" role="tablist" aria-label="Book pages" onKeyDown={tabKeys}>
          {BOOK_TABS.map(([id, l]) => <button key={id} id={'ic-bt-' + id} type="button" role="tab" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} className={'ic-tab' + (tab === id ? ' on' : '')} onClick={() => setTab(id)}>{l}</button>)}
        </div>
        <div className="ic-book-body" role="tabpanel" aria-label={tab}>
          {tab === 'levels' && <LevelsPage save={save} onSeason={onSeason} />}
          {tab === 'stickers' && <StickersPage save={save} />}
          {tab === 'collection' && <CollectionPage save={save} />}
          {tab === 'regulars' && <RegularsPage save={save} />}
          {tab === 'reviews' && <ReviewList reviews={save.reviews} />}
        </div>
      </div>
    </div>
  );
}
function LevelsPage({ save, onSeason }: { save: IceSave; onSeason: (s: IceSave['season']) => void }) {
  const lv = levelOf(save.xp).n;
  const st = save.stats;
  return (
    <>
      <LevelBar xp={save.xp} />
      <ol className="ic-lv-list">
        {LEVELS.map((l) => <li key={l.n} className={l.n <= lv ? 'got' : ''}><span className="ic-lv-n">{l.n}</span><span><strong>{l.name}</strong> <small>· {l.xp} XP</small><br /><small>{l.unlock}</small></span></li>)}
      </ol>
      <dl className="ic-statgrid">
        {([['Served', st.served], ['Perfect', st.perfect], ['Best streak', st.bestStreak], ['Days', st.days], ['Rushes survived', st.rushes], ['Fixes', st.fixes], ['Sweeps', st.sweeps], ['Earned', fmt(st.earned)]] as const).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <h3 className="ic-sub">Season theme</h3>
      <div className="ic-pick" role="radiogroup" aria-label="Season theme">
        {[{ id: 'auto' as const, label: 'Follow the calendar', emoji: '📅' }, ...SEASONS].map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={save.season === s.id} className={'ic-tile' + (save.season === s.id ? ' on' : '')} onClick={() => onSeason(s.id)}>
            <span aria-hidden="true" style={{ fontSize: 24 }}>{s.emoji}</span><span className="ic-tile-n">{s.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
function StickersPage({ save }: { save: IceSave }) {
  const n = STICKERS.filter((s) => s.id in save.stickers).length;
  return (
    <>
      <p className="ic-note">{n} of {STICKERS.length} stickers collected</p>
      <ul className="ic-stickers">
        {STICKERS.map((s) => {
          const got = s.id in save.stickers;
          return <li key={s.id} className={got ? 'got' : ''}><span className="ic-stk-art" aria-hidden="true">{got ? s.emoji : '?'}</span><strong>{s.title}</strong><small>{s.desc}</small><span className="vh">{got ? 'Earned' : 'Not yet'}</span></li>;
        })}
      </ul>
    </>
  );
}
function CollectionPage({ save }: { save: IceSave }) {
  const got = new Set(save.collection);
  const all = [...COLLECTION, ...save.inventions.map((f) => ({ id: 'f:' + f.id, name: f.name, group: 'flavour' as const }))];
  const n = all.filter((c) => got.has(c.id)).length;
  return (
    <>
      <p className="ic-note">{n} of {all.length} collected. Serve something well (1 star or better) to add it.</p>
      {(['flavour', 'treat', 'special'] as const).map((g) => (
        <section key={g}>
          <h3 className="ic-sub">{g === 'flavour' ? 'Flavours' : g === 'treat' ? 'Treats' : 'Specials'}</h3>
          <ul className="ic-collect">
            {all.filter((c) => c.group === g).map((c) => {
              const have = got.has(c.id);
              const f = c.id.startsWith('f:') ? FLAVOUR_BY[c.id.slice(2)] ?? save.inventions.find((x) => x.id === c.id.slice(2)) : undefined;
              return (
                <li key={c.id} className={have ? 'got' : ''}>
                  {f ? <svg width="44" height="44" viewBox="0 0 60 60" aria-hidden="true"><Scoop x={30} y={30} r={22} f={have ? f : { color: '#CFC6D6' }} seed={4} /></svg>
                    : <span className="ic-col-e" aria-hidden="true">{have ? { 'k:scoop': '🍨', 'k:swirl': '🍦', 'k:sauce': '🌀', 'k:dip': '🍫', 'k:sundae': '🍧', 'k:shake': '🥤', 'k:lolly': '🍭', 'x:split': '🍌', 'x:tower': '🗼', 'x:party': '🎈', 'x:critic': '🎩' }[c.id] ?? '✨' : '?'}</span>}
                  <small>{have ? c.name : '???'}</small>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
export function Hearts({ n }: { n: number }) {
  return <span className="ic-hearts" aria-label={`${n} of ${MAX_HEARTS} hearts`}>{Array.from({ length: MAX_HEARTS }, (_, i) => <span key={i} aria-hidden="true" className={i < n ? 'on' : ''}>♥</span>)}</span>;
}
function RegularsPage({ save }: { save: IceSave }) {
  return (
    <ul className="ic-regs">
      {ICE_REGULARS.map((r) => {
        const v = save.visits[r.id] ?? 0;
        if (!v) return <li key={r.id} className="locked"><span className="ic-reg-face" aria-hidden="true">?</span><span><strong>Someone new</strong><small>Comes by from day {r.day}.</small></span></li>;
        const story = storySoFar(r.id, v);
        return (
          <li key={r.id}>
            <span className="ic-reg-face" aria-hidden="true"><Customer look={r.look} mood="happy" size={56} /></span>
            <span>
              <strong>{r.name}</strong> <Hearts n={save.hearts[r.id] ?? 0} />
              <small>{r.quirk} · {v} visit{v > 1 ? 's' : ''}</small>
              <em>The usual: {r.usual.map((u) => itemSpeech({ ...u, id: '' } as OrderItem)).join(' and ')}</em>
              {story.length > 0 && <ol className="ic-story">{story.map((t, i) => <li key={i}>{t}</li>)}</ol>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
export function ReviewList({ reviews, max }: { reviews: readonly Review[]; max?: number }) {
  if (!reviews.length) return <p className="ic-note">No reviews yet. Serve some customers and they’ll start talking!</p>;
  return (
    <ul className="ic-reviews">
      {reviews.slice(0, max ?? reviews.length).map((r, i) => (
        <li key={i} className={r.critic ? 'critic' : ''}>
          <Stars n={r.stars} label={`${r.stars} of 3 stars`} />
          <p>{r.critic ? r.text : `“${r.text}”`}</p>
          <small>{r.critic ? '🎩 ' : ''}{r.name} · day {r.day}</small>
        </li>
      ))}
    </ul>
  );
}

/* ---------- chores ---------- */

export function ChoreGame({ id, sfx, reduced, onDone, onClose }: { id: ChoreId; sfx: (s: 'whoosh' | 'tap' | 'ding' | 'aww' | 'pop') => void; reduced: boolean; onDone: () => void; onClose: () => void }) {
  return (
    <section className="ic-station ic-chore" aria-label="Chore">
      {id === 'spill' && <Sweep sfx={sfx} onDone={onDone} />}
      {id === 'jam' && <Unjam sfx={sfx} onDone={onDone} />}
      {id === 'freezer' && <FreezerFix sfx={sfx} reduced={reduced} onDone={onDone} />}
      <button type="button" className="ic-btn alt sm" onClick={onClose}>Later</button>
    </section>
  );
}
const PILES = Array.from({ length: 8 }, (_, i) => ({ x: 8 + ((i * 37) % 80), y: 14 + ((i * 53) % 66), c: ['#FF6FB0', '#7FD8B5', '#FFD36E', '#7FC4F5'][i % 4] }));
function Sweep({ sfx, onDone }: { sfx: (s: 'whoosh' | 'ding') => void; onDone: () => void }) {
  const [gone, setGone] = useState<number[]>([]);
  const down = useRef(false);
  const sweep = (i: number) => {
    if (gone.includes(i)) return;
    const g = [...gone, i];
    setGone(g);
    sfx('whoosh');
    if (g.length === PILES.length) { sfx('ding'); window.setTimeout(onDone, 300); }
  };
  return (
    <>
      <header className="ic-st-h"><span className="ic-st-emoji" aria-hidden="true">🧹</span><div><h2>Sweep the sprinkles <small>· {gone.length}/{PILES.length}</small></h2></div></header>
      <div className="ic-floor" onPointerDown={() => { down.current = true; }} onPointerUp={() => { down.current = false; }} onPointerLeave={() => { down.current = false; }}>
        {PILES.map((p, i) => !gone.includes(i) && (
          <button key={i} type="button" className="ic-pile" style={{ left: `${p.x}%`, top: `${p.y}%`, ['--c' as string]: p.c }} aria-label={`Sweep pile ${i + 1}`}
            onClick={() => sweep(i)} onPointerEnter={() => { if (down.current) sweep(i); }}>
            {Array.from({ length: 6 }, (_, k) => <i key={k} style={{ transform: `rotate(${k * 60}deg) translateY(-${6 + (k % 3) * 3}px)` }} />)}
          </button>
        ))}
      </div>
      <p className="ic-st-hint">Tap each pile, or hold and swipe across the floor, to sweep it all up.</p>
    </>
  );
}
function Unjam({ sfx, onDone }: { sfx: (s: 'tap' | 'ding' | 'aww') => void; onDone: () => void }) {
  const [n, setN] = useState(0);
  const [last, setLast] = useState<'l' | 'r' | null>(null);
  const go = (d: 'l' | 'r') => {
    if (n >= JAM_WIGGLES) return;
    if (!wiggle(last, d)) { sfx('aww'); return; }
    setLast(d);
    const k = n + 1;
    setN(k);
    sfx('tap');
    if (k >= JAM_WIGGLES) { sfx('ding'); window.setTimeout(onDone, 300); }
  };
  return (
    <>
      <header className="ic-st-h"><span className="ic-st-emoji" aria-hidden="true">🔧</span><div><h2>Unjam the scooper <small>· {n}/{JAM_WIGGLES}</small></h2></div></header>
      <div className="ic-st-stage" onKeyDown={(e) => { if (e.key === 'ArrowLeft') go('l'); if (e.key === 'ArrowRight') go('r'); }}>
        <svg viewBox="0 0 200 140" className="ic-svg" role="img" aria-label={`Scooper wiggled ${n} of ${JAM_WIGGLES} times`}>
          <g transform={`translate(100 110) rotate(${last === 'l' ? -18 : last === 'r' ? 18 : 0})`} style={{ transition: 'transform .12s' }}>
            <rect x="-7" y="-80" width="14" height="70" rx="7" fill="#9DB6CC" />
            <circle cy="-90" r="22" fill="#CFE0EE" stroke="#9DB6CC" strokeWidth="4" />
            {n < JAM_WIGGLES && <path d="M-10 -96l20 12M10 -96l-20 12" stroke="#D9334A" strokeWidth="4" strokeLinecap="round" />}
          </g>
        </svg>
      </div>
      <p className="ic-st-hint">Wiggle it left, then right, then left… ({JAM_WIGGLES} wiggles). Arrow keys work too.</p>
      <div className="ic-row center">
        <button type="button" className="ic-btn big" onClick={() => go('l')}>◀ Left</button>
        <button type="button" className="ic-btn big" onClick={() => go('r')}>Right ▶</button>
      </div>
    </>
  );
}
function FreezerFix({ sfx, reduced, onDone }: { sfx: (s: 'tap' | 'ding' | 'aww') => void; reduced: boolean; onDone: () => void }) {
  const [t, setT] = useState(0);
  const [hits, setHits] = useState(0);
  const done = hits >= 3;
  useFrame(!done, (dt) => setT((x) => x + dt * (reduced ? 0.6 : 1)));
  const v = dialAt(t);
  const stop = () => {
    if (done) return;
    if (inZone(v)) { const h = hits + 1; setHits(h); sfx(h >= 3 ? 'ding' : 'tap'); if (h >= 3) window.setTimeout(onDone, 300); }
    else { sfx('aww'); setHits((h) => Math.max(0, h - 1)); }
  };
  const ang = -80 + v * 160;
  const za = -80 + DIAL_ZONE[0] * 160, zb = -80 + DIAL_ZONE[1] * 160;
  const pt = (a: number, r: number) => [100 + Math.sin((a * Math.PI) / 180) * r, 110 - Math.cos((a * Math.PI) / 180) * r];
  const [x1, y1] = pt(za, 80), [x2, y2] = pt(zb, 80);
  return (
    <>
      <header className="ic-st-h"><span className="ic-st-emoji" aria-hidden="true">❄️</span><div><h2>Fix the freezer <small>· {hits}/3</small></h2></div></header>
      <div className="ic-st-stage">
        <svg viewBox="0 0 200 130" className="ic-svg" role="img" aria-label={inZone(v) ? 'Needle in the blue zone: press Stop now!' : 'Needle swinging'}>
          <path d="M20 110a80 80 0 0 1 160 0" fill="none" stroke="#FFB3C0" strokeWidth="14" />
          <path d={`M${x1} ${y1}A80 80 0 0 1 ${x2} ${y2}`} fill="none" stroke="#3F8FE0" strokeWidth="16" />
          <g transform={`rotate(${ang} 100 110)`}><path d="M100 110V36" className="ic-needle" strokeWidth="5" strokeLinecap="round" /></g>
          <circle cx="100" cy="110" r="8" className="ic-needle-c" />
        </svg>
      </div>
      <p className="ic-st-hint">Press Stop when the needle is in the blue zone. Three good stops fix it.</p>
      <button type="button" className="ic-hold wide" onClick={stop} disabled={done}>Stop! ⏹</button>
    </>
  );
}

/* ---------- supplies and decor shelves ---------- */

export function SuppliesShelf({ save, wallet, onBuy }: { save: IceSave; wallet: number; onBuy: (id: string) => void }) {
  return (
    <section className="ic-panel">
      <p className="ic-note">Every cone, cup, topping, splash of milk and lolly stick gets used up. Restock here in the morning; a rush restock during the day costs double.</p>
      <ul className="ic-shop">
        {SUPPLIES.map((u) => {
          const n = save.supplies[u.id];
          return (
            <li key={u.id}><span className="ic-shop-e" aria-hidden="true">{u.emoji}</span>
              <span><strong>{u.name}: {n}</strong><small className={n <= 3 ? 'ic-warn' : ''}>{n === 0 ? 'All gone!' : n <= 3 ? 'Running low' : 'Plenty'} · a pack is {u.pack}</small></span>
              <button type="button" className="ic-btn sm" disabled={wallet < u.price} onClick={() => onBuy(u.id)}>+{u.pack} · {fmt(u.price)}</button></li>
          );
        })}
      </ul>
    </section>
  );
}
export function DecorShelf({ save, wallet, level, onBuy, onTheme, onToggle }: { save: IceSave; wallet: number; level: number; onBuy: (d: Decor) => void; onTheme: (id: string) => void; onToggle: (id: string) => void }) {
  return (
    <section className="ic-panel">
      <div className="ic-decor-preview"><ShoreScene theme={save.theme} decor={save.decor.filter((d) => !save.hidden.includes(d))} /></div>
      <ul className="ic-shop">
        {DECOR.map((d) => {
          const own = save.decor.includes(d.id);
          const locked = d.level > level;
          return (
            <li key={d.id} className={locked ? 'locked' : ''}><span className="ic-shop-e" aria-hidden="true">{d.emoji}</span>
              <span><strong>{d.name}{d.set ? ' · Pier set' : ''}</strong><small>{d.blurb}</small></span>
              {locked ? <span className="ic-owned muted">Level {d.level}</span>
                : !own ? <button type="button" className="ic-btn sm" disabled={wallet < d.price} onClick={() => onBuy(d)}>{fmt(d.price)}</button>
                  : d.slot === 'theme' ? (save.theme === d.id ? <span className="ic-owned">✓ In use</span> : <button type="button" className="ic-btn sm" onClick={() => onTheme(d.id)}>Use</button>)
                    : <button type="button" className="ic-btn sm alt" aria-pressed={!save.hidden.includes(d.id)} onClick={() => onToggle(d.id)}>{save.hidden.includes(d.id) ? 'Put out' : '✓ Out'}</button>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- challenges ---------- */

export function ChallengeList({ save, daily, onPlay, onBack }: { save: IceSave; daily: { def: ChallengeDef; date: string }; onPlay: (id: string, daily: boolean) => void; onBack: () => void }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  const today = save.daily?.date === daily.date ? save.daily : null;
  const fmtScore = (d: ChallengeDef, n: number) => `${n}${d.unit === '%' ? '%' : d.unit === 's' ? 's' : ' ' + d.unit}`;
  return (
    <section className="ic-panel ic-chal">
      <div className="ic-row"><button type="button" className="ic-btn alt sm" onClick={onBack}>← Parlour</button></div>
      <h1 ref={h} tabIndex={-1}>🏆 Shore Challenges</h1>
      <p className="ic-note">Short shifts with every station open and bottomless tubs. Score 1 to 3 stars and beat your best.</p>
      <div className="ic-daily">
        <span className="ic-chal-e" aria-hidden="true">📆</span>
        <span><small className="ic-eyebrow">Daily challenge · {daily.date}</small><strong>{daily.def.name}</strong><small>{daily.def.blurb} Same orders for everyone today!</small>
          {today && <small>Today’s best: {fmtScore(daily.def, today.best)} · <Stars n={today.stars} /></small>}</span>
        <button type="button" className="ic-btn go" onClick={() => onPlay(daily.def.id, true)}>Play daily</button>
      </div>
      <ul className="ic-chal-list">
        {CHALLENGES.map((c) => {
          const b = save.challenges[c.id];
          return (
            <li key={c.id}>
              <span className="ic-chal-e" aria-hidden="true">{c.emoji}</span>
              <span><strong>{c.name}</strong><small>{c.blurb}</small>
                <small>⭐ {fmtScore(c, c.stars[0])} · ⭐⭐ {fmtScore(c, c.stars[1])} · ⭐⭐⭐ {fmtScore(c, c.stars[2])}</small>
                {b ? <small className="ic-best">Best {fmtScore(c, b.best)} <Stars n={b.stars} /></small> : <small>Not played yet</small>}</span>
              <button type="button" className="ic-btn" onClick={() => onPlay(c.id, false)} aria-label={`Play ${c.name}`}>Play</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
export interface ChallengeOutcome { def: ChallengeDef; daily: boolean; score: number; stars: number; best: boolean; xp: number }
export function ChallengeResult({ r, reduced, onAgain, onList, onHome }: { r: ChallengeOutcome; reduced: boolean; onAgain: () => void; onList: () => void; onHome: () => void }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  return (
    <section className="ic-results ic-panel ic-chal-res">
      {r.stars === 3 && <Confetti off={reduced} />}
      <p className="ic-eyebrow">{r.daily ? 'Daily challenge' : 'Challenge'} · {r.def.name}</p>
      <h1 ref={h} tabIndex={-1}>{r.stars === 3 ? 'Three stars!' : r.stars === 2 ? 'Great run!' : r.stars === 1 ? 'Nice try!' : 'Keep practising!'}</h1>
      <Stars n={r.stars} label={`${r.stars} of 3 stars`} />
      <div className="ic-res-nums">
        <p className="big"><strong>{r.score}{r.def.unit === '%' ? '%' : r.def.unit === 's' ? 's' : ''}</strong><span>{r.def.unit === '%' || r.def.unit === 's' ? 'score' : r.def.unit}{r.best ? ' · new best!' : ''}</span></p>
        <p><strong>+{r.xp}</strong><span>XP</span></p>
      </div>
      <div className="ic-row center">
        <button type="button" className="ic-btn go big" onClick={onAgain}>Try again ↻</button>
        <button type="button" className="ic-btn" onClick={onList}>All challenges</button>
        <button type="button" className="ic-btn alt" onClick={onHome}>Back to the parlour</button>
      </div>
    </section>
  );
}
export { cap };
