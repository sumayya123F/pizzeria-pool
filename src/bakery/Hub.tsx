// Bakery Bay's long game on screen: the level bar, the level-up popup, the Baker's Book, challenges, the
// decoration shop, the pantry, reviews, the shop's decorations and the season outside.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Customer } from '../components/shop/Customer';
import { fmt } from '../lib/svg';
import type { Sfx } from '../lib/sound';
import { BakeIcon, Rosa } from './art';
import { COLLECTION } from './career';
import { CHALLENGES, challengeStars, dailyChallenge, dateKey, CHALLENGE_BY, type ChallengeId } from './challenges';
import { REGULARS } from './day';
import {
  DECOR, LEVELS, MAX_LEVEL, PANTRY_IDS, PANTRY_MAX, PANTRY_PRICE, SEASONS, STICKERS, awningColor, levelProgress, nextUnlock, restock, restockCost, storyLine,
  type Decor, type LevelUnlock, type Review, type Season, type Sticker, type WeeklyEvent,
} from './progress';
import { INGREDIENTS, PRODUCTS, type IngId, type ProductId } from './recipes';
import type { BakerySave } from './save';

export const Stars = ({ n, of = 3 }: { n: number; of?: number }) => (
  <span className="bb-stars" aria-label={`${n} of ${of} stars`}>{Array.from({ length: of }, (_, i) => <span key={i} className={i < n ? 'on' : ''} aria-hidden="true">★</span>)}</span>
);

/* ---------- level bar and level-up ---------- */

export function LevelBar({ xp, compact = false }: { xp: number; compact?: boolean }) {
  const p = levelProgress(xp);
  const nx = nextUnlock(p.level);
  return (
    <div className={'bb-lvl' + (compact ? ' compact' : '')}>
      <span className="bb-lvl-badge" aria-hidden="true">{p.level}</span>
      <div className="bb-lvl-t">
        <span><b>Level {p.level}</b>{p.level < MAX_LEVEL ? ` · ${p.into}/${p.need} XP` : ' · Master Baker!'}</span>
        <span className="bb-lvl-bar" role="progressbar" aria-label="XP to the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p.frac * 100)}><i style={{ width: `${p.frac * 100}%` }} /></span>
        {!compact && nx && <small>Next unlock at level {nx.level}: {nx.emoji} <b>{nx.title}</b></small>}
      </div>
    </div>
  );
}

