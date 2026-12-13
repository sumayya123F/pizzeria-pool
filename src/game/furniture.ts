// Snug Harbour Homes, the home store on Cliff Road: beds, sofas, rugs, lamps and the rest for your house, and the
// job helping customers there. What you buy shows up in your house (components/house/house3d.ts). The first thing in
// each kind is what every house comes with, so you own it from the start.

export type FurnCat = 'bed' | 'sofa' | 'armchair' | 'rug' | 'tv' | 'plant' | 'lamp' | 'wallpaper' | 'floor';

export interface FurnItem {
  id: string;
  cat: FurnCat;
  name: string;
  emoji: string;
  price: number;
  desc: string;
  /** its main colour (the swatch in the shop; wallpaper and floors: the colour itself) */
  color: string;
  /** what a customer asks for when they want this one */
  ask: string;
}

export const CATS: { id: FurnCat; name: string; emoji: string }[] = [
  { id: 'bed', name: 'Beds', emoji: '🛏️' },
  { id: 'sofa', name: 'Sofas', emoji: '🛋️' },
  { id: 'armchair', name: 'Reading chairs', emoji: '💺' },
  { id: 'rug', name: 'Rugs', emoji: '🟫' },
  { id: 'tv', name: 'TVs', emoji: '📺' },
  { id: 'plant', name: 'Plants', emoji: '🪴' },
  { id: 'lamp', name: 'Lights', emoji: '💡' },
  { id: 'wallpaper', name: 'Wallpaper', emoji: '🎨' },
  { id: 'floor', name: 'Floors', emoji: '🪵' },
];

