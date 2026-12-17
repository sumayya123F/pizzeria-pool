// Out in town on foot (no car): you, as your toy person, in place of the car. The drive's scene treats you like
// a car (CarModel: a root it moves, a pose each frame), so the camera, the town and arriving at places all work
// the same; here the legs and arms swing with your speed instead of wheels turning.

import * as THREE from 'three';
import type { Look } from '../../../game/shop';
import { HATCH, type CarModel } from './car';
import { buildYou } from './walker';
import { toon } from './kit';
import type { GearId } from '../../../game/gear';

/** Where your eyes are (you-local metres) and where they look, for the first-person view on foot. */
export const FOOT_EYE: [number, number, number] = [0, 1.5, 0.12];
export const FOOT_LOOK: [number, number, number] = [0, 1.35, 10];

export interface FootModel extends CarModel {
  /** Your hand holding the lead (world position). */
  hand(out: THREE.Vector3): THREE.Vector3;
}

/** `gear`: what you took from the drawer at home; `wet`: it's raining or snowing (up goes the umbrella). */
export function buildFootModel(look: Look, gear: readonly GearId[] = [], wet = false): FootModel {
  const mat = toon();
  const you = buildYou(look, mat, { hat: false, gear, open: wet && gear.includes('umbrella') });
  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);
  chassis.add(you.group);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.4, 18).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.2, depthWrite: false }));
  shadow.position.y = 0.02;
  root.add(shadow);
  let walkT = 0, hop = 0, hopV = 0;
  const handLocal = new THREE.Vector3(0.34, 0.85, 0.12);
  return {
    root, chassis, shape: HATCH,
    pose(dt, steer, speed) {
      // a stride every ~0.7 m: faster walking swings the legs faster
      const sp = Math.abs(speed);
      walkT = sp > 0.2 ? walkT + dt * Math.min(14, 4 + sp * 2.6) * Math.sign(speed) : 0;
      const swing = Math.sin(walkT) * Math.min(0.75, 0.25 + sp * 0.12);
      you.legs[0].rotation.x = swing; you.legs[1].rotation.x = -swing;
      you.arms[0].rotation.x = -swing * 0.8;
      // the right hand holds the lead a little forward
      you.arms[1].rotation.x = swing * 0.3 - 0.35;
      you.group.rotation.z = -steer * 0.06 * Math.min(1, sp / 3);
      // bouncing a little as you go, and the hop
      hopV -= 18 * dt; hop = Math.max(0, hop + hopV * dt); if (hop === 0) hopV = 0;
      you.group.position.y = hop + (sp > 0.2 ? Math.abs(Math.sin(walkT)) * 0.04 : 0);
    },
    lights() { /* no headlights on foot */ },
    hop(h) { hopV = Math.max(hopV, Math.min(3, h * 1.6)); },
    // through your own eyes: you don't see your own head
    setInside(inside) { you.group.visible = !inside; shadow.visible = !inside; },
    hand(out) { return chassis.localToWorld(out.copy(handLocal)); },
    dispose() {
      you.geos.forEach((g) => g.dispose());
      you.dispose();
      shadow.geometry.dispose(); (shadow.material as THREE.Material).dispose();
      mat.dispose();
    },
  };
}
