// Sandy Bay Beach: walk out onto the sand from the promenade. Walk with the arrow keys / WASD, the stick on a
// phone, or tap where to go. Paddle in the shallows and swim further out; build a sandcastle, lie on your towel,
// pick up shells, and buy an ice cream at the kiosk. Friends at the beach are there too, and the town chat.

import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { fmt } from '../../lib/svg';
import { lsGet, lsSet } from '../../lib/storage';
import { dayKey } from '../../game/today';
import { playerLook } from '../drive/walkIn';
import { Stick, TownChat, recentSaid, useWalkKeys, useWalkPresence } from '../walk/walkUi';
import { town } from '../../mp/town';
import { Pic } from '../ui/Pic';
import type { PlaceApi } from '../places/Civic';
import { CASTLE_MAX, createBeach, type BeachNear, type BeachScene, type BeachSpot } from './beach3d';
import '../market/market.css';
import { getGear } from '../../state/gear';
import './beach.css';

/** What you've done at the beach today (the castle you built, the shells you took), and every shell you've found. */
interface BeachSave { day: string; castle: number; shells: number[]; total: number; finished: boolean }
const KEY = 'pp-beach';
export const ICE_PRICE = 2.5;
function loadBeach(): BeachSave {
  const day = dayKey();
  try {
    const o = JSON.parse(lsGet(KEY) ?? '') as BeachSave;
    if (o && typeof o.total === 'number') return o.day === day ? o : { day, castle: 0, shells: [], total: o.total, finished: false };
  } catch { /* a fresh start */ }
  return { day, castle: 0, shells: [], total: 0, finished: false };
}

const WALK_TO: [Exclude<BeachSpot, null> | 'sea', string][] = [
  ['sea', 'The sea'], ['towel', 'Your towel'], ['castle', 'The sandcastle'], ['shell', 'A shell'], ['kiosk', 'The ice cream kiosk'], ['gate', 'The gate (back to the car)'],
];

