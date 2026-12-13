// Inside your house: its rooms, doors, stairs and furniture, to walk round as your chef. Houses come in five
// kinds (which one is yours depends on the house you chose in town): a one-floor cottage, a long bungalow, a town
// house with stairs up to the bedroom and the library, a loft house with a long living room across the back, and a
// big house with two floors and a room for everything. Half the houses have their plan the other way round (a mirror
// image), so the kitchen can be on the left or the right.
// Metres; x east, z south; the front door is in the middle of the south wall; floor 0 is the ground floor.

import { makeFloor, type Box, type P2, type WalkFloor } from './walkgrid';

export type PlanId = 'cottage' | 'bungalow' | 'townhouse' | 'loft' | 'villa';
export type RoomKind = 'hall' | 'landing' | 'kitchen' | 'living' | 'bedroom' | 'guest' | 'library' | 'bathroom' | 'games';
/** Things you can do: each piece of furniture with a spot has a button when you stand in front of it. */
export type SpotId =
  | 'out' | 'up' | 'down' | 'cook' | 'recipes' | 'pantry' | 'friends' | 'reviews' | 'menu' | 'photos' | 'challenges' | 'maps'
  | 'sleep' | 'chefbook' | 'decor' | 'sound' | 'books' | 'read' | 'mirror';
export type FurnKind =
  | 'frontdoor' | 'stairs' | 'stove' | 'cupboard' | 'fridge' | 'counter' | 'table' | 'sofa' | 'tv' | 'corkboard' | 'chalkboard'
  | 'photowall' | 'trophies' | 'sidetable' | 'bed' | 'desk' | 'easel' | 'radio' | 'bookcase' | 'armchair' | 'bath' | 'toilet'
  | 'basin' | 'plant' | 'coats' | 'wardrobe' | 'arcade' | 'rug';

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
export interface Wall { floor: number; x0: number; z0: number; x1: number; z1: number; outer: boolean }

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
  stairs?: { box: Box; bottom: P2; top: P2 };
}

const SPOT_LABEL: Record<SpotId, string> = {
  out: '🚗 Go out to your car', up: '⬆️ Go upstairs', down: '⬇️ Go downstairs', cook: '🍳 Cook something', recipes: '📕 Read the recipe book',
  pantry: '🧊 Open the fridge', friends: '🎮 Play with friends', reviews: '⭐ Read your reviews', menu: '✏️ Write a new menu',
  photos: '📸 Look at your photos', challenges: '🏆 Chef Challenges', maps: '📱 Slice Maps', sleep: '😴 Have a nap',
  chefbook: '📖 Your Chef’s book', decor: '🎨 Decorate your shop', sound: '📻 Radio: sound on or off', books: '📚 Your bookshelf',
  read: '🛋️ Sit and read', mirror: '🪞 Look in the mirror',
};
export const spotLabel = (s: SpotId) => SPOT_LABEL[s];

const ROOM_NAME: Record<RoomKind, string> = {
  hall: 'Hall', landing: 'Landing', kitchen: 'Kitchen', living: 'Living room', bedroom: 'Your bedroom', guest: 'Guest room',
  library: 'Library', bathroom: 'Bathroom', games: 'Games room',
};

type Side = 'n' | 's' | 'e' | 'w';
const YAW: Record<Side, number> = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };
const WALL_THING = new Set<FurnKind>(['corkboard', 'chalkboard', 'photowall', 'trophies']);

