import { useRef, useState } from 'react';
import { VESSELS, type Vessel } from '../data';
import { Scoop, ScoopStack, TubArt, Vessel as VesselArt } from '../art';
import { SCOOP_BAND, scoopSize, scoopWord, type ChurnTexture } from '../mechanics';
import { HoldButton, Pick, StationFrame, finish, flavourOf, useFrame, type StationProps } from '../kit';

/** Scoop Bar: pick a cone or cup, pick a tub, hold to scoop (it grows), let go to drop it on top. */
export function ScoopStation({ item, ctx, onDone }: StationProps<'scoop'>) {
  const [vessel, setVessel] = useState<Vessel | null>(null);
  const [tub, setTub] = useState<string | null>(null);
  const [scoops, setScoops] = useState<{ f: string; size: number; tex?: ChurnTexture }[]>([]);
  const [held, setHeld] = useState(false);
  const [t, setT] = useState(0);
  const [pop, setPop] = useState(0);
  const tRef = useRef(0);
  useFrame(held, (dt) => { tRef.current += dt; setT(tRef.current); });
  const size = scoopSize(t);
  const flavours = ctx.menu.flavours;

  const onHold = (h: boolean) => {
    if (h) {
      if (!tub) return;
      tRef.current = 0; setT(0); setHeld(true); ctx.sfx('tap');
      return;
    }
    if (!held || !tub) { setHeld(false); return; }
    setHeld(false);
    const s = scoopSize(tRef.current);
    if (s < 0.15) return;
    const tex = ctx.take(tub);
    if (!tex) { ctx.sfx('aww'); return; }
    setScoops((xs) => [...xs, { f: tub, size: s, tex }]);
    setPop((p) => p + 1);
    ctx.sfx('plop');
  };
  const stage = (
    <svg viewBox="0 0 300 300" className="ic-svg" role="img" aria-label={`${vessel ?? 'No cone yet'}, ${scoops.length} scoops`}>
      <ellipse cx="150" cy="292" rx="70" ry="8" fill="rgba(0,0,0,.08)" />
      {vessel ? <g key={pop} className="ic-bounce"><ScoopStack x={150} y={vessel === 'cup' ? 230 : 200} w={vessel === 'cup' ? 104 : 74} vessel={vessel} scoops={scoops.map((s) => ({ f: flavourOf(ctx, s.f), size: s.size }))} /></g>
        : <text x="150" y="160" textAnchor="middle" className="ic-svg-note">Pick a cone or cup</text>}
      {tub && (
        <g transform={`translate(${held ? 236 : 246} ${held ? 70 : 60}) rotate(${held ? -20 : 0})`} className="ic-scooper">
          <rect x="-6" y="8" width="12" height="60" rx="6" fill="#9DB6CC" />
          <circle r="20" fill="#CFE0EE" stroke="#9DB6CC" strokeWidth="3" />
          {held && <Scoop x={0} y={-4} r={Math.max(4, 26 * size)} f={flavourOf(ctx, tub)} seed={scoops.length + 1} />}
        </g>
      )}
      {held && <text x="236" y="150" textAnchor="middle" className={'ic-svg-tag ' + (size >= SCOOP_BAND[0] && size <= SCOOP_BAND[1] ? 'good' : '')}>{scoopWord(size)}</text>}
    </svg>
  );
  return (
    <StationFrame title="Scoop Bar" emoji="🍨" item={item} ctx={ctx} stage={stage}
      hint={!vessel ? 'First pick a cone or a cup.' : !tub ? 'Tap a tub to dip your scooper in.' : 'Hold to scoop: let go when it’s just right. Stack in the order asked, bottom first.'}>
      <Pick label="Cone or cup" list={VESSELS} value={vessel} onPick={(v) => { if (!scoops.length) { setVessel(v as Vessel); ctx.sfx('pop'); } }} render={(v) => <svg width="40" height="44" viewBox="0 0 60 66" aria-hidden="true"><VesselArt x={30} y={8} w={v.id === 'cup' ? 46 : 36} kind={v.id} /></svg>} disabled={(v) => (scoops.length > 0 && v.id !== vessel ? true : false)} />
      <div className="ic-pick ic-tubs" role="group" aria-label="Tubs">
        {flavours.map((f) => {
          const n = ctx.tubs[f.id] ?? 0;
          return (
            <button key={f.id} type="button" className={'ic-tile' + (tub === f.id ? ' on' : '') + (n ? '' : ' empty')} aria-pressed={tub === f.id}
              onClick={() => { if (!n) { ctx.needChurn?.(f.id); return; } setTub(f.id); ctx.sfx('tap'); }}>
              <TubArt f={f} n={n} size={48} />
              <span className="ic-tile-n">{f.name}</span>
              <span className={'ic-tile-c' + (n <= 2 ? ' low' : '')}>{n ? `${n} left` : 'Empty · churn'}</span>
            </button>
          );
        })}
      </div>
      <div className="ic-row">
        <HoldButton label={tub ? `Hold to scoop ${flavourOf(ctx, tub).name}` : 'Pick a tub'} heldLabel="Scooping… let go!" onHold={onHold} disabled={!tub || !vessel || scoops.length >= 4} />
        <button type="button" className="ic-btn alt" disabled={!scoops.length} onClick={() => { setScoops((x) => x.slice(0, -1)); ctx.sfx('whoosh'); }}>↶ Drop the top scoop</button>
        <button type="button" className="ic-btn go" disabled={!vessel || !scoops.length} onClick={() => onDone(finish(ctx, item, { kind: 'scoop', vessel, scoops }))}>Done ✓</button>
      </div>
    </StationFrame>
  );
}
