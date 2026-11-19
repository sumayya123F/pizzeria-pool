import { DRINK_BY, MAX_PER_DRINK } from '../data/drinks';
import { MAX_PER_SIDE, SIDE_BY } from '../data/sides';
import { CHEESE_BY, CRUST_BY, ING_BY, SAUCE_BY, SIZE_BY } from '../data/ingredients';
import { portionsOf } from './pricing';
import { buildPieces } from './scatter';
import type { CheckoutForm, Pizza } from './types';

export const STORE_KEY = 'pp-pizza-v1';
export const HINT_KEY = 'pp-hint-seen';

export function lsGet(k: string): string | null {
  try { return window.localStorage.getItem(k); } catch { return null; }
}
export function lsSet(k: string, v: string) {
  try { window.localStorage.setItem(k, v); } catch { /* storage unavailable */ }
}
export function lsDel(k: string) {
  try { window.localStorage.removeItem(k); } catch { /* storage unavailable */ }
}

export const defaultPizza = (): Pizza => ({ name: '', nameEdited: false, size: 'M', crust: 'classic', sauce: 'tomato', cheese: 'regular', pieces: [], quantity: 1, drinks: {}, sides: {} });
export const defaultForm = (): CheckoutForm => ({ name: '', phone: '', address: '', notes: '', fulfillment: 'delivery', time: 'asap', payment: 'cash' });

export function loadSaved(): Pizza | null {
  try {
    const raw = lsGet(STORE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Pizza;
    if (!p || !SIZE_BY[p.size] || !Array.isArray(p.pieces)) return null;
    p.pieces = p.pieces.filter((x) => ING_BY[x.ingredientId]);
    // older saves have no drinks; drop unknown drinks and bad counts
    const drinks: Record<string, number> = {};
    for (const [id, n] of Object.entries(p.drinks ?? {})) if (DRINK_BY[id] && Number.isInteger(n) && n > 0) drinks[id] = Math.min(n, MAX_PER_DRINK);
    const sides: Record<string, number> = {};
    for (const [id, n] of Object.entries(p.sides ?? {})) if (SIDE_BY[id] && Number.isInteger(n) && n > 0) sides[id] = Math.min(n, MAX_PER_SIDE);
    return { ...defaultPizza(), ...p, drinks, sides };
  } catch {
    return null;
  }
}

interface ShareData { n: string; s: string; c: string; sa: string; ch: string; t: string[] }

export function encodeShare(p: Pizza): string {
  const t: string[] = [];
  for (const x of portionsOf(p.pieces)) for (let i = 0; i < x.count; i++) t.push(x.id);
  const data: ShareData = { n: p.nameEdited ? p.name : '', s: p.size, c: p.crust, sa: p.sauce, ch: p.cheese, t };
  try {
    return btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  } catch {
    return '';
  }
}

/** Reads a `#pizza=` share link back into a pizza, or null if the hash isn't one. */
export function decodeShare(hash: string): Pizza | null {
  try {
    if (!hash.startsWith('#pizza=')) return null;
    const d = JSON.parse(decodeURIComponent(escape(atob(hash.slice(7))))) as ShareData;
    if (!SIZE_BY[d.s]) return null;
    const tops = (d.t || []).filter((id) => ING_BY[id]).slice(0, 30);
    return {
      ...defaultPizza(),
      size: d.s as Pizza['size'],
      crust: (CRUST_BY[d.c] ? d.c : 'classic') as Pizza['crust'],
      sauce: (SAUCE_BY[d.sa] ? d.sa : 'tomato') as Pizza['sauce'],
      cheese: (CHEESE_BY[d.ch] ? d.ch : 'regular') as Pizza['cheese'],
      name: d.n || '',
      nameEdited: !!d.n,
      pieces: buildPieces(tops),
    };
  } catch {
    return null;
  }
}

export function validate(f: CheckoutForm): Partial<Record<'name' | 'phone' | 'address', string>> {
  const e: Partial<Record<'name' | 'phone' | 'address', string>> = {};
  if (f.name.trim().length < 2) e.name = 'Please tell us your name.';
  const digits = (f.phone.match(/\d/g) || []).length;
  if (!f.phone.trim()) e.phone = 'We need a phone number in case the driver gets lost.';
  else if (!/^[+()\d\s.-]+$/.test(f.phone.trim()) || digits < 7 || digits > 15) e.phone = 'That number looks off. Try something like 555 123 4567.';
  if (f.fulfillment === 'delivery' && f.address.trim().length < 5) e.address = 'Where should we bring it? Add a street address.';
  return e;
}

export const fmtTime = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Six 30-minute slots starting from the next half hour plus 30 minutes. */
export function timeSlots(now = new Date()): { value: string; label: string }[] {
  let d = new Date(now);
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60);
  d = new Date(d.getTime() + 30 * 60000);
  return Array.from({ length: 6 }, (_, i) => {
    const t = new Date(d.getTime() + i * 30 * 60000);
    return { value: t.toISOString(), label: `${fmtTime(t)} – ${fmtTime(new Date(t.getTime() + 30 * 60000))}` };
  });
}
