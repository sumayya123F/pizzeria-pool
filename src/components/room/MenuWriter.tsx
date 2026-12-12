import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CATS, CHEESES, CRUSTS, ICONS, ING, ING_BY, SAUCES, SIZES, SIZE_BY, CRUST_BY, SAUCE_BY, CHEESE_BY } from '../../data/ingredients';
import { MENU_MAX, MENU_NAME_MAX, MENU_PRICE_MAX, MENU_PRICE_MIN, MENU_TOPPINGS_MAX, suggestedPrice, type MenuPizza } from '../../game/menu';
import { buildPieces, uid } from '../../lib/scatter';
import { defaultPizza } from '../../lib/storage';
import { fmt, seeded } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Shape, StaticPizza } from '../art';

type Draft = Omit<MenuPizza, 'price' | 'created'> & { price: number | null; created: number };

const blank = (): Draft => ({ id: uid('mp'), name: '', size: 'M', crust: 'classic', sauce: 'tomato', cheese: 'regular', toppings: {}, price: null, created: Date.now() });
const fromMenu = (m: MenuPizza): Draft => ({ ...m, toppings: { ...m.toppings } });
const PORTION_MAX = 3;

export const IngIcon = ({ id, size = 34 }: { id: string; size?: number }) => (
  <svg width={size} height={size} viewBox="-14 -14 28 28" aria-hidden="true">{ICONS[id]?.map((v, i) => <Shape key={i} v={v} />)}</svg>
);

/** "pepperoni ×2 · spinach" */
export function toppingLine(t: Record<string, number>): string {
  const parts = Object.entries(t).map(([id, n]) => `${(ING_BY[id]?.name ?? id).toLowerCase()}${n > 1 ? ` ×${n}` : ''}`);
  return parts.length ? parts.join(' · ') : 'just cheese & sauce';
}
const baseLine = (m: Pick<MenuPizza, 'size' | 'crust' | 'sauce' | 'cheese'>) =>
  `${SIZE_BY[m.size].name} · ${CRUST_BY[m.crust].label.toLowerCase()} crust · ${m.sauce === 'none' ? 'no sauce' : SAUCE_BY[m.sauce].label.toLowerCase() + ' sauce'}${m.cheese === 'regular' ? '' : ` · ${m.cheese === 'none' ? 'no cheese' : CHEESE_BY[m.cheese].label.toLowerCase() + ' cheese'}`}`;

/** The pizza drawn from a menu entry (same seed → same picture every time). */
function previewPizza(m: Pick<MenuPizza, 'size' | 'crust' | 'sauce' | 'cheese' | 'toppings'>, seed = 5) {
  const tops = Object.entries(m.toppings).flatMap(([id, n]) => Array<string>(n).fill(id));
  return { ...defaultPizza(), size: m.size, crust: m.crust, sauce: m.sauce, cheese: m.cheese, pieces: buildPieces(tops, seeded(seed)) };
}

