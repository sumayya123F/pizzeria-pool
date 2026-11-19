import { ICONS } from '../../data/ingredients';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Shape } from '../art';

/** The floating copy of an ingredient that follows the pointer while dragging. */
export function DragGhost() {
  const { s } = usePizzaBuilder();
  const d = s.drag;
  if (!d) return null;
  return (
    <div className={'ghost' + (d.back ? ' back' : d.over ? '' : ' off')} style={{ left: Math.round(d.x), top: Math.round(d.y) }} aria-hidden="true">
      <svg viewBox="-14 -14 28 28">{ICONS[d.id].map((v, i) => <Shape key={i} v={v} />)}</svg>
      <span className="ghost-x">✕</span>
    </div>
  );
}

/** Poofs, confetti, badge pop, toast and the screen-reader live region. */
export function Overlays() {
  const { s } = usePizzaBuilder();
  return (
    <>
      <DragGhost />
      {s.poofs.map((p) => <span key={p.key} className="poof" style={{ left: p.x, top: p.y }} aria-hidden="true" />)}
      {s.confetti.map((c) => (
        <span key={c.key} className="cf" style={{ left: `${c.left}%`, background: c.bg, animationDelay: `${c.delay}ms`, width: c.w }} aria-hidden="true" />
      ))}
      {s.badge && <div className="badge-pop" aria-hidden="true">{s.badge}</div>}
      <div className={'toast' + (s.toast ? ' show' : '')} aria-hidden="true">{s.toast}</div>
      <div className="vh" aria-live="polite" aria-atomic="true">{s.announce}</div>
    </>
  );
}
