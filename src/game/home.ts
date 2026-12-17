// Inside your house: its rooms, doors, stairs and furniture, to walk round as your chef. Houses come in eight
// kinds (which one is yours depends on the house you chose in town): a one-floor cottage, a long bungalow, a town
// house with stairs up to the bedroom and the library, a loft house with a long living room across the back, a big
// house with two floors and a room for everything, a villa shaped like a U round a courtyard with a round staircase
// in its hall, an L-shaped family house with rooms for the children, and a flat in a block of flats (high up, you
// ride the lift first). Half the houses have their plan the other way round (a mirror image), so the kitchen can be
// on the left or the right.
// Metres; x east, z south; the front door is at x = 0 in a south wall (frontZ); floor 0 is the ground floor.

import { makeFloor, type Box, type P2, type WalkFloor } from './walkgrid';

export type PlanId = 'cottage' | 'bungalow' | 'townhouse' | 'loft' | 'villa' | 'manor' | 'family' | 'flat';
export type RoomKind = 'hall' | 'landing' | 'kitchen' | 'living' | 'bedroom' | 'guest' | 'library' | 'bathroom' | 'games' | 'kids' | 'parents' | 'balcony';
/** Things you can do: each piece of furniture with a spot has a button when you stand in front of it. */
export type SpotId =
  | 'out' | 'up' | 'down' | 'cook' | 'recipes' | 'pantry' | 'friends' | 'reviews' | 'menu' | 'photos' | 'challenges' | 'maps'
  | 'sleep' | 'chefbook' | 'decor' | 'sound' | 'books' | 'read' | 'mirror' | 'eat' | 'balcony' | 'sofa' | 'tv' | 'drawer';
export type FurnKind =
  | 'frontdoor' | 'stairs' | 'stove' | 'cupboard' | 'fridge' | 'counter' | 'table' | 'sofa' | 'tv' | 'corkboard' | 'chalkboard'
  | 'photowall' | 'trophies' | 'sidetable' | 'bed' | 'desk' | 'easel' | 'radio' | 'bookcase' | 'armchair' | 'bath' | 'toilet'
  | 'basin' | 'plant' | 'coats' | 'wardrobe' | 'arcade' | 'rug' | 'bunkbed' | 'toybox' | 'bistro' | 'flowerbox';

export interface Room { id: string; kind: RoomKind; name: string; floor: number; x0: number; z0: number; x1: number; z1: number }
/** A doorway in a wall: `along` is the way the wall runs. */
export interface Doorway { floor: number; x: number; z: number; along: 'x' | 'z'; w: number }
export interface Furn {
  id: string; kind: FurnKind; floor: number; room: string;
  /** centre on the floor, and its size: w across its front, d front to back, h tall */
  x: number; z: number; w: number; d: number; h: number;
  /** which way its front faces (radians, 0 = south/+z) */
  yaw: number;
  /** how high it hangs (things on walls) */
  y: number;
  spot?: SpotId;
  /** you walk into it (false: rugs, things on walls, the front door) */
  solid: boolean;
  /** a mirror image (stairs: the railing is on the other side) */
  flip?: boolean;
}
export type Side = 'n' | 's' | 'e' | 'w';
/** A wall; an outside wall knows which way is out (`face`). */
export interface Wall { floor: number; x0: number; z0: number; x1: number; z1: number; outer: boolean; face?: Side; low?: boolean }
/** One block of the house as you see it from outside: a box on the ground and how many floors high. */
export interface Wing { box: Box; floors: number }
/** A round staircase: round a pole at (x, z), `r` across, starting at angle `from` (0 = south, then east…) and
 *  going `turn` round (radians, + is south → east → north) by the top. */
export interface RoundStairs { x: number; z: number; r: number; from: number; turn: number }

export interface Plan {
  id: PlanId; name: string; blurb: string; floors: number;
  /** the plan the other way round, left to right */
  mirror?: boolean;
  bounds: Box;
  rooms: Room[];
  doors: Doorway[];
  furn: Furn[];
  walls: Wall[];
  /** where you stand just inside the front door, and on each side of the stairs */
  inside: P2;
  stairs?: { box: Box; bottom: P2; top: P2; round?: RoundStairs };
  /** the wall the front door is in (at x = 0): the south edge of the house, or further back in a house shaped like a U */
  frontZ: number;
  /** the blocks the house is made of, seen from outside (one for a plain box of a house; an L or a U is more) */
  wings: Wing[];
  /** a flat in a block of flats: which floor of the block it's on (0 = the ground floor) and how tall the block is */
  flat?: { level: number; storeys: number };
  /** a balcony upstairs (or off a flat): its floor, where it is, and which wall of the house it sticks out of */
  balcony?: { floor: number; box: Box; face: Side };
  /** where you can walk, when that's more than the house's outline (out onto the balcony) */
  walkBounds?: Box;
}

const SPOT_LABEL: Record<SpotId, string> = {
  out: 'Go out to your car', up: '↑ Go upstairs', down: '↓ Go downstairs', cook: 'Cook something', recipes: 'Read the recipe book',
  pantry: 'Open the fridge', friends: 'Play with friends', reviews: '★ Read your reviews', menu: 'Write a new menu',
  photos: 'Look at your photos', challenges: 'Chef Challenges', maps: 'Slice Maps', sleep: 'Have a nap',
  chefbook: 'Your Chef’s book', decor: 'Decorate your shop', sound: 'Radio: sound on or off', books: 'Your bookshelf',
  read: 'Sit and read', mirror: 'Look in the mirror', eat: 'Sit at the table', balcony: 'Lean on the railing',
  sofa: 'Sit on the sofa', tv: 'Watch TV', drawer: 'Open the drawer',
};
export const spotLabel = (s: SpotId) => SPOT_LABEL[s];

const ROOM_NAME: Record<RoomKind, string> = {
  hall: 'Hall', landing: 'Landing', kitchen: 'Kitchen', living: 'Living room', bedroom: 'Your bedroom', guest: 'Guest room',
  library: 'Library', bathroom: 'Bathroom', games: 'Games room', kids: 'Kids’ room', parents: 'Parents’ room', balcony: 'Balcony',
};

const YAW: Record<Side, number> = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };
const WALL_THING = new Set<FurnKind>(['corkboard', 'chalkboard', 'photowall', 'trophies']);

class Builder {
  rooms: Room[] = [];
  doors: Doorway[] = [];
  furn: Furn[] = [];
  private n = 0;
  room(kind: RoomKind, floor: number, x0: number, z0: number, x1: number, z1: number, id: string = kind, name = ROOM_NAME[kind]) {
    const r: Room = { id: `${id}${floor ? '-up' : ''}`, kind, name, floor, x0, z0, x1, z1 };
    this.rooms.push(r);
    return r;
  }
  door(floor: number, x: number, z: number, along: 'x' | 'z', w = 1.5) { this.doors.push({ floor, x, z, along, w }); }
  /** Furniture against a wall of a room, `t` of the way along it (west→east, north→south). */
  wall(r: Room, side: Side, t: number, kind: FurnKind, w: number, d: number, h: number, spot?: SpotId, y = 0) {
    const thing = WALL_THING.has(kind);
    const dd = thing ? 0.08 : d;
    let x: number, z: number;
    if (side === 'n' || side === 's') { x = r.x0 + (r.x1 - r.x0) * t; z = side === 'n' ? r.z0 + dd / 2 + 0.07 : r.z1 - dd / 2 - 0.07; }
    else { z = r.z0 + (r.z1 - r.z0) * t; x = side === 'w' ? r.x0 + dd / 2 + 0.07 : r.x1 - dd / 2 - 0.07; }
    return this.put(r, kind, x, z, w, dd, h, YAW[side], spot, thing ? (y || 0.8) : y, !thing);
  }
  /** Furniture standing in a room, at (t, u) of the way across it, its front facing `face`. */
  mid(r: Room, t: number, u: number, kind: FurnKind, w: number, d: number, h: number, face: Side, spot?: SpotId, solid = true) {
    return this.put(r, kind, r.x0 + (r.x1 - r.x0) * t, r.z0 + (r.z1 - r.z0) * u, w, d, h, YAW[face], spot, 0, solid);
  }
  put(r: Room, kind: FurnKind, x: number, z: number, w: number, d: number, h: number, yaw: number, spot: SpotId | undefined, y: number, solid: boolean) {
    const f: Furn = { id: `${kind}-${this.n++}`, kind, floor: r.floor, room: r.id, x, z, w, d, h, yaw, y, solid, ...(spot ? { spot } : {}) };
    this.furn.push(f);
    return f;
  }
}

