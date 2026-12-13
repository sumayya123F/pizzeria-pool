// Other players' cars in the 3D drive (driving together in multiplayer): each one in its own model and paint,
// with a name tag that stays readable from afar and a "BEEP!" when they honk. Positions arrive already smoothed
// (src/mp/drivers.ts); this only builds, places and poses the models.

import * as THREE from 'three';
import type { OtherCar } from '../driveView';
import { HATCH, PLAYER_SHAPES, SPORT, buildCar, type CarModel, type CarWork } from './car';
import { S, textSprite, yawOf } from './kit';

interface Remote {
  key: string; model: CarModel; tag: THREE.Sprite; tagH: number; beep: THREE.Sprite; yaw: number; a: number; v: number; steer: number;
  /** a police car's light bar: red and blue, taking turns */
  bar?: { red: THREE.MeshBasicMaterial; blue: THREE.MeshBasicMaterial; glow: THREE.PointLight; t: number };
}

const WORKS = new Set(['none', 'pizza', 'icecream', 'bakery', 'salon', 'cafe']);
/** What floats over a car: their name, or where they went in. */
export const tagText = (c: OtherCar) => (c.police ? '🚨 Police' : c.home ? `🏠 ${c.name} is home` : c.place ? `${c.name} is in ${c.place}` : c.pizza ? `🍕 ${c.name}` : c.name);
const disposeSprite = (s: THREE.Sprite) => { (s.material as THREE.SpriteMaterial).map?.dispose(); s.material.dispose(); };

export interface RemoteCars {
  update(cars: readonly OtherCar[], dt: number, o: { camera: THREE.Camera; lights: boolean; reduced: boolean }): void;
  dispose(): void;
}

