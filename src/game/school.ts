// Slice Street School on School Lane: go in and sit a lesson. Five questions with four answers each, in maths (money,
// slices and change), the town (where things are in Slice Street, read from the real map), spelling and science. A
// lesson pays a little pocket money, and all five right earns a gold star on your report card.

import { TOWN, type Town } from './drive';

export type Subject = 'maths' | 'town' | 'spelling' | 'science';

export const SUBJECTS: { id: Subject; name: string; emoji: string; teacher: string; blurb: string; board: string }[] = [
  { id: 'maths', name: 'Maths', emoji: '🔢', teacher: 'Mr Okafor', blurb: 'Prices, change and sharing pizza slices.', board: '7 + 3 = 10' },
  { id: 'town', name: 'Our Town', emoji: '🗺️', teacher: 'Ms Rivera', blurb: 'Where everything is in Slice Street.', board: 'N ↑  Slice Street' },
  { id: 'spelling', name: 'Spelling', emoji: '🔤', teacher: 'Mrs Lindqvist', blurb: 'Find the word that’s spelt right.', board: 'A b c  d e f' },
  { id: 'science', name: 'Science', emoji: '🧪', teacher: 'Dr Patel', blurb: 'Plants, water, the sky and how cooking works.', board: 'H₂O 💧 ☀️' },
];
export const SUBJECT_BY = Object.fromEntries(SUBJECTS.map((s) => [s.id, s])) as Record<Subject, (typeof SUBJECTS)[number]>;

export interface Question {
  text: string;
  /** four different answers, one of them right */
  choices: string[];
  answer: string;
  /** said after you answer */
  why?: string;
}

/** Questions in a lesson. */
export const LESSON_LEN = 5;

type Rnd = () => number;
const pick = <T,>(rnd: Rnd, xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length) % xs.length];
const int = (rnd: Rnd, lo: number, hi: number) => lo + (Math.floor(rnd() * (hi - lo + 1)) % (hi - lo + 1));
function shuffle<T>(rnd: Rnd, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)) % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** The answer and three different wrong ones, shuffled. */
function ask(rnd: Rnd, text: string, answer: string, wrong: string[], why?: string): Question {
  const w = [...new Set(wrong.filter((x) => x !== answer))];
  return { text, answer, choices: shuffle(rnd, [answer, ...shuffle(rnd, w).slice(0, 3)]), ...(why ? { why } : {}) };
}
/** Three wrong numbers near n (all above zero). */
function nearNumbers(rnd: Rnd, n: number): string[] {
  const out = new Set<number>();
  for (const d of shuffle(rnd, [-3, -2, -1, 1, 2, 3, 4, 5, -4, 10, -10])) { if (n + d > 0) out.add(n + d); if (out.size === 3) break; }
  return [...out].map(String);
}

/* ---------- maths ---------- */

const FOODS = ['a pizza', 'a milkshake', 'a cupcake', 'an ice cream', 'a sandwich', 'a juice', 'a cookie', 'a croissant', 'a salad', 'a hot chocolate'];

