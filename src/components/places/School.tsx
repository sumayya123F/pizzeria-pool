// Slice Street School. Pick your class (your classroom, your teacher; friends in the same class sit with you), then
// you're at your own desk: look round the room, open your bag and take things out, choose a lesson or a class game
// from the timetable, and at lunchtime eat what you cooked at home. School starts at 8:30 town time: get there on
// time for a sticker. The lessons are game/school.ts, the games game/classGames.ts, the day game/schoolDay.ts.

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { FIRST_STAR_REP, LESSON_LEN, SUBJECTS, SUBJECT_BY, afterLesson, grade, lesson, lessonPay, type Question, type Subject } from '../../game/school';
import { BAG, CLASSES, CLASS_BY, LUNCH, ON_TIME_PAY, arrival, isClass, mmss, msToBell, schoolTime, townDay, type BagId, type ClassId } from '../../game/schoolDay';
import { CLASS_GAMES, GAME_BY, type GameId } from '../../game/classGames';
import { RECIPE_BY } from '../../game/recipes';
import { BOOKS } from '../../game/books';
import { townHour, clockLabel } from '../../game/clock';
import { TOWN_EVENTS, isOn } from '../../game/today';
import { fmt } from '../../lib/svg';
import { lsGet, lsSet } from '../../lib/storage';
import { getSchool, saveSchool, useSchool } from '../../state/school';
import { didDeed } from '../../state/today';
import { eatLunch, useLunch } from '../../state/lunch';
import { BOOKS_KEY, loadShelf } from '../../state/books';
import { useClass } from '../../state/classGames';
import { webglAvailable } from '../drive/worldStyle';
import { useWalkPresence } from '../walk/walkUi';
import { town } from '../../mp/town';
import type { PlaceApi } from './Civic';
import { Card, L, Room, Says, Stage } from './kit';
import { SportsDay } from './SportsDay';
import type { ClassroomScene, DeskThing } from './school/classroom3d';

const SpeedMaths = lazy(() => import('./school/SpeedMaths').then((m) => ({ default: m.SpeedMaths })));
const ArtClass = lazy(() => import('./school/ArtClass').then((m) => ({ default: m.ArtClass })));
const SpellingBee = lazy(() => import('./school/SpellingBee').then((m) => ({ default: m.SpellingBee })));
const MemoryMatch = lazy(() => import('./school/MemoryMatch').then((m) => ({ default: m.MemoryMatch })));
const MusicClass = lazy(() => import('./school/MusicClass').then((m) => ({ default: m.MusicClass })));

const TEACHER_LOOK: Record<ClassId, ReturnType<typeof L>> = {
  sunflowers: L('#7A4B2C', '#2B2118', 3, '#2F6FD6'),
  dolphins: L('#5C3A24', '#1E1E24', 2, '#2F8F46'),
  rockets: L('#E8B48C', '#6B3A1E', 3, '#E0812B'),
  foxes: L('#A86B45', '#1E1E24', 0, '#FFFFFF'),
};
const KIDS = [
  L('#F2CBA8', '#B5652E', 1, '#E8304A'), L('#8D5A3B', '#1E1E24', 0, '#3BA7C9'), L('#FFE0C4', '#F2C230', 3, '#5AAE5E'),
  L('#C68B5E', '#2B2118', 2, '#F28C1E'), L('#E8B48C', '#6B3A1E', 0, '#7D3F98'), L('#5C3A24', '#1E1E24', 3, '#F2C230'),
  L('#FFE0C4', '#B5652E', 0, '#3B6FB6'), L('#A86B45', '#2B2118', 1, '#D94F9C'),
];
/** School dinners, if your lunchbox is empty. */
const CANTEEN = [
  { emoji: '🍝', name: 'Pasta bake', price: 2 },
  { emoji: '🥪', name: 'Cheese sandwich', price: 1.5 },
  { emoji: '🍲', name: 'Vegetable soup', price: 1.5 },
];

