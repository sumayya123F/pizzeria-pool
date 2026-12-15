// 🎵 Music class: Mr Okafor plays a tune on the xylophone; play it back. Every time you get it right the tune gets
// one note longer.

import { useEffect, useRef, useState } from 'react';
import { NOTES, musicPay, tuneNext } from '../../../game/classGames';
import { finishGame, useClass } from '../../../state/classGames';
import { fmt } from '../../../lib/svg';
import type { PlaceApi } from '../Civic';
import { Card, Says } from '../kit';

let ac: AudioContext | null = null;
/** A xylophone bar: a bright tone that rings and fades. */
function ding(hz: number) {
  try {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return;
    ac ??= new C();
    if (ac.state === 'suspended') void ac.resume();
    const t = ac.currentTime;
    for (const [mult, vol] of [[1, 0.28], [4, 0.05]] as const) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = hz * mult;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (mult === 1 ? 0.9 : 0.25));
      o.connect(g); g.connect(ac.destination);
      o.start(t); o.stop(t + 1);
    }
  } catch { /* no sound */ }
}

type Phase = 'menu' | 'listen' | 'play' | 'out';

export function MusicClass({ api, onBack, teacher = 'Mr Okafor' }: { api: PlaceApi; onBack: () => void; teacher?: string }) {
  const save = useClass();
  const [phase, setPhase] = useState<Phase>('menu');
  const [tune, setTune] = useState<number[]>([]);
  const [pos, setPos] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [msg, setMsg] = useState('');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clear, []);

  const play = (t: number[]) => {
    clear();
    setTune(t); setPos(0); setPhase('listen');
    const gap = Math.max(380, 650 - t.length * 20);
    t.forEach((n, i) => {
      timers.current.push(setTimeout(() => { setLit(n); ding(NOTES[n].hz); }, 700 + i * gap));
      timers.current.push(setTimeout(() => setLit(null), 700 + i * gap + gap * 0.6));
    });
    timers.current.push(setTimeout(() => setPhase('play'), 700 + t.length * gap));
  };
  const start = () => { setMsg(''); play(tuneNext(Math.random, tuneNext(Math.random, []))); };

  const hit = (n: number) => {
    ding(NOTES[n].hz);
    setLit(n);
    timers.current.push(setTimeout(() => setLit((x) => (x === n ? null : x)), 220));
    if (phase !== 'play') return;
    if (n !== tune[pos]) {
      // a wrong note: the longest tune you played right is your score
      const longest = tune.length - 1;
      const best = finishGame('music', longest);
      const pay = musicPay(longest);
      if (pay > 0) api.earn(pay);
      api.sfx('aww');
      setMsg(`Oops, a wrong note! Your longest tune: ${longest} notes.${best && longest > 0 ? ' 🏆 A new best!' : ''} You earned ${fmt(pay)} pocket money.`);
      api.say(`Your longest tune was ${longest} notes. You earned ${fmt(pay)}.`);
      setPhase('out');
      return;
    }
    if (pos + 1 < tune.length) { setPos(pos + 1); return; }
    // the whole tune: well done, and one note more
    setPhase('listen');
    timers.current.push(setTimeout(() => play(tuneNext(Math.random, tune)), 600));
  };

  return (
    <Card title="🎵 Music class" className="cg-card">
      <Says who={teacher}>
        {phase === 'menu' ? `Listen to my tune, then play it back on the xylophone. Each time you get it right, it gets one note longer! Your best: ${save.best.music ?? 0} notes.`
          : phase === 'listen' ? `Listen… (${tune.length} notes)`
          : phase === 'play' ? `Your turn! Note ${pos + 1} of ${tune.length}.`
          : 'Lovely playing! Want another go?'}
      </Says>
      <div className={'mu-xylo' + (phase === 'listen' ? ' listening' : '')} role="group" aria-label="Xylophone">
        {NOTES.map((n, i) => (
          <button key={i} type="button" className={'mu-bar' + (lit === i ? ' lit' : '')} style={{ background: n.colour, height: `${100 - i * 6}%` }} onPointerDown={(e) => { e.preventDefault(); if (phase !== 'listen') hit(i); }} onClick={(e) => { if (e.detail === 0 && phase !== 'listen') hit(i); }} aria-label={`${n.name} bar`}>
            <span>{n.name}</span>
          </button>
        ))}
      </div>
      {msg && <p className="sc-msg" role="status">{msg}</p>}
      <div className="pl-row">
        {(phase === 'menu' || phase === 'out') && <button type="button" className="pl-btn go" onClick={start}>🎵 {phase === 'out' ? 'Play again' : 'Start'}</button>}
        {phase === 'play' && <button type="button" className="pl-btn" onClick={() => play(tune)}>🔁 Hear it again</button>}
        <button type="button" className="pl-btn" onClick={() => { clear(); onBack(); }}>Other games</button>
      </div>
    </Card>
  );
}
