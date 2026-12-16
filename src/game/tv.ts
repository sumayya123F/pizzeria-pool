// The TV in your living room: five channels, all about the town you live in (nothing from outside it). The news
// reads out today's real weather and town events, Cook Along makes a recipe from your own recipe book, and the
// others are live from Sandy Bay Beach, Paws & Whiskers and the roads. What's on changes every few seconds;
// the pictures are drawn in components/house/tvDraw.ts.

import { recipesFor } from './recipes';
import { PET_INFO, PET_KINDS } from './pets';
import { eventsOn, townWeather, weatherRoad } from './today';

export type ChannelId = 'news' | 'cook' | 'beach' | 'pets' | 'traffic';
export interface Channel { id: ChannelId; num: number; name: string; /** on the remote's button */ short: string; blurb: string }

export const CHANNELS: Channel[] = [
  { id: 'news', num: 1, name: 'Slice Street News', short: 'News', blurb: 'Today’s weather and what’s on in town' },
  { id: 'cook', num: 2, name: 'Cook Along', short: 'Cooking', blurb: 'A recipe from your book, step by step' },
  { id: 'beach', num: 3, name: 'Sandy Bay Live', short: 'Beach', blurb: 'Waves, gulls and boats at the beach' },
  { id: 'pets', num: 4, name: 'Pet Corner', short: 'Pets', blurb: 'The pets at Paws & Whiskers' },
  { id: 'traffic', num: 5, name: 'Town Traffic', short: 'Roads', blurb: 'The roads, the taxis and the lights' },
];
export const CHANNEL_BY = Object.fromEntries(CHANNELS.map((c) => [c.id, c])) as Record<ChannelId, Channel>;

/** How long each line of a show stays on screen. */
export const LINE_MS = 4500;

/** The day number (changes at midnight), to pick today's recipe. */
const dayNum = (now: number) => { const d = new Date(now); return d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate(); };

/** Today's Cook Along recipe, from the recipe book of the shop you run. */
export function cookAlongRecipe(shop: string, now = Date.now()) {
  const book = recipesFor(shop);
  return book[dayNum(now) % book.length];
}

/** Everything a show says today, in order (it goes round and round). */
export function showLines(ch: ChannelId, shop: string, now = Date.now(), shopName = ''): string[] {
  switch (ch) {
    case 'news': {
      const w = townWeather(now), ev = eventsOn(now);
      return [
        `Good ${new Date(now).getHours() < 12 ? 'morning' : new Date(now).getHours() < 18 ? 'afternoon' : 'evening'}, Slice Street! Here’s the news.`,
        `The weather: ${w.name.toLowerCase()}. ${w.blurb}`,
        ...(ev.length ? ev.map((e) => `On today: ${e.name}. ${e.blurb}`) : ['No big town events today. The weekend market is on Saturdays and Sundays.']),
        'Seagull Cabs: wave at a yellow taxi and it will stop for you.',
        'Lifeguard Jo at Sandy Bay says: swim between the flags!',
      ];
    }
    case 'cook': {
      const r = cookAlongRecipe(shop, now);
      return [
        `Today on Cook Along: ${r.name.toLowerCase()}${r.shop === 'all' ? '' : shopName ? `, from the ${shopName} kitchen` : ''}.`,
        ...r.steps.map((s, i) => `Step ${i + 1}: ${s.text}`),
        'Now you try it! The recipe is in your recipe book in the kitchen.',
      ];
    }
    case 'beach':
      return [
        'Live from Sandy Bay Beach.',
        'The ice-cream kiosk on the promenade is open.',
        'Lifeguard Jo is up in the tower, watching the swimmers.',
        'Build a sandcastle and look for shells along the sand.',
        'A sail boat is going past the island.',
      ];
    case 'pets':
      return [
        'Welcome to Pet Corner, from Paws & Whiskers.',
        ...PET_KINDS.map((k) => `${PET_INFO[k].name}: ${PET_INFO[k].blurb.toLowerCase()}.`),
        'Feed your pet once a day and take it for a walk!',
      ];
    case 'traffic': {
      const road = weatherRoad(townWeather(now).id);
      return [
        'Town Traffic, live from the cameras.',
        road.snow ? 'Snow on the roads: drive slowly and brake early.' : road.grip < 1 ? 'Wet roads today: take the corners gently.' : 'The roads are dry. Drive safely!',
        'Stop at red lights: the traffic cameras are watching.',
        'Seagull Cabs taxis are out all over town.',
        'Fill up at the gas station before your tank runs dry.',
      ];
    }
  }
}

/** The line on screen now. */
export function showLine(ch: ChannelId, shop: string, now = Date.now(), shopName = ''): string {
  const lines = showLines(ch, shop, now, shopName);
  return lines[Math.floor(now / LINE_MS) % lines.length];
}
