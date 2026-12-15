// The four shops from the customer's side, each in its own look (see CounterShell).
//   Bakery Bay:    pick from the display case into a paper bag; Rosa bags them up; eat them.
//   Sundae Shore:  build your own cone (holder, up to 3 scoops, toppings); Marco scoops it; lick it.
//   Latte Lagoon:  a drink from the chalkboard (size, latte art); Theo makes it step by step; sip it.
//   Snip Lagoon:   sit in the chair, pick what you want done; Jade does it in the mirror; keep the colour.
import { useMemo, useState } from 'react';
import { BakeIcon, SeaView } from '../../../bakery/art';
import { PRODUCTS, type ProductId } from '../../../bakery/recipes';
import { CafeScene } from '../../../cafe/art';
import { DRINKS, DRINK_IDS, SIZES, type Size } from '../../../cafe/menu';
import {
  BITES, CASE, HOLDERS, JOBS, MAX_BAG, MAX_SCOOPS, SCOOP_FLAVOURS, TOPS, bagTotal, canArt, conePrice, cupPrice, cupSteps, hairBefore, hairPrice, hairSteps, nearestColour,
  type Art, type Cone, type Cup, type HairOrder, type Holder, type Job, type TopId,
} from '../../../game/counterVisit';
import { COUNTERS } from '../../../game/treats';
import { TOWN_SHOPS } from '../../../game/town';
import { ScoopStack } from '../../../icecream/art';
import { ShoreScene } from '../../../icecream/Extras';
import { FLAVOUR_BY } from '../../../icecream/data';
import { SalonScene } from '../../../salon/Scene';
import { SalonHead } from '../../../salon/Hair';
import { COLOURS, FUN, NATURAL, STYLES, styleFits, type ColourId, type HairStyle } from '../../../salon/look';
import { fmt } from '../../../lib/svg';
import { lsGet, lsSet } from '../../../lib/storage';
import { playerLook } from '../../drive/walkIn';
import { CounterShell, Pick, type CounterApi, type ShopDef, type TakeAway } from './CounterShell';
import '../../../icecream/icecream.css';
import '../../../cafe/cafe.css';
import '../../../salon/salon.css';

type Props = { api: CounterApi; onLeave: () => void; leaveLabel?: string; takeaway?: TakeAway[] };

/* ======================= Bakery Bay ======================= */

const ROSA = TOWN_SHOPS.Bakery.keeper;

function Bag({ items, open = true }: { items: readonly ProductId[]; open?: boolean }) {
  return (
    <div className={'cv-bag' + (open ? ' open' : '')}>
      <div className="cv-bag-in">{items.map((id, i) => <BakeIcon key={i} id={id} size={40} className="cv-bag-i" />)}</div>
      <div className="cv-bag-paper"><span>Bakery Bay</span></div>
    </div>
  );
}

export function BakeryCounter({ api, onLeave, leaveLabel, takeaway }: Props) {
  const def: ShopDef<ProductId[]> = {
    theme: 'bakery', name: 'Bakery Bay', keeper: ROSA,
    hello: 'Good morning! Everything in the case came out of the oven this morning. What would you like?',
    scene: <><div className="cv-awning" /><SeaView /></>,
    menu: (done) => <BakeryMenu done={done} />,
    price: bagTotal,
    label: (b) => (b.length === 1 ? PRODUCTS[b[0]].name : `${b.length} things from the case`),
    steps: (b) => [
      { say: 'Let me get you a paper bag…', view: <Bag items={[]} /> },
      ...b.map((id, i) => ({ say: `One ${PRODUCTS[id].name.toLowerCase()}, with the tongs…`, view: <Bag items={b.slice(0, i + 1)} /> })),
      { say: 'All bagged up! Mind, they’re still warm.', view: <Bag items={b} open={false} /> },
    ],
    enjoy: (b, bites) => {
      const left = Math.ceil(b.length * (1 - bites / BITES));
      return <div className="cv-plate">{b.slice(0, left).map((id, i) => <BakeIcon key={i} id={id} size={54} className={i === left - 1 && bites ? 'cv-bitten' : ''} />)}{!left && <span className="cv-crumbs">· · · ·</span>}</div>;
    },
    eat: { n: BITES, verb: 'Take a bite', done: 'Yum! All gone. There are crumbs everywhere!' },
    takeaway,
    front: <div className="cv-glass">{[...CASE, ...CASE].map((id, i) => <BakeIcon key={i} id={id} size={46} />)}</div>,
  };
  return <CounterShell def={def} api={api} onLeave={onLeave} leaveLabel={leaveLabel} />;
}

