// Looking round from the driver's seat (the cartoon town's 'driver' camera): swipe or drag sideways on the open
// scene, press Q / E (or , and .), or use the little bar at the bottom, to turn your head to the side windows,
// the back seat, or the ice cream van's serving hatch. R (or the "Look ahead" button) turns back to the road, and
// so does driving off for more than a moment. The logic is look.ts; DeliveryDrive calls `update` every frame and
// hands `yaw()` to the renderer.

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import type { CarState } from '../../game/drive';
import { FLICK, nearestStop, newLook, nextStop, radPerPx, snapStop, stepLook, stopsFor, towards, towardsDir, type LookState } from './look';

const HINT_KEY = 'pp-look-hint';
const AUTO_KEY = 'pp-van-autohatch';
/** Metres per world unit (game/drive.ts counts in 10 cm units). */
const M = 0.1;
/** A finger has to move this far (px) sideways before it turns the view (a tap does nothing). */
const SLOP = 8;

const lsGet = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export interface LookAround {
  /** Where the head points this frame (radians, + left), for DriveFrame.look. */
  yaw(): number;
  /** Every frame: the car (for its speed), seconds since the last frame (0 while paused), and on a van round whether the hatch is open (people queueing at a parked van). */
  update(dt: number, car: CarState, hatchOpen: boolean): void;
  /** A key went down: true if it was a look key (and it was handled). E goes into a shop while you're parked in its bay. */
  key(code: string, parkedInBay: boolean): boolean;
  /** Pointer handlers for the driving area (only the open scene: the buttons sit on top of it). */
  stage: {
    onPointerDown(e: RPointerEvent<HTMLElement>): void;
    onPointerMove(e: RPointerEvent<HTMLElement>): void;
    onPointerUp(e: RPointerEvent<HTMLElement>): void;
    onPointerCancel(e: RPointerEvent<HTMLElement>): void;
  };
  /** The bar: where you're looking, ◀ ▶, "Look ahead", and on a van round the auto-turn switch. */
  bar: ReactNode;
}

interface Drag { id: number; x0: number; yaw0: number; moved: boolean; w: number; samples: { t: number; yaw: number }[] }

/**
 * `on`: the cartoon town in the driver's seat, still driving (the controls and the bar only work then; the head
 * keeps its direction while you're in the view from behind, for when you come back).
 */
