import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { JOBS, JOB_BY, WEATHER_MS, dayKey, eventsOn, isOn, jobsFor, loadJobs, marketPrice, recordDeed, townWeather, weatherRoad, weatherShop } from '../src/game/today';
import { RANKS, promotionPay, rankOf } from '../src/game/career';
import { EGG_STEPS, RACES, medalFor, nth, placeOf, rivals, steady, wobble } from '../src/game/sports';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();

describe('town weather', () => {
  it('is the same all through one weather spell, for everyone', () => {
    const t = Math.floor(at(2026, 4, 3) / WEATHER_MS) * WEATHER_MS;
    expect(townWeather(t).id).toBe(townWeather(t + WEATHER_MS - 1).id);
  });
  it('only snows in winter', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) seen.add(townWeather(at(2026, 6, 1) + i * WEATHER_MS).id);
    expect(seen.has('snow')).toBe(false);
    const winter = new Set<string>();
    for (let i = 0; i < 400; i++) winter.add(townWeather(at(2026, 11, 1) + i * WEATHER_MS).id);
    expect(winter.has('snow')).toBe(true);
  });
  it('makes the roads slippery in rain and snow', () => {
    expect(weatherRoad('sunny').grip).toBe(1);
    expect(weatherRoad('rain').grip).toBeLessThan(1);
    expect(weatherRoad('snow')).toMatchObject({ snow: true });
  });
  it('brings a beach crowd to the ice cream shop and hot-drink fans to the café', () => {
    expect(weatherShop('sunny', 'icecream')?.extra).toBeGreaterThan(0);
    expect(weatherShop('snow', 'icecream')?.extra).toBeLessThan(0);
    expect(weatherShop('rain', 'cafe')?.extra).toBeGreaterThan(0);
    expect(weatherShop('cloudy', 'cafe')).toBeNull();
    expect(weatherShop('snow', 'bakery')).toBeNull();
  });
});

describe('town events', () => {
  it('has the market at weekends, fireworks on Friday and Saturday, sports day on Wednesday', () => {
    const sat = at(2026, 11, 12), wed = at(2026, 11, 16), mon = at(2026, 11, 14);
    expect(eventsOn(sat).map((e) => e.id).sort()).toEqual(['fireworks', 'market']);
    expect(isOn('sports', wed)).toBe(true);
    expect(eventsOn(mon)).toEqual([]);
  });
  it('takes 20% off at the weekend market only', () => {
    expect(marketPrice(10, at(2026, 11, 13))).toBe(8);
    expect(marketPrice(10, at(2026, 11, 14))).toBe(10);
  });
});

describe('the jobs board', () => {
  it('gives three jobs a day, the same all day, never two of a kind', () => {
    for (let d = 1; d <= 60; d++) {
      const key = dayKey(at(2026, 0, d));
      const js = jobsFor(key);
      expect(js).toHaveLength(3);
      expect(new Set(js.map((j) => j.id)).size).toBe(3);
      for (const g of ['shift', 'lesson', 'visit']) expect(js.filter((j) => j.group === g).length).toBeLessThanOrEqual(1);
      expect(jobsFor(key).map((j) => j.id)).toEqual(js.map((j) => j.id));
    }
  });
  it('counts deeds towards today’s jobs, once each', () => {
    const pool = JOBS;
    let day = '';
    for (let d = 1; d < 100 && !day; d++) { const k = dayKey(at(2026, 0, d)); if (jobsFor(k, pool).some((j) => j.id === 'cook')) day = k; }
    let s = loadJobs(null, day);
    let r = recordDeed(s, { kind: 'cook' });
    expect(r.finished.map((j) => j.id)).toContain('cook');
    s = r.save;
    r = recordDeed(s, { kind: 'cook' });
    expect(r.finished).toEqual([]);
    expect(r.save.done.cook).toBe(1);
  });
  it('starts afresh on a new day and throws away junk', () => {
    expect(loadJobs(JSON.stringify({ v: 1, day: '2026-01-01', done: { cook: 1 }, paid: [], bonus: false }), '2026-01-02').done).toEqual({});
    expect(loadJobs('{bad', '2026-01-02').done).toEqual({});
    expect(loadJobs(JSON.stringify({ v: 1, day: 'x', done: { nope: 3, cook: 2 }, paid: ['nope'], bonus: 'yes' }), 'x')).toEqual({ v: 1, day: 'x', done: { cook: 2 }, paid: [], bonus: false });
    expect(JOB_BY.cook.need).toBe(1);
  });
});

