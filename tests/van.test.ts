import { describe, expect, it } from 'vitest';
import { seeded } from '../src/lib/svg';
import { beep, canServe, clockLabel, front, homeDemand, moveVan, newVan, ROUND_S, serveFront, spotCrowd, step, turnAway, type VanHouse, type VanSpot, type VanState } from '../src/game/van';

const houses: VanHouse[] = Array.from({ length: 12 }, (_, i) => ({ id: 'h' + i, door: { x: i * 3, y: 0 }, label: `${i} Cone Lane` }));
const spots: VanSpot[] = [{ id: 'school', kind: 'school', at: { x: 60, y: 0 }, label: 'School gates' }];
const at = (t: number, s: VanState) => ({ ...s, t });
const run = (s: VanState, secs: number, rnd = seeded(5)) => { for (let i = 0; i < secs * 10; i++) s = step(s, 0.1, rnd, []); return s; };

describe('the ice cream van', () => {
  it('beeping brings people out of nearby houses only, and each house rests afterwards', () => {
    let s = moveVan(at(150, newVan({ vanilla: 20 }, { at: { x: 6, y: 2 }, heat: 'hot' })), { x: 6, y: 2 }, true);
    let total = 0;
    for (let seed = 1; seed < 40 && total === 0; seed++) { const r = beep(s, houses, [], seeded(seed)); total = r.came; if (r.came) s = r.s; }
    expect(total).toBeGreaterThan(0);
    for (const w of s.walkers) expect(Math.abs(w.home.x - 6)).toBeLessThanOrEqual(9 + 0.5);
    const again = beep(at(s.t + 2, s), houses, [], () => 0); // everyone would come, but those houses are resting
    const came = new Set(s.walkers.map((w) => w.houseId));
    for (const w of again.s.walkers.slice(s.walkers.length)) expect(came.has(w.houseId)).toBe(false);
  });

  it('won’t beep twice in a row or when sold out', () => {
    const s = moveVan(newVan({ vanilla: 5 }, { at: { x: 0, y: 2 } }), { x: 0, y: 2 }, true);
    const one = beep(s, houses, [], () => 0.99).s;
    expect(beep(one, houses, [], () => 0).why).toBe('too-soon');
    expect(beep(newVan({}, { at: { x: 0, y: 0 } }), houses, [], () => 0).why).toBe('sold-out');
  });

  it('people walk to the parked van, queue, and are served in order', () => {
    let s = moveVan(at(100, newVan({ vanilla: 10, mint: 2 }, { at: { x: 3, y: 2 } })), { x: 3, y: 2 }, true);
    s = beep(s, houses, [], () => 0).s; // everyone nearby comes out
    expect(s.walkers.length).toBeGreaterThan(1);
    s = run(s, 8);
    expect(s.queue.length).toBe(s.walkers.length);
    const first = front(s)!;
    s = serveFront(s, { vanilla: 2 }, 5.5, 3);
    expect(s.stock.vanilla).toBe(8);
    expect(s.earned).toBe(5.5);
    expect(s.walkers.find((w) => w.id === first.id)!.state).toBe('happy');
    expect(canServe(s, { mint: 3 })).toBe(false);
    s = turnAway(s);
    expect(s.sad).toBe(1);
  });

  it('a family stays together in the queue', () => {
    let s = moveVan(at(100, newVan({ vanilla: 30 }, { at: { x: 15, y: 2 } })), { x: 15, y: 2 }, true);
    // rnd < 0.3 → family; force families everywhere
    let k = 0; const rnd = () => [0, 0.1, 0.5][k++ % 3];
    s = beep(s, houses, [], rnd).s;
    s = run(s, 10);
    const pos = (id: number) => s.queue.indexOf(id);
    for (const w of s.walkers) if (w.withId != null) {
      const kids = s.walkers.filter((x) => x.withId === w.withId).map((x) => pos(x.id));
      const lead = pos(w.withId);
      for (const p of kids) expect(Math.abs(p - lead)).toBeLessThanOrEqual(kids.length);
    }
  });

  it('driving off leaves the queue sad, and people give up on a van that drives far away', () => {
    let s = moveVan(at(100, newVan({ vanilla: 10 }, { at: { x: 3, y: 2 } })), { x: 3, y: 2 }, true);
    s = run(beep(s, houses, [], () => 0).s, 8);
    const n = s.queue.length;
    s = run(moveVan(s, { x: 4, y: 2 }, false), 0.2);
    expect(s.queue.length).toBe(0);
    expect(s.sad).toBe(n);
    let t = moveVan(at(100, newVan({ vanilla: 10 }, { at: { x: 3, y: 2 } })), { x: 3, y: 2 }, true);
    t = beep(t, houses, [], () => 0).s;
    t = run(moveVan(t, { x: 80, y: 40 }, false), 1);
    expect(t.walkers.every((w) => w.state === 'sad')).toBe(true);
  });

  it('impatient people leave the queue', () => {
    let s = moveVan(at(100, newVan({ vanilla: 10 }, { at: { x: 3, y: 2 } })), { x: 3, y: 2 }, true);
    s = run(beep(s, houses, [], () => 0).s, 8);
    s = run(s, 60);
    expect(s.queue.length).toBe(0);
    expect(s.sad).toBeGreaterThan(0);
  });

  it('the school gates are busiest at home time, and a parked van there draws the crowd', () => {
    expect(spotCrowd('school', 15.25)).toBeGreaterThan(spotCrowd('school', 11));
    expect(spotCrowd('beach', 14)).toBeGreaterThan(spotCrowd('beach', 10));
    expect(homeDemand(16)).toBeGreaterThan(homeDemand(10));
    const t = ((15.25 - 10) / 9) * ROUND_S;
    const s = moveVan(at(t, newVan({ vanilla: 30 }, { at: { x: 60, y: 2 } })), { x: 60, y: 2 }, true);
    const r = beep(s, [], spots, () => 0.5);
    expect(r.came).toBeGreaterThanOrEqual(5);
    expect(r.s.walkers.every((w) => w.spotId === 'school')).toBe(true);
  });

  it('phone orders come in, and are collected when you park at the house', () => {
    let s = newVan({ vanilla: 10 }, { at: { x: 0, y: 2 } });
    const rnd = seeded(9);
    for (let i = 0; i < 2000 && !s.phone.length; i++) s = step(s, 0.1, rnd, houses);
    expect(s.phone.length).toBe(1);
    const h = houses.find((x) => x.id === s.phone[0].houseId)!;
    s = step(moveVan(s, { x: h.door.x, y: 2 }, true), 0.1, rnd, houses);
    expect(s.phone[0].done).toBe('delivered');
    const w = s.walkers.find((x) => x.phone)!;
    expect(w.orderSeed).toBe(s.phone[0].orderSeed);
    for (let i = 0; i < 60; i++) s = step(s, 0.1, rnd, houses);
    expect(s.queue[0]).toBe(w.id);
  });

  it('shows a clock from 10am to 7pm', () => {
    expect(clockLabel(0)).toBe('10:00 am');
    expect(clockLabel(ROUND_S)).toBe('7:00 pm');
  });
});
