export type SideKind = 'wedges' | 'bread' | 'wings' | 'sticks' | 'dip' | 'knots' | 'salad' | 'cannoli' | 'tiramisu';
/** The quick prep mini-game a side needs in the shop game: tie the knots, toss the salad, fill the cannoli, layer the tiramisu. */
export type PrepKind = 'tie' | 'toss' | 'fill' | 'layer';

export interface Side {
  id: string;
  name: string;
  /** portion shown under the name */
  size: string;
  price: number;
  group: 'Sides' | 'Desserts' | 'Extra sauces';
  kind: SideKind;
  /** sauce colour for dips */
  color?: string;
  /** made to order in the shop game with a quick mini-game */
  prep?: PrepKind;
}

export const MAX_PER_SIDE = 10;

export const SIDES: Side[] = [
  { id: 'wedges', name: 'Potato wedges', size: '6 crispy wedges', price: 3.5, group: 'Sides', kind: 'wedges' },
  { id: 'garlic-bread', name: 'Garlic bread', size: '4 slices', price: 3, group: 'Sides', kind: 'bread' },
  { id: 'wings', name: 'Chicken wings', size: '4 wings', price: 5, group: 'Sides', kind: 'wings' },
  { id: 'mozz-sticks', name: 'Mozzarella sticks', size: '4 sticks', price: 4.5, group: 'Sides', kind: 'sticks' },
  { id: 'garlic-knots', name: 'Garlic knots', size: '5 buttery knots', price: 3.5, group: 'Sides', kind: 'knots', prep: 'tie' },
  { id: 'salad', name: 'Caesar salad', size: 'side bowl', price: 4, group: 'Sides', kind: 'salad', prep: 'toss' },
  { id: 'cannoli', name: 'Cannoli', size: '2 crispy shells', price: 3.75, group: 'Desserts', kind: 'cannoli', prep: 'fill' },
  { id: 'tiramisu', name: 'Tiramisu', size: 'little pot', price: 4.25, group: 'Desserts', kind: 'tiramisu', prep: 'layer' },
  { id: 'dip-garlic', name: 'Extra garlic sauce', size: 'dipping pot', price: 0.75, group: 'Extra sauces', kind: 'dip', color: '#F1E2C2' },
  { id: 'dip-bbq', name: 'Extra BBQ sauce', size: 'dipping pot', price: 0.75, group: 'Extra sauces', kind: 'dip', color: '#6B2A15' },
  { id: 'dip-tomato', name: 'Extra tomato sauce', size: 'dipping pot', price: 0.75, group: 'Extra sauces', kind: 'dip', color: '#C8321F' },
  { id: 'dip-chili', name: 'Extra chili sauce', size: 'dipping pot', price: 0.75, group: 'Extra sauces', kind: 'dip', color: '#E25822' },
];

export const SIDE_BY: Record<string, Side> = Object.fromEntries(SIDES.map((d) => [d.id, d]));
export const SIDE_GROUPS = ['Sides', 'Desserts', 'Extra sauces'] as const;
