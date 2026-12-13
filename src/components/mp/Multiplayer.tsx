// Multiplayer: a lobby (create or join a room), then a shared kitchen. Customers order and rate; chefs
// claim tickets, build the pizza together, bake, slice, drive it over and serve. The room logic lives in
// src/mp; this file is only the screens.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { CHEESES, CRUSTS, ICONS, ING, ING_BY, SAUCES, SIZES, CATS, type SizeId } from '../../data/ingredients';
import { DRINKS, MAX_PER_DRINK } from '../../data/drinks';
import { MAX_PER_SIDE, SIDES } from '../../data/sides';
import { bakeResult, eventPerks, sliceResult, type SliceCount } from '../../game/kitchen';
import { HOUSE_BY } from '../../game/drive';
import { ticketLines, type Look, type OrderKind } from '../../game/shop';
import { portionsOf } from '../../lib/pricing';
import { buildPieces, makePortion, uid } from '../../lib/scatter';
import { lsGet, lsSet, defaultPizza } from '../../lib/storage';
import { seeded } from '../../lib/svg';
import type { Pizza } from '../../lib/types';
import { MAX_PORTIONS, MAX_TOPPINGS } from '../../state/store';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Shape } from '../art';
import { DrinkIcon } from '../drinks/DrinkIcon';
import { SideIcon } from '../drinks/SidesPicker';
import { DeliveryDrive } from '../drive/DeliveryDrive';
import { DriveMap } from '../drive/DriveMap';
import { BakedPizza } from '../kitchen/BakedPizza';
import { OvenGame } from '../kitchen/OvenGame';
import { SliceGame } from '../kitchen/SliceGame';
import { Customer, CustomerBody, KindIcon, KIND_LABEL } from '../shop/Customer';
import { CALL_WAIT_MS, EMOTES, MAX_OPEN_PER_CUSTOMER, NAME_MAX } from '../../mp/config';
import { diffPizza } from '../../mp/pizzaOps';
import type { OrderSpec, Player, Role, RoomState, RoomTicket, RosterPlayer, Stage, TransportStatus } from '../../mp/protocol';
import { gradeRoomTicket, isOpen, makeRoomCode, needsCall, normalizeRoomCode, specToTicket } from '../../mp/room';
import { ChefFace, ChefStage, CustomerStage, SayBar, type SayLine } from './MpStage';
import { createRoomSession, type CarEvent, type RoomSession } from '../../mp/session';
import { createRoomTransport, type LinkStatus } from '../../mp/transport';
import { account } from '../../state/account';
import { canPlayNearby, inviteFromHash, nearbyHub } from '../../mp/nearby';
import { InviteNearby, JoinNearby, useNearbyCount } from './Nearby';
import './mp.css';
import { myCar } from '../../state/garage';
import { DriveCard, RoamDrive, WithTogether, useDriving, type DriveRoom } from './DriveTogether';

interface Joined { code: string; role: Role; name: string; at: number }

const ID_KEY = 'pp-mp-id';
const NAME_KEY = 'pp-mp-name';
const LOOK_KEY = 'pp-mp-look';
const SKINS = ['#F6D3B3', '#E8B48F', '#C68A5E', '#A0663F', '#7A4B2C', '#5A3520'];
const HAIRS = ['#2B2118', '#5B3A1E', '#B23A2A', '#D9A84A', '#8A8A8A', '#1E3A6B'];
const SHIRTS = ['#C42F20', '#3B6FB6', '#2F8F46', '#E08A1E', '#7A4FB5', '#2A8C88', '#E86A9A', '#2B2118'];
const COATS = ['#FFFFFF', '#2B2118', '#C42F20', '#3B6FB6', '#2F8F46', '#E08A1E'];
const HAIR_STYLES: { id: Look['hairStyle']; label: string }[] = [{ id: 0, label: 'Short' }, { id: 1, label: 'Bob' }, { id: 2, label: 'Bun' }, { id: 3, label: 'Long' }];
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

/** One id per browser tab (two tabs of one browser are two players), kept across reloads of that tab. */
export function myId(): string {
  let id = '';
  try { id = sessionStorage.getItem(ID_KEY) ?? ''; } catch { /* private mode */ }
  if (!/^[\w.:-]{1,64}$/.test(id)) {
    id = uid('p').replace(/[^\w.:-]/g, '');
    try { sessionStorage.setItem(ID_KEY, id); } catch { /* private mode */ }
  }
  return id;
}
/** What you look like in rooms: the shirt you wear as a customer, the coat you wear as a chef. */
interface MyLooks extends Look { coat: string }
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const randomLooks = (): MyLooks => ({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: Math.floor(Math.random() * 4) as Look['hairStyle'], shirt: pick(SHIRTS), coat: '#FFFFFF' });
function loadLooks(): MyLooks {
  try {
    const l = JSON.parse(lsGet(LOOK_KEY) || 'null');
    if (l && typeof l.skin === 'string' && COLOR_RE.test(l.skin) && COLOR_RE.test(l.hair) && COLOR_RE.test(l.shirt)) {
      return { skin: l.skin, hair: l.hair, shirt: l.shirt, hairStyle: [0, 1, 2, 3].includes(l.hairStyle) ? l.hairStyle : 0, coat: typeof l.coat === 'string' && COLOR_RE.test(l.coat) ? l.coat : '#FFFFFF' };
    }
  } catch { /* new look below */ }
  const l = randomLooks();
  saveLooks(l);
  return l;
}
function saveLooks(l: MyLooks) { lsSet(LOOK_KEY, JSON.stringify(l)); }
/** Your look as the room sees it: chefs wear their coat. */
function lookFor(l: MyLooks, role: Role): Look {
  return { skin: l.skin, hair: l.hair, hairStyle: l.hairStyle, shirt: role === 'chef' ? l.coat : l.shirt };
}
export function myLook(role: Role): Look {
  return lookFor(loadLooks(), role);
}

const STAGE_LABEL: Record<Stage, string> = {
  queued: 'Waiting for a chef', cooking: 'Being made', baking: 'In the oven', slicing: 'Being sliced', delivering: 'On its way', served: 'Ready!', rated: 'Done',
};
const STATUS_LABEL: Record<TransportStatus, string> = { connecting: 'Connecting…', online: 'Connected', offline: 'Offline', full: 'Room full' };

/** Evenly spaced cut angles for a slice count (to draw cuts others made). */
const cutsFor = (count?: number) => (count && count >= 2 ? Array.from({ length: count / 2 }, (_, i) => (i * 180) / (count / 2)) : []);
const heatOf = (t: RoomTicket) => (t.bakeHeat === undefined ? null : t.bakeHeat * 100);

