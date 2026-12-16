import { describe, expect, it } from 'vitest';
import { CHANNELS, LINE_MS, cookAlongRecipe, showLine, showLines } from '../src/game/tv';
import { eventsOn, townWeather } from '../src/game/today';
import { PLANS, mirrored } from '../src/game/home';
import { stationFor } from '../src/components/house/cookKit';
import { nextChannel, setTvHere, tvHere } from '../src/state/tvRemote';
import { PICS } from '../src/components/ui/pics';

const WED = new Date(2026, 11, 16, 15, 0).getTime();   // a Wednesday afternoon (school sports day)
const SAT = new Date(2026, 11, 19, 20, 0).getTime();   // a Saturday evening (market and fireworks)

describe('the TV', () => {
  it('has five channels, numbered 1 to 5', () => {
    expect(CHANNELS.map((c) => c.num)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(CHANNELS.map((c) => c.id)).size).toBe(5);
  });

  it('reads out today’s real weather and town events on the news', () => {
    for (const now of [WED, SAT]) {
      const lines = showLines('news', 'pizzeria', now).join(' ');
      expect(lines).toContain(townWeather(now).name.toLowerCase());
      for (const e of eventsOn(now)) expect(lines).toContain(e.name);
    }
    expect(showLines('news', 'pizzeria', WED)[0]).toContain('afternoon');
    expect(showLines('news', 'pizzeria', SAT)[0]).toContain('evening');
  });

  it('cooks a recipe from your own book on Cook Along, step by step', () => {
    for (const shop of ['pizzeria', 'bakery', 'cafe']) {
      const r = cookAlongRecipe(shop, WED);
      expect(r.shop === shop || r.shop === 'all').toBe(true);
      const lines = showLines('cook', shop, WED, 'Test Kitchen');
      expect(lines[0]).toContain(r.name.toLowerCase());
      for (const st of r.steps) expect(lines.join(' ')).toContain(st.text);
    }
    // a different recipe another day (the book has more than one)
    const days = new Set(Array.from({ length: 7 }, (_, i) => cookAlongRecipe('pizzeria', WED + i * 86400000).id));
    expect(days.size).toBeGreaterThan(1);
  });

  it('goes round each show a line at a time', () => {
    for (const c of CHANNELS) {
      const lines = showLines(c.id, 'pizzeria', WED);
      expect(lines.length).toBeGreaterThanOrEqual(4);
      for (const l of lines) expect(l.trim().length).toBeGreaterThan(5);
      const base = Math.floor(WED / LINE_MS) * LINE_MS;
      const seen = new Set(Array.from({ length: lines.length }, (_, i) => showLine(c.id, 'pizzeria', base + i * LINE_MS)));
      expect(seen.size).toBe(lines.length);
    }
  });

  it('only talks about the town (no emoji)', () => {
    for (const c of CHANNELS) for (const l of showLines(c.id, 'pizzeria', SAT)) expect(l).not.toMatch(/\p{Extended_Pictographic}/u);
  });
});

describe('the living room', () => {
  for (const plan of [...Object.values(PLANS), ...Object.values(PLANS).map(mirrored)]) {
    it(`${plan.name}${plan.mirror ? ' (the other way round)' : ''}: a sofa to sit on, facing the TV`, () => {
      const tv = plan.furn.find((f) => f.spot === 'tv')!;
      const sofa = plan.furn.find((f) => f.spot === 'sofa')!;
      expect(tv).toBeTruthy();
      expect(sofa).toBeTruthy();
      expect(sofa.room).toBe(tv.room);
      // the sofa's front points at the TV
      const to = Math.atan2(tv.x - sofa.x, tv.z - sofa.z);
      expect(Math.abs(Math.atan2(Math.sin(to - sofa.yaw), Math.cos(to - sofa.yaw)))).toBeLessThan(0.8);
    });
  }
});

describe('cooking at home', () => {
  it('heats and bakes at the stove, chills in the fridge, and does the rest at the worktop', () => {
    expect(stationFor('heat')).toBe('stove');
    expect(stationFor('bake')).toBe('stove');
    expect(stationFor('chill')).toBe('fridge');
    for (const k of ['add', 'chop', 'crack', 'mix', 'knead', 'roll', 'pour', 'blend', 'top', 'serve'] as const) expect(stationFor(k)).toBe('counter');
  });

  it('has a stove, a fridge and a worktop in every kitchen', () => {
    for (const plan of Object.values(PLANS)) {
      const k = plan.rooms.find((r) => r.kind === 'kitchen')!;
      for (const kind of ['stove', 'fridge', 'counter']) expect(plan.furn.some((f) => f.room === k.id && f.kind === kind), `${plan.name} ${kind}`).toBe(true);
    }
  });
});

describe('the Remote app', () => {
  it('goes up and down the channels, round and round', () => {
    expect(nextChannel(CHANNELS, 'news', 1)).toBe('cook');
    expect(nextChannel(CHANNELS, 'traffic', 1)).toBe('news');
    expect(nextChannel(CHANNELS, 'news', -1)).toBe('traffic');
    // from off: up starts at 1, down at the last
    expect(nextChannel(CHANNELS, null, 1)).toBe('news');
    expect(nextChannel(CHANNELS, null, -1)).toBe('traffic');
  });

  it('points at the TV in the house you’re in, and at nothing once you leave', () => {
    let on: string | null = null;
    setTvHere({ where: 'Your living room', ch: null, onSofa: false, set: (c) => { on = c; }, watch: () => {} });
    tvHere()!.set('beach');
    expect(on).toBe('beach');
    setTvHere(null);
    expect(tvHere()).toBeNull();
  });

  it('has its own picture on the phone', () => {
    expect(PICS.remote).toMatch(/^<rect/);
  });
});
