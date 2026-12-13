// Snip Lagoon, the hair salon you run. Customers come in and wait; you seat one in the chair, then wash, cut,
// colour, style, do their nails and add finishing touches, and show them the mirror. Pay goes in the shared wallet.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BusinessBridge } from '../businesses';
import { lsGet, lsSet } from '../lib/storage';
import { fmt } from '../lib/svg';
import { SalonHead, type Mood } from './Hair';
import {
  NEW_ON, PRICES, SALON_KEY, customersOn, grade, loadSalon, makeCustomer, unlocked, wantedLook, type Grade, type HairLook, type SalonCustomer, type SalonSave, type Service,
} from './look';
import { Colour, Cut, Extras, Nails, Style, Wash, emptyNails, type NailWork, type StationProps } from './Stations';
import './salon.css';

type StationId = 'wash' | 'cut' | 'colour' | 'style' | 'nails' | 'extras';
const STATIONS: { id: StationId; label: string; needs: Service }[] = [
  { id: 'wash', label: '🫧 Wash', needs: 'wash' },
  { id: 'cut', label: '✂️ Cut', needs: 'cut' },
  { id: 'colour', label: '🎨 Colour', needs: 'colour' },
  { id: 'style', label: '💨 Style', needs: 'wash' }, // brush and dryer are there from day 1
  { id: 'nails', label: '💅 Nails', needs: 'nails' },
  { id: 'extras', label: '🎀 Extras', needs: 'extras' },
];
const SERVICE_ICON: Record<Service, string> = { wash: '🫧', cut: '✂️', colour: '🎨', streaks: '🌈', style: '💨', nails: '💅', extras: '🎀' };
const SERVICE_NAME: Record<Service, string> = { wash: 'Wash', cut: 'Cut', colour: 'Colour', streaks: 'Streaks', style: 'Style', nails: 'Nails', extras: 'Extras' };
const MAX_QUEUE = 4;

interface Chair { c: SalonCustomer; hair: HairLook; sat: number; nails: NailWork; station: StationId }
interface Served { id: number; name: string; stars: number; pay: number; tip: number; left?: boolean }
interface Day { queue: SalonCustomer[]; toCome: number; nextIn: number; nextId: number; chair: Chair | null; served: Served[]; t: number }

/** How long someone is happy to sit in the chair: longer for bigger jobs. */
const chairTime = (c: SalonCustomer) => 70 + c.services.length * 35;

