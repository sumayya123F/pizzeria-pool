// Your house, to walk round as your chef: you arrive on the garden path, open the front door and go in. Walk to a
// room (or up the stairs in the bigger houses) and use what's there: cook from the recipe book in the kitchen, read
// in the library, check the corkboard for reviews, have a nap… Friends visiting show up walking about too, and the
// town chat is in the corner. A visitor can look round but not use your things.

import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { HOUSE_BY } from '../../game/drive';
import { houseStyle } from '../../game/houseStyle';
import { planFor, spotLabel, type Furn, type Room, type SpotId } from '../../game/home';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { getHome } from '../../state/myHome';
import { decorOf } from '../../game/furniture';
import { myCar } from '../../state/garage';
import { fmt } from '../../lib/svg';
import { town } from '../../mp/town';
import { HomeButton } from '../room/RoomButton';
import { Bookshelf } from '../room/Bookshelf';
import { playerLook } from '../drive/walkIn';
import { useTownStay } from '../drive/TownTogether';
import { Stick, TownChat, recentSaid, useWalkKeys, useWalkPresence } from '../walk/walkUi';
import { createHouse, type HouseNear, type HouseScene } from './house3d';
import { Cooking } from './Cooking';
import '../market/market.css';
import './house.css';

/** Where you were in the house (so coming back from the reviews page you're still in the hall, not outside). */
let saved: { house: string; floor: number; x: number; z: number } | null = null;
/** You went out (or the house changed): next time, you arrive outside the front door. */
export const leftHouse = () => { saved = null; };

/** Things only the owner can use. */
const OWNER_ONLY = new Set<SpotId>(['cook', 'pantry', 'friends', 'reviews', 'menu', 'photos', 'challenges', 'maps', 'sleep', 'chefbook', 'decor', 'sound', 'books', 'mirror']);

export interface HouseWalkProps {
  houseId: string;
  /** 'Sam' when you're visiting Sam's house */
  visitor?: string;
  /** do one of the room's things (reviews, menu, friends, drive out…) */
  onSpot(spot: SpotId): void;
  /** show the old list of tiles instead */
  onList?(): void;
  /** looking round a house that's for sale (from the Homes app on your phone) */
  viewing?: { price: string; onBuy(): void; onClose(): void };
}

