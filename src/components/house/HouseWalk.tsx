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
import { lsGet, lsSet } from '../../lib/storage';
import { town } from '../../mp/town';
import { homeAt } from '../../mp/homes';
import { SliceMapsLayer } from '../phone/PhoneButton';
import { HomeButton } from '../room/RoomButton';
import { Bookshelf } from '../room/Bookshelf';
import { playerLook } from '../drive/walkIn';
import { useTownStay } from '../drive/TownTogether';
import { Stick, TownChat, recentSaid, useWalkKeys, useWalkPresence } from '../walk/walkUi';
import { createHouse, type HouseNear, type HouseScene } from './house3d';
import { Cooking } from './Cooking';
import { eatLunch, useLunch } from '../../state/lunch';
import { feedPet, getPets, usePets } from '../../state/pets';
import { canFeed, PET_INFO } from '../../game/pets';
import { walkers } from '../../game/pets';
import { FEED_SECONDS } from '../pets/feed';
import { dayKey } from '../../game/today';
import { RECIPE_BY } from '../../game/recipes';
import { Pic, picFor } from '../ui/Pic';
import type { StepKind } from '../../game/recipes';
import { CHANNELS, CHANNEL_BY, showLine, type ChannelId } from '../../game/tv';
import { townWeather } from '../../game/today';
import { BUSINESS_BY, lastBusiness } from '../../businesses';
import { setTvHere } from '../../state/tvRemote';
import { getGear, toggleGear, useGear } from '../../state/gear';
import { GEAR, gearFor, gearTip, isWinter } from '../../game/gear';
import '../market/market.css';
import './house.css';

/** Where you were in the house (so coming back from the reviews page you're still in the hall, not outside). */
let saved: { house: string; floor: number; x: number; z: number } | null = null;
/** You went out (or the house changed): next time, you arrive outside the front door. */
export const leftHouse = () => { saved = null; };

const VIEW_KEY = 'pp-house-view';

/** Things only the owner can use. */
const OWNER_ONLY = new Set<SpotId>(['cook', 'pantry', 'friends', 'reviews', 'menu', 'photos', 'challenges', 'maps', 'sleep', 'chefbook', 'decor', 'sound', 'books', 'mirror', 'drawer']);
/** The owner's things a visitor can ask to use ("Can I …?"), once the owner says yes (just that once). */
const ASK: Partial<Record<SpotId, string>> = {
  cook: 'cook in your kitchen', pantry: 'open your fridge', maps: 'use your phone', sleep: 'have a nap on your bed',
  sound: 'switch your radio on or off', mirror: 'look in your mirror', drawer: 'open your drawer',
};
/** How long an ask waits for an answer. */
const ASK_MS = 45_000;

export interface HouseWalkProps {
  houseId: string;
  /** 'Sam' when you're visiting Sam's house */
  visitor?: string;
  /** At your own front door: out on foot instead of in the car. */
  onWalkOut?: () => void;
  /** do one of the room's things (reviews, menu, friends, drive out…) */
  onSpot(spot: SpotId): void;
  /** show the old list of tiles instead */
  onList?(): void;
  /** looking round a house that's for sale (from the Homes app on your phone) */
  viewing?: { price: string; onBuy(): void; onClose(): void; /** the buy button, if not "Buy this house" */ buy?: string };
}

