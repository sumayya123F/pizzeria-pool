// Green Basket Market, the town's supermarket: like a real one, it sells everything, whether your shop needs it
// or not. Fruit and vegetables in crates, the bakery, fridges and freezers, and aisles of drinks, snacks,
// breakfast, the pantry, cleaning things, pet food, toys, flowers…
//
// Trolley keys:
//   ing:<id>   a pack of pizza toppings (tomatoes, mushrooms, cheese…): goes to Pizzeria Pool's kitchen
//   item:<id>  the pizzeria's upgrades, decorations, sweets and supplies (game/market.ts)
//   groc:<id>  everything else: goes home to your cupboards and fridge (the pantry)
//
// The floor plan is in metres: x to the east, z to the south (the entrance is on the south wall).

import { MARKET, MARKET_BY } from './market';

export type DeptId =
  | 'fruit' | 'veg' | 'bakery' | 'dairy' | 'cheese' | 'meat' | 'frozen' | 'drinks' | 'snacks' | 'breakfast'
  | 'pantry' | 'baking' | 'household' | 'health' | 'pets' | 'flowers' | 'toys' | 'home' | 'car' | 'news';

export interface Dept { id: DeptId; name: string; sign: string; color: string }

export const DEPTS: Dept[] = [
  { id: 'fruit', name: 'Fruit', sign: '🍎 Fruit', color: '#D9412B' },
  { id: 'veg', name: 'Vegetables', sign: '🥕 Vegetables', color: '#2F8F46' },
  { id: 'bakery', name: 'Bakery', sign: '🥖 Bakery', color: '#C98236' },
  { id: 'dairy', name: 'Milk & eggs', sign: '🥛 Milk & eggs', color: '#4A90C8' },
  { id: 'cheese', name: 'Cheese', sign: '🧀 Cheese', color: '#E3A92B' },
  { id: 'meat', name: 'Meat & deli', sign: '🍗 Meat & deli', color: '#B5493B' },
  { id: 'frozen', name: 'Frozen', sign: '❄️ Frozen', color: '#3BA7C9' },
  { id: 'drinks', name: 'Drinks', sign: '🧃 Drinks', color: '#E0702A' },
  { id: 'snacks', name: 'Snacks & sweets', sign: '🍬 Snacks & sweets', color: '#E0508A' },
  { id: 'breakfast', name: 'Breakfast', sign: '🥣 Breakfast', color: '#D98A1E' },
  { id: 'pantry', name: 'Pasta, rice & tins', sign: '🥫 Pasta, rice & tins', color: '#B5552E' },
  { id: 'baking', name: 'Baking & spices', sign: '🧂 Baking & spices', color: '#8C6A3F' },
  { id: 'household', name: 'Cleaning & household', sign: '🧽 Cleaning', color: '#3B8C9A' },
  { id: 'health', name: 'Health & beauty', sign: '🧴 Health & beauty', color: '#9A5FB0' },
  { id: 'pets', name: 'Pets', sign: '🐾 Pets', color: '#7A8C3A' },
  { id: 'flowers', name: 'Flowers & plants', sign: '🌻 Flowers', color: '#4FA35A' },
  { id: 'toys', name: 'Toys & party', sign: '🧸 Toys & party', color: '#3B6FB6' },
  { id: 'home', name: 'Kitchen & home', sign: '🍳 Kitchen & home', color: '#C98A00' },
  { id: 'car', name: 'Car care', sign: '🚗 Car care', color: '#5A5A64' },
  { id: 'news', name: 'Papers & treats', sign: '📰 Papers', color: '#6B6B78' },
];
export const DEPT_BY = Object.fromEntries(DEPTS.map((d) => [d.id, d])) as Record<DeptId, Dept>;

/**
 * How a product looks, in 3D on the shelves and as a little picture in lists:
 * the shape, its main colour, and a second colour (label, leaves, lid…).
 */
export type Shape =
  | 'ball' | 'oval' | 'long' | 'bunch' | 'leafy' | 'berries' | 'box' | 'can' | 'bottle' | 'jar' | 'carton' | 'bag'
  | 'tub' | 'loaf' | 'pot' | 'roll' | 'tube' | 'tray';
export type Look = [Shape, string, string?];

export interface GroceryItem { id: string; name: string; dept: DeptId; price: number; look: Look; /** a word on the pack: "1 L", "6 eggs"… */ size?: string }

const G = (dept: DeptId, rows: [string, string, number, Look, string?][]): GroceryItem[] =>
  rows.map(([id, name, price, look, size]) => ({ id, name, dept, price, look, ...(size ? { size } : {}) }));

