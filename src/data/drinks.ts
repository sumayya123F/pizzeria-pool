export type DrinkKind = 'bottle' | 'can' | 'cup' | 'glass' | 'shake' | 'mug';

export interface Drink {
  id: string;
  name: string;
  /** size shown under the name */
  size: string;
  price: number;
  group: 'Water' | 'Soda' | 'Juice & tea' | 'Shakes & hot drinks';
  kind: DrinkKind;
  /** liquid / label colour for the icon */
  color: string;
  /** words a customer (or the player) uses for it */
  match: RegExp;
}

export const MAX_PER_DRINK = 10;

export const DRINKS: Drink[] = [
  { id: 'water', name: 'Still Water', size: '500 ml bottle', price: 1.5, group: 'Water', kind: 'bottle', color: '#7EC8E3', match: /\b(still )?water\b/ },
  { id: 'sparkling', name: 'Sparkling Water', size: '500 ml bottle', price: 1.75, group: 'Water', kind: 'bottle', color: '#A9D8F0', match: /\bsparkling( water)?\b/ },
  { id: 'cola', name: 'Cola', size: '330 ml can', price: 2, group: 'Soda', kind: 'can', color: '#C42F20', match: /\b(cola|coke)\b/ },
  { id: 'cola-zero', name: 'Cola Zero', size: '330 ml can', price: 2, group: 'Soda', kind: 'can', color: '#2B2118', match: /\b(cola|coke) zero\b|\bdiet (cola|coke)\b/ },
  { id: 'lemon-lime', name: 'Lemon-Lime Soda', size: '330 ml can', price: 2, group: 'Soda', kind: 'can', color: '#3E9A3E', match: /\blemon-?lime\b/ },
  { id: 'orange-soda', name: 'Orange Soda', size: '330 ml can', price: 2, group: 'Soda', kind: 'can', color: '#F08A24', match: /\borange soda\b/ },
  { id: 'italian-raspberry', name: 'Raspberry Italian Soda', size: '400 ml glass', price: 2.75, group: 'Soda', kind: 'glass', color: '#E0507A', match: /\braspberry( italian)?( soda)?\b/ },
  { id: 'italian-orange', name: 'Blood Orange Italian Soda', size: '400 ml glass', price: 2.75, group: 'Soda', kind: 'glass', color: '#E8582E', match: /\bblood orange\b/ },
  { id: 'lemonade', name: 'Fresh Lemonade', size: '400 ml cup', price: 2.75, group: 'Juice & tea', kind: 'cup', color: '#F6DD5C', match: /\blemonade\b/ },
  { id: 'iced-tea', name: 'Peach Iced Tea', size: '400 ml cup', price: 2.5, group: 'Juice & tea', kind: 'cup', color: '#C9792F', match: /\b(peach )?iced tea\b/ },
  { id: 'orange-juice', name: 'Orange Juice', size: '330 ml bottle', price: 2.75, group: 'Juice & tea', kind: 'bottle', color: '#F5A623', match: /\borange juice\b|\boj\b/ },
  { id: 'apple-juice', name: 'Apple Juice', size: '330 ml bottle', price: 2.75, group: 'Juice & tea', kind: 'bottle', color: '#E8C547', match: /\bapple juice\b/ },
  { id: 'shake-strawberry', name: 'Strawberry Milkshake', size: '400 ml shake', price: 3.75, group: 'Shakes & hot drinks', kind: 'shake', color: '#F4A3B5', match: /\bstrawberry( milk)? ?shake\b|\bstrawberry\b/ },
  { id: 'shake-chocolate', name: 'Chocolate Milkshake', size: '400 ml shake', price: 3.75, group: 'Shakes & hot drinks', kind: 'shake', color: '#7A4A2A', match: /\bchocolate( milk)? ?shake\b/ },
  { id: 'shake-vanilla', name: 'Vanilla Milkshake', size: '400 ml shake', price: 3.5, group: 'Shakes & hot drinks', kind: 'shake', color: '#F6E7BE', match: /\bvanilla( milk)? ?shake\b|\bvanilla\b/ },
  { id: 'hot-chocolate', name: 'Hot Chocolate', size: '300 ml mug', price: 3, group: 'Shakes & hot drinks', kind: 'mug', color: '#6B3A1E', match: /\bhot chocolate\b|\bcocoa\b/ },
];

export const DRINK_BY: Record<string, Drink> = Object.fromEntries(DRINKS.map((d) => [d.id, d]));
export const DRINK_GROUPS = ['Water', 'Soda', 'Juice & tea', 'Shakes & hot drinks'] as const;

/** The drink named in some text: the longest match wins, so "cola zero" beats "cola" and "sparkling water" beats "water". */
export function drinkIn(text: string): Drink | undefined {
  let best: Drink | undefined;
  let len = 0;
  for (const d of DRINKS) {
    const m = text.match(d.match);
    if (m && m[0].length > len) { best = d; len = m[0].length; }
  }
  return best;
}
