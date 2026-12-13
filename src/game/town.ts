import type { SupplyId } from './market';
import type { Look } from './shop';

// The other shops on Slice Street. Park outside any of them on a drive and go in: each one is its own little website
// where you can work a shift behind the counter (their build-to-order game, src/game/shopgames.ts) for money, or
// shop for things that help the pizzeria.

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
  goods: TownGood[];
  /** colours of the inside: wall and shelves */
  wall: string;
  shelf: string;
}

const L = (skin: string, hair: string, hairStyle: 0 | 1 | 2 | 3, shirt: string): Look => ({ skin, hair, hairStyle, shirt });

export const TOWN_SHOPS: Record<string, TownShop> = {
  Bakery: {
    kind: 'Bakery', keeper: { name: 'Rosa', look: L('#E8B48F', '#5A3A22', 3, '#F2E3C6') }, hello: 'Fresh out of the oven! Our ovens are almost as hot as yours.',
    goods: [
      { id: 'brownie-tray', name: 'Brownie tray', emoji: '🍫', price: 5, desc: '8 mini brownies for welcome gift bags.', effect: { kind: 'supply', id: 'brownies', n: 8 } },
      { id: 'cinnamon-twists', name: 'Cinnamon twists', emoji: '🥨', price: 3, desc: '4 sweet treats to give waiting customers.', effect: { kind: 'candies', n: 4 } },
      { id: 'swiss-rolls', name: 'Swiss roll box', emoji: '🍥', price: 4, desc: '6 mini Swiss rolls for welcome gift bags.', effect: { kind: 'supply', id: 'brownies', n: 6 } },
    ],
    wall: '#F6E2C4', shelf: '#B8783A',
  },
  Books: {
    kind: 'Books', keeper: { name: 'Mr. Okafor', look: L('#7A4B2C', '#2B2118', 2, '#3B6FB6') }, hello: 'Looking for a good read? The cookery shelf is at the back.',
    goods: [
      { id: 'pizza-secrets', name: 'Pizza Secrets (book)', emoji: '📕', price: 8, desc: 'Tips from old pizza chefs: +12 chef points.', effect: { kind: 'rep', n: 12 } },
      { id: 'pizza-comic', name: 'Pizza Pals (comic)', emoji: '📗', price: 2, desc: 'A funny comic about a pizza van: +3 chef points.', effect: { kind: 'rep', n: 3 } },
      { id: 'puzzle-book', name: 'Kitchen puzzles', emoji: '🧩', price: 3, desc: 'Brain teasers for quiet moments: +4 chef points.', effect: { kind: 'rep', n: 4 } },
    ],
    wall: '#E9DFCF', shelf: '#7A4A26',
  },
  Gelato: {
    kind: 'Gelato', keeper: { name: 'Lia', look: L('#F5D0B0', '#B23A2A', 1, '#F7B7CF') }, hello: 'Ciao! Want a taste? The pistachio is today’s favourite.',
    goods: [
      { id: 'gelato-cups', name: 'Gelato cups', emoji: '🍨', price: 4, desc: '4 little cups to keep customers sweet.', effect: { kind: 'candies', n: 4 } },
      { id: 'gelato-tub', name: 'Family tub', emoji: '🍦', price: 6, desc: '8 scoops to share with waiting customers.', effect: { kind: 'candies', n: 8 } },
      { id: 'gelato-treat', name: 'A cone for you', emoji: '🍧', price: 2, desc: 'A break in the sun: +2 chef points.', effect: { kind: 'rep', n: 2 } },
    ],
    wall: '#FBE7EF', shelf: '#C98BB9',
  },
  Flowers: {
    kind: 'Flowers', keeper: { name: 'June', look: L('#E8B48F', '#D9A441', 1, '#8FBF7A') }, hello: 'Flowers make any counter happier. Have a look around!',
    goods: [
      { id: 'sunflowers', name: 'Sunflowers', emoji: '🌻', price: 6, desc: 'A sunny vase for your counter.', effect: { kind: 'own', id: 'sunflowers' } },
      { id: 'roses', name: 'Red roses', emoji: '🌹', price: 9, desc: 'A little vase of roses for your counter.', effect: { kind: 'own', id: 'roses' } },
      { id: 'plants', name: 'Basil plants', emoji: '🌿', price: 13, desc: 'Two pots of fresh basil by your counter.', effect: { kind: 'own', id: 'plants' } },
    ],
    wall: '#EAF4E4', shelf: '#6C9A58',
  },
  Toys: {
    kind: 'Toys', keeper: { name: 'Bo', look: L('#C98E62', '#2B2118', 0, '#FFC94A') }, hello: 'Everything here is for playing. Even the grown-ups!',
    goods: [
      { id: 'teddy', name: 'Teddy bear', emoji: '🧸', price: 11, desc: 'Sits on your counter and waves at customers.', effect: { kind: 'own', id: 'teddy' } },
      { id: 'balloons', name: 'Balloons', emoji: '🎈', price: 5, desc: 'A bunch of balloons for your counter.', effect: { kind: 'own', id: 'balloons' } },
      { id: 'toy-car', name: 'Toy delivery car', emoji: '🚗', price: 8, desc: 'A tiny copy of your car.', effect: { kind: 'own', id: 'toy-car' } },
    ],
    wall: '#E4ECFA', shelf: '#3B6FB6',
  },
  Café: {
    kind: 'Café', keeper: { name: 'Sami', look: L('#A86F4C', '#2B2118', 2, '#6B3A1E') }, hello: 'Coffee? Cocoa? We also sell cold drinks by the crate.',
    goods: [
      { id: 'drink-crate', name: 'Cold drinks crate', emoji: '🥤', price: 5, desc: '7 cans for your drinks fridge.', effect: { kind: 'supply', id: 'soda', n: 7 } },
      { id: 'biscotti', name: 'Biscotti', emoji: '🍪', price: 2, desc: '3 crunchy treats for waiting customers.', effect: { kind: 'candies', n: 3 } },
      { id: 'cocoa-break', name: 'Cocoa break', emoji: '☕', price: 2, desc: 'A warm cocoa for you: +2 chef points.', effect: { kind: 'rep', n: 2 } },
    ],
    wall: '#EFE3D6', shelf: '#6B3A1E',
  },
  Barber: {
    kind: 'Barber', keeper: { name: 'Eddie', look: L('#E8B48F', '#2B2118', 2, '#1E1E24') }, hello: 'Take a seat. A sharp chef gets better tips!',
    goods: [
      { id: 'haircut', name: 'Fresh haircut', emoji: '💈', price: 4, desc: 'Customers love a tidy chef: +4 chef points.', effect: { kind: 'rep', n: 4 } },
      { id: 'hair-gel', name: 'Super-hold gel', emoji: '🧴', price: 3, desc: 'Your hair stays put in the oven heat: +3 chef points.', effect: { kind: 'rep', n: 3 } },
      { id: 'beard-trim', name: 'Quick tidy-up', emoji: '✂️', price: 2, desc: 'A neat trim: +2 chef points.', effect: { kind: 'rep', n: 2 } },
    ],
    wall: '#E6E9EE', shelf: '#C42F20',
  },
  Pets: {
    kind: 'Pets', keeper: { name: 'Nell', look: L('#F5D0B0', '#B23A2A', 3, '#2A8C88') }, hello: 'Say hi to Biscuit the cat! Mind the fish, they’re shy.',
    goods: [
      { id: 'cat-visit', name: 'Play with Biscuit', emoji: '🐈', price: 1, desc: 'Ten happy minutes with the shop cat: +3 chef points.', effect: { kind: 'rep', n: 3 } },
      { id: 'squeaky-pizza', name: 'Squeaky pizza toy', emoji: '🍕', price: 14, desc: 'A soft, smiling slice for your counter.', effect: { kind: 'own', id: 'plushie' } },
      { id: 'puppy-walk', name: 'Walk the puppies', emoji: '🐕', price: 1, desc: 'Fresh air and waggy tails: +2 chef points.', effect: { kind: 'rep', n: 2 } },
    ],
    wall: '#E6F3F1', shelf: '#2A8C88',
  },
  Music: {
    kind: 'Music', keeper: { name: 'Dex', look: L('#7A4B2C', '#2B2118', 1, '#8E4FA3') }, hello: 'Every kitchen needs a soundtrack. Dig through the crates!',
    goods: [
      { id: 'kitchen-playlist', name: 'Kitchen playlist', emoji: '📻', price: 5, desc: 'Happy songs while you cook: +6 chef points.', effect: { kind: 'rep', n: 6 } },
      { id: 'concert', name: 'Concert ticket', emoji: '🎟️', price: 7, desc: 'A night of music: +8 chef points.', effect: { kind: 'rep', n: 8 } },
      { id: 'party-mix', name: 'Party mix', emoji: '💿', price: 3, desc: 'Songs that make you dance while you cook: +4 chef points.', effect: { kind: 'rep', n: 4 } },
    ],
    wall: '#2F2A3A', shelf: '#8E4FA3',
  },
  Bikes: {
    kind: 'Bikes', keeper: { name: 'Pia', look: L('#E8B48F', '#D9A441', 3, '#F08A24') }, hello: 'Need wheels? Our scooters make every delivery quicker.',
    goods: [
      { id: 'scooter', name: 'Speedy scooter', emoji: '🛵', price: 72, desc: 'Every delivery order pays $2 extra.', effect: { kind: 'own', id: 'scooter' } },
      { id: 'car-paint', name: 'Sunny yellow paint job', emoji: '🎨', price: 22, desc: 'Pia repaints your delivery car a cheerful yellow.', effect: { kind: 'own', id: 'car-yellow' } },
      { id: 'bike-tuneup', name: 'Pump up your tyres', emoji: '🛞', price: 1, desc: 'A smooth ride home: +2 chef points.', effect: { kind: 'rep', n: 2 } },
    ],
    wall: '#F3ECE2', shelf: '#5A5A64',
  },
  Deli: {
    kind: 'Deli', keeper: { name: 'Marco', look: L('#E0A87E', '#2B2118', 0, '#FFFFFF') }, hello: 'Best meats and cheese in town. For a pizzeria? I’ll give you a good price.',
    goods: [
      { id: 'deli-pepperoni', name: 'Pepperoni', emoji: '🍕', price: 3.2, desc: '5 portions of pepperoni for the kitchen.', effect: { kind: 'stock', id: 'pepperoni', n: 5 } },
      { id: 'deli-ham', name: 'Ham', emoji: '🍖', price: 2.7, desc: '5 portions of ham for the kitchen.', effect: { kind: 'stock', id: 'ham', n: 5 } },
      { id: 'deli-mozz', name: 'Mozzarella block', emoji: '🧀', price: 4.5, desc: 'Mozzarella for 6 orders of mozzarella sticks.', effect: { kind: 'supply', id: 'mozzarella', n: 6 } },
    ],
    wall: '#F4ECDF', shelf: '#8E2015',
  },
  Sweets: {
    kind: 'Sweets', keeper: { name: 'Coco', look: L('#C98E62', '#E0508A', 1, '#FF9EC4') }, hello: 'Sugar Cube! One of everything? I won’t tell.',
    goods: [
      { id: 'sweet-jar', name: 'Big sweet jar', emoji: '🍬', price: 8, desc: '12 candies for waiting customers.', effect: { kind: 'candies', n: 12 } },
      { id: 'lolly-pack', name: 'Lollipop pack', emoji: '🍭', price: 2, desc: '3 lollipops for waiting customers.', effect: { kind: 'candies', n: 3 } },
      { id: 'cotton-cloud', name: 'Cotton candy', emoji: '🍥', price: 2, desc: '2 fluffy clouds for waiting customers.', effect: { kind: 'candies', n: 2 } },
    ],
    wall: '#FFEAF2', shelf: '#E0508A',
  },
  Tailor: {
    kind: 'Tailor', keeper: { name: 'Mrs. Ruiz', look: L('#E8B48F', '#C9CED3', 3, '#6E7F21') }, hello: 'A chef needs a proper apron. Let me measure you.',
    goods: [
      { id: 'chef-apron', name: 'Smart chef apron', emoji: '🥼', price: 6, desc: 'You look the part: +7 chef points.', effect: { kind: 'rep', n: 7 } },
      { id: 'awning', name: 'Green awning', emoji: '⛱️', price: 18, desc: 'Mrs. Ruiz sews you a basil-green awning.', effect: { kind: 'own', id: 'green-awning' } },
      { id: 'chef-hat', name: 'Tall chef hat', emoji: '👨‍🍳', price: 4, desc: 'Very tall. Very proper: +5 chef points.', effect: { kind: 'rep', n: 5 } },
    ],
    wall: '#EEE8F4', shelf: '#6E7F21',
  },
  Cinema: {
    kind: 'Cinema', keeper: { name: 'Max', look: L('#A86F4C', '#2B2118', 0, '#C42F20') }, hello: 'Tonight: “The Last Slice”. A thriller about a pizza.',
    goods: [
      { id: 'popcorn', name: 'Popcorn bags', emoji: '🍿', price: 3, desc: '3 bags to share with waiting customers.', effect: { kind: 'candies', n: 3 } },
      { id: 'movie', name: 'Watch a film', emoji: '🎬', price: 6, desc: 'A night off does you good: +6 chef points.', effect: { kind: 'rep', n: 6 } },
      { id: 'nachos', name: 'Nacho trays', emoji: '🌮', price: 2, desc: '2 crunchy snacks for waiting customers.', effect: { kind: 'candies', n: 2 } },
    ],
    wall: '#2B2230', shelf: '#C42F20',
  },
  Pharmacy: {
    kind: 'Pharmacy', keeper: { name: 'Dr. Haddad', look: L('#C98E62', '#2B2118', 2, '#FFFFFF') }, hello: 'Burnt your fingers on the oven again? I have just the thing.',
    goods: [
      { id: 'burn-cream', name: 'Oven burn cream', emoji: '🩹', price: 3, desc: 'Cook without worry: +3 chef points.', effect: { kind: 'rep', n: 3 } },
      { id: 'vitamin-gummies', name: 'Gummy vitamins', emoji: '🍬', price: 3, desc: '4 fruity gummies to share with waiting customers.', effect: { kind: 'candies', n: 4 } },
      { id: 'hand-cream', name: 'Hand cream', emoji: '🧴', price: 2, desc: 'Soft hands after a day of dough: +2 chef points.', effect: { kind: 'rep', n: 2 } },
    ],
    wall: '#E8F5EE', shelf: '#2F8F46',
  },
  Shoes: {
    kind: 'Shoes', keeper: { name: 'Lu', look: L('#F5D0B0', '#2B2118', 1, '#1E5FD8') }, hello: 'Long days on your feet? Try our comfy kitchen clogs.',
    goods: [
      { id: 'clogs', name: 'Comfy kitchen clogs', emoji: '🥿', price: 7, desc: 'Happy feet, happy chef: +8 chef points.', effect: { kind: 'rep', n: 8 } },
      { id: 'run-shoes', name: 'Speedy trainers', emoji: '👟', price: 5, desc: 'Zoom around the kitchen: +5 chef points.', effect: { kind: 'rep', n: 5 } },
      { id: 'fun-socks', name: 'Pizza socks', emoji: '🧦', price: 1, desc: 'Socks with tiny pizzas on: +2 chef points.', effect: { kind: 'rep', n: 2 } },
    ],
    wall: '#E6EDF8', shelf: '#1E5FD8',
  },
  Library: {
    kind: 'Library', keeper: { name: 'Ms. Park', look: L('#E8B48F', '#2B2118', 3, '#8B5A2B') }, hello: 'Shh… welcome! Borrowing is free.',
    goods: [
      { id: 'borrow-cookbook', name: 'Borrow a cookbook', emoji: '📚', price: 0, desc: 'Free! Read it tonight: +3 chef points.', effect: { kind: 'rep', n: 3 } },
      { id: 'story-time', name: 'Story time', emoji: '📖', price: 0, desc: 'Free! Ms. Park reads a story: +2 chef points.', effect: { kind: 'rep', n: 2 } },
      { id: 'old-cookbook', name: 'Old cookbook (sale)', emoji: '📙', price: 1, desc: 'A library sale book to keep: +4 chef points.', effect: { kind: 'rep', n: 4 } },
    ],
    wall: '#EFE7DA', shelf: '#6B4320',
  },
};

/** Goods that only make sense once per trip (chef points, things you keep). */
export const oncePerTrip = (g: TownGood) => g.effect.kind === 'rep' || g.effect.kind === 'own';

/** A stop's shop kind from its id ('shop:Bakery' → 'Bakery'). */
export const kindOfStop = (id: string) => (id.startsWith('shop:') ? id.slice(5) : '');