export const GROCERY: GroceryItem[] = [
  ...G('fruit', [
    ['apples', 'Red apples', 2.2, ['ball', '#D9302B', '#5B8C2A'], 'bag of 6'],
    ['green-apples', 'Green apples', 2.2, ['ball', '#8CC63F', '#5B8C2A'], 'bag of 6'],
    ['bananas', 'Bananas', 1.5, ['bunch', '#F7D23E', '#8C6A2A'], 'bunch of 5'],
    ['oranges', 'Oranges', 2.4, ['ball', '#F28C1E', '#3E7A2A'], 'bag of 5'],
    ['lemons', 'Lemons', 1.8, ['oval', '#F5E04A', '#C9B21E'], 'bag of 4'],
    ['limes', 'Limes', 1.8, ['oval', '#6DBE45', '#3E7A2A'], 'bag of 4'],
    ['grapes', 'Grapes', 2.8, ['bunch', '#7D3F98', '#5B8C2A']],
    ['green-grapes', 'Green grapes', 2.8, ['bunch', '#A8D45A', '#5B8C2A']],
    ['strawberries', 'Strawberries', 3, ['berries', '#E0303F', '#3E9A3E'], 'punnet'],
    ['blueberries', 'Blueberries', 3.2, ['berries', '#3F4FA8', '#2A2E6B'], 'punnet'],
    ['raspberries', 'Raspberries', 3.4, ['berries', '#E04A6A', '#A82A4A'], 'punnet'],
    ['cherries', 'Cherries', 3.6, ['berries', '#B3192B', '#3E7A2A'], 'punnet'],
    ['watermelon', 'Watermelon', 4.5, ['ball', '#2F7A34', '#E8475A'], 'whole'],
    ['melon', 'Honeydew melon', 3, ['oval', '#DCE89A', '#B8C46A'], 'whole'],
    ['pears', 'Pears', 2.4, ['oval', '#C9D45A', '#7A5A2A'], 'bag of 4'],
    ['peaches', 'Peaches', 2.8, ['ball', '#F7A26A', '#E8604A'], 'bag of 4'],
    ['plums', 'Plums', 2.4, ['ball', '#6A2A5A', '#3E7A2A'], 'bag of 6'],
    ['kiwis', 'Kiwis', 2, ['oval', '#8A6A3A', '#7CC24A'], 'bag of 5'],
    ['mangoes', 'Mangoes', 1.9, ['oval', '#F5B02A', '#E0602A'], 'each'],
    ['coconut', 'Coconut', 1.8, ['ball', '#7A4A2A', '#F5EEDC'], 'each'],
    ['avocados', 'Avocados', 2.6, ['oval', '#3E5A2A', '#B8D45A'], 'bag of 2'],
    ['figs', 'Figs', 3, ['ball', '#6A3A6A', '#C9506A'], 'punnet'],
    ['pomegranate', 'Pomegranate', 1.5, ['ball', '#B3192B', '#E8607A'], 'each'],
    ['dragon-fruit', 'Dragon fruit', 2.5, ['oval', '#E8408A', '#7CC24A'], 'each'],
  ]),
  ...G('veg', [
    ['carrots', 'Carrots', 1.2, ['long', '#F07C1E', '#4E9A2E'], 'bag'],
    ['broccoli', 'Broccoli', 1.3, ['leafy', '#3E8A34', '#7CC24A'], 'head'],
    ['cauliflower', 'Cauliflower', 1.6, ['leafy', '#F2EDD8', '#6DAE4A'], 'head'],
    ['lettuce', 'Lettuce', 1.1, ['leafy', '#8CCB4A', '#5BA03A'], 'head'],
    ['cabbage', 'Cabbage', 1.2, ['leafy', '#A8CF7A', '#6D9A4A'], 'head'],
    ['cucumber', 'Cucumber', 0.9, ['long', '#3E7A34', '#8CC24A'], 'each'],
    ['courgettes', 'Courgettes', 1.4, ['long', '#2F6A2E', '#C9D45A'], 'pack of 3'],
    ['aubergine', 'Aubergine', 1.2, ['oval', '#4A2A5A', '#3E7A2A'], 'each'],
    ['red-peppers', 'Red peppers', 1.8, ['ball', '#D9302B', '#3E7A2A'], 'pack of 3'],
    ['yellow-peppers', 'Yellow peppers', 1.8, ['ball', '#F2C230', '#3E7A2A'], 'pack of 3'],
    ['onions', 'Brown onions', 1, ['ball', '#C9883A', '#8A5A2A'], 'bag'],
    ['garlic', 'Garlic', 0.8, ['ball', '#F2ECDC', '#C9B89A'], 'bulbs'],
    ['sweet-potatoes', 'Sweet potatoes', 1.6, ['oval', '#B5552E', '#7A3A1E'], 'bag'],
    ['pumpkin', 'Pumpkin', 3.5, ['ball', '#F07C1E', '#4E7A2E'], 'whole'],
    ['peas', 'Peas in the pod', 1.8, ['long', '#6DBE45', '#3E8A2E'], 'bag'],
    ['green-beans', 'Green beans', 1.6, ['long', '#4E9A2E', '#2F6A2E'], 'bag'],
    ['celery', 'Celery', 1, ['long', '#A8D46A', '#6DAE4A'], 'bunch'],
    ['radishes', 'Radishes', 0.9, ['ball', '#D9304A', '#4E9A2E'], 'bunch'],
    ['beetroot', 'Beetroot', 1.2, ['ball', '#7A1E3A', '#4E9A2E'], 'bunch'],
    ['leeks', 'Leeks', 1.3, ['long', '#E8F0C8', '#4E8A2E'], 'pack of 2'],
    ['ginger', 'Ginger', 0.9, ['oval', '#D9B07A', '#A8804A'], 'piece'],
    ['parsley', 'Parsley', 0.8, ['leafy', '#3E9A3E', '#2F7A2E'], 'bunch'],
    ['chillies', 'Red chillies', 0.9, ['long', '#E0302B', '#3E7A2A'], 'pack'],
    ['butternut', 'Butternut squash', 1.7, ['oval', '#F2B05A', '#C98236'], 'each'],
  ]),
  ...G('bakery', [
    ['white-loaf', 'White loaf', 1.4, ['loaf', '#E8B86A', '#F7E4C0']],
    ['brown-loaf', 'Wholemeal loaf', 1.6, ['loaf', '#9A6A3A', '#C99A6A']],
    ['baguette', 'Baguette', 1.2, ['long', '#E0A458', '#F2C98A']],
    ['croissants', 'Croissants', 2.5, ['bag', '#F2C98A', '#E0A458'], 'pack of 4'],
    ['bagels', 'Bagels', 2.2, ['bag', '#D9A066', '#F7E4C0'], 'pack of 5'],
    ['muffins', 'Blueberry muffins', 2.8, ['tray', '#C98236', '#3F4FA8'], 'pack of 4'],
    ['cookies', 'Choc chip cookies', 2, ['tray', '#D9A066', '#5A3A22'], 'pack of 8'],
    ['donuts', 'Sprinkle donuts', 3, ['tray', '#F7A6C8', '#F2C230'], 'box of 4'],
    ['cake', 'Birthday cake', 9, ['box', '#FFF4E6', '#F7A6C8']],
    ['cinnamon-rolls', 'Cinnamon rolls', 3.2, ['tray', '#C98236', '#FFF4E6'], 'pack of 4'],
    ['pitta', 'Pitta bread', 1.1, ['bag', '#F2DCAA', '#D9B07A'], 'pack of 6'],
    ['wraps', 'Wraps', 1.5, ['bag', '#F7EBCB', '#E0C08A'], 'pack of 8'],
    ['scones', 'Scones', 2.2, ['tray', '#E0B06A', '#F7E4C0'], 'pack of 4'],
    ['pie', 'Apple pie', 4, ['tray', '#E0A458', '#8A4A2A']],
  ]),
  ...G('dairy', [
    ['milk', 'Milk', 1.1, ['carton', '#FFFFFF', '#3B7FC9'], '2 litres'],
    ['choc-milk', 'Chocolate milk', 1.3, ['carton', '#8A5A3A', '#F2E6D8'], '1 litre'],
    ['oat-milk', 'Oat milk', 1.6, ['carton', '#E8D8A8', '#6A8A3A'], '1 litre'],
    ['eggs', 'Eggs', 2.2, ['tray', '#F2E8D0', '#C9A26B'], 'box of 6'],
    ['butter', 'Butter', 2, ['box', '#F7E07A', '#E0A02A'], '250 g'],
    ['yogurt', 'Strawberry yogurt', 2.4, ['tub', '#FFFFFF', '#E8607A'], 'pack of 4'],
    ['greek-yogurt', 'Greek yogurt', 2.2, ['tub', '#FFFFFF', '#3B7FC9'], '500 g'],
    ['cream', 'Double cream', 1.4, ['tub', '#FFFDF2', '#3E9A8A'], '300 ml'],
    ['custard', 'Custard', 1.5, ['carton', '#F7D84A', '#E08A2A'], '500 g'],
    ['rice-pudding', 'Rice pudding', 1.3, ['tub', '#F7F0DC', '#C9A26B']],
  ]),
  ...G('cheese', [
    ['cheddar', 'Cheddar', 2.6, ['box', '#F2B02A', '#2A5A8A'], '400 g'],
    ['cream-cheese', 'Cream cheese', 1.5, ['tub', '#FFFFFF', '#3BA7C9'], '200 g'],
    ['brie', 'Brie', 2.8, ['tub', '#F7F0DC', '#6A8A3A']],
    ['halloumi', 'Halloumi', 2.9, ['box', '#F2ECDC', '#3E7AC9']],
    ['cheese-strings', 'Cheese strings', 2.2, ['bag', '#F7D84A', '#E0302B'], 'pack of 6'],
  ]),
  ...G('meat', [
    ['fish', 'Fish fillets', 4.5, ['tray', '#F2D8C8', '#3B7FC9'], 'pack of 2'],
    ['salmon', 'Salmon', 5.5, ['tray', '#F28C6A', '#FFFFFF'], 'pack of 2'],
    ['turkey', 'Turkey slices', 2.6, ['tray', '#F2D0B8', '#5A8A3A']],
    ['meatballs', 'Meatballs', 3.4, ['tray', '#8A4A2A', '#E0302B'], 'pack of 12'],
    ['burgers', 'Burgers', 3.8, ['tray', '#A85A3A', '#F2C230'], 'pack of 4'],
    ['hummus', 'Hummus', 1.4, ['tub', '#E8D0A0', '#6A8A3A']],
    ['tofu', 'Tofu', 1.9, ['box', '#F7F2E0', '#3E9A3E']],
  ]),
  ...G('frozen', [
    ['ice-cream', 'Vanilla ice cream', 3.5, ['tub', '#FFF4DC', '#E8607A'], '1 litre'],
    ['choc-ice-cream', 'Chocolate ice cream', 3.5, ['tub', '#6A3A22', '#F2E6D8'], '1 litre'],
    ['frozen-peas', 'Frozen peas', 1.2, ['bag', '#6DBE45', '#2A8C3A'], '1 kg'],
    ['fish-fingers', 'Fish fingers', 2.8, ['box', '#3B7FC9', '#F2C230'], 'box of 10'],
    ['frozen-pizza', 'Frozen pizza', 3, ['box', '#E0302B', '#F2C230'], '(not as good as yours)'],
    ['ice-lollies', 'Ice lollies', 2.6, ['box', '#F7A6C8', '#3BA7C9'], 'box of 6'],
    ['frozen-berries', 'Frozen berries', 3.2, ['bag', '#7D3F98', '#E0303F'], '500 g'],
    ['waffles', 'Waffles', 2, ['box', '#E0A458', '#5A3A22'], 'box of 8'],
    ['ice-cubes', 'Ice cubes', 1, ['bag', '#DDF2FF', '#3BA7C9'], '2 kg'],
    ['chips', 'Oven chips', 2.2, ['bag', '#F2C230', '#E0302B'], '1 kg'],
  ]),
  ...G('drinks', [
    ['water', 'Bottled water', 0.8, ['bottle', '#BFE3F2', '#3B7FC9'], '1.5 litres'],
    ['sparkling', 'Sparkling water', 0.9, ['bottle', '#BFF2E0', '#2A8C6A'], '1.5 litres'],
    ['orange-juice', 'Orange juice', 1.9, ['carton', '#F28C1E', '#3E7A2A'], '1 litre'],
    ['apple-juice', 'Apple juice', 1.8, ['carton', '#E8D04A', '#D9302B'], '1 litre'],
    ['lemonade', 'Lemonade', 1.4, ['bottle', '#F7F0A0', '#E0A02A'], '2 litres'],
    ['cola', 'Cola', 1.5, ['bottle', '#4A2A1A', '#E0302B'], '2 litres'],
    ['iced-tea', 'Peach iced tea', 1.6, ['bottle', '#E8A04A', '#F7D0A0'], '1 litre'],
    ['smoothie', 'Mango smoothie', 2.4, ['bottle', '#F5B02A', '#3E9A3E'], '750 ml'],
    ['coffee', 'Coffee beans', 4.5, ['bag', '#5A3A22', '#E8C08A'], '250 g'],
    ['tea', 'Tea bags', 2.4, ['box', '#C9302B', '#F2E6C8'], 'box of 80'],
    ['hot-choc', 'Hot chocolate', 2.8, ['jar', '#6A3A22', '#E8C08A']],
    ['squash', 'Orange squash', 1.2, ['bottle', '#F28C1E', '#FFFFFF'], '1 litre'],
  ]),
  ...G('snacks', [
    ['crisps', 'Ready salted crisps', 1.6, ['bag', '#E0302B', '#F2C230'], 'pack of 6'],
    ['cheese-crisps', 'Cheese & onion crisps', 1.6, ['bag', '#3E9A3E', '#F2E6C8'], 'pack of 6'],
    ['popcorn', 'Popcorn', 1.8, ['bag', '#F7E8A8', '#E0302B']],
    ['pretzels', 'Pretzels', 1.5, ['bag', '#C98236', '#3B6FB6']],
    ['crackers', 'Crackers', 1.4, ['box', '#E0B06A', '#C9302B']],
    ['nuts', 'Mixed nuts', 2.8, ['bag', '#A86A3A', '#F2C230']],
    ['raisins', 'Raisins', 1.2, ['box', '#7D3F98', '#E0302B'], 'pack of 6'],
    ['cereal-bars', 'Cereal bars', 2.2, ['box', '#F2C230', '#7A4A2A'], 'pack of 5'],
    ['marshmallows', 'Marshmallows', 1.4, ['bag', '#F7C8DC', '#FFFFFF']],
    ['rice-cakes', 'Rice cakes', 1.2, ['bag', '#F7F0DC', '#3E9A3E']],
    ['biscuits', 'Biscuits', 1.3, ['roll', '#C98236', '#3B6FB6']],
    ['jelly', 'Jelly pots', 1.6, ['tub', '#E8304A', '#FFFFFF'], 'pack of 4'],
  ]),
  ...G('breakfast', [
    ['cornflakes', 'Cornflakes', 2.4, ['box', '#F2C230', '#3E9A3E']],
    ['choc-cereal', 'Choco hoops', 2.8, ['box', '#6A3A22', '#F2C230']],
    ['honey-cereal', 'Honey puffs', 2.6, ['box', '#F5B02A', '#3B6FB6']],
    ['muesli', 'Fruity muesli', 3.2, ['box', '#E8D8A8', '#D9302B']],
    ['porridge', 'Porridge oats', 1.5, ['box', '#E8D8A8', '#3B6FB6'], '1 kg'],
    ['pancake-mix', 'Pancake mix', 1.8, ['bottle', '#F7E4C0', '#E0702A']],
    ['honey', 'Honey', 3, ['jar', '#F2A81E', '#FFF4DC']],
    ['jam', 'Strawberry jam', 2, ['jar', '#C9192B', '#F7E4C0']],
    ['peanut-butter', 'Peanut butter', 2.4, ['jar', '#B5763A', '#E0302B']],
    ['choc-spread', 'Chocolate spread', 2.8, ['jar', '#5A3A22', '#FFFFFF']],
    ['maple', 'Maple syrup', 4.5, ['bottle', '#A8541E', '#E8C08A']],
  ]),
  ...G('pantry', [
    ['spaghetti', 'Spaghetti', 1, ['box', '#3B6FB6', '#F2D88A'], '500 g'],
    ['penne', 'Penne', 1, ['bag', '#F2D88A', '#3B6FB6'], '500 g'],
    ['rice', 'Rice', 1.8, ['bag', '#FFFFFF', '#D9302B'], '1 kg'],
    ['noodles', 'Noodles', 1.2, ['box', '#E0302B', '#F2D88A'], 'pack of 3'],
    ['lentils', 'Lentils', 1.4, ['bag', '#D9702A', '#F2E6C8'], '500 g'],
    ['tomato-tin', 'Chopped tomatoes', 0.7, ['can', '#E0302B', '#3E7A2A'], '400 g'],
    ['beans', 'Baked beans', 0.9, ['can', '#3B8CC9', '#E0702A'], '400 g'],
    ['soup', 'Tomato soup', 1.1, ['can', '#C9302B', '#F2E6C8'], '400 g'],
    ['tuna', 'Tuna', 1.3, ['can', '#3B6FB6', '#F2C230'], '160 g'],
    ['sweetcorn-tin', 'Sweetcorn tin', 0.8, ['can', '#F2C230', '#3E9A3E'], '340 g'],
    ['pasta-sauce', 'Pasta sauce', 1.8, ['jar', '#C9302B', '#3E7A2A']],
    ['ketchup', 'Tomato ketchup', 1.6, ['bottle', '#D9302B', '#FFFFFF']],
    ['mayo', 'Mayonnaise', 1.8, ['jar', '#FFF8DC', '#3B6FB6']],
    ['mustard', 'Mustard', 1.2, ['jar', '#F2C230', '#3E7A2A']],
    ['olive-oil', 'Olive oil', 4.5, ['bottle', '#A8B83A', '#2F5A2A'], '500 ml'],
    ['stock-cubes', 'Stock cubes', 1, ['box', '#F2B02A', '#C9302B'], 'box of 12'],
  ]),
  ...G('baking', [
    ['flour', 'Plain flour', 1, ['bag', '#FFFFFF', '#3B7FC9'], '1.5 kg'],
    ['sugar', 'Sugar', 1.1, ['bag', '#FFFFFF', '#E0302B'], '1 kg'],
    ['salt', 'Salt', 0.6, ['tube', '#FFFFFF', '#3B6FB6']],
    ['pepper', 'Black pepper', 1.4, ['jar', '#2B2118', '#F2E6C8']],
    ['cinnamon', 'Cinnamon', 1.3, ['jar', '#A8541E', '#F2E6C8']],
    ['cocoa', 'Cocoa powder', 2.4, ['tub', '#5A3A22', '#F2C230']],
    ['sprinkles', 'Rainbow sprinkles', 1.5, ['jar', '#F7A6C8', '#3BA7C9']],
    ['choc-chips', 'Chocolate chips', 1.8, ['bag', '#5A3A22', '#F2E6C8']],
    ['yeast', 'Dried yeast', 0.9, ['box', '#F2C230', '#8A5A2A']],
    ['vanilla', 'Vanilla', 2.6, ['bottle', '#3A2A1E', '#F7E4C0']],
  ]),
  ...G('household', [
    ['dish-soap', 'Washing-up liquid', 1.2, ['bottle', '#6DBE45', '#FFFFFF']],
    ['sponges', 'Sponges', 1, ['box', '#F2C230', '#3E9A3E'], 'pack of 4'],
    ['kitchen-roll', 'Kitchen roll', 2.2, ['roll', '#FFFFFF', '#3BA7C9'], 'pack of 2'],
    ['loo-roll', 'Toilet roll', 3.5, ['roll', '#FFFFFF', '#F7A6C8'], 'pack of 9'],
    ['laundry', 'Washing powder', 5, ['box', '#3B7FC9', '#F2C230']],
    ['bin-bags', 'Bin bags', 1.8, ['roll', '#2B2E33', '#F2C230'], 'roll of 20'],
    ['foil', 'Foil', 1.6, ['box', '#C9CED3', '#3B6FB6']],
    ['spray', 'Kitchen spray', 1.8, ['bottle', '#FFFFFF', '#E0302B']],
    ['bulbs', 'Light bulbs', 3, ['box', '#F2C230', '#FFFFFF'], 'pack of 2'],
    ['batteries', 'Batteries', 4, ['box', '#2B2E33', '#F2A81E'], 'pack of 8'],
    ['candles', 'Candles', 2.5, ['box', '#FFF4DC', '#9A5FB0'], 'pack of 6'],
    ['matches', 'Matches', 0.5, ['box', '#E0302B', '#F2C230']],
  ]),
  ...G('health', [
    ['toothpaste', 'Toothpaste', 1.5, ['tube', '#FFFFFF', '#3BA7C9']],
    ['toothbrush', 'Toothbrushes', 2, ['box', '#3BA7C9', '#F7A6C8'], 'pack of 2'],
    ['shampoo', 'Shampoo', 2.5, ['bottle', '#9A5FB0', '#FFFFFF']],
    ['soap', 'Hand soap', 1.4, ['bottle', '#F7A6C8', '#FFFFFF']],
    ['bubble-bath', 'Bubble bath', 2.2, ['bottle', '#3BA7C9', '#F7F0A0']],
    ['plasters', 'Plasters', 1.8, ['box', '#E8B48F', '#E0302B']],
    ['sun-cream', 'Sun cream', 5, ['tube', '#F2A81E', '#FFFFFF']],
    ['tissues', 'Tissues', 1.2, ['box', '#BFE3F2', '#FFFFFF']],
    ['hand-cream', 'Hand cream', 2.4, ['tube', '#F7F0DC', '#6A8A3A']],
    ['hairbrush', 'Hairbrush', 3, ['long', '#F7A6C8', '#2B2118']],
  ]),
  ...G('pets', [
    ['dog-food', 'Dog food', 4.5, ['bag', '#C9302B', '#F2C230'], '2 kg'],
    ['cat-food', 'Cat food', 3.5, ['can', '#3B6FB6', '#F7A6C8'], 'pack of 6'],
    ['dog-treats', 'Dog treats', 2.2, ['bag', '#8A5A2A', '#F2E6C8']],
    ['bird-seed', 'Bird seed', 2.5, ['bag', '#E8D8A8', '#3E9A3E']],
    ['cat-litter', 'Cat litter', 3, ['bag', '#9AA0A6', '#3B6FB6'], '5 kg'],
    ['chew-toy', 'Squeaky bone', 2.5, ['long', '#F2EDE0', '#E0302B']],
    ['fish-flakes', 'Fish flakes', 1.8, ['tub', '#3BA7C9', '#F28C1E']],
  ]),
  ...G('flowers', [
    ['tulips', 'Tulips', 4, ['pot', '#E8304A', '#3E9A3E'], 'bunch'],
    ['daisies', 'Daisies', 3, ['pot', '#FFFFFF', '#F2C230'], 'bunch'],
    ['cactus', 'Little cactus', 3.5, ['pot', '#3E8A4A', '#E8607A']],
    ['orchid', 'Orchid', 9, ['pot', '#C98AE0', '#FFFFFF']],
    ['herb-pot', 'Mint plant', 1.8, ['pot', '#4FA35A', '#2F7A2E']],
  ]),
  ...G('toys', [
    ['party-hats', 'Party hats', 2, ['box', '#F2C230', '#E0508A'], 'pack of 8'],
    ['birthday-candles', 'Birthday candles', 1.2, ['box', '#3BA7C9', '#F7A6C8']],
    ['kite', 'Kite', 6, ['box', '#E0302B', '#3B6FB6']],
    ['bubbles', 'Bubble wand', 1.5, ['bottle', '#BFE3F2', '#E0508A']],
    ['crayons', 'Crayons', 2, ['box', '#F2C230', '#E0302B'], 'box of 24'],
    ['colouring', 'Colouring book', 3, ['box', '#7BD394', '#3B6FB6']],
    ['beach-ball', 'Beach ball', 2.5, ['ball', '#3B6FB6', '#F2C230']],
    ['bucket-spade', 'Bucket and spade', 3.5, ['tub', '#F2C230', '#E0302B']],
    ['puzzle', 'Jigsaw puzzle', 6, ['box', '#3BA7C9', '#F2C230'], '100 pieces'],
    ['skipping-rope', 'Skipping rope', 2.2, ['roll', '#E0508A', '#F2C230']],
  ]),
  ...G('home', [
    ['oven-gloves', 'Oven gloves', 4, ['long', '#D9302B', '#FFFFFF']],
    ['apron', 'Striped apron', 7, ['box', '#3B6FB6', '#FFFFFF']],
    ['mug', 'Big mug', 3.5, ['tub', '#FFFFFF', '#E0508A']],
    ['tea-towel', 'Tea towel', 2.5, ['box', '#F2EDE0', '#3B6FB6']],
    ['lunchbox', 'Lunchbox', 4, ['box', '#7BD394', '#FFFFFF']],
    ['water-bottle', 'Water bottle', 5, ['bottle', '#3BA7C9', '#2B2E33']],
  ]),
  ...G('car', [
    ['screenwash', 'Screen wash', 2.5, ['bottle', '#3BA7C9', '#F2C230'], '5 litres'],
    ['car-sponge', 'Car-wash sponge', 2, ['box', '#F2C230', '#3B6FB6']],
    ['air-freshener', 'Pine air freshener', 1.5, ['long', '#2F7A34', '#F2C230']],
    ['car-polish', 'Car polish', 4.5, ['tub', '#C9CED3', '#E0302B']],
  ]),
  ...G('news', [
    ['newspaper', 'The Slice Street Times', 1, ['box', '#F2EDE0', '#2B2118']],
    ['comic', 'Comic', 2.5, ['box', '#F2C230', '#E0302B']],
    ['magazine', 'Cooking magazine', 3.5, ['box', '#E0508A', '#FFFFFF']],
    ['gum', 'Mint gum', 0.8, ['box', '#7BD394', '#FFFFFF']],
  ]),
];
export const GROCERY_BY: Record<string, GroceryItem> = Object.fromEntries(GROCERY.map((g) => [g.id, g]));

