// Small helpers for the 3D drive: merging lots of little low-poly shapes into one mesh (one draw call),
// flat-shaded materials, soft textures and a label atlas for signs.
//
// Units are metres. The town's map units are 10 cm: x → X, y → Z, and up is +Y (so the map seen from above
// is not mirrored). A map heading a (0 = +x, +PI/2 = +y) is a three.js rotation.y of PI/2 - a.

import * as THREE from 'three';

export const S = 0.1;
export const yawOf = (a: number) => Math.PI / 2 - a;

const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _nm = new THREE.Matrix3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

/** Non-indexed position + normal arrays of a geometry, ready to copy many times. */
interface Shape { pos: Float32Array; nor: Float32Array }
const shapeCache = new WeakMap<THREE.BufferGeometry, Shape>();
function shapeOf(g: THREE.BufferGeometry): Shape {
  let s = shapeCache.get(g);
  if (!s) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.getAttribute('normal')) ng.computeVertexNormals();
    s = { pos: (ng.getAttribute('position').array as Float32Array).slice(), nor: (ng.getAttribute('normal').array as Float32Array).slice() };
    shapeCache.set(g, s);
  }
  return s;
}

/** Unit shapes, base on y = 0 where that makes sense. */
export const SHAPES = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8).translate(0, 0.5, 0),
  cyl12: new THREE.CylinderGeometry(0.5, 0.5, 1, 12).translate(0, 0.5, 0),
  cone6: new THREE.ConeGeometry(0.5, 1, 6).translate(0, 0.5, 0),
  ico: new THREE.IcosahedronGeometry(1, 0),
  ico1: new THREE.IcosahedronGeometry(1, 1),
  /** A flat square facing up. */
  flat: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  /** A flat disc facing up. */
  disc: new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2),
};

/**
 * Collects coloured triangles; build() makes one BufferGeometry with a colour per vertex.
 * UVs: `false` none, `true` given per quad (signs, windows), or a number: box-projected from world positions,
 * that many metres per texture repeat (walls, roofs, paving: a tiling texture with no seams to line up).
 */
export class Merge {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private uv: number[] | null;
  private world: number;

  constructor(uv: boolean | number = false) {
    this.uv = uv === false ? null : [];
    this.world = typeof uv === 'number' ? 1 / uv : 0;
  }

  get empty() { return this.pos.length === 0; }
  get vertices() { return this.pos.length / 3; }

