// The salon chair and its stations: wash, cut, colour, style, nails and finishing touches. Every station
// works on the customer's hair (a HairLook) by dragging, tapping and swirling on the head.
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type { Sfx } from '../lib/sound';
import { HEAD, SalonHead, STRANDS, VB, Hand, lengthY, strandAt, strandX, yToLength, type Mood } from './Hair';
import {
  ACCS, ARTS, COLOURS, FUN, LENGTHS, STYLES, TUBES, mixDye, styleFits, unlocked,
  type AccId, type ColourId, type HairLook, type HairStyle, type NailArt, type SalonCustomer, type Tube,
} from './look';
import type { Supply } from './progress';

export type Pt = { x: number; y: number };
export interface StationProps {
  c: SalonCustomer;
  hair: HairLook;
  setHair: (f: (h: HairLook) => HairLook) => void;
  day: number;
  sfx: (s: Sfx) => void;
  say: (msg: string) => void;
  /** a brief reaction on the customer's face */
  react: (m: Mood) => void;
  mood: Mood;
  /** nails in progress live with the chair, so they survive switching stations */
  nails: NailWork;
  setNails: (n: NailWork) => void;
  /** take from the bottle on the shelf (once per customer); false if it's empty */
  use: (s: Supply) => boolean;
  /** the customer said ouch (water or dryer too hot or cold): no care bonus */
  ouch: () => void;
  /** a kid who won't sit still (and hasn't been calmed) */
  wriggle: boolean;
  /** upgrades: wash speed, dryer speed and how fast it heats up */
  perks: { wash: number; dryerSpeed: number; dryerHeat: number };
  /** the dryer: 0..1 how hot, and whether it's broken */
  dryer: { heat: number; broken: null | 'jam' | 'hot' };
  heatDryer: (n: number) => void;
  /** the dryer was on high for someone with delicate hair */
  setHot: () => void;
}
export interface NailWork { cols: (ColourId | null)[]; arts: (NailArt | null)[]; dried: boolean }
export const emptyNails = (): NailWork => ({ cols: [null, null, null, null, null], arts: [null, null, null, null, null], dried: false });

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
/** Is this point on the hair (or the head, for a short cut)? */
const onHair = (p: Pt, h: HairLook) => p.x > 40 && p.x < 200 && p.y > 30 && p.y < Math.max(lengthY(h.length) + 10, 170);

/** The head in the chair, with a tool that follows your finger. Stations listen to drags and taps on it. */
export function HeadArea({ hair, c, mood, cursor, onDown, onMove, onUp, overlay, label }: {
  hair: HairLook; c: SalonCustomer; mood: Mood; cursor: string; label: string;
  onDown?: (p: Pt) => void; onMove?: (p: Pt, prev: Pt) => void; onUp?: (p: Pt) => void; overlay?: ReactNode;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const last = useRef<Pt | null>(null);
  const [tool, setTool] = useState<{ x: number; y: number } | null>(null);
  const toSvg = (e: RPointerEvent): Pt => {
    const r = svg.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * VB.w, y: ((e.clientY - r.top) / r.height) * VB.h };
  };
  const down = (e: RPointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toSvg(e);
    last.current = p;
    setTool(p);
    onDown?.(p);
  };
  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const p = toSvg(e);
    setTool(p);
    if (!last.current) return;
    onMove?.(p, last.current);
    last.current = p;
  };
  const up = (e: RPointerEvent<SVGSVGElement>) => {
    if (!last.current) return;
    onUp?.(toSvg(e));
    last.current = null;
  };
  return (
    <div className="sl-chair-head">
      <SalonHead h={hair} skin={c.look.skin} mood={mood} seed={c.id} />
      <svg ref={svg} className="sl-touch" viewBox={`0 0 ${VB.w} ${VB.h}`} role="application" aria-label={label}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { last.current = null; }} onPointerLeave={() => setTool(null)}>
        {overlay}
        {tool && cursor && <g className="sl-cursor" aria-hidden="true" transform={`translate(${tool.x} ${tool.y})`}><circle r="14" fill="rgba(255,255,255,.35)" stroke="#FFFFFF" strokeWidth="3" /><text y="32" textAnchor="middle" fontSize="13" fontWeight="800" fill="#FFFFFF" stroke="rgba(0,0,0,.45)" strokeWidth="3" paintOrder="stroke">{cursor}</text></g>}
      </svg>
    </div>
  );
}