export default function HouseWalk({ houseId, visitor: guest, onSpot, onList, viewing, onWalkOut }: HouseWalkProps) {
  // on a viewing you're a guest too: you can look but not use things
  const visitor = viewing ? 'the seller' : guest;
  const { s, store } = usePizzaBuilder();
  const house = HOUSE_BY[houseId];
  const plan = planFor(houseId);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<HouseScene | null>(null);
  const [near, setNear] = useState<HouseNear>({ floor: 0, outside: true, spot: null, room: undefined, walking: false, busy: false });
  const [panel, setPanel] = useState<null | 'book' | 'pantry' | 'read' | 'table' | 'drawer'>(null);
  /** at the kitchen table: what you're eating, and how much is left (1 → 0) */
  const [eating, setEating] = useState<{ name: string; left: number } | null>(null);
  const [atTable, setAtTable] = useState(false);
  const lunch = useLunch();
  const [pose, setPose] = useState<null | 'sit' | 'lie'>(null);
  // on the sofa, with the TV on (or off)
  const [onSofa, setOnSofa] = useState(false);
  const [tvCh, setTvCh] = useState<ChannelId | null>(null);
  const [tvLine, setTvLine] = useState('');
  /** walking over to the sofa to watch TV */
  const tvIntent = useRef(false);
  const arrive = useRef<(f: Furn | null) => void>(() => {});
  const [note, setNote] = useState('');
  // visiting: asking the owner to use one of their things (and waiting for the answer), and the one thing they said
  // yes to (it's used straight away, just that once)
  const [asking, setAsking] = useState<{ spot: SpotId; to: string; mine?: boolean } | null>(null);
  const askRef = useRef(asking);
  askRef.current = asking;
  const lent = useRef<SpotId | null>(null);
  /** a panel opened with the owner's yes (cooking, the drawer): you can use it like they would */
  const [borrowed, setBorrowed] = useState(false);
  const [phone, setPhone] = useState(false);
  // at home: friends asking to use your things, and the one you're walking over to open for them
  const [asks, setAsks] = useState<{ from: string; name: string; spot: SpotId; at: number }[]>([]);
  const openFor = useRef<{ from: string; spot: SpotId } | null>(null);
  // your pets that walk about the house with you (the ones in the scene, in its order)
  const allPets = usePets();
  const myPets = visitor || viewing ? [] : walkers(allPets);
  const [feeding, setFeeding] = useState('');
  const feed = (i: number) => {
    const p = myPets[i];
    if (!p || feeding) return;
    if (!canFeed(p, dayKey())) { setNote(`${p.name} is full. Dinner again tomorrow!`); return; }
    if (!scene.current?.feedPet(i)) { setNote(`Stand still a moment to feed ${p.name}.`); return; }
    setFeeding(p.id);
    window.setTimeout(() => { feedPet(p.id); setFeeding(''); setNote(`${p.name} licks the bowl clean. A happy ${PET_INFO[p.kind].name.toLowerCase()}!`); }, FEED_SECONDS * 1000);
  };
  const [lift, setLift] = useState<number | null>(null);
  // see the house from above, or through your own eyes (remembered)
  const [view, setView] = useState<'over' | 'eyes'>(() => (lsGet(VIEW_KEY) === 'eyes' ? 'eyes' : 'over'));
  useEffect(() => { lsSet(VIEW_KEY, view); scene.current?.view(view); }, [view]);
  const flipView = () => setView((v) => (v === 'eyes' ? 'over' : 'eyes'));
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code !== 'KeyC' || e.repeat || e.metaKey || e.ctrlKey || (e.target instanceof HTMLElement && e.target.closest('input,textarea,select,.sm-phone'))) return;
      flipView();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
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
      // a visitor always rings the bell and walks in (to a free spot, not on top of anyone): only your own house
      // remembers where you were
      const back = !visitor && saved && saved.house === houseId ? saved : null;
      sc = createHouse(cv, {
        plan, style: houseStyle(houseId), decor: visitor ? undefined : decorOf(getHome()), wall: house.wall, roof: house.color, label: house.label.split(',')[0], car: myCar(s.owned).color,
        look: playerLook(), reduced: store.reduced(), lowPower,
        start: back ? { floor: back.floor, x: back.x, z: back.z } : 'outside',
        onNear: (n) => { floorRef.current = n.floor; setNear(n); },
        onArrive: (f) => arrive.current(f),
        onLift: setLift,
        pets: visitor || viewing ? [] : getPets(),
        gear: visitor ? [] : getGear(), weather: townWeather().id,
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
    sc.view(lsGet(VIEW_KEY) === 'eyes' ? 'eyes' : 'over');
    const ro = new ResizeObserver(() => sc.resize());
    ro.observe(cv);
    return () => {
      const w = sc.where();
      if (!visitor) saved = w.outside ? null : { house: houseId, floor: w.floor, x: w.x, z: w.z };
      ro.disconnect(); sc.dispose(); scene.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [houseId]);

  useEffect(() => { if (!note) return; const id = window.setTimeout(() => setNote(''), 3500); return () => window.clearTimeout(id); }, [note]);

  const standUp = () => { if (pose) { scene.current?.pose(null); setPose(null); setAtTable(false); setEating(null); setOnSofa(false); } };
  const sitOnSofa = (tv: boolean) => {
    tvIntent.current = false;
    scene.current?.pose('sit'); setPose('sit'); setOnSofa(true);
    if (tv) setTvCh((c) => c ?? 'news');
  };
  arrive.current = (f) => { if (openFor.current && f?.spot === openFor.current.spot) opened(); if (tvIntent.current) { tvIntent.current = false; if (f?.kind === 'sofa') sitOnSofa(true); } };
  // the TV: what's on, and the line being said (it changes every few seconds)
  useEffect(() => {
    if (!tvCh) { scene.current?.tv(null); setTvLine(''); return; }
    const shop = lastBusiness(), name = BUSINESS_BY[shop]?.name ?? '', c = CHANNEL_BY[tvCh];
    let said = '';
    const put = () => {
      const line = showLine(tvCh, shop, Date.now(), name);
      if (line === said) return;
      said = line;
      setTvLine(line);
      scene.current?.tv({ ch: tvCh, num: c.num, name: c.name, line, weather: townWeather().id });
    };
    put();
    const id = window.setInterval(put, 500);
    return () => window.clearInterval(id);
  }, [tvCh]);
  // cooking: you go to the worktop, the stove or the fridge and do each step (getting up from the table first)
  const cookStep = (k: StepKind | null, wait: boolean) => {
    if (k && pose) { setPose(null); setAtTable(false); setEating(null); setOnSofa(false); }
    scene.current?.cook(k, wait);
  };
  // a bite every so often, then the plate's empty
  useEffect(() => {
    if (!eating) { scene.current?.meal(null); return; }
    scene.current?.meal(eating.name, eating.left);
    if (eating.left <= 0) { const id = window.setTimeout(() => { setEating(null); setNote(`Mmm! That ${eating.name.toLowerCase()} was lovely.`); setPanel('table'); }, 900); return () => window.clearTimeout(id); }
    const id = window.setTimeout(() => setEating({ ...eating, left: Math.max(0, +(eating.left - 0.25).toFixed(2)) }), store.reduced() ? 400 : 1100);
    return () => window.clearTimeout(id);
  }, [eating]); // eslint-disable-line react-hooks/exhaustive-deps
  const eat = (i: number) => {
    const id = lunch[i], r = id ? RECIPE_BY[id] : undefined;
    if (!r) return;
    eatLunch(i);
    setPanel(null);
    setEating({ name: r.name, left: 1 });
  };
  const use = (spot: SpotId) => {
    if (viewing && (OWNER_ONLY.has(spot) || spot === 'recipes')) { setNote('Buy the house and it’s all yours!'); return; }
    if (viewing && spot === 'out') { viewing.onClose(); return; }
    if (visitor && OWNER_ONLY.has(spot)) {
      if (lent.current !== spot) { askFor(spot); return; }
      // they said yes: use it now (and next time, ask again)
      lent.current = null;
      if (spot === 'cook' || spot === 'pantry' || spot === 'drawer') setBorrowed(true);
      if (spot === 'maps') { setPhone(true); return; }
      if (spot === 'sound') { store.toggleSound(); store.toast(s.soundOn ? 'Radio off' : 'Radio on'); return; }
    }
    switch (spot) {
      case 'up': case 'down': standUp(); scene.current?.climb(); return;
      case 'cook': case 'recipes': setPanel('book'); return;
      case 'pantry': setPanel('pantry'); return;
      case 'read': scene.current?.pose('sit'); setPose('sit'); if (!visitor) setPanel('read'); else setNote('You sit down with a good book.'); return;
      case 'sleep': scene.current?.pose('lie'); setPose('lie'); setNote('Zzz… a lovely nap. You feel ready for anything!'); return;
      case 'mirror': setNote('Looking good, chef!'); return;
      case 'drawer': scene.current?.drawer(true); setPanel('drawer'); return;
      case 'sofa': sitOnSofa(false); return;
      case 'tv':
        if (near.spot?.spot === 'sofa') { sitOnSofa(true); return; }
        tvIntent.current = true;
        if (scene.current?.walkToSpot('sofa') === false) { tvIntent.current = false; setNote('Sit on the sofa to watch TV.'); }
        return;
      case 'eat': scene.current?.pose('sit'); setPose('sit'); setAtTable(true); setPanel('table'); return;
      case 'balcony': setNote(plan.flat ? `What a view from floor ${plan.flat.level}! You can see right across Slice Street.` : 'What a view! The street, the gardens and the sea far away.'); return;
      case 'out': if (visitor) { onSpot('out'); return; } saved = null; onSpot('out'); return;
      default: onSpot(spot);
    }
  };

  // visiting: ask the owner (they're at home: their car is parked at this house)
  const askFor = (spot: SpotId) => {
    const what = ASK[spot];
    if (!what) { setNote(`That's ${visitor}'s. Only ${visitor} can open it.`); return; }
    if (askRef.current) { setNote(`Wait for ${visitor} to answer first.`); return; }
    const to = town().cars().find((c) => c.place === homeAt(houseId))?.id;
    if (!to || !town().useSend(to, 'ask', spot)) { setNote(`${visitor} can’t hear you right now. Try again in a moment.`); return; }
    setNote('');
    setAsking({ spot, to });
  };
  const cancelAsk = () => {
    const a = askRef.current;
    if (a) town().useSend(a.to, 'cancel', a.spot);
    setAsking(null);
  };
  useEffect(() => {
    if (!asking) return;
    const id = window.setTimeout(() => { setAsking(null); setNote(`${visitor} didn’t answer. Ask again?`); }, ASK_MS);
    return () => window.clearTimeout(id);
  }, [asking, visitor]);
  useEffect(() => { if (!panel) setBorrowed(false); }, [panel]);
  useEffect(() => {
    if (!visitor || viewing) return;
    return town().onUse((from, m) => {
      const a = askRef.current;
      if (!a || from !== a.to || m.s !== a.spot) return;
      if (m.t === 'no') { setAsking(null); setNote(`${visitor} said no. Maybe next time!`); return; }
      if (m.t === 'mine') { setAsking({ ...a, mine: true }); return; }
      if (m.t === 'yes' || m.t === 'open') {
        setAsking(null);
        setNote(m.t === 'open' ? `${visitor} opened it for you.` : `${visitor} said yes!`);
        lent.current = a.spot;
        useNow.current(a.spot);
      }
    });
  }, [visitor, viewing]);

  // at home: a friend in your house asks to use something
  useEffect(() => {
    if (visitor || viewing) return;
    const inHouse = (id: string) => Array.from({ length: plan.floors }, (_, fl) => fl).some((fl) => town().walkers(sceneId(fl)).some((w) => w.id === id));
    return town().onUse((from, m) => {
      const spot = m.s as SpotId;
      if (m.t === 'cancel') { setAsks((l) => l.filter((x) => x.from !== from)); return; }
      if (m.t !== 'ask' || !ASK[spot] || !inHouse(from)) return;
      store.sfx('pop');
      setAsks((l) => [...l.filter((x) => x.from !== from), { from, name: town().nameOf(from) ?? 'Your friend', spot, at: Date.now() }]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visitor, viewing, houseId]);
  useEffect(() => {
    if (!asks.length) return;
    const id = window.setInterval(() => setAsks((l) => { const t = Date.now(), k = l.filter((x) => t - x.at < ASK_MS); return k.length === l.length ? l : k; }), 1000);
    return () => window.clearInterval(id);
  }, [asks.length]);
  const answer = (a: { from: string; name: string; spot: SpotId }, t: 'yes' | 'mine' | 'no') => {
    setAsks((l) => l.filter((x) => x.from !== a.from));
    if (!town().useSend(a.from, t, a.spot) || t !== 'mine') return;
    // walk over and open it for them; they get it when you're there
    setPanel(null); standUp(); tvIntent.current = false;
    openFor.current = { from: a.from, spot: a.spot };
    if (!scene.current?.walkToSpot(a.spot)) opened();
  };
  const opened = () => {
    const o = openFor.current;
    if (!o) return;
    openFor.current = null;
    town().useSend(o.from, 'open', o.spot);
    if (o.spot === 'drawer') { scene.current?.drawer(true); window.setTimeout(() => scene.current?.drawer(false), 2500); }
    setNote(`You opened it for ${town().nameOf(o.from) ?? 'your friend'}.`);
  };

  // what you're wearing for the weather (from the drawer), and the drawer shut again when you're done
  const gear = useGear();
  useEffect(() => { if (!visitor) scene.current?.wear(gear); }, [gear, visitor]);
  useEffect(() => { if (panel !== 'drawer') scene.current?.drawer(false); }, [panel]);

  // the TV here, for the Remote app on your phone (inside the house; not on a viewing)
  const useNow = useRef(use);
  useNow.current = use;
  useEffect(() => {
    if (viewing || near.outside) { setTvHere(null); return; }
    setTvHere({ where: guest ? `${guest}’s living room` : 'Your living room', ch: tvCh, onSofa, set: setTvCh, watch: () => useNow.current('tv') });
  }, [tvCh, onSofa, near.outside, viewing, guest]);
  useEffect(() => () => setTvHere(null), []);

  const spot: Furn | null = near.spot;
  let act: { label: string; run: () => void } | null = null;
  if (near.busy) act = null;
  else if (near.outside) act = { label: plan.flat ? (plan.flat.level ? 'Go in and take the lift' : 'Go in') : viewing ? 'Let yourself in' : visitor ? `Ring the bell and go in` : 'Open the door', run: () => scene.current?.goIn() };
  else if (pose && atTable && !panel && !eating) act = { label: 'Eat or read', run: () => setPanel('table') };
  else if (pose) act = { label: pose === 'lie' ? 'Get up' : 'Stand up', run: () => { standUp(); setPanel(null); } };
  else if (spot?.spot) {
    const sp = spot.spot;
    act = { label: sp === 'out' && viewing ? 'End the tour' : sp === 'out' && visitor ? `Leave ${visitor}'s house` : visitor && !viewing && ASK[sp] ? `${spotLabel(sp)} (ask ${visitor})` : spotLabel(sp), run: () => use(sp) };
  }
  const actRef = useRef<() => void>(() => {});
  actRef.current = act?.run ?? (() => {});
  useWalkKeys((x, z) => scene.current?.setMove(x, z), () => actRef.current(), !!panel);

  // tap to walk (a drag is ignored)
  const tapStart = useRef<{ x: number; y: number } | null>(null);
  const lastX = useRef<number | null>(null);
  const onDown = (e: RPointerEvent) => { tvIntent.current = false; tapStart.current = { x: e.clientX, y: e.clientY }; lastX.current = e.clientX; };
  const onMove = (e: RPointerEvent) => {
    if (view !== 'eyes' || lastX.current === null || !tapStart.current) return;
    scene.current?.turn(-(e.clientX - lastX.current) * 0.006);
    lastX.current = e.clientX;
  };
  const onUp = (e: RPointerEvent) => {
    const t = tapStart.current;
    tapStart.current = null; lastX.current = null;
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
    setPanel(null); standUp(); tvIntent.current = false;
    if (near.outside) { scene.current?.goIn(); return; }
    if (v === 'tv' || v === 'sofa') { use(v); return; }
    if (scene.current?.walkToSpot(v as SpotId) === false) setNote('Can’t get there from here.');
  };
  const here = town().walkers(sceneId(near.floor)).length + 1;
  const owner = viewing ? `For sale · ${viewing.price}` : visitor ? `${visitor}’s house` : 'Your house';
  const flatAt = plan.flat ? (plan.flat.level ? `on floor ${plan.flat.level}` : 'on the ground floor') : '';
  const where = near.outside ? (plan.flat ? `Outside the block of flats. ${owner} is ${flatAt}.` : `Outside ${owner.toLowerCase()}, at the front door.`) : `${near.room?.name ?? 'Inside'}${plan.floors > 1 ? (near.floor ? ', upstairs' : ', downstairs') : ''}.${spot?.spot ? ` ${spotLabel(spot.spot)} here.` : ''}`;

  if (!house) return null;
  return (
    <div className="mw hw" role="dialog" aria-modal="true" aria-labelledby="hw-h">
      <canvas ref={canvas} className="mw-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={() => { lastX.current = null; }} aria-label="Your house. Tap where to walk, or tap something to use it." />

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
            <option value="eat">The kitchen table</option>
            {plan.balcony && <option value="balcony">The balcony</option>}
            <option value="tv">Watch TV on the sofa</option>
            <option value="read">A comfy chair to read in</option>
            <option value="sleep">Your bed</option>
            {!visitor && <option value="drawer">The drawer (umbrella, sunglasses, hat, scarf)</option>}
            <option value="out">The front door</option>
          </select>
        </label>
        {onList && <button type="button" className="btn btn-ghost btn-sm" onClick={onList} aria-label="Show the rooms as a list"><span className="mw-long">Rooms list</span><span className="mw-short">List</span></button>}
        {viewing ? (
          <>
            <button type="button" className="btn btn-sm hw-buy" onClick={viewing.onBuy}><span className="mw-long">{viewing.buy ?? 'Buy this house'}</span><span className="mw-short">{viewing.buy ? 'Move in' : 'Buy'}</span></button>
            <button type="button" className="btn btn-ghost btn-sm mw-home" onClick={viewing.onClose} aria-label="End the tour">✕<span className="mw-long"> End the tour</span><span className="mw-short"> End</span></button>
          </>
        ) : <HomeButton className="btn btn-ghost btn-sm mw-home" label="Home" />}
      </header>

      <p className="mw-hint" aria-hidden={!!panel}>
        {near.outside ? <span>{viewing ? 'Have a look round. Could this be your new home?' : visitor ? `You’re at ${visitor}’s ${plan.flat ? 'block of flats' : 'front door'}.` : 'Home sweet home!'} {plan.flat ? `The flat is ${flatAt}${plan.flat.level ? ': go in and ride the lift up' : ''}.` : 'Open the door to go in.'}</span> : (
          <>
            <span className="mw-hint-keys">{view === 'eyes' ? 'Up and down walk, left and right turn (or drag to look round). C changes the view.' : 'Walk with the arrow keys or WASD, or click where to go. Click something to use it. C: see through your eyes.'}</span>
            <span className="mw-hint-touch">Tap where to walk, or tap something to use it.</span>
          </>
        )}
      </p>
      <p className="vh" aria-live="polite">{where}</p>
      {note && <p className="hw-note" role="status">{note}</p>}
      {asking && (
        <div className="hw-ask" role="status">
          <span><strong>{asking.mine ? `${visitor} is coming to open it for you…` : `You asked ${visitor}: “Can I ${ASK[asking.spot]}?”`}</strong>{!asking.mine && <small>Waiting for them to answer…</small>}</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={cancelAsk}>Never mind</button>
        </div>
      )}
      {asks.length > 0 && (() => {
        const a = asks[0];
        return (
          <div className="hw-ask hw-ask-in" role="alertdialog" aria-labelledby="hw-ask-h">
            <span><strong id="hw-ask-h">{a.name} asks: “Can I {ASK[a.spot]}?”</strong>{asks.length > 1 && <small>{asks.length - 1} more waiting</small>}</span>
            <span className="hw-ask-btns">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => answer(a, 'yes')}>Yes, go ahead</button>
              <button type="button" className="btn btn-soft btn-sm" onClick={() => answer(a, 'mine')}>I’ll open it for you</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => answer(a, 'no')}>No</button>
            </span>
          </div>
        );
      })()}
      {phone && <SliceMapsLayer app="maps" onClose={() => setPhone(false)} />}
      {lift !== null && plan.flat && (
        <p className="hw-lift" role="status" aria-label={`In the lift: floor ${lift}`}>
          <span className="hw-lift-arrow" aria-hidden="true">▲</span>
          <b>{lift === 0 ? 'G' : lift}</b>
          <small>{lift < plan.flat.level ? `going up to ${plan.flat.level}` : 'ding!'}</small>
        </p>
      )}
      {!near.outside && (
        <button type="button" className="btn btn-soft btn-sm hw-view" onClick={flipView} aria-pressed={view === 'eyes'}>
          <Pic id={view === 'eyes' ? 'house' : 'glasses'} size="1.2em" /> {view === 'eyes' ? 'From above' : 'Your eyes'}
        </button>
      )}
      {!near.outside && myPets.length > 0 && !panel && !onSofa && (
        <div className="hw-pets" role="group" aria-label="Your pets">
          {myPets.map((p, i) => (
            <button key={p.id} type="button" className="btn btn-soft btn-sm" onClick={() => feed(i)} disabled={!!feeding}
              aria-label={canFeed(p, dayKey()) ? `Feed ${p.name}` : `${p.name} has had dinner today`}>
              <Pic id="bowl" size="1.2em" /> {feeding === p.id ? `${p.name} is eating…` : canFeed(p, dayKey()) ? `Feed ${p.name}` : `${p.name} is full`}
            </button>
          ))}
        </div>
      )}
      {!near.outside && <p className="hw-room" aria-hidden="true">{near.room?.name ?? ''}{plan.floors > 1 ? <small>{near.floor ? ' · upstairs' : ' · downstairs'}</small> : null}</p>}

      {(panel === 'book' || panel === 'pantry') && (
        <Cooking mode={panel} visitor={borrowed ? undefined : visitor} onStep={cookStep} onClose={() => setPanel(atTable ? 'table' : null)} onShop={() => { setPanel(null); standUp(); saved = null; onSpot('out'); }} />
      )}
      {onSofa && !panel && (
        <section className="hw-remote" aria-label="The TV remote">
          <p className="hw-remote-now">
            {tvCh ? <><b>{CHANNEL_BY[tvCh].num} · {CHANNEL_BY[tvCh].name}</b><span>{tvLine}</span></> : <><b>The TV is off</b><span>Pick a channel to turn it on.</span></>}
          </p>
          <div className="hw-remote-ch" role="group" aria-label="Channels">
            {CHANNELS.map((c) => (
              <button key={c.id} type="button" aria-pressed={tvCh === c.id} onClick={() => setTvCh(c.id)} title={`${c.name}: ${c.blurb}`} aria-label={`${c.num}, ${c.name}`}>
                <b>{c.num}</b><span>{c.short}</span>
              </button>
            ))}
          </div>
          <div className="hw-remote-row">
            {tvCh && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTvCh(null)}>Turn the TV off</button>}
            {!visitor && <button type="button" className="btn btn-soft btn-sm" onClick={() => { standUp(); onSpot('friends'); }}>Play games with friends</button>}
          </div>
        </section>
      )}
      {panel === 'table' && (
        <section className="mw-panel hw-table" role="dialog" aria-label="At the kitchen table" style={{ ['--ac' as string]: '#B07A45' }}>
          <div className="mw-panel-h">
            <h3>At the kitchen table</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPanel(null)}>✕ Close</button>
          </div>
          <div className="hw-table-body">
            <button type="button" className="hw-table-big" onClick={() => setPanel('book')}>
              <Pic id="openbook" size="2em" />
              <span><strong>Read the recipe book</strong><small>Look through the recipes while you sit</small></span>
            </button>
            <h4>Eat something</h4>
            {visitor ? <p className="muted">{`It’s ${visitor}’s food. Ask them!`}</p> : lunch.length ? (
              <ul className="hw-table-food">
                {lunch.map((id, i) => {
                  const r = RECIPE_BY[id];
                  return r ? (
                    <li key={i}>
                      <Pic id={picFor(r.name)} size="1.6em" />
                      <span>{r.name}</span>
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => eat(i)}>Eat</button>
                    </li>
                  ) : null;
                })}
              </ul>
            ) : (
              <p className="muted">Nothing ready to eat. Cook something and a portion is saved for you (and your school lunch).</p>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPanel(null); standUp(); }}>Stand up</button>
          </div>
        </section>
      )}
      {panel === 'drawer' && (() => {
        const w = townWeather(), winter = isWinter(), want = gearFor(w.id, winter);
        return (
          <section className="mw-panel hw-drawer" role="dialog" aria-label="The drawer" style={{ ['--ac' as string]: '#3B6FB6' }}>
            <div className="mw-panel-h">
              <h3>The drawer</h3>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPanel(null)}>✕ Close</button>
            </div>
            <div className="hw-drawer-body">
              <p className="hw-drawer-tip"><Pic name={w.name} size="2em" /><span><strong>{w.name} today</strong>{gearTip(w.id, winter)}</span></p>
              <ul className="hw-drawer-list">
                {GEAR.map((g) => {
                  const on = gear.includes(g.id);
                  return (
                    <li key={g.id} className={want.includes(g.id) ? 'hw-drawer-want' : undefined}>
                      <Pic id={g.pic} size="2.2em" />
                      <span><strong>{g.name}</strong><small>{on ? 'You’re wearing it.' : g.why}</small>{want.includes(g.id) && !on && <em>Good for today</em>}</span>
                      <button type="button" className={on ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'} onClick={() => toggleGear(g.id)} aria-pressed={on}>
                        {on ? 'Put back' : 'Take'}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="muted hw-drawer-note">What you take, you wear everywhere you walk: round the house, round town and at the beach.</p>
            </div>
          </section>
        );
      })()}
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
        <Stick move={(x, z) => { if (x || z) { standUp(); tvIntent.current = false; } scene.current?.setMove(x, z); }} />
        <div className="mw-act">
          {act && !panel && <button type="button" className="btn btn-primary btn-lg" onClick={act.run}>{act.label}</button>}
          {onWalkOut && !visitor && !panel && spot?.spot === 'out' && !near.busy && !pose && (
            <button type="button" className="btn btn-soft btn-lg" onClick={() => { saved = null; onWalkOut(); }}>
              <Pic id="shoe" size="1.1em" /> {myPets.length ? `Walk out with ${myPets.map((p) => p.name).join(' and ')}` : 'Walk out (no car)'}
            </button>
          )}
        </div>
        {!viewing && <TownChat here={near.outside ? undefined : here} className="mw-chat" />}
      </div>
    </div>
  );
}
