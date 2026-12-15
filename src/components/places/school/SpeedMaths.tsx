// ⚡ Speed maths: as many sums as you can in 45 seconds. On your own, or racing friends who are in town: whoever
// starts the race, everyone waiting in the classroom joins in and gets the same sums.

import { useEffect, useMemo, useRef, useState } from 'react';
import { MATHS_SECS, checkTyped, mathsPay, seedOf, seeded, sumAt } from '../../../game/classGames';
import { town } from '../../../mp/town';
import { finishGame, useClass } from '../../../state/classGames';
import { fmt } from '../../../lib/svg';
import type { PlaceApi } from '../Civic';
import { Card, Says } from '../kit';

type Mode = 'menu' | 'lobby' | 'play' | 'done';
interface Round { race: string; start: number; together: boolean }

const COUNT_MS = 3000;
const RACE_COUNT_MS = 5000;
const newRace = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);

/** Re-render while something's ticking. */
function useTick(on: boolean, ms = 100) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [on, ms]);
}

export function SpeedMaths({ api, onBack, teacher = 'Mr Okafor' }: { api: PlaceApi; onBack: () => void; teacher?: string }) {
  const save = useClass();
  const [mode, setMode] = useState<Mode>('menu');
  const [round, setRound] = useState<Round | null>(null);
  const [score, setScore] = useState(0);
  const [miss, setMiss] = useState(0);
  const [typed, setTyped] = useState('');
  const [shake, setShake] = useState(0);
  const [result, setResult] = useState('');
  const t = town();
  const scoreRef = useRef(0);
  const ended = useRef('');
  const seen = useRef(new Map<string, { name: string; score: number; done: boolean }>());
  scoreRef.current = score;

  // the sums: the same for everyone in the same race
  const rnd = useMemo(() => (round ? seeded(seedOf(round.race)) : null), [round]);
  const sums = useMemo(() => {
    if (!rnd) return [];
    return Array.from({ length: 120 }, (_, i) => sumAt(rnd, i));
  }, [rnd]);
  const sum = sums[score + miss];

  const now = Date.now();
  const together = mode === 'lobby' || !!round?.together;
  useTick(mode === 'lobby' || mode === 'play' || (mode === 'done' && together), mode === 'play' ? 100 : 400);

  // in the classroom with friends: be in town
  useEffect(() => {
    if (!together) return;
    const off = t.hold();
    return () => { t.classOff(); off(); };
  }, [together]); // eslint-disable-line react-hooks/exhaustive-deps

  // tell the class where I am, now and then
  useEffect(() => {
    if (!together) return;
    const send = () => {
      if (mode === 'lobby') t.classSend('maths', { score: 0 });
      else if (round) t.classSend('maths', { score: scoreRef.current, race: round.race, starts: Math.max(0, round.start - Date.now()), done: mode === 'done' });
    };
    send();
    const iv = setInterval(send, 700);
    return () => clearInterval(iv);
  }, [together, mode, round]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (r: Round) => {
    api.sfx('bell');
    setRound(r); setScore(0); setMiss(0); setTyped(''); setResult('');
    seen.current = new Map();
    setMode('play');
  };
  const solo = () => begin({ race: newRace(), start: Date.now() + COUNT_MS, together: false });
  const startRace = () => begin({ race: newRace(), start: Date.now() + RACE_COUNT_MS, together: true });

  const mates = together ? t.classmates('maths', now) : [];
  // waiting in the classroom and a friend starts a race: join it
  useEffect(() => {
    if (mode !== 'lobby') return;
    const r = mates.find((m) => m.race && m.start !== undefined && m.start > Date.now() - 1500 && !m.done);
    if (r) begin({ race: r.race!, start: r.start!, together: true });
  });

  const end = mode === 'play' && round ? round.start + MATHS_SECS * 1000 : 0;
  const left = mode === 'play' && round ? Math.max(0, end - now) : 0;
  const counting = mode === 'play' && round ? round.start - now : 0;

  // time's up
  useEffect(() => {
    if (mode !== 'play' || !round || now < end || ended.current === round.race) return;
    // once per race (saving the score re-renders before the mode changes)
    ended.current = round.race;
    setMode('done');
    const others = round.together ? [...seen.current.values()] : [];
    const won = others.length > 0 && others.every((o) => o.score < score);
    const best = finishGame('maths', score, won);
    const pay = mathsPay(score);
    if (pay > 0) api.earn(pay);
    api.sfx(best || won ? 'fanfare' : 'chaching');
    setResult(`${score} sum${score === 1 ? '' : 's'} right in ${MATHS_SECS} seconds!${best ? ' 🏆 A new best!' : ''} You earned ${fmt(pay)} pocket money.`);
    api.say(`Time’s up! ${score} right. You earned ${fmt(pay)}.`);
  });

  const press = (k: string) => {
    if (mode !== 'play' || counting > 0 || !sum) return;
    if (k === 'back') { setTyped((x) => x.slice(0, -1)); return; }
    const next = (typed + k).slice(0, 4);
    const c = checkTyped(next, sum.answer);
    if (c === 'right') { api.sfx('ding'); setScore((n) => n + 1); setTyped(''); return; }
    if (c === 'wrong') { api.sfx('tap'); setShake((n) => n + 1); setMiss((n) => n + 1); setTyped(''); return; }
    setTyped(next);
  };
  const skip = () => { if (mode === 'play' && counting <= 0) { setMiss((n) => n + 1); setTyped(''); } };

  // the keyboard: digits, backspace, Enter to skip
  useEffect(() => {
    if (mode !== 'play') return;
    const key = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
      else if (e.key === 'Enter') { e.preventDefault(); skip(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const status = t.status();

  if (mode === 'menu') {
    return (
      <Card title="⚡ Speed maths" className="cg-card">
        <Says who={teacher}>How many sums can you do in {MATHS_SECS} seconds? Type the answer: it moves on by itself when you’re right. Your best: {save.best.maths ?? 0}.</Says>
        <div className="pl-row">
          <button type="button" className="pl-btn go" onClick={solo}>✏️ Play on my own</button>
          <button type="button" className="pl-btn go" onClick={() => setMode('lobby')}>👫 Race my friends</button>
          <button type="button" className="pl-btn" onClick={onBack}>Other games</button>
        </div>
        {save.wins > 0 && <p className="pl-note">Races won against friends: {save.wins} 🏅</p>}
      </Card>
    );
  }

  if (mode === 'lobby') {
    const waiting = mates.filter((m) => !m.race || m.done);
    return (
      <Card title="👫 Race my friends" className="cg-card">
        {status === 'hidden' ? (
          <>
            <p>To race friends you need to be seen in town.</p>
            <button type="button" className="pl-btn go" onClick={() => t.setShown(true)}>Show me in town</button>
          </>
        ) : (
          <>
            <Says who={teacher}>{status === 'online' ? 'Everyone in the classroom races together. When you’re all here, press Start!' : 'Connecting to town…'}</Says>
            <ul className="cg-class" aria-label="In the classroom">
              <li className="me">🙋 You</li>
              {waiting.map((m) => <li key={m.id}>🙂 {m.name}</li>)}
            </ul>
            {waiting.length === 0 && status === 'online' && <p className="pl-note">Nobody else is here yet. Ask a friend in town to come to Slice Street School and pick Speed maths → Race my friends.</p>}
            <div className="pl-row">
              <button type="button" className="pl-btn go" onClick={startRace} disabled={status !== 'online'}>🏁 Start the race{waiting.length ? ` (${waiting.length + 1} racers)` : ''}</button>
              <button type="button" className="pl-btn" onClick={() => setMode('menu')}>Back</button>
            </div>
          </>
        )}
      </Card>
    );
  }

  const board = (racers: { name: string; score: number; me?: boolean; done?: boolean }[]) => (
    <ol className="cg-board" aria-label="Scores">
      {[...racers].sort((a, b) => b.score - a.score).map((r, i) => (
        <li key={r.name + i} className={r.me ? 'me' : ''}><span>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`} {r.name}</span><b>{r.score}</b></li>
      ))}
    </ol>
  );
  // everyone in this race, as last heard (they may go back to the classroom before I look)
  const raceMates = round?.together ? t.classmates('maths', now).filter((m) => m.race === round.race) : [];
  for (const m of raceMates) seen.current.set(m.id, { name: m.name, score: m.score, done: m.done });

  if (mode === 'play') {
    return (
      <Card title={round?.together ? '⚡ Speed maths race' : '⚡ Speed maths'} className="cg-card">
        <div className="cg-top">
          <span className="cg-time" aria-label={`${Math.ceil(left / 1000)} seconds left`}>⏱️ {counting > 0 ? MATHS_SECS : Math.ceil(left / 1000)}s</span>
          <span className="cg-score">✅ {score}</span>
        </div>
        <div className="cg-bar" aria-hidden="true"><span style={{ width: `${counting > 0 ? 100 : (left / (MATHS_SECS * 1000)) * 100}%` }} /></div>
        {counting > 0 ? (
          <p className="cg-big" role="status">{counting > 2000 ? 'Ready…' : counting > 1000 ? 'Steady…' : 'Go!'}</p>
        ) : (
          <>
            <p key={shake} className={'cg-sum' + (shake ? ' cg-shake' : '')} aria-live="polite">{sum?.text} = <span className="cg-typed">{typed || '?'}</span></p>
            <div className="cg-pad" role="group" aria-label="Number keys">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => <button key={k} type="button" onPointerDown={(e) => { e.preventDefault(); press(k); }} onClick={(e) => { if (e.detail === 0) press(k); }}>{k}</button>)}
              <button type="button" aria-label="Delete" onPointerDown={(e) => { e.preventDefault(); press('back'); }} onClick={(e) => { if (e.detail === 0) press('back'); }}>⌫</button>
              <button type="button" onPointerDown={(e) => { e.preventDefault(); press('0'); }} onClick={(e) => { if (e.detail === 0) press('0'); }}>0</button>
              <button type="button" className="cg-skip" onClick={skip}>Skip</button>
            </div>
          </>
        )}
        {round?.together && board([{ name: 'You', score, me: true }, ...raceMates.map((m) => ({ name: m.name, score: m.score }))])}
        <div className="pl-row"><button type="button" className="pl-btn" onClick={() => { setRound(null); setMode(round?.together ? 'lobby' : 'menu'); }}>✖ Stop</button></div>
      </Card>
    );
  }

  // done
  const others = round?.together ? [...seen.current.values()] : [];
  const stillGoing = others.some((o) => !o.done);
  return (
    <Card title="⚡ Time’s up!" className="cg-card">
      <p className="cg-big">{score} ✅</p>
      <p className="sc-msg" role="status">{result}</p>
      {round?.together && (
        <>
          {board([{ name: 'You', score, me: true }, ...others.map((m) => ({ name: m.name, score: m.score }))])}
          {stillGoing && <p className="pl-note">Waiting for the others to finish…</p>}
          {!stillGoing && others.length > 0 && <p className="sc-msg">{others.every((o) => o.score < score) ? '🏆 You won the race!' : others.some((o) => o.score > score) ? `${[...others].sort((a, b) => b.score - a.score)[0].name} won this time. Race again!` : 'A draw!'}</p>}
        </>
      )}
      <div className="pl-row">
        {round?.together ? <button type="button" className="pl-btn go" onClick={() => setMode('lobby')}>👫 Back to the classroom</button> : <button type="button" className="pl-btn go" onClick={solo}>⚡ Play again</button>}
        <button type="button" className="pl-btn" onClick={onBack}>Other games</button>
      </div>
    </Card>
  );
}
