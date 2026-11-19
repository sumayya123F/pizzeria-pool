// Small helpers for building SVG path strings and seeded randomness.

export const rnd3 = (n: number) => Math.round(n * 1000) / 1000;
export const r2 = (n: number) => Math.round(n * 100) / 100;
export const fmt = (n: number) => '$' + (Math.round(n * 100) / 100).toFixed(2);

export function circ(r: number, cx = 0, cy = 0): string {
  return `M${r2(cx - r)} ${r2(cy)}a${r} ${r} 0 1 0 ${r2(2 * r)} 0a${r} ${r} 0 1 0 ${r2(-2 * r)} 0Z`;
}

export function ring(r: number, w: number): string {
  return circ(r) + circ(r2(r - w));
}

export function rrect(w: number, h: number, r: number, x = 0, y = 0): string {
  const l = r2(x - w / 2);
  const t = r2(y - h / 2);
  return (
    `M${r2(l + r)} ${t}h${r2(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${r2(h - 2 * r)}` +
    `a${r} ${r} 0 0 1 ${-r} ${r}h${r2(-(w - 2 * r))}a${r} ${r} 0 0 1 ${-r} ${-r}` +
    `v${r2(-(h - 2 * r))}a${r} ${r} 0 0 1 ${r} ${-r}Z`
  );
}

export type Rnd = () => number;

/** Mulberry32: tiny deterministic PRNG so decorative art is stable between renders. */
export function seeded(seed: number): Rnd {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A slightly lumpy circle, used for sauce, cheese and blobs. */
export function wobble(cx: number, cy: number, R: number, amp: number, seed: number, n = 40): string {
  const rnd = seeded(seed);
  const p1 = rnd() * 6.28;
  const p2 = rnd() * 6.28;
  let d = '';
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const r = R + amp * 0.65 * Math.sin(5 * t + p1) + amp * 0.35 * Math.sin(11 * t + p2);
    d += (i ? 'L' : 'M') + r2(cx + Math.cos(t) * r) + ' ' + r2(cy + Math.sin(t) * r);
  }
  return d + 'Z';
}
