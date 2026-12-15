// The Salon book: your level and what each level opens, stickers, the style book of every look you've made,
// the regulars you've met (with their usual and their story), and reviews.
import { useState } from 'react';
import { SalonHead, Hand } from './Hair';
import { COLOURS, freshLook } from './look';
import { MAX_HEARTS, REGULARS, servicesFor } from './people';
import { BOOK, LEVELS, STICKERS, levelOf, levelProgress, nextLevel, rating, type SalonSave } from './progress';
import { speech } from './look';
import { Initials } from '../components/ui/Initials';

type Tab = 'levels' | 'stickers' | 'styles' | 'regulars' | 'reviews';
const TABS: { id: Tab; label: string }[] = [
  { id: 'levels', label: 'Levels' }, { id: 'stickers', label: '★ Stickers' }, { id: 'styles', label: 'Style book' },
  { id: 'regulars', label: 'Regulars' }, { id: 'reviews', label: 'Reviews' },
];

export function SalonBook({ save, onClose, start = 'levels' }: { save: SalonSave; onClose: () => void; start?: Tab }) {
  const [tab, setTab] = useState<Tab>(start);
  const lvl = levelOf(save.xp), next = nextLevel(save.xp);
  const got = new Set(save.book);
  return (
    <div className="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-book-h" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="sl-card sl-book">
        <div className="sl-book-top">
          <h2 id="sl-book-h">Salon book</h2>
          <button type="button" className="sl-btn sm" onClick={onClose} autoFocus>Close</button>
        </div>
        <div className="sl-tabs" role="tablist" aria-label="Book pages">
          {TABS.map((t) => <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={'sl-tab' + (tab === t.id ? ' on' : '')} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </div>
        <div className="sl-book-page" role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.label}>
          {tab === 'levels' && (
            <>
              <XpBar xp={save.xp} />
              <ol className="sl-levels">
                {LEVELS.map((l) => (
                  <li key={l.n} className={l.n <= lvl.n ? 'done' : l === next ? 'next' : ''}>
                    <strong>{l.n <= lvl.n ? '✓' : ''} Level {l.n}: {l.name}</strong> <small>{l.at} XP</small>
                    <p>{l.unlock}</p>
                  </li>
                ))}
              </ol>
            </>
          )}
          {tab === 'stickers' && (
            <>
              <p className="sl-hint">{save.stickers.length} of {STICKERS.length} stickers</p>
              <ul className="sl-stickers">
                {STICKERS.map((s) => {
                  const have = save.stickers.includes(s.id);
                  return <li key={s.id} className={have ? 'have' : ''}><Initials className="sl-sticker" name={s.title} locked={!have} /><strong>{s.title}</strong><small>{s.desc}</small>{!have && <span className="sl-sr">not earned yet</span>}</li>;
                })}
              </ul>
            </>
          )}
          {tab === 'styles' && (
            <>
              <p className="sl-hint">{BOOK.filter((b) => got.has(b.id)).length} of {BOOK.length} looks collected. Make a look someone asked for to add it.</p>
              {(['Styles', 'Colours', 'Nail art', 'Finishing touches'] as const).map((g) => (
                <section key={g}>
                  <h3>{g}</h3>
                  <ul className="sl-looks">
                    {BOOK.filter((b) => b.group === g).map((b) => {
                      const have = got.has(b.id);
                      return (
                        <li key={b.id} className={have ? 'have' : ''}>
                          {g === 'Nail art'
                            ? <Hand skin="#E8B48F" nails={have ? Array(5).fill(COLOURS.pink.hex) : Array(5).fill(null)} art={have ? Array(5).fill(b.look.nailArt) : Array(5).fill(null)} size={64} />
                            : <SalonHead h={have ? b.look : { ...b.look, colour: 'mud' }} skin="#E8B48F" className={'sl-look-head' + (have ? '' : ' locked')} />}
                          <span>{have ? b.name : '???'}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </>
          )}
          {tab === 'regulars' && (
            <ul className="sl-regs">
              {REGULARS.map((r) => {
                const me = save.regulars[r.id];
                if (!me) return <li key={r.id} className="locked"><span className="sl-reg-q" aria-hidden="true">?</span><div><strong>Not met yet</strong><small>Starts visiting at level {r.from}.</small></div></li>;
                return (
                  <li key={r.id}>
                    <SalonHead h={freshLook({ ...r.start, ...(r.usual.colour ? { colour: r.usual.colour } : {}), ...(r.usual.style ? { style: r.usual.style } : {}), ...(r.usual.length != null ? { length: r.usual.length } : {}), acc: r.usual.acc ?? [] })} skin={r.skin} cape={r.shirt} mood="happy" className="sl-reg-head" />
                    <div>
                      <strong>{r.name}</strong> <span aria-label={`${me.hearts} of ${MAX_HEARTS} hearts`}>{''.repeat(me.hearts)}{''.repeat(MAX_HEARTS - me.hearts)}</span>
                      <small>Visits: {me.visits}</small>
                      <p><strong>The usual:</strong> {speech(r.usual, r.kid, () => 0).replace(/^\S+ Can you /, '').replace(/\? .*$/, '')} ({servicesFor(r.usual).length} jobs)</p>
                      <p className="sl-story">{r.story.slice(0, Math.max(1, me.visits)).map((line, i) => <span key={i}>“{line}” </span>)}</p>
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

export function XpBar({ xp }: { xp: number }) {
  const lvl = levelOf(xp), next = nextLevel(xp);
  return (
    <div className="sl-xp">
      <div className="sl-xp-top"><strong>Level {lvl.n}: {lvl.name}</strong><small>{xp} XP</small></div>
      <div className="sl-meter-bar" role="progressbar" aria-label="Progress to the next level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(levelProgress(xp) * 100)}>
        <i style={{ width: `${levelProgress(xp) * 100}%`, background: 'linear-gradient(90deg,#2E9E8A,#9B6BE0)' }} />
      </div>
      <small className="sl-hint">{next ? <>Next unlock at {next.at} XP (level {next.n}): {next.unlock}</> : 'Top level! You’re a salon legend.'}</small>
    </div>
  );
}

export function Reviews({ save, few }: { save: SalonSave; few?: number }) {
  const list = few ? save.reviews.slice(0, few) : save.reviews;
  if (!list.length) return <p className="sl-hint">No reviews yet. Finish a customer and they’ll leave one!</p>;
  return (
    <div className="sl-reviews">
      <p className="sl-hint">Salon rating: <strong>{rating(save.reviews).toFixed(1)} ★</strong></p>
      <ul>
        {list.map((r, i) => (
          <li key={i} className={r.critic ? 'critic' : ''}>
            <span className="sl-stars" aria-label={`${r.stars} stars`}>{'★'.repeat(r.stars)}{'☆'.repeat(3 - r.stars)}</span>
            <q>{r.text.replace(/^“|”$/g, '')}</q>
            <small>— {r.who}{r.critic ? ', the Lagoon Gazette' : ''}, day {r.day}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}
