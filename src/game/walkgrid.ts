// Walking about on a flat floor with things in the way (walls, furniture): bump into them, and find a path round
// them (A* on a grid, then smoothed). Used inside the houses; distances are metres, x east and z south.

export interface P2 { x: number; z: number }
/** An axis-aligned box on the floor. */
export interface Box { x0: number; z0: number; x1: number; z1: number }

export interface WalkFloor {
  bounds: Box;
  walkable(p: P2): boolean;
  nearestWalkable(p: P2): P2;
  /** Push a body of radius r out of every box (and keep it inside the bounds). */
  collide(p: P2, r?: number): P2;
  /** A path from a to b round the boxes, ending exactly at b when b is walkable; [] if there's none. */
  pathTo(a: P2, b: P2): P2[];
}

export const BODY_R = 0.3;

export function makeFloor(bounds: Box, boxes: readonly Box[], cell = 0.25, bodyR = BODY_R): WalkFloor {
  const NX = Math.max(1, Math.round((bounds.x1 - bounds.x0) / cell)), NZ = Math.max(1, Math.round((bounds.z1 - bounds.z0) / cell));
  const g = new Uint8Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = bounds.x0 + (i + 0.5) * cell, z = bounds.z0 + (j + 0.5) * cell;
    const out = x < bounds.x0 + bodyR || x > bounds.x1 - bodyR || z < bounds.z0 + bodyR || z > bounds.z1 - bodyR;
    const hit = boxes.some((b) => x > b.x0 - bodyR && x < b.x1 + bodyR && z > b.z0 - bodyR && z < b.z1 + bodyR);
    g[j * NX + i] = out || hit ? 0 : 1;
  }
  const cellOf = (p: P2) => ({ i: Math.max(0, Math.min(NX - 1, Math.floor((p.x - bounds.x0) / cell))), j: Math.max(0, Math.min(NZ - 1, Math.floor((p.z - bounds.z0) / cell))) });
  const centre = (i: number, j: number): P2 => ({ x: bounds.x0 + (i + 0.5) * cell, z: bounds.z0 + (j + 0.5) * cell });
  const walkable = (p: P2) => {
    if (p.x < bounds.x0 || p.x > bounds.x1 || p.z < bounds.z0 || p.z > bounds.z1) return false;
    const { i, j } = cellOf(p);
    return g[j * NX + i] === 1;
  };
  const nearestWalkable = (p: P2): P2 => {
    if (walkable(p)) return p;
    const { i, j } = cellOf(p);
    for (let r = 1; r < Math.max(NX, NZ); r++) {
      let best: P2 | null = null, bd = Infinity;
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= NX || b >= NZ || !g[b * NX + a]) continue;
        const c = centre(a, b), d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d < bd) { bd = d; best = c; }
      }
      if (best) return best;
    }
    return p;
  };
  const collide = (p: P2, r = bodyR): P2 => {
    let x = Math.max(bounds.x0 + r, Math.min(bounds.x1 - r, p.x));
    let z = Math.max(bounds.z0 + r, Math.min(bounds.z1 - r, p.z));
    for (let pass = 0; pass < 2; pass++) for (const b of boxes) {
      const cx = Math.max(b.x0, Math.min(b.x1, x)), cz = Math.max(b.z0, Math.min(b.z1, z));
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (d > 1e-6) { x = cx + (dx / d) * r; z = cz + (dz / d) * r; continue; }
      const opts: [number, number, number][] = [[x - b.x0, b.x0 - r, z], [b.x1 - x, b.x1 + r, z], [z - b.z0, x, b.z0 - r], [b.z1 - z, x, b.z1 + r]];
      const [, ox, oz] = opts.sort((u, v) => u[0] - v[0])[0];
      x = ox; z = oz;
    }
    return { x, z };
  };
  const clear = (a: P2, b: P2) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (cell / 2));
    for (let k = 1; k < n; k++) if (!walkable({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n })) return false;
    return true;
  };
  const pathTo = (a: P2, b: P2): P2[] => {
    const s = cellOf(nearestWalkable(a)), t = cellOf(nearestWalkable(b));
    const key = (i: number, j: number) => j * NX + i;
    const start = key(s.i, s.j), goal = key(t.i, t.j);
    const gs = new Float32Array(NX * NZ).fill(Infinity), from = new Int32Array(NX * NZ).fill(-1), done = new Uint8Array(NX * NZ);
    const open: number[] = [start];
    gs[start] = 0;
    const h = (k: number) => Math.hypot((k % NX) - t.i, Math.floor(k / NX) - t.j);
    while (open.length) {
      let bi = 0;
      for (let k = 1; k < open.length; k++) if (gs[open[k]] + h(open[k]) < gs[open[bi]] + h(open[bi])) bi = k;
      const cur = open.splice(bi, 1)[0];
      if (cur === goal) break;
      if (done[cur]) continue;
      done[cur] = 1;
      const ci = cur % NX, cj = Math.floor(cur / NX);
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue;
        const nk = key(ni, nj);
        if (!g[nk] || done[nk]) continue;
        if (di && dj && (!g[key(ci + di, cj)] || !g[key(ci, cj + dj)])) continue;
        const ng = gs[cur] + (di && dj ? Math.SQRT2 : 1);
        if (ng < gs[nk]) { gs[nk] = ng; from[nk] = cur; open.push(nk); }
      }
    }
    if (goal !== start && from[goal] === -1) return [];
    const cells: P2[] = [];
    for (let k = goal; k !== -1; k = from[k]) cells.push(centre(k % NX, Math.floor(k / NX)));
    cells.reverse();
    cells[cells.length - 1] = walkable(b) ? b : cells[cells.length - 1];
    if (cells.length === 1) return cells;
    const out: P2[] = [];
    let i = 0;
    const first = walkable(a) ? a : cells[0];
    let at = first;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !clear(at, cells[j])) j--;
      out.push(cells[j]);
      at = cells[j];
      i = j;
    }
    return out;
  };
  return { bounds, walkable, nearestWalkable, collide, pathTo };
}
