import type { SupplyId } from './market';
import type { Look } from './shop';

// The other shops on Slice Street. Park outside any of them on a drive and either work a quick shift behind the
// counter (money for your wallet) or go in as a customer and buy things that help the pizzeria.

export type TownEffect =
  | { kind: 'candies'; n: number }
  | { kind: 'supply'; id: SupplyId; n: number }
  | { kind: 'stock'; id: string; n: number }
  /** a market item (counter toy, decoration, upgrade): yours for good */
  | { kind: 'own'; id: string }
  /** chef points (reputation) */
  | { kind: 'rep'; n: number };

export interface TownGood { id: string; name: string; emoji: string; price: number; desc: string; effect: TownEffect }

export interface TownShop {
  kind: string;
  /** who works there */
  keeper: { name: string; look: Look };
  /** what they say when you come in */
  hello: string;
  /** the job behind the counter */
  job: { title: string; ask: string; items: { emoji: string; name: string }[] };
  goods: TownGood[];
  /** colours of the inside: wall and shelves */
  wall: string;
  shelf: string;
}

const L = (skin: string, hair: string, hairStyle: 0 | 1 | 2 | 3, shirt: string): Look => ({ skin, hair, hairStyle, shirt });

export const TOWN_SHOPS: Record<string, TownShop> = {
  Bakery: {
    kind: 'Bakery', keeper: { name: 'Rosa', look: L('#E8B48F', '#5A3A22', 3, '#F2E3C6') }, hello: 'Fresh out of the oven! Our ovens are almost as hot as yours.',
    job: { title: 'Serve the bread queue', ask: 'Can I have', items: [{ emoji: '🥐', name: 'a croissant' }, { emoji: '🥖', name: 'a baguette' }, { emoji: '🧁', name: 'a cupcake' }, { emoji: '🍩', name: 'a doughnut' }, { emoji: '🥨', name: 'a pretzel' }, { emoji: '🍞', name: 'a loaf' }] },
    goods: [
      { id: 'brownie-tray', name: 'Brownie tray', emoji: '🍫', price: 5, desc: '8 mini brownies for welcome gift bags.', effect: { kind: 'supply', id: 'brownies', n: 8 } },
      { id: 'cinnamon-twists', name: 'Cinnamon twists', emoji: '🥨', price: 3, desc: '4 sweet treats to give waiting customers.', effect: { kind: 'candies', n: 4 } },
    ],
    wall: '#F6E2C4', shelf: '#B8783A',
  },
  Books: {
    kind: 'Books', keeper: { name: 'Mr. Okafor', look: L('#7A4B2C', '#2B2118', 2, '#3B6FB6') }, hello: 'Looking for a good read? The cookery shelf is at the back.',
    job: { title: 'Find the books', ask: 'I’m looking for', items: [{ emoji: '📕', name: 'the red cookbook' }, { emoji: '📗', name: 'the green garden book' }, { emoji: '📘', name: 'the blue sea story' }, { emoji: '📙', name: 'the orange puzzle book' }, { emoji: '📓', name: 'a notebook' }, { emoji: '🗺️', name: 'a town map' }] },
    goods: [
      { id: 'pizza-secrets', name: 'Pizza Secrets (book)', emoji: '📕', price: 8, desc: 'Tips from old pizza chefs: +12 chef points.', effect: { kind: 'rep', n: 12 } },
    ],
    wall: '#E9DFCF', shelf: '#7A4A26',
  },
  Gelato: {
    kind: 'Gelato', keeper: { name: 'Lia', look: L('#F5D0B0', '#B23A2A', 1, '#F7B7CF') }, hello: 'Ciao! Want a taste? The pistachio is today’s favourite.',
    job: { title: 'Scoop the gelato', ask: 'One scoop of', items: [{ emoji: '🍓', name: 'strawberry' }, { emoji: '🍋', name: 'lemon' }, { emoji: '🍫', name: 'chocolate' }, { emoji: '🥥', name: 'coconut' }, { emoji: '🍑', name: 'peach' }, { emoji: '🫐', name: 'blueberry' }] },
    goods: [
      { id: 'gelato-cups', name: 'Gelato cups', emoji: '🍨', price: 4, desc: '4 little cups to keep customers sweet.', effect: { kind: 'candies', n: 4 } },
    ],
    wall: '#FBE7EF', shelf: '#C98BB9',
  },
  Flowers: {
    kind: 'Flowers', keeper: { name: 'June', look: L('#E8B48F', '#D9A441', 1, '#8FBF7A') }, hello: 'Flowers make any counter happier. Have a look around!',
    job: { title: 'Make the bouquets', ask: 'A bunch of', items: [{ emoji: '🌹', name: 'roses' }, { emoji: '🌻', name: 'sunflowers' }, { emoji: '🌷', name: 'tulips' }, { emoji: '🌼', name: 'daisies' }, { emoji: '🪻', name: 'lavender' }, { emoji: '🌸', name: 'cherry blossom' }] },
    goods: [
      { id: 'sunflowers', name: 'Sunflowers', emoji: '🌻', price: 6, desc: 'A sunny vase for your counter.', effect: { kind: 'own', id: 'sunflowers' } },
      { id: 'roses', name: 'Red roses', emoji: '🌹', price: 9, desc: 'A little vase of roses for your counter.', effect: { kind: 'own', id: 'roses' } },
      { id: 'plants', name: 'Basil plants', emoji: '🌿', price: 13, desc: 'Two pots of fresh basil by your counter.', effect: { kind: 'own', id: 'plants' } },
    ],
    wall: '#EAF4E4', shelf: '#6C9A58',
  },
  Toys: {
    kind: 'Toys', keeper: { name: 'Bo', look: L('#C98E62', '#2B2118', 0, '#FFC94A') }, hello: 'Everything here is for playing. Even the grown-ups!',
    job: { title: 'Wrap the presents', ask: 'Could you wrap', items: [{ emoji: '🧸', name: 'the teddy' }, { emoji: '🪀', name: 'the yo-yo' }, { emoji: '🚂', name: 'the train' }, { emoji: '🪁', name: 'the kite' }, { emoji: '🎲', name: 'the dice game' }, { emoji: '🪅', name: 'the piñata' }] },
    goods: [
      { id: 'teddy', name: 'Teddy bear', emoji: '🧸', price: 11, desc: 'Sits on your counter and waves at customers.', effect: { kind: 'own', id: 'teddy' } },
      { id: 'balloons', name: 'Balloons', emoji: '🎈', price: 5, desc: 'A bunch of balloons for your counter.', effect: { kind: 'own', id: 'balloons' } },
      { id: 'toy-car', name: 'Toy delivery car', emoji: '🚗', price: 8, desc: 'A tiny copy of your car.', effect: { kind: 'own', id: 'toy-car' } },
    ],
    wall: '#E4ECFA', shelf: '#3B6FB6',
  },
  Café: {
    kind: 'Café', keeper: { name: 'Sami', look: L('#A86F4C', '#2B2118', 2, '#6B3A1E') }, hello: 'Coffee? Cocoa? We also sell cold drinks by the crate.',
    job: { title: 'Make the drinks', ask: 'Could I get', items: [{ emoji: '☕', name: 'a coffee' }, { emoji: '🍵', name: 'a green tea' }, { emoji: '🧃', name: 'a juice box' }, { emoji: '🥤', name: 'a milkshake' }, { emoji: '🧋', name: 'a bubble tea' }, { emoji: '🍪', name: 'a cookie' }] },
    goods: [
      { id: 'drink-crate', name: 'Cold drinks crate', emoji: '🥤', price: 5, desc: '7 cans for your drinks fridge.', effect: { kind: 'supply', id: 'soda', n: 7 } },
      { id: 'biscotti', name: 'Biscotti', emoji: '🍪', price: 2, desc: '3 crunchy treats for waiting customers.', effect: { kind: 'candies', n: 3 } },
    ],
    wall: '#EFE3D6', shelf: '#6B3A1E',
  },
  Barber: {
    kind: 'Barber', keeper: { name: 'Eddie', look: L('#E8B48F', '#2B2118', 2, '#1E1E24') }, hello: 'Take a seat. A sharp chef gets better tips!',
    job: { title: 'Hand Eddie the tools', ask: 'Quick, pass me', items: [{ emoji: '✂️', name: 'the scissors' }, { emoji: '🪮', name: 'the comb' }, { emoji: '🪒', name: 'the razor' }, { emoji: '🧴', name: 'the lotion' }, { emoji: '🪞', name: 'the mirror' }, { emoji: '🧽', name: 'the sponge' }] },
    goods: [
      { id: 'haircut', name: 'Fresh haircut', emoji: '💈', price: 4, desc: 'Customers love a tidy chef: +4 chef points.', effect: { kind: 'rep', n: 4 } },
    ],
    wall: '#E6E9EE', shelf: '#C42F20',
  },
  Pets: {
    kind: 'Pets', keeper: { name: 'Nell', look: L('#F5D0B0', '#B23A2A', 3, '#2A8C88') }, hello: 'Say hi to Biscuit the cat! Mind the fish, they’re shy.',
    job: { title: 'Feed the animals', ask: 'Now feed', items: [{ emoji: '🐶', name: 'the puppy' }, { emoji: '🐱', name: 'the kitten' }, { emoji: '🐰', name: 'the rabbit' }, { emoji: '🐠', name: 'the fish' }, { emoji: '🐹', name: 'the hamster' }, { emoji: '🦜', name: 'the parrot' }] },
    goods: [
      { id: 'cat-visit', name: 'Play with Biscuit', emoji: '🐈', price: 1, desc: 'Ten happy minutes with the shop cat: +3 chef points.', effect: { kind: 'rep', n: 3 } },
    ],
    wall: '#E6F3F1', shelf: '#2A8C88',
  },
  Music: {
    kind: 'Music', keeper: { name: 'Dex', look: L('#7A4B2C', '#2B2118', 1, '#8E4FA3') }, hello: 'Every kitchen needs a soundtrack. Dig through the crates!',
    job: { title: 'Find the records', ask: 'Have you got any', items: [{ emoji: '🎸', name: 'rock' }, { emoji: '🎷', name: 'jazz' }, { emoji: '🎻', name: 'classical' }, { emoji: '🥁', name: 'drum music' }, { emoji: '🎹', name: 'piano songs' }, { emoji: '🎺', name: 'brass band' }] },
    goods: [
      { id: 'kitchen-playlist', name: 'Kitchen playlist', emoji: '📻', price: 5, desc: 'Happy songs while you cook: +6 chef points.', effect: { kind: 'rep', n: 6 } },
    ],
    wall: '#2F2A3A', shelf: '#8E4FA3',
  },
  Bikes: {
    kind: 'Bikes', keeper: { name: 'Pia', look: L('#E8B48F', '#D9A441', 3, '#F08A24') }, hello: 'Need wheels? Our scooters make every delivery quicker.',
    job: { title: 'Fix the bikes', ask: 'Pass me', items: [{ emoji: '🔧', name: 'the spanner' }, { emoji: '🛞', name: 'a wheel' }, { emoji: '🔩', name: 'a bolt' }, { emoji: '⛓️', name: 'the chain' }, { emoji: '🔔', name: 'a bell' }, { emoji: '🪛', name: 'the screwdriver' }] },
    goods: [
      { id: 'scooter', name: 'Speedy scooter', emoji: '🛵', price: 72, desc: 'Every delivery order pays $2 extra.', effect: { kind: 'own', id: 'scooter' } },
    ],
    wall: '#F3ECE2', shelf: '#5A5A64',
  },
  Deli: {
    kind: 'Deli', keeper: { name: 'Marco', look: L('#E0A87E', '#2B2118', 0, '#FFFFFF') }, hello: 'Best meats and cheese in town. For a pizzeria? I’ll give you a good price.',
    job: { title: 'Slice for the queue', ask: 'Some', items: [{ emoji: '🧀', name: 'cheese' }, { emoji: '🥓', name: 'bacon' }, { emoji: '🍖', name: 'ham' }, { emoji: '🫒', name: 'olives' }, { emoji: '🍅', name: 'tomatoes' }, { emoji: '🥖', name: 'bread' }] },
    goods: [
      { id: 'deli-pepperoni', name: 'Pepperoni', emoji: '🍕', price: 3.2, desc: '5 portions of pepperoni for the kitchen.', effect: { kind: 'stock', id: 'pepperoni', n: 5 } },
      { id: 'deli-ham', name: 'Ham', emoji: '🍖', price: 2.7, desc: '5 portions of ham for the kitchen.', effect: { kind: 'stock', id: 'ham', n: 5 } },
      { id: 'deli-mozz', name: 'Mozzarella block', emoji: '🧀', price: 4.5, desc: 'Mozzarella for 6 orders of mozzarella sticks.', effect: { kind: 'supply', id: 'mozzarella', n: 6 } },
    ],
    wall: '#F4ECDF', shelf: '#8E2015',
  },
  Sweets: {
    kind: 'Sweets', keeper: { name: 'Coco', look: L('#C98E62', '#E0508A', 1, '#FF9EC4') }, hello: 'Sugar Cube! One of everything? I won’t tell.',
    job: { title: 'Fill the sweet bags', ask: 'A bag of', items: [{ emoji: '🍬', name: 'toffees' }, { emoji: '🍭', name: 'lollipops' }, { emoji: '🍫', name: 'chocolate' }, { emoji: '🍡', name: 'mochi' }, { emoji: '🍪', name: 'cookies' }, { emoji: '🍮', name: 'pudding' }] },
    goods: [
      { id: 'sweet-jar', name: 'Big sweet jar', emoji: '🍬', price: 8, desc: '12 candies for waiting customers.', effect: { kind: 'candies', n: 12 } },
      { id: 'lolly-pack', name: 'Lollipop pack', emoji: '🍭', price: 2, desc: '3 lollipops for waiting customers.', effect: { kind: 'candies', n: 3 } },
    ],
    wall: '#FFEAF2', shelf: '#E0508A',
  },
  Tailor: {
    kind: 'Tailor', keeper: { name: 'Mrs. Ruiz', look: L('#E8B48F', '#C9CED3', 3, '#6E7F21') }, hello: 'A chef needs a proper apron. Let me measure you.',
    job: { title: 'Sort the sewing box', ask: 'Find me', items: [{ emoji: '🧵', name: 'the red thread' }, { emoji: '🪡', name: 'a needle' }, { emoji: '🧶', name: 'the wool' }, { emoji: '🪢', name: 'the string' }, { emoji: '👔', name: 'the shirt' }, { emoji: '🧤', name: 'the gloves' }] },
    goods: [
      { id: 'chef-apron', name: 'Smart chef apron', emoji: '🥼', price: 6, desc: 'You look the part: +7 chef points.', effect: { kind: 'rep', n: 7 } },
    ],
    wall: '#EEE8F4', shelf: '#6E7F21',
  },
  Cinema: {
    kind: 'Cinema', keeper: { name: 'Max', look: L('#A86F4C', '#2B2118', 0, '#C42F20') }, hello: 'Tonight: “The Last Slice”. A thriller about a pizza.',
    job: { title: 'Run the snack stand', ask: 'One', items: [{ emoji: '🍿', name: 'popcorn' }, { emoji: '🥤', name: 'cola' }, { emoji: '🌭', name: 'hot dog' }, { emoji: '🍫', name: 'chocolate bar' }, { emoji: '🎟️', name: 'ticket' }, { emoji: '🧃', name: 'juice' }] },
    goods: [
      { id: 'popcorn', name: 'Popcorn bags', emoji: '🍿', price: 3, desc: '3 bags to share with waiting customers.', effect: { kind: 'candies', n: 3 } },
      { id: 'movie', name: 'Watch a film', emoji: '🎬', price: 6, desc: 'A night off does you good: +6 chef points.', effect: { kind: 'rep', n: 6 } },
    ],
    wall: '#2B2230', shelf: '#C42F20',
  },
  Pharmacy: {
    kind: 'Pharmacy', keeper: { name: 'Dr. Haddad', look: L('#C98E62', '#2B2118', 2, '#FFFFFF') }, hello: 'Burnt your fingers on the oven again? I have just the thing.',
    job: { title: 'Fill the shelves', ask: 'Put away', items: [{ emoji: '🩹', name: 'the plasters' }, { emoji: '🧴', name: 'the sun cream' }, { emoji: '🪥', name: 'the toothbrushes' }, { emoji: '🧼', name: 'the soap' }, { emoji: '🌡️', name: 'the thermometer' }, { emoji: '💊', name: 'the vitamins' }] },
    goods: [
      { id: 'burn-cream', name: 'Oven burn cream', emoji: '🩹', price: 3, desc: 'Cook without worry: +3 chef points.', effect: { kind: 'rep', n: 3 } },
    ],
    wall: '#E8F5EE', shelf: '#2F8F46',
  },
  Shoes: {
    kind: 'Shoes', keeper: { name: 'Lu', look: L('#F5D0B0', '#2B2118', 1, '#1E5FD8') }, hello: 'Long days on your feet? Try our comfy kitchen clogs.',
    job: { title: 'Find the right pair', ask: 'Have you got', items: [{ emoji: '👟', name: 'trainers' }, { emoji: '👢', name: 'boots' }, { emoji: '🩴', name: 'flip-flops' }, { emoji: '👞', name: 'smart shoes' }, { emoji: '🥿', name: 'flats' }, { emoji: '🧦', name: 'socks' }] },
    goods: [
      { id: 'clogs', name: 'Comfy kitchen clogs', emoji: '🥿', price: 7, desc: 'Happy feet, happy chef: +8 chef points.', effect: { kind: 'rep', n: 8 } },
    ],
    wall: '#E6EDF8', shelf: '#1E5FD8',
  },
  Library: {
    kind: 'Library', keeper: { name: 'Ms. Park', look: L('#E8B48F', '#2B2118', 3, '#8B5A2B') }, hello: 'Shh… welcome! Borrowing is free.',
    job: { title: 'Put the books back', ask: 'This goes on the shelf for', items: [{ emoji: '🦖', name: 'dinosaurs' }, { emoji: '🚀', name: 'space' }, { emoji: '🌍', name: 'the world' }, { emoji: '🍳', name: 'cooking' }, { emoji: '🐞', name: 'bugs' }, { emoji: '🎨', name: 'art' }] },
    goods: [
      { id: 'borrow-cookbook', name: 'Borrow a cookbook', emoji: '📚', price: 0, desc: 'Free! Read it tonight: +3 chef points.', effect: { kind: 'rep', n: 3 } },
    ],
    wall: '#EFE7DA', shelf: '#6B4320',
  },
};