const Panel = ({ title, children, hint }: { title: string; hint?: string; children: ReactNode }) => (
  <div className="sl-panel">
    <h3>{title}</h3>
    {hint && <p className="sl-hint">{hint}</p>}
    {children}
  </div>
);
const Meter = ({ label, v, tone }: { label: string; v: number; tone: string }) => (
  <div className="sl-meter"><span>{label}</span><div className="sl-meter-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}><i style={{ width: `${Math.round(v * 100)}%`, background: tone }} /></div></div>
);

/* ---------- wash: lather up, then rinse at the right temperature ---------- */

export function Wash(p: StationProps) {
  const { hair, setHair, sfx, say, react } = p;
  const [tool, setTool] = useState<'shampoo' | 'rinse'>('shampoo');
  const [temp, setTemp] = useState<'cold' | 'warm' | 'hot'>('warm');
  const noise = useRef(0);
  const told = useRef(false);
  const move = (pt: Pt, prev: Pt) => {
    if (!onHair(pt, hair)) return;
    const d = dist(pt, prev) * p.perks.wash;
    if (tool === 'shampoo') {
      if (!p.use('shampoo')) return;
      setHair((h) => ({ ...h, lather: clamp01(h.lather + d / 900), dirty: h.lather > 0.4 ? clamp01(h.dirty - d / 1300) : h.dirty, wet: Math.max(h.wet, 0.3) }));
      if ((noise.current += d) > 260) { noise.current = 0; sfx('pop'); }
    } else {
      setHair((h) => ({ ...h, lather: clamp01(h.lather - d / 600), wet: clamp01(h.wet + d / 500) }));
      if ((noise.current += d) > 300) { noise.current = 0; sfx('pour'); }
      if (temp !== 'warm' && !told.current) { told.current = true; p.ouch(); react('wince'); say(temp === 'cold' ? 'Brrr! That’s freezing!' : 'Ouch! Too hot!'); }
    }
  };
  const up = () => {
    told.current = false;
    if (tool === 'rinse' && hair.lather < 0.1 && hair.dirty < 0.15) { react('happy'); say('Squeaky clean! Now dry it.'); }
  };
  return (
    <div className="sl-station">
      <HeadArea hair={hair} c={p.c} mood={p.mood} cursor={tool === 'shampoo' ? 'Shampoo' : 'Water'} label="Head: rub to lather, then rinse" onMove={move} onUp={up} />
      <Panel title="Wash" hint={tool === 'shampoo' ? 'Rub the hair round and round to make lots of bubbles.' : 'Spray the bubbles away. Warm water, please!'}>
        <div className="sl-tools">
          <button type="button" className={'sl-tool' + (tool === 'shampoo' ? ' on' : '')} aria-pressed={tool === 'shampoo'} onClick={() => setTool('shampoo')}>Shampoo</button>
          <button type="button" className={'sl-tool' + (tool === 'rinse' ? ' on' : '')} aria-pressed={tool === 'rinse'} onClick={() => setTool('rinse')}>Rinse</button>
        </div>
        {tool === 'rinse' && (
          <div className="sl-temp" role="radiogroup" aria-label="Water temperature">
            {(['cold', 'warm', 'hot'] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={temp === t} className={'sl-chip t-' + t + (temp === t ? ' on' : '')} onClick={() => setTemp(t)}>
                {t === 'cold' ? 'Cold' : t === 'warm' ? 'Warm' : 'Hot'}
              </button>
            ))}
          </div>
        )}
        <Meter label="Clean" v={1 - hair.dirty} tone="#5BC0EB" />
        <Meter label="Bubbles" v={hair.lather} tone="#BFE6FF" />
      </Panel>
    </div>
  );
}

/* ---------- cut: swipe across the hair where you want it to end ---------- */