export const CLASS_KEY = 'pp-school-class';
interface MyClass { cls: ClassId | null; sticker: number }
function loadMyClass(): MyClass {
  try { const o = JSON.parse(lsGet(CLASS_KEY) ?? ''); return { cls: isClass(o?.cls) ? o.cls : null, sticker: Number(o?.sticker) || 0 }; } catch { return { cls: null, sticker: 0 }; }
}
const saveMyClass = (c: MyClass) => lsSet(CLASS_KEY, JSON.stringify(c));

type Lesson = { subject: Subject; qs: Question[]; i: number; right: number; picked: string | null; done: boolean };
type Panel = 'timetable' | 'bag' | 'lunch';
type Eating = { emoji: string; name: string; left: number; from: number | null };

export function School({ api }: { api: PlaceApi }) {
  const card = useSchool();
  const games = useClass();
  const box = useLunch();
  const [mine, setMine] = useState(loadMyClass);
  const [choosing, setChoosing] = useState(() => !loadMyClass().cls);
  const [les, setLes] = useState<Lesson | null>(null);
  const [game, setGame] = useState<GameId | null>(null);
  const [field, setField] = useState(false);
  const [panel, setPanel] = useState<Panel>('timetable');
  const [onDesk, setOnDesk] = useState<BagId[]>([]);
  const [reading, setReading] = useState<string | null>(null);
  const [eating, setEating] = useState<Eating | null>(null);
  const [msg, setMsg] = useState('');
  const [hello, setHello] = useState('');
  const sports = isOn('sports');
  const cls = mine.cls ? CLASS_BY[mine.cls] : null;
  const hour = townHour();
  const when = schoolTime(hour);
  const scene = useRef<ClassroomScene | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [has3d] = useState(() => webglAvailable());
  const shelf = useMemo(() => loadShelf(lsGet(BOOKS_KEY)), []);
  const myBooks = BOOKS.filter((b) => shelf.owned.includes(b.id));
  const presence = useWalkPresence();

  // the bell: on time for school? (once a town day)
  useEffect(() => {
    if (!cls) return;
    const a = arrival(townHour());
    const day = townDay();
    if ((a === 'ontime' || a === 'early') && mine.sticker !== day) {
      const next = { ...mine, sticker: day };
      setMine(next); saveMyClass(next);
      api.earn(ON_TIME_PAY);
      api.sfx('bell');
      setHello(`⏰ You’re on time for school! ${cls.teacher} gives you a sticker and ${fmt(ON_TIME_PAY)}.`);
    } else if (a === 'late') setHello(`🏃 You’re late! ${cls.teacher}: “Quickly, sit down please. School starts at 8:30.”`);
    else if (a === 'closed') setHello(`🌙 School’s finished for the day (it’s ${clockLabel(townHour())} in town), but the classroom’s open for you. The next bell is in ${mmss(msToBell())}.`);
    else setHello(`${cls.emoji} Good morning, ${cls.name}!`);
  }, [cls?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // be in town while you're at school, so friends in your class can see you
  useEffect(() => town().hold(), []);

  // the 3D classroom, from your chair
  useEffect(() => {
    if (!cls || choosing || !has3d || field || !canvas.current) return;
    let dead = false;
    let sc: ClassroomScene | null = null;
    void import('./school/classroom3d').then(({ createClassroom }) => {
      if (dead || !canvas.current) return;
      sc = createClassroom(canvas.current, {
        cls, teacher: TEACHER_LOOK[cls.id], kids: KIDS,
        reduced: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
        lowPower: matchMedia?.('(pointer: coarse)').matches ?? false,
        onBag: () => { setPanel('bag'); api.sfx('whoosh'); },
        onDesk: () => setPanel(eating ? 'lunch' : 'bag'),
      });
      scene.current = sc;
      const ro = new ResizeObserver(() => sc?.resize());
      ro.observe(canvas.current);
      (sc as ClassroomScene & { ro?: ResizeObserver }).ro = ro;
    });
    return () => { dead = true; (sc as (ClassroomScene & { ro?: ResizeObserver }) | null)?.ro?.disconnect(); sc?.dispose(); scene.current = null; };
  }, [cls?.id, choosing, has3d, field]); // eslint-disable-line react-hooks/exhaustive-deps

  // friends in the same class: they sit in the empty seats
  const friendSig = useRef('');
  useEffect(() => {
    if (!cls || choosing) return;
    const where = `school:${cls.id}`;
    const tick = () => {
      presence.report(where, { x: 0, z: 0, yaw: 0, moving: false });
      const ppl = presence.people(where);
      const sig = ppl.map((p) => p.id).sort().join(',');
      if (sig !== friendSig.current && scene.current) { friendSig.current = sig; scene.current.setFriends(ppl.map((p) => ({ seat: -1, name: p.name, look: p.look }))); }
    };
    tick();
    const iv = setInterval(tick, 1500);
    return () => { clearInterval(iv); presence.report(null, { x: 0, z: 0, yaw: 0, moving: false }); friendSig.current = ''; };
  }, [cls?.id, choosing]); // eslint-disable-line react-hooks/exhaustive-deps
  const friendsHere = cls ? presence.people(`school:${cls.id}`) : [];

  // what's on your desk
  useEffect(() => {
    const things: DeskThing[] = onDesk.map((k) => ({ kind: k }));
    if (reading) things.push({ kind: 'reading', colour: BOOKS.find((b) => b.id === reading)?.cover });
    scene.current?.setDesk(things);
  }, [onDesk, reading, scene.current]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { scene.current?.setLunch(eating ? eating.emoji : null, eating ? eating.left : 1); }, [eating, scene.current]); // eslint-disable-line react-hooks/exhaustive-deps

  // the whiteboard follows what you're doing
  const q = les && !les.done ? les.qs[les.i] : null;
  useEffect(() => {
    const sc = scene.current;
    if (!sc || !cls) return;
    if (q && les) sc.setBoard([`${SUBJECT_BY[les.subject].emoji} ${SUBJECT_BY[les.subject].name}: question ${les.i + 1}`, ...wrap(q.text, 42)]);
    else if (les?.done) sc.setBoard([`${SUBJECT_BY[les.subject].name}: ${les.right} / ${LESSON_LEN} ${grade(les.right).emoji}`, grade(les.right).label]);
    else if (game) sc.setBoard([`${GAME_BY[game].emoji} ${GAME_BY[game].name}`, GAME_BY[game].blurb]);
    else if (eating) sc.setBoard(['🍱 Lunch time!', 'Enjoy your lunch!']);
    else sc.setBoard([`${cls.emoji} ${cls.name}`, `Today: ${new Date().toLocaleDateString(undefined, { weekday: 'long' })}`, 'Pick a lesson on the timetable']);
    sc.setAsking(!!q && !les?.picked);
  });

  const pick = (id: ClassId) => {
    const next = { ...mine, cls: id };
    setMine(next); saveMyClass(next);
    setChoosing(false);
    api.sfx('bell');
  };

  const startLesson = (subject: Subject) => {
    api.sfx('bell');
    setMsg(''); setGame(null);
    setLes({ subject, qs: lesson(subject, Math.random), i: 0, right: 0, picked: null, done: false });
    scene.current?.lookAt('board');
  };
  const answer = (c: string) => {
    if (!les || les.picked) return;
    const ok = c === les.qs[les.i].answer;
    api.sfx(ok ? 'ding' : 'aww');
    setLes({ ...les, picked: c, right: les.right + (ok ? 1 : 0) });
  };
  const next = () => {
    if (!les) return;
    if (les.i + 1 < les.qs.length) { setLes({ ...les, i: les.i + 1, picked: null }); return; }
    const { save, firstStar } = afterLesson(getSchool(), les.subject, les.right);
    didDeed({ kind: 'lesson', right: les.right });
    saveSchool(save);
    const pay = lessonPay(les.right);
    api.earn(pay);
    if (firstStar) api.gift({ kind: 'rep', n: FIRST_STAR_REP });
    api.sfx(les.right >= LESSON_LEN ? 'fanfare' : 'chaching');
    const g = grade(les.right);
    setMsg(`${g.emoji} ${g.label.replace(/!$/, '')}! ${les.right} out of ${LESSON_LEN} in ${SUBJECT_BY[les.subject].name}. You earned ${fmt(pay)} pocket money${firstStar ? ` and ${FIRST_STAR_REP} chef points for your first gold star in ${SUBJECT_BY[les.subject].name}` : ''}!`);
    api.say(`${les.right} out of ${LESSON_LEN}. You earned ${fmt(pay)}.`);
    setLes({ ...les, done: true });
  };
  const playGame = (id: GameId) => { api.sfx('bell'); setLes(null); setMsg(''); setGame(id); if (id === 'art' || id === 'memory') scene.current?.lookAt('desk'); };

  const toggleDesk = (id: BagId) => {
    api.sfx('plop');
    setOnDesk((d) => (d.includes(id) ? d.filter((x) => x !== id) : [...d, id]));
    scene.current?.lookAt('desk');
  };

  // lunch: three bites, then it's gone
  const startEating = (e: Omit<Eating, 'left'>) => {
    if (eating) return;
    setEating({ ...e, left: 1 });
    if (!onDesk.includes('lunchbox')) setOnDesk((d) => [...d, 'lunchbox']);
    scene.current?.lookAt('desk');
    api.sfx('plop');
  };
  const bite = () => {
    if (!eating) return;
    api.sfx('chop');
    const left = Math.max(0, eating.left - 1 / 3);
    if (left > 0.01) { setEating({ ...eating, left }); return; }
    if (eating.from !== null) eatLunch(eating.from);
    const home = eating.from !== null;
    if (home) api.gift({ kind: 'rep', n: 1 });
    api.sfx('cheer');
    setMsg(home ? `😋 Yum! You ate your ${eating.name.toLowerCase()}. Your friends at the table want the recipe! +1 chef point for cooking it yourself.` : `😋 Yum! That ${eating.name.toLowerCase()} was lovely.`);
    api.say(`You ate your ${eating.name}.`);
    setEating({ ...eating, left: 0 });
    setTimeout(() => setEating(null), 1500);
  };
  const buyDinner = (d: (typeof CANTEEN)[number]) => {
    if (!api.spend(d.price, d.name.toLowerCase())) { setMsg(`You need ${fmt(d.price)} for the ${d.name.toLowerCase()}.`); return; }
    startEating({ emoji: d.emoji, name: d.name, from: null });
  };

  /* ---------- choosing your class ---------- */
  if (choosing || !cls) {
    return (
      <>
        <Stage label="The school hall: the head teacher, Mrs Adeyemi, welcomes you" people={[{ look: TEACHER_LOOK.sunflowers, x: 18, size: 66, label: 'Mrs Adeyemi' }, ...KIDS.slice(0, 3).map((k, i) => ({ look: k, x: 52 + i * 15, size: 46, mood: 'happy' as const, bottom: 2 }))]}>
          <ClassroomSvg board="Welcome!" />
        </Stage>
        <Card title="🏫 Choose your class" className="sc-classes">
          <Says who="Mrs Adeyemi">Welcome to Slice Street School! Which class would you like to be in? Friends who pick the same class sit with you.</Says>
          <ul className="sc-subjects">
            {CLASSES.map((c) => (
              <li key={c.id}>
                <button type="button" className={'sc-subject' + (mine.cls === c.id ? ' on' : '')} onClick={() => pick(c.id)} style={{ background: c.wall, borderColor: c.trim }}>
                  <span className="sc-subject-e" aria-hidden="true">{c.emoji}</span>
                  <strong>{c.name}</strong>
                  <small>{c.blurb}</small>
                  <span className="sc-subject-t">Teacher: {c.teacher}</span>
                  {mine.cls === c.id && <span className="sc-stars">Your class</span>}
                </button>
              </li>
            ))}
          </ul>
          {mine.cls && <div className="pl-row"><button type="button" className="pl-btn" onClick={() => setChoosing(false)}>Keep my class</button></div>}
        </Card>
      </>
    );
  }

  if (field) return <><Stage label="Sports day on the school field" people={[{ look: TEACHER_LOOK.dolphins, x: 12, size: 66, label: 'Mr Okafor' }, ...KIDS.slice(0, 3).map((k, i) => ({ look: k, x: 46 + i * 15, size: 46, mood: 'happy' as const, bottom: 2 }))]}><Field /></Stage><SportsDay api={api} onBack={() => setField(false)} /></>;

  const lunchTime = when === 'lunch';
  const GameView = game === 'maths' ? SpeedMaths : game === 'art' ? ArtClass : game === 'spell' ? SpellingBee : game === 'memory' ? MemoryMatch : game === 'music' ? MusicClass : null;

  return (
    <>
      <div className="sc-room" style={{ ['--sc-trim' as string]: cls.trim }}>
        {has3d ? <canvas ref={canvas} className="sc-3d" aria-label={`Your classroom, ${cls.name}, from your chair: your desk in front of you, your bag on the floor, ${cls.teacher} at the whiteboard. Drag to look round.`} /> : (
          <Stage label={`The ${cls.name} classroom`} people={[{ look: TEACHER_LOOK[cls.id], x: 14, size: 66, label: cls.teacher }, ...KIDS.slice(0, 3).map((k, i) => ({ look: k, x: 52 + i * 15, size: 46, mood: 'happy' as const, bottom: 2 }))]}>
            <ClassroomSvg board={les && !les.done ? SUBJECT_BY[les.subject].board : cls.emoji + ' ' + cls.name} />
          </Stage>
        )}
        <div className="sc-hud">
          <span className="sc-chip">{cls.emoji} {cls.name} · {cls.teacher}</span>
          <span className="sc-chip">🕒 {clockLabel(hour)}{lunchTime ? ' · 🔔 Lunch time!' : when === 'after' || when === 'before' ? ' · no lessons now' : ''}</span>
          {friendsHere.length > 0 && <span className="sc-chip">👫 {friendsHere.map((f) => f.name).join(', ')} {friendsHere.length === 1 ? 'is' : 'are'} in class</span>}
        </div>
        <div className="sc-tools" role="toolbar" aria-label="At your desk">
          <button type="button" className={panel === 'bag' ? 'on' : ''} onClick={() => { setPanel('bag'); scene.current?.lookAt('bag'); api.sfx('whoosh'); }}>🎒 My bag</button>
          <button type="button" className={panel === 'timetable' ? 'on' : ''} onClick={() => { setPanel('timetable'); scene.current?.lookAt('board'); }}>📅 Timetable</button>
          <button type="button" className={panel === 'lunch' ? 'on' : ''} onClick={() => { setPanel('lunch'); scene.current?.lookAt('desk'); }}>🍱 Lunch{lunchTime ? ' 🔔' : ''}</button>
        </div>
      </div>

      {hello && !les && !game && <Card><p className="sc-msg" role="status">{hello}</p></Card>}

      {/* a lesson: the question's on the board; the answers here */}
      {les && !les.done && q && (
        <Card title={`${SUBJECT_BY[les.subject].emoji} ${SUBJECT_BY[les.subject].name}: question ${les.i + 1} of ${les.qs.length}`} className="sc-lesson">
          <div className="sc-progress" aria-hidden="true">{les.qs.map((_, k) => <span key={k} className={k < les.i ? 'sc-p-done' : k === les.i ? 'sc-p-now' : ''} />)}</div>
          <Says who={cls.teacher}>{q.text}</Says>
          <ul className="sc-choices">
            {q.choices.map((c) => {
              const state = !les.picked ? '' : c === q.answer ? ' right' : c === les.picked ? ' wrong' : ' dim';
              return <li key={c}><button type="button" className={'sc-choice' + state} disabled={!!les.picked} onClick={() => answer(c)}>✋ {c}</button></li>;
            })}
          </ul>
          {les.picked && <p className={'sc-said' + (les.picked === q.answer ? ' good' : ' bad')} role="status">{les.picked === q.answer ? '✅ That’s right! ' : `❌ Not quite: it’s ${q.answer}. `}{q.why}</p>}
          <div className="pl-row">
            {les.picked && <button type="button" className="pl-btn go" onClick={next} autoFocus>{les.i + 1 < les.qs.length ? 'Next question ▶' : 'Finish the lesson'}</button>}
            <button type="button" className="pl-btn" onClick={() => setLes(null)}>Leave the lesson</button>
          </div>
        </Card>
      )}
      {les?.done && (
        <Card title={`${grade(les.right).emoji} ${grade(les.right).label}`} className="sc-end">
          <p className="sc-big">{les.right} out of {LESSON_LEN} in {SUBJECT_BY[les.subject].name}</p>
          <p className="sc-msg" role="status">{msg}</p>
          <div className="pl-row">
            <button type="button" className="pl-btn go" onClick={() => startLesson(les.subject)}>{SUBJECT_BY[les.subject].emoji} Another {SUBJECT_BY[les.subject].name} lesson</button>
            <button type="button" className="pl-btn" onClick={() => setLes(null)}>Back to the timetable</button>
          </div>
        </Card>
      )}

      {/* a class game */}
      {GameView && !les && (
        <Suspense fallback={<Card><p className="pl-note">Getting the game out…</p></Card>}>
          <GameView api={api} teacher={cls.teacher} onBack={() => { setGame(null); scene.current?.lookAt('board'); }} />
        </Suspense>
      )}

      {!les && !game && panel === 'bag' && (
        <Card title="🎒 Your school bag" className="sc-bag">
          <p className="pl-note">Take things out and they go on your desk. Tap your bag on the floor to open it, any time.</p>
          <ul className="sc-bag-list">
            {BAG.map((b) => (
              <li key={b.id}>
                <span className="sc-bag-e" aria-hidden="true">{b.emoji}</span>
                <span><strong>{b.name}</strong><small>{b.id === 'lunchbox' ? (box.length ? `Inside: ${box.map((id) => RECIPE_BY[id]?.emoji + ' ' + RECIPE_BY[id]?.name).join(', ')}` : 'Empty! Cook something at home and a portion goes in.') : b.blurb}</small></span>
                <button type="button" className="pl-btn" aria-pressed={onDesk.includes(b.id)} onClick={() => toggleDesk(b.id)}>{onDesk.includes(b.id) ? 'Put it away' : 'Take it out'}</button>
              </li>
            ))}
            {myBooks.map((b) => (
              <li key={b.id}>
                <span className="sc-bag-e" aria-hidden="true">{b.emoji}</span>
                <span><strong>{b.title}</strong><small>Your book from the library, by {b.author}.</small></span>
                <button type="button" className="pl-btn" aria-pressed={reading === b.id} onClick={() => { api.sfx('plop'); setReading(reading === b.id ? null : b.id); scene.current?.lookAt('desk'); }}>{reading === b.id ? 'Put it away' : 'Take it out'}</button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!les && !game && panel === 'lunch' && (
        <Card title="🍱 Lunch" className="sc-lunch">
          {eating ? (
            <>
              <p className="sc-big" aria-live="polite"><span aria-hidden="true">{eating.emoji}</span> {eating.left > 0 ? eating.name : 'All gone!'}</p>
              <div className="sc-progress" aria-hidden="true">{[0, 1, 2].map((k) => <span key={k} className={(1 - eating.left) * 3 > k + 0.01 ? 'sc-p-done' : ''} />)}</div>
              {eating.left > 0 && <button type="button" className="pl-btn go sc-bite" onClick={bite}>😋 Take a bite</button>}
            </>
          ) : (
            <>
              <Says who={cls.teacher}>{lunchTime ? 'Lunch time! Get your lunchbox out.' : `Lunch is at ${clockLabel(LUNCH[0])}, but you can have a snack now if you’re hungry.`}</Says>
              {box.length ? (
                <ul className="sc-bag-list">
                  {box.map((id, i) => (
                    <li key={id + i}>
                      <span className="sc-bag-e" aria-hidden="true">{RECIPE_BY[id].emoji}</span>
                      <span><strong>{RECIPE_BY[id].name}</strong><small>You cooked this at home.</small></span>
                      <button type="button" className="pl-btn go" onClick={() => startEating({ emoji: RECIPE_BY[id].emoji, name: RECIPE_BY[id].name, from: i })}>🍴 Eat it</button>
                    </li>
                  ))}
                </ul>
              ) : <p className="pl-note">Your lunchbox is empty. Cook something at home (the recipe book in your kitchen) and a portion goes in for school. Or have a school dinner:</p>}
              <ul className="sc-bag-list">
                {CANTEEN.map((d) => (
                  <li key={d.name}>
                    <span className="sc-bag-e" aria-hidden="true">{d.emoji}</span>
                    <span><strong>{d.name}</strong><small>School dinner from the canteen</small></span>
                    <button type="button" className="pl-btn" onClick={() => buyDinner(d)}>{fmt(d.price)}</button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {msg && !eating && <p className="sc-msg" role="status">{msg}</p>}
        </Card>
      )}

      {!les && !game && panel === 'timetable' && (
        <>
          {sports && (
            <Card className="sd-banner">
              <p><strong>🏅 It’s sports day!</strong> Race in the sprint and the egg-and-spoon out on the field. Medals and pocket money!</p>
              <button type="button" className="pl-btn go" onClick={() => { api.sfx('bell'); setField(true); }}>🏃 Go out to the field</button>
            </Card>
          )}
          <Card title="📅 Lessons" className="sc-timetable">
            <p className="pl-note">The teacher writes the questions on the board. Every right answer earns pocket money; all five right is a gold star.</p>
            <ul className="sc-subjects">
              {SUBJECTS.map((s) => (
                <li key={s.id}>
                  <button type="button" className="sc-subject" onClick={() => startLesson(s.id)}>
                    <span className="sc-subject-e" aria-hidden="true">{s.emoji}</span>
                    <strong>{s.name}</strong>
                    <small>{s.blurb}</small>
                    <span className="sc-stars" aria-label={`${card.stars[s.id] ?? 0} gold stars`}>{(card.stars[s.id] ?? 0) > 0 ? `🌟 × ${card.stars[s.id]}` : 'No stars yet'}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="🎲 Class games" className="sc-timetable">
            <ul className="sc-subjects">
              {CLASS_GAMES.map((g) => (
                <li key={g.id}>
                  <button type="button" className="sc-subject" onClick={() => playGame(g.id)}>
                    <span className="sc-subject-e" aria-hidden="true">{g.emoji}</span>
                    <strong>{g.name}</strong>
                    <small>{g.blurb}</small>
                    <span className="sc-stars">{bestText(g.id, games.best[g.id])}</span>
                  </button>
                </li>
              ))}
            </ul>
            {!sports && <p className="pl-note">{TOWN_EVENTS.sports.emoji} Sports day is on {TOWN_EVENTS.sports.when}.</p>}
          </Card>
          <Card title="Your report card" className="sc-report">
            <table>
              <thead><tr><th scope="col">Subject</th><th scope="col">Best</th><th scope="col">Gold stars</th></tr></thead>
              <tbody>
                {SUBJECTS.map((s) => (
                  <tr key={s.id}>
                    <th scope="row"><span aria-hidden="true">{s.emoji}</span> {s.name}</th>
                    <td>{card.best[s.id] !== undefined ? `${card.best[s.id]} / ${LESSON_LEN}` : '–'}</td>
                    <td>{'🌟'.repeat(Math.min(5, card.stars[s.id] ?? 0)) || '–'}{(card.stars[s.id] ?? 0) > 5 ? ` +${(card.stars[s.id] ?? 0) - 5}` : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="pl-note">Lessons so far: {card.lessons} · Class games played: {games.played}</p>
            <div className="pl-row"><button type="button" className="pl-btn" onClick={() => setChoosing(true)}>🔀 Change class</button></div>
          </Card>
        </>
      )}
    </>
  );
}

function bestText(id: GameId, b: number | undefined): string {
  if (b === undefined) return 'Not played yet';
  return id === 'maths' ? `Best: ${b} sums` : id === 'spell' ? `Best: ${b} words` : id === 'memory' ? `Best: ${b} goes` : id === 'music' ? `Best: ${b} notes` : `Best: ${'⭐'.repeat(b)}`;
}
/** Split a question into board lines. */
function wrap(text: string, n: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(' ')) {
    if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; } else line += ' ' + w;
  }
  if (line.trim()) out.push(line.trim());
  return out.slice(0, 3);
}

/** The school field on sports day: bunting, a track and the finish tape. */
function Field() {
  return (
    <>
      <rect width="800" height="320" fill="#BFE3F2" />
      <rect y="170" width="800" height="150" fill="#6CBF5E" />
      {[0, 1, 2, 3].map((i) => <rect key={i} x="0" y={210 + i * 26} width="800" height="22" fill="#D9643A" />)}
      {[0, 1, 2, 3].map((i) => <line key={i} x1="0" x2="800" y1={232 + i * 26} y2={232 + i * 26} stroke="#fff" strokeWidth="3" />)}
      <rect x="700" y="200" width="8" height="120" fill="#fff" />
      <path d="M0 40 Q200 90 400 40 T800 40" stroke="#7A4A2E" strokeWidth="2" fill="none" />
      {Array.from({ length: 16 }, (_, i) => {
        const x = 25 + i * 50, y = 40 + Math.sin((x / 400) * Math.PI) * 24;
        return <path key={i} d={`M${x - 12} ${y}h24l-12 20z`} fill={['#E8304A', '#F2C230', '#3B6FB6', '#5AAE5E'][i % 4]} />;
      })}
      <circle cx="680" cy="100" r="30" fill="#FFD447" />
    </>
  );
}

/** The classroom: a blackboard, windows, desks, a globe and the alphabet along the wall. */
function ClassroomSvg({ board }: { board: string }) {
  return (
    <>
      <Room wall="#FFF4DE" floor="#C9A27A" />
      {/* the alphabet along the top */}
      {'ABCDEFGHIJKLM'.split('').map((ch, i) => (
        <g key={ch} transform={`translate(${30 + i * 58} 8)`}>
          <rect width="46" height="34" rx="6" fill={['#E8304A', '#F28C1E', '#F2C230', '#5AAE5E', '#3B6FB6', '#7D3F98'][i % 6]} />
          <text x="23" y="25" textAnchor="middle" fontSize="20" fontWeight="800" fill="#FFFFFF" fontFamily="Fredoka, sans-serif">{ch}</text>
        </g>
      ))}
      {/* the blackboard */}
      <rect x="230" y="56" width="340" height="150" rx="6" fill="#8B5A2B" />
      <rect x="240" y="64" width="320" height="134" rx="4" fill="#2F4A3A" />
      <text x="400" y="142" textAnchor="middle" fontSize="34" fill="#F4F4F4" fontFamily="'Comic Sans MS', 'Fredoka', sans-serif" opacity=".92">{board}</text>
      <rect x="250" y="198" width="300" height="8" fill="#8B5A2B" />
      <rect x="470" y="190" width="24" height="8" rx="2" fill="#FFFFFF" />
      {/* a window each side */}
      {[60, 640].map((x) => (
        <g key={x}><rect x={x} y="70" width="110" height="110" rx="6" fill="#BFE3F2" stroke="#FFFFFF" strokeWidth="8" /><path d={`M${x + 55} 70v110M${x} 125h110`} stroke="#FFFFFF" strokeWidth="5" /></g>
      ))}
      {/* the globe on a cupboard */}
      <rect x="610" y="196" width="80" height="40" rx="4" fill="#B07A45" />
      <circle cx="650" cy="174" r="22" fill="#3B6FB6" /><path d="M636 164q8 6 4 14t10 8M656 156q8 10 2 18" stroke="#5AAE5E" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M650 196v-6" stroke="#2B2118" strokeWidth="4" />
      {/* desks */}
      {[300, 420, 540].map((x) => (
        <g key={x}><rect x={x - 46} y="262" width="92" height="12" rx="3" fill="#D9A066" /><rect x={x - 40} y="274" width="8" height="40" fill="#8B5A2B" /><rect x={x + 32} y="274" width="8" height="40" fill="#8B5A2B" /><rect x={x - 22} y="252" width="30" height="10" rx="2" fill="#FFFFFF" /></g>
      ))}
    </>
  );
}
