import { describe, expect, it } from 'vitest';
import { HOUSES } from '../src/game/drive';
import { playerPlace, searchPlaces } from '../src/game/places';
import { homeAt, homeOf, homeStop, homesOf } from '../src/mp/homes';
import { placeLabel, placeStop } from '../src/components/drive/TownTogether';

const [a, b, c] = HOUSES;
const cars = [
  { id: 'p1', name: 'Sam', place: homeAt(a.id) },
  { id: 'p2', name: 'Mia', place: 'house:' + a.id },   // visiting Sam: not her home
  { id: 'p3', name: 'Leo', place: homeAt(b.id) },
  { id: 'p4', name: 'Ava' },                           // driving
  { id: 'p5', name: 'Zed', place: 'shop:Bakery' },
  { id: 'p6', name: 'Me', place: homeAt(c.id) },
];

describe('players at home', () => {
  it('only counts players in their own house, once a house, not mine', () => {
    const hs = homesOf(cars, c.id);
    expect(hs.map((h) => [h.name, h.house.id])).toEqual([['Leo', b.id], ['Sam', a.id]]);
    expect(homeOf(homeAt(a.id))).toBe(a.id);
    expect(homeOf('house:' + a.id)).toBe('');
  });

  it('makes their house a stop to pull up at and visit', () => {
    const st = homeStop(homesOf(cars).find((h) => h.name === 'Sam')!);
    expect(st.id).toBe('house:' + a.id);
    expect(st.label).toMatch(/^Sam’s house, /);
    expect(st.curb).toEqual(a.curb);
  });

  it('parks a player at home outside their house', () => {
    expect(placeStop(homeAt(a.id))?.id).toBe(a.id);
    expect(placeLabel(homeAt(a.id))).toBe('their house');
  });
});

describe('finding a player on the map', () => {
  const players = [playerPlace('Sam', a), playerPlace('Leo', b)];
  it('finds them by name, and by "<name>’s house"', () => {
    for (const q of ['Sam', 'sam', "Sam's house", 'sams house', 'where is sam', 'Sam’s home']) {
      const r = searchPlaces(q, { players });
      expect(r.hits[0]?.place.id, q).toBe('player:' + a.id);
    }
  });
  it('as you type', () => {
    expect(searchPlaces('Le', { players, limit: 6 }, undefined, true).hits.some((h) => h.place.id === 'player:' + b.id)).toBe(true);
  });
  it('"take me to Sam" asks for directions to their door', () => {
    const r = searchPlaces('take me to Sam', { players });
    expect(r.wantsDirections).toBe(true);
    expect(r.hits[0].place.goal.pt).toEqual(a.curb);
    expect(r.hits[0].place.kind).toBe('player');
  });
  it('never finds a player who isn’t at home', () => {
    expect(searchPlaces('Sam', {}).hits.some((h) => h.place.kind === 'player')).toBe(false);
  });
});
