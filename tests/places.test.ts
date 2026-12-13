import { describe, expect, it } from 'vitest';
import { HOUSES, TOWN, projectOn, type House } from '../src/game/drive';
import { PLACES, editDistance, goalFor, normalise, searchPlaces, stripFiller } from '../src/game/places';
import {
  WAYPOINT_REACHED, aheadOnRoute, distancesFrom, fmtDistance, fmtDriveTime, reachedWaypoint, routeBetween, slicePts, snapToRoad, type Waypoint,
} from '../src/game/directions';

const top = (q: string, o = {}) => searchPlaces(q, { from: TOWN.start, ...o }).hits[0]?.place;

describe('Slice Maps: understanding the question', () => {
  it('takes out the asking words', () => {
    expect(stripFiller('Where is the Reel Street?')).toBe('reel street');
    expect(stripFiller('take me to the bank')).toBe('bank');
    expect(stripFiller('How do I get to the hospital?')).toBe('hospital');
    expect(stripFiller("where's the post office")).toBe('post office');
    expect(stripFiller('nearest gas station please')).toBe('gas station');
    expect(stripFiller('can you show me Bakery Bay')).toBe('bakery bay');
    // only whole words: "to" in "Tower" stays
    expect(stripFiller('to Tower Road')).toBe('tower road');
  });

  it('normalises case, quotes and punctuation', () => {
    expect(normalise('  Bakery   BAY!! ')).toBe('bakery bay');
    expect(normalise('Where’s')).toBe('where is');
  });

  it('knows when you want directions, or the nearest', () => {
    expect(searchPlaces('take me to the bank').wantsDirections).toBe(true);
    expect(searchPlaces('how do I get to the hospital').wantsDirections).toBe(true);
    expect(searchPlaces('bank').wantsDirections).toBe(false);
    expect(searchPlaces('nearest gas station').wantsNearest).toBe(true);
  });

  it('counts a swap of two letters as one typo', () => {
    expect(editDistance('bakery', 'bakery')).toBe(0);
    expect(editDistance('bakry', 'bakery')).toBe(1);
    expect(editDistance('bnak', 'bank')).toBe(1);
  });
});

