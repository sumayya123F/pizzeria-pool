import { useRef, useState } from 'react';
import { darker, TubArt } from '../art';
import { BLEND_BAND, blendLevel, blendWord, pourLevel } from '../mechanics';
import { Dot, Gauge, HoldButton, StationFrame, finish, flavourOf, useFrame, type StationProps } from '../kit';

const mixColor = (a: string, b: string, k: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v * (1 - k) + y[i] * k).toString(16).padStart(2, '0')).join('');
};

/** Blender Bay: two scoops, milk to the line, syrup, blend until smooth (not thin!), then toppings. */
export function ShakeStation({ item, ctx, onDone }: StationProps<'shake'>) {
  const [flavour, setFlavour] = useState<string | null>(null);
  const [scoops, setScoops] = useState(0);
  const [milk, setMilk] = useState(0);
  const [syrup, setSyrup] = useState<string | null>(null);
  const [blend, setBlend] = useState(0);
  const [tops, setTops] = useState<string[]>([]);
  const [act, setAct] = useState<'milk' | 'blend' | null>(null);
  const t = useRef(0);
  const from = useRef(0);
  useFrame(!!act, (dt) => {
    t.current += dt;
    if (act === 'milk') setMilk(pourLevel(from.current, t.current, 0.35));
    else setBlend(from.current + blendLevel(t.current));
  });
  const poured = blend > 0.05;
  const addScoop = (f: string) => {
    if (poured || scoops >= 3 || (flavour && f !== flavour)) return;
    if (!ctx.tubs[f]) { ctx.needChurn?.(f); return; }
    if (!ctx.take(f)) return;
    setFlavour(f);
    setScoops((n) => n + 1);
    ctx.sfx('plop');
  };
  const fc = flavour ? flavourOf(ctx, flavour).color : '#FFFFFF';
  const sc = syrup ? ctx.menu.syrups.find((s) => s.id === syrup)?.color ?? fc : fc;
  const blended = mixColor(mixColor(fc, '#FFFFFF', 0.25), sc, syrup ? 0.3 : 0);
  const level = Math.min(1, milk * 0.8 + scoops * 0.12);
  const lumps = Math.max(0, 1 - blend / BLEND_BAND[0]);
  const stage = (
    <svg viewBox="0 0 300 300" className={'ic-svg' + (act === 'blend' ? ' ic-shake' : '')} role="img" aria-label={`Blender: ${scoops} scoops, ${blendWord(blend)}`}>
      {!poured ? (
        <g>
          <rect x="95" y="250" width="110" height="40" rx="12" fill="#7FB0C8" />
          <circle cx="150" cy="270" r="9" fill={act === 'blend' ? '#7BD394' : '#E8F1F8'} />
          <path d="M100 60h100l-12 190h-76z" fill="#EAF5FC" fillOpacity=".7" stroke="#9DB6CC" strokeWidth="3" />
          <clipPath id="ic-jug"><path d="M102 62h96l-12 186h-72z" /></clipPath>
          <g clipPath="url(#ic-jug)">
            <rect x="90" y={248 - level * 186} width="120" height="200" fill={milk > 0 ? mixColor('#F4F8FF', blended, blend > 0 ? 1 : 0.25) : 'none'} />
            {Array.from({ length: scoops }, (_, i) => <circle key={i} cx={130 + i * 22} cy={230 - i * 16 - (act === 'blend' ? 10 : 0)} r={22 * (0.4 + lumps * 0.6)} fill={fc} stroke={darker(fc, 0.85)} strokeWidth="2" />)}
          </g>
          <rect x="94" y="46" width="112" height="16" rx="6" fill="#9DB6CC" />
          <path d="M196 140h18" stroke="#E8475F" strokeWidth="3" />
          <text x="218" y="144" className="ic-svg-mini">milk line</text>
        </g>
      ) : (
        <g className="ic-pop-in">
          <path d="M100 70h100l-14 200h-72z" fill={blended} stroke={darker(blended, 0.75)} strokeWidth="3" />
          {blend > BLEND_BAND[1] && <path d="M104 90h92" stroke="#fff" strokeWidth="6" opacity=".5" />}
          {lumps > 0.05 && Array.from({ length: 6 }, (_, i) => <circle key={i} cx={120 + (i * 13) % 60} cy={110 + i * 24} r={6 * lumps + 2} fill={darker(fc, 0.9)} />)}
          {tops.includes('straw') && <path d="M170 80l24-70" stroke="#3F8FE0" strokeWidth="9" strokeLinecap="round" strokeDasharray="10 8" />}
          {tops.includes('cream') && [0, 1, 2].map((i) => <ellipse key={i} cx={150} cy={64 - i * 12} rx={46 - i * 12} ry="12" fill="#FFFDF7" stroke="#E9DCCB" strokeWidth="2" />)}
          {tops.includes('sprinkles') && Array.from({ length: 10 }, (_, i) => <rect key={i} x={118 + i * 7} y={52 - (i % 3) * 8} width="7" height="2.5" rx="1.2" fill={['#FF6FB0', '#7FC4F5', '#FFD23F', '#8EE0B5'][i % 4]} transform={`rotate(${i * 40} ${121 + i * 7} 53)`} />)}
          {tops.includes('wafer') && <rect x="118" y="20" width="12" height="46" rx="3" fill="#E9B872" stroke="#B9844C" strokeWidth="2" transform="rotate(-15 124 40)" />}
          {tops.includes('cherry') && <g><path d="M150 26q6-16 16-20" stroke="#3F8F46" strokeWidth="3" fill="none" /><circle cx="150" cy="32" r="10" fill="#D9233A" /></g>}
        </g>
      )}
    </svg>
  );
  return (
    <StationFrame title="Blender Bay" emoji="🥤" item={item} ctx={ctx} stage={stage}
      hint={scoops < 2 ? 'Tap a tub twice: two scoops in the blender.' : milk < 0.3 ? 'Hold to pour the milk up to the red line.' : !poured ? 'Add syrup if they asked, then hold Blend. Let go when it’s smooth: too long goes thin!' : 'Pop the toppings on, then Done.'}>
      {!poured && (
        <div className="ic-pick ic-tubs" role="group" aria-label="Tubs">
          {ctx.menu.flavours.map((f) => (
            <button key={f.id} type="button" className={'ic-tile' + (flavour === f.id ? ' on' : '') + (ctx.tubs[f.id] ? '' : ' empty')} disabled={!!flavour && flavour !== f.id} onClick={() => addScoop(f.id)}>
              <TubArt f={f} n={ctx.tubs[f.id] ?? 0} size={44} /><span className="ic-tile-n">{f.name}</span><span className="ic-tile-c">{ctx.tubs[f.id] ? `${ctx.tubs[f.id]} left` : 'Empty · churn'}</span>
            </button>
          ))}
        </div>
      )}
      {!poured && (
        <div className="ic-pick" role="group" aria-label="Syrup">
          <button type="button" className={'ic-tile' + (syrup === null ? ' on' : '')} aria-pressed={syrup === null} onClick={() => setSyrup(null)}><Dot color="#EEEEEE" /><span className="ic-tile-n">No syrup</span></button>
          {ctx.menu.syrups.map((s) => <button key={s.id} type="button" className={'ic-tile' + (syrup === s.id ? ' on' : '')} aria-pressed={syrup === s.id} onClick={() => { setSyrup(s.id); ctx.sfx('pour'); }}><Dot color={s.color} /><span className="ic-tile-n">{s.name}</span></button>)}
        </div>
      )}
      {!poured && <Gauge value={milk} band={[0.55, 0.75]} labels={['empty', 'to the line', 'too much']} max={1.1} />}
      <Gauge value={blend} band={BLEND_BAND} labels={['lumpy', 'smooth', 'thin']} max={1.2} />
      {poured && (
        <div className="ic-pick" role="group" aria-label="Toppings">
          {ctx.menu.shakeTops.map((s) => <button key={s.id} type="button" className={'ic-tile' + (tops.includes(s.id) ? ' on' : '')} aria-pressed={tops.includes(s.id)} onClick={() => { setTops((x) => (x.includes(s.id) ? x.filter((y) => y !== s.id) : [...x, s.id])); ctx.sfx('pop'); }}><Dot color={s.color} /><span className="ic-tile-n">{s.name}</span></button>)}
        </div>
      )}
      <div className="ic-row">
        {!poured && <HoldButton label="Hold to pour milk" heldLabel="Glug glug…" disabled={!scoops || blend > 0} onHold={(h) => { if (h) { from.current = milk; t.current = 0; ctx.sfx('pour'); } setAct(h ? 'milk' : null); }} />}
        <HoldButton label={poured ? 'Blend a bit more' : 'Hold to blend'} heldLabel="Whirrrr…" disabled={scoops < 1 || milk < 0.2 || tops.length > 0} onHold={(h) => { if (h) { from.current = blend; t.current = 0; } ctx.hum(h, 90); setAct(h ? 'blend' : null); }} />
        <button type="button" className="ic-btn go" disabled={!poured || !!act} onClick={() => onDone(finish(ctx, item, { kind: 'shake', flavour, scoops, milk, syrup, blend, tops }))}>Done ✓</button>
      </div>
    </StationFrame>
  );
}
