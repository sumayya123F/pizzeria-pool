// Chef Challenges: the hub and the six games. Rules and scoring live in ./logic.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Customer } from '../components/shop/Customer';
import { seeded, type Rnd } from '../lib/svg';
import {
  BUDGET, castVotes, DASH_SECONDS, dashRoad, dashScore, EXTRAS, GOODS, harmonyScore, LANES, LIVES, makeBake, MAX_TOPPINGS, missing,
  emptyBasket, ovenScore, ovenVerdict, pickDiners, pickQuiz, PLAYER_ID, PLAYER_LOOK, QUESTION_SECONDS, QUESTIONS_PER_GAME, quizPoints,
  rank, RIVALS, rivalBake, SLOTS, spent, tally, timingScore, tossScore, tossSpeed, TOSSES, type Basket, type Standing, type Thing,
  bestPantry, BLIND_OPTIONS, BLIND_ROUNDS, BLIND_SECONDS, blindPoints, blindStandings, canAddPantry, EXTRA_BY, hasGlue, mainTaste,
  makeBlindTest, makeMysteryBake, MYSTERY_SIZE, mysteryHarmony, PANTRY_BUDGET, PANTRY_PICKS, pantryCost, pantryFor, pairNotes,
  pickMysteryBasket, rivalGuess, rivalMystery, TASTES, type Guess, type Taste, seeded01, type BakeWire,
} from './logic';
import {
  Chef, type ChallengeId, Intro, loadCabinet, loadName, PizzaArt, recordResult, saveName, Standings, ToppingIcon, useFrame, Verdict,
} from './ui';
import './challenges-extra.css';

// playing with friends loads only when asked for (it brings the room code)
const ChallengeParty = lazy(() => import('./Party').then((m) => ({ default: m.ChallengeParty })));

/** What a player finished with when playing with friends (the room works out the standings). */
export interface PartyResult { score: number; extra?: string; bk?: BakeWire }
/**
 * Every game ends by handing back the final standings and the player's own score. With friends (`seed` and
 * `onResult` given) it plays the round's shared quiz, road or basket without the AI chefs and reports the result.
 */
export interface GameProps { name: string; onDone: (list: Standing[], score: number) => void; seed?: number; onResult?: (r: PartyResult) => void }
const newRnd = (): Rnd => seeded((Date.now() % 2147483647) + 1);
/** The random numbers for what everyone plays: shared with friends, fresh when alone. */
const contentRnd = (seed: number | undefined, rnd: Rnd): Rnd => (seed ? seeded01(seed) : rnd);
const money = (n: number) => '$' + (Number.isInteger(n) ? n : n.toFixed(2));

/* ---------- 1. Baking contest ---------- */

type BakePhase = 'intro' | 'market' | 'knead' | 'oven' | 'judge';

