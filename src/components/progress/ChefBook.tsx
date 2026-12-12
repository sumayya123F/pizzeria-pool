import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { CHEESE_BY, CRUST_BY, ING_BY, SAUCE_BY, SIZE_BY } from '../../data/ingredients';
import { DRINK_BY } from '../../data/drinks';
import { SIDE_BY } from '../../data/sides';
import {
  ACHIEVEMENTS, LEVELS, levelOf, MAX_HEARTS, nextLevel, RECIPES, REGULARS, SEASONS,
} from '../../game/kitchen';
import { COUNTER_THINGS, MARKET_BY } from '../../game/market';
import { buildPieces } from '../../lib/scatter';
import { seeded } from '../../lib/svg';
import { defaultPizza } from '../../lib/storage';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import type { BuilderState } from '../../state/store';
import { CloseIcon, StaticPizza } from '../art';
import { trapFocus } from '../checkout/ReviewDialog';
import { Customer } from '../shop/Customer';
import { ItemIcon } from '../shop/MarketTrip';
import { activeSeason, Hearts } from '../shop/ShopCounter';
import './progress.css';

type Tab = NonNullable<BuilderState['book']>;
const TABS: { id: Tab; label: string }[] = [
  { id: 'levels', label: '🏅 Shop level' },
  { id: 'stickers', label: '⭐ Stickers' },
  { id: 'recipes', label: '📖 Recipes' },
  { id: 'regulars', label: '👋 Regulars' },
];

function Levels() {
  const { s } = usePizzaBuilder();
  const rep = s.profile.rep;
  const lv = levelOf(rep);
  const nx = nextLevel(rep);
  const pct = nx ? ((rep - lv.at) / (nx.at - lv.at)) * 100 : 100;
  const st = s.profile.stats;
  return (
    <div className="book-pane">
      <div className="lvl-hero">
        <span className="lvl-badge">Lv {lv.n}</span>
        <div>
          <h3>{lv.name}</h3>
          <p className="muted">{rep} ⭐ reputation{nx ? ` · ${nx.at - rep} more to reach “${nx.name}”` : ' · top level!'}</p>
          <div className="lvl-bar" role="progressbar" aria-label="Progress to the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}><span style={{ width: `${pct}%` }} /></div>
        </div>
      </div>
      <ol className="lvl-list">
        {LEVELS.map((l) => (
          <li key={l.n} className={l.n <= lv.n ? 'got' : ''}>
            <span className="lvl-n">{l.n}</span>
            <div><strong>{l.name}</strong> <span className="muted">· {l.at} ⭐</span><p>{l.perk}</p></div>
          </li>
        ))}
      </ol>
      <dl className="stat-grid">
        <div><dt>Pizzas served</dt><dd>{st.served}</dd></div>
        <div><dt>Perfect pizzas</dt><dd>{st.perfect}</dd></div>
        <div><dt>Best streak</dt><dd>{st.bestStreak}</dd></div>
        <div><dt>Golden bakes</dt><dd>{st.goldenBakes}</dd></div>
        <div><dt>Perfect slicing</dt><dd>{st.perfectSlices}</dd></div>
        <div><dt>Deliveries</dt><dd>{st.deliveries}</dd></div>
        <div><dt>Days played</dt><dd>{st.days}</dd></div>
        <div><dt>Money earned</dt><dd>${Math.round(st.earned)}</dd></div>
      </dl>
    </div>
  );
}