function BakeryMenu({ done }: { done: (b: ProductId[]) => void }) {
  const [bag, setBag] = useState<ProductId[]>([]);
  return (
    <div className="cv-menu">
      <h3 className="cv-h">The display case</h3>
      <div className="cv-case">
        {CASE.map((id, i) => (
          <Pick key={id} first={i === 0} onClick={() => setBag((b) => (b.length < MAX_BAG ? [...b, id] : b))} disabled={bag.length >= MAX_BAG}
            pic={<BakeIcon id={id} size={56} />} name={PRODUCTS[id].name} price={fmt(PRODUCTS[id].price)} sub={bag.filter((x) => x === id).length ? `${bag.filter((x) => x === id).length} in your bag` : undefined} />
        ))}
      </div>
      <div className="cv-tray" aria-label="Your bag">
        <span className="cv-tray-k">Your bag</span>
        {bag.length ? bag.map((id, i) => (
          <button key={i} type="button" className="cv-tray-i" onClick={() => setBag((b) => b.filter((_, k) => k !== i))} aria-label={`Take the ${PRODUCTS[id].name} out`}><BakeIcon id={id} size={34} /></button>
        )) : <span className="cv-tray-e">Tap something in the case</span>}
        <button type="button" className="cv-btn go" disabled={!bag.length} onClick={() => done(bag)}>That’s all · {fmt(bagTotal(bag))}</button>
      </div>
    </div>
  );
}

/* ======================= Sundae Shore ======================= */

const VESSEL = { cone: 'sugar', waffle: 'waffle', cup: 'cup' } as const;

/** A little picture of each topping. */
function TopArt({ t }: { t: TopId }) {
  return (
    <svg viewBox="0 0 40 40" width="40" height="40">
      {t === 'sprinkles' && [['#E84F6B', 8, 12], ['#3FA7D6', 20, 8], ['#F2C230', 30, 16], ['#5AAE5E', 12, 26], ['#B57EDC', 26, 28], ['#F28C28', 18, 19]].map(([c, x, y], i) => <rect key={i} x={x as number} y={y as number} width="8" height="3" rx="1.5" fill={c as string} transform={`rotate(${i * 37} ${(x as number) + 4} ${(y as number) + 1.5})`} />)}
      {t === 'sauce' && <path d="M6 12q14-8 28 0v4q-3 0-3 6q0 3-2 3t-2-3q0-5-3-5t-3 8q0 3-2 3t-2-3q0-8-4-8t-3 4q0 2-2 2t-2-4z" fill="#6B3A1F" />}
      {t === 'cherry' && <><path d="M20 22q2-12 10-16" stroke="#4E7A2A" strokeWidth="2" fill="none" /><circle cx="18" cy="26" r="9" fill="#D7263D" /><circle cx="15" cy="23" r="2.5" fill="#FFFFFF" opacity=".6" /></>}
    </svg>
  );
}

function ConeArt({ c, licks = 0, size = 150 }: { c: Cone; licks?: number; size?: number }) {
  const shrink = 1 - licks / (BITES + 1);
  const scoops = c.scoops.map((id) => ({ f: FLAVOUR_BY[id], size: 1 }));
  const kept = licks >= BITES ? [] : scoops.map((s, i) => (i === scoops.length - 1 ? { ...s, size: s.size * shrink } : s));
  const topY = 150 - (c.holder === 'cup' ? 10 : 0) - kept.length * 34;
  return (
    <svg viewBox="0 0 160 260" width={size} height={size * 1.6} className="cv-cone" aria-hidden="true">
      <ScoopStack x={80} y={150} w={78} vessel={VESSEL[c.holder]} scoops={kept} />
      {kept.length > 0 && c.tops.includes('sauce') && <path d={`M50 ${topY + 8}q15 14 30 2q15 12 30-2`} stroke="#5A2E1A" strokeWidth="8" fill="none" strokeLinecap="round" />}
      {kept.length > 0 && c.tops.includes('sprinkles') && Array.from({ length: 12 }, (_, i) => <rect key={i} x={52 + ((i * 17) % 56)} y={topY - 2 + ((i * 11) % 22)} width="7" height="2.6" rx="1.3" fill={['#FF5E8A', '#FFD23F', '#5BC0EB', '#7BD394'][i % 4]} transform={`rotate(${i * 37} ${55 + ((i * 17) % 56)} ${topY + ((i * 11) % 22)})`} />)}
      {kept.length > 0 && c.tops.includes('cherry') && <g><circle cx="82" cy={topY - 14} r="9" fill="#D9223A" /><path d={`M82 ${topY - 22}q4-12 12-14`} stroke="#3E7A2A" strokeWidth="2.5" fill="none" /></g>}
    </svg>
  );
}