export default function Salon(b: BusinessBridge) {
  const [save, setSave] = useState<SalonSave>(() => loadSalon(lsGet(SALON_KEY)));
  const [phase, setPhase] = useState<'morning' | 'open' | 'results'>('morning');
  const [day, setDay] = useState<Day | null>(null);
  const [mood, setMood] = useState<Mood>('waiting');
  const [mirror, setMirror] = useState<{ c: SalonCustomer; hair: HairLook; g: Grade } | null>(null);
  const [bubble, setBubble] = useState<{ text: string; k: number } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [paid, setPaid] = useState(false);
  const moodT = useRef<number | undefined>(undefined);
  const { sfx } = b;

  const say = useCallback((text: string) => setBubble({ text, k: Date.now() }), []);
  useEffect(() => {
    if (!bubble) return;
    const t = setTimeout(() => setBubble(null), 2600);
    return () => clearTimeout(t);
  }, [bubble]);
  const react = useCallback((m: Mood) => {
    setMood(m);
    clearTimeout(moodT.current);
    moodT.current = window.setTimeout(() => setMood('waiting'), 1400);
  }, []);
  useEffect(() => () => clearTimeout(moodT.current), []);

  const open = () => {
    setDay({ queue: [], toCome: customersOn(save.day), nextIn: 1, nextId: 1, chair: null, served: [], t: 0 });
    setPhase('open');
    setPaid(false);
    sfx('bell');
  };

  // the clock: customers arrive, wait (and give up), and the day ends when everyone's been seen
  useEffect(() => {
    if (phase !== 'open') return;
    const iv = setInterval(() => {
      if (mirror) return;
      setDay((d) => {
        if (!d) return d;
        let { queue, toCome, nextIn, nextId } = d;
        const served = [...d.served];
        queue = queue.map((c) => ({ ...c, patience: c.patience - 1 }));
        const gone = queue.filter((c) => c.patience <= 0);
        if (gone.length) {
          sfx('aww');
          for (const c of gone) served.push({ id: c.id, name: c.name, stars: 0, pay: 0, tip: 0, left: true });
          queue = queue.filter((c) => c.patience > 0);
        }
        nextIn -= 1;
        if (toCome > 0 && nextIn <= 0 && queue.length < MAX_QUEUE) {
          queue = [...queue, makeCustomer(save.day, nextId, Math.random)];
          toCome -= 1; nextId += 1;
          nextIn = 14 + Math.random() * 12 - Math.min(8, save.day);
          sfx('bell');
        }
        return { ...d, queue, toCome, nextIn, nextId, served, t: d.t + 1 };
      });
    }, 1000);
    return () => clearInterval(iv);
  }, [phase, mirror, save.day, sfx]);

  // everyone's been seen: close up
  useEffect(() => {
    if (phase === 'open' && day && day.toCome === 0 && !day.queue.length && !day.chair && !mirror) {
      setPhase('results');
      sfx('fanfare');
    }
  }, [phase, day, mirror, sfx]);

  const seat = (c: SalonCustomer) => {
    if (!day || day.chair) { say('Finish with the person in the chair first.'); return; }
    setDay({ ...day, queue: day.queue.filter((x) => x.id !== c.id), chair: { c, hair: { ...c.start }, sat: day.t, nails: emptyNails(), station: 'wash' } });
    setMood('waiting');
    sfx('plop');
  };
  const setHair = useCallback((f: (h: HairLook) => HairLook) => setDay((d) => (d?.chair ? { ...d, chair: { ...d.chair, hair: f(d.chair.hair) } } : d)), []);
  const setNails = useCallback((n: NailWork) => setDay((d) => (d?.chair ? { ...d, chair: { ...d.chair, nails: n } } : d)), []);
  const setStation = (s: StationId) => setDay((d) => (d?.chair ? { ...d, chair: { ...d.chair, station: s } } : d));

  const chair = day?.chair ?? null;
  const chairLeft = chair ? Math.max(0, 1 - (day!.t - chair.sat) / chairTime(chair.c)) : 1;

  const showMirror = () => {
    if (!chair) return;
    const g = grade(chair.c, chair.hair, chairLeft);
    setMirror({ c: chair.c, hair: chair.hair, g });
    sfx(g.stars === 3 ? 'cheer' : g.stars === 0 ? 'aww' : 'ding');
  };
  const goodbye = () => {
    if (!mirror) return;
    const { c, g } = mirror;
    setDay((d) => (d ? { ...d, chair: null, served: [...d.served, { id: c.id, name: c.name, stars: g.stars, pay: g.pay, tip: g.tip }] } : d));
    setMirror(null);
    if (g.pay + g.tip > 0) sfx('chaching');
  };

  const total = day ? day.served.reduce((a, s) => a + s.pay + s.tip, 0) : 0;
  /** Pay out the day and save. `finished`: the whole day was played, so tomorrow comes. */
  const payOut = (finished: boolean) => {
    if (paid || !day) return;
    const perfect = day.served.filter((s) => s.stars === 3).length;
    const next: SalonSave = {
      day: finished ? save.day + 1 : save.day,
      best: Math.max(save.best, total),
      earned: Math.round((save.earned + total) * 100) / 100,
      perfect: save.perfect + perfect,
    };
    lsSet(SALON_KEY, JSON.stringify(next));
    setSave(next);
    setPaid(true);
    if (total > 0) b.earn(Math.round(total * 100) / 100);
  };
  useEffect(() => { if (phase === 'results') payOut(true); }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const exit = () => {
    if (phase === 'open') { setLeaving(true); return; }
    b.onExit();
  };
  const closeNow = () => { payOut(false); setLeaving(false); b.onExit(); };

  const props: StationProps | null = chair && day ? { c: chair.c, hair: chair.hair, setHair, day: save.day, sfx, say, react, mood, nails: chair.nails, setNails } : null;
  const u = unlocked(save.day);

  return (
    <div className="sl-root">
      <header className="sl-bar">
        <span className="sl-logo"><span aria-hidden="true">💇</span> Snip Lagoon</span>
        <span className="sl-day">Day {phase === 'results' && paid ? save.day - 1 : save.day}</span>
        <span className="sl-wallet" aria-label={`Wallet ${fmt(b.wallet)}`}>🪙 {fmt(b.wallet)}</span>
        <button type="button" className="sl-btn sm" onClick={exit}><span aria-hidden="true">🏠</span> Home</button>
      </header>

      <main className="sl-main">
        {phase === 'morning' && (
          <section className="sl-hero">
            <SalonArt />
            <div className="sl-hero-txt">
              <p className="sl-eyebrow">Good morning! · Day {save.day}</p>
              <h1>Snip Lagoon</h1>
              <p>Wash, cut, colour and style. Listen carefully to what each customer asks for, then show them the mirror. {customersOn(save.day)} customers today.</p>
              {NEW_ON[save.day] && <p className="sl-new"><strong>New today:</strong> {NEW_ON[save.day]}</p>}
              <button type="button" className="sl-btn go big" onClick={open}>✂️ Open the salon</button>
              {save.best > 0 && <p className="sl-stat">Best day <strong>{fmt(save.best)}</strong> · Earned here <strong>{fmt(save.earned)}</strong> · Perfect looks <strong>{save.perfect}</strong></p>}
              <ul className="sl-prices" aria-label="Price list">
                {(Object.keys(PRICES) as Service[]).filter((s) => u.has(s)).map((s) => <li key={s}><span aria-hidden="true">{SERVICE_ICON[s]}</span> {SERVICE_NAME[s]} <strong>{fmt(PRICES[s])}</strong></li>)}
              </ul>
            </div>
          </section>
        )}

        {phase === 'open' && day && (
          <>
            <section className="sl-waiting" aria-label="Waiting area">
              <h2>Waiting <small>{day.toCome > 0 ? `${day.toCome} more coming` : 'nobody else coming today'}</small></h2>
              <div className="sl-seats">
                {day.queue.map((c) => (
                  <button key={c.id} type="button" className={'sl-wait' + (c.patience < 15 ? ' cross' : '')} onClick={() => seat(c)} aria-label={`${c.name}: ${c.says} Tap to seat them.`}>
                    <SalonHead h={c.start} skin={c.look.skin} mood={c.patience < 15 ? 'upset' : 'waiting'} seed={c.id} cape={c.look.shirt} className="sl-wait-head" />
                    <span className="sl-wait-name">{c.name}</span>
                    <span className="sl-pat" aria-hidden="true"><i style={{ width: `${(c.patience / c.maxPatience) * 100}%` }} /></span>
                  </button>
                ))}
                {Array.from({ length: Math.max(0, MAX_QUEUE - day.queue.length) }, (_, i) => <span key={'e' + i} className="sl-wait empty" aria-hidden="true">🪑</span>)}
              </div>
            </section>

            {chair && props ? (
              <section className="sl-work">
                <div className="sl-ticket">
                  <div className="sl-ticket-who">
                    <strong>{chair.c.name}</strong>
                    <button type="button" className="sl-btn go sm sl-mirror-btn" onClick={showMirror}>🪞 Mirror: all done</button>
                    <span className="sl-pat big" role="progressbar" aria-label="Time in the chair" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(chairLeft * 100)}><i style={{ width: `${chairLeft * 100}%` }} /></span>
                  </div>
                  <p className="sl-says">“{chair.c.says}”</p>
                  <ul className="sl-jobs">{chair.c.services.map((s) => <li key={s}><span aria-hidden="true">{SERVICE_ICON[s]}</span> {SERVICE_NAME[s]}</li>)}</ul>
                </div>
                <div className="sl-tabs" role="tablist" aria-label="Stations">
                  {STATIONS.filter((s) => u.has(s.needs)).map((s) => (
                    <button key={s.id} type="button" role="tab" aria-selected={chair.station === s.id} className={'sl-tab' + (chair.station === s.id ? ' on' : '')} onClick={() => { setStation(s.id); sfx('tap'); }}>{s.label}</button>
                  ))}
                </div>
                {chair.station === 'wash' && <Wash {...props} />}
                {chair.station === 'cut' && <Cut {...props} />}
                {chair.station === 'colour' && <Colour {...props} />}
                {chair.station === 'style' && <Style {...props} />}
                {chair.station === 'nails' && <Nails {...props} />}
                {chair.station === 'extras' && <Extras {...props} />}
              </section>
            ) : (
              <section className="sl-empty-chair">
                <SalonArt small />
                <p>{day.queue.length ? 'Tap someone in the waiting area to seat them in the chair.' : 'Waiting for the next customer…'}</p>
              </section>
            )}
            {bubble && <p key={bubble.k} className="sl-bubble" role="status">{bubble.text}</p>}
          </>
        )}

        {phase === 'results' && day && (
          <section className="sl-results">
            <h1>Closing time!</h1>
            <p className="sl-total">You earned <strong>{fmt(total)}</strong> today. It's gone in your wallet.</p>
            <ul className="sl-served">
              {day.served.map((s) => (
                <li key={s.id}>
                  <span>{s.name}</span>
                  <span className="sl-stars" aria-label={s.left ? 'walked out' : `${s.stars} stars`}>{s.left ? '🚪 walked out' : '★'.repeat(s.stars) + '☆'.repeat(3 - s.stars)}</span>
                  <span>{fmt(s.pay)}{s.tip > 0 ? ` + ${fmt(s.tip)} tip` : ''}</span>
                </li>
              ))}
            </ul>
            {NEW_ON[save.day] && <p className="sl-new"><strong>Tomorrow:</strong> {NEW_ON[save.day]}</p>}
            <div className="sl-row">
              <button type="button" className="sl-btn go big" onClick={() => { setPhase('morning'); setDay(null); }}>☀️ Next day</button>
              <button type="button" className="sl-btn" onClick={b.onExit}>🏠 Home</button>
            </div>
          </section>
        )}
      </main>

      {mirror && (
        <div className="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-mirror-h">
          <div className="sl-card sl-mirror">
            <h2 id="sl-mirror-h">🪞 {mirror.c.name} takes a look…</h2>
            <div className="sl-compare">
              <figure><SalonHead h={mirror.c.start} skin={mirror.c.look.skin} mood="waiting" seed={mirror.c.id} /><figcaption>Before</figcaption></figure>
              <figure className="after"><SalonHead h={{ ...mirror.hair, dirty: 0, lather: 0 }} skin={mirror.c.look.skin} mood={mirror.g.stars === 3 ? 'wow' : mirror.g.stars === 2 ? 'happy' : mirror.g.stars === 1 ? 'ok' : 'upset'} seed={mirror.c.id} cape={mirror.c.look.shirt} /><figcaption>After</figcaption></figure>
              <figure className="wanted"><SalonHead h={wantedLook(mirror.c)} skin={mirror.c.look.skin} mood="happy" seed={mirror.c.id} cape={mirror.c.look.shirt} /><figcaption>What they wanted</figcaption></figure>
            </div>
            <p className="sl-stars big" aria-label={`${mirror.g.stars} out of 3 stars`}>{'★'.repeat(mirror.g.stars)}{'☆'.repeat(3 - mirror.g.stars)}</p>
            <ul className="sl-marks">{mirror.g.marks.map((m, i) => <li key={i} className={m.ok ? 'ok' : 'no'}><span aria-hidden="true">{m.ok ? '✅' : m.part > 0 ? '🤏' : '❌'}</span> {m.note}</li>)}</ul>
            <p className="sl-total">{fmt(mirror.g.pay)}{mirror.g.tip > 0 ? ` + ${fmt(mirror.g.tip)} tip` : ''}</p>
            <button type="button" className="sl-btn go big" onClick={goodbye} autoFocus>👋 Say goodbye</button>
          </div>
        </div>
      )}

      {leaving && (
        <div className="sl-modal" role="dialog" aria-modal="true" aria-labelledby="sl-leave-h">
          <div className="sl-card">
            <h2 id="sl-leave-h">Close the salon early?</h2>
            <p>Anyone still waiting or in the chair will go home. You keep the {fmt(total)} you've earned, but you'll play Day {save.day} again.</p>
            <div className="sl-row">
              <button type="button" className="sl-btn" onClick={() => setLeaving(false)} autoFocus>Keep working</button>
              <button type="button" className="sl-btn go" onClick={closeNow}>Close and go home</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** The salon: a mirror, a chair and a shelf of bottles. */
function SalonArt({ small }: { small?: boolean }) {
  return (
    <svg className={'sl-art' + (small ? ' small' : '')} viewBox="0 0 320 180" aria-hidden="true">
      <rect width="320" height="180" rx="20" fill="#FDE3EC" />
      <path d="M0 132h320v48H0z" fill="#F5C6D6" />
      {Array.from({ length: 8 }, (_, i) => <rect key={i} x={i * 40} y="132" width="20" height="48" fill="#F0B4C8" />)}
      <ellipse cx="160" cy="62" rx="52" ry="46" fill="#E9C46A" />
      <ellipse cx="160" cy="62" rx="44" ry="38" fill="#CDEBF5" />
      <path d="M134 40q10-10 22-6" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".8" />
      <rect x="120" y="104" width="80" height="34" rx="14" fill="#2E9E8A" />
      <rect x="112" y="92" width="96" height="16" rx="8" fill="#38B49D" />
      <rect x="156" y="138" width="8" height="22" fill="#9AA1AD" />
      <ellipse cx="160" cy="164" rx="30" ry="6" fill="#9AA1AD" />
      <rect x="22" y="56" width="70" height="8" rx="3" fill="#C98F4E" />
      {[['#FF8FB1', 30], ['#7FC4F5', 48], ['#FFD36E', 66], ['#7FD8B5', 80]].map(([c, x], i) => <rect key={i} x={x as number} y={36 - (i % 2) * 6} width="12" height={20 + (i % 2) * 6} rx="4" fill={c as string} />)}
      <text x="250" y="70" fontSize="34">✂️</text>
      <text x="236" y="118" fontSize="30">💅</text>
      <text x="40" y="116" fontSize="30">🎀</text>
    </svg>
  );
}
