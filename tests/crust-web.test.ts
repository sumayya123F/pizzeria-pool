import { describe, expect, it } from 'vitest';
import { asAddr, crustPages, pageAt, searchCrust, slug } from '../src/game/crustWeb';

const pages = crustPages(Date.UTC(2026, 11, 16, 12));

describe('the town web', () => {
  it('has a site for every shop and place', () => {
    for (const a of ['slice-street.crust', 'bakery-bay.crust', 'pizzeria-pool.crust', 'sundae-shore.crust', 'snip-lagoon.crust', 'latte-lagoon.crust',
      'green-basket-market.crust', 'slice-street-school.crust', 'willow-lane-library.crust', 'golden-coin-bank.crust', 'seaside-hospital.crust',
      'weather.crust', 'whats-on.crust', 'jobs.crust', 'recipes.crust', 'recipes.crust/pasta']) expect(pageAt(pages, a), a).toBeTruthy();
  });
  it('has no two pages at one address, and every link goes somewhere', () => {
    expect(new Set(pages.map((p) => p.addr)).size).toBe(pages.length);
    for (const p of pages) for (const s of p.sections) for (const r of s.rows) if (r.link) expect(pageAt(pages, r.link), `${p.addr} → ${r.link}`).toBeTruthy();
  });
  it('reads typed addresses', () => {
    expect(asAddr('bakery-bay.crust')).toBe('bakery-bay.crust');
    expect(asAddr(' HTTPS://www.Bakery-Bay.crust/ ')).toBe('bakery-bay.crust');
    expect(asAddr('recipes.crust/pasta')).toBe('recipes.crust/pasta');
    expect(asAddr('bakery bay')).toBeNull();
    expect(asAddr('bakery-bay.com')).toBeNull();
  });
  it('finds things by name', () => {
    expect(searchCrust(pages, 'bakery')[0].addr).toBe('bakery-bay.crust');
    expect(searchCrust(pages, 'school')[0].addr).toBe('slice-street-school.crust');
    expect(searchCrust(pages, 'bank')[0].addr).toBe('golden-coin-bank.crust');
    expect(searchCrust(pages, 'spaghetti').some((p) => p.addr === 'recipes.crust/pasta')).toBe(true);
    expect(searchCrust(pages, 'zzzz')).toEqual([]);
    expect(searchCrust(pages, '')).toEqual([]);
  });
  it('makes addresses from names', () => {
    expect(slug('Snip Lagoon')).toBe('snip-lagoon');
    expect(slug('What’s on')).toBe('whats-on');
  });
});
