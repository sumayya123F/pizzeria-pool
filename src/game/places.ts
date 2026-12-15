// Every place in Slice Street you can look up on the phone's maps app (Slice Maps), and the little search engine
// that understands how people ask: "where is curly lane?", "bakery bay", "take me to the bank",
// "nearest gas station", "how do I get to the hospital", "12 curly lane", "my house". Pure logic, no DOM.
//
// It strips the asking words, works out whether you want directions or the nearest of something, then matches
// what's left against every street, building, house address and landmark (names and everyday words for them),
// forgiving typos. It never makes a place up: when nothing is close enough it says so and offers the nearest
// real names ("Did you mean …?").

import { HIGHWAY, SHOP_NAMES, TOWN, pointAt, type House, type Pt, type Town } from './drive';
import { snapToRoad, type Goal } from './directions';

export type PlaceKind = 'street' | 'shop' | 'house' | 'home' | 'player' | 'pizzeria' | 'landmark' | 'roundabout' | 'highway';

export interface Place {
  id: string;
  kind: PlaceKind;
  name: string;
  /** What it is, in a few words: "Bakery", "Street", "House". */
  what: string;
  /** Where it is: "Piston Road", "12 Curly Lane", "Off Duckpond Drive". */
  address: string;
  /** Where the pin goes. */
  at: Pt;
  /** Where you drive to (a kerb next to a road). A street's is worked out from where you are: see goalFor. */
  goal: Goal;
  /** A street's (or the highway's) road edges. */
  edges?: number[];
  /** Names and everyday words it's known by (lower case, already normalised). */
  names: string[];
  /** For "What's here": what you can do there. */
  info?: string[];
  /** The shop kind (Bakery, Gas…) or the house id. */
  ref?: string;
}

export interface Hit { place: Place; score: number }

export interface SearchResult {
  /** The question with the asking words taken out ("reel street"). */
  query: string;
  /** "take me to…", "how do I get to…", "directions to…": you want directions, not just the place. */
  wantsDirections: boolean;
  /** "nearest…", "closest…": sort what matches by distance. */
  wantsNearest: boolean;
  /** Good matches, best first. */
  hits: Hit[];
  /** Nothing matched well: the closest real names, for "Did you mean …?". */
  didYouMean: Hit[];
  /** A note for the person when there's something to explain (no such house number, no house chosen yet). */
  note?: string;
}

export interface SearchOpts {
  /** Where you are (the car): "nearest" sorts by this, and so does a tie. */
  from?: Pt;
  /** Road distance from `from` to a place (directions.ts distancesFrom); straight-line if not given. */
  distance?: (p: Place) => number;
  /** Your house, for "my house" / "home". */
  home?: House | null;
  /** Other players who are at home right now (playerPlace): found by their name. */
  players?: readonly Place[];
  /** How many hits at most (default 8). */
  limit?: number;
}

// ---------------------------------------------------------------------------------------------------------------
// Words