/** The pizza toppings, sold where a real market would sell them (tomatoes with the veg, ham at the deli…). */
const TOPPING_DEPT: Record<string, DeptId> = {
  tomato: 'veg', mushrooms: 'veg', 'green-peppers': 'veg', 'red-onion': 'veg', spinach: 'veg', corn: 'veg', jalapenos: 'veg', basil: 'veg',
  pineapple: 'fruit', 'black-olives': 'pantry', mozzarella: 'cheese', parmesan: 'cheese', feta: 'cheese',
  pepperoni: 'meat', sausage: 'meat', ham: 'meat', bacon: 'meat', chicken: 'meat', oregano: 'baking', 'chili-flakes': 'baking',
};
const TOPPING_LOOK: Record<string, Look> = {
  tomato: ['ball', '#E0302B', '#3E7A2A'], mushrooms: ['ball', '#E8DCC8', '#A8805A'], 'green-peppers': ['ball', '#3E9A34', '#2F6A2E'],
  'red-onion': ['ball', '#8A2A5A', '#C9708A'], spinach: ['leafy', '#2F7A34', '#4E9A3E'], corn: ['long', '#F2C230', '#8CC24A'],
  jalapenos: ['long', '#3E8A34', '#2F6A2E'], basil: ['pot', '#3E9A3E', '#2F7A2E'], pineapple: ['oval', '#E0A02A', '#3E8A34'],
  'black-olives': ['jar', '#2B2118', '#3E7A2A'], mozzarella: ['bag', '#FFFFFF', '#3E9A3E'], parmesan: ['box', '#F2E0A0', '#3E7A2A'],
  feta: ['tub', '#FFFFFF', '#3B6FB6'], pepperoni: ['tray', '#C9302B', '#F2D0B8'], sausage: ['tray', '#B5603A', '#F2D0B8'],
  ham: ['tray', '#F2A0A8', '#FFFFFF'], bacon: ['tray', '#C9506A', '#F2E0D0'], chicken: ['tray', '#F2D0A0', '#E8A45C'],
  oregano: ['jar', '#5A7A2A', '#F2E6C8'], 'chili-flakes': ['jar', '#C9302B', '#F2E6C8'],
};
/** The pizzeria's own things (game/market.ts), shelved with everything else. */
const ITEM_DEPT: Record<string, DeptId> = {
  'brick-oven': 'home', bench: 'home', 'tip-jar': 'home', scooter: 'car', 'pizza-peel': 'home', 'pizza-wheel': 'home',
  plants: 'flowers', lights: 'home', 'green-awning': 'home', neon: 'home', 'disco-ball': 'toys',
  'car-yellow': 'car', 'car-roof': 'car', 'sports-car': 'car',
  lollipop: 'snacks', gummies: 'snacks', chocolate: 'snacks', 'cotton-candy': 'snacks', 'candy-jar': 'snacks',
  'potato-sack': 'veg', 'mozz-block': 'cheese', 'soda-crate': 'drinks', 'brownie-box': 'bakery',
  teddy: 'toys', plushie: 'toys', 'toy-car': 'toys', balloons: 'toys', sunflowers: 'flowers', roses: 'flowers',
};
const ITEM_LOOK: Record<string, Look> = {
  'brick-oven': ['box', '#B5552E', '#2B1810'], bench: ['box', '#A0652A', '#B8783A'], 'tip-jar': ['jar', '#CFE8F2', '#FFC94A'],
  scooter: ['box', '#2A8C88', '#FFC94A'], 'pizza-peel': ['long', '#D9A066', '#8B5A2B'], 'pizza-wheel': ['ball', '#C9CED3', '#2B2118'],
  plants: ['pot', '#2F8F46', '#B5552E'], lights: ['box', '#FFC94A', '#F26B5B'], 'green-awning': ['roll', '#6E7F21', '#FFF4E0'],
  neon: ['box', '#FF5FA2', '#2B2118'], 'disco-ball': ['ball', '#B9C2CC', '#FFFFFF'], 'car-yellow': ['can', '#F2C230', '#2B2118'],
  'car-roof': ['ball', '#D9A066', '#C8321F'], 'sports-car': ['box', '#C42F20', '#FFFFFF'], lollipop: ['ball', '#FF7AA8', '#FFFFFF'],
  gummies: ['bag', '#FFF0C7', '#F26B5B'], chocolate: ['box', '#6B3A1E', '#C42F20'], 'cotton-candy': ['bag', '#FFB3D1', '#C9B6FF'],
  'candy-jar': ['jar', '#E6F4FA', '#E0508A'], 'potato-sack': ['bag', '#C9A26B', '#8E6B3A'], 'mozz-block': ['box', '#FFF3C9', '#D9B84A'],
  'soda-crate': ['box', '#B8783A', '#C42F20'], 'brownie-box': ['box', '#E8B45A', '#5A3A22'], teddy: ['ball', '#B8783A', '#E8C49A'],
  plushie: ['ball', '#FFE29A', '#C8321F'], 'toy-car': ['box', '#C42F20', '#BFE3F2'], balloons: ['ball', '#F26B5B', '#8DB6FF'],
  sunflowers: ['pot', '#FFC94A', '#3B6FB6'], roses: ['pot', '#C42F20', '#E6F4FA'],
};

