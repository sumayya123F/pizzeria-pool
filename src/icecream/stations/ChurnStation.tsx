import { useMemo, useRef, useState } from 'react';
import { ADDS, ADD_BY, BASE_POURS, MIXIN_BY } from '../data';
import { BitShapeIcon, BitTile, Scoop, TubArt } from '../art';
import { addsScore, churnBand, churnGauge, churnQuality, churnServings, churnTexture, pourLevel, pourScore, type ChurnTexture } from '../mechanics';
import { Gauge, HoldButton, StationFrame, flavourOf, useFrame, type StationCtx } from '../kit';

export interface ChurnResult { flavour: string; n: number; tex: ChurnTexture; quality: number }
type Step = 'pick' | 'pour' | 'add' | 'churn' | 'done';
const bitOf = (id: string) => ADD_BY[id] ?? MIXIN_BY[id.replace(/^mix:/, '')];

/**
 * Churn Room: pick a flavour, pour milk, cream and sugar to their lines, add the flavourings on the recipe card,
 * then churn. Stop when the gauge is in the creamy zone: too early is runny, too late is icy.
 */
export function ChurnStation({ ctx, start, pro = false, big = false, onDone, onClose }: { ctx: StationCtx; start?: string; pro?: boolean; big?: boolean; onDone: (r: ChurnResult) => void; onClose?: () => void }) {
  const [flavour, setFlavour] = useState<string | null>(start ?? null);
  const [step, setStep] = useState<Step>(start ? 'pour' : 'pick');
  const [pours, setPours] = useState<number[]>([]);
  const [level, setLevel] = useState(0);
  const [pouring, setPouring] = useState(false);
  const [adds, setAdds] = useState<string[]>([]);
  const [t, setT] = useState(0);
  const [result, setResult] = useState<ChurnResult | null>(null);
  const from = useRef(0);
  const pt = useRef(0);
  const band = churnBand(pro);
  const f = flavour ? flavourOf(ctx, flavour) : null;
  const pourIdx = pours.length;
  const shelf = useMemo(() => {
    if (!f) return [];
    const decoys = ADDS.map((a) => a.id).filter((a) => !f.adds.includes(a)).sort(() => Math.random() - 0.5).slice(0, Math.max(3, 6 - f.adds.length));
    return [...f.adds, ...decoys].sort(() => Math.random() - 0.5);
  }, [f]);

  useFrame(pouring, (dt) => { pt.current += dt; setLevel(pourLevel(from.current, pt.current, 0.45)); });
  useFrame(step === 'churn', (dt) => setT((x) => x + dt));
  const g = churnGauge(t);

  const pourHold = (h: boolean) => {
    if (h) { from.current = level; pt.current = 0; setPouring(true); ctx.sfx('pour'); return; }
    setPouring(false);
    const line = BASE_POURS[pourIdx].line;
    const next = [...pours, pourScore(level, line)];
    setPours(next);
    ctx.sfx(pourScore(level, line) > 0.8 ? 'ding' : 'tap');
    if (next.length === BASE_POURS.length) setStep('add');
  };
  const stop = () => {
    const q = churnQuality(pours, addsScore(f!.adds, adds), g, band);
    const r = { flavour: flavour!, n: churnServings(q, big), tex: churnTexture(g, band), quality: q };
    setResult(r);
    setStep('done');
    ctx.hum(false);
    ctx.sfx(r.tex === 'creamy' ? 'cheer' : 'aww');
  };
  const bowlFill = step === 'pour' ? level : 0.85;
  const mixCol = step === 'pour' ? '#FFFBEF' : f?.color ?? '#FFF1C9';
  const stage = (
    <svg viewBox="0 0 300 300" className={'ic-svg' + (step === 'churn' ? ' ic-shake-soft' : '')} role="img" aria-label="The churn">
      <rect x="40" y="250" width="220" height="40" rx="14" fill="#7FB0C8" />
      <circle cx="70" cy="270" r="8" fill={step === 'churn' ? '#7BD394' : '#E8F1F8'} />
      <path d="M60 90h180l-18 160H78z" fill="#E8F1F8" stroke="#9DB6CC" strokeWidth="4" />
      <clipPath id="ic-bowl"><path d="M63 92h174l-18 156H81z" /></clipPath>
      <g clipPath="url(#ic-bowl)">
        <rect x="50" y={248 - bowlFill * 156} width="200" height="200" fill={mixCol} className="ic-anim-h" />
        {step !== 'pour' && step !== 'pick' && adds.map((a, i) => <BitShapeIcon key={a + i} shape={bitOf(a)?.shape ?? 'chip'} color={bitOf(a)?.color ?? '#333'} x={100 + ((i * 47) % 110)} y={140 + ((i * 29) % 80)} s={7} rot={i * 61 + t * 300} />)}
        {step === 'churn' && <g transform={`rotate(${t * 400} 150 180)`}><rect x="146" y="100" width="8" height="150" fill="#9DB6CC" /><rect x="100" y="176" width="100" height="8" rx="4" fill="#9DB6CC" /></g>}
      </g>
      {step === 'pour' && BASE_POURS.map((p, i) => <g key={p.id} opacity={i === pourIdx ? 1 : 0.35}><path d={`M240 ${248 - p.line * 156}h22`} stroke="#E8475F" strokeWidth="3" /><text x="264" y={252 - p.line * 156} className="ic-svg-mini">{p.name}</text></g>)}
      {pouring && <rect x="140" y="20" width="20" height={240 - level * 156} fill={BASE_POURS[pourIdx]?.color ?? '#fff'} stroke="#DDE6EE" strokeWidth="2" rx="6" />}
      {step === 'done' && result && <g className="ic-pop-in"><Scoop x={150} y={150} r={60} f={f!} seed={9} squash={result.tex === 'runny' ? 1.3 : 1} />{result.tex === 'icy' && [0, 1, 2, 3].map((i) => <path key={i} d={`M${110 + i * 26} ${118 + (i % 2) * 20}l6 6m0-6l-6 6`} stroke="#fff" strokeWidth="3" />)}</g>}
      {step === 'pick' && <text x="150" y="60" textAnchor="middle" className="ic-svg-note">Which flavour?</text>}
    </svg>
  );
  const texWord = { runny: 'Runny! You stopped too early.', creamy: 'Creamy! Perfect.', icy: 'Icy… you churned too long.' };
  return (
    <StationFrame title="Churn Room" emoji="❄️" ctx={ctx} stage={stage} step={f ? f.name : undefined}
      hint={step === 'pick' ? 'Pick a flavour to churn a fresh tub.' : step === 'pour' ? `Hold to pour the ${BASE_POURS[pourIdx]?.name.toLowerCase()}: let go at its red line.` : step === 'add' ? 'Add what’s on the recipe card, then start churning.' : step === 'churn' ? 'It’s thickening… STOP in the creamy zone!' : 'Into the freezer it goes!'}>
      {step === 'pick' && (
        <div className="ic-pick ic-tubs" role="group" aria-label="Flavours">
          {ctx.menu.flavours.map((x) => (
            <button key={x.id} type="button" className="ic-tile" onClick={() => { setFlavour(x.id); setStep('pour'); ctx.sfx('pop'); }}>
              <TubArt f={x} n={ctx.tubs[x.id] ?? 0} size={48} /><span className="ic-tile-n">{x.name}</span><span className={'ic-tile-c' + ((ctx.tubs[x.id] ?? 0) <= 2 ? ' low' : '')}>{ctx.tubs[x.id] ? `${ctx.tubs[x.id]} left` : 'Empty'}</span>
            </button>
          ))}
        </div>
      )}
      {step === 'pour' && <HoldButton label={`Hold to pour ${BASE_POURS[pourIdx].name.toLowerCase()}`} heldLabel="Pouring…" onHold={pourHold} className="wide" />}
      {step === 'add' && f && (
        <>
          <div className="ic-recipe"><strong>Recipe card · {f.name}</strong>{f.adds.map((a) => <span key={a} className={adds.includes(a) ? 'ok' : ''}>{adds.includes(a) ? '✓ ' : ''}{bitOf(a)?.name ?? a}</span>)}</div>
          <div className="ic-pick" role="group" aria-label="Flavourings shelf">
            {[...new Set([...f.adds.filter((a) => a.startsWith('mix:')), ...shelf])].map((a) => (
              <button key={a} type="button" className={'ic-tile' + (adds.includes(a) ? ' on' : '')} aria-pressed={adds.includes(a)} onClick={() => { setAdds((x) => (x.includes(a) ? x.filter((y) => y !== a) : [...x, a])); ctx.sfx('plop'); }}>
                <BitTile id={a} size={38} /><span className="ic-tile-n">{bitOf(a)?.name ?? a}</span>
              </button>
            ))}
          </div>
          <button type="button" className="ic-btn go" disabled={!adds.length} onClick={() => { setT(0); setStep('churn'); ctx.hum(true, 70); }}>Start churning ▶</button>
        </>
      )}
      {(step === 'churn' || step === 'done') && <Gauge value={step === 'done' ? churnGauge(t) : g} band={band} labels={['runny', 'creamy', 'icy']} max={1} />}
      {step === 'churn' && <button type="button" className="ic-btn go big" onClick={stop}>STOP!</button>}
      {step === 'done' && result && (
        <div className="ic-churned">
          <TubArt f={f!} n={result.n} max={14} size={64} />
          <p><strong>{texWord[result.tex]}</strong> {result.n} servings of {f!.name} in the freezer.</p>
          <button type="button" className="ic-btn go" onClick={() => onDone(result)}>Into the freezer ✓</button>
        </div>
      )}
      {onClose && step !== 'done' && <button type="button" className="ic-btn alt" onClick={() => { ctx.hum(false); onClose(); }}>Close</button>}
    </StationFrame>
  );
}