/** Stars when a chef serves: the order match, less the oven and the cutting board. */
export function roomStars(t: RoomTicket): 0 | 1 | 2 | 3 {
  const g = gradeRoomTicket(t).stars;
  const bake = t.bakeScore === undefined ? 2 : 3 - Math.round(t.bakeScore);
  const slice = !t.slices ? 1 : t.slices.count !== t.spec.slices || t.slices.evenness < 0.35 ? 1 : 0;
  return Math.max(0, Math.min(3, g - bake - slice)) as 0 | 1 | 2 | 3;
}

/* ---------- the room connection ---------- */

function useRoom(j: Joined | null) {
  const [state, setState] = useState<RoomState | null>(null);
  const [roster, setRoster] = useState<RosterPlayer[]>([]);
  const [status, setStatus] = useState<TransportStatus>('connecting');
  const [cars, setCars] = useState<Record<string, CarEvent>>({});
  const [emotes, setEmotes] = useState<{ key: number; who: string; emoji: string }[]>([]);
  const [says, setSays] = useState<SayLine[]>([]);
  const [links, setLinks] = useState<LinkStatus>(['connecting', 'connecting']);
  const session = useRef<RoomSession | null>(null);
  const me = useMemo<Player | null>(() => (j ? { id: myId(), name: j.name, role: j.role, look: myLook(j.role), joinedAt: j.at } : null), [j]);
  // driving together: other players' cars round town
  const namesRef = useRef(new Map<string, string>());
  const driving = useDriving(() => namesRef.current, myId());
  const { reset: resetDriving, onDriver } = driving;

  useEffect(() => {
    if (!j || !me) return;
    setState(null); setRoster([]); setStatus('connecting'); setCars({}); setSays([]); setLinks(['connecting', 'connecting']); resetDriving();
    // online (friends on other devices) and this browser's other tabs, both at once
    const transport = createRoomTransport(j.code, setLinks);
    const names = new Map<string, string>();
    namesRef.current = names;
    const s = createRoomSession({
      code: j.code, me, transport,
      onState: setState,
      onRoster: (r) => { r.forEach((p) => names.set(p.id, p.shown)); setRoster(r); },
      onStatus: setStatus,
      onCar: (c) => setCars((m) => ({ ...m, [c.tid]: c })),
      onDriver,
      onEmote: (e) => {
        const key = Math.random();
        setEmotes((xs) => [...xs.slice(-5), { key, who: names.get(e.from) ?? '', emoji: e.emoji }]);
        setTimeout(() => setEmotes((xs) => xs.filter((x) => x.key !== key)), 2600);
      },
      onSay: (e) => {
        setSays((xs) => [...xs.slice(-19), { key: Math.random(), from: e.from, text: e.text, at: Date.now() }]);
      },
    });
    session.current = s;
    return () => { s.leave(); session.current = null; };
  }, [j, me, onDriver, resetDriving]);

  // AI customers the host plays: in the player list, and what they say pops up like anyone's chat
  const bots = state?.bots;
  const allRoster = useMemo<RosterPlayer[]>(() => [...roster, ...(bots ?? []).map((b) => ({ ...b, shown: `${b.name} 🤖`, host: false, self: false, bot: true }))], [roster, bots]);
  const botSays = state?.botSays;
  const heardBots = useRef(new Set<string>());
  useEffect(() => {
    const fresh = (botSays ?? []).filter((l) => !heardBots.current.has(`${l.id}:${l.at}`));
    if (!fresh.length) return;
    for (const l of fresh) heardBots.current.add(`${l.id}:${l.at}`);
    setSays((xs) => [...xs, ...fresh.map((l) => ({ key: Math.random(), from: l.id, text: l.text, at: Date.now() }))].slice(-20));
  }, [botSays]);

  const { book, drivers, onHonk } = driving;
  const drive = useMemo<DriveRoom>(() => ({
    meId: myId(), book, drivers, onHonk, names: () => namesRef.current, send: (m) => session.current?.send(m) ?? false,
  }), [book, drivers, onHonk]);

  return { state, roster: allRoster, status, links, cars, emotes, says, me, drive, say: (text: string) => session.current?.send({ k: 'say', text }) ?? false, send: (m: Parameters<RoomSession['send']>[0]) => session.current?.send(m) ?? false };
}
type Room = ReturnType<typeof useRoom>;

/* ---------- top level ---------- */

export function MultiplayerHub({ onClose }: { onClose: () => void }) {
  const [joined, setJoined] = useState<Joined | null>(null);
  // an invite scanned with the phone's own camera opens the game with it in the address
  const [invite] = useState(() => {
    const i = inviteFromHash(window.location.hash);
    if (i) history.replaceState(null, '', window.location.pathname + window.location.search);
    return i;
  });
  const room = useRoom(joined);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, [joined]);
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  const leave = () => { if (joined) nearbyHub(joined.code).closeAll(); setJoined(null); };

  return createPortal(
    <div className="mp-overlay" role="dialog" aria-modal="true" aria-label="Multiplayer kitchen">
      <div className="mp-wrap" ref={box} tabIndex={-1}>
        {!joined ? <Lobby onJoin={setJoined} onClose={onClose} invite={invite} /> : <RoomScreen j={joined} room={room} onLeave={leave} />}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- lobby ---------- */

function Lobby({ onJoin, onClose, invite }: { onJoin: (j: Joined) => void; onClose: () => void; invite: string | null }) {
  const [nearby, setNearby] = useState<'' | 'scan' | 'invite'>('');
  const [name, setName] = useState(() => lsGet(NAME_KEY) || account.get().session?.user.name || '');
  const [role, setRole] = useState<Role>('chef');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [looks, setLooks] = useState<MyLooks>(loadLooks);
  const changeLooks = (l: MyLooks) => { setLooks(l); saveLooks(l); };
  const go = (c: string) => {
    const n = name.trim().slice(0, NAME_MAX);
    if (!n) { setErr('Type your name first.'); return; }
    lsSet(NAME_KEY, n);
    onJoin({ code: c, role, name: n, at: Date.now() });
  };
  const ready = () => {
    if (name.trim()) return true;
    setErr('Type your name first.');
    document.getElementById('mp-name')?.focus();
    return false;
  };
  const join = (e: FormEvent) => {
    e.preventDefault();
    const c = normalizeRoomCode(code);
    if (!c) { setErr('Room codes are 4 letters, like BXQK.'); return; }
    go(c);
  };
  return (
    <div className="mp-lobby">
      <div className="mp-head">
        <h2>👥 Pizza party</h2>
        <button type="button" className="btn btn-ghost" onClick={onClose}>✕ Close</button>
      </div>
      <p className="mp-intro">Play with friends! Chefs work together in one kitchen, and customers order pizza and rate it.</p>
      {invite && (
        <p className="mp-note nb-invited">📶 A friend nearby invited you. Type your name, pick chef or customer, then tap <strong>Join my friend</strong> at the bottom.</p>
      )}

      <label className="mp-label" htmlFor="mp-name">Your name</label>
      <input id="mp-name" className="input mp-name" maxLength={NAME_MAX} value={name} onChange={(e) => { setName(e.target.value); setErr(''); }} placeholder="e.g. Sam" autoComplete="nickname" />

      <p className="mp-label" id="mp-role">I want to be a…</p>
      <div className="mp-roles" role="radiogroup" aria-labelledby="mp-role">
        <button type="button" role="radio" aria-checked={role === 'chef'} className={'mp-role' + (role === 'chef' ? ' on' : '')} onClick={() => setRole('chef')}>
          <span className="mp-role-e" aria-hidden="true">👩‍🍳</span><strong>Chef</strong><span>Make pizzas together with the other chefs.</span>
        </button>
        <button type="button" role="radio" aria-checked={role === 'customer'} className={'mp-role' + (role === 'customer' ? ' on' : '')} onClick={() => setRole('customer')}>
          <span className="mp-role-e" aria-hidden="true">🙋</span><strong>Customer</strong><span>Order exactly what you want, then rate it.</span>
        </button>
      </div>

      <LookPicker looks={looks} role={role} onChange={changeLooks} />

      <p className="mp-where muted">🌍 Friends on any phone or computer can join with the room code, and so can your other tabs on this device. No internet? Friends on the same wifi can join with <strong>📶 Join nearby</strong>.</p>

      {err && <p className="mp-err" role="alert">{err}</p>}
      <div className="mp-go">
        <button type="button" className="btn btn-primary btn-lg" onClick={() => go(makeRoomCode())}>Start a new room</button>
        <form className="mp-join" onSubmit={join}>
          <label className="vh" htmlFor="mp-code">Room code</label>
          <input id="mp-code" className="input mp-code" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr(''); }} placeholder="CODE" maxLength={6} autoCapitalize="characters" autoComplete="off" />
          <button type="submit" className="btn btn-soft btn-lg">Join</button>
        </form>
      </div>
      {canPlayNearby() && (
        <div className="nb-lobby">
          <button type="button" className={'btn btn-lg ' + (invite ? 'btn-primary' : 'btn-soft')} onClick={() => { if (ready()) setNearby(invite ? 'invite' : 'scan'); }}>
            {invite ? '📶 Join my friend' : '📶 Join nearby (no internet)'}
          </button>
          <span className="muted">Same wifi as a friend who is in a room? Scan their code to join, no internet needed.</span>
        </div>
      )}
      {nearby && <JoinNearby invite={nearby === 'invite' ? invite ?? undefined : undefined} onClose={() => setNearby('')} onJoined={(room) => { setNearby(''); if (room.startsWith('C-')) setErr('That invite is for Chef Challenges. Open 🏆 Chef Challenges, then 👥 Play with friends, and join there.'); else go(room); }} />}
    </div>
  );
}