/** Every trolley key a department sells, in shelf order. */
export function deptKeys(dept: DeptId, toppingIds: readonly string[]): string[] {
  return [
    ...toppingIds.filter((id) => TOPPING_DEPT[id] === dept).map((id) => 'ing:' + id),
    ...MARKET.filter((m) => ITEM_DEPT[m.id] === dept).map((m) => 'item:' + m.id),
    ...GROCERY.filter((g) => g.dept === dept).map((g) => 'groc:' + g.id),
  ];
}

/** Which department sells a trolley key. */
export function deptOf(key: string): DeptId | undefined {
  const [kind, id] = key.split(':');
  return kind === 'ing' ? TOPPING_DEPT[id] : kind === 'item' ? ITEM_DEPT[id] : GROCERY_BY[id]?.dept;
}

/** How a trolley key looks. */
export function lookOf(key: string): Look {
  const [kind, id] = key.split(':');
  return (kind === 'ing' ? TOPPING_LOOK[id] : kind === 'item' ? ITEM_LOOK[id] : GROCERY_BY[id]?.look) ?? ['box', '#C9CED3', '#6B7280'];
}

/** Whether a key is a groceries line (it goes home to your cupboards). */
export const isGrocery = (key: string) => key.startsWith('groc:') && !!GROCERY_BY[key.slice(5)];
export const groceryPrice = (id: string) => GROCERY_BY[id]?.price ?? 0;

