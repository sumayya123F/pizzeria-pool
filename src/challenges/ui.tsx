import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Shape } from '../components/art';
import { Customer, type Mood } from '../components/shop/Customer';
import { ICONS, shapeVM } from '../data/ingredients';
import type { Look } from '../game/shop';
import { makePortion, pieceTf, sortByLayer } from '../lib/scatter';
import { lsGet, lsSet } from '../lib/storage';
import { seeded } from '../lib/svg';
import type { PlacedPiece } from '../lib/types';
import { PLAYER_ID, type Standing } from './logic';

/* ---------- trophies, saved in the browser ---------- */

export type ChallengeId = 'bake' | 'toss' | 'taste' | 'dash';
export interface Cabinet { wins: Partial<Record<ChallengeId, number>>; played: Partial<Record<ChallengeId, number>>; best: Partial<Record<ChallengeId, number>> }

const CAB_KEY = 'pp-challenges-v1';
const NAME_KEY = 'pp-chef-name';

export function loadCabinet(): Cabinet {
  try {
    const c = JSON.parse(lsGet(CAB_KEY) ?? '{}');
    return { wins: c.wins ?? {}, played: c.played ?? {}, best: c.best ?? {} };
  } catch { return { wins: {}, played: {}, best: {} }; }
}
export function recordResult(id: ChallengeId, won: boolean, score: number): Cabinet {
  const c = loadCabinet();
  c.played[id] = (c.played[id] ?? 0) + 1;
  if (won) c.wins[id] = (c.wins[id] ?? 0) + 1;
  c.best[id] = Math.max(c.best[id] ?? 0, Math.round(score));
  lsSet(CAB_KEY, JSON.stringify(c));
  return c;
}
export const loadName = () => (lsGet(NAME_KEY) ?? '').slice(0, 14) || 'You';
export const saveName = (n: string) => lsSet(NAME_KEY, n.trim().slice(0, 14));

/* ---------- people ---------- */

/** A chef: a friendly face with a tall white hat. */
export function Chef({ look, mood = 'waiting', size = 90 }: { look: Look; mood?: Mood; size?: number }) {
  return (
    <div className="ch-chef" style={{ width: size }} aria-hidden="true">
      <svg className="ch-hat" viewBox="0 0 60 36" style={{ width: size * 0.62, left: size * 0.19, top: -size * 0.2 }}>
        <path d="M10 30V18a10 10 0 0 1 8-16 12 12 0 0 1 24 0 10 10 0 0 1 8 16v12z" fill="#fff" stroke="#D8CFC2" strokeWidth="2" />
        <rect x="10" y="26" width="40" height="8" rx="2" fill="#fff" stroke="#D8CFC2" strokeWidth="2" />
      </svg>
      <Customer look={look} mood={mood} size={size} />
    </div>
  );
}

/* ---------- pizza and ingredient art ---------- */

export function ToppingIcon({ id, size = 34 }: { id: string; size?: number }) {
  const icon = ICONS[id];
  if (!icon) return null;
  return <svg width={size} height={size} viewBox="-14 -14 28 28" aria-hidden="true">{icon.map((v, i) => <Shape key={i} v={v} />)}</svg>;
}

/** Crust colours from raw dough through golden to burnt. */
const crustFor = (heat: number) => (heat < 30 ? ['#E9D3A6', '#F1E1BE'] : heat < 62 ? ['#DDB677', '#E8C78F'] : heat < 94 ? ['#C4883F', '#D9A066'] : ['#3C2415', '#53341F']);