export function createRemoteCars(scene: THREE.Scene, o: { lowPower: boolean; castShadows: (x: THREE.Object3D) => void }): RemoteCars {
  const live = new Map<string, Remote>();
  const tmp = new THREE.Vector3();

  const build = (c: OtherCar): Remote => {
    const fast = c.model === 'sport';
    const shape = PLAYER_SHAPES[c.model] ?? (fast ? SPORT : HATCH);
    const model = buildCar(shape, { paint: c.color, work: (WORKS.has(c.work ?? '') ? c.work : 'pizza') as CarWork, roofSign: c.roofSign, stripes: fast, wing: fast, scale: fast ? 0.98 : 1, detail: o.lowPower ? 'low' : 'full' });
    o.castShadows(model.root);
    let bar: Remote['bar'];
    if (c.police) {
      // a light bar across the roof, and a glow that lights up the road round it
      const top = new THREE.Box3().setFromObject(model.chassis).max.y;
      const red = new THREE.MeshBasicMaterial({ color: '#FF2A3A' }), blue = new THREE.MeshBasicMaterial({ color: '#2F6BFF' });
      const box = new THREE.BoxGeometry(0.42, 0.16, 0.26);
      const l = new THREE.Mesh(box, red), r = new THREE.Mesh(box, blue);
      l.position.set(-0.24, top + 0.06, 0); r.position.set(0.24, top + 0.06, 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.3), new THREE.MeshBasicMaterial({ color: '#1F2937' }));
      base.position.set(0, top - 0.01, 0);
      const glow = new THREE.PointLight('#FF2A3A', 0, 16, 1.6);
      glow.position.set(0, top + 0.4, 0);
      model.chassis.add(base, l, r, glow);
      bar = { red, blue, glow, t: 0 };
    }
    const tag = textSprite(tagText(c), c.police ? { bg: '#1E3A8A', fg: '#FFFFFF', stroke: '#FF2A3A', height: 0.62, px: 48 } : { bg: '#FFFFFF', stroke: c.color, height: 0.62, px: 48 });
    const beep = textSprite('BEEP!', { bg: '#FFF4C2', height: 0.75 });
    beep.visible = false;
    scene.add(model.root, tag, beep);
    return { key: '', model, tag, tagH: 0.62, beep, yaw: yawOf(c.a), a: c.a, v: c.v, steer: 0, bar };
  };
  const drop = (id: string) => {
    const r = live.get(id);
    if (!r) return;
    scene.remove(r.model.root, r.tag, r.beep);
    r.model.dispose(); disposeSprite(r.tag); disposeSprite(r.beep);
    if (r.bar) { r.bar.red.dispose(); r.bar.blue.dispose(); }
    live.delete(id);
  };

  return {
    update(cars, dt, { camera, lights, reduced }) {
      const seen = new Set<string>();
      for (const c of cars) {
        seen.add(c.id);
        const key = `${c.model}|${c.color}|${c.roofSign}|${c.work}|${tagText(c)}|${!!c.police}`;
        let r = live.get(c.id);
        if (r && r.key !== key) { drop(c.id); r = undefined; }
        if (!r) { r = build(c); r.key = key; live.set(c.id, r); }
        const root = r.model.root;
        root.position.set(c.x * S, 0, c.y * S);
        // turn rate → front wheels and a little lean, like the traffic
        let d = c.a - r.a; d = Math.atan2(Math.sin(d), Math.cos(d));
        const rate = dt > 0 ? d / dt : 0;
        r.steer += (THREE.MathUtils.clamp(rate * 0.35 * Math.sign(c.v || 1), -1, 1) - r.steer) * Math.min(1, dt * 8);
        const acc = dt > 0 ? (c.v - r.v) / dt : 0;
        r.a = c.a; r.v = c.v;
        r.yaw = yawOf(c.a);
        root.rotation.y = r.yaw;
        r.model.pose(dt, r.steer, c.v * S, reduced ? 0 : THREE.MathUtils.clamp(-rate * c.v * S * 0.004, -0.06, 0.06), reduced ? 0 : THREE.MathUtils.clamp(-acc * S * 0.006, -0.04, 0.04));
        r.model.lights(lights, acc < -60 || Math.abs(c.v) < 6, false);
        if (r.bar) {
          // red, blue, red, blue (slow and steady with reduced motion)
          r.bar.t += dt;
          const red = Math.floor(r.bar.t * (reduced ? 1.5 : 5)) % 2 === 0;
          r.bar.red.color.set(red ? '#FF2A3A' : '#5A1015');
          r.bar.blue.color.set(red ? '#16306E' : '#2F6BFF');
          r.bar.glow.color.set(red ? '#FF2A3A' : '#2F6BFF');
          r.bar.glow.intensity = lights ? 4 : 1.6;
        }
        // the name over the roof, bigger the further away it is, so you can find each other
        const dist = camera.position.distanceTo(tmp.set(c.x * S, 1.5, c.y * S));
        const k = THREE.MathUtils.clamp(dist / 16, 1, 5);
        const aspect = r.tag.scale.x / r.tag.scale.y;
        r.tag.scale.set(r.tagH * k * aspect, r.tagH * k, 1);
        r.tag.position.set(c.x * S, 2.55 + r.tagH * (k - 1) * 0.5, c.y * S);
        if (c.police) {
          // right behind you: no name over it, and never in the camera's face
          r.tag.visible = dist > 22;
          root.visible = camera.position.distanceTo(tmp.set(c.x * S, 0.8, c.y * S)) > 2.6;
        }
        r.beep.visible = c.horn > 0;
        if (r.beep.visible) {
          const fx = Math.cos(c.a), fy = Math.sin(c.a);
          r.beep.position.set(c.x * S + fx * 1.4 + fy * 1.2, 3.3 + r.tagH * (k - 1) + (reduced ? 0 : (1 - c.horn) * 0.6), c.y * S + fy * 1.4 - fx * 1.2);
          const bk = Math.min(k, 3);
          const ba = r.beep.scale.x / r.beep.scale.y;
          r.beep.scale.set(0.75 * bk * ba, 0.75 * bk, 1);
        }
      }
      for (const id of [...live.keys()]) if (!seen.has(id)) drop(id);
    },
    dispose() { for (const id of [...live.keys()]) drop(id); },
  };
}
