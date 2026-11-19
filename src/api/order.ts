import type { OrderPayload } from '../lib/types';

export interface OrderResult { orderId: string; etaMinutes: number }

/**
 * Mocked order submission: 800–1500 ms latency and a 1-in-20 failure so the retry
 * path gets exercised.
 *
 * TODO: swap this mock for the real API when the backend exists:
 *   const r = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
 *   if (!r.ok) throw new Error('order failed');
 *   return r.json();
 */
export function submitOrder(payload: OrderPayload): Promise<OrderResult> {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (Math.random() < 0.05) reject(new Error('oven-hiccup'));
      else
        resolve({
          orderId: 'PP-' + (1000 + Math.floor(Math.random() * 9000)),
          etaMinutes: payload.fulfillment === 'pickup' ? 20 : 30 + Math.floor(Math.random() * 10),
        });
    }, 800 + Math.random() * 700);
  });
}