/** Write your own pizzas: they go on the menu board and customers order them by name. */
export function MenuWriter() {
  const { s, store } = usePizzaBuilder();
  const menu = s.profile.menu;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const full = menu.length >= MENU_MAX;

  const start = (d: Draft) => { setDraft(d); setGone(null); };
  const done = () => { setDraft(null); setTimeout(() => top.current?.querySelector<HTMLElement>('.mw-new')?.focus(), 0); };

  if (draft) return <Editor draft={draft} setDraft={setDraft} isNew={!menu.some((m) => m.id === draft.id)} onCancel={done} onSave={(m) => { if (store.saveMenuPizza(m)) done(); }} />;

  return (
    <div className="rm-menu" ref={top}>
      <div className="mw-intro">
        <p>Write your own pizzas! They go up on the menu board and <strong>customers order them by name</strong>. New pizzas start selling on your next day in the shop.</p>
        <button type="button" className="btn btn-primary btn-lg mw-new" onClick={() => start(blank())} disabled={full}>✏️ Write a new pizza</button>
        {full && <p className="muted">Your board is full ({MENU_MAX} pizzas). Rub one off to write another.</p>}
      </div>
      <div className="chalk mw-board" aria-labelledby="mw-board-h">
        <h3 id="mw-board-h" className="chalk-h">~ Our Menu ~</h3>
        {!menu.length ? (
          <p className="chalk-empty">Nothing written here yet…<br />What will your first pizza be?</p>
        ) : (
          <ul className="mw-list">
            {menu.map((m, i) => (
              <li key={m.id}>
                <span className="mw-pz" aria-hidden="true"><StaticPizza pizza={previewPizza(m, 11 + i)} label="" /></span>
                <div className="mw-txt">
                  <p className="chalk-name"><span>{m.name}</span><span className="chalk-dots" aria-hidden="true" /><span className="chalk-price">{fmt(m.price)}</span></p>
                  <p className="chalk-small">{toppingLine(m.toppings)}</p>
                  <p className="chalk-small dim">{baseLine(m)}</p>
                </div>
                {gone === m.id ? (
                  <div className="mw-acts" role="group" aria-label={`Rub ${m.name} off the menu?`}>
                    <button type="button" className="btn btn-sm rm-danger" onClick={() => { store.deleteMenuPizza(m.id); setGone(null); }}>Rub it off</button>
                    <button type="button" className="btn btn-sm btn-soft" autoFocus onClick={() => setGone(null)}>Keep</button>
                  </div>
                ) : (
                  <div className="mw-acts">
                    <button type="button" className="btn btn-sm btn-soft" onClick={() => start(fromMenu(m))} aria-label={`Change ${m.name}`}>✏️ Change</button>
                    <button type="button" className="btn btn-sm btn-ghost mw-del" onClick={() => setGone(m.id)} aria-label={`Erase ${m.name}`}>🧽 Erase</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="chalk-foot">{menu.length} / {MENU_MAX}</p>
      </div>
    </div>
  );
}

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: { id: T; label: string; extra?: string }[]; onPick: (v: T) => void }) {
  return (
    <fieldset className="mw-field">
      <legend>{label}</legend>
      <div className="chips mw-chips" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={'chip' + (value === o.id ? ' on' : '')} onClick={() => onPick(o.id)}>
            {o.label}{o.extra && <span className="chip-p">{o.extra}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Editor({ draft, setDraft, isNew, onCancel, onSave }: { draft: Draft; setDraft: (d: Draft) => void; isNew: boolean; onCancel: () => void; onSave: (m: MenuPizza) => void }) {
  const nameId = useId();
  const [err, setErr] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => { nameRef.current?.focus(); }, []);
  const set = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const tops = draft.toppings;
  const count = Object.keys(tops).length;
  const suggested = suggestedPrice(draft);
  const price = draft.price ?? suggested;
  const topsKey = JSON.stringify(tops);
  const pizza = useMemo(() => previewPizza(draft), [draft.size, draft.crust, draft.sauce, draft.cheese, topsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) => {
    if (tops[id]) { const t = { ...tops }; delete t[id]; set({ toppings: t }); return; }
    if (count >= MENU_TOPPINGS_MAX) { setErr(`Up to ${MENU_TOPPINGS_MAX} toppings on one pizza. Take one off first.`); return; }
    setErr('');
    set({ toppings: { ...tops, [id]: 1 } });
  };
  const portions = (id: string, n: number) => {
    if (n < 1) { toggle(id); return; }
    set({ toppings: { ...tops, [id]: Math.min(PORTION_MAX, n) } });
  };
  const nudge = (d: number) => set({ price: Math.min(MENU_PRICE_MAX, Math.max(MENU_PRICE_MIN, Math.round((price + d) * 2) / 2)) });
  const save = () => {
    const name = draft.name.replace(/\s+/g, ' ').trim();
    if (!name) { setErr('Your pizza needs a name!'); nameRef.current?.focus(); return; }
    onSave({ ...draft, name, price });
  };
  const nameErr = err === 'Your pizza needs a name!';

  return (
    <form className="mw-edit" onSubmit={(e) => { e.preventDefault(); save(); }} aria-label={isNew ? 'Write a new pizza' : `Change ${draft.name}`}>
      <div className="mw-form">
        <div className="mw-field">
          <label htmlFor={nameId} className="mw-label">Pizza name</label>
          <input id={nameId} ref={nameRef} className="mw-name" value={draft.name} maxLength={MENU_NAME_MAX} placeholder="e.g. Pizza on the Go" autoComplete="off"
            aria-invalid={nameErr || undefined} aria-describedby={nameId + '-c'}
            onChange={(e) => { set({ name: e.target.value.slice(0, MENU_NAME_MAX) }); if (nameErr) setErr(''); }} />
          <p id={nameId + '-c'} className={'mw-count' + (nameErr ? ' bad' : '')}>{nameErr ? err : `${draft.name.length} / ${MENU_NAME_MAX}`}</p>
        </div>
        <Choice label="Size" value={draft.size} options={SIZES.map((x) => ({ id: x.id, label: x.label }))} onPick={(size) => set({ size })} />
        <Choice label="Crust" value={draft.crust} options={CRUSTS.map((x) => ({ id: x.id, label: x.label, extra: x.price ? `+${fmt(x.price)}` : undefined }))} onPick={(crust) => set({ crust })} />
        <Choice label="Sauce" value={draft.sauce} options={SAUCES.map((x) => ({ id: x.id, label: x.label }))} onPick={(sauce) => set({ sauce })} />
        <Choice label="Cheese" value={draft.cheese} options={CHEESES.map((x) => ({ id: x.id, label: x.label, extra: x.price ? `+${fmt(x.price)}` : undefined }))} onPick={(cheese) => set({ cheese })} />

        <fieldset className="mw-field">
          <legend>Toppings <span className="muted">({count} / {MENU_TOPPINGS_MAX})</span></legend>
          {count > 0 && (
            <ul className="mw-on" aria-label="On your pizza">
              {Object.entries(tops).map(([id, n]) => (
                <li key={id}>
                  <IngIcon id={id} size={30} />
                  <span className="mw-on-n">{ING_BY[id].name}</span>
                  <span className="stepper" role="group" aria-label={`${ING_BY[id].name} portions`}>
                    <button type="button" className="stp" aria-label={n > 1 ? `Less ${ING_BY[id].name}` : `Take off ${ING_BY[id].name}`} onClick={() => portions(id, n - 1)}>−</button>
                    <span aria-live="polite" className="stp-n">{n}<span className="vh"> portions</span></span>
                    <button type="button" className="stp" aria-label={`More ${ING_BY[id].name}`} disabled={n >= PORTION_MAX} onClick={() => portions(id, n + 1)}>+</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {err && !nameErr && <p className="mw-count bad" role="alert">{err}</p>}
          {CATS.map((c) => (
            <div key={c.id} className="mw-cat">
              <p className="mw-cat-h">{c.label}</p>
              <div className="mw-ings">
                {ING.filter((i) => i.cat === c.id).map((i) => (
                  <button key={i.id} type="button" className={'mw-ing' + (tops[i.id] ? ' on' : '')} aria-pressed={!!tops[i.id]} onClick={() => toggle(i.id)}>
                    <IngIcon id={i.id} />
                    <span>{i.name}</span>
                    {tops[i.id] > 0 && <span className="tile-badge" aria-hidden="true">×{tops[i.id]}</span>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>

        <fieldset className="mw-field">
          <legend>Price on the board</legend>
          <div className="mw-price">
            <button type="button" className="stp big" aria-label="50 cents less" onClick={() => nudge(-0.5)} disabled={price <= MENU_PRICE_MIN}>−</button>
            <output className="mw-price-n" aria-live="polite">{fmt(price)}</output>
            <button type="button" className="stp big" aria-label="50 cents more" onClick={() => nudge(0.5)} disabled={price >= MENU_PRICE_MAX}>+</button>
            <span className="mw-sug">
              Fair price: <strong>{fmt(suggested)}</strong>
              {price !== suggested && <button type="button" className="link" onClick={() => set({ price: null })}>Use it</button>}
            </span>
          </div>
          <p className="muted mw-hint">{price > suggested + 3 ? 'Pricey! Customers might grumble.' : price < suggested - 2 ? 'A bargain! Customers will love it, but you earn less.' : 'Tap − and + to change it by 50¢.'}</p>
        </fieldset>
      </div>

      <aside className="mw-side" aria-label="Preview">
        <div className="mw-preview">
          <StaticPizza pizza={pizza} label={`Preview of ${draft.name.trim() || 'your pizza'}`} />
        </div>
        <div className="chalk mw-card" aria-label="Menu card preview">
          <span className="chalk-new" aria-hidden="true">NEW!</span>
          <p className="chalk-title">{draft.name.trim() || 'Your pizza'}</p>
          <p className="chalk-small">{toppingLine(tops)}</p>
          <p className="chalk-small dim">{baseLine(draft)}</p>
          <p className="chalk-big">{fmt(price)}</p>
          <svg className="chalk-doodle" viewBox="0 0 60 20" aria-hidden="true"><path d="M2 14q14-10 28 0t28 0" fill="none" stroke="#F3EEDD" strokeWidth="2" strokeLinecap="round" /></svg>
        </div>
        <div className="mw-save">
          <button type="submit" className="btn btn-primary btn-lg">{isNew ? '✅ Put it on the menu' : '✅ Save changes'}</button>
          <button type="button" className="btn btn-ghost btn-lg" onClick={onCancel}>Cancel</button>
        </div>
      </aside>
      {/* on phones the buttons ride along at the bottom, with a little preview */}
      <div className="mw-save at-end">
        <span className="mw-mini" aria-hidden="true"><StaticPizza pizza={pizza} label="" /></span>
        <button type="submit" className="btn btn-primary">{isNew ? '✅ Put it on the menu' : '✅ Save'} · {fmt(price)}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
