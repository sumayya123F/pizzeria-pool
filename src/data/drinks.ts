export type DrinkKind = 'bottle' | 'can' | 'cup';

export interface Drink {
  id: string;
  name: string;
  /** size shown under the name */
  size: string;
  price: number;
  group: 'Water' | 'Soda' | 'Juice & tea';
  kind: DrinkKind;
  /** liquid / label colour for the icon */
  color: string;
}

export const MAX_PER_DRINK = 10;

export const DRINKS: Drink[] = [
  { id: 'water', name: 'Still Water', size: '500 ml bottle', price: 1.5, group: 'Water', kind: 'bottle', color: '#7EC8E3' },
  { id: 'sparkling', name: 'Sparkling Water', size: '500 ml bottle', price: 1.75, group: 'Water', kind: 'bottle', color: '#A9D8F0' },
  { id: 'cola', name: 'Cola', size: '330 ml can', price: 2, group: 'Soda', kind: 'can', color: '#C42F20' },
  { id: 'cola-zero', name: 'Cola Zero', size: '330 ml can', price: 2, group: 'Soda', kind: 'can', color: '#2B2118' },
  { id: 'lemon-lime', name: 'Lemon-Lime Soda', size: '330 ml can', price: 2, group: 'Soda', kind: 'can', color: '#3E9A3E' },
  { id: 'orange-soda', name: 'Orange Soda', size: '330 ml can', price: 2, group: 'Soda', kind: 'can', color: '#F08A24' },
  { id: 'root-beer', name: 'Root Beer', size: '330 ml can', price: 2.25, group: 'Soda', kind: 'can', color: '#6B3A1E' },
  { id: 'ginger-ale', name: 'Ginger Ale', size: '330 ml can', price: 2.25, group: 'Soda', kind: 'can', color: '#D9B44A' },
  { id: 'lemonade', name: 'Fresh Lemonade', size: '400 ml cup', price: 2.75, group: 'Juice & tea', kind: 'cup', color: '#F6DD5C' },
  { id: 'iced-tea', name: 'Peach Iced Tea', size: '400 ml cup', price: 2.5, group: 'Juice & tea', kind: 'cup', color: '#C9792F' },
  { id: 'orange-juice', name: 'Orange Juice', size: '330 ml bottle', price: 2.75, group: 'Juice & tea', kind: 'bottle', color: '#F5A623' },
  { id: 'apple-juice', name: 'Apple Juice', size: '330 ml bottle', price: 2.75, group: 'Juice & tea', kind: 'bottle', color: '#E8C547' },
];

export const DRINK_BY: Record<string, Drink> = Object.fromEntries(DRINKS.map((d) => [d.id, d]));
export const DRINK_GROUPS = ['Water', 'Soda', 'Juice & tea'] as const;
