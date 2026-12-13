import { useRef, useState } from 'react';
import { STICK_BAND, freezeLevel, stickWord } from '../mechanics';
import { Dot, Gauge, HoldButton, Pick, StationFrame, finish, useFrame, type StationProps } from '../kit';

/** Lolly Moulds: pour juice stripes (hold to pour), freeze, push the stick in when it's half frozen, pop it out. */
export function LollyStation({ item, ctx, onDone }: StationProps<'lolly'>) {
  const [juice, setJuice] = useState<string | null>(null);
  const [stripes, setStripes] = useState<{ j: string; to: number }[]>([]);
  const [pouring, setPouring] = useState(false);
  const [frost, setFrost] = useState<number | null>(null);
  const [stick, setStick] = useState<number | null>(null);
  const [popped, setPopped] = useState(false);
  const t = useRef(0);
  const level = stripes.length ? stripes[stripes.length - 1].to : 0;
  useFrame(pouring, (dt) => setStripes((s) => {
    const last = s[s.length - 1];
    return [...s.slice(0, -1), { ...last, to: Math.min(1.05, last.to + dt * 0.3) }];
  }));
  useFrame(frost !== null && frost < 1, (dt) => { t.current += dt; setFrost(freezeLevel(t.current)); if (freezeLevel(t.current) >= 1) ctx.sfx('ding'); });
  const color = (j: string) => ctx.menu.juices.find((x) => x.id === j)?.color ?? '#FFA53B';
  // the mould: a rounded lolly shape, tip at the bottom
  const top = 50, bot = 250, H = bot - top;
  const stage = (
    <svg viewBox="0 0 300 300" className="ic-svg" role="img" aria-label={`Lolly mould with ${stripes.length} stripes`}>
      <clipPath id="ic-lolly"><rect x="100" y={top} width="100" height={H} rx="44" /></clipPath>
      <g className={popped ? 'ic-pop-out' : ''}>
        {!popped && <rect x="92" y={top - 8} width="116" height={H + 16} rx="52" fill="#BFE3F2" stroke="#7FB0C8" strokeWidth="3" />}
        <g clipPath="url(#ic-lolly)">
          {!popped && <rect x="100" y={top} width="100" height={H} fill="#E8F6FD" />}
          {stripes.map((s, i) => {
            const from = i ? stripes[i - 1].to : 0;
            return <rect key={i} x="100" y={bot - Math.min(1, s.to) * H} width="100" height={Math.max(0, (Math.min(1, s.to) - from) * H) + 1} fill={color(s.j)} />;
          })}
          {frost !== null && <rect x="100" y={top} width="100" height={H} fill="#fff" opacity={frost * 0.3} />}
          <rect x="112" y={top + 10} width="12" height={H - 30} rx="6" fill="#fff" opacity=".35" />
        </g>
        {stick !== null && <rect x="140" y={top - 70 + (stick < STICK_BAND[0] ? 0 : stick > STICK_BAND[1] ? -30 : 20)} width="20" height="110" rx="8" fill="#E9C48A" stroke="#B9844C" strokeWidth="2" transform={stick < STICK_BAND[0] ? `rotate(-25 150 ${top})` : undefined} />}
      </g>
      {!popped && [1, 2, 3].map((k) => item.stripes.length >= k && <path key={k} d={`M204 ${bot - (k / item.stripes.length) * H}h14`} stroke="#E8475F" strokeWidth="3" />)}
      {popped && <text x="150" y="292" textAnchor="middle" className="ic-svg-tag good">Pop!</text>}
    </svg>
  );
  const freezing = frost !== null;
  return (
    <StationFrame title="Lolly Moulds" emoji="🍭" item={item} ctx={ctx} stage={stage}
      hint={!freezing ? 'Pick a juice and hold to pour. Stop at the red marks for even stripes, tip first.' : stick === null ? 'Freezing… push the stick in when it’s half frozen (green).' : frost! < 1 ? 'Nearly frozen…' : popped ? 'Lovely! Tap Done.' : 'Frozen! Pop it out.'}>
      {!freezing && <Pick label="Juice" list={ctx.menu.juices} value={juice} onPick={(j) => { setJuice(j); ctx.sfx('pop'); }} render={(j) => <Dot color={j.color} />} />}
      {freezing && <Gauge value={frost!} band={STICK_BAND} labels={['runny', 'stick in!', 'frozen']} max={1} />}
      {stick !== null && <p className="ic-readout">The stick went in {stickWord(stick)}.</p>}
      <div className="ic-row">
        {!freezing && <HoldButton label={juice ? 'Hold to pour' : 'Pick a juice'} heldLabel="Pouring…" disabled={!juice || level >= 1 || (stripes.length >= 3 && !pouring)} onHold={(h) => {
          if (h) { setStripes((s) => [...s, { j: juice!, to: s.length ? s[s.length - 1].to : 0 }]); ctx.sfx('pour'); }
          setPouring(h);
        }} />}
        {!freezing && <button type="button" className="ic-btn alt" disabled={!stripes.length} onClick={() => { setStripes([]); ctx.sfx('whoosh'); }}>↶ Tip it out</button>}
        {!freezing && <button type="button" className="ic-btn" disabled={!stripes.length || pouring} onClick={() => { t.current = 0; setFrost(0); ctx.sfx('whoosh'); }}>❄️ Freeze</button>}
        {freezing && stick === null && <button type="button" className="ic-btn go" onClick={() => { setStick(frost!); ctx.sfx('tap'); }}>Push the stick in!</button>}
        {freezing && stick !== null && !popped && <button type="button" className="ic-btn go" disabled={frost! < 1} onClick={() => { setPopped(true); ctx.sfx('pop'); }}>Pop it out!</button>}
        {popped && <button type="button" className="ic-btn go" onClick={() => onDone(finish(ctx, item, { kind: 'lolly', stripes, stick: stick ?? 0 }))}>Done ✓</button>}
      </div>
    </StationFrame>
  );
}
