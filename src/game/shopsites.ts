// Every shop in town has its own little website: its own colours, type, pattern and words.
// One system (src/components/shop/site/*) draws them all from this config.

export const TOWN_NAME = 'Slice Street';

export type SiteFont = 'fredoka' | 'bagel' | 'anton' | 'caveat' | 'poppins' | 'serif';
export type SitePattern = 'dots' | 'stripes' | 'checks' | 'grid' | 'diag' | 'confetti' | 'lines' | 'rings' | 'stars';

export interface SiteBrand {
  kind: string;
  /** the pretend web address in the bar at the top */
  domain: string;
  tagline: string;
  /** heading font */
  font: SiteFont;
  pattern: SitePattern;
  /** 'solid': a header in the brand colour; 'paper': a light header with a brand stripe */
  header: 'solid' | 'paper';
  /** brand (white text sits on it), accent (dark text sits on it), tint (light page), deep (dark-mode page) */
  colors: { brand: string; accent: string; tint: string; deep: string };
  hero: { title: string; sub: string };
  /** the shopkeeper's job title */
  role: string;
  workPitch: string;
  shopPitch: string;
  about: { story: string; hours: string; address: string; fact: string };
  /** what the shopkeeper says at the till after you pay */
  thanks: string;
}

const B = (x: SiteBrand) => x;

export const SITES: Record<string, SiteBrand> = {
  Bakery: B({
    kind: 'Bakery', domain: 'bakery-bay.crust', tagline: 'Baked at dawn, by the sea', font: 'caveat', pattern: 'dots', header: 'paper',
    colors: { brand: '#9C4A1A', accent: '#F6C98B', tint: '#FFF4E6', deep: '#24160D' },
    hero: { title: 'Warm bread, flaky croissants and birthday cakes, right by the sea', sub: 'Smell that? Rosa has been baking since five.' },
    role: 'Head baker', workPitch: 'Bakery Bay is a whole bakery you run yourself: knead, bake, decorate and serve the morning rush. Open it from here, or pick it on the title screen.', shopPitch: 'Treats for your customers and brownies for your gift bags.',
    about: { story: 'Rosa opened Bakery Bay with one oven and her grandma’s recipe book, in the old boathouse on the seafront. Now the smell of cinnamon reaches all the way to the pier, and she’s teaching a new baker: you.', hours: 'Every day, 7am to 2pm', address: 'Sugar Loaf Row, on the seafront', fact: 'Rosa once baked a cake shaped like the lighthouse. The seagulls ate the top.' },
    thanks: 'Enjoy them while they’re warm!',
  }),
};
