// Traffic lights in the cartoon town: a dark pole on the kerb by each stop line, a chunky box on top facing the
// traffic coming in, with red, amber and green lamps behind little visors. Only the lamps change each frame.

import * as THREE from 'three';
import { lightAt, signalsOf, type Light, type Signal } from '../../../game/lights';
import { Merge, S, SHAPES, roundBox, softDot, toon, yawOf } from './kit';

const ORDER: Light[] = ['red', 'amber', 'green'];
const ON: Record<Light, string> = { red: '#FF3B30', amber: '#FFB020', green: '#35E06A' };
const OFF: Record<Light, string> = { red: '#4A1E1C', amber: '#4A3816', green: '#183F24' };
const POLE = '#3A3F46', BOX = '#23262B';
/** Height of the box's middle (m) and the spacing of its lamps. */
const HEAD_Y = 3.7, STEP = 0.46;

export interface Signals3D { group: THREE.Group; update(t: number): void }

export function buildSignals3D(night: boolean, lowPower: boolean): Signals3D {
  const group = new THREE.Group();
  const posts = new Merge();
  const lampGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 14).rotateX(Math.PI / 2);
  const on = Object.fromEntries(ORDER.map((c) => [c, new THREE.MeshBasicMaterial({ color: ON[c], toneMapped: false })])) as unknown as Record<Light, THREE.Material>;
  const off = Object.fromEntries(ORDER.map((c) => [c, toon({ vertexColors: false, color: OFF[c] })])) as unknown as Record<Light, THREE.Material>;
  const dot = softDot(64, 0.35);
  const heads: { sig: Signal; phase: 0 | 1; lamps: THREE.Mesh[]; glow: THREE.Sprite; was: Light | null }[] = [];

  for (const sig of signalsOf()) {
    for (const ap of sig.approaches) {
      const x = ap.pole.x * S, z = ap.pole.y * S, rot = yawOf(ap.face);
      // the pole and the box (its front, +z, towards the traffic)
      posts.add(SHAPES.cyl8, x, 0, z, 0.32, 0.14, 0.32, POLE);
      posts.add(SHAPES.cyl8, x, 0, z, 0.14, HEAD_Y - 0.5, 0.14, POLE);
      const fx = Math.sin(rot), fz = Math.cos(rot);
      posts.add(roundBox(0.58, 1.5, 0.38, 0.09, 2), x, HEAD_Y - 0.75, z, 1, 1, 1, BOX, rot);
      // a white edge so it reads against the sky, and the little visors over each lamp
      posts.add(roundBox(0.66, 1.58, 0.32, 0.1, 2), x - fx * 0.05, HEAD_Y - 0.79, z - fz * 0.04, 1, 1, 1, '#F4F4F0', rot);
      // the red-light camera on top: a white housing with a dark lens looking down the lane at the stop line
      posts.add(SHAPES.cyl8, x, HEAD_Y + 0.1, z, 0.08, 0.55, 0.08, POLE);
      posts.add(roundBox(0.3, 0.26, 0.62, 0.06, 2), x + fx * 0.12, HEAD_Y + 0.72, z + fz * 0.12, 1, 1, 1, '#E9ECEF', rot, 0.18);
      posts.add(roundBox(0.38, 0.06, 0.72, 0.03, 1), x + fx * 0.14, HEAD_Y + 0.88, z + fz * 0.14, 1, 1, 1, '#9AA3AD', rot, 0.18);
      posts.add(SHAPES.cyl12, x + fx * 0.44, HEAD_Y + 0.66, z + fz * 0.44, 0.17, 0.05, 0.17, '#111418', rot, Math.PI / 2 + 0.18);
      posts.add(SHAPES.ball, x + fx * 0.3 + fz * 0.1, HEAD_Y + 0.82, z + fz * 0.3 - fx * 0.1, 0.05, 0.05, 0.05, '#FF3B30');
      ORDER.forEach((_, i) => {
        const y = HEAD_Y + STEP - i * STEP;
        posts.add(SHAPES.box, x + fx * 0.27, y + 0.16, z + fz * 0.27, 0.42, 0.05, 0.18, BOX, rot);
      });
      const lamps = ORDER.map((c, i) => {
        const m = new THREE.Mesh(lampGeo, off[c]);
        m.position.set(x + fx * 0.2, HEAD_Y + STEP - i * STEP, z + fz * 0.18);
        m.rotation.y = rot;
        group.add(m);
        return m;
      });
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#FFFFFF', transparent: true, opacity: night ? 0.9 : 0.45, depthWrite: false, toneMapped: false }));
      glow.scale.setScalar(night ? 1.9 : 1.1);
      group.add(glow);
      heads.push({ sig, phase: ap.phase, lamps, glow, was: null });
    }
  }
  const postMesh = new THREE.Mesh(posts.build(), toon());
  if (!lowPower) postMesh.castShadow = true;
  group.add(postMesh);

  return {
    group,
    update(t) {
      for (const h of heads) {
        const l = lightAt(h.sig, h.phase, t);
        if (l === h.was) continue;
        h.was = l;
        ORDER.forEach((c, i) => { h.lamps[i].material = c === l ? on[c] : off[c]; });
        const lit = h.lamps[ORDER.indexOf(l)];
        h.glow.position.copy(lit.position);
        (h.glow.material as THREE.SpriteMaterial).color.set(ON[l]);
      }
    },
  };
}
