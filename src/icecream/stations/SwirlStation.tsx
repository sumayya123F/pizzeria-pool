import { useRef, useState } from 'react';
import { darker, Vessel as VesselArt } from '../art';
import { SOFT_BY } from '../data';
import { swirlNeat, swirlStart, swirlStep, type SwirlState } from '../mechanics';
import { Dot, Pick, StationFrame, finish, useFrame, type StationProps } from '../kit';

/**
 * Swirl Tap: press on the machine to pull the lever and move round in circles to turn the cone.
 * Turning in time with the flow lays neat rings; too slow piles it up, too fast stretches it thin.
 */
export function SwirlStation({ item, ctx, onDone }: StationProps<'swirl'>) {
  const [mix, setMix] = useState<string | null>(null);
  const [vessel, setVessel] = useState<'cone' | 'cup' | null>(null);
  const [sw, setSw] = useState<SwirlState>(swirlStart);
  const [pulling, setPulling] = useState(false);
  const [spin, setSpin] = useState(0);
  const turn = useRef(0);
  const last = useRef<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const ready = !!mix && !!vessel;

  useFrame(pulling, (dt) => {
    const d = turn.current;
    turn.current = 0;
    setSw((s) => swirlStep(s, dt, d));
  });
  const angleAt = (x: number, y: number) => {
    const r = svg.current!.getBoundingClientRect();
    return Math.atan2(y - (r.top + r.height * 0.55), x - (r.left + r.width / 2));
  };
  const down = (e: React.PointerEvent) => {
    if (!ready || sw.flow >= 6.5) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    last.current = angleAt(e.clientX, e.clientY);
    setPulling(true);
    ctx.hum(true, 140);
  };
  const move = (e: React.PointerEvent) => {
    if (!pulling || last.current === null) return;
    const a = angleAt(e.clientX, e.clientY);
    let d = a - last.current;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    last.current = a;
    turn.current += d / (Math.PI * 2);
    setSpin((s) => s + (d * 180) / Math.PI);
  };
  const up = () => { if (pulling) { setPulling(false); ctx.hum(false); last.current = null; } };
  const key = (e: React.KeyboardEvent) => {
    if (!ready) return;
    if (e.key === ' ' && !e.repeat) { e.preventDefault(); setPulling(true); ctx.hum(true, 140); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turn.current += (e.key === 'ArrowRight' ? 1 : -1) / 8; setSpin((s) => s + 45); }
  };
  const keyUp = (e: React.KeyboardEvent) => { if (e.key === ' ') up(); };

  const color = mix ? SOFT_BY[mix]?.color ?? '#FFF6DC' : '#FFF6DC';
  const full = Math.floor(sw.flow);
  const baseY = vessel === 'cup' ? 222 : 200;
  const rings = Array.from({ length: full + (sw.flow % 1 > 0.05 ? 1 : 0) }, (_, i) => {
    const part = i < full ? 1 : sw.flow % 1;
    const w = 46 * (1 - i * 0.14) * (0.5 + part * 0.5);
    const off = (sw.wob[i] ?? 0) * 26;
    const y = baseY - 8 - i * 17;
    const c = mix === 'twist' ? (i % 2 ? '#8A5233' : '#FFF6DC') : color;
    return <ellipse key={i} cx={150 + off} cy={y} rx={Math.max(6, w)} ry={11} fill={c} stroke={darker(c, 0.82)} strokeWidth="2.5" />;
  });
  const topY = baseY - 8 - Math.max(0, Math.ceil(sw.flow) - 1) * 17;
  const stage = (
    <svg ref={svg} viewBox="0 0 300 300" className={'ic-svg ic-grab' + (pulling ? ' on' : '')} role="img" aria-label={`Soft serve swirl, ${sw.flow.toFixed(1)} turns high`}
      tabIndex={0} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={key} onKeyUp={keyUp}>
      <rect x="110" y="0" width="80" height="44" rx="12" fill="#BFE3F2" stroke="#7FB0C8" strokeWidth="3" />
      <rect x="138" y="40" width="24" height="18" rx="5" fill="#9DB6CC" />
      <path d={pulling ? 'M186 18l40 18' : 'M186 18l40-16'} stroke="#E8475F" strokeWidth="8" strokeLinecap="round" />
      {pulling && <rect x="144" y="58" width="12" height={Math.max(0, topY - 66)} fill={color} opacity=".9" />}
      <circle cx="150" cy="170" r="118" fill="none" stroke="currentColor" strokeOpacity=".12" strokeWidth="2" strokeDasharray="6 10" transform={`rotate(${spin} 150 170)`} />
      {vessel && <g transform={`rotate(${Math.sin((spin * Math.PI) / 180) * 3} 150 ${baseY})`}>
        {vessel === 'cup' ? <>{rings}<VesselArt x={150} y={baseY} w={96} kind="cup" /></> : <><VesselArt x={150} y={baseY} w={68} kind="cone" />{rings}</>}
        {sw.flow > 0.5 && !pulling && <path d={`M150 ${topY - 26}q-10 8 0 14q8 4 0 10`} fill={mix === 'twist' ? '#8A5233' : color} stroke={darker(color, 0.8)} strokeWidth="2" />}
      </g>}
      {!vessel && <text x="150" y="190" textAnchor="middle" className="ic-svg-note">Pick a mix and a cone</text>}
      {ready && !sw.flow && !pulling && <text x="150" y="285" textAnchor="middle" className="ic-svg-note">Press here and go round ↻</text>}
    </svg>
  );
  const neat = swirlNeat(sw);
  return (
    <StationFrame title="Swirl Tap" emoji="🍦" item={item} ctx={ctx} stage={stage}
      hint={ready ? 'Press and hold on the machine, then move round in circles to turn the cone. One ring per circle. (Keyboard: hold Space, tap ← →.)' : 'Pick the mix and a cone or cup.'}>
      <Pick label="Mix" list={ctx.menu.soft} value={mix} onPick={(m) => { if (!sw.flow) { setMix(m); ctx.sfx('pop'); } }} render={(m) => <Dot color={m.color} />} />
      <Pick label="Cone or cup" list={[{ id: 'cone', name: 'Cone' }, { id: 'cup', name: 'Cup' }]} value={vessel} onPick={(v) => { if (!sw.flow) { setVessel(v as 'cone' | 'cup'); ctx.sfx('pop'); } }} />
      <p className="ic-readout" aria-live="polite">Height <strong>{sw.flow.toFixed(1)}</strong> turns · Neat <strong>{Math.round(neat * 100)}%</strong>
        {pulling && <span className={'ic-pace' + (Math.abs(sw.bal) > 0.2 ? ' bad' : '')}>{sw.bal < -0.2 ? 'Turn faster!' : sw.bal > 0.2 ? 'Slow down!' : 'Nice rhythm!'}</span>}</p>
      <div className="ic-row">
        <button type="button" className="ic-btn alt" disabled={!sw.flow} onClick={() => { setSw(swirlStart()); ctx.sfx('whoosh'); }}>↶ Start again</button>
        <button type="button" className="ic-btn go" disabled={!ready || sw.flow < 0.5 || pulling} onClick={() => onDone(finish(ctx, item, { kind: 'swirl', mix: mix!, vessel: vessel!, flow: sw.flow, neat }))}>Done ✓</button>
      </div>
    </StationFrame>
  );
}
