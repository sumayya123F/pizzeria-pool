// School sports day on the field (Wednesdays): the sprint and the egg-and-spoon race against three classmates.
// The rules are game/sports.ts.

import { useEffect, useRef, useState } from 'react';
import { EGG_DROP_S, EGG_STEPS, RACES, SPRINT_TAPS, medalFor, nth, placeOf, rivals, steady, wobble, type RaceId, type Rival } from '../../game/sports';
import { didDeed } from '../../state/today';
import { fmt } from '../../lib/svg';
import type { PlaceApi } from './Civic';
import { Card, Says } from './kit';
import { Initials } from '../ui/Initials';

type Run = {
  race: RaceId;
  others: Rival[];
  /** when the starter's gun goes (performance.now) */
  go: number;
  /** taps (sprint) or steps (egg) */
  n: number;
  /** seconds lost to dropped eggs */
  lost: number;
  drops: number;
  oops: number;
  /** your time, once you're over the line */
  secs: number | null;
};

const COUNT_MS = 3000;
const LANES = ['#E8304A', '#3B6FB6', '#F2C230', '#5AAE5E'];

export function SportsDay({ api, onBack }: { api: PlaceApi; onBack: () => void }) {
  const [run, setRun] = useState<Run | null>(null);
  const [now, setNow] = useState(() => performance.now());
  const [msg, setMsg] = useState('');
  const cardRef = useRef<HTMLDivElement>(null);
  const runRef = useRef(run);
  runRef.current = run;

  // the clock: ticks while a race is on
  useEffect(() => {
    if (!run || run.secs !== null) return;
    let raf = 0;
    const tick = () => { setNow(performance.now()); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run?.go, run?.secs]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (race: RaceId) => {
    api.sfx('bell');
    setMsg('');
    setRun({ race, others: rivals(race, Math.random), go: performance.now() + COUNT_MS, n: 0, lost: 0, drops: 0, oops: 0, secs: null });
    requestAnimationFrame(() => cardRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  const finish = (r: Run, t: number) => {
    const secs = Math.round((t + r.lost) * 10) / 10;
    const place = placeOf(secs, r.others);
    const m = medalFor(place);
    didDeed({ kind: 'race', place });
    api.earn(m.pay);
    api.sfx(place === 1 ? 'fanfare' : 'chaching');
    const name = RACES.find((x) => x.id === r.race)!.short;
    setMsg(`${nth(place)} in ${name} in ${secs.toFixed(1)} seconds! ${m.name === 'Well run' ? 'Well run!' : `A ${m.name.toLowerCase()} medal!`} You earned ${fmt(m.pay)} pocket money.`);
    api.say(`You came ${nth(place)}. You earned ${fmt(m.pay)}.`);
    setRun({ ...r, secs });
  };

  /** Run (sprint) or step (egg). */
  const press = () => {
    const r = runRef.current;
    if (!r || r.secs !== null) return;
    const t = (performance.now() - r.go) / 1000;
    if (t < 0) return; // not before the gun!
    if (r.race === 'sprint') {
      const n = r.n + 1;
      if (n >= SPRINT_TAPS) { finish({ ...r, n }, t); return; }
      setRun({ ...r, n });
      return;
    }
    if (!steady(wobble(t))) {
      // it falls off: pick it up again, and that takes time
      api.sfx('aww');
      setRun({ ...r, lost: r.lost + EGG_DROP_S, drops: r.drops + 1, oops: performance.now() });
      return;
    }
    const n = r.n + 1;
    api.sfx('ding');
    if (n >= EGG_STEPS) { finish({ ...r, n }, t); return; }
    setRun({ ...r, n });
  };

  // space bar runs too
  useEffect(() => {
    if (!run || run.secs !== null) return;
    const key = (e: KeyboardEvent) => { if (e.code === 'Space' && !e.repeat) { e.preventDefault(); press(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [run?.go, run?.secs]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!run) {
    return (
      <Card title="Sports day on the field" className="sd-card">
        <Says who="Mr Okafor">It’s sports day! Pick a race. Gold wins {fmt(medalFor(1).pay)}, silver {fmt(medalFor(2).pay)} and bronze {fmt(medalFor(3).pay)}.</Says>
        {msg && <p className="sc-msg" role="status">{msg}</p>}
        <ul className="sc-subjects">
          {RACES.map((r) => (
            <li key={r.id}>
              <button type="button" className="sc-subject" onClick={() => start(r.id)}>
                <Initials className="sc-subject-e" name={r.name} />
                <strong>{r.name}</strong>
                <small>{r.blurb}</small>
              </button>
            </li>
          ))}
        </ul>
        <div className="pl-row"><button type="button" className="pl-btn" onClick={onBack}>Back inside</button></div>
      </Card>
    );
  }

  const info = RACES.find((x) => x.id === run.race)!;
  const t = Math.max(0, ((run.secs !== null ? run.go + run.secs * 1000 - run.lost * 1000 : now) - run.go) / 1000);
  const count = run.go - now;
  const total = run.race === 'sprint' ? SPRINT_TAPS : EGG_STEPS;
  const me = Math.min(1, run.n / total);
  const w = wobble(t);
  const ok = steady(w);
  const oops = now - run.oops < 700;
  const lanes = [...run.others.map((o) => ({ name: o.name, at: Math.min(1, (t + run.lost) / o.secs) })), { name: 'You', at: me }];

  return (
    <div ref={cardRef}>
    <Card title={`${info.name}`} className="sd-card">
      <svg className="sd-track" viewBox="0 0 400 104" role="img" aria-label={`The track: you are ${Math.round(me * 100)}% of the way`}>
        <rect width="400" height="104" rx="10" fill="#5AAE5E" />
        {lanes.map((l, i) => (
          <g key={l.name} transform={`translate(0 ${8 + i * 22})`}>
            <rect x="10" width="380" height="20" fill="#D9643A" />
            <line x1="10" x2="390" y1="20" y2="20" stroke="#fff" strokeWidth="2" />
            <text x="14" y="14" fontSize="10" fill="#fff" fontWeight="700">{l.name}</text>
            <circle cx={54 + l.at * 316} cy="10" r="7" fill={LANES[i]} stroke="#fff" strokeWidth={l.name === 'You' ? 3 : 1} />
            {run.race === 'egg' && <ellipse cx={54 + l.at * 316} cy="2" rx="4" ry="5" fill="#FFF8E7" stroke="#C9A27A" />}
          </g>
        ))}
        <rect x="370" y="6" width="5" height="92" fill="#fff" />
      </svg>

      {run.secs === null && count > 0 && <p className="sd-count" role="status">{count > 2000 ? 'On your marks…' : count > 1000 ? 'Get set…' : 'Ready…'}</p>}
      {run.secs === null && count <= 0 && <p className="sd-count go">{count > -700 ? 'GO!' : `${t.toFixed(1)} s${run.lost ? ` + ${run.lost} s` : ''}`}</p>}

      {run.race === 'egg' && run.secs === null && (
        <div className={'sd-wobble' + (ok ? ' ok' : '') + (oops ? ' oops' : '')} aria-hidden="true">
          <span className="sd-zone" />
          <span className="sd-egg" style={{ left: `${50 + w * 46}%` }}><svg width="22" height="28" viewBox="0 0 22 28"><ellipse cx="11" cy="15" rx="10" ry="13" fill="#FFFDF6" stroke="#C9B79A" strokeWidth="1.5" /></svg></span>
        </div>
      )}
      {run.race === 'egg' && run.secs === null && <p className="pl-note" role="status">{oops ? 'Oops, the egg fell! Pick it up and go again (+2 s).' : ok ? 'Steady… step now!' : 'Wobbly! Wait for the green.'}</p>}

      {run.secs === null ? (
        <div className="pl-row">
          <button type="button" className="pl-btn go sd-go" onPointerDown={(e) => { e.preventDefault(); press(); }} onClick={(e) => { if (e.detail === 0) press(); }} disabled={count > 0}>
            {run.race === 'sprint' ? `Run! (${run.n}/${SPRINT_TAPS})` : `Step (${run.n}/${EGG_STEPS})`}
          </button>
          <button type="button" className="pl-btn" onClick={() => setRun(null)}>Stop racing</button>
        </div>
      ) : (
        <>
          <p className="sc-msg" role="status">{msg}</p>
          <ol className="sd-results">
            {[...run.others.map((o) => ({ name: o.name, secs: o.secs })), { name: 'You', secs: run.secs }].sort((a, b) => a.secs - b.secs || (a.name === 'You' ? -1 : 1)).map((x, i) => (
              <li key={x.name} className={x.name === 'You' ? 'me' : ''}>{i + 1}. {x.name}: {x.secs.toFixed(1)} s</li>
            ))}
          </ol>
          <div className="pl-row">
            <button type="button" className="pl-btn go" onClick={() => start(run.race)}>Race again</button>
            <button type="button" className="pl-btn" onClick={() => setRun(null)}>Other races</button>
          </div>
        </>
      )}
    </Card>
    </div>
  );
}
