// The little panel over the drive listing other players in town (a multiplayer room's drivers, or everyone in
// the public town): a coloured dot, the name, how far away or which shop they're in, and "Follow".
import { useState, type MouseEvent, type ReactNode } from 'react';

export interface PanelDriver { id: string; name: string; color: string; x: number; y: number; pizza?: boolean; place?: string }

const metres = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.round(Math.hypot(a.x - b.x, a.y - b.y) / 10);

export function DrivePanel({ head, drivers, me, follow, onFollow, empty, extra, startOpen = true, chip = false, ride }: {
  /** the header button's text */
  head: ReactNode;
  drivers: readonly PanelDriver[];
  /** where I am (for distances) */
  me: { x: number; y: number } | null;
  follow: string | null;
  onFollow: (id: string | null) => void;
  /** shown when nobody else is there */
  empty?: ReactNode;
  /** under the list (e.g. a setting) */
  extra?: ReactNode;
  startOpen?: boolean;
  /** a small chip when closed */
  chip?: boolean;
  /** a ride button for this one ("Offer a ride"), or none */
  ride?: (d: PanelDriver) => { label: string; act: () => void; off?: boolean } | null;
}) {
  const [open, setOpen] = useState(startOpen);
  const list = [...drivers].sort((a, b) => (me ? metres(a, me) - metres(b, me) : 0));
  const pick = (id: string) => (e: MouseEvent<HTMLButtonElement>) => {
    onFollow(follow === id ? null : id);
    // a tap: give the keys back to the drive (keyboard users keep their place)
    if (e.detail > 0) (document.querySelector('.dv-stage') as HTMLElement | null)?.focus();
  };
  return (
    <div className={'dt-panel' + (chip && !open ? ' dt-chip' : '')}>
      <button type="button" className="dt-head" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        {head}
        <span className="dt-caret" aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {open && list.length > 0 && (
        <ul className="dt-list">
          {list.map((d) => (
            <li key={d.id}>
              <span className="dt-dot" style={{ background: d.color }} aria-hidden="true" />
              <span className="dt-name">{d.name}{d.place && <small> in {d.place}</small>}</span>
              <span className="dt-far">{me ? `${metres(d, me)} m` : ''}</span>
              <button type="button" className={'dt-follow' + (follow === d.id ? ' on' : '')} aria-pressed={follow === d.id} onClick={pick(d.id)}
                aria-label={follow === d.id ? `Stop following ${d.name}` : `${d.place ? 'Go to' : 'Follow'} ${d.name}: the yellow arrow points to them`}>
                {follow === d.id ? (d.place ? 'Going' : 'Following') : d.place ? 'Go' : 'Follow'}
              </button>
              {(() => {
                const b = ride?.(d);
                return b ? <button type="button" className="dt-ride" disabled={b.off} onClick={b.act} aria-label={`${b.label}: ${d.name}`}>{b.label}</button> : null;
              })()}
            </li>
          ))}
        </ul>
      )}
      {open && !list.length && empty && <p className="dt-empty">{empty}</p>}
      {open && extra}
    </div>
  );
}