export function IceCounter({ api, onLeave, leaveLabel, takeaway }: Props) {
  const m = COUNTERS.IceCream.keeper;
  const def: ShopDef<Cone> = {
    theme: 'ice', name: 'Sundae Shore', keeper: m,
    hello: 'Ciao! Cone or cup? Then pick up to three scoops, and anything on top!',
    scene: <ShoreScene sun={0.35} />,
    menu: (done) => <IceMenu done={done} />,
    price: conePrice,
    label: (c) => `${c.scoops.length} ${c.scoops.length === 1 ? 'scoop' : 'scoops'} in a ${HOLDERS[c.holder].name.toLowerCase()}`,
    steps: (c) => [
      { say: `A ${HOLDERS[c.holder].name.toLowerCase()}…`, view: <ConeArt c={{ ...c, scoops: [], tops: [] }} /> },
      ...c.scoops.map((id, i) => ({ say: `A big scoop of ${FLAVOUR_BY[id].name.toLowerCase()}!`, view: <ConeArt c={{ ...c, scoops: c.scoops.slice(0, i + 1), tops: [] }} /> })),
      ...(c.tops.length ? [{ say: `And ${c.tops.map((t) => TOPS[t].name.toLowerCase()).join(' and ')} on top!`, view: <ConeArt c={c} /> }] : []),
      { say: 'Ecco! Quick, before it melts!', view: <ConeArt c={c} /> },
    ],
    enjoy: (c, licks) => (licks >= BITES ? <span className="cv-crumbs">{c.holder === 'cup' ? 'empty!' : 'crunch!'}</span> : <ConeArt c={c} licks={licks} />),
    eat: { n: BITES, verb: 'Lick', done: 'Mmm! Cold, creamy, and all gone. Brain freeze!' },
    takeaway,
    front: <div className="cv-glass ice">{SCOOP_FLAVOURS.map((f) => <span key={f.id} className="cv-ftub"><i style={{ background: f.color }} /></span>)}</div>,
  };
  return <CounterShell def={def} api={api} onLeave={onLeave} leaveLabel={leaveLabel} />;
}

function IceMenu({ done }: { done: (c: Cone) => void }) {
  const [c, setC] = useState<Cone>({ holder: 'cone', scoops: [], tops: [] });
  const tog = (t: TopId) => setC((x) => ({ ...x, tops: x.tops.includes(t) ? x.tops.filter((y) => y !== t) : [...x.tops, t] }));
  return (
    <div className="cv-menu cv-build">
      <div className="cv-build-art"><ConeArt c={c} size={110} /><b>{fmt(conePrice(c))}</b></div>
      <div>
        <h3 className="cv-h">1 · Cone or cup?</h3>
        <div className="cv-picks">{(Object.keys(HOLDERS) as Holder[]).map((h, i) => <Pick key={h} first={i === 0} on={c.holder === h} onClick={() => setC((x) => ({ ...x, holder: h }))} pic={<ConeArt c={{ holder: h, scoops: [], tops: [] }} size={64} />} name={HOLDERS[h].name} price={fmt(HOLDERS[h].price)} />)}</div>
        <h3 className="cv-h">2 · Scoops ({c.scoops.length}/{MAX_SCOOPS}) · {fmt(1.25)} each</h3>
        <div className="cv-tubs">
          {SCOOP_FLAVOURS.map((f) => (
            <button key={f.id} type="button" className="cv-tub" disabled={c.scoops.length >= MAX_SCOOPS} onClick={() => setC((x) => ({ ...x, scoops: [...x.scoops, f.id] }))} aria-label={`Add a scoop of ${f.name}`}>
              <span className="cv-tub-ice" style={{ background: f.color }} aria-hidden="true" /><span>{f.name}</span>
            </button>
          ))}
        </div>
        {c.scoops.length > 0 && <button type="button" className="cv-btn sm" onClick={() => setC((x) => ({ ...x, scoops: x.scoops.slice(0, -1) }))}>↶ Take the top scoop off</button>}
        <h3 className="cv-h">3 · On top?</h3>
        <div className="cv-picks">{(Object.keys(TOPS) as TopId[]).map((t) => <Pick key={t} on={c.tops.includes(t)} onClick={() => tog(t)} pic={<TopArt t={t} />} name={TOPS[t].name} price={fmt(TOPS[t].price)} />)}</div>
        <button type="button" className="cv-btn go" disabled={!c.scoops.length} onClick={() => done(c)}>That’s my ice cream! · {fmt(conePrice(c))}</button>
      </div>
    </div>
  );
}

