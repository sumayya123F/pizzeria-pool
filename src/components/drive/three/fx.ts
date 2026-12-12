// Effects: rain round the camera, skid marks, dust and spray puffs, arrival confetti and the big beacon over the house.

import * as THREE from 'three';
import { ARRIVE_R, type House } from '../../../game/drive';
import { LAWN } from './town';
import { S, softDot } from './kit';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// ---------------------------------------------------------------------------------------------------------------
// Rain: streaks in a box that travels with the camera (Sunday Driver's particles.js)

export function createRain(count: number) {
  const BOX = 22, TOP = 18;
  const drops = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { drops[i * 3] = (Math.random() * 2 - 1) * BOX; drops[i * 3 + 1] = Math.random() * TOP; drops[i * 3 + 2] = (Math.random() * 2 - 1) * BOX; }
  const pos = new Float32Array(count * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: '#DCE6F2', transparent: true, opacity: 0.5, depthWrite: false });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  const wrap = (v: number, c: number) => { const d = v - c; return d > BOX ? v - BOX * 2 : d < -BOX ? v + BOX * 2 : v; };
  return {
    object: lines,
    update(dt: number, cam: THREE.Vector3, slow: boolean) {
      const fall = (slow ? 9 : 24) * dt;
      for (let i = 0; i < count; i++) {
        const x = wrap(drops[i * 3], cam.x), z = wrap(drops[i * 3 + 2], cam.z);
        let y = drops[i * 3 + 1] - fall;
        if (y < 0) y += TOP;
        drops[i * 3] = x; drops[i * 3 + 1] = y; drops[i * 3 + 2] = z;
        const j = i * 6;
        pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
        pos[j + 3] = x + 0.06; pos[j + 4] = y - (slow ? 0.35 : 0.7); pos[j + 5] = z;
      }
      lines.position.y = Math.max(0, cam.y - 8);
      geo.attributes.position.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Skid marks: a ring of dark dashes on the road

export function createSkids(max: number) {
  const geo = new THREE.PlaneGeometry(0.2, 0.62).rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: '#1A1C20', transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  let next = 0;
  return {
    object: mesh,
    add(x: number, z: number, yaw: number, y = 0.02) {
      _e.set(0, yaw, 0);
      _q.setFromEuler(_e);
      _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
      mesh.setMatrixAt(next, _m);
      next = (next + 1) % max;
      mesh.count = Math.min(max, mesh.count + 1);
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); mesh.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Puffs: dust off the grass, tyre smoke, rain spray, the thump of a bump, the whoosh of a boost

interface Puff { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s0: number; s1: number }

export function createPuffs(max: number) {
  // soft round billboards: every puff turns to face the camera
  const geo = new THREE.PlaneGeometry(1, 1);
  const tex = softDot(64, 0.25);
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: '#FFFFFF', transparent: true, opacity: 0.8, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const puffs: Puff[] = Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s0: 0, s1: 0 }));
  for (let i = 0; i < max; i++) { mesh.setColorAt(i, _c.set('#FFFFFF')); _m.makeScale(0, 0, 0); mesh.setMatrixAt(i, _m); }
  let next = 0;
  return {
    object: mesh,
    emit(x: number, y: number, z: number, o: { vx?: number; vy?: number; vz?: number; life?: number; s0?: number; s1?: number; color: string; spread?: number }) {
      const p = puffs[next];
      const sp = o.spread ?? 0.4;
      Object.assign(p, {
        x: x + (Math.random() - 0.5) * sp, y, z: z + (Math.random() - 0.5) * sp,
        vx: (o.vx ?? 0) + (Math.random() - 0.5) * 0.8, vy: o.vy ?? 0.8, vz: (o.vz ?? 0) + (Math.random() - 0.5) * 0.8,
        life: o.life ?? 0.9, max: o.life ?? 0.9, s0: (o.s0 ?? 0.15) * 2.2, s1: (o.s1 ?? 0.6) * 2.2,
      });
      mesh.setColorAt(next, _c.set(o.color));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      next = (next + 1) % max;
    },
    update(dt: number, camQ: THREE.Quaternion) {
      for (let i = 0; i < max; i++) {
        const p = puffs[i];
        if (p.life <= 0) { _m.makeScale(0, 0, 0); mesh.setMatrixAt(i, _m); continue; }
        p.life -= dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vx *= 1 - 2 * dt; p.vz *= 1 - 2 * dt;
        const k = 1 - Math.max(0, p.life) / p.max;
        const s = (p.s0 + (p.s1 - p.s0) * Math.min(1, k * 1.6)) * (k > 0.55 ? 1 - (k - 0.55) / 0.45 : 1);
        _m.compose(_p.set(p.x, p.y, p.z), camQ, _s.set(s, s, s));
        mesh.setMatrixAt(i, _m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); tex.dispose(); mesh.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Confetti: a burst of paper squares when the pizza arrives

const CONFETTI = ['#E63B2E', '#FFC94A', '#2F8F46', '#1E5FD8', '#F28BB0', '#FFFFFF', '#2FB59A', '#E59A6A'];

export function createConfetti(max: number) {
  const geo = new THREE.PlaneGeometry(0.14, 0.22);
  const mat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.frustumCulled = false;
  mesh.count = 0;
  const bits = Array.from({ length: max }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, wx: 0, wy: 0, life: 0 }));
  return {
    object: mesh,
    burst(x: number, y: number, z: number) {
      bits.forEach((b, i) => {
        const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 5;
        Object.assign(b, { x, y, z, vx: Math.cos(a) * sp, vy: 5 + Math.random() * 6, vz: Math.sin(a) * sp, rx: Math.random() * 6, ry: Math.random() * 6, wx: (Math.random() - 0.5) * 14, wy: (Math.random() - 0.5) * 14, life: 3 + Math.random() * 1.5 });
        mesh.setColorAt(i, _c.set(CONFETTI[i % CONFETTI.length]));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.count = max;
    },
    update(dt: number) {
      if (!mesh.count) return;
      let alive = 0;
      bits.forEach((b, i) => {
        b.life -= dt;
        if (b.life > 0) alive++;
        b.vy -= 9 * dt;
        b.vx *= 1 - 1.6 * dt; b.vz *= 1 - 1.6 * dt;
        if (b.vy < -1.6) b.vy = -1.6;            // paper flutters down slowly
        b.x += b.vx * dt; b.y = Math.max(LAWN + 0.03, b.y + b.vy * dt); b.z += b.vz * dt;
        b.rx += b.wx * dt; b.ry += b.wy * dt;
        _e.set(b.rx, b.ry, 0);
        _q.setFromEuler(_e);
        const s = b.life > 0 ? Math.min(1, b.life) : 0;
        _m.compose(_p.set(b.x, b.y, b.z), _q, _s.set(s, s, s));
        mesh.setMatrixAt(i, _m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (!alive) mesh.count = 0;
    },
    dispose() { geo.dispose(); mat.dispose(); mesh.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The beacon: a big bobbing arrow over the house, a column of light you can see over the roofs,
// and a ring on the road where to stop.

export function createBeacon(house: House) {
  const g = new THREE.Group();
  const yellow = new THREE.MeshBasicMaterial({ color: '#FFC94A', fog: false });
  const outline = new THREE.MeshBasicMaterial({ color: '#3A2600', side: THREE.BackSide, fog: false });
  const arrow = new THREE.Group();
  const head = new THREE.ConeGeometry(1.5, 2.2, 4).rotateX(Math.PI).translate(0, 1.1, 0);
  const shaft = new THREE.BoxGeometry(1.0, 2.2, 1.0).translate(0, 3.2, 0);
  for (const geo of [head, shaft]) {
    arrow.add(new THREE.Mesh(geo, yellow));
    const o = new THREE.Mesh(geo, outline);
    o.scale.setScalar(1.1);
    o.position.y = -0.1;
    arrow.add(o);
  }
  const door = new THREE.Vector3(house.door.x * S, 0, house.door.y * S);
  const mid = new THREE.Vector3((house.x + house.w / 2) * S, 0, (house.y + house.h / 2) * S);
  arrow.position.set(mid.x, 11, mid.z);
  g.add(arrow);

  // light column
  const colTex = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const x = c.getContext('2d')!;
    const gr = x.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,.9)');
    x.fillStyle = gr; x.fillRect(0, 0, 4, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const colMat = new THREE.MeshBasicMaterial({ map: colTex, color: '#FFD45C', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 60, 12, 1, true).translate(0, 30, 0), colMat);
  column.position.set(mid.x, 0, mid.z);
  g.add(column);

  // the ring where to stop
  const curb = new THREE.Vector3(house.curb.x * S, 0.03, house.curb.y * S);
  const ringR = (ARRIVE_R - 14) * S;
  const ringMat = new THREE.MeshBasicMaterial({ color: '#FFC94A', transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const ring = new THREE.Mesh(new THREE.RingGeometry(ringR - 0.35, ringR, 40).rotateX(-Math.PI / 2), ringMat);
  const fillMat = new THREE.MeshBasicMaterial({ map: softDot(64, 0.2), color: '#FFC94A', transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const fill = new THREE.Mesh(new THREE.CircleGeometry(ringR, 32).rotateX(-Math.PI / 2), fillMat);
  ring.position.copy(curb); fill.position.copy(curb);
  ring.renderOrder = 2; fill.renderOrder = 2;
  g.add(ring, fill);

  // a little red pin floating over the door, so you know which door
  const pinMat = new THREE.MeshLambertMaterial({ color: '#E63B2E', emissive: '#7A1A10' });
  const pin = new THREE.Group();
  pin.add(new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), pinMat));
  pin.add(new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.8, 10).rotateX(Math.PI).translate(0, -0.55, 0), pinMat));
  pin.position.set(door.x, LAWN + 3.4, door.z);
  g.add(pin);

  return {
    group: g,
    update(t: number, done: boolean, reduced: boolean, camDist: number) {
      const bob = reduced ? 0 : Math.sin(t * 2.6) * 0.6;
      const k = Math.max(1, Math.min(2.2, camDist / 60));
      arrow.position.y = 9.2 + (k - 1) * 6 + bob;
      arrow.rotation.y = reduced ? 0.4 : t * 1.4;
      // bigger (and higher) when far away, so you can always see it
      arrow.scale.setScalar(k);
      pin.position.y = LAWN + 3.4 + (reduced ? 0 : Math.abs(Math.sin(t * 3)) * 0.35);
      const pulse = reduced ? 1 : 1 + Math.sin(t * 4) * 0.06;
      ring.scale.set(pulse, 1, pulse);
      const c = done ? '#4BC46A' : '#FFC94A';
      ringMat.color.set(c); fillMat.color.set(c);
      colMat.opacity = (done ? 0.2 : 0.55) * Math.max(0.25, Math.min(1, (camDist - 12) / 30));
      arrow.visible = !done;
    },
    dispose() {
      g.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
      for (const m of [yellow, outline, colMat, ringMat, fillMat, pinMat]) m.dispose();
      colTex.dispose(); fillMat.map?.dispose();
    },
  };
}
