// Inside Green Basket Market: you're your chef, walking the shop floor with a trolley. Walk with the arrow keys /
// WASD, the stick on a phone, or tap where to go; tap a shelf (or stop in front of one) to look at what's on it.
// Pay at a till; leave by the doors.

import { MARKET_OFF, isOn } from '../../game/today';
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { DEPTS, DEPT_BY, START, deptKeys, type DeptId, type P2 } from '../../game/grocery';
import { cartTotal } from '../../game/market';
import { levelOf } from '../../game/kitchen';
import { ING } from '../../data/ingredients';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { fmt } from '../../lib/svg';
import { CoinIcon } from '../shop/ShopCounter';
import { HomeButton } from '../room/RoomButton';
import { LineIcon, lineName, productOf } from '../shop/MarketTrip';
import { playerLook } from '../drive/walkIn';
import { createMarket, type MarketScene, type Near } from './market3d';
import { TownChat, recentSaid, useWalkPresence } from '../walk/walkUi';
import { town } from '../../mp/town';
import './market.css';

const TOPPING_IDS = ING.map((i) => i.id);
/** Where you were standing (so after the till, "keep shopping" carries on from there). */
let lastPos: P2 = START;
export const resetMarketSpot = () => { lastPos = START; };

const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
};

export default function MarketWalk({ onList }: { onList: () => void }) {
  const { s, store } = usePizzaBuilder();
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<MarketScene | null>(null);
  const [near, setNear] = useState<Near>({ face: null, till: -1, door: false, walking: false });
  const [panel, setPanel] = useState<DeptId | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [stick, setStick] = useState<{ x: number; y: number } | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const actRef = useRef<() => void>(() => {});
  const presence = useWalkPresence();

  const count = Object.values(s.cart).reduce((a, b) => a + b, 0);
  const total = cartTotal(s.cart, store.priceOf);

  // the 3D shop
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    let sc: MarketScene;
    try {
      const lowPower = (navigator.hardwareConcurrency || 8) <= 4 || matchMedia('(max-width: 560px)').matches;
      sc = createMarket(cv, {
        look: playerLook(), reduced: store.reduced(), lowPower, from: lastPos,
        onNear: setNear,
        onArrive: (face) => { if (face) setPanel(face.dept); },
        link: { report: (p) => presence.report('market', p), people: () => presence.people('market'), said: () => recentSaid() },
      });
    } catch {
      onList();
      return;
    }
    scene.current = sc;
    const ro = new ResizeObserver(() => sc.resize());
    ro.observe(cv);
    return () => { lastPos = sc.where(); ro.disconnect(); sc.dispose(); scene.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // what's in the trolley rides in its basket
  const cartKeys = Object.entries(s.cart).flatMap(([k, n]) => Array.from({ length: Math.min(n, 3) }, () => k));
  const cartSig = cartKeys.join(',');
  useEffect(() => { scene.current?.setCart(cartKeys); }, [cartSig]); // eslint-disable-line react-hooks/exhaustive-deps

  // walking with the keys
  useEffect(() => {
    const held = new Set<string>();
    const push = () => {
      let x = 0, z = 0;
      for (const k of held) { x += KEYS[k][0]; z += KEYS[k][1]; }
      scene.current?.setMove(x, z);
    };
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLElement && !!e.target.closest('input,select,textarea,[role="dialog"].mw-panel');
    const down = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { if (panel) { setPanel(null); e.preventDefault(); } return; }
      if (typing(e) || panel) return;
      if (KEYS[e.code]) { held.add(e.code); push(); e.preventDefault(); }
      else if ((e.code === 'Enter' || e.code === 'KeyE') && e.target === document.body) { actRef.current(); e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { if (held.delete(e.code)) push(); };
    const blur = () => { held.clear(); push(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [panel]);

  // a shelf panel opens: focus its first product
  useEffect(() => { if (panel) panelRef.current?.querySelector<HTMLButtonElement>('.mw-prod')?.focus(); }, [panel]);

  // tap to walk (a drag is ignored)
  const tapStart = useRef<{ x: number; y: number } | null>(null);
  const onDown = (e: RPointerEvent) => { tapStart.current = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: RPointerEvent) => {
    const t = tapStart.current;
    tapStart.current = null;
    if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) return;
    setPanel(null);
    scene.current?.tap(e.clientX, e.clientY);
  };

  // the stick, on touch screens
  const stickPad = useRef<HTMLDivElement>(null);
  const stickMove = (e: RPointerEvent) => {
    const r = stickPad.current!.getBoundingClientRect();
    let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    setStick({ x, y });
    scene.current?.setMove(x, y);
  };
  const stickEnd = () => { setStick(null); scene.current?.setMove(0, 0); };

  // the big button: what you can do where you're standing
  const face = near.face;
  let act: { label: string; run: () => void } | null = null;
  if (near.till >= 0) act = { label: count ? `💳 Pay at till ${near.till + 1}` : '💳 Till (your trolley is empty)', run: () => { if (count) store.goToCashier(); } };
  else if (near.door) act = { label: s.tripFromRoom ? '🚪 Leave, back to the Room' : '🚪 Leave the market', run: () => (count ? setLeaving(true) : store.driveBack()) };
  else if (face) act = { label: `👀 Look at the ${DEPT_BY[face.dept].name.toLowerCase()}`, run: () => setPanel(face.dept) };
  actRef.current = act?.run ?? (() => {});

  const lvl = levelOf(s.profile.rep).n;
  const products = panel ? deptKeys(panel, TOPPING_IDS).map((k) => productOf(k, s, lvl, store.priceOf)) : [];
  const where = near.till >= 0 ? `At till ${near.till + 1}.` : near.door ? 'By the doors.' : face ? `In front of the ${DEPT_BY[face.dept].name.toLowerCase()}.` : '';

  return (
    <div className="mw" role="dialog" aria-modal="true" aria-labelledby="mw-h">
      <canvas ref={canvas} className="mw-canvas" onPointerDown={onDown} onPointerUp={onUp} aria-label="The shop floor. Tap where to walk, or tap a shelf to look at it." />

      <header className="mw-top">
        <div className="mw-title">
          <p className="eyebrow">{s.tripFromRoom ? 'A quick shopping trip' : 'Your day off'}</p>
          <h2 id="mw-h">Green Basket Market</h2>
            {isOn('market') && <p className="mk-sale">🛍️ Weekend market: {MARKET_OFF * 100}% off everything!</p>}
        </div>
        <span className="mk-wallet" aria-label={`You have ${fmt(s.wallet)} to spend`}><CoinIcon size={20} /> {fmt(s.wallet)}</span>
        <label className="mw-find">
          <span className="vh">Walk to a department</span>
          <select value="" onChange={(e) => { const v = e.target.value; if (v === 'tills') scene.current?.walkToTill(); else if (v === 'door') scene.current?.walkToDoor(); else if (v) scene.current?.walkToDept(v); setPanel(null); (e.target as HTMLSelectElement).blur(); }}>
            <option value="">🧭 Walk to…</option>
            {DEPTS.map((d) => <option key={d.id} value={d.id}>{d.sign}</option>)}
            <option value="tills">💳 The tills</option>
            <option value="door">🚪 The doors</option>
          </select>
        </label>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onList} aria-label="Shop from a list"><span aria-hidden="true">📋</span><span className="mw-long"> Shop from a list</span><span className="mw-short"> List</span></button>
        <HomeButton className="btn btn-ghost btn-sm mw-home" label="Home" />
      </header>

      <p className="mw-hint" aria-hidden={!!panel}>
        <span className="mw-hint-keys">Walk with the arrow keys or WASD, or click where to go. Click a shelf to look at it.</span>
        <span className="mw-hint-touch">Tap where to walk, or tap a shelf to look at it.</span>
      </p>
      <p className="vh" aria-live="polite">{where}</p>

      {panel && (
        <section ref={panelRef} className="mw-panel" role="dialog" aria-label={`${DEPT_BY[panel].name} shelf`} style={{ ['--ac' as string]: DEPT_BY[panel].color }}>
          <div className="mw-panel-h">
            <h3>{DEPT_BY[panel].sign}</h3>
            <span className="muted">{products.length} things</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPanel(null)} aria-label="Close the shelf">✕ Close</button>
          </div>
          <div className="mw-prods">
            {products.map((p) => {
              const inCart = s.cart[p.key] ?? 0;
              return (
                <div key={p.key} className={'mw-prod-wrap' + (p.own ? ' own' : '') + (p.locked ? ' locked' : '')}>
                  <button type="button" className="mw-prod" onClick={() => store.addToCart(p.key)} title={p.desc}
                    aria-label={`${p.name}, ${fmt(p.price)}${p.note ? `, ${p.note}` : ''}, ${p.goes}${p.desc ? `. ${p.desc}` : ''}${p.own ? '. You own this.' : ''}${p.locked ? `. Locked until shop level ${p.locked}.` : '. Put one in your trolley.'}${inCart ? ` ${inCart} in your trolley.` : ''}`}>
                    <span className="mw-prod-art"><LineIcon k={p.key} size={46} /></span>
                    <span className="mw-prod-n">{p.name}</span>
                    {p.note && <small className="mw-prod-note">{p.note}</small>}
                    <span className={'mw-goes' + (p.goes === 'for your house' ? ' home' : '')}>{p.goes}</span>
                    <strong className="mw-price">{p.own ? 'Yours' : p.locked ? `🔒 Level ${p.locked}` : fmt(p.price)}</strong>
                  </button>
                  {inCart > 0 && (
                    <span className="mw-qty">
                      <button type="button" className="stp" aria-label={`Put one ${p.name} back`} onClick={() => store.removeFromCart(p.key)}>−</button>
                      <span aria-hidden="true">{inCart}</span>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {leaving && (
        <div className="mw-confirm" role="alertdialog" aria-labelledby="mw-leave">
          <p id="mw-leave">You have {count} {count === 1 ? 'thing' : 'things'} in your trolley. Leave them and go?</p>
          <div className="mk-actions">
            <button type="button" className="btn btn-primary" onClick={() => { setLeaving(false); scene.current?.walkToTill(); }}>💳 Go and pay first</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setLeaving(false); store.driveBack(); }}>Leave without buying</button>
          </div>
        </div>
      )}

      <div className="mw-bottom">
        <div ref={stickPad} className="mw-stick" aria-hidden="true" onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); stickMove(e); }} onPointerMove={(e) => stick && stickMove(e)} onPointerUp={stickEnd} onPointerCancel={stickEnd}>
          <span className="mw-knob" style={stick ? { transform: `translate(${stick.x * 34}px, ${stick.y * 34}px)` } : undefined} />
        </div>
        <div className="mw-act">
          {act && !panel && <button type="button" className="btn btn-primary btn-lg" onClick={act.run}>{act.label}</button>}
        </div>
        <TownChat here={town().walkers('market').length + 1} className="mw-chat" />
        <details className="mw-cart">
          <summary>🛒 {count} {count === 1 ? 'thing' : 'things'} · <strong>{fmt(total)}</strong>{total > s.wallet && <span className="mk-over"> · {fmt(total - s.wallet)} too much</span>}</summary>
          <ul>
            {Object.entries(s.cart).map(([k, n]) => (
              <li key={k}>
                <LineIcon k={k} size={24} />
                <span>{lineName(k)}{n > 1 ? ` · ${n}` : ''}</span>
                <span>{fmt(store.priceOf(k) * n)}</span>
                <button type="button" className="stp" aria-label={`Put one ${lineName(k)} back`} onClick={() => store.removeFromCart(k)}>−</button>
              </li>
            ))}
            {!count && <li className="muted">Empty. Walk up to a shelf and take something.</li>}
          </ul>
          {count > 0 && <button type="button" className="btn btn-soft btn-sm" onClick={() => scene.current?.walkToTill()}>💳 Walk to the tills</button>}
        </details>
      </div>
    </div>
  );
}
