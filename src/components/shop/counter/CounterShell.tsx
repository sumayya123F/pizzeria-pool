// The other side of the counter: you're the customer in one of the town's shops, in that shop's own look.
// You queue, order from its menu, pay at the till, watch it being made, then eat it (or look in the mirror).
// Each shop (BakeryCounter, IceCounter, CafeCounter, SalonCounter) fills in its menu, its making and its treat.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { SERVE_SECS, aheadOf, repFor } from '../../../game/counterVisit';
import type { Look } from '../../../game/shop';
import { fmt } from '../../../lib/svg';
import type { Sfx } from '../../../lib/sound';
import { didDeed } from '../../../state/today';
import { playerLook } from '../../drive/walkIn';
import { Customer } from '../Customer';
import './counter.css';

export interface CounterApi {
  wallet: number;
  spend: (amount: number, what: string) => boolean;
  rep: (n: number) => void;
  sfx: (s: Sfx) => void;
  say: (text: string) => void;
}
/** Something for your pizzeria to take away (sweets for waiting customers): bought at the till. */
export interface TakeAway { id: string; name: string; emoji: string; price: number; desc: string; buy: () => boolean }

export type Phase = 'queue' | 'order' | 'till' | 'making' | 'enjoy';
export interface Step { say: string; view: ReactNode }

export interface ShopDef<O> {
  theme: 'bakery' | 'ice' | 'cafe' | 'salon';
  name: string;
  emoji: string;
  keeper: { name: string; look: Look };
  hello: string;
  /** the backdrop behind the counter */
  scene: ReactNode;
  /** you, ordering: call `done` with the order */
  menu: (done: (o: O) => void) => ReactNode;
  price: (o: O) => number;
  label: (o: O) => string;
  /** what you watch while it's made, one step at a time */
  steps: (o: O) => Step[];
  /** your treat, after `bites` bites (the salon: the mirror) */
  enjoy: (o: O, bites: number) => ReactNode;
  /** how many bites, and the word for one ("Bite", "Lick", "Sip"); none: nothing to eat */
  eat?: { n: number; verb: string; done: string };
  /** after the treat: anything extra (the salon's "keep this colour") */
  after?: (o: O) => ReactNode;
  takeaway?: TakeAway[];
  /** the front of the counter: the glass case, the freezer… */
  front?: ReactNode;
  /** the salon: while it's being done you're in the chair, not in the queue */
  seated?: boolean;
}

const QUEUE_LOOKS: Look[] = [
  { skin: '#7A4B2C', hair: '#2B2118', hairStyle: 2, shirt: '#3B6FB6' },
  { skin: '#F2CBA8', hair: '#C9A13A', hairStyle: 3, shirt: '#2F8F46' },
  { skin: '#C68B5E', hair: '#1E1E1E', hairStyle: 1, shirt: '#E0812B' },
];