/** The floor-space a piece of furniture takes (its box turned to face its way). */
export function footprint(f: Furn): Box {
  const side = Math.abs(Math.sin(f.yaw)) > 0.5;
  const hw = (side ? f.d : f.w) / 2, hd = (side ? f.w : f.d) / 2;
  return { x0: f.x - hw, z0: f.z - hd, x1: f.x + hw, z1: f.z + hd };
}
/** The chairs round a table, on the table's own axes (x across its front, z front to back), each turned to
 *  face the table: one each side, or (a long table) a row along each side and one at each end. */
export function tableSeatsLocal(w: number, d: number): { x: number; z: number; yaw: number }[] {
  const each = w > 1.8 ? Math.floor(w / 0.8) : 1;
  const out: { x: number; z: number; yaw: number }[] = [];
  for (let i = 0; i < each; i++) { const x = -w / 2 + (i + 0.5) * (w / each); out.push({ x, z: -d / 2 - 0.22, yaw: 0 }, { x, z: d / 2 + 0.22, yaw: Math.PI }); }
  if (w > 1.8) out.push({ x: -w / 2 - 0.25, z: 0, yaw: Math.PI / 2 }, { x: w / 2 + 0.25, z: 0, yaw: -Math.PI / 2 });
  return out;
}
/** The chairs round a table in the house that you can sit on (not the ones pushed against a wall), each facing the table. */
export function tableSeats(plan: Plan, f: Furn): { x: number; z: number; yaw: number }[] {
  const c = Math.cos(f.yaw), s = Math.sin(f.yaw), fl = floorOf(plan, f.floor);
  return tableSeatsLocal(f.w, f.d)
    .map((t) => ({ x: f.x + t.x * c + t.z * s, z: f.z - t.x * s + t.z * c, yaw: f.yaw + t.yaw }))
    .filter((t) => fl.walkable({ x: t.x - Math.sin(t.yaw) * 0.3, z: t.z - Math.cos(t.yaw) * 0.3 }));
}
/** Which way is "out of the front" of a piece of furniture. */
export const frontOf = (f: Furn): P2 => ({ x: Math.sin(f.yaw), z: Math.cos(f.yaw) });

/** Walls: every room's sides, shared sides once, with gaps for the doorways. A side only one room has is an
 *  outside wall (whatever shape the house is), and knows which way is out. */
function wallsOf(b: Builder, floors: number, frontZ: number): Wall[] {
  const out: Wall[] = [];
  const U = 0.25;
  for (let fl = 0; fl < floors; fl++) {
    const pieces = new Map<string, { o: 'x' | 'z'; c: number; a: number; n: number; face: Side }>();
    for (const r of b.rooms.filter((q) => q.floor === fl)) {
      const add = (o: 'x' | 'z', c: number, a0: number, a1: number, face: Side) => {
        for (let a = a0; a < a1 - 1e-6; a += U) {
          const k = `${o}:${c.toFixed(2)}:${a.toFixed(2)}`, p = pieces.get(k);
          if (p) p.n++; else pieces.set(k, { o, c, a, n: 1, face });
        }
      };
      add('x', r.z0, r.x0, r.x1, 'n'); add('x', r.z1, r.x0, r.x1, 's');
      add('z', r.x0, r.z0, r.z1, 'w'); add('z', r.x1, r.z0, r.z1, 'e');
    }
    const gaps = b.doors.filter((d) => d.floor === fl).map((d) => ({ o: d.along, c: d.along === 'x' ? d.z : d.x, a0: (d.along === 'x' ? d.x : d.z) - d.w / 2, a1: (d.along === 'x' ? d.x : d.z) + d.w / 2 }));
    if (fl === 0) gaps.push({ o: 'x', c: frontZ, a0: -0.6, a1: 0.6 });
    const keep = [...pieces.values()].filter((p) => !gaps.some((g) => g.o === p.o && Math.abs(g.c - p.c) < 1e-6 && p.a >= g.a0 - 1e-6 && p.a + U <= g.a1 + 1e-6));
    // join the pieces back into runs (an outside wall and an inside one, or two ways out, stay apart)
    const tag = (p: { n: number; face: Side }) => (p.n > 1 ? 'in' : p.face);
    keep.sort((p, q) => (p.o < q.o ? -1 : p.o > q.o ? 1 : p.c - q.c || p.a - q.a));
    let run: { o: 'x' | 'z'; c: number; a0: number; a1: number; tag: string } | null = null;
    const flush = () => {
      if (!run) return;
      const outer = run.tag !== 'in', face = outer ? { face: run.tag as Side } : {};
      out.push(run.o === 'x' ? { floor: fl, x0: run.a0, z0: run.c, x1: run.a1, z1: run.c, outer, ...face } : { floor: fl, x0: run.c, z0: run.a0, x1: run.c, z1: run.a1, outer, ...face });
      run = null;
    };
    for (const p of keep) {
      if (run && run.o === p.o && Math.abs(run.c - p.c) < 1e-6 && Math.abs(run.a1 - p.a) < 1e-6 && run.tag === tag(p)) run.a1 = p.a + U;
      else { flush(); run = { o: p.o, c: p.c, a0: p.a, a1: p.a + U, tag: tag(p) }; }
    }
    flush();
  }
  return out;
}

interface Extra { frontZ?: number; wings?: Wing[]; round?: RoundStairs }

function finish(id: PlanId, name: string, blurb: string, floors: number, bounds: Box, b: Builder, stairs?: Box, x: Extra = {}): Plan {
  const frontZ = x.frontZ ?? bounds.z1;
  const walls = wallsOf(b, floors, frontZ);
  const plan: Plan = {
    id, name, blurb, floors, bounds, rooms: b.rooms, doors: b.doors, furn: b.furn, walls, inside: { x: 0, z: frontZ - 0.9 },
    frontZ, wings: x.wings ?? [{ box: bounds, floors }],
  };
  if (stairs && x.round) {
    const { x: cx, z: cz, r, from, turn } = x.round;
    const at = (a: number, d: number): P2 => ({ x: cx + Math.sin(a) * d, z: cz + Math.cos(a) * d });
    plan.stairs = { box: stairs, bottom: at(from, r + 0.55), top: at(from + turn, r + 0.5), round: x.round };
  } else if (stairs) plan.stairs = { box: stairs, bottom: { x: (stairs.x0 + stairs.x1) / 2, z: stairs.z1 + 0.55 }, top: { x: (stairs.x0 + stairs.x1) / 2, z: stairs.z0 - 0.5 } };
  return plan;
}