  /** Box-projected UVs for the last triangle (its three vertices are already pushed). */
  private worldUv() {
    const p = this.pos, i = p.length - 9, k = this.world;
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2];
    const bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const nx = Math.abs(ay * bz - az * by), ny = Math.abs(az * bx - ax * bz), nz = Math.abs(ax * by - ay * bx);
    for (let j = 0; j < 3; j++) {
      const x = p[i + j * 3], y = p[i + j * 3 + 1], z = p[i + j * 3 + 2];
      // walls: along the wall and up; tops and slopes: across and down the slope (so roof courses run along the ridge)
      if (ny > nx && ny > nz) { if (nx > nz) this.uv!.push(z * k, x * k); else this.uv!.push(x * k, z * k); }
      else if (nx > nz) this.uv!.push(z * k, y * k);
      else this.uv!.push(x * k, y * k);
    }
  }

  /** Add a geometry with a transform and a colour. */
  geo(g: THREE.BufferGeometry, m: THREE.Matrix4, color: THREE.ColorRepresentation) {
    const s = shapeOf(g);
    _c.set(color);
    _nm.getNormalMatrix(m);
    for (let i = 0; i < s.pos.length; i += 3) {
      _v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyMatrix4(m);
      _n.set(s.nor[i], s.nor[i + 1], s.nor[i + 2]).applyMatrix3(_nm).normalize();
      this.pos.push(_v.x, _v.y, _v.z);
      this.nor.push(_n.x, _n.y, _n.z);
      this.col.push(_c.r, _c.g, _c.b);
      if (this.world) { if (i % 9 === 6) this.worldUv(); } else if (this.uv) this.uv.push(0, 0);
    }
    return this;
  }

  /** Add a shape placed at (x, y, z), scaled, turned round Y (then X, Z). */
  add(g: THREE.BufferGeometry, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: THREE.ColorRepresentation, rotY = 0, rotX = 0, rotZ = 0) {
    _e.set(rotX, rotY, rotZ, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    return this.geo(g, _m, color);
  }

  /** An axis-aligned (or Y-turned) box whose base sits at y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, rotY = 0) {
    return this.add(SHAPES.box, x, y, z, w, h, d, color, rotY);
  }

  /** One triangle (counter-clockwise seen from the side it faces). */
  tri(a: THREE.Vector3Like, b: THREE.Vector3Like, c: THREE.Vector3Like, color: THREE.ColorRepresentation, uvs?: [number, number][]) {
    _c.set(color);
    const ab = new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z), ac = new THREE.Vector3(c.x - a.x, c.y - a.y, c.z - a.z);
    const n = ab.cross(ac).normalize();
    for (const p of [a, b, c]) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.col.push(_c.r, _c.g, _c.b); }
    if (this.uv) {
      if (this.world && !uvs) this.worldUv();
      else { const u = uvs ?? [[0, 0], [0, 0], [0, 0]]; for (const [s, t] of u) this.uv.push(s, t); }
    }
    return this;
  }

  /** A quad a-b-c-d (counter-clockwise seen from the side it faces). */
  quad(a: THREE.Vector3Like, b: THREE.Vector3Like, c: THREE.Vector3Like, d: THREE.Vector3Like, color: THREE.ColorRepresentation, uv?: [number, number, number, number]) {
    if (uv) {
      const [u0, v0, u1, v1] = uv;
      this.tri(a, b, c, color, [[u0, v0], [u1, v0], [u1, v1]]);
      return this.tri(a, c, d, color, [[u0, v0], [u1, v1], [u0, v1]]);
    }
    this.tri(a, b, c, color);
    return this.tri(a, c, d, color);
  }

  /** A flat convex polygon, turned to face away from `inside` (so winding never matters). */
  poly(pts: THREE.Vector3[], color: THREE.ColorRepresentation, inside: THREE.Vector3, uv?: [number, number, number, number]) {
    const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0]));
    const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
    let p = pts;
    let uvs: [number, number][] | null = uv ? [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]] : null;
    if (n.dot(c.sub(inside)) < 0) { p = [...pts].reverse(); if (uvs) uvs = [...uvs].reverse(); }
    for (let i = 1; i < p.length - 1; i++) this.tri(p[0], p[i], p[i + 1], color, uvs ? [uvs[0], uvs[i], uvs[i + 1]] : undefined);
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export { V };

/** Flat-shaded colour-per-vertex material (the whole town is one of these). */
export const vertexLambert = (opts: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...opts });

/** A canvas texture drawn by `draw`, in sRGB. */
export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d')!;
  draw(ctx);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A soft round blob, white in the middle fading out (glows, shadows, puffs). */
export function softDot(size = 64, inner = 0): THREE.CanvasTexture {
  return canvasTexture(size, size, (c) => {
    const g = c.createRadialGradient(size / 2, size / 2, inner * size / 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
  });
}

/** A soft-edged rectangle (baked shadows under buildings). */
export function softRect(size = 64, edge = 0.22): THREE.CanvasTexture {
  return canvasTexture(size, size, (c) => {
    const img = c.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const dx = Math.min(x + 0.5, size - x - 0.5) / size, dy = Math.min(y + 0.5, size - y - 0.5) / size;
      const a = Math.min(1, dx / edge) * Math.min(1, dy / edge);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(255 * a * a * (3 - 2 * a));
    }
    c.putImageData(img, 0, 0);
  });
}

export const FONT = 'Fredoka, Nunito, system-ui, sans-serif';