describe('Slice Maps: finding places', () => {
  it('finds buildings by name, with typos', () => {
    expect(top('bakery bay')?.id).toBe('shop:Bakery');
    expect(top('Bakery Bay')?.name).toBe('Bakery Bay');
    expect(top('bakry bay')?.id).toBe('shop:Bakery');
    expect(top('sundae shore')?.id).toBe('shop:IceCream');
    expect(top('golden coin bnak')?.id).toBe('shop:Bank');
  });

  it('understands everyday words for places', () => {
    const cases: [string, string][] = [
      ['gas', 'shop:Gas'], ['petrol', 'shop:Gas'], ['fuel', 'shop:Gas'], ['nearest gas station', 'shop:Gas'],
      ['doctor', 'shop:Hospital'], ['money', 'shop:Bank'], ['mail', 'shop:PostOffice'], ['haircut', 'shop:Salon'],
      ['ice cream', 'shop:IceCream'], ['cake', 'shop:Bakery'], ['bread', 'shop:Bakery'], ['cars', 'shop:Garage'],
      ['licence', 'shop:TownHall'], ['office', 'shop:Office'], ['work', 'shop:Office'], ['take me to the bank', 'shop:Bank'],
      ['how do I get to the hospital', 'shop:Hospital'], ['the pizzeria', 'pizzeria'], ['school', 'shop:School'], ['park', 'park'],
      ['duck pond', 'pond'], ['highway', 'highway'], ['coast road', 'highway'], ['coast road a1', 'highway'], ['a1', 'highway'], ['motorway', 'highway'], ['groceries', 'shop:Market'],
    ];
    for (const [q, id] of cases) expect(top(q)?.id, q).toBe(id);
  });

  it('finds every street by its name, short or long', () => {
    for (const s of TOWN.streets) expect(top(s)?.id, s).toBe('street:' + s);
    expect(top('where is curly lane?')?.id).toBe('street:Curly Lane');
    expect(top('piston rd')?.id).toBe('street:Piston Road');
    expect(top('sugar loaf row')?.id).toBe('street:Sugar Loaf Row');
    // the right name with the wrong road type still finds it
    expect(top('curly street')?.id).toBe('street:Curly Lane');
    expect(top('hope road')?.id).toBe('street:Hope Street');
  });

  it('a street knows all its pieces of road', () => {
    const p = PLACES.find((x) => x.id === 'street:High Street')!;
    expect(p.edges!.length).toBe(TOWN.edges.filter((e) => e.name === 'High Street' && e.kind === 'street').length);
    expect(p.edges!.length).toBeGreaterThan(1);
  });

  it('never makes up a street: "reel street" offers real ones instead', () => {
    const r = searchPlaces('where is reel street?', { from: TOWN.start });
    expect(r.query).toBe('reel street');
    expect(r.hits).toEqual([]);
    expect(r.note).toMatch(/no Reel Street/);
    expect(r.didYouMean.length).toBeGreaterThan(0);
    for (const h of r.didYouMean) expect(PLACES).toContain(h.place);
    // streets called "… Street" first
    expect(r.didYouMean[0].place.name).toMatch(/ Street$/);
    expect(TOWN.streets).toContain(r.didYouMean[0].place.name);
  });

  it('says so when nothing matches', () => {
    const r = searchPlaces('zebra crossing');
    expect(r.hits).toEqual([]);
    expect(r.note).toMatch(/Nothing called/);
    expect(searchPlaces('').hits).toEqual([]);
    expect(searchPlaces('where is the?').hits).toEqual([]);
  });

  it('finds house addresses, and says when a number is not on the street', () => {
    const h = HOUSES[5];
    expect(top(h.label)?.id).toBe('house:' + h.id);
    expect(top(h.label.toLowerCase().replace(/ /g, '  '))?.id).toBe('house:' + h.id);
    expect(top(`take me to ${h.label}`)?.id).toBe('house:' + h.id);
    // a number nobody lives at
    const nums = new Set(HOUSES.filter((x) => x.street === h.street).map((x) => x.num));
    let missing = 1;
    while (nums.has(missing)) missing++;
    const r = searchPlaces(`${missing} ${h.street}`);
    expect(r.hits).toEqual([]);
    expect(r.note).toContain(`no number ${missing} on ${h.street}`);
    expect(r.didYouMean.length).toBeGreaterThan(0);
    for (const d of r.didYouMean) expect(d.place.address.endsWith(h.street)).toBe(true);
    // a street that isn't there
    expect(searchPlaces('12 reel street').note).toMatch(/no street called/);
  });

  it('finds your house, or explains you have none yet', () => {
    const home: House = HOUSES[3];
    expect(searchPlaces('my house', { home }).hits[0].place.address).toBe(home.label);
    expect(searchPlaces('take me home', { home }).hits[0].place.kind).toBe('home');
    const none = searchPlaces('my house', { home: null });
    expect(none.hits).toEqual([]);
    expect(none.note).toMatch(/picked your house/);
  });

  it('suggests as you type, and sorts "nearest" by distance', () => {
    const r = searchPlaces('bak', {}, PLACES, true);
    expect(r.hits[0].place.id).toBe('shop:Bakery');
    const from = TOWN.roundabouts[TOWN.roundabouts.length - 1];
    const near = searchPlaces('nearest roundabout', { from });
    expect(near.hits.length).toBe(TOWN.roundabouts.length);
    expect(near.hits[0].place.name).toBe(from.name);
  });

  it('every place has a goal next to a road it can be driven to', () => {
    for (const p of PLACES) {
      const e = TOWN.edges[p.goal.edge];
      expect(e, p.id).toBeTruthy();
      expect(projectOn(e.pts, p.goal.pt).d, p.id).toBeLessThan(e.hw + 4);
    }
  });
});

