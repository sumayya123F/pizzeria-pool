// 🐝 Spelling bee: Mrs Lindqvist says a word (if this device can talk) and gives a clue; you spell it. A wrong try
// shows the first and last letters, and you get one more go.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BEE_LEN, beePay, beeWords, hintOf, spellRight, type Word } from '../../../game/classGames';
import { finishGame, useClass } from '../../../state/classGames';
import { fmt } from '../../../lib/svg';
import type { PlaceApi } from '../Civic';
import { Card, Says } from '../kit';

const canTalk = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
function sayWord(w: string) {
  if (!canTalk()) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(w);
    u.rate = 0.8;
    window.speechSynthesis.speak(u);
  } catch { /* no voice */ }
}

type Bee = { words: Word[]; i: number; right: number; tries: number; said: '' | 'right' | 'wrong' | 'out'; done: boolean };

export function SpellingBee({ api, onBack, teacher = 'Mr Okafor' }: { api: PlaceApi; onBack: () => void; teacher?: string }) {
  const save = useClass();
  const [bee, setBee] = useState<Bee | null>(null);
  const [typed, setTyped] = useState('');
  const [msg, setMsg] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const w = bee ? bee.words[bee.i] : null;

  useEffect(() => { if (w && !bee?.said) { sayWord(w.word); input.current?.focus(); } }, [w, bee?.said]);

  const start = () => { api.sfx('bell'); setMsg(''); setTyped(''); setBee({ words: beeWords(Math.random), i: 0, right: 0, tries: 0, said: '', done: false }); };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!bee || !w || bee.said === 'right' || bee.said === 'out' || !typed.trim()) return;
    if (spellRight(typed, w)) { api.sfx('ding'); setBee({ ...bee, right: bee.right + 1, said: 'right' }); return; }
    api.sfx('aww');
    if (bee.tries === 0) { setBee({ ...bee, tries: 1, said: 'wrong' }); setTyped(''); return; }
    setBee({ ...bee, said: 'out' });
  };
  const next = () => {
    if (!bee) return;
    setTyped('');
    if (bee.i + 1 < bee.words.length) { setBee({ ...bee, i: bee.i + 1, tries: 0, said: '' }); return; }
    const best = finishGame('spell', bee.right);
    const pay = beePay(bee.right);
    if (pay > 0) api.earn(pay);
    api.sfx(bee.right === BEE_LEN ? 'fanfare' : 'chaching');
    setMsg(`${bee.right} out of ${BEE_LEN} spelt right!${best ? ' 🏆 A new best!' : ''} You earned ${fmt(pay)} pocket money.`);
    api.say(`${bee.right} out of ${BEE_LEN}. You earned ${fmt(pay)}.`);
    setBee({ ...bee, done: true });
  };

  if (!bee || bee.done) {
    return (
      <Card title="🐝 Spelling bee" className="cg-card">
        <Says who={teacher}>{bee?.done ? (bee.right === BEE_LEN ? 'Every word right! You’re the spelling bee champion! 🏆' : 'Well done! Practise the tricky ones and try again.') : `Eight words, easy ones first. ${canTalk() ? 'Listen to the word, ' : ''}read the clue and type the word. Your best: ${save.best.spell ?? 0} of ${BEE_LEN}.`}</Says>
        {msg && <p className="sc-msg" role="status">{msg}</p>}
        <div className="pl-row">
          <button type="button" className="pl-btn go" onClick={start}>🐝 {bee ? 'Play again' : 'Start the spelling bee'}</button>
          <button type="button" className="pl-btn" onClick={onBack}>Other games</button>
        </div>
      </Card>
    );
  }

  return (
    <Card title={`🐝 Word ${bee.i + 1} of ${bee.words.length}`} className="cg-card">
      <div className="sc-progress" aria-hidden="true">{bee.words.map((_, k) => <span key={k} className={k < bee.i ? 'sc-p-done' : k === bee.i ? 'sc-p-now' : ''} />)}</div>
      <div className="sb-word">
        <span className="sb-emoji" aria-hidden="true">{w!.emoji}</span>
        <div>
          <p className="sb-clue">{w!.clue}</p>
          {canTalk() && <button type="button" className="pl-btn" onClick={() => sayWord(w!.word)}>🔊 Hear the word</button>}
        </div>
      </div>
      {bee.said === 'wrong' && <p className="sc-said bad" role="status">Not quite! Here’s a hint: <b className="sb-hint">{hintOf(w!)}</b>. One more go.</p>}
      {bee.said === 'right' && <p className="sc-said good" role="status">✅ That’s right: <b>{w!.word}</b>!</p>}
      {bee.said === 'out' && <p className="sc-said bad" role="status">❌ It’s spelt <b>{w!.word}</b>.</p>}
      {bee.said === 'right' || bee.said === 'out' ? (
        <div className="pl-row"><button type="button" className="pl-btn go" onClick={next} autoFocus>{bee.i + 1 < bee.words.length ? 'Next word ▶' : 'Finish'}</button></div>
      ) : (
        <form className="sb-form" onSubmit={submit}>
          <label className="vh" htmlFor="sb-in">Spell the word</label>
          <input id="sb-in" ref={input} className="sb-input" value={typed} onChange={(e) => setTyped(e.target.value.replace(/[^a-zA-Z]/g, '').slice(0, 14))} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Type the word…" />
          <button type="submit" className="pl-btn go" disabled={!typed.trim()}>✔️ Check</button>
        </form>
      )}
      <p className="pl-note">Right so far: {bee.right}</p>
    </Card>
  );
}
