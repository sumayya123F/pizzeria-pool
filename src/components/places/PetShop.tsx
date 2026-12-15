// Paws & Whiskers, the pet shop: be a customer (adopt a puppy, a kitten, a bunny, a goldfish or a budgie, give
// it a name and take it home; buy food, toys and beds for your pets), or work a shift: the animals need feeding,
// washing, playing with and walking, and customers come to take one home. Pick the right thing for each, quick.
import { useEffect, useRef, useState } from 'react';
import { NEEDS, NEEDS_OF, PET_GOODS, PET_INFO, PET_KINDS, SHIFT_SECONDS, joyNow, shiftPay, type Need, type PetKind } from '../../game/pets';
import { dayKey } from '../../game/today';
import { adoptPet, treatPet, usePets } from '../../state/pets';
import { didDeed } from '../../state/today';
import { fmt } from '../../lib/svg';
import type { PlaceApi } from './Civic';
import { Card, L, Room, Says, Stage } from './kit';
import { Pic, PicIn } from '../ui/Pic';

const KEEPER = L('#E8B48F', '#B5552E', 2, '#8E5BD0');
const ME = L('#F2CBA8', '#6B3A1E', 1, '#E0812B');

export function PetShop({ api }: { api: PlaceApi }) {
  const [mode, setMode] = useState<'choose' | 'customer' | 'work'>('choose');
  return (
    <>
      <Stage label="Inside Paws & Whiskers: pens of puppies and kittens, a fish tank, a bird cage and shelves of pet food" people={[{ look: KEEPER, x: 14, size: 62, label: 'Pip' }, { look: ME, x: 86, size: 50, label: 'You' }]}>
        <Room wall="#F3EAFB" floor="#D8C8B0" />
        <rect x="20" y="36" width="250" height="46" rx="10" fill="#8E5BD0" />
        <text x="145" y="68" textAnchor="middle" fontSize="24" fontWeight="800" fill="#FFF" fontFamily="Fredoka, sans-serif">Paws &amp; Whiskers</text>
        {/* the pens, with the animals in them */}
        {(['puppy', 'kitten', 'bunny'] as PetKind[]).map((k, i) => (
          <g key={k} transform={`translate(${190 + i * 140} 150)`}>
            <rect width="120" height="86" rx="8" fill="#FFF8EE" stroke="#B07A45" strokeWidth="4" />
            {[20, 44, 68, 92].map((x) => <rect key={x} x={x} y="0" width="5" height="86" fill="#B07A45" opacity=".5" />)}
            <PicIn id={PET_INFO[k].pic} x={60} y={52} size={58} />
          </g>
        ))}
        <g transform="translate(610 120)"><rect width="140" height="90" rx="10" fill="#BFE3F2" stroke="#7FA8BA" strokeWidth="4" /><PicIn id="tropfish" x={50} y={45} size={40} /><PicIn id="fish" x={100} y={60} size={30} /></g>
        <g transform="translate(640 220)"><rect width="80" height="14" rx="4" fill="#B07A45" /></g>
        <g transform="translate(560 40)"><path d="M0 70 Q40 -20 80 70z" fill="none" stroke="#C9A227" strokeWidth="4" /><PicIn id="bird" x={40} y={46} size={34} /></g>
      </Stage>
      {mode === 'customer' ? <Customer api={api} back={() => setMode('choose')} />
        : mode === 'work' ? <Work api={api} done={() => setMode('choose')} />
          : (
            <Card title="Paws & Whiskers" className="ow-choose">
              <Says who="Pip">Hello! Have you come to meet the animals, or to help me look after them today?</Says>
              <div className="ow-opts">
                <button type="button" className="ow-opt" onClick={() => { setMode('customer'); api.sfx('bell'); }}>
                  <Pic className="ow-opt-e" id="paws" />
                  <strong>Be a customer</strong>
                  <span>Adopt a pet and take it home, or buy food, toys and beds for the pets you have.</span>
                </button>
                <button type="button" className="ow-opt" onClick={() => { setMode('work'); api.sfx('tap'); }}>
                  <Pic className="ow-opt-e" id="apron" />
                  <strong>Work a shift</strong>
                  <span>Feed, wash, play with and walk the animals, and hand pets to their new families. Quick and right earns more.</span>
                </button>
              </div>
            </Card>
          )}
    </>
  );
}

