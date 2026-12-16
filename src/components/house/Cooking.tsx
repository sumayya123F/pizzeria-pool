// In your kitchen at home: the recipe book on the cupboard (recipes for the shop you run, and everyday ones), the
// fridge and cupboards with everything you bought at Green Basket Market, and cooking a recipe step by step.

import { useEffect, useRef, useState } from 'react';
import { BUSINESS_BY, lastBusiness } from '../../businesses';
import { GROCERY_BY } from '../../game/grocery';
import { COOK_AGAIN, COOK_FIRST, missingFor, recipesFor, groceryName, type Recipe, type StepKind } from '../../game/recipes';
import { COOKED_KEY } from '../../state/store';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { lsGet } from '../../lib/storage';
import { GrocIcon } from '../market/GrocIcon';
import { Pic } from '../ui/Pic';

const DO: Record<StepKind, string> = {
  add: 'Add it', chop: 'Chop chop!', crack: 'Crack!', mix: 'Stir', knead: 'Knead', roll: 'Roll it out', pour: 'Pour',
  blend: 'Whizz!', heat: 'Turn on the heat', bake: 'Into the oven', chill: 'Into the fridge', top: 'Put it on top', serve: 'Serve!',
};
/** Steps you wait for (a little timer runs). */
const WAIT: Partial<Record<StepKind, number>> = { heat: 1800, bake: 2600, chill: 2200, blend: 1200 };

function cookedCounts(): Record<string, number> {
  try { return JSON.parse(lsGet(COOKED_KEY) || '{}') ?? {}; } catch { return {}; }
}