/** What you've bought for home: grocery id → how many. */
export type Pantry = Record<string, number>;
export function addToPantry(p: Pantry, cart: Record<string, number>): Pantry {
  const out = { ...p };
  for (const [k, n] of Object.entries(cart)) if (isGrocery(k)) out[k.slice(5)] = Math.min(99, (out[k.slice(5)] ?? 0) + n);
  return out;
}

/* ---------- the floor plan ---------- */

export interface P2 { x: number; z: number }
/** Something you can stand in front of and shop from: a shelf side, a fridge, a crate table. */
export interface Face { id: string; dept: DeptId; a: P2; b: P2; /** outwards, towards where you stand */ n: P2 }
export type FixtureKind = 'shelf' | 'crates' | 'fridge' | 'freezer' | 'bakery' | 'flowers' | 'checkout' | 'wallshelf' | 'rack';
export interface Fixture { id: string; kind: FixtureKind; x: number; z: number; w: number; d: number; h: number; faces: Face[] }

export const STORE = { x0: -15, x1: 15, z0: -12, z1: 12 } as const;
/** The doors (in the south wall) and where you start, just inside. */
export const DOOR = { x0: -4.2, x1: -0.8, z: 12 } as const;
export const START: P2 = { x: -2.5, z: 10.4 };
/** The tills: where you stand to pay. */
export const TILLS: P2[] = [{ x: 4.2, z: 9.2 }, { x: 7.7, z: 9.2 }, { x: 11.2, z: 9.2 }];