function BakeGame({ name, onDone, onResult }: GameProps) {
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
    if (onResult) { onResult({ score: mine.q, bk: { g: basket.goods as Record<string, string>, x: basket.extras, k: kneadScore, o: ovenScore(h) } }); return; }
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

function TossGame({ name, onDone, onResult }: GameProps) {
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
      if (onResult) return onResult({ score: Math.round(all.reduce((a, b) => a + b, 0) / all.length) });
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

function TasteGame({ name, onDone, seed, onResult }: GameProps) {
  const rnd = useMemo(newRnd, []);
  const quiz = useMemo(() => pickQuiz(contentRnd(seed, rnd)), [rnd, seed]);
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
    if (i + 1 >= quiz.length && onResult) return onResult({ score: Math.round(total) });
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

function DashGame({ name, onDone, seed, onResult }: GameProps) {
  const rnd = useMemo(newRnd, []);
  const road = useMemo<Thing[]>(() => dashRoad(contentRnd(seed, rnd)), [rnd, seed]);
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
      const id = setTimeout(() => (onResult ? onResult({ score: mine, extra: `📦 ${boxes}` }) : onDone(rank({ name, score: mine }, RIVALS, rnd, 30), mine)), 700);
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

/* ---------- 5. Mystery basket ---------- */

type MysteryPhase = 'intro' | 'basket' | 'oven' | 'judge';
const TASTE_TAG: Record<Taste, string> = { cheesy: '🧀 cheesy', spicy: '🌶️ spicy', fresh: '🌿 fresh', sweet: '🍯 sweet', crispy: '🥖 crispy' };
const nameOf = (id: string) => EXTRA_BY[id].name;

function PairList({ ids }: { ids: string[] }) {
  const pairs = pairNotes(ids);
  return (
    <ul className="chx-pairs" aria-label="How the toppings get on">
      {pairs.map((p) => (
        <li key={p.a + p.b} className={p.score >= 1 ? 'good' : p.score < 0 ? 'bad' : ''}>
          <span aria-hidden="true">{p.score >= 1 ? '👍' : p.score < 0 ? '👎' : '👌'}</span>
          <span><b>{nameOf(p.a)} + {nameOf(p.b)}</b> <small>{p.note}{p.score < 0 && hasGlue(ids) ? ' (cheese helps)' : ''}</small></span>
        </li>
      ))}
    </ul>
  );
}

function MysteryGame({ name, onDone, seed, onResult }: GameProps) {
  const rnd = useMemo(newRnd, []);
  const basket = useMemo(() => pickMysteryBasket(contentRnd(seed, rnd)), [rnd, seed]);
  const [phase, setPhase] = useState<MysteryPhase>('intro');
  const [picks, setPicks] = useState<string[]>([]);
  const [heat, setHeat] = useState(0);
  const [ovenDone, setOvenDone] = useState<number | null>(null);
  const [result, setResult] = useState<{ votes: ReturnType<typeof castVotes>; list: Standing[]; mine: number; harmony: number } | null>(null);
  const all = [...basket, ...picks];
  const harmony = mysteryHarmony(all);
  const left = PANTRY_BUDGET - pantryCost(picks);

  const toggle = (id: string) => {
    if (picks.includes(id)) setPicks(picks.filter((p) => p !== id));
    else if (canAddPantry(picks, id)) setPicks([...picks, id]);
  };

  useFrame((t) => { if (ovenDone === null) setHeat(Math.min(100, t * 22)); }, phase === 'oven');
  useEffect(() => { if (phase === 'oven' && heat >= 100 && ovenDone === null) setOvenDone(100); }, [phase, heat, ovenDone]);
  const finishOven = () => {
    const h = ovenDone ?? heat;
    setOvenDone(h);
    const mine = makeMysteryBake(PLAYER_ID, name, basket, picks, ovenScore(h));
    if (onResult) { onResult({ score: mine.q, bk: { x: picks, o: ovenScore(h) } }); return; }
    const bakes = [mine, ...RIVALS.map((r) => rivalMystery(r, basket, rnd))];
    const votes = castVotes(bakes, pickDiners(rnd), rnd);
    const list = tally(votes, bakes);
    setResult({ votes, list, mine: list.find((s) => s.id === PLAYER_ID)!.score, harmony: mine.harmony });
    setPhase('judge');
  };

  if (phase === 'intro') {
    return <Intro emoji="🧺" title="Mystery Basket" lead="Open the basket. Cook what’s inside. No excuses!"
      rules={[`Every chef gets the same ${MYSTERY_SIZE} mystery toppings, and you must use them all.`, `Add up to ${PANTRY_PICKS} more from the pantry, within ${money(PANTRY_BUDGET)}.`, 'Pick toppings that get on: some baskets are tricky!', 'Bake it golden, then the judges vote.']}
      cta="Open the basket" onStart={() => setPhase('basket')} />;
  }

  if (phase === 'basket') {
    const tip = harmony >= 75 ? 'Delicious harmony!' : harmony >= 60 ? 'Pretty tasty.' : harmony >= 45 ? 'Hmm, a bit of a clash.' : 'Ouch, these fight!';
    return (
      <div className="ch-stage">
        <h3 className="chx-center">Your mystery basket</h3>
        <ul className="chx-basket" aria-label="Mystery ingredients you must use">
          {basket.map((id) => (
            <li key={id}><ToppingIcon id={id} size={40} /><b>{nameOf(id)}</b><small>{TASTE_TAG[mainTaste(id)]}</small></li>
          ))}
        </ul>
        <div className="chx-preview">
          <PizzaArt extras={all} seed={7} size={150} />
          <div className="chx-harmony">
            <p className="ch-hint" role="status" aria-live="polite">Harmony <strong>{harmony}</strong>/100 · {tip}</p>
            <div className={'ch-timer chx-hbar' + (harmony >= 75 ? ' good' : harmony >= 60 ? ' ok' : '')} aria-hidden="true"><i style={{ width: harmony + '%' }} /></div>
          </div>
        </div>
        <p className="ch-purse" role="status">Pantry: <strong>{money(left)}</strong> left of {money(PANTRY_BUDGET)} · {picks.length}/{PANTRY_PICKS} picks</p>
        <fieldset className="ch-aisle">
          <legend>🥫 The pantry (optional)</legend>
          <div className="ch-goods tops">
            {pantryFor(basket).map((e) => {
              const on = picks.includes(e.id);
              return (
                <button key={e.id} type="button" className={'ch-good' + (on ? ' on' : '')} aria-pressed={on} disabled={!on && !canAddPantry(picks, e.id)} onClick={() => toggle(e.id)}>
                  <ToppingIcon id={e.id} /><b>{e.name}</b><small>{TASTE_TAG[mainTaste(e.id)]}</small><span>{money(e.price)}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <PairList ids={all} />
        <button type="button" className="btn btn-primary btn-lg" onClick={() => setPhase('oven')}>To the oven!</button>
      </div>
    );
  }

  if (phase === 'oven') {
    const h = ovenDone ?? heat;
    return (
      <div className="ch-stage center">
        <h3>The oven</h3>
        <p className="ch-hint" role="status">{ovenDone === null ? 'Take it out when the crust is golden!' : ovenVerdict(h)}</p>
        <PizzaArt extras={all} seed={7} heat={h} size={200} />
        <div className="ch-meter heat" aria-hidden="true"><i className="zone" style={{ left: '75%', width: '10%' }} /><b style={{ left: h + '%' }} /></div>
        {ovenDone === null
          ? <button type="button" className="btn btn-primary btn-lg ch-big" onClick={finishOven} autoFocus>Take it out!</button>
          : <button type="button" className="btn btn-primary btn-lg" onClick={finishOven} autoFocus>Serve the judges</button>}
      </div>
    );
  }

  const r = result!;
  const best = bestPantry(basket);
  const chefName = (id: string) => r.list.find((s) => s.id === id)!.name;
  return (
    <div className="ch-stage">
      <h3 className="chx-center">The judges taste…</h3>
      <p className="ch-hint chx-center">Your harmony: <strong>{r.harmony}</strong>/100. {best.harmony > r.harmony
        ? <>Chef’s tip: {best.picks.length ? `picking ${best.picks.map(nameOf).join(' + ')}` : 'skipping the pantry'} would have scored {best.harmony}.</>
        : <>That’s the best this basket can do. 👨‍🍳</>}</p>
      <ul className="ch-votes">
        {r.votes.map((v) => (
          <li key={v.diner.id}>
            <Customer look={v.diner.look} mood={v.winner === PLAYER_ID ? 'happy' : 'ok'} size={54} />
            <span><b>{v.diner.name}</b> votes for <b>{chefName(v.winner)}</b><br /><small>“{v.line.replace('You’re the best baking chef', `${chefName(v.winner)} cracked the basket`)}”</small></span>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-primary btn-lg" onClick={() => onDone(r.list, r.mine)}>See the results</button>
    </div>
  );
}

/* ---------- 6. Blind taste test ---------- */

const TASTE_ICON: Record<Taste, string> = { cheesy: '🧀', spicy: '🌶️', fresh: '🌿', sweet: '🍯', crispy: '🥖' };
const amount = (v: number) => (v < 0.05 ? 'none' : v < 0.3 ? 'a little' : v < 0.55 ? 'some' : v < 0.85 ? 'lots' : 'maximum');
const comboName = (c: string[]) => c.map(nameOf).join(' + ');

function Cloche({ open, combo }: { open: boolean; combo: string[] }) {
  return (
    <div className={'chx-cloche' + (open ? ' open' : '')}>
      <div className="chx-slice">{open ? <PizzaArt extras={combo} seed={combo.length * 5 + 3} size={120} /> : <span aria-hidden="true">🙈</span>}</div>
      <svg className="chx-dome" viewBox="0 0 160 100" aria-hidden="true">
        <rect x="72" y="6" width="16" height="10" rx="5" fill="#B9BEC6" />
        <path d="M10 92a70 76 0 0 1 140 0z" fill="#D7DBE1" stroke="#9AA1AB" strokeWidth="3" />
        <path d="M34 70a48 52 0 0 1 30-40" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".7" />
        <rect x="4" y="88" width="152" height="8" rx="4" fill="#B9BEC6" />
      </svg>
    </div>
  );
}

function BlindGame({ name, onDone, seed, onResult }: GameProps) {
  const rnd = useMemo(newRnd, []);
  const test = useMemo(() => makeBlindTest(contentRnd(seed, rnd)), [rnd, seed]);
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [me, setMe] = useState({ score: 0, right: 0 });
  const [rivals, setRivals] = useState(() => RIVALS.map((r) => ({ r, score: 0, right: 0 })));
  const [guesses, setGuesses] = useState<Guess[]>([]);
  const clock = useRef(0);
  const locked = useRef(false); // one answer per slice, even if two frames race
  const q = test[i];

  const answer = useCallback((opt: number, used: number) => {
    if (picked !== null || locked.current) return;
    locked.current = true;
    setPicked(opt);
    const ok = opt === q.answer;
    setMe((m) => ({ score: m.score + blindPoints(ok, used), right: m.right + (ok ? 1 : 0) }));
    const gs = onResult ? [] : RIVALS.map((r) => rivalGuess(r, q, rnd)); // friends taste on their own devices
    setGuesses(gs);
    setRivals((rs) => rs.map((x, k) => ({ ...x, score: x.score + gs[k].points, right: x.right + (gs[k].correct ? 1 : 0) })));
  }, [picked, q, rnd]);
  useFrame((t) => { clock.current = t; setElapsed(t); if (t >= BLIND_SECONDS) answer(-1, t); }, started && picked === null);
  useEffect(() => {
    if (!started || picked !== null) return;
    const key = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= BLIND_OPTIONS && !(e.target instanceof HTMLInputElement)) answer(n - 1, clock.current);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [started, picked, answer]);
  const next = () => {
    if (i + 1 >= test.length && onResult) return onResult({ score: Math.round(me.score), extra: `${me.right}/${BLIND_ROUNDS} right` });
    if (i + 1 >= test.length) return onDone(blindStandings({ name, ...me }, rivals), me.score);
    setI(i + 1); setPicked(null); setElapsed(0); clock.current = 0; locked.current = false; setGuesses([]);
  };

  if (!started) {
    return <Intro emoji="🙈" title="Blind Taste Test" lead="The slice is covered. Trust your taste buds!"
      rules={[`${BLIND_ROUNDS} covered slices, ${BLIND_SECONDS} seconds each.`, 'Read the taste bars and the hint, then pick the topping combo.', 'Quick right answers earn the most. Tip: press 1 to 4.', 'The rival chefs are tasting too!']}
      cta="Lift the napkin" onStart={() => setStarted(true)} />;
  }
  const real = q.options[q.answer];
  return (
    <div className="ch-stage center">
      <p className="ch-hint" role="status">Slice {i + 1} of {test.length} · {Math.round(me.score)} pts</p>
      <div className="ch-timer" aria-hidden="true"><i style={{ width: Math.max(0, 100 - (elapsed / BLIND_SECONDS) * 100) + '%' }} /></div>
      <div className="chx-blind">
        <Cloche open={picked !== null} combo={real} />
        <ul className="chx-bars" aria-label="Taste profile of the covered slice">
          {TASTES.map((t) => (
            <li key={t}>
              <span className="chx-tl"><span aria-hidden="true">{TASTE_ICON[t]}</span> {t[0].toUpperCase() + t.slice(1)}<span className="vh">: {amount(q.profile[t])}</span></span>
              <span className="chx-track" aria-hidden="true"><i className={'t-' + t} style={{ width: q.profile[t] * 100 + '%' }} /></span>
            </li>
          ))}
        </ul>
      </div>
      <p className="chx-sense">👃 {q.hint}</p>
      <div className="ch-opts chx-opts">
        {q.options.map((o, k) => {
          const state = picked === null ? '' : k === q.answer ? ' right' : k === picked ? ' wrong' : '';
          return (
            <button key={o.join()} type="button" className={'ch-opt' + state} disabled={picked !== null} onClick={() => answer(k, elapsed)} aria-label={`${k + 1}: ${comboName(o)}`}>
              <span className="chx-k" aria-hidden="true">{k + 1}</span>
              <span className="chx-icons" aria-hidden="true">{o.map((id) => <ToppingIcon key={id} id={id} size={28} />)}</span>
              <span className="chx-names">{comboName(o)}</span>
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <>
          <p className="ch-result" role="status">{picked === q.answer ? 'Correct! 🎉' : picked === -1 ? `Time’s up! It was ${comboName(real)}.` : `Not quite. It was ${comboName(real)}.`}</p>
          <ul className="chx-rivals" aria-label="Rival answers">
            {guesses.map((g) => (
              <li key={g.id} className={g.correct ? 'good' : 'bad'}>
                <b>{RIVALS.find((r) => r.id === g.id)!.name}</b> {g.correct ? `✓ ${g.seconds}s` : '✗'}
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-primary btn-lg" onClick={next} autoFocus>{i + 1 >= test.length ? 'See results' : 'Next slice'}</button>
        </>
      )}
    </div>
  );
}

/* ---------- the hub ---------- */

export const GAMES: { id: ChallengeId; emoji: string; title: string; blurb: string; unit: string; Game: (p: GameProps) => JSX.Element }[] = [
  { id: 'bake', emoji: '🍕', title: 'Baking Contest', blurb: 'Shop, knead, bake, win the votes.', unit: 'votes', Game: BakeGame },
  { id: 'toss', emoji: '🌀', title: 'Dough Toss', blurb: 'Time your catch.', unit: 'pts', Game: TossGame },
  { id: 'taste', emoji: '🔍', title: 'Taste Detective', blurb: 'Guess the ingredient.', unit: 'pts', Game: TasteGame },
  { id: 'dash', emoji: '🛵', title: 'Delivery Dash', blurb: 'Dodge cones, grab boxes.', unit: 'pts', Game: DashGame },
  { id: 'basket', emoji: '🧺', title: 'Mystery Basket', blurb: 'Cook with what you’re given.', unit: 'votes', Game: MysteryGame },
  { id: 'blind', emoji: '🙈', title: 'Blind Taste Test', blurb: 'Name the combo by taste.', unit: 'pts', Game: BlindGame },
];

export function ChallengesHub({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(loadName);
  const [cab, setCab] = useState(loadCabinet);
  const [current, setCurrent] = useState<ChallengeId | null>(null);
  const [round, setRound] = useState(0);
  const [done, setDone] = useState<{ id: ChallengeId; list: Standing[] } | null>(null);
  const [party, setParty] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const chefName = name.trim() || 'You';

  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || party) return; // with friends: leave the room with its own button
      (current || done ? backToMenu : onClose)();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });
  useEffect(() => { dialog.current?.scrollTo(0, 0); }, [current, done, party]);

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

        {party && !active && !finished && (
          <Suspense fallback={<p className="ch-hint">Loading…</p>}>
            <ChallengeParty name={chefName} onBack={() => setParty(false)} onRecord={(id, won, score) => setCab(recordResult(id, won, score))} />
          </Suspense>
        )}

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

        {!active && !finished && !party && (
          <div className="ch-stage">
            <div className="ch-me">
              <Chef look={PLAYER_LOOK} mood="happy" size={80} />
              <label>Your chef name
                <input value={name} maxLength={14} placeholder="You" onChange={(e) => setName(e.target.value)} onBlur={() => saveName(name)} />
              </label>
            </div>
            <button type="button" className="btn btn-primary btn-lg chp-open" onClick={() => { saveName(name); setParty(true); }}>👥 Play with friends</button>
            <p className="ch-trophies" aria-label="Trophies">🏆 {Object.values(cab.wins).reduce((a, b) => a + (b ?? 0), 0)} wins</p>
            <ul className="ch-cards">
              {GAMES.map((g) => (
                <li key={g.id}>
                  <button type="button" className="ch-card" onClick={() => play(g.id)}>
                    <span className="ch-emoji" aria-hidden="true">{g.emoji}</span>
                    <b>{g.title}</b>
                    <small>{g.blurb}</small>
                    <em>{cab.wins[g.id] ? `🏆 ${cab.wins[g.id]} · ` : ''}{cab.best[g.id] != null ? `Best ${cab.best[g.id]} · ${cab.played[g.id] ?? 0} played` : 'Not played yet'}</em>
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