describe('Directions along the roads', () => {
  const bank = PLACES.find((p) => p.id === 'shop:Bank')!;

  it('slices a polyline both ways', () => {
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }];
    expect(slicePts(pts, 5, 15)).toEqual([{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 15, y: 0 }]);
    expect(slicePts(pts, 15, 5)).toEqual([{ x: 15, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }]);
  });

  it('routes from the pizzeria to the bank along the roads', () => {
    const r = routeBetween(TOWN.start, bank.goal)!;
    expect(r).toBeTruthy();
    const crow = Math.hypot(bank.goal.pt.x - TOWN.start.x, bank.goal.pt.y - TOWN.start.y);
    expect(r.length).toBeGreaterThanOrEqual(crow - 1);
    expect(r.length).toBeLessThan(crow * 3);
    expect(r.seconds).toBeGreaterThan(5);
    // it starts at the car and ends at the bank's kerb
    expect(Math.hypot(r.pts[0].x - TOWN.start.x, r.pts[0].y - TOWN.start.y)).toBeLessThan(TOWN.lane + 2);
    expect(r.pts[r.pts.length - 1]).toEqual(bank.goal.pt);
    // every point but the last is on a road
    for (const p of r.pts.slice(0, -1)) expect(snapToRoad(p).pt.x).toBeCloseTo(p.x, 0);
    // no jumps: the pieces join up
    for (let i = 1; i < r.pts.length; i++) expect(Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y)).toBeLessThan(60);
  });

  it('a route is about as long as the road distance it reports', () => {
    const r = routeBetween(TOWN.start, bank.goal)!;
    let L = 0;
    for (let i = 1; i < r.pts.length; i++) L += Math.hypot(r.pts[i].x - r.pts[i - 1].x, r.pts[i].y - r.pts[i - 1].y);
    expect(Math.abs(L - r.length)).toBeLessThan(TOWN.lane * 2 + 5);
    const d = distancesFrom(TOWN.start)(bank.goal);
    expect(Math.abs(d - r.length)).toBeLessThan(TOWN.lane * 2 + 5);
  });

  it('goes round roundabouts the right way', () => {
    const R = TOWN.roundabouts[0];
    const ring = TOWN.edges.filter((e) => e.kind === 'ring' && R.nodes.includes(e.a));
    // from the start of an arc to just before its start: the long way round, never backwards
    const e = ring[0];
    const from = e.pts[Math.floor(e.pts.length / 2)];
    const to = { pt: e.pts[1], edge: e.id };
    const r = routeBetween(from, to)!;
    expect(r.length).toBeGreaterThan(e.len);
  });

  it('a street goal is its nearest end, or right here when you are on it', () => {
    const high = PLACES.find((p) => p.id === 'street:High Street')!;
    const onIt = TOWN.edges[high.edges![1]].pts[3];
    expect(goalFor(high, onIt).edge).toBe(high.edges![1]);
    const far = goalFor(high, TOWN.start, TOWN, distancesFrom(TOWN.start));
    expect(high.edges).toContain(far.edge);
  });

  it('the guide arrow looks ahead along the route', () => {
    const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
    expect(aheadOnRoute(pts, { x: 10, y: 5 }, 50)).toEqual({ x: 60, y: 0 });
    expect(aheadOnRoute(pts, { x: 90, y: 0 }, 50)).toEqual({ x: 100, y: 40 });
    expect(aheadOnRoute(pts, { x: 100, y: 90 }, 500)).toEqual({ x: 100, y: 100 });
  });

  it('knows when you reached a waypoint', () => {
    const w: Waypoint = { id: bank.id, name: bank.name, icon: bank.icon, goal: bank.goal, pin: bank.at };
    expect(reachedWaypoint(bank.goal.pt, w)).toBe(true);
    expect(reachedWaypoint({ x: bank.goal.pt.x + WAYPOINT_REACHED + 5, y: bank.goal.pt.y }, w)).toBe(false);
    expect(reachedWaypoint(TOWN.start, w)).toBe(false);
  });

  it('formats distances and drive times', () => {
    expect(fmtDistance(1234)).toBe('120 m');
    expect(fmtDistance(15000)).toBe('1.5 km');
    expect(fmtDriveTime(21)).toBe('20 s');
    expect(fmtDriveTime(80)).toBe('1.5 min');
  });
});
