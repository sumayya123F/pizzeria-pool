// The phone's Today app: the weather, what's on in town this week, and today's jobs board.
import { useEffect, useState } from 'react';
import { ALL_DONE_BONUS, WEATHER_MS, eventsOn, jobsFor, townWeather } from '../../game/today';
import { fmt } from '../../lib/svg';
import { collectJob, useJobs } from '../../state/today';
import { usePizzaBuilder } from '../../state/usePizzaBuilder';
import { Pic } from '../ui/Pic';
import { GEAR_BY, gearFor, gearTip, isWinter } from '../../game/gear';

const DAY = 24 * 60 * 60 * 1000;
const WEEKDAY = (t: number) => new Date(t).toLocaleDateString(undefined, { weekday: 'long' });

export default function TodayApp({ onClose }: { onClose: () => void }) {
  const { store } = usePizzaBuilder();
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(id); }, []);
  const jobs = useJobs();
  const [msg, setMsg] = useState('');
  const w = townWeather(now);
  const hoursLeft = Math.max(1, Math.round((WEATHER_MS - (now % WEATHER_MS)) / 3_600_000));
  const list = jobsFor(jobs.day);
  const week = Array.from({ length: 7 }, (_, i) => ({ t: now + i * DAY, ev: eventsOn(now + i * DAY) })).filter((d) => d.ev.length);

  const collect = (id: string) => {
    const r = collectJob(id);
    if (!r) return;
    store.earnWallet(r.pay + r.bonus);
    if (r.rep) store.townGift({ kind: 'rep', n: r.rep });
    store.sfx(r.bonus ? 'fanfare' : 'chaching');
    const t = `+${fmt(r.pay)} and ${r.rep} chef point${r.rep > 1 ? 's' : ''}${r.bonus ? `. All three done: +${fmt(r.bonus)} bonus!` : '.'}`;
    setMsg(t); store.say(t);
  };

  return (
    <div className="hm-app">
      <div className="hm-head">
        <span className="hm-logo td-logo" aria-hidden="true"><Pic id="calendar" size="1em" /></span>
        <h2>Today</h2>
        <button type="button" className="sm-icon-btn" onClick={onClose} aria-label="Close the phone">✕</button>
      </div>
      <div className="hm-scroll">
        <section className={'td-weather td-w-' + w.id} aria-label="The weather">
          <Pic className="td-weather-e" name={w.name} />
          <div>
            <h3>{w.name} in Slice Street</h3>
            <p>{w.blurb}</p>
            <p className="td-gear">
              {gearFor(w.id, isWinter(now)).map((g) => <Pic key={g} id={GEAR_BY[g].pic} size="1.4em" />)}
              <span>{gearTip(w.id, isWinter(now))} {gearFor(w.id, isWinter(now)).length ? 'It’s all in the drawer in your bedroom.' : ''}</span>
            </p>
            <p className="hm-small">It may change in about {hoursLeft} {hoursLeft === 1 ? 'hour' : 'hours'}.</p>
          </div>
        </section>

        <h3 className="hm-sub">Jobs board</h3>
        <ul className="td-jobs">
          {list.map((j) => {
            const n = Math.min(j.need, jobs.done[j.id] ?? 0), done = n >= j.need, paid = jobs.paid.includes(j.id);
            return (
              <li key={j.id} className={'td-job' + (done ? ' done' : '')}>
                <span className="td-job-e" aria-hidden="true">{paid ? '✓' : <Pic name={j.text} />}</span>
                <div>
                  <p className="td-job-t">{j.text}</p>
                  <p className="hm-small">{j.need > 1 ? `${n} of ${j.need} · ` : ''}Pays {fmt(j.pay)} and {j.rep} chef point{j.rep > 1 ? 's' : ''}</p>
                </div>
                {paid ? <span className="td-paid">Paid</span>
                  : done ? <button type="button" className="sm-btn sm-btn-go" onClick={() => collect(j.id)}>Collect</button>
                  : <span className="td-todo">To do</span>}
              </li>
            );
          })}
        </ul>
        <p className="hm-small">{jobs.bonus ? 'All done today! New jobs tomorrow.' : `Finish all three for a ${fmt(ALL_DONE_BONUS)} bonus. New jobs every day.`}</p>
        <p className="td-msg" role="status">{msg}</p>

        <h3 className="hm-sub">What’s on</h3>
        {week.length ? (
          <ul className="td-events">
            {week.map((d, i) => d.ev.map((e) => (
              <li key={i + e.id} className={i === 0 ? 'today' : ''}>
                <Pic className="td-ev-e" name={e.name} />
                <div><p className="td-job-t">{e.name} <span className="td-when">{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : WEEKDAY(d.t)}</span></p><p className="hm-small">{e.blurb}</p></div>
              </li>
            )))}
          </ul>
        ) : <p className="hm-small">Nothing special this week.</p>}
      </div>
    </div>
  );
}
