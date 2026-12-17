// The town's civic buildings. You can't work at any of them, but you can always walk in and look round, and
// sometimes you're a customer: see the doctor when you're unwell, collect a parcel, take your driving test,
// put money in the bank, or sign with a company that called you.
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { Sfx } from '../../lib/sound';
import { fmt } from '../../lib/svg';
import {
  COMPANIES, ILLNESS, INTEREST, pick, sentPostcard, testQuestions, updateLife, useLife, type Gift, type Question,
} from '../../state/townlife';
import { absorbOldSavings, bankInterest, deposit as putIn, getBank, saveBank, updateBank, useBank, withdraw as takeOut } from '../../state/coinBank';
import { Card, L, Room, Says, Stage, type Person } from './kit';

export interface PlaceApi {
  wallet: number;
  rep: number;
  spend: (amount: number, what: string) => boolean;
  earn: (amount: number) => void;
  gift: (g: Gift) => void;
  sfx: (s: Sfx) => void;
  say: (text: string) => void;
}

const giftText = (g: Gift) => (g.kind === 'cash' ? fmt(g.n) : g.kind === 'candies' ? `${g.n} sweets for waiting customers` : `${g.n} chef points`);

/* ===================== the hospital ===================== */

const NURSE = L('#C68B5E', '#2B2118', 3, '#7FC4F5');
const DOCTOR = L('#E8B48F', '#6B4226', 1, '#FFFFFF');
const PATIENTS: Person[] = [
  { look: L('#F5D0B0', '#D9A441', 3, '#F28DB2'), x: 58, size: 54, mood: 'waiting' },
  { look: L('#7A4B2C', '#2B2118', 2, '#2F8F46'), x: 68, size: 60, mood: 'ok' },
  { look: L('#A86F4C', '#2B2118', 0, '#E08A1E'), x: 78, size: 46, mood: 'waiting' },
];

