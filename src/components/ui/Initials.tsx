// A small coloured tile with a name's initials: the picture for a thing that has no drawing of its own
// (a recipe, a book, a sticker, a challenge…). Sized in em, so it fits wherever text or an icon went.

import type { CSSProperties } from 'react';

const SMALL = new Set(['a', 'an', 'and', 'the', 'of', 'to', 'in', 'on', 'for', 'with', 'at', 'by', 'my', 'your']);

/** "Toast and jam" → "TJ", "Cupcake" → "C". */
export function initialsOf(name: string): string {
  const words = name.replace(/[^\p{L}\p{N}\s'’-]/gu, ' ').split(/[\s-]+/).filter(Boolean);
  const big = words.filter((w) => !SMALL.has(w.toLowerCase()));
  const use = (big.length ? big : words).slice(0, 2);
  return use.map((w) => w[0]!.toUpperCase()).join('') || '?';
}

export function hueOf(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % 360;
}

export function Initials({ name, colour, size = '1.25em', className, locked }: { name: string; colour?: string; size?: string; className?: string; locked?: boolean }) {
  const h = hueOf(name);
  const style: CSSProperties = {
    display: 'inline-grid', placeItems: 'center', flex: 'none', verticalAlign: 'middle',
    width: size, height: size, borderRadius: '30%', lineHeight: 1,
    fontSize: '1em', fontWeight: 800, fontFamily: 'inherit', letterSpacing: '-0.02em',
    background: locked ? '#E4E0DA' : colour ?? `hsl(${h} 70% 88%)`,
    color: locked ? '#8A8178' : colour ? '#FFFFFF' : `hsl(${h} 45% 30%)`,
    boxShadow: 'inset 0 -0.08em 0 rgba(0,0,0,.08)',
  };
  return (
    <span className={'ini' + (className ? ' ' + className : '')} style={style} aria-hidden="true">
      <span style={{ fontSize: `calc(${size} * 0.42)` }}>{locked ? '?' : initialsOf(name)}</span>
    </span>
  );
}