export function Cooking({ mode, onClose, onShop, visitor, onStep }: {
  mode: 'book' | 'pantry'; onClose: () => void; onShop: () => void; visitor?: string;
  /** what you're doing now, to see yourself doing it in the house (null: not cooking); `wait`: it's cooking */
  onStep?: (step: StepKind | null, wait: boolean) => void;
}) {
  const { s, store } = usePizzaBuilder();
  const shop = lastBusiness();
  const biz = BUSINESS_BY[shop];
  const book = recipesFor(shop);
  const [tab, setTab] = useState<'book' | 'pantry'>(mode);
  const [open, setOpen] = useState<Recipe | null>(null);
  const [cooking, setCooking] = useState<{ r: Recipe; step: number; wait: number; waited?: boolean } | null>(null);
  const [done, setDone] = useState<{ r: Recipe; pts: number } | null>(null);
  const box = useRef<HTMLElement>(null);
  const cooked = cookedCounts();
  const pantry = Object.entries(s.pantry).filter(([, n]) => n > 0).sort((a, b) => (GROCERY_BY[a[0]]?.dept ?? '').localeCompare(GROCERY_BY[b[0]]?.dept ?? ''));

  useEffect(() => { box.current?.querySelector<HTMLElement>('button:not([disabled]).ck-first, .mw-panel-h ~ * button:not([disabled])')?.focus(); }, [tab, open, cooking?.step, done]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Escape' && !cooking) { e.preventDefault(); if (open) setOpen(null); else onClose(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, cooking, onClose]);
  // a step you wait for counts down
  useEffect(() => {
    if (!cooking || cooking.wait <= 0) return;
    const id = window.setTimeout(() => setCooking((c) => (c ? { ...c, wait: Math.max(0, c.wait - 100) } : c)), 100);
    return () => window.clearTimeout(id);
  }, [cooking]);

  // you, in the kitchen, doing this step (and holding up the plate at the end)
  const nowKind: StepKind | null = done ? 'serve' : cooking ? cooking.r.steps[cooking.step].kind : null;
  const waiting = !!cooking && cooking.wait > 0;
  const stepRef = useRef(onStep);
  stepRef.current = onStep;
  useEffect(() => { stepRef.current?.(nowKind, waiting); }, [nowKind, waiting, cooking?.step]);
  useEffect(() => () => stepRef.current?.(null, false), []);

  const start = (r: Recipe) => { setOpen(null); setDone(null); setCooking({ r, step: 0, wait: 0 }); };
  const next = () => {
    if (!cooking) return;
    const st = cooking.r.steps[cooking.step];
    const w = WAIT[st.kind];
    if (w && !cooking.waited) { setCooking({ ...cooking, wait: store.reduced() ? 100 : w, waited: true }); return; }
    if (cooking.wait > 0) return;
    if (cooking.step + 1 < cooking.r.steps.length) { setCooking({ r: cooking.r, step: cooking.step + 1, wait: 0 }); return; }
    const first = !(cooked[cooking.r.id] > 0);
    if (store.cookAtHome(cooking.r.id)) setDone({ r: cooking.r, pts: first ? COOK_FIRST : COOK_AGAIN });
    setCooking(null);
  };

  let body;
  if (done) {
    body = (
      <div className="ck-done" role="status">
        <Pic className="ck-big" name={done.r.name} />
        <h4>You made {done.r.name.toLowerCase()}!</h4>
        <p>It smells amazing. <strong>+{done.pts} chef points</strong>{done.pts === COOK_FIRST ? ' for cooking it the first time.' : '.'}</p>
        <p className="ck-lunch">A portion went in your lunchbox: eat it at school at lunchtime!</p>
        <div className="mk-actions">
          <button type="button" className="btn btn-primary ck-first" onClick={() => setDone(null)}>Back to the book</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Done</button>
        </div>
      </div>
    );
  } else if (cooking) {
    const st = cooking.r.steps[cooking.step];
    const waited = cooking.waited;
    const w = WAIT[st.kind];
    body = (
      <div className="ck-cook">
        <ol className="ck-steps" aria-label="Steps">
          {cooking.r.steps.map((x, i) => <li key={i} className={i < cooking.step ? 'did' : i === cooking.step ? 'now' : ''} aria-current={i === cooking.step ? 'step' : undefined}><span aria-hidden="true">{i < cooking.step ? '✓' : i + 1}</span><span className="vh">{x.text}</span></li>)}
        </ol>
        <div className={'ck-stage k-' + st.kind + (cooking.wait > 0 ? ' busy' : '')}>
          <Pic className="ck-big" name={st.text} />
          <p className="ck-text">Step {cooking.step + 1} of {cooking.r.steps.length}: <strong>{st.text}</strong></p>
          {cooking.wait > 0 && w && <div className="ck-timer" role="progressbar" aria-label="Cooking" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(100 - (cooking.wait / w) * 100)}><span style={{ width: `${100 - (cooking.wait / w) * 100}%` }} /></div>}
        </div>
        <button type="button" className="btn btn-primary btn-lg ck-first" onClick={next} disabled={cooking.wait > 0}>
          {cooking.wait > 0 ? 'Wait for it…' : w && waited ? (cooking.step + 1 < cooking.r.steps.length ? 'Done! Next step →' : 'Finished!') : DO[st.kind]}
        </button>
      </div>
    );
  } else if (tab === 'book' && open) {
    const miss = missingFor(open, s.pantry);
    const ok = !Object.keys(miss).length;
    body = (
      <div className="ck-recipe">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(null)}>← All recipes</button>
        <h4><Pic name={open.name} /> {open.name}</h4>
        <p className="muted">{open.blurb}</p>
        <h5>You need</h5>
        <ul className="ck-needs">
          {Object.entries(open.needs).map(([id, n]) => {
            const have = s.pantry[id] ?? 0;
            const g = GROCERY_BY[id];
            return (
              <li key={id} className={have >= n ? 'ok' : 'no'}>
                {g && <GrocIcon look={g.look} size={30} />}
                <span>{n > 1 ? `${n} × ` : ''}{groceryName(id)}</span>
                <strong>{have >= n ? '✓ got it' : `✗ you have ${have}`}</strong>
              </li>
            );
          })}
        </ul>
        <h5>Steps</h5>
        <ol className="ck-list">{open.steps.map((x, i) => <li key={i}><Pic name={x.text} /> {x.text}</li>)}</ol>
        {visitor ? <p className="muted">This is {visitor}’s recipe book. Cook it at your own house!</p> : ok ? (
          <button type="button" className="btn btn-primary btn-lg ck-first" onClick={() => start(open)}>Cook it!</button>
        ) : (
          <div className="ck-miss">
            <p>You need {Object.entries(miss).map(([id, n]) => `${n} ${groceryName(id).toLowerCase()}`).join(', ')}. Get them at Green Basket Market.</p>
            <button type="button" className="btn btn-primary ck-first" onClick={onShop}>Go shopping</button>
          </div>
        )}
      </div>
    );
  } else if (tab === 'book') {
    body = (
      <>
        <p className="ck-intro">{biz ? <>A {biz.name} chef’s recipe book, with recipes from your shop at the front.</> : 'Your recipe book.'} Buy what a recipe needs at the market, then cook it here.</p>
        <ul className="ck-book">
          {book.map((r, i) => {
            const miss = Object.keys(missingFor(r, s.pantry)).length;
            return (
              <li key={r.id}>
                <button type="button" className={'ck-card' + (i === 0 ? ' ck-first' : '')} onClick={() => setOpen(r)} aria-label={`${r.name}. ${r.shop === 'all' ? 'Everyday recipe' : 'From your shop'}. ${miss ? `${miss} things missing` : 'You have everything'}.${cooked[r.id] ? ` Cooked ${cooked[r.id]} times.` : ''}`}>
                  <Pic className="ck-e" name={r.name} />
                  <span className="ck-n">{r.name}</span>
                  <small>{r.shop === 'all' ? 'Everyday' : 'Your shop'}</small>
                  <span className={'ck-have' + (miss ? '' : ' ok')}>{miss ? `${miss} missing` : '✓ Ready to cook'}</span>
                  {cooked[r.id] > 0 && <span className="ck-star" aria-hidden="true">★ ×{cooked[r.id]}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </>
    );
  } else {
    body = pantry.length ? (
      <ul className="ck-pantry">
        {pantry.map(([id, n]) => {
          const g = GROCERY_BY[id];
          return <li key={id}>{g && <GrocIcon look={g.look} size={40} />}<span>{g?.name ?? id}</span><strong>×{n}</strong></li>;
        })}
      </ul>
    ) : (
      <div className="ck-empty">
        <p>The fridge and cupboards are empty! Buy food at Green Basket Market: it comes home with you.</p>
        {!visitor && <button type="button" className="btn btn-primary ck-first" onClick={onShop}>Go shopping</button>}
      </div>
    );
  }

  return (
    <section ref={box} className={'mw-panel ck' + (cooking || done ? ' ck-live' : '')} role="dialog" aria-label={tab === 'book' ? 'The recipe book' : 'The fridge and cupboards'} style={{ ['--ac' as string]: '#C8321F' }}>
      <div className="mw-panel-h">
        <h3>{cooking ? `Cooking ${cooking.r.name.toLowerCase()}` : tab === 'book' ? 'Recipe book' : 'Fridge & cupboards'}</h3>
        {!cooking && !done && (
          <div className="ck-tabs" role="group" aria-label="Show">
            <button type="button" aria-pressed={tab === 'book'} onClick={() => { setTab('book'); setOpen(null); }}>Recipes</button>
            <button type="button" aria-pressed={tab === 'pantry'} onClick={() => setTab('pantry')}>Food ({pantry.reduce((a, [, n]) => a + n, 0)})</button>
          </div>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { if (cooking && !confirm('Stop cooking? Nothing gets used up.')) return; onClose(); }} aria-label="Close">✕ Close</button>
      </div>
      <div className="ck-body">{body}</div>
    </section>
  );
}
