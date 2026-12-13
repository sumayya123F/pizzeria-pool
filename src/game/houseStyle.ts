// Every house in town looks a bit different, inside and out: the roof, the front door, the windows, the garden and
// fence, and the colours of the rooms and furniture. Picked from the house's id, so a house always looks the same,
// for you and for anyone visiting.

export type RoofKind = 'gable' | 'hip' | 'flat' | 'twin';
export type FenceKind = 'hedge' | 'picket' | 'stone' | 'none';
export type WindowKind = 'square' | 'arched' | 'tall';
export type TreeKind = 'round' | 'pine' | 'blossom';
export type PathKind = 'stones' | 'bricks' | 'gravel';

export interface HouseStyle {
  roof: RoofKind;
  door: string;
  window: WindowKind;
  /** shutters by the front windows, in this colour (none: '') */
  shutters: string;
  /** a window box of flowers under each front window */
  windowBoxes: boolean;
  chimney: boolean;
  /** which side of the roof the chimney is on */
  chimneySide: 1 | -1;
  /** a little roof over the front door on two posts */
  porch: boolean;
  /** stripes on the front walls: horizontal boards, bricks or plain */
  siding: 'plain' | 'boards' | 'bricks';
  fence: FenceKind;
  fenceColor: string;
  path: PathKind;
  trees: { kind: TreeKind; x: number }[];
  flowers: string[];
  postbox: string;
  /** inside */
  wallpaper: string;
  /** stripes on the inside walls (none: '') */
  stripe: string;
  wood: [string, string];
  carpet: [string, string];
  tiles: [string, string];
  sofa: string;
  bedding: string;
  rug: [string, string];
}

const DOORS = ['#C8321F', '#2F6FD6', '#2F8F46', '#F2C230', '#7D3F98', '#2B2E33', '#E0508A', '#F28C1E', '#1F8A8A', '#8B5A2B'];
const SHUTTERS = ['#2F6FD6', '#2F8F46', '#C8321F', '#2B2E33', '#8EC9E8', '#F2C230', '#7D3F98'];
const FENCES = ['#FFFFFF', '#FFF4DE', '#8EC9E8', '#F7C8DC', '#C9F2D0'];
const FLOWERS = [
  ['#E8304A', '#F2C230', '#FFFFFF', '#C98AE0'],
  ['#F26B9B', '#FFFFFF', '#F7A6C8', '#E0508A'],
  ['#F2C230', '#F28C1E', '#E8304A', '#FFE29A'],
  ['#8EC9E8', '#C98AE0', '#FFFFFF', '#3B6FB6'],
  ['#FF8A5B', '#FFD45C', '#7BD394', '#FFFFFF'],
];
const POSTBOXES = ['#C8321F', '#2B2E33', '#2F6FD6', '#2F8F46', '#FFFFFF'];
const WALLPAPER = ['#FFF6E6', '#FDEFD6', '#EAF4FB', '#F3ECFA', '#EAF7EC', '#FFEFF3', '#FFF9D9', '#F1EFEA'];
const WOODS: [string, string][] = [['#C99A66', '#BD8D59'], ['#B8834F', '#AA7543'], ['#8C6A4A', '#80603F'], ['#D9BE94', '#CDB088'], ['#A3A09A', '#96938C'], ['#7A5230', '#6D482A']];
const CARPETS: [string, string][] = [['#C9B6E0', '#C1ADD9'], ['#9ED3B0', '#94CBA7'], ['#F2C9B8', '#EDC0AE'], ['#A9C8EA', '#9FC0E4'], ['#E8D9A8', '#E2D19C'], ['#D8D3CC', '#CFCAC2']];
const TILES: [string, string][] = [['#F2EDE4', '#D6CBB9'], ['#FFFFFF', '#2B2E33'], ['#F2EDE4', '#B3D6E4'], ['#FFF4DE', '#E8B45A'], ['#EAF7EC', '#9ED3B0']];
const SOFAS = ['#5A6A9A', '#C8321F', '#2F8F46', '#E0A02A', '#7D3F98', '#8EC9E8', '#B07A45', '#E0508A'];
const BEDDING = ['#3B6FB6', '#F2B05A', '#E0508A', '#2F8F46', '#7D3F98', '#F7C8DC', '#8EC9E8'];
const RUGS: [string, string][] = [['#C8321F', '#E8B45A'], ['#2F6FD6', '#BFE3F2'], ['#2F8F46', '#FFE29A'], ['#7D3F98', '#F7C8DC'], ['#2B2E33', '#F2EDE4']];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** A small seeded random number generator (0 to 1). */
function seededRandom(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How a house looks (the same every time for the same house). */
export function houseStyle(houseId: string): HouseStyle {
  const r = seededRandom(hash(houseId));
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
  const roof = pick(['gable', 'gable', 'hip', 'flat', 'twin'] as const);
  const fence = pick(['hedge', 'picket', 'stone', 'none', 'picket', 'hedge'] as const);
  const nTrees = Math.floor(r() * 3);
  const trees: HouseStyle['trees'] = [];
  for (let i = 0; i < nTrees; i++) trees.push({ kind: pick(['round', 'pine', 'blossom'] as const), x: (i % 2 ? 1 : -1) * (0.62 + r() * 0.3) });
  const wallpaper = pick(WALLPAPER);
  return {
    roof,
    door: pick(DOORS),
    window: pick(['square', 'arched', 'tall'] as const),
    shutters: r() < 0.5 ? pick(SHUTTERS) : '',
    windowBoxes: r() < 0.6,
    chimney: roof !== 'flat' && r() < 0.7,
    chimneySide: r() < 0.5 ? -1 : 1,
    porch: r() < 0.45,
    siding: pick(['plain', 'plain', 'boards', 'bricks'] as const),
    fence,
    fenceColor: pick(FENCES),
    path: pick(['stones', 'bricks', 'gravel'] as const),
    trees,
    flowers: pick(FLOWERS),
    postbox: pick(POSTBOXES),
    wallpaper,
    stripe: r() < 0.35 ? pick(['#F2D9B8', '#CFE3F2', '#E6D6F2', '#D6EFD9', '#F7D6DC']) : '',
    wood: pick(WOODS),
    carpet: pick(CARPETS),
    tiles: pick(TILES),
    sofa: pick(SOFAS),
    bedding: pick(BEDDING),
    rug: pick(RUGS),
  };
}