function mathsQ(rnd: Rnd): Question {
  switch (int(rnd, 0, 3)) {
    case 0: {
      const [f1, f2] = shuffle(rnd, FOODS).slice(0, 2);
      const a = int(rnd, 2, 12), b = int(rnd, 2, 9);
      return ask(rnd, `${cap(f1)} costs ${a} coins and ${f2} costs ${b}. How much is that altogether?`, String(a + b), nearNumbers(rnd, a + b), `${a} + ${b} = ${a + b}`);
    }
    case 1: {
      const pay = pick(rnd, [10, 20, 50]), price = int(rnd, 3, pay - 1);
      return ask(rnd, `You buy ${pick(rnd, FOODS)} for ${price} coins and pay with ${pay}. How much change do you get?`, String(pay - price), nearNumbers(rnd, pay - price), `${pay} − ${price} = ${pay - price}`);
    }
    case 2: {
      const n = int(rnd, 2, 6), each = int(rnd, 2, 9);
      return ask(rnd, `${n} friends each buy a slice of pizza for ${each} coins. How much do they spend?`, String(n * each), nearNumbers(rnd, n * each), `${n} × ${each} = ${n * each}`);
    }
    default: {
      const people = int(rnd, 2, 6), each = int(rnd, 2, 4), slices = people * each;
      return ask(rnd, `A pizza is cut into ${slices} slices and shared fairly between ${people} people. How many slices each?`, String(each), nearNumbers(rnd, each), `${slices} ÷ ${people} = ${each}`);
    }
  }
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/* ---------- our town (from the map) ---------- */

function townQ(rnd: Rnd, town: Town): Question {
  const shops = town.shops.filter((s) => s.kind !== 'School');
  const streets = [...new Set(shops.map((s) => s.street))];
  const s = pick(rnd, shops);
  if (rnd() < 0.5 || streets.length < 4) {
    return ask(rnd, `Which street is ${s.name} on?`, s.street, streets.filter((x) => x !== s.street), `${s.name} is on ${s.street}.`);
  }
  const elsewhere = shops.filter((x) => x.street !== s.street).map((x) => x.name);
  return ask(rnd, `Which of these is on ${s.street}?`, s.name, elsewhere, `${s.name} is on ${s.street}.`);
}

/* ---------- spelling ---------- */

export const WORDS = ['pizza', 'cheese', 'tomato', 'bakery', 'library', 'hospital', 'garage', 'teacher', 'school', 'pepperoni', 'delivery',
  'chocolate', 'sandwich', 'biscuit', 'banana', 'strawberry', 'kitchen', 'basket', 'market', 'bicycle', 'traffic', 'mushroom', 'pancake',
  'yesterday', 'because', 'friend', 'people', 'beautiful', 'Wednesday', 'February', 'necessary', 'restaurant', 'vegetable', 'island'];

/** A wrong spelling of a word: a letter doubled, dropped or swapped, or a vowel changed. */
export function misspell(word: string, rnd: Rnd): string {
  for (let tries = 0; tries < 20; tries++) {
    const i = int(rnd, 1, word.length - 2);
    let w = word;
    switch (int(rnd, 0, 3)) {
      case 0: w = word.slice(0, i) + word[i] + word.slice(i); break;
      case 1: w = word.slice(0, i) + word.slice(i + 1); break;
      case 2: w = word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2); break;
      default: {
        const v = 'aeiou', at = [...word].map((c, k) => (v.includes(c) && k > 0 ? k : -1)).filter((k) => k > 0);
        if (!at.length) continue;
        const k = pick(rnd, at);
        w = word.slice(0, k) + pick(rnd, [...v].filter((c) => c !== word[k])) + word.slice(k + 1);
      }
    }
    if (w !== word) return w;
  }
  return word + word[word.length - 1];
}

function spellingQ(rnd: Rnd, word: string): Question {
  const wrong = new Set<string>();
  for (let i = 0; wrong.size < 3 && i < 40; i++) wrong.add(misspell(word, rnd));
  return ask(rnd, 'Which word is spelt right?', word, [...wrong], `It’s spelt ${word.toUpperCase().split('').join('-')}.`);
}

/* ---------- science ---------- */

export const FACTS: { q: string; a: string; wrong: string[]; why: string }[] = [
  { q: 'What do plants need to make their food?', a: 'Sunlight', wrong: ['Chocolate', 'Darkness', 'Music'], why: 'Plants use sunlight, water and air to make food in their leaves.' },
  { q: 'What does water turn into when it freezes?', a: 'Ice', wrong: ['Steam', 'Sand', 'Milk'], why: 'Water freezes into ice at 0 °C.' },
  { q: 'What happens to water when you boil it?', a: 'It turns into steam', wrong: ['It turns into ice', 'It turns blue', 'Nothing at all'], why: 'Boiling water turns into a gas called steam.' },
  { q: 'Which of these is a planet?', a: 'Mars', wrong: ['The Moon', 'The Sun', 'A comet'], why: 'Mars is the red planet. The Sun is a star and the Moon goes round the Earth.' },
  { q: 'What makes bread dough rise?', a: 'Yeast', wrong: ['Salt', 'Ice', 'Pepper'], why: 'Yeast is tiny living things that make bubbles of gas in the dough.' },
  { q: 'How many legs does a spider have?', a: '8', wrong: ['6', '4', '10'], why: 'Spiders have 8 legs. Insects have 6.' },
  { q: 'Which part of your body pumps blood?', a: 'Your heart', wrong: ['Your lungs', 'Your stomach', 'Your knee'], why: 'Your heart is a strong muscle that pumps blood all round you.' },
  { q: 'What do bees make?', a: 'Honey', wrong: ['Milk', 'Jam', 'Cheese'], why: 'Bees make honey from the nectar in flowers.' },
  { q: 'Which is the biggest?', a: 'The Sun', wrong: ['The Earth', 'The Moon', 'A mountain'], why: 'The Sun is so big that over a million Earths would fit inside it.' },
  { q: 'What gas do we breathe in to stay alive?', a: 'Oxygen', wrong: ['Smoke', 'Helium', 'Steam'], why: 'We breathe in oxygen and breathe out carbon dioxide.' },
  { q: 'What does a caterpillar turn into?', a: 'A butterfly', wrong: ['A bird', 'A spider', 'A snail'], why: 'A caterpillar makes a chrysalis and comes out as a butterfly.' },
  { q: 'Which of these is a magnet attracted to?', a: 'An iron nail', wrong: ['A wooden spoon', 'A plastic cup', 'A paper plate'], why: 'Magnets pull on iron and steel.' },
  { q: 'Where does rain come from?', a: 'Clouds', wrong: ['The sea floor', 'Trees', 'The Moon'], why: 'Water rises into the sky, makes clouds and falls as rain.' },
  { q: 'What makes a rainbow?', a: 'Sunlight shining through raindrops', wrong: ['Paint in the sky', 'Wind', 'Thunder'], why: 'Raindrops split sunlight into all its colours.' },
  { q: 'Which animal is a mammal?', a: 'A whale', wrong: ['A shark', 'A frog', 'A crocodile'], why: 'Whales breathe air and feed their babies milk, so they’re mammals.' },
  { q: 'What does melted cheese on a pizza do when it cools down?', a: 'It goes firm again', wrong: ['It turns into water', 'It disappears', 'It boils'], why: 'Heat melts cheese; when it cools it sets again.' },
  { q: 'Which sense do you use your nose for?', a: 'Smell', wrong: ['Hearing', 'Sight', 'Touch'], why: 'Your nose smells, and it helps you taste too.' },
  { q: 'What do we call animals that only eat plants?', a: 'Herbivores', wrong: ['Carnivores', 'Robots', 'Fossils'], why: 'Herbivores like cows and rabbits only eat plants.' },
  { q: 'Which keeps food cold?', a: 'A fridge', wrong: ['An oven', 'A toaster', 'A kettle'], why: 'A fridge keeps food cold so it stays fresh for longer.' },
  { q: 'How long does the Earth take to go round the Sun?', a: 'A year', wrong: ['A day', 'A week', 'An hour'], why: 'One trip round the Sun takes about 365 days.' },
];

