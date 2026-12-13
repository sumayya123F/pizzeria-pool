// The hands-on stations: mixing bowl, shaping bench, turntable, glaze pots and piping bag.
// Each one is a little tactile game; it reports a score (0–1) and what it made when you're done.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPE, type ReactNode } from 'react';
import type { Sfx } from '../lib/sound';
import type { Batch, CakeSpec } from './day';
import { Bake, Rosa } from './art';
import {
  FLAVOURS, FROSTINGS, GLAZES, INGREDIENTS, PRODUCTS, TOPPINGS,
  type Flavour, type FrostId, type GlazeId, type IngId, type Product, type ToppingId,
} from './recipes';
import {
  BORDER_BINS, DIP_ZONE, FILL_ZONE, FROST_BINS, ROLL_START, ROLL_TARGET, avg, borderScore, cutScore, dipScore, dipWord, fillRate, fillScore, fillWord,
  frostScore, kneadScore, kneadStep, kneadWord, kneadZone, measureScore, measureWord, mixScore, nameScore, plaitNext, plaitScore, rollScore, rollWord, twistScore,
  type Pt,
} from './skills';

export interface StationResult { score: number; word: string; flavour?: Flavour; layers?: number; tint?: string; made?: Batch['made'] }
export interface StationProps {
  batch: Batch;
  upgrades: readonly string[];
  /** the birthday order this cake is for */
  spec?: CakeSpec;
  sfx: (s: Sfx) => void;
  onDone: (r: StationResult) => void;
}

/* ---------- shared bits ---------- */

/** Press and hold (pointer, Space or Enter). `onTick` runs every frame while held. */
export function useHold(onTick: (dt: number, held: number) => void, onRelease: (held: number) => void, enabled = true) {
  const [down, setDown] = useState(false);
  const st = useRef({ down: false, t0: 0, last: 0, raf: 0 });
  const tick = useRef(onTick);
  const rel = useRef(onRelease);
  tick.current = onTick;
  rel.current = onRelease;
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);
  const loop = (now: number) => {
    const s = st.current;
    if (!s.down) return;
    const dt = Math.min(0.05, (now - s.last) / 1000);
    s.last = now;
    tick.current(dt, (now - s.t0) / 1000);
    s.raf = requestAnimationFrame(loop);
  };
  const start = () => {
    if (!enabled || st.current.down) return;
    const now = performance.now();
    st.current = { down: true, t0: now, last: now, raf: requestAnimationFrame(loop) };
    setDown(true);
  };
  const stop = () => {
    const s = st.current;
    if (!s.down) return;
    s.down = false;
    cancelAnimationFrame(s.raf);
    setDown(false);
    rel.current((performance.now() - s.t0) / 1000);
  };
  const bind = {
    onPointerDown: (e: RPE<HTMLElement>) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); start(); },
    onPointerUp: stop, onPointerCancel: stop, onLostPointerCapture: stop,
    onKeyDown: (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } },
    onKeyUp: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); stop(); } },
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(),
  };
  return { down, bind };
}

export function Tip({ children }: { children: ReactNode }) {
  return (
    <div className="bb-tip">
      <Rosa size={40} />
      <p><strong>Rosa:</strong> {children}</p>
    </div>
  );
}

/** A gauge with its good zone in green and a marker. */
export function Gauge({ value, zone, max = 1, label, marks }: { value: number; zone: [number, number]; max?: number; label?: string; marks?: [string, string, string] }) {
  const pc = (x: number) => `${Math.max(0, Math.min(100, (x / max) * 100))}%`;
  return (
    <div className="bb-gauge" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value * 100) / 100} aria-label={label}>
      <div className="bb-gauge-zone" style={{ left: pc(zone[0]), width: `calc(${pc(zone[1])} - ${pc(zone[0])})` }} />
      <div className="bb-gauge-fill" style={{ width: pc(value) }} />
      <div className="bb-gauge-mark" style={{ left: pc(value) }} />
      {marks && <div className="bb-gauge-words" aria-hidden="true"><span>{marks[0]}</span><span>{marks[1]}</span><span>{marks[2]}</span></div>}
    </div>
  );
}

function Pop({ text, k }: { text: string; k: number }) {
  return text ? <p key={k} className="bb-pop" role="status">{text}</p> : null;
}

const Steps = ({ names, at }: { names: string[]; at: number }) => (
  <ol className="bb-steps" aria-label="Steps">
    {names.map((n, i) => <li key={n} className={i < at ? 'bb-done' : i === at ? 'on' : ''} aria-current={i === at ? 'step' : undefined}>{n}</li>)}
  </ol>
);

/* ================= MIX AND KNEAD ================= */

const BEAT = 0.7;

