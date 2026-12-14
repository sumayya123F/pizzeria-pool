// Slice Street School: pick a lesson (maths, our town, spelling, science), answer five questions, and earn a little
// pocket money and gold stars on your report card. The lessons are game/school.ts.

import { didDeed } from '../../state/today';
import { useState } from 'react';
import { FIRST_STAR_REP, LESSON_LEN, SUBJECTS, SUBJECT_BY, afterLesson, grade, lesson, lessonPay, type Question, type Subject } from '../../game/school';
import { fmt } from '../../lib/svg';
import { getSchool, saveSchool, useSchool } from '../../state/school';
import type { PlaceApi } from './Civic';
import { Card, L, Room, Says, Stage, type Person } from './kit';
import { SportsDay } from './SportsDay';
import { TOWN_EVENTS, isOn } from '../../game/today';

const HEAD = L('#7A4B2C', '#2B2118', 3, '#2F6FD6');
const TEACHERS: Record<Subject, ReturnType<typeof L>> = {
  maths: L('#5C3A24', '#1E1E24', 2, '#2F8F46'),
  town: L('#E8B48C', '#6B3A1E', 3, '#E0812B'),
  spelling: L('#FFE0C4', '#F2C230', 1, '#7D3F98'),
  science: L('#A86B45', '#1E1E24', 0, '#FFFFFF'),
};
const KIDS = [L('#F2CBA8', '#B5652E', 1, '#E8304A'), L('#8D5A3B', '#1E1E24', 0, '#3BA7C9'), L('#FFE0C4', '#F2C230', 3, '#5AAE5E')];

type Lesson = { subject: Subject; qs: Question[]; i: number; right: number; picked: string | null; done: boolean };

