// Who's at home: other players in their own house (they're in town with the place 'home:<house id>'). Their houses
// show on Slice Maps and the drive's minimap with their names, you can search their name to get there, and their
// house is a stop on your drives: pull up by the door and you go in to visit. Only real players' houses.
import { useEffect, useState } from 'react';
import { HOUSE_BY, type House } from '../game/drive';
import { town } from './town';

/** The place a player reports while they're in their own house. */
export const homeAt = (houseId: string) => 'home:' + houseId;
/** The house id of a 'home:<id>' place, or ''. */
export const homeOf = (place: string | undefined) => (place?.startsWith('home:') ? place.slice(5) : '');

export interface PlayerHome {
  /** the player's id in town */
  id: string;
  name: string;
  house: House;
}

/** Everyone at home (one per house, by name), leaving out `mine` (your own house). */
export function homesOf(cars: readonly { id: string; name: string; place?: string }[], mine?: string): PlayerHome[] {
  const seen = new Set<string>();
  const out: PlayerHome[] = [];
  for (const c of cars) {
    const hid = homeOf(c.place);
    const house = HOUSE_BY[hid];
    if (!house || hid === mine || seen.has(hid)) continue;
    seen.add(hid);
    out.push({ id: c.id, name: c.name, house });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** As a stop on a drive: pull up at it and you visit them ('house:<id>'). */
export const homeStop = (h: PlayerHome): House => ({ ...h.house, id: 'house:' + h.house.id, label: `${h.name}’s house, ${h.house.label}` });

const keyOf = (hs: readonly PlayerHome[]) => hs.map((h) => h.id + '@' + h.house.id + ':' + h.name).join('|');

/**
 * Players at home right now, kept up to date. `look`: be in town while this is mounted, so you can see who's home
 * (opening the map counts; nobody sees you unless you're driving or in a place).
 */
export function useHomes(mine?: string, look = false): PlayerHome[] {
  const [homes, setHomes] = useState<PlayerHome[]>(() => homesOf(town().cars(), mine));
  useEffect(() => (look ? town().hold() : undefined), [look]);
  useEffect(() => {
    let last = '';
    const read = () => {
      const next = homesOf(town().cars(), mine);
      const k = keyOf(next);
      if (k !== last) { last = k; setHomes(next); }
    };
    read();
    const off = town().subscribe(read);
    const id = window.setInterval(read, 1000);
    return () => { off(); window.clearInterval(id); };
  }, [mine]);
  return homes;
}