export function MixStation({ batch, upgrades, spec, sfx, onDone }: StationProps) {
  const p = PRODUCTS[batch.product];
  const ings = Object.entries(p.recipe) as [IngId, number][];
  const flavoured = p.id === 'cake' || p.id === 'cupcake';
  const [flavour, setFlavour] = useState<Flavour | null>(flavoured ? null : 'vanilla');
  const [i, setI] = useState(0);
  const [amounts, setAmounts] = useState<number[]>(() => ings.map(() => 0));
  const [scores, setScores] = useState<number[]>([]);
  const [pop, setPop] = useState({ t: '', k: 0 });
  const [phase, setPhase] = useState<'measure' | 'knead'>('measure');
  const [g, setG] = useState(0);
  const [squish, setSquish] = useState(0);
  const amt = useRef(0);
  const t0 = useRef(performance.now());
  const zone = kneadZone(p, upgrades.includes('mixer'));
  const cur = ings[i];
  const ing = cur ? INGREDIENTS[cur[0]] : null;
  const say = (t: string) => setPop((x) => ({ t, k: x.k + 1 }));

  const lock = (val: number) => {
    if (!cur) return;
    const sc = measureScore(val, cur[1]);
    say(`${measureWord(val, cur[1])}${sc === 1 ? ' ✨' : ''}`);
    sfx(sc === 1 ? 'ding' : 'tap');
    setScores((s) => [...s, sc]);
    window.setTimeout(() => {
      if (i + 1 >= ings.length) { setPhase('knead'); t0.current = performance.now(); } else { setI(i + 1); amt.current = 0; }
    }, 450);
  };
  const lastPour = useRef(0);
  const pour = useHold((dt, held) => {
    if (!cur || !ing) return;
    amt.current += ing.rate * dt * (0.3 + Math.min(1, held / 0.9) * 0.7);
    setAmounts((a) => a.map((x, k) => (k === i ? amt.current : x)));
    if (held - lastPour.current > 0.5 || held < lastPour.current) { lastPour.current = held; sfx('pour'); }
  }, () => { lastPour.current = 0; lock(amt.current); }, phase === 'measure' && !!flavour && ing?.how === 'pour' && scores.length === i);

  const addOne = () => {
    if (!cur || !ing || scores.length !== i) return;
    if (amt.current >= ing.rate) { say('That’s all there is!'); return; }
    amt.current += 1;
    setAmounts((a) => a.map((x, k) => (k === i ? amt.current : x)));
    sfx(cur[0] === 'eggs' ? 'chop' : 'plop');
  };

  const knead = () => {
    const ph = ((performance.now() - t0.current) / 1000) % BEAT;
    const on = ph < 0.14 || ph > BEAT - 0.14;
    setG((x) => Math.min(100, x + kneadStep(on)));
    setSquish((s) => s + 1);
    sfx(on ? 'pop' : 'plop');
    if (on) say('In time! ♪');
  };
  const finish = () => {
    const ks = kneadScore(g, zone);
    const sc = mixScore(scores, ks);
    onDone({ score: sc, word: kneadWord(g, zone), flavour: flavour ?? 'vanilla' });
  };
  const lumps = phase === 'knead' ? Math.max(0, Math.round((zone[0] - g) / 9)) : 6;
  const tough = g > zone[1];
  const target = cur?.[1] ?? 1;
  const shown = amounts[i] ?? 0;
  const needle = Math.min(1.6, shown / target);

  return (
    <div className="bb-st bb-mix">
      <Steps names={['Measure', p.knead.verb]} at={phase === 'measure' ? 0 : 1} />
      {phase === 'measure' ? (
        <>
          <Tip>{flavoured && !flavour ? `Which flavour? ${spec ? `The order says ${FLAVOURS[spec.flavour].name.toLowerCase()}!` : 'Pick one you like.'}` : ing?.how === 'pour' ? `Hold to pour the ${ing.name.toLowerCase()}. Let go when the needle reaches the line!` : `Tap to add ${ing?.name.toLowerCase()}, one at a time. The recipe wants ${target}.`}</Tip>
          {flavoured && (
            <div className="bb-chips" role="radiogroup" aria-label="Flavour">
              {(Object.keys(FLAVOURS) as Flavour[]).map((f) => (
                <button key={f} type="button" role="radio" aria-checked={flavour === f} className={'bb-chip' + (flavour === f ? ' on' : '')} disabled={scores.length > 0} onClick={() => { setFlavour(f); sfx('tap'); }}>
                  <span className="bb-dot" style={{ background: FLAVOURS[f].sponge }} />{FLAVOURS[f].name}
                </button>
              ))}
            </div>
          )}
          <div className="bb-mix-row">
            <ul className="bb-recipe" aria-label={`Recipe for ${p.plural}`}>
              {ings.map(([id, n], k) => (
                <li key={id} className={k < scores.length ? 'bb-done' : k === i ? 'on' : ''}>
                  <span aria-hidden="true">{INGREDIENTS[id].emoji}</span> {INGREDIENTS[id].name}
                  <b>{n}{INGREDIENTS[id].unit && INGREDIENTS[id].how === 'pour' ? INGREDIENTS[id].unit : ''}</b>
                  {k < scores.length && <em>{Math.round(amounts[k])}{scores[k] === 1 ? ' ✓' : ''}</em>}
                </li>
              ))}
            </ul>
            <div className="bb-bowl-wrap">
              <svg viewBox="0 0 200 170" className="bb-bowl-svg" aria-hidden="true">
                {pour.down && ing && <path className="bb-stream" d="M96 0h8l-2 96h-4z" fill={ing.color} stroke="#d8cbb8" />}
                <ellipse cx="100" cy="96" rx="82" ry="18" fill="#E6F2F8" stroke="#5A8CA8" strokeWidth="3" />
                <ellipse cx="100" cy="98" rx="70" ry="12" fill={scores.length ? '#F6E6C8' : '#fff'} />
                {ings.slice(0, scores.length + (cur ? 1 : 0)).map(([id], k) => amounts[k] > 0 && <circle key={id} cx={70 + k * 16} cy={98} r={5 + Math.min(8, (amounts[k] / Math.max(1, ings[k][1])) * 6)} fill={INGREDIENTS[id].color} stroke="#d8cbb8" />)}
                <path d="M18 96q4 58 82 60q78-2 82-60" fill="#BFE3F2" stroke="#5A8CA8" strokeWidth="3" />
                <path d="M40 120q20 14 50 16" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".7" />
              </svg>
              {ing?.how === 'pour' ? (
                <div className="bb-scale" aria-live="off">
                  <svg viewBox="0 0 120 70" aria-hidden="true">
                    <path d="M10 64a50 50 0 0 1 100 0" fill="none" stroke="var(--bb-line)" strokeWidth="10" />
                    <path d="M10 64a50 50 0 0 1 100 0" fill="none" stroke="#3DAA6A" strokeWidth="10" strokeDasharray={`${(0.12 / 1.6) * 157} 157`} strokeDashoffset={-((0.94 / 1.6) * 157)} />
                    <line x1="60" y1="64" x2={60 - 46 * Math.cos((needle / 1.6) * Math.PI)} y2={64 - 46 * Math.sin((needle / 1.6) * Math.PI)} stroke="#E0403A" strokeWidth="4" strokeLinecap="round" />
                    <circle cx="60" cy="64" r="6" fill="#5A3418" />
                  </svg>
                  <span><b>{Math.round(shown)}</b> / {target}{ing.unit}</span>
                </div>
              ) : ing ? (
                <p className="bb-count" aria-live="polite">{Array.from({ length: Math.round(shown) }, (_, k) => <span key={k}>{ing.emoji}</span>)}<b>{Math.round(shown)} / {target}</b></p>
              ) : null}
            </div>
          </div>
          <div className="bb-actions">
            {ing?.how === 'pour' && <button key="hold" type="button" className={'bb-btn bb-hold' + (pour.down ? ' down' : '')} disabled={!flavour || scores.length !== i} {...pour.bind}>{pour.down ? 'Pouring…' : `Hold to pour ${ing.name.toLowerCase()}`}</button>}
            {ing?.how === 'count' && (<>
              <button type="button" className="bb-btn" disabled={!flavour || scores.length !== i} onClick={addOne}>{cur?.[0] === 'eggs' ? '🥚 Crack an egg' : cur?.[0] === 'butter' ? '🧈 Add a cube' : '🥄 Add a spoon'}</button>
              <button type="button" className="bb-btn alt" disabled={!flavour || scores.length !== i || shown === 0} onClick={() => lock(amt.current)}>That’s {Math.round(shown)}, next</button>
            </>)}
          </div>
        </>
      ) : (
        <>
          <Tip>{p.knead.verb} in time with the beat: the bowl glows on each beat. Stop when the gauge is in the green. Too little is lumpy; too much is tough!</Tip>
          <button type="button" className="bb-knead" onClick={knead} onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); knead(); } }} aria-label={`${p.knead.verb}! ${kneadWord(g, zone)}`}>
            <span className="bb-beat" style={{ animationDuration: `${BEAT}s` }} aria-hidden="true" />
            <svg viewBox="0 0 200 140" aria-hidden="true">
              <path d="M16 70q4 58 84 60q80-2 84-60z" fill="#BFE3F2" stroke="#5A8CA8" strokeWidth="3" />
              <g key={squish} className="bb-squish">
                <path d={`M40 72q6-${30 + Math.min(18, g / 4)} 60-${34 + Math.min(18, g / 4)}q54 4 60 ${34 + Math.min(18, g / 4)}z`} fill={tough ? '#E9C98F' : p.dough} stroke="#C9A46A" strokeWidth="3" />
                {Array.from({ length: lumps }, (_, k) => <circle key={k} cx={58 + ((k * 23) % 84)} cy={56 - ((k * 7) % 14)} r={5 + (k % 3)} fill={p.dough} stroke="#C9A46A" strokeWidth="2" />)}
                {tough && <path d="M70 52l8 6-6 4 8 6M120 48l-6 8 8 2" stroke="#A8763A" strokeWidth="2" fill="none" />}
                {!lumps && !tough && <path d="M74 50q26-12 52 0" stroke="#fff" strokeWidth="4" fill="none" strokeLinecap="round" opacity=".7" />}
              </g>
              <ellipse cx="100" cy="72" rx="84" ry="10" fill="none" stroke="#5A8CA8" strokeWidth="3" />
            </svg>
            <span className="bb-knead-l">Tap to {p.knead.verb.toLowerCase()}!</span>
          </button>
          <Gauge value={g} max={100} zone={zone} label={kneadWord(g, zone)} marks={['Lumpy', 'Smooth', 'Tough']} />
          <div className="bb-actions">
            <button type="button" className="bb-btn" disabled={g === 0} onClick={finish}>Done: {kneadWord(g, zone).toLowerCase()}</button>
          </div>
        </>
      )}
      <Pop text={pop.t} k={pop.k} />
    </div>
  );
}

