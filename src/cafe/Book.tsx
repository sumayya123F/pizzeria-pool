// The Barista's book: your levels and what they unlock, stickers, everything you've made, the regulars you've
// met (and their stories so far) and reviews.
import { useState } from 'react';
import { Customer } from '../components/shop/Customer';
import { ARTS, DRINKS, DRINK_IDS, FOODS, LEVELS, MAX_HEARTS, REGULARS, levelOf, levelProgress, nextLevel, type ArtId, type FoodId } from './menu';
import { STICKERS } from './progress';
import type { CafeSave } from './save';

type Tab = 'levels' | 'stickers' | 'made' | 'regulars' | 'reviews';
const TABS: { id: Tab; label: string }[] = [
  { id: 'levels', label: '📈 Levels' }, { id: 'stickers', label: '🏅 Stickers' }, { id: 'made', label: '☕ Collection' }, { id: 'regulars', label: '💛 Regulars' }, { id: 'reviews', label: '📰 Reviews' },
];

export function Stars({ n, of = 3 }: { n: number; of?: number }) {
  return <span className="cf-stars" aria-label={`${n} of ${of} stars`}>{'★'.repeat(n)}<span className="off">{'☆'.repeat(Math.max(0, of - n))}</span></span>;
}

export function Book({ save, onClose, start = 'levels' }: { save: CafeSave; onClose: () => void; start?: Tab }) {
  const [tab, setTab] = useState<Tab>(start);
  const lv = levelOf(save.xp), nx = nextLevel(save.xp);
  return (
    <div className="cf-modal" role="dialog" aria-modal="true" aria-labelledby="cf-book-h">
      <div className="cf-card cf-book">
        <div className="cf-book-top">
          <h2 id="cf-book-h">📖 Barista’s book</h2>
          <button type="button" className="cf-btn sm" onClick={onClose} autoFocus>Close</button>
        </div>
        <div className="cf-tabs" role="tablist" aria-label="Book pages">
          {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={'cf-tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </div>
        <div className="cf-book-page" role="tabpanel">
          {tab === 'levels' && (
            <>
              <p><strong>Level {lv.n}: {lv.name}</strong> · {save.xp} XP{nx ? ` · ${nx.at - save.xp} XP to ${nx.name}` : ' · top level!'}</p>
              <div className="cf-xpbar" role="progressbar" aria-label="To the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(levelProgress(save.xp) * 100)}><i style={{ width: `${levelProgress(save.xp) * 100}%` }} /></div>
              <ol className="cf-levels">
                {LEVELS.map((l) => <li key={l.n} className={l.n <= lv.n ? 'got' : ''}><strong>{l.n <= lv.n ? '✅' : '🔒'} {l.n}. {l.name}</strong> <small>{l.at} XP</small><span>{l.unlock}</span></li>)}
              </ol>
            </>
          )}
          {tab === 'stickers' && (
            <>
              <p>{save.stickers.length} of {STICKERS.length} stickers</p>
              <ul className="cf-stickers">
                {STICKERS.map((s) => { const got = save.stickers.includes(s.id); return <li key={s.id} className={got ? 'got' : ''}><span className="cf-sticker" aria-hidden="true">{got ? s.emoji : '❔'}</span><strong>{s.name}</strong><small>{s.how}</small><span className="sr">{got ? 'Earned' : 'Not yet'}</span></li>; })}
              </ul>
            </>
          )}
          {tab === 'made' && (
            <ul className="cf-collection">
              {DRINK_IDS.map((d) => { const n = save.made['drink:' + d] ?? 0; return <li key={d} className={n ? 'got' : ''}><span aria-hidden="true">{n ? DRINKS[d].emoji : '❔'}</span><strong>{DRINKS[d].name}</strong><small>{n ? `made ${n}` : `level ${DRINKS[d].level}`}</small></li>; })}
              {(Object.keys(ARTS) as ArtId[]).map((a) => { const n = save.made['art:' + a] ?? 0, g = save.made['artgood:' + a] ?? 0; return <li key={a} className={n ? 'got' : ''}><span aria-hidden="true">{n ? ARTS[a].emoji : '❔'}</span><strong>{ARTS[a].name.replace(/^a /, '')} art</strong><small>{n ? `${n} poured, ${g} beautiful` : `level ${ARTS[a].level}`}</small></li>; })}
              {(Object.keys(FOODS) as FoodId[]).map((f) => { const n = save.made['food:' + f] ?? 0; return <li key={f} className={n ? 'got' : ''}><span aria-hidden="true">{n ? FOODS[f].emoji : '❔'}</span><strong>{FOODS[f].name}</strong><small>{n ? `served ${n}` : f === 'toastie' ? 'level 4' : 'pastry case'}</small></li>; })}
            </ul>
          )}
          {tab === 'regulars' && (
            <ul className="cf-regulars">
              {REGULARS.map((r) => {
                const s = save.regulars[r.id];
                if (!s?.visits) return <li key={r.id} className="cf-reg locked"><span className="cf-reg-face" aria-hidden="true">❔</span><div><strong>Someone new</strong><small>Comes by from level {r.level}.</small></div></li>;
                return (
                  <li key={r.id} className="cf-reg">
                    <span className="cf-reg-face"><Customer look={r.look} mood="happy" size={56} /></span>
                    <div>
                      <strong>{r.name}</strong> <span className="cf-hearts" aria-label={`${s.hearts} of ${MAX_HEARTS} hearts`}>{'❤️'.repeat(s.hearts)}{'🤍'.repeat(MAX_HEARTS - s.hearts)}</span>
                      <small>{s.visits} visit{s.visits === 1 ? '' : 's'}</small>
                      <ul className="cf-story">{r.story.slice(0, Math.min(s.visits, r.story.length)).map((line, i) => <li key={i}>“{line}”</li>)}</ul>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {tab === 'reviews' && <Reviews save={save} />}
        </div>
      </div>
    </div>
  );
}

export function Reviews({ save }: { save: CafeSave }) {
  if (!save.reviews.length) return <p className="cf-hint">No reviews yet. Make someone’s day and they’ll write one!</p>;
  return (
    <ul className="cf-reviews">
      {save.reviews.map((r, i) => <li key={i} className={r.critic ? 'critic' : ''}><Stars n={r.stars} /> <strong>{r.who}</strong> <small>Day {r.day}</small><p>{r.text}</p></li>)}
    </ul>
  );
}