type Visit = 'look' | 'ticket' | 'doctor' | 'done';
export function Hospital({ api }: { api: PlaceApi }) {
  const life = useLife();
  const [step, setStep] = useState<Visit>('look');
  const [ticket] = useState(() => 10 + Math.floor(Math.random() * 40));
  const [checks, setChecks] = useState({ temp: false, heart: false, cure: false });
  const ill = life.sick ? ILLNESS[life.sick] : null;
  useEffect(() => {
    if (step !== 'ticket') return;
    const t = setTimeout(() => { setStep('doctor'); api.sfx('ding'); }, 2200);
    return () => clearTimeout(t);
  }, [step, api]);
  const check = (k: keyof typeof checks) => {
    const next = { ...checks, [k]: true };
    setChecks(next);
    api.sfx(k === 'cure' ? 'pop' : 'tap');
    if (next.temp && next.heart && next.cure) {
      const wasSick = !!life.sick;
      updateLife((l) => ({ ...l, sick: null, checkups: l.checkups + 1 }));
      if (wasSick) api.gift({ kind: 'rep', n: 5 });
      api.sfx('cheer');
      setStep('done');
    }
  };
  return (
    <>
      <Stage label="Inside the hospital: a reception desk, a waiting area and the doctor's room" people={[{ look: NURSE, x: 14, size: 66, label: 'Nurse Ama' }, ...(step === 'doctor' || step === 'done' ? [{ look: DOCTOR, x: 36, size: 70, label: 'Dr Lee' }] : []), ...PATIENTS]}>
        <Room wall="#EAF6F4" floor="#CFE3E8" tiles />
        <rect x="20" y="40" width="200" height="40" rx="8" fill="#fff" stroke="#E2412F" strokeWidth="3" />
        <text x="120" y="68" textAnchor="middle" fontSize="22" fontWeight="800" fill="#E2412F" fontFamily="Fredoka, sans-serif">RECEPTION</text>
        <rect x="40" y="180" width="170" height="56" rx="6" fill="#7FC4F5" />
        <rect x="30" y="172" width="190" height="12" rx="4" fill="#5BA8DC" />
        <g transform="translate(300 60)"><rect width="130" height="110" rx="8" fill="#fff" stroke="#BFD7DD" strokeWidth="3" /><path d="M54 25h22v22h22v22H76v22H54V69H32V47h22z" fill="#E2412F" /></g>
        <rect x="450" y="196" width="300" height="12" rx="6" fill="#9AA1AD" />
        {[460, 540, 620, 700].map((x) => <rect key={x} x={x} y="170" width="56" height="30" rx="8" fill="#2A8C88" />)}
        <g transform="translate(640 40)"><rect width="120" height="80" rx="6" fill="#1E1E24" /><text x="60" y="34" textAnchor="middle" fill="#7FD394" fontSize="16" fontWeight="700">NOW SEEING</text><text x="60" y="64" textAnchor="middle" fill="#FFD36E" fontSize="28" fontWeight="800">{step === 'look' ? ticket - 3 : ticket}</text></g>
        <path d="M470 120c20-30 50-30 70 0" stroke="#7FD394" strokeWidth="6" fill="none" />
      </Stage>

      {step === 'look' && (
        <Card>
          {ill ? <Says who="Nurse Ama">Oh dear, you’ve got {ill.name}. Take a ticket and the doctor will see you soon.</Says>
            : <Says who="Nurse Ama">Hello! You look healthy today. You can still have a free check-up if you like.</Says>}
          <div className="pl-row">
            <button type="button" className="pl-btn go" onClick={() => { setStep('ticket'); api.sfx('tap'); }}>{ill ? 'Take a ticket' : 'Free check-up'}</button>
          </div>
          {life.checkups > 0 && <p className="pl-note">Check-ups so far: {life.checkups}</p>}
        </Card>
      )}
      {step === 'ticket' && (
        <Card><p className="pl-big">Your number is <strong>{ticket}</strong></p><p className="pl-note" role="status">Waiting to be called…</p></Card>
      )}
      {step === 'doctor' && (
        <Card title="The doctor’s room">
          <Says who="Dr Lee">Number {ticket}, come in! Let’s have a look at you.</Says>
          <div className="pl-checks">
            <button type="button" className={'pl-check' + (checks.temp ? ' done' : '')} disabled={checks.temp} onClick={() => check('temp')}>Take your temperature{checks.temp ? ': 37°, normal' : ''}</button>
            <button type="button" className={'pl-check' + (checks.heart ? ' done' : '')} disabled={checks.heart} onClick={() => check('heart')}>Listen to your heart{checks.heart ? ': ba-dum, ba-dum!' : ''}</button>
            <button type="button" className={'pl-check' + (checks.cure ? ' done' : '')} disabled={checks.cure} onClick={() => check('cure')}>{ill ? `Get ${ill.cure}` : 'Get a sticker'}</button>
          </div>
        </Card>
      )}
      {step === 'done' && (
        <Card>
          <p className="pl-big">{ill ? 'All better!' : '★ Fit as a fiddle!'}</p>
          <Says who="Dr Lee">{ill ? `Take your ${ill.cure} and rest. You’ll be cooking again in no time. (+5 chef points)` : 'Everything looks great. Here’s a sticker for being brave!'}</Says>
        </Card>
      )}
    </>
  );
}

/* ===================== the bank ===================== */

