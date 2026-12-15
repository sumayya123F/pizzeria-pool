// Sundae Shore: the bits every station shares. The station contract (an order item in, a result out),
// a frame loop, a hold-to-do button and the station frame. Nothing here knows about the counter layout,
// so a van window can host the same stations.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Sfx } from '../lib/sound';
import type { Flavour } from './data';
import { gradeItem, type ItemGrade, type Made } from './grade';
import type { ChurnTexture } from './mechanics';
import type { ItemKind, ItemOf, Menu, OrderItem } from './orders';
import { itemSpeech } from './orders';
import { Initials } from '../components/ui/Initials';

/** What a station can reach: sounds, the freezer and the menu. */
export interface StationCtx {
  sfx: (s: Sfx) => void;
  /** a whirr for machines while they run (start/stop) */
  hum: (on: boolean, pitch?: number) => void;
  reduced: boolean;
  menu: Menu;
  /** servings left per flavour */
  tubs: Record<string, number>;
  /** takes servings from a tub; the tub's texture, or null if it's empty */
  take: (flavour: string, k?: number) => ChurnTexture | null;
  /** asks to churn a tub of this flavour (the host decides how) */
  needChurn?: (flavour: string) => void;
}
export interface StationResult { item: OrderItem; made: Made; grade: ItemGrade }
export interface StationProps<K extends ItemKind> { item: ItemOf<K>; ctx: StationCtx; onDone: (r: StationResult) => void }

export const flavourOf = (ctx: StationCtx, id: string): Flavour => ctx.menu.flavours.find((f) => f.id === id) ?? { id, name: id, color: '#EEE', adds: [], day: 1 };
export const inventions = (ctx: StationCtx) => ctx.menu.flavours.filter((f) => f.invented);
/** Finish a station: grade what was made against the item. */
export const finish = (ctx: StationCtx, item: OrderItem, made: Made): StationResult => ({ item, made, grade: gradeItem(item, made, inventions(ctx)) });

/** Calls `fn(dt)` every animation frame while `on` (dt in seconds, capped so a hidden tab can't jump). */
export function useFrame(on: boolean, fn: (dt: number) => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!on) return;
    let last = performance.now();
    let id = 0;
    const step = (t: number) => {
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      ref.current(dt);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [on]);
}

/** Press-and-hold for pointer and keyboard (Space or Enter). */
export function useHold(onChange?: (held: boolean) => void, disabled = false) {
  const [held, setHeld] = useState(false);
  const now = useRef(false);
  const set = (h: boolean) => {
    if (now.current === h) return;
    now.current = h;
    setHeld(h);
    onChange?.(h);
  };
  const cb = useRef(onChange);
  cb.current = onChange;
  // turned off while held (a mould got full, a step finished): let go properly
  useEffect(() => { if (disabled && now.current) { now.current = false; setHeld(false); cb.current?.(false); } }, [disabled]);
  const bind = {
    onPointerDown: (e: React.PointerEvent) => { if (disabled) return; e.preventDefault(); (e.target as Element).setPointerCapture?.(e.pointerId); set(true); },
    onPointerUp: () => set(false),
    onPointerCancel: () => set(false),
    onLostPointerCapture: () => set(false),
    onKeyDown: (e: React.KeyboardEvent) => { if (!disabled && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); set(true); } },
    onKeyUp: (e: React.KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set(false); } },
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
  return { held: held && !disabled, bind };
}

/** A big hold button. */
export function HoldButton({ label, heldLabel, onHold, disabled, className = '' }: { label: string; heldLabel?: string; onHold: (h: boolean) => void; disabled?: boolean; className?: string }) {
  const { held, bind } = useHold(onHold, disabled);
  return (
    <button type="button" className={'ic-hold ' + className + (held ? ' on' : '')} disabled={disabled} aria-pressed={held} {...bind}>
      {held ? heldLabel ?? label : label}
    </button>
  );
}

/** A gauge with a sweet spot. */
export function Gauge({ value, band, labels, max = 1.2, vertical = false }: { value: number; band: readonly [number, number]; labels: [string, string, string]; max?: number; vertical?: boolean }) {
  const p = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  return (
    <div className={'ic-gauge' + (vertical ? ' v' : '')} role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value * 100) / 100} aria-label={`${labels[0]} to ${labels[2]}`}>
      <div className="ic-gauge-track">
        <span className="ic-gauge-sweet" style={vertical ? { bottom: p(band[0]), height: `calc(${p(band[1])} - ${p(band[0])})` } : { left: p(band[0]), width: `calc(${p(band[1])} - ${p(band[0])})` }} />
        <span className="ic-gauge-needle" style={vertical ? { bottom: p(value) } : { left: p(value) }} />
      </div>
      <div className="ic-gauge-l"><span>{labels[0]}</span><span>{labels[1]}</span><span>{labels[2]}</span></div>
    </div>
  );
}

/** The frame around a station: title, what was asked, the stage and the controls. */
export function StationFrame({ title, item, ctx, hint, stage, children, step }: { title: string; item?: OrderItem; ctx: StationCtx; hint: string; stage: ReactNode; children: ReactNode; step?: string }) {
  return (
    <section className="ic-station" aria-label={title}>
      <header className="ic-st-h">
        <Initials className="ic-st-emoji" name={title} />
        <div>
          <h2>{title}{step && <small> · {step}</small>}</h2>
          {item && <p className="ic-st-ask">“{cap(itemSpeech(item, inventions(ctx)))}”</p>}
        </div>
      </header>
      <div className="ic-st-stage">{stage}</div>
      <p className="ic-st-hint">{hint}</p>
      <div className="ic-st-ctl">{children}</div>
    </section>
  );
}
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Tiles for picking one thing. */
export function Pick<T extends { id: string; name: string }>({ list, value, onPick, render, label, disabled }: { list: readonly T[]; value?: string | null; onPick: (id: string) => void; render?: (t: T) => ReactNode; label: string; disabled?: (t: T) => boolean | string }) {
  return (
    <div className="ic-pick" role="group" aria-label={label}>
      {list.map((t) => {
        const off = disabled?.(t);
        return (
          <button key={t.id} type="button" className={'ic-tile' + (value === t.id ? ' on' : '')} aria-pressed={value === t.id} disabled={!!off} title={typeof off === 'string' ? off : undefined} onClick={() => onPick(t.id)}>
            {render?.(t)}
            <span className="ic-tile-n">{t.name}</span>
            {typeof off === 'string' && <span className="ic-tile-x">{off}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** A coloured dot swatch for sauces, shells, juices. */
export const Dot = ({ color, size = 30 }: { color: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="12" fill={color} stroke="rgba(0,0,0,.25)" strokeWidth="2" /><circle cx="11" cy="11" r="3.5" fill="#fff" opacity=".45" /></svg>
);
