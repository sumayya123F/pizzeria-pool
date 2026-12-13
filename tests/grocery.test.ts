import { describe, expect, it } from 'vitest';
import { ING } from '../src/data/ingredients';
import { MARKET } from '../src/game/market';
import {
  DEPTS, DOOR, FIXTURES, GROCERY, GROCERY_BY, START, STORE, TILLS, addToPantry, atDoor, collide, deptKeys, deptOf, faceAt, isGrocery,
  lookOf, pathTo, standFor, tillAt, walkable,
} from '../src/game/grocery';
import { SAVE_KEYS } from '../src/lib/account';

const toppings = ING.map((i) => i.id);

describe('the market sells everything', () => {
  it('has fruit, vegetables and lots more, with real prices', () => {
    expect(GROCERY.filter((g) => g.dept === 'fruit').length).toBeGreaterThanOrEqual(20);
    expect(GROCERY.filter((g) => g.dept === 'veg').length).toBeGreaterThanOrEqual(20);
    expect(GROCERY.length).toBeGreaterThanOrEqual(200);
    for (const g of GROCERY) {
      expect(g.price, g.id).toBeGreaterThan(0);
      expect(g.price, g.id).toBeLessThan(20);
      expect(Math.round(g.price * 100) / 100, g.id).toBe(g.price);
    }
    expect(new Set(GROCERY.map((g) => g.id)).size).toBe(GROCERY.length);
  });

  it('every department has things on its shelves', () => {
    for (const d of DEPTS) expect(deptKeys(d.id, toppings).length, d.id).toBeGreaterThan(2);
  });

  it('sells every pizza topping and every pizzeria item somewhere', () => {
    for (const id of toppings) expect(deptOf('ing:' + id), id).toBeTruthy();
    for (const m of MARKET) expect(deptOf('item:' + m.id), m.id).toBeTruthy();
    const all = DEPTS.flatMap((d) => deptKeys(d.id, toppings));
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(toppings.length + MARKET.length + GROCERY.length);
  });

  it('draws every product', () => {
    for (const k of DEPTS.flatMap((d) => deptKeys(d.id, toppings))) {
      const [shape, c1] = lookOf(k);
      expect(shape, k).toBeTruthy();
      expect(c1, k).toMatch(/^#[0-9A-F]{6}$/i);
    }
  });

  it('takes groceries home to the pantry, not the kitchen', () => {
    expect(isGrocery('groc:apples')).toBe(true);
    expect(isGrocery('ing:tomato')).toBe(false);
    expect(isGrocery('groc:nope')).toBe(false);
    const p = addToPantry({ apples: 2 }, { 'groc:apples': 3, 'groc:milk': 1, 'ing:tomato': 2, 'item:bench': 1 });
    expect(p).toEqual({ apples: 5, milk: 1 });
    expect(SAVE_KEYS as readonly string[]).toContain('pp-pantry');
  });
});

describe('walking round the market', () => {
  it('starts inside the doors, on the floor', () => {
    expect(walkable(START)).toBe(true);
    expect(atDoor(START)).toBe(false);
    expect(atDoor({ x: (DOOR.x0 + DOOR.x1) / 2, z: 11.2 })).toBe(true);
  });

  it('lets every department be found on the shop floor', () => {
    const shelved = new Set(FIXTURES.flatMap((f) => f.faces.map((x) => x.dept)));
    for (const d of DEPTS) expect(shelved.has(d.id), d.id).toBe(true);
  });

  it('can walk from the door to every shelf, and shop there', () => {
    for (const f of FIXTURES) for (const face of f.faces) {
      const spot = standFor(face);
      expect(walkable(spot), face.id).toBe(true);
      const path = pathTo(START, spot);
      expect(path.length, face.id).toBeGreaterThan(0);
      const end = path[path.length - 1];
      expect(Math.hypot(end.x - spot.x, end.z - spot.z), face.id).toBeLessThan(0.01);
      expect(faceAt(spot)?.dept, face.id).toBe(face.dept);
    }
  });

  it('can walk to every till and back out of the door', () => {
    TILLS.forEach((t, i) => {
      expect(walkable(t)).toBe(true);
      expect(pathTo(START, t).length).toBeGreaterThan(0);
      expect(tillAt(t)).toBe(i);
    });
    expect(pathTo(TILLS[2], { x: -2.5, z: 11.4 }).length).toBeGreaterThan(0);
  });

  it('never walks through shelves or out through the walls', () => {
    let p = { x: -1, z: 3 };
    for (let i = 0; i < 200; i++) p = collide({ x: p.x, z: p.z - 0.1 });
    expect(p.z).toBeGreaterThan(2.25); // stopped at the end of aisle 1
    p = collide({ x: 40, z: -40 });
    expect(p.x).toBeLessThanOrEqual(STORE.x1);
    expect(p.z).toBeGreaterThanOrEqual(STORE.z0);
  });

  it('knows its products by id', () => {
    expect(GROCERY_BY.bananas.dept).toBe('fruit');
    expect(GROCERY_BY.carrots.dept).toBe('veg');
    expect(deptOf('ing:tomato')).toBe('veg');
    expect(deptOf('ing:mozzarella')).toBe('cheese');
  });
});
