// Your own shops in town (Sundae Shore, Snip Lagoon, Latte Lagoon) when you go in as a customer rather than to work
// a shift: somebody else is on the counter today, and you buy a treat with your wallet. Some treats come with
// you (sweets for the pizzeria's waiting customers); the rest give you a little lift (chef points, once a visit).

import type { Look } from './shop';

export type TreatGift = { kind: 'candies'; n: number } | { kind: 'rep'; n: number };

export interface Treat {
  id: string;
  name: string;
  emoji: string;
  price: number;
  desc: string;
  /** what you get besides the treat itself */
  gift?: TreatGift;
  /** what you say when you've had it */
  yum: string;
}

export interface CounterShop {
  kind: string;
  /** who's serving today */
  keeper: { name: string; look: Look };
  hello: string;
  treats: Treat[];
}

const L = (skin: string, hair: string, hairStyle: 0 | 1 | 2 | 3, shirt: string): Look => ({ skin, hair, hairStyle, shirt });

export const COUNTERS: Record<string, CounterShop> = {
  IceCream: {
    kind: 'IceCream', keeper: { name: 'Marco', look: L('#C98E62', '#2B2118', 0, '#E0557F') },
    hello: 'Ciao! I’m minding the parlour today. What can I scoop for you?',
    treats: [
      { id: 'scoop', name: 'Single scoop', emoji: '🍦', price: 2, desc: 'One scoop in a crunchy cone.', yum: 'Mmm, cold and creamy!' },
      { id: 'sundae', name: 'Sundae Shore special', emoji: '🍨', price: 5, desc: 'Three scoops, sauce, sprinkles and a cherry.', gift: { kind: 'rep', n: 2 }, yum: 'The best sundae on the coast!' },
      { id: 'shake', name: 'Strawberry milkshake', emoji: '🥤', price: 4, desc: 'Thick and pink, with a stripy straw.', gift: { kind: 'rep', n: 1 }, yum: 'So thick the straw stands up!' },
      { id: 'tub', name: 'Take-away tub', emoji: '🧊', price: 6, desc: '6 mini cones to give waiting customers at the pizzeria.', gift: { kind: 'candies', n: 6 }, yum: 'Your customers will love these.' },
    ],
  },
  Salon: {
    kind: 'Salon', keeper: { name: 'Jade', look: L('#E8B48F', '#7A2E5A', 3, '#1F9A94') },
    hello: 'Welcome to Snip Lagoon! Have a seat. What are we doing today?',
    treats: [
      { id: 'wash', name: 'Wash and blow-dry', emoji: '🫧', price: 4, desc: 'Warm water, lovely shampoo, big bouncy hair.', gift: { kind: 'rep', n: 1 }, yum: 'So soft and shiny!' },
      { id: 'trim', name: 'Trim', emoji: '✂️', price: 6, desc: 'A neat tidy-up. Snip snip!', gift: { kind: 'rep', n: 2 }, yum: 'Looking sharp, chef!' },
      { id: 'colour', name: 'Rainbow streak', emoji: '🌈', price: 9, desc: 'One bright streak, any colour you like.', gift: { kind: 'rep', n: 3 }, yum: 'Everyone’s going to notice that!' },
      { id: 'clips', name: 'Hair clips', emoji: '🎀', price: 3, desc: '4 sparkly clips to hand out to waiting customers.', gift: { kind: 'candies', n: 4 }, yum: 'Pretty! Those will cheer people up.' },
    ],
  },
  Cafe: {
    kind: 'Cafe', keeper: { name: 'Theo', look: L('#8D5A3B', '#1E1E1E', 1, '#1F8A8A') },
    hello: 'Morning! The coffee machine’s warmed up. What can I get you?',
    treats: [
      { id: 'cocoa', name: 'Hot chocolate', emoji: '🍫', price: 3, desc: 'With whipped cream and marshmallows.', yum: 'Warm all the way down!' },
      { id: 'latte', name: 'Latte with a heart', emoji: '☕', price: 4, desc: 'Milky coffee with latte art on top.', gift: { kind: 'rep', n: 1 }, yum: 'Look at that heart!' },
      { id: 'breakfast', name: 'Croissant and juice', emoji: '🥐', price: 6, desc: 'A flaky croissant and fresh orange juice.', gift: { kind: 'rep', n: 2 }, yum: 'What a breakfast!' },
      { id: 'cookies', name: 'Cookie bag', emoji: '🍪', price: 4, desc: '5 cookies to give waiting customers at the pizzeria.', gift: { kind: 'candies', n: 5 }, yum: 'Those will keep the queue happy.' },
    ],
  },
};

/** Chef points come once per treat per visit; sweets to give away every time. */
export const giftOf = (t: Treat, hadThisVisit: boolean): TreatGift | null => (!t.gift ? null : t.gift.kind === 'rep' && hadThisVisit ? null : t.gift);
