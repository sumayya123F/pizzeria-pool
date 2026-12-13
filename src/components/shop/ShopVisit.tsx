import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { SHOP_NAMES, TOWN } from '../../game/drive';
import { SHIFT_BONUS, SHIFT_LEN, SHIFT_PAY, SHIFT_WAIT, TOWN_SHOPS, kindOfStop, oncePerTrip, shiftPlan, type TownGood, type TownShop } from '../../game/town';
import type { Look } from '../../game/shop';
import { fmt } from '../../lib/svg';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { trapFocus } from '../checkout/ReviewDialog';
import { Customer } from './Customer';
import { CoinIcon } from './ShopCounter';
import './town.css';

const PEOPLE: Look[] = [
  { skin: '#F5D0B0', hair: '#B23A2A', hairStyle: 3, shirt: '#8E4FA3' },
  { skin: '#7A4B2C', hair: '#2B2118', hairStyle: 2, shirt: '#E08A1E' },
  { skin: '#E8B48F', hair: '#D9A441', hairStyle: 1, shirt: '#3B6FB6' },
  { skin: '#C98E62', hair: '#2B2118', hairStyle: 0, shirt: '#2F8F46' },
  { skin: '#A86F4C', hair: '#5A3A22', hairStyle: 3, shirt: '#E0508A' },
  { skin: '#F2C9A5', hair: '#C9CED3', hairStyle: 1, shirt: '#6E7F21' },
];

/** Parked outside a shop in town: go in to work a shift or to buy things for the pizzeria. */
export function ShopVisit() {
  const { s, store } = usePizzaBuilder();
  const kind = kindOfStop(s.tripAt);
  const shop = TOWN_SHOPS[kind];
  const [tab, setTab] = useState<'hello' | 'work' | 'shop'>('hello');
  const [busy, setBusy] = useState(false);
  const awning = TOWN.shops.find((x) => x.kind === kind)?.color ?? '#E63B2E';
  if (!shop) return null;
  const name = SHOP_NAMES[kind] ?? kind;
  const worked = s.tripDone.includes('work:' + kind);
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => trapFocus(e, () => { if (!busy) setTab('hello'); });

  return (
    <div className="dlg-bd">
      <div className="dlg tv-dlg" role="dialog" aria-modal="true" aria-labelledby="tv-h" onKeyDown={onKey}
        style={{ ['--aw' as string]: awning, ['--wall' as string]: shop.wall, ['--shelf' as string]: shop.shelf }}>
        <div className="tv-front" aria-hidden="true">
          <div className="tv-awning" />
        </div>
        <div className="dlg-h tv-head">
          <div>
            <p className="eyebrow">A shop on Slice Street</p>
            <h2 id="tv-h">{name}</h2>
          </div>
          <span className="mk-wallet" aria-label={`You have ${fmt(s.wallet)}`}><CoinIcon size={22} /> {fmt(s.wallet)}</span>
        </div>

        {tab === 'hello' && (
          <div className="tv-body">
            <div className="tv-scene">
              <Shelves shop={shop} />
              <div className="tv-keeper"><Customer look={shop.keeper.look} mood="happy" size={96} /></div>
              <div className="tv-counter" aria-hidden="true" />
              <p className="tv-bubble"><strong>{shop.keeper.name}:</strong> “{shop.hello}”</p>
            </div>
            <div className="tv-choices">
              <button type="button" className="tv-choice" onClick={() => setTab('work')}>
                <span className="tv-ci" aria-hidden="true">🧑‍🍳</span>
                <span><strong>Work a shift</strong><small>{worked ? 'You already worked here this trip.' : `${shop.job.title}. Earn up to ${fmt(SHIFT_LEN * SHIFT_PAY + SHIFT_BONUS)}.`}</small></span>
              </button>
              <button type="button" className="tv-choice" onClick={() => setTab('shop')}>
                <span className="tv-ci" aria-hidden="true">🛍️</span>
                <span><strong>Shop here</strong><small>Buy things that help Pizzeria Pool.</small></span>
              </button>
            </div>
          </div>
        )}
        {tab === 'work' && <Shift kind={kind} shop={shop} worked={worked} onBusy={setBusy} onBack={() => setTab('hello')} />}
        {tab === 'shop' && <Goods kind={kind} shop={shop} onBack={() => setTab('hello')} />}

        {!busy && (
          <div className="tv-leave">
            <button type="button" className="btn btn-primary" onClick={store.driveBack}>🚗 Drive back to Pizzeria Pool</button>
            <button type="button" className="btn btn-ghost" onClick={store.driveToMarket}>🛒 Drive to the market</button>
          </div>
        )}
      </div>
    </div>
  );
}

