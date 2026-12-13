import { useRef, useState } from 'react';
import { BitShapeIcon, Scoop, TubArt } from '../art';
import { CREAM_BAND, creamLevel } from '../mechanics';
import type { SundaeLayer } from '../orders';
import { Dot, Gauge, HoldButton, StationFrame, finish, flavourOf, useFrame, type StationCtx, type StationProps } from '../kit';

const colorOf = (ctx: StationCtx, l: SundaeLayer) => (l.t === 'scoop' ? flavourOf(ctx, l.id).color : l.t === 'sauce' ? ctx.menu.sauces.find((s) => s.id === l.id)?.color : ctx.menu.crunch.find((s) => s.id === l.id)?.color) ?? '#ccc';

/** Sundae Glass: layer scoops, sauces and crunch in order, squirt the cream, drop the cherry. */
export function SundaeStation({ item, ctx, onDone }: StationProps<'sundae'>) {
  const split = item.style === 'split';
  const [banana, setBanana] = useState(false);
  const [layers, setLayers] = useState<SundaeLayer[]>([]);
  const [cream, setCream] = useState(0);
  const [squirt, setSquirt] = useState(false);
  const [cherry, setCherry] = useState(false);
  const [tab, setTab] = useState<'scoop' | 'sauce' | 'crunch'>('scoop');
  const base = useRef(0);
  const t = useRef(0);
  useFrame(squirt, (dt) => { t.current += dt; setCream(Math.min(1.3, base.current + creamLevel(t.current))); });

  const add = (l: SundaeLayer) => {
    if (cream > 0 || cherry || layers.length >= 6) return;
    if (l.t === 'scoop') {
      if (!ctx.tubs[l.id]) { ctx.needChurn?.(l.id); return; }
      if (!ctx.take(l.id)) return;
      ctx.sfx('plop');
    } else ctx.sfx(l.t === 'sauce' ? 'pour' : 'pop');
    setLayers((x) => [...x, l]);
  };
  // the glass: layers fill upward from the bottom
  const glass = split ? (
    <g>
      <path d="M30 210q120 60 240 0l-10-14H40z" fill="#DDEFFB" stroke="#9DB6CC" strokeWidth="3" opacity=".95" />
      {banana && <><path d="M44 200q106-40 212 0q-106-22-212 0z" fill="#FFE27A" stroke="#D9B340" strokeWidth="2.5" /><path d="M48 206q102 26 204 0" stroke="#D9B340" strokeWidth="2.5" fill="#FFE89A" /></>}
      {layers.filter((l) => l.t === 'scoop').map((l, i) => <Scoop key={i} x={95 + i * 55} y={168} r={30} f={flavourOf(ctx, l.id)} seed={i + 2} />)}
      {layers.map((l, i) => l.t === 'sauce' ? <path key={'s' + i} d={`M70 ${150 + i * 3}q20 18 40 0t40 0t40 0t40 0`} stroke={colorOf(ctx, l)} strokeWidth="8" fill="none" strokeLinecap="round" /> : null)}
      {layers.map((l, i) => l.t === 'crunch' ? <g key={'c' + i}>{Array.from({ length: 14 }, (_, k) => <BitShapeIcon key={k} shape="sprinkle" color={k % 3 ? colorOf(ctx, l) : '#7FC4F5'} x={75 + k * 11} y={140 + (k % 3) * 9} s={3} rot={k * 47} />)}</g> : null)}
    </g>
  ) : (
    <g>
      <path d="M85 70h130q-6 92-50 120v40h-30v-40q-44-28-50-120z" fill="#EAF5FC" stroke="#9DB6CC" strokeWidth="3" />
      <ellipse cx="150" cy="262" rx="52" ry="10" fill="#EAF5FC" stroke="#9DB6CC" strokeWidth="3" />
      <rect x="140" y="226" width="20" height="36" fill="#EAF5FC" stroke="#9DB6CC" strokeWidth="3" />
      <clipPath id="ic-glass"><path d="M88 72h124q-6 90-49 116h-26q-43-26-49-116z" /></clipPath>
      <g clipPath="url(#ic-glass)">
        {layers.map((l, i) => {
          const y = 190 - (i + 1) * 26;
          return l.t === 'scoop' ? <Scoop key={i} x={150} y={y + 12} r={34} f={flavourOf(ctx, l.id)} seed={i + 1} />
            : l.t === 'sauce' ? <path key={i} d={`M80 ${y + 18}q17 -10 35 0t35 0t35 0t35 0v10H80z`} fill={colorOf(ctx, l)} />
            : <g key={i}>{Array.from({ length: 16 }, (_, k) => <BitShapeIcon key={k} shape={l.id === 'nuts' ? 'nut' : 'sprinkle'} color={l.id === 'sprinkles' ? ['#FF6FB0', '#7FC4F5', '#FFD23F', '#8EE0B5'][k % 4] : colorOf(ctx, l)} x={92 + k * 8} y={y + 16 + (k % 3) * 6} s={3.2} rot={k * 37} />)}</g>;
        })}
      </g>
      <path d="M96 80v70" stroke="#fff" strokeWidth="6" opacity=".5" strokeLinecap="round" />
    </g>
  );
  const topY = split ? 136 : Math.min(70, 190 - layers.length * 26);
  const stage = (
    <svg viewBox="0 0 300 300" className="ic-svg" role="img" aria-label={`${split ? 'Banana split' : 'Sundae'} with ${layers.length} layers`}>
      {glass}
      {cream > 0.02 && <g className="ic-cream">{Array.from({ length: Math.max(1, Math.round(cream * 5)) }, (_, i) => <ellipse key={i} cx={150 + (i % 2 ? 6 : -6)} cy={topY - 6 - i * 11} rx={Math.max(8, 40 - i * 7) * (split ? 1.2 : 1)} ry="12" fill="#FFFDF7" stroke="#E9DCCB" strokeWidth="2" />)}</g>}
      {cherry && <g className="ic-drop-in"><path d={`M150 ${topY - 16 - Math.round(cream * 5) * 11}q6-18 18-22`} stroke="#3F8F46" strokeWidth="3" fill="none" /><circle cx="150" cy={topY - 8 - Math.round(cream * 5) * 11} r="11" fill="#D9233A" /><circle cx="146" cy={topY - 12 - Math.round(cream * 5) * 11} r="3" fill="#fff" opacity=".6" /></g>}
    </svg>
  );
  const step = split && !banana ? 'banana' : cherry ? 'done' : cream > 0 ? 'cream' : 'layers';
  return (
    <StationFrame title="Sundae Glass" emoji="🍧" item={item} ctx={ctx} stage={stage} step={split ? 'banana split' : undefined}
      hint={step === 'banana' ? 'A banana split starts with the banana!' : step === 'layers' ? 'Add the layers in order, bottom first. Then the cream and the cherry.' : 'Hold to squirt cream: stop in the green. Then drop the cherry.'}>
      {split && <button type="button" className={'ic-btn ' + (banana ? 'alt' : 'go')} disabled={banana} onClick={() => { setBanana(true); ctx.sfx('chop'); }}>🍌 {banana ? 'Banana in!' : 'Split the banana'}</button>}
      <div className="ic-tabs" role="group" aria-label="Layer type">
        {(['scoop', 'sauce', 'crunch'] as const).map((k) => <button key={k} type="button" className={'ic-tab' + (tab === k ? ' on' : '')} aria-pressed={tab === k} onClick={() => setTab(k)}>{k === 'scoop' ? 'Scoops' : k === 'sauce' ? 'Sauces' : 'Crunch'}</button>)}
      </div>
      <div className="ic-pick ic-tubs" role="group" aria-label="Add a layer">
        {tab === 'scoop' && ctx.menu.flavours.map((f) => (
          <button key={f.id} type="button" className={'ic-tile' + (ctx.tubs[f.id] ? '' : ' empty')} disabled={cream > 0} onClick={() => add({ t: 'scoop', id: f.id })}>
            <TubArt f={f} n={ctx.tubs[f.id] ?? 0} size={44} /><span className="ic-tile-n">{f.name}</span><span className="ic-tile-c">{ctx.tubs[f.id] ? `${ctx.tubs[f.id]} left` : 'Empty · churn'}</span>
          </button>
        ))}
        {tab === 'sauce' && ctx.menu.sauces.map((s) => <button key={s.id} type="button" className="ic-tile" disabled={cream > 0} onClick={() => add({ t: 'sauce', id: s.id })}><Dot color={s.color} /><span className="ic-tile-n">{s.name} sauce</span></button>)}
        {tab === 'crunch' && ctx.menu.crunch.map((s) => <button key={s.id} type="button" className="ic-tile" disabled={cream > 0} onClick={() => add({ t: 'crunch', id: s.id })}><Dot color={s.color} /><span className="ic-tile-n">{s.name}</span></button>)}
      </div>
      <Gauge value={cream} band={CREAM_BAND} labels={['no cream', 'fluffy', 'mountain']} max={1.3} />
      <div className="ic-row">
        <HoldButton label="Hold to squirt cream" heldLabel="Pssssht…" disabled={!layers.length || cherry} onHold={(h) => { if (h) { base.current = cream; t.current = 0; ctx.sfx('whoosh'); } setSquirt(h); }} />
        <button type="button" className="ic-btn" disabled={!layers.length || cherry} onClick={() => { setCherry(true); ctx.sfx('pop'); }}>🍒 Cherry on top</button>
        <button type="button" className="ic-btn alt" disabled={!layers.length && !banana} onClick={() => { setLayers([]); setCream(0); setCherry(false); setBanana(false); ctx.sfx('whoosh'); }}>↶ New glass</button>
        <button type="button" className="ic-btn go" disabled={!layers.length || squirt} onClick={() => onDone(finish(ctx, item, { kind: 'sundae', style: item.style, banana, layers, cream, cherry }))}>Done ✓</button>
      </div>
    </StationFrame>
  );
}
