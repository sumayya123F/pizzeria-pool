import { useRef, useState } from 'react';
import { Scoop, TubArt } from '../art';
import { AMOUNT_BANDS, drizzleShape, type Drip } from '../mechanics';
import { Dot, Pick, StationFrame, finish, flavourOf, useFrame, type StationProps } from '../kit';

const SPIN = 150; // degrees a second
const R = 108;

/**
 * Sauce Spinner: a scoop sits in a dish on a turntable. Press on the dish to drizzle while it spins.
 * Stay still for rings, slide in or out for a spiral, wiggle in and out for a zig-zag.
 */
export function SauceStation({ item, ctx, onDone }: StationProps<'sauce'>) {
  const [flavour, setFlavour] = useState<string | null>(null);
  const [sauce, setSauce] = useState<string | null>(null);
  const [rot, setRot] = useState(0);
  const [pour, setPour] = useState(false);
  const [drips, setDrips] = useState<Drip[]>([]);
  const [trail, setTrail] = useState<{ a: number; r: number }[][]>([]);
  const [nozzle, setNozzle] = useState<{ a: number; r: number } | null>(null);
  const rotRef = useRef(0);
  const nz = useRef<{ a: number; r: number }>({ a: -Math.PI / 2, r: 0.5 });
  const pourT = useRef(0);
  const svg = useRef<SVGSVGElement>(null);
  const color = sauce ? ctx.menu.sauces.find((s) => s.id === sauce)?.color ?? '#5A3220' : '#5A3220';

  useFrame(!!flavour, (dt) => {
    rotRef.current = (rotRef.current + dt * SPIN) % 360;
    setRot(rotRef.current);
    if (!pour) return;
    pourT.current += dt;
    const { a, r } = nz.current;
    const local = a - (rotRef.current * Math.PI) / 180;
    setDrips((d) => [...d, { r, t: pourT.current }]);
    setTrail((tr) => {
      const out = tr.slice();
      out[out.length - 1] = [...(out[out.length - 1] ?? []), { a: local, r }];
      return out;
    });
  });
  const at = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * 300 - 150;
    const y = ((e.clientY - b.top) / b.height) * 300 - 150;
    nz.current = { a: Math.atan2(y, x), r: Math.min(1, Math.hypot(x, y) / R) };
    setNozzle(nz.current);
  };
  const down = (e: React.PointerEvent) => {
    if (!flavour || !sauce) return;
    e.preventDefault();
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    at(e);
    setPour(true);
    setTrail((t) => [...t, []]);
    ctx.sfx('pour');
  };
  const up = () => setPour(false);
  const key = (e: React.KeyboardEvent) => {
    if (!flavour || !sauce) return;
    if (e.key === ' ' && !e.repeat) { e.preventDefault(); setPour(true); setTrail((t) => [...t, []]); }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); nz.current = { a: -Math.PI / 2, r: Math.max(0, Math.min(1, nz.current.r + (e.key === 'ArrowUp' ? 0.1 : -0.1))) }; setNozzle(nz.current); }
  };
  const pickTub = (f: string) => {
    if (flavour) return;
    if (!ctx.tubs[f]) { ctx.needChurn?.(f); return; }
    if (!ctx.take(f)) return;
    setFlavour(f);
    ctx.sfx('plop');
  };
  const secs = drips.length ? drips[drips.length - 1].t : 0;
  const shape = drizzleShape(drips);
  const pt = (p: { a: number; r: number }) => `${(Math.cos(p.a) * p.r * R).toFixed(1)},${(Math.sin(p.a) * p.r * R).toFixed(1)}`;
  const stage = (
    <svg ref={svg} viewBox="0 0 300 300" className={'ic-svg ic-grab' + (pour ? ' on' : '')} role="img" aria-label={`Spinning dish, ${shape === 'blob' ? 'no pattern yet' : shape}`}
      tabIndex={0} onPointerDown={down} onPointerMove={(e) => { if (flavour) at(e); }} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onKeyDown={key} onKeyUp={(e) => { if (e.key === ' ') up(); }}>
      <circle cx="150" cy="150" r="140" fill="#9DB6CC" opacity=".35" />
      <g transform={`translate(150 150) rotate(${rot})`}>
        <circle r="128" fill="#E8F1F8" stroke="#9DB6CC" strokeWidth="4" />
        {[0, 60, 120, 180, 240, 300].map((d) => <circle key={d} cx={Math.cos((d * Math.PI) / 180) * 118} cy={Math.sin((d * Math.PI) / 180) * 118} r="4" fill="#BFE3F2" />)}
        <circle r={R + 6} fill="#fff" stroke="#CFE0EE" strokeWidth="3" />
        {flavour && <Scoop x={0} y={-10} r={88} f={flavourOf(ctx, flavour)} seed={4} squash={1.05} />}
        {trail.map((seg, i) => seg.length > 1 && <polyline key={i} points={seg.map(pt).join(' ')} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />)}
      </g>
      {nozzle && sauce && (
        <g transform={`translate(${150 + Math.cos(nozzle.a) * nozzle.r * R} ${150 + Math.sin(nozzle.a) * nozzle.r * R})`}>
          <path d="M-9-40h18l-4 34h-10z" fill={color} stroke="rgba(0,0,0,.3)" strokeWidth="2" />
          {pour && <circle r="7" fill={color} className="ic-drop" />}
        </g>
      )}
      {!flavour && <text x="150" y="155" textAnchor="middle" className="ic-svg-note">Put a scoop in the dish</text>}
    </svg>
  );
  const max = AMOUNT_BANDS.lots[1];
  return (
    <StationFrame title="Sauce Spinner" emoji="🌀" item={item} ctx={ctx} stage={stage}
      hint={!flavour ? 'Tap a tub to put a scoop in the dish.' : !sauce ? 'Pick a sauce bottle.' : 'Press on the dish to drizzle. Stay still: rings. Slide out slowly: spiral. Wiggle in and out: zig-zag.'}>
      {!flavour ? (
        <div className="ic-pick ic-tubs" role="group" aria-label="Tubs">
          {ctx.menu.flavours.map((f) => (
            <button key={f.id} type="button" className={'ic-tile' + (ctx.tubs[f.id] ? '' : ' empty')} onClick={() => pickTub(f.id)}>
              <TubArt f={f} n={ctx.tubs[f.id] ?? 0} size={48} />
              <span className="ic-tile-n">{f.name}</span>
              <span className="ic-tile-c">{ctx.tubs[f.id] ? `${ctx.tubs[f.id]} left` : 'Empty · churn'}</span>
            </button>
          ))}
        </div>
      ) : (
        <Pick label="Sauce" list={ctx.menu.sauces} value={sauce} onPick={(s) => { if (!drips.length) { setSauce(s); ctx.sfx('pop'); } }} render={(s) => <Dot color={s.color} />} />
      )}
      <div className="ic-amount" aria-label={`Sauce: ${secs.toFixed(1)} seconds`}>
        <span style={{ width: `${Math.min(100, (secs / max) * 100)}%`, background: color }} />
        <i style={{ left: `${(AMOUNT_BANDS.light[0] / max) * 100}%`, width: `${((AMOUNT_BANDS.light[1] - AMOUNT_BANDS.light[0]) / max) * 100}%` }}>a little</i>
        <i style={{ left: `${(AMOUNT_BANDS.lots[0] / max) * 100}%`, width: `${((AMOUNT_BANDS.lots[1] - AMOUNT_BANDS.lots[0]) / max) * 100}%` }}>lots</i>
      </div>
      <p className="ic-readout" aria-live="polite">Pattern so far: <strong>{shape === 'blob' ? '…' : shape === 'zigzag' ? 'zig-zag' : shape}</strong></p>
      <div className="ic-row">
        <button type="button" className="ic-btn alt" disabled={!drips.length} onClick={() => { setDrips([]); setTrail([]); pourT.current = 0; ctx.sfx('whoosh'); }}>↶ Wipe the sauce</button>
        <button type="button" className="ic-btn go" disabled={!flavour || !drips.length || pour} onClick={() => onDone(finish(ctx, item, { kind: 'sauce', flavour: flavour!, sauce, drips }))}>Done ✓</button>
      </div>
    </StationFrame>
  );
}