/** Goods that only make sense once per trip (chef points, things you keep). */
export const oncePerTrip = (g: TownGood) => g.effect.kind === 'rep' || g.effect.kind === 'own';

/* ---------- the shift: customers ask for things, you hand over the right one ---------- */

export const SHIFT_LEN = 6;
/** Seconds each customer waits for you. */
export const SHIFT_WAIT = 7;
export const SHIFT_PAY = 1.5;
export const SHIFT_BONUS = 3;

/** Who asks for what during a shift: SHIFT_LEN picks from the shop's job items, never the same twice in a row. */
export function shiftPlan(shop: TownShop, rnd: () => number): number[] {
  const n = shop.job.items.length;
  const out: number[] = [];
  for (let i = 0; i < SHIFT_LEN; i++) {
    let k = Math.floor(rnd() * n);
    if (i > 0 && k === out[i - 1]) k = (k + 1 + Math.floor(rnd() * (n - 1))) % n;
    out.push(k);
  }
  return out;
}

/** Your pay for a shift: per customer served right, plus a bonus if you got them all. */
export function shiftPay(correct: number): number {
  const c = Math.max(0, Math.min(SHIFT_LEN, Math.floor(correct)));
  return Math.round((c * SHIFT_PAY + (c === SHIFT_LEN ? SHIFT_BONUS : 0)) * 100) / 100;
}

/** A stop's shop kind from its id ('shop:Bakery' → 'Bakery'). */
export const kindOfStop = (id: string) => (id.startsWith('shop:') ? id.slice(5) : '');
