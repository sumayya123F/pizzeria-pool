// Slice Maps: the maps app on your phone. Ask it things the way you'd ask a person ("where is curly lane?",
// "bakery bay", "take me to the bank", "nearest gas station", "12 curly lane", "my house"), see the place on
// the town map with how far it is, and get directions. In a drive, Directions sets a waypoint the drive's guide
// arrow and minimap follow (DeliveryDrive's `onNavigate`); anywhere else it shows the route on the map.
// The search itself is game/places.ts; the roads are game/directions.ts.

import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { HOUSE_BY, PAR_SPEED, TOWN, type Pt } from '../../game/drive';
import { distancesFrom, fmtDistance, fmtDriveTime, routeBetween, type Route, type Waypoint } from '../../game/directions';
import { PLACES, goalFor, playerPlace, searchPlaces, type Hit, type Place, type SearchResult } from '../../game/places';
import { useHomes } from '../../mp/homes';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { useMyHouse } from '../../state/house';
import { trapFocus } from '../checkout/ReviewDialog';
import { PhoneMap, type PhoneMapHandle } from './PhoneMap';
import { HomesApp } from './HomesApp';
import { moveCost } from '../../game/realestate';
import { getHome } from '../../state/myHome';
import { fmt } from '../../lib/svg';
import './phone.css';
import { Pic } from '../ui/Pic';
import { setLastPhoneApp } from './lastApp';
import { canVisit } from '../../game/town';
import { fareFor } from '../../game/taxi';
import { wantTaxi } from '../../state/taxiIntent';

export const APP_NAME = 'Slice Maps';

export interface SliceMapsProps {
  onClose: () => void;
  /** You're driving: where the car is (distances are from here, and it's the blue arrow). */
  car?: { x: number; y: number; a: number } | null;
  /** The drive's own destination (shown as a small flag). */
  destination?: { name: string; at: Pt } | null;
  /** In a drive: Directions sets this waypoint. Without it, Directions just shows the route. */
  onNavigate?: (w: Waypoint) => void;
  /** The waypoint the drive is following now, and how to stop following it. */
  navigating?: Waypoint | null;
  onStopNav?: () => void;
  reducedMotion?: boolean;
  /** open on this app (the Homes app, from Snug Harbour Homes) */
  app?: PhoneApp;
  /** The Chat app: how many people are where you are (in the market, in a house). */
  chatHere?: number;
}

export type PhoneApp = 'maps' | 'homes' | 'today' | 'career' | 'search' | 'delivery' | 'chat' | 'remote';
const HouseWalk = lazy(() => import('../house/HouseWalk'));
const TodayApp = lazy(() => import('./TodayApp'));
const CareerApp = lazy(() => import('./CareerApp'));
const SearchApp = lazy(() => import('./SearchApp'));
const DeliveryApp = lazy(() => import('./DeliveryApp'));
const ChatApp = lazy(() => import('./ChatApp'));
const RemoteApp = lazy(() => import('./RemoteApp'));

/** The apps along the bottom of the phone: what it is, its name, its picture. Swipe the row when they don't all fit. */
const DOCK: [PhoneApp, string, string][] = [
  ['maps', 'Maps', 'map'], ['homes', 'Homes', 'house'], ['today', 'Today', 'sun'], ['career', 'Career', 'briefcase'],
  ['search', 'Search', 'magnifier'], ['delivery', 'Delivery', 'scooter'], ['chat', 'Chat', 'smile'], ['remote', 'Remote', 'remote'],
];

/** Quick searches under the search bar before you type. */
const QUICK: string[] = ['Gas', 'Bakery Bay', 'Hospital', 'Bank', 'Pizzeria', 'My house', 'Park', 'School'];

type SpeechCtor = new () => {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
};
const speechCtor = (): SpeechCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

/** Screen pixels at the top of the map under the search bar. */
const TOP = 66;

const clockNow = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');