interface Falling { id: number; x: number; y: number; w: number }
export function Cut(p: StationProps) {
  const { hair, setHair, sfx, say, react } = p;
  const [line, setLine] = useState<{ a: Pt; b: Pt } | null>(null);
  const [falling, setFalling] = useState<Falling[]>([]);
  const nextId = useRef(1);
  useEffect(() => {
    if (!falling.length) return;
    const t = setTimeout(() => setFalling([]), 900);
    return () => clearTimeout(t);
  }, [falling]);
  const end = (b: Pt) => {
    const l = line;
    setLine(null);
    if (!l) return;
    const a = l.a;
    if (Math.abs(b.x - a.x) < 50) { say('Swipe right across the hair to cut it.'); return; }
    let y = (a.y + b.y) / 2;
    if (p.wriggle) { y += (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 18); react('wince'); say('Whoa, they wriggled! Give them a lolly to keep still.'); }
    if (y > 64 && y < 104 && Math.min(a.x, b.x) < 100 && Math.max(a.x, b.x) > 140) {
      if (hair.fringe) { say('They already have a fringe.'); return; }
      setHair((h) => ({ ...h, fringe: true }));
      sfx('slice'); react('wow'); say('Snip snip! A fringe.');
      return;
    }
    if (y < 104) return;
    const len = Math.round(yToLength(y) * 4) / 4;
    if (len >= hair.length - 0.1) { say('That’s below the ends: there’s nothing to cut there.'); return; }
    const from = lengthY(hair.length);
    setFalling(Array.from({ length: 9 }, (_, i) => ({ id: nextId.current++, x: 56 + i * 16, y: (y + from) / 2, w: from - y })));
    setHair((h) => ({ ...h, length: len }));
    sfx('slice');
    react(len < 1 ? 'wow' : 'ok');
  };
  const overlay = (
    <g pointerEvents="none">
      {/* ruler: where each length ends */}
      {LENGTHS.map((l) => (
        <g key={l.at} className="sl-ruler">
          <path d={`M4 ${lengthY(l.at)}H28`} stroke="#B3291B" strokeWidth="2" strokeDasharray="4 3" />
          <text x="4" y={lengthY(l.at) - 4} fontSize="10">{l.name}</text>
        </g>
      ))}
      <path d="M212 84h24M212 84l-6-4M212 84l-6 4" stroke="#B3291B" strokeWidth="2" fill="none" />
      <text x="200" y="76" fontSize="10" className="sl-ruler">fringe</text>
      {line && <path d={`M${line.a.x} ${line.a.y}L${line.b.x} ${line.b.y}`} stroke="#fff" strokeWidth="3" strokeDasharray="7 5" />}
      {falling.map((f) => <rect key={f.id} x={f.x - 5} y={f.y} width="10" height={Math.min(40, f.w)} rx="5" fill={COLOURS[hair.colour].hex} className="sl-fall" />)}
    </g>
  );
  return (
    <div className="sl-station">
      <HeadArea hair={hair} c={p.c} mood={p.mood} cursor="Snip" label="Head: swipe across the hair to cut it" overlay={overlay}
        onDown={(a) => setLine({ a, b: a })} onMove={(b) => setLine((l) => (l ? { a: l.a, b } : l))} onUp={end} />
      <Panel title="Cut" hint="Swipe across the hair where you want it to end. Swipe across the forehead for a fringe. Careful: you can’t stick it back on!">
        <p className="sl-now">Now: <strong>{hair.length < 0.75 ? 'a buzz cut' : LENGTHS.reduce((a, l) => (Math.abs(l.at - hair.length) < Math.abs(a.at - hair.length) ? l : a)).name}</strong>{hair.fringe ? ' with a fringe' : ''}</p>
      </Panel>
    </div>
  );
}

/* ---------- colour: mix the dye in the bowl, then paint it on ---------- */