export const FURNITURE: FurnItem[] = [
  // beds
  { id: 'bed-classic', cat: 'bed', name: 'Comfy bed', emoji: '🛏️', price: 0, color: '#3B6FB6', desc: 'The bed your house came with. Comfy!', ask: 'Just a normal comfy bed, please.' },
  { id: 'bed-canopy', cat: 'bed', name: 'Canopy bed', emoji: '👑', price: 60, color: '#F7A6C8', desc: 'Four tall posts and soft pink curtains, fit for royalty.', ask: 'My daughter wants a bed fit for a princess, with curtains round it!' },
  { id: 'bed-car', cat: 'bed', name: 'Race-car bed', emoji: '🏎️', price: 75, color: '#E0302B', desc: 'A bright red racing car with real-looking wheels. Vroom to sleep!', ask: 'My son loves racing. Have you got a bed that looks like a car?' },
  { id: 'bed-cloud', cat: 'bed', name: 'Cloud bed', emoji: '☁️', price: 55, color: '#FFFFFF', desc: 'Puffy white clouds all round. Like sleeping in the sky.', ask: 'I’d love a bed so soft it feels like sleeping on a cloud.' },
  { id: 'bed-log', cat: 'bed', name: 'Log cabin bed', emoji: '🪵', price: 45, color: '#8B5A2B', desc: 'Chunky wooden logs and a cosy checked blanket.', ask: 'Something woody and cosy, like a bed in a log cabin.' },
  // sofas
  { id: 'sofa-classic', cat: 'sofa', name: 'Family sofa', emoji: '🛋️', price: 0, color: '#5A6A9A', desc: 'The sofa your house came with.', ask: 'Just a plain sofa for the family, please.' },
  { id: 'sofa-velvet', cat: 'sofa', name: 'Purple velvet sofa', emoji: '💜', price: 50, color: '#7D3F98', desc: 'Soft velvet with buttons, in royal purple.', ask: 'Have you got a sofa in purple? Velvet, if you have it!' },
  { id: 'sofa-leather', cat: 'sofa', name: 'Brown leather sofa', emoji: '🤎', price: 55, color: '#7A4A2E', desc: 'Big, squashy and brown. Gets comfier every year.', ask: 'I want a big brown leather sofa to sink into.' },
  { id: 'sofa-sunny', cat: 'sofa', name: 'Sunshine sofa', emoji: '🌻', price: 40, color: '#F2C230', desc: 'A happy yellow sofa with white cushions.', ask: 'A bright yellow sofa, please. Something sunny!' },
  { id: 'sofa-beanbags', cat: 'sofa', name: 'Beanbag pile', emoji: '🫘', price: 30, color: '#E0508A', desc: 'Three squishy beanbags instead of a sofa. Flop!', ask: 'The kids want beanbags to flop on instead of a sofa.' },
  // reading chairs
  { id: 'armchair-classic', cat: 'armchair', name: 'Green armchair', emoji: '💺', price: 0, color: '#2F8F46', desc: 'The reading chair your house came with, with its lamp.', ask: 'A plain green armchair for reading.' },
  { id: 'armchair-egg', cat: 'armchair', name: 'Egg chair', emoji: '🥚', price: 45, color: '#F4F4F4', desc: 'A round white chair you curl up inside, like a chick in an egg.', ask: 'Do you sell those round chairs shaped like an egg?' },
  { id: 'armchair-rocker', cat: 'armchair', name: 'Rocking chair', emoji: '🪑', price: 35, color: '#B07A45', desc: 'A wooden chair that rocks gently back and forth.', ask: 'Grandpa would love a wooden chair that rocks.' },
  // rugs
  { id: 'rug-classic', cat: 'rug', name: 'Square rug', emoji: '🟫', price: 0, color: '#C8321F', desc: 'The rug your house came with.', ask: 'Just a plain square rug.' },
  { id: 'rug-round', cat: 'rug', name: 'Round blue rug', emoji: '🔵', price: 20, color: '#3B6FB6', desc: 'A big round rug, blue as the sea.', ask: 'I need a round rug, in blue like the sea.' },
  { id: 'rug-rainbow', cat: 'rug', name: 'Rainbow rug', emoji: '🌈', price: 25, color: '#F2C230', desc: 'Stripes in every colour of the rainbow.', ask: 'A rug with all the colours of the rainbow on it!' },
  { id: 'rug-pizza', cat: 'rug', name: 'Pizza rug', emoji: '🍕', price: 30, color: '#E8A45C', desc: 'A giant pepperoni pizza for your floor. Don’t eat it.', ask: 'Is there a rug that looks like a big pizza? I love pizza!' },
  // TVs
  { id: 'tv-classic', cat: 'tv', name: 'Flat TV', emoji: '📺', price: 0, color: '#1E1E24', desc: 'The TV your house came with.', ask: 'Just a normal TV.' },
  { id: 'tv-big', cat: 'tv', name: 'Giant TV', emoji: '🖥️', price: 80, color: '#2B2E33', desc: 'A huge screen for games night with friends.', ask: 'I want the biggest TV you’ve got, for games night!' },
  { id: 'tv-retro', cat: 'tv', name: 'Retro TV', emoji: '📼', price: 40, color: '#A0652A', desc: 'An old-fashioned wooden TV with knobs and an aerial.', ask: 'An old-fashioned TV with knobs and an aerial, like my nan had.' },
  // plants
  { id: 'plant-classic', cat: 'plant', name: 'Leafy plant', emoji: '🪴', price: 0, color: '#2F8F46', desc: 'The plants your house came with.', ask: 'A plain leafy plant in a pot.' },
  { id: 'plant-palm', cat: 'plant', name: 'Palm tree', emoji: '🌴', price: 25, color: '#3E9A4E', desc: 'A little indoor palm. Holiday feeling all year.', ask: 'A palm tree for indoors, so it feels like a holiday.' },
  { id: 'plant-cactus', cat: 'plant', name: 'Cactus', emoji: '🌵', price: 15, color: '#5AAE5E', desc: 'Prickly and happy. Hardly needs watering.', ask: 'Something prickly that hardly needs watering.' },
  { id: 'plant-sunflowers', cat: 'plant', name: 'Sunflowers', emoji: '🌻', price: 20, color: '#F2C230', desc: 'Tall sunflowers in a blue pot.', ask: 'Tall yellow flowers in a pot, please. Sunflowers!' },
  // lights
  { id: 'lamp-none', cat: 'lamp', name: 'Ceiling lights', emoji: '💡', price: 0, color: '#FFE29A', desc: 'Just the lights your house came with.', ask: 'Just the normal lights.' },
  { id: 'lamp-floor', cat: 'lamp', name: 'Tall floor lamp', emoji: '🛋️', price: 20, color: '#FFE29A', desc: 'A tall lamp beside the sofa, for cosy evenings.', ask: 'A tall lamp to stand next to my sofa.' },
  { id: 'lamp-fairy', cat: 'lamp', name: 'Fairy lights', emoji: '✨', price: 25, color: '#F7A6C8', desc: 'Strings of tiny coloured lights along the walls.', ask: 'Twinkly little coloured lights to hang along the walls!' },
  { id: 'lamp-lava', cat: 'lamp', name: 'Lava lamp', emoji: '🫧', price: 18, color: '#E0508A', desc: 'A glowing lamp with blobs floating up and down, by the TV.', ask: 'One of those glowing lamps with blobs that float up and down.' },
  // wallpaper
  { id: 'wall-house', cat: 'wallpaper', name: 'As it came', emoji: '🏠', price: 0, color: '#FFF6E6', desc: 'The walls your house came with.', ask: 'Just the walls as they are.' },
  { id: 'wall-mint', cat: 'wallpaper', name: 'Mint green', emoji: '🍃', price: 30, color: '#D6F2E0', desc: 'Fresh, cool mint on every wall.', ask: 'Paint for my walls in a fresh mint green.' },
  { id: 'wall-peach', cat: 'wallpaper', name: 'Peach', emoji: '🍑', price: 30, color: '#FFDCC8', desc: 'Warm, soft peach on every wall.', ask: 'I want my walls a warm peach colour.' },
  { id: 'wall-sky', cat: 'wallpaper', name: 'Sky blue', emoji: '☁️', price: 30, color: '#D3ECFA', desc: 'Pale blue like a summer sky.', ask: 'Wallpaper as blue as the sky, please.' },
  { id: 'wall-lilac', cat: 'wallpaper', name: 'Lilac', emoji: '💐', price: 30, color: '#E8DAF5', desc: 'A gentle purple, like lilac flowers.', ask: 'Lilac walls, a gentle purple.' },
  { id: 'wall-lemon', cat: 'wallpaper', name: 'Lemon', emoji: '🍋', price: 30, color: '#FFF3B8', desc: 'Sunny lemon yellow everywhere.', ask: 'Lemon yellow walls to cheer the house up!' },
  // floors
  { id: 'floor-house', cat: 'floor', name: 'As it came', emoji: '🏠', price: 0, color: '#C99A66', desc: 'The wooden floors your house came with.', ask: 'Just the floors as they are.' },
  { id: 'floor-oak', cat: 'floor', name: 'Honey oak', emoji: '🍯', price: 35, color: '#D9AE72', desc: 'Light honey-coloured oak boards.', ask: 'Light wooden floorboards, honey coloured.' },
  { id: 'floor-walnut', cat: 'floor', name: 'Dark walnut', emoji: '🌰', price: 35, color: '#6D482A', desc: 'Rich dark walnut boards.', ask: 'Dark wooden floors, like walnut.' },
  { id: 'floor-white', cat: 'floor', name: 'Whitewashed', emoji: '🐚', price: 35, color: '#EDE6DA', desc: 'Pale boards, like a beach house.', ask: 'Pale whitewashed floors, like a beach house.' },
  { id: 'floor-cherry', cat: 'floor', name: 'Cherry red', emoji: '🍒', price: 35, color: '#9C4A3A', desc: 'Reddish cherry wood boards.', ask: 'Reddish wooden floors. Cherry wood!' },
];

