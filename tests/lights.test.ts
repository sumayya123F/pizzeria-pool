import { describe, expect, it } from 'vitest';
import { NPC_HL, TOWN, stepTraffic, type Npc } from '../src/game/drive';
import { AMBER, CYCLE, GREEN, lightAt, lightLeft, ranRed, signalsOf, stopAhead, type Approach, type Signal } from '../src/game/lights';
import { seeded } from '../src/lib/svg';

const sigs = signalsOf(TOWN);

/** A time when this approach's light is red with at least `need` seconds to go. */
function redFor(s: Signal, ap: Approach, need: number): number {
  for (let t = 0; t < CYCLE * 2; t += 0.25) if (lightAt(s, ap.phase, t) === 'red' && lightLeft(s, ap.phase, t) >= need) return t;
  throw new Error('never red');
}
function greenAt(s: Signal, ap: Approach): number {
  for (let t = 0; t < CYCLE * 2; t += 0.25) if (lightAt(s, ap.phase, t) === 'green' && lightLeft(s, ap.phase, t) > 3) return t;
  throw new Error('never green');
}

describe('traffic lights', () => {
  it('stand at the busy junctions, never on a roundabout or the highway', () => {
    expect(sigs.length).toBeGreaterThanOrEqual(6);
    for (const s of sigs) {
      const n = TOWN.nodes[s.node];
      expect(n.ring).toBeUndefined();
      for (const a of n.adj) expect(TOWN.edges[a.edge].kind).not.toBe('highway');
      expect(s.approaches.length).toBe(n.adj.length);
      // both ways get a turn
      expect(new Set(s.approaches.map((a) => a.phase)).size).toBe(2);
    }
  });

  it('never show green both ways at once, and go green, amber, red in turn', () => {
    const s = sigs[0];
    let seen = '';
    for (let t = 0; t < CYCLE * 2; t += 0.1) {
      const a = lightAt(s, 0, t), b = lightAt(s, 1, t);
      expect(a !== 'red' && b !== 'red').toBe(false);
      const c = a[0];
      if (seen[seen.length - 1] !== c) seen += c;
    }
    expect(seen).toContain('garg');
    expect(GREEN).toBeGreaterThan(AMBER);
  });

  it('run on the shared clock: the same time gives the same colours for everyone', () => {
    const t = 1_700_000_123.4;
    for (const s of sigs) for (const ap of s.approaches) expect(lightAt(s, ap.phase, t)).toBe(lightAt(signalsOf(TOWN).find((x) => x.node === s.node)!, ap.phase, t));
  });

  it('have their poles on the kerb to your right, off the road', () => {
    for (const s of sigs) for (const ap of s.approaches) {
      const d = Math.hypot(ap.pole.x - ap.x, ap.pole.y - ap.y);
      expect(d).toBeGreaterThan(ap.hw);
      // right of the way in (y down: right of (ux, uy) is (-uy, ux))
      expect((ap.pole.x - ap.x) * -ap.uy + (ap.pole.y - ap.y) * ap.ux).toBeGreaterThan(0);
    }
  });
});

describe('cars and red lights', () => {
  const s = sigs[0], ap = s.approaches[0];
  const back = (d: number) => ({ x: ap.lane.x - ap.ux * d, y: ap.lane.y - ap.uy * d, a: Math.atan2(ap.uy, ap.ux) });

  it('traffic sees a red stop line ahead in its lane, and ignores green', () => {
    const car = back(80);
    expect(stopAhead(car, NPC_HL, redFor(s, ap, 5), sigs)).toBeCloseTo(80 - NPC_HL, 0);
    expect(stopAhead(car, NPC_HL, greenAt(s, ap), sigs)).toBe(Infinity);
    // facing away from the junction: not its light
    expect(stopAhead({ ...car, a: car.a + Math.PI }, NPC_HL, redFor(s, ap, 5), sigs)).toBe(Infinity);
  });

  it('a car in traffic stops at the line and waits', () => {
    const t = redFor(s, ap, 10);
    const start = back(170);
    const pts = Array.from({ length: 30 }, (_, k) => ({ x: start.x + ap.ux * 20 * (k + 1), y: start.y + ap.uy * 20 * (k + 1), v: 100 }));
    const npc: Npc = { id: 0, x: start.x, y: start.y, a: start.a, v: 80, color: '#fff', model: 0, cruise: 100, pts, from: 0, to: 0, edge: ap.edge, stuck: 0, ghost: 0 };
    const rnd = seeded(1);
    for (let k = 0; k < 60 * 8; k++) {
      stepTraffic([npc], 1 / 60, null, rnd, TOWN, (c) => stopAhead(c, NPC_HL, t + k / 60, sigs));
      const front = (ap.lane.x - npc.x) * ap.ux + (ap.lane.y - npc.y) * ap.uy - NPC_HL;
      expect(front).toBeGreaterThan(-3);
    }
    expect(npc.v).toBeLessThan(1);
    expect(npc.held).toBe(true);
  });

  it('driving over the line on red is caught; on green, or driving out, it is not', () => {
    const a = { x: ap.x - ap.ux * 5, y: ap.y - ap.uy * 5 }, b = { x: ap.x + ap.ux * 5, y: ap.y + ap.uy * 5 };
    expect(ranRed(a, b, redFor(s, ap, 2), sigs)).toBe(ap);
    expect(ranRed(a, b, greenAt(s, ap), sigs)).toBeNull();
    expect(ranRed(b, a, redFor(s, ap, 2), sigs)).toBeNull();
  });
});

describe('town traffic with lights', () => {
  it('keeps moving: every car gets somewhere over a few minutes, none stuck for good', async () => {
    const { createTraffic } = await import('../src/game/drive');
    const rnd = seeded(7);
    const npcs = createTraffic(14, rnd, TOWN);
    const moved = npcs.map(() => 0), still = npcs.map(() => 0), worst = npcs.map(() => 0);
    const dt = 1 / 30;
    for (let k = 0; k < 30 * 240; k++) {
      const before = npcs.map((c) => ({ x: c.x, y: c.y }));
      const t = 1000 + k * dt;
      stepTraffic(npcs, dt, null, rnd, TOWN, (c) => stopAhead(c, NPC_HL, t, sigs));
      npcs.forEach((c, i) => {
        const d = Math.hypot(c.x - before[i].x, c.y - before[i].y);
        moved[i] += d;
        still[i] = d < 0.05 ? still[i] + dt : 0;
        worst[i] = Math.max(worst[i], still[i]);
      });
    }
    for (const m of moved) expect(m).toBeGreaterThan(2000);
    // the longest wait anywhere: about two reds' worth, not forever
    expect(Math.max(...worst)).toBeLessThan(45);
  });
});