export function Colour(p: StationProps) {
  const { hair, setHair, sfx, say, react, day } = p;
  const [tubes, setTubes] = useState<Tube[]>([]);
  const [mode, setMode] = useState<'all' | 'streaks'>('all');
  const [painted, setPaintedState] = useState<boolean[]>(() => Array(STRANDS).fill(false));
  // a fast swipe fires several moves before React redraws: keep the latest strands in a ref
  const paintedRef = useRef(painted);
  const setPainted = (v: boolean[]) => { paintedRef.current = v; setPaintedState(v); };
  const dye = mixDye(tubes);
  const streaksOpen = unlocked(day).has('streaks');
  const paint = (pt: Pt) => {
    if (!dye) { say('Squeeze some dye into the bowl first.'); return; }
    if (!onHair(pt, hair)) return;
    const i = strandAt(pt.x) + (p.wriggle && Math.random() < 0.3 ? (Math.random() < 0.5 ? -2 : 2) : 0);
    if (i < 0 || i >= STRANDS || paintedRef.current[i]) return;
    const next = paintedRef.current.map((v, k) => v || k === i);
    setPainted(next);
    if (mode === 'all' && next.every(Boolean)) {
      setHair((h) => ({ ...h, colour: dye, streaks: null }));
      setPainted(Array(STRANDS).fill(false));
      sfx('ding');
      react(dye === 'mud' ? 'upset' : 'wow');
      say(dye === 'mud' ? 'Hmm… that’s a funny colour.' : `All ${COLOURS[dye].name}!`);
    } else sfx('tap');
  };
  const doneStreaks = () => {
    const n = paintedRef.current.filter(Boolean).length;
    if (!dye) return;
    if (n < 2 || n > 6) { say(n < 2 ? 'Paint at least 2 strands for streaks.' : 'That’s too many for streaks: paint 2 to 6 strands.'); return; }
    setHair((h) => ({ ...h, streaks: dye }));
    setPainted(Array(STRANDS).fill(false));
    sfx('ding'); react('wow'); say('Stripy!');
  };
  const by = lengthY(Math.max(hair.length, 1.5));
  const overlay = dye ? (
    <g pointerEvents="none">
      {painted.map((v, i) => v && <rect key={i} x={strandX(i) - 6.8} y="40" width="13.6" height={by - 30} rx="6" fill={COLOURS[dye].hex} opacity=".7" />)}
    </g>
  ) : null;
  return (
    <div className="sl-station">
      <HeadArea hair={hair} c={p.c} mood={p.mood} cursor="Dye" label="Head: brush the dye onto the hair" overlay={overlay} onDown={paint} onMove={paint} />
      <Panel title="Colour" hint="Squeeze tubes into the bowl to mix a dye, then brush it on every strand.">
        <div className="sl-mix">
          <div className="sl-tubes">
            {(Object.keys(TUBES) as Tube[]).map((t) => (
              <button key={t} type="button" className="sl-tube" aria-label={`Squeeze ${t}`} disabled={tubes.length >= 3} onClick={() => { if (!tubes.length && !p.use('dye')) return; setTubes([...tubes, t]); sfx('pour'); }}>
                <svg viewBox="0 0 30 50" width="26" height="44" aria-hidden="true"><rect x="5" y="10" width="20" height="36" rx="5" fill="#fff" stroke="#999" strokeWidth="1.5" /><rect x="5" y="22" width="20" height="16" fill={TUBES[t]} /><rect x="10" y="2" width="10" height="9" rx="2" fill="#666" /></svg>
                <span>{t}</span>
              </button>
            ))}
          </div>
          <div className="sl-bowl" aria-live="polite">
            <svg viewBox="0 0 80 50" width="92" height="58" aria-hidden="true"><path d="M4 14h72q-4 34-36 34T4 14z" fill="#fff" stroke="#9AA1AD" strokeWidth="2.5" /><ellipse cx="40" cy="16" rx="32" ry="7" fill={dye ? COLOURS[dye].hex : '#EEF1F5'} /></svg>
            <span>{dye ? (dye === 'mud' ? 'a muddy colour' : COLOURS[dye].name) : 'empty bowl'}</span>
            {tubes.length > 0 && <button type="button" className="sl-link" onClick={() => { setTubes([]); setPainted(Array(STRANDS).fill(false)); }}>Empty it</button>}
          </div>
        </div>
        {streaksOpen && (
          <div className="sl-tools">
            <button type="button" className={'sl-tool' + (mode === 'all' ? ' on' : '')} aria-pressed={mode === 'all'} onClick={() => { setMode('all'); setPainted(Array(STRANDS).fill(false)); }}>All over</button>
            <button type="button" className={'sl-tool' + (mode === 'streaks' ? ' on' : '')} aria-pressed={mode === 'streaks'} onClick={() => { setMode('streaks'); setPainted(Array(STRANDS).fill(false)); }}>Streaks</button>
            {mode === 'streaks' && <button type="button" className="sl-btn go sm" onClick={doneStreaks}>Done</button>}
          </div>
        )}
        <Meter label="Painted" v={painted.filter(Boolean).length / STRANDS} tone={dye ? COLOURS[dye].hex : '#ccc'} />
        <details className="sl-recipes"><summary>Dye recipes</summary>
          <ul>{(['blonde', 'ginger', 'auburn', 'pink', 'purple', 'mint', 'silver'] as ColourId[]).map((c) => <li key={c}><i style={{ background: COLOURS[c].hex }} /> {COLOURS[c].name}: {c === 'blonde' ? 'yellow + white' : c === 'ginger' ? 'red + yellow' : c === 'auburn' ? 'red + brown' : c === 'pink' ? 'red + white' : c === 'purple' ? 'red + blue' : c === 'mint' ? 'blue + yellow + white' : 'black + white'}</li>)}</ul>
        </details>
      </Panel>
    </div>
  );
}