/* ======================= Latte Lagoon ======================= */

const SIZE_W: Record<Size, number> = { S: 0.8, M: 0.9, L: 1 };
function CupArt({ cup, fill = 1, art = true, sips = 0 }: { cup: Cup; fill?: number; art?: boolean; sips?: number }) {
  const d = DRINKS[cup.drink];
  const level = Math.max(0, fill * (1 - sips / BITES));
  const s = SIZE_W[cup.size];
  const top = 40 + (1 - level) * 80;
  const cold = d.milk === 'cold' || cup.drink === 'smoothie';
  return (
    <svg viewBox="0 0 160 160" width={150 * s} height={150 * s} className="cv-cup" aria-hidden="true">
      <defs><clipPath id="cv-cupclip"><path d="M30 36h100l-12 100H42z" /></clipPath></defs>
      {!cold && <path d="M128 60q26 0 22 26t-28 26" fill="none" stroke="#E7D3B8" strokeWidth="10" />}
      <path d="M30 36h100l-12 100H42z" fill={cold ? 'rgba(220,240,250,.6)' : '#FFF4E6'} stroke="#8B5E3C" strokeWidth="4" strokeLinejoin="round" />
      <g clipPath="url(#cv-cupclip)">
        <rect x="20" y={top} width="120" height="140" fill={d.colour} />
        {d.milk === 'steam' && level > 0.05 && <rect x="20" y={top} width="120" height="10" fill="#F4E3CC" />}
        {cold && level > 0.05 && [0, 1, 2].map((i) => <rect key={i} x={46 + i * 24} y={top + 14 + (i % 2) * 18} width="18" height="18" rx="4" fill="rgba(255,255,255,.7)" />)}
      </g>
      {art && canArt(cup.drink) && cup.art !== 'none' && level > 0.6 && (
        cup.art === 'heart'
          ? <path d={`M80 ${top + 20}c-14-10-22 4-12 12l12 10 12-10c10-8 2-22-12-12z`} fill="#FFF8EE" />
          : <g fill="none" stroke="#FFF8EE" strokeWidth="4" strokeLinecap="round"><path d={`M80 ${top + 6}v34`} />{[0, 1, 2, 3].map((i) => <path key={i} d={`M80 ${top + 10 + i * 8}q-14-2-16 6M80 ${top + 10 + i * 8}q14-2 16 6`} />)}</g>
      )}
      {cup.drink === 'hotchoc' && level > 0.6 && [0, 1, 2].map((i) => <rect key={i} x={56 + i * 18} y={top - 4} width="14" height="12" rx="4" fill="#FFE3EE" stroke="#F2B8CF" />)}
      {!cold && level > 0.3 && <g className="cv-steam" stroke="#C9B8A8" strokeWidth="3" fill="none" strokeLinecap="round"><path d="M62 28q-8-10 0-20" /><path d="M82 24q-8-10 0-20" /><path d="M102 28q-8-10 0-20" /></g>}
      {cold && <path d="M96 10l-10 120" stroke="#FF6F8F" strokeWidth="6" strokeLinecap="round" />}
    </svg>
  );
}

export function CafeCounter({ api, onLeave, leaveLabel, takeaway }: Props) {
  const t = COUNTERS.Cafe.keeper;
  const def: ShopDef<Cup> = {
    theme: 'cafe', name: 'Latte Lagoon', keeper: t,
    hello: 'Morning! The machine’s warmed up. Have a look at the board: what can I make you?',
    scene: <CafeScene season="summer" />,
    menu: (done) => <CafeMenu done={done} />,
    price: cupPrice,
    label: (c) => `A ${SIZES[c.size].name} ${DRINKS[c.drink].name.toLowerCase()}`,
    steps: (c) => {
      const words = cupSteps(c);
      return words.map((say, i) => ({ say, view: <CupArt cup={c} fill={i / (words.length - 1)} art={i >= words.length - 2} /> }));
    },
    enjoy: (c, sips) => (sips >= BITES ? <span className="cv-crumbs">empty cup!</span> : <CupArt cup={c} sips={sips} />),
    eat: { n: BITES, verb: 'Sip', done: 'Ahh. That hit the spot! Not a drop left.' },
    takeaway,
    front: <div className="cv-glass cafe"><span className="cv-stand"><BakeIcon id="croissant" size={44} /><BakeIcon id="cookie" size={36} /></span><span className="cv-stand"><BakeIcon id="cupcake" size={44} /><BakeIcon id="cupcake" size={44} /></span><span className="cv-jar">TIPS</span></div>,
  };
  return <CounterShell def={def} api={api} onLeave={onLeave} leaveLabel={leaveLabel} />;
}