const TELLER = L('#7A4B2C', '#2B2118', 1, '#B8860B');
export function Bank({ api }: { api: PlaceApi }) {
  const bank = useBank();
  const told = useRef(false);
  useEffect(() => {
    if (told.current) return;
    told.current = true;
    absorbOldSavings();
    const { b, gained } = bankInterest(getBank());
    if (gained > 0) { saveBank(b); api.say(`The bank added ${fmt(gained)} of interest to your savings.`); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const amounts = [5, 10, 20];
  const deposit = (n: number) => {
    const amt = Math.min(n, api.wallet);
    if (amt <= 0) { api.say('Your wallet is empty.'); return; }
    if (!api.spend(amt, 'your savings')) return;
    updateBank((b) => putIn(b, amt));
    api.sfx('chaching');
  };
  const withdraw = (n: number) => {
    const { b, out } = takeOut(getBank(), n);
    if (out <= 0) { api.say('There’s nothing in your savings yet.'); return; }
    saveBank(b);
    api.earn(out);
    api.sfx('chaching');
    api.say(`You took out ${fmt(out)}.`);
  };
  return (
    <>
      <Stage label="Inside the bank: a long counter with tellers and a big round vault door" people={[{ look: TELLER, x: 26, size: 66, label: 'Mr Banks' }, { look: L('#F5D0B0', '#B23A2A', 3, '#8E4FA3'), x: 46, size: 62, mood: 'waiting' }, { look: L('#E8B48F', '#9AA1AD', 0, '#3B6FB6'), x: 54, size: 60, mood: 'ok' }]}>
        <Room wall="#FFF6E0" floor="#E8DCC4" tiles />
        {[60, 220, 380].map((x) => <rect key={x} x={x} y="20" width="40" height="216" fill="#F4ECD8" stroke="#E2D3AE" strokeWidth="3" />)}
        <rect x="20" y="170" width="420" height="66" rx="6" fill="#B8860B" />
        <rect x="10" y="160" width="440" height="14" rx="4" fill="#8E6608" />
        {[90, 250].map((x) => <rect key={x} x={x} y="100" width="110" height="60" fill="#CFE8F2" opacity=".6" stroke="#8E6608" strokeWidth="3" />)}
        <g transform="translate(620 140)"><circle r="92" fill="#9AA1AD" /><circle r="76" fill="#C9CED6" stroke="#7D838F" strokeWidth="6" />{Array.from({ length: 8 }, (_, i) => <rect key={i} x="-4" y="-70" width="8" height="24" fill="#7D838F" transform={`rotate(${i * 45})`} />)}<circle r="22" fill="#7D838F" /><circle r="10" fill="#FFD36E" /></g>
        <text x="230" y="60" textAnchor="middle" fontSize="28" fontWeight="800" fill="#8E6608" fontFamily="Fredoka, sans-serif">GOLDEN COIN BANK</text>
      </Stage>
      <Card title="Your savings">
        <p className="pl-big">{fmt(bank.coins)}</p>
        <p className="pl-note">The bank adds {Math.round(INTEREST * 100)}% to your savings every day. Money in the bank is safe until you take it out.</p>
        <p className="pl-note pl-safe">Kept on this device, not in your account. If you sign out, switch accounts or lose your account, your savings are still here, even with no account at all.</p>
        <div className="pl-two">
          <div>
            <h3>Put money in</h3>
            <div className="pl-row">{amounts.map((n) => <button key={n} type="button" className="pl-btn" disabled={api.wallet <= 0} onClick={() => deposit(n)}>+ {fmt(n)}</button>)}<button type="button" className="pl-btn" disabled={api.wallet <= 0} onClick={() => deposit(api.wallet)}>All</button></div>
          </div>
          <div>
            <h3>Take money out</h3>
            <div className="pl-row">{amounts.map((n) => <button key={n} type="button" className="pl-btn" disabled={bank.coins <= 0} onClick={() => withdraw(n)}>− {fmt(n)}</button>)}<button type="button" className="pl-btn" disabled={bank.coins <= 0} onClick={() => withdraw(bank.coins)}>All</button></div>
          </div>
        </div>
      </Card>
    </>
  );
}

/* ===================== the post office ===================== */

const POSTIE = L('#E8B48F', '#D9A441', 3, '#D93A2B');
const FRIENDS = ['Grandma Pip', 'Uncle Rafi', 'Your penfriend Lou', 'Aunt Meg'];
const CARDS = [{ id: 'beach', name: 'Sunny beach' }, { id: 'pizza', name: 'Giant pizza' }, { id: 'town', name: 'Slice Street at night' }];
export function PostOffice({ api }: { api: PlaceApi }) {
  const life = useLife();
  const [opening, setOpening] = useState<number | null>(null);
  const [card, setCard] = useState(CARDS[0].id);
  const [to, setTo] = useState(FRIENDS[0]);
  const collect = (id: number) => {
    const p = life.parcels.find((x) => x.id === id);
    if (!p) return;
    setOpening(id);
    api.sfx('whoosh');
    setTimeout(() => {
      updateLife((l) => ({ ...l, parcels: l.parcels.filter((x) => x.id !== id) }));
      api.gift(p.gift);
      api.sfx('fanfare');
      api.say(`It’s ${p.label}! You got ${giftText(p.gift)}.`);
      setOpening(null);
    }, 900);
  };
  const send = () => {
    if (!api.spend(1, 'a postcard stamp')) { api.say('A stamp costs $1.00.'); return; }
    updateLife((l) => sentPostcard(l, to));
    api.sfx('pop');
    api.say(`Your postcard is on its way to ${to}. Friends sometimes write back!`);
  };
  return (
    <>
      <Stage label="Inside the post office: a counter with scales, rows of little post boxes and a shelf of parcels" people={[{ look: POSTIE, x: 30, size: 66, label: 'Pat the postie' }, { look: L('#5A3820', '#2B2118', 2, '#F2C230'), x: 70, size: 58, mood: 'waiting' }]}>
        <Room wall="#FFF1EC" floor="#D9C2A8" />
        <g transform="translate(470 30)">{Array.from({ length: 24 }, (_, i) => <rect key={i} x={(i % 6) * 48} y={Math.floor(i / 6) * 40} width="42" height="34" rx="3" fill="#C9A26B" stroke="#8E6B3A" strokeWidth="2" />)}</g>
        <rect x="40" y="170" width="380" height="66" rx="6" fill="#D93A2B" />
        <rect x="30" y="160" width="400" height="14" rx="4" fill="#A82A1E" />
        <g transform="translate(330 130)"><rect width="60" height="30" rx="4" fill="#9AA1AD" /><rect x="10" y="-6" width="40" height="8" fill="#7D838F" /></g>
        {[60, 110, 160].map((x, i) => <rect key={x} x={x} y={120 - i * 6} width="44" height={40 + i * 6} rx="4" fill="#C9A26B" stroke="#8E6B3A" strokeWidth="2" />)}
        <text x="230" y="70" textAnchor="middle" fontSize="28" fontWeight="800" fill="#D93A2B" fontFamily="Fredoka, sans-serif">POST OFFICE</text>
      </Stage>
      <Card title="Parcels for you">
        {life.parcels.length ? (
          <ul className="pl-list">
            {life.parcels.map((p) => (
              <li key={p.id} className={opening === p.id ? 'opening' : ''}>
                <svg className="pl-parcel" width="30" height="26" viewBox="0 0 30 26" aria-hidden="true"><rect x="1" y="4" width="28" height="21" rx="2" fill="#C98A55" /><rect x="1" y="4" width="28" height="6" fill="#A86E3D" /><rect x="13" y="4" width="4" height="21" fill="#F2DCA8" /></svg>
                <span>From <strong>{p.from}</strong></span>
                <button type="button" className="pl-btn go sm" disabled={opening != null} onClick={() => collect(p.id)}>Open it</button>
              </li>
            ))}
          </ul>
        ) : <Says who="Pat">Nothing for you today! I’ll call you when a parcel comes in.</Says>}
      </Card>
      <Card title="Send a postcard ($1)">
        <div className="pl-row" role="radiogroup" aria-label="Postcard picture">
          {CARDS.map((c) => <button key={c.id} type="button" role="radio" aria-checked={card === c.id} className={'pl-chip' + (card === c.id ? ' on' : '')} onClick={() => setCard(c.id)}>{c.name}</button>)}
        </div>
        <label className="pl-field">To <select value={to} onChange={(e) => setTo(e.target.value)}>{FRIENDS.map((f) => <option key={f}>{f}</option>)}</select></label>
        <button type="button" className="pl-btn go" onClick={send}>Post it</button>
      </Card>
    </>
  );
}

/* ===================== the town hall ===================== */

const MAYOR = L('#A86F4C', '#9AA1AD', 0, '#1E1E24');
const CLERK = L('#F5D0B0', '#5A3A22', 3, '#3B6FB6');
/** Chef points the mayor's medal needs. */
export const MEDAL_REP = 80;
export function TownHall({ api }: { api: PlaceApi }) {
  const life = useLife();
  const [test, setTest] = useState<Question[] | null>(null);
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<'pass' | 'fail' | null>(null);
  const start = () => { setTest(testQuestions(Math.random)); setI(0); setRight(0); setPicked(null); setResult(null); api.sfx('tap'); };
  const answer = (k: number) => {
    if (!test || picked != null) return;
    setPicked(k);
    const ok = k === test[i].right;
    api.sfx(ok ? 'ding' : 'bump');
    const r = right + (ok ? 1 : 0);
    setTimeout(() => {
      if (i + 1 < test.length) { setI(i + 1); setRight(r); setPicked(null); return; }
      setTest(null);
      if (r === test.length) { updateLife((l) => ({ ...l, licence: true })); setResult('pass'); api.sfx('fanfare'); }
      else setResult('fail');
    }, 700);
  };
  const medal = () => {
    updateLife((l) => ({ ...l, medal: true }));
    api.gift({ kind: 'cash', n: 20 });
    api.sfx('cheer');
  };
  return (
    <>
      <Stage label="Inside the Town Hall: tall columns, flags, portraits of old mayors and the mayor's big desk" people={[{ look: CLERK, x: 20, size: 62, label: 'Clerk Jo' }, { look: MAYOR, x: 66, size: 70, label: 'Mayor Bella' }]}>
        <Room wall="#EEF2FA" floor="#C9B48F" tiles />
        {[40, 200, 520, 680].map((x) => <g key={x}><rect x={x} y="30" width="44" height="206" fill="#fff" stroke="#D4DBEA" strokeWidth="3" /><rect x={x - 8} y="22" width="60" height="12" fill="#D4DBEA" /></g>)}
        {[300, 400].map((x, k) => <g key={x}><rect x={x} y="50" width="70" height="86" rx="4" fill="#C98F4E" /><rect x={x + 8} y="58" width="54" height="70" fill={k ? '#B8D4F0' : '#F0D8B8'} /><circle cx={x + 35} cy="84" r="14" fill="#A86F4C" /></g>)}
        <rect x="470" y="180" width="200" height="56" rx="6" fill="#6B3A1E" />
        <rect x="460" y="170" width="220" height="14" rx="4" fill="#4A2614" />
        <path d="M740 40v120" stroke="#7D838F" strokeWidth="4" /><path d="M742 44h44v28h-44z" fill="#3B6FB6" /><circle cx="764" cy="58" r="8" fill="#FFD36E" />
      </Stage>
      <Card title="Driving licence">
        {life.licence ? (
          <div className="pl-licence"><div><strong>Slice Street driving licence</strong><p className="pl-note">You can buy new cars at Gear Up Garage.</p></div></div>
        ) : test ? (
          <div className="pl-quiz">
            <p className="pl-note">Question {i + 1} of {test.length}</p>
            <p className="pl-q">{test[i].q}</p>
            <div className="pl-answers">
              {test[i].a.map((a, k) => <button key={k} type="button" className={'pl-btn' + (picked === k ? (k === test[i].right ? ' right' : ' wrong') : '')} onClick={() => answer(k)} disabled={picked != null}>{a}</button>)}
            </div>
          </div>
        ) : (
          <>
            <Says who="Clerk Jo">{result === 'fail' ? 'Not quite! You need all three right. Have another go.' : result === 'pass' ? '' : 'You need a driving licence to buy a new car. Answer three questions about the road to get one.'}</Says>
            {result !== 'pass' && <button type="button" className="pl-btn go" onClick={start}>{result === 'fail' ? 'Try again' : 'Take the driving test'}</button>}
          </>
        )}
        {result === 'pass' && <p className="pl-big">You passed! Here’s your licence.</p>}
      </Card>
      <Card title="The mayor’s office">
        {life.medal ? <Says who="Mayor Bella">Our star chef! Your medal looks lovely on you.</Says>
          : api.rep >= MEDAL_REP ? (
            <>
              <Says who="Mayor Bella">Everyone in town is talking about your cooking! Please accept the town’s medal, and a $20 thank-you.</Says>
              <button type="button" className="pl-btn go" onClick={medal}>Accept the medal</button>
            </>
          ) : <Says who="Mayor Bella">Welcome to the Town Hall! Keep working hard. When you have {MEDAL_REP} chef points, come and see me (you have {api.rep}).</Says>}
      </Card>
    </>
  );
}

/* ===================== the office tower ===================== */

const FLOORS = ['Lobby', 'Accounts', 'Slice Street News', 'Lunch room', 'Pixel Pals Studio', 'Meeting rooms', 'Sunny Days Travel', 'Roof garden', 'Bright Spark Energy'];
export function Office({ api }: { api: PlaceApi }) {
  const life = useLife();
  const [floor, setFloor] = useState(0);
  const [riding, setRiding] = useState(false);
  const [signed, setSigned] = useState(false);
  const m = life.meeting;
  const go = (f: number) => {
    if (f === floor || riding) return;
    setRiding(true);
    api.sfx('whoosh');
    setTimeout(() => { setFloor(f); setRiding(false); api.sfx('ding'); }, 700);
  };
  const company = COMPANIES.find((c) => c.floor === floor);
  const sign = () => {
    if (!m) return;
    updateLife((l) => ({ ...l, meeting: null }));
    api.earn(m.pay);
    api.sfx('chaching');
    setSigned(true);
    api.say(`Signed! ${m.company} paid you ${fmt(m.pay)}.`);
  };
  const worker = (i: number): Person => ({ look: pick(() => ((i * 37 + floor * 13) % 100) / 100, [L('#F5D0B0', '#2B2118', 1, '#3B6FB6'), L('#7A4B2C', '#2B2118', 2, '#E08A1E'), L('#E8B48F', '#D9A441', 3, '#2F8F46'), L('#C68B5E', '#5A3A22', 0, '#8E4FA3')]), x: 18 + i * 22, size: 54, mood: 'ok' });
  return (
    <>
      <Stage label={`Floor ${floor}: ${FLOORS[floor]}`} people={floor === 0 ? [{ look: L('#A86F4C', '#2B2118', 3, '#2A8C88'), x: 30, size: 64, label: 'Receptionist' }] : floor === 7 ? [] : [0, 1, 2].map(worker)} className={riding ? 'riding' : ''}>
        <Room wall={floor === 7 ? '#BFE6FF' : '#F2F5F8'} floor={floor === 7 ? '#7BD394' : '#B9C2CC'} />
        <rect x="0" y="20" width="800" height="120" fill="#BFE6FF" opacity={floor === 7 ? 0 : 0.6} />
        {floor !== 7 && [0, 1, 2, 3, 4, 5, 6, 7].map((k) => <path key={k} d={`M${k * 100} 20v120`} stroke="#9AA1AD" strokeWidth="6" />)}
        {floor === 0 && <><rect x="140" y="170" width="260" height="66" rx="8" fill="#2A8C88" /><text x="270" y="210" textAnchor="middle" fill="#fff" fontSize="20" fontWeight="800">LIGHTHOUSE TOWER</text><rect x="620" y="60" width="120" height="176" fill="#C9CED6" stroke="#7D838F" strokeWidth="4" /><path d="M680 60v176" stroke="#7D838F" strokeWidth="3" /></>}
        {floor > 0 && floor !== 7 && floor !== 3 && [100, 300, 500].map((x) => <g key={x}><rect x={x} y="190" width="150" height="12" fill="#C98F4E" /><rect x={x + 40} y="150" width="60" height="40" rx="3" fill="#1E1E24" /><rect x={x + 44} y="154" width="52" height="30" fill="#7FC4F5" /></g>)}
        {floor === 3 && <><rect x="200" y="180" width="400" height="14" rx="6" fill="#C98F4E" /><circle cx="300" cy="170" r="14" fill="#FFD36E" /><circle cx="400" cy="170" r="14" fill="#E2412F" /><circle cx="500" cy="170" r="14" fill="#7FD394" /></>}
        {floor === 7 && <>{[120, 320, 560].map((x) => <g key={x}><circle cx={x} cy="190" r="40" fill="#2F8F46" /><rect x={x - 6} y="200" width="12" height="36" fill="#6B4320" /></g>)}<circle cx="700" cy="60" r="30" fill="#FFD36E" /></>}
        <text x="400" y="290" textAnchor="middle" fontSize="20" fontWeight="800" fill="#1E1E24" opacity=".55">{FLOORS[floor]}</text>
      </Stage>
      <Card title="The lift">
        <div className="pl-lift" role="group" aria-label="Lift buttons">
          {FLOORS.map((f, k) => <button key={k} type="button" className={'pl-floor' + (floor === k ? ' on' : '') + (m && m.floor === k ? ' call' : '')} aria-pressed={floor === k} aria-label={`Floor ${k}: ${f}`} onClick={() => go(k)}>{k === 0 ? 'G' : k}</button>)}
        </div>
        <p className="pl-note">{riding ? 'Going up… ding!' : `Floor ${floor === 0 ? 'G' : floor}: ${FLOORS[floor]}`}</p>
      </Card>
      {m && floor === m.floor && !signed && (
        <Card title={`Meeting with ${m.company}`} className="pl-meeting">
          <Says who={m.company}>Thanks for coming! We’d love to {m.what}. Just sign here and we’ll pay you {fmt(m.pay)}.</Says>
          <SignPad onSigned={sign} />
        </Card>
      )}
      {!m && !signed && floor > 0 && company && <Card><Says who={company.company}>Hello! We’re busy today, but we’ll call you if we need you.</Says></Card>}
      {m && floor !== m.floor && <Card><Says who="Receptionist">{m.company} is waiting for you on floor {m.floor}. Take the lift!</Says></Card>}
      {!m && floor === 0 && !signed && <Card><Says who="Receptionist">Welcome to Lighthouse Tower! Nobody’s expecting you today, but have a look round. The lift goes all the way up to the roof garden.</Says></Card>}
    </>
  );
}

/** Sign your name with your finger, then press Sign. */
function SignPad({ onSigned }: { onSigned: () => void }) {
  const [paths, setPaths] = useState<string[]>([]);
  const cur = useRef<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [len, setLen] = useState(0);
  const [typed, setTyped] = useState('');
  const at = (e: RPointerEvent) => { const r = svg.current!.getBoundingClientRect(); return `${Math.round(((e.clientX - r.left) / r.width) * 400)} ${Math.round(((e.clientY - r.top) / r.height) * 120)}`; };
  return (
    <div className="pl-sign-wrap">
      <svg ref={svg} className="pl-signpad" viewBox="0 0 400 120" role="img" aria-label="Signature box: draw your name"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); cur.current = 'M' + at(e); setPaths((p) => [...p, cur.current!]); }}
        onPointerMove={(e) => { if (!cur.current) return; cur.current += 'L' + at(e); setLen((n) => n + 1); setPaths((p) => [...p.slice(0, -1), cur.current!]); }}
        onPointerUp={() => { cur.current = null; }}>
        <path d="M20 96h360" stroke="#9AA1AD" strokeWidth="2" strokeDasharray="6 5" />
        <text x="20" y="114" fontSize="11" fill="#7D838F">Sign here</text>
        {paths.map((d, i) => <path key={i} d={d} stroke="#1E3A8A" strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />)}
      </svg>
      <label className="pl-field">Or type your name <input value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={30} autoComplete="off" /></label>
      <div className="pl-row">
        <button type="button" className="pl-btn sm" onClick={() => { setPaths([]); setLen(0); setTyped(''); }}>Clear</button>
        <button type="button" className="pl-btn go" disabled={len < 8 && typed.trim().length < 2} onClick={onSigned}>Sign the contract</button>
      </div>
    </div>
  );
}
