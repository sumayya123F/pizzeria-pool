// Riding in someone else's car (a police car taking you to prison, a taxi, a friend's car): a car with see-through
// glass, the driver at the wheel and you in your seat, so the camera above and behind can look in and see you both.
// The drive's renderer swaps it in for your own car while the ride lasts (scene.ts).

import * as THREE from 'three';
import type { Look } from '../../../game/shop';
import type { RideView } from '../driveView';
import { HATCH, PLAYER_SHAPES, buildCar, type CarModel, type CarShape } from './car';
import { Merge, SHAPES, roundBox, toon } from './kit';
import { buildYou } from './walker';

export type { RideView };

export interface RideCar {
  model: CarModel;
  /** Your eye and where you look, car-local (the camera's "your seat" view). */
  eye: THREE.Vector3;
  look: THREE.Vector3;
  /** The police light bar's flash (0 … 1 phase); nothing for other cars. */
  flash(t: number): void;
  /** The camera is in your seat: hide you and the roof sign (they'd fill the view). */
  inside(on: boolean): void;
  dispose(): void;
}

/** How big the people are in the car (the cars are toys: so are the people in them). */
const SIT = 0.76;

/** Someone sitting in a car seat: legs forward, the driver's hands up on the wheel. */
function seated(look: Look, mat: THREE.Material, hands: 'wheel' | 'lap', hat?: 'police' | 'cab') {
  const p = buildYou(look, mat, { hat: false });
  for (const leg of p.legs) leg.rotation.x = -Math.PI / 2;
  for (const arm of p.arms) arm.rotation.x = hands === 'wheel' ? -1.25 : -0.45;
  const geos = [...p.geos];
  if (hat) {
    const m = new Merge();
    if (hat === 'police') {
      m.add(SHAPES.cyl16, 0, 1.58, -0.01, 0.54, 0.14, 0.54, '#1E2A55');
      m.add(SHAPES.cyl16, 0, 1.69, -0.01, 0.6, 0.05, 0.6, '#1E2A55');
      m.add(SHAPES.cyl16, 0, 1.6, 0.14, 0.44, 0.03, 0.34, '#11182F');
      m.add(SHAPES.ballLo, 0, 1.64, 0.27, 0.05, 0.06, 0.02, '#F2C230');
    } else {
      m.add(SHAPES.cyl16, 0, 1.6, -0.02, 0.55, 0.1, 0.55, '#3A3A40');
      m.add(SHAPES.cyl16, 0, 1.58, 0.14, 0.42, 0.03, 0.3, '#2A2A30');
    }
    const g = m.build();
    geos.push(g);
    p.group.add(new THREE.Mesh(g, mat));
  }
  p.group.scale.setScalar(SIT);
  return { group: p.group, geos };
}

/** The car for a ride, with its driver and you inside. */
export function buildRideCar(v: RideView): RideCar {
  const shape: CarShape = PLAYER_SHAPES[v.model ?? ''] ?? HATCH;
  const model = buildCar(shape, { paint: v.paint, see: true, logo: false, work: 'none', outline: true });
  const mat = toon();
  const geos: THREE.BufferGeometry[] = [];
  const [ex, , ez] = shape.eye;
  // seated: hips down in the body, head up in the glass
  // a booster seat: heads and shoulders above the doors, as you'd see people in a real car
  const seatY = shape.body.y + shape.body.hy * 0.05 - 0.58 * SIT + 0.14;
  const driver = seated(v.driver, mat, 'wheel', v.hat);
  driver.group.position.set(ex, seatY, ez + 0.08);
  geos.push(...driver.geos);
  const B = shape.bubble ?? { z: shape.body.z, hz: shape.body.hz * 0.6 };
  const backZ = Math.max(B.z - B.hz + 0.42, ez - 0.78);
  const meAt = v.back ? new THREE.Vector3(-ex * 0.9, seatY + 0.02, backZ) : new THREE.Vector3(-ex, seatY, ez + 0.08);
  const me = seated(v.me, mat, 'lap');
  me.group.position.copy(meAt);
  geos.push(...me.geos);
  model.chassis.add(driver.group, me.group);
  const roof = new THREE.Group();
  model.chassis.add(roof);

  // on the roof: the police light bar, or the taxi sign
  let flash = (_t: number) => { /* no lights */ };
  const extra: THREE.Material[] = [];
  if (v.sign) {
    const top = (shape.bubble ? shape.bubble.y + shape.bubble.hy : shape.body.y + shape.body.hy) - 0.04;
    const z = shape.bubble ? shape.bubble.z : 0;
    if (v.sign === 'police') {
      const base = new Merge();
      base.add(roundBox(1.0, 0.08, 0.3, 0.04), 0, top, z, 1, 1, 1, '#2B2E33');
      const bg = base.build();
      geos.push(bg);
      roof.add(new THREE.Mesh(bg, mat));
      const red = toon({ emissive: '#FF2A2A', emissiveIntensity: 0 }), blue = toon({ emissive: '#2A6BFF', emissiveIntensity: 0 });
      extra.push(red, blue);
      const lamp = (m: THREE.Material, x: number, c: string) => {
        const lm = new Merge();
        lm.add(roundBox(0.42, 0.16, 0.26, 0.06), x, top + 0.07, z, 1, 1, 1, c);
        const g = lm.build();
        geos.push(g);
        roof.add(new THREE.Mesh(g, m));
      };
      lamp(red, -0.24, '#E0302B');
      lamp(blue, 0.24, '#2F6FE0');
      flash = (t) => {
        const on = Math.floor(t * 6) % 2 === 0;
        (red as THREE.MeshToonMaterial).emissiveIntensity = on ? 1.6 : 0.15;
        (blue as THREE.MeshToonMaterial).emissiveIntensity = on ? 0.15 : 1.6;
      };
    } else {
      const sm = new Merge();
      sm.add(roundBox(0.62, 0.24, 0.26, 0.06), 0, top, z, 1, 1, 1, '#FFD23F');
      for (let k = 0; k < 6; k++) sm.add(SHAPES.box, -0.25 + k * 0.1, top + 0.04, z, 0.05, 0.05, 0.27, k % 2 ? '#FFFFFF' : '#1F2233');
      const g = sm.build();
      geos.push(g);
      roof.add(new THREE.Mesh(g, mat));
    }
  }

  // your seat's view: from your head, looking ahead past the driver
  const headY = meAt.y + 1.45 * SIT;
  const eye = new THREE.Vector3(meAt.x * 0.9, headY + 0.04, meAt.z + 0.05);
  const look = new THREE.Vector3(meAt.x * 0.3, headY - 0.15, 10);
  return {
    model, eye, look, flash,
    inside(on) { me.group.visible = !on; roof.visible = !on; },
    dispose() {
      model.dispose();
      for (const g of geos) g.dispose();
      mat.dispose();
      for (const m of extra) m.dispose();
    },
  };
}
