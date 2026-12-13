import { describe, expect, it } from 'vitest';
import { HOUSES } from '../src/game/drive';
import { PLANS, findSpot, floorOf, footprint, mirrored, planFor, roomAt, spotAt, standAt, type Plan, type SpotId } from '../src/game/home';

const ALL_SPOTS: SpotId[] = ['out', 'cook', 'recipes', 'pantry', 'friends', 'reviews', 'menu', 'photos', 'challenges', 'maps', 'sleep', 'chefbook', 'decor', 'sound', 'books', 'read', 'mirror'];

describe('houses', () => {
  it('come in five kinds, each either way round, spread over the town', () => {
    const kinds = new Set(HOUSES.map((h) => planFor(h.id).id));
    expect(kinds).toEqual(new Set(['cottage', 'bungalow', 'townhouse', 'loft', 'villa']));
    const layouts = new Set(HOUSES.map((h) => planFor(h.id).id + (planFor(h.id).mirror ? '<' : '>')));
    expect(layouts.size).toBeGreaterThanOrEqual(9);
    expect(planFor(HOUSES[0].id)).toBe(planFor(HOUSES[0].id));
  });

  it('turns round left to right, keeping the front door in the middle', () => {
    const p = PLANS.cottage, m = mirrored(p);
    expect(m.mirror).toBe(true);
    const k = p.rooms.find((r) => r.kind === 'kitchen')!, mk = m.rooms.find((r) => r.kind === 'kitchen')!;
    expect(mk.x0).toBe(-k.x1);
    expect(m.furn.find((f) => f.kind === 'frontdoor')!.x).toBeCloseTo(0);
    expect(mirrored(m).furn.map((f) => [f.x, f.z])).toEqual(p.furn.map((f) => [f.x + 0, f.z]));
  });

  // every plan, and every house in town (some of them the other way round)
  const all = new Set<Plan>([...Object.values(PLANS), ...Object.values(PLANS).map(mirrored), ...HOUSES.map((h) => planFor(h.id))]);
  for (const plan of all) {
    describe(plan.name + (plan.mirror ? ' (the other way round)' : ''), () => {
      it('has a kitchen, a bedroom, a library and a bathroom', () => {
        const kinds = new Set(plan.rooms.map((r) => r.kind));
        for (const k of ['kitchen', 'bedroom', 'library', 'bathroom', 'living'] as const) expect(kinds.has(k), k).toBe(true);
        if (plan.floors > 1) expect(plan.stairs).toBeTruthy();
      });

      it('has everything to do in it', () => {
        for (const s of ALL_SPOTS) expect(plan.furn.some((f) => f.spot === s), s).toBe(true);
        if (plan.floors > 1) for (const s of ['up', 'down'] as const) expect(plan.furn.some((f) => f.spot === s), s).toBe(true);
      });

      it('keeps the furniture inside the house, not on top of other furniture', () => {
        for (const f of plan.furn) {
          const b = footprint(f);
          expect(b.x0, f.id).toBeGreaterThanOrEqual(plan.bounds.x0);
          expect(b.x1, f.id).toBeLessThanOrEqual(plan.bounds.x1);
          expect(b.z0, f.id).toBeGreaterThanOrEqual(plan.bounds.z0);
          expect(b.z1, f.id).toBeLessThanOrEqual(plan.bounds.z1);
          const room = plan.rooms.find((r) => r.id === f.room)!;
          expect(roomAt(plan, f.floor, f), f.id).toBe(room);
        }
        const solid = plan.furn.filter((f) => f.solid);
        for (const a of solid) for (const c of solid) {
          if (a === c || a.floor !== c.floor) continue;
          const p = footprint(a), q = footprint(c);
          const overlap = p.x0 < q.x1 - 0.01 && q.x0 < p.x1 - 0.01 && p.z0 < q.z1 - 0.01 && q.z0 < p.z1 - 0.01;
          expect(overlap, `${a.id} and ${c.id}`).toBe(false);
        }
      });

      it('lets you walk from the front door to everything, upstairs too', () => {
        const starts = [plan.inside, plan.stairs?.top];
        for (const f of plan.furn.filter((x) => x.spot)) {
          const fl = floorOf(plan, f.floor);
          const spot = standAt(plan, f);
          expect(fl.walkable(spot), `${f.id} stand`).toBe(true);
          const path = fl.pathTo(starts[f.floor]!, spot);
          expect(path.length, f.id).toBeGreaterThan(0);
          const end = path[path.length - 1];
          expect(Math.hypot(end.x - spot.x, end.z - spot.z), f.id).toBeLessThan(0.01);
          expect(spotAt(plan, f.floor, spot)?.spot, f.id).toBe(f.spot);
        }
      });

      it('can find every room on foot', () => {
        for (const r of plan.rooms) {
          const fl = floorOf(plan, r.floor);
          const mid = fl.nearestWalkable({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 });
          expect(roomAt(plan, r.floor, mid)?.id, r.id).toBe(r.id);
          expect(fl.pathTo(r.floor ? plan.stairs!.top : plan.inside, mid).length, r.id).toBeGreaterThan(0);
        }
      });

      it('finds things by what they do', () => {
        expect(findSpot(plan, 'cook', 0)?.kind).toBe('stove');
        expect(findSpot(plan, 'read', 0)?.kind).toBe('armchair');
      });
    });
  }
});

import { GROCERY_BY } from '../src/game/grocery';
import { RECIPES, cookFrom, missingFor, recipesFor } from '../src/game/recipes';
import { BUSINESSES } from '../src/businesses';

describe('the recipe book', () => {
  it('only uses things sold at the market', () => {
    for (const r of RECIPES) for (const id of Object.keys(r.needs)) expect(GROCERY_BY[id], `${r.id}: ${id}`).toBeTruthy();
  });
  it('has recipes for every shop, plus everyday ones', () => {
    for (const b of BUSINESSES) {
      const list = recipesFor(b.id);
      expect(list.filter((r) => r.shop === b.id).length, b.id).toBeGreaterThanOrEqual(2);
      expect(list.some((r) => r.shop === 'all')).toBe(true);
      expect(list.every((r) => r.shop === b.id || r.shop === 'all')).toBe(true);
    }
  });
  it('uses up what you cook with, and says what is missing', () => {
    const r = RECIPES.find((x) => x.id === 'toast-jam')!;
    expect(missingFor(r, { 'white-loaf': 1 })).toEqual({ jam: 1, butter: 1 });
    expect(cookFrom(r, { 'white-loaf': 1 })).toBeNull();
    expect(cookFrom(r, { 'white-loaf': 2, jam: 1, butter: 1, milk: 3 })).toEqual({ 'white-loaf': 1, milk: 3 });
  });
});
