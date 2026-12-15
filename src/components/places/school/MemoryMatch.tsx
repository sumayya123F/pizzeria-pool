// Memory match: 16 cards face down; turn two at a time and find all eight pairs in as few goes as you can.

import { useEffect, useState } from 'react';
import { MEMORY_FACES, MEMORY_PAIRS, memoryDeck, memoryPay, memoryStars } from '../../../game/classGames';
import { finishGame, useClass } from '../../../state/classGames';
import { fmt } from '../../../lib/svg';
import type { PlaceApi } from '../Civic';
import { Card, Says } from '../kit';

type Game = { deck: string[]; open: number[]; found: Set<number>; moves: number; start: number; secs: number | null };

export function MemoryMatch({ api, onBack, teacher = 'Mr Okafor' }: { api: PlaceApi; onBack: () => void; teacher?: string }) {
  const save = useClass();
  const [g, setG] = useState<Game | null>(null);
  const [msg, setMsg] = useState('');

  const start = () => { api.sfx('bell'); setMsg(''); setG({ deck: memoryDeck(Math.random), open: [], found: new Set(), moves: 0, start: Date.now(), secs: null }); };

  // two cards up: a pair stays, otherwise they turn back over
  useEffect(() => {
    if (!g || g.open.length !== 2) return;
    const [a, b] = g.open;
    const pair = g.deck[a] === g.deck[b];
    const t = setTimeout(() => {
      const found = pair ? new Set([...g.found, a, b]) : g.found;
      const done = found.size === g.deck.length;
      setG({ ...g, open: [], found, secs: done ? Math.round((Date.now() - g.start) / 1000) : null });
      if (done) {
        const stars = memoryStars(g.moves);
        const best = finishGame('memory', g.moves);
        const pay = memoryPay(stars);
        api.earn(pay);
        api.sfx(stars === 3 ? 'fanfare' : 'chaching');
        setMsg(`${'★'.repeat(stars)} All ${MEMORY_PAIRS} pairs in ${g.moves} goes!${best ? ' A new best!' : ''} You earned ${fmt(pay)} pocket money.`);
        api.say(`All pairs found in ${g.moves} goes. You earned ${fmt(pay)}.`);
      }
    }, pair ? 350 : 800);
    if (pair) api.sfx('ding');
    return () => clearTimeout(t);
  }, [g]); // eslint-disable-line react-hooks/exhaustive-deps

  const flip = (i: number) => {
    if (!g || g.open.length >= 2 || g.open.includes(i) || g.found.has(i) || g.secs !== null) return;
    api.sfx('tap');
    const open = [...g.open, i];
    setG({ ...g, open, moves: g.moves + (open.length === 2 ? 1 : 0) });
  };

  if (!g) {
    return (
      <Card title="Memory match" className="cg-card">
        <Says who={teacher}>Turn over two cards. Same picture? They stay up. Find all {MEMORY_PAIRS} pairs in as few goes as you can! {save.best.memory !== undefined ? `Your best: ${save.best.memory} goes.` : ''}</Says>
        <div className="pl-row">
          <button type="button" className="pl-btn go" onClick={start}>Deal the cards</button>
          <button type="button" className="pl-btn" onClick={onBack}>Other games</button>
        </div>
      </Card>
    );
  }
  return (
    <Card title="Memory match" className="cg-card">
      <p className="pl-note">Goes: <b>{g.moves}</b> · Pairs found: <b>{g.found.size / 2}</b> of {MEMORY_PAIRS}</p>
      <div className="mm-grid" role="grid" aria-label="Cards">
        {g.deck.map((f, i) => {
          const up = g.open.includes(i) || g.found.has(i);
          return (
            <button key={i} type="button" className={'mm-card' + (up ? ' up' : '') + (g.found.has(i) ? ' found' : '')} onClick={() => flip(i)} aria-label={up ? f : `Card ${i + 1}, face down`} disabled={g.found.has(i)}>
              <span aria-hidden="true" style={up ? { color: `hsl(${MEMORY_FACES.indexOf(f) * 30} 70% 45%)` } : undefined}>{up ? f : '?'}</span>
            </button>
          );
        })}
      </div>
      {g.secs !== null && <p className="sc-msg" role="status">{msg}</p>}
      <div className="pl-row">
        <button type="button" className="pl-btn go" onClick={start}>{g.secs !== null ? 'Play again' : 'Start again'}</button>
        <button type="button" className="pl-btn" onClick={onBack}>Other games</button>
      </div>
    </Card>
  );
}
