// Your house in town: where your room is (reviews, photos, your menu, challenges, friends) and where a trip
// from home starts. Signed in, you choose it when you make your account and it's saved with your game;
// not signed in, you choose it each time you open the game (it's only kept until you close it).
import { useSyncExternalStore } from 'react';
import { HOUSE_BY, type House } from '../game/drive';
import { lsGet, lsSet } from '../lib/storage';
import { account } from './account';

/** Saved with your account (it's one of the account's save keys). */
export const MY_HOUSE_KEY = 'pp-my-house';

let thisVisit = '';
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

const signedIn = () => !!account.get().session;

/** Your house's id, or '' if you haven't chosen one yet (this visit, or on this account). */
export function getMyHouse(): string {
  const id = signedIn() ? lsGet(MY_HOUSE_KEY) ?? '' : thisVisit;
  return HOUSE_BY[id] ? id : '';
}

export const myHouse = (): House | undefined => HOUSE_BY[getMyHouse()];

/** Moves you into a house: kept with your account if you're signed in, otherwise until you close the game. */
export function setMyHouse(id: string) {
  if (!HOUSE_BY[id]) return;
  thisVisit = id;
  if (signedIn()) lsSet(MY_HOUSE_KEY, id);
  emit();
}

/** For a new account: the house is saved before the account is made, so it goes up with the first save. */
export function rememberHouseForAccount(id: string) {
  if (!HOUSE_BY[id]) return;
  lsSet(MY_HOUSE_KEY, id);
  thisVisit = id;
  emit();
}

function subscribe(f: () => void) {
  subs.add(f);
  const off = account.subscribe(f);
  return () => { subs.delete(f); off(); };
}

/** Your house's id ('' if none yet), kept up to date as you move or sign in and out. */
export function useMyHouse(): string {
  return useSyncExternalStore(subscribe, getMyHouse, getMyHouse);
}

/** Tests: forget this visit's house. */
export function resetHouseForTests() { thisVisit = ''; emit(); }