class Builder {
  rooms: Room[] = [];
  doors: Doorway[] = [];
  furn: Furn[] = [];
  private n = 0;
  room(kind: RoomKind, floor: number, x0: number, z0: number, x1: number, z1: number, id: string = kind) {
    const r: Room = { id: `${id}${floor ? '-up' : ''}`, kind, name: ROOM_NAME[kind], floor, x0, z0, x1, z1 };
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
/** Which way is "out of the front" of a piece of furniture. */
export const frontOf = (f: Furn): P2 => ({ x: Math.sin(f.yaw), z: Math.cos(f.yaw) });

/** Walls: every room's sides, shared sides once, with gaps for the doorways. */
function wallsOf(b: Builder, bounds: Box, floors: number, frontDoor: { x: number; w: number }): Wall[] {
  const out: Wall[] = [];
  const U = 0.25;
  for (let fl = 0; fl < floors; fl++) {
    const pieces = new Map<string, { o: 'x' | 'z'; c: number; a: number }>();
    for (const r of b.rooms.filter((q) => q.floor === fl)) {
      const add = (o: 'x' | 'z', c: number, a0: number, a1: number) => {
        for (let a = a0; a < a1 - 1e-6; a += U) pieces.set(`${o}:${c.toFixed(2)}:${a.toFixed(2)}`, { o, c, a });
      };
      add('x', r.z0, r.x0, r.x1); add('x', r.z1, r.x0, r.x1);
      add('z', r.x0, r.z0, r.z1); add('z', r.x1, r.z0, r.z1);
    }
    const gaps = b.doors.filter((d) => d.floor === fl).map((d) => ({ o: d.along, c: d.along === 'x' ? d.z : d.x, a0: (d.along === 'x' ? d.x : d.z) - d.w / 2, a1: (d.along === 'x' ? d.x : d.z) + d.w / 2 }));
    if (fl === 0) gaps.push({ o: 'x', c: bounds.z1, a0: frontDoor.x - frontDoor.w / 2, a1: frontDoor.x + frontDoor.w / 2 });
    const keep = [...pieces.values()].filter((p) => !gaps.some((g) => g.o === p.o && Math.abs(g.c - p.c) < 1e-6 && p.a >= g.a0 - 1e-6 && p.a + U <= g.a1 + 1e-6));
    // join the pieces back into runs
    keep.sort((p, q) => (p.o < q.o ? -1 : p.o > q.o ? 1 : p.c - q.c || p.a - q.a));
    let run: { o: 'x' | 'z'; c: number; a0: number; a1: number } | null = null;
    const flush = () => {
      if (!run) return;
      const outer = run.o === 'x' ? Math.abs(run.c - bounds.z0) < 1e-6 || Math.abs(run.c - bounds.z1) < 1e-6 : Math.abs(run.c - bounds.x0) < 1e-6 || Math.abs(run.c - bounds.x1) < 1e-6;
      out.push(run.o === 'x' ? { floor: fl, x0: run.a0, z0: run.c, x1: run.a1, z1: run.c, outer } : { floor: fl, x0: run.c, z0: run.a0, x1: run.c, z1: run.a1, outer });
      run = null;
    };
    for (const p of keep) {
      if (run && run.o === p.o && Math.abs(run.c - p.c) < 1e-6 && Math.abs(run.a1 - p.a) < 1e-6) run.a1 = p.a + U;
      else { flush(); run = { o: p.o, c: p.c, a0: p.a, a1: p.a + U }; }
    }
    flush();
  }
  return out;
}

function finish(id: PlanId, name: string, blurb: string, floors: number, bounds: Box, b: Builder, stairs?: Box): Plan {
  const walls = wallsOf(b, bounds, floors, { x: 0, w: 1.2 });
  const plan: Plan = { id, name, blurb, floors, bounds, rooms: b.rooms, doors: b.doors, furn: b.furn, walls, inside: { x: 0, z: bounds.z1 - 0.9 } };
  if (stairs) plan.stairs = { box: stairs, bottom: { x: (stairs.x0 + stairs.x1) / 2, z: stairs.z1 + 0.55 }, top: { x: (stairs.x0 + stairs.x1) / 2, z: stairs.z0 - 0.5 } };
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
  b.mid(K, 0.62, 0.62, 'table', 1.2, 0.9, 0.75, 's');
  b.wall(L, 'n', 0.55, 'tv', 1.4, 0.45, 1.1, 'friends');
  b.mid(L, 0.55, 0.62, 'sofa', 2, 0.9, 0.8, 'n');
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
  b.wall(Bd, 'w', 0.32, 'wardrobe', 1.2, 0.6, 2);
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
  b.wall(K, 'e', 0.3, 'table', 1.2, 0.8, 0.75);
  b.wall(L, 'e', 0.5, 'tv', 1.4, 0.45, 1.1, 'friends');
  b.mid(L, 0.4, 0.5, 'sofa', 2, 0.9, 0.8, 'e');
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
  b.wall(Bd, 's', 0.62, 'wardrobe', 1.2, 0.6, 2);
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
  b.mid(K, 0.55, 0.55, 'table', 2, 1, 0.75, 's');
  b.wall(L, 'e', 0.35, 'tv', 1.4, 0.45, 1.1, 'friends');
  b.mid(L, 0.5, 0.35, 'sofa', 2.2, 0.9, 0.8, 'e');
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
  b.wall(Bd, 's', 0.55, 'wardrobe', 1.4, 0.6, 2);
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
  b.mid(K, 0.6, 0.6, 'table', 1.2, 0.9, 0.75, 's');
  b.wall(L, 'n', 0.55, 'tv', 1.4, 0.45, 1.1, 'friends');
  b.mid(L, 0.55, 0.62, 'sofa', 2, 0.9, 0.8, 'n');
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
  b.wall(Bd, 's', 0.2, 'wardrobe', 1.2, 0.6, 2);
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
  b.mid(K, 0.55, 0.65, 'table', 1.2, 0.9, 0.75, 's');
  b.wall(Ba, 'e', 0.5, 'bath', 1.6, 0.75, 0.6);
  b.wall(Ba, 's', 0.3, 'basin', 0.6, 0.45, 0.85, 'mirror');
  b.wall(Ba, 's', 0.7, 'toilet', 0.45, 0.65, 0.75);
  b.wall(L, 'n', 0.5, 'tv', 1.4, 0.45, 1.1, 'friends');
  b.mid(L, 0.5, 0.55, 'sofa', 2.2, 0.9, 0.8, 'n');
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
  b.wall(Bd, 's', 0.7, 'wardrobe', 1.2, 0.6, 2);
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

export const PLANS: Record<PlanId, Plan> = { cottage: cottage(), bungalow: bungalow(), townhouse: townhouse(), loft: loft(), villa: villa() };
const KINDS: PlanId[] = ['cottage', 'townhouse', 'villa', 'bungalow', 'loft'];

/** The same plan the other way round, left to right (a mirror image). The front door stays in the middle. */
export function mirrored(p: Plan): Plan {
  const box = (b: Box): Box => ({ x0: -b.x1, z0: b.z0, x1: -b.x0, z1: b.z1 });
  const pt = (q: P2): P2 => ({ x: -q.x, z: q.z });
  return {
    ...p, mirror: !p.mirror, bounds: box(p.bounds),
    rooms: p.rooms.map((r) => ({ ...r, x0: -r.x1, x1: -r.x0 })),
    doors: p.doors.map((d) => ({ ...d, x: -d.x })),
    furn: p.furn.map((f) => ({ ...f, x: -f.x, yaw: f.yaw ? -f.yaw : 0, flip: !f.flip })),
    walls: p.walls.map((w) => ({ ...w, x0: -w.x1, x1: -w.x0 })),
    inside: pt(p.inside),
    ...(p.stairs ? { stairs: { box: box(p.stairs.box), bottom: pt(p.stairs.bottom), top: pt(p.stairs.top) } } : {}),
  };
}

const variants = new Map<string, Plan>();
/** Which kind of house a house in town is, and which way round (the same for everyone, every time). */
export function planFor(houseId: string): Plan {
  let h = 0;
  for (let i = 0; i < houseId.length; i++) h = (h * 31 + houseId.charCodeAt(i)) >>> 0;
  const kind = KINDS[h % KINDS.length], flip = ((h >>> 7) & 1) === 1;
  const key = kind + (flip ? '-mirror' : '');
  let p = variants.get(key);
  if (!p) { p = flip ? mirrored(PLANS[kind]) : PLANS[kind]; variants.set(key, p); }
  return p;
}

/** Walls are this thick. */
export const WALL_T = 0.14;

const floorCache = new WeakMap<Plan, WalkFloor[]>();
/** Walking on one floor of a house: walls and solid furniture are in the way. */
export function floorOf(plan: Plan, floor: number): WalkFloor {
  let fs = floorCache.get(plan);
  if (!fs) {
    fs = Array.from({ length: plan.floors }, (_, fl) => {
      const boxes: Box[] = [
        ...plan.walls.filter((w) => w.floor === fl).map((w) => ({ x0: Math.min(w.x0, w.x1) - WALL_T / 2, z0: Math.min(w.z0, w.z1) - WALL_T / 2, x1: Math.max(w.x0, w.x1) + WALL_T / 2, z1: Math.max(w.z0, w.z1) + WALL_T / 2 })),
        ...plan.furn.filter((f) => f.floor === fl && f.solid).map(footprint),
      ];
      return makeFloor(plan.bounds, boxes);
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