export function Confetti({ n = 26 }: { n?: number }) {
  return <div className="bb-confetti" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.06}s`, background: ['#FF6FA8', '#5BC0EB', '#FFD24A', '#7BD394', '#B68CFF'][i % 5] }} />)}</div>;
}

export function LevelUp({ level, unlocks, reduced, onClose }: { level: number; unlocks: LevelUnlock[]; reduced: boolean; onClose: () => void }) {
  const b = useRef<HTMLButtonElement>(null);
  useEffect(() => { b.current?.focus(); }, []);
  return (
    <div className="bb-confirm-bd" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      {!reduced && <Confetti />}
      <div className="bb-confirm bb-levelup" role="alertdialog" aria-modal="true" aria-labelledby="bb-lu-h">
        <span className="bb-lu-badge" aria-hidden="true">{level}</span>
        <h2 id="bb-lu-h">Level {level}!</h2>
        {unlocks.length ? unlocks.map((u) => <p key={u.perk} className="bb-lu-u"><span aria-hidden="true">{u.emoji}</span> <b>{u.title}</b><br />{u.desc}</p>) : <p>Rosa is proud of you.</p>}
        <div className="bb-actions"><button ref={b} type="button" className="bb-btn big" onClick={onClose}>Brilliant! 🥐</button></div>
      </div>
    </div>
  );
}

export function StickerToast({ s }: { s: Sticker }) {
  return <div className="bb-sticker-toast" role="status"><span className="bb-stk" aria-hidden="true">{s.emoji}</span><span><small>New sticker!</small><b>{s.name}</b></span></div>;
}

/* ---------- the shop scene: decorations and the season ---------- */

export function awningStyle(placed: Record<string, string>): CSSProperties {
  return { '--bb-aw': awningColor(placed) } as CSSProperties;
}
/** Decorations drawn over the shop floor. */
export function DecorScene({ placed }: { placed: Record<string, string> }) {
  const has = (id: string) => Object.values(placed).includes(id);
  return (
    <div className="bb-decor" aria-hidden="true">
      {has('ceil-bunting') && <svg className="bb-d-bunting" viewBox="0 0 400 24" preserveAspectRatio="none">{Array.from({ length: 16 }, (_, i) => <path key={i} d={`M${i * 25 + 2} 2h21l-10.5 18z`} fill={['#FF6FA8', '#5BC0EB', '#FFD24A', '#7BD394'][i % 4]} />)}<path d="M0 2h400" stroke="#8A6A55" strokeWidth="1.5" /></svg>}
      {has('ceil-lights') && <svg className="bb-d-lights" viewBox="0 0 400 24" preserveAspectRatio="none"><path d="M0 4q50 14 100 0t100 0 100 0 100 0" fill="none" stroke="#5A4A3A" strokeWidth="1.2" />{Array.from({ length: 16 }, (_, i) => <circle key={i} className="bb-bulb" style={{ animationDelay: `${(i % 4) * 0.4}s` }} cx={i * 25 + 12} cy={4 + Math.sin(((i * 25 + 12) / 100) * Math.PI) * 7} r="3.4" fill={['#FFE38A', '#FF9EC4', '#9CE0FF'][i % 3]} />)}</svg>}
      {has('win-flowers') && <svg className="bb-d-flowers" viewBox="0 0 120 34"><rect x="4" y="18" width="112" height="14" rx="3" fill="#B8783A" stroke="#7A4A20" strokeWidth="2" />{[14, 34, 54, 74, 94, 108].map((x, i) => <g key={i}><path d={`M${x} 18v-8`} stroke="#3E7A2A" strokeWidth="2" /><circle cx={x} cy={8} r="5" fill={['#FF6FA8', '#FFD24A', '#B68CFF'][i % 3]} /></g>)}</svg>}
      {has('win-shells') && <svg className="bb-d-shells" viewBox="0 0 300 20" preserveAspectRatio="none"><path d="M0 4q150 18 300 0" fill="none" stroke="#C9A46A" strokeWidth="1.5" />{Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i * 33 + 14} ${8 + Math.sin((i / 8) * Math.PI) * 6}l5 8h-10z`} fill={['#FFD9C2', '#FFF1E0', '#F7C1CF'][i % 3]} stroke="#C9A46A" />)}</svg>}
      {has('wall-lighthouse') && <svg className="bb-d-paint" viewBox="0 0 40 50"><rect x="1" y="1" width="38" height="48" rx="3" fill="#BFE6F7" stroke="#B8783A" strokeWidth="3" /><path d="M16 42l3-28h4l3 28z" fill="#fff" stroke="#E0403A" strokeWidth="2" /><path d="M17 26h8M18 34h7" stroke="#E0403A" strokeWidth="3" /><path d="M2 42h36v6H2z" fill="#5AB0DA" /><path d="M23 14l12-5v10z" fill="#FFE38A" opacity=".8" /></svg>}
      {has('wall-clock') && <svg className="bb-d-clock" viewBox="0 0 40 40"><circle cx="20" cy="20" r="14" fill="#FFF7EE" stroke="#8A5A2B" strokeWidth="3" />{Array.from({ length: 8 }, (_, i) => <path key={i} d="M20 3v-3" stroke="#8A5A2B" strokeWidth="3" transform={`rotate(${i * 45} 20 20)`} />)}<path d="M20 20V11M20 20l6 3" stroke="#4A2C17" strokeWidth="2" strokeLinecap="round" /></svg>}
      {has('floor-palm') && <svg className="bb-d-palm" viewBox="0 0 50 70"><path d="M15 50h20l-3 18H18z" fill="#E08A1E" stroke="#8A4A10" strokeWidth="2" /><path d="M25 50V24" stroke="#8A5A2B" strokeWidth="4" />{[-60, -25, 10, 45, 80].map((a, i) => <ellipse key={i} cx="25" cy="14" rx="5" ry="16" fill="#4FB892" stroke="#2F7A5A" strokeWidth="1.5" transform={`rotate(${a} 25 26)`} />)}</svg>}
      {has('floor-bench') && <svg className="bb-d-bench" viewBox="0 0 80 34"><rect x="4" y="12" width="72" height="8" rx="3" fill="#E2B985" stroke="#8A5A2B" strokeWidth="2" /><path d="M10 20v12M70 20v12" stroke="#8A5A2B" strokeWidth="4" /><rect x="6" y="2" width="68" height="6" rx="3" fill="#E2B985" stroke="#8A5A2B" strokeWidth="2" /></svg>}
    </div>
  );
}

export function SeasonFx({ season }: { season: Season }) {
  const glyph = { spring: '✿', summer: '✦', autumn: '❦', winter: '❄' }[season];
  return <div className={'bb-season s-' + season} aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ left: `${(i * 23 + 5) % 100}%`, animationDelay: `${i * 0.7}s` }}>{glyph}</i>)}</div>;
}

