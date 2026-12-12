// Customer reviews for the back room: turning what a customer said at the counter into a
// short review card, keeping the newest few, and summing them up. Pure helpers, no React.
import { REVIEWS_MAX, type Review } from './menu';
import type { Look } from './shop';

/** What a customer says when they got tired of waiting. */
export const WALKOUT_REVIEW = 'I waited and waited… then I went home hungry.';

/**
 * The customer's own words from a reaction line: the parts inside “curly quotes”, joined up.
 * Lines with no quotes (narration) are returned as they are, tidied.
 */
export function quoteOf(said: string): string {
  const parts = [...said.matchAll(/“([^”]*)”/g)].map((m) => m[1].trim()).filter(Boolean);
  const text = parts.length ? parts.join(' ') : said;
  return text.replace(/\s+/g, ' ').trim().slice(0, 200);
}

/** A review card for a visit. */
export function makeReview(who: { name: string; look: Look }, stars: number, said: string, day: number, at = Date.now()): Review {
  return {
    at, name: who.name.slice(0, 24) || 'Customer', look: who.look,
    stars: Math.max(0, Math.min(3, Math.round(stars))),
    text: quoteOf(said) || (stars >= 2 ? 'Yum!' : 'Hmm.'),
    day: Math.max(1, Math.floor(day)),
  };
}

/** Adds a review, keeping only the newest `max` (newest last). */
export function addReview(list: readonly Review[], r: Review, max = REVIEWS_MAX): Review[] {
  return [...list, r].slice(-max);
}

export interface ReviewSummary {
  count: number;
  /** average stars, 0–3 (0 when there are no reviews) */
  avg: number;
  /** how many reviews gave 0, 1, 2 and 3 stars */
  byStars: [number, number, number, number];
}

export function reviewSummary(list: readonly Review[]): ReviewSummary {
  const byStars: [number, number, number, number] = [0, 0, 0, 0];
  let sum = 0;
  for (const r of list) {
    const s = Math.max(0, Math.min(3, Math.round(r.stars)));
    byStars[s]++;
    sum += s;
  }
  return { count: list.length, avg: list.length ? Math.round((sum / list.length) * 10) / 10 : 0, byStars };
}

/** A friendly one-liner about the shop's rating. */
export function ratingLine(sum: ReviewSummary): string {
  if (!sum.count) return 'No reviews yet. Serve some pizzas and your customers will tell you what they think!';
  if (sum.avg >= 2.6) return 'Customers LOVE your shop! 🌟';
  if (sum.avg >= 2) return 'Customers are really happy with your pizzas.';
  if (sum.avg >= 1.2) return 'Not bad! Ask questions and bake it golden to get more stars.';
  return 'Uh-oh. Read the tickets carefully and don’t keep people waiting.';
}