export default function HouseWalk({ houseId, visitor: guest, onSpot, onList, viewing }: HouseWalkProps) {
  // on a viewing you're a guest too: you can look but not use things
  const visitor = viewing ? 'the seller' : guest;
  const { s, store } = usePizzaBuilder();
  const house = HOUSE_BY[houseId];
  const plan = planFor(houseId);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HouseScene | null>(null);
  const [near, setNear] = useState<HouseNear>({ floor: 0, outside: true, spot: null, room: undefined, walking: false, busy: false });
  const [panel, setPanel] = useState<null | 'book' | 'pantry' | 'read'>(null);
  const [pose, setPose] = useState<null | 'sit' | 'lie'>(null);
  const [note, setNote] = useState('');
  const [lift, setLift] = useState<number | null>(null);
  const presence = useWalkPresence();
  const floorRef = useRef(0);
  const sceneId = (fl: number) => `house:${houseId}:${fl}`;
  // visiting: your car waits outside their house (at home, the room says you're home: RoomHub)
  useTownStay(guest && !viewing ? 'house:' + houseId : null, myCar(s.owned));

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !house) return;
    let sc: HouseScene;
    try {
      const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || matchMedia('(max-width: 560px)').matches;
      const back = !viewing && saved && saved.house === houseId ? saved : null;
      sc = createHouse(cv, {
        plan, style: houseStyle(houseId), decor: visitor ? undefined : decorOf(getHome()), wall: house.wall, roof: house.color, label: house.label.split(',')[0], car: myCar(s.owned).color,
        look: playerLook(), reduced: store.reduced(), lowPower,
        start: back ? { floor: back.floor, x: back.x, z: back.z } : 'outside',
        onNear: (n) => { floorRef.current = n.floor; setNear(n); },
        onArrive: () => {},
        onLift: setLift,
        link: viewing ? undefined : {
          report: (fl, p) => presence.report(sceneId(fl), p),
          people: (fl) => presence.people(sceneId(fl)),
          said: () => recentSaid(),
        },
      });
    } catch {
      onList?.();
      return;
    }
    scene.current = sc;
    const ro = new ResizeObserver(() => sc.resize());
    ro.observe(cv);
    return () => {
      const w = sc.where();
      if (!viewing) saved = w.outside ? null : { house: houseId, floor: w.floor, x: w.x, z: w.z };
      ro.disconnect(); sc.dispose(); scene.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [houseId]);

  useEffect(() => { if (!note) return; const id = window.setTimeout(() => setNote(''), 3500); return () => window.clearTimeout(id); }, [note]);

  const standUp = () => { if (pose) { scene.current?.pose(null); setPose(null); } };
  const use = (spot: SpotId) => {
    if (viewing && (OWNER_ONLY.has(spot) || spot === 'recipes')) { setNote('Buy the house and it’s all yours!'); return; }
    if (viewing && spot === 'out') { viewing.onClose(); return; }
    if (visitor && OWNER_ONLY.has(spot)) { setNote(`That's ${visitor}'s. Ask them!`); return; }
    switch (spot) {
      case 'up': case 'down': standUp(); scene.current?.climb(); return;
      case 'cook': case 'recipes': setPanel('book'); return;
      case 'pantry': setPanel('pantry'); return;
      case 'read': scene.current?.pose('sit'); setPose('sit'); if (!visitor) setPanel('read'); else setNote('You sit down with a good book.'); return;
      case 'sleep': scene.current?.pose('lie'); setPose('lie'); setNote('Zzz… a lovely nap. You feel ready for anything!'); return;
      case 'mirror': setNote('Looking good, chef!'); return;
      case 'out': if (visitor) { onSpot('out'); return; } saved = null; onSpot('out'); return;
      default: onSpot(spot);
    }
  };

  const spot: Furn | null = near.spot;
  let act: { label: string; run: () => void } | null = null;
  if (near.busy) act = null;
  else if (near.outside) act = { label: plan.flat ? (plan.flat.level ? 'Go in and take the lift' : 'Go in') : viewing ? 'Let yourself in' : visitor ? `Ring the bell and go in` : 'Open the door', run: () => scene.current?.goIn() };
  else if (pose) act = { label: pose === 'lie' ? 'Get up' : 'Stand up', run: () => { standUp(); setPanel(null); } };
  else if (spot?.spot) {
    const sp = spot.spot;
    act = { label: sp === 'out' && viewing ? 'End the tour' : sp === 'out' && visitor ? `Leave ${visitor}'s house` : spotLabel(sp), run: () => use(sp) };
  }
  const actRef = useRef<() => void>(() => {});
  actRef.current = act?.run ?? (() => {});
  useWalkKeys((x, z) => scene.current?.setMove(x, z), () => actRef.current(), !!panel);

  // tap to walk (a drag is ignored)
  const tapStart = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: RPointerEvent) => { tapStart.current = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: RPointerEvent) => {
    const t = tapStart.current;
    tapStart.current = null;
    if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) return;
    if (panel) setPanel(null);
    standUp();
    scene.current?.tap(e.clientX, e.clientY);
  };

  // "Walk to…": rooms (go to their main thing) and things
  const rooms = plan.rooms.filter((r) => r.kind !== 'hall' && r.kind !== 'landing');
  const mainSpot = (r: Room): SpotId | undefined => plan.furn.find((f) => f.room === r.id && f.spot && f.spot !== 'up' && f.spot !== 'down')?.spot;
  const walkTo = (v: string) => {
    if (!v) return;
    setPanel(null); standUp();
    if (near.outside) { scene.current?.goIn(); return; }
    if (scene.current?.walkToSpot(v as SpotId) === false) setNote('Can’t get there from here.');
  };
  const here = town().walkers(sceneId(near.floor)).length + 1;
  const owner = viewing ? `For sale · ${viewing.price}` : visitor ? `${visitor}’s house` : 'Your house';
  const flatAt = plan.flat ? (plan.flat.level ? `on floor ${plan.flat.level}` : 'on the ground floor') : '';
  const where = near.outside ? (plan.flat ? `Outside the block of flats. ${owner} is ${flatAt}.` : `Outside ${owner.toLowerCase()}, at the front door.`) : `${near.room?.name ?? 'Inside'}${plan.floors > 1 ? (near.floor ? ', upstairs' : ', downstairs') : ''}.${spot?.spot ? ` ${spotLabel(spot.spot)} here.` : ''}`;

  if (!house) return null;
  return (
    <div className="mw hw" role="dialog" aria-modal="true" aria-labelledby="hw-h">
      <canvas ref={canvas} className="mw-canvas" onPointerDown={onDown} onPointerUp={onUp} aria-label="Your house. Tap where to walk, or tap something to use it." />

      <header className="mw-top hw-top">
        <div className="mw-title">
          <p className="eyebrow">{house.label.split(',')[0]} · {plan.name}{plan.flat ? ` · ${plan.flat.level ? `floor ${plan.flat.level}` : 'ground floor'}` : ''}</p>
          <h2 id="hw-h">{owner}</h2>
        </div>
        {!viewing && <span className="mk-wallet" aria-label={`You have ${fmt(s.wallet)}`}>{fmt(s.wallet)}</span>}
        <label className="mw-find">
          <span className="vh">Walk to a room</span>
          <select value="" onChange={(e) => { walkTo(e.target.value); (e.target as HTMLSelectElement).blur(); }}>
            <option value="">Walk to…</option>
            {rooms.map((r) => { const sp = mainSpot(r); return sp ? <option key={r.id} value={sp}>{r.name}{plan.floors > 1 ? (r.floor ? ' (upstairs)' : ' (downstairs)') : ''}</option> : null; })}
            <option value="recipes">The recipe book</option>
            <option value="read">A comfy chair to read in</option>
            <option value="sleep">Your bed</option>
            <option value="out">The front door</option>
          </select>
        </label>
        {onList && <button type="button" className="btn btn-ghost btn-sm" onClick={onList} aria-label="Show the rooms as a list"><span className="mw-long">Rooms list</span><span className="mw-short">List</span></button>}
        {viewing ? (
          <>
            <button type="button" className="btn btn-sm hw-buy" onClick={viewing.onBuy}><span className="mw-long">Buy this house</span><span className="mw-short">Buy</span></button>
            <button type="button" className="btn btn-ghost btn-sm mw-home" onClick={viewing.onClose} aria-label="End the tour">✕<span className="mw-long"> End the tour</span><span className="mw-short"> End</span></button>
          </>
        ) : <HomeButton className="btn btn-ghost btn-sm mw-home" label="Home" />}
      </header>

      <p className="mw-hint" aria-hidden={!!panel}>
        {near.outside ? <span>{viewing ? 'Have a look round. Could this be your new home?' : visitor ? `You’re at ${visitor}’s ${plan.flat ? 'block of flats' : 'front door'}.` : 'Home sweet home!'} {plan.flat ? `The flat is ${flatAt}${plan.flat.level ? ': go in and ride the lift up' : ''}.` : 'Open the door to go in.'}</span> : (
          <>
            <span className="mw-hint-keys">Walk with the arrow keys or WASD, or click where to go. Click something to use it.</span>
            <span className="mw-hint-touch">Tap where to walk, or tap something to use it.</span>
          </>
        )}
      </p>
      <p className="vh" aria-live="polite">{where}</p>
      {note && <p className="hw-note" role="status">{note}</p>}
      {lift !== null && plan.flat && (
        <p className="hw-lift" role="status" aria-label={`In the lift: floor ${lift}`}>
          <span className="hw-lift-arrow" aria-hidden="true">▲</span>
          <b>{lift === 0 ? 'G' : lift}</b>
          <small>{lift < plan.flat.level ? `going up to ${plan.flat.level}` : 'ding!'}</small>
        </p>
      )}
      {!near.outside && <p className="hw-room" aria-hidden="true">{near.room?.name ?? ''}{plan.floors > 1 ? <small>{near.floor ? ' · upstairs' : ' · downstairs'}</small> : null}</p>}

      {(panel === 'book' || panel === 'pantry') && (
        <Cooking mode={panel} visitor={visitor} onClose={() => setPanel(null)} onShop={() => { setPanel(null); saved = null; onSpot('out'); }} />
      )}
      {panel === 'read' && (
        <section className="mw-panel hw-read" role="dialog" aria-label="Your books" style={{ ['--ac' as string]: '#7A5230' }}>
          <div className="mw-panel-h">
            <h3>Your books</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPanel(null); standUp(); }}>✕ Close</button>
          </div>
          <div className="hw-read-body"><Bookshelf /></div>
        </section>
      )}

      <div className="mw-bottom">
        <Stick move={(x, z) => { if (x || z) standUp(); scene.current?.setMove(x, z); }} />
        <div className="mw-act">
          {act && !panel && <button type="button" className="btn btn-primary btn-lg" onClick={act.run}>{act.label}</button>}
        </div>
        {!viewing && <TownChat here={near.outside ? undefined : here} className="mw-chat" />}
      </div>
    </div>
  );
}