export function School({ api }: { api: PlaceApi }) {
  const card = useSchool();
  const [les, setLes] = useState<Lesson | null>(null);
  const [msg, setMsg] = useState('');
  const [field, setField] = useState(false);
  const sports = isOn('sports');

  const start = (subject: Subject) => {
    api.sfx('bell');
    setMsg('');
    setLes({ subject, qs: lesson(subject, Math.random), i: 0, right: 0, picked: null, done: false });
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
    // the end of the lesson: pocket money, and a gold star for all five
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

  const subj = les ? SUBJECT_BY[les.subject] : null;
  const people: Person[] = field
    ? [{ look: L('#5C3A24', '#1E1E24', 0, '#E8304A'), x: 12, size: 66, label: 'Mr Okafor' }, ...KIDS.map((k, i) => ({ look: k, x: 46 + i * 15, size: 46, mood: 'happy' as const, bottom: 2 })), { look: L('#F2CBA8', '#6B3A1E', 1, '#E0812B'), x: 92, size: 48, label: 'You', bottom: 2 }]
    : les
    ? [{ look: TEACHERS[les.subject], x: 12, size: 66, label: subj!.teacher }, ...KIDS.map((k, i) => ({ look: k, x: 46 + i * 15, size: 46, mood: (les.picked ? (les.picked === les.qs[les.i].answer ? 'happy' : 'ok') : 'waiting') as Person['mood'], bottom: 2 })), { look: L('#F2CBA8', '#6B3A1E', 1, '#E0812B'), x: 92, size: 48, label: 'You', bottom: 2 }]
    : [{ look: HEAD, x: 14, size: 66, label: 'Mrs Adeyemi' }, ...KIDS.map((k, i) => ({ look: k, x: 52 + i * 15, size: 46, mood: 'happy' as const, bottom: 2 }))];

  return (
    <>
      <Stage label={field ? 'Sports day on the school field: a running track, bunting and your classmates on the start line' : les ? `The ${subj!.name} classroom: ${subj!.teacher} at the blackboard and the class at their desks` : 'Inside Slice Street School: a bright classroom with a blackboard, desks, a globe and the head teacher'} people={people}>
        {field ? <Field /> : <Classroom board={les ? (les.done ? `${les.right} / ${LESSON_LEN} ${grade(les.right).emoji}` : subj!.board) : 'Welcome!'} />}
      </Stage>

      {field && <SportsDay api={api} onBack={() => setField(false)} />}

      {!les && !field && sports && (
        <Card className="sd-banner">
          <p><strong>🏅 It’s sports day!</strong> Race in the sprint and the egg-and-spoon out on the field. Medals and pocket money!</p>
          <button type="button" className="pl-btn go" onClick={() => { api.sfx('bell'); setField(true); }}>🏃 Go out to the field</button>
        </Card>
      )}

      {!les && !field && (
        <Card>
          <Says who="Mrs Adeyemi">Welcome to Slice Street School! Pick a lesson and sit down. Every right answer earns pocket money, and get all five right for a gold star on your report card.</Says>
          {msg && <p className="sc-msg" role="status">{msg}</p>}
          {!sports && <p className="pl-note">{TOWN_EVENTS.sports.emoji} Sports day is on {TOWN_EVENTS.sports.when}: come back for races and medals!</p>}
        </Card>
      )}

      {!les && !field && (
        <Card title="Lessons today">
          <ul className="sc-subjects">
            {SUBJECTS.map((s) => (
              <li key={s.id}>
                <button type="button" className="sc-subject" onClick={() => start(s.id)}>
                  <span className="sc-subject-e" aria-hidden="true">{s.emoji}</span>
                  <strong>{s.name}</strong>
                  <small>{s.blurb}</small>
                  <span className="sc-subject-t">with {s.teacher}</span>
                  <span className="sc-stars" aria-label={`${card.stars[s.id] ?? 0} gold stars`}>{(card.stars[s.id] ?? 0) > 0 ? `🌟 × ${card.stars[s.id]}` : 'No stars yet'}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!les && !field && (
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
          <p className="pl-note">Lessons so far: {card.lessons}</p>
        </Card>
      )}

      {les && !les.done && (() => {
        const q = les.qs[les.i];
        return (
          <Card title={`${subj!.emoji} ${subj!.name}: question ${les.i + 1} of ${les.qs.length}`} className="sc-lesson">
            <div className="sc-progress" aria-hidden="true">{les.qs.map((_, k) => <span key={k} className={k < les.i ? 'sc-p-done' : k === les.i ? 'sc-p-now' : ''} />)}</div>
            <Says who={subj!.teacher}>{q.text}</Says>
            <ul className="sc-choices">
              {q.choices.map((c) => {
                const state = !les.picked ? '' : c === q.answer ? ' right' : c === les.picked ? ' wrong' : ' dim';
                return <li key={c}><button type="button" className={'sc-choice' + state} disabled={!!les.picked} onClick={() => answer(c)}>{c}</button></li>;
              })}
            </ul>
            {les.picked && (
              <p className={'sc-said' + (les.picked === q.answer ? ' good' : ' bad')} role="status">
                {les.picked === q.answer ? '✅ That’s right! ' : `❌ Not quite: it’s ${q.answer}. `}{q.why}
              </p>
            )}
            <div className="pl-row">
              {les.picked && <button type="button" className="pl-btn go" onClick={next} autoFocus>{les.i + 1 < les.qs.length ? 'Next question ▶' : 'Finish the lesson'}</button>}
              <button type="button" className="pl-btn" onClick={() => setLes(null)}>Leave the lesson</button>
            </div>
          </Card>
        );
      })()}

      {les?.done && (
        <Card title={`${grade(les.right).emoji} ${grade(les.right).label}`} className="sc-end">
          <p className="sc-big">{les.right} out of {LESSON_LEN} in {subj!.name}</p>
          <p className="sc-msg" role="status">{msg}</p>
          <div className="pl-row">
            <button type="button" className="pl-btn go" onClick={() => start(les.subject)}>{subj!.emoji} Another {subj!.name} lesson</button>
            <button type="button" className="pl-btn" onClick={() => setLes(null)}>Back to the lessons</button>
          </div>
        </Card>
      )}
    </>
  );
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
function Classroom({ board }: { board: string }) {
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
