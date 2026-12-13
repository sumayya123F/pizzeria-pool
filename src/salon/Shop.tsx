// Between days: the supply cupboard (buy bottles) and the decorating catalogue (decorations, wall themes,
// chair and station upgrades, and the season's theme). Everything is paid from the shared wallet.
import { fmt } from '../lib/svg';
import { SEASONS, type Season } from './people';
import { DECOR, SUPPLIES, SUPPLY_IDS, type DecorKind, type SalonSave, type Supply } from './progress';
import { SalonScene } from './Scene';

export function Cupboard({ save, buy }: { save: SalonSave; buy: (s: Supply, n: number) => void }) {
  return (
    <section className="sl-panel" aria-labelledby="sl-cup-h">
      <h3 id="sl-cup-h">🧴 Supply cupboard</h3>
      <p className="sl-hint">Bottles run out as you work. Keep the cupboard stocked so you can refill the shelf.</p>
      <ul className="sl-supplies">
        {SUPPLY_IDS.map((s) => {
          const x = SUPPLIES[s];
          const low = save.stock[s] === 0;
          return (
            <li key={s} className={low ? 'low' : ''}>
              <span><span aria-hidden="true">{x.emoji}</span> <strong>{x.name}</strong><small>{save.stock[s]} in the cupboard · shelf {save.shelf[s]}/{x.uses} uses{low ? ' · out!' : ''}</small></span>
              <button type="button" className="sl-btn sm" onClick={() => buy(s, 1)}>+1 {fmt(x.price)}</button>
              <button type="button" className="sl-btn sm" onClick={() => buy(s, 3)}>+3 {fmt(x.price * 3)}</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const KIND_TITLE: Record<DecorKind, string> = { decor: '🪴 Decorations', theme: '🎨 Wall themes', upgrade: '💺 Chairs and stations' };

export function Decorate({ save, season, buy, setTheme, setSeason, onClose }: {
  save: SalonSave; season: Season; buy: (id: string) => void; setTheme: (id: string) => void; setSeason: (s: SalonSave['season']) => void; onClose: () => void;
}) {
  return (
    <div className="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-deco-h" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="sl-card sl-book">
        <div className="sl-book-top">
          <h2 id="sl-deco-h">🪄 Decorate the salon</h2>
          <button type="button" className="sl-btn sm" onClick={onClose} autoFocus>Done</button>
        </div>
        <SalonScene decor={save.decor} theme={save.theme} season={season} />
        {(['upgrade', 'decor', 'theme'] as DecorKind[]).map((k) => (
          <section key={k}>
            <h3>{KIND_TITLE[k]}</h3>
            <ul className="sl-shop">
              {DECOR.filter((d) => d.kind === k).map((d) => {
                const own = save.decor.includes(d.id);
                const on = k === 'theme' && save.theme === d.id;
                return (
                  <li key={d.id} className={own ? 'own' : ''}>
                    <span className="sl-shop-emoji" aria-hidden="true">{d.emoji}</span>
                    <span><strong>{d.name}</strong><small>{d.note}</small></span>
                    {!own ? <button type="button" className="sl-btn sm go" onClick={() => buy(d.id)}>Buy {fmt(d.price)}</button>
                      : k === 'theme' ? <button type="button" className={'sl-btn sm' + (on ? ' go' : '')} aria-pressed={on} onClick={() => setTheme(d.id)}>{on ? 'On the walls' : 'Use'}</button>
                        : <span className="sl-own">✓ Yours</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <section>
          <h3>🗓️ Season decor</h3>
          <div className="sl-tools" role="radiogroup" aria-label="Season decor">
            {[{ id: 'auto' as const, label: 'Match the calendar', emoji: '📅' }, ...SEASONS].map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={save.season === s.id} className={'sl-tool' + (save.season === s.id ? ' on' : '')} onClick={() => setSeason(s.id)}>{s.emoji} {s.label}</button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