export default function BeachWalk({ api, onLeave }: { api: PlaceApi; onLeave: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BeachScene | null>(null);
  const [near, setNear] = useState<BeachNear>({ spot: null, water: 'dry', walking: true, lying: false });
  const [save, setSave] = useState(loadBeach);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const presence = useWalkPresence();
  const saveRef = useRef(save);
  saveRef.current = save;
  const keep = (s: BeachSave) => { setSave(s); lsSet(KEY, JSON.stringify(s)); };

  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    let sc: BeachScene;
    try {
      const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || matchMedia('(max-width: 560px)').matches;
      sc = createBeach(cv, {
        look: playerLook(), reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, lowPower,
        castle: saveRef.current.castle, shellsTaken: saveRef.current.shells, gear: getGear(), onNear: setNear,
        link: { report: (p) => presence.report('beach', p), people: () => presence.people('beach'), said: () => recentSaid() },
      });
    } catch {
      setFailed(true);
      return;
    }
    scene.current = sc;
    const ro = new ResizeObserver(() => sc.resize());
    ro.observe(cv);
    return () => { ro.disconnect(); sc.dispose(); scene.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // a word from the lifeguard the first time you swim out
  const warned = useRef(false);
  useEffect(() => {
    if (near.water === 'swim' && !warned.current) { warned.current = true; flash('Lifeguard Jo: Lovely swimming! Stay between the flags.'); api.sfx('ding'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near.water]);
  // lying in the sun for a while
  useEffect(() => {
    if (!near.lying) return;
    const t = setTimeout(() => flash('Ahh, the sun is lovely and warm. You feel relaxed.'), 6000);
    return () => clearTimeout(t);
  }, [near.lying]);

  const noteT = useRef(0);
  const flash = (t: string) => { setNote(t); window.clearTimeout(noteT.current); noteT.current = window.setTimeout(() => setNote(''), 3600); };
  useEffect(() => () => window.clearTimeout(noteT.current), []);

  // the big button: what you can do where you're standing
  let act: { label: string; pic: string; run: () => void } | null = null;
  const spot = near.spot;
  if (spot === 'gate') act = { label: 'Back to the car', pic: 'car', run: onLeave };
  else if (spot === 'kiosk') act = {
    label: `Buy an ice cream (${fmt(ICE_PRICE)})`, pic: 'cone',
    run: () => {
      if (!api.spend(ICE_PRICE, 'Ice cream at the beach')) { flash('Not enough money for an ice cream.'); return; }
      scene.current?.iceCream(); api.sfx('pop'); flash('A strawberry cone. Lick it before it melts!');
    },
  };
  else if (spot === 'towel') act = near.lying
    ? { label: 'Get up', pic: 'shoe', run: () => scene.current?.lie(false) }
    : { label: 'Lie in the sun', pic: 'sun', run: () => { scene.current?.lie(true); api.sfx('tap'); } };
  else if (spot === 'castle') act = save.castle < CASTLE_MAX
    ? { label: `Build the sandcastle (${save.castle}/${CASTLE_MAX})`, pic: 'bucket', run: () => {
      const n = scene.current?.build() ?? save.castle;
      const done = n >= CASTLE_MAX && !save.finished;
      keep({ ...save, castle: n, finished: save.finished || n >= CASTLE_MAX });
      api.sfx(done ? 'cheer' : 'tap');
      if (done) { api.gift({ kind: 'rep', n: 2 }); flash('Your sandcastle is finished, flag and all! +2 chef points'); }
      else flash(['A big mound of sand.', 'Patted down flat on top.', 'Two towers!', 'Four towers and the walls.', 'Pointy roofs on the towers.'][n - 1] ?? 'Building…');
    } }
    : { label: 'Admire your sandcastle', pic: 'flag', run: () => flash('The best sandcastle on the beach!') };
  else if (spot === 'shell') act = {
    label: 'Pick up the shell', pic: 'shell',
    run: () => {
      // which shell this was, so it stays picked up today
      const i = scene.current?.pickShell() ?? -1;
      if (i < 0) return;
      const taken = [...save.shells, i];
      keep({ ...save, shells: taken, total: save.total + 1 });
      api.sfx('pop');
      flash(`A pretty shell! You've found ${save.total + 1} ${save.total + 1 === 1 ? 'shell' : 'shells'}.`);
    },
  };
  else if (near.water !== 'dry') act = { label: 'Splash!', pic: 'splash', run: () => { scene.current?.splash(); api.sfx('pop'); } };

  const actRef = useRef<() => void>(() => {});
  actRef.current = act?.run ?? (() => {});
  useWalkKeys((x, z) => scene.current?.setMove(x, z), () => actRef.current(), false);

  // tap to walk (a drag is ignored)
  const tapStart = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: RPointerEvent) => { tapStart.current = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: RPointerEvent) => {
    const t = tapStart.current;
    tapStart.current = null;
    if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) return;
    scene.current?.tap(e.clientX, e.clientY);
  };

  const status = near.lying ? 'Sunbathing on your towel' : near.water === 'swim' ? 'Swimming' : near.water === 'paddle' ? 'Paddling in the sea' : 'On the sand';
  const here = town().walkers('beach').length + 1;

  if (failed) return (
    <div className="pl-note bw-fail" role="alert">
      <p>The beach needs 3D graphics, which this device can't show.</p>
      <button type="button" className="btn btn-primary" onClick={onLeave}>Back to the car</button>
    </div>
  );

  return (
    <div className="mw bw" role="dialog" aria-modal="true" aria-labelledby="bw-h">
      <canvas ref={canvas} className="mw-canvas" onPointerDown={onDown} onPointerUp={onUp} aria-label="The beach. Tap where to walk." />
      <header className="mw-top">
        <div className="mw-title">
          <p className="eyebrow">On the seafront</p>
          <h2 id="bw-h">Sandy Bay Beach</h2>
        </div>
        <span className="mk-wallet" aria-label={`You have ${fmt(api.wallet)}`}>{fmt(api.wallet)}</span>
        <label className="mw-find">
          <span className="vh">Walk to</span>
          <select value="" onChange={(e) => { const v = e.target.value as Exclude<BeachSpot, null> | 'sea'; if (v) scene.current?.walkTo(v); (e.target as HTMLSelectElement).blur(); }}>
            <option value="">Walk to…</option>
            {WALK_TO.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <button type="button" className="btn btn-ghost btn-sm mw-home" onClick={onLeave}><Pic id="car" size="1.1em" /><span className="mw-long"> Back to the car</span><span className="mw-short"> Car</span></button>
      </header>
      <p className="mw-hint">
        <span className="mw-hint-keys">Walk with the arrow keys or WASD (up is out to sea), or click where to go.</span>
        <span className="mw-hint-touch">Tap where to walk. Walk into the sea to paddle and swim.</span>
      </p>
      <p className="bw-status" aria-live="polite"><Pic id={near.water === 'dry' ? (near.lying ? 'sun' : 'beach') : 'wave'} size="1.2em" /> {status}</p>
      <p className="bw-shells" aria-label={`${save.total} shells found`}><Pic id="shell" size="1.2em" /> {save.total}</p>
      {note && <p className="bw-note" role="status">{note}</p>}
      <div className="mw-bottom">
        <Stick move={(x, z) => scene.current?.setMove(x, z)} />
        <div className="mw-act">
          {act && <button type="button" className="btn btn-primary btn-lg" onClick={act.run}><Pic id={act.pic} size="1.2em" /> {act.label}</button>}
        </div>
        <TownChat here={here} className="mw-chat" />
      </div>
    </div>
  );
}