describe('collecting a job’s pay', () => {
  let store: Record<string, string>;
  beforeEach(() => {
    store = {};
    (globalThis as { window?: unknown }).window = { localStorage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; } } };
  });
  afterEach(() => { delete (globalThis as { window?: unknown }).window; });

  it('pays a finished job once, and the bonus when all three are done', async () => {
    const { collectJob, didDeed, getJobs } = await import('../src/state/today');
    const js = jobsFor(dayKey());
    expect(collectJob(js[0].id)).toBeNull();
    const deedFor = (id: string) => {
      const j = JOB_BY[id];
      const tries = [{ kind: 'cook' }, { kind: 'market' }, { kind: 'customer' }, { kind: 'lesson', right: 5 }, { kind: 'taxi' }, { kind: 'pet' }, { kind: 'game', game: 'art' },
        ...['Library', 'Hospital', 'Bank', 'PostOffice', 'Homes', 'School', 'Beach'].map((place) => ({ kind: 'visit', place })),
        ...['pizzeria', 'bakery', 'icecream', 'salon', 'cafe'].map((biz) => ({ kind: 'shift', biz }))] as Parameters<typeof didDeed>[0][];
      return tries.find((d) => j.match(d))!;
    };
    for (const j of js) for (let i = 0; i < j.need; i++) didDeed(deedFor(j.id));
    expect(js.every((j) => (getJobs().done[j.id] ?? 0) >= j.need)).toBe(true);
    const a = collectJob(js[0].id), b = collectJob(js[1].id), again = collectJob(js[0].id), c = collectJob(js[2].id);
    expect(a?.pay).toBe(js[0].pay);
    expect(a?.bonus).toBe(0);
    expect(b?.bonus).toBe(0);
    expect(again).toBeNull();
    expect(c?.bonus).toBeGreaterThan(0);
  });
});

describe('the job ladder', () => {
  it('goes from Trainee at level 1 to Manager at the top level', () => {
    expect(RANKS[rankOf(1, 10)].name).toBe('Trainee');
    expect(RANKS[rankOf(10, 10)].name).toBe('Manager');
    expect(RANKS[rankOf(9, 10)].name).not.toBe('Manager');
    for (let max = 3; max <= 12; max++) for (let l = 1; l < max; l++) expect(rankOf(l + 1, max)).toBeGreaterThanOrEqual(rankOf(l, max));
  });
  it('pays more for higher ranks', () => {
    expect(promotionPay(5).cash).toBeGreaterThan(promotionPay(1).cash);
  });
});

describe('sports day', () => {
  it('ranks you by your time, a tie going to you', () => {
    const others = [{ name: 'A', secs: 6 }, { name: 'B', secs: 7 }, { name: 'C', secs: 9 }];
    expect(placeOf(5, others)).toBe(1);
    expect(placeOf(7, others)).toBe(2);
    expect(placeOf(10, others)).toBe(4);
    expect(medalFor(1).pay).toBeGreaterThan(medalFor(2).pay);
    expect(nth(3)).toBe('3rd');
  });
  it('has classmates with sensible times, and a steady spot in every wobble', () => {
    for (const r of RACES) for (const o of rivals(r.id, Math.random)) expect(o.secs).toBeGreaterThan(4);
    let ok = 0;
    for (let t = 0; t < 20; t += 0.05) if (steady(wobble(t))) ok++;
    expect(ok / 400).toBeGreaterThan(0.15);
    expect(ok / 400).toBeLessThan(0.6);
    expect(EGG_STEPS).toBeGreaterThan(3);
  });
});
