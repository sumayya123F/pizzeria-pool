// The delivery town (game/drive.ts TOWN) in 3D, built to read as a real small town: asphalt streets with worn
// paint, crossings and stop lines, concrete pavements and kerbs, clapboard, brick and rendered houses with
// pitched roofs, two- to four-storey shop terraces with shop fronts and signs, a school, the pizzeria, street
// lamps, stop and street-name signs, hydrants, bins, parked cars on driveways and in car parks, and trees.
// Everything static is merged into a handful of meshes, one per surface (each tinted by vertex colour and
// textured with a small tiling canvas texture from textures.ts), so the whole town is a few draw calls.
//
// The layout comes from TOWN and is never changed here: buildings stand on their footprints, every block that is
// solid to the car is a raised pavement with a kerb at its edge, and nothing is placed on the roads or in the park.

import * as THREE from 'three';
import { BOOST_PADS, TOWN, type Block, type Facing, type House, type Rect, type Shop } from '../../../game/drive';
import type { DriveWeather } from '../driveView';
import { LabelAtlas, Merge, S, SHAPES, V, canvasTexture, fitText, hashStr, mix, rng, softDot, softRect } from './kit';
import { townTextures } from './textures';

/** Ground heights (m): the roads are at 0, the pavements a kerb higher, the lawns just above them. */
export const PAVE = 0.15;
export const LAWN = 0.17;
/** Width (m) of the pavement round a block of houses (the front gardens start behind it). */
const WALK = 1.7;

/** A building's footprint and height (m), for the camera to keep out of. */
export interface Wall { x0: number; z0: number; x1: number; z1: number; h: number }

export interface Town3D {
  group: THREE.Group;
  walls: Wall[];
  /** Street lamp heads (m), for the night's moving pool of real lights. */
  lamps: THREE.Vector3[];
  update(t: number, reduced: boolean): void;
}

// ----- a muted, natural palette -----
const SIDING = ['#ECE9E1', '#D3D7D5', '#B5BDAA', '#97A6AF', '#E2D6B0', '#C2B39A', '#A9B6C0', '#DCD2C2', '#8E9A8A'];
const RENDERS = ['#E7DECB', '#EFEAE0', '#D8C8AC', '#E0D0BC', '#CEC6B8', '#D9CDB9'];
const BRICKS = ['#FFFFFF', '#E6D3C8', '#CDB9AE', '#F0DCC2', '#D9C2B4'];
const ROOFS = ['#5A5D62', '#48494D', '#6B5A4D', '#545B66', '#8C5B48', '#66696B', '#4F4A46'];
const DOORS = ['#2E4A3C', '#26344D', '#6E2C25', '#1F2226', '#7A5638', '#5E6A70', '#8A6A3E', '#3F5A6B'];
const CARS = ['#A9ADB1', '#E3E3DE', '#202225', '#2B3A55', '#7E2622', '#5C6066', '#B8AA8E', '#2F4A3C', '#8C9298', '#3D4F66'];
const GREENS = ['#4C6B34', '#57773A', '#3F5E2E', '#667F42', '#4A6A3A', '#5E7A48', '#3B5530'];
const BLOOM = ['#C9727F', '#E2C25A', '#B9584C', '#E8E2D8', '#9C79A8'];
const TRIM = '#EFEDE6';
const CONCRETE = '#C9C5BC';
const METAL = '#3E4446';

/** The block corner lamps, as in the 2D map: one by each junction, on its north-east corner. */
export const LAMP_SPOTS = TOWN.nodes
  .map((n) => ({ x: n.x + TOWN.road / 2 + 2.5, y: n.y - TOWN.road / 2 - 2.5, nx: n.x, ny: n.y }))
  .filter((p) => p.x < TOWN.w && p.y > 0);

const facingVec = (f: Facing) => (f === 'n' ? { x: 0, z: -1 } : f === 's' ? { x: 0, z: 1 } : f === 'w' ? { x: -1, z: 0 } : { x: 1, z: 0 });

/** A local frame on a building: `along` runs across its front (the viewer's right), `out` away from the front wall. */
function frame(r: Rect, facing: Facing) {
  const f = facingVec(facing);
  const u = { x: f.z, z: -f.x };
  const cx = (r.x + r.w / 2) * S, cz = (r.y + r.h / 2) * S;
  const ns = facing === 'n' || facing === 's';
  const hf = ((ns ? r.w : r.h) * S) / 2, hd = ((ns ? r.h : r.w) * S) / 2;
  const P = (al: number, out: number, y: number) => V(cx + u.x * al + f.x * out, y, cz + u.z * al + f.z * out);
  const alongOf = (mx: number, my: number) => (mx * S - cx) * u.x + (my * S - cz) * u.z;
  return { f, u, cx, cz, hf, hd, P, alongOf, rot: Math.atan2(f.x, f.z) };
}
type Frame = ReturnType<typeof frame>;
type XZ = { x: number; z: number };

/** One wall of a building: Q(a, d, y) is `a` m to the viewer's right along it, `d` m out from it, at height y. */
interface Face { Q(a: number, d: number, y: number): THREE.Vector3; f: XZ; rot: number; half: number }
function face(cx: number, cz: number, f: XZ, dist: number, half: number): Face {
  const r = { x: f.z, z: -f.x };
  return { f, half, rot: Math.atan2(f.x, f.z), Q: (a, d, y) => V(cx + f.x * (dist + d) + r.x * a, y, cz + f.z * (dist + d) + r.z * a) };
}
const facesOf = (F: Frame) => ({
  front: face(F.cx, F.cz, F.f, F.hd, F.hf),
  back: face(F.cx, F.cz, { x: -F.f.x, z: -F.f.z }, F.hd, F.hf),
  right: face(F.cx, F.cz, F.u, F.hf, F.hd),
  left: face(F.cx, F.cz, { x: -F.u.x, z: -F.u.z }, F.hf, F.hd),
});

const SERIF = 'Georgia, "Times New Roman", "DejaVu Serif", "Noto Serif", serif';
const SANS = 'Nunito, "Helvetica Neue", Arial, sans-serif';
const CONDENSED = 'Anton, "Arial Narrow", Impact, sans-serif';
const SCRIPT = 'Caveat, "Brush Script MT", cursive';
/** How each kind of shop dresses its fascia: board colour, lettering, typeface; and its facade and awning. */
interface ShopLook { bg: string; fg: string; font: 'serif' | 'sans' | 'condensed' | 'script' | 'italic'; caps?: boolean; awning?: string[]; facade?: 'brick' | 'render'; wall?: string; floors?: number }
const SHOP_LOOKS: Record<string, ShopLook> = {
  Bakery: { bg: '#EFE5D0', fg: '#5A3A22', font: 'script', awning: ['#6B4A33', '#E9E0CC'], facade: 'render', wall: '#E4D7C1' },
  Books: { bg: '#1F3A2E', fg: '#E3D39E', font: 'serif', caps: true, facade: 'brick' },
  Gelato: { bg: '#F2E9E4', fg: '#A8485A', font: 'script', awning: ['#B86A78', '#F1EBE4'], facade: 'render', wall: '#E9DCCF' },
  Flowers: { bg: '#2F4A3A', fg: '#F1EBDD', font: 'script', awning: ['#3D5A45'], facade: 'brick' },
  Toys: { bg: '#25416B', fg: '#F0CF55', font: 'sans', facade: 'render', wall: '#D8CBB4' },
  Café: { bg: '#2A2622', fg: '#E8D8B8', font: 'italic', awning: ['#2F4034'], facade: 'brick' },
  Market: { bg: '#2F6B3E', fg: '#FFFFFF', font: 'sans', caps: true, awning: ['#2F6B3E', '#E9E6DA'], facade: 'render', wall: '#DCD5C6', floors: 1 },
  Barber: { bg: '#1D2A44', fg: '#FFFFFF', font: 'serif', caps: true, facade: 'brick' },
  Pets: { bg: '#E9E2D2', fg: '#2E4F6B', font: 'sans', facade: 'render', wall: '#C9D0C8' },
  Music: { bg: '#161616', fg: '#E2C46A', font: 'condensed', caps: true, facade: 'brick' },
  Bikes: { bg: '#A9452F', fg: '#FFFFFF', font: 'condensed', caps: true, facade: 'brick' },
  Deli: { bg: '#EFE6D2', fg: '#2D4A35', font: 'serif', caps: true, awning: ['#6B2630', '#E9E2D2'], facade: 'render', wall: '#E6DCC8' },
  Sweets: { bg: '#E7C9CE', fg: '#6A2A3A', font: 'script', awning: ['#C58A94', '#F3ECE6'], facade: 'render', wall: '#EADFD6' },
  Tailor: { bg: '#1B1B1B', fg: '#D9D2C2', font: 'italic', facade: 'brick' },
  Cinema: { bg: '#6E1C20', fg: '#F6E7B0', font: 'condensed', caps: true, facade: 'render', wall: '#D9CCB5', floors: 2 },
  Pharmacy: { bg: '#F6F6F2', fg: '#1F6B45', font: 'sans', facade: 'render', wall: '#E2E0D8' },
  Shoes: { bg: '#3B3F45', fg: '#FFFFFF', font: 'sans', caps: true, facade: 'brick' },
  Library: { bg: '#D8CFBE', fg: '#3A342C', font: 'serif', caps: true, facade: 'render', wall: '#D5CBB8', floors: 2 },
};