/** Choose what you look like: a full-body preview for customers, the chef in their hat and coat for chefs. */
function LookPicker({ looks, role, onChange }: { looks: MyLooks; role: Role; onChange: (l: MyLooks) => void }) {
  const set = (patch: Partial<MyLooks>) => onChange({ ...looks, ...patch });
  const chef = role === 'chef';
  const swatches = (label: string, colors: string[], value: string, k: 'skin' | 'hair' | 'shirt' | 'coat', names?: string[]) => (
    <div className="mp-look-row">
      <p className="mp-label" id={`mp-look-${k}`}>{label}</p>
      <div className="mp-swatches" role="radiogroup" aria-labelledby={`mp-look-${k}`}>
        {colors.map((c, i) => (
          <button key={c} type="button" role="radio" aria-checked={value === c} aria-label={names?.[i] ?? `${label} ${i + 1}`}
            className={'mp-swatch' + (value === c ? ' on' : '')} style={{ background: c }} onClick={() => set({ [k]: c })} />
        ))}
      </div>
    </div>
  );
  return (
    <section className="mp-look" aria-labelledby="mp-look-h">
      <div className="mp-look-pre" aria-hidden="true">
        {chef ? <ChefFace look={lookFor(looks, 'chef')} size={120} /> : <div className="mp-look-body"><CustomerBody look={lookFor(looks, 'customer')} mood="happy" /></div>}
      </div>
      <div className="mp-look-opts">
        <div className="mp-look-h">
          <h3 id="mp-look-h">{chef ? 'Your chef look' : 'Your look'}</h3>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange({ ...randomLooks(), coat: chef ? pick(COATS) : looks.coat, shirt: chef ? looks.shirt : pick(SHIRTS) })}>🎲 Surprise me</button>
        </div>
        {swatches('Skin', SKINS, looks.skin, 'skin')}
        {swatches('Hair colour', HAIRS, looks.hair, 'hair', ['Black hair', 'Brown hair', 'Red hair', 'Blond hair', 'Grey hair', 'Blue hair'])}
        <div className="mp-look-row">
          <p className="mp-label" id="mp-look-style">Hairstyle</p>
          <div className="mp-chips" role="radiogroup" aria-labelledby="mp-look-style">
            {HAIR_STYLES.map((h) => (
              <button key={h.id} type="button" role="radio" aria-checked={looks.hairStyle === h.id} className={'chip' + (looks.hairStyle === h.id ? ' on' : '')} onClick={() => set({ hairStyle: h.id })}>{h.label}</button>
            ))}
          </div>
        </div>
        {chef ? swatches('Chef coat', COATS, looks.coat, 'coat', ['White coat', 'Black coat', 'Red coat', 'Blue coat', 'Green coat', 'Orange coat'])
          : swatches('Shirt', SHIRTS, looks.shirt, 'shirt', ['Red shirt', 'Blue shirt', 'Green shirt', 'Orange shirt', 'Purple shirt', 'Teal shirt', 'Pink shirt', 'Black shirt'])}
      </div>
    </section>
  );
}

/* ---------- in a room ---------- */