/* ---------- style: brush, blow-dry, curl, wave, straighten, braid, bun, ponytail, spikes, puffs ---------- */

type StyleTool = 'brush' | 'dryer' | 'curls' | 'waves' | 'sleek' | 'braid' | 'bun' | 'ponytail' | 'spikes' | 'puffs';
const TOOL_LABEL: Record<StyleTool, string> = {
  brush: 'Brush', dryer: 'Dryer', curls: 'Curler', waves: 'Waver', sleek: 'Straightener',
  braid: 'Braid', bun: 'Bun', ponytail: 'Ponytail', spikes: 'Spikes', puffs: 'Puffs',
};
const TOOL_HINT: Record<StyleTool, string> = {
  brush: 'Brush down through the hair to get the tangles out.',
  dryer: 'Wave the dryer over the hair until it’s dry.',
  curls: 'Drag across every strand to curl it.',
  waves: 'Drag across every strand to wave it.',
  sleek: 'Drag down every strand to make it sleek.',
  braid: 'Cross the strands over: left, right, left, right… don’t mix them up!',
  bun: 'Swirl round and round the top of the head to twist up a bun.',
  ponytail: 'Sweep the hair up to the top, then put on the band.',
  spikes: 'Dab on gel, then flick the hair up again and again.',
  puffs: 'Tap the left side, then the right side, to make two puffs.',
};

