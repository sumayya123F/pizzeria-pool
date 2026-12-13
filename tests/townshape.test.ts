import { describe, expect, it } from 'vitest';
import { HIGHWAY, TOWN, footCorners, inSea, projectOn, roadSD, type Footprint } from '../src/game/drive';

// The shape of the town: a messy seaside town with real street names, the Coast Road (A1) along its north side
// and slip roads down into it.

const buildings = (): [string, Footprint][] => [
  ...TOWN.houses.map((h) => [h.id, h] as [string, Footprint]),
  ...TOWN.shops.map((s) => ['shop:' + s.kind, s] as [string, Footprint]),
  ['pizzeria', TOWN.pizzeria], ['school', TOWN.school], ['car park', TOWN.carPark],
];

/** Every node you can reach from `from` along any road. */
function reach(from: number) {
  const seen = new Set([from]), todo = [from];
  while (todo.length) for (const { to } of TOWN.nodes[todo.pop()!].adj) if (!seen.has(to)) { seen.add(to); todo.push(to); }
  return seen;
}

const PIZZA = /pizza|crust|dough|cheese|mozzarella|pepperoni|basil|tomato|olive|oregano|garlic|pesto|calzone|margherita|parmesan|ricotta|mushroom|onion|pepper|topping|sauce|salami|anchov|truffle|rocket|caper|slice/i;