function RoomScreen({ j, room, onLeave }: { j: Joined; room: Room; onLeave: () => void }) {
  const { s, store } = usePizzaBuilder();
  const [roaming, setRoaming] = useState(false);
  const { state, roster, status, links, emotes, me } = room;
  const net = links[0] === 'online';
  const tabs = links[1] === 'online';
  const nearbyN = useNearbyCount(j.code);
  const [inviting, setInviting] = useState(false);
  const [copied, setCopied] = useState(false);
  const prevRoster = useRef(0);
  useEffect(() => {
    if (roster.length > prevRoster.current && prevRoster.current) store.sfx('join');
    prevRoster.current = roster.length;
  }, [roster.length, store]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.kt-bd, .dv-bd, .nb-dlg')) onLeave(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onLeave]);
  const heard = useRef(0);
  useEffect(() => {
    const last = room.says[room.says.length - 1];
    if (last && last.key !== heard.current) { heard.current = last.key; if (last.from !== me?.id) store.sfx('pop'); }
  }, [room.says, me, store]);
  const copy = () => {
    navigator.clipboard?.writeText(j.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {});
  };
  const team = state?.team;
  return (
    <div className="mp-room">
      <div className="mp-head">
        <div className="mp-code-box">
          <span className="muted">Room</span>
          <strong className="mp-code-big">{j.code}</strong>
          <button type="button" className="btn btn-soft btn-sm" onClick={copy}>{copied ? 'Copied!' : 'Copy code'}</button>
          <span className={`mp-status st-${status}`}>{status === 'online' ? (net ? '🌍 Online' : nearbyN ? '📶 Nearby' : '💻 This device only') : STATUS_LABEL[status]}{nearbyN > 0 && net ? ' · 📶' : ''}</span>
          {canPlayNearby() && <button type="button" className="btn btn-soft btn-sm" onClick={() => setInviting(true)}>📶 Add a friend nearby{nearbyN ? ` (${nearbyN})` : ''}</button>}
        </div>
        <button type="button" className="btn btn-ghost" onClick={onLeave}>Leave room</button>
      </div>
      {inviting && <InviteNearby code={j.code} onClose={() => setInviting(false)} />}

      {status === 'full' && <p className="mp-err" role="alert">This room is full. Try another code.</p>}
      {status === 'offline' && <p className="mp-err" role="alert">Can’t reach the online server or your other tabs right now. Check your internet connection.</p>}
      {status === 'online' && !net && tabs && links[0] !== 'connecting' && (
        <p className="mp-note">No internet right now, so friends can’t join with the code. Friends on the same wifi can still join: tap <strong>📶 Add a friend nearby</strong>.</p>
      )}

      <div className="mp-grid">
        <main className="mp-main">
          {!state ? <p className="mp-wait">{status === 'connecting' ? 'Joining the room…' : 'Waiting for the kitchen…'}</p>
            : j.role === 'customer' ? <CustomerView room={room} state={state} />
              : <ChefView room={room} state={state} />}
        </main>
        <aside className="mp-side">
          <DriveCard drivers={room.drive.drivers} onDrive={() => setRoaming(true)} />
          <section className="mp-card">
            <h3>Team score</h3>
            <div className="mp-score">
              <span><strong>{team?.served ?? 0}</strong> served</span>
              <span><strong>{team && team.served ? (team.stars / team.served).toFixed(1) : '–'}</strong> ★ avg</span>
              <span><strong>{team && team.ratings ? (team.ratingSum / team.ratings).toFixed(1) : '–'}</strong> /5 rating</span>
              <span><strong>${(team?.tips ?? 0).toFixed(2)}</strong> tips</span>
            </div>
          </section>
          <section className="mp-card">
            <h3>Players ({roster.length})</h3>
            <ul className="mp-roster">
              {roster.map((p) => (
                <li key={p.id}>
                  <Customer look={p.look} mood="happy" size={30} />
                  <span>{p.shown}{p.self ? ' (you)' : ''}</span>
                  <span className="mp-tag">{p.role === 'chef' ? '👩‍🍳 Chef' : p.bot ? '🤖 AI customer' : '🙋 Customer'}{p.host ? ' · 👑' : ''}</span>
                </li>
              ))}
            </ul>
            <div className="mp-emotes" aria-label="Send an emote">
              {EMOTES.map((e) => <button key={e} type="button" className="mp-emote" onClick={() => room.send({ k: 'emote', e })} aria-label={`Send ${e}`}>{e}</button>)}
            </div>
          </section>
          <section className="mp-card">
            <h3>Kitchen news</h3>
            <ul className="mp-feed" aria-live="polite">
              {(state?.feed ?? []).slice(-8).reverse().map((f) => <li key={f.at + f.text}>{f.text}</li>)}
              {!state?.feed.length && <li className="muted">Nothing yet. {me?.role === 'chef' ? 'Waiting for orders!' : 'Place the first order!'}</li>}
            </ul>
          </section>
        </aside>
      </div>
      {roaming && <RoamDrive room={room.drive} car={myCar(s.owned)} sfx={store.sfx.bind(store)} reduced={store.reduced()} onClose={() => setRoaming(false)} />}
      <div className="mp-floaters" aria-live="polite">
        {emotes.map((e) => <div key={e.key} className="mp-floater"><span>{e.emoji}</span><small>{e.who}</small></div>)}
      </div>
    </div>
  );
}

/* ---------- customer ---------- */

const emptySpec = (): OrderSpec => ({ size: 'M', crust: 'classic', sauce: 'tomato', cheese: 'regular', toppings: {}, drinks: {}, sides: {}, slices: 8, kind: 'counter' });

function specPizza(spec: OrderSpec): Pizza {
  const tops = Object.entries(spec.toppings).flatMap(([id, n]) => Array.from({ length: n }, () => id));
  return { ...defaultPizza(), size: spec.size, crust: spec.crust, sauce: spec.sauce, cheese: spec.cheese, pieces: buildPieces(tops, seeded(7)) };
}

function CustomerView({ room, state }: { room: Room; state: RoomState }) {
  const { store } = usePizzaBuilder();
  const mine = state.tickets.filter((t) => t.customerId === room.me?.id);
  const open = mine.filter(isOpen).length;
  const [ordering, setOrdering] = useState(!mine.length);
  const chefs = room.roster.filter((p) => p.role === 'chef').length;
  const here = (t: RoomTicket) => {
    if (room.send({ k: 'here', tid: t.id })) { room.say('That’s me! 🙋'); store.sfx('pop'); }
  };
  const place = (spec: OrderSpec) => {
    if (room.send({ k: 'order', spec })) {
      store.sfx('bell');
      store.bumpStats({ mpOrders: 1 });
      setOrdering(false);
    }
  };
  return (
    <div className="mp-cust">
      <div className="mps">
        <CustomerStage state={state} roster={room.roster} me={room.me?.id ?? ''} says={room.says} onHere={here} />
        <SayBar says={room.says} roster={room.roster} me={room.me?.id ?? ''} onSay={room.say} />
      </div>
      {!chefs && <p className="mp-note">No chefs here yet. Share the room code with a friend who wants to cook!</p>}
      {ordering ? <OrderForm onPlace={place} onCancel={mine.length ? () => setOrdering(false) : undefined} />
        : open < MAX_OPEN_PER_CUSTOMER && <button type="button" className="btn btn-primary btn-lg" onClick={() => setOrdering(true)}>🍕 Order another pizza</button>}
      <div className="mp-orders">
        {[...mine].reverse().map((t) => <MyOrder key={t.id} t={t} room={room} onHere={() => here(t)} />)}
      </div>
    </div>
  );
}

function Counter({ n, max, onChange, label }: { n: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <span className="mp-count">
      <button type="button" onClick={() => onChange(Math.max(0, n - 1))} disabled={!n} aria-label={`One less ${label}`}>−</button>
      <span aria-label={`${n} ${label}`}>{n}</span>
      <button type="button" onClick={() => onChange(Math.min(max, n + 1))} disabled={n >= max} aria-label={`One more ${label}`}>+</button>
    </span>
  );
}

function Chips<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: { id: T; label: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="mp-field">
      <p className="mp-label">{label}</p>
      <div className="mp-chips" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.id)} type="button" role="radio" aria-checked={value === o.id} className={'chip' + (value === o.id ? ' on' : '')} onClick={() => onPick(o.id)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

function IngIcon({ id, size = 34 }: { id: string; size?: number }) {
  return <svg width={size} height={size} viewBox="-14 -14 28 28" aria-hidden="true">{ICONS[id].map((v, i) => <Shape key={i} v={v} />)}</svg>;
}

function OrderForm({ onPlace, onCancel }: { onPlace: (s: OrderSpec) => void; onCancel?: () => void }) {
  const [spec, setSpec] = useState<OrderSpec>(emptySpec);
  const [err, setErr] = useState('');
  const set = <K extends keyof OrderSpec>(k: K, v: OrderSpec[K]) => { setSpec((s) => ({ ...s, [k]: v })); setErr(''); };
  const count = (rec: Record<string, number>, id: string, n: number) => {
    const out = { ...rec };
    if (n > 0) out[id] = n; else delete out[id];
    return out;
  };
  const pizza = useMemo(() => specPizza(spec), [spec]);
  const kinds = Object.keys(spec.toppings).length;
  const submit = () => {
    if (spec.kind === 'delivery' && !spec.houseId) { setErr('Tap your house on the map so the chef knows where to drive.'); return; }
    onPlace(spec);
  };
  return (
    <section className="mp-card mp-order" aria-labelledby="mp-order-h">
      <div className="mp-order-h">
        <h3 id="mp-order-h">Your order</h3>
        {onCancel && <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>}
      </div>
      <div className="mp-order-g">
        <div>
          <Chips label="Size" value={spec.size} options={SIZES.map((s) => ({ id: s.id, label: s.label }))} onPick={(v: SizeId) => set('size', v)} />
          <Chips label="Crust" value={spec.crust} options={CRUSTS.map((s) => ({ id: s.id, label: s.label }))} onPick={(v) => set('crust', v)} />
          <Chips label="Sauce" value={spec.sauce} options={SAUCES.map((s) => ({ id: s.id, label: s.label }))} onPick={(v) => set('sauce', v)} />
          <Chips label="Cheese" value={spec.cheese} options={CHEESES.map((s) => ({ id: s.id, label: s.label }))} onPick={(v) => set('cheese', v)} />
          <Chips label="Slices" value={spec.slices} options={[4, 6, 8].map((n) => ({ id: n as SliceCount, label: `${n} slices` }))} onPick={(v) => set('slices', v)} />
          <Chips label="How do you want it?" value={spec.kind} options={(['counter', 'pickup', 'delivery'] as OrderKind[]).map((k) => ({ id: k, label: KIND_LABEL[k] }))} onPick={(v) => set('kind', v)} />
        </div>
        <div className="mp-preview">
          <BakedPizza pizza={pizza} heat={null} cuts={cutsFor(spec.slices)} label="Preview of your pizza" />
        </div>
      </div>

      {spec.kind === 'delivery' && (
        <div className="mp-field">
          <p className="mp-label">Pick your house {spec.houseId && <strong className="mp-addr">📍 {HOUSE_BY[spec.houseId]?.label}</strong>}</p>
          <div className="mp-map"><DriveMap houseId={spec.houseId} onPickHouse={(id) => set('houseId', id)} size={440} /></div>
        </div>
      )}

      <div className="mp-field">
        <p className="mp-label">Toppings <span className="muted">({kinds}/{MAX_TOPPINGS})</span></p>
        {CATS.map((c) => (
          <div key={c.id} className="mp-tops">
            {ING.filter((i) => i.cat === c.id).map((i) => {
              const n = spec.toppings[i.id] ?? 0;
              return (
                <div key={i.id} className={'mp-top' + (n ? ' on' : '')}>
                  <IngIcon id={i.id} />
                  <span className="mp-top-n">{i.name}</span>
                  <Counter n={n} max={n || kinds < MAX_TOPPINGS ? MAX_PORTIONS : 0} label={i.name} onChange={(v) => set('toppings', count(spec.toppings, i.id, v))} />
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mp-field">
        <p className="mp-label">Drinks</p>
        <div className="mp-tops">
          {DRINKS.map((d) => (
            <div key={d.id} className={'mp-top' + (spec.drinks[d.id] ? ' on' : '')}>
              <DrinkIcon drink={d} size={34} /><span className="mp-top-n">{d.name}</span>
              <Counter n={spec.drinks[d.id] ?? 0} max={Math.min(3, MAX_PER_DRINK)} label={d.name} onChange={(v) => set('drinks', count(spec.drinks, d.id, v))} />
            </div>
          ))}
        </div>
      </div>
      <div className="mp-field">
        <p className="mp-label">Sides &amp; desserts</p>
        <div className="mp-tops">
          {SIDES.map((d) => (
            <div key={d.id} className={'mp-top' + (spec.sides[d.id] ? ' on' : '')}>
              <SideIcon side={d} size={34} /><span className="mp-top-n">{d.name}</span>
              <Counter n={spec.sides[d.id] ?? 0} max={Math.min(3, MAX_PER_SIDE)} label={d.name} onChange={(v) => set('sides', count(spec.sides, d.id, v))} />
            </div>
          ))}
        </div>
      </div>
      {err && <p className="mp-err" role="alert">{err}</p>}
      <button type="button" className="btn btn-primary btn-lg mp-place" onClick={submit}>Place order</button>
    </section>
  );
}

function StageTrack({ t }: { t: RoomTicket }) {
  const steps: Stage[] = ['queued', 'cooking', 'baking', 'slicing', ...(t.spec.kind === 'delivery' ? ['delivering' as Stage] : []), 'served'];
  const at = t.stage === 'rated' ? steps.length - 1 : steps.indexOf(t.stage);
  const names: Partial<Record<Stage, string>> = { queued: 'Ordered', cooking: 'Toppings', baking: 'Oven', slicing: 'Slicing', delivering: 'Driving', served: 'Ready' };
  return (
    <ol className="mp-track" aria-label={`Order status: ${STAGE_LABEL[t.stage]}`}>
      {steps.map((s, i) => <li key={s} className={i < at ? 'done' : i === at ? 'now' : ''}>{names[s]}</li>)}
    </ol>
  );
}

function MyOrder({ t, room, onHere }: { t: RoomTicket; room: Room; onHere: () => void }) {
  const { store } = usePizzaBuilder();
  const [rating, setRating] = useState(0);
  const [tip, setTip] = useState(1);
  const car = room.cars[t.id];
  const chefNames = t.chefs.map((id) => room.roster.find((p) => p.id === id)?.shown).filter(Boolean);
  const last = useRef(t.stage);
  useEffect(() => {
    if (last.current !== t.stage && t.stage === 'served') store.sfx(t.spec.kind === 'delivery' ? 'arrive' : 'ding');
    last.current = t.stage;
  }, [t.stage, t.spec.kind, store]);
  const lastCall = useRef(t.called);
  useEffect(() => {
    if (t.called === 'coming' && lastCall.current !== 'coming') store.sfx('bell');
    lastCall.current = t.called;
  }, [t.called, t.calledAt, store]);
  const calling = isOpen(t) && t.called === 'coming';
  const rate = () => { if (rating && room.send({ k: 'rate', tid: t.id, rating, tip })) store.sfx(rating >= 4 ? 'cheer' : 'pop'); };
  return (
    <article className={`mp-card mp-mine st-${t.stage}`}>
      <div className="mp-mine-h">
        <h3>{t.no !== undefined && <span className="mp-no" aria-label={`Order number ${t.no}`}><small>No.</small>{t.no}</span>}<KindIcon kind={t.spec.kind} /> {SIZES.find((s) => s.id === t.spec.size)?.name} pizza · {KIND_LABEL[t.spec.kind]}</h3>
        {(t.stage === 'queued' || t.stage === 'cooking') && <button type="button" className="btn btn-ghost btn-sm" onClick={() => room.send({ k: 'cancel', tid: t.id })}>Cancel order</button>}
      </div>
      <StageTrack t={t} />
      {calling && (
        <div className="mp-call" role="alert">
          <p><span aria-hidden="true">📣 </span>“Number {t.no}!” That’s your order. {t.spec.kind === 'pickup' ? 'Come in and pick it up.' : 'Go up to the counter.'}</p>
          <button type="button" className="btn btn-primary" onClick={onHere}>🙋 That’s me!</button>
        </div>
      )}
      {isOpen(t) && t.called === 'here' && <p className="mp-note">You’re at the counter with ticket {t.no}. The chef is handing you your order…</p>}
      <div className="mp-mine-g">
        <BakedPizza className="mp-live" pizza={t.pizza} heat={heatOf(t)} cuts={cutsFor(t.slices?.count)} label="Your pizza as the chefs make it" />
        <div>
          <p className="mp-stage">{STAGE_LABEL[t.stage]}</p>
          {chefNames.length > 0 && <p className="muted">Chefs: {chefNames.join(', ')}</p>}
          {t.stage === 'delivering' && t.spec.houseId && (
            <div className="mp-map"><DriveMap houseId={t.spec.houseId} car={car} size={300} /></div>
          )}
          {(t.stage === 'served' || t.stage === 'rated') && (
            <p className="mp-stars" aria-label={`The kitchen scored ${t.stars ?? 0} out of 3 stars`}>Kitchen score: {'★'.repeat(t.stars ?? 0)}{'☆'.repeat(3 - (t.stars ?? 0))}</p>
          )}
          {t.stage === 'served' && (
            <div className="mp-rate">
              <p className="mp-label" id={`rate-${t.id}`}>How was it?</p>
              <div className="mp-rate-stars" role="radiogroup" aria-labelledby={`rate-${t.id}`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} stars`} className={n <= rating ? 'on' : ''} onClick={() => setRating(n)}>★</button>
                ))}
              </div>
              <p className="mp-label">Tip</p>
              <div className="mp-chips">
                {[0, 1, 2, 5].map((n) => <button key={n} type="button" className={'chip' + (tip === n ? ' on' : '')} aria-pressed={tip === n} onClick={() => setTip(n)}>{n ? `$${n}` : 'No tip'}</button>)}
              </div>
              <button type="button" className="btn btn-primary" disabled={!rating} onClick={rate}>Send rating</button>
            </div>
          )}
          {t.stage === 'rated' && <p>You gave it {'★'.repeat(t.rating ?? 0)}{t.tip ? ` and a $${t.tip.toFixed(2)} tip` : ''}. Thanks!</p>}
        </div>
      </div>
    </article>
  );
}

/* ---------- chef ---------- */

type Station = { tid: string; kind: 'oven' | 'slice' | 'drive' } | null;

function ChefView({ room, state }: { room: Room; state: RoomState }) {
  const { s, store } = usePizzaBuilder();
  const me = room.me!;
  const [sel, setSel] = useState<string | null>(null);
  const [station, setStation] = useState<Station>(null);
  const open = state.tickets.filter(isOpen);
  const done = state.tickets.filter((t) => !isOpen(t)).slice(-4).reverse();
  const t = state.tickets.find((x) => x.id === sel) ?? null;
  const name = (id: string) => room.roster.find((p) => p.id === id)?.shown ?? 'a chef';
  const seen = useRef(new Set<string>());
  useEffect(() => {
    let fresh = false;
    for (const x of open) if (!seen.current.has(x.id)) { seen.current.add(x.id); fresh = true; }
    if (fresh) store.sfx('bell');
  }, [open, store]);
  // the ticket was served or cancelled: back to the queue
  useEffect(() => { if (sel && (!t || !isOpen(t))) { setSel(null); setStation(null); } }, [sel, t]);

  const work = (x: RoomTicket) => {
    if (!x.chefs.includes(me.id)) room.send({ k: 'claim', tid: x.id });
    setSel(x.id);
  };
  const edit = (x: RoomTicket, next: Pizza) => {
    const ops = diffPizza(x.pizza, next);
    if (ops.length) room.send({ k: 'edit', tid: x.id, ops });
  };
  const startStation = (x: RoomTicket, kind: 'oven' | 'slice' | 'drive') => {
    const stage: Stage = kind === 'oven' ? 'baking' : kind === 'slice' ? 'slicing' : 'delivering';
    if (room.send({ k: 'stage', tid: x.id, stage, busy: true })) { setStation({ tid: x.id, kind }); store.sfx(kind === 'oven' ? 'sizzle' : kind === 'drive' ? 'start' : 'tap'); }
  };
  const call = (x: RoomTicket) => {
    if (room.send({ k: 'call', tid: x.id })) { room.say(`Number ${x.no}!`); store.sfx('ding'); }
  };
  const serve = (x: RoomTicket) => {
    const stars = roomStars(x);
    if (room.send({ k: 'serve', tid: x.id, stars })) {
      store.sfx(stars === 3 ? 'cheer' : stars ? 'chaching' : 'aww');
      store.bumpStats({ mpServed: 1 });
    }
  };

  const st = station && t && station.tid === t.id && (!t.busyBy || t.busyBy === me.id) ? station : null;
  const car = myCar(s.owned);
  const sfx = store.sfx.bind(store);

  return (
    <div className="mp-chef">
      <div className="mps">
        <ChefStage state={state} roster={room.roster} me={me.id} focus={sel} says={room.says} />
        <SayBar says={room.says} roster={room.roster} me={me.id} onSay={room.say} />
      </div>
      <section className="mp-card">
        <div className="mp-order-h">
          <h3>Order tickets ({open.length})</h3>
          <button type="button" className={'btn btn-sm ' + (state.botsOn ? 'btn-soft' : 'btn-primary')} aria-pressed={!!state.botsOn}
            onClick={() => room.send({ k: 'bots', on: !state.botsOn })}>
            🤖 AI customers: {state.botsOn ? 'On' : 'Off'}
          </button>
        </div>
        {!open.length && <p className="muted">No orders yet. When a customer orders, their ticket pops up here.{!state.botsOn ? ' No friends around? Turn on AI customers and they’ll walk in and order.' : ' AI customers are on their way in…'}</p>}
        <ul className="mp-queue">
          {open.map((x) => (
            <li key={x.id} className={(x.id === sel ? 'on ' : '') + `st-${x.stage}`}>
              <Customer look={x.look} mood="waiting" size={40} />
              <div className="mp-q-t">
                <strong>{x.no !== undefined && <span className="mp-no sm">{x.no}</span>}{x.customerName}</strong>
                <span><KindIcon kind={x.spec.kind} /> {SIZES.find((z) => z.id === x.spec.size)?.name} · {x.called === 'coming' ? `Called (No. ${x.no})` : x.called === 'here' ? 'At the counter' : STAGE_LABEL[x.stage]}</span>
                {x.chefs.length > 0 && <span className="muted">👩‍🍳 {x.chefs.map(name).join(', ')}</span>}
              </div>
              <button type="button" className={'btn btn-sm ' + (x.id === sel ? 'btn-soft' : 'btn-primary')} onClick={() => work(x)} aria-pressed={x.id === sel}>
                {x.id === sel ? 'Working on it' : x.chefs.includes(me.id) ? 'Open' : x.chefs.length ? 'Help out' : 'Make it'}
              </button>
            </li>
          ))}
        </ul>
        {done.length > 0 && (
          <p className="mp-done muted">Just finished: {done.map((x) => `${x.no !== undefined ? `#${x.no} ` : ''}${x.customerName} ${'★'.repeat(x.stars ?? 0) || '☆'}${x.rating ? ` (rated ${x.rating}/5)` : ''}`).join(' · ')}</p>
        )}
      </section>

      {t && <Workbench t={t} busyName={t.busyBy && t.busyBy !== me.id ? name(t.busyBy) : null}
        onEdit={(next) => edit(t, next)} onStation={(k) => startStation(t, k)} onServe={() => serve(t)} onCall={() => call(t)}
        onLeave={() => { room.send({ k: 'unclaim', tid: t.id }); setSel(null); }} />}

      {st && t && st.kind === 'oven' && (
        <OvenGame pizza={t.pizza} zone={s.owned.includes('pizza-peel') ? 4 : 0} sfx={sfx} title={`${t.customerName}’s pizza: into the oven!`}
          onDone={(heat) => {
            const b = bakeResult(heat, s.owned.includes('pizza-peel') ? 4 : 0);
            room.send({ k: 'stage', tid: t.id, stage: 'baking', bakeHeat: heat / 100, bakeScore: 3 - b.penalty, busy: false });
            setStation(null);
          }} />
      )}
      {st && t && st.kind === 'slice' && (
        <SliceGame pizza={t.pizza} heat={heatOf(t)} wanted={t.spec.slices} sfx={sfx} reduced={store.reduced()}
          onDone={(angles) => {
            const r = sliceResultFor(angles, t.spec.slices, s.owned.includes('pizza-wheel'));
            room.send({ k: 'stage', tid: t.id, stage: 'slicing', slices: { count: r.count, evenness: r.evenness }, busy: false });
            setStation(null);
          }} />
      )}
      {st && t && st.kind === 'drive' && (
        <WithTogether key={t.id} room={room.drive} car={car} tid={t.id} sfx={sfx}>
          {(together) => (
            <DeliveryDrive customerName={t.customerName} houseId={t.spec.houseId ?? ''} car={car} weather={eventPerks('none').weather}
              reducedMotion={store.reduced()} sfx={sfx} together={together}
              onDone={(r) => {
                room.send({ k: 'stage', tid: t.id, stage: 'delivering', drive: { seconds: r.seconds, bumps: r.bumps, stars: r.stars }, busy: false });
                setStation(null);
              }} />
          )}
        </WithTogether>
      )}
    </div>
  );
}

function sliceResultFor(angles: number[], wanted: SliceCount, wheel: boolean) {
  return sliceResult(angles, wanted, wheel ? 0.15 : 0);
}

/** Seconds since this client saw the ticket's number called (counts on this client's own clock). */
function useSinceCalled(t: RoomTicket): number {
  const [seen, setSeen] = useState<{ key: string; at: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const key = `${t.id}:${t.calledAt ?? ''}`;
  const coming = t.called === 'coming';
  useEffect(() => { if (coming) setSeen((x) => (x?.key === key ? x : { key, at: Date.now() })); }, [coming, key]);
  useEffect(() => {
    if (!coming) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [coming]);
  return coming && seen?.key === key ? Math.max(0, now - seen.at) : 0;
}

function Workbench({ t, busyName, onEdit, onStation, onServe, onCall, onLeave }: {
  t: RoomTicket; busyName: string | null;
  onEdit: (next: Pizza) => void; onStation: (k: 'oven' | 'slice' | 'drive') => void; onServe: () => void; onCall: () => void; onLeave: () => void;
}) {
  const since = useSinceCalled(t);
  const p = t.pizza;
  const building = t.stage === 'queued' || t.stage === 'cooking';
  const baked = t.bakeHeat !== undefined;
  const sliced = !!t.slices;
  const delivery = t.spec.kind === 'delivery';
  const lines = ticketLines(p, specToTicket(t), ['size', 'crust', 'drinks']);
  const portions = portionsOf(p.pieces);
  const busy = !!busyName;
  const addTop = (id: string) => {
    const mine = portions.find((x) => x.id === id);
    if (mine && mine.count >= MAX_PORTIONS) return;
    if (!mine && portions.length >= MAX_TOPPINGS) return;
    onEdit({ ...p, pieces: p.pieces.concat(makePortion(id, null, p.pieces, Math.random)) });
  };
  const removeTop = (id: string) => {
    const mine = portions.find((x) => x.id === id);
    if (!mine) return;
    const last = mine.portionIds[mine.portionIds.length - 1];
    onEdit({ ...p, pieces: p.pieces.filter((x) => x.portionId !== last) });
  };
  const setCount = (k: 'drinks' | 'sides', id: string, n: number) => {
    const rec = { ...p[k] };
    if (n > 0) rec[id] = n; else delete rec[id];
    onEdit({ ...p, [k]: rec });
  };
  const wantDrinks = Object.keys(t.spec.drinks);
  const wantSides = Object.keys(t.spec.sides);
  const extraDrinks = Object.keys(p.drinks).filter((d) => !wantDrinks.includes(d));
  const extraSides = Object.keys(p.sides ?? {}).filter((d) => !wantSides.includes(d));
  const ready = delivery ? t.stage === 'delivering' && t.drive !== undefined : baked;
  const calls = needsCall(t);
  // counter and pickup: call the number, wait for them to come up, then give it (or give it anyway after a while)
  const waited = since >= CALL_WAIT_MS + 500;
  const canServe = ready && (!calls || t.called === 'here' || (t.called === 'coming' && waited));
  const next = !baked ? 'oven' : !sliced ? 'slice' : delivery && !t.drive ? 'drive' : 'serve';
  const serveLabel = delivery ? '🛎️ Ring the doorbell'
    : !calls ? `✅ Serve ${t.customerName}`
      : !t.called ? `📣 Call number ${t.no}`
        : t.called === 'here' ? `🍕 Give order ${t.no} to ${t.customerName}`
          : waited ? `🍕 Give order ${t.no} anyway` : `⏳ Waiting for ${t.customerName}…`;
  const onMain = calls && !t.called ? onCall : onServe;
  const mainOn = calls && !t.called ? ready : canServe;

  return (
    <section className="mp-card mp-bench" aria-labelledby="mp-bench-h">
      <div className="mp-order-h">
        <h3 id="mp-bench-h">{t.no !== undefined && <span className="mp-no">{t.no}</span>}{t.customerName}’s order · {KIND_LABEL[t.spec.kind]}</h3>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onLeave}>Back to tickets</button>
      </div>
      {busyName && <p className="mp-note">{busyName} is {t.stage === 'baking' ? 'at the oven' : t.stage === 'slicing' ? 'slicing it' : 'driving it over'}…</p>}
      <div className="mp-bench-g">
        <div className="mp-bench-pz">
          <BakedPizza pizza={p} heat={heatOf(t)} cuts={cutsFor(t.slices?.count)} label={`${t.customerName}’s pizza`} />
          <div className="mp-steps">
            <button type="button" className={'btn ' + (next === 'oven' ? 'btn-primary' : 'btn-soft')} disabled={busy || baked} onClick={() => onStation('oven')}>🔥 {baked ? 'Baked' : 'Bake it'}</button>
            <button type="button" className={'btn ' + (next === 'slice' ? 'btn-primary' : 'btn-soft')} disabled={busy || !baked || sliced} onClick={() => onStation('slice')}>🔪 {sliced ? `${t.slices!.count} slices` : `Slice (${t.spec.slices})`}</button>
            {delivery && <button type="button" className={'btn ' + (next === 'drive' ? 'btn-primary' : 'btn-soft')} disabled={busy || !baked || !!t.drive} onClick={() => onStation('drive')}>🚗 {t.drive ? `Driven in ${Math.round(t.drive.seconds)}s` : 'Drive it'}</button>}
            <button type="button" className={'btn ' + (next === 'serve' ? 'btn-primary' : 'btn-soft')} disabled={busy || !mainOn} onClick={onMain}>
              {serveLabel}
            </button>
            {calls && t.called === 'coming' && !waited && <button type="button" className="btn btn-ghost btn-sm" disabled={busy || since < 2500} onClick={onCall}>📣 Call again</button>}
          </div>
          {t.spec.kind === 'delivery' && t.spec.houseId && <p className="muted mp-addr">📍 {HOUSE_BY[t.spec.houseId]?.label}</p>}
        </div>
        <div>
          <ul className="shop-checks mp-checks">
            {lines.map((c) => (
              <li key={c.key} className={c.ok ? 'ok' : ''}>
                <span className="tick" aria-hidden="true">{c.ok ? '✓' : ''}</span>{c.label}<span className="vh">{c.ok ? ' (done)' : ' (not yet)'}</span>
              </li>
            ))}
            <li className={baked ? 'ok' : ''}><span className="tick" aria-hidden="true">{baked ? '✓' : ''}</span>Bake until golden</li>
            <li className={sliced && t.slices!.count === t.spec.slices ? 'ok' : ''}><span className="tick" aria-hidden="true">{sliced && t.slices!.count === t.spec.slices ? '✓' : ''}</span>Cut into {t.spec.slices} slices</li>
          </ul>
          {building ? (
            <>
              <Chips label="Size" value={p.size} options={SIZES.map((x) => ({ id: x.id, label: x.name }))} onPick={(v) => onEdit({ ...p, size: v })} />
              <Chips label="Crust" value={p.crust} options={CRUSTS.map((x) => ({ id: x.id, label: x.label }))} onPick={(v) => onEdit({ ...p, crust: v })} />
              <Chips label="Sauce" value={p.sauce} options={SAUCES.map((x) => ({ id: x.id, label: x.label }))} onPick={(v) => onEdit({ ...p, sauce: v })} />
              <Chips label="Cheese" value={p.cheese} options={CHEESES.map((x) => ({ id: x.id, label: x.label }))} onPick={(v) => onEdit({ ...p, cheese: v })} />
              <p className="mp-label">Toppings <span className="muted">(tap to add a portion)</span></p>
              <div className="mp-tops mp-tops-chef">
                {ING.map((i) => {
                  const n = portions.find((x) => x.id === i.id)?.count ?? 0;
                  return (
                    <div key={i.id} className={'mp-top' + (n ? ' on' : '') + (t.spec.toppings[i.id] ? ' want' : '')}>
                      <button type="button" className="mp-top-add" onClick={() => addTop(i.id)} aria-label={`Add ${ING_BY[i.id].name}`}><IngIcon id={i.id} size={30} /></button>
                      <span className="mp-top-n">{i.name}</span>
                      {n > 0 && <button type="button" className="mp-top-rm" onClick={() => removeTop(i.id)} aria-label={`Take off one ${i.name}`}>×{n}</button>}
                    </div>
                  );
                })}
              </div>
            </>
          ) : <p className="muted">The pizza is out of the toppings station. You can still fix drinks and sides.</p>}
          {(wantDrinks.length > 0 || extraDrinks.length > 0) && (
            <>
              <p className="mp-label">Drinks</p>
              <div className="mp-tops">
                {[...wantDrinks, ...extraDrinks].map((id) => {
                  const d = DRINKS.find((x) => x.id === id)!;
                  return <div key={id} className="mp-top"><DrinkIcon drink={d} size={30} /><span className="mp-top-n">{d.name}</span><Counter n={p.drinks[id] ?? 0} max={MAX_PER_DRINK} label={d.name} onChange={(n) => setCount('drinks', id, n)} /></div>;
                })}
              </div>
            </>
          )}
          {(wantSides.length > 0 || extraSides.length > 0) && (
            <>
              <p className="mp-label">Sides</p>
              <div className="mp-tops">
                {[...wantSides, ...extraSides].map((id) => {
                  const d = SIDES.find((x) => x.id === id)!;
                  return <div key={id} className="mp-top"><SideIcon side={d} size={30} /><span className="mp-top-n">{d.name}</span><Counter n={p.sides?.[id] ?? 0} max={MAX_PER_SIDE} label={d.name} onChange={(n) => setCount('sides', id, n)} /></div>;
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