/** Signs packed in one canvas: allocate a cell, draw into it, get its UV rectangle. */
export class LabelAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  /** Shelves: rows of cells of about the same height, filled left to right. */
  private shelves: { y: number; h: number; x: number }[] = [];
  private next = 0;
  private cells: { x: number; y: number; w: number; h: number; draw: (c: CanvasRenderingContext2D, w: number, h: number) => void }[] = [];
  readonly texture: THREE.CanvasTexture;

  constructor(readonly size = 1024) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  private paint(k: (typeof this.cells)[number]) {
    const c = this.ctx;
    c.save();
    c.translate(k.x, k.y);
    c.beginPath(); c.rect(0, 0, k.w, k.h); c.clip();
    c.clearRect(0, 0, k.w, k.h);
    k.draw(c, k.w, k.h);
    c.restore();
  }

  /** Reserve w × h pixels and draw there; returns [u0, v0, u1, v1] (v up, as three.js wants). */
  cell(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): [number, number, number, number] {
    let shelf = this.shelves.find((s) => s.h >= h && s.h <= h * 1.3 && s.x + w <= this.size);
    if (!shelf) {
      shelf = { y: this.next, h, x: 0 };
      this.next += h + 2;
      this.shelves.push(shelf);
      if (this.next > this.size + 2) console.warn('LabelAtlas: out of room');
    }
    const x = shelf.x, y = shelf.y;
    shelf.x += w + 2;
    const k = { x, y, w, h, draw };
    this.cells.push(k);
    this.paint(k);
    const S2 = this.size;
    return [(x + 0.5) / S2, 1 - (y + h - 0.5) / S2, (x + w - 0.5) / S2, 1 - (y + 0.5) / S2];
  }

  /** Draw every cell again (once web fonts have arrived) and upload. */
  redraw() {
    for (const k of this.cells) this.paint(k);
    this.texture.needsUpdate = true;
  }

  /** A sign: rounded board in `bg`, text in `fg`, auto-fitted. */
  sign(text: string, w: number, h: number, bg: string, fg: string, opts: { border?: string; font?: string; weight?: number } = {}) {
    return this.cell(w, h, (c) => {
      c.fillStyle = opts.border ?? bg;
      roundRect(c, 0, 0, w, h, h * 0.22); c.fill();
      if (opts.border) { c.fillStyle = bg; roundRect(c, h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16, h * 0.16); c.fill(); }
      c.fillStyle = fg;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      fitText(c, text, w * 0.86, Math.floor(h * 0.62), (p) => `${opts.weight ?? 700} ${p}px ${opts.font ?? FONT}`);
      c.fillText(text, w / 2, h / 2 + h * 0.02);
    });
  }
}

/** Set the largest font (from `px` down) at which `text` fits in `maxW`; returns the size used. */
export function fitText(c: CanvasRenderingContext2D, text: string, maxW: number, px: number, font: (px: number) => string): number {
  c.font = font(px);
  while (px > 8 && c.measureText(text).width > maxW) { px -= 1; c.font = font(px); }
  return px;
}

export function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** A text sprite (speech bubbles, "Bump!", names). Height in metres; width follows the text. */
export function textSprite(text: string, o: { bg?: string; fg?: string; stroke?: string; height?: number; px?: number; depthTest?: boolean } = {}): THREE.Sprite {
  const px = o.px ?? 64;
  const meas = document.createElement('canvas').getContext('2d')!;
  meas.font = `700 ${px}px ${FONT}`;
  const tw = Math.ceil(meas.measureText(text).width);
  const pad = o.bg ? px * 0.55 : px * 0.2;
  const w = tw + pad * 2, h = Math.round(px * 1.5);
  const tex = canvasTexture(w, h, (c) => {
    if (o.bg) {
      c.fillStyle = o.stroke ?? '#2B2118';
      roundRect(c, 0, 0, w, h, h / 2); c.fill();
      c.fillStyle = o.bg;
      roundRect(c, 4, 4, w - 8, h - 8, h / 2 - 4); c.fill();
    }
    c.font = `700 ${px}px ${FONT}`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!o.bg) { c.lineWidth = px * 0.16; c.strokeStyle = o.stroke ?? '#FFFFFF'; c.lineJoin = 'round'; c.strokeText(text, w / 2, h / 2 + px * 0.05); }
    c.fillStyle = o.fg ?? '#2B2118';
    c.fillText(text, w / 2, h / 2 + px * 0.05);
  });
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: o.depthTest ?? false, depthWrite: false, fog: false });
  const sp = new THREE.Sprite(mat);
  const H = o.height ?? 0.6;
  sp.scale.set(H * (w / h), H, 1);
  sp.renderOrder = 10;
  return sp;
}

/** Small deterministic random numbers (so the town looks the same every drive). */
export function rng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** A stable small hash of a string. */
export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Mix two colours. */
export function mix(a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, t: number): string {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}