function box(id: string, kind: FixtureKind, x: number, z: number, w: number, d: number, h: number, faces: [DeptId, 'n' | 's' | 'e' | 'w', number?, number?][]): Fixture {
  const out: Face[] = faces.map(([dept, side, t0 = 0, t1 = 1], i) => {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    const along = (pa: P2, pb: P2) => ({ a: { x: pa.x + (pb.x - pa.x) * t0, z: pa.z + (pb.z - pa.z) * t0 }, b: { x: pa.x + (pb.x - pa.x) * t1, z: pa.z + (pb.z - pa.z) * t1 } });
    const seg = side === 'n' ? along({ x: x0, z: z0 }, { x: x1, z: z0 }) : side === 's' ? along({ x: x0, z: z1 }, { x: x1, z: z1 })
      : side === 'w' ? along({ x: x0, z: z0 }, { x: x0, z: z1 }) : along({ x: x1, z: z0 }, { x: x1, z: z1 });
    const n = side === 'n' ? { x: 0, z: -1 } : side === 's' ? { x: 0, z: 1 } : side === 'w' ? { x: -1, z: 0 } : { x: 1, z: 0 };
    return { id: `${id}-${i}`, dept, ...seg, n };
  });
  return { id, kind, x, z, w, d, h, faces: out };
}