export function buildTown(weather: DriveWeather, lowPower: boolean): Town3D {
  const T = TOWN;
  const night = weather === 'night', rain = weather === 'rain';
  const group = new THREE.Group();
  const walls: Wall[] = [];
  const R = rng(T.seed);
  const tx = townTextures(lowPower ? 256 : 512, night);
  const q = lowPower ? 1 : 2;                 // sign atlas resolution

  // ----- one Merge per surface -----
  const plain = new Merge();                 // trims, frames, doors, poles, cars, furniture: flat colour
  const brick = new Merge(tx.scale.brick);
  const render = new Merge(tx.scale.render); // stucco, concrete, stone, gravel
  const siding = new Merge(tx.scale.siding);
  const roofs = new Merge(tx.scale.roof);
  const paving = new Merge(tx.scale.paving);
  const grass = new Merge(tx.scale.grass);
  const tarmac = new Merge(tx.scale.asphalt);
  const leaves = new Merge(tx.scale.leaves);
  const marks = new Merge(tx.scale.paint);   // road paint, worn
  const glass = new Merge(true);             // windows: sash (left half of the texture) and shop fronts (right half)
  const lit = new Merge();                   // lamp heads, porch lights (glow at night)
  const signs = new Merge(true);             // street signs, numbers (lit by the scene)
  const boards = new Merge(true);            // shop and pizzeria signs (lit from within at night)
  const shade = new Merge(true);             // soft baked shadows / contact darkening
  const grime = new Merge(true);             // tyre wear and patches on the asphalt
  const glow = new Merge(true);              // night: pools of light on the ground
  const atlas = new LabelAtlas(1024 * q);

  const DOT: [number, number, number, number] = [0, 0, 0.5, 1];
  const SQ: [number, number, number, number] = [0.5, 0, 1, 1];
  const SASH: [number, number, number, number] = [0, 0, 0.5, 1];
  const SHOPFRONT: [number, number, number, number] = [0.5, 0, 1, 1];
  const realShadows = !lowPower;
  const SUN = { x: 0.7, z: -0.45 };          // where the baked shadows fall (away from the sun)

  /** Soft shadow: a flat quad at y, footprint cx/cz ± hx/hz (m), nudged away from the sun by `lift` metres of height. */
  const shadowAt = (cx: number, cz: number, hx: number, hz: number, y: number, lift: number, round = false, rot = 0, into = shade) => {
    const k = realShadows ? 0 : 0.35;
    const ox = SUN.x * lift * k, oz = SUN.z * lift * k;
    const c = Math.cos(rot), s = Math.sin(rot);
    const pt = (a: number, b: number) => V(cx + ox + a * c + b * s, y, cz + oz - a * s + b * c);
    into.poly([pt(-hx, -hz), pt(hx, -hz), pt(hx, hz), pt(-hx, hz)], '#000000', V(cx, y - 1, cz), round ? DOT : SQ);
  };
  const glowAt = (x: number, z: number, r: number, y: number, color: string) => {
    glow.poly([V(x - r, y, z - r), V(x + r, y, z - r), V(x + r, y, z + r), V(x - r, y, z + r)], color, V(x, y - 1, z), DOT);
  };
  /** A flat rectangle (map units) of paint on the road. */
  const paint = (x: number, y: number, w: number, h: number, color: string, lift = 0.012) => {
    marks.add(SHAPES.flat, (x + w / 2) * S, lift, (y + h / 2) * S, w * S, 1, h * S, color);
  };
  /** A box on a wall: centred `a` along it, from d0 to d1 out from it, base y, w wide and h tall. */
  const fbox = (m: Merge, F: Face, a: number, d0: number, d1: number, y: number, w: number, h: number, color: string) => {
    const c = F.Q(a, (d0 + d1) / 2, 0);
    m.box(c.x, y, c.z, w, h, d1 - d0, color, F.rot);
  };
  /** A flat textured quad on a wall (glass, a sign), bottom at y0. */
  const fquad = (m: Merge, F: Face, a: number, d: number, y0: number, w: number, h: number, color: string, uv: [number, number, number, number]) => {
    const p = (x: number, y: number) => F.Q(a + x, d, y);
    m.poly([p(-w / 2, y0), p(w / 2, y0), p(w / 2, y0 + h), p(-w / 2, y0 + h)], color, F.Q(a, d - 1, y0 + h / 2), uv);
  };
  /** Window tints: by day small differences in the glass; at night some rooms lit, some not. */
  const pane = (k: number, lightChance = 0.45) => {
    const r = ((k * 2654435761) >>> 0) / 4294967296;
    if (!night) return r < 0.3 ? '#E4E9EC' : r < 0.6 ? '#FFFFFF' : '#D3DADF';
    return r < lightChance ? (r < lightChance * 0.4 ? '#FFFFFF' : '#FFE2BF') : r < lightChance + 0.08 ? '#6A6E86' : '#20262E';
  };

  /** A window with a frame, glass, a sill and (on brick) a stone lintel; optional shutters. */
  const win = (F: Face, a: number, sill: number, w: number, h: number, frameC: string, k: number, o: { lintel?: string; shutters?: string; noSill?: boolean } = {}) => {
    const fr = 0.07;
    fbox(plain, F, a, -0.02, 0.05, sill - fr, w + fr * 2, h + fr * 2, frameC);
    fquad(glass, F, a, 0.055, sill, w, h, pane(k), SASH);
    if (!o.noSill) fbox(plain, F, a, 0, 0.16, sill - fr - 0.07, w + 0.26, 0.07, o.lintel ?? frameC);
    if (o.lintel) fbox(plain, F, a, 0, 0.06, sill + h + fr, w + 0.3, 0.17, o.lintel);
    if (o.shutters) for (const s of [-1, 1]) fbox(plain, F, a + s * (w / 2 + fr + 0.24), 0, 0.05, sill, 0.42, h, o.shutters);
  };

  /** A sign facing `f`, bottom centre c (signs or boards). */
  const signQuad = (m: Merge, c: THREE.Vector3, f: XZ, w: number, h: number, uv: [number, number, number, number]) => {
    const r = { x: f.z, z: -f.x };
    const p = (a: number, b: number) => V(c.x + r.x * a, c.y + b, c.z + r.z * a);
    m.poly([p(-w / 2, 0), p(w / 2, 0), p(w / 2, h), p(-w / 2, h)], '#FFFFFF', V(c.x - f.x, c.y + h / 2, c.z - f.z), uv);
  };

  /** A roof plane: textured top `t` above the points, a soffit under them and fascia boards round the edges. */
  const slab = (pts: THREE.Vector3[], t: number, topC: string, edgeC: string, top: Merge = roofs, underC = '#8E8A82') => {
    const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
    if (n.y < 0) n.negate();
    const up = pts.map((p) => p.clone().setY(p.y + t));
    top.poly(up, topC, c.clone().addScaledVector(n, -1));
    plain.poly(pts, underC, c.clone().addScaledVector(n, 1));
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      plain.poly([pts[i], pts[j], up[j], up[i]], edgeC, c.clone().setY(c.y + t / 2));
    }
  };

  // ----- leafy shapes: lumpy spheres, so crowns and shrubs don't look like gems -----
  const blobs = [0, 1, 2, 3].map((k) => {
    const g = new THREE.IcosahedronGeometry(1, lowPower ? 1 : 2);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    const nr = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = 1 + 0.13 * Math.sin(x * 4.1 + k * 1.7) * Math.cos(z * 3.7 - k) + 0.08 * Math.sin(y * 5.3 + k * 2.3) - (y < -0.3 ? 0.12 * (-y - 0.3) : 0);
      p.setXYZ(i, x * d, y * d * (y < 0 ? 0.82 : 1), z * d);
      nr.setXYZ(i, x, y, z);
    }
    return g;
  });
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.5, 1, 7).translate(0, 0.5, 0);
  const coneGeo = new THREE.ConeGeometry(0.5, 1, 9).translate(0, 0.5, 0);

  const tree = (x: number, z: number, r: number, base: number, kind: 'leafy' | 'fruit' | 'pine' | 'street' = 'leafy') => {
    const g = GREENS[Math.floor(R() * GREENS.length)];
    if (kind === 'pine') {
      const h = r * 4.6;
      plain.add(trunkGeo, x, base, z, 0.28 + r * 0.04, h * 0.3, 0.28 + r * 0.04, '#4E3B2C');
      const dark = mix(g, '#1F2E1C', 0.5);
      const tiers = 6;
      for (let k = 0; k < tiers; k++) {
        const t = k / (tiers - 1), wd = r * (1.55 - t * 1.25) * (0.9 + R() * 0.2);
        leaves.add(coneGeo, x + (R() - 0.5) * 0.15, base + h * (0.14 + t * 0.62), z + (R() - 0.5) * 0.15, wd * 1.25, h * (0.3 - t * 0.1), wd * 1.25, mix(dark, '#4F6638', t * 0.25 + R() * 0.1), R() * 3, (R() - 0.5) * 0.12);
      }
      shadowAt(x, z, r * 1.1, r * 1.1, base + 0.012, h, true);
      return;
    }
    const th = kind === 'street' ? 2.4 + r * 0.3 : kind === 'fruit' ? 1.0 + r * 0.25 : 1.3 + r * 0.5;
    const tw = kind === 'fruit' ? 0.22 : 0.18 + r * 0.06;
    plain.add(trunkGeo, x, base, z, tw, th + r * 0.6, tw, '#5A4636');
    // a couple of limbs reaching into the crown
    for (let k = 0; k < 2; k++) {
      const a = R() * Math.PI * 2;
      plain.add(trunkGeo, x, base + th * 0.8, z, tw * 0.5, r * 0.9, tw * 0.5, '#5A4636', a, 0.6);
    }
    const n = kind === 'fruit' ? (lowPower ? 2 : 3) : lowPower ? 3 : 4 + Math.floor(R() * 2);
    const cy = base + th + r * 0.75;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + R(), d = k === 0 ? 0 : r * (0.35 + R() * 0.3);
      const s = r * (k === 0 ? 0.85 : 0.55 + R() * 0.25);
      const c = mix(g, k % 2 ? '#7E9150' : '#2F4527', 0.12 + R() * 0.18);
      leaves.geo(blobs[(k + Math.floor(R() * 4)) % 4], new THREE.Matrix4().compose(
        V(x + Math.cos(a) * d, cy + (k === 0 ? 0 : (R() - 0.3) * r * 0.6), z + Math.sin(a) * d),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)), V(s * 1.05, s * 0.9, s * 1.05)), c);
    }
    if (kind === 'fruit') for (let k = 0; k < 5; k++) {
      const a = R() * Math.PI * 2;
      plain.add(SHAPES.ico, x + Math.cos(a) * r * 0.82, cy - r * 0.2 + R() * r * 0.5, z + Math.sin(a) * r * 0.82, 0.08, 0.08, 0.08, k % 2 ? '#A8332A' : '#C9822E');
    }
    shadowAt(x, z, r * 1.1, r * 1.1, base + 0.012, th + r, true);
  };
  const bush = (x: number, z: number, s: number, base: number, color: string) => {
    leaves.geo(blobs[Math.floor(R() * 4)], new THREE.Matrix4().compose(V(x, base + s * 0.5, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, R() * 6, 0)), V(s, s * 0.7, s)), color);
  };

  // ----- signs in the atlas -----
  const fontOf = (f: ShopLook['font']) => (px: number) => f === 'serif' ? `700 ${px}px ${SERIF}` : f === 'italic' ? `italic 700 ${px}px ${SERIF}`
    : f === 'condensed' ? `400 ${px}px ${CONDENSED}` : f === 'script' ? `700 ${px}px ${SCRIPT}` : `800 ${px}px ${SANS}`;
  /** A painted fascia board: a thin inset line and the name, as large as fits. */
  const fascia = (text: string, w: number, h: number, L: ShopLook, extra?: (c: CanvasRenderingContext2D, w: number, h: number) => void) =>
    atlas.cell(w, h, (c) => {
      c.fillStyle = L.bg; c.fillRect(0, 0, w, h);
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,.08)'); g.addColorStop(1, 'rgba(0,0,0,.12)');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.strokeStyle = L.fg; c.globalAlpha = 0.55; c.lineWidth = Math.max(1, h * 0.03);
      c.strokeRect(h * 0.1, h * 0.1, w - h * 0.2, h - h * 0.2);
      c.globalAlpha = 1;
      extra?.(c, w, h);
      const s = L.caps ? text.toUpperCase() : text;
      c.fillStyle = L.fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      const big = L.font === 'script' ? 0.86 : L.font === 'condensed' ? 0.66 : 0.6;
      if (L.caps && L.font !== 'condensed') c.letterSpacing = `${Math.round(h * 0.05)}px`;
      fitText(c, s, w * 0.84, Math.floor(h * big), fontOf(L.font));
      c.fillText(s, w / 2, h * (L.font === 'script' ? 0.54 : 0.53));
      c.letterSpacing = '0px';
    });

  // ============================================================================================================
  // The ground: fields all round, the roads, the blocks

  const W = T.w * S, H = T.h * S;
  grass.add(SHAPES.flat, W / 2, -0.03, H / 2, 900, 1, 900, night ? '#9AA88E' : rain ? '#B4BCA4' : '#E8EADA');
  // a pavement and a grass verge round the outside of town, then a hedge
  for (const [x, z, w, d] of [[W / 2, -0.9, W + 3.6, 1.8], [W / 2, H + 0.9, W + 3.6, 1.8], [-0.9, H / 2, 1.8, H], [W + 0.9, H / 2, 1.8, H]]) {
    paving.box(x, -0.03, z, w, PAVE + 0.03, d, '#FFFFFF');
  }
  for (const [x, z, w, d] of [[W / 2, -4.3, W + 10, 1.1], [W / 2, H + 4.3, W + 10, 1.1], [-4.3, H / 2, 1.1, H + 8], [W + 4.3, H / 2, 1.1, H + 8]]) {
    leaves.box(x, -0.03, z, w, 1.3, d, '#5E7444');
  }
  // the hills far away, hazy in the fog
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2 + R() * 0.3, d = 330 + R() * 110, r = 70 + R() * 60;
    plain.add(SHAPES.ico1, W / 2 + Math.cos(a) * d, -r * 0.62, H / 2 + Math.sin(a) * d, r * 1.7, r * 0.9, r, mix('#5F7550', '#7A8A62', R()), R() * 3);
  }

  // ----- the asphalt: the whole town is a road surface; blocks stand on it -----
  tarmac.add(SHAPES.flat, W / 2, 0, H / 2, W, 1, H, '#FFFFFF');

  // ----- road paint: centre lines, crossings and stop lines at every junction -----
  const yellow = '#D8B54A', white = '#ECEBE4';
  const r2 = T.road / 2;
  const XW = 30;                              // a crossing's width along the road (map units)
  for (const e of T.edges) {
    const a = T.nodes[e.a], b = T.nodes[e.b];
    const lo = (e.horizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y)) + r2 + XW + 8;
    const hi = (e.horizontal ? Math.max(a.x, b.x) : Math.max(a.y, b.y)) - r2 - XW - 8;
    // a double line by the junctions, dashed in between
    const seg = (s0: number, s1: number, off: number) => (e.horizontal ? paint(s0, a.y + off - 0.6, s1 - s0, 1.2, yellow) : paint(a.x + off - 0.6, s0, 1.2, s1 - s0, yellow));
    for (const off of [-1.1, 1.1]) { seg(lo, lo + 60, off); seg(hi - 60, hi, off); }
    for (let s = lo + 75; s < hi - 75; s += 40) seg(s, Math.min(s + 14, hi - 75), 0);
    // storm drains and a manhole or two
    for (const t of [0.3, 0.72]) {
      const m = (e.horizontal ? a.x : a.y) + ((e.horizontal ? b.x - a.x : b.y - a.y)) * t;
      const side = (hashStr(`${e.id}${t}`) & 1 ? 1 : -1) * (r2 - 2.2);
      const [gx, gz] = e.horizontal ? [m * S, (a.y + side) * S] : [(a.x + side) * S, m * S];
      plain.box(gx, -0.004, gz, e.horizontal ? 0.9 : 0.42, 0.01, e.horizontal ? 0.42 : 0.9, '#2B2C2E');
      if (t < 0.5) {
        const mo = (hashStr(`${e.id}m`) & 1 ? 1 : -1) * T.lane * S * 0.9;
        plain.add(SHAPES.disc, e.horizontal ? m * S + 3 : a.x * S + mo, 0.004, e.horizontal ? a.y * S + mo : m * S + 3, 0.72, 1, 0.72, '#6A6A68');
        plain.add(SHAPES.disc, e.horizontal ? m * S + 3 : a.x * S + mo, 0.006, e.horizontal ? a.y * S + mo : m * S + 3, 0.56, 1, 0.56, '#555654');
      }
    }
    // tyre wear down each lane, and a few patches of newer asphalt
    for (const side of [-1, 1]) {
      const c = (e.horizontal ? a.y : a.x) + side * T.lane;
      const len = (hi - lo + XW * 2) * S, mid = ((lo + hi) / 2) * S;
      if (e.horizontal) shadowAt(mid, c * S, len / 2, 0.9, 0.004, 0, false, 0, grime);
      else shadowAt(c * S, mid, 0.9, len / 2, 0.004, 0, false, 0, grime);
    }
    if (hashStr(`p${e.id}`) % 3 === 0) {
      const t = 0.35 + (hashStr(`q${e.id}`) % 30) / 100, m = ((e.horizontal ? a.x + (b.x - a.x) * t : a.y + (b.y - a.y) * t)) * S;
      if (e.horizontal) shadowAt(m, a.y * S + T.lane * S * 0.6, 1.6, 1.3, 0.004, 0, false, 0, grime);
      else shadowAt(a.x * S - T.lane * S * 0.6, m, 1.3, 1.6, 0.004, 0, false, 0, grime);
    }
  }
  for (const n of T.nodes) {
    for (const { to } of n.adj) {
      const o = T.nodes[to];
      const dx = Math.sign(o.x - n.x), dy = Math.sign(o.y - n.y);
      // zebra crossing: bars along the traffic, across the whole road, just outside the junction
      const c0 = r2 + 4, c1 = c0 + XW - 6;
      for (let k = -r2 + 6; k < r2 - 6; k += 10) {
        if (dx) paint(n.x + dx * c0 - (dx < 0 ? c1 - c0 : 0), n.y + k, c1 - c0, 5.5, white);
        else paint(n.x + k, n.y + dy * c0 - (dy < 0 ? c1 - c0 : 0), 5.5, c1 - c0, white);
      }
      // the stop line across the lane coming in (traffic keeps right)
      const sl = r2 + XW + 2;
      if (dx) paint(n.x + dx * sl - (dx < 0 ? 4 : 0), dx > 0 ? n.y - r2 + 2 : n.y + 1, 4, r2 - 3, white);
      else paint(dy > 0 ? n.x + 1 : n.x - r2 + 2, n.y + dy * sl - (dy < 0 ? 4 : 0), r2 - 3, 4, white);
    }
  }
  // crossings in the middle of the shopping streets and outside the school
  for (const b of T.blocks) {
    if (b.kind !== 'shops' && b.kind !== 'school') continue;
    const x = b.x + b.w / 2 - 30;
    for (const y0 of [b.y - T.road, b.y + b.h]) for (let k = 6; k < T.road - 8; k += 10) paint(x, y0 + k, 60, 5.5, white);
  }

  // ----- blocks: a raised pavement with a kerb, then lawns, a plaza or a pitch -----
  const keepClear = new Map<string, [number, number][]>();
  const clear = (b: Block, side: Facing, a0: number, a1: number) => {
    const k = `${b.r},${b.c},${side}`;
    keepClear.set(k, [...(keepClear.get(k) ?? []), [Math.min(a0, a1), Math.max(a0, a1)]]);
  };
  const isClear = (b: Block, side: Facing, a: number, pad: number) => !(keepClear.get(`${b.r},${b.c},${side}`) ?? []).some(([a0, a1]) => a > a0 - pad && a < a1 + pad);

  for (const b of T.blocks) {
    if (b.kind === 'park') continue;
    const x = (b.x + b.w / 2) * S, z = (b.y + b.h / 2) * S, w = b.w * S, d = b.h * S;
    paving.box(x, 0, z, w, PAVE, d, rain ? '#C9CDD2' : '#FFFFFF');
    // the kerb stones along the edge
    for (const [kx, kz, kw, kd] of [[x, z - d / 2 + 0.12, w, 0.24], [x, z + d / 2 - 0.12, w, 0.24], [x - w / 2 + 0.12, z, 0.24, d - 0.48], [x + w / 2 - 0.12, z, 0.24, d - 0.48]]) {
      render.box(kx, 0, kz, kw, PAVE + 0.008, kd, rain ? '#B4B6B8' : '#D6D3CC');
    }
    if (b.kind === 'houses' || b.kind === 'orchard' || b.kind === 'field' || b.kind === 'school') {
      const inset = b.kind === 'school' ? 1.6 : WALK;
      grass.box(x, 0, z, w - inset * 2, LAWN, d - inset * 2, b.kind === 'field' ? '#F4F6E4' : b.kind === 'orchard' ? '#E6E8D2' : '#FFFFFF');
      shadowAt(x, z, w / 2 - inset + 0.15, d / 2 - inset + 0.15, PAVE + 0.004, 0, false, 0, grime);
    }
    if (b.kind === 'field') fieldBlock(b);
    if (b.kind === 'orchard') orchardBlock(b);
    if (b.kind === 'shops') shopBlock(b);
    if (b.kind === 'houses') {
      // back fences down the middle of the block, between the two gardens
      const ns = T.houses.find((h) => h.x >= b.x && h.x < b.x + b.w && h.y >= b.y && h.y < b.y + b.h);
      const along = !ns || ns.facing === 'n' || ns.facing === 's';
      if (along) plain.box(x, LAWN, z, w - WALK * 2 - 0.4, 1.7, 0.06, '#8C7F70');
      else plain.box(x, LAWN, z, 0.06, 1.7, d - WALK * 2 - 0.4, '#8C7F70');
    }
  }

  // ----- the buildings -----
  for (const h of T.houses) house(h);
  T.shops.forEach((s, k) => shop(s, k));
  pizzeria();
  school();
  park();

  // ----- trees: back gardens, the orchard, round the town -----
  const blockAt = (x: number, y: number) => T.blocks.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  for (const c of T.deco) {
    const b = blockAt(c.x, c.y);
    if (!b) { if (!lowPower || c.x % 3 !== 0) tree(c.x * S, c.y * S, c.r * S * 1.1, -0.03, R() < 0.4 ? 'pine' : 'leafy'); }
    else tree(c.x * S, c.y * S, c.r * S, LAWN, b.kind === 'orchard' ? 'fruit' : 'leafy');
  }
  for (const c of T.trees) tree(c.x * S, c.y * S, c.r * S, 0.02, 'leafy');
  // woods along the far edge of the fields
  if (!lowPower) for (let k = 0; k < 90; k++) {
    const a = R() * Math.PI * 2, d = 70 + R() * 60;
    tree(W / 2 + Math.cos(a) * d * 1.25, H / 2 + Math.sin(a) * d, 2.2 + R() * 1.6, -0.03, R() < 0.5 ? 'pine' : 'leafy');
  }

  // ----- street furniture -----
  const lamps: THREE.Vector3[] = [];
  streetFurniture();

  // ============================================================================================================
  // Meshes

  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, o: { order?: number; cast?: boolean; receive?: boolean } = {}) => {
    const m = new THREE.Mesh(geo, mat);
    m.matrixAutoUpdate = false;
    m.renderOrder = o.order ?? 0;
    m.receiveShadow = realShadows && (o.receive ?? true);
    m.castShadow = realShadows && !!o.cast;
    group.add(m);
    return m;
  };
  const lambert = (map: THREE.Texture | null, extra: THREE.MeshLambertMaterialParameters = {}) =>
    new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, map, ...extra });
  const wet = (map: THREE.Texture, shininess: number, extra: THREE.MeshPhongMaterialParameters = {}) =>
    new THREE.MeshPhongMaterial({ vertexColors: true, map, specular: '#4C5560', shininess, ...extra });

  // rain: the wet road and puddles mirror a grey sky (a tiny gradient cube map)
  const env = rain ? overcastEnv() : null;
  add(tarmac.build(), rain ? wet(tx.asphalt, 50, { color: '#B9BCC0', specular: '#8A939C', envMap: env, combine: THREE.MixOperation, reflectivity: 0.14 }) : lambert(tx.asphalt, { color: night ? '#E4E6EA' : '#FFFFFF' }));
  add(paving.build(), rain ? wet(tx.paving, 30, { color: '#B4B8BE' }) : lambert(tx.paving));
  add(grass.build(), lambert(tx.grass, { color: rain ? '#C9D2C0' : '#FFFFFF' }));
  add(render.build(), lambert(tx.render), { cast: true });
  add(brick.build(), lambert(tx.brick), { cast: true });
  add(siding.build(), lambert(tx.siding), { cast: true });
  add(roofs.build(), rain ? wet(tx.roof, 24, { specular: '#3A4048' }) : lambert(tx.roof), { cast: true });
  add(plain.build(), lambert(null), { cast: true });
  add(leaves.build(), new THREE.MeshLambertMaterial({ vertexColors: true, map: tx.leaves }), { cast: true });
  add(marks.build(), lambert(null, { alphaMap: tx.paint, alphaTest: 0.5, color: rain ? '#C4C7CA' : '#FFFFFF', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  add(glass.build(), night
    ? new THREE.MeshBasicMaterial({ vertexColors: true, map: tx.glass })
    : new THREE.MeshPhongMaterial({ vertexColors: true, map: tx.glass, specular: '#9AA4AC', shininess: 90, flatShading: true }));
  add(lit.build(), night ? new THREE.MeshBasicMaterial({ vertexColors: true }) : lambert(null));
  atlas.texture.needsUpdate = true;
  add(signs.build(), new THREE.MeshLambertMaterial({ map: atlas.texture, side: THREE.FrontSide, emissive: night ? '#2A2622' : '#000000', emissiveMap: night ? atlas.texture : null }));
  add(boards.build(), night ? new THREE.MeshBasicMaterial({ map: atlas.texture, color: '#E8DCC8' }) : new THREE.MeshLambertMaterial({ map: atlas.texture, emissive: '#262626', emissiveMap: atlas.texture }));
  const shadowTex = canvasTexture(128, 64, (c) => {
    const d = softDot(64).image as HTMLCanvasElement, r = softRect(64).image as HTMLCanvasElement;
    c.drawImage(d, 0, 0); c.drawImage(r, 64, 0);
  });
  const flatOverlay = (opacity: number, offset: number) => new THREE.MeshBasicMaterial({
    map: shadowTex, color: '#000000', transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: offset, polygonOffsetUnits: offset,
  });
  add(grime.build(), flatOverlay(rain ? 0.2 : 0.13, -1), { order: 1, receive: false });
  add(shade.build(), flatOverlay(realShadows ? (night ? 0.12 : 0.2) : night ? 0.18 : rain ? 0.2 : 0.32, -3), { order: 1, receive: false });
  if (night && !glow.empty) {
    add(glow.build(), new THREE.MeshBasicMaterial({
      map: softDot(64), vertexColors: true, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }), { order: 2, receive: false });
  }
  // the web fonts may arrive after the signs were painted: paint them again when they do
  if (typeof document !== 'undefined' && document.fonts?.load) {
    Promise.all(['400 40px Anton', '400 40px Caveat', '800 40px Nunito'].map((f) => document.fonts.load(f).catch(() => null)))
      .then(() => atlas.redraw()).catch(() => {});
  }

  if (rain) {
    // puddles by the kerbs
    const pud = new Merge();
    for (const e of T.edges) {
      if (R() < 0.35) continue;
      const a = T.nodes[e.a], b = T.nodes[e.b], t = 0.25 + R() * 0.5, side = R() < 0.5 ? -1 : 1;
      const x = (a.x + (b.x - a.x) * t) * S, z = (a.y + (b.y - a.y) * t) * S;
      const off = (T.road / 2 - 7) * S * side;
      pud.add(SHAPES.disc, e.horizontal ? x : x + off, 0.006, e.horizontal ? z + off : z, 2.8 + R() * 2.5, 1, 1.1 + R() * 0.8, '#FFFFFF', e.horizontal ? 0 : Math.PI / 2);
    }
    add(pud.build(), new THREE.MeshPhongMaterial({ color: '#2E343C', specular: '#C8D4E2', shininess: 140, envMap: env, combine: THREE.MixOperation, reflectivity: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  }

  // boost pads: painted chevrons along the lane
  const padTex = canvasTexture(128, 64, (c) => {
    c.fillStyle = '#2B6F7C'; c.fillRect(0, 0, 128, 64);
    c.fillStyle = '#E6F4F2';
    for (const x0 of [8, 72]) {
      c.beginPath(); c.moveTo(x0, 8); c.lineTo(x0 + 22, 8); c.lineTo(x0 + 46, 32); c.lineTo(x0 + 22, 56); c.lineTo(x0, 56); c.lineTo(x0 + 24, 32); c.closePath(); c.fill();
    }
    // worn
    for (let k = 0; k < 220; k++) { c.fillStyle = `rgba(40,44,46,${0.15 + Math.random() * 0.3})`; c.fillRect(Math.random() * 128, Math.random() * 64, 1 + Math.random() * 3, 1 + Math.random() * 2); }
  });
  padTex.wrapS = THREE.RepeatWrapping;
  const padMat = new THREE.MeshLambertMaterial({ map: padTex, emissive: '#1E5D68', emissiveIntensity: night ? 0.8 : 0.25, transparent: true, opacity: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (const p of BOOST_PADS) {
    const len = (p.horizontal ? p.w : p.h) * S, across = (p.horizontal ? p.h : p.w) * S;
    // two halves pointing opposite ways, one for each lane (traffic keeps right)
    for (const dir of [1, -1]) {
      const geo = new THREE.PlaneGeometry(len, across / 2 - 0.3).rotateX(-Math.PI / 2);
      const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 2.2) * dir);
      const m = new THREE.Mesh(geo, padMat);
      // lane on the driver's right: heading +x (dir 1) uses the +y half; heading +y uses the −x half
      const cx = (p.x + p.w / 2) * S, cz = (p.y + p.h / 2) * S, off = across / 4 * dir;
      if (p.horizontal) m.position.set(cx, 0.016, cz + off);
      else { m.rotation.y = Math.PI / 2; m.position.set(cx - off, 0.016, cz); }
      m.renderOrder = 1;
      m.receiveShadow = realShadows;
      group.add(m);
    }
  }

  // ducks on the pond, the school flag
  const ducks: THREE.Group[] = [];
  for (let k = 0; k < 2; k++) {
    const d = new THREE.Group();
    const dm = new Merge();
    dm.add(SHAPES.ico, 0, 0.1, 0, 0.24, 0.13, 0.15, k ? '#6B5A48' : '#7A6A55');
    dm.add(SHAPES.ico, 0.19, 0.26, 0, 0.08, 0.09, 0.08, k ? '#2E5A3A' : '#6B5A48');
    dm.add(SHAPES.cone6, 0.28, 0.25, 0, 0.05, 0.09, 0.05, '#C9A23A', 0, 0, -Math.PI / 2);
    d.add(new THREE.Mesh(dm.build(), lambert(null)));
    group.add(d);
    ducks.push(d);
  }
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9, 4, 1).translate(0.75, 0, 0), new THREE.MeshLambertMaterial({ color: '#2D4F8A', side: THREE.DoubleSide }));
  const S0 = T.school;
  flag.position.set((S0.x + S0.w + 50) * S, LAWN + 7.2, (S0.y + 20) * S);
  group.add(flag);
  const flagPos = (flag.geometry.getAttribute('position') as THREE.BufferAttribute);
  const flagX = Float32Array.from({ length: flagPos.count }, (_, i) => flagPos.getX(i));

  const pond = T.pond;
  const update = (t: number, reduced: boolean) => {
    ducks.forEach((d, k) => {
      const a = (reduced ? 1 : t * 0.2) + k * 2.6;
      d.position.set(pond.x * S + Math.cos(a) * 5.5, 0.05, pond.y * S + Math.sin(a) * 3);
      d.rotation.y = -a + Math.PI;
      d.position.y = 0.05 + (reduced ? 0 : Math.sin(t * 3 + k) * 0.015);
    });
    if (!reduced) {
      padTex.offset.x = -(t * 1.4) % 1;
      for (let i = 0; i < flagPos.count; i++) flagPos.setZ(i, Math.sin(t * 5 - flagX[i] * 2.4) * 0.1 * (flagX[i] / 1.5));
      flagPos.needsUpdate = true;
    }
  };
  update(0, true);
  group.traverse((o) => { o.matrixAutoUpdate = o === flag || ducks.includes(o as THREE.Group); o.updateMatrix(); });
  // the textures are owned by the materials now (disposeTree frees them); keep the shared shapes' geometry too
  for (const g of [...blobs, trunkGeo, coneGeo]) g.dispose();

  return { group, walls, lamps, update };

  // ============================================================================================================
  // Houses

  function house(h: House) {
    const F = frame(h, h.facing);
    const { P, hf, hd, rot } = F;
    const fc = facesOf(F);
    const hs = hashStr(h.id);
    const pick = <X,>(xs: X[], shift: number) => xs[(hs >>> shift) % xs.length];
    const floors = hs % 5 < 2 ? 1 : 2;
    const fl = LAWN + 0.45;                               // ground floor level, up a couple of steps
    const storey = 2.8;
    const yb = fl + storey * floors + 0.2;
    const mk = (hs >>> 3) % 10;
    const kind = mk < 6 ? 'siding' : mk < 8 ? 'brick' : 'render';
    const wallM = kind === 'siding' ? siding : kind === 'brick' ? brick : render;
    const wallC = kind === 'siding' ? pick(SIDING, 5) : kind === 'brick' ? pick(BRICKS, 5) : pick(RENDERS, 5);
    const dark = kind === 'siding' && (hs >>> 7) % 4 === 0;
    const trim = dark ? '#3B4042' : TRIM;
    const roofC = mix(pick(ROOFS, 9), h.color, 0.08);
    const roofType = (['side', 'side', 'front', 'hip', 'side', 'hip'] as const)[(hs >>> 11) % 6];
    const k0 = hs;

    // foundation and walls
    render.box(F.cx, LAWN - 0.05, F.cz, hf * 2 + 0.08, fl - LAWN + 0.05, hd * 2 + 0.08, '#B3ADA2', rot);
    wallM.box(F.cx, fl, F.cz, hf * 2, yb - fl, hd * 2, wallC, rot);
    if (kind === 'siding') for (const [a, o] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const c = P(a * (hf - 0.05), o * (hd - 0.05), 0);
      plain.box(c.x, fl, c.z, 0.16, yb - fl, 0.16, trim, rot);
    }
    if (floors === 2 && kind !== 'brick') fbox(plain, fc.front, 0, 0, 0.04, fl + storey - 0.08, hf * 2, 0.12, trim);

    // ----- the roof -----
    const o = 0.45, t = 0.14;
    const ridgeAlong = roofType !== 'front';
    const ha = ridgeAlong ? hf : hd, hb = ridgeAlong ? hd : hf;
    const pitch = roofType === 'front' ? 0.62 : roofType === 'hip' ? 0.6 : 0.72 + ((hs >>> 13) % 3) * 0.08;
    const rise = hb * pitch;
    const ye = yb - rise * (o / hb), yr = yb + rise;
    const A = ridgeAlong ? F.u : F.f, B = ridgeAlong ? F.f : F.u;
    const G = (a: number, b: number, y: number) => V(F.cx + A.x * a + B.x * b, y, F.cz + A.z * a + B.z * b);
    if (roofType === 'hip') {
      const r = Math.max(0, ha - hb);
      for (const s of [1, -1]) {
        slab([G(-ha - o, s * (hb + o), ye), G(ha + o, s * (hb + o), ye), G(r, 0, yr), G(-r, 0, yr)], t, roofC, trim);
        slab([G(s * (ha + o), -hb - o, ye), G(s * (ha + o), hb + o, ye), G(s * r, 0, yr)], t, roofC, trim);
      }
    } else {
      const og = 0.3;
      for (const s of [1, -1]) slab([G(-ha - og, s * (hb + o), ye), G(ha + og, s * (hb + o), ye), G(ha + og, 0, yr), G(-ha - og, 0, yr)], t, roofC, trim);
      for (const s of [1, -1]) wallM.poly([G(s * ha, -hb, yb), G(s * ha, hb, yb), G(s * ha, 0, yr)], wallC, G(0, 0, yb));
      if (roofType === 'front') {
        // a small window up in the front gable
        const g = fc.front;
        win(g, 0, yb + rise * 0.18, 0.8, 0.8, trim, k0 + 9, { noSill: true });
      }
    }
    // a chimney on the back slope
    {
      const ca = (hs & 1 ? 1 : -1) * Math.max(0.6, ha - 1.1), cb = -hb * 0.4;
      const c = G(ca, cb, 0);
      brick.box(c.x, yb - 0.5, c.z, 0.62, yr - yb + 1.3, 0.62, kind === 'brick' ? wallC : '#E9D6CA', rot);
      plain.box(c.x, yr + 0.8, c.z, 0.78, 0.1, 0.78, '#77736C', rot);
      for (const s of [-0.13, 0.13]) plain.add(SHAPES.cyl8, c.x + s * Math.cos(rot), yr + 0.9, c.z - s * Math.sin(rot), 0.16, 0.28, 0.16, '#9B5E45');
    }
    walls.push(aabb(h, yr + t + 0.6));

    // ----- front door: steps, frame, a little canopy, a light -----
    const da = Math.max(-hf + 1, Math.min(hf - 1, F.alongOf(h.door.x, h.door.y)));
    const fr = fc.front;
    for (let s = 0; s < 3; s++) fbox(render, fr, da, 0, 1.0 - s * 0.3, LAWN, 1.7 - s * 0.1, (fl - LAWN) * (s + 1) / 3, CONCRETE);
    fbox(plain, fr, da, -0.02, 0.07, fl, 1.32, 2.36, trim);
    fbox(plain, fr, da, 0, 0.09, fl, 1.0, 2.16, pick(DOORS, 15));
    fquad(glass, fr, da, 0.095, fl + 1.5, 0.5, 0.45, pane(k0 + 1), SASH);
    fbox(plain, fr, da, 0, 1.15, fl + 2.5, 2.0, 0.12, trim);
    for (const s of [-1, 1]) fbox(plain, fr, da + s * 0.92, 1.0, 1.1, LAWN + 0.05, 0.1, fl + 2.5 - LAWN - 0.05, trim);
    { const c = fr.Q(da + 0.8, 0.06, 0); lit.box(c.x, fl + 1.75, c.z, 0.16, 0.24, 0.12, night ? '#FFE3B0' : '#E8E2D2', rot); }
    if (night) { const g = fr.Q(da, 1.8, 0); glowAt(g.x, g.z, 2.4, LAWN + 0.02, '#FFC07A'); }

    // ----- windows -----
    const lintel = kind === 'brick' ? '#D9D2C2' : undefined;
    const shutters = kind !== 'brick' && (hs >>> 17) % 3 === 0 ? pick(['#2F3B33', '#2B3340', '#4A3A30', '#55606A'], 19) : undefined;
    let k = k0;
    const groundSpots = [da - 2.1, da + 2.1, da - 4.3, da + 4.3].filter((a) => Math.abs(a) < hf - 0.95);
    for (const a of groundSpots) win(fr, a, fl + 0.8, 1.25, 1.45, trim, k++, { lintel, shutters });
    if (floors === 2) {
      const n = Math.max(2, Math.floor((hf * 2) / 2.6));
      for (let i = 0; i < n; i++) win(fr, -hf + (i + 0.5) * ((hf * 2) / n), fl + storey + 0.75, 1.15, 1.35, trim, k++, { lintel, shutters });
    }
    for (const side of [fc.left, fc.right, fc.back]) {
      const n = side === fc.back ? 2 : 1;
      for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
        const a = n === 1 ? (side.half > 3.5 ? -0.8 : 0) : (i ? 1 : -1) * side.half * 0.45;
        win(side, a, fl + f * storey + 0.8, 1.1, 1.3, trim, k++, { lintel });
      }
    }
    // downpipes at the front corners
    for (const s of [-1, 1]) fbox(plain, fr, s * (hf - 0.12), 0.05, 0.15, LAWN, 0.09, ye - LAWN, dark ? '#2E3133' : '#E4E2DC');
    // shrubs along the front
    for (const a of [da - 1.6, da + 1.6, da - 3.4, da + 3.4]) {
      if (Math.abs(a) > hf - 0.4) continue;
      const c = fr.Q(a, 0.5, 0);
      bush(c.x, c.z, 0.45 + R() * 0.2, LAWN, R() < 0.25 ? pick(BLOOM, 21) : mix(pick(GREENS, 23), '#2C3F24', 0.2));
    }

    // ----- the garden: a path, a driveway with the car, a hedge or fence by the pavement, the number -----
    const kerbOut = hd + 3.4, walkIn = kerbOut - WALK;
    const pc = P(da, (1.0 + hd + walkIn) / 2, 0);
    paving.box(pc.x, LAWN, pc.z, 1.2, 0.012, walkIn - hd - 1.0, '#F2F0EA', rot);
    const lot = [F.alongOf(h.lot.x, h.lot.y), F.alongOf(h.lot.x + h.lot.w, h.lot.y + h.lot.h)];
    const lo = Math.min(...lot) + 0.6, hi = Math.max(...lot) - 0.6;
    const gaps: [number, number][] = [[da - 0.65, da + 0.65]];
    const b = T.blocks.find((q) => h.x >= q.x && h.x < q.x + q.w && h.y >= q.y && h.y < q.y + q.h)!;
    const left = -hf - lo, right = hi - hf;
    const dSide = right >= left ? 1 : -1;
    const dA = dSide * (hf + 0.5 + 1.5);
    // the driveway's position along the block side (map units from the block's corner), kept off the corners
    const along0 = (pt: THREE.Vector3) => (h.facing === 'n' || h.facing === 's') ? pt.x / S - b.x : pt.z / S - b.y;
    const dEnd = [along0(P(dA - 1.6, 0, 0)), along0(P(dA + 1.6, 0, 0))];
    const driveway = Math.max(left, right) > 3.6 && Math.min(...dEnd) > 48 && Math.max(...dEnd) < (h.facing === 'n' || h.facing === 's' ? b.w : b.h) - 48;
    if (driveway) {
      const len = walkIn + hd - 1.2, c = P(dA, walkIn - len / 2, 0);
      tarmac.box(c.x, LAWN - 0.01, c.z, 3.0, 0.016, len, '#D6D6D2', rot);
      gaps.push([dA - 1.55, dA + 1.55]);
      const cc = P(dA, walkIn - 2.9, 0);
      sedan(cc.x, cc.z, rot + ((hs >>> 4) & 1 ? Math.PI : 0), pick(CARS, 25), LAWN + 0.005);
      clear(b, h.facing, Math.min(...dEnd), Math.max(...dEnd));
    }
    clear(b, h.facing, along0(P(da - 1, 0, 0)), along0(P(da + 1, 0, 0)));
    const edge = (hs >>> 22) % 10;
    gardenEdge(F, lo, hi, walkIn - 0.25, gaps, edge < 4 ? 'hedge' : edge < 6 ? 'wall' : edge < 9 ? 'picket' : 'none', kind === 'brick' ? wallC : '#FFFFFF');
    // the house number on a post by the gate
    const sp = P(da + 1.05, walkIn - 0.25, 0);
    plain.box(sp.x, LAWN, sp.z, 0.1, 1.15, 0.1, '#3A3633', rot);
    const uv = atlas.cell(80 * q, 56 * q, (c, w, hh) => {
      c.fillStyle = '#F4F1EA'; c.fillRect(0, 0, w, hh);
      c.strokeStyle = '#2B2A28'; c.lineWidth = hh * 0.06; c.strokeRect(hh * 0.08, hh * 0.08, w - hh * 0.16, hh - hh * 0.16);
      c.fillStyle = '#1F1E1C'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, String(h.num), w * 0.8, Math.floor(hh * 0.7), (p) => `700 ${p}px ${SERIF}`);
      c.fillText(String(h.num), w / 2, hh * 0.55);
    });
    const bp = P(da + 1.05, walkIn - 0.25 + 0.06, 0);
    plain.box(bp.x, LAWN + 0.78, bp.z, 0.66, 0.46, 0.05, '#2B2A28', rot);
    signQuad(signs, P(da + 1.05, walkIn - 0.25 + 0.09, LAWN + 0.8), F.f, 0.62, 0.42, uv);
    shadowAt(F.cx, F.cz, hf + 0.35, hd + 0.35, LAWN + 0.012, yb - LAWN + rise * 0.5, false, rot);
  }

  function gardenEdge(F: Frame, lo: number, hi: number, out: number, gaps: [number, number][], style: 'hedge' | 'wall' | 'picket' | 'none', brickC: string) {
    if (style === 'none') return;
    const segs: [number, number][] = [];
    let a = lo;
    for (const [g0, g1] of [...gaps].sort((p, q2) => p[0] - q2[0])) { if (g0 > a) segs.push([a, Math.min(g0, hi)]); a = Math.max(a, g1); }
    if (a < hi) segs.push([a, hi]);
    for (const [s0, s1] of segs) {
      const len = s1 - s0;
      if (len < 0.4) continue;
      const mid = F.P((s0 + s1) / 2, out, 0);
      if (style === 'hedge') {
        leaves.box(mid.x, LAWN, mid.z, len, 0.95 + (hashStr(`${s0}`) % 3) * 0.1, 0.7, mix('#4F6B39', '#3C5530', R()), F.rot);
      } else if (style === 'wall') {
        brick.box(mid.x, LAWN, mid.z, len, 0.62, 0.28, brickC, F.rot);
        render.box(mid.x, LAWN + 0.62, mid.z, len + 0.04, 0.07, 0.34, '#CFCAC0', F.rot);
      } else {
        for (const y of [0.3, 0.75]) plain.box(mid.x, LAWN + y, mid.z, len, 0.07, 0.04, TRIM, F.rot);
        const n = Math.max(1, Math.round(len / 0.32));
        for (let i = 0; i <= n; i++) { const p = F.P(s0 + (len * i) / n, out + 0.03, 0); plain.box(p.x, LAWN, p.z, 0.08, 0.95, 0.025, TRIM, F.rot); }
      }
    }
  }

  // ============================================================================================================
  // Shops

  function shop(s: Shop, k: number) {
    const F = frame(s, s.facing);
    const { hf, hd, rot } = F;
    const fc = facesOf(F);
    const hs = hashStr(s.name + k);
    const L: ShopLook = SHOP_LOOKS[s.kind] ?? { bg: '#2B2B2B', fg: '#F2EDE2', font: 'serif', caps: true, facade: hs & 1 ? 'brick' : 'render' };
    const floors = L.floors ?? 2 + ((hs >>> 3) % 5 < 2 ? 0 : (hs >>> 3) % 5 < 4 ? 1 : 2);
    const base = PAVE;
    const g0 = s.kind === 'Market' ? 5.2 : 4.3;              // the shop floor is tall
    const up = s.kind === 'Cinema' ? 4.2 : 3.1;
    const top = base + g0 + up * (floors - 1);
    const wallM = L.facade === 'brick' ? brick : render;
    const wallC = L.wall ?? (L.facade === 'brick' ? BRICKS[(hs >>> 5) % BRICKS.length] : RENDERS[(hs >>> 5) % RENDERS.length]);
    const stone = '#D8D1C2';
    const frameC = L.facade === 'brick' ? '#EDE9E0' : '#3A3B3C';
    wallM.box(F.cx, base, F.cz, hf * 2, top - base, hd * 2, wallC, rot);
    // cornice and parapet, the flat roof behind it, things on the roof
    const fr = fc.front;
    fbox(render, fr, 0, -0.1, 0.32, top, hf * 2 + 0.2, 0.32, stone);
    render.box(F.cx, top, F.cz, hf * 2 - 0.1, 0.05, hd * 2 - 0.1, '#6E6E6C', rot);
    for (const side of [fc.front, fc.back, fc.left, fc.right]) fbox(wallM, side, 0, -0.25, 0, top + 0.32, side.half * 2, 0.55, wallC);
    fbox(render, fr, 0, -0.27, 0.05, top + 0.87, hf * 2 + 0.06, 0.08, stone);
    {
      const r = rng(hs);
      const c1 = F.P(-hf * 0.4 + r() * hf * 0.6, -hd * 0.3, 0);
      plain.box(c1.x, top, c1.z, 1.3, 0.9, 1.0, '#A9ACAD', rot);
      plain.box(c1.x, top + 0.9, c1.z, 1.1, 0.06, 0.8, '#8E9192', rot);
      if (r() < 0.6) { const c2 = F.P(hf * 0.5, -hd * 0.55, 0); plain.box(c2.x, top, c2.z, 1.8, 2.1, 1.6, mix(wallC, '#8A8580', 0.4), rot); }
      const c3 = F.P(r() * 2 - 1, hd * 0.2, 0);
      plain.add(SHAPES.cyl8, c3.x, top, c3.z, 0.18, 1.0, 0.18, '#6A6D6F');
    }
    walls.push(aabb(s, top + 0.9));

    // ----- the shop front -----
    const pil = 0.42, gw = hf * 2 - pil * 2;
    for (const sd of [-1, 1]) fbox(render, fr, sd * (hf - pil / 2), 0, 0.14, base, pil + 0.02, g0 - 0.05, L.facade === 'brick' ? stone : mix(wallC, '#6B655C', 0.2));
    // the fascia board with the name
    const fy = base + g0 - 1.25;
    fbox(plain, fr, 0, 0, 0.18, fy - 0.08, gw + 0.1, 1.12, mix(L.bg, '#000000', 0.35));
    fbox(render, fr, 0, 0, 0.3, fy + 1.04, gw + 0.5, 0.16, stone);
    const uv = fascia(s.name, 500 * q, 50 * q, L, s.kind === 'Pharmacy' ? (c, w, h) => {
      c.fillStyle = '#2E8B57';
      const cx = h * 0.75, cy = h / 2, a = h * 0.13, b = h * 0.36;
      c.fillRect(cx - a, cy - b, a * 2, b * 2); c.fillRect(cx - b, cy - a, b * 2, a * 2);
      c.fillRect(w - cx - a, cy - b, a * 2, b * 2); c.fillRect(w - cx - b, cy - a, b * 2, a * 2);
    } : s.kind === 'Cinema' ? (c, w, h) => {
      c.fillStyle = '#FFE9A8';
      for (let x = h * 0.3; x < w; x += h * 0.42) { c.beginPath(); c.arc(x, h * 0.2, h * 0.06, 0, 7); c.arc(x, h * 0.8, h * 0.06, 0, 7); c.fill(); }
    } : undefined);
    signQuad(boards, fr.Q(0, 0.19, fy), fr.f, gw - 0.08, 0.96, uv);
    // the glass: a stall riser, big panes, the door at one side (in the middle for the market)
    const doorA = s.kind === 'Market' ? 0 : (hs & 1 ? 1 : -1) * (gw / 2 - 0.75);
    const riser = mix(L.bg, '#1E1E1E', 0.55);
    const gTop = fy - 0.12;
    const winSpans: [number, number][] = s.kind === 'Market'
      ? [[-gw / 2 + 0.05, -0.8], [0.8, gw / 2 - 0.05]]
      : doorA > 0 ? [[-gw / 2 + 0.05, doorA - 0.6]] : [[doorA + 0.6, gw / 2 - 0.05]];
    for (const [a0, a1] of winSpans) {
      const a = (a0 + a1) / 2, w = a1 - a0;
      fbox(plain, fr, a, 0, 0.12, base, w, 0.55, riser);
      fbox(plain, fr, a, -0.02, 0.06, base + 0.55, w, gTop - base - 0.55, frameC);
      fquad(glass, fr, a, 0.065, base + 0.62, w - 0.14, gTop - base - 0.7, night ? '#FFFFFF' : pane(hs + a0 * 7), SHOPFRONT);
    }
    const dw = s.kind === 'Market' ? 1.6 : 1.1;
    fbox(plain, fr, doorA, -0.02, 0.06, base, dw + 0.12, gTop - base, frameC);
    fquad(glass, fr, doorA, 0.065, base + 0.06, dw - 0.1, 2.15, night ? '#FFF2DA' : '#C9D0D4', [0.56, 0.05, 0.64, 0.6]);
    fquad(glass, fr, doorA, 0.065, base + 2.32, dw - 0.1, gTop - base - 2.4, night ? '#FFFFFF' : '#DDE3E6', SHOPFRONT);
    if (night) { const g = fr.Q(0, 1.6, 0); glowAt(g.x, g.z, 3.6, PAVE + 0.02, '#FFD9A0'); }
    // an awning over the windows for some
    if (L.awning) {
      const n = Math.max(1, Math.round(gw / 0.45)), aw = gw / n, cols = L.awning;
      const ay = fy - 0.18, dep = 1.25, drop = 0.55;
      for (let i = 0; i < n; i++) {
        const a = -gw / 2 + aw * (i + 0.5);
        const c = fr.Q(a, dep / 2, 0);
        plain.add(SHAPES.box, c.x, ay - drop / 2 - 0.03, c.z, aw + 0.004, 0.05, Math.hypot(dep, drop), cols[i % cols.length], rot, Math.atan2(drop, dep));
        const v = fr.Q(a, dep, 0);
        plain.box(v.x, ay - drop - 0.28, v.z, aw + 0.004, 0.28, 0.03, cols[i % cols.length], rot);
      }
    }
    // a hanging sign for some
    if ((hs >>> 9) % 3 === 0 && s.kind !== 'Market') {
      const a = -(doorA > 0 ? 1 : -1) * (hf - 0.25);
      const c = fr.Q(a, 0.5, 0);
      plain.box(c.x, base + g0 + 0.55, c.z, 0.04, 0.04, 1.0, METAL, rot);
      const L2 = { ...L, caps: true, font: 'serif' as const };
      const bu = fascia(s.kind, 128 * q, 72 * q, L2);
      plain.box(fr.Q(a, 0.62, 0).x, base + g0 - 0.25, fr.Q(a, 0.62, 0).z, 0.04, 0.68, 0.9, mix(L.bg, '#000', 0.3), rot);
      const right = { x: F.u.x, z: F.u.z };
      for (const sgn of [1, -1]) {
        const ff = { x: right.x * sgn, z: right.z * sgn };
        const cc = fr.Q(a + sgn * 0.025, 0.62, base + g0 - 0.22);
        signQuad(boards, cc, ff, 0.84, 0.5, bu);
      }
    }
    if (s.kind === 'Barber') {
      const c = fr.Q(-doorA * 0.2 + (doorA > 0 ? -1 : 1) * 0.2 + doorA, 0.22, 0);
      plain.add(SHAPES.cyl12, c.x, base + 1.6, c.z, 0.2, 0.9, 0.2, '#F2EFE8');
      for (let i = 0; i < 3; i++) plain.add(SHAPES.cyl12, c.x, base + 1.7 + i * 0.27, c.z, 0.21, 0.09, 0.21, i % 2 ? '#2A4C8C' : '#B3302B');
    }
    if (s.kind === 'Market') {
      // produce crates out front, under the awning
      const goods = ['#7E9A3A', '#C2552F', '#D9A93A', '#9A3A3A', '#5E8A3A', '#C9822E'];
      for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) {
        const c = fr.Q(sd * (1.6 + i * 0.72), 0.45, 0);
        plain.box(c.x, base, c.z, 0.62, 0.45, 0.45, '#8A6A48', rot);
        plain.box(c.x, base + 0.45, c.z, 0.56, 0.1, 0.4, goods[(i + (sd > 0 ? 3 : 0)) % goods.length], rot);
      }
    }
    // ----- the upper floors: windows in a row, with sills and lintels -----
    const n = gw > 7.5 ? 3 : 2;
    let kk = hs;
    for (let f = 1; f < floors; f++) {
      const y = base + g0 + up * (f - 1) + 0.9;
      const wh = s.kind === 'Cinema' ? 2.4 : 1.6;
      for (let i = 0; i < n; i++) win(fr, -gw / 2 + (i + 0.5) * (gw / n), y, s.kind === 'Library' ? 1.4 : 1.15, wh, frameC === '#3A3B3C' ? '#F0EDE6' : frameC, kk++, { lintel: stone });
      fbox(render, fr, 0, 0, 0.06, base + g0 + up * f - 0.12, hf * 2, 0.12, stone);
    }
    // a shop at the end of the row shows its side to the street: windows up that wall too
    const blk = T.blocks.find((q2) => s.x >= q2.x && s.x < q2.x + q2.w && s.y >= q2.y && s.y < q2.y + q2.h);
    for (const side of [fc.left, fc.right]) {
      const p = side.Q(0, 0, 0);
      if (!blk || (p.x > blk.x * S + 2.5 && p.x < (blk.x + blk.w) * S - 2.5)) continue;
      for (let f = 1; f < floors; f++) for (const a2 of [-side.half * 0.5, 0, side.half * 0.5]) win(side, a2, base + g0 + up * (f - 1) + 0.9, 1.1, 1.6, frameC === '#3A3B3C' ? '#F0EDE6' : frameC, kk++, { lintel: stone });
      for (const a2 of [-side.half * 0.45, side.half * 0.25]) win(side, a2, base + 0.9, 1.6, 1.9, frameC, kk++, { lintel: stone });
      fbox(render, side, 0, -0.1, 0.32, top, side.half * 2 + 0.2, 0.32, stone);
    }
    // windows at the back too, and a back door
    const bk = fc.back;
    for (let f = 1; f < floors; f++) for (let i = 0; i < 2; i++) win(bk, (i ? 1 : -1) * hf * 0.45, base + g0 + up * (f - 1) + 0.9, 1.0, 1.3, '#E8E4DA', kk++);
    fbox(plain, bk, -hf * 0.3, 0, 0.08, base, 1.0, 2.1, '#4A4E52');
    shadowAt(F.cx, F.cz, hf + 0.3, hd + 0.3, PAVE + 0.012, top - base, false, rot);
  }

  function shopBlock(b: Block) {
    // the middle of the block: a strip of trees in planters with benches, between the two rows of shops
    const z = (b.y + b.h / 2) * S;
    for (const fx of [0.2, 0.5, 0.8]) {
      const x = (b.x + b.w * fx) * S;
      render.box(x, PAVE, z, 2.2, 0.45, 2.2, '#B9B4AA');
      grass.box(x, PAVE, z, 1.9, 0.48, 1.9, '#9AA07C');
      tree(x, z, 1.3, PAVE + 0.48, 'leafy');
      bench(x + 2.4, z, 0);
    }
    // bins behind the shops
    for (const fx of [0.32, 0.68]) {
      const x = (b.x + b.w * fx) * S;
      plain.box(x, PAVE, z - 1.2, 1.5, 1.2, 1.0, '#2F4A3A');
      plain.box(x, PAVE + 1.2, z - 1.2, 1.55, 0.08, 1.05, '#263C2F');
    }
  }

  function bench(x: number, z: number, rot: number) {
    const c = Math.cos(rot), s = Math.sin(rot);
    plain.box(x, PAVE + 0.42, z, 1.7, 0.06, 0.45, '#7A5A3E', rot);
    plain.box(x - s * 0.22, PAVE + 0.5, z - c * 0.22, 1.7, 0.4, 0.05, '#7A5A3E', rot);
    for (const k of [-0.7, 0.7]) plain.box(x + c * k, PAVE, z - s * k, 0.07, 0.45, 0.5, '#2E3133', rot);
  }

  /** A parked car (a saloon), faced along yaw, on ground y. Decoration only: always somewhere the car can't drive. */
  function sedan(x: number, z: number, yaw: number, color: string, y = LAWN) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const L = (lx: number, lz: number, ly: number) => V(x + lz * s + lx * c, y + ly, z + lz * c - lx * s);
    for (const [lx, lz] of [[0.78, 1.35], [-0.78, 1.35], [0.78, -1.35], [-0.78, -1.35]]) {
      const p = L(lx + (lx > 0 ? 0.1 : 0.1), lz, 0);
      plain.add(SHAPES.cyl12, p.x, y + 0.32, p.z, 0.64, 0.2, 0.64, '#1B1C1F', yaw, 0, Math.PI / 2);
    }
    const b = L(0, 0, 0);
    plain.box(b.x, y + 0.3, b.z, 1.76, 0.52, 4.4, color, yaw);
    plain.box(b.x, y + 0.24, b.z, 1.6, 0.08, 4.2, '#2A2B2D', yaw);
    // the cabin: a tapered glasshouse, roof in the paint colour
    const g = (lx: number, lz: number, ly: number) => L(lx, lz, ly);
    const bl = [g(-0.84, -1.5, 0.82), g(0.84, -1.5, 0.82), g(0.84, 0.75, 0.82), g(-0.84, 0.75, 0.82)];
    const tl = [g(-0.68, -1.12, 1.38), g(0.68, -1.12, 1.38), g(0.68, 0.18, 1.38), g(-0.68, 0.18, 1.38)];
    const mid = L(0, -0.4, 1.0), win = '#252C33';
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; plain.poly([bl[i], bl[j], tl[j], tl[i]], win, mid); }
    plain.poly(tl, color, L(0, -0.4, 0.5));
    for (const sd of [-1, 1]) {
      const p = L(sd * 0.62, 2.18, 0.62); plain.box(p.x, p.y, p.z, 0.36, 0.12, 0.06, night ? '#FFF4DA' : '#E6E4DA', yaw);
      const r = L(sd * 0.62, -2.18, 0.62); plain.box(r.x, r.y, r.z, 0.36, 0.12, 0.06, '#7A1D18', yaw);
    }
    shadowAt(x, z, 1.05, 2.35, y + 0.012, 1.2, false, yaw);
  }

  // ============================================================================================================
  // The pizzeria, the school, the field, the orchard, the park

  function pizzeria() {
    const P0 = T.pizzeria;
    const b = T.blocks.find((q2) => q2.kind === 'pizzeria')!;
    const F = frame(P0, 'e');
    const { P, hf, hd, rot } = F;
    const fc = facesOf(F);
    const base = LAWN, Hh = 4.8;
    render.box(F.cx, base - 0.02, F.cz, hf * 2 + 0.1, 0.4, hd * 2 + 0.1, '#A9A397', rot);
    brick.box(F.cx, base, F.cz, hf * 2, Hh, hd * 2, '#E9D3C4', rot);
    // a slate roof, gable to the sides, and the oven's chimney
    const o = 0.5, rise = hd * 0.62, yb = base + Hh, ye = yb - rise * (o / hd), yr = yb + rise;
    for (const s of [1, -1]) slab([P(-hf - 0.35, s * (hd + o), ye), P(hf + 0.35, s * (hd + o), ye), P(hf + 0.35, 0, yr), P(-hf - 0.35, 0, yr)], 0.16, '#5D5650', '#E8E2D6');
    for (const s of [1, -1]) brick.poly([P(s * hf, hd, yb), P(s * hf, -hd, yb), P(s * hf, 0, yr)], '#E9D3C4', P(0, 0, yb));
    { const c = P(-hf * 0.55, -hd * 0.35, 0); brick.box(c.x, yb - 0.5, c.z, 0.9, rise + 1.8, 0.9, '#D9BFB0', rot); plain.box(c.x, yb + rise + 1.3, c.z, 1.05, 0.12, 1.05, '#55524E', rot); }
    walls.push(aabb(P0, yr + 1.5));
    // the front: door, two big windows, a green awning, the sign
    const fr = fc.front;
    const da = F.alongOf(P0.door.x, P0.door.y);
    fbox(plain, fr, da, -0.02, 0.06, base, 1.9, 2.6, '#2F3A33');
    fquad(glass, fr, da, 0.065, base + 0.06, 1.6, 2.4, night ? '#FFF0D6' : '#D2D8DB', [0.56, 0.05, 0.7, 0.62]);
    for (const a of [da - 3.4, da + 3.4]) {
      fbox(plain, fr, a, 0, 0.12, base, 3.0, 0.7, '#3C2420');
      fbox(plain, fr, a, -0.02, 0.06, base + 0.7, 3.0, 2.0, '#2F3A33');
      fquad(glass, fr, a, 0.065, base + 0.76, 2.84, 1.88, night ? '#FFFFFF' : '#E4E8EA', SHOPFRONT);
    }
    const n = 14, aw = (hf * 2 - 0.6) / n;
    for (let i = 0; i < n; i++) {
      const c = fr.Q(-hf + 0.3 + aw * (i + 0.5), 0.7, 0);
      plain.add(SHAPES.box, c.x, base + 2.68, c.z, aw + 0.004, 0.05, 1.5, i % 2 ? '#E9E4D6' : '#2E5A3C', rot, 0.42);
    }
    const L: ShopLook = { bg: '#7A2420', fg: '#F3E6C4', font: 'serif', caps: true };
    const uv = fascia('Pizzeria Pool', 480 * q, 72 * q, L);
    fbox(plain, fr, 0, 0, 0.14, base + 3.18, hf * 2 - 0.6, 1.2, '#4A1714');
    signQuad(boards, fr.Q(0, 0.15, base + 3.24), fr.f, hf * 2 - 0.8, 1.08, uv);
    if (night) { const g = fr.Q(0, 2, 0); glowAt(g.x, g.z, 5.5, LAWN + 0.02, '#FFC070'); }
    // side and back windows
    for (const side of [fc.left, fc.right]) for (const a of [-2.5, 2.5]) win(side, a, base + 1.0, 1.3, 1.5, '#2F3A33', hashStr(`pz${a}`), { lintel: '#D9D2C2' });
    // the terrace: tables with parasols
    for (const a of [da - 4.6, da + 4.6]) {
      const t = fr.Q(a, 1.7, 0);
      plain.add(SHAPES.cyl8, t.x, base + 0.72, t.z, 0.85, 0.05, 0.85, '#E9E6DE');
      plain.add(SHAPES.cyl6, t.x, base, t.z, 0.07, 2.3, 0.07, '#4A4E52');
      plain.add(SHAPES.cone6, t.x, base + 2.0, t.z, 2.5, 0.5, 2.5, '#E3DCCB');
      for (const s of [-1, 1]) { const c = fr.Q(a + s * 0.8, 1.7, 0); plain.box(c.x, base, c.z, 0.42, 0.46, 0.42, '#5A4636', rot); }
    }
    shadowAt(F.cx, F.cz, hf + 0.5, hd + 0.5, LAWN + 0.012, Hh + rise, false, rot);
    // the car park, with two cars, and a lit pole sign by the street
    const px = (b.x + 16 + 65) * S, pzc = (b.y + b.h / 2) * S;
    tarmac.box(px, LAWN - 0.01, pzc, 13, 0.02, b.h * S - 3.6, '#E2E2DE');
    for (let k2 = 0; k2 <= 5; k2++) paint(b.x + 16, b.y + 30 + k2 * 42, 50, 1.6, '#ECEBE4', LAWN + 0.03);
    sedan((b.x + 42) * S, (b.y + 51) * S, Math.PI / 2, '#2B3A55', LAWN + 0.01);
    sedan((b.x + 42) * S, (b.y + 177) * S, Math.PI / 2, '#B8AA8E', LAWN + 0.01);
    const ps = { x: (b.x + b.w - 8) * S, z: (b.y + 18) * S };
    plain.box(ps.x, PAVE, ps.z, 0.22, 5.2, 0.22, METAL);
    plain.box(ps.x, PAVE + 5.0, ps.z, 0.2, 1.5, 2.8, '#2A2A2A');
    const pu = fascia('PIZZA', 144 * q, 72 * q, { bg: '#7A2420', fg: '#F3E6C4', font: 'condensed', caps: true });
    for (const sg of [1, -1]) signQuad(boards, V(ps.x + sg * 0.11, PAVE + 5.08, ps.z), { x: sg, z: 0 }, 2.6, 1.32, pu);
  }

  function school() {
    const S1 = T.school;
    const b = T.blocks.find((q2) => q2.kind === 'school')!;
    const base = LAWN, storey = 3.6, Hh = storey * 2 + 0.6;
    const cx = (S1.x + S1.w / 2) * S, cz = (S1.y + S1.h / 2) * S, hw = S1.w * S / 2, hd = S1.h * S / 2;
    render.box(cx, base - 0.02, cz, hw * 2 + 0.1, 0.55, hd * 2 + 0.1, '#B5AEA2');
    brick.box(cx, base, cz, hw * 2, Hh, hd * 2, '#DCC3B4');
    render.box(cx, base + Hh, cz, hw * 2 + 0.3, 0.35, hd * 2 + 0.3, '#D8D1C2');
    render.box(cx, base + Hh, cz, hw * 2 - 0.2, 0.3, hd * 2 - 0.2, '#6E6E6C');
    for (const [x, z] of [[cx - hw * 0.4, cz], [cx + hw * 0.3, cz - hd * 0.2]]) plain.box(x, base + Hh + 0.3, z, 2.0, 1.2, 1.6, '#A9ACAD');
    walls.push(aabb(S1, base + Hh + 1.6));
    const N = face(cx, cz, { x: 0, z: -1 }, hd, hw), Sf = face(cx, cz, { x: 0, z: 1 }, hd, hw), Wf = face(cx, cz, { x: -1, z: 0 }, hw, hd), Ef = face(cx, cz, { x: 1, z: 0 }, hw, hd);
    let k = 3;
    for (const F of [N, Sf]) for (let f = 0; f < 2; f++) {
      for (let i = 0; i < 7; i++) {
        const a = -hw + 1.4 + i * ((hw * 2 - 2.8) / 6);
        if (F === N && Math.abs(a) < 1.6 && f === 0) continue;
        win(F, a, base + 1.0 + f * storey, 1.7, 1.9, '#EDEBE5', k++, { lintel: '#D8D1C2' });
      }
      fbox(render, F, 0, 0, 0.06, base + storey * (f + 1) - 0.25, hw * 2, 0.18, '#D8D1C2');
    }
    for (const F of [Wf, Ef]) for (let f = 0; f < 2; f++) for (const a of [-hd * 0.5, hd * 0.5]) win(F, a, base + 1.0 + f * storey, 1.6, 1.9, '#EDEBE5', k++, { lintel: '#D8D1C2' });
    // the entrance on the north side: doors, a canopy and the name
    fbox(plain, N, 0, -0.02, 0.06, base, 2.6, 2.7, '#2F3A45');
    fquad(glass, N, 0, 0.065, base + 0.06, 2.4, 2.55, night ? '#FFF2DA' : '#D2D8DB', [0.56, 0.05, 0.72, 0.62]);
    fbox(plain, N, 0, 0, 2.0, base + 3.0, 4.6, 0.2, '#E8E6E0');
    for (const s of [-1, 1]) fbox(plain, N, s * 2.1, 1.8, 1.95, base, 0.14, 3.0, '#5A5F64');
    const name = `${T.streets.h[0]} School`;
    const uv = atlas.cell(400 * q, 56 * q, (c, w, h) => {
      c.fillStyle = '#EDE8DC'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#2A3442'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, name.toUpperCase(), w * 0.9, Math.floor(h * 0.5), (p) => `700 ${p}px ${SERIF}`);
      c.fillText(name.toUpperCase(), w / 2, h * 0.54);
    });
    signQuad(signs, N.Q(0, 0.08, base + 3.4), N.f, 6.0, 0.96, uv);
    // a low sign by the pavement
    const ms = V((b.x + 30 + 40) * S, LAWN, (b.y + 12) * S);
    brick.box(ms.x, LAWN, ms.z, 3.0, 0.5, 0.5, '#DCC3B4');
    signQuad(signs, V(ms.x, LAWN + 0.5, ms.z - 0.06), { x: 0, z: -1 }, 2.8, 0.45, uv);
    plain.box(ms.x, LAWN + 0.5, ms.z, 2.9, 0.47, 0.1, '#EDE8DC');
    fbox(plain, Sf, 0, -0.02, 0.06, base, 2.2, 2.5, '#2F3A45');
    shadowAt(cx, cz, hw + 0.5, hd + 0.5, LAWN + 0.012, Hh);
    // the playground: safety surface, a slide, swings, a climbing frame; and the flagpole
    const py = S1.y + S1.h + 22, ph = b.y + b.h - (S1.y + S1.h) - 50;
    render.box((b.x + b.w / 2) * S, LAWN, (py + ph / 2) * S, (b.w - 52) * S, 0.03, ph * S, '#8E5E52');
    const sx = (b.x + 66) * S, sz = (py + 40) * S;
    plain.box(sx, LAWN, sz - 1.2, 0.9, 1.8, 0.9, '#3E6A8A');
    plain.add(SHAPES.box, sx, LAWN + 0.9, sz + 0.2, 0.7, 0.08, 3.2, '#C9A23A', 0, -0.55);
    const wx = (b.x + 150) * S, wz = (py + 36) * S;
    for (const s of [-1, 1]) plain.add(SHAPES.box, wx + s * 1.5, LAWN, wz, 0.1, 2.4, 0.1, '#4A5A66');
    plain.box(wx, LAWN + 2.3, wz, 3.2, 0.1, 0.1, '#4A5A66');
    for (const s of [-0.6, 0.6]) { plain.box(wx + s, LAWN + 0.5, wz, 0.5, 0.05, 0.25, '#2E2F31'); plain.box(wx + s, LAWN + 0.55, wz, 0.02, 1.75, 0.02, '#8A8D90'); }
    const jx = (b.x + 230) * S;
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) plain.box(jx + dx * 1.1, LAWN, wz + dz * 1.1, 0.1, 2.0, 0.1, '#8E3A2E');
    for (const y of [1.0, 2.0]) for (const s of [-1, 1]) { plain.box(jx, LAWN + y, wz + s * 1.1, 2.3, 0.07, 0.07, '#8E3A2E'); plain.box(jx + s * 1.1, LAWN + y, wz, 0.07, 0.07, 2.3, '#8E3A2E'); }
    plain.add(SHAPES.cyl8, (S1.x + S1.w + 50) * S, LAWN, (S1.y + 20) * S, 0.12, 8.2, 0.12, '#C9CDD2');
    // the staff car park beside the school
    const cpx = (S1.x + S1.w + 70) * S;
    tarmac.box(cpx, LAWN - 0.01, (S1.y + S1.h / 2 + 18) * S, 7.4, 0.02, 9.6, '#E2E2DE');
    sedan(cpx - 1.5, (S1.y + S1.h / 2 + 10) * S, Math.PI / 2, '#5C6066', LAWN + 0.01);
    sedan(cpx + 0.2, (S1.y + S1.h / 2 + 30) * S, -Math.PI / 2, '#E3E3DE', LAWN + 0.01);
    // a bus stop on the pavement by the playground
    busStop(V((b.x + 255) * S, PAVE, (b.y + b.h) * S - 1.0), { x: 0, z: 1 });
  }

  function busStop(c: THREE.Vector3, f: XZ) {
    const F = face(c.x, c.z, f, 0, 1.6);
    const rot = F.rot;
    for (const s of [-1, 1]) for (const d of [-0.55, 0.55]) { const p = F.Q(s * 1.5, d, 0); plain.box(p.x, PAVE, p.z, 0.07, 2.4, 0.07, METAL, rot); }
    { const p = F.Q(0, 0, 0); plain.box(p.x, PAVE + 2.4, p.z, 3.4, 0.1, 1.4, '#4A4F52', rot); }
    { const p = F.Q(0, -0.58, 0); glass.box(p.x, PAVE + 0.3, p.z, 3.0, 1.9, 0.03, night ? '#3A4250' : '#B9C6CC', rot); }
    { const p = F.Q(0, -0.35, 0); plain.box(p.x, PAVE + 0.45, p.z, 2.4, 0.06, 0.35, '#6B6F72', rot); }
    const sp = F.Q(2.1, 0.4, 0);
    plain.box(sp.x, PAVE, sp.z, 0.08, 2.6, 0.08, METAL, rot);
    const uv = atlas.cell(56 * q, 56 * q, (cx, w, h) => {
      cx.fillStyle = '#F2F0EA'; cx.beginPath(); cx.arc(w / 2, h / 2, w * 0.48, 0, 7); cx.fill();
      cx.strokeStyle = '#B03A2E'; cx.lineWidth = w * 0.1; cx.beginPath(); cx.arc(w / 2, h / 2, w * 0.4, 0, 7); cx.stroke();
      cx.fillStyle = '#1F2D4A'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.font = `800 ${Math.round(h * 0.3)}px ${SANS}`; cx.fillText('BUS', w / 2, h * 0.53);
    });
    for (const sg of [1, -1]) signQuad(signs, V(sp.x + F.f.z * 0.05 * sg, PAVE + 2.15, sp.z - F.f.x * 0.05 * sg), { x: F.f.z * sg, z: -F.f.x * sg }, 0.5, 0.5, uv);
    shadowAt(c.x, c.z, 1.8, 0.8, PAVE + 0.01, 2.4, false, rot);
  }

  function fieldBlock(b: Block) {
    const ix = b.x + 9, iy = b.y + 9, iw = b.w - 18, ih = b.h - 18, y = LAWN + 0.012;
    // mown stripes
    const stripes = 12;
    for (let i = 0; i < stripes; i += 2) shadowAt((ix + 26 + (iw - 52) * (i + 0.5) / stripes) * S, (b.y + b.h / 2) * S, (iw - 52) * S / stripes / 2, (ih - 48) * S / 2, LAWN + 0.006, 0, false, 0, grime);
    const line = (x: number, z: number, w: number, d: number) => paint(x, z, w, d, '#F2F2EC', y);
    const x0 = ix + 26, y0 = iy + 24, x1 = ix + iw - 26, y1 = iy + ih - 24;
    line(x0, y0, x1 - x0, 2); line(x0, y1 - 2, x1 - x0, 2); line(x0, y0, 2, y1 - y0); line(x1 - 2, y0, 2, y1 - y0);
    line(b.x + b.w / 2 - 1, y0, 2, y1 - y0);
    line(x0, b.y + b.h / 2 - 40, 34, 2); line(x0, b.y + b.h / 2 + 38, 34, 2); line(x0 + 32, b.y + b.h / 2 - 40, 2, 80);
    line(x1 - 34, b.y + b.h / 2 - 40, 34, 2); line(x1 - 34, b.y + b.h / 2 + 38, 34, 2); line(x1 - 34, b.y + b.h / 2 - 40, 2, 80);
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      marks.add(SHAPES.flat, (b.x + b.w / 2 + Math.cos(a) * 30) * S, y, (b.y + b.h / 2 + Math.sin(a) * 30) * S, 0.2, 1, 0.62, '#F2F2EC', -a);
    }
    for (const gx of [x0, x1]) {
      const x = gx * S, z = (b.y + b.h / 2) * S, back = gx === x0 ? -1 : 1;
      for (const s of [-1, 1]) {
        plain.add(SHAPES.cyl6, x, LAWN, z + s * 2.4, 0.1, 1.8, 0.1, '#F4F4F0');
        plain.add(SHAPES.box, x + back * 0.5, LAWN, z + s * 2.4, 1.1, 0.04, 0.04, '#D8D8D4', 0, 0, 0);
      }
      plain.box(x, LAWN + 1.75, z, 0.1, 0.1, 4.9, '#F4F4F0');
      glass.box(x + back * 0.55, LAWN, z, 0.02, 1.8, 4.8, night ? '#2A2E33' : '#C8CCCC');
    }
    // a low rail round the pitch
    const fx0 = (ix + 12) * S, fx1 = (ix + iw - 12) * S, fz0 = (iy + 12) * S, fz1 = (iy + ih - 12) * S;
    for (const z of [fz0, fz1]) plain.box((fx0 + fx1) / 2, LAWN + 0.9, z, fx1 - fx0, 0.06, 0.06, '#8A8E90');
    for (const x of [fx0, fx1]) plain.box(x, LAWN + 0.9, (fz0 + fz1) / 2, 0.06, 0.06, fz1 - fz0, '#8A8E90');
    for (let x = fx0; x <= fx1 + 0.01; x += (fx1 - fx0) / 10) for (const z of [fz0, fz1]) plain.box(x, LAWN, z, 0.07, 0.95, 0.07, '#8A8E90');
    for (let z = fz0; z <= fz1 + 0.01; z += (fz1 - fz0) / 7) for (const x of [fx0, fx1]) plain.box(x, LAWN, z, 0.07, 0.95, 0.07, '#8A8E90');
  }

  function orchardBlock(b: Block) {
    // a timber shed in the corner and a picket fence just inside the pavement
    const sx = (b.x + b.w - 40) * S, sz = (b.y + b.h - 36) * S;
    siding.box(sx, LAWN, sz, 3.2, 2.3, 2.6, '#7D6A55');
    slab([V(sx - 1.9, LAWN + 2.3, sz - 1.6), V(sx + 1.9, LAWN + 2.3, sz - 1.6), V(sx + 1.9, LAWN + 2.9, sz), V(sx - 1.9, LAWN + 2.9, sz)], 0.08, '#4F4C49', '#5A4A3A');
    slab([V(sx - 1.9, LAWN + 2.3, sz + 1.6), V(sx + 1.9, LAWN + 2.3, sz + 1.6), V(sx + 1.9, LAWN + 2.9, sz), V(sx - 1.9, LAWN + 2.9, sz)], 0.08, '#4F4C49', '#5A4A3A');
    for (const s of [-1, 1]) siding.poly([V(sx + s * 1.6, LAWN + 2.3, sz - 1.3), V(sx + s * 1.6, LAWN + 2.3, sz + 1.3), V(sx + s * 1.6, LAWN + 2.9, sz)], '#7D6A55', V(sx, LAWN + 2, sz));
    walls.push({ x0: sx - 1.9, z0: sz - 1.6, x1: sx + 1.9, z1: sz + 1.6, h: LAWN + 3 });
    for (const f of ['n', 's', 'e', 'w'] as Facing[]) {
      const Fr = frame(b, f);
      gardenEdge(Fr, -Fr.hf + WALK + 0.3, Fr.hf - WALK - 0.3, Fr.hd - WALK - 0.25, f === 's' ? [[-1.2, 1.2]] : [], 'picket', '#FFFFFF');
    }
  }

  function park() {
    const p = T.park;
    const x = (p.x + p.w / 2) * S, z = (p.y + p.h / 2) * S;
    grass.box(x, 0, z, p.w * S, 0.02, p.h * S, '#EEF2DC');
    // a winding path (the same curve as the 2D map)
    const pond = T.pond;
    const P0 = { x: p.x + 30, y: p.y + 40 }, C1 = { x: p.x + p.w * 0.9, y: p.y + p.h * 0.2 }, C2 = { x: p.x + p.w * 0.1, y: p.y + p.h * 0.38 }, P3 = { x: p.x + p.w * 0.25, y: pond.y - pond.ry - 30 };
    const bez = (t: number) => {
      const m = 1 - t;
      return { x: m * m * m * P0.x + 3 * m * m * t * C1.x + 3 * m * t * t * C2.x + t * t * t * P3.x, y: m * m * m * P0.y + 3 * m * m * t * C1.y + 3 * m * t * t * C2.y + t * t * t * P3.y };
    };
    let prev = bez(0);
    for (let i = 1; i <= 36; i++) {
      const qq = bez(i / 36);
      const dx = qq.x - prev.x, dy = qq.y - prev.y, len = Math.hypot(dx, dy);
      render.add(SHAPES.flat, ((qq.x + prev.x) / 2) * S, 0.03, ((qq.y + prev.y) / 2) * S, 1.5, 1, len * S + 0.4, '#CFC3A8', Math.atan2(dx, dy));
      prev = qq;
    }
    // the pond: a stone edge, water, reeds and lily pads
    render.add(SHAPES.disc, pond.x * S, 0.026, pond.y * S, (pond.rx + 5) * S * 2, 1, (pond.ry + 5) * S * 2, '#A8A196');
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40).rotateX(-Math.PI / 2),
      new THREE.MeshPhongMaterial({ color: night ? '#1E3442' : rain ? '#3A4A52' : '#45606A', specular: night ? '#6A7A8A' : '#D8E4EE', shininess: 120 }));
    water.scale.set(pond.rx * S * 2, 1, pond.ry * S * 2);
    water.position.set(pond.x * S, 0.04, pond.y * S);
    water.receiveShadow = realShadows;
    group.add(water);
    for (let k = 0; k < 7; k++) {
      const a = R() * Math.PI * 2, r = 0.55 + R() * 0.3;
      plain.add(SHAPES.disc, pond.x * S + Math.cos(a) * pond.rx * S * r, 0.05, pond.y * S + Math.sin(a) * pond.ry * S * r, 0.8, 1, 0.8, '#4E6B3A');
    }
    for (let k = 0; k < 40; k++) {
      const a = R() * Math.PI * 2;
      const rx = pond.x * S + Math.cos(a) * (pond.rx * S - 0.2), rz = pond.y * S + Math.sin(a) * (pond.ry * S - 0.2);
      plain.add(SHAPES.cone6, rx, 0.03, rz, 0.12, 0.8 + R() * 0.6, 0.12, mix('#5C6E3A', '#8A8A4A', R()), R(), (R() - 0.5) * 0.3);
    }
    // benches
    for (const [bx, by, r] of [[p.x + 28, p.y + p.h - 55, Math.PI / 2], [p.x + p.w - 28, p.y + 105, -Math.PI / 2]] as const) {
      const c = { x: bx * S, z: by * S };
      plain.box(c.x, 0.42, c.z, 1.8, 0.06, 0.45, '#7A5A3E', r);
      plain.box(c.x - Math.sin(r) * 0.22, 0.5, c.z - Math.cos(r) * 0.22, 1.8, 0.4, 0.05, '#7A5A3E', r);
      for (const s of [-0.7, 0.7]) plain.box(c.x + Math.cos(r) * s, 0, c.z - Math.sin(r) * s, 0.07, 0.45, 0.5, '#2E3133', r);
    }
    // flower beds by the corners
    for (const [fx, fy] of [[p.x + 20, p.y + 20], [p.x + p.w - 20, p.y + 20], [p.x + 20, p.y + p.h - 20], [p.x + p.w - 20, p.y + p.h - 20]]) {
      render.add(SHAPES.disc, fx * S, 0.025, fy * S, 2.6, 1, 2.6, '#6A5444');
      for (let k = 0; k < 5; k++) bush(fx * S + (R() - 0.5) * 1.6, fy * S + (R() - 0.5) * 1.6, 0.3, 0.02, k % 2 ? BLOOM[k % BLOOM.length] : '#4E6B39');
    }
  }

  // ============================================================================================================
  // Street furniture: lamps, stop signs, street names, hydrants, bins

  function lamp(x: number, z: number, ax: number, az: number, base = PAVE) {
    const h = 6.2, reach = 1.6;
    plain.add(SHAPES.cyl8, x, base, z, 0.34, 0.5, 0.34, '#33393A');
    plain.add(trunkGeo, x, base, z, 0.26, h, 0.26, '#4A5052');
    const yaw = Math.atan2(ax, az);
    plain.add(SHAPES.box, x + ax * reach / 2, base + h - 0.12, z + az * reach / 2, 0.08, 0.08, reach + 0.1, '#4A5052', yaw, -0.08);
    const hx = x + ax * reach, hz = z + az * reach;
    plain.box(hx, base + h - 0.22, hz, 0.42, 0.16, 0.78, '#3A3F41', yaw);
    lit.box(hx, base + h - 0.27, hz, 0.32, 0.05, 0.6, night ? '#FFE6B8' : '#CFD5DA', yaw);
    lamps.push(V(hx, base + h - 0.4, hz));
    if (night) glowAt(hx, hz, 5.2, 0.03, '#FFB860');
  }

  function streetFurniture() {
    // the corner lamps by each junction, their arms over the corner
    for (const l of LAMP_SPOTS) lamp(l.x * S, l.y * S, -0.707, 0.707);
    // more down the long sides of the blocks, on alternate sides of the street
    for (const b of T.blocks) {
      if (b.kind === 'park') continue;
      const sides: Facing[] = b.kind === 'shops' ? ['n', 's'] : [(b.c + b.r) % 2 ? 'n' : 's'];
      for (const side of sides) {
        const along = b.kind === 'shops' ? 117 : b.w / 2;
        if (!isClear(b, side, along, 14)) continue;
        const x = (b.x + along) * S, z = (side === 'n' ? b.y + 4 : b.y + b.h - 4) * S;
        lamp(x, z, 0, side === 'n' ? -1 : 1);
      }
    }
    // stop signs on every approach (on the right, before the crossing) and the street names on a corner
    const stopUv = atlas.cell(56 * q, 56 * q, (c, w, h) => {
      const oct = (r: number) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; c.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } c.closePath(); };
      c.fillStyle = '#F4F2EC'; oct(w * 0.5); c.fill();
      c.fillStyle = '#B3261E'; oct(w * 0.44); c.fill();
      c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, 'STOP', w * 0.74, Math.floor(h * 0.32), (p) => `800 ${p}px ${SANS}`);
      c.fillText('STOP', w / 2, h * 0.53);
    });
    const nameUv = new Map<string, [number, number, number, number]>();
    const streetUv = (name: string) => {
      let uv = nameUv.get(name);
      if (!uv) {
        uv = atlas.cell(240 * q, 40 * q, (c, w, h) => {
          c.fillStyle = '#1E5A3C'; c.fillRect(0, 0, w, h);
          c.strokeStyle = '#E8EEE8'; c.lineWidth = h * 0.05; c.strokeRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16);
          c.fillStyle = '#FFFFFF'; c.textAlign = 'center'; c.textBaseline = 'middle';
          fitText(c, name, w * 0.86, Math.floor(h * 0.56), (p) => `800 ${p}px ${SANS}`);
          c.fillText(name, w / 2, h * 0.54);
        });
        nameUv.set(name, uv);
      }
      return uv;
    };
    const inPark = (mx: number, my: number) => mx > T.park.x && mx < T.park.x + T.park.w && my > T.park.y && my < T.park.y + T.park.h;
    for (const n of T.nodes) {
      for (const { to } of n.adj) {
        const o = T.nodes[to];
        const dx = Math.sign(n.x - o.x), dy = Math.sign(n.y - o.y);      // the way traffic drives in
        const rx = -dy, ry = dx;                                        // the driver's right
        const mx = n.x - dx * (r2 + XW + 8) + rx * (r2 + 4), my = n.y - dy * (r2 + XW + 8) + ry * (r2 + 4);
        if (inPark(mx, my)) continue;
        const x = mx * S, z = my * S;
        plain.box(x, PAVE, z, 0.07, 2.25, 0.07, '#8E9396');
        const f = { x: -dx, z: -dy };
        signQuad(signs, V(x + f.x * 0.045, PAVE + 1.85, z + f.z * 0.045), f, 0.72, 0.72, stopUv);
        plain.box(x + f.x * 0.02, PAVE + 1.86, z + f.z * 0.02, 0.68, 0.68, 0.03, '#9A9EA2', Math.atan2(f.x, f.z));
      }
      // street names on the south-west corner
      const cxm = n.x - r2 - 4, cym = n.y + r2 + 4;
      if (cxm < 0 || cym > T.h || inPark(cxm, cym)) continue;
      const x = cxm * S, z = cym * S;
      plain.box(x, PAVE, z, 0.08, 3.0, 0.08, '#8E9396');
      const hName = T.streets.h[n.j], vName = T.streets.v[n.i];
      for (const sg of [1, -1]) {
        signQuad(signs, V(x, PAVE + 2.75, z + sg * 0.03), { x: 0, z: sg }, 1.5, 0.28, streetUv(hName));
        signQuad(signs, V(x + sg * 0.03, PAVE + 2.42, z), { x: sg, z: 0 }, 1.5, 0.28, streetUv(vName));
      }
    }
    // hydrants and litter bins along the pavements
    for (const b of T.blocks) {
      if (b.kind === 'park') continue;
      const hy = hashStr(`h${b.r}${b.c}`);
      const side: Facing = hy & 1 ? 'n' : 's';
      const along = 70 + (hy >>> 3) % 60;
      if (isClear(b, side, along, 12)) {
        const x = (b.x + along) * S, z = (side === 'n' ? b.y + 5 : b.y + b.h - 5) * S;
        plain.add(SHAPES.cyl8, x, PAVE, z, 0.26, 0.62, 0.26, '#B8322A');
        plain.add(SHAPES.cyl8, x, PAVE + 0.62, z, 0.2, 0.14, 0.2, '#9A2A22');
        plain.box(x, PAVE + 0.38, z, 0.4, 0.1, 0.1, '#9A2A22');
      }
      if (b.kind === 'shops' || b.kind === 'school' || b.kind === 'pizzeria') {
        for (const sd of ['n', 's'] as Facing[]) {
          const a = b.kind === 'shops' ? 225 : b.w - 60;
          if (!isClear(b, sd, a, 10)) continue;
          const x = (b.x + a) * S, z = (sd === 'n' ? b.y + 4 : b.y + b.h - 4) * S;
          plain.add(SHAPES.cyl8, x, PAVE, z, 0.5, 0.9, 0.5, '#2F3B35');
          plain.add(SHAPES.cyl8, x, PAVE + 0.9, z, 0.54, 0.06, 0.54, '#252E29');
        }
      }
    }
  }
}

/** A small cube map of an overcast sky: bright above, a pale horizon, dark ground. */
function overcastEnv(): THREE.CubeTexture {
  const n = 16;
  const face = (top: string, mid: string, bottom: string) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = n;
    const c = cv.getContext('2d')!;
    const g = c.createLinearGradient(0, 0, 0, n);
    g.addColorStop(0, top); g.addColorStop(0.5, mid); g.addColorStop(0.56, bottom); g.addColorStop(1, bottom);
    c.fillStyle = g; c.fillRect(0, 0, n, n);
    return cv;
  };
  const flat = (col: string) => face(col, col, col);
  const side = () => face('#AEB6BF', '#C9CFD5', '#33373C');
  const t = new THREE.CubeTexture([side(), side(), flat('#B4BCC4'), flat('#2C2F33'), side(), side()]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function aabb(r: Rect, h: number): Wall {
  return { x0: r.x * S - 0.2, z0: r.y * S - 0.2, x1: (r.x + r.w) * S + 0.2, z1: (r.y + r.h) * S + 0.2, h };
}

/** Dispose every geometry, material and texture under an object. */
export function disposeTree(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
}