function CafeMenu({ done }: { done: (c: Cup) => void }) {
  const [c, setC] = useState<Cup>({ drink: 'latte', size: 'M', art: 'heart' });
  return (
    <div className="cv-menu cv-build">
      <div className="cv-build-art"><CupArt cup={c} /><b>{fmt(cupPrice(c))}</b></div>
      <div>
        <div className="cv-board">
          <h3>~ Today ~</h3>
          <ul>{DRINK_IDS.map((id, i) => (
            <li key={id}><button type="button" className={c.drink === id ? 'on' : ''} aria-pressed={c.drink === id} data-first={i === 0 || undefined} onClick={() => setC((x) => ({ ...x, drink: id }))}>
              {DRINKS[id].name} <i>{fmt(DRINKS[id].price)}</i>
            </button></li>
          ))}</ul>
        </div>
        <h3 className="cv-h">Size</h3>
        <div className="cv-picks">{(Object.keys(SIZES) as Size[]).map((s) => <Pick key={s} on={c.size === s} onClick={() => setC((x) => ({ ...x, size: s }))} pic={<span style={{ display: 'inline-block', width: 14 + SIZE_W[s] * 12, height: 18 + SIZE_W[s] * 14, borderRadius: '3px 3px 8px 8px', background: '#F5EBDD', border: '3px solid #8A5A3A' }} />} name={SIZES[s].name} price={SIZES[s].add ? `+${fmt(SIZES[s].add)}` : undefined} />)}</div>
        {canArt(c.drink) && <>
          <h3 className="cv-h">Latte art</h3>
          <div className="cv-picks">{(['heart', 'leaf', 'none'] as Art[]).map((a) => <Pick key={a} on={c.art === a} onClick={() => setC((x) => ({ ...x, art: a }))} name={a === 'none' ? 'Plain' : a === 'heart' ? 'A heart' : 'A leaf'} />)}</div>
        </>}
        <button type="button" className="cv-btn go" onClick={() => done(c)}>Yes please! · {fmt(cupPrice(c))}</button>
      </div>
    </div>
  );
}

/* ======================= Snip Lagoon ======================= */

const LOOK_KEY = 'pp-mp-look';

export function SalonCounter({ api, onLeave, leaveLabel, takeaway }: Props) {
  const j = COUNTERS.Salon.keeper;
  const me = useMemo(playerLook, []);
  const before = useMemo(() => hairBefore(nearestColour(me.hair)), [me.hair]);
  const [kept, setKept] = useState(false);
  const def: ShopDef<HairOrder> = {
    theme: 'salon', name: 'Snip Lagoon', keeper: j,
    hello: 'Welcome to Snip Lagoon! Hop in the chair. What are we doing today?',
    scene: <SalonScene decor={[]} theme="blush" season="summer" />,
    menu: (done) => <SalonMenu done={done} before={before} skin={me.skin} />,
    price: hairPrice,
    label: (o) => o.jobs.map((x) => JOBS[x].name.toLowerCase()).join(', ').replace(/^./, (s) => s.toUpperCase()),
    steps: (o) => {
      const st = hairSteps(before, o);
      return [{ say: 'Pop this cape on…', view: <SalonHead h={before} skin={me.skin} className="cv-head" /> }, ...st.map((s, i) => ({ say: s.say, view: <SalonHead h={s.h} skin={me.skin} mood={i === st.length - 1 ? 'happy' : 'waiting'} seed={i + 2} className="cv-head" /> })), { say: 'Ta-da! Have a look in the mirror!', view: <SalonHead h={st[st.length - 1]?.h ?? before} skin={me.skin} mood="wow" className="cv-head" /> }];
    },
    enjoy: (o) => {
      const st = hairSteps(before, o);
      return <div className="cv-mirror"><SalonHead h={st[st.length - 1]?.h ?? before} skin={me.skin} mood="happy" className="cv-head" /></div>;
    },
    seated: true,
    after: (o) => {
      const c = o.jobs.includes('colour') ? o.colour : null;
      if (!c) return <p className="cv-msg">Looking fabulous! Everyone in town is going to notice.</p>;
      return kept ? <p className="cv-msg">Your new {COLOURS[c].name.toLowerCase()} hair is yours: everyone in town sees it now.</p> : (
        <div className="cv-keep">
          <p>Keep your new <b>{COLOURS[c].name.toLowerCase()}</b> hair? You’ll have it everywhere: in town, at school and with friends.</p>
          <button type="button" className="cv-btn go" data-first onClick={() => {
            const l = { ...playerLook(), hair: COLOURS[c].hex };
            lsSet(LOOK_KEY, JSON.stringify({ ...JSON.parse(lsGet(LOOK_KEY) || '{}'), ...l }));
            setKept(true); api.sfx('fanfare'); api.say(`You kept your new ${COLOURS[c].name} hair.`);
          }}>Keep it!</button>
        </div>
      );
    },
    takeaway,
  };
  return <CounterShell def={def} api={api} onLeave={onLeave} leaveLabel={leaveLabel} />;
}