/** The whole shop floor. */
export const FIXTURES: Fixture[] = [
  // fruit and veg: tables of crates near the door, and a long misted rack along the west wall
  box('fruit-a', 'crates', -11.2, 4.6, 3.6, 1.7, 0.95, [['fruit', 'n'], ['fruit', 's']]),
  box('fruit-b', 'crates', -6.8, 4.6, 3.6, 1.7, 0.95, [['fruit', 'n'], ['fruit', 's']]),
  box('veg-a', 'crates', -11.2, 0.6, 3.6, 1.7, 0.95, [['veg', 'n'], ['veg', 's']]),
  box('veg-b', 'crates', -6.8, 0.6, 3.6, 1.7, 0.95, [['veg', 'n'], ['veg', 's']]),
  box('veg-wall', 'rack', -14.4, 0, 1.2, 11, 1.5, [['veg', 'e', 0, 0.5], ['fruit', 'e', 0.5, 1]]),
  // flowers by the door
  box('flowers', 'flowers', -9.5, 9.6, 3, 1.3, 0.9, [['flowers', 'n'], ['flowers', 'e']]),
  // the bakery in the far corner, the fridges along the back wall, freezers in front of them
  box('bakery', 'bakery', -10.5, -11.2, 8, 1.4, 1.6, [['bakery', 's']]),
  box('fridge-dairy', 'fridge', -3.2, -11.4, 5, 1.1, 2.2, [['dairy', 's']]),
  box('fridge-cheese', 'fridge', 2, -11.4, 5, 1.1, 2.2, [['cheese', 's', 0, 0.5], ['meat', 's', 0.5, 1]]),
  box('fridge-drinks', 'fridge', 7.2, -11.4, 5, 1.1, 2.2, [['drinks', 's']]),
  box('fridge-meat', 'fridge', 12.2, -11.4, 5, 1.1, 2.2, [['meat', 's']]),
  box('freezer-a', 'freezer', -8.5, -6.8, 5, 1.6, 0.95, [['frozen', 'n'], ['frozen', 's']]),
  box('freezer-b', 'freezer', -8.5, -3.4, 5, 1.6, 0.95, [['frozen', 'n'], ['frozen', 's']]),
  // the aisles: double-sided shelves, each side two departments
  box('aisle-1', 'shelf', -1, -3, 1, 10.5, 1.9, [['breakfast', 'w', 0, 0.5], ['bakery', 'w', 0.5, 1], ['snacks', 'e', 0, 0.5], ['drinks', 'e', 0.5, 1]]),
  box('aisle-2', 'shelf', 2.3, -3, 1, 10.5, 1.9, [['snacks', 'w', 0, 0.5], ['drinks', 'w', 0.5, 1], ['pantry', 'e', 0, 0.5], ['baking', 'e', 0.5, 1]]),
  box('aisle-3', 'shelf', 5.6, -3, 1, 10.5, 1.9, [['pantry', 'w', 0, 0.5], ['baking', 'w', 0.5, 1], ['household', 'e', 0, 0.5], ['health', 'e', 0.5, 1]]),
  box('aisle-4', 'shelf', 8.9, -3, 1, 10.5, 1.9, [['household', 'w', 0, 0.5], ['health', 'w', 0.5, 1], ['pets', 'e', 0, 0.5], ['toys', 'e', 0.5, 1]]),
  box('aisle-5', 'shelf', 12.2, -3, 1, 10.5, 1.9, [['toys', 'w', 0, 0.5], ['pets', 'w', 0.5, 1], ['home', 'e', 0, 0.5], ['car', 'e', 0.5, 1]]),
  box('east-wall', 'wallshelf', 14.5, 4.5, 1, 4, 1.9, [['home', 'w', 0, 0.5], ['car', 'w', 0.5, 1]]),
  // the tills, and a rack of papers and treats by them
  box('till-1', 'checkout', 3, 9.2, 1, 3, 0.95, []),
  box('till-2', 'checkout', 6.5, 9.2, 1, 3, 0.95, []),
  box('till-3', 'checkout', 10, 9.2, 1, 3, 0.95, []),
  box('papers', 'rack', 13.6, 9.4, 1.4, 2.4, 1.4, [['news', 'w'], ['snacks', 'n']]),
];

/** How close you have to be to shop from a face (m). */
export const REACH = 1.5;

/** The face you're in front of (the nearest within reach, on its open side), if any. */
export function faceAt(p: P2, facing?: P2): Face | null {
  let best: Face | null = null, bd = Infinity;
  for (const f of FIXTURES) for (const face of f.faces) {
    const ax = face.b.x - face.a.x, az = face.b.z - face.a.z, L2 = ax * ax + az * az || 1;
    const t = Math.max(0, Math.min(1, ((p.x - face.a.x) * ax + (p.z - face.a.z) * az) / L2));
    const qx = face.a.x + ax * t, qz = face.a.z + az * t;
    const dx = p.x - qx, dz = p.z - qz;
    const out = dx * face.n.x + dz * face.n.z;
    if (out < -0.05) continue;
    let d = Math.hypot(dx, dz);
    if (d > REACH) continue;
    // looking at it counts a little
    if (facing) d -= 0.25 * Math.max(0, -(facing.x * face.n.x + facing.z * face.n.z));
    if (d < bd) { bd = d; best = face; }
  }
  return best;
}