/** A lesson: five questions in a subject, all different. */
export function lesson(subject: Subject, rnd: Rnd, town: Town = TOWN): Question[] {
  const out: Question[] = [];
  const seen = new Set<string>();
  const words = shuffle(rnd, WORDS), facts = shuffle(rnd, FACTS);
  for (let i = 0; out.length < LESSON_LEN && i < 60; i++) {
    const q = subject === 'maths' ? mathsQ(rnd)
      : subject === 'town' ? townQ(rnd, town)
      : subject === 'spelling' ? spellingQ(rnd, words[out.length % words.length])
      : (() => { const f = facts[out.length % facts.length]; return ask(rnd, f.q, f.a, f.wrong, f.why); })();
    const key = q.text + q.answer;
    if (seen.has(key) || q.choices.length !== 4) continue;
    seen.add(key);
    out.push(q);
  }
  return out;
}

/** Pocket money for a lesson: 2 coins a right answer, and 5 more for all five. */
export const lessonPay = (right: number) => right * 2 + (right >= LESSON_LEN ? 5 : 0);
/** Chef points for the first gold star in a subject. */
export const FIRST_STAR_REP = 5;

export function grade(right: number): { label: string; emoji: string } {
  if (right >= LESSON_LEN) return { label: 'Gold star!', emoji: '🌟' };
  if (right >= 4) return { label: 'Great work', emoji: '😃' };
  if (right >= 3) return { label: 'Good try', emoji: '🙂' };
  return { label: 'Keep practising', emoji: '💪' };
}

/* ---------- your report card ---------- */

export interface SchoolSave {
  v: 1;
  /** gold stars (lessons with every answer right) per subject */
  stars: Partial<Record<Subject, number>>;
  /** best score per subject */
  best: Partial<Record<Subject, number>>;
  lessons: number;
}
export const freshSchool = (): SchoolSave => ({ v: 1, stars: {}, best: {}, lessons: 0 });

export function loadSchool(raw: string | null | undefined): SchoolSave {
  if (!raw) return freshSchool();
  try {
    const x = JSON.parse(raw) as Partial<SchoolSave>;
    const out = freshSchool();
    for (const s of SUBJECTS) {
      const st = Number(x.stars?.[s.id]), b = Number(x.best?.[s.id]);
      if (st > 0) out.stars[s.id] = Math.floor(st);
      if (b >= 0 && b <= LESSON_LEN) out.best[s.id] = Math.floor(b);
    }
    out.lessons = Math.max(0, Math.floor(Number(x.lessons) || 0));
    return out;
  } catch {
    return freshSchool();
  }
}

/** After a lesson: the new report card, and whether this was the subject's first gold star. */
export function afterLesson(s: SchoolSave, subject: Subject, right: number): { save: SchoolSave; firstStar: boolean } {
  const star = right >= LESSON_LEN;
  const firstStar = star && !(s.stars[subject] ?? 0);
  return {
    save: {
      ...s,
      lessons: s.lessons + 1,
      best: { ...s.best, [subject]: Math.max(s.best[subject] ?? 0, right) },
      stars: star ? { ...s.stars, [subject]: (s.stars[subject] ?? 0) + 1 } : s.stars,
    },
    firstStar,
  };
}