export function Style(p: StationProps) {
  const { hair, setHair, sfx, say, react, day } = p;
  const u = unlocked(day);
  const tools: StyleTool[] = ['brush', 'dryer', ...(u.has('style') ? (['curls', 'waves', 'sleek'] as StyleTool[]) : []), ...(u.has('fancy') ? (['braid', 'bun', 'ponytail', 'spikes', 'puffs'] as StyleTool[]) : [])];
  const [tool, setTool] = useState<StyleTool>(hair.wet > 0.3 ? 'dryer' : 'brush');
  const [heat, setHeat] = useState<'low' | 'med' | 'high'>('med');
  const hotTold = useRef(false);
  const [marks, setMarksState] = useState<boolean[]>(() => Array(STRANDS).fill(false));
  const marksRef = useRef(marks);
  const setMarks = (v: boolean[]) => { marksRef.current = v; setMarksState(v); };
  const [braid, setBraid] = useState(0);
  const [turn, setTurnState] = useState(0);
  const turnRef = useRef(0);
  const setTurn = (v: number) => { turnRef.current = v; setTurnState(v); };
  const [swept, setSwept] = useState(false);
  const [flicks, setFlicks] = useState(0);
  const [gel, setGel] = useState(false);
  const [puffs, setPuffs] = useState<{ l: boolean; r: boolean }>({ l: false, r: false });
  const noise = useRef(0);
  const start = useRef<Pt | null>(null);
  const lastA = useRef<number | null>(null);
  const reset = () => { setMarks(Array(STRANDS).fill(false)); setBraid(0); setTurn(0); setSwept(false); setFlicks(0); setGel(false); setPuffs({ l: false, r: false }); lastA.current = null; };
  const pickTool = (t: StyleTool) => { setTool(t); reset(); };

  /** Can this style be done on this hair right now? Says why not. */
  const ready = (s: HairStyle) => {
    if (hair.wet > 0.3) { say('Dry the hair first!'); return false; }
    if (!styleFits(s, hair.length)) { say(hair.length < STYLES[s].min ? `Too short to wear it ${STYLES[s].name}.` : `Too long for ${STYLES[s].name}: cut it short first.`); return false; }
    return true;
  };
  const finish = (s: HairStyle) => {
    if (!p.use('spray')) { reset(); return; }
    setHair((h) => ({ ...h, style: s, messy: Math.min(h.messy, 0.1) }));
    reset(); sfx('ding'); react('wow'); say(`Ta-da: ${STYLES[s].name}!`);
  };

  const move = (pt: Pt, prev: Pt) => {
    const d = dist(pt, prev);
    if (tool === 'brush') {
      if (onHair(pt, hair) && pt.y > prev.y) setHair((h) => ({ ...h, messy: clamp01(h.messy - d / 700) }));
      if ((noise.current += d) > 400) { noise.current = 0; sfx('tap'); }
    } else if (tool === 'dryer') {
      if (p.dryer.broken) { if ((noise.current += d) > 400) { noise.current = 0; say(p.dryer.broken === 'hot' ? 'The dryer overheated! Fix it with the button.' : 'The dryer is jammed! Fix it with the button.'); } return; }
      const rate = { low: 0.5, med: 1, high: 1.8 }[heat] * p.perks.dryerSpeed;
      if (onHair(pt, hair)) setHair((h) => ({ ...h, wet: clamp01(h.wet - (d * rate) / 650), messy: clamp01(h.messy - d / 2400) }));
      p.heatDryer(heat === 'high' ? d / 1400 : heat === 'med' ? d / 6000 : -d / 3000);
      if (heat === 'high' && p.c.delicate && !hotTold.current && onHair(pt, hair)) { hotTold.current = true; p.setHot(); p.ouch(); react('wince'); say('Ow! My hair is delicate: low heat, please!'); }
      if ((noise.current += d) > 500) { noise.current = 0; sfx('whoosh'); }
    } else if (tool === 'curls' || tool === 'waves' || tool === 'sleek') {
      if (!onHair(pt, hair)) return;
      if (tool === 'sleek' && pt.y <= prev.y) return;
      const i = strandAt(pt.x);
      if (i < 0 || i >= STRANDS || marksRef.current[i]) return;
      if (!ready(tool)) return;
      const next = marksRef.current.map((v, k) => v || k === i);
      setMarks(next);
      sfx('tap');
      if (next.every(Boolean)) finish(tool);
    } else if (tool === 'bun') {
      const a = Math.atan2(pt.y - HEAD.y, pt.x - HEAD.x);
      if (lastA.current != null) {
        let da = a - lastA.current;
        if (da > Math.PI) da -= 2 * Math.PI;
        if (da < -Math.PI) da += 2 * Math.PI;
        const t = turnRef.current + Math.abs(da) / (2 * Math.PI);
        setTurn(t);
        if (t >= 2) { if (ready('bun')) finish('bun'); else setTurn(0); }
      }
      lastA.current = a;
    }
  };
  const down = (pt: Pt) => {
    start.current = pt;
    if (tool === 'puffs') {
      if (!ready('puffs')) return;
      const side = pt.x < HEAD.x ? 'l' : 'r';
      const next = { ...puffs, [side]: true };
      setPuffs(next); sfx('pop');
      if (next.l && next.r) finish('puffs');
    } else if (tool === 'spikes' && !gel) { setGel(true); sfx('plop'); say('Gel on! Now flick the hair up.'); }
  };
  const up = (pt: Pt) => {
    const s = start.current;
    start.current = null;
    lastA.current = null;
    if (!s) return;
    if (tool === 'ponytail' && s.y - pt.y > 60) { if (ready('ponytail')) { setSwept(true); sfx('whoosh'); say('Hold it… now the band!'); } }
    if (tool === 'spikes' && gel && s.y - pt.y > 30 && s.y < 110) {
      if (!ready('spikes')) return;
      const f = flicks + 1;
      setFlicks(f); sfx('tap');
      if (f >= 5) finish('spikes');
    }
  };
  const braidStep = (side: 'L' | 'R') => {
    if (!ready('braid')) return;
    const want = braid % 2 === 0 ? 'L' : 'R';
    if (side !== want) { setBraid(0); sfx('bump'); react('wince'); say('Oops, it came undone! Start again: left first.'); return; }
    const b = braid + 1;
    setBraid(b); sfx('tap');
    if (b >= 8) finish('braid');
  };

  const by = lengthY(Math.max(hair.length, 1.5));
  const overlay = (
    <g pointerEvents="none">
      {(tool === 'curls' || tool === 'waves' || tool === 'sleek') && marks.map((v, i) => v && (
        <path key={i} d={tool === 'sleek' ? `M${strandX(i)} 50V${by}` : `M${strandX(i)} 50` + Array.from({ length: 8 }, (_, k) => ` q${k % 2 ? -6 : 6} ${(by - 50) / 16} 0 ${(by - 50) / 8}`).join('')} stroke="#fff" strokeOpacity=".7" strokeWidth="3" fill="none" />
      ))}
      {tool === 'bun' && <circle cx={HEAD.x} cy={HEAD.y} r="74" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="4" strokeDasharray={`${Math.min(1, turn / 2) * 465} 465`} transform={`rotate(-90 ${HEAD.x} ${HEAD.y})`} />}
      {tool === 'puffs' && (['l', 'r'] as const).map((k) => <circle key={k} cx={k === 'l' ? 66 : 174} cy="64" r="22" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray={puffs[k] ? '0' : '6 5'} opacity=".85" />)}
      {tool === 'ponytail' && !swept && <path d="M120 230V70" stroke="#fff" strokeWidth="3" strokeDasharray="8 6" markerEnd="" opacity=".8" />}
    </g>
  );
  return (
    <div className="sl-station">
      <HeadArea hair={hair} c={p.c} mood={p.mood} cursor={TOOL_LABEL[tool]} label={`Head: ${TOOL_HINT[tool]}`} overlay={overlay} onDown={down} onMove={move} onUp={up} />
      <Panel title="Dry and style" hint={TOOL_HINT[tool]}>
        <div className="sl-tools sl-tools-wrap">
          {tools.map((t) => <button key={t} type="button" className={'sl-tool' + (tool === t ? ' on' : '')} aria-pressed={tool === t} onClick={() => pickTool(t)}>{TOOL_LABEL[t]}</button>)}
        </div>
        {tool === 'braid' && (
          <div className="sl-braid">
            <button type="button" className="sl-btn big" onClick={() => braidStep('L')}>← Left over</button>
            <span aria-live="polite">{braid}/8</span>
            <button type="button" className="sl-btn big" onClick={() => braidStep('R')}>Right over →</button>
          </div>
        )}
        {tool === 'ponytail' && <button type="button" className="sl-btn go" disabled={!swept} onClick={() => finish('ponytail')}>Put the band on</button>}
        {tool === 'spikes' && gel && <p className="sl-now">Flicks: {flicks}/5</p>}
        {tool === 'dryer' && (
          <>
            <div className="sl-temp" role="radiogroup" aria-label="Dryer heat">
              {(['low', 'med', 'high'] as const).map((h) => (
                <button key={h} type="button" role="radio" aria-checked={heat === h} className={'sl-chip t-' + h + (heat === h ? ' on' : '')} onClick={() => setHeat(h)}>
                  {h === 'low' ? 'Low' : h === 'med' ? 'Medium' : 'High'}
                </button>
              ))}
            </div>
            <Meter label={p.dryer.broken ? 'Broken!' : 'Dryer heat'} v={p.dryer.broken ? 1 : p.dryer.heat} tone={p.dryer.heat > 0.75 || p.dryer.broken ? '#E2412F' : '#FFB347'} />
            {p.c.delicate && <p className="sl-hint">Delicate hair: keep the heat low.</p>}
          </>
        )}
        <Meter label="Dry" v={1 - hair.wet} tone="#FFB347" />
        <Meter label="Tidy" v={1 - hair.messy} tone="#7BD394" />
      </Panel>
    </div>
  );
}