function SalonMenu({ done, before, skin }: { done: (o: HairOrder) => void; before: ReturnType<typeof hairBefore>; skin: string }) {
  const [o, setO] = useState<HairOrder>({ jobs: ['wash'], style: 'loose', colour: 'pink', streak: 'blue' });
  const has = (x: Job) => o.jobs.includes(x);
  const tog = (x: Job) => setO((p) => ({ ...p, jobs: has(x) ? p.jobs.filter((y) => y !== x) : [...p.jobs, x] }));
  const st = hairSteps(before, o);
  const preview = st[st.length - 1]?.h ?? before;
  const styles = (Object.keys(STYLES) as HairStyle[]).filter((s) => styleFits(s, Math.max(before.length - (has('trim') ? 1.5 : 0), 3)) || s === 'spikes');
  return (
    <div className="cv-menu cv-build">
      <div className="cv-build-art cv-mirror sm"><SalonHead h={preview} skin={skin} mood="happy" className="cv-head" /><b>{fmt(hairPrice(o))}</b></div>
      <div>
        <h3 className="cv-h">What would you like?</h3>
        <div className="cv-picks">{(Object.keys(JOBS) as Job[]).map((x, i) => <Pick key={x} first={i === 0} on={has(x)} onClick={() => tog(x)} name={JOBS[x].name} price={fmt(JOBS[x].price)} />)}</div>
        {has('style') && <><h3 className="cv-h">Which style?</h3><div className="cv-chips">{styles.map((s) => <button key={s} type="button" className={'cv-chip' + (o.style === s ? ' on' : '')} aria-pressed={o.style === s} onClick={() => setO((p) => ({ ...p, style: s }))}>{STYLES[s].name}</button>)}</div></>}
        {has('colour') && <><h3 className="cv-h">Which colour?</h3><Swatches value={o.colour} onPick={(c) => setO((p) => ({ ...p, colour: c }))} ids={[...NATURAL, ...FUN]} /></>}
        {has('streak') && <><h3 className="cv-h">Streak colour</h3><Swatches value={o.streak} onPick={(c) => setO((p) => ({ ...p, streak: c }))} ids={FUN} /></>}
        <button type="button" className="cv-btn go" disabled={!o.jobs.length} onClick={() => done(o)}>Sit in the chair · {fmt(hairPrice(o))}</button>
      </div>
    </div>
  );
}

function Swatches({ value, onPick, ids }: { value: ColourId; onPick: (c: ColourId) => void; ids: ColourId[] }) {
  return (
    <div className="cv-swatches">
      {ids.map((c) => <button key={c} type="button" className={'cv-sw' + (value === c ? ' on' : '')} style={{ background: COLOURS[c].hex }} aria-pressed={value === c} aria-label={COLOURS[c].name} title={COLOURS[c].name} onClick={() => onPick(c)} />)}
    </div>
  );
}

/** The right counter for a shop kind. */
export function ShopCounter({ kind, ...p }: Props & { kind: string }) {
  if (kind === 'Bakery') return <BakeryCounter {...p} />;
  if (kind === 'IceCream') return <IceCounter {...p} />;
  if (kind === 'Cafe') return <CafeCounter {...p} />;
  if (kind === 'Salon') return <SalonCounter {...p} />;
  return null;
}