export const FURN_BY: Record<string, FurnItem> = Object.fromEntries(FURNITURE.map((f) => [f.id, f]));
/** What every house comes with: the first of each kind. */
export const DEFAULTS: Record<FurnCat, string> = Object.fromEntries(CATS.map((c) => [c.id, FURNITURE.find((f) => f.cat === c.id)!.id])) as Record<FurnCat, string>;

/* ---------- your home's save: what you paid for the house, the things you own and the ones you're using ---------- */

export interface HomeSave {
  v: 1;
  /** what you paid for the house you live in (0: the one you chose when you started) */
  paid: number;
  own: string[];
  use: Partial<Record<FurnCat, string>>;
}

export const freshHome = (): HomeSave => ({ v: 1, paid: 0, own: [], use: {} });

export function loadHome(raw: string | null | undefined): HomeSave {
  if (!raw) return freshHome();
  try {
    const x = JSON.parse(raw) as Partial<HomeSave>;
    const own = Array.isArray(x.own) ? x.own.filter((id) => typeof id === 'string' && FURN_BY[id]) : [];
    const use: HomeSave['use'] = {};
    for (const c of CATS) { const id = x.use?.[c.id]; if (id && FURN_BY[id]?.cat === c.id && (FURN_BY[id].price === 0 || own.includes(id))) use[c.id] = id; }
    return { v: 1, paid: typeof x.paid === 'number' && x.paid >= 0 ? x.paid : 0, own, use };
  } catch {
    return freshHome();
  }
}

