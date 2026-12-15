// Latte Lagoon's stations, one per step: pick the cup, grind and tamp, pull the shot, steam the milk, pour the
// latte art, brew tea, blend a smoothie, add extras, lid and name, and the food. Each works by touch, mouse and keyboard.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Sfx } from '../lib/sound';
import { seeded } from '../lib/svg';
import {
  ARTS, DRINKS, FILLINGS, FOODS, FRUITS, MILKS, SIZES, SYRUPS, TEAS, TOPPINGS, openFor, otherNames,
  type CafeOrder, type Filling, type FoodId, type Fruit, type Milk, type Season, type Size, type SyrupId, type TeaId, type Topping,
} from './menu';
import {
  DOSE, DOSE_MAX, SHOT_MAX, SHOT_ZONE, STEEP_MAX, artScore, artWord, blendScore, doseScore, foamScore, grillScore, shotScore, steepScore, tampScore, tempScore, template,
  type Made, type Pt,
} from './grade';
import { strokePath } from './art';
import type { SupplyId } from './save';
import { Pic } from '../components/ui/Pic';

export interface StationProps {
  o: CafeOrder; m: Made; set: (f: (m: Made) => Made) => void;
  level: number; upgrades: string[]; season: Season;
  sfx: (s: Sfx) => void; reduced: boolean; say: (t: string) => void;
  /** take something from the cupboard; false if it's run out */
  use: (id: SupplyId) => boolean;
  next: () => void;
}

/* ---------- shared bits ---------- */

/** A button you hold down (finger, mouse, or Space/Enter); `onTick` gets the seconds held each frame. */
export function HoldButton({ onTick, onStart, children, className = '', disabled, label }: { onTick: (dt: number) => void; onStart?: () => boolean | void; children: ReactNode; className?: string; disabled?: boolean; label?: string }) {
  const [on, setOn] = useState(false);
  const raf = useRef(0), last = useRef(0), tickRef = useRef(onTick);
  tickRef.current = onTick;
  const stop = useCallback(() => { cancelAnimationFrame(raf.current); raf.current = 0; setOn(false); }, []);
  const start = () => {
    if (raf.current || disabled) return;
    if (onStart && onStart() === false) return;
    setOn(true);
    last.current = performance.now();
    const loop = (now: number) => { const dt = Math.min(0.1, (now - last.current) / 1000); last.current = now; tickRef.current(dt); raf.current = requestAnimationFrame(loop); };
    raf.current = requestAnimationFrame(loop);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  useEffect(() => { if (disabled) stop(); }, [disabled, stop]);
  return (
    <button type="button" className={'cf-btn cf-hold ' + className + (on ? ' held' : '')} disabled={disabled} aria-pressed={on} aria-label={label}
      onPointerDown={(e) => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ } start(); }}
      onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onBlur={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); stop(); } }}>
      {children}
    </button>
  );
}