/* ================= SHAPE AND CUT ================= */

function RollPin({ thick, onPass, sfx }: { thick: number; onPass: () => void; sfx: (s: Sfx) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const st = useRef({ down: false, x: 0, acc: 0 });
  const [px, setPx] = useState(0.5);
  const w = 46 + (ROLL_START - thick) * 6;
  const move = (e: RPE<HTMLDivElement>) => {
    const r = ref.current!.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    setPx(Math.max(0.05, Math.min(0.95, x)));
    if (!st.current.down) return;
    st.current.acc += Math.abs(x - st.current.x);
    st.current.x = x;
    if (st.current.acc >= 0.55) { st.current.acc = 0; onPass(); sfx('whoosh'); }
  };
  return (
    <div ref={ref} className="bb-roll" role="application" aria-label="Rolling board: drag the rolling pin back and forth"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); const r = ref.current!.getBoundingClientRect(); st.current = { down: true, x: (e.clientX - r.left) / r.width, acc: 0 }; }}
      onPointerMove={move} onPointerUp={() => { st.current.down = false; }} onPointerCancel={() => { st.current.down = false; }}
      tabIndex={0} onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); onPass(); sfx('whoosh'); } }}>
      <div className="bb-sheet" style={{ width: `${w}%`, height: `${30 + (ROLL_START - thick) * 5}%`, opacity: thick < 3 ? 0.85 : 1 }}>{thick < 3 && <span className="bb-tear" />}</div>
      <div className="bb-pin" style={{ left: `${px * 100}%` }} />
    </div>
  );
}

const CUTTERS: { id: string; name: string; path: string; need?: string }[] = [
  { id: 'round', name: 'Round', path: 'M0-10a10 10 0 1 1-.1 0z' },
  { id: 'heart', name: 'Heart', path: 'M0 9C-12 0-10-10-4-10c2 0 4 2 4 4 0-2 2-4 4-4 6 0 8 10-4 19z' },
  { id: 'star', name: 'Star', path: 'M0-11l3 7 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z', need: 'cutters' },
  { id: 'fish', name: 'Fish', path: 'M-11 0q8-9 16-3l5-5v16l-5-5q-8 6-16-3z', need: 'cutters' },
  { id: 'shell', name: 'Shell', path: 'M-10 6q-2-14 10-16q12 2 10 16zM-5 6l3-12M5 6l-3-12M0 6v-14', need: 'cutters' },
];

export function ShapeStation({ batch, upgrades, spec, sfx, onDone }: StationProps) {
  const p = PRODUCTS[batch.product];
  const k = p.shape;
  const rolls = k === 'cut' || k === 'ring' || k === 'twist';
  const [phase, setPhase] = useState<'roll' | 'make'>(rolls ? 'roll' : 'make');
  const [thick, setThick] = useState(ROLL_START);
  const [pop, setPop] = useState({ t: '', k: 0 });
  const say = (t: string) => setPop((x) => ({ t, k: x.k + 1 }));
  const rollSc = rolls ? rollScore(thick) : 1;
  const done = (sc: number, word: string, extra: Partial<StationResult> = {}) => { sfx('ding'); onDone({ score: rolls ? rollSc * 0.4 + sc * 0.6 : sc, word, ...extra }); };
  return (
    <div className="bb-st bb-shape">
      {rolls && <Steps names={['Roll', k === 'twist' ? 'Roll up' : 'Cut']} at={phase === 'roll' ? 0 : 1} />}
      {phase === 'roll' ? (
        <>
          <Tip>Drag the rolling pin back and forth to roll the dough flat. Stop when it’s {ROLL_TARGET} thick: any thinner and it tears!</Tip>
          <RollPin thick={thick} sfx={sfx} onPass={() => setThick((t) => { const n = Math.max(1, t - 1); if (n === ROLL_TARGET) say('Just right! ✨'); else if (n < ROLL_TARGET) say('Oops, too thin!'); return n; })} />
          <Gauge value={ROLL_START - thick} max={ROLL_START - 1} zone={[ROLL_START - ROLL_TARGET - 0.4, ROLL_START - ROLL_TARGET + 0.4]} label={`${thick} thick: ${rollWord(thick)}`} marks={['Thick', 'Just right', 'Torn']} />
          <div className="bb-actions"><button type="button" className="bb-btn" disabled={thick === ROLL_START} onClick={() => { setPhase('make'); sfx('tap'); }}>Done rolling: {rollWord(thick).toLowerCase()}</button></div>
        </>
      ) : k === 'cut' || k === 'ring' ? (
        <Cutting want={k === 'ring' ? 6 : 8} ring={k === 'ring'} upgrades={upgrades} sfx={sfx} onDone={(sc) => done(sc, sc > 0.85 ? 'Neat cuts!' : 'A few wonky ones')} />
      ) : k === 'twist' ? (
        <Twisting sfx={sfx} dough={p.dough} onDone={(sc) => done(sc, sc > 0.85 ? 'Tight little rolls!' : 'A bit loose')} />
      ) : k === 'plait' ? (
        <Plaiting sfx={sfx} dough={p.dough} onDone={(sc) => done(sc, sc === 1 ? 'A perfect plait!' : 'A lumpy plait')} />
      ) : (
        <Filling p={p} spec={spec} sfx={sfx} onDone={(sc, layers) => done(sc, sc > 0.85 ? 'Filled to the line!' : 'A bit uneven', { layers })} />
      )}
      <Pop text={pop.t} k={pop.k} />
    </div>
  );
}