/* ---------- today's board: special, season, event ---------- */

export function TodayBoard({ special, season, event, priceOf }: { special?: ProductId; season: Season; event: WeeklyEvent | null; priceOf?: (p: ProductId) => number }) {
  const se = SEASONS[season];
  return (
    <div className="bb-board" aria-label="Today’s chalkboard">
      {special && <p><span className="bb-board-k">Today’s special</span> <BakeIcon id={special} size={26} /> <b>{PRODUCTS[special].name}</b> <em>+50%{priceOf ? ` · ${fmt(priceOf(special))}` : ''}</em></p>}
      <p><span className="bb-board-k">{se.emoji} {se.name}</span> <b>{se.dish}</b> <em>+30%</em></p>
      {event && <p className="ev"><span className="bb-board-k">{event.emoji} Event</span> <b>{event.name}</b> <small>{event.desc}</small></p>}
    </div>
  );
}

/* ---------- reviews ---------- */

export function ReviewsBoard({ reviews, max = 4 }: { reviews: Review[]; max?: number }) {
  if (!reviews.length) return null;
  return (
    <section className="bb-reviews" aria-label="Reviews">
      <h2 className="bb-h">What people say</h2>
      <ul>{reviews.slice(0, max).map((r, i) => <li key={i} className={r.critic ? 'critic' : ''}><Stars n={r.stars} /><p>“{r.text.replace(/^★+ /, '')}”</p><small>{r.name} · day {r.day}</small></li>)}</ul>
    </section>
  );
}

/* ---------- the pantry ---------- */

export function PantryPanel({ save, wallet, spend, persist, sfx }: { save: BakerySave; wallet: number; spend: (n: number, what: string) => boolean; persist: (s: BakerySave) => void; sfx: (s: Sfx) => void }) {
  const all = restockCost(save.pantry);
  const buy = (id?: IngId) => {
    const cost = restockCost(save.pantry, id);
    if (cost <= 0) return;
    if (spend(cost, id ? `${INGREDIENTS[id].name.toLowerCase()} for the bakery` : 'the bakery’s pantry')) { persist({ ...save, pantry: restock(save.pantry, id) }); sfx('chaching'); }
  };
  return (
    <section className="bb-pantry" aria-labelledby="bb-pan-h">
      <h2 id="bb-pan-h" className="bb-h">The pantry <small>each batch uses a scoop of what’s in it</small></h2>
      <ul>
        {PANTRY_IDS.map((i) => {
          const n = save.pantry[i];
          const cost = restockCost(save.pantry, i);
          return (
            <li key={i} className={n <= 3 ? 'low' : ''}>
              <span aria-hidden="true">{INGREDIENTS[i].emoji}</span>
              <span className="bb-pan-t"><b>{INGREDIENTS[i].name}</b><span className="bb-pan-bar" aria-hidden="true"><i style={{ width: `${(n / PANTRY_MAX) * 100}%` }} /></span><small>{n}/{PANTRY_MAX} scoops · {fmt(PANTRY_PRICE[i])} each</small></span>
              <button type="button" className="bb-btn sm alt" disabled={!cost || cost > wallet} onClick={() => buy(i)} aria-label={`Restock ${INGREDIENTS[i].name.toLowerCase()} for ${fmt(cost)}`}>{cost ? `+ ${fmt(cost)}` : 'Full'}</button>
            </li>
          );
        })}
      </ul>
      <div className="bb-actions"><button type="button" className="bb-btn" disabled={!all || all > wallet} onClick={() => buy()}>{all ? `Fill everything · ${fmt(all)}` : 'The pantry is full ✓'}</button></div>
    </section>
  );
}

/* ---------- decorating ---------- */

