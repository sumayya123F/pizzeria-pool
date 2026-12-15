// The map in Slice Maps (the phone's maps app): the whole town in an <svg>, with drag, pinch, wheel and keyboard
// zoom and pan, street names, the town's buildings as tappable markers, your car as a blue arrow, a pin and a route.

import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type WheelEvent } from 'react';
import { HOUSES, TOWN, type Pt } from '../../game/drive';
import { PLACES, type Place } from '../../game/places';
import { TownGround } from '../drive/DriveMap';
import { initialsOf } from '../ui/Initials';

export interface PhoneMapHandle {
  /** Fly (or jump, with reduced motion) so all the points fit, with `pad` screen pixels round them. */
  fit(points: Pt[], opts?: { pad?: number; maxScale?: number; bottom?: number; top?: number }): void;
  zoomBy(k: number): void;
  /** The whole town. */
  overview(): void;
}

interface Props {
  car?: { x: number; y: number; a: number } | null;
  /** The selected place's pin. */
  pin?: Place | null;
  /** The drive's own destination (where the pizza is going), a small flag. */
  destination?: { name: string; at: Pt } | null;
  route?: Pt[] | null;
  reducedMotion?: boolean;
  /** Tapping a building or landmark marker on the map. */
  onPick?: (p: Place) => void;
  /** Players at home right now (places.ts playerPlace): a green house pin with their name. */
  players?: readonly Place[];
  label: string;
  /** Screen pixels at the bottom covered by the result card (fitting keeps things above it). */
  coverBottom?: number;
  /** Where to look first (you). */
  center?: Pt;
}

interface View { cx: number; cy: number; s: number }

const r1 = (v: number) => Math.round(v * 10) / 10;
const MARKERS = PLACES.filter((p) => p.kind === 'shop' || p.kind === 'pizzeria' || p.kind === 'landmark');
/** Each street's name along its longest piece, upright. */
const LABELS = TOWN.streets.map((name, i) => {
  const e = TOWN.edges.filter((x) => x.name === name && x.kind === 'street').sort((a, b) => b.len - a.len)[0];
  const pts = e.pts[0].x <= e.pts[e.pts.length - 1].x ? e.pts : [...e.pts].reverse();
  return { id: `sm-st-${i}`, name, len: e.len, d: pts.map((p, k) => `${k ? 'L' : 'M'}${r1(p.x)} ${r1(p.y)}`).join('') };
});

const Houses = memo(function Houses({ numbers }: { numbers: boolean }) {
  return (
    <g aria-hidden="true">
      {HOUSES.map((h) => (
        <g key={h.id}>
          <g transform={`translate(${r1(h.cx)} ${r1(h.cy)}) rotate(${r1(((h.facing - Math.PI / 2) * 180) / Math.PI)})`}>
            <rect x={-h.hw} y={-h.hd} width={h.hw * 2} height={h.hd * 2} rx={14} fill={h.color} stroke={h.trim} strokeWidth={4} />
          </g>
          {numbers && <text x={h.cx} y={h.cy} textAnchor="middle" dominantBaseline="central" className="sm-num">{h.num}</text>}
        </g>
      ))}
    </g>
  );
});