function Customer({ api, back }: { api: PlaceApi; back: () => void }) {
  const pets = usePets();
  const [naming, setNaming] = useState<PetKind | null>(null);
  const [name, setName] = useState('');
  const today = dayKey();
  const adopt = () => {
    if (!naming) return;
    const info = PET_INFO[naming];
    if (!api.spend(info.price, `A ${info.name.toLowerCase()} from Paws & Whiskers`)) { api.say('Not enough money yet. Save up and come back!'); return; }
    adoptPet(naming, name);
    api.sfx('cheer');
    api.say(`${name.trim() || 'Buddy'} the ${info.name.toLowerCase()} is coming home with you!`);
    setNaming(null); setName('');
  };
  return (
    <>
      <Card title="Adopt a pet">
        <Says who="Pip">They’re all looking for a loving home. Pick one, give it a name, and it lives at your house.</Says>
        <ul className="pt-grid">
          {PET_KINDS.map((k) => {
            const p = PET_INFO[k];
            return (
              <li key={k}>
                <button type="button" className={'pt-card' + (naming === k ? ' on' : '')} aria-pressed={naming === k} onClick={() => { setNaming(k); api.sfx('tap'); }}>
                  <Pic id={p.pic} size="2.6em" />
                  <strong>{p.name}</strong>
                  <small>{p.blurb}</small>
                  <span className="pt-price">{fmt(p.price)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {naming && (
          <form className="pt-name" onSubmit={(e) => { e.preventDefault(); adopt(); }}>
            <label>Name your {PET_INFO[naming].name.toLowerCase()}
              <input value={name} maxLength={16} onChange={(e) => setName(e.target.value)} placeholder="Buddy" autoFocus />
            </label>
            <button type="submit" className="pl-btn go" disabled={api.wallet < PET_INFO[naming].price}>Adopt for {fmt(PET_INFO[naming].price)}</button>
          </form>
        )}
      </Card>
      <Card title={pets.length ? 'Your pets' : 'Things for pets'}>
        {!pets.length && <p className="pl-note">Once you have a pet, you can buy it treats here.</p>}
        <ul className="pt-mine">
          {pets.map((p) => {
            const joy = joyNow(p, today);
            return (
              <li key={p.id}>
                <Pic id={PET_INFO[p.kind].pic} size="2em" />
                <span className="pt-mine-n"><strong>{p.name}</strong><small>{PET_INFO[p.kind].name}</small>
                  <span className="pt-joy" aria-label={`${joy} of 5 hearts`}>{[0, 1, 2, 3, 4].map((i) => <Pic key={i} id="heart" size="1em" locked={i >= joy} />)}</span>
                </span>
                <span className="pt-buy">
                  {PET_GOODS.map((g) => (
                    <button key={g.id} type="button" className="pl-btn sm" disabled={api.wallet < g.price || joy >= 5} title={g.desc}
                      onClick={() => { if (api.spend(g.price, `${g.name} for ${p.name}`)) { treatPet(p.id, g.joy); api.sfx('pop'); } }}>
                      <Pic id={g.pic} size="1.1em" /> {g.name} {fmt(g.price)}
                    </button>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="pl-row"><button type="button" className="pl-btn" onClick={back}>Back</button></div>
      </Card>
    </>
  );
}

interface Job { id: number; kind: PetKind; need: Need; name: string }
const NAMES = ['Biscuit', 'Pepper', 'Mochi', 'Nugget', 'Pickle', 'Waffles', 'Bubbles', 'Ziggy', 'Pumpkin', 'Socks', 'Noodle', 'Peanut'];

/** A shift: animals pop up needing something; pick the right thing to do for each. */
function Work({ api, done }: { api: PlaceApi; done: () => void }) {
  const [phase, setPhase] = useState<'ready' | 'on' | 'over'>('ready');
  const [left, setLeft] = useState(SHIFT_SECONDS);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  const [score, setScore] = useState({ right: 0, wrong: 0 });
  const [flash, setFlash] = useState<{ id: number; ok: boolean } | null>(null);
  const next = useRef(0);
  const make = (): Job => {
    const kind = PET_KINDS[Math.floor(Math.random() * PET_KINDS.length)];
    const needs = NEEDS_OF[kind];
    return { id: next.current++, kind, need: needs[Math.floor(Math.random() * needs.length)], name: NAMES[Math.floor(Math.random() * NAMES.length)] };
  };
  useEffect(() => {
    if (phase !== 'on') return;
    const t = window.setInterval(() => setLeft((s) => s - 1), 1000);
    const add = window.setInterval(() => setJobs((j) => (j.length < 4 ? [...j, make()] : j)), 3500);
    return () => { window.clearInterval(t); window.clearInterval(add); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  useEffect(() => {
    if (phase === 'on' && left <= 0) {
      setPhase('over');
      const pay = shiftPay(score.right, score.wrong);
      api.earn(pay);
      didDeed({ kind: 'pet' });
      api.sfx('cheer');
    }
  }, [left, phase, score, api]);
  const doIt = (need: Need) => {
    const j = jobs.find((x) => x.id === sel) ?? jobs[0];
    if (!j) return;
    const ok = j.need === need;
    setFlash({ id: j.id, ok });
    api.sfx(ok ? 'pop' : 'tap');
    setScore((s) => (ok ? { ...s, right: s.right + 1 } : { ...s, wrong: s.wrong + 1 }));
    if (ok) { setJobs((js) => js.filter((x) => x.id !== j.id)); setSel(null); }
    window.setTimeout(() => setFlash(null), 500);
  };
  if (phase === 'ready') return (
    <Card title="Your shift at Paws & Whiskers">
      <Says who="Pip">Thanks for helping! Animals will need things. Tap an animal, then the right thing to do: feed, wash, play, walk, or hand it to its new family.</Says>
      <div className="pl-row">
        <button type="button" className="pl-btn go" onClick={() => { setJobs([make(), make()]); setPhase('on'); }}>Start the shift ({SHIFT_SECONDS} seconds)</button>
        <button type="button" className="pl-btn" onClick={done}>Not today</button>
      </div>
    </Card>
  );
  if (phase === 'over') return (
    <Card title="Shift over!">
      <Says who="Pip">{score.right >= 12 ? 'Wow, the animals love you! Best helper ever.' : score.right >= 6 ? 'Great work! Every animal’s happy.' : 'Thanks for your help today!'}</Says>
      <p className="pl-note"><Pic id="paws" /> You looked after {score.right} {score.right === 1 ? 'animal' : 'animals'}{score.wrong ? ` (${score.wrong} mix-ups)` : ''} and earned {fmt(shiftPay(score.right, score.wrong))}.</p>
      <div className="pl-row"><button type="button" className="pl-btn go" onClick={() => { setScore({ right: 0, wrong: 0 }); setLeft(SHIFT_SECONDS); setPhase('ready'); }}>Another shift</button><button type="button" className="pl-btn" onClick={done}>Done</button></div>
    </Card>
  );
  const cur = jobs.find((x) => x.id === sel) ?? jobs[0];
  return (
    <Card title={`Shift: ${left}s left`} className="pt-work">
      <p className="pt-score" aria-live="polite"><Pic id="star" /> {score.right} looked after</p>
      <ul className="pt-jobs">
        {jobs.map((j) => (
          <li key={j.id}>
            <button type="button" className={'pt-job' + (cur?.id === j.id ? ' on' : '') + (flash?.id === j.id ? (flash.ok ? ' ok' : ' bad') : '')} onClick={() => setSel(j.id)} aria-pressed={cur?.id === j.id}>
              <Pic id={PET_INFO[j.kind].pic} size="2.4em" />
              <strong>{j.name}</strong>
              <small>the {PET_INFO[j.kind].name.toLowerCase()} {NEEDS[j.need].says}</small>
            </button>
          </li>
        ))}
        {!jobs.length && <li className="pl-note">All the animals are happy. More coming…</li>}
      </ul>
      <div className="pt-tools" role="group" aria-label="What to do">
        {(Object.keys(NEEDS) as Need[]).map((n) => (
          <button key={n} type="button" className="pl-btn" disabled={!jobs.length} onClick={() => doIt(n)}><Pic id={NEEDS[n].pic} size="1.3em" /> {NEEDS[n].verb}</button>
        ))}
      </div>
    </Card>
  );
}