function cottage(): Plan {
  const b = new Builder();
  const K = b.room('kitchen', 0, -6, 0, -1.5, 4.5), H = b.room('hall', 0, -1.5, -1.5, 1.5, 4.5), L = b.room('living', 0, 1.5, 0, 6, 4.5);
  const Lb = b.room('library', 0, -6, -4.5, -1.5, 0), Ba = b.room('bathroom', 0, -1.5, -4.5, 1.5, -1.5), Bd = b.room('bedroom', 0, 1.5, -4.5, 6, 0);
  b.door(0, -1.5, 2.5, 'z'); b.door(0, 1.5, 2.5, 'z', 1.5); b.door(0, -1.5, -0.5, 'z'); b.door(0, 1.5, -0.5, 'z'); b.door(0, 0, -1.5, 'x');
  b.wall(H, 's', 0.5, 'frontdoor', 1.2, 0.1, 2.1, 'out');
  b.wall(H, 'w', 0.92, 'coats', 0.7, 0.3, 1.7);
  b.wall(H, 'e', 0.3, 'sidetable', 0.6, 0.4, 0.8, 'maps');
  b.wall(K, 'w', 0.3, 'stove', 0.9, 0.7, 0.9, 'cook');
  b.wall(K, 'w', 0.68, 'cupboard', 1, 0.6, 1.9, 'recipes');
  b.wall(K, 'n', 0.2, 'fridge', 0.9, 0.7, 2, 'pantry');
  b.wall(K, 'n', 0.6, 'counter', 1.6, 0.65, 0.9);
  b.mid(K, 0.62, 0.62, 'table', 1.2, 0.9, 0.75, 's', 'eat');
  b.wall(L, 'n', 0.55, 'tv', 1.4, 0.45, 1.1, 'tv');
  b.mid(L, 0.55, 0.62, 'sofa', 2, 0.9, 0.8, 's', 'sofa');
  b.wall(L, 'e', 0.3, 'corkboard', 1.1, 0.1, 0.9, 'reviews', 1);
  b.wall(L, 'e', 0.78, 'chalkboard', 1, 0.1, 0.8, 'menu', 1);
  b.wall(L, 's', 0.62, 'photowall', 1.2, 0.1, 0.8, 'photos', 1);
  b.wall(L, 'n', 0.13, 'trophies', 0.9, 0.1, 0.5, 'challenges', 1.3);
  b.wall(L, 'n', 0.92, 'plant', 0.5, 0.5, 1.1);
  b.wall(Lb, 'n', 0.25, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'n', 0.68, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'w', 0.5, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.mid(Lb, 0.6, 0.62, 'armchair', 0.9, 0.85, 0.9, 'n', 'read');
  b.mid(Lb, 0.6, 0.62, 'rug', 2.2, 1.6, 0.02, 'n', undefined, false);
  b.wall(Ba, 'n', 0.32, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 'e', 0.45, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 'w', 0.45, 'toilet', 0.45, 0.65, 0.75);
  b.wall(Bd, 'n', 0.55, 'bed', 1.6, 2.1, 0.55, 'sleep');
  b.wall(Bd, 'e', 0.72, 'desk', 1.2, 0.6, 0.75, 'chefbook');
  b.wall(Bd, 'w', 0.32, 'wardrobe', 1.2, 0.6, 2, 'drawer');
  b.wall(Bd, 's', 0.62, 'easel', 0.7, 0.5, 1.4, 'decor');
  b.wall(Bd, 'n', 0.13, 'radio', 0.5, 0.4, 0.7, 'sound');
  return finish('cottage', 'Cottage', 'All on one floor: kitchen, living room, library, bedroom and bathroom.', 1, { x0: -6, z0: -4.5, x1: 6, z1: 4.5 }, b);
}

function townhouse(): Plan {
  const b = new Builder();
  const H = b.room('hall', 0, -2, -1.5, 2, 4.5), K = b.room('kitchen', 0, -5, -4.5, -2, 4.5), L = b.room('living', 0, 2, -4.5, 5, 4.5), G = b.room('games', 0, -2, -4.5, 2, -1.5);
  const U = b.room('landing', 1, -2, -1.5, 2, 4.5), Bd = b.room('bedroom', 1, 2, -4.5, 5, 4.5), Lb = b.room('library', 1, -5, -4.5, -2, 4.5), Ba = b.room('bathroom', 1, -2, -4.5, 2, -1.5);
  b.door(0, -2, 3.5, 'z'); b.door(0, 2, 2.5, 'z', 1.5); b.door(0, 1, -1.5, 'x');
  b.door(1, -2, 3.5, 'z'); b.door(1, 2, 2.5, 'z'); b.door(1, 1, -1.5, 'x');
  const stairs: Box = { x0: -2, z0: -0.5, x1: -0.9, z1: 2.5 };
  b.wall(H, 's', 0.5, 'frontdoor', 1.2, 0.1, 2.1, 'out');
  b.wall(H, 'e', 0.18, 'coats', 0.7, 0.3, 1.7);
  b.wall(H, 'e', 0.45, 'sidetable', 0.6, 0.4, 0.8, 'maps');
  b.wall(K, 'w', 0.3, 'stove', 0.9, 0.7, 0.9, 'cook');
  b.wall(K, 'w', 0.55, 'cupboard', 1, 0.6, 1.9, 'recipes');
  b.wall(K, 'n', 0.5, 'fridge', 0.9, 0.7, 2, 'pantry');
  b.wall(K, 's', 0.45, 'counter', 1.6, 0.65, 0.9);
  b.wall(K, 'w', 0.12, 'counter', 1, 0.65, 0.9);
  b.wall(K, 'e', 0.3, 'table', 1.2, 0.8, 0.75, 'eat');
  b.wall(L, 'e', 0.5, 'tv', 1.4, 0.45, 1.1, 'tv');
  b.mid(L, 0.4, 0.5, 'sofa', 2, 0.9, 0.8, 'w', 'sofa');
  b.wall(L, 'n', 0.5, 'corkboard', 1.1, 0.1, 0.9, 'reviews', 1);
  b.wall(L, 's', 0.32, 'chalkboard', 1, 0.1, 0.8, 'menu', 1);
  b.wall(L, 's', 0.78, 'photowall', 1, 0.1, 0.8, 'photos', 1);
  b.wall(L, 'e', 0.1, 'plant', 0.5, 0.5, 1.1);
  b.wall(G, 'n', 0.28, 'trophies', 1, 0.1, 0.5, 'challenges', 1.3);
  b.wall(G, 'n', 0.72, 'arcade', 0.8, 0.7, 1.7);
  b.wall(G, 'w', 0.5, 'radio', 0.5, 0.4, 0.7, 'sound');
  b.mid(G, 0.5, 0.6, 'rug', 2, 1.2, 0.02, 'n', undefined, false);
  b.wall(U, 'e', 0.2, 'plant', 0.5, 0.5, 1.1);
  b.wall(Bd, 'e', 0.4, 'bed', 1.6, 2.1, 0.55, 'sleep');
  b.wall(Bd, 'n', 0.5, 'desk', 1.2, 0.6, 0.75, 'chefbook');
  b.wall(Bd, 's', 0.62, 'wardrobe', 1.2, 0.6, 2, 'drawer');
  b.wall(Bd, 's', 0.2, 'easel', 0.7, 0.5, 1.4, 'decor');
  b.wall(Lb, 'w', 0.22, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'w', 0.62, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'n', 0.5, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.mid(Lb, 0.62, 0.42, 'armchair', 0.9, 0.85, 0.9, 'w', 'read');
  b.mid(Lb, 0.55, 0.42, 'rug', 2, 2, 0.02, 'n', undefined, false);
  b.wall(Ba, 'n', 0.3, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 'w', 0.5, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 'e', 0.35, 'toilet', 0.45, 0.65, 0.75);
  for (const fl of [0, 1]) b.put(fl ? U : H, 'stairs', (stairs.x0 + stairs.x1) / 2, (stairs.z0 + stairs.z1) / 2, stairs.x1 - stairs.x0, stairs.z1 - stairs.z0, 2.8, 0, fl ? 'down' : 'up', 0, true);
  return finish('townhouse', 'Town house', 'Two floors: kitchen, living room and games room downstairs; up the stairs, your bedroom, the library and the bathroom.', 2, { x0: -5, z0: -4.5, x1: 5, z1: 4.5 }, b, stairs);
}

function villa(): Plan {
  const b = new Builder();
  const H = b.room('hall', 0, -2, -1, 2, 5), K = b.room('kitchen', 0, -7, -5, -2, 5), L = b.room('living', 0, 2, -5, 7, 5), Lb = b.room('library', 0, -2, -5, 2, -1);
  const U = b.room('landing', 1, -2, -1, 2, 5), Bd = b.room('bedroom', 1, 2, -5, 7, 5), Ba = b.room('bathroom', 1, -7, 0, -2, 5), G = b.room('games', 1, -7, -5, -2, 0), Gu = b.room('guest', 1, -2, -5, 2, -1);
  b.door(0, -2, 4, 'z', 1.5); b.door(0, 2, 4, 'z', 1.5); b.door(0, 1, -1, 'x');
  b.door(1, -2, 4, 'z'); b.door(1, 2, 4, 'z'); b.door(1, -2, -0.5, 'z'); b.door(1, 1, -1, 'x');
  const stairs: Box = { x0: -2, z0: 0, x1: -0.9, z1: 3 };
  b.wall(H, 's', 0.5, 'frontdoor', 1.2, 0.1, 2.1, 'out');
  b.wall(H, 'e', 0.12, 'coats', 0.7, 0.3, 1.7);
  b.wall(H, 'e', 0.4, 'plant', 0.5, 0.5, 1.1);
  b.wall(K, 'w', 0.25, 'stove', 0.9, 0.7, 0.9, 'cook');
  b.wall(K, 'w', 0.45, 'cupboard', 1, 0.6, 1.9, 'recipes');
  b.wall(K, 'n', 0.3, 'fridge', 0.9, 0.7, 2, 'pantry');
  b.wall(K, 'n', 0.68, 'counter', 1.8, 0.65, 0.9);
  b.wall(K, 'w', 0.08, 'counter', 0.8, 0.65, 0.9);
  b.mid(K, 0.55, 0.55, 'table', 2, 1, 0.75, 's', 'eat');
  b.wall(L, 'e', 0.35, 'tv', 1.4, 0.45, 1.1, 'tv');
  b.mid(L, 0.5, 0.35, 'sofa', 2.2, 0.9, 0.8, 'w', 'sofa');
  b.wall(L, 'n', 0.5, 'corkboard', 1.2, 0.1, 0.9, 'reviews', 1);
  b.wall(L, 's', 0.28, 'chalkboard', 1, 0.1, 0.8, 'menu', 1);
  b.wall(L, 's', 0.72, 'photowall', 1.2, 0.1, 0.8, 'photos', 1);
  b.wall(L, 'e', 0.8, 'sidetable', 0.6, 0.4, 0.8, 'maps');
  b.mid(L, 0.5, 0.35, 'rug', 3, 2.2, 0.02, 'n', undefined, false);
  b.wall(Lb, 'n', 0.28, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'n', 0.72, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'w', 0.55, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.mid(Lb, 0.62, 0.6, 'armchair', 0.9, 0.85, 0.9, 'n', 'read');
  b.wall(U, 'e', 0.2, 'plant', 0.5, 0.5, 1.1);
  b.wall(Bd, 'e', 0.35, 'bed', 1.8, 2.1, 0.55, 'sleep');
  b.wall(Bd, 'n', 0.45, 'desk', 1.2, 0.6, 0.75, 'chefbook');
  b.wall(Bd, 's', 0.55, 'wardrobe', 1.4, 0.6, 2, 'drawer');
  b.wall(Bd, 'n', 0.12, 'radio', 0.5, 0.4, 0.7, 'sound');
  b.mid(Bd, 0.3, 0.75, 'easel', 0.7, 0.5, 1.4, 'n', 'decor');
  b.wall(Ba, 'n', 0.5, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 'w', 0.5, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 's', 0.25, 'toilet', 0.45, 0.65, 0.75);
  b.wall(G, 'n', 0.3, 'trophies', 1, 0.1, 0.5, 'challenges', 1.3);
  b.wall(G, 'n', 0.72, 'arcade', 0.8, 0.7, 1.7);
  b.wall(G, 'w', 0.5, 'sofa', 2, 0.9, 0.8);
  b.wall(Gu, 'n', 0.5, 'bed', 1.4, 2, 0.55);
  b.wall(Gu, 'e', 0.3, 'plant', 0.5, 0.5, 1.1);
  for (const fl of [0, 1]) b.put(fl ? U : H, 'stairs', (stairs.x0 + stairs.x1) / 2, (stairs.z0 + stairs.z1) / 2, stairs.x1 - stairs.x0, stairs.z1 - stairs.z0, 2.8, 0, fl ? 'down' : 'up', 0, true);
  return finish('villa', 'Big house', 'Two big floors: kitchen, living room and library downstairs; upstairs your bedroom, the bathroom, a games room and a guest room.', 2, { x0: -7, z0: -5, x1: 7, z1: 5 }, b, stairs);
}

function bungalow(): Plan {
  const b = new Builder();
  // a long house on one floor: a hall from the front door to the back, rooms either side
  const H = b.room('hall', 0, -1.5, -3.5, 1.5, 3.5), K = b.room('kitchen', 0, -8, -0.5, -1.5, 3.5), L = b.room('living', 0, 1.5, -0.5, 8, 3.5);
  const Lb = b.room('library', 0, -8, -3.5, -4.5, -0.5), Ba = b.room('bathroom', 0, -4.5, -3.5, -1.5, -0.5), Bd = b.room('bedroom', 0, 1.5, -3.5, 8, -0.5);
  b.door(0, -1.5, 1.5, 'z'); b.door(0, 1.5, 1.5, 'z'); b.door(0, -1.5, -2, 'z'); b.door(0, 1.5, -2, 'z'); b.door(0, -6.25, -0.5, 'x');
  b.wall(H, 's', 0.5, 'frontdoor', 1.2, 0.1, 2.1, 'out');
  b.wall(H, 'e', 0.92, 'coats', 0.7, 0.3, 1.7);
  b.wall(H, 'n', 0.5, 'sidetable', 0.6, 0.4, 0.8, 'maps');
  b.wall(K, 'w', 0.3, 'stove', 0.9, 0.7, 0.9, 'cook');
  b.wall(K, 'w', 0.7, 'cupboard', 1, 0.6, 1.9, 'recipes');
  b.wall(K, 'n', 0.6, 'fridge', 0.9, 0.7, 2, 'pantry');
  b.wall(K, 'n', 0.85, 'counter', 1.6, 0.65, 0.9);
  b.mid(K, 0.6, 0.6, 'table', 1.2, 0.9, 0.75, 's', 'eat');
  b.wall(L, 'n', 0.55, 'tv', 1.4, 0.45, 1.1, 'tv');
  b.mid(L, 0.55, 0.62, 'sofa', 2, 0.9, 0.8, 's', 'sofa');
  b.mid(L, 0.55, 0.62, 'rug', 3, 1.8, 0.02, 'n', undefined, false);
  b.wall(L, 'e', 0.3, 'corkboard', 1.1, 0.1, 0.9, 'reviews', 1);
  b.wall(L, 'e', 0.78, 'chalkboard', 1, 0.1, 0.8, 'menu', 1);
  b.wall(L, 's', 0.62, 'photowall', 1.2, 0.1, 0.8, 'photos', 1);
  b.wall(L, 'n', 0.13, 'trophies', 0.9, 0.1, 0.5, 'challenges', 1.3);
  b.wall(L, 'n', 0.92, 'plant', 0.5, 0.5, 1.1);
  b.wall(Lb, 'n', 0.3, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'n', 0.75, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'w', 0.6, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.mid(Lb, 0.65, 0.55, 'armchair', 0.9, 0.85, 0.9, 'n', 'read');
  b.wall(Ba, 'n', 0.4, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 'w', 0.7, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 's', 0.25, 'toilet', 0.45, 0.65, 0.75);
  b.wall(Bd, 'e', 0.5, 'bed', 1.6, 2.1, 0.55, 'sleep');
  b.wall(Bd, 'n', 0.4, 'desk', 1.2, 0.6, 0.75, 'chefbook');
  b.wall(Bd, 's', 0.2, 'wardrobe', 1.2, 0.6, 2, 'drawer');
  b.wall(Bd, 's', 0.45, 'easel', 0.7, 0.5, 1.4, 'decor');
  b.wall(Bd, 'n', 0.13, 'radio', 0.5, 0.4, 0.7, 'sound');
  return finish('bungalow', 'Bungalow', 'A long house all on one floor: a hall from front to back, with the kitchen, library and bathroom on one side and the living room and bedroom on the other.', 1, { x0: -8, z0: -3.5, x1: 8, z1: 3.5 }, b);
}

function loft(): Plan {
  const b = new Builder();
  // downstairs: the kitchen and the bathroom at the front, and a long living room right across the back
  const H = b.room('hall', 0, -1.5, 0, 1.5, 4.5), K = b.room('kitchen', 0, -6, 0, -1.5, 4.5), Ba = b.room('bathroom', 0, 1.5, 0, 6, 4.5), L = b.room('living', 0, -6, -4.5, 6, 0);
  // upstairs: the library, a games room, a guest room and a big bedroom
  const U = b.room('landing', 1, -1.5, -1.5, 1.5, 4.5), Bd = b.room('bedroom', 1, 1.5, -4.5, 6, 4.5), Lb = b.room('library', 1, -6, -4.5, -1.5, 0), G = b.room('games', 1, -6, 0, -1.5, 4.5), Gu = b.room('guest', 1, -1.5, -4.5, 1.5, -1.5);
  b.door(0, -1.5, 3.75, 'z'); b.door(0, 0.75, 0, 'x'); b.door(0, -3.75, 0, 'x'); b.door(0, 3.75, 0, 'x');
  b.door(1, -1.5, 4, 'z', 1); b.door(1, 1.5, 2.5, 'z'); b.door(1, 0.5, -1.5, 'x'); b.door(1, -1.5, -0.75, 'z');
  const stairs: Box = { x0: -1.5, z0: 0.25, x1: -0.4, z1: 3.25 };
  b.wall(H, 's', 0.5, 'frontdoor', 1.2, 0.1, 2.1, 'out');
  b.wall(H, 'e', 0.85, 'coats', 0.7, 0.3, 1.7);
  b.wall(H, 'e', 0.4, 'sidetable', 0.6, 0.4, 0.8, 'maps');
  b.wall(K, 'w', 0.3, 'stove', 0.9, 0.7, 0.9, 'cook');
  b.wall(K, 'w', 0.72, 'cupboard', 1, 0.6, 1.9, 'recipes');
  b.wall(K, 'n', 0.15, 'fridge', 0.9, 0.7, 2, 'pantry');
  b.wall(K, 'n', 0.8, 'counter', 1.6, 0.65, 0.9);
  b.mid(K, 0.55, 0.65, 'table', 1.2, 0.9, 0.75, 's', 'eat');
  b.wall(Ba, 'e', 0.5, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 's', 0.3, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 's', 0.7, 'toilet', 0.45, 0.65, 0.75);
  b.wall(L, 'n', 0.5, 'tv', 1.4, 0.45, 1.1, 'tv');
  b.mid(L, 0.5, 0.55, 'sofa', 2.2, 0.9, 0.8, 's', 'sofa');
  b.mid(L, 0.5, 0.55, 'rug', 3.4, 2, 0.02, 'n', undefined, false);
  b.wall(L, 'w', 0.5, 'corkboard', 1.1, 0.1, 0.9, 'reviews', 1);
  b.wall(L, 'e', 0.5, 'chalkboard', 1, 0.1, 0.8, 'menu', 1);
  b.wall(L, 'n', 0.2, 'photowall', 1.2, 0.1, 0.8, 'photos', 1);
  b.wall(L, 'n', 0.8, 'trophies', 1, 0.1, 0.5, 'challenges', 1.3);
  b.wall(L, 'n', 0.05, 'plant', 0.5, 0.5, 1.1);
  b.wall(L, 'n', 0.95, 'plant', 0.5, 0.5, 1.1);
  b.wall(U, 'e', 0.9, 'plant', 0.5, 0.5, 1.1);
  b.wall(Bd, 'e', 0.3, 'bed', 1.6, 2.1, 0.55, 'sleep');
  b.wall(Bd, 'n', 0.5, 'desk', 1.2, 0.6, 0.75, 'chefbook');
  b.wall(Bd, 's', 0.7, 'wardrobe', 1.2, 0.6, 2, 'drawer');
  b.wall(Bd, 's', 0.25, 'easel', 0.7, 0.5, 1.4, 'decor');
  b.wall(Bd, 'e', 0.85, 'radio', 0.5, 0.4, 0.7, 'sound');
  b.wall(Lb, 'n', 0.3, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'n', 0.75, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'w', 0.4, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.mid(Lb, 0.55, 0.6, 'armchair', 0.9, 0.85, 0.9, 'n', 'read');
  b.mid(Lb, 0.55, 0.6, 'rug', 2, 1.6, 0.02, 'n', undefined, false);
  b.wall(G, 'n', 0.3, 'trophies', 1, 0.1, 0.5, undefined, 1.3);
  b.wall(G, 'n', 0.75, 'arcade', 0.8, 0.7, 1.7);
  b.wall(G, 'w', 0.5, 'sofa', 2, 0.9, 0.8);
  b.mid(G, 0.55, 0.5, 'rug', 2, 1.4, 0.02, 'n', undefined, false);
  b.wall(Gu, 'n', 0.5, 'bed', 1.4, 2, 0.55);
  b.wall(Gu, 'w', 0.2, 'plant', 0.5, 0.5, 1.1);
  for (const fl of [0, 1]) b.put(fl ? U : H, 'stairs', (stairs.x0 + stairs.x1) / 2, (stairs.z0 + stairs.z1) / 2, stairs.x1 - stairs.x0, stairs.z1 - stairs.z0, 2.8, 0, fl ? 'down' : 'up', 0, true);
  return finish('loft', 'Loft house', 'Two floors: a long living room across the back, the kitchen and bathroom at the front; upstairs a big bedroom, the library, a games room and a guest room.', 2, { x0: -6, z0: -4.5, x1: 6, z1: 4.5 }, b, stairs);
}

function manor(): Plan {
  const b = new Builder();
  // a U round a little courtyard: the hall in the middle, set back, with a round staircase; a wing on each side
  const H = b.room('hall', 0, -2.5, -5, 2.5, 2.5), K = b.room('kitchen', 0, -8, -1, -2.5, 5), Lb = b.room('library', 0, -8, -5, -2.5, -1);
  const L = b.room('living', 0, 2.5, -5, 8, 1), G = b.room('games', 0, 2.5, 1, 8, 5);
  const U = b.room('landing', 1, -2.5, -5, 2.5, 2.5), Bd = b.room('bedroom', 1, 2.5, -5, 8, 5), Ba = b.room('bathroom', 1, -8, 0.5, -2.5, 5), Gu = b.room('guest', 1, -8, -5, -2.5, 0.5);
  b.door(0, -2.5, 1, 'z'); b.door(0, -2.5, -3, 'z'); b.door(0, 2.5, 0, 'z'); b.door(0, 5.25, 1, 'x');
  b.door(1, 2.5, -0.5, 'z'); b.door(1, -2.5, 1.5, 'z', 1.2); b.door(1, -2.5, -3, 'z');
  const round: RoundStairs = { x: 0, z: -1.75, r: 1.3, from: 0, turn: Math.PI * 1.5 };
  const stairs: Box = { x0: -1.3, z0: -3.05, x1: 1.3, z1: -0.45 };
  b.wall(H, 's', 0.5, 'frontdoor', 1.2, 0.1, 2.1, 'out');
  b.wall(H, 'e', 0.9, 'coats', 0.7, 0.3, 1.7);
  b.wall(H, 'e', 0.3, 'sidetable', 0.6, 0.4, 0.8, 'maps');
  b.wall(H, 'w', 0.05, 'plant', 0.5, 0.5, 1.1);
  b.wall(H, 'e', 0.05, 'plant', 0.5, 0.5, 1.1);
  b.wall(K, 'w', 0.3, 'stove', 0.9, 0.7, 0.9, 'cook');
  b.wall(K, 'w', 0.55, 'cupboard', 1, 0.6, 1.9, 'recipes');
  b.wall(K, 'n', 0.3, 'fridge', 0.9, 0.7, 2, 'pantry');
  b.wall(K, 'n', 0.7, 'counter', 1.8, 0.65, 0.9);
  b.wall(K, 'w', 0.1, 'counter', 0.8, 0.65, 0.9);
  b.mid(K, 0.62, 0.68, 'table', 2, 1, 0.75, 's', 'eat');
  b.wall(Lb, 'n', 0.28, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'n', 0.72, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'w', 0.5, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.mid(Lb, 0.6, 0.6, 'armchair', 0.9, 0.85, 0.9, 'n', 'read');
  b.mid(Lb, 0.6, 0.6, 'rug', 2.2, 1.6, 0.02, 'n', undefined, false);
  b.wall(L, 'e', 0.45, 'tv', 1.4, 0.45, 1.1, 'tv');
  b.mid(L, 0.42, 0.45, 'sofa', 2.2, 0.9, 0.8, 'w', 'sofa');
  b.mid(L, 0.5, 0.45, 'rug', 3, 2.4, 0.02, 'n', undefined, false);
  b.wall(L, 'n', 0.5, 'corkboard', 1.2, 0.1, 0.9, 'reviews', 1);
  b.wall(L, 's', 0.15, 'chalkboard', 1, 0.1, 0.8, 'menu', 1);
  b.wall(L, 'w', 0.3, 'photowall', 1.2, 0.1, 0.8, 'photos', 1);
  b.wall(G, 'e', 0.4, 'trophies', 1, 0.1, 0.5, 'challenges', 1.3);
  b.wall(G, 'n', 0.15, 'arcade', 0.8, 0.7, 1.7);
  b.wall(G, 'e', 0.85, 'radio', 0.5, 0.4, 0.7, 'sound');
  b.wall(G, 's', 0.5, 'sofa', 2, 0.9, 0.8);
  b.wall(U, 'e', 0.9, 'plant', 0.5, 0.5, 1.1);
  b.wall(U, 'w', 0.05, 'plant', 0.5, 0.5, 1.1);
  b.wall(Bd, 'e', 0.35, 'bed', 1.8, 2.1, 0.55, 'sleep');
  b.wall(Bd, 'n', 0.45, 'desk', 1.2, 0.6, 0.75, 'chefbook');
  b.wall(Bd, 's', 0.55, 'wardrobe', 1.4, 0.6, 2, 'drawer');
  b.mid(Bd, 0.3, 0.75, 'easel', 0.7, 0.5, 1.4, 'n', 'decor');
  b.wall(Ba, 'n', 0.5, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 'w', 0.5, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 's', 0.25, 'toilet', 0.45, 0.65, 0.75);
  b.wall(Gu, 'n', 0.5, 'bed', 1.4, 2, 0.55);
  b.wall(Gu, 'w', 0.8, 'plant', 0.5, 0.5, 1.1);
  for (const fl of [0, 1]) b.put(fl ? U : H, 'stairs', round.x, round.z, 2.6, 2.6, 2.8, 0, fl ? 'down' : 'up', 0, true);
  return finish('manor', 'Villa', 'A villa shaped like a U round a courtyard, with a round staircase in the hall. Kitchen, library, living room and games room downstairs; your bedroom, a bathroom and a guest room up the stairs.', 2,
    { x0: -8, z0: -5, x1: 8, z1: 5 }, b, stairs, {
      frontZ: 2.5, round,
      wings: [{ box: { x0: -8, z0: -5, x1: -2.5, z1: 5 }, floors: 2 }, { box: { x0: -2.5, z0: -5, x1: 2.5, z1: 2.5 }, floors: 2 }, { box: { x0: 2.5, z0: -5, x1: 8, z1: 5 }, floors: 2 }],
    });
}

function family(): Plan {
  const b = new Builder();
  // an L: two floors in front, and the big kitchen in a wing at the back on one floor
  const H = b.room('hall', 0, -2, 0, 2, 5), L = b.room('living', 0, -5, -5, 2, 0), Lb = b.room('library', 0, -5, 0, -2, 5);
  const G = b.room('games', 0, 2, 0, 5, 5, 'games', 'Playroom'), K = b.room('kitchen', 0, 2, -5, 11, 0, 'kitchen', 'Kitchen and dining room');
  const U = b.room('landing', 1, -2, 0, 2, 5), Kd = b.room('kids', 1, -5, -5, 0, 0), Bd = b.room('bedroom', 1, 0, -5, 5, 0), P = b.room('parents', 1, 2, 0, 5, 5), Ba = b.room('bathroom', 1, -5, 0, -2, 5);
  b.door(0, 1, 0, 'x'); b.door(0, -3.5, 0, 'x'); b.door(0, 2, 2.5, 'z'); b.door(0, 2, -2.5, 'z'); b.door(0, 3.5, 0, 'x', 1.2);
  b.door(1, -1, 0, 'x', 1); b.door(1, 1, 0, 'x', 1); b.door(1, 2, 2.5, 'z'); b.door(1, -2, 0.5, 'z', 1);
  const stairs: Box = { x0: -2, z0: 1, x1: -0.9, z1: 4 };
  b.wall(H, 's', 0.5, 'frontdoor', 1.2, 0.1, 2.1, 'out');
  b.wall(H, 'e', 0.85, 'coats', 0.7, 0.3, 1.7);
  b.wall(H, 'e', 0.2, 'sidetable', 0.6, 0.4, 0.8, 'maps');
  b.wall(L, 'n', 0.5, 'tv', 1.4, 0.45, 1.1, 'tv');
  b.mid(L, 0.5, 0.58, 'sofa', 2.4, 0.9, 0.8, 's', 'sofa');
  b.mid(L, 0.5, 0.58, 'rug', 3.4, 2, 0.02, 'n', undefined, false);
  b.wall(L, 'w', 0.5, 'corkboard', 1.1, 0.1, 0.9, 'reviews', 1);
  b.wall(L, 's', 0.4, 'photowall', 1.2, 0.1, 0.8, 'photos', 1);
  b.wall(L, 'n', 0.12, 'trophies', 0.9, 0.1, 0.5, 'challenges', 1.3);
  b.wall(L, 'n', 0.88, 'plant', 0.5, 0.5, 1.1);
  b.wall(Lb, 'w', 0.3, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'w', 0.72, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.mid(Lb, 0.6, 0.5, 'armchair', 0.9, 0.85, 0.9, 'w', 'read');
  b.wall(G, 'e', 0.3, 'arcade', 0.8, 0.7, 1.7);
  b.wall(G, 'e', 0.7, 'radio', 0.5, 0.4, 0.7, 'sound');
  b.wall(G, 's', 0.3, 'toybox', 0.9, 0.5, 0.5);
  b.mid(G, 0.45, 0.55, 'rug', 1.8, 1.6, 0.02, 'n', undefined, false);
  b.wall(K, 'n', 0.32, 'counter', 1.8, 0.65, 0.9);
  b.wall(K, 'n', 0.47, 'stove', 0.9, 0.7, 0.9, 'cook');
  b.wall(K, 'n', 0.6, 'cupboard', 1, 0.6, 1.9, 'recipes');
  b.wall(K, 'n', 0.73, 'fridge', 0.9, 0.7, 2, 'pantry');
  b.wall(K, 'e', 0.5, 'counter', 1.6, 0.65, 0.9);
  b.mid(K, 0.55, 0.66, 'table', 2.4, 1.1, 0.75, 's', 'eat');
  b.wall(K, 's', 0.8, 'chalkboard', 1, 0.1, 0.8, 'menu', 1);
  b.wall(U, 'e', 0.08, 'plant', 0.5, 0.5, 1.1);
  b.wall(Kd, 'n', 0.25, 'bunkbed', 1.0, 2.0, 1.7);
  b.wall(Kd, 's', 0.2, 'toybox', 0.9, 0.5, 0.5);
  b.wall(Kd, 'w', 0.75, 'wardrobe', 1.0, 0.55, 1.8);
  b.mid(Kd, 0.6, 0.45, 'rug', 1.8, 1.4, 0.02, 'n', undefined, false);
  b.wall(Bd, 'n', 0.6, 'bed', 1.4, 2.0, 0.55, 'sleep');
  b.wall(Bd, 'e', 0.5, 'desk', 1.2, 0.6, 0.75, 'chefbook');
  b.wall(Bd, 'w', 0.3, 'wardrobe', 1.0, 0.55, 1.8, 'drawer');
  b.wall(Bd, 's', 0.8, 'easel', 0.7, 0.5, 1.4, 'decor');
  b.wall(P, 'e', 0.5, 'bed', 1.8, 2.1, 0.55);
  b.wall(P, 's', 0.2, 'plant', 0.5, 0.5, 1.1);
  b.wall(Ba, 's', 0.5, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 'w', 0.4, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 'n', 0.3, 'toilet', 0.45, 0.65, 0.75);
  for (const fl of [0, 1]) b.put(fl ? U : H, 'stairs', (stairs.x0 + stairs.x1) / 2, (stairs.z0 + stairs.z1) / 2, stairs.x1 - stairs.x0, stairs.z1 - stairs.z0, 2.8, 0, fl ? 'down' : 'up', 0, true);
  return finish('family', 'Family house', 'A house shaped like an L, for a whole family: a big kitchen with a table for six, a living room, a library and a playroom; upstairs your bedroom, the kids’ room with a bunk bed, the parents’ room and the bathroom.', 2,
    { x0: -5, z0: -5, x1: 11, z1: 5 }, b, stairs, {
      wings: [{ box: { x0: -5, z0: -5, x1: 5, z1: 5 }, floors: 2 }, { box: { x0: 5, z0: -5, x1: 11, z1: 0 }, floors: 1 }],
    });
}

function flat(): Plan {
  const b = new Builder();
  // one floor of a block of flats: the front door opens off the corridor
  const H = b.room('hall', 0, -1.5, -1.5, 1.5, 4), Ba = b.room('bathroom', 0, -1.5, -4, 1.5, -1.5), K = b.room('kitchen', 0, -5.5, 1, -1.5, 4);
  const Bd = b.room('bedroom', 0, -5.5, -4, -1.5, 1), L = b.room('living', 0, 1.5, -1, 5.5, 4), Lb = b.room('library', 0, 1.5, -4, 5.5, -1, 'library', 'Reading room');
  b.door(0, 0, -1.5, 'x'); b.door(0, -1.5, 2.5, 'z', 1.2); b.door(0, -1.5, -0.25, 'z', 1.2); b.door(0, 1.5, 2.5, 'z'); b.door(0, 3.5, -1, 'x', 1.2);
  b.wall(H, 's', 0.5, 'frontdoor', 1.2, 0.1, 2.1, 'out');
  b.wall(H, 'e', 0.3, 'coats', 0.7, 0.3, 1.7);
  b.wall(H, 'e', 0.07, 'sidetable', 0.6, 0.4, 0.8, 'maps');
  b.wall(K, 'w', 0.5, 'stove', 0.9, 0.7, 0.9, 'cook');
  b.wall(K, 'n', 0.25, 'cupboard', 1, 0.6, 1.9, 'recipes');
  b.wall(K, 'n', 0.6, 'fridge', 0.9, 0.7, 2, 'pantry');
  b.wall(K, 's', 0.85, 'counter', 0.9, 0.65, 0.9);
  b.wall(K, 's', 0.32, 'table', 1, 0.7, 0.75, 'eat');
  b.wall(L, 'e', 0.5, 'tv', 1.4, 0.45, 1.1, 'tv');
  b.mid(L, 0.4, 0.5, 'sofa', 2, 0.9, 0.8, 'w', 'sofa');
  b.mid(L, 0.5, 0.5, 'rug', 2.6, 2, 0.02, 'n', undefined, false);
  b.wall(L, 'n', 0.15, 'corkboard', 1.1, 0.1, 0.9, 'reviews', 1);
  b.wall(L, 'n', 0.85, 'trophies', 0.9, 0.1, 0.5, 'challenges', 1.3);
  b.wall(L, 's', 0.3, 'chalkboard', 1, 0.1, 0.8, 'menu', 1);
  b.wall(L, 's', 0.75, 'photowall', 1.2, 0.1, 0.8, 'photos', 1);
  b.wall(L, 'e', 0.92, 'radio', 0.5, 0.4, 0.7, 'sound');
  b.wall(Lb, 'n', 0.3, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'n', 0.75, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.wall(Lb, 'e', 0.5, 'bookcase', 1.4, 0.45, 2.1, 'books');
  b.mid(Lb, 0.4, 0.55, 'armchair', 0.9, 0.85, 0.9, 'n', 'read');
  b.wall(Ba, 'n', 0.5, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 'w', 0.55, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 'e', 0.55, 'toilet', 0.45, 0.65, 0.75);
  b.wall(Bd, 'w', 0.45, 'bed', 1.6, 2.1, 0.55, 'sleep');
  b.wall(Bd, 's', 0.3, 'desk', 1.2, 0.6, 0.75, 'chefbook');
  b.wall(Bd, 'e', 0.25, 'wardrobe', 1.2, 0.6, 2, 'drawer');
  b.wall(Bd, 's', 0.78, 'easel', 0.7, 0.5, 1.4, 'decor');
  return finish('flat', 'Flat', 'A flat in a block of flats, all on one floor: kitchen, living room, a reading room, bedroom and bathroom. Higher up, you take the lift.', 1, { x0: -5.5, z0: -4, x1: 5.5, z1: 4 }, b);
}

export const PLANS: Record<PlanId, Plan> = {
  cottage: cottage(), bungalow: bungalow(), townhouse: townhouse(), loft: loft(), villa: villa(), manor: manor(), family: family(), flat: flat(),
};
const KINDS: PlanId[] = ['cottage', 'townhouse', 'villa', 'bungalow', 'loft', 'flat', 'family', 'manor'];

/** The same plan the other way round, left to right (a mirror image). The front door stays in the middle. */
export function mirrored(p: Plan): Plan {
  const box = (b: Box): Box => ({ x0: -b.x1, z0: b.z0, x1: -b.x0, z1: b.z1 });
  const pt = (q: P2): P2 => ({ x: -q.x, z: q.z });
  return {
    ...p, mirror: !p.mirror, bounds: box(p.bounds),
    rooms: p.rooms.map((r) => ({ ...r, x0: -r.x1, x1: -r.x0 })),
    doors: p.doors.map((d) => ({ ...d, x: -d.x })),
    furn: p.furn.map((f) => ({ ...f, x: -f.x, yaw: f.yaw ? -f.yaw : 0, flip: !f.flip })),
    walls: p.walls.map((w) => ({ ...w, x0: -w.x1, x1: -w.x0, ...(w.face === 'e' ? { face: 'w' as const } : w.face === 'w' ? { face: 'e' as const } : {}) })),
    inside: pt(p.inside),
    wings: p.wings.map((w) => ({ ...w, box: box(w.box) })),
    ...(p.walkBounds ? { walkBounds: box(p.walkBounds) } : {}),
    ...(p.balcony ? { balcony: { ...p.balcony, box: box(p.balcony.box), face: p.balcony.face === 'e' ? 'w' as const : p.balcony.face === 'w' ? 'e' as const : p.balcony.face } } : {}),
    ...(p.stairs ? { stairs: {
      box: box(p.stairs.box), bottom: pt(p.stairs.bottom), top: pt(p.stairs.top),
      ...(p.stairs.round ? { round: { ...p.stairs.round, x: -p.stairs.round.x, from: -p.stairs.round.from, turn: -p.stairs.round.turn } } : {}),
    } } : {}),
  };
}

const variants = new Map<string, Plan>();
/** Which kind of house a house in town is, and which way round (the same for everyone, every time). */
export function planFor(houseId: string): Plan {
  let h = (2166136261 ^ 3625) >>> 0;   // (this start spreads the kinds evenly over the houses in town)
  for (let i = 0; i < houseId.length; i++) h = Math.imul(h ^ houseId.charCodeAt(i), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
  const kind = KINDS[h % KINDS.length], flip = ((h >>> 7) & 1) === 1;
  // a flat is on one of the floors of its block (on the ground floor now and then; higher up, there's a lift)
  const level = kind === 'flat' ? (h >>> 9) % 5 : 0, storeys = Math.max(level + 1, 3 + ((h >>> 13) % 3));
  // some houses have a balcony upstairs, and flats higher up have one off the back
  const bal = kind === 'flat' ? level > 0 && ((h >>> 17) & 1) === 0 : PLANS[kind].floors > 1 && (h >>> 17) % 3 !== 0;
  const key = kind + (flip ? '-mirror' : '') + (kind === 'flat' ? `-${level}-${storeys}` : '') + (bal ? '-balcony' : '');
  let p = variants.get(key);
  if (!p) {
    p = flip ? mirrored(PLANS[kind]) : PLANS[kind];
    if (kind === 'flat') p = { ...p, flat: { level, storeys } };
    if (bal) p = withBalcony(p, (h >>> 19) & 1);
    variants.set(key, p);
  }
  return p;
}

/** How far a balcony sticks out, and how wide it is at most. */
const BAL_D = 1.8, BAL_W = 3.4;
/** The plan with a balcony off one of its rooms (`pick` chooses between rooms that could have one): out of the
 *  front of the house upstairs (over the front door, it keeps the rain off the doorstep), or off the back of a flat. It's a little room of its
 *  own with a railing round it, a door through the wall, a table and chairs and a box of flowers on the rail. */
export function withBalcony(p: Plan, pick = 0): Plan {
  const isFlat = p.id === 'flat', fl = isFlat ? 0 : 1, face: Side = isFlat ? 'n' : 's';
  type Cand = { room: Room; x0: number; x1: number; at: number; free: number };
  const cands: Cand[] = [];
  const DW = 1.2;
  for (const room of p.rooms) {
    if (room.floor !== fl || room.kind === 'hall' || room.kind === 'bathroom') continue;
    const at = face === 's' ? room.z1 : room.z0;
    const wall = p.walls.some((w) => w.floor === fl && w.outer && w.face === face && Math.abs(w.z0 - at) < 1e-6 && Math.min(w.x0, w.x1) < room.x1 && Math.max(w.x0, w.x1) > room.x0);
    if (!wall) continue;
    // keep clear of the room's corners (over the front door, it's a roof for the doorstep)
    const a = room.x0 + 0.5, b = room.x1 - 0.5;
    if (b - a < 2.4) continue;
    const w = Math.min(BAL_W, b - a);
    // the door goes where nothing stands against the wall inside (the balcony is centred on it, if it can be)
    const inside = p.furn.filter((f) => f.floor === fl && f.solid && f.room === room.id).map(footprint)
      .filter((q) => (face === 's' ? q.z1 > at - 1.1 : q.z0 < at + 1.1));
    let best: { door: number; mid: number; d: number } | null = null;
    for (let mid = a + w / 2; mid <= b - w / 2 + 1e-6; mid += 0.25) for (let dx = -w / 2 + 0.7; dx <= w / 2 - 0.7 + 1e-6; dx += 0.25) {
      const door = mid + dx;
      if (inside.some((q) => q.x0 < door + DW / 2 + 0.3 && q.x1 > door - DW / 2 - 0.3)) continue;
      const d = Math.abs(dx) + Math.abs(mid - (room.x0 + room.x1) / 2) * 0.5;
      if (!best || d < best.d) best = { door, mid, d };
    }
    if (!best) continue;
    const x0 = best.mid - w / 2, x1 = best.mid + w / 2;
    const box: Box = face === 's' ? { x0, z0: at, x1, z1: at + BAL_D } : { x0, z0: at - BAL_D, x1, z1: at };
    // nothing else upstairs out there (the other wing of a U, say)
    if (p.rooms.some((r) => r !== room && r.floor === fl && r.x0 < box.x1 && r.x1 > box.x0 && r.z0 < box.z1 && r.z1 > box.z0)) continue;
    cands.push({ room, x0, x1, at, free: best.door });
  }
  if (!cands.length) return p;
  cands.sort((u, v) => (v.x1 - v.x0) - (u.x1 - u.x0) || u.room.x0 - v.room.x0);
  const c = cands[pick % Math.min(2, cands.length)];
  const { x0, x1 } = c, cx = c.free;
  const out = face === 's' ? 1 : -1, zIn = c.at, zOut = c.at + out * BAL_D;
  const box: Box = { x0, z0: Math.min(zIn, zOut), x1, z1: Math.max(zIn, zOut) };
  const room: Room = { id: 'balcony', kind: 'balcony', name: 'Balcony', floor: fl, ...box };
  // a door through the wall: the wall it's in is cut in two
  const walls: Wall[] = [];
  for (const wl of p.walls) {
    const lo = Math.min(wl.x0, wl.x1), hi = Math.max(wl.x0, wl.x1);
    if (wl.floor === fl && wl.outer && wl.face === face && Math.abs(wl.z0 - zIn) < 1e-6 && Math.abs(wl.z1 - zIn) < 1e-6 && lo < cx - DW / 2 && hi > cx + DW / 2) {
      walls.push({ ...wl, x0: lo, x1: cx - DW / 2 }, { ...wl, x0: cx + DW / 2, x1: hi });
    } else walls.push(wl);
  }
  // the railing: along the outside edge and the two ends
  walls.push(
    { floor: fl, x0, z0: zOut, x1, z1: zOut, outer: true, face, low: true },
    { floor: fl, x0, z0: box.z0, x1: x0, z1: box.z1, outer: true, face: 'w', low: true },
    { floor: fl, x0: x1, z0: box.z0, x1, z1: box.z1, outer: true, face: 'e', low: true },
  );
  const yawOut = face === 's' ? 0 : Math.PI, yawIn = yawOut + Math.PI;
  const n = p.furn.length;
  // flowers on the rail, facing in: stand there to look at the view
  const furn: Furn[] = [...p.furn, { id: `flowerbox-${n}`, kind: 'flowerbox', floor: fl, room: 'balcony', x: (x0 + x1) / 2, z: zOut - out * 0.12, w: 1.2, d: 0.22, h: 0.25, yaw: yawIn, y: 0.95, spot: 'balcony', solid: false }];
  // a little table (with two chairs) at one end and a plant in a pot at the other, out of the door's way
  const ends = [x1 - 0.38, x0 + 0.3].filter((x) => Math.abs(x - cx) > DW / 2 + 0.75);
  if (ends[0] !== undefined) furn.push({ id: `bistro-${n + 1}`, kind: 'bistro', floor: fl, room: 'balcony', x: ends[0], z: (zIn + zOut) / 2, w: 0.5, d: 0.5, h: 0.72, yaw: yawIn, y: 0, solid: true });
  if (ends[1] !== undefined) furn.push({ id: `plant-${n + 2}`, kind: 'plant', floor: fl, room: 'balcony', x: ends[1], z: zIn + out * 0.32, w: 0.4, d: 0.4, h: 1, yaw: yawIn, y: 0, solid: true });
  const bounds: Box = { x0: Math.min(p.bounds.x0, box.x0), z0: Math.min(p.bounds.z0, box.z0), x1: Math.max(p.bounds.x1, box.x1), z1: Math.max(p.bounds.z1, box.z1) };
  return {
    ...p, rooms: [...p.rooms, room], walls, furn,
    doors: [...p.doors, { floor: fl, x: cx, z: zIn, along: 'x', w: DW }],
    balcony: { floor: fl, box, face },
    walkBounds: bounds,
  };
}

/** Walls are this thick. */
export const WALL_T = 0.14;

/** The parts of the house's outline with no room on this floor (outside the L or the U, or over a wing with one
 *  floor), as boxes, so you can't walk there. */
function voids(plan: Plan, fl: number): Box[] {
  const C = 0.25, B = plan.walkBounds ?? plan.bounds, rooms = plan.rooms.filter((r) => r.floor === fl), out: Box[] = [];
  for (let z = B.z0; z < B.z1 - 1e-6; z += C) {
    let start: number | null = null;
    for (let x = B.x0; x <= B.x1 + 1e-6; x += C) {
      const cx = x + C / 2, cz = z + C / 2;
      const empty = x < B.x1 - 1e-6 && !rooms.some((r) => cx > r.x0 && cx < r.x1 && cz > r.z0 && cz < r.z1);
      if (empty && start === null) start = x;
      if (!empty && start !== null) { out.push({ x0: start, z0: z, x1: x, z1: z + C }); start = null; }
    }
  }
  return out;
}

const floorCache = new WeakMap<Plan, WalkFloor[]>();
/** Walking on one floor of a house: walls and solid furniture are in the way. */
export function floorOf(plan: Plan, floor: number): WalkFloor {
  let fs = floorCache.get(plan);
  if (!fs) {
    fs = Array.from({ length: plan.floors }, (_, fl) => {
      const boxes: Box[] = [
        ...plan.walls.filter((w) => w.floor === fl).map((w) => ({ x0: Math.min(w.x0, w.x1) - WALL_T / 2, z0: Math.min(w.z0, w.z1) - WALL_T / 2, x1: Math.max(w.x0, w.x1) + WALL_T / 2, z1: Math.max(w.z0, w.z1) + WALL_T / 2 })),
        ...plan.furn.filter((f) => f.floor === fl && f.solid).map(footprint),
        ...voids(plan, fl),
      ];
      return makeFloor(plan.walkBounds ?? plan.bounds, boxes);
    });
    floorCache.set(plan, fs);
  }
  return fs[floor];
}

/** Where to stand to use a piece of furniture. */
export function standAt(plan: Plan, f: Furn): P2 {
  if (f.kind === 'stairs' && plan.stairs) return f.floor === 0 ? plan.stairs.bottom : plan.stairs.top;
  if (f.kind === 'frontdoor') return plan.inside;
  const n = frontOf(f);
  const reach = (WALL_THING.has(f.kind) ? 0 : f.d / 2) + 0.55;
  return floorOf(plan, f.floor).nearestWalkable({ x: f.x + n.x * reach, z: f.z + n.z * reach });
}

/** The furniture with a spot you're standing at (within reach), if any. */
export function spotAt(plan: Plan, floor: number, p: P2): Furn | null {
  let best: Furn | null = null, bd = 0.75;
  for (const f of plan.furn) {
    if (f.floor !== floor || !f.spot) continue;
    const s = standAt(plan, f), d = Math.hypot(s.x - p.x, s.z - p.z);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

/** The room you're in. */
export function roomAt(plan: Plan, floor: number, p: P2): Room | undefined {
  return plan.rooms.find((r) => r.floor === floor && p.x >= r.x0 && p.x <= r.x1 && p.z >= r.z0 && p.z <= r.z1);
}

/** The nearest piece of furniture with this spot on this floor (or any floor), for "walk to". */
export function findSpot(plan: Plan, spot: SpotId, floor: number): Furn | undefined {
  const all = plan.furn.filter((f) => f.spot === spot);
  return all.find((f) => f.floor === floor) ?? all[0];
}