describe('the shape of the town', () => {
  it('has no building on a road or in the sea', () => {
    for (const [id, f] of buildings()) {
      for (const p of [{ x: f.cx, y: f.cy }, ...footCorners(f)]) {
        expect(roadSD(TOWN, p.x, p.y).d, id).toBeGreaterThan(0);
        expect(inSea(p), id).toBe(false);
      }
    }
  });

  it('keeps every road on dry land', () => {
    for (const e of TOWN.edges) for (const p of e.pts) expect(inSea(p), `${e.name} ${e.id}`).toBe(false);
    for (const t of TOWN.trees) expect(inSea(t)).toBe(false);
  });

  it('is all one road network: every junction, house and shop can be driven to', () => {
    const all = reach(TOWN.edges[0].a);
    expect(all.size).toBe(TOWN.nodes.filter((n) => n.adj.length).length);
    for (const h of [...TOWN.houses, ...TOWN.shops]) expect(all.has(TOWN.edges[h.edge].a)).toBe(true);
  });

  it('is not a square grid: streets run at many angles, with curves, closes and T-junctions', () => {
    const streets = TOWN.edges.filter((e) => e.kind === 'street');
    const bearing = (e: (typeof streets)[number]) => {
      const a = e.pts[0], b = e.pts[e.pts.length - 1];
      return ((Math.atan2(b.y - a.y, b.x - a.x) % Math.PI) + Math.PI) % Math.PI;
    };
    // no two directions dominate: at least 8 of 12 15-degree buckets are used
    const buckets = new Set(streets.map((e) => Math.floor(bearing(e) / (Math.PI / 12))));
    expect(buckets.size).toBeGreaterThanOrEqual(8);
    // T-junctions (three roads meeting, not at a roundabout) and closes ending in a turning head
    const tees = TOWN.nodes.filter((n) => n.adj.length === 3 && n.adj.every(({ edge }) => TOWN.edges[edge].kind === 'street'));
    expect(tees.length).toBeGreaterThanOrEqual(4);
    expect(TOWN.bulbs.length).toBeGreaterThanOrEqual(4);
  });

  it('joins the highway only by slip roads, with a numbered sign before each junction', () => {
    const ramps = TOWN.edges.filter((e) => e.kind === 'ramp');
    const kindsAt = (n: number) => new Set(TOWN.nodes[n].adj.map(({ edge }) => TOWN.edges[edge].kind));
    for (const r of ramps) {
      const ends = [kindsAt(r.a), kindsAt(r.b)];
      expect(ends.some((k) => k.has('highway')), `ramp ${r.id}`).toBe(true);
      expect(ends.some((k) => k.has('street')), `ramp ${r.id}`).toBe(true);
    }
    // no street touches the highway directly
    for (const n of TOWN.nodes) {
      const k = kindsAt(n.id);
      expect(k.has('highway') && k.has('street'), `node ${n.id}`).toBe(false);
    }
    // each junction has a slip road on and off, both ways, from one place in town
    const towns = new Map<number, number>();
    for (const r of ramps) { const t = kindsAt(r.a).has('street') ? r.a : r.b; towns.set(t, (towns.get(t) ?? 0) + 1); }
    expect(towns.size).toBeGreaterThanOrEqual(3);
    for (const n of towns.values()) expect(n).toBe(2);
    const numbers = new Set(TOWN.exits.map((x) => x.no));
    expect(numbers.size).toBe(towns.size);
    for (const no of numbers) {
      const signs = TOWN.exits.filter((x) => x.no === no);
      expect(signs.length).toBeGreaterThanOrEqual(1);
      for (const s of signs) {
        expect(s.to.length).toBeGreaterThan(0);
        expect(roadSD(TOWN, s.x, s.y).d).toBeGreaterThan(10);
      }
    }
    // the highway carries on off the map, to the next towns
    const hwy = TOWN.edges.filter((e) => e.kind === 'highway');
    expect(new Set(hwy.map((e) => e.name))).toEqual(new Set([HIGHWAY]));
    expect(TOWN.tails).toHaveLength(2);
    for (const t of TOWN.tails) {
      const end = t[t.length - 1];
      expect(end.x < 0 || end.x > TOWN.w || end.y < 0 || end.y > TOWN.h).toBe(true);
    }
  });

  it('gives each street one name, and each name to one street', () => {
    for (const name of TOWN.streets) {
      const es = TOWN.edges.filter((e) => e.name === name && e.kind === 'street');
      expect(es.length, name).toBeGreaterThan(0);
      // the pieces of a street join up end to end
      const nodes = new Set([es[0].a, es[0].b]);
      let grew = true;
      while (grew) {
        grew = false;
        for (const e of es) if ((nodes.has(e.a) || nodes.has(e.b)) && !(nodes.has(e.a) && nodes.has(e.b))) { nodes.add(e.a); nodes.add(e.b); grew = true; }
      }
      for (const e of es) expect(nodes.has(e.a) && nodes.has(e.b), name).toBe(true);
    }
    expect(new Set(TOWN.streets).size).toBe(TOWN.streets.length);
    expect(new Set(TOWN.roundabouts.map((r) => r.name)).size).toBe(TOWN.roundabouts.length);
  });

  it('names streets like a real town: only one pizza name, by the pizzeria', () => {
    const names = [...TOWN.streets, ...TOWN.roundabouts.map((r) => r.name), HIGHWAY];
    const pizza = names.filter((n) => PIZZA.test(n));
    expect(pizza.length).toBeLessThanOrEqual(1);
    const start = TOWN.edges[projectStreet()];
    if (pizza.length) expect(start.name).toBe(pizza[0]);
  });

  it('puts each place on a street that suits it', () => {
    const on = (kind: string) => TOWN.shops.find((s) => s.kind === kind)!.street;
    expect(on('Salon')).toBe('Curly Lane');
    expect(on('Bakery')).toBe('Sugar Loaf Row');
    expect(on('IceCream')).toBe('Seaside Walk');
    expect(on('Cafe')).toBe('Espresso Row');
    expect(on('Bank')).toBe('Coin Street');
    expect(on('Hospital')).toBe('Hope Street');
    expect(on('Library')).toBe('Willow Lane');
    expect(on('Gas')).toBe('Piston Road');
    expect(on('Garage')).toBe('Piston Road');
    expect(on('PostOffice')).toBe('Letterbox Lane');
    expect(on('Market')).toBe('High Street');
    // the school on School Lane, the duck pond off Duckpond Drive
    const nearest = (p: { x: number; y: number }) => TOWN.edges.filter((e) => e.kind === 'street').sort((a, b) => projectOn(a.pts, p).d - projectOn(b.pts, p).d)[0].name;
    expect(nearest({ x: TOWN.school.cx, y: TOWN.school.cy })).toBe('School Lane');
    expect(TOWN.streets).toContain('Duckpond Drive');
    expect(projectOn(TOWN.edges.find((e) => e.name === 'Duckpond Drive')!.pts, TOWN.pond).d).toBeLessThan(300);
  });
});

/** The edge the pizzeria's car starts on. */
function projectStreet() {
  return TOWN.edges.filter((e) => e.kind === 'street').sort((a, b) => projectOn(a.pts, TOWN.start).d - projectOn(b.pts, TOWN.start).d)[0].id;
}
