// The TV remote on your phone (the Remote app) and the TV in the house you're in: while you're inside a house
// (yours, or a friend's you're visiting), the house says here what's on and lets the remote change it. Out of the
// house there's no TV to point at, and the app shows the TV guide instead.

import { useSyncExternalStore } from 'react';
import type { ChannelId } from '../game/tv';

export interface TvHere {
  /** whose living room: "Your living room", "Sam’s living room" */
  where: string;
  /** what's on (null: the TV is off) */
  ch: ChannelId | null;
  /** you're sitting on the sofa in front of it */
  onSofa: boolean;
  /** Change the channel, or turn it off. */
  set(ch: ChannelId | null): void;
  /** Go and sit on the sofa to watch it. */
  watch(): void;
}

let here: TvHere | null = null;
const subs = new Set<() => void>();

/** The house you're in puts its TV here (null when you leave). */
export function setTvHere(t: TvHere | null) {
  here = t;
  subs.forEach((f) => f());
}
export const tvHere = () => here;

/** The TV in the house you're in, if you're in one; updates when it changes. */
export function useTvHere(): TvHere | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => here, () => null);
}

/** The next channel up or down (round and round), from this one (off: the first or the last). */
export function nextChannel(list: readonly { id: ChannelId }[], ch: ChannelId | null, by: 1 | -1): ChannelId {
  const i = ch ? list.findIndex((c) => c.id === ch) : by > 0 ? -1 : list.length;
  return list[(i + by + list.length) % list.length].id;
}
