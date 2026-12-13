// Procedural surface textures for the town, painted once on canvases: asphalt, paving, grass, brick, render,
// weatherboard, roof shingles, leaves, worn road paint and the window glass (day and night).
// Most are near-neutral so one texture serves many colours: the vertex colour of each face tints it.
// They tile seamlessly; the town's meshes take box-projected world UVs (kit.ts Merge with a number).

import * as THREE from 'three';
import { rng } from './kit';

type Rnd = () => number;

/** Seamless value noise on an n × n grid, `cells` lattice cells across, smoothly interpolated. */
function noise(n: number, cells: number, r: Rnd): Float32Array {
  const lat = Float32Array.from({ length: cells * cells }, () => r());
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const fy = (y / n) * cells, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
    const r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
    for (let x = 0; x < n; x++) {
      const fx = (x / n) * cells, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
      const c0 = x0 % cells, c1 = (x0 + 1) % cells;
      const a = lat[r0 + c0] + (lat[r0 + c1] - lat[r0 + c0]) * sx;
      const b = lat[r1 + c0] + (lat[r1 + c1] - lat[r1 + c0]) * sx;
      out[y * n + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/** Fractal noise, 0..1-ish: octaves of value noise from `cells` across, each twice as fine and half as strong. */
function fbm(n: number, cells: number, octaves: number, r: Rnd): Float32Array {
  const out = new Float32Array(n * n);
  let amp = 0.5, total = 0;
  for (let o = 0; o < octaves; o++) {
    const c = cells << o;
    if (c > n) break;
    const layer = noise(n, c, r);
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * amp;
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** A canvas of w × h filled pixel by pixel: px(x, y) → [r, g, b] (0..255). */
function pixels(w: number, h: number, px: (x: number, y: number, i: number) => [number, number, number]): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const [r, g, b] = px(x, y, i);
    img.data[i * 4] = clamp255(r); img.data[i * 4 + 1] = clamp255(g); img.data[i * 4 + 2] = clamp255(b); img.data[i * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

function tex(cv: HTMLCanvasElement, repeat = true, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

export interface TownTextures {
  /** Metres per repeat of each tiling texture (pass to `new Merge(n)`). */
  scale: { asphalt: number; paving: number; grass: number; brick: number; render: number; siding: number; roof: number; leaves: number; paint: number };
  asphalt: THREE.Texture;
  paving: THREE.Texture;
  grass: THREE.Texture;
  brick: THREE.Texture;
  render: THREE.Texture;
  siding: THREE.Texture;
  roof: THREE.Texture;
  leaves: THREE.Texture;
  /** Road paint wear (an alpha map: white paint, black worn away). */
  paint: THREE.Texture;
  /** Window glass: left half a sash window, right half a shop front. */
  glass: THREE.Texture;
  dispose(): void;
}

/** Paint every texture; `n` is the side of the big ones (256 on phones, 512 otherwise). */
export function townTextures(n: number, night: boolean): TownTextures {
  const R = rng(0x7e47);
  const grain = () => (R() - 0.5) * 2;

  // ----- asphalt: dark grey aggregate, blotchy, the odd light stone -----
  const asphalt = (() => {
    const big = fbm(n, 4, 5, R), fine = noise(n, n >> 2, R);
    return pixels(n, n, (_x, _y, i) => {
      let v = 84 + (big[i] - 0.5) * 30 + (fine[i] - 0.5) * 14 + grain() * 9;
      const s = R();
      if (s < 0.018) v += 26 + R() * 24; else if (s < 0.03) v -= 18;
      return [v, v + 1, v + 4];
    });
  })();

  // ----- paving: 1.5 m concrete slabs (2 × 2 to a tile), joints, stains -----
  const paving = (() => {
    const big = fbm(n, 3, 5, R), slab = [0, 1, 2, 3].map(() => (R() - 0.5) * 16), half = n / 2, jw = Math.max(1, Math.round(n / 256));
    return pixels(n, n, (x, y, i) => {
      const sx = x < half ? 0 : 1, sy = y < half ? 0 : 1;
      const lx = x % half, ly = y % half;
      let v = 186 + slab[sy * 2 + sx] + (big[i] - 0.5) * 26 + grain() * 7;
      if (lx < jw || ly < jw) v -= 52;
      else if (lx < jw * 2 || ly < jw * 2) v -= 14;
      return [v, v - 2, v - 7];
    });
  })();

  // ----- grass: green with patches (darker lush, paler dry) and blades -----
  const grass = (() => {
    const big = fbm(n, 3, 4, R), mid = fbm(n, 12, 3, R);
    return pixels(n, n, (_x, _y, i) => {
      const p = big[i] * 0.7 + mid[i] * 0.3;
      const t = Math.min(1, Math.max(0, (p - 0.3) * 2.2));
      const blade = grain() * 16;
      return [78 + t * 52 + blade * 0.6, 112 + t * 30 + blade, 52 + t * 14 + blade * 0.4];
    });
  })();

  // ----- brick: 24 courses and 8 bricks to a 1.8 m tile, stretcher bond, light mortar -----
  const brick = (() => {
    const courses = 24, per = 8, ch = n / courses, bw = n / per, mortar = Math.max(1, n / 256) * 1.6;
    const tone = Array.from({ length: courses * per }, () => [(R() - 0.5) * 40, (R() - 0.5) * 18, R()]);
    const dirt = fbm(n, 4, 4, R);
    return pixels(n, n, (x, y, i) => {
      const row = Math.floor(y / ch), off = row % 2 ? bw / 2 : 0;
      const bx = (x + off) % n, col = Math.floor(bx / bw);
      const inX = bx - col * bw, inY = y - row * ch;
      const d = (dirt[i] - 0.5) * 20;
      if (inY < mortar || inX < mortar) { const m = 182 + d + grain() * 8; return [m, m - 4, m - 10]; }
      const [t, u, dark] = tone[(row * per + col) % tone.length];
      const k = dark < 0.12 ? -34 : 0;
      return [150 + t + k + d + grain() * 10, 74 + u + k * 0.6 + d * 0.8 + grain() * 7, 58 + u * 0.7 + k * 0.5 + d * 0.7 + grain() * 6];
    });
  })();

  // ----- render (stucco): off-white, softly mottled -----
  const render = (() => {
    const big = fbm(n, 4, 5, R);
    return pixels(n, n, (_x, _y, i) => { const v = 232 + (big[i] - 0.5) * 22 + grain() * 5; return [v, v - 1, v - 4]; });
  })();

  // ----- weatherboard siding: 12 boards to a 2.4 m tile, each with a shadow under its lip -----
  const siding = (() => {
    const boards = 12, bh = n / boards, big = fbm(n, 6, 3, R);
    return pixels(n, n, (_x, y, i) => {
      const t = (y % bh) / bh;
      let v = 244 - t * 26 + (big[i] - 0.5) * 8 + grain() * 4;
      if (t > 0.9) v -= 70 * (t - 0.9) / 0.1;
      return [v, v, v - 3];
    });
  })();

  // ----- roof shingles: courses of staggered tabs, granular, a dark line under each course -----
  const roof = (() => {
    const courses = 12, tabs = 9, ch = n / courses, tw = n / tabs, gap = Math.max(1, n / 256);
    const tone = Array.from({ length: courses * tabs }, () => (R() - 0.5) * 34);
    const big = fbm(n, 3, 4, R);
    return pixels(n, n, (x, y, i) => {
      const row = Math.floor(y / ch), off = row % 2 ? tw / 2 : 0;
      const bx = (x + off) % n, col = Math.floor(bx / tw);
      const t = (y - row * ch) / ch;
      let v = 176 + tone[(row * tabs + col) % tone.length] + (big[i] - 0.5) * 22 + grain() * 20;
      if (t > 0.86) v -= 80;
      else if (t > 0.45 && bx - col * tw < gap * 1.5) v -= 60;
      return [v, v, v];
    });
  })();

  // ----- leaves: dappled clusters for tree crowns and hedges -----
  const leaves = (() => {
    const m = n >> 1, a = noise(m, 24, R), b = noise(m, 48, R), big = fbm(m, 4, 3, R);
    return pixels(m, m, (_x, _y, i) => {
      const v = 175 + (a[i] - 0.5) * 120 + (b[i] - 0.5) * 70 + (big[i] - 0.5) * 40 + grain() * 10;
      return [v * 0.92, v, v * 0.85];
    });
  })();

  // ----- road paint wear: mostly paint, flecked and scuffed away in places -----
  const paint = (() => {
    const m = n >> 1, a = fbm(m, 8, 4, R);
    return pixels(m, m, (_x, _y, i) => { const v = a[i] + (R() - 0.5) * 0.25 > 0.3 ? 255 : 0; return [v, v, v]; });
  })();

  // ----- glass: a sash window (left) and a shop front (right) -----
  const gw = n, gh = n >> 1, half = gw / 2;
  const glassCv = document.createElement('canvas');
  glassCv.width = gw; glassCv.height = gh;
  {
    const c = glassCv.getContext('2d')!;
    const bar = Math.max(3, gw / 128);
    // the sash window
    if (night) {
      const g = c.createLinearGradient(0, 0, 0, gh);
      g.addColorStop(0, '#FFE9C2'); g.addColorStop(0.55, '#F2BF7E'); g.addColorStop(1, '#B9844C');
      c.fillStyle = g; c.fillRect(0, 0, half, gh);
      // curtains drawn to the sides
      c.fillStyle = 'rgba(120,60,30,.45)';
      c.fillRect(0, 0, half * 0.16, gh); c.fillRect(half * 0.84, 0, half * 0.16, gh);
      c.fillStyle = '#4A3A2C';
    } else {
      const g = c.createLinearGradient(0, 0, 0, gh);
      g.addColorStop(0, '#C9D8E2'); g.addColorStop(0.45, '#7E95A6'); g.addColorStop(1, '#3D4A55');
      c.fillStyle = g; c.fillRect(0, 0, half, gh);
      // a dim room behind, a net curtain, and a streak of sky
      c.fillStyle = 'rgba(30,34,38,.35)'; c.fillRect(0, gh * 0.5, half, gh * 0.5);
      c.fillStyle = 'rgba(235,235,230,.25)'; c.fillRect(0, gh * 0.55, half, gh * 0.45);
      c.save(); c.globalAlpha = 0.28; c.fillStyle = '#FFFFFF';
      c.beginPath(); c.moveTo(half * 0.15, 0); c.lineTo(half * 0.42, 0); c.lineTo(half * 0.1, gh); c.lineTo(-half * 0.17, gh); c.fill();
      c.restore();
      c.fillStyle = '#EDEBE4';
    }
    c.fillRect(half / 2 - bar / 2, 0, bar, gh);           // the meeting rail and glazing bars
    c.fillRect(0, gh * 0.48, half, bar * 1.4);
    c.fillRect(0, gh * 0.24 - bar / 2, half, bar * 0.6);
    c.fillRect(0, gh * 0.74 - bar / 2, half, bar * 0.6);
    // the shop front: a lit or shaded interior with shelves, three bays
    const x0 = half;
    if (night) {
      const g = c.createLinearGradient(0, 0, 0, gh);
      g.addColorStop(0, '#FFF6DE'); g.addColorStop(1, '#E2B87A');
      c.fillStyle = g; c.fillRect(x0, 0, half, gh);
    } else {
      const g = c.createLinearGradient(0, 0, 0, gh);
      g.addColorStop(0, '#9FB3C1'); g.addColorStop(0.3, '#55606A'); g.addColorStop(1, '#2C3036');
      c.fillStyle = g; c.fillRect(x0, 0, half, gh);
    }
    const goods = ['#C2563E', '#D9B44A', '#5D8A4E', '#3E6A9A', '#E8E2D2', '#8A5A8C'];
    for (let s = 0; s < 3; s++) {
      const y = gh * (0.42 + s * 0.2);
      c.fillStyle = night ? 'rgba(90,60,30,.55)' : 'rgba(0,0,0,.45)';
      c.fillRect(x0 + half * 0.04, y, half * 0.92, gh * 0.025);
      for (let k = 0; k < 22; k++) {
        const w = half * (0.015 + R() * 0.03), hh = gh * (0.06 + R() * 0.08);
        c.fillStyle = goods[Math.floor(R() * goods.length)];
        c.globalAlpha = night ? 0.85 : 0.5;
        c.fillRect(x0 + half * 0.05 + R() * half * 0.88, y - hh, w, hh);
      }
      c.globalAlpha = 1;
    }
    if (!night) {
      c.save(); c.globalAlpha = 0.22; c.fillStyle = '#FFFFFF';
      c.beginPath(); c.moveTo(x0 + half * 0.55, 0); c.lineTo(x0 + half * 0.75, 0); c.lineTo(x0 + half * 0.45, gh); c.lineTo(x0 + half * 0.25, gh); c.fill();
      c.restore();
    }
    c.fillStyle = night ? '#3A3430' : '#2E3134';
    for (const f of [1 / 3, 2 / 3]) c.fillRect(x0 + half * f - bar / 2, 0, bar, gh);
    c.fillRect(x0, gh * 0.18, half, bar);
  }
  const glass = tex(glassCv, false);
  glass.wrapS = glass.wrapT = THREE.ClampToEdgeWrapping;

  const all = {
    asphalt: tex(asphalt), paving: tex(paving), grass: tex(grass), brick: tex(brick), render: tex(render), siding: tex(siding),
    roof: tex(roof), leaves: tex(leaves), paint: tex(paint, true, false), glass,
  };
  return {
    scale: { asphalt: 5, paving: 3, grass: 7, brick: 1.8, render: 4, siding: 2.4, roof: 3, leaves: 1.4, paint: 1.6 },
    ...all,
    dispose() { for (const t of Object.values(all)) t.dispose(); },
  };
}

/** The sky dome's texture (equirectangular, top half is the sky): a gradient, haze and clouds for the weather. */
export function skyTexture(weather: 'clear' | 'rain' | 'night', top: string, horizon: string, lowPower: boolean): THREE.CanvasTexture {
  const w = lowPower ? 512 : 1024, h = w / 2;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  const R = rng(weather === 'rain' ? 41 : weather === 'night' ? 7 : 1234);
  const g = c.createLinearGradient(0, 0, 0, h / 2);
  const mid = '#' + new THREE.Color(top).lerp(new THREE.Color(horizon), 0.45).getHexString();
  g.addColorStop(0, top); g.addColorStop(0.62, mid); g.addColorStop(0.94, horizon); g.addColorStop(1, horizon);
  c.fillStyle = g; c.fillRect(0, 0, w, h / 2);
  c.fillStyle = horizon; c.fillRect(0, h / 2, w, h / 2);
  const gauss = () => (R() + R() + R() - 1.5) / 1.5;
  /** One soft puff, stretched sideways to undo the dome's squeeze towards the zenith; wraps round. */
  const puff = (x: number, y: number, r: number, flat: number, rgb: string, a: number) => {
    const lat = (0.5 - y / h) * Math.PI, sx = 1 / Math.max(0.25, Math.cos(lat));
    for (const rep of [-w, 0, w]) {
      const px = x + rep;
      if (px < -r * sx * 2 || px > w + r * sx * 2) continue;
      c.save();
      c.translate(px, y); c.scale(sx * flat, 1);
      const g2 = c.createRadialGradient(0, 0, 0, 0, 0, r);
      g2.addColorStop(0, `rgba(${rgb},${a})`); g2.addColorStop(0.55, `rgba(${rgb},${a * 0.6})`); g2.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g2;
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  };
  /** A cloud: a flat-bottomed heap of puffs, a little shadow underneath, bright on top. */
  const cloud = (cx: number, cy: number, size: number, top: string, under: string, a: number) => {
    for (let k = 0; k < 18; k++) puff(cx + gauss() * size * 1.4, cy + Math.abs(gauss()) * size * 0.1, size * (0.3 + R() * 0.3), 2.2, under, a * 0.5);
    for (let k = 0; k < 26; k++) puff(cx + gauss() * size * 1.2, cy - Math.abs(gauss()) * size * 0.45, size * (0.22 + R() * 0.32), 1.6, top, a);
  };
  if (weather === 'clear') {
    for (let k = 0; k < 15; k++) {
      const y = h * (0.28 + R() * 0.19), s = ((y - h * 0.24) / (h * 0.26)) ** 1.5;   // smaller and flatter towards the horizon
      cloud(R() * w, y, (w * 0.04 * (1 - s * 0.6)) + 4, '255,255,255', '200,208,222', 0.32);
    }
    // haze low down
    const hz = c.createLinearGradient(0, h * 0.38, 0, h * 0.5);
    hz.addColorStop(0, 'rgba(236,240,240,0)'); hz.addColorStop(1, 'rgba(236,238,236,.6)');
    c.fillStyle = hz; c.fillRect(0, h * 0.38, w, h * 0.12);
  } else if (weather === 'rain') {
    for (let k = 0; k < 90; k++) {
      const y = h * (0.04 + R() * 0.45);
      cloud(R() * w, y, w * 0.06, '150,158,168', '92,100,112', 0.55);
    }
  } else {
    for (let k = 0; k < 12; k++) {
      const y = h * (0.2 + R() * 0.26);
      cloud(R() * w, y, w * 0.05, '44,54,80', '24,30,48', 0.5);
    }
    const hz = c.createLinearGradient(0, h * 0.42, 0, h * 0.5);
    hz.addColorStop(0, 'rgba(255,170,90,0)'); hz.addColorStop(1, 'rgba(255,170,90,.18)');   // the glow of the next town
    c.fillStyle = hz; c.fillRect(0, h * 0.42, w, h * 0.08);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
