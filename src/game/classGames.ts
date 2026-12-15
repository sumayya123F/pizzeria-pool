// Class games at Slice Street School: speed maths (on your own or racing your friends), art class, the spelling
// bee, memory match and music class (copy the tune). Each pays a little pocket money; your bests go on the board.

export type GameId = 'maths' | 'art' | 'spell' | 'memory' | 'music';
export interface ClassGame { id: GameId; emoji: string; name: string; teacher: string; blurb: string }
export const CLASS_GAMES: ClassGame[] = [
  { id: 'maths', emoji: '⚡', name: 'Speed maths', teacher: 'Mr Okafor', blurb: 'Answer as many sums as you can in 45 seconds. Race your friends too!' },
  { id: 'art', emoji: '🎨', name: 'Art class', teacher: 'Ms Rivera', blurb: 'Draw your best art ever and hang it in your gallery.' },
  { id: 'spell', emoji: '🐝', name: 'Spelling bee', teacher: 'Mrs Lindqvist', blurb: 'Hear the word, read the clue, and spell it.' },
  { id: 'memory', emoji: '🃏', name: 'Memory match', teacher: 'Dr Patel', blurb: 'Turn over two cards at a time and find all the pairs.' },
  { id: 'music', emoji: '🎵', name: 'Music class', teacher: 'Mr Okafor', blurb: 'Listen to the tune on the xylophone, then play it back.' },
];
export const GAME_BY = Object.fromEntries(CLASS_GAMES.map((g) => [g.id, g])) as Record<GameId, ClassGame>;