function Cutting({ want, ring, upgrades, sfx, onDone }: { want: number; ring: boolean; upgrades: readonly string[]; sfx: (s: Sfx) => void; onDone: (sc: number) => void }) {
  const [cuts, setCuts] = useState<(Pt & { c: string })[]>([]);
  const opts = CUTTERS.filter((c) => !c.need || upgrades.includes(c.need));
  const [cutter, setCutter] = useState(ring ? 'ring' : 'round');
  const ref = useRef<SVGSVGElement>(null);
  const tap = (e: RPE<SVGSVGElement>) => {
    if (cuts.length >= want) return;
    const r = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    setCuts((c) => [...c, { x, y, c: cutter }]);
    sfx('chop');
  };
  const sc = cutScore(cuts, want);
  const path = (id: string) => (id === 'ring' ? 'M0-11a11 11 0 1 1-.1 0zM0-4a4 4 0 1 0 .1 0z' : CUTTERS.find((c) => c.id === id)!.path);
  return (
    <>
      <Tip>Tap the dough to cut out {want} {ring ? 'rings' : 'cookies'}. Don’t overlap them, and keep off the edges!</Tip>
      {!ring && (
        <div className="bb-chips" role="radiogroup" aria-label="Cutter">
          {opts.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={cutter === c.id} className={'bb-chip' + (cutter === c.id ? ' on' : '')} onClick={() => setCutter(c.id)}>
              <svg viewBox="-13 -13 26 26" width="22" height="22" aria-hidden="true"><path d={c.path} fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>{c.name}
            </button>
          ))}
        </div>
      )}
      <svg ref={ref} viewBox="0 0 100 100" className="bb-board" onPointerDown={tap} role="application" aria-label={`Rolled dough: tap to cut. ${cuts.length} of ${want} cut.`}>
        <rect x="4" y="4" width="92" height="92" rx="8" fill="#D9A066" />
        <rect x="8" y="8" width="84" height="84" rx="14" fill="#F5E1BC" stroke="#C9A46A" strokeWidth="1.5" />
        {cuts.map((c, i) => (
          <g key={i} transform={`translate(${c.x} ${c.y})`} className="bb-cut">
            <path d={path(c.c)} fill="#E8CFA0" stroke="#8A5A2B" strokeWidth="1.6" fillRule="evenodd" />
          </g>
        ))}
      </svg>
      <p className="bb-meta">{cuts.length} / {want} cut</p>
      <div className="bb-actions">
        <button type="button" className="bb-btn alt" disabled={!cuts.length} onClick={() => setCuts((c) => c.slice(0, -1))}>Undo</button>
        <button type="button" className="bb-btn" disabled={cuts.length < want} onClick={() => onDone(sc)}>Onto the tray</button>
      </div>
    </>
  );
}

function Twisting({ sfx, dough, onDone }: { sfx: (s: Sfx) => void; dough: string; onDone: (sc: number) => void }) {
  const N = 6;
  const [rolled, setRolled] = useState<number[]>(() => Array(N).fill(0));
  const [live, setLive] = useState<{ i: number; y0: number; f: number } | null>(null);
  const doneN = rolled.filter((x) => x > 0).length;
  const sc = twistScore(rolled.filter((x) => x > 0));
  const up = (i: number) => {
    if (!live || live.i !== i) return;
    const f = Math.max(0.1, live.f);
    setRolled((r) => r.map((x, k) => (k === i ? f : x)));
    setLive(null);
    sfx(f > 0.85 ? 'pop' : 'tap');
  };
  return (
    <>
      <Tip>Swipe down on each triangle to roll it up into a croissant. A long swipe makes a tight roll!</Tip>
      <div className="bb-twists">
        {rolled.map((r, i) => {
          const f = live?.i === i ? live.f : r;
          return (
            <div key={i} className={'bb-twist' + (r ? ' bb-done' : '')} tabIndex={r ? -1 : 0} role="button" aria-label={r ? `Croissant ${i + 1}: rolled` : `Triangle ${i + 1}: swipe down to roll`}
              onPointerDown={(e) => { if (r) return; e.currentTarget.setPointerCapture?.(e.pointerId); setLive({ i, y0: e.clientY, f: 0 }); }}
              onPointerMove={(e) => { if (live?.i !== i) return; const h = e.currentTarget.getBoundingClientRect().height; setLive({ ...live, f: Math.max(0, Math.min(1, (e.clientY - live.y0) / (h * 0.8))) }); }}
              onPointerUp={() => up(i)} onPointerCancel={() => setLive(null)}
              onKeyDown={(e) => { if (!r && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setRolled((x) => x.map((v, k) => (k === i ? 1 : v))); sfx('pop'); } }}>
              {r ? (
                <svg viewBox="0 0 100 100" aria-hidden="true" className="bb-rolled"><Bake id="croissant" d={0} rise={r} /></svg>
              ) : (
                <svg viewBox="0 0 60 70" aria-hidden="true">
                  <path d={`M8 ${6 + f * 40}h44L30 66z`} fill={dough} stroke="#C9A46A" strokeWidth="2" strokeLinejoin="round" />
                  {f > 0 && <rect x={8 + f * 4} y={2 + f * 36} width={44 - f * 8} height={8 + f * 6} rx="6" fill="#EBCB95" stroke="#C9A46A" strokeWidth="2" />}
                </svg>
              )}
            </div>
          );
        })}
      </div>
      <div className="bb-actions"><button type="button" className="bb-btn" disabled={doneN < N} onClick={() => onDone(sc)}>{doneN < N ? `${doneN} / ${N} rolled` : 'Onto the tray'}</button></div>
    </>
  );
}