export const owns = (h: HomeSave, id: string) => FURN_BY[id]?.price === 0 || h.own.includes(id);
/** Bought (and put straight into the house). */
export const boughtItem = (h: HomeSave, id: string): HomeSave =>
  FURN_BY[id] ? { ...h, own: h.own.includes(id) ? h.own : [...h.own, id], use: { ...h.use, [FURN_BY[id].cat]: id } } : h;
/** Swap to something you own. */
export const usedItem = (h: HomeSave, id: string): HomeSave => (FURN_BY[id] && owns(h, id) ? { ...h, use: { ...h.use, [FURN_BY[id].cat]: id } } : h);
/** What's in the house now: one item of each kind. */
export const decorOf = (h: HomeSave): Record<FurnCat, string> => ({ ...DEFAULTS, ...h.use });

/* ---------- working at the store: customers ask for something, you find it ---------- */

export interface Ask {
  /** what they say */
  text: string;
  /** the right item, and the four to choose from (it's one of them) */
  answer: string;
  choices: string[];
}

/** A customer's request: one of the things for sale, and three others to choose from (mostly the same kind of thing). */
export function makeAsk(rnd: () => number, not: string[] = []): Ask {
  const pool = FURNITURE.filter((f) => f.price > 0 && !not.includes(f.id));
  const want = pool[Math.floor(rnd() * pool.length) % pool.length];
  const same = FURNITURE.filter((f) => f.cat === want.cat && f.id !== want.id && f.price > 0);
  const other = FURNITURE.filter((f) => f.cat !== want.cat && f.price > 0);
  const choices = [want.id];
  const take = (xs: FurnItem[]) => { const left = xs.filter((x) => !choices.includes(x.id)); if (left.length) choices.push(left[Math.floor(rnd() * left.length) % left.length].id); };
  while (choices.length < 4) take(choices.length < 3 && same.some((x) => !choices.includes(x.id)) ? same : other);
  // shuffle
  for (let i = choices.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)) % (i + 1); [choices[i], choices[j]] = [choices[j], choices[i]]; }
  return { text: want.ask, answer: want.id, choices };
}

/** Customers in one shift. */
export const SHIFT_CUSTOMERS = 6;
/** Pay for one customer: more if you found it first time, a tip if you were quick. */
export function payFor(tries: number, seconds: number): number {
  const base = tries <= 1 ? 4 : tries === 2 ? 2 : 1;
  const tip = tries <= 1 && seconds <= 8 ? 2 : tries <= 1 && seconds <= 15 ? 1 : 0;
  return base + tip;
}