export function useLookAround(o: { on: boolean; van: boolean; reduced: boolean; touch: boolean; say: (s: string) => void }): LookAround {
  const stops = stopsFor(o.van);
  const L = useRef<LookState>(newLook());
  const drag = useRef<Drag | null>(null);
  const opt = useRef(o);
  opt.current = o;
  const [at, setAt] = useState(0);
  const atRef = useRef(0);
  const [auto, setAuto] = useState(() => lsGet(AUTO_KEY) !== 'off');
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const hatchWas = useRef(false);
  const dialRef = useRef<SVGGElement>(null);
  const [hint, setHint] = useState(false);

  // the first time you sit in the driver's seat: a short hint that you can look round
  useEffect(() => {
    if (!o.on || lsGet(HINT_KEY)) return;
    setHint(true);
    const t = window.setTimeout(() => { setHint(false); lsSet(HINT_KEY, '1'); }, 5000);
    return () => window.clearTimeout(t);
  }, [o.on]);
  const used = () => { if (hint) { setHint(false); lsSet(HINT_KEY, '1'); } };
  const usedRef = useRef(used);
  usedRef.current = used;

  const api = useMemo(() => {
    const turn = (dir: 1 | -1) => {
      const S = stopsFor(opt.current.van);
      const i = nextStop(S, L.current.target, dir);
      L.current = { ...L.current, target: towardsDir(L.current.target, S[i].yaw, dir), away: 0 };
      usedRef.current();
    };
    const ahead = () => {
      L.current = { ...L.current, target: towards(L.current.yaw, 0), away: 0 };
    };
    const toHatch = () => {
      const S = stopsFor(opt.current.van), h = S.find((s) => s.id === 'hatch');
      if (h) L.current = { ...L.current, target: towards(L.current.yaw, h.yaw), away: 0 };
    };
    const end = (e: RPointerEvent<HTMLElement>, snap: boolean) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      if (!d.moved) return;
      const S = stopsFor(opt.current.van), now = performance.now();
      // how fast the head was turning over the last tenth of a second: a flick carries on to the next stop
      const recent = d.samples.filter((s) => now - s.t < 120);
      const first = recent[0], last = recent[recent.length - 1];
      const vel = snap && first && last && last.t - first.t > 8 ? ((last.yaw - first.yaw) / (last.t - first.t)) * 1000 : 0;
      const y = L.current.yaw, i = snapStop(S, y, vel);
      const target = Math.abs(vel) >= FLICK ? towardsDir(y, S[i].yaw, vel > 0 ? 1 : -1) : towards(y, S[i].yaw);
      L.current = { ...L.current, holding: false, target, away: 0 };
    };
    return {
      turn, ahead, toHatch,
      yaw: () => L.current.yaw,
      update(dt: number, car: CarState, hatchOpen: boolean) {
        const p = opt.current, S = stopsFor(p.van);
        // the van: people came to the hatch while you sat facing the road: turn round to serve them (if wanted)
        if (p.van && hatchOpen && !hatchWas.current && p.on && autoRef.current && !L.current.holding) {
          toHatch();
          p.say('People at the hatch: you turn round to serve them.');
        }
        hatchWas.current = hatchOpen;
        const speed = (car.vx * Math.cos(car.a) + car.vy * Math.sin(car.a)) * M;
        const r = stepLook(L.current, dt, { speed, reduced: p.reduced, stops: S });
        L.current = r.look;
        if (r.eased && p.on) p.say('Eyes back on the road.');
        const i = nearestStop(S, L.current.holding ? L.current.yaw : L.current.target);
        if (i !== atRef.current) { atRef.current = i; setAt(i); }
        // the little dial turns with your head (a car seen from above, nose up: + left is anticlockwise)
        dialRef.current?.setAttribute('transform', `rotate(${(-L.current.yaw * 180) / Math.PI} 20 20)`);
      },
      key(code: string, parkedInBay: boolean) {
        if (!opt.current.on) return false;
        if (code === 'KeyQ' || code === 'Comma') { turn(1); return true; }
        if ((code === 'KeyE' && !parkedInBay) || code === 'Period') { turn(-1); return true; }
        if (code === 'KeyR') { ahead(); return true; }
        return false;
      },
      stage: {
        onPointerDown(e: RPointerEvent<HTMLElement>) {
          if (!opt.current.on || drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
          drag.current = { id: e.pointerId, x0: e.clientX, yaw0: L.current.yaw, moved: false, w: e.currentTarget.clientWidth, samples: [] };
        },
        onPointerMove(e: RPointerEvent<HTMLElement>) {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          const dx = e.clientX - d.x0;
          if (!d.moved) {
            if (Math.abs(dx) < SLOP) return;
            d.moved = true;
            d.x0 += Math.sign(dx) * SLOP;
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine without capture */ }
            usedRef.current();
          }
          // grab the world: drag it right and you see what's to your left
          const yaw = d.yaw0 + (e.clientX - d.x0) * radPerPx(d.w);
          L.current = { ...L.current, yaw, target: yaw, holding: true, away: 0 };
          d.samples.push({ t: performance.now(), yaw });
          if (d.samples.length > 12) d.samples.shift();
        },
        onPointerUp(e: RPointerEvent<HTMLElement>) { end(e, true); },
        onPointerCancel(e: RPointerEvent<HTMLElement>) { end(e, false); },
      },
    };
  }, []);

  // leaving the driver's seat mid-swipe: let go
  useEffect(() => {
    if (!o.on && drag.current) { drag.current = null; L.current = { ...L.current, holding: false }; }
  }, [o.on]);

  const toggleAuto = () => {
    const next = !auto;
    setAuto(next);
    lsSet(AUTO_KEY, next ? 'on' : 'off');
    o.say(next ? 'The van turns to the hatch by itself when people queue.' : 'The van stays facing the road when people queue.');
  };

  const stop = stops[at];
  const bar = o.on ? (
    <>
      {hint && (
        <p className="dv-look-hint" aria-hidden="true">
          {o.touch ? <><span>👆</span> Swipe sideways to look around</> : <><span>🖱️</span> Drag sideways or press <kbd>Q</kbd> <kbd>E</kbd> to look around</>}
        </p>
      )}
      <div className={'dv-look' + (o.van ? ' dv-look-van' : '')} role="group" aria-label="Look around from the driver’s seat">
        <button type="button" className="dv-look-b" onClick={() => api.turn(1)} aria-label="Look left (Q)" aria-keyshortcuts="Q">
          <LookChevron dir="left" />
        </button>
        <span className="dv-look-at">
          <svg className="dv-look-dial" width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="18" fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.5)" strokeWidth="1.5" />
            {stops.map((s) => (
              <circle key={s.id} cx={20 - Math.sin(s.yaw) * 15} cy={20 - Math.cos(s.yaw) * 15} r={s.id === stop.id ? 3.2 : 2.2}
                fill={s.id === stop.id ? '#FFC94A' : 'rgba(255,255,255,.7)'} />
            ))}
            <g ref={dialRef}>
              <path d="M20 20 L13 6 A15 15 0 0 1 27 6 Z" fill="rgba(255,201,74,.75)" />
            </g>
            <rect x="16" y="14" width="8" height="13" rx="3.5" fill="#FFF4E0" stroke="#2B2118" strokeWidth="1.2" />
            <rect x="17.3" y="15.6" width="5.4" height="3" rx="1.2" fill="#7FC8F0" />
          </svg>
          <span className="dv-look-name" aria-live="polite">{stop.label}</span>
        </span>
        <button type="button" className="dv-look-b" onClick={() => api.turn(-1)} aria-label="Look right (E)" aria-keyshortcuts="E">
          <LookChevron dir="right" />
        </button>
        {stop.id !== 'front' && (
          <button type="button" className="dv-look-ahead" onClick={api.ahead} aria-keyshortcuts="R">
            <span aria-hidden="true">⬆</span> Look ahead
          </button>
        )}
        {o.van && stop.id === 'front' && (
          <button type="button" className="dv-look-auto" onClick={toggleAuto} aria-pressed={auto}
            aria-label="Turn to the serving hatch by itself when people queue" title="Turn to the hatch by itself when people queue">
            <span aria-hidden="true">🍦</span> Auto
          </button>
        )}
      </div>
    </>
  ) : null;

  return { yaw: api.yaw, update: api.update, key: api.key, stage: api.stage, bar };
}

function LookChevron({ dir }: { dir: 'left' | 'right' }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d={dir === 'left' ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'} fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