/** A value that runs up by itself once started (a shot, a steep, the grill) until you stop it, or it runs out. */
function useRunner(rate: number, max: number, onStop: (v: number) => void) {
  const [v, setV] = useState(0);
  const [on, setOn] = useState(false);
  const raf = useRef(0), val = useRef(0), last = useRef(0), stopRef = useRef(onStop);
  stopRef.current = onStop;
  const stop = useCallback(() => {
    if (!raf.current) return;
    cancelAnimationFrame(raf.current); raf.current = 0; setOn(false);
    stopRef.current(val.current);
  }, []);
  const start = () => {
    if (raf.current) return;
    val.current = 0; setV(0); setOn(true);
    last.current = performance.now();
    const loop = (now: number) => {
      val.current = Math.min(max, val.current + rate * Math.min(0.1, (now - last.current) / 1000));
      last.current = now;
      setV(val.current);
      if (val.current >= max) { raf.current = 1; stop(); return; }
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
  };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return { v, on, start, stop };
}

/** A bar with its sweet spot marked, and where you are on it. */
export function Gauge({ v, max, zone, label, unit = '', colour = '#1F8A8A' }: { v: number; max: number; zone: [number, number]; label: string; unit?: string; colour?: string }) {
  const p = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  return (
    <div className="cf-gauge">
      <span className="cf-gauge-l">{label} <strong>{Math.round(v * 10) / 10}{unit}</strong></span>
      <div className="cf-gauge-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(v * 10) / 10} aria-valuetext={`${Math.round(v * 10) / 10}${unit}, best ${zone[0]} to ${zone[1]}${unit}`}>
        <i className="cf-zone" style={{ left: p(zone[0]), width: `calc(${p(zone[1])} - ${p(zone[0])})` }} />
        <i className="cf-fill" style={{ width: p(v), background: colour }} />
        <i className="cf-needle" style={{ left: p(v) }} />
      </div>
    </div>
  );
}
const Chip = ({ on, onClick, children, disabled, label }: { on?: boolean; onClick: () => void; children: ReactNode; disabled?: boolean; label?: string }) => (
  <button type="button" className={'cf-chip' + (on ? ' on' : '')} aria-pressed={!!on} onClick={onClick} disabled={disabled} aria-label={label}>{children}</button>
);
const Panel = ({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) => (
  <div className="cf-panel"><h3>{title}</h3>{hint && <p className="cf-hint">{hint}</p>}{children}</div>
);
const Verdict = ({ s, good, bad }: { s: number; good: string; bad: string }) => <p className={'cf-verdict ' + (s >= 0.99 ? 'ok' : s >= 0.6 ? 'meh' : 'no')} role="status">{s >= 0.99 ? '✓ ' + good : (s >= 0.6 ? '' : '✕ ') + bad}</p>;
const NextBtn = ({ next, ok = true }: { next: () => void; ok?: boolean }) => <button type="button" className="cf-btn go" onClick={next} disabled={!ok}>Next step →</button>;

/* ---------- 1. the cup ---------- */

export function CupStep({ o, m, set, next, sfx }: StationProps) {
  const clear = o.drink.kind === 'iced' || o.drink.kind === 'smoothie';
  const sizes: Size[] = ['S', 'M', 'L'];
  return (
    <Panel title="Pick a cup" hint="Which size did they ask for? Are they staying, or taking it with them?">
      <div className="cf-row">
        {sizes.map((s) => (
          <Chip key={s} on={m.cup?.size === s} onClick={() => { set((x) => ({ ...x, cup: { size: s, toGo: x.cup?.toGo ?? false } })); sfx('tap'); }}>
            <svg width={22 + sizes.indexOf(s) * 6} height={26 + sizes.indexOf(s) * 6} viewBox="0 0 20 24" aria-hidden="true"><path d="M2 2h16l-2 20H4z" fill="#FFF4E6" stroke="#6B4226" strokeWidth="2" /></svg>
            {SIZES[s].name}
          </Chip>
        ))}
      </div>
      <div className="cf-row">
        <Chip on={m.cup?.toGo === false} onClick={() => { set((x) => ({ ...x, cup: { size: x.cup?.size ?? 'M', toGo: false } })); sfx('tap'); }}>Mug, for here</Chip>
        <Chip on={m.cup?.toGo === true} onClick={() => { set((x) => ({ ...x, cup: { size: x.cup?.size ?? 'M', toGo: true } })); sfx('tap'); }}>{clear ? 'Clear cup' : 'Paper cup'}, to go</Chip>
      </div>
      <NextBtn next={next} ok={!!m.cup} />
    </Panel>
  );
}

/* ---------- 2. grind and tamp ---------- */

export function GrindStep({ m, set, next, sfx, upgrades, use, say, reduced }: StationProps) {
  const burr = upgrades.includes('grinder');
  const dose = m.dose ?? 0;
  const [tilt, setTilt] = useState(0);
  const t0 = useRef(performance.now());
  // the tamper rocks from side to side: press when it's level
  useEffect(() => {
    if (m.dose == null || m.tamp != null) return;
    let raf = 0;
    const loop = (now: number) => { setTilt(Math.sin(((now - t0.current) / 1000) * (reduced ? 1.6 : 2.6))); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [m.dose, m.tamp, reduced]);
  const ds = doseScore(m.dose, burr);
  return (
    <Panel title="Grind and tamp" hint={`Hold Grind until the scale shows about ${DOSE} g, then tamp when the tamper is level.`}>
      <div className="cf-grinder" aria-hidden="true">
        <svg viewBox="0 0 120 70" width="160"><rect x="40" y="4" width="40" height="30" rx="6" fill="#3B3550" /><path d="M46 4l8-0h12l8 0-6-4h-16z" fill="#6B4226" /><rect x="34" y="34" width="52" height="10" rx="3" fill="#7D838F" /><rect x="30" y="52" width="60" height="10" rx="5" fill="#C9CED6" /><path d={`M42 52q18 ${-Math.min(16, dose)} 36 0z`} fill="#4A2A17" /></svg>
      </div>
      <Gauge v={dose} max={DOSE_MAX} zone={burr ? [DOSE - 1.5, DOSE + 1.5] : [DOSE - 1, DOSE + 1]} label="Coffee" unit=" g" colour="#6B4226" />
      <div className="cf-row">
        <HoldButton className="go" disabled={m.tamp != null} onStart={() => { if (m.dose == null) { if (!use('beans')) { say('Out of coffee beans! Restock tomorrow, or call the supplier.'); return false; } } sfx('whoosh'); }}
          onTick={(dt) => set((x) => ({ ...x, dose: Math.min(DOSE_MAX, (x.dose ?? 0) + dt * (burr ? 3.5 : 6)) }))}>Hold to grind</HoldButton>
        <button type="button" className="cf-btn" onClick={() => { set((x) => ({ ...x, dose: null, tamp: null })); sfx('plop'); }} disabled={m.dose == null}>Tip out</button>
      </div>
      {m.dose != null && (
        <>
          <div className="cf-level" aria-hidden="true"><i style={{ transform: `rotate(${(m.tamp ?? tilt) * 18}deg)` }} /></div>
          <button type="button" className="cf-btn go" disabled={m.tamp != null} onClick={() => { set((x) => ({ ...x, tamp: tilt })); sfx('plop'); }} aria-describedby="cf-tamp-tip">Tamp!</button>
          <p id="cf-tamp-tip" className="cf-hint sm">The tamper tilts {tilt > 0.15 ? 'right' : tilt < -0.15 ? 'left' : 'level'}.</p>
        </>
      )}
      {m.tamp != null && <Verdict s={Math.min(ds, tampScore(m.tamp, burr))} good="Perfect puck!" bad={ds < 0.99 ? `${Math.round(m.dose ?? 0)} g: aim for ${DOSE} g` : 'A wonky tamp'} />}
      <NextBtn next={next} ok={m.tamp != null} />
    </Panel>
  );
}

/* ---------- 3. the shot ---------- */

export function ShotStep({ o, m, set, next, sfx }: StationProps) {
  const want = Math.max(1, o.drink.shots);
  const run = useRunner(8, SHOT_MAX, (v) => { set((x) => ({ ...x, shots: [...x.shots, Math.round(v * 10) / 10] })); sfx(shotScore(v) >= 1 ? 'ding' : 'plop'); });
  const last = m.shots[m.shots.length - 1];
  const ready = m.tamp != null;
  return (
    <Panel title="Pull the shot" hint={`Start the shot, then stop it in the golden zone (${SHOT_ZONE[0]}–${SHOT_ZONE[1]} seconds). ${want === 2 ? 'This one needs two shots!' : ''}`}>
      <div className="cf-machine" aria-hidden="true">
        <svg viewBox="0 0 120 90" width="170"><rect x="10" y="4" width="100" height="40" rx="8" fill="#C9CED6" /><rect x="20" y="12" width="80" height="12" rx="4" fill="#1F8A8A" /><rect x="50" y="44" width="20" height="10" fill="#3B3550" />
          {run.on && <path className="cf-drip" d="M58 54v16M62 54v16" stroke="#4A2A17" strokeWidth="2.5" />}
          <path d="M42 70h36l-4 16H46z" fill="#FFF4E6" stroke="#6B4226" strokeWidth="2" /><rect x="46" y={86 - Math.min(14, m.shots.length * 6 + (run.on ? run.v / 6 : 0))} width="28" height={Math.min(14, m.shots.length * 6 + (run.on ? run.v / 6 : 0))} fill="#4A2A17" /></svg>
      </div>
      <Gauge v={run.on ? run.v : last ?? 0} max={SHOT_MAX} zone={SHOT_ZONE} label="Shot time" unit=" s" colour="#4A2A17" />
      <p className="cf-hint sm">Shots pulled: <strong>{m.shots.length}</strong> of {want}</p>
      <div className="cf-row">
        {!run.on
          ? <button type="button" className="cf-btn go big" disabled={!ready} onClick={() => { run.start(); sfx('pour'); }}>{m.shots.length ? 'Pull another shot' : 'Start the shot'}</button>
          : <button type="button" className="cf-btn stop big" onClick={run.stop} autoFocus>■ Stop!</button>}
        <button type="button" className="cf-btn" disabled={!m.shots.length || run.on} onClick={() => set((x) => ({ ...x, shots: [] }))}>Pour away</button>
      </div>
      {!ready && <p className="cf-hint">Grind and tamp the coffee first.</p>}
      {last != null && !run.on && <Verdict s={shotScore(last)} good={`${last} s: a golden shot!`} bad={last < SHOT_ZONE[0] ? `${last} s: too fast, watery` : `${last} s: too long, bitter`} />}
      <NextBtn next={next} ok={m.shots.length >= want && !run.on} />
    </Panel>
  );
}

/* ---------- 4. milk ---------- */

export function MilkStep({ o, m, set, next, sfx, upgrades, use, say }: StationProps) {
  const D = DRINKS[o.drink.kind];
  const [jug, setJug] = useState<Milk | null>(m.milk?.kind ?? null);
  const [temp, setTemp] = useState(m.milk?.temp ?? 5);
  const [foam, setFoam] = useState(m.milk?.foam ?? 0);
  const [ice, setIce] = useState(!!m.milk?.ice);
  const fast = upgrades.includes('wand') ? 1.6 : 1;
  const poured = !!m.milk;
  const pour = () => {
    if (!jug) return;
    if (jug !== 'none' && !use(jug === 'oat' ? 'oat' : 'milk')) { say(`Out of ${MILKS[jug].name}! Restock it tomorrow, or call the supplier.`); return; }
    set((x) => ({ ...x, milk: { kind: jug, temp: D.milk === 'steam' ? temp : 5, foam: D.milk === 'steam' ? foam : 0, ice: D.milk === 'cold' ? ice : undefined } }));
    sfx('pour');
  };
  const jugs: Milk[] = D.milk === 'steam' ? ['whole', 'oat'] : ['whole', 'oat', 'none'];
  return (
    <Panel title={D.milk === 'steam' ? 'Steam the milk' : D.milk === 'cold' ? 'Ice and cold milk' : 'A splash of milk?'}
      hint={D.milk === 'steam' ? `Pick the milk. Froth adds bubbles, Steam heats it. ${o.drink.kind === 'cappuccino' ? 'Cappuccinos want lots of foam.' : o.drink.kind === 'latte' ? 'Lattes want a little silky foam.' : ''} Then pour.` : 'Pick the milk they asked for (or none), then pour.'}>
      <div className="cf-row">{jugs.map((j) => <Chip key={j} on={jug === j} disabled={poured} onClick={() => { setJug(j); sfx('tap'); }}><Pic name={MILKS[j].name} /> {MILKS[j].name}</Chip>)}</div>
      {D.milk === 'steam' && (
        <>
          <div className="cf-therm" aria-hidden="true"><svg viewBox="0 0 120 60" width="150"><path d="M10 55a50 50 0 0 1 100 0" stroke="#E4E6E8" strokeWidth="10" fill="none" /><path d="M10 55a50 50 0 0 1 100 0" stroke="#5BC58B" strokeWidth="10" fill="none" strokeDasharray={`${(D.temp![1] - D.temp![0]) / 80 * 157} 400`} strokeDashoffset={-(D.temp![0] / 80) * 157} /><line x1="60" y1="55" x2={60 - Math.cos(Math.min(1, temp / 80) * Math.PI) * 42} y2={55 - Math.sin(Math.min(1, temp / 80) * Math.PI) * 42} stroke={temp > 75 ? '#E2412F' : '#3B3550'} strokeWidth="4" strokeLinecap="round" /></svg></div>
          <Gauge v={temp} max={80} zone={D.temp!} label="Temperature" unit=" °C" colour={temp > 75 ? '#E2412F' : '#E08A1E'} />
          {D.foam && <Gauge v={Math.round(foam * 100)} max={100} zone={[D.foam[0] * 100, D.foam[1] * 100]} label="Foam" unit="%" colour="#8FB8C9" />}
          <div className="cf-row">
            {D.foam && <HoldButton disabled={!jug || poured} onStart={() => sfx('sizzle')} onTick={(dt) => { setFoam((f) => Math.min(1, f + dt * 0.32 * fast)); setTemp((t) => Math.min(90, t + dt * 4 * fast)); }}>Hold to froth</HoldButton>}
            <HoldButton className="go" disabled={!jug || poured} onStart={() => sfx('sizzle')} onTick={(dt) => setTemp((t) => Math.min(90, t + dt * 14 * fast))}>Hold to steam</HoldButton>
            <button type="button" className="cf-btn" disabled={poured} onClick={() => { setTemp(5); setFoam(0); }}>↶ Fresh jug</button>
          </div>
          {temp > 75 && !poured && <p className="cf-verdict no" role="status">✕ Too hot! The milk is scalded. Try a fresh jug.</p>}
        </>
      )}
      {D.milk === 'cold' && <div className="cf-row"><Chip on={ice} disabled={poured} onClick={() => { setIce(!ice); sfx('plop'); }}>Add ice</Chip></div>}
      <div className="cf-row">
        <button type="button" className="cf-btn go" disabled={!jug || poured} onClick={pour}>{jug === 'none' ? 'No milk: done' : 'Pour it in'}</button>
        {poured && <button type="button" className="cf-btn" onClick={() => set((x) => ({ ...x, milk: null }))}>↶ Redo</button>}
      </div>
      {poured && D.milk === 'steam' && m.milk && <Verdict s={Math.min(tempScore(m.milk.temp, D.temp!), D.foam ? foamScore(m.milk.foam, D.foam) : 1)} good="Perfect milk!" bad={tempScore(m.milk.temp, D.temp!) < 0.99 ? `${Math.round(m.milk.temp)} °C: aim for ${D.temp![0]}–${D.temp![1]} °C` : 'The foam isn’t quite right'} />}
      <NextBtn next={next} ok={poured} />
    </Panel>
  );
}

/* ---------- 5. latte art ---------- */

export function ArtStep({ o, m, set, next, sfx }: StationProps) {
  const want = o.drink.art;
  const [guide, setGuide] = useState(true);
  const [cur, setCur] = useState<Pt>([0, 0.5]);
  const pouring = useRef(false);
  const svg = useRef<SVGSVGElement>(null);
  const toCup = (cx: number, cy: number): Pt => {
    const r = svg.current!.getBoundingClientRect();
    let x = ((cx - r.left) / r.width) * 2.4 - 1.2, y = ((cy - r.top) / r.height) * 2.4 - 1.2;
    const d = Math.hypot(x, y);
    if (d > 0.98) { x *= 0.98 / d; y *= 0.98 / d; }
    return [x, y];
  };
  const addPt = (p: Pt, newStroke: boolean) => set((x) => {
    if (newStroke) return { ...x, art: [...x.art, [p]] };
    const art = x.art.slice();
    const s = art[art.length - 1];
    if (!s) return { ...x, art: [[p]] };
    const l = s[s.length - 1];
    if (Math.hypot(l[0] - p[0], l[1] - p[1]) < 0.02) return x;
    art[art.length - 1] = [...s, p];
    return { ...x, art };
  });
  const onKey = (e: KeyboardEvent) => {
    const d: Record<string, Pt> = { ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] };
    if (d[e.key]) {
      e.preventDefault();
      const p: Pt = [cur[0] + d[e.key][0], cur[1] + d[e.key][1]];
      const dd = Math.hypot(p[0], p[1]);
      const q: Pt = dd > 0.98 ? [p[0] * 0.98 / dd, p[1] * 0.98 / dd] : p;
      setCur(q);
      if (pouring.current) addPt(q, false);
    } else if (e.key === ' ' && !e.repeat) { e.preventDefault(); pouring.current = true; addPt(cur, true); sfx('pour'); }
  };
  const score = want && m.art.length ? artScore(m.art, want) : null;
  return (
    <Panel title={want ? `Pour ${ARTS[want].name}` : 'Pour the milk'} hint={want ? 'Draw the pattern on the coffee with your finger or mouse. Keyboard: arrow keys move the jug, hold Space to pour.' : 'No pattern asked for: pour a plain top, or draw something fun.'}>
      <div className="cf-artwrap">
        <svg ref={svg} className="cf-artpad" viewBox="-1.2 -1.2 2.4 2.4" tabIndex={0} role="application" aria-label={`Latte art. ${want ? `Draw ${ARTS[want].name}.` : ''} Arrow keys move the jug, hold Space to pour.`}
          onKeyDown={onKey} onKeyUp={(e) => { if (e.key === ' ') pouring.current = false; }} onBlur={() => { pouring.current = false; }}
          onPointerDown={(e) => { e.preventDefault(); (e.currentTarget as Element).setPointerCapture(e.pointerId); pouring.current = true; const p = toCup(e.clientX, e.clientY); setCur(p); addPt(p, true); }}
          onPointerMove={(e) => { const p = toCup(e.clientX, e.clientY); setCur(p); if (pouring.current) addPt(p, false); }}
          onPointerUp={() => { pouring.current = false; }} onPointerCancel={() => { pouring.current = false; }}>
          <defs><radialGradient id="cf-crema"><stop offset="0" stopColor="#C98B4E" /><stop offset="1" stopColor="#8A5328" /></radialGradient></defs>
          <circle r="1.15" fill="#FFFFFF" stroke="#6B4226" strokeWidth="0.04" />
          <circle r="1" fill="url(#cf-crema)" />
          {guide && want && template(want).map((s, i) => <path key={i} d={strokePath(s)} stroke="#FFFFFF" strokeOpacity=".45" strokeWidth="0.03" strokeDasharray="0.06 0.05" fill="none" />)}
          {m.art.map((s, i) => <path key={i} d={strokePath(s)} stroke="#FFF6E6" strokeWidth="0.13" fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
          <circle cx={cur[0]} cy={cur[1]} r="0.07" fill="none" stroke="#1F8A8A" strokeWidth="0.03" />
        </svg>
      </div>
      <div className="cf-row">
        <Chip on={guide} onClick={() => setGuide(!guide)}>Guide</Chip>
        <button type="button" className="cf-btn" onClick={() => set((x) => ({ ...x, art: [] }))} disabled={!m.art.length}>Wipe</button>
      </div>
      {score != null && <Verdict s={score >= 0.85 ? 1 : score} good={`${artWord(score)}! ${Math.round(score * 100)}%`} bad={`${artWord(score)}: ${Math.round(score * 100)}%`} />}
      <NextBtn next={() => { if (score != null && score >= 0.85) sfx('cheer'); next(); }} />
    </Panel>
  );
}

/* ---------- tea ---------- */

export function TeaStep({ m, set, next, sfx, level, upgrades, season, use, say }: StationProps) {
  const teas = openFor({ level, upgrades, season }).teas;
  const [bag, setBag] = useState<TeaId | null>(m.tea?.kind ?? null);
  const [water, setWater] = useState(!!m.tea);
  const run = useRunner(1.1, STEEP_MAX, (v) => { set((x) => ({ ...x, tea: { kind: bag!, steep: Math.round(v * 10) / 10 } })); sfx(steepScore(v, bag!) >= 1 ? 'ding' : 'plop'); });
  return (
    <Panel title="Brew the tea" hint="Pick the tea bag, pour hot water, then take the bag out at the right time.">
      <div className="cf-row">{teas.map((t) => <Chip key={t} on={bag === t} disabled={water} onClick={() => { setBag(t); sfx('tap'); }}>{TEAS[t].name}</Chip>)}</div>
      {bag && <Gauge v={run.on ? run.v : m.tea?.steep ?? 0} max={STEEP_MAX} zone={TEAS[bag].steep} label="Brewing" unit=" min" colour={TEAS[bag].colour} />}
      <div className="cf-row">
        {!water && <button type="button" className="cf-btn go" disabled={!bag} onClick={() => { if (!use('tea')) { say('Out of tea bags!'); return; } setWater(true); run.start(); sfx('pour'); }}>Pour hot water</button>}
        {run.on && <button type="button" className="cf-btn stop big" onClick={run.stop} autoFocus>Take the bag out</button>}
        {m.tea && <button type="button" className="cf-btn" onClick={() => { set((x) => ({ ...x, tea: null })); setWater(false); }}>↶ Redo</button>}
      </div>
      {m.tea && <Verdict s={steepScore(m.tea.steep, m.tea.kind)} good="Brewed perfectly" bad={m.tea.steep < TEAS[m.tea.kind].steep[0] ? 'A bit weak' : 'Stewed!'} />}
      <NextBtn next={next} ok={!!m.tea} />
    </Panel>
  );
}

/* ---------- smoothie ---------- */

export function BlendStep({ m, set, next, sfx, use, say }: StationProps) {
  const b = m.blend ?? { fruits: [] as Fruit[], ice: false, smooth: 0 };
  const put = (f: (x: NonNullable<Made['blend']>) => NonNullable<Made['blend']>) => set((x) => ({ ...x, blend: f(x.blend ?? { fruits: [], ice: false, smooth: 0 }) }));
  return (
    <Panel title="Blend a smoothie" hint="Drop in the fruit they asked for, add ice, then hold Blend until it's smooth.">
      <div className="cf-row">{(Object.keys(FRUITS) as Fruit[]).map((f) => <Chip key={f} on={b.fruits.includes(f)} disabled={b.smooth > 0} onClick={() => { put((x) => ({ ...x, fruits: x.fruits.includes(f) ? x.fruits.filter((y) => y !== f) : [...x.fruits, f] })); sfx('plop'); }}><Pic name={FRUITS[f].name} /> {FRUITS[f].name}</Chip>)}</div>
      <div className="cf-row"><Chip on={b.ice} disabled={b.smooth > 0} onClick={() => put((x) => ({ ...x, ice: !x.ice }))}>Ice</Chip></div>
      <Gauge v={Math.round(b.smooth)} max={100} zone={[80, 100]} label="Smooth" unit="%" colour={b.fruits.length ? FRUITS[b.fruits[0]].colour : '#ccc'} />
      <div className="cf-row">
        <HoldButton className="go" disabled={!b.fruits.length} onStart={() => { if (b.smooth === 0 && !use('fruit')) { say('Out of fruit!'); return false; } sfx('whoosh'); }} onTick={(dt) => put((x) => ({ ...x, smooth: Math.min(100, x.smooth + dt * 35) }))}>Hold to blend</HoldButton>
        <button type="button" className="cf-btn" onClick={() => set((x) => ({ ...x, blend: null }))}>Empty</button>
      </div>
      {b.smooth > 0 && <Verdict s={blendScore(b.smooth)} good="Silky smooth" bad="Still lumpy" />}
      <NextBtn next={next} ok={b.smooth > 0} />
    </Panel>
  );
}

/* ---------- extras ---------- */

export function ExtrasStep({ o, m, set, next, sfx, level, upgrades, season, use, say }: StationProps) {
  const open = openFor({ level, upgrades, season });
  const tog = <T,>(a: T[], v: T) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
  return (
    <Panel title="Syrups and toppings" hint="Only what they asked for! Skip this if they didn't want anything extra.">
      {level >= 2 && <div className="cf-row"><Chip on={m.choc} onClick={() => { if (!m.choc && o.drink.kind === 'hotchoc' && !use('choc')) { say('Out of chocolate!'); return; } set((x) => ({ ...x, choc: !x.choc })); sfx('plop'); }}>Chocolate</Chip></div>}
      {open.syrups.length > 0 && <><h4>Syrup</h4><div className="cf-row">{open.syrups.map((s: SyrupId) => <Chip key={s} on={m.syrups.includes(s)} onClick={() => { set((x) => ({ ...x, syrups: tog(x.syrups, s) })); sfx('pour'); }}><i className="cf-dot" style={{ background: SYRUPS[s].colour }} /> {SYRUPS[s].name}</Chip>)}</div></>}
      {open.toppings.length > 0 && <><h4>Toppings</h4><div className="cf-row">{open.toppings.map((t: Topping) => <Chip key={t} on={m.toppings.includes(t)} onClick={() => { set((x) => ({ ...x, toppings: tog(x.toppings, t) })); sfx('pop'); }}><Pic name={TOPPINGS[t].name} /> {TOPPINGS[t].name}</Chip>)}</div></>}
      {!open.syrups.length && !open.toppings.length && level < 2 && <p className="cf-hint">Syrups and toppings come at level 2 and 3.</p>}
      <NextBtn next={next} />
    </Panel>
  );
}

/* ---------- food ---------- */

export function FoodStep({ o, m, set, next, sfx, use, say }: StationProps) {
  const [fill, setFill] = useState<Filling | null>(m.food?.filling ?? null);
  const run = useRunner(14, 100, (v) => { set((x) => ({ ...x, food: { item: 'toastie', filling: fill ?? 'cheese', grill: Math.round(v) } })); sfx(grillScore(v) >= 1 ? 'ding' : 'aww'); });
  const pastries: FoodId[] = ['croissant', 'muffin', 'cookie', 'swirl'];
  const wantsToastie = o.food?.item === 'toastie';
  return (
    <Panel title={wantsToastie ? 'Grill a toastie' : 'From the pastry case'} hint={wantsToastie ? 'Pick the filling, start the grill and lift the lid when it’s golden.' : 'Pick the pastry they asked for.'}>
      {wantsToastie ? (
        <>
          <div className="cf-row">{(Object.keys(FILLINGS) as Filling[]).map((f) => <Chip key={f} on={fill === f} disabled={run.on} onClick={() => setFill(f)}>{FILLINGS[f]}</Chip>)}</div>
          <Gauge v={run.on ? run.v : m.food?.grill ?? 0} max={100} zone={[60, 82]} label="Toasting" unit="%" colour="#D98A3A" />
          <div className="cf-row">
            {!run.on ? <button type="button" className="cf-btn go" disabled={!fill} onClick={() => { if (!use('bread')) { say('Out of bread!'); return; } run.start(); sfx('sizzle'); }}>{m.food ? 'Grill another' : 'Start the grill'}</button>
              : <button type="button" className="cf-btn stop big" onClick={run.stop} autoFocus>↑ Lift the lid</button>}
          </div>
          {m.food?.grill != null && !run.on && <Verdict s={grillScore(m.food.grill)} good="Golden and melty" bad={m.food.grill > 95 ? 'Burnt!' : m.food.grill < 60 ? 'Not toasted enough' : 'A bit dark'} />}
        </>
      ) : (
        <div className="cf-row">{pastries.map((p) => <Chip key={p} on={m.food?.item === p} onClick={() => { if (m.food?.item !== p && !use('pastries')) { say('The pastry case is empty!'); return; } set((x) => ({ ...x, food: { item: p } })); sfx('plop'); }}><Pic name={FOODS[p].name} /> {FOODS[p].name}</Chip>)}</div>
      )}
      <NextBtn next={next} ok={!!m.food && !run.on} />
    </Panel>
  );
}

/* ---------- lid and name ---------- */

export function FinishStep({ o, m, set, sfx, level, use, say, serve }: StationProps & { serve: () => void }) {
  const names = useState(() => { const r = seeded(o.id * 31 + 7); const n = [o.name, ...otherNames(o.name, r)]; return n.sort(() => r() - 0.5); })[0];
  const toGo = m.cup?.toGo;
  return (
    <Panel title="Finish and serve" hint={toGo ? 'To go: put the lid on and write their name on the cup.' : 'In a mug: no lid needed. Serve it on a saucer.'}>
      <div className="cf-row">
        <Chip on={m.lid} disabled={!toGo} onClick={() => { if (!m.lid && !use('cups')) { say('Out of lids and cups!'); return; } set((x) => ({ ...x, lid: !x.lid })); sfx('pop'); }}>Lid on</Chip>
      </div>
      {level >= 3 && toGo && (
        <><h4>Write a name on the cup</h4>
          <div className="cf-row">{names.map((n) => <Chip key={n} on={m.name === n} onClick={() => { set((x) => ({ ...x, name: x.name === n ? null : n })); sfx('tap'); }}>{n}</Chip>)}</div></>
      )}
      <button type="button" className="cf-btn go big" onClick={serve}>Hand it over</button>
    </Panel>
  );
}