function Plaiting({ sfx, dough, onDone }: { sfx: (s: Sfx) => void; dough: string; onDone: (sc: number) => void }) {
  const N = 6;
  const [moves, setMoves] = useState<('L' | 'R')[]>([]);
  const [shake, setShake] = useState(0);
  const go = (m: 'L' | 'R') => {
    if (moves.length >= N) return;
    const ok = m === plaitNext(moves.length);
    setMoves((x) => [...x, m]);
    if (!ok) setShake((s) => s + 1);
    sfx(ok ? 'pop' : 'bump');
  };
  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => { if (e.key === 'ArrowLeft') go('L'); if (e.key === 'ArrowRight') go('R'); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const sc = plaitScore(moves, N);
  const swipe = useRef<number | null>(null);
  return (
    <>
      <Tip>Plait the three strands: cross the left one over the middle, then the right one, then left again… {moves.length < 2 ? `Next: ${plaitNext(moves.length) === 'L' ? 'left' : 'right'}!` : 'Keep the rhythm!'}</Tip>
      <div className={'bb-plait' + (shake ? ' shake' : '')} key={shake}
        onPointerDown={(e) => { swipe.current = e.clientX; }} onPointerUp={(e) => { if (swipe.current === null) return; const dx = e.clientX - swipe.current; swipe.current = null; if (Math.abs(dx) > 30) go(dx < 0 ? 'R' : 'L'); }}>
        <svg viewBox="0 0 120 150" aria-label={`Plait: ${moves.length} of ${N} crossed`} role="img">
          {[30, 60, 90].map((x) => <rect key={x} x={x - 8} y={10 + moves.length * 18} width="16" height={Math.max(0, 130 - moves.length * 18)} rx="8" fill={dough} stroke="#C9A46A" strokeWidth="2" />)}
          {moves.map((m, i) => {
            const ok = m === plaitNext(i);
            const y = 14 + i * 18;
            return <path key={i} d={m === 'L' ? `M38 ${y}q22 6 44 16` : `M82 ${y}q-22 6-44 16`} stroke={ok ? '#E9C98F' : '#E0A070'} strokeWidth={ok ? 18 : 24} strokeLinecap="round" fill="none" className="bb-plait-seg" />;
          })}
          {moves.map((m, i) => <path key={'o' + i} d={m === 'L' ? `M38 ${14 + i * 18}q22 6 44 16` : `M82 ${14 + i * 18}q-22 6-44 16`} stroke="#C9A46A" strokeWidth="1.5" fill="none" opacity=".6" />)}
        </svg>
      </div>
      <div className="bb-actions">
        <button type="button" className="bb-btn alt" onClick={() => go('L')} disabled={moves.length >= N}>⟵ Left over</button>
        <button type="button" className="bb-btn alt" onClick={() => go('R')} disabled={moves.length >= N}>Right over ⟶</button>
      </div>
      {moves.length >= N && <div className="bb-actions"><button type="button" className="bb-btn" onClick={() => onDone(sc)}>Tuck the ends in</button></div>}
    </>
  );
}

/** Hold to fill cups, tins or choux fingers to the line. */
function Filling({ p, spec, sfx, onDone }: { p: Product; spec?: CakeSpec; sfx: (s: Sfx) => void; onDone: (sc: number, layers?: number) => void }) {
  const tin = p.shape === 'tin';
  const [layers, setLayers] = useState<number | null>(tin ? null : 1);
  const n = tin ? layers ?? 0 : p.shape === 'pipe' ? 6 : 4;
  const [fills, setFills] = useState<number[]>([]);
  const [cur, setCur] = useState(0);
  const v = useRef(0);
  const [pop, setPop] = useState({ t: '', k: 0 });
  const hold = useHold((dt, held) => { v.current += fillRate(held) * dt; setCur(v.current); }, () => {
    const f = v.current;
    v.current = 0;
    setCur(0);
    setFills((x) => [...x, f]);
    setPop((x) => ({ t: fillWord(f), k: x.k + 1 }));
    sfx(f > 1 ? 'bump' : fillScore(f) === 1 ? 'ding' : 'tap');
  }, layers !== null && fills.length < n);
  const all = layers !== null && fills.length >= n;
  const sc = avg(fills.map((f) => fillScore(f)));
  const what = p.shape === 'pipe' ? 'paper case' : p.shape === 'eclair' ? 'finger' : 'tin';
  return (
    <>
      <Tip>{tin && layers === null ? `How many layers? ${spec ? `The order says ${spec.layers}!` : 'One tin for each layer.'}` : p.shape === 'eclair' ? 'Hold to pipe each choux finger. Let go when it reaches the green line.' : `Hold to fill each ${what} up to the green line. Not too full: it spills over in the oven!`}</Tip>
      {tin && (
        <div className="bb-chips" role="radiogroup" aria-label="Layers">
          {[1, 2, 3].map((k) => <button key={k} type="button" role="radio" aria-checked={layers === k} className={'bb-chip' + (layers === k ? ' on' : '')} disabled={fills.length > 0} onClick={() => { setLayers(k); sfx('tap'); }}>{k} layer{k > 1 ? 's' : ''}</button>)}
        </div>
      )}
      <div className={'bb-vessels bb-v-' + p.shape}>
        {Array.from({ length: Math.max(n, tin ? 1 : n) }, (_, i) => {
          const f = i < fills.length ? fills[i] : i === fills.length ? cur : 0;
          const on = i === fills.length && !all;
          return (
            <div key={i} className={'bb-vessel' + (on ? ' on' : '') + (f > 1 ? ' spill' : '')}>
              {p.shape === 'eclair' ? (
                <svg viewBox="0 0 120 30" aria-hidden="true">
                  <rect x="4" y="6" width="112" height="18" rx="9" fill="none" stroke="var(--bb-line)" strokeDasharray="4 4" />
                  <rect x={4 + 112 * FILL_ZONE[0]} y="2" width={112 * (FILL_ZONE[1] - FILL_ZONE[0])} height="26" fill="#3DAA6A" opacity=".18" />
                  <rect x="4" y="6" width={Math.min(116, 112 * f)} height="18" rx="9" fill={p.dough} stroke="#C9A46A" strokeWidth="2" />
                </svg>
              ) : (
                <svg viewBox="0 0 60 60" aria-hidden="true">
                  <path d={p.shape === 'pipe' ? 'M8 16h44l-6 40H14z' : 'M4 14h52v40H4z'} fill={p.shape === 'pipe' ? '#9CD3F2' : '#C8CFD6'} stroke="#5B636C" strokeWidth="2" />
                  <clipPath id={`clip${i}`}><path d={p.shape === 'pipe' ? 'M8 16h44l-6 40H14z' : 'M4 14h52v40H4z'} /></clipPath>
                  <rect x="0" y={56 - Math.min(1.1, f) * 40} width="60" height="60" fill={p.dough} clipPath={`url(#clip${i})`} />
                  <line x1="2" x2="58" y1={56 - FILL_ZONE[0] * 40} y2={56 - FILL_ZONE[0] * 40} stroke="#3DAA6A" strokeWidth="1.5" strokeDasharray="3 2" />
                  <line x1="2" x2="58" y1={56 - FILL_ZONE[1] * 40} y2={56 - FILL_ZONE[1] * 40} stroke="#3DAA6A" strokeWidth="1.5" strokeDasharray="3 2" />
                  {f > 1 && <path d="M8 16q-6 6-2 12M52 16q6 6 2 12" stroke={p.dough} strokeWidth="5" strokeLinecap="round" fill="none" />}
                </svg>
              )}
            </div>
          );
        })}
      </div>
      <div className="bb-actions">
        {!all ? (
          <button key="hold" type="button" className={'bb-btn bb-hold' + (hold.down ? ' down' : '')} disabled={layers === null} {...hold.bind}>{hold.down ? 'Squeeze…' : `Hold to fill ${what} ${Math.min(n, fills.length + 1)} of ${n || '?'}`}</button>
        ) : (
          <button type="button" className="bb-btn" onClick={() => onDone(sc, layers ?? 1)}>Onto the tray</button>
        )}
      </div>
      <Pop text={pop.t} k={pop.k} />
    </>
  );
}

/* ================= DECORATE ================= */

const polar = (e: { clientX: number; clientY: number }, el: Element) => {
  const r = el.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * 200 - 100;
  const y = ((e.clientY - r.top) / r.height) * 200 - 100;
  return { a: Math.atan2(y, x), d: Math.hypot(x, y), x, y };
};
const binOf = (a: number, n: number) => Math.floor((((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * n) % n;
const wedge = (i: number, n: number, r: number) => {
  const a0 = (i / n) * Math.PI * 2;
  const a1 = ((i + 1) / n) * Math.PI * 2;
  return `M0 0L${r * Math.cos(a0)} ${r * Math.sin(a0)}A${r} ${r} 0 0 1 ${r * Math.cos(a1)} ${r * Math.sin(a1)}Z`;
};

export function DecorateStation(props: StationProps) {
  return props.batch.product === 'cupcake' ? <DecorateCupcakes {...props} /> : <DecorateCake {...props} />;
}

function FrostPicker({ value, onPick, spec }: { value: FrostId | null; onPick: (f: FrostId) => void; spec?: CakeSpec }) {
  return (
    <div className="bb-chips" role="radiogroup" aria-label="Frosting">
      {(Object.keys(FROSTINGS) as FrostId[]).map((f) => (
        <button key={f} type="button" role="radio" aria-checked={value === f} className={'bb-chip' + (value === f ? ' on' : '') + (spec?.frosting === f ? ' wanted' : '')} onClick={() => onPick(f)}>
          <span className="bb-dot" style={{ background: FROSTINGS[f].color }} />{FROSTINGS[f].name}
        </button>
      ))}
    </div>
  );
}

function DecorateCake({ batch, upgrades, spec, sfx, onDone }: StationProps) {
  const birthday = !!spec;
  const names = ['Frost', 'Pipe', ...(birthday ? ['Write'] : []), 'Top'];
  const [step, setStep] = useState(0);
  const [frost, setFrost] = useState<FrostId | null>(null);
  const [passes, setPasses] = useState<number[]>(() => Array(FROST_BINS).fill(0));
  const [spin, setSpin] = useState(0);
  const [border, setBorder] = useState<boolean[]>(() => Array(BORDER_BINS).fill(false));
  const [blobs, setBlobs] = useState(0);
  const [written, setWritten] = useState('');
  const [smudges, setSmudges] = useState(0);
  const [tool, setTool] = useState<ToppingId | 'candle'>('sprinkles');
  const [tops, setTops] = useState<{ t: ToppingId | 'candle'; x: number; y: number }[]>([]);
  const drag = useRef<{ a: number; bin: number; inBand: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const sponge = FLAVOURS[batch.flavour ?? 'vanilla'].sponge;
  const fc = frost ? FROSTINGS[frost].color : '#FFFDF6';
  const layers = batch.layers ?? 1;
  const stepName = names[step];
  const letters = useMemo(() => {
    if (!spec) return [];
    const decoys = 'AEIOURSTLNMBK'.split('').filter((c) => !spec.name.toUpperCase().includes(c)).slice(0, 3);
    return [...spec.name.toUpperCase().split(''), ...decoys].sort((a, b) => (a.charCodeAt(0) * 7) % 13 - (b.charCodeAt(0) * 7) % 13);
  }, [spec]);
  const toppingIds = (Object.keys(TOPPINGS) as ToppingId[]).filter((t) => !TOPPINGS[t].needs || upgrades.includes(TOPPINGS[t].needs!));

  const down = (e: RPE<SVGSVGElement>) => {
    const pt = polar(e, svg.current!);
    if (stepName === 'Top') {
      if (pt.d > 64) return;
      setTops((t) => [...t, { t: tool, x: pt.x, y: pt.y }]);
      sfx(tool === 'candle' ? 'tap' : 'pop');
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { a: pt.a, bin: -1, inBand: true };
    move(e);
  };
  const move = (e: RPE<SVGSVGElement>) => {
    const g = drag.current;
    if (!g) return;
    const pt = polar(e, svg.current!);
    if (stepName === 'Frost' && frost) {
      let da = pt.a - g.a;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      g.a = pt.a;
      setSpin((s) => s + (da * 180) / Math.PI);
      const b = binOf(pt.a, FROST_BINS);
      if (b !== g.bin) { g.bin = b; setPasses((p) => p.map((x, i) => (i === b ? x + 1 : x))); }
    } else if (stepName === 'Pipe') {
      const inBand = pt.d >= 58 && pt.d <= 80;
      if (inBand) {
        const b = binOf(pt.a, BORDER_BINS);
        if (b !== g.bin) { g.bin = b; setBorder((x) => (x[b] ? x : x.map((v, i) => (i === b ? true : v)))); }
      } else if (g.inBand) setBlobs((x) => x + 1);
      g.inBand = inBand;
    }
  };
  const up = () => { if (drag.current) { drag.current = null; if (stepName === 'Frost' || stepName === 'Pipe') sfx('tap'); } };

  const write = (c: string) => {
    if (!spec || written.length >= spec.name.length) return;
    const ok = spec.name.toUpperCase()[written.length] === c;
    setWritten((w) => w + c);
    if (!ok) setSmudges((s) => s + 1);
    sfx(ok ? 'pop' : 'bump');
  };
  const fs = frostScore(passes);
  const bs = borderScore(border, blobs);
  const ns = spec ? nameScore(spec.name, written, smudges) : 1;
  const nTops = tops.filter((t) => t.t !== 'candle').length;
  const finish = () => {
    const made = { layers, frosting: frost ?? undefined, toppings: tops.filter((t) => t.t !== 'candle').map((t) => t.t as ToppingId), candles: tops.filter((t) => t.t === 'candle').length, name: written };
    const score = avg([fs, bs, ...(spec ? [ns] : []), nTops >= 3 ? 1 : nTops ? 0.75 : 0.5]);
    sfx('fanfare');
    onDone({ score, word: score > 0.85 ? 'A beautiful cake!' : 'A homemade-looking cake', tint: fc, made });
  };
  const ready = stepName === 'Frost' ? !!frost && fs > 0 : stepName === 'Pipe' ? border.some(Boolean) : stepName === 'Write' ? written.length > 0 : true;

  return (
    <div className="bb-st bb-deco">
      <Steps names={names} at={step} />
      <Tip>
        {stepName === 'Frost' && (frost ? 'Drag round and round the cake to spin the turntable and spread the frosting smooth. Twice round!' : `Pick a frosting${spec ? `: the order says ${FROSTINGS[spec.frosting].name.toLowerCase()}` : ''}.`)}
        {stepName === 'Pipe' && 'Pipe a border: drag along the edge of the cake, all the way round. Stay on the rim!'}
        {stepName === 'Write' && `Write “${spec?.name}” in icing: tap the letters in order. Wrong letters smudge!`}
        {stepName === 'Top' && `Pick a topping and tap the cake to add it.${spec ? ` The order: ${TOPPINGS[spec.topping].name.toLowerCase()} and ${spec.candles} candles.` : ' Three or more looks lovely.'}`}
      </Tip>
      {stepName === 'Frost' && <FrostPicker value={frost} spec={spec} onPick={(f) => { setFrost(f); sfx('tap'); }} />}
      {stepName === 'Top' && (
        <div className="bb-chips" role="radiogroup" aria-label="Toppings">
          {toppingIds.map((t) => <button key={t} type="button" role="radio" aria-checked={tool === t} className={'bb-chip' + (tool === t ? ' on' : '')} onClick={() => setTool(t)}><span aria-hidden="true">{TOPPINGS[t].emoji}</span>{TOPPINGS[t].name}</button>)}
          <button type="button" role="radio" aria-checked={tool === 'candle'} className={'bb-chip' + (tool === 'candle' ? ' on' : '')} onClick={() => setTool('candle')}><span aria-hidden="true">🕯️</span>Candle</button>
        </div>
      )}
      <div className="bb-turn">
        <svg ref={svg} viewBox="-100 -100 200 200" className={'bb-cake-top' + (stepName === 'Top' ? ' tap' : '')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          role="application" aria-label={`The cake on the turntable. ${stepName === 'Frost' ? `${Math.round(fs * 100)}% smooth` : stepName === 'Pipe' ? `${border.filter(Boolean).length} of ${BORDER_BINS} border` : ''}`}>
          <circle r="96" fill="#DDE6EE" stroke="#8C9AA8" strokeWidth="3" />
          <g transform={`rotate(${spin})`}>
            <circle r="86" fill="#C8D3DD" />
            {Array.from({ length: 24 }, (_, i) => <line key={i} x1={80 * Math.cos(i / 3.82)} y1={80 * Math.sin(i / 3.82)} x2={88 * Math.cos(i / 3.82)} y2={88 * Math.sin(i / 3.82)} stroke="#9AA8B6" strokeWidth="2" />)}
          </g>
          <circle r="76" fill={sponge} stroke="#8A5A2B" strokeWidth="3" />
          <g transform={`rotate(${spin})`}>
            {passes.map((n, i) => n > 0 && <path key={i} d={wedge(i, FROST_BINS, 74)} fill={fc} opacity={n >= 2 ? 1 : 0.55} />)}
            {passes.some((n) => n === 1) && <circle r="40" fill="none" stroke={fc} strokeWidth="3" strokeDasharray="6 10" opacity=".6" />}
          </g>
          {border.map((b, i) => b && <circle key={i} cx={69 * Math.cos(((i + 0.5) / BORDER_BINS) * Math.PI * 2)} cy={69 * Math.sin(((i + 0.5) / BORDER_BINS) * Math.PI * 2)} r="8" fill={frost ? FROSTINGS[frost].color : '#fff'} stroke="rgba(90,52,24,.45)" strokeWidth="1.5" className="bb-shell" />)}
          {Array.from({ length: blobs }, (_, i) => <circle key={'b' + i} cx={-40 + ((i * 37) % 80)} cy={-30 + ((i * 53) % 60)} r="6" fill={fc} stroke="rgba(90,52,24,.3)" />)}
          {written && <text y="8" textAnchor="middle" className="bb-icing" fill={frost === 'choc' ? '#FFE3A8' : '#B8326A'}>{written.split('').map((c, i) => <tspan key={i} className={spec && spec.name.toUpperCase()[i] !== c ? 'smudge' : ''}>{c}</tspan>)}</text>}
          {tops.map((t, i) => t.t === 'candle' ? (
            <g key={i} transform={`translate(${t.x} ${t.y})`} className="bb-drop">
              <rect x="-3" y="-18" width="6" height="18" rx="2" fill={['#7FB8F0', '#FF9EC4', '#FFD24A', '#9FE0C3'][i % 4]} stroke="#5A3418" strokeWidth="1" />
              <path className="bb-flame" d="M0-30q5 5 4 8a4 4 0 0 1-8 0q-1-3 4-8z" fill="#FFB52E" />
            </g>
          ) : (
            <text key={i} x={t.x} y={t.y + 6} textAnchor="middle" fontSize="18" className="bb-drop">{TOPPINGS[t.t].emoji}</text>
          ))}
        </svg>
        <p className="bb-meta">
          {stepName === 'Frost' && `Smooth: ${Math.round(fs * 100)}%`}
          {stepName === 'Pipe' && `Border: ${border.filter(Boolean).length} / ${BORDER_BINS}${blobs ? ` · ${blobs} blob${blobs > 1 ? 's' : ''}` : ''}`}
          {stepName === 'Top' && `${nTops} topping${nTops === 1 ? '' : 's'} · ${tops.length - nTops} candle${tops.length - nTops === 1 ? '' : 's'}`}
          {' · '}{layers} layer{layers > 1 ? 's' : ''}, {FLAVOURS[batch.flavour ?? 'vanilla'].name.toLowerCase()}
        </p>
      </div>
      {stepName === 'Write' && (
        <div className="bb-letters">
          {letters.map((c, i) => <button key={i} type="button" className="bb-letter" onClick={() => write(c)}>{c}</button>)}
          <button type="button" className="bb-letter wipe" onClick={() => setWritten((w) => w.slice(0, -1))} aria-label="Wipe the last letter">⌫</button>
        </div>
      )}
      <div className="bb-actions">
        {stepName === 'Top' && <button type="button" className="bb-btn alt" disabled={!tops.length} onClick={() => setTops((t) => t.slice(0, -1))}>Undo</button>}
        {step < names.length - 1
          ? <button type="button" className="bb-btn" disabled={!ready} onClick={() => { setStep(step + 1); sfx('ding'); }}>Next: {names[step + 1].toLowerCase()}</button>
          : <button type="button" className="bb-btn" onClick={finish}>Finished! 🎂</button>}
      </div>
    </div>
  );
}

function DecorateCupcakes({ batch, sfx, onDone }: StationProps) {
  const N = 6;
  const [frost, setFrost] = useState<FrostId | null>(null);
  const [swirls, setSwirls] = useState<number[]>([]);
  const [cur, setCur] = useState(0);
  const [sprinkled, setSprinkled] = useState(0);
  const v = useRef(0);
  const [pop, setPop] = useState({ t: '', k: 0 });
  const hold = useHold((dt, held) => { v.current += fillRate(held) * dt; setCur(v.current); }, () => {
    const f = v.current;
    v.current = 0;
    setCur(0);
    setSwirls((s) => [...s, f]);
    setPop((x) => ({ t: f > 1 ? 'Toppled over!' : fillWord(f), k: x.k + 1 }));
    sfx(f > 1 ? 'bump' : fillScore(f) === 1 ? 'ding' : 'tap');
  }, !!frost && swirls.length < N);
  const fc = frost ? FROSTINGS[frost].color : '#fff';
  const sc = avg(swirls.map((f) => fillScore(f))) * 0.85 + (sprinkled ? 0.15 : 0.05);
  return (
    <div className="bb-st bb-deco">
      <Steps names={['Frosting', 'Swirls', 'Sprinkles']} at={!frost ? 0 : swirls.length < N ? 1 : 2} />
      <Tip>{!frost ? 'Pick a frosting colour.' : swirls.length < N ? 'Hold to pipe a tall swirl on each cupcake. Let go in the green, or it topples!' : 'Shake on some sprinkles!'}</Tip>
      {!frost && <FrostPicker value={frost} onPick={(f) => { setFrost(f); sfx('tap'); }} />}
      <div className="bb-vessels bb-v-cup">
        {Array.from({ length: N }, (_, i) => {
          const f = i < swirls.length ? swirls[i] : i === swirls.length ? cur : 0;
          return (
            <div key={i} className={'bb-vessel' + (i === swirls.length && frost ? ' on' : '')}>
              <svg viewBox="0 0 60 70" aria-hidden="true">
                <path d="M12 40h36l-5 26H17z" fill="#9CD3F2" stroke="#5A3418" strokeWidth="2" />
                <path d="M10 42q0-14 20-15q20 1 20 15z" fill={PRODUCTS.cupcake.baked} stroke="#5A3418" strokeWidth="2" />
                {f > 0 && Array.from({ length: Math.min(5, Math.ceil(Math.min(1.2, f) * 4)) }, (_, k) => <ellipse key={k} cx={30 + (f > 1 && k > 2 ? (k - 2) * 5 : 0)} cy={36 - k * 6} rx={16 - k * 3} ry="5" fill={fc} stroke="rgba(90,52,24,.4)" strokeWidth="1.2" />)}
                {sprinkled > 0 && i < swirls.length && [0, 1, 2, 3].map((k) => <rect key={k} x={22 + k * 4} y={24 + (k % 2) * 6} width="4" height="1.6" fill={['#FF6FA8', '#5BC0EB', '#FFD24A', '#7BD394'][k]} />)}
                <line x1="4" x2="56" y1={36 - FILL_ZONE[0] * 24} y2={36 - FILL_ZONE[0] * 24} stroke="#3DAA6A" strokeDasharray="3 2" opacity=".6" />
              </svg>
            </div>
          );
        })}
      </div>
      <div className="bb-actions">
        {swirls.length < N ? (
          <button key="hold" type="button" className={'bb-btn bb-hold' + (hold.down ? ' down' : '')} disabled={!frost} {...hold.bind}>{hold.down ? 'Swirling…' : `Hold to pipe swirl ${swirls.length + 1} of ${N}`}</button>
        ) : (<>
          <button type="button" className="bb-btn alt" onClick={() => { setSprinkled((s) => s + 1); sfx('pop'); }}>✨ Shake sprinkles</button>
          <button type="button" className="bb-btn" onClick={() => onDone({ score: sc, word: sc > 0.85 ? 'Tall, proud swirls!' : 'Wobbly swirls', tint: fc })}>Into the case</button>
        </>)}
      </div>
      <Pop text={pop.t} k={pop.k} />
      <span hidden>{batch.id}</span>
    </div>
  );
}

/* ================= GLAZE AND DIP ================= */

export function GlazeStation({ batch, sfx, onDone }: StationProps) {
  const p = PRODUCTS[batch.product];
  const dips = p.id === 'eclair' ? 2 : 3;
  const [glaze, setGlaze] = useState<GlazeId | null>(p.id === 'eclair' ? 'choc' : null);
  const [done, setDone] = useState<number[]>([]);
  const [held, setHeld] = useState(0);
  const [sprinkled, setSprinkled] = useState(false);
  const [pop, setPop] = useState({ t: '', k: 0 });
  const h = useHold((_dt, t) => setHeld(t), (t) => {
    setHeld(0);
    setDone((d) => [...d, t]);
    setPop((x) => ({ t: dipWord(t), k: x.k + 1 }));
    sfx(dipScore(t) === 1 ? 'ding' : 'tap');
  }, !!glaze && done.length < dips);
  const gc = glaze ? GLAZES[glaze].color : '#fff';
  const sc = avg(done.map(dipScore)) * 0.9 + (sprinkled ? 0.1 : 0.05);
  const lowered = h.down ? Math.min(1, held / 0.25) : 0;
  return (
    <div className="bb-st bb-glaze">
      <Steps names={['Glaze', 'Dip', 'Finish']} at={!glaze ? 0 : done.length < dips ? 1 : 2} />
      <Tip>{!glaze ? 'Pick a glaze.' : done.length < dips ? `Hold to dip two ${p.plural} in the glaze. Lift them out after a slow count of one: too quick is patchy, too long is drippy!` : 'Lovely and shiny! Sprinkles?'}</Tip>
      <div className="bb-chips" role="radiogroup" aria-label="Glaze">
        {(Object.keys(GLAZES) as GlazeId[]).map((g) => <button key={g} type="button" role="radio" aria-checked={glaze === g} className={'bb-chip' + (glaze === g ? ' on' : '')} disabled={done.length > 0} onClick={() => { setGlaze(g); sfx('tap'); }}><span className="bb-dot" style={{ background: GLAZES[g].color }} />{GLAZES[g].name}</button>)}
      </div>
      <div className="bb-dip">
        <svg viewBox="0 0 200 170" aria-hidden="true">
          <g transform={`translate(0 ${lowered * 62})`}>
            <path d="M100 0v18" stroke="#8C9AA8" strokeWidth="3" />
            {[60, 140].map((x) => <svg key={x} x={x - 34} y="14" width="68" height="68" viewBox="0 0 100 100"><Bake id={p.id} d={1} plain={!done.length} tint={gc} /></svg>)}
          </g>
          <path d="M24 100h152l-10 60H34z" fill="#E6F2F8" stroke="#5A8CA8" strokeWidth="3" />
          <path d="M28 104h144l-2 14H30z" fill={gc} />
          {h.down && <path d="M40 106q10-8 20 0t20 0 20 0 20 0 20 0 20 0" stroke="#fff" strokeWidth="2" fill="none" opacity=".6" className="bb-ripple" />}
        </svg>
      </div>
      <Gauge value={held} max={2} zone={DIP_ZONE} label={`Dipped for ${held.toFixed(1)} seconds`} marks={['Patchy', 'Shiny', 'Drippy']} />
      <p className="bb-meta">{done.length} / {dips} dips</p>
      <div className="bb-actions">
        {done.length < dips ? (
          <button key="hold" type="button" className={'bb-btn bb-hold' + (h.down ? ' down' : '')} disabled={!glaze} {...h.bind}>{h.down ? 'Dipping… one…' : 'Hold to dip'}</button>
        ) : (<>
          <button type="button" className="bb-btn alt" disabled={sprinkled} onClick={() => { setSprinkled(true); sfx('pop'); }}>✨ Sprinkles</button>
          <button type="button" className="bb-btn" onClick={() => onDone({ score: sc, word: sc > 0.85 ? 'Shiny and smooth!' : 'A bit patchy', tint: gc })}>{p.steps[p.steps.length - 1] === 'glaze' ? 'Into the case' : 'Done'}</button>
        </>)}
      </div>
      <Pop text={pop.t} k={pop.k} />
    </div>
  );
}

/* ================= FILL WITH THE PIPING BAG ================= */

export function FillStation({ batch, sfx, onDone }: StationProps) {
  const p = PRODUCTS[batch.product];
  const N = p.yield;
  const [fills, setFills] = useState<number[]>([]);
  const [cur, setCur] = useState(0);
  const v = useRef(0);
  const [pop, setPop] = useState({ t: '', k: 0 });
  const h = useHold((dt, held) => { v.current += fillRate(held) * dt * 0.9; setCur(v.current); }, () => {
    const f = v.current;
    v.current = 0;
    setCur(0);
    setFills((x) => [...x, f]);
    setPop((x) => ({ t: f > 1 ? 'Splat! It burst!' : fillWord(f), k: x.k + 1 }));
    sfx(f > 1 ? 'bump' : fillScore(f) === 1 ? 'ding' : 'tap');
  }, fills.length < N);
  const sc = avg(fills.map((f) => fillScore(f)));
  return (
    <div className="bb-st bb-fill">
      <Tip>Push the piping bag in and hold to squeeze in the cream. Watch it plump up, and let go in the green. Too much and pop!</Tip>
      <div className="bb-eclairs">
        {Array.from({ length: N }, (_, i) => {
          const f = i < fills.length ? fills[i] : i === fills.length ? cur : 0;
          return (
            <div key={i} className={'bb-eclair' + (i === fills.length ? ' on' : '') + (f > 1 ? ' burst' : '')}>
              <svg viewBox="0 0 140 50" aria-hidden="true">
                <rect x="10" y={18 - Math.min(1, f) * 6} width="120" height={18 + Math.min(1, f) * 12} rx="15" fill={p.baked} stroke="#5A3418" strokeWidth="2" />
                {f > 1 && <path d="M60 14q-8-12 4-12t10 10M84 14q6-10 14-6" stroke="#FFF6E0" strokeWidth="6" strokeLinecap="round" fill="none" />}
                {i === fills.length && <path d="M0 26h14l6-4v8l-6-4" fill="#fff" stroke="#8C9AA8" strokeWidth="2" />}
                <rect x="20" y="44" width={100 * Math.min(1.1, f)} height="4" rx="2" fill={fillScore(f) === 1 ? '#3DAA6A' : '#F0A92E'} />
                <rect x={20 + 100 * FILL_ZONE[0]} y="42" width={100 * (FILL_ZONE[1] - FILL_ZONE[0])} height="8" fill="none" stroke="#3DAA6A" strokeWidth="1.2" />
              </svg>
            </div>
          );
        })}
      </div>
      <div className="bb-actions">
        {fills.length < N ? (
          <button key="hold" type="button" className={'bb-btn bb-hold' + (h.down ? ' down' : '')} {...h.bind}>{h.down ? 'Squeeze…' : `Hold to fill ${fills.length + 1} of ${N}`}</button>
        ) : (
          <button type="button" className="bb-btn" onClick={() => onDone({ score: sc, word: sc > 0.85 ? 'Plump and creamy!' : 'Some are a bit flat' })}>Done: on to the glaze</button>
        )}
      </div>
      <Pop text={pop.t} k={pop.k} />
    </div>
  );
}
