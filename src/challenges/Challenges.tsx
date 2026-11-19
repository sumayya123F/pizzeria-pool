// Chef Challenges: the hub and the four games. Rules and scoring live in ./logic.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Customer } from '../components/shop/Customer';
import { seeded, type Rnd } from '../lib/svg';
import {
  BUDGET, castVotes, DASH_SECONDS, dashRoad, dashScore, EXTRAS, GOODS, harmonyScore, LANES, LIVES, makeBake, MAX_TOPPINGS, missing,
  emptyBasket, ovenScore, ovenVerdict, pickDiners, pickQuiz, PLAYER_ID, PLAYER_LOOK, QUESTION_SECONDS, QUESTIONS_PER_GAME, quizPoints,
  rank, RIVALS, rivalBake, SLOTS, spent, tally, timingScore, tossScore, tossSpeed, TOSSES, type Basket, type Standing, type Thing,
} from './logic';
import {
  Chef, type ChallengeId, Intro, loadCabinet, loadName, PizzaArt, recordResult, saveName, Standings, ToppingIcon, useFrame, Verdict,
} from './ui';

/** Every game ends by handing back the final standings and the player's own score. */
interface GameProps { name: string; onDone: (list: Standing[], score: number) => void }
const newRnd = (): Rnd => seeded((Date.now() % 2147483647) + 1);
const money = (n: number) => '$' + (Number.isInteger(n) ? n : n.toFixed(2));

/* ---------- 1. Baking contest ---------- */

type BakePhase = 'intro' | 'market' | 'knead' | 'oven' | 'judge';