export const PhoneMap = forwardRef<PhoneMapHandle, Props>(function PhoneMap({ car, pin, destination, route, reducedMotion, onPick, label, coverBottom = 0, center, players = [] }, ref) {
  const playersRef = useRef(players);
  playersRef.current = players;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 360, h: 560 });
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const fitAll = useCallback((w: number, h: number): View => ({ cx: TOWN.w / 2, cy: TOWN.h / 2, s: Math.min(w / (TOWN.w + 120), h / (TOWN.h + 120)) }), []);
  /** First sight: the town a little closer than all of it (it's much wider than a phone), round where you are. */
  const startAt = useRef(center);
  const start = useCallback((w: number, h: number): View => {
    const v = fitAll(w, h);
    if (h <= w * 1.1) return { ...v, s: v.s * 1.1 };
    const s = Math.min((h / (TOWN.h + 120)) * 0.8, (w / TOWN.w) * 2.4);
    const c = startAt.current ?? v;
    // as near where you are as keeps the town filling the screen
    const hx = Math.max(0, TOWN.w / 2 - w / 2 / s + 60), hy = Math.max(0, TOWN.h / 2 - h / 2 / s + 60);
    return { s, cx: Math.max(TOWN.w / 2 - hx, Math.min(TOWN.w / 2 + hx, 'cx' in c ? c.cx : c.x)), cy: Math.max(TOWN.h / 2 - hy, Math.min(TOWN.h / 2 + hy, 'cy' in c ? c.cy : c.y)) };
  }, [fitAll]);
  const [view, setView] = useState<View>(() => start(360, 560));
  const viewRef = useRef(view);
  viewRef.current = view;
  const anim = useRef(0);
  const sized = useRef(false);

  const limits = useCallback((v: View): View => {
    const { w, h } = sizeRef.current;
    const min = fitAll(w, h).s * 0.85, max = 1.6;
    const s = Math.max(min, Math.min(max, v.s));
    // keep some of the town on screen
    const mx = TOWN.w / 2 + 200, my = TOWN.h / 2 + 200;
    return { s, cx: Math.max(TOWN.w / 2 - mx, Math.min(TOWN.w / 2 + mx, v.cx)), cy: Math.max(TOWN.h / 2 - my, Math.min(TOWN.h / 2 + my, v.cy)) };
  }, [fitAll]);

  const jump = useCallback((v: View) => { cancelAnimationFrame(anim.current); setView(limits(v)); }, [limits]);
  const fly = useCallback((to: View) => {
    cancelAnimationFrame(anim.current);
    const target = limits(to);
    if (reducedMotion) { setView(target); return; }
    const from = viewRef.current, t0 = performance.now(), D = 520;
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / D), k = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      // zoom in log space so it feels even
      const s = Math.exp(Math.log(from.s) + (Math.log(target.s) - Math.log(from.s)) * k);
      setView({ cx: from.cx + (target.cx - from.cx) * k, cy: from.cy + (target.cy - from.cy) * k, s });
      if (t < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  }, [limits, reducedMotion]);

  useImperativeHandle(ref, () => ({
    fit(points, opts = {}) {
      const { w, h } = sizeRef.current;
      const pad = opts.pad ?? 60, bottom = opts.bottom ?? coverBottom, top = opts.top ?? 0;
      const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const aw = Math.max(40, w - pad * 2), ah = Math.max(40, h - pad * 2 - bottom - top);
      const s = Math.min(opts.maxScale ?? 0.9, aw / Math.max(1, x1 - x0), ah / Math.max(1, y1 - y0));
      // centre the points in the part of the map between the search bar and the card
      fly({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + (bottom - top) / 2 / s, s });
    },
    zoomBy(k) { const v = viewRef.current; fly({ ...v, s: v.s * k }); },
    overview() { const { w, h } = sizeRef.current; fly(start(w, h)); },
  }), [fly, start, coverBottom]);

  // the map's size (and the whole town on first sight)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = () => {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      setSize({ w, h });
      sizeRef.current = { w, h };
      if (!sized.current) { sized.current = true; setView(start(w, h)); }
    };
    on();
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(anim.current); };
  }, [start]);

  // ----- dragging and pinching -----
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ moved: number; d0: number; s0: number; mid: Pt; view: View } | null>(null);
  const local = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const toWorld = (p: Pt, v: View) => ({ x: v.cx + (p.x - sizeRef.current.w / 2) / v.s, y: v.cy + (p.y - sizeRef.current.h / 2) / v.s });
  const startGesture = () => {
    const ps = [...ptrs.current.values()];
    const mid = ps.length > 1 ? { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 } : ps[0];
    const d0 = ps.length > 1 ? Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) : 0;
    gesture.current = { moved: gesture.current?.moved ?? 0, d0, s0: viewRef.current.s, mid, view: viewRef.current };
  };
  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    cancelAnimationFrame(anim.current);
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* fine */ }
    if (!ptrs.current.size) gesture.current = null;
    ptrs.current.set(e.pointerId, local(e));
    startGesture();
  };
  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, local(e));
    const G = gesture.current;
    if (!G) return;
    const ps = [...ptrs.current.values()];
    const mid = ps.length > 1 ? { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 } : ps[0];
    G.moved = Math.max(G.moved, Math.hypot(mid.x - G.mid.x, mid.y - G.mid.y));
    let s = G.view.s;
    if (ps.length > 1 && G.d0 > 0) { s = G.s0 * Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) / G.d0; G.moved = 99; }
    // the world point under the gesture's start stays under the fingers
    const anchor = toWorld(G.mid, G.view);
    const { w, h } = sizeRef.current;
    jump({ s, cx: anchor.x - (mid.x - w / 2) / s, cy: anchor.y - (mid.y - h / 2) / s });
  };
  const onUp = (e: RPointerEvent<HTMLDivElement>) => {
    if (!ptrs.current.has(e.pointerId)) return;
    // a tap (not a drag) on a building's marker picks it
    const G = gesture.current;
    if (e.type === 'pointerup' && ptrs.current.size === 1 && G && G.moved < 8 && onPick) {
      const v = viewRef.current, a = toWorld(local(e), v);
      let best: Place | null = null, bd = 22 / v.s;
      for (const m of [...playersRef.current, ...MARKERS]) { const d = Math.hypot(m.at.x - a.x, m.at.y - a.y); if (d < bd) { bd = d; best = m; } }
      if (best) onPick(best);
    }
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size) startGesture();
  };
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    const v = viewRef.current;
    const p = local(e);
    const k = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0018));
    const a = toWorld(p, v);
    const { w, h } = sizeRef.current;
    const s = limits({ ...v, s: v.s * k }).s;
    jump({ s, cx: a.x - (p.x - w / 2) / s, cy: a.y - (p.y - h / 2) / s });
  };
  const onDouble = (e: { clientX: number; clientY: number }) => {
    const v = viewRef.current, a = toWorld(local(e), v);
    fly({ s: v.s * 2, cx: a.x, cy: a.y });
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const v = viewRef.current, step = 90 / v.s;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { e.preventDefault(); e.stopPropagation(); jump({ ...v, cx: v.cx + moves[e.key][0], cy: v.cy + moves[e.key][1] }); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); fly({ ...v, s: v.s * 1.5 }); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); fly({ ...v, s: v.s / 1.5 }); }
  };
  // the page mustn't scroll or zoom under the map (wheel listeners from React are passive)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const stop = (e: Event) => e.preventDefault();
    el.addEventListener('wheel', stop, { passive: false });
    return () => el.removeEventListener('wheel', stop);
  }, []);

  const { w, h } = size;
  const { cx, cy, s } = view;
  const vb = `${r1(cx - w / 2 / s)} ${r1(cy - h / 2 / s)} ${r1(w / s)} ${r1(h / s)}`;
  const px = (n: number) => n / s;
  const fit = fitAll(w, h).s;
  const streets = s > fit * 1.25;
  const numbers = s > 0.42;

  return (
    <div ref={box} className="sm-map" tabIndex={0} role="application" aria-roledescription="map" aria-label={label}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onWheel={onWheel} onDoubleClick={onDouble} onKeyDown={onKey}>
      <svg className="sm-svg" width={w} height={h} viewBox={vb} aria-hidden="true">
        <rect x={-2000} y={-2000} width={TOWN.w + 4000} height={TOWN.h + 4000} className="sm-land" />
        <g className="sm-ground"><TownGround /></g>
        <g className="sm-ground"><Houses numbers={numbers} /></g>
        {streets && (
          <g className="sm-streets" style={{ fontSize: px(12.5) }}>
            <defs>{LABELS.map((l) => <path key={l.id} id={l.id} d={l.d} />)}</defs>
            {LABELS.filter((l) => l.len * s > l.name.length * 8).map((l) => (
              <text key={l.id} dy={px(4.4)} strokeWidth={px(3.5)}><textPath href={`#${l.id}`} startOffset="50%" textAnchor="middle">{l.name}</textPath></text>
            ))}
          </g>
        )}
        {route && route.length > 1 && (
          <g className="sm-route">
            <polyline points={route.map((p) => `${r1(p.x)},${r1(p.y)}`).join(' ')} className="sm-route-case" vectorEffect="non-scaling-stroke" />
            <polyline points={route.map((p) => `${r1(p.x)},${r1(p.y)}`).join(' ')} className="sm-route-line" vectorEffect="non-scaling-stroke" />
          </g>
        )}
        {MARKERS.map((p) => (
          <g key={p.id} className={'sm-marker' + (pin?.id === p.id ? ' sel' : '')} transform={`translate(${r1(p.at.x)} ${r1(p.at.y)}) scale(${Math.round(px(s < fit * 1.6 ? 0.72 : 1) * 1000) / 1000})`}>
            <circle r={13} />
            <text textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontWeight={800}>{initialsOf(p.name)}</text>
            {s >= 0.5 && <text className="sm-marker-name" y={24} textAnchor="middle" fontSize={11.5}>{p.name}</text>}
          </g>
        ))}
        {players.map((p) => (
          <g key={p.id} className={'sm-home' + (pin?.id === p.id ? ' sel' : '')} transform={`translate(${r1(p.at.x)} ${r1(p.at.y)}) scale(${Math.round(px(1) * 1000) / 1000})`}>
            <path d="M0-17 13-5H9V8H-9V-5h-4z" />
            <text className="sm-home-name" y={22} textAnchor="middle" fontSize={12}>{p.name.replace(/’s house$/, '')}</text>
          </g>
        ))}
        {destination && (
          <g className="sm-dest" transform={`translate(${r1(destination.at.x)} ${r1(destination.at.y)}) scale(${Math.round(px(1) * 1000) / 1000})`}>
            <path d="M0 0V-30" />
            <path d="M0-30h18l-5 6 5 6H0z" />
          </g>
        )}
        {pin && (
          <g className={'sm-pin' + (reducedMotion ? '' : ' sm-pin-in')} key={pin.id} transform={`translate(${r1(pin.at.x)} ${r1(pin.at.y)}) scale(${Math.round(px(1) * 1000) / 1000})`}>
            <ellipse rx={7} ry={3} className="sm-pin-shadow" />
            <g className="sm-pin-body">
              <path d="M0 0C-2-6-14-12-14-24a14 14 0 0 1 28 0C14-12 2-6 0 0z" />
              <text y={-24} textAnchor="middle" dominantBaseline="central" fontSize={10.5} fontWeight={800} fill="#FFFFFF">{initialsOf(pin.name)}</text>
            </g>
          </g>
        )}
        {car && (
          <g className="sm-car" transform={`translate(${r1(car.x)} ${r1(car.y)}) scale(${Math.round(px(1) * 1000) / 1000})`}>
            <circle r={24} className={'sm-car-halo' + (reducedMotion ? '' : ' sm-pulse')} />
            <g transform={`rotate(${r1((car.a * 180) / Math.PI)})`}>
              <circle r={11} className="sm-car-dot" />
              <path d="M10 0-6-7.5-2.5 0-6 7.5z" className="sm-car-arrow" />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
});