/** The till you're standing at, if any. */
export const tillAt = (p: P2) => TILLS.findIndex((t) => Math.hypot(p.x - t.x, p.z - t.z) < 1.3);
/** Standing by the doors, ready to leave. */
export const atDoor = (p: P2) => p.z > 10.6 && p.x > DOOR.x0 - 0.3 && p.x < DOOR.x1 + 0.3;

/* ---------- walking: walls, fixtures and paths ---------- */

export const BODY_R = 0.35;

/** Push a point out of the walls and fixtures (a circle of radius r against boxes). */
export function collide(p: P2, r = BODY_R): P2 {
  let x = Math.max(STORE.x0 + r, Math.min(STORE.x1 - r, p.x));
  let z = Math.max(STORE.z0 + r, Math.min(STORE.z1 - r, p.z));
  for (let pass = 0; pass < 2; pass++) for (const f of FIXTURES) {
    const x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2;
    const cx = Math.max(x0, Math.min(x1, x)), cz = Math.max(z0, Math.min(z1, z));
    const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
    if (d >= r) continue;
    if (d > 1e-6) { x = cx + (dx / d) * r; z = cz + (dz / d) * r; }
    else {
      // inside: out the nearest side
      const opts: [number, number, number][] = [[x - x0, x0 - r, z], [x1 - x, x1 + r, z], [z - z0, x, z0 - r], [z1 - z, x, z1 + r]];
      const inRoom = opts.filter(([, ox, oz]) => ox >= STORE.x0 + r && ox <= STORE.x1 - r && oz >= STORE.z0 + r && oz <= STORE.z1 - r);
      const [, ox, oz] = (inRoom.length ? inRoom : opts).sort((a, b) => a[0] - b[0])[0];
      x = ox; z = oz;
    }
  }
  return { x, z };
}

const CELL = 0.5;
const NX = Math.round((STORE.x1 - STORE.x0) / CELL), NZ = Math.round((STORE.z1 - STORE.z0) / CELL);
let GRID: Uint8Array | null = null;
/** Walkable cells (1), with room for a body round every fixture. */
function grid(): Uint8Array {
  if (GRID) return GRID;
  const g = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = STORE.x0 + (i + 0.5) * CELL, z = STORE.z0 + (j + 0.5) * CELL;
    const inWall = x < STORE.x0 + BODY_R || x > STORE.x1 - BODY_R || z < STORE.z0 + BODY_R || z > STORE.z1 - BODY_R;
    const inFix = FIXTURES.some((f) => Math.abs(x - f.x) < f.w / 2 + BODY_R && Math.abs(z - f.z) < f.d / 2 + BODY_R);
    g[j * NX + i] = inWall || inFix ? 0 : 1;
  }
  return (GRID = g);
}
const cellOf = (p: P2) => ({ i: Math.max(0, Math.min(NX - 1, Math.floor((p.x - STORE.x0) / CELL))), j: Math.max(0, Math.min(NZ - 1, Math.floor((p.z - STORE.z0) / CELL))) });
const centre = (i: number, j: number): P2 => ({ x: STORE.x0 + (i + 0.5) * CELL, z: STORE.z0 + (j + 0.5) * CELL });
export const walkable = (p: P2) => { const { i, j } = cellOf(p); return grid()[j * NX + i] === 1; };

/** The nearest walkable spot to p. */
export function nearestWalkable(p: P2): P2 {
  if (walkable(p)) return p;
  const g = grid(), { i, j } = cellOf(p);
  for (let r = 1; r < Math.max(NX, NZ); r++) {
    let best: P2 | null = null, bd = Infinity;
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= NX || b >= NZ || !g[b * NX + a]) continue;
      const c = centre(a, b), d = Math.hypot(c.x - p.x, c.z - p.z);
      if (d < bd) { bd = d; best = c; }
    }
    if (best) return best;
  }
  return START;
}

/** Where to stand to shop from a face: in front of its middle. */
export function standFor(face: Face): P2 {
  const mx = (face.a.x + face.b.x) / 2, mz = (face.a.z + face.b.z) / 2;
  return nearestWalkable({ x: mx + face.n.x * 0.8, z: mz + face.n.z * 0.8 });
}

/** A walking path from a to b round the fixtures (A* on a half-metre grid, then smoothed), or [] if there's none. */
export function pathTo(a: P2, b: P2): P2[] {
  const g = grid();
  const s = cellOf(nearestWalkable(a)), t = cellOf(nearestWalkable(b));
  const key = (i: number, j: number) => j * NX + i;
  const goal = key(t.i, t.j);
  const gs = new Float32Array(NX * NZ).fill(Infinity), from = new Int32Array(NX * NZ).fill(-1), done = new Uint8Array(NX * NZ);
  const open: number[] = [key(s.i, s.j)];
  gs[open[0]] = 0;
  const h = (k: number) => Math.hypot((k % NX) - t.i, Math.floor(k / NX) - t.j);
  while (open.length) {
    let bi = 0;
    for (let k = 1; k < open.length; k++) if (gs[open[k]] + h(open[k]) < gs[open[bi]] + h(open[bi])) bi = k;
    const cur = open.splice(bi, 1)[0];
    if (cur === goal) break;
    if (done[cur]) continue;
    done[cur] = 1;
    const ci = cur % NX, cj = Math.floor(cur / NX);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue;
      const nk = key(ni, nj);
      if (!g[nk] || done[nk]) continue;
      // no cutting corners
      if (di && dj && (!g[key(ci + di, cj)] || !g[key(ci, cj + dj)])) continue;
      const ng = gs[cur] + (di && dj ? Math.SQRT2 : 1);
      if (ng < gs[nk]) { gs[nk] = ng; from[nk] = cur; open.push(nk); }
    }
  }
  if (from[goal] === -1 && goal !== key(s.i, s.j)) return [];
  const cells: P2[] = [];
  for (let k = goal; k !== -1; k = from[k]) cells.push(centre(k % NX, Math.floor(k / NX)));
  cells.reverse();
  cells[cells.length - 1] = walkable(b) ? b : cells[cells.length - 1];
  // smooth: skip points while the straight line stays walkable
  const out: P2[] = [];
  let i = 0;
  while (i < cells.length - 1) {
    let j = cells.length - 1;
    while (j > i + 1 && !clear(cells[i], cells[j])) j--;
    out.push(cells[j]);
    i = j;
  }
  return out;
}
function clear(a: P2, b: P2): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 2));
  for (let k = 1; k < n; k++) if (!walkable({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n })) return false;
  return true;
}

/** Sanity: every pizzeria item and topping is on sale somewhere. */
export const ALL_ITEM_IDS = MARKET.map((m) => m.id).filter((id) => !!MARKET_BY[id]);