export function SliceMaps({ onClose, car, destination, onNavigate, navigating, onStopNav, reducedMotion = false, app: firstApp = 'maps', chatHere }: SliceMapsProps) {
  const [app, setApp] = useState<PhoneApp>(firstApp);
  useEffect(() => { setLastPhoneApp(app); }, [app]);
  const [homesSel, setHomesSel] = useState<string | null>(null);
  const [tour, setTour] = useState<string | null>(null);
  const [askBuy, setAskBuy] = useState(false);
  const uid = useId().replace(/:/g, '');
  const homeId = useMyHouse();
  const home = HOUSE_BY[homeId] ?? null;
  // where distances are measured from: the car, else your house, else the pizzeria
  const origin: Pt = car ?? (home ? home.curb : { x: TOWN.start.x, y: TOWN.start.y });
  const fromWhat = car ? 'from you' : home ? 'from home' : 'from the pizzeria';
  const ox = Math.round(origin.x), oy = Math.round(origin.y);
  const roadDist = useMemo(() => distancesFrom({ x: ox, y: oy }), [ox, oy]);
  const distOf = useCallback((p: Place) => roadDist(goalFor(p, { x: ox, y: oy }, TOWN, roadDist)), [roadDist, ox, oy]);
  // players at home right now: on the map with their names, and found by name (the map looks into town while open)
  const homes = useHomes(homeId, true);
  const players = useMemo(() => homes.map((h) => playerPlace(h.name, h.house)), [homes]);
  const opts = useMemo(() => ({ from: { x: ox, y: oy }, distance: distOf, home, players }), [ox, oy, distOf, home, players]);
  const { s: game, store } = usePizzaBuilder();

  const [text, setText] = useState('');
  const [listOpen, setListOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [sel, setSel] = useState<Place | null>(null);
  const [miss, setMiss] = useState<SearchResult | null>(null);
  const [route, setRoute] = useState<Route | null>(null);
  const [whats, setWhats] = useState(false);
  const [started, setStarted] = useState(false);
  const [listening, setListening] = useState(false);
  const [said, setSaid] = useState('');
  const [time, setTime] = useState(clockNow);
  const inputRef = useRef<HTMLInputElement>(null);
  const mapRef = useRef<PhoneMapHandle>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<InstanceType<SpeechCtor> | null>(null);
  const Speech = useMemo(speechCtor, []);

  useEffect(() => { if (app === 'maps') inputRef.current?.focus(); }, [app]);
  useEffect(() => { const t = window.setInterval(() => setTime(clockNow()), 20000); return () => window.clearInterval(t); }, []);
  useEffect(() => () => recRef.current?.abort(), []);
  // the page behind doesn't scroll while the phone is out
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  // live suggestions as you type
  const live = useMemo(() => (text.trim().length >= 2 || /\d/.test(text) ? searchPlaces(text, { ...opts, limit: 6 }, PLACES, true) : null), [text, opts]);
  const options: { hit: Hit; dym: boolean }[] = live ? [...live.hits.map((hit) => ({ hit, dym: false })), ...live.didYouMean.map((hit) => ({ hit, dym: true }))] : [];
  const showList = listOpen && !!live;

  const cardH = () => cardRef.current?.offsetHeight ?? 220;

  const showRoute = useCallback((p: Place) => {
    const goal = goalFor(p, { x: ox, y: oy }, TOWN, roadDist);
    const r = routeBetween({ x: ox, y: oy }, goal);
    setRoute(r);
    requestAnimationFrame(() => mapRef.current?.fit([...(r?.pts ?? []), p.at, { x: ox, y: oy }], { pad: 36, bottom: cardH(), top: TOP }));
    return { r, goal };
  }, [ox, oy, roadDist]);

  /** Directions: the route on the map, and in a drive the waypoint the guide arrow follows. */
  const directions = useCallback((p: Place) => {
    const { goal } = showRoute(p);
    if (onNavigate) {
      onNavigate({ id: p.id, name: p.name, goal, pin: p.at });
      setStarted(true);
    }
  }, [showRoute, onNavigate]);

  /** Show a place; `go` ("take me to…", "how do I get to…"): straight to directions. */
  const select = useCallback((p: Place, go = false) => {
    setSel(p); setMiss(null); setWhats(false); setStarted(false); setListOpen(false); setActive(-1);
    setText(p.name);
    if (go) { directions(p); return; }
    setRoute(null);
    requestAnimationFrame(() => {
      // a street or the highway: all of it; anything else: close up
      const pts = p.edges ? p.edges.flatMap((id) => TOWN.edges[id].pts) : [p.at];
      mapRef.current?.fit(pts, { maxScale: 0.75, bottom: cardH(), top: TOP, pad: 30 });
    });
  }, [directions]);

  const run = useCallback((q: string) => {
    const r = searchPlaces(q, opts);
    setListOpen(false); setActive(-1);
    if (r.hits.length) { select(r.hits[0].place, r.wantsDirections); return; }
    setSel(null); setRoute(null); setMiss(r);
  }, [opts, select]);

  // Directions from a page in the Search app: back to Maps, then find it (once the map is there)
  const [pendingFind, setPendingFind] = useState<string | null>(null);
  const findOnMaps = useCallback((name: string) => { setApp('maps'); setPendingFind(name); }, []);
  useEffect(() => {
    if (app !== 'maps' || !pendingFind) return;
    const q = pendingFind;
    setPendingFind(null);
    const id = requestAnimationFrame(() => run(q));
    return () => cancelAnimationFrame(id);
  }, [app, pendingFind, run]);

  const clear = () => { setText(''); setSel(null); setMiss(null); setRoute(null); setListOpen(false); setActive(-1); inputRef.current?.focus(); mapRef.current?.overview(); };

  const listen = () => {
    if (!Speech) return;
    if (listening) { recRef.current?.stop(); return; }
    try {
      const rec = new Speech();
      rec.lang = navigator.language || 'en-GB';
      rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
      let final = '';
      rec.onresult = (e) => {
        let t = '';
        for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
        final = t;
        setText(t); setSaid(t);
      };
      rec.onerror = () => { setListening(false); };
      rec.onend = () => { setListening(false); recRef.current = null; if (final.trim()) run(final); };
      recRef.current = rec;
      setListening(true); setSaid('');
      rec.start();
    } catch { setListening(false); }
  };

  const onInputKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && options.length) { e.preventDefault(); setListOpen(true); setActive((a) => (a + 1) % options.length); }
    else if (e.key === 'ArrowUp' && options.length) { e.preventDefault(); setListOpen(true); setActive((a) => (a <= 0 ? options.length - 1 : a - 1)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (showList && active >= 0 && options[active]) select(options[active].hit.place, live?.wantsDirections);
      else if (text.trim()) run(text);
    } else if (e.key === 'Escape' && showList) { e.preventDefault(); e.stopPropagation(); setListOpen(false); setActive(-1); }
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();   // the drive behind mustn't steer, honk or skip
    trapFocus(e, onClose);
  };

  const dist = sel ? (route ? route.length : distOf(sel)) : 0;
  const secs = sel ? (route ? route.seconds : dist / PAR_SPEED + 3) : 0;
  const navHere = !!navigating && !!sel && navigating.id === sel.id;
  // a player at home, and you're not driving: drive there from your house to visit
  const visitable = !!sel && sel.kind === 'player' && !onNavigate && !game.trip && !game.shop && !!sel.ref;
  // a place in town, and you're not out already: go there now (drive yourself, or take a taxi to the door)
  const goable = !!sel && sel.kind === 'shop' && !!sel.ref && canVisit(sel.ref) && !onNavigate && !game.trip && !game.shop;
  const taxiFare = goable && sel!.ref !== 'Taxi' && sel!.ref !== 'Market' ? fareFor(dist) : 0;
  const goThere = () => {
    if (!sel?.ref) return;
    onClose();
    if (sel.ref === 'Market') store.openRoomMarket(); else store.driveToPlace(sel.id);
  };
  const takeTaxi = () => {
    if (!sel || !taxiFare || !store.spendWallet(taxiFare, `Taxi to ${sel.name}`)) return;
    wantTaxi({ m: 'ride', to: sel.id, from: { x: ox, y: oy }, fare: taxiFare });
    onClose();
    store.visitPlace('shop:Taxi');
  };
  const status = sel ? `${sel.name}. ${sel.what}, ${sel.address}. ${fmtDistance(dist)} ${fromWhat}, about ${fmtDriveTime(secs)} by car.` : miss ? `${miss.note ?? 'Nothing found.'}${miss.didYouMean.length ? ' Did you mean ' + miss.didYouMean.map((h) => h.place.name).join(', or ') + '?' : ''}` : '';

  // looking round a house for sale: the phone's put away while you do
  if (tour) {
    const end = (buy: boolean) => { setTour(null); setAskBuy(buy); };
    return createPortal(
      <div className="hm-tour">
        <Suspense fallback={<div className="hm-tour-wait">Opening the front door…</div>}>
          <HouseWalk houseId={tour} onSpot={() => end(false)} viewing={home ? { price: fmt(moveCost(tour, getHome().paid).price), onBuy: () => end(true), onClose: () => end(false) } : { price: 'Free', buy: 'Move in here', onBuy: () => end(true), onClose: () => end(false) }} />
        </Suspense>
      </div>,
      document.body,
    );
  }

  return createPortal(
    <div className="sm-bd" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sm-phone" role="dialog" aria-modal="true" aria-labelledby={`${uid}-h`} onKeyDown={onKey}>
        <div className="sm-status" aria-hidden="true">
          <span className="sm-time">{time}</span>
          <span className="sm-notch" />
          <span className="sm-icons"><Signal /><Battery /></span>
        </div>
        {app === 'today' || app === 'career' || app === 'search' || app === 'delivery' || app === 'chat' || app === 'remote' ? (
          <Suspense fallback={<p className="hm-small" role="status">Opening…</p>}>{app === 'chat' ? <ChatApp onClose={onClose} here={chatHere} /> : app === 'remote' ? <RemoteApp onClose={onClose} /> : app === 'today' ? <TodayApp onClose={onClose} /> : app === 'career' ? <CareerApp onClose={onClose} /> : app === 'delivery' ? <DeliveryApp onClose={onClose} /> : <SearchApp onClose={onClose} onFind={findOnMaps} />}</Suspense>
        ) : app === 'homes' ? (
          <HomesApp onClose={onClose} sel={homesSel} setSel={(id) => { setHomesSel(id); setAskBuy(false); }} onTour={setTour} driving={!!car} askBuy={askBuy} />
        ) : (
        <div className="sm-app">
          <h2 id={`${uid}-h`} className="vh">{APP_NAME}</h2>
          <div className="sm-search-row">
            <div className={'sm-search' + (showList ? ' open' : '')}>
              <span className="sm-logo" aria-hidden="true"><Logo /></span>
              <input ref={inputRef} type="search" className="sm-input" value={text} placeholder={`Search ${APP_NAME}`} autoComplete="off" spellCheck={false} enterKeyHint="search"
                role="combobox" aria-expanded={showList} aria-controls={`${uid}-list`} aria-autocomplete="list" aria-label={`Search ${APP_NAME}: a street, a shop, an address, or ask “where is…”`}
                aria-activedescendant={showList && active >= 0 ? `${uid}-o${active}` : undefined}
                onChange={(e) => { setText(e.target.value); setListOpen(true); setActive(-1); }}
                onFocus={() => setListOpen(true)} onKeyDown={onInputKey} />
              {text && <button type="button" className="sm-icon-btn" onClick={clear} aria-label="Clear the search">✕</button>}
              {Speech && (
                <button type="button" className={'sm-icon-btn sm-mic' + (listening ? ' on' : '')} onClick={listen} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Ask out loud'}>
                  <Mic />
                </button>
              )}
            </div>
            <button type="button" className="sm-close" onClick={onClose} aria-label={`Close ${APP_NAME}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
            </button>
          </div>

          {showList && (
            <div className="sm-drop">
              {live!.note && <p className="sm-note">{live!.note}</p>}
              {options.length > 0 ? (
                <ul id={`${uid}-list`} role="listbox" aria-label="Suggestions" className="sm-list">
                  {options.map((o, i) => (
                    <li key={o.hit.place.id + (o.dym ? '-d' : '')} id={`${uid}-o${i}`} role="option" aria-selected={i === active}
                      className={'sm-opt' + (i === active ? ' on' : '') + (o.dym && (i === 0 || !options[i - 1].dym) ? ' first-dym' : '')}
                      onPointerDown={(e) => e.preventDefault()} onClick={() => select(o.hit.place, live!.wantsDirections)} onPointerEnter={() => setActive(i)}>
                      {o.dym && (i === 0 || !options[i - 1].dym) && <span className="sm-dym">Did you mean…</span>}
                      <Pic className="sm-opt-i" name={o.hit.place.what} />
                      <span className="sm-opt-t"><strong>{o.hit.place.name}</strong><small>{o.hit.place.what} · {o.hit.place.kind === 'house' ? 'Slice Street' : o.hit.place.address}</small></span>
                      <span className="sm-opt-d">{fmtDistance(distOf(o.hit.place))}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <ul id={`${uid}-list`} role="listbox" aria-label="Suggestions" className="sm-list">
                  {!live!.note && <li role="option" aria-selected={false} aria-disabled="true" className="sm-opt sm-none">No places match “{text.trim()}” yet</li>}
                </ul>
              )}
            </div>
          )}

          {!text && !sel && !miss && !showList && (
            <div className="sm-quick" role="group" aria-label="Quick searches">
              {QUICK.map((q) => <button key={q} type="button" className="sm-chip" onClick={() => { setText(q); run(q); }}>{q}</button>)}
            </div>
          )}
          {!text && !sel && !miss && !showList && players.length > 0 && (
            <div className="sm-quick sm-friends" role="group" aria-label="Players at home now">
              <span className="sm-friends-h">At home now</span>
              {players.map((p) => <button key={p.id} type="button" className="sm-chip sm-chip-home" onClick={() => select(p)}>{p.name}</button>)}
            </div>
          )}

          {navigating && !navHere && (
            <div className="sm-nav">
              
              <span>Directions to <strong>{navigating.name}</strong></span>
              <button type="button" className="sm-nav-stop" onClick={onStopNav}>✕ Stop</button>
            </div>
          )}

          <div className="sm-map-wrap">
            <PhoneMap ref={mapRef} car={car} center={{ x: ox, y: oy }} pin={sel} destination={destination} players={players} route={route?.pts} reducedMotion={reducedMotion} label={`Town map${sel ? ', showing ' + sel.name : ''}. Drag or use the arrow keys to move it, plus and minus to zoom.`}
              onPick={(p) => select(p)} />
            <div className="sm-zoom">
              <button type="button" onClick={() => mapRef.current?.zoomBy(1.6)} aria-label="Zoom in">+</button>
              <button type="button" onClick={() => mapRef.current?.zoomBy(1 / 1.6)} aria-label="Zoom out">−</button>
              <button type="button" onClick={() => (car ? mapRef.current?.fit([car], { maxScale: 0.7, bottom: sel || miss ? cardH() : 0, top: TOP }) : mapRef.current?.overview())}
                aria-label={car ? 'Show where you are' : 'Show the whole town'}>{car ? <Locate /> : <Globe />}</button>
            </div>
            {listening && <div className="sm-listening" role="status"><span className={'sm-wave' + (reducedMotion ? '' : ' sm-anim')} aria-hidden="true" />{said || 'Listening… ask “where is the bank?”'}</div>}
          </div>

          {sel && (
            <div ref={cardRef} className="sm-card" role="region" aria-label={sel.name}>
              <div className="sm-card-head">
                <Pic className="sm-card-i" name={sel.what} />
                <div className="sm-card-t">
                  <h3>{sel.name}</h3>
                  <p>{sel.what} · {sel.address}</p>
                </div>
                <button type="button" className="sm-icon-btn" onClick={clear} aria-label="Close this place">✕</button>
              </div>
              <p className="sm-card-d"><strong>{fmtDistance(dist)}</strong> {fromWhat} · about <strong>{fmtDriveTime(secs)}</strong> by car</p>
              {started || navHere ? (
                <div className="sm-card-on" role="status">
                  
                  <span>Directions on! Follow the yellow arrow.</span>
                  <button type="button" className="sm-btn sm-btn-go" onClick={onClose}>Drive →</button>
                  <button type="button" className="sm-btn" onClick={() => { onStopNav?.(); setStarted(false); }}>✕ Stop</button>
                </div>
              ) : (
                <div className="sm-card-acts">
                  <button type="button" className="sm-btn sm-btn-go" onClick={() => directions(sel)} aria-pressed={!!route}>
                    <Turn /> {onNavigate ? 'Directions' : route ? 'Route shown' : 'Directions'}
                  </button>
                  {visitable && (
                    <button type="button" className="sm-btn sm-btn-visit" onClick={() => { const h = homes.find((x) => x.house.id === sel.ref); onClose(); store.driveToFriend(sel.ref!, h?.name ?? sel.name); }}>
                      Go visit
                    </button>
                  )}
                  {goable && (
                    <button type="button" className="sm-btn sm-btn-visit" onClick={goThere}>{sel.ref === 'Taxi' ? 'Go to the taxi office' : 'Go there'}</button>
                  )}
                  {taxiFare > 0 && (
                    <button type="button" className="sm-btn sm-btn-taxi" onClick={takeTaxi} disabled={game.wallet < taxiFare}
                      title={game.wallet < taxiFare ? `A taxi costs ${fmt(taxiFare)}: you have ${fmt(game.wallet)}` : undefined}>
                      <Pic id="taxi" /> Taxi · {fmt(taxiFare)}
                    </button>
                  )}
                  {sel.info && (
                    <button type="button" className="sm-btn" onClick={() => setWhats((w) => !w)} aria-expanded={whats} aria-controls={`${uid}-whats`}>
                      What’s here
                    </button>
                  )}
                </div>
              )}
              {whats && sel.info && (
                <ul id={`${uid}-whats`} className="sm-whats">
                  {sel.info.map((x) => <li key={x}>{x}</li>)}
                </ul>
              )}
              {!onNavigate && route && <p className="sm-card-hint">Drive there yourself: the route is on the map.</p>}
            </div>
          )}

          {miss && !sel && (
            <div ref={cardRef} className="sm-card sm-miss" role="region" aria-label="No results">
              <div className="sm-card-head">
                <span className="sm-card-i" aria-hidden="true">?</span>
                <div className="sm-card-t">
                  <h3>Not on the map</h3>
                  <p>{miss.note ?? 'Nothing matches that in Slice Street.'}</p>
                </div>
                <button type="button" className="sm-icon-btn" onClick={clear} aria-label="Close">✕</button>
              </div>
              {miss.didYouMean.length > 0 && (
                <div className="sm-dym-row">
                  <span>Did you mean</span>
                  {miss.didYouMean.map((h) => (
                    <button key={h.place.id} type="button" className="sm-chip" onClick={() => select(h.place, miss.wantsDirections)}>
                      <Pic name={h.place.what} /> {h.place.name}
                    </button>
                  ))}
                </div>
              )}
              {!miss.wantsNearest && miss.query.split(' ').length <= 2 && (
                <p className="sm-card-hint">Looking for a player? Their house shows on the map, with their name, while they’re at home.</p>
              )}
            </div>
          )}
          <p className="vh" role="status" aria-live="polite">{status}</p>
        </div>
        )}
        <nav className="sm-dock" aria-label="Apps">
          {DOCK.map(([id, label, pic]) => (
            <button key={id} type="button" className={app === id ? 'on' : ''} aria-pressed={app === id} onClick={() => setApp(id)}
              ref={(el) => { if (el && app === id) el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }}>
              <Pic id={pic} size="28px" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <span className="sm-homebar" aria-hidden="true" />
      </div>
    </div>,
    document.body,
  );
}

export default SliceMaps;

function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
      <defs><linearGradient id="sm-logo-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFB547" /><stop offset="1" stopColor="#FF5A4E" /></linearGradient></defs>
      <rect width="26" height="26" rx="8" fill="url(#sm-logo-g)" />
      <path d="M4 22 13 4l9 18z" fill="#FFE39A" stroke="#C9461E" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="11" cy="15" r="1.8" fill="#D8342A" /><circle cx="15.5" cy="17.5" r="1.6" fill="#D8342A" />
      <path d="M13 9.6c-1.6 0-2.8 1.2-2.8 2.7 0 2 2.8 4.6 2.8 4.6s2.8-2.6 2.8-4.6c0-1.5-1.2-2.7-2.8-2.7z" fill="#2D7FF9" stroke="#fff" strokeWidth="1" />
    </svg>
  );
}
const Mic = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;
const Turn = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 21.5 12 12 21.5 2.5 12z" fill="currentColor" /><path d="M9 15v-3.2h5.6M12.4 9.4l2.4 2.4-2.4 2.4" fill="none" stroke="var(--sm-go-ink,#fff)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Locate = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 3 10.5l7.5 3 3 7.5z" fill="currentColor" /></svg>;
const Globe = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M3.5 12h17M12 5v14" stroke="currentColor" strokeWidth="1.6" /></svg>;
const Signal = () => <svg width="17" height="11" viewBox="0 0 17 11" aria-hidden="true"><rect x="0" y="7" width="3" height="4" rx="1" fill="currentColor" /><rect x="4.5" y="5" width="3" height="6" rx="1" fill="currentColor" /><rect x="9" y="2.5" width="3" height="8.5" rx="1" fill="currentColor" /><rect x="13.5" y="0" width="3" height="11" rx="1" fill="currentColor" /></svg>;
const Battery = () => <svg width="25" height="12" viewBox="0 0 25 12" aria-hidden="true"><rect x=".5" y=".5" width="21" height="11" rx="3" fill="none" stroke="currentColor" opacity=".5" /><rect x="2" y="2" width="15" height="8" rx="1.6" fill="currentColor" /><path d="M23 4v4c.9-.3 1.5-1.1 1.5-2s-.6-1.7-1.5-2z" fill="currentColor" opacity=".5" /></svg>;