export function CounterShell<O>({ def, api, onLeave, leaveLabel = 'Leave' }: { def: ShopDef<O>; api: CounterApi; onLeave: () => void; leaveLabel?: string }) {
  const me = useMemo(playerLook, []);
  const [ahead, setAhead] = useState(() => aheadOf());
  const [phase, setPhase] = useState<Phase>(() => (ahead ? 'queue' : 'order'));
  const [order, setOrder] = useState<O | null>(null);
  const [step, setStep] = useState(0);
  const [bites, setBites] = useState(0);
  const [msg, setMsg] = useState('');
  const [bad, setBad] = useState(false);
  const firstBuy = useRef(true);
  const reduced = useMemo(() => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } }, []);
  const steps = useMemo(() => (order ? def.steps(order) : []), [order, def]);
  const panel = useRef<HTMLDivElement>(null);

  // the people in front of you get served one by one
  useEffect(() => {
    if (phase !== 'queue') return;
    const t = window.setTimeout(() => {
      api.sfx('chaching');
      if (ahead > 1) setAhead(ahead - 1);
      else { setAhead(0); setPhase('order'); api.sfx('bell'); api.say(`${def.keeper.name}: Next please! ${def.hello}`); }
    }, (reduced ? 0.8 : SERVE_SECS) * 1000);
    return () => window.clearTimeout(t);
  }, [phase, ahead]); // eslint-disable-line react-hooks/exhaustive-deps

  // making it: a step every so often
  useEffect(() => {
    if (phase !== 'making') return;
    if (step >= steps.length - 1) {
      const t = window.setTimeout(() => { setPhase('enjoy'); setBites(0); api.sfx('ding'); }, 900);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => { setStep(step + 1); api.sfx('pop'); }, reduced ? 500 : 1500);
    return () => window.clearTimeout(t);
  }, [phase, step, steps.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { panel.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true }); }, [phase]);

  const tell = (t: string, isBad = false) => { setMsg(t); setBad(isBad); if (t) api.say(t); };
  const ordered = (o: O) => { setOrder(o); setPhase('till'); tell(''); api.sfx('tap'); };
  const pay = () => {
    if (!order) return;
    const p = def.price(order);
    if (p > api.wallet || !api.spend(p, def.label(order))) { tell(`That’s ${fmt(p)}, and you have ${fmt(api.wallet)}.`, true); api.sfx('aww'); return; }
    didDeed({ kind: 'customer' });
    if (firstBuy.current) { firstBuy.current = false; const r = repFor(p); if (r) api.rep(r); }
    api.sfx('chaching');
    tell('');
    setStep(0);
    setPhase('making');
  };
  const again = () => { setOrder(null); setPhase('order'); setBites(0); tell(''); };
  const bite = () => {
    if (!def.eat) return;
    const n = bites + 1;
    setBites(n);
    api.sfx(n >= def.eat.n ? 'cheer' : 'plop');
    if (n >= def.eat.n) tell(def.eat.done);
  };

  const keeperSays = phase === 'queue' ? `Be right with you!` : phase === 'order' ? def.hello
    : phase === 'till' && order ? `${def.label(order)}: that’s ${fmt(def.price(order))}, please.`
      : phase === 'making' ? steps[step]?.say ?? '' : `Here you go! Enjoy!`;
  const onCounter = phase === 'making' ? steps[step]?.view : phase === 'enjoy' && order ? def.enjoy(order, bites) : null;
  const eaten = !!def.eat && bites >= def.eat.n;

  return (
    <div className={`cv cv-${def.theme}`}>
      <div className="cv-bar">
        <strong className="cv-name"><span aria-hidden="true">{def.emoji}</span> {def.name}</strong>
        <span className="cv-chip">🛍️ Customer</span>
        <span className="cv-wallet" aria-label={`Your wallet: ${fmt(api.wallet)}`}>🪙 {fmt(api.wallet)}</span>
        <button type="button" className="cv-leave" onClick={onLeave}>{leaveLabel}</button>
      </div>

      <figure className="cv-stage" aria-label={`Inside ${def.name}: ${def.keeper.name} is behind the counter${ahead ? `, and ${ahead} ${ahead === 1 ? 'person is' : 'people are'} in front of you` : ''}.`}>
        <div className="cv-scene" aria-hidden="true">{def.scene}</div>
        <div className="cv-keeper" aria-hidden="true">
          <Customer look={def.keeper.look} mood={phase === 'queue' ? 'ok' : 'happy'} size={118} />
          <span className="cv-tag">{def.keeper.name}</span>
        </div>
        <div className="cv-counter" aria-hidden="true">{def.front && <div className="cv-front">{def.front}</div>}</div>
        <div className="cv-on" aria-hidden="true" key={phase + step + ':' + bites}>{onCounter}</div>
        <div className="cv-line" aria-hidden="true">
          {QUEUE_LOOKS.slice(0, ahead).map((l, i) => (
            <div key={i} className={'cv-person' + (i === 0 ? ' front' : '')}><Customer look={l} mood="waiting" size={74} /></div>
          ))}
          {!(def.seated && (phase === 'making' || phase === 'enjoy')) && <div className={'cv-person me' + (ahead ? '' : ' front')}>
            <Customer look={me} mood={phase === 'enjoy' ? 'happy' : 'waiting'} size={ahead ? 74 : 86} />
            <span className="cv-tag me">You</span>
          </div>}
        </div>
      </figure>

      <div className="cv-panel" ref={panel}>
        <p className="cv-says"><b>{def.keeper.name}:</b> {keeperSays}</p>
        {msg && <p className={'cv-msg' + (bad ? ' bad' : '')} role="status">{msg}</p>}

        {phase === 'queue' && <p className="cv-wait" role="status">🚶 {ahead} {ahead === 1 ? 'person' : 'people'} in front of you… you’re in the queue.</p>}

        {phase === 'order' && def.menu(ordered)}

        {phase === 'till' && order && (
          <div className="cv-till">
            <div className="cv-receipt">
              <span>{def.label(order)}</span>
              <b>{fmt(def.price(order))}</b>
            </div>
            <div className="cv-row">
              <button type="button" className="cv-btn go" data-first onClick={pay} disabled={def.price(order) > api.wallet}>🪙 Pay {fmt(def.price(order))}</button>
              <button type="button" className="cv-btn" onClick={() => setPhase('order')}>✏️ Change my order</button>
            </div>
            {def.price(order) > api.wallet && <p className="cv-msg bad">You need {fmt(Math.round((def.price(order) - api.wallet) * 100) / 100)} more. Change your order, or work a shift first.</p>}
            {def.takeaway && def.takeaway.length > 0 && (
              <div className="cv-take">
                <h3>For your pizzeria</h3>
                <ul>
                  {def.takeaway.map((t) => (
                    <li key={t.id}>
                      <span aria-hidden="true">{t.emoji}</span>
                      <span><b>{t.name}</b><small>{t.desc}</small></span>
                      <button type="button" className="cv-btn sm" disabled={t.price > api.wallet}
                        onClick={() => { if (t.buy()) { api.sfx('chaching'); tell(`${t.emoji} ${t.name}: in your bag for the pizzeria.`); } }}>{fmt(t.price)}</button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {phase === 'making' && (
          <ol className="cv-steps" aria-label="Making it">
            {steps.map((s, i) => <li key={i} className={i < step ? 'done' : i === step ? 'now' : ''}>{i < step ? '✅' : i === step ? '⏳' : '⬜'} {s.say}</li>)}
          </ol>
        )}

        {phase === 'enjoy' && order && (
          <div className="cv-enjoy">
            {def.eat && !eaten && <button type="button" className="cv-btn go big" data-first onClick={bite}>😋 {def.eat.verb} ({def.eat.n - bites} left)</button>}
            {(eaten || !def.eat) && def.after?.(order)}
            {(eaten || !def.eat) && (
              <div className="cv-row">
                <button type="button" className="cv-btn go" data-first onClick={again}>🔁 Order something else</button>
                <button type="button" className="cv-btn" onClick={onLeave}>{leaveLabel}</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** A choice button in a menu: picture, name, price. */
export function Pick({ on, onClick, pic, name, price, sub, disabled, first }: { on?: boolean; onClick: () => void; pic: ReactNode; name: string; price?: string; sub?: string; disabled?: boolean; first?: boolean }) {
  return (
    <button type="button" className={'cv-pick' + (on ? ' on' : '')} aria-pressed={on} onClick={onClick} disabled={disabled} data-first={first || undefined}>
      <span className="cv-pick-pic" aria-hidden="true">{pic}</span>
      <span className="cv-pick-n">{name}</span>
      {sub && <span className="cv-pick-s">{sub}</span>}
      {price && <span className="cv-pick-p">{price}</span>}
    </button>
  );
}