/* ---------- nails: paint, add art, dry under the lamp ---------- */

export function Nails(p: StationProps) {
  const { nails, setNails, sfx, say, react, day, setHair } = p;
  const [polish, setPolish] = useState<ColourId>('pink');
  const [art, setArt] = useState<NailArt | null>(null);
  const [drying, setDrying] = useState(0);
  const artOpen = unlocked(day).has('art');
  const timer = useRef<number | undefined>(undefined);
  const paintNail = (i: number) => {
    const cols = [...nails.cols], arts = [...nails.arts];
    if (art) { if (!cols[i]) { say('Paint the nail first, then add the art.'); return; } arts[i] = art; sfx('pop'); }
    else { if (!nails.cols.some(Boolean) && !p.use('polish')) return; cols[i] = polish; arts[i] = null; sfx('tap'); }
    setNails({ cols, arts, dried: false });
  };
  const startDry = () => {
    if (!nails.cols.some(Boolean)) { say('Paint some nails first.'); return; }
    clearInterval(timer.current);
    let t = 0;
    timer.current = window.setInterval(() => {
      t += 0.1;
      setDrying(t);
      if (t >= 1.5) {
        clearInterval(timer.current);
        setDrying(0);
        const same = nails.cols.every((c) => c && c === nails.cols[0]) ? nails.cols[0] : null;
        const counts = new Map<NailArt, number>();
        nails.arts.forEach((a) => a && counts.set(a, (counts.get(a) ?? 0) + 1));
        const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
        setNails({ ...nails, dried: true });
        setHair((h) => ({ ...h, nails: same, nailArt: top && top[1] >= 3 ? top[0] : null }));
        sfx('ding'); react('happy'); say(same ? 'Dry and shiny!' : 'Dry! (They’re all different colours…)');
      }
    }, 100);
  };
  const stopDry = () => { clearInterval(timer.current); setDrying(0); };
  useEffect(() => () => clearInterval(timer.current), []);
  const polishes: ColourId[] = [...FUN, 'auburn', 'black'];
  return (
    <div className="sl-station">
      <div className="sl-chair-head sl-hand-wrap">
        <Hand skin={p.c.look.skin} nails={nails.cols.map((c) => (c ? COLOURS[c].hex : null))} art={nails.arts} onNail={paintNail} size={260} />
        {drying > 0 && <div className="sl-lamp" aria-hidden="true"><i style={{ display: 'block', width: 36, height: 36, borderRadius: '50%', background: '#FFE680' }} /></div>}
      </div>
      <Panel title="Nails" hint="Pick a polish and tap each nail. Then hold the lamp button to dry them.">
        <div className="sl-polish" role="radiogroup" aria-label="Polish">
          {polishes.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={!art && polish === c} aria-label={COLOURS[c].name} className={'sl-bottle' + (!art && polish === c ? ' on' : '')} onClick={() => { setPolish(c); setArt(null); }}>
              <svg viewBox="0 0 24 34" width="24" height="34" aria-hidden="true"><rect x="8" y="1" width="8" height="10" rx="2" fill="#444" /><rect x="3" y="10" width="18" height="22" rx="6" fill={COLOURS[c].hex} stroke="#00000033" /></svg>
            </button>
          ))}
        </div>
        {artOpen && (
          <div className="sl-tools">
            {(Object.keys(ARTS) as NailArt[]).map((a) => <button key={a} type="button" className={'sl-tool' + (art === a ? ' on' : '')} aria-pressed={art === a} onClick={() => setArt(art === a ? null : a)}>{ARTS[a].name}</button>)}
          </div>
        )}
        <button type="button" className="sl-btn go sl-dry" onPointerDown={startDry} onPointerUp={stopDry} onPointerLeave={stopDry}
          onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) startDry(); }} onKeyUp={stopDry}>
          Hold to dry {drying > 0 ? `${Math.round((drying / 1.5) * 100)}%` : nails.dried ? '✓' : ''}
        </button>
      </Panel>
    </div>
  );
}

/* ---------- finishing touches ---------- */

export function Extras(p: StationProps) {
  const { hair, setHair, sfx } = p;
  const toggle = (a: AccId) => { setHair((h) => ({ ...h, acc: h.acc.includes(a) ? h.acc.filter((x) => x !== a) : [...h.acc, a] })); sfx('pop'); };
  return (
    <div className="sl-station">
      <HeadArea hair={hair} c={p.c} mood={p.mood} cursor="" label="Head" />
      <Panel title="Finishing touches" hint="Tap to add or take off.">
        <div className="sl-tools sl-tools-wrap">
          {(Object.keys(ACCS) as AccId[]).map((a) => <button key={a} type="button" className={'sl-tool' + (hair.acc.includes(a) ? ' on' : '')} aria-pressed={hair.acc.includes(a)} onClick={() => toggle(a)}>{ACCS[a].name.replace(/^an? /, '')}</button>)}
        </div>
      </Panel>
    </div>
  );
}
