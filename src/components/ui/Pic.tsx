// A small hand-drawn picture for a thing in the game (a recipe, a shop, a sticker, a book…).
// Pictures are SVG drawings in pics.ts; picNames.ts says which one goes with each name, and
// a few keywords cover names that are made up as you play. Sized in em, so it fits wherever text goes.

import type { CSSProperties } from 'react';
import { PICS } from './pics';
import { PIC_OF } from './picNames';

const LOWER: Record<string, string> = Object.fromEntries(Object.entries(PIC_OF).map(([k, v]) => [k.toLowerCase(), v]));

// Checked in order: the first that matches wins.
const WORDS: [RegExp, string][] = [
  [/pizza|slice/, 'pizza'], [/bakery/, 'croissant'], [/croissant|pastr/, 'croissant'], [/cupcake|muffin|fairy cake/, 'cupcake'], [/cake|gateau|birthday/, 'cake'],
  [/cookie|biscuit/, 'cookie'], [/doughnut|donut/, 'donut'], [/sundae|scoop|ice cream|gelato|sorbet/, 'cone'], [/shake/, 'shake'],
  [/latte|coffee|espresso|cappuccino|mocha|americano|flat white/, 'coffee'], [/\btea\b|chai/, 'teapot'], [/milk/, 'milk'],
  [/juice|smoothie|lemonade|soda|drink/, 'drink'], [/choc|cocoa|brownie/, 'choc'], [/strawberr/, 'strawberry'], [/cherr/, 'cherry'],
  [/lemon|lime/, 'lemon'], [/banana/, 'banana'], [/apple/, 'apple'], [/berr/, 'blueberry'], [/soup|stew|curry|chilli con/, 'stew'],
  [/salad/, 'salad'], [/pasta|spaghetti|lasagn|noodle|mac/, 'spaghetti'], [/omelette|egg/, 'egg'], [/cheese/, 'cheese'],
  [/sandwich|toastie|wrap|burger/, 'sandwich'], [/pancake|crepe/, 'pancakes'], [/waffle/, 'waffle'], [/honey/, 'honey'],
  [/bread|loaf|baguette|bun|roll|toast|bagel/, 'bread'], [/fish|tuna|salmon/, 'fish'], [/sweet|candy|lolly/, 'lolly'],
  [/hair|salon|snip|trim|style|curl/, 'hairdo'], [/dye|colour|color|paint|art|draw/, 'palette'], [/book|library|read|story/, 'books'],
  [/school|class|lesson|teacher/, 'school'], [/hospital|doctor|nurse|sick/, 'hospital'], [/bank|money|cash|pay|tip|coin|wallet/, 'coin'],
  [/post|letter|parcel|mail/, 'postbox'], [/town hall|mayor|licence/, 'townhall'], [/office|tower/, 'office'], [/garage|repair|fix|unjam|broke/, 'wrench'],
  [/gas|fuel|petrol/, 'fuel'], [/home|house|room/, 'house'], [/market|shop|store|buy/, 'shopbag'], [/car\b|drive|road|traffic/, 'car'],
  [/deliver/, 'scooter'], [/gift|present|surprise/, 'gift'], [/party|celebrat|festival/, 'party'], [/music|song|sing|band/, 'note'],
  [/math|sum|number|count/, 'abacus'], [/spell|word/, 'blocks'], [/sport|race|run|dash|speed/, 'shoe'], [/sweep|clean|mop|tidy/, 'broom'],
  [/wash|bubble|soap/, 'bubbles'], [/daily|week|calendar|day/, 'calendar'], [/time|clock|rush|hurry|quick|fast/, 'stopwatch'],
  [/snow|winter|frost|cold|freez/, 'snow'], [/rain|storm/, 'rain'], [/sun|summer|hot/, 'sun'], [/spring|flower|bloom|garden/, 'blossom'],
  [/autumn|leaf|harvest/, 'autumn'], [/beach|sea|shore|lagoon|bay|wave|surf/, 'wave'], [/heart|love|friend|kind/, 'heart'],
  [/star|best|perfect|gold|top|champion|winner/, 'star'], [/trophy|cup|win/, 'trophy'], [/medal|badge|award/, 'medal'],
  [/chef|cook|kitchen|bake|baker/, 'chef'], [/customer|guest|visitor/, 'smile'], [/fire|oven|flame/, 'fire'], [/photo|camera|picture/, 'camera'],
  [/phone|app/, 'phone'], [/shift|work|job/, 'apron'], [/map|explore|town|city/, 'map'], [/critic|review/, 'monocle'], [/game|play|puzzle/, 'puzzle'],
];

/** The picture for a name: its own if it has one, else one chosen from the words in it. */
export function picFor(name: string): string {
  const own = PIC_OF[name] ?? LOWER[name.toLowerCase()];
  if (own) return own;
  const low = name.toLowerCase();
  for (const [re, id] of WORDS) if (re.test(low)) return id;
  return 'sparkles';
}

/** The SVG markup inside a picture, for drawing it inside another SVG (see PicIn). */
export function picMarkup(id: string): string {
  return PICS[id] ?? PICS.sparkles!;
}

const OUTLINE = { stroke: '#3B2A22', strokeWidth: 1.4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const;

/** A picture by name (or by picture id). Locked pictures are greyed out, like a sticker you have not got yet. */
export function Pic({ name = '', id, size = '1.4em', className, locked, style }: { name?: string; id?: string; size?: string; className?: string; locked?: boolean; style?: CSSProperties }) {
  const k = id ?? picFor(name);
  return (
    <svg className={'pic' + (className ? ' ' + className : '')} viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false"
      style={{ display: 'inline-block', flex: 'none', verticalAlign: 'middle', overflow: 'visible', ...(locked ? { filter: 'grayscale(1) opacity(.4)' } : null), ...style }}>
      <g {...OUTLINE} dangerouslySetInnerHTML={{ __html: picMarkup(k) }} />
    </svg>
  );
}

/** A picture placed inside another SVG, centred on (x, y). */
export function PicIn({ name = '', id, x, y, size }: { name?: string; id?: string; x: number; y: number; size: number }) {
  return (
    <svg x={x - size / 2} y={y - size / 2} width={size} height={size} viewBox="0 0 32 32" overflow="visible" aria-hidden="true">
      <g {...OUTLINE} dangerouslySetInnerHTML={{ __html: picMarkup(id ?? picFor(name)) }} />
    </svg>
  );
}