function Stickers() {
  const { s } = usePizzaBuilder();
  const have = s.profile.achievements;
  const n = ACHIEVEMENTS.filter((a) => have[a.id]).length;
  return (
    <div className="book-pane">
      <p className="muted book-count">{n} of {ACHIEVEMENTS.length} stickers collected</p>
      <ul className="sticker-grid">
        {ACHIEVEMENTS.map((a) => {
          const got = !!have[a.id];
          return (
            <li key={a.id} className={'sticker' + (got ? ' got' : '')}>
              <span className="sticker-art" aria-hidden="true">{got ? a.emoji : '?'}</span>
              <strong>{a.title}</strong>
              <span>{a.desc}</span>
              <span className="vh">{got ? 'Collected.' : 'Not collected yet.'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const COMBO_PIZZA: Record<string, string[]> = {
  'combo:classic': ['pepperoni', 'mushrooms', 'black-olives'],
  'combo:aloha': ['ham', 'pineapple'],
  'combo:fire': ['jalapenos', 'chili-flakes', 'pepperoni'],
  'combo:garden': ['mushrooms', 'green-peppers', 'red-onion', 'black-olives', 'spinach'],
  'combo:carnivore': ['pepperoni', 'sausage', 'ham', 'bacon'],
};

function Recipes() {
  const { s } = usePizzaBuilder();
  const found = s.profile.recipes;
  return (
    <div className="book-pane">
      <p className="muted book-count">{RECIPES.filter((r) => found.includes(r.id)).length} of {RECIPES.length} recipes found. Make combos on any pizza, and serve menu pizzas perfectly to add them.</p>
      <ul className="recipe-grid">
        {RECIPES.map((r, i) => {
          const got = found.includes(r.id);
          const tops = r.preset ? r.preset.tops : COMBO_PIZZA[r.id] ?? [];
          const pizza = { ...defaultPizza(), ...(r.preset?.base ?? {}), pieces: buildPieces(tops, seeded(11 + i)) };
          return (
            <li key={r.id} className={'recipe' + (got ? ' got' : '')}>
              <div className="recipe-art">{got ? <StaticPizza pizza={pizza} label={r.title} /> : <span aria-hidden="true">?</span>}</div>
              <strong>{got ? r.title : r.kind === 'combo' ? 'Secret combo' : r.title}</strong>
              <span>{got ? (r.preset ? r.preset.desc : tops.map((id) => ING_BY[id].name).join(', ')) : r.hint}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Regulars() {
  const { s } = usePizzaBuilder();
  const lv = levelOf(s.profile.rep).n;
  return (
    <div className="book-pane">
      {lv < 2 && <p className="book-note">Regulars start visiting when your shop reaches level 2.</p>}
      <ul className="reg-list">
        {REGULARS.map((r) => {
          const visits = s.profile.visits[r.id] ?? 0;
          const u = r.usual;
          const order = [
            `${SIZE_BY[u.size].name}, ${CRUST_BY[u.crust].label.toLowerCase()} crust, ${SAUCE_BY[u.sauce].label.toLowerCase()} sauce, ${CHEESE_BY[u.cheese].label.toLowerCase()} cheese`,
            Object.entries(u.toppings).map(([id, n]) => (n > 1 ? `double ${ING_BY[id].name.toLowerCase()}` : ING_BY[id].name.toLowerCase())).join(', '),
            `${u.slices} slices`,
            ...Object.entries(u.drinks).map(([id, n]) => `${n > 1 ? n + '× ' : ''}${DRINK_BY[id].name}`),
            ...Object.entries(u.sides).map(([id, n]) => `${n > 1 ? n + '× ' : ''}${SIDE_BY[id].name}`),
          ];
          return (
            <li key={r.id} className={'reg' + (visits ? ' met' : '')}>
              <Customer look={r.look} mood={visits ? 'happy' : 'waiting'} size={64} />
              <div>
                <strong>{visits ? r.name : '???'}</strong> {visits > 0 && <Hearts n={s.profile.hearts[r.id] ?? 0} label={`${s.profile.hearts[r.id] ?? 0} of ${MAX_HEARTS} hearts`} />}
                <p className="muted">{visits ? `${r.quirk} · ${visits} visit${visits === 1 ? '' : 's'}` : 'Not met yet.'}</p>
                {visits > 0 && <p className="reg-usual"><span>The usual:</span> {order.join(' · ')}</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The Chef's book: shop level, stickers, recipe book and your regulars. */
export function ChefBook() {
  const { s, store } = usePizzaBuilder();
  const tabRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (s.book) tabRef.current?.focus(); }, [!!s.book]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s.book) return null;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.closeBook);
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closeBook(); };
  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg dlg-book" role="dialog" aria-modal="true" aria-labelledby="book-h" onKeyDown={onKey}>
        <div className="dlg-h">
          <h2 id="book-h">📖 Chef’s book</h2>
          <button type="button" className="btn btn-soft btn-sm" onClick={() => { store.closeBook(); store.openDecor(); }}>🎨 Decorate</button>
          <button type="button" className="icon-btn" aria-label="Close the Chef’s book" onClick={store.closeBook}><CloseIcon /></button>
        </div>
        <div className="book-tabs" role="tablist" aria-label="Chef’s book pages">
          {TABS.map((t) => (
            <button key={t.id} ref={t.id === s.book ? tabRef : undefined} type="button" role="tab" aria-selected={s.book === t.id} className={'book-tab' + (s.book === t.id ? ' on' : '')} onClick={() => store.openBook(t.id)}>{t.label}</button>
          ))}
        </div>
        <div role="tabpanel" aria-label={TABS.find((t) => t.id === s.book)?.label}>
          {s.book === 'levels' && <Levels />}
          {s.book === 'stickers' && <Stickers />}
          {s.book === 'recipes' && <Recipes />}
          {s.book === 'regulars' && <Regulars />}
        </div>
      </div>
    </div>
  );
}

const DECOR = ['plants', 'lights', 'green-awning', 'neon', 'brick-oven', 'bench', 'tip-jar', 'disco-ball'];

/** Decorate the shop: pick a seasonal theme, show or hide decorations, and arrange the counter. */
export function DecorateDialog() {
  const { s, store } = usePizzaBuilder();
  if (!s.decorOpen) return null;
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, store.closeDecor);
  const onBackdrop = (e: MouseEvent) => { if (e.target === e.currentTarget) store.closeDecor(); };
  const owned = DECOR.filter((id) => s.owned.includes(id));
  const things = COUNTER_THINGS.filter((id) => s.owned.includes(id));
  const order = [...s.profile.counterOrder.filter((id) => things.includes(id)), ...things.filter((id) => !s.profile.counterOrder.includes(id))];
  const auto = activeSeason('auto');
  return (
    <div className="dlg-bd" onClick={onBackdrop}>
      <div className="dlg dlg-book" role="dialog" aria-modal="true" aria-labelledby="decor-h" onKeyDown={onKey}>
        <div className="dlg-h">
          <h2 id="decor-h">🎨 Decorate your shop</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={store.closeDecor} autoFocus><CloseIcon /></button>
        </div>
        <div className="book-pane">
          <h3 className="tray-h">Theme</h3>
          <div className="chips" role="radiogroup" aria-label="Shop theme" style={{ flexWrap: 'wrap' }}>
            <button type="button" role="radio" aria-checked={s.profile.season === 'auto'} className={'chip' + (s.profile.season === 'auto' ? ' on' : '')} onClick={() => store.setSeason('auto')}>📅 Follow the calendar ({SEASONS.find((x) => x.id === auto)?.label.toLowerCase()})</button>
            {SEASONS.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={s.profile.season === x.id} className={'chip' + (s.profile.season === x.id ? ' on' : '')} onClick={() => store.setSeason(x.id)}>{x.emoji} {x.label}</button>
            ))}
          </div>
          <h3 className="tray-h" style={{ marginTop: 20 }}>Decorations</h3>
          {owned.length ? (
            <ul className="decor-list">
              {owned.map((id) => {
                const shown = !s.profile.hidden.includes(id);
                return (
                  <li key={id}>
                    <ItemIcon id={id} />
                    <span>{MARKET_BY[id].name}</span>
                    <button type="button" className={'btn btn-sm ' + (shown ? 'btn-soft' : 'btn-ghost')} aria-pressed={shown} onClick={() => store.toggleHidden(id)}>{shown ? 'Shown' : 'Hidden'}</button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted">Buy decorations at the market (Home &amp; kitchen aisle) to show them here.</p>}
          <h3 className="tray-h" style={{ marginTop: 20 }}>On the counter</h3>
          {order.length ? (
            <ul className="decor-list">
              {order.map((id, i) => {
                const shown = !s.profile.hidden.includes(id);
                return (
                  <li key={id}>
                    <ItemIcon id={id} />
                    <span>{MARKET_BY[id].name}</span>
                    <button type="button" className="btn btn-soft btn-sm" aria-label={`Move ${MARKET_BY[id].name} left`} disabled={i === 0} onClick={() => store.moveCounterThing(id, -1, order)}>←</button>
                    <button type="button" className="btn btn-soft btn-sm" aria-label={`Move ${MARKET_BY[id].name} right`} disabled={i === order.length - 1} onClick={() => store.moveCounterThing(id, 1, order)}>→</button>
                    <button type="button" className={'btn btn-sm ' + (shown ? 'btn-soft' : 'btn-ghost')} aria-pressed={shown} onClick={() => store.toggleHidden(id)}>{shown ? 'Shown' : 'Hidden'}</button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="muted">Toys and flowers from the market sit on your counter.</p>}
        </div>
      </div>
    </div>
  );
}

/** Pops up when you earn a sticker or level up. */
export function ProgressPopups() {
  const { s, store } = usePizzaBuilder();
  const id = s.stickers[0];
  const a = id ? ACHIEVEMENTS.find((x) => x.id === id) : null;
  useEffect(() => {
    if (!a) return;
    const t = setTimeout(store.dismissSticker, 3200);
    return () => clearTimeout(t);
  }, [a, store]);
  return (
    <>
      {a && (
        <div className="sticker-pop" role="status" key={a.id}>
          <span className="sticker-pop-art" aria-hidden="true">{a.emoji}</span>
          <div><span className="sticker-pop-k">New sticker!</span><strong>{a.title}</strong><span>{a.desc}</span></div>
          <button type="button" className="icon-btn" aria-label="Dismiss" onClick={store.dismissSticker}><CloseIcon /></button>
        </div>
      )}
      {s.levelUp && (
        <div className="dlg-bd" onClick={store.dismissLevelUp}>
          <div className="dlg levelup" role="alertdialog" aria-modal="true" aria-labelledby="lvl-h" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => trapFocus(e, store.dismissLevelUp)}>
            <p className="levelup-burst" aria-hidden="true">🏅</p>
            <p className="eyebrow">Level {s.levelUp.n}!</p>
            <h2 id="lvl-h">Your shop is now a {s.levelUp.name}</h2>
            <p>{s.levelUp.perk}</p>
            <button type="button" className="btn btn-primary btn-lg" autoFocus onClick={store.dismissLevelUp}>Yay!</button>
          </div>
        </div>
      )}
    </>
  );
}