/** "a, b and c". */
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** Lower case, straight quotes, letters, digits and single spaces only. */
export function normalise(s: string): string {
  return s.toLowerCase().replace(/[‘’`´]/g, "'").replace(/'s\b/g, ' is').replace(/'/g, '').replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

const DIRECTIONS = [
  'how do i get to', 'how do i get', 'how can i get to', 'how to get to', 'how to get', 'how do i go to', 'how do i drive to', 'how far is',
  'take me to', 'take me', 'bring me to', 'drive me to', 'drive to', 'directions to', 'direction to', 'directions for', 'directions', 'navigate to', 'navigate',
  'route to', 'way to', 'go to', 'get to', 'lead me to', 'guide me to', 'i want to go to', 'i need to go to', 'lets go to', 'let us go to',
];
const NEAREST = ['nearest', 'closest', 'near me', 'nearby', 'close by', 'around here', 'near here'];
/** Asking words, taken out (longest first). Whole words only. */
const FILLER = [
  ...DIRECTIONS, ...NEAREST,
  'where is the', 'where is', 'where are', 'wheres', 'where', 'what is', 'whats', 'which way is', 'which way', 'find me', 'find', 'show me', 'search for', 'search',
  'look for', 'look up', 'locate', 'can you', 'could you', 'would you', 'please', 'pls', 'hey', 'hi', 'ok', 'okay', 'i want', 'i need', 'i am looking for',
  'im looking for', 'looking for', 'is there a', 'is there an', 'is there', 'do you know', 'tell me', 'on the map', 'in town', 'from here', 'thanks', 'thank you',
  'where can i', 'can i', 'i', 'the', 'a', 'an', 'to', 'is', 'some', 'any', 'me', 'at',
].sort((a, b) => b.length - a.length);

const hasPhrase = (q: string, p: string) => (' ' + q + ' ').includes(' ' + p + ' ');

/** Takes the asking words out of a question: "Where is the Reel Street?" → "reel street". */
export function stripFiller(q: string): string {
  let s = ' ' + normalise(q) + ' ';
  for (const f of FILLER) {
    const re = new RegExp(' ' + f.replace(/ /g, ' ') + '(?= )', 'g');
    s = s.replace(re, ' ');
  }
  return s.trim().replace(/\s+/g, ' ');
}

/** Road-type words: they count for less than the name itself ("Piston" matters more than "Road"). */
const ROAD_WORDS = new Set(['street', 'st', 'lane', 'ln', 'road', 'rd', 'way', 'drive', 'dr', 'avenue', 'ave', 'boulevard', 'blvd', 'crescent', 'rise', 'bend', 'circle', 'loop', 'row', 'close', 'walk', 'grove']);
const ABBREV: Record<string, string> = { st: 'street', ln: 'lane', rd: 'road', dr: 'drive', ave: 'avenue', av: 'avenue', blvd: 'boulevard', cres: 'crescent', no: '', number: '', num: '' };
const expand = (q: string) => q.split(' ').map((w) => (w in ABBREV ? ABBREV[w] : w)).filter(Boolean).join(' ');

/** Edit distance, counting a swap of two neighbouring letters as one edit. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let pp = new Array<number>(n + 1).fill(0), p = Array.from({ length: n + 1 }, (_, j) => j), c = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    c[0] = i;
    for (let j = 1; j <= n; j++) {
      const k = a[i - 1] === b[j - 1] ? 0 : 1;
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + k);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], pp[j - 2] + 1);
    }
    [pp, p, c] = [p, c, pp];
  }
  return p[n];
}

/** How alike two words are, 0..1 (1 = the same). A word you're still typing counts as matching what it starts. */
function wordSim(q: string, w: string, typing: boolean): number {
  if (q === w) return 1;
  if (typing && q.length >= 2 && w.startsWith(q)) return 0.92;
  if (q.length >= 4 && w.startsWith(q)) return 0.9;
  const d = editDistance(q, w);
  const L = Math.max(q.length, w.length);
  // short words need to be nearly right
  const sim = 1 - d / L;
  return q.length <= 3 && d > 0 ? sim * 0.75 : sim;
}

/** How well a query matches one name, 0..1. */
function nameSim(q: string, name: string, typing: boolean): number {
  if (q === name) return 1;
  if (name.startsWith(q) && q.length >= 2) return typing ? 0.95 : 0.88 + 0.07 * (q.length / name.length);
  const qt = q.split(' '), nt = name.split(' ');
  // each query word against its best word in the name; the name's words that aren't asked for count a little
  let got = 0, weight = 0;
  const used = new Set<number>();
  qt.forEach((w, i) => {
    const last = typing && i === qt.length - 1;
    let best = 0, bj = -1;
    nt.forEach((x, j) => { const s = wordSim(w, x, last); if (s > best) { best = s; bj = j; } });
    if (bj >= 0) used.add(bj);
    const wt = ROAD_WORDS.has(w) ? 0.35 : 1;
    got += best * wt; weight += wt;
  });
  let sim = weight ? got / weight : 0;
  const missing = nt.filter((x, j) => !used.has(j) && !ROAD_WORDS.has(x)).length;
  sim *= 1 - 0.08 * missing;
  // run together: "bakerybay", "pistonroad"
  const joined = 1 - editDistance(q.replace(/ /g, ''), name.replace(/ /g, '')) / Math.max(q.replace(/ /g, '').length, name.replace(/ /g, '').length);
  return Math.max(sim, joined * 0.97);
}

// ---------------------------------------------------------------------------------------------------------------
// The places

const SHOP_INFO: Record<string, { what: string; words: string[]; info: string[] }> = {
  Market: { what: 'Supermarket', words: ['market', 'supermarket', 'grocery', 'groceries', 'grocer', 'food shop', 'food', 'shopping', 'shop', 'store', 'ingredients', 'vegetables', 'cheese'],
    info: ['Fresh food and everything for your kitchen', 'Fill your trolley and pay at the till', 'Stock up before a busy day'] },
  Bakery: { what: 'Bakery', words: ['bakery', 'baker', 'bakers', 'bread', 'cake', 'cakes', 'pastry', 'pastries', 'croissant', 'cupcake', 'cookies', 'birthday cake', 'buns'],
    info: ['Bread, croissants and birthday cakes', 'A bakery you can run yourself: knead, bake and decorate', 'Treats for your gift bags'] },
  IceCream: { what: 'Ice cream parlour', words: ['ice cream', 'icecream', 'ice cream shop', 'ice cream parlour', 'gelato', 'sundae', 'dessert', 'desserts', 'scoop', 'cone', 'ice cream van'],
    info: ['Scoops, sundaes and swirls by the sea', 'Run it yourself, or take the ice cream van round town'] },
  Salon: { what: 'Hair salon', words: ['salon', 'hair salon', 'hair', 'haircut', 'hair cut', 'hairdresser', 'hairdressers', 'barber', 'barbers', 'nails', 'beauty'],
    info: ['Wash, cut, colour and style', 'A salon you can run yourself'] },
  Cafe: { what: 'Café', words: ['cafe', 'café', 'coffee', 'coffee shop', 'latte', 'cappuccino', 'espresso', 'tea', 'cup of tea', 'hot chocolate', 'smoothie', 'barista', 'coffee and cake', 'toastie', 'brunch'],
    info: ['Coffee, tea and smoothies by the lagoon', 'A café you can run yourself: pull shots and pour latte art'] },
  Gas: { what: 'Gas station', words: ['gas', 'gas station', 'petrol', 'petrol station', 'fuel', 'filling station', 'service station', 'pump', 'fill up', 'tank', 'diesel', 'garage forecourt'],
    info: ['Fill up your tank', 'Snacks and drinks for the road'] },
  Garage: { what: 'Car garage', words: ['garage', 'cars', 'car', 'car shop', 'car dealer', 'new car', 'buy a car', 'mechanic', 'repair', 'repairs', 'fix my car', 'dents', 'tyres', 'tires', 'motors'],
    info: ['Buy a new car', 'Get dents fixed and your car looking like new'] },
  Hospital: { what: 'Hospital', words: ['hospital', 'doctor', 'doctors', 'nurse', 'sick', 'ill', 'emergency', 'medicine', 'er', 'ambulance', 'clinic', 'hurt', 'poorly'],
    info: ['Doctors and nurses, open day and night', 'Feeling poorly? Get checked over'] },
  Bank: { what: 'Bank', words: ['bank', 'money', 'cash', 'atm', 'cash machine', 'coins', 'savings', 'loan', 'save money'],
    info: ['Keep your money safe', 'Save up and watch it grow'] },
  PostOffice: { what: 'Post office', words: ['post office', 'post', 'mail', 'letter', 'letters', 'parcel', 'parcels', 'package', 'stamps', 'stamp', 'postbox', 'postman', 'send a letter'],
    info: ['Send letters and parcels', 'Collect parcels people sent you'] },
  TownHall: { what: 'Town hall', words: ['town hall', 'city hall', 'council', 'mayor', 'licence', 'license', 'driving licence', 'drivers license', 'driving license', 'permit', 'passport', 'register'],
    info: ['Meet the mayor', 'Get your driving licence and permits'] },
  Office: { what: 'Office tower', words: ['office', 'offices', 'office tower', 'work', 'job', 'jobs', 'tower', 'lighthouse', 'meeting', 'business', 'skyscraper'],
    info: ['Offices with a view of the whole town', 'Meetings and work for the town’s businesses'] },
  Library: { what: 'Library', words: ['library', 'libary', 'books', 'book', 'book shop', 'bookshop', 'bookstore', 'read', 'reading', 'stories', 'story', 'comics', 'librarian'],
    info: ['Books to buy and read at home', 'Your library card comes with a free book'] },
  Homes: { what: 'Home store', words: ['home store', 'homes', 'furniture', 'furniture shop', 'furniture store', 'bed', 'beds', 'sofa', 'sofas', 'couch', 'rug', 'lamp', 'tv', 'wallpaper', 'houses for sale', 'house for sale', 'buy a house', 'new house', 'move house', 'estate agent', 'home shop', 'snug harbour'],
    info: ['Beds, sofas, rugs, lamps and wallpaper for your house', 'Houses for sale: look round, then move in', 'Work here: help customers find what they need'] },
  School: { what: 'School', words: ['school', 'primary school', 'classroom', 'class', 'teacher', 'playground', 'lessons', 'lesson', 'maths', 'math', 'spelling', 'science', 'learn', 'homework'],
    info: ['Go in for lessons: maths, spelling, science and the town', 'Earn gold stars on your report card', 'A playground and a big sports field'] },
  Beach: { what: 'Beach', words: ['beach', 'sea', 'seaside', 'sand', 'sandy', 'swim', 'swimming', 'paddle', 'waves', 'surf', 'shells', 'sandcastle', 'sunbathe', 'lifeguard', 'ocean', 'sandy bay'],
    info: ['Walk on the sand, paddle and swim in the sea', 'Build a sandcastle and look for shells', 'Ice creams from the beach kiosk'] },
  Taxi: { what: 'Taxi office', words: ['taxi', 'taxis', 'cab', 'cabs', 'taxi rank', 'ride', 'lift', 'get a lift', 'driver', 'taxi driver', 'seagull cabs', 'uber'],
    info: ['Take a cab anywhere in town', 'Work here: drive a taxi and pick up fares'] },
  Pets: { what: 'Pet shop', words: ['pet shop', 'pets', 'pet', 'dog', 'dogs', 'puppy', 'puppies', 'cat', 'cats', 'kitten', 'kittens', 'hamster', 'rabbit', 'bunny', 'fish', 'goldfish', 'pet food', 'adopt', 'vet', 'paws'],
    info: ['Adopt a puppy, a kitten, a bunny or a goldfish', 'Food, beds and toys for your pet', 'Work here: feed, wash and walk the animals'] },
};

/** Words for each kind of road (so "highway" finds the Coast Road, "roundabout" every circle). */
const ROUNDABOUT_WORDS = ['roundabout', 'circle', 'traffic circle', 'rotary'];
const HIGHWAY_WORDS = ['highway', 'motorway', 'freeway', 'expressway', 'bypass', 'dual carriageway', 'main road', 'a road'];

const centreOf = (town: Town, edges: number[]): Pt => {
  // the middle of the longest piece
  const e = edges.map((i) => town.edges[i]).sort((a, b) => b.len - a.len)[0];
  const p = pointAt(e.pts, e.len / 2);
  return { x: p.x, y: p.y };
};

/** A kerb-side goal on the nearest street to a point (for landmarks set back from the road). */
const streetGoal = (town: Town, p: Pt): Goal => {
  const r = snapToRoad(p, town, ['street']);
  return { pt: r.pt, edge: r.edge };
};

/** Builds the index of every place in a town. */
export function buildPlaces(town: Town = TOWN): Place[] {
  const out: Place[] = [];
  // streets
  for (const name of town.streets) {
    const edges = town.edges.filter((e) => e.name === name && e.kind === 'street').map((e) => e.id);
    const at = centreOf(town, edges);
    const houses = town.houses.filter((h) => h.street === name).length;
    const shops = town.shops.filter((s) => s.street === name).map((s) => s.name);
    // the roads it meets
    const meets = [...new Set(edges.flatMap((id) => [town.edges[id].a, town.edges[id].b]).flatMap((n) => town.nodes[n].adj.map((x) => town.edges[x.edge]))
      .filter((e) => e.name !== name && e.kind !== 'ramp').map((e) => e.name))];
    const info = [
      ...(shops.length ? [`The high street: ${listOf(shops)}`] : []),
      ...(houses ? [`${houses} ${houses === 1 ? 'house' : 'houses'}`] : []),
      ...(meets.length ? [`Meets ${listOf(meets)}`] : []),
    ];
    out.push({
      id: 'street:' + name, kind: 'street', name, what: 'Street',
      address: meets.length ? `Meets ${listOf(meets.slice(0, 2))}${meets.length > 2 ? '…' : ''}` : 'Slice Street',
      at, goal: streetGoal(town, at), edges, names: [normalise(name)], info,
    });
  }
  // the shops and town buildings
  for (const s of town.shops) {
    const info = SHOP_INFO[s.kind] ?? { what: 'Shop', words: [], info: [] };
    out.push({
      id: 'shop:' + s.kind, kind: 'shop', name: s.name, what: info.what, address: s.street,
      at: { x: s.cx, y: s.cy }, goal: { pt: s.curb, edge: s.edge }, names: [normalise(s.name), ...info.words.map(normalise)], info: info.info, ref: s.kind,
    });
  }
  // the pizzeria
  {
    const p = town.pizzeria;
    const goal = { pt: { x: town.start.x, y: town.start.y }, edge: snapToRoad(town.start, town).edge };
    out.push({
      id: 'pizzeria', kind: 'pizzeria', name: 'Pizzeria Pool', what: 'Pizzeria (yours!)', address: town.edges[goal.edge]?.name ?? 'Slice Street',
      at: { x: p.cx, y: p.cy }, goal, names: ['pizzeria pool', 'pizzeria', 'pizza', 'pizza place', 'pizza shop', 'pizza restaurant', 'restaurant', 'my pizzeria', 'my restaurant', 'pool'],
      info: ['Your own pizzeria: build pizzas to order', 'Every delivery starts here', 'The car park is next door'],
    });
  }
  // landmarks
  const near = (p: Pt) => { const r = snapToRoad(p, town, ['street']); return town.edges[r.edge].name; };
  const landmarks: Omit<Place, 'goal' | 'kind'>[] = [
    { id: 'field', name: 'School Sports Field', what: 'Sports field', address: 'Behind Slice Street School', at: { x: town.field.x, y: town.field.y },
      names: ['sports field', 'school sports field', 'field', 'football', 'football pitch', 'soccer', 'pitch', 'running track', 'track', 'sports'] },
    { id: 'park', name: 'Slice Street Park', what: 'Park', address: 'Off ' + near(town.park[0]), at: { x: town.park[0].x, y: town.park[0].y },
      names: ['slice street park', 'park', 'the park', 'playground', 'grass', 'trees', 'picnic', 'green', 'gardens'], info: ['Open grass you can drive on (slowly!)', 'Trees and a duck pond'] },
    { id: 'pond', name: 'Duck Pond', what: 'Pond', address: 'In Slice Street Park', at: { x: town.pond.x, y: town.pond.y },
      names: ['duck pond', 'pond', 'ducks', 'duck', 'lake', 'water'] },
    { id: 'orchard', name: 'Apple Orchard', what: 'Orchard', address: near({ x: town.orchard.x + town.orchard.w / 2, y: town.orchard.y + town.orchard.h / 2 }),
      at: { x: town.orchard.x + town.orchard.w / 2, y: town.orchard.y + town.orchard.h / 2 }, names: ['apple orchard', 'orchard', 'apples', 'apple', 'fruit trees', 'fruit', 'farm'] },
    { id: 'prison', name: 'Town Prison', what: 'Prison', address: town.prison.street || near({ x: town.prison.cx, y: town.prison.cy }), at: { x: town.prison.cx, y: town.prison.cy },
      names: ['town prison', 'prison', 'jail', 'police', 'police station', 'cell', 'cops'], info: ['Where drivers go if they run from the police', 'Stop at red lights!'] },
    { id: 'carpark', name: 'Pizzeria Car Park', what: 'Car park', address: 'Next to Pizzeria Pool', at: { x: town.carPark.cx, y: town.carPark.cy },
      names: ['pizzeria car park', 'car park', 'parking', 'parking lot', 'park the car', 'carpark'], info: ['Drive in and park anywhere to go into Pizzeria Pool'] },
  ];
  for (const l of landmarks) out.push({ ...l, kind: 'landmark', goal: streetGoal(town, l.at) });
  // the roundabouts
  town.roundabouts.forEach((R, i) => {
    const n = town.nodes[R.nodes[0]];
    const e = town.edges.find((x) => x.kind === 'ring' && x.a === n.id)!;
    out.push({
      id: 'ring:' + i, kind: 'roundabout', name: R.name, what: 'Roundabout', address: [...new Set(R.nodes.flatMap((k) => town.nodes[k].adj.map((a) => town.edges[a.edge]).filter((x) => x.kind === 'street').map((x) => x.name)))].join(', '),
      at: { x: R.x, y: R.y }, goal: { pt: pointAt(e.pts, e.len / 2), edge: e.id }, names: [normalise(R.name), ...ROUNDABOUT_WORDS],
    });
  });
  // the highway
  {
    const edges = town.edges.filter((e) => e.kind === 'highway').map((e) => e.id);
    if (edges.length) {
      const at = centreOf(town, edges);
      const r = snapToRoad(at, town, ['highway']);
      // the streets its slip roads come off
      const off = [...new Set(town.edges.filter((e) => e.kind === 'ramp').flatMap((e) => [e.a, e.b])
        .flatMap((n) => town.nodes[n].adj.map((x) => town.edges[x.edge])).filter((e) => e.kind === 'street').map((e) => e.name))];
      out.push({ id: 'highway', kind: 'highway', name: HIGHWAY, what: 'Highway to the next towns', address: `Slip roads off ${listOf(off)}`,
        at, goal: { pt: r.pt, edge: r.edge }, edges, names: [normalise(HIGHWAY), 'coast road', 'the coast road', 'a1', ...HIGHWAY_WORDS],
        info: ['The fast way along the coast and on to the next towns', `Junctions ${town.exits.length ? [...new Set(town.exits.map((x) => x.no))].join(', ') : ''} with slip roads on and off`] });
    }
  }
  // every house
  for (const h of town.houses) {
    out.push({
      id: 'house:' + h.id, kind: 'house', name: h.label, what: 'House', address: h.label,
      at: { x: h.cx, y: h.cy }, goal: { pt: h.curb, edge: h.edge }, names: [normalise(h.label)], ref: h.id,
    });
  }
  return out;
}

export const PLACES: Place[] = buildPlaces();
export const PLACE_BY: Record<string, Place> = Object.fromEntries(PLACES.map((p) => [p.id, p]));

/** "My house" as a place. */
export function homePlace(h: House): Place {
  return {
    id: 'home', kind: 'home', name: 'My house', what: 'Your house', address: h.label, at: { x: h.cx, y: h.cy },
    goal: { pt: h.curb, edge: h.edge }, names: ['my house', 'home', 'my home', 'house', 'where i live', 'my room', 'mine'], ref: h.id,
    info: ['Your room: reviews, photos, your menu', 'Chef Challenges and playing with friends'],
  };
}

/**
 * Another player's house while they're at home: found by their name ("sam", "sam's house", "take me to sam").
 * Only real players' houses are places you can visit.
 */
export function playerPlace(name: string, h: House): Place {
  const n = normalise(name) || 'player';
  return {
    id: 'player:' + h.id, kind: 'player', name: `${name}’s house`, what: `${name} is at home`, address: h.label,
    at: { x: h.cx, y: h.cy }, goal: { pt: h.curb, edge: h.edge }, ref: h.id,
    names: [n, `${n} house`, `${n}s house`, `${n} home`, `${n}s home`, `${n}s`],
    info: [`${name} is in their house right now`, 'Drive there and stop by the door to visit'],
  };
}

const HOME_WORDS = new Set(['my house', 'home', 'my home', 'house', 'where i live', 'my room', 'go home', 'my place', 'mine', 'my']);

/**
 * Where to drive for a place, from where you are: a street's nearest junction (a little way into the street),
 * anything else's own kerb.
 */
export function goalFor(p: Place, from: Pt | null, town: Town = TOWN, dist?: (g: Goal) => number): Goal {
  if (!from || !p.edges?.length) return p.goal;
  // already on it: it's right here
  const here = snapToRoad(from, town);
  if (p.edges.includes(here.edge)) return { pt: here.pt, edge: here.edge };
  let best = p.goal, bd = Infinity;
  for (const id of p.edges) {
    const e = town.edges[id];
    for (const s of [Math.min(70, e.len / 2), Math.max(e.len / 2, e.len - 70)]) {
      const q = pointAt(e.pts, s);
      const g = { pt: { x: q.x, y: q.y }, edge: id };
      const d = dist ? dist(g) : Math.hypot(q.x - from.x, q.y - from.y);
      if (d < bd) { bd = d; best = g; }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------------------------------------------
// Search

const GOOD = 0.74;
const MAYBE = 0.42;

/** Search for places: see the top of this file. `typing`: the last word may be unfinished (live suggestions). */
export function searchPlaces(raw: string, opts: SearchOpts = {}, places: readonly Place[] = PLACES, typing = false): SearchResult {
  const norm = normalise(raw);
  const wantsDirections = DIRECTIONS.some((p) => hasPhrase(norm, p));
  const wantsNearest = NEAREST.some((p) => hasPhrase(norm, p));
  const limit = opts.limit ?? 8;
  const bare = stripFiller(raw);
  const homeAsked = HOME_WORDS.has(bare) || /\b(my (house|home|place|room)|where i live)\b/.test(norm) || (wantsDirections && bare === 'home');
  const query = expand(stripFiller(raw));
  const res: SearchResult = { query, wantsDirections, wantsNearest, hits: [], didYouMean: [] };
  if (homeAsked) {
    if (opts.home) res.hits.push({ place: homePlace(opts.home), score: 1 });
    else res.note = 'You haven’t picked your house yet. Choose one from “My house” on the title screen.';
    if (!query || HOME_WORDS.has(query)) return res;
  }
  if (!query) return res;
  const pool = [...(opts.players ?? []), ...(opts.home ? [homePlace(opts.home)] : []), ...places];
  const dist = (p: Place) => (opts.distance ? opts.distance(p) : opts.from ? Math.hypot(p.at.x - opts.from.x, p.at.y - opts.from.y) : 0);

  // an address: "12 curly lane", "no 12 curly", "curly lane 12" (but not a place whose name has a number: "a1")
  let num = -1, streetQ = '';
  const named = pool.some((p) => p.kind !== 'house' && p.names.includes(query));
  const lead = named ? null : /^(\d+)\s*(.*)$/.exec(query), trail = named ? null : /^(.*\D)\s*(\d+)$/.exec(query);
  if (lead) { num = Number(lead[1]); streetQ = lead[2].trim(); } else if (trail) { num = Number(trail[2]); streetQ = trail[1].trim(); }
  if (num >= 0) {
    const houses = pool.filter((p) => p.kind === 'house');
    if (!streetQ) {
      // just a number: every house with it
      const all = houses.filter((p) => (typing ? p.name.split(' ')[0].startsWith(String(num)) : p.name.startsWith(num + ' ')));
      res.hits = all.map((place) => ({ place, score: 0.8 })).sort((a, b) => dist(a.place) - dist(b.place)).slice(0, limit);
      if (!res.hits.length) res.note = `There’s no house number ${num} in Slice Street.`;
      return res;
    }
    const streets = rank(streetQ, pool.filter((p) => p.kind === 'street'), typing);
    const st = streets[0];
    if (st && st.score >= GOOD) {
      const on = houses.filter((p) => p.address.endsWith(' ' + st.place.name));
      const exact = on.find((p) => p.name === `${num} ${st.place.name}`);
      if (exact) { res.hits = [{ place: exact, score: 1 }]; return res; }
      // the street's houses starting with what you typed (typing "1" on the way to "12"), else the nearest numbers
      const starts = typing ? on.filter((p) => String(p.name.split(' ')[0]).startsWith(String(num))) : [];
      const n = (p: Place) => Number(p.name.split(' ')[0]);
      const close = (starts.length ? starts : [...on].sort((a, b) => Math.abs(n(a) - num) - Math.abs(n(b) - num))).slice(0, 4);
      if (starts.length) { res.hits = close.map((place) => ({ place, score: 0.8 })); return res; }
      res.note = `There’s no number ${num} on ${st.place.name}.`;
      res.didYouMean = close.map((place) => ({ place, score: 0.5 }));
      if (!res.didYouMean.length) res.didYouMean = [st];
      return res;
    }
    res.note = `There’s no street called “${titleCase(streetQ)}” in Slice Street.`;
    res.didYouMean = streets.filter((h) => h.score >= MAYBE).slice(0, 3);
    return res;
  }

  // everything else: names and everyday words (no houses unless you typed a number)
  const ranked = rank(query, pool.filter((p) => p.kind !== 'house'), typing);
  let hits = ranked.filter((h) => h.score >= GOOD);
  // a spot-on match pushes out the ones that are only typo-close ("work" is the office, not "walk")
  if (hits.length) hits = hits.filter((h) => h.score >= hits[0].score - 0.2);
  // "reel street": if you named a road type, only roads count as a good match
  const qt = query.split(' ');
  const roadAsked = qt.length > 1 && ROAD_WORDS.has(qt[qt.length - 1]) && qt[qt.length - 1] !== 'loop' && qt[qt.length - 1] !== 'circle';
  if (roadAsked) {
    const nameWords = qt.filter((w) => !ROAD_WORDS.has(w));
    // the name part has to match a real street's name part, not just the "street"
    hits = hits.filter((h) => h.place.kind !== 'street' || nameWords.every((w) => h.place.name.toLowerCase().split(' ').some((x) => wordSim(w, x, typing) >= 0.7)));
  }
  if (wantsNearest || (opts.from && hits.length > 1 && hits.every((h) => h.place.kind === 'roundabout'))) {
    // among the matches that are about as good as the best one, the nearest first
    const top = hits[0]?.score ?? 0;
    hits = hits.filter((h) => h.score >= Math.min(top, 0.9) - 0.08).sort((a, b) => dist(a.place) - dist(b.place));
  }
  res.hits = hits.slice(0, limit);
  if (!res.hits.length) {
    let maybe = ranked.filter((h) => h.score >= MAYBE);
    // you asked for a street: suggest streets first
    if (roadAsked) {
      const type = qt[qt.length - 1];
      const streets = rank(query, pool.filter((p) => p.kind === 'street'), typing)
        .map((h) => ({ ...h, score: h.score + (h.place.name.toLowerCase().endsWith(' ' + type) ? 0.15 : 0) }))
        .sort((a, b) => b.score - a.score);
      maybe = [...streets.slice(0, 3), ...maybe.filter((h) => h.place.kind !== 'street')].filter((h) => h.score >= MAYBE - 0.1);
    }
    res.didYouMean = dedupeHits(maybe).slice(0, 3);
    res.note = roadAsked ? `There’s no ${titleCase(query)} in Slice Street.` : `Nothing called “${raw.trim().replace(/[?!.]+$/, '')}” in Slice Street.`;
  }
  return res;
}

function dedupeHits(h: Hit[]): Hit[] {
  const seen = new Set<string>();
  return h.filter((x) => (seen.has(x.place.id) ? false : (seen.add(x.place.id), true)));
}

/** Every place scored against the query, best first. */
function rank(q: string, places: readonly Place[], typing: boolean): Hit[] {
  const out: Hit[] = [];
  for (const place of places) {
    let best = 0;
    place.names.forEach((n, i) => {
      // the place's own name counts a touch more than a word for it
      const s = nameSim(q, n, typing) * (i === 0 ? 1 : 0.97);
      if (s > best) best = s;
    });
    if (best > 0.3) out.push({ place, score: best });
  }
  return out.sort((a, b) => b.score - a.score || order(a.place) - order(b.place));
}

/** On a tie: buildings first, then streets, then the rest. */
const order = (p: Place) => ({ player: 0, shop: 0, pizzeria: 0, home: 0, landmark: 1, street: 2, roundabout: 3, highway: 3, house: 4 })[p.kind];

const titleCase = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** For tests and the UI: the building names in town. */
export const BUILDING_NAMES = Object.values(SHOP_NAMES);
