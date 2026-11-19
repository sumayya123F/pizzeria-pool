import type { CheeseId, CrustId, SauceId, SizeId } from '../data/ingredients';

export interface PlacedPiece {
  id: string;
  ingredientId: string;
  /** all pieces dropped together share a portionId; pricing counts portions */
  portionId: string;
  /** normalized position, unit circle (1 == RT SVG units) */
  x: number;
  y: number;
  rotation: number;
  scale: number;
  /** plop animation delay in ms */
  delay?: number;
}

export interface Pizza {
  name: string;
  nameEdited: boolean;
  size: SizeId;
  crust: CrustId;
  sauce: SauceId;
  cheese: CheeseId;
  pieces: PlacedPiece[];
  quantity: number;
  /** drink id → how many (added to the order on top of the pizzas) */
  drinks: Record<string, number>;
  /** side id → how many (wedges, garlic bread, extra sauces…) */
  sides: Record<string, number>;
}

export type Fulfillment = 'delivery' | 'pickup';
export type Payment = 'cash' | 'card-on-delivery';

export interface CheckoutForm {
  name: string;
  phone: string;
  address: string;
  notes: string;
  fulfillment: Fulfillment;
  time: string;
  payment: Payment;
}

export interface OrderPayload {
  pizza: Pizza;
  customer: { name: string; phone: string; address?: string; notes?: string };
  fulfillment: Fulfillment;
  time: string;
  payment: Payment;
  totals: { subtotal: number; delivery: number; total: number };
  /** first order from this customer: the Pizzeria Pool mini gift bag comes with it */
  welcomeGift?: boolean;
}
