import { useRef, useState } from 'react';
import { darker } from '../art';
import { DIP_BAND, dipStep, dipWord, rollStep } from '../mechanics';
import { Dot, Gauge, HoldButton, Pick, StationFrame, finish, useFrame, type StationProps } from '../kit';

/** Dip & Roll: hold to lower the cone into the shell (stop at the line), then drag it through the crunchy bits. */
export function DipStation({ item, ctx, onDone }: StationProps<'dip'>) {
  const [mix, setMix] = useState<string | null>(null);
  const [shell, setShell] = useState<string | null>(null);
  const [depth, setDepth] = useState(0);
  const [down, setDown] = useState(false);
  const [dipped, setDipped] = useState(false);
  const [coat, setCoat] = useState<string | null>(null);
  const [cover, setCover] = useState(0);
  const [rx, setRx] = useState(0);
  const lastX = useRef<number | null>(null);
  const stageRef = useRef<SVGSVGElement>(null);
  useFrame(down, (dt) => setDepth((d) => dipStep(d, dt)));
  const sc = shell ? ctx.menu.shells.find((s) => s.id === shell)?.color ?? '#4A2A18' : '#4A2A18';
  const mc = mix ? ctx.menu.soft.find((s) => s.id === mix)?.color ?? '#FFF6DC' : '#FFF6DC';
  const cc = coat ? ctx.menu.crunch.find((s) => s.id === coat)?.color ?? '#FF6FB0' : '#FF6FB0';
  const lower = down ? depth : 0;
  const rolling = dipped && !!coat;
  const ready = !!mix && !!shell;

  const drag = (e: React.PointerEvent) => {
    if (!rolling || lastX.current === null) return;
    const dx = e.clientX - lastX.current;
    lastX.current = e.clientX;
    const w = stageRef.current?.getBoundingClientRect().width ?? 300;
    setCover((c) => rollStep(c, dx, w));
    setRx((x) => Math.max(-60, Math.min(60, x + (dx * 300) / w)));
  };
  // the cone, upside down over the pot while dipping; upright on the tray while rolling
  const cone = (
    <g>
      <path d="M-26 0L0 70 26 0Z" fill="#E9B872" stroke="#B9844C" strokeWidth="2.5" strokeLinejoin="round" />
      {[0, 1, 2].map((i) => <ellipse key={i} cx="0" cy={-10 - i * 15} rx={30 - i * 7} ry="10" fill={mc} stroke={darker(mc, 0.85)} strokeWidth="2" />)}
      <clipPath id="ic-dipclip"><path d="M-26 0L0 70 26 0Z" />{[0, 1, 2].map((i) => <ellipse key={i} cx="0" cy={-10 - i * 15} rx={31 - i * 7} ry="11" />)}</clipPath>
      {(dipped || down) && <g clipPath="url(#ic-dipclip)"><rect x="-40" y="-75" width="80" height={Math.max(0, (dipped ? depth : lower) * 100)} fill={sc} /></g>}
      {coat && Array.from({ length: Math.round(cover * 22) }, (_, i) => <rect key={i} x={-26 + ((i * 17) % 52)} y={-66 + ((i * 11) % 40)} width="7" height="2.6" rx="1.3" fill={coat === 'sprinkles' ? ['#FF6FB0', '#7FC4F5', '#FFD23F', '#8EE0B5'][i % 4] : cc} transform={`rotate(${i * 53} ${-22 + ((i * 17) % 52)} ${-65 + ((i * 11) % 40)})`} />)}
    </g>
  );
  const stage = (
    <svg ref={stageRef} viewBox="0 0 300 300" className={'ic-svg' + (rolling ? ' ic-grab' : '')} role="img" aria-label={`Dip: ${dipWord(depth)}, ${Math.round(cover * 100)}% rolled`}
      onPointerDown={(e) => { if (rolling) { (e.currentTarget as Element).setPointerCapture?.(e.pointerId); lastX.current = e.clientX; } }} onPointerMove={drag} onPointerUp={() => { lastX.current = null; }}>
      {!dipped ? (
        <g>
          <path d="M60 200h180l-14 86H74z" fill="#9DB6CC" stroke="#6F8FA8" strokeWidth="3" />
          <ellipse cx="150" cy="200" rx="90" ry="18" fill={sc} />
          <path d={`M60 ${200 - DIP_BAND[1] * 0}`} />
          <g transform={`translate(150 ${125 + lower * 100}) rotate(180)`}>{cone}</g>
          <ellipse cx="150" cy="200" rx="90" ry="18" fill={sc} opacity=".55" />
          {down && <text x="150" y="30" textAnchor="middle" className={'ic-svg-tag' + (depth >= DIP_BAND[0] && depth <= DIP_BAND[1] ? ' good' : '')}>{dipWord(depth)}</text>}
        </g>
      ) : (
        <g>
          <rect x="30" y="240" width="240" height="40" rx="14" fill={coat ? darker(cc, 0.95) : '#E8F1F8'} opacity=".5" />
          {coat && Array.from({ length: 30 }, (_, i) => <rect key={i} x={36 + (i * 37) % 228} y={248 + (i * 7) % 24} width="8" height="3" rx="1.5" fill={coat === 'sprinkles' ? ['#FF6FB0', '#7FC4F5', '#FFD23F', '#8EE0B5'][i % 4] : cc} transform={`rotate(${i * 29} ${40 + (i * 37) % 228} ${249 + (i * 7) % 24})`} />)}
          <g transform={`translate(${150 + rx} 160) rotate(${rx * 0.5})`}>{cone}</g>
          {rolling && cover < 0.8 && <text x="150" y="40" textAnchor="middle" className="ic-svg-note">Drag it side to side ↔</text>}
        </g>
      )}
    </svg>
  );
  return (
    <StationFrame title="Dip & Roll" emoji="🍫" item={item} ctx={ctx} stage={stage}
      hint={!ready ? 'Pick the soft serve and the shell.' : !dipped ? 'Hold to dip. Let go in the green: cover the ice cream, not the cone.' : coat ? 'Drag the cone side to side through the bits, or tap Roll.' : 'Roll it in something if they asked, or tap Done.'}>
      {!dipped && <Pick label="Soft serve" list={ctx.menu.soft} value={mix} onPick={(m) => { setMix(m); ctx.sfx('pop'); }} render={(m) => <Dot color={m.color} />} />}
      {!dipped && <Pick label="Shell" list={ctx.menu.shells} value={shell} onPick={(s) => { setShell(s); ctx.sfx('pop'); }} render={(s) => <Dot color={s.color} />} />}
      {!dipped && <Gauge value={depth} band={DIP_BAND} labels={['not yet', 'just right', 'too deep']} max={1} />}
      {dipped && <Pick label="Roll in" list={ctx.menu.crunch} value={coat} onPick={(c) => { if (!cover) { setCoat(c); ctx.sfx('pop'); } }} render={(c) => <Dot color={c.color} />} />}
      {dipped && coat && <Gauge value={cover} band={[0.8, 1]} labels={['bare', '', 'covered']} max={1} />}
      <div className="ic-row">
        {!dipped && <HoldButton label="Hold to dip" heldLabel="Dipping… let go!" disabled={!ready} onHold={(h) => { setDown(h); if (h) { setDepth(0); ctx.sfx('plop'); } else { setDipped(true); ctx.sfx('pop'); } }} />}
        {rolling && <button type="button" className="ic-btn" onClick={() => { setCover((c) => Math.min(1, c + 0.2)); setRx((x) => (x > 0 ? -30 : 30)); ctx.sfx('tap'); }}>↔ Roll</button>}
        {dipped && <button type="button" className="ic-btn alt" onClick={() => { setDipped(false); setDepth(0); setCoat(null); setCover(0); ctx.sfx('whoosh'); }}>↶ New cone</button>}
        <button type="button" className="ic-btn go" disabled={!dipped} onClick={() => onDone(finish(ctx, item, { kind: 'dip', mix: mix!, shell, depth, coat, cover }))}>Done ✓</button>
      </div>
    </StationFrame>
  );
}