export type Rnd = () => number;
/** A random-number maker from a seed: the same seed gives the same numbers (so racers get the same sums). */
export function seeded(seed: number): Rnd {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** A seed from a word (a race's id). */
export function seedOf(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h | 0;
}
const int = (r: Rnd, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
function shuffle<T>(r: Rnd, xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ---------- speed maths ---------- */

export const MATHS_SECS = 45;
export interface Sum { text: string; answer: number }
/** The n-th sum (from 0): adding and taking away first, then times tables, then a bit of everything. */
export function sumAt(r: Rnd, n: number): Sum {
  const kind = n < 4 ? int(r, 0, 1) : n < 10 ? int(r, 0, 2) : int(r, 0, 3);
  if (kind === 0) { const a = int(r, 1, n < 6 ? 10 : 20), b = int(r, 1, n < 6 ? 10 : 20); return { text: `${a} + ${b}`, answer: a + b }; }
  if (kind === 1) { const a = int(r, 5, n < 6 ? 15 : 30), b = int(r, 1, a); return { text: `${a} − ${b}`, answer: a - b }; }
  if (kind === 2) { const a = int(r, 2, n < 14 ? 5 : 10), b = int(r, 2, 10); return { text: `${a} × ${b}`, answer: a * b }; }
  const b = int(r, 2, 10), c = int(r, 2, 10);
  return { text: `${b * c} ÷ ${b}`, answer: c };
}
/** What you typed so far: right (move on), keep going (it could still be right), or wrong. */
export function checkTyped(typed: string, answer: number): 'right' | 'more' | 'wrong' {
  if (!/^\d+$/.test(typed)) return typed === '' ? 'more' : 'wrong';
  if (Number(typed) === answer) return 'right';
  const a = String(answer);
  return typed.length < a.length && a.startsWith(typed) ? 'more' : 'wrong';
}
export const mathsPay = (right: number) => Math.min(5, Math.round(right * 0.25 * 4) / 4);

/* ---------- art class ---------- */

export const ART_PROMPTS = [
  { emoji: '🍕', text: 'Draw your dream pizza' },
  { emoji: '🏠', text: 'Draw a house by the sea' },
  { emoji: '🐾', text: 'Draw a pet you would love to have' },
  { emoji: '🌈', text: 'Draw a rainbow over Slice Street' },
  { emoji: '🙂', text: 'Draw yourself' },
  { emoji: '👾', text: 'Draw a friendly monster' },
  { emoji: '🚀', text: 'Draw a trip to space' },
  { emoji: '🍦', text: 'Draw the biggest ice cream ever' },
  { emoji: '🌳', text: 'Draw a tree in every season' },
  { emoji: '🐠', text: 'Draw what lives under the sea' },
];
export interface ArtLook { colours: number; cover: number; strokes: number }
/** Ms Rivera's stars (1–3) and what she says: she likes colour, a full page and taking your time. */
export function artMarks(a: ArtLook): { stars: number; says: string } {
  let stars = 1;
  if (a.colours >= 3) stars++;
  if (a.cover >= 0.18 && a.strokes >= 8) stars++;
  const says = stars === 3
    ? (a.colours >= 6 ? 'Wow, look at all those colours! This is going on the wall.' : 'Beautiful! You filled the whole page. Gold star!')
    : stars === 2
      ? (a.colours < 3 ? 'Lovely shapes! Next time try some more colours.' : 'Lovely colours! Next time fill more of the page.')
      : 'A great start! Use more colours and fill the page for more stars.';
  return { stars, says };
}
export const artPay = (stars: number) => stars;
/** Pictures you keep in your gallery. */
export const GALLERY_MAX = 8;

/* ---------- spelling bee ---------- */

export interface Word { word: string; emoji: string; clue: string; level: 1 | 2 | 3 }
export const WORDS: Word[] = [
  { word: 'cat', emoji: '🐱', clue: 'A furry pet that says miaow.', level: 1 },
  { word: 'sun', emoji: '☀️', clue: 'It shines in the sky in the day.', level: 1 },
  { word: 'fish', emoji: '🐟', clue: 'It swims in the sea and has fins.', level: 1 },
  { word: 'cake', emoji: '🎂', clue: 'You have one with candles on your birthday.', level: 1 },
  { word: 'milk', emoji: '🥛', clue: 'A white drink that comes from cows.', level: 1 },
  { word: 'tree', emoji: '🌳', clue: 'It has a trunk, branches and leaves.', level: 1 },
  { word: 'book', emoji: '📖', clue: 'You read it. It has pages.', level: 1 },
  { word: 'frog', emoji: '🐸', clue: 'A green animal that hops and croaks.', level: 1 },
  { word: 'pizza', emoji: '🍕', clue: 'Round, with cheese and tomato, cut into slices.', level: 2 },
  { word: 'apple', emoji: '🍎', clue: 'A crunchy red or green fruit.', level: 2 },
  { word: 'house', emoji: '🏠', clue: 'The place where you live.', level: 2 },
  { word: 'beach', emoji: '🏖️', clue: 'Sand by the sea.', level: 2 },
  { word: 'cloud', emoji: '☁️', clue: 'It floats in the sky and can bring rain.', level: 2 },
  { word: 'train', emoji: '🚆', clue: 'It runs on rails and pulls carriages.', level: 2 },
  { word: 'school', emoji: '🏫', clue: 'Where you go to learn.', level: 2 },
  { word: 'rabbit', emoji: '🐰', clue: 'A pet with long ears that hops.', level: 2 },
  { word: 'garden', emoji: '🌻', clue: 'Outside your house, with flowers and grass.', level: 2 },
  { word: 'bakery', emoji: '🥐', clue: 'A shop that sells bread and cakes.', level: 3 },
  { word: 'rainbow', emoji: '🌈', clue: 'Seven colours in the sky after the rain.', level: 3 },
  { word: 'elephant', emoji: '🐘', clue: 'A huge grey animal with a trunk.', level: 3 },
  { word: 'butterfly', emoji: '🦋', clue: 'An insect with big colourful wings.', level: 3 },
  { word: 'chocolate', emoji: '🍫', clue: 'A sweet brown treat made from cocoa.', level: 3 },
  { word: 'dinosaur', emoji: '🦕', clue: 'A giant animal that lived long, long ago.', level: 3 },
  { word: 'umbrella', emoji: '☂️', clue: 'It keeps you dry in the rain.', level: 3 },
  { word: 'hospital', emoji: '🏥', clue: 'Where doctors and nurses look after you.', level: 3 },
];
export const BEE_LEN = 8;
/** Eight words: easy ones first, harder ones at the end, no word twice. */
export function beeWords(r: Rnd): Word[] {
  const by = (l: number, n: number) => shuffle(r, WORDS.filter((w) => w.level === l)).slice(0, n);
  return [...by(1, 3), ...by(2, 3), ...by(3, 2)];
}
export const spellRight = (typed: string, w: Word) => typed.trim().toLowerCase() === w.word;
/** The word with some letters hidden: a hint after a wrong try. */
export const hintOf = (w: Word) => w.word.split('').map((c, i) => (i === 0 || i === w.word.length - 1 ? c : '_')).join(' ');
export const beePay = (right: number) => Math.round(right * 0.5 * 4) / 4;

/* ---------- memory match ---------- */

export const MEMORY_FACES = ['🍕', '🍦', '🥐', '☕', '💇', '🚗', '🏫', '🌈', '🐶', '🎈', '⭐', '🍎'];
export const MEMORY_PAIRS = 8;
export function memoryDeck(r: Rnd, pairs = MEMORY_PAIRS): string[] {
  const faces = shuffle(r, MEMORY_FACES).slice(0, pairs);
  return shuffle(r, [...faces, ...faces]);
}
/** Stars from how many goes (two cards each) it took. */
export const memoryStars = (moves: number, pairs = MEMORY_PAIRS) => (moves <= pairs + 4 ? 3 : moves <= pairs * 2 ? 2 : 1);
export const memoryPay = (stars: number) => stars;

/* ---------- music class ---------- */

export const NOTES = [
  { name: 'C', hz: 523.25, colour: '#E8304A' },
  { name: 'D', hz: 587.33, colour: '#F28C1E' },
  { name: 'E', hz: 659.25, colour: '#F2C230' },
  { name: 'F', hz: 698.46, colour: '#5AAE5E' },
  { name: 'G', hz: 783.99, colour: '#3BA7C9' },
  { name: 'A', hz: 880, colour: '#3B6FB6' },
  { name: 'B', hz: 987.77, colour: '#7D3F98' },
  { name: 'C', hz: 1046.5, colour: '#D94F9C' },
];
/** The tune, one note longer (never the same note three times running). */
export function tuneNext(r: Rnd, tune: readonly number[]): number[] {
  let n = int(r, 0, NOTES.length - 1);
  const l = tune.length;
  if (l >= 2 && tune[l - 1] === n && tune[l - 2] === n) n = (n + 1 + int(r, 0, NOTES.length - 2)) % NOTES.length;
  return [...tune, n];
}
export const musicPay = (longest: number) => Math.min(5, Math.round(Math.max(0, longest - 2) * 0.5 * 4) / 4);

/* ---------- your bests ---------- */

export interface ClassSave {
  v: 1;
  /** most sums in speed maths, most words in the bee, fewest goes at memory, longest tune */
  best: { maths?: number; spell?: number; memory?: number; music?: number; art?: number };
  /** maths races won against friends */
  wins: number;
  played: number;
}
export const freshClass = (): ClassSave => ({ v: 1, best: {}, wins: 0, played: 0 });
export function loadClass(raw: string | null): ClassSave {
  try {
    const o = JSON.parse(raw ?? '');
    if (!o || o.v !== 1) return freshClass();
    const best: ClassSave['best'] = {};
    for (const k of ['maths', 'spell', 'memory', 'music', 'art'] as const) if (typeof o.best?.[k] === 'number' && o.best[k] >= 0) best[k] = Math.floor(o.best[k]);
    return { v: 1, best, wins: Math.max(0, Math.floor(Number(o.wins) || 0)), played: Math.max(0, Math.floor(Number(o.played) || 0)) };
  } catch { return freshClass(); }
}
/** A finished game: is it a new best? (Memory: fewer goes is better.) */
export function recordGame(s: ClassSave, id: GameId, score: number, won = false): { save: ClassSave; best: boolean } {
  const old = s.best[id];
  const best = old === undefined || (id === 'memory' ? score < old : score > old);
  return { save: { ...s, best: best ? { ...s.best, [id]: score } : s.best, played: s.played + 1, wins: s.wins + (won ? 1 : 0) }, best };
}
