import type { Build, GameDef, Namer, Opt, Slot } from './shopgame';

// What you build behind the counter of every shop in town. Each shop's game is the same engine
// (src/game/shopgame.ts) with its own parts. The drawings live in src/components/shop/site/art.tsx.

const o = (id: string, name: string, color: string, color2?: string, one?: string): Opt => ({ id, name, color, color2, one });
const s = (n: number, word: string, plural = word + 's') => `${n} ${n === 1 ? word : plural}`;
const a = (w: string) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
const pos = (word: string, first?: string) => (i: number) => (i === 0 && first ? first : `${word} ${i + 1}`);

type Gen = NonNullable<Slot['gen']>;
const N = (...n: [number, number][]): Gen['n'] => n;

export const GAMES: Record<string, GameDef> = {
  Bakery: {
    kind: 'Bakery', thing: 'cake', title: 'Decorate the cakes', serve: 'Box the cake',
    how: 'Pick the sponge and the frosting, add the toppings and the right number of candles.',
    price: { base: 1.6, per: 0.25 },
    slots: [
      { id: 'sponge', label: 'Sponge', kind: 'one', hint: 'Pick the sponge', opts: [o('vanilla', 'Vanilla', '#F3D9A4', '#E2BF7E'), o('chocolate', 'Chocolate', '#7A4A2A', '#5C351C'), o('strawberry', 'Strawberry', '#F4A7B9', '#E58AA0'), o('lemon', 'Lemon', '#F6E27A', '#E3C94E'), o('velvet', 'Red velvet', '#B8323A', '#8E2229')] },
      { id: 'frosting', label: 'Frosting', kind: 'one', hint: 'Spread the frosting', opts: [o('white', 'White', '#FFFDF6', '#E8E0D0'), o('pink', 'Pink', '#FF9EC4', '#F07AA8'), o('choc', 'Chocolate', '#5A341C', '#3E2212'), o('mint', 'Mint', '#9FE0C3', '#78C9A5'), o('blue', 'Sky blue', '#9CC8F2', '#77AEE6')] },
      { id: 'tops', label: 'Toppings', kind: 'many', hint: 'Add toppings', max: 8, maxEach: 4, unit: 'topping', gen: { n: N([0, 1], [1, 2], [1, 3], [2, 4], [2, 5]), kinds: [1, 1, 2, 2, 3] },
        opts: [o('cherry', 'Cherries', '#D7263D', '#8E1020', 'a cherry'), o('berry', 'Strawberries', '#E8414E', '#3E9B3A', 'a strawberry'), o('blue', 'Blueberries', '#4357B0', '#2A3880', 'a blueberry'), o('sprinkle', 'Sprinkles', '#FF6FA8', '#5BC0EB', 'some sprinkles'), o('chip', 'Choc chips', '#3E2416', '#6B4226', 'a choc chip')] },
      { id: 'candles', label: 'Candles', kind: 'many', hint: 'Count the candles', max: 8, maxEach: 8, unit: 'candle', gen: { n: N([1, 2], [1, 3], [2, 5], [3, 6], [4, 8]), kinds: [1, 1, 1, 1, 1] },
        opts: [o('candle', 'Candle', '#7FB8F0', '#FFFFFF', 'one candle')] },
    ],
    speech: (_o, n) => `A ${n.one('sponge')} cake with ${n.one('frosting')} frosting${n.n('tops') ? `, ${n.counts('tops')} on top` : ''}, and ${s(n.n('candles'), 'candle')}, please!`,
    sample: { sponge: ['chocolate'], frosting: ['pink'], tops: ['cherry', 'cherry', 'sprinkle', 'sprinkle'], candles: ['candle', 'candle', 'candle'] },
  },

  Gelato: {
    kind: 'Gelato', thing: 'gelato', title: 'Scoop the gelato', serve: 'Hand it over',
    how: 'Cone or cup first, then the scoops from the bottom up, in the order they ask. Toppings last.',
    price: { base: 1.4, per: 0.35 },
    slots: [
      { id: 'holder', label: 'Cone or cup', kind: 'one', hint: 'Cone or cup?', opts: [o('cone', 'Waffle cone', '#D9A066', '#B9803E'), o('choco', 'Choc cone', '#6B3A1E', '#4A2610'), o('cup', 'Cup', '#FFFFFF', '#F28DB2')] },
      { id: 'scoops', label: 'Scoops', kind: 'seq', hint: 'Scoop, bottom first', max: 4, unit: 'scoop', pos: (i) => (i === 0 ? 'Bottom scoop' : `Scoop ${i + 1}`), gen: { n: N([1, 1], [1, 2], [2, 2], [2, 3], [3, 4]), kinds: [1, 2, 2, 3, 3] },
        opts: [o('straw', 'Strawberry', '#F59AB0', '#E0708E'), o('lemon', 'Lemon', '#FBE38A', '#EBC94F'), o('choc', 'Chocolate', '#7A4A2A', '#5C351C'), o('pista', 'Pistachio', '#B5D98A', '#8FBF5E'), o('vanilla', 'Vanilla', '#FFF4D6', '#EEDDB0'), o('blue', 'Blueberry', '#8E8BE0', '#6C68C8'), o('mint', 'Mint', '#A8E6CF', '#7CCFB0')] },
      { id: 'tops', label: 'Toppings', kind: 'many', hint: 'Finish it off', max: 3, maxEach: 1, unit: 'topping', gen: { n: N([0, 0], [0, 1], [0, 1], [1, 2], [1, 2]), kinds: [1, 1, 1, 2, 2] },
        opts: [o('sprinkles', 'Sprinkles', '#FF6FA8', '#5BC0EB', 'sprinkles'), o('cherry', 'Cherry', '#D7263D', '#8E1020', 'a cherry'), o('wafer', 'Wafer', '#E8C48A', '#C99B55', 'a wafer'), o('sauce', 'Choc sauce', '#4A2610', '#2E170A', 'choc sauce')] },
    ],
    speech: (b, n) => {
      const sc = (b.scoops ?? []).map((id) => n.name('scoops', id));
      const what = sc.length === 1 ? `One scoop of ${sc[0]} in a ${n.one('holder')}` : `${sc.length} scoops in a ${n.one('holder')}: ${sc[0]} at the bottom, then ${sc.slice(1).join(', then ')}`;
      return `${what}${b.tops?.length ? `, with ${n.counts('tops', (id) => n.name('tops', id))}` : ''}, please!`;
    },
    sample: { holder: ['cone'], scoops: ['pista', 'straw', 'vanilla'], tops: ['cherry'] },
  },

  Flowers: {
    kind: 'Flowers', thing: 'bouquet', title: 'Make the bouquets', serve: 'Wrap it up',
    how: 'Count out the stems they ask for, then pick the paper and the ribbon.',
    price: { base: 1.4, per: 0.25 },
    slots: [
      { id: 'stems', label: 'Flowers', kind: 'many', hint: 'Count the stems', max: 9, maxEach: 5, unit: 'stem', gen: { n: N([2, 3], [3, 4], [3, 5], [4, 6], [5, 7]), kinds: [1, 2, 2, 3, 3] },
        opts: [o('rose', 'Roses', '#D7263D', '#8E1020', 'a rose'), o('tulip', 'Tulips', '#FF7FA8', '#E0508A', 'a tulip'), o('sun', 'Sunflowers', '#FFC93C', '#6B3A1E', 'a sunflower'), o('daisy', 'Daisies', '#FFFFFF', '#FFC93C', 'a daisy'), o('lav', 'Lavender', '#9B7ED9', '#7A5CC0', 'a lavender'), o('bell', 'Bluebells', '#5B8DEF', '#3B6FD0', 'a bluebell')] },
      { id: 'wrap', label: 'Paper', kind: 'one', hint: 'Pick the paper', opts: [o('kraft', 'Brown', '#C9A27A', '#A8814F'), o('pink', 'Pink', '#F7B7CF', '#E58FB0'), o('blue', 'Blue', '#A9CBEF', '#7FAEE0'), o('mint', 'Mint', '#BDE8D2', '#8FD0B0'), o('dots', 'Polka dot', '#FFFFFF', '#E0508A')] },
      { id: 'ribbon', label: 'Ribbon', kind: 'one', optional: true, hint: 'Tie a ribbon', opts: [o('red', 'Red', '#D7263D'), o('gold', 'Gold', '#E0B030'), o('purple', 'Purple', '#8E4FA3'), o('white', 'White', '#FFFFFF')] },
    ],
    speech: (_b, n) => `A bouquet of ${n.counts('stems')}, wrapped in ${n.one('wrap')} paper${n.one('ribbon') ? ` with a ${n.one('ribbon')} ribbon` : ''}, please.`,
    sample: { stems: ['rose', 'rose', 'sun', 'daisy', 'tulip'], wrap: ['kraft'], ribbon: ['red'] },
  },

  Café: {
    kind: 'Café', thing: 'drink', title: 'Make the drinks', serve: 'Serve the drink',
    how: 'Pick the cup size and the drink, add milk and extras, then finish with latte art if they ask.',
    price: { base: 1.6, per: 0.3 },
    slots: [
      { id: 'size', label: 'Cup', kind: 'one', hint: 'Pick the cup size', opts: [o('S', 'Small', '#FFFFFF', '#6B3A1E'), o('M', 'Medium', '#FFFFFF', '#6B3A1E'), o('L', 'Large', '#FFFFFF', '#6B3A1E')] },
      { id: 'drink', label: 'Drink', kind: 'one', hint: 'Pour the drink', opts: [o('coffee', 'Coffee', '#6B4226', '#4A2C18'), o('cocoa', 'Hot cocoa', '#8B5A3C', '#6A4029'), o('chai', 'Chai', '#C68B59', '#A86E3E'), o('matcha', 'Matcha', '#8DB85A', '#6E9A3E'), o('berry', 'Berry tea', '#C2456B', '#9C2E50')] },
      { id: 'milk', label: 'Milk', kind: 'one', optional: true, hint: 'Splash of milk?', gen: { chance: [0.5, 0.6, 0.6, 0.7, 0.7] }, opts: [o('milk', 'Milk', '#FFFFFF'), o('oat', 'Oat milk', '#F1E3C8'), o('coco', 'Coconut milk', '#FBF6EC')] },
      { id: 'extras', label: 'Extras', kind: 'many', hint: 'Extras on the side', max: 5, maxEach: 3, unit: 'extra', gen: { n: N([0, 1], [0, 1], [1, 2], [1, 3], [2, 4]), kinds: [1, 1, 1, 2, 2] },
        opts: [o('sugar', 'Sugar cubes', '#FFFFFF', '#DDD6C8', 'a sugar cube'), o('mallow', 'Marshmallows', '#FFD6E5', '#FFFFFF', 'a marshmallow'), o('biscuit', 'Biscuits', '#D9A066', '#B9803E', 'a biscuit')] },
      { id: 'art', label: 'Latte art', kind: 'one', optional: true, hint: 'Draw on the foam', gen: { chance: [0, 0.3, 0.4, 0.6, 0.7] }, opts: [o('heart', 'Heart', '#FFF8EC'), o('leaf', 'Leaf', '#FFF8EC'), o('star', 'Star', '#FFF8EC'), o('bear', 'Bear', '#FFF8EC')] },
    ],
    speech: (b, n) => `Could I get a ${n.one('size')} ${n.one('drink')}${n.one('milk') ? ` with ${n.one('milk')}` : ''}${b.extras?.length ? `, ${n.counts('extras')} on the side` : ''}${n.one('art') ? `, and a ${n.one('art')} drawn on top` : ''}?`,
    sample: { size: ['L'], drink: ['coffee'], milk: ['milk'], extras: ['biscuit'], art: ['heart'] },
  },

  Sweets: {
    kind: 'Sweets', thing: 'sweet bag', title: 'Fill the sweet bags', serve: 'Twist the bag',
    how: 'Pick the bag, then count in exactly the sweets they ask for. No sneaky extras!',
    price: { base: 1.4, per: 0.2 },
    slots: [
      { id: 'bag', label: 'Bag', kind: 'one', hint: 'Pick a bag', opts: [o('pink', 'Pink stripes', '#FF9EC4', '#FFFFFF'), o('blue', 'Blue stripes', '#8FC3F2', '#FFFFFF'), o('kraft', 'Brown paper', '#C9A27A', '#A8814F'), o('gold', 'Gold', '#E8C25A', '#C99B2A')] },
      { id: 'sweets', label: 'Sweets', kind: 'many', hint: 'Count the sweets in', max: 12, maxEach: 6, unit: 'sweet', gen: { n: N([2, 3], [3, 5], [4, 6], [5, 8], [6, 10]), kinds: [1, 2, 2, 3, 4] },
        opts: [o('toffee', 'Toffees', '#C68642', '#F3E3C3', 'a toffee'), o('lolly', 'Lollipops', '#FF5FA2', '#FFFFFF', 'a lollipop'), o('bear', 'Gummy bears', '#FF8C42', '#FFB37A', 'a gummy bear'), o('mint', 'Mints', '#9FE0C3', '#FFFFFF', 'a mint'), o('bean', 'Jelly beans', '#8E6BE0', '#B9A0F2', 'a jelly bean'), o('drop', 'Choc drops', '#5A341C', '#7A4A2A', 'a choc drop')] },
    ],
    speech: (_b, n) => `A ${n.one('bag')} bag with ${n.counts('sweets')}, please!`,
    sample: { bag: ['pink'], sweets: ['lolly', 'bear', 'bear', 'toffee', 'mint', 'bean'] },
  },

  Deli: {
    kind: 'Deli', thing: 'sandwich', title: 'Stack the sandwiches', serve: 'Wrap the sandwich',
    how: 'Pick the bread, then stack the fillings from the bottom up, in the order they say.',
    price: { base: 1.6, per: 0.3 },
    slots: [
      { id: 'bread', label: 'Bread', kind: 'one', hint: 'Pick the bread', opts: [o('white', 'White', '#F5E6C8', '#D9B98A'), o('brown', 'Brown', '#B07A4A', '#8A5A30'), o('seeded', 'Seeded', '#C9A06A', '#6B4A2A'), o('rye', 'Rye', '#8A5A3A', '#6B4228')] },
      { id: 'fill', label: 'Fillings', kind: 'seq', hint: 'Stack, bottom first', max: 6, unit: 'layer', pos: pos('Layer', 'Bottom layer'), gen: { n: N([1, 2], [2, 3], [2, 4], [3, 5], [4, 6]), kinds: [1, 2, 3, 3, 4] },
        opts: [o('ham', 'Ham', '#F2A7A0', '#E08A82'), o('cheese', 'Cheese', '#FFD24A', '#E8B420'), o('lettuce', 'Lettuce', '#6DBE45', '#4E9A2E'), o('tomato', 'Tomato', '#E2412F', '#B82A1C'), o('turkey', 'Turkey', '#E8C3A0', '#CFA27A'), o('cucumber', 'Cucumber', '#9BCB6B', '#4E8A2E'), o('egg', 'Egg', '#FFFDF4', '#FFC93C')] },
      { id: 'sauce', label: 'Sauce', kind: 'one', optional: true, hint: 'A sauce on top?', opts: [o('mayo', 'Mayo', '#FFF6D8'), o('mustard', 'Mustard', '#E8B420'), o('pesto', 'Pesto', '#5E9A3A'), o('ketchup', 'Ketchup', '#C8321F')] },
    ],
    speech: (_b, n) => `${n.one('bread').replace(/^./, (c) => c.toUpperCase())} bread with ${n.list('fill')}${n.one('sauce') ? `, and ${n.one('sauce')}` : ''}. Bottom to top, please!`,
    sample: { bread: ['seeded'], fill: ['lettuce', 'ham', 'cheese', 'tomato'], sauce: ['mayo'] },
  },

  Toys: {
    kind: 'Toys', thing: 'present', title: 'Wrap the presents', serve: 'Hand over the gift',
    how: 'Put the right toy in the box, then pick the paper, the bow and a tag.',
    price: { base: 1.8, per: 0.4 },
    slots: [
      { id: 'toy', label: 'Toy', kind: 'one', hint: 'Find the toy', opts: [o('teddy', 'Teddy', '#B9803E', '#8A5A2B'), o('train', 'Train', '#D7263D', '#2B2118'), o('ball', 'Ball', '#3B6FB6', '#FFC93C'), o('robot', 'Robot', '#9AA4B2', '#5BC0EB'), o('rocket', 'Rocket', '#FFFFFF', '#E63B2E'), o('duck', 'Duck', '#FFD24A', '#F08A24')] },
      { id: 'paper', label: 'Paper', kind: 'one', hint: 'Wrap it', opts: [o('red', 'Red stripes', '#E63B2E', '#FFFFFF'), o('blue', 'Blue stars', '#2E5FB8', '#FFD24A'), o('green', 'Green dots', '#2F8F46', '#FFFFFF'), o('gold', 'Gold', '#E0B030', '#FFF1B8'), o('purple', 'Purple', '#8E4FA3', '#F3C6FF')] },
      { id: 'bow', label: 'Bow', kind: 'one', hint: 'Tie a bow', opts: [o('red', 'Red', '#D7263D'), o('gold', 'Gold', '#E0B030'), o('pink', 'Pink', '#FF7FA8'), o('white', 'White', '#FFFFFF'), o('blue', 'Blue', '#3B6FB6')] },
      { id: 'tag', label: 'Tag', kind: 'one', optional: true, hint: 'Add a tag', opts: [o('heart', 'Heart', '#FF7FA8'), o('star', 'Star', '#FFD24A'), o('smile', 'Smiley', '#8FD0B0')] },
    ],
    speech: (_b, n) => `Could you wrap the ${n.one('toy')} in ${n.one('paper')} paper with a ${n.one('bow')} bow${n.one('tag') ? ` and a ${n.one('tag')} tag` : ''}? It’s a present!`,
    sample: { toy: ['teddy'], paper: ['red'], bow: ['gold'], tag: ['star'] },
  },

  Pets: {
    kind: 'Pets', thing: 'feeding', title: 'Feed the animals', serve: 'Feed them',
    how: 'Bring out the right animal, put their food in the right bowl, and count out their treats.',
    price: { base: 1.6, per: 0.35 },
    slots: [
      { id: 'pet', label: 'Animal', kind: 'one', hint: 'Who’s hungry?', opts: [o('puppy', 'Puppy', '#C98E62', '#8A5A2B'), o('kitten', 'Kitten', '#F0A050', '#FFFFFF'), o('bunny', 'Bunny', '#E8E2DA', '#FF9EC4'), o('fish', 'Goldfish', '#FF8C2A', '#9AD8F0'), o('hamster', 'Hamster', '#E0A867', '#FFFFFF'), o('parrot', 'Parrot', '#3FB34F', '#E63B2E')] },
      { id: 'bowl', label: 'Bowl', kind: 'one', hint: 'Pick the bowl', opts: [o('red', 'Red', '#E63B2E'), o('blue', 'Blue', '#3B6FB6'), o('green', 'Green', '#2F8F46'), o('yellow', 'Yellow', '#FFC93C')] },
      { id: 'food', label: 'Food', kind: 'one', hint: 'Fill the bowl', opts: [o('kibble', 'Kibble', '#A8693A', '#7A4A2A'), o('fishfood', 'Fish food', '#E86A3A', '#F7B23B'), o('carrot', 'Carrots', '#F08A24', '#3E9B3A'), o('seeds', 'Seeds', '#E8C98A', '#8A6A3A'), o('tuna', 'Tuna', '#E8A5A0', '#C97A72')] },
      { id: 'treats', label: 'Treats', kind: 'many', hint: 'Count the treats', max: 5, maxEach: 3, unit: 'treat', gen: { n: N([0, 1], [1, 2], [1, 2], [2, 3], [2, 4]), kinds: [1, 1, 1, 2, 2] },
        opts: [o('bone', 'Biscuits', '#D9A066', '#B9803E', 'a biscuit'), o('berry', 'Berries', '#8E3FA3', '#5A2470', 'a berry'), o('apple', 'Apple bits', '#E63B2E', '#7FC24A', 'an apple bit')] },
    ],
    // every animal gets the food it eats
    fix: (b) => ({ ...b, food: [{ puppy: 'kibble', kitten: 'tuna', bunny: 'carrot', fish: 'fishfood', hamster: 'seeds', parrot: 'seeds' }[b.pet?.[0] ?? 'puppy'] ?? 'kibble'] }),
    speech: (b, n) => `Time to feed the ${n.one('pet')}! ${n.one('food').replace(/^./, (c) => c.toUpperCase())} in the ${n.one('bowl')} bowl${b.treats?.length ? `, and ${n.counts('treats')} as a treat` : ''}.`,
    sample: { pet: ['puppy'], bowl: ['red'], food: ['kibble'], treats: ['bone', 'bone'] },
  },

  Books: {
    kind: 'Books', thing: 'book stack', title: 'Find the books', serve: 'Ring it up',
    how: 'Find the books they ask for and stack them in order, the first one at the bottom. Then bag them.',
    price: { base: 1.6, per: 0.4 },
    slots: [
      { id: 'books', label: 'Books', kind: 'seq', unique: true, hint: 'Stack, first at the bottom', max: 5, unit: 'book', pos: pos('Book', 'Bottom'), gen: { n: N([1, 2], [2, 2], [2, 3], [3, 4], [3, 5]) },
        opts: [o('cook', 'Red cookbook', '#D7263D', '#FFFFFF'), o('garden', 'Green garden book', '#2F8F46', '#FFFFFF'), o('sea', 'Blue sea story', '#2E5FB8', '#FFFFFF'), o('puzzle', 'Orange puzzles', '#F08A24', '#FFFFFF'), o('poems', 'Purple poems', '#8E4FA3', '#FFFFFF'), o('jokes', 'Yellow jokes', '#FFD24A', '#2B2118'), o('space', 'Black space book', '#2B2E3A', '#FFD24A')] },
      { id: 'bag', label: 'Bag', kind: 'one', hint: 'Bag them up', opts: [o('paper', 'Paper bag', '#C9A27A'), o('tote', 'Cloth tote', '#F3EAD7', '#2E5FB8'), o('gift', 'Gift wrap', '#E63B2E', '#FFD24A')] },
      { id: 'mark', label: 'Bookmark', kind: 'one', optional: true, hint: 'Free bookmark?', opts: [o('cat', 'Cat', '#2B2118'), o('star', 'Star', '#FFC93C'), o('rocket', 'Rocket', '#E63B2E')] },
    ],
    speech: (b, n) => `I’m looking for ${(b.books ?? []).map((id) => 'the ' + n.name('books', id)).join(', then ')}${n.n('books') > 1 ? ', stacked in that order' : ''}. In a ${n.one('bag')}${n.one('mark') ? `, with a ${n.one('mark')} bookmark` : ''}, please.`,
    sample: { books: ['cook', 'sea', 'jokes'], bag: ['tote'], mark: ['star'] },
  },

  Barber: {
    kind: 'Barber', thing: 'haircut', title: 'Cut and style', serve: 'Show the mirror',
    how: 'Give the customer the haircut they ask for, colour it, and add a finishing touch.',
    price: { base: 1.8, per: 0.5 },
    slots: [
      { id: 'style', label: 'Cut', kind: 'one', hint: 'Pick the cut', opts: [o('buzz', 'Buzz cut', '#2B2118'), o('bob', 'Bob', '#2B2118'), o('spiky', 'Spiky cut', '#2B2118'), o('curly', 'Curly cut', '#2B2118'), o('mohawk', 'Mohawk', '#2B2118'), o('bun', 'Top bun', '#2B2118')] },
      { id: 'colour', label: 'Colour', kind: 'one', hint: 'Pick the colour', opts: [o('brown', 'Brown', '#6B4226'), o('black', 'Black', '#231A14'), o('blonde', 'Blonde', '#E8C25A'), o('ginger', 'Ginger', '#C8561F'), o('blue', 'Blue', '#3B7BE0'), o('pink', 'Pink', '#FF6FA8')] },
      { id: 'finish', label: 'Finish', kind: 'one', optional: true, hint: 'Finishing touch', gen: { chance: [0.2, 0.4, 0.5, 0.7, 0.8] }, opts: [o('clip', 'Star clip', '#FFC93C'), o('band', 'Headband', '#E63B2E'), o('glitter', 'Glitter', '#C9A7FF'), o('bow', 'Bow', '#FF7FA8')] },
    ],
    speech: (_b, n) => `${a(n.one('style')).replace(/^./, (c) => c.toUpperCase())}, please, in ${n.one('colour')}${n.one('finish') ? `, with ${a(n.one('finish'))}` : ''}!`,
    sample: { style: ['spiky'], colour: ['blue'], finish: ['clip'] },
  },

  Music: {
    kind: 'Music', thing: 'record crate', title: 'Dig the crates', serve: 'Ring it up',
    how: 'Fill the crate with the records they want, then add the freebie if they ask.',
    price: { base: 1.4, per: 0.3 },
    slots: [
      { id: 'crate', label: 'Crate', kind: 'one', hint: 'Pick a crate', opts: [o('wood', 'Wooden', '#B9803E', '#8A5A2B'), o('red', 'Red', '#D7263D', '#8E1020'), o('blue', 'Blue', '#2E5FB8', '#1E3F80')] },
      { id: 'records', label: 'Records', kind: 'many', hint: 'Find the records', max: 8, maxEach: 4, unit: 'record', gen: { n: N([1, 2], [2, 3], [2, 4], [3, 5], [4, 6]), kinds: [1, 2, 2, 3, 3] },
        opts: [o('rock', 'Rock', '#E63B2E', '#2B2118', 'a rock record'), o('jazz', 'Jazz', '#2E5FB8', '#FFD24A', 'a jazz record'), o('classic', 'Classical', '#E0B030', '#FFFFFF', 'a classical record'), o('pop', 'Pop', '#FF6FA8', '#FFFFFF', 'a pop record'), o('reggae', 'Reggae', '#2F8F46', '#FFD24A', 'a reggae record'), o('disco', 'Disco', '#8E4FA3', '#C9A7FF', 'a disco record')] },
      { id: 'extra', label: 'Freebie', kind: 'one', optional: true, hint: 'A freebie?', opts: [o('poster', 'Poster', '#FFC93C'), o('badge', 'Badge', '#E63B2E'), o('sticker', 'Sticker', '#5BC0EB')] },
    ],
    speech: (_b, n) => `Have you got ${n.counts('records', (id, k) => (k === 1 ? a(n.name('records', id)) + ' record' : `${k} ${n.name('records', id)} records`))}? In a ${n.one('crate')} crate${n.one('extra') ? `, and could I have a free ${n.one('extra')}?` : ', please.'}`,
    sample: { crate: ['wood'], records: ['rock', 'jazz', 'pop', 'disco'], extra: ['poster'] },
  },

  Bikes: {
    kind: 'Bikes', thing: 'bike', title: 'Build the bikes', serve: 'Roll it out',
    how: 'Pick the frame colour and the wheels, then add a bell, a basket and extras if they ask.',
    price: { base: 1.8, per: 0.4 },
    slots: [
      { id: 'frame', label: 'Frame', kind: 'one', hint: 'Paint the frame', opts: [o('red', 'Red', '#E63B2E'), o('blue', 'Blue', '#2E5FB8'), o('green', 'Green', '#2F8F46'), o('yellow', 'Yellow', '#F2C230'), o('purple', 'Purple', '#8E4FA3'), o('black', 'Black', '#2B2E3A')] },
      { id: 'wheels', label: 'Wheels', kind: 'one', hint: 'Fit the wheels', opts: [o('thin', 'Thin racing', '#2B2118', '#C9CED3'), o('chunky', 'Chunky', '#2B2118', '#8A8F98'), o('rainbow', 'Rainbow spokes', '#2B2118', '#FF6FA8')] },
      { id: 'bell', label: 'Bell', kind: 'one', optional: true, hint: 'Ding ding?', opts: [o('silver', 'Silver bell', '#C9CED3'), o('gold', 'Gold bell', '#E0B030'), o('horn', 'Honk horn', '#E63B2E')] },
      { id: 'basket', label: 'Basket', kind: 'one', optional: true, hint: 'A basket?', opts: [o('wicker', 'Wicker', '#C9A06A', '#9A733E'), o('wire', 'Wire', '#8A8F98', '#5A5F68'), o('flower', 'Flowery', '#FFFFFF', '#FF7FA8')] },
      { id: 'extras', label: 'Extras', kind: 'many', hint: 'Extras', max: 3, maxEach: 1, unit: 'extra', gen: { n: N([0, 0], [0, 1], [0, 1], [1, 2], [1, 2]), kinds: [1, 1, 1, 2, 2] },
        opts: [o('streamers', 'Streamers', '#FF6FA8', '#5BC0EB', 'streamers'), o('lamp', 'Lamp', '#FFE066', '#C9CED3', 'a lamp'), o('flag', 'Flag', '#F08A24', '#FFFFFF', 'a flag')] },
    ],
    speech: (b, n) => `A ${n.one('frame')} bike with ${n.one('wheels')} wheels${n.one('bell') ? `, ${a(n.one('bell'))}` : ''}${n.one('basket') ? `, ${a(n.one('basket'))} basket` : ''}${b.extras?.length ? `, and ${n.counts('extras', (id) => n.name('extras', id))}` : ''}, please!`,
    sample: { frame: ['red'], wheels: ['thin'], bell: ['gold'], basket: ['wicker'], extras: [] },
  },

  Tailor: {
    kind: 'Tailor', thing: 'outfit', title: 'Sew the outfits', serve: 'Fold and bag it',
    how: 'Cut the right piece, pick the cloth colour and pattern, then sew on the buttons.',
    price: { base: 1.8, per: 0.3 },
    slots: [
      { id: 'cut', label: 'Cut', kind: 'one', hint: 'What are we sewing?', opts: [o('tee', 'T-shirt', '#888'), o('shirt', 'Shirt', '#888'), o('hoodie', 'Hoodie', '#888'), o('dress', 'Dress', '#888')] },
      { id: 'cloth', label: 'Colour', kind: 'one', hint: 'Pick the cloth', opts: [o('red', 'Red', '#E04A3C'), o('blue', 'Blue', '#3B6FD0'), o('green', 'Green', '#3E9B55'), o('yellow', 'Yellow', '#F4C53A'), o('purple', 'Purple', '#9058B0'), o('white', 'White', '#F7F4EE')] },
      { id: 'pattern', label: 'Pattern', kind: 'one', hint: 'Pick the pattern', opts: [o('plain', 'Plain', '#CCCCCC'), o('stripes', 'Stripes', '#FFFFFF'), o('dots', 'Dots', '#FFFFFF'), o('checks', 'Checks', '#FFFFFF'), o('stars', 'Stars', '#FFD24A')] },
      { id: 'buttons', label: 'Buttons', kind: 'many', hint: 'Sew on buttons', max: 6, maxEach: 6, unit: 'button', gen: { n: N([1, 2], [2, 3], [2, 4], [3, 5], [3, 6]), kinds: [1, 1, 1, 2, 2] },
        opts: [o('gold', 'Gold', '#E0B030', '#8A6A10', 'a gold button'), o('white', 'White', '#FFFFFF', '#9AA0A8', 'a white button'), o('red', 'Red', '#D7263D', '#8E1020', 'a red button'), o('black', 'Black', '#2B2118', '#000000', 'a black button')] },
    ],
    speech: (_b, n) => `${a(n.one('cloth')).replace(/^./, (c) => c.toUpperCase())} ${n.one('cut')}${n.one('pattern') === 'plain' ? ', plain' : ` with ${n.one('pattern')}`}, and ${n.counts('buttons', (id, k) => `${k} ${n.name('buttons', id)}`)} button${n.n('buttons') === 1 ? '' : 's'}, please.`,
    sample: { cut: ['shirt'], cloth: ['blue'], pattern: ['stripes'], buttons: ['gold', 'gold', 'gold', 'gold'] },
  },

  Cinema: {
    kind: 'Cinema', thing: 'snack combo', title: 'Run the snack stand', serve: 'Hand over the tray',
    how: 'Fill the popcorn, pour the drink and add the snacks to the tray before the film starts!',
    price: { base: 1.6, per: 0.35 },
    slots: [
      { id: 'pop', label: 'Popcorn', kind: 'one', hint: 'Popcorn size', opts: [o('S', 'Small', '#FFF3C4'), o('M', 'Medium', '#FFF3C4'), o('L', 'Large', '#FFF3C4')] },
      { id: 'flavour', label: 'Flavour', kind: 'one', optional: true, hint: 'Sweet or salty?', opts: [o('butter', 'Butter', '#FFD45A'), o('caramel', 'Caramel', '#C98A3A'), o('salty', 'Salty', '#FFFBEA')] },
      { id: 'drink', label: 'Drink', kind: 'one', hint: 'Pour a drink', opts: [o('cola', 'Cola', '#4A2A1A'), o('orange', 'Orange fizz', '#F58A1F'), o('lemon', 'Lemonade', '#F3E27A'), o('berry', 'Berry fizz', '#C2456B'), o('water', 'Water', '#CFEAF7')] },
      { id: 'snacks', label: 'Snacks', kind: 'many', hint: 'Add snacks', max: 4, maxEach: 2, unit: 'snack', gen: { n: N([0, 1], [1, 1], [1, 2], [1, 3], [2, 4]), kinds: [1, 1, 2, 2, 3] },
        opts: [o('choc', 'Choc bars', '#6B3A1E', '#E63B2E', 'a choc bar'), o('gummy', 'Gummy worms', '#FF8C42', '#3FB34F', 'gummy worms'), o('nachos', 'Nachos', '#F2C230', '#E63B2E', 'nachos'), o('pretzel', 'Pretzels', '#B9803E', '#FFFFFF', 'a pretzel')] },
    ],
    speech: (b, n) => `${a(n.one('pop')).replace(/^./, (c) => c.toUpperCase())}${n.one('flavour') ? ` ${n.one('flavour')}` : ''} popcorn and ${a(n.one('drink'))}${b.snacks?.length ? `, plus ${n.counts('snacks')}` : ''}. Quick, the film’s starting!`,
    sample: { pop: ['L'], flavour: ['butter'], drink: ['cola'], snacks: ['choc'] },
  },

  Pharmacy: {
    kind: 'Pharmacy', thing: 'vitamin bottle', title: 'Count the vitamins', serve: 'Hand it over',
    how: 'Pick the bottle, count in exactly the right vitamins, then stick on the right label.',
    price: { base: 1.6, per: 0.25 },
    slots: [
      { id: 'bottle', label: 'Bottle', kind: 'one', hint: 'Pick the bottle', opts: [o('amber', 'Brown', '#B5651D', '#FFFFFF'), o('white', 'White', '#F4F4F0', '#2F8F46'), o('blue', 'Blue', '#4A7FD0', '#FFFFFF')] },
      { id: 'pills', label: 'Vitamins', kind: 'many', hint: 'Count the vitamins', max: 10, maxEach: 6, unit: 'vitamin', gen: { n: N([2, 3], [3, 4], [3, 6], [4, 8], [5, 9]), kinds: [1, 1, 2, 2, 3] },
        opts: [o('orange', 'Orange', '#FF9F43', '#FFC98A', 'an orange vitamin'), o('red', 'Red', '#E84B5C', '#F7A0AA', 'a red vitamin'), o('yellow', 'Yellow', '#FFD24A', '#FFE9A0', 'a yellow vitamin'), o('green', 'Green', '#5DBB45', '#A8DD98', 'a green vitamin')] },
      { id: 'label', label: 'Label', kind: 'one', hint: 'Stick on a label', opts: [o('sun', 'Morning', '#FFC93C'), o('moon', 'Bedtime', '#3B4FA0'), o('heart', 'With love', '#FF7FA8')] },
    ],
    speech: (_b, n) => `${n.counts('pills', (id, k) => `${k} ${n.name('pills', id)}`).replace(/^./, (c) => c.toUpperCase())} vitamin${n.n('pills') === 1 ? '' : 's'} in a ${n.one('bottle')} bottle, with the “${n.one('label')}” label, please.`,
    sample: { bottle: ['amber'], pills: ['orange', 'orange', 'red', 'yellow', 'yellow'], label: ['sun'] },
  },

  Shoes: {
    kind: 'Shoes', thing: 'shoe box', title: 'Box the shoes', serve: 'Close the box',
    how: 'Find the right shoes in the right colour, lace them up, and put them in the right box.',
    price: { base: 1.8, per: 0.4 },
    slots: [
      { id: 'type', label: 'Shoes', kind: 'one', hint: 'Which shoes?', opts: [o('trainer', 'Trainers', '#888'), o('boot', 'Boots', '#888'), o('sandal', 'Sandals', '#888'), o('party', 'Party shoes', '#888'), o('welly', 'Wellies', '#888')] },
      { id: 'colour', label: 'Colour', kind: 'one', hint: 'Pick the colour', opts: [o('red', 'Red', '#E04A3C'), o('blue', 'Blue', '#3B6FD0'), o('pink', 'Pink', '#FF7FB0'), o('black', 'Black', '#2B2E3A'), o('yellow', 'Yellow', '#F4C53A'), o('green', 'Green', '#3E9B55')] },
      { id: 'laces', label: 'Laces', kind: 'one', optional: true, hint: 'Lace them up', opts: [o('white', 'White', '#FFFFFF'), o('rainbow', 'Rainbow', '#FF6FA8', '#5BC0EB'), o('red', 'Red', '#D7263D'), o('glow', 'Glow green', '#7CFF6B')] },
      { id: 'box', label: 'Box', kind: 'one', hint: 'Pick the box', opts: [o('kraft', 'Brown', '#C9A27A', '#A8814F'), o('blue', 'Blue', '#7FAEE0', '#4F86C8'), o('pink', 'Pink', '#F7B7CF', '#E58FB0'), o('black', 'Black', '#3A3D48', '#22242C')] },
    ],
    speech: (_b, n) => `Have you got ${n.one('colour')} ${n.one('type')}${n.one('laces') ? ` with ${n.one('laces')} laces` : ''}? In the ${n.one('box')} box, please.`,
    sample: { type: ['trainer'], colour: ['red'], laces: ['white'], box: ['kraft'] },
  },

  Library: {
    kind: 'Library', thing: 'shelving', title: 'Shelve the returns', serve: 'Stamp the card',
    how: 'Readers bring books back. Put each one on the right shelf, and add a sticker if they loved it.',
    price: { base: 1.4, per: 0.3 },
    slots: [
      { id: 'shelf', label: 'Shelves', kind: 'many', hint: 'Shelve the books', max: 10, maxEach: 4, unit: 'book', gen: { n: N([1, 2], [2, 3], [2, 4], [3, 5], [4, 6]), kinds: [1, 2, 2, 3, 3] },
        opts: [o('dino', 'Dinosaurs', '#3E9B55', '#FFFFFF', 'a dinosaur book'), o('space', 'Space', '#2E3F8F', '#FFD24A', 'a space book'), o('cook', 'Cooking', '#F08A24', '#FFFFFF', 'a cooking book'), o('art', 'Art', '#E0508A', '#FFFFFF', 'an art book'), o('animals', 'Animals', '#8A5A2B', '#FFFFFF', 'an animal book'), o('sea', 'Sea', '#2A9DB0', '#FFFFFF', 'a sea book')] },
      { id: 'sticker', label: 'Sticker', kind: 'one', optional: true, hint: 'Loved it?', opts: [o('star', 'Gold star', '#FFC93C'), o('smile', 'Smiley', '#8FD0B0'), o('heart', 'Heart', '#FF7FA8')] },
    ],
    speech: (_b, n) => `I’m bringing back ${n.counts('shelf', (id, k) => {
      const w = n.name('shelf', id).replace(/s$/, '');
      return k === 1 ? `${a(w)} book` : `${k} ${w} books`;
    })}. Can you put them on the right shelves${n.one('sticker') ? `? Oh, and a ${n.one('sticker')} sticker, I loved them!` : ', please?'}`,
    sample: { shelf: ['dino', 'dino', 'space', 'art', 'cook', 'sea'], sticker: ['star'] },
  },
};

export const GAME_KINDS = Object.keys(GAMES);
export type { Build, GameDef, Namer };