export function DecorShop({ save, level, wallet, spend, persist, sfx }: { save: BakerySave; level: number; wallet: number; spend: (n: number, what: string) => boolean; persist: (s: BakerySave) => void; sfx: (s: Sfx) => void }) {
  const { owned, placed } = save.decor;
  const act = (d: Decor) => {
    if (d.level > level) return;
    if (!owned.includes(d.id)) {
      if (d.price > wallet || !spend(d.price, d.name.toLowerCase())) return;
      persist({ ...save, decor: { owned: [...owned, d.id], placed: { ...placed, [d.slot]: d.id } } });
      sfx('chaching');
      return;
    }
    const on = placed[d.slot] === d.id;
    const next = { ...placed };
    if (on) { if (d.slot === 'awning') return; delete next[d.slot]; } else next[d.slot] = d.id;
    persist({ ...save, decor: { owned, placed: next } });
    sfx('tap');
  };
  return (
    <section className="bb-decshop" aria-labelledby="bb-dec-h">
      <h2 id="bb-dec-h" className="bb-h">Decorate the shop <small>💰 {fmt(wallet)}</small></h2>
      <div className="bb-dec-preview" style={awningStyle(placed)}><div className="bb-floor mini"><div className="bb-awning" aria-hidden="true" /><DecorScene placed={placed} /><span className="bb-dec-rosa"><Rosa size={46} /></span></div></div>
      <div className="bb-shop-grid">
        {DECOR.map((d) => {
          const own = owned.includes(d.id);
          const on = placed[d.slot] === d.id;
          const locked = d.level > level;
          return (
            <div key={d.id} className={'bb-up' + (on ? ' own' : '')}>
              <span className="bb-up-e" aria-hidden="true">{d.color ? <span className="bb-swatch" style={{ background: d.color }} /> : d.emoji}</span>
              <div><b>{d.name}</b><small>{locked ? `🔒 Level ${d.level}` : d.desc}</small></div>
              <button type="button" className="bb-btn sm" disabled={locked || (!own && d.price > wallet) || (on && d.slot === 'awning')} onClick={() => act(d)} aria-pressed={own ? on : undefined}>
                {locked ? `Lv ${d.level}` : !own ? (d.price ? fmt(d.price) : 'Free') : on ? 'On show ✓' : 'Put up'}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- the Baker's Book ---------- */

type BookTab = 'levels' | 'stickers' | 'made' | 'regulars' | 'reviews';
export function Book({ save, onClose }: { save: BakerySave; onClose: () => void }) {
  const [tab, setTab] = useState<BookTab>('levels');
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  const p = levelProgress(save.xp);
  const tabs: { id: BookTab; label: string }[] = [{ id: 'levels', label: '🎖️ Levels' }, { id: 'stickers', label: `🌟 Stickers ${save.stickers.length}/${STICKERS.length}` }, { id: 'made', label: '🥐 Collection' }, { id: 'regulars', label: '💛 Regulars' }, { id: 'reviews', label: '📰 Reviews' }];
  return (
    <div className="bb bb-page">
      <div className="bb-book">
        <header className="bb-book-head">
          <button type="button" className="bb-back" onClick={onClose} aria-label="Close the book">‹</button>
          <h1 ref={h} tabIndex={-1}>The Baker’s Book</h1>
        </header>
        <LevelBar xp={save.xp} />
        <div className="bb-book-tabs" role="tablist" aria-label="Book pages">
          {tabs.map((t) => <button key={t.id} type="button" role="tab" id={'bbt-' + t.id} aria-selected={tab === t.id} aria-controls="bb-book-page" className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </div>
        <div className="bb-book-page" id="bb-book-page" role="tabpanel" aria-labelledby={'bbt-' + tab}>
          {tab === 'levels' && (
            <ol className="bb-levels">
              <li className="got"><span className="bb-lvl-badge">1</span><div><b>Apprentice</b><small>Loaves, croissants, cookies and party cakes. Rosa teaches more each day.</small></div></li>
              {LEVELS.map((u) => <li key={u.level} className={u.level <= p.level ? 'got' : ''}><span className="bb-lvl-badge">{u.level}</span><div><b>{u.emoji} {u.title}</b><small>{u.desc}</small></div>{u.level > p.level && <span className="bb-lock">🔒</span>}</li>)}
            </ol>
          )}
          {tab === 'stickers' && (
            <ul className="bb-stickers">
              {STICKERS.map((s) => { const got = save.stickers.includes(s.id); return <li key={s.id} className={got ? 'got' : ''}><span className="bb-stk" aria-hidden="true">{got ? s.emoji : '?'}</span><b>{s.name}</b><small>{s.desc}</small><span className="vh">{got ? 'Earned' : 'Not yet'}</span></li>; })}
            </ul>
          )}
          {tab === 'made' && (
            <ul className="bb-collection">
              {COLLECTION.map((c) => { const n = save.made[c.id] ?? 0; return <li key={c.id} className={n ? 'got' : ''}><BakeIcon id={c.product} size={54} plain={!n} d={n ? 1 : 0} /><b>{n ? c.name : '???'}</b><small>{n ? `${n} made` : 'Not made yet'}</small></li>; })}
            </ul>
          )}
          {tab === 'regulars' && (
            <ul className="bb-regs">
              {REGULARS.map((r) => {
                const v = save.visits[r.id] ?? 0;
                const met = v > 0 || save.known.includes(r.id);
                return (
                  <li key={r.id} className={met ? 'got' : ''}>
                    <Customer look={r.look} mood={met ? 'happy' : 'waiting'} size={64} />
                    <div>
                      <b>{met ? r.name : 'Someone you haven’t met'}</b>
                      {met && <small>{'♥'.repeat(save.hearts[r.id] ?? 0)}{'♡'.repeat(5 - (save.hearts[r.id] ?? 0))} · {v} visit{v === 1 ? '' : 's'}</small>}
                      {met && <small>Usual: {save.known.includes(r.id) ? r.usual.map((w) => `${w.n} ${w.n > 1 ? PRODUCTS[w.product].plural : PRODUCTS[w.product].name.toLowerCase()}`).join(' + ') : '?'}</small>}
                      {met && <p className="bb-story">{Array.from({ length: Math.min(v, 5) }, (_, i) => <span key={i}>“{storyLine(r.id, i)}” </span>)}{!v && '…'}</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {tab === 'reviews' && (save.reviews.length ? <ReviewsBoard reviews={save.reviews} max={12} /> : <p className="bb-empty">No reviews yet. Open the shop!</p>)}
        </div>
      </div>
    </div>
  );
}

/* ---------- challenges ---------- */

export function ChallengeList({ save, onPlay, onClose }: { save: BakerySave; onPlay: (id: ChallengeId, seed: number, daily?: string) => void; onClose: () => void }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  const today = dateKey();
  const daily = dailyChallenge(today);
  const dc = CHALLENGE_BY[daily.id];
  const played = save.daily[today];
  return (
    <div className="bb bb-page">
      <div className="bb-book">
        <header className="bb-book-head">
          <button type="button" className="bb-back" onClick={onClose} aria-label="Back to the bakery">‹</button>
          <h1 ref={h} tabIndex={-1}>Baking Challenges</h1>
        </header>
        <article className="bb-chal daily">
          <span className="bb-chal-e" aria-hidden="true">📅</span>
          <div><span className="bb-board-k">Daily challenge · {today}</span><b>{dc.emoji} {dc.name}</b><small>{dc.goal} The same bake for everyone today.</small>{played !== undefined && <Stars n={played} />}</div>
          <button type="button" className="bb-btn" onClick={() => onPlay(daily.id, daily.seed, today)} aria-label={`Play the daily challenge: ${dc.name}`}>{played !== undefined ? 'Play again' : 'Play'}</button>
        </article>
        <div className="bb-chals">
          {CHALLENGES.map((c) => {
            const b = save.challenges[c.id];
            return (
              <article key={c.id} className="bb-chal">
                <span className="bb-chal-e" aria-hidden="true">{c.emoji}</span>
                <div><b>{c.name}</b><small>{c.goal}</small><small className="bb-chal-s">★ {c.stars[0]} · ★★ {c.stars[1]} · ★★★ {c.stars[2]} {c.unit}{c.lower ? ' or less' : ''}</small>
                  {b ? <span className="bb-chal-b"><Stars n={b.stars} /> Best: {b.best} {c.unit}</span> : <span className="bb-chal-b">Not played yet</span>}</div>
                <button type="button" className="bb-btn sm" onClick={() => onPlay(c.id, Math.floor(Math.random() * 1e9))} aria-label={`Play ${c.name}`}>Play</button>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ChallengeEnd({ id, score, best, daily, newBest, xp, reduced, onAgain, onBack }: { id: ChallengeId; score: number; best: number; daily?: string; newBest: boolean; xp: number; reduced: boolean; onAgain: () => void; onBack: () => void }) {
  const c = CHALLENGE_BY[id];
  const stars = challengeStars(c, score);
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, []);
  return (
    <div className="bb bb-page">
      {stars === 3 && !reduced && <Confetti />}
      <div className="bb-results">
        <p className="bb-eyebrow">{daily ? `Daily challenge · ${daily}` : 'Challenge'}</p>
        <h1 className="bb-title" ref={h} tabIndex={-1}>{c.emoji} {c.name}</h1>
        <div className="bb-big-stars"><Stars n={stars} /><span>{score} {c.unit}</span></div>
        {newBest && <p className="bb-best">🏆 New best!</p>}
        <p className="bb-meta">Best: {best} {c.unit} · +{xp} XP</p>
        <div className="bb-actions">
          {!daily && <button type="button" className="bb-btn big" onClick={onAgain}>Try again</button>}
          <button type="button" className="bb-btn alt" onClick={onBack}>All challenges</button>
        </div>
      </div>
    </div>
  );
}