function BakeGame({ name, onDone }: GameProps) {
  const rnd = useMemo(newRnd, []);
  const [phase, setPhase] = useState<BakePhase>('intro');
  const [basket, setBasket] = useState<Basket>(emptyBasket);
  const [knead, setKnead] = useState<number[]>([]);
  const [heat, setHeat] = useState(0);
  const [ovenDone, setOvenDone] = useState<number | null>(null);
  const [pos, setPos] = useState(0);
  const [result, setResult] = useState<{ votes: ReturnType<typeof castVotes>; list: Standing[]; mine: number } | null>(null);
  const left = BUDGET - spent(basket);
  const gone = missing(basket);

  const buyGood = (slot: (typeof SLOTS)[number]['id'], id: string) => {
    const cur = basket.goods[slot];
    const price = (gid?: string) => (gid ? GOODS.find((g) => g.id === gid)!.price : 0);
    if (price(id) - price(cur) > left) return;
    setBasket({ ...basket, goods: { ...basket.goods, [slot]: id } });
  };
  const toggleExtra = (id: string) => {
    if (basket.extras.includes(id)) return setBasket({ ...basket, extras: basket.extras.filter((e) => e !== id) });
    const ex = EXTRAS.find((e) => e.id === id)!;
    if (basket.extras.length >= MAX_TOPPINGS || ex.price > left) return;
    setBasket({ ...basket, extras: [...basket.extras, id] });
  };

  // kneading: a marker sweeps the bar; press when it is in the middle
  useFrame((t) => setPos(Math.sin(t * (2.6 + knead.length * 0.7))), phase === 'knead');
  const press = () => {
    const next = [...knead, timingScore(pos, 0.7)];
    setKnead(next);
    if (next.length >= 3) setPhase('oven');
  };
  // oven: the heat rises until you take the pizza out
  useFrame((t) => { if (ovenDone === null) setHeat(Math.min(100, t * 22)); }, phase === 'oven');
  useEffect(() => { if (phase === 'oven' && heat >= 100 && ovenDone === null) setOvenDone(100); }, [phase, heat, ovenDone]);

  const finishOven = () => {
    const h = ovenDone ?? heat;
    setOvenDone(h);
    const kneadScore = Math.round(knead.reduce((a, b) => a + b, 0) / Math.max(1, knead.length));
    const mine = makeBake(PLAYER_ID, name, basket, kneadScore, ovenScore(h));
    const bakes = [mine, ...RIVALS.map((r) => rivalBake(r, rnd))];
    const votes = castVotes(bakes, pickDiners(rnd), rnd);
    const list = tally(votes, bakes);
    setResult({ votes, list, mine: list.find((s) => s.id === PLAYER_ID)!.score });
    setPhase('judge');
  };

  if (phase === 'intro') {
    return <Intro emoji="🍕" title="The Baking Contest" lead="Three chefs, one oven, seven hungry judges."
      rules={[`Shop at the market with ${money(BUDGET)}. Premium goods taste better.`, 'Knead the dough: press when the marker is in the middle.', 'Take the pizza out when the crust is golden.', 'The judges vote for their favourite!']}
      cta="To the market!" onStart={() => setPhase('market')} />;
  }

  if (phase === 'market') {
    return (
      <div className="ch-stage">
        <p className="ch-purse" role="status">Budget left <strong>{money(left)}</strong> of {money(BUDGET)}</p>
        {SLOTS.map((sl) => (
          <fieldset key={sl.id} className="ch-aisle">
            <legend>{sl.emoji} {sl.label}</legend>
            <div className="ch-goods">
              {GOODS.filter((g) => g.slot === sl.id).map((g) => {
                const on = basket.goods[sl.id] === g.id;
                const cur = basket.goods[sl.id] ? GOODS.find((x) => x.id === basket.goods[sl.id])!.price : 0;
                const cant = !on && g.price - cur > left;
                return (
                  <button key={g.id} type="button" className={'ch-good' + (on ? ' on' : '')} aria-pressed={on} disabled={cant} onClick={() => buyGood(sl.id, g.id)}>
                    <b>{g.name}</b><small>{g.note}</small><span>{money(g.price)}{g.tier === 2 && ' ⭐'}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}
        <fieldset className="ch-aisle">
          <legend>🍄 Toppings ({basket.extras.length}/{MAX_TOPPINGS}), a few well-chosen ones are best</legend>
          <div className="ch-goods tops">
            {EXTRAS.map((e) => {
              const on = basket.extras.includes(e.id);
              const cant = !on && (basket.extras.length >= MAX_TOPPINGS || e.price > left);
              return (
                <button key={e.id} type="button" className={'ch-good' + (on ? ' on' : '')} aria-pressed={on} disabled={cant} onClick={() => toggleExtra(e.id)}>
                  <ToppingIcon id={e.id} /><b>{e.name}</b><span>{money(e.price)}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <p className="ch-hint">Harmony so far: <strong>{harmonyScore(basket.extras)}</strong>/100</p>
        <button type="button" className="btn btn-primary btn-lg" disabled={gone.length > 0} onClick={() => setPhase('knead')}>
          {gone.length ? `Still need: ${gone.join(', ')}` : 'Go home and bake!'}
        </button>
      </div>
    );
  }

  if (phase === 'knead') {
    return (
      <div className="ch-stage center">
        <h3>Knead the dough</h3>
        <p className="ch-hint">Press when the marker is in the green. Push {knead.length + 1} of 3.</p>
        <PizzaArt extras={[]} raw size={140} />
        <div className="ch-meter" aria-hidden="true"><i className="zone" /><b style={{ left: ((pos + 1) / 2) * 100 + '%' }} /></div>
        <button type="button" className="btn btn-primary btn-lg ch-big" onClick={press} autoFocus>Push!</button>
        <p className="ch-hint">{knead.length ? `Last push: ${knead[knead.length - 1]}/100` : ' '}</p>
      </div>
    );
  }

  if (phase === 'oven') {
    const h = ovenDone ?? heat;
    return (
      <div className="ch-stage center">
        <h3>The oven</h3>
        <p className="ch-hint">{ovenDone === null ? 'Take it out when the crust is golden!' : ovenVerdict(h)}</p>
        <PizzaArt extras={basket.extras} heat={h} premiumCheese={basket.goods.cheese === 'cheese-2'} size={200} />
        <div className="ch-meter heat" aria-hidden="true"><i className="zone" style={{ left: '75%', width: '10%' }} /><b style={{ left: h + '%' }} /></div>
        {ovenDone === null
          ? <button type="button" className="btn btn-primary btn-lg ch-big" onClick={finishOven} autoFocus>Take it out!</button>
          : <button type="button" className="btn btn-primary btn-lg" onClick={finishOven}>Serve the judges</button>}
      </div>
    );
  }

  const r = result!;
  return (
    <div className="ch-stage">
      <h3 className="center">The judges taste…</h3>
      <ul className="ch-votes">
        {r.votes.map((v) => (
          <li key={v.diner.id}>
            <Customer look={v.diner.look} mood={v.winner === PLAYER_ID ? 'happy' : 'ok'} size={54} />
            <span><b>{v.diner.name}</b> votes for <b>{r.list.find((s) => s.id === v.winner)!.name}</b><br /><small>“{v.line.replace('You’re', `${r.list.find((s) => s.id === v.winner)!.name} is`)}”</small></span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-primary btn-lg" onClick={() => onDone(r.list, r.mine)}>See the results</button>
    </div>
  );
}

/* ---------- 2. Dough toss ---------- */

function TossGame({ name, onDone }: GameProps) {
  const rnd = useMemo(newRnd, []);
  const [started, setStarted] = useState(false);
  const [round, setRound] = useState(0);
  const [scores, setScores] = useState<number[]>([]);
  const [angle, setAngle] = useState(0);
  const [caught, setCaught] = useState<number | null>(null);

  useFrame((t) => { setAngle(t * tossSpeed(round) + round * 70); }, started && caught === null);
  const catchIt = () => {
    if (caught !== null) return;
    const s = tossScore(angle);
    setCaught(s);
    setScores((a) => [...a, s]);
  };
  const next = () => {
    if (round + 1 >= TOSSES) {
      const all = scores;
      onDone(rank({ name, score: all.reduce((a, b) => a + b, 0) / all.length }, RIVALS, rnd), all.reduce((a, b) => a + b, 0) / all.length);
    } else { setRound(round + 1); setCaught(null); }
  };

  if (!started) {
    return <Intro emoji="🌀" title="Dough Toss" lead="Spin that dough sky-high!"
      rules={[`${TOSSES} tosses, and the dough spins faster each time.`, 'Tap “Catch!” when the dough is flat and round.', 'Edge-on is a miss. Flat is a perfect catch.']}
      cta="Let’s toss" onStart={() => setStarted(true)} />;
  }
  const squash = Math.abs(Math.cos((angle * Math.PI) / 180));
  return (
    <div className="ch-stage center">
      <p className="ch-hint" role="status">Toss {round + 1} of {TOSSES}{scores.length > 0 && ` · avg ${Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)}`}</p>
      <div className="ch-toss" aria-hidden="true">
        <div className="ch-dough" style={{ transform: `scaleY(${Math.max(0.06, squash)})` }} />
      </div>
      <p className="ch-result" role="status">{caught === null ? ' ' : caught >= 85 ? `Perfect catch! ${caught}` : caught >= 50 ? `Nice! ${caught}` : `Wobbly… ${caught}`}</p>
      {caught === null
        ? <button type="button" className="btn btn-primary btn-lg ch-big" onClick={catchIt} autoFocus>Catch!</button>
        : <button type="button" className="btn btn-primary btn-lg" onClick={next} autoFocus>{round + 1 >= TOSSES ? 'See results' : 'Next toss'}</button>}
    </div>
  );
}

/* ---------- 3. Taste detective ---------- */

function TasteGame({ name, onDone }: GameProps) {
  const rnd = useMemo(newRnd, []);
  const quiz = useMemo(() => pickQuiz(rnd), [rnd]);
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [total, setTotal] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const q = quiz[i];

  const answer = useCallback((opt: string | null, used: number) => {
    if (picked !== null) return;
    setPicked(opt ?? '');
    setTotal((s) => s + quizPoints(opt === q.answer, used));
  }, [picked, q]);
  useFrame((t) => { setElapsed(t); if (t >= QUESTION_SECONDS) answer(null, t); }, started && picked === null);
  const next = () => {
    if (i + 1 >= quiz.length) return onDone(rank({ name, score: total }, RIVALS, rnd, 30), total);
    setI(i + 1); setPicked(null); setElapsed(0);
  };

  if (!started) {
    return <Intro emoji="🔍" title="Taste Detective" lead="Which ingredient is hiding in the clue?"
      rules={[`${QUESTIONS_PER_GAME} clues, ${QUESTION_SECONDS} seconds each.`, 'Faster right answers earn more points.', 'Wrong answers earn nothing, so think!']}
      cta="Start sniffing" onStart={() => setStarted(true)} />;
  }
  return (
    <div className="ch-stage center">
      <p className="ch-hint" role="status">Clue {i + 1} of {quiz.length} · {Math.round(total)} pts</p>
      <div className="ch-timer" aria-hidden="true"><i style={{ width: Math.max(0, 100 - (elapsed / QUESTION_SECONDS) * 100) + '%' }} /></div>
      <h3 className="ch-clue">{q.clue}</h3>
      <div className="ch-opts">
        {q.options.map((o) => {
          const state = picked === null ? '' : o === q.answer ? ' right' : o === picked ? ' wrong' : '';
          return <button key={o} type="button" className={'ch-opt' + state} disabled={picked !== null} onClick={() => answer(o, elapsed)}>{o}</button>;
        })}
      </div>
      {picked !== null && (
        <>
          <p className="ch-result" role="status">{picked === q.answer ? 'Correct! 🎉' : picked === '' ? `Time’s up! It was ${q.answer}.` : `Not quite. It was ${q.answer}.`}</p>
          <button type="button" className="btn btn-primary btn-lg" onClick={next} autoFocus>{i + 1 >= quiz.length ? 'See results' : 'Next clue'}</button>
        </>
      )}
    </div>
  );
}

/* ---------- 4. Delivery dash ---------- */

const REACH = 2.2; // seconds of road you can see ahead

function DashGame({ name, onDone }: GameProps) {
  const rnd = useMemo(newRnd, []);
  const road = useMemo<Thing[]>(() => dashRoad(rnd), [rnd]);
  const [started, setStarted] = useState(false);
  const [lane, setLane] = useState(1);
  const [t, setT] = useState(0);
  const [boxes, setBoxes] = useState(0);
  const [lives, setLives] = useState(LIVES);
  const [bump, setBump] = useState(false);
  const laneRef = useRef(1);
  const handled = useRef(new Set<number>());
  const over = lives <= 0 || t >= DASH_SECONDS;

  const go = useCallback((l: number) => { const c = Math.max(0, Math.min(LANES - 1, l)); laneRef.current = c; setLane(c); }, []);
  useEffect(() => {
    if (!started) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') go(laneRef.current - 1);
      if (e.key === 'ArrowRight' || e.key === 'd') go(laneRef.current + 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [started, go]);

  useFrame((now) => {
    setT(now);
    for (const th of road) {
      if (handled.current.has(th.id) || now < th.at - 0.1 || now > th.at + 0.1) continue;
      if (th.lane !== laneRef.current) continue;
      handled.current.add(th.id);
      if (th.kind === 'box') setBoxes((b) => b + 1);
      else { setLives((l) => l - 1); setBump(true); setTimeout(() => setBump(false), 250); }
    }
  }, started && !over);

  useEffect(() => {
    if (started && over) {
      const survived = Math.min(t, DASH_SECONDS);
      const mine = dashScore(boxes, survived);
      const id = setTimeout(() => onDone(rank({ name, score: mine }, RIVALS, rnd, 30), mine), 700);
      return () => clearTimeout(id);
    }
  }, [started, over]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!started) {
    return <Intro emoji="🛵" title="Delivery Dash" lead="Hot pizzas, busy streets."
      rules={['Steer left and right: arrow keys, or tap a lane.', 'Grab the 📦 pizza boxes for points.', `Dodge the 🚧 cones. You have ${LIVES} lives.`, `Survive ${DASH_SECONDS} seconds!`]}
      cta="Start the scooter" onStart={() => setStarted(true)} />;
  }
  const visible = road.filter((th) => !handled.current.has(th.id) && th.at - t < REACH && th.at - t > -0.3);
  return (
    <div className="ch-stage center">
      <p className="ch-hint" role="status">📦 {boxes} · {'❤️'.repeat(Math.max(0, lives))} · {Math.max(0, Math.ceil(DASH_SECONDS - t))}s</p>
      <div className={'ch-road' + (bump ? ' bump' : '')}>
        {Array.from({ length: LANES }, (_, l) => (
          <button key={l} type="button" className="ch-lane" aria-label={`Move to lane ${l + 1}`} onClick={() => go(l)} />
        ))}
        {visible.map((th) => (
          <span key={th.id} className="ch-thing" aria-hidden="true" style={{ left: ((th.lane + 0.5) / LANES) * 100 + '%', top: (1 - (th.at - t) / REACH) * 82 + '%' }}>{th.kind === 'box' ? '📦' : '🚧'}</span>
        ))}
        <span className="ch-scooter" aria-hidden="true" style={{ left: ((lane + 0.5) / LANES) * 100 + '%' }}>🛵</span>
      </div>
      <div className="ch-steer">
        <button type="button" className="btn btn-ghost btn-lg" onClick={() => go(lane - 1)} aria-label="Steer left">◀</button>
        <button type="button" className="btn btn-ghost btn-lg" onClick={() => go(lane + 1)} aria-label="Steer right">▶</button>
      </div>
    </div>
  );
}

/* ---------- the hub ---------- */

const GAMES: { id: ChallengeId; emoji: string; title: string; blurb: string; unit: string; Game: (p: GameProps) => JSX.Element }[] = [
  { id: 'bake', emoji: '🍕', title: 'Baking Contest', blurb: 'Shop, knead, bake, win the votes.', unit: 'votes', Game: BakeGame },
  { id: 'toss', emoji: '🌀', title: 'Dough Toss', blurb: 'Time your catch.', unit: 'pts', Game: TossGame },
  { id: 'taste', emoji: '🔍', title: 'Taste Detective', blurb: 'Guess the ingredient.', unit: 'pts', Game: TasteGame },
  { id: 'dash', emoji: '🛵', title: 'Delivery Dash', blurb: 'Dodge cones, grab boxes.', unit: 'pts', Game: DashGame },
];

export function ChallengesHub({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(loadName);
  const [cab, setCab] = useState(loadCabinet);
  const [current, setCurrent] = useState<ChallengeId | null>(null);
  const [round, setRound] = useState(0);
  const [done, setDone] = useState<{ id: ChallengeId; list: Standing[] } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const chefName = name.trim() || 'You';

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') (current || done ? backToMenu : onClose)(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });
  useEffect(() => { dialog.current?.scrollTo(0, 0); }, [current, done]);

  const backToMenu = () => { setCurrent(null); setDone(null); };
  const play = (id: ChallengeId) => { setDone(null); setCurrent(id); setRound((r) => r + 1); saveName(name); };
  const finish = (id: ChallengeId) => (list: Standing[], score: number) => {
    setCab(recordResult(id, list[0].id === PLAYER_ID, score));
    setDone({ id, list });
    setCurrent(null);
  };

  const active = GAMES.find((g) => g.id === current);
  const finished = done && GAMES.find((g) => g.id === done.id)!;
  return (
    <div className="ch-overlay" role="dialog" aria-modal="true" aria-label="Chef challenges" ref={dialog}>
      <div className="ch-wrap">
        <div className="ch-top">
          <button type="button" className="btn btn-ghost" onClick={current || done ? backToMenu : onClose}>{current || done ? '← Challenges' : '✕ Close'}</button>
          <h2>Chef Challenges</h2>
        </div>

        {active && <active.Game key={round} name={chefName} onDone={finish(active.id)} />}

        {finished && (
          <div className="ch-stage center">
            <Verdict list={done!.list} name={chefName} won={done!.list[0].id === PLAYER_ID} />
            <Standings list={done!.list} unit={finished.unit} />
            <div className="ch-actions">
              <button type="button" className="btn btn-primary btn-lg" onClick={() => play(finished.id)} autoFocus>Play again</button>
              <button type="button" className="btn btn-ghost btn-lg" onClick={backToMenu}>Other challenges</button>
            </div>
          </div>
        )}

        {!active && !finished && (
          <div className="ch-stage">
            <div className="ch-me">
              <Chef look={PLAYER_LOOK} mood="happy" size={80} />
              <label>Your chef name
                <input value={name} maxLength={14} placeholder="You" onChange={(e) => setName(e.target.value)} onBlur={() => saveName(name)} />
              </label>
            </div>
            <p className="ch-trophies" aria-label="Trophies">🏆 {Object.values(cab.wins).reduce((a, b) => a + (b ?? 0), 0)} wins</p>
            <ul className="ch-cards">
              {GAMES.map((g) => (
                <li key={g.id}>
                  <button type="button" className="ch-card" onClick={() => play(g.id)}>
                    <span className="ch-emoji" aria-hidden="true">{g.emoji}</span>
                    <b>{g.title}</b>
                    <small>{g.blurb}</small>
                    <em>{cab.wins[g.id] ? `🏆 ${cab.wins[g.id]} · ` : ''}{cab.best[g.id] != null ? `Best ${cab.best[g.id]}` : 'Not played yet'}</em>
                  </button>
                </li>
              ))}
            </ul>
            <p className="ch-hint">Beat {RIVALS.map((r) => r.name).join(', ')}.</p>
          </div>
        )}
      </div>
    </div>
  );
}