/** A pizza: sauce, cheese and the toppings you choose. `heat` browns the crust; `raw` is just dough. */
export function PizzaArt({ extras, seed = 1, heat = 79, raw = false, size = 180, premiumCheese = false }: { extras: readonly string[]; seed?: number; heat?: number; raw?: boolean; size?: number; premiumCheese?: boolean }) {
  const pieces = useMemo(() => {
    const rnd = seeded(seed * 31 + 7);
    let ps: PlacedPiece[] = [];
    for (const id of extras) ps = ps.concat(makePortion(id, null, ps, rnd));
    return sortByLayer(ps).map((p) => shapeVM(p.ingredientId, pieceTf(p, 0.92)));
  }, [extras, seed]);
  const [edge, fill] = raw ? crustFor(0) : crustFor(heat);
  return (
    <svg width={size} height={size} viewBox="-100 -100 200 200" role="img" aria-label={raw ? 'Pizza dough' : `Pizza with ${extras.length} toppings`}>
      <circle r="92" fill="rgba(0,0,0,.12)" cy="5" />
      <circle r="90" fill={edge} />
      <circle r="86" fill={fill} />
      {!raw && (
        <>
          <circle r="74" fill="#C8321F" opacity={heat >= 94 ? 0.6 : 1} />
          <circle r="70" fill={premiumCheese ? '#FFE9A8' : '#FFE29A'} opacity={heat < 30 ? 0.35 : 0.78} />
          {pieces.map((v, i) => <Shape key={i} v={v} />)}
        </>
      )}
      {raw && <circle r="60" fill="#F4E4C2" opacity=".7" />}
    </svg>
  );
}

/* ---------- time ---------- */

/** Calls `cb(elapsedSeconds, dtSeconds)` every frame while `active`. */
export function useFrame(cb: (t: number, dt: number) => void, active: boolean) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const t0 = performance.now();
    let last = t0;
    const loop = (now: number) => {
      ref.current((now - t0) / 1000, Math.min(0.1, (now - last) / 1000));
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}

/* ---------- shared screens ---------- */

export function Intro({ emoji, title, lead, rules, cta, onStart }: { emoji: string; title: string; lead: string; rules: string[]; cta: string; onStart: () => void }) {
  return (
    <div className="ch-intro">
      <p className="ch-emoji" aria-hidden="true">{emoji}</p>
      <h3>{title}</h3>
      <p className="ch-lead">{lead}</p>
      <ol className="ch-rules">{rules.map((r) => <li key={r}>{r}</li>)}</ol>
      <button type="button" className="btn btn-primary btn-lg" onClick={onStart} autoFocus>{cta}</button>
    </div>
  );
}

const COLORS = ['#E63B2E', '#FFC94A', '#2F8F46', '#3B6FB6', '#E0508A', '#F08A24'];
export function Confetti() {
  const bits = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ left: (i * 37) % 100, delay: (i % 7) * 0.12, color: COLORS[i % COLORS.length] })), []);
  return <>{bits.map((b, i) => <span key={i} className="cf" aria-hidden="true" style={{ left: b.left + '%', animationDelay: b.delay + 's', background: b.color }} />)}</>;
}

const MEDALS = ['🥇', '🥈', '🥉', '4th'];

/** Final standings of every chef, with the player highlighted. */
export function Standings({ list, unit = 'pts', note }: { list: Standing[]; unit?: string; note?: ReactNode }) {
  const top = Math.max(1, list[0]?.score ?? 1);
  return (
    <ol className="ch-stand" aria-label="Final standings">
      {list.map((s, i) => (
        <li key={s.id} className={'ch-row' + (s.id === PLAYER_ID ? ' me' : '') + (i === 0 ? ' first' : '')}>
          <span className="ch-medal" aria-label={`Place ${i + 1}`}>{MEDALS[i] ?? i + 1}</span>
          <span className="ch-rname">{s.name}{s.id === PLAYER_ID && <small> (you)</small>}{s.extra && <small className="ch-extra">{s.extra}</small>}</span>
          <span className="ch-bar" aria-hidden="true"><i style={{ width: Math.max(4, (s.score / top) * 100) + '%' }} /></span>
          <strong className="ch-score">{s.score} {unit}</strong>
        </li>
      ))}
      {note}
    </ol>
  );
}

export function Verdict({ list, name, won }: { list: Standing[]; name: string; won: boolean }) {
  const place = list.findIndex((s) => s.id === PLAYER_ID) + 1;
  const winner = list[0];
  return (
    <div className="ch-verdict" role="status" aria-live="polite">
      {won && <Confetti />}
      <p className="ch-emoji" aria-hidden="true">{won ? '🏆' : place === 2 ? '🥈' : '🍕'}</p>
      <h3>{won ? `${name}, you’re the champion!` : `${winner.name} wins this one`}</h3>
      <p className="ch-lead">{won ? 'The crowd goes wild. You are the best chef in the pool!' : place === 2 ? 'So close! You finished second. One more go?' : `You finished ${place === 3 ? '3rd' : '4th'}. Every great chef lost a few before winning.`}</p>
    </div>
  );
}