function Shelves({ shop }: { shop: TownShop }) {
  const all = [...shop.job.items.map((x) => x.emoji), ...shop.goods.map((g) => g.emoji)];
  return (
    <div className="tv-shelves" aria-hidden="true">
      {[0, 1].map((r) => (
        <div key={r} className="tv-shelf">{Array.from({ length: 6 }, (_, i) => <span key={i}>{all[(i * 2 + r * 3) % all.length]}</span>)}</div>
      ))}
    </div>
  );
}

/* ---------- shop here ---------- */

function Goods({ kind, shop, onBack }: { kind: string; shop: TownShop; onBack: () => void }) {
  const { s, store } = usePizzaBuilder();
  const state = (g: TownGood) => {
    if (g.effect.kind === 'own' && s.owned.includes(g.effect.id)) return 'Yours';
    if (oncePerTrip(g) && s.tripDone.includes('good:' + g.id)) return 'Done';
    if (g.price > s.wallet) return 'short';
    return 'ok';
  };
  return (
    <div className="tv-body">
      <div className="tv-goods">
        {shop.goods.map((g) => {
          const st = state(g);
          return (
            <div key={g.id} className={'tv-good' + (st === 'Yours' || st === 'Done' ? ' got' : '')}>
              <span className="tv-ge" aria-hidden="true">{g.emoji}</span>
              <div className="tv-gt"><strong>{g.name}</strong><small>{g.desc}</small></div>
              <button type="button" className="btn btn-sm btn-collect" disabled={st !== 'ok'} onClick={() => store.buyInTown(kind, g.id)}
                aria-label={`Buy ${g.name} for ${g.price ? fmt(g.price) : 'free'}`}>
                {st === 'Yours' ? 'Yours' : st === 'Done' ? 'Done ✓' : g.price ? fmt(g.price) : 'Free'}
              </button>
            </div>
          );
        })}
      </div>
      {shop.goods.some((g) => state(g) === 'short') && <p className="tv-note">Short of money? Work a shift here first.</p>}
      <button type="button" className="btn btn-soft btn-sm" onClick={onBack}>← Back</button>
    </div>
  );
}

/* ---------- work a shift ---------- */

type Phase = 'intro' | 'play' | 'done';

function Shift({ kind, shop, worked, onBusy, onBack }: { kind: string; shop: TownShop; worked: boolean; onBusy: (b: boolean) => void; onBack: () => void }) {
  const { store } = usePizzaBuilder();
  const [phase, setPhase] = useState<Phase>('intro');
  const [seed, setSeed] = useState(0);
  const plan = useMemo(() => shiftPlan(shop, Math.random), [shop, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const [i, setI] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [flash, setFlash] = useState<'' | 'yes' | 'no'>('');
  const [left, setLeft] = useState(SHIFT_WAIT);
  const [pay, setPay] = useState(0);
  const lock = useRef(false);
  const firstBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => { onBusy(phase === 'play'); return () => onBusy(false); }, [phase, onBusy]);

  // the customer's patience
  useEffect(() => {
    if (phase !== 'play') return;
    setLeft(SHIFT_WAIT);
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const l = SHIFT_WAIT - (performance.now() - t0) / 1000;
      setLeft(l);
      if (l <= 0) { window.clearInterval(id); answer(-1); }
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, i]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (phase === 'play') firstBtn.current?.focus(); }, [phase]);

  const answer = (k: number) => {
    if (lock.current || phase !== 'play') return;
    lock.current = true;
    const ok = k === plan[i];
    const nextCorrect = correct + (ok ? 1 : 0);
    setCorrect(nextCorrect);
    setFlash(ok ? 'yes' : 'no');
    store.sfx(ok ? 'ding' : 'aww');
    window.setTimeout(() => {
      lock.current = false;
      setFlash('');
      if (i + 1 >= SHIFT_LEN) { setPay(store.earnShift(kind, nextCorrect)); setPhase('done'); } else setI(i + 1);
    }, 550);
  };

  if (worked && phase !== 'done') {
    return (
      <div className="tv-body">
        <p className="tv-bubble"><strong>{shop.keeper.name}:</strong> “Thanks for your help earlier! Come back on your next trip.”</p>
        <button type="button" className="btn btn-soft btn-sm" onClick={onBack}>← Back</button>
      </div>
    );
  }

  if (phase === 'intro') {
    return (
      <div className="tv-body">
        <p className="tv-bubble"><strong>{shop.keeper.name}:</strong> “Can you help me out? {SHIFT_LEN} customers are coming. Hand each one what they ask for, before they get tired of waiting.”</p>
        <p className="tv-note">{fmt(SHIFT_PAY)} for each happy customer, and {fmt(SHIFT_BONUS)} extra if you get all {SHIFT_LEN}.</p>
        <div className="tv-row">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => { setSeed(seed + 1); setI(0); setCorrect(0); setPhase('play'); }}>Start the shift</button>
          <button type="button" className="btn btn-soft btn-sm" onClick={onBack}>← Back</button>
        </div>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="tv-body">
        <div className="tv-result" role="status">
          <p className="tv-big">{correct === SHIFT_LEN ? '🌟' : correct >= SHIFT_LEN / 2 ? '😊' : '😅'}</p>
          <h3>You served {correct} of {SHIFT_LEN}</h3>
          <p><CoinIcon size={20} /> You earned <strong>{fmt(pay)}</strong>{correct === SHIFT_LEN ? ', bonus included!' : '.'}</p>
          <p className="tv-bubble"><strong>{shop.keeper.name}:</strong> “{correct >= SHIFT_LEN - 1 ? 'You’re a natural! Come back any time.' : 'Thanks for the help! It gets easier.'}”</p>
        </div>
        <button type="button" className="btn btn-soft btn-sm" onClick={onBack}>← Back to the shop</button>
      </div>
    );
  }

  const want = shop.job.items[plan[i]];
  const who = PEOPLE[(plan[i] + i) % PEOPLE.length];
  return (
    <div className="tv-body">
      <p className="tv-progress" aria-live="off">Customer {i + 1} of {SHIFT_LEN} · {correct} served</p>
      <div className={'tv-ask' + (flash ? ' ' + flash : '')} key={i}>
        <div className="tv-cust"><Customer look={who} mood={flash === 'no' ? 'upset' : flash === 'yes' ? 'happy' : left < 2.5 ? 'waiting' : 'ok'} size={84} /></div>
        <p className="tv-bubble" role="status">“{shop.job.ask} {want.name}, please?”</p>
        <div className="tv-wait" aria-hidden="true"><span style={{ width: `${Math.max(0, left / SHIFT_WAIT) * 100}%` }} /></div>
      </div>
      <div className="tv-items" role="group" aria-label="Hand over">
        {shop.job.items.map((it, k) => (
          <button key={k} ref={k === 0 ? firstBtn : undefined} type="button" className={'tv-item' + (flash && k === plan[i] ? ' right' : '')} onClick={() => answer(k)} aria-label={it.name}>
            <span aria-hidden="true">{it.emoji}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
