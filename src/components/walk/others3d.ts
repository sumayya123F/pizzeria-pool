// Other players walking in the same place as you (the market, a house): a little person in their own colours,
// their name over their head, and a speech bubble when they say something in the town chat.

import * as THREE from 'three';
import type { TownWalker } from '../../mp/town';
import { personGeometry } from '../drive/three/people';
import { softDot, textSprite } from '../drive/three/kit';

interface Avatar { group: THREE.Group; body: THREE.Mesh; tag: THREE.Sprite; bubble: THREE.Sprite | null; said: string; x: number; z: number; yaw: number; tx: number; tz: number; tyaw: number; moving: boolean; walkT: number }

export interface Others {
  group: THREE.Group;
  /** Each frame: who's here now, and the last thing each of them said (id → text, while it shows). */
  update(list: readonly TownWalker[], said: ReadonlyMap<string, string>, dt: number, reduced: boolean): void;
  /** Where everyone is (for keeping your chef from walking through them, and for the camera). */
  positions(): { id: string; x: number; z: number }[];
  dispose(): void;
}

const PANTS = '#3E4A6B';
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A speech bubble sprite. */
export function bubble(text: string): THREE.Sprite {
  const t = text.length > 42 ? text.slice(0, 41) + '…' : text;
  const sp = textSprite(t, { bg: '#FFFFFF', fg: '#2B2118', stroke: '#2B2118', height: 0.34, px: 44, depthTest: false });
  sp.renderOrder = 20;
  return sp;
}

export function createOthers(mat: THREE.Material): Others {
  const group = new THREE.Group();
  const avatars = new Map<string, Avatar>();
  const shadowTex = softDot(64, 0.1);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, color: '#000000', transparent: true, opacity: 0.2, depthWrite: false });
  const shadowGeo = new THREE.PlaneGeometry(0.7, 0.7).rotateX(-Math.PI / 2);

  const make = (w: TownWalker): Avatar => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(personGeometry({ skin: w.look.skin, shirt: w.look.shirt, hair: w.look.hair, pants: PANTS }, true), mat);
    const sh = new THREE.Mesh(shadowGeo, shadowMat);
    sh.position.y = 0.01;
    const tag = textSprite(w.name, { bg: '#2B2118', fg: '#FFE29A', stroke: '#FFE29A', height: 0.26, px: 40, depthTest: false });
    tag.position.y = 2.0;
    g.add(body, sh, tag);
    g.position.set(w.x, 0, w.z);
    group.add(g);
    return { group: g, body, tag, bubble: null, said: '', x: w.x, z: w.z, yaw: w.yaw, tx: w.x, tz: w.z, tyaw: w.yaw, moving: w.moving, walkT: 0 };
  };
  const drop = (id: string, a: Avatar) => {
    group.remove(a.group);
    a.body.geometry.dispose();
    for (const s of [a.tag, a.bubble]) if (s) { (s.material as THREE.SpriteMaterial).map?.dispose(); s.material.dispose(); }
    avatars.delete(id);
  };

  return {
    group,
    update(list, said, dt, reduced) {
      const seen = new Set<string>();
      for (const w of list) {
        seen.add(w.id);
        let a = avatars.get(w.id);
        if (!a) { a = make(w); avatars.set(w.id, a); }
        a.tx = w.x; a.tz = w.z; a.tyaw = w.yaw; a.moving = w.moving;
        const text = said.get(w.id) ?? '';
        if (text !== a.said) {
          if (a.bubble) { a.group.remove(a.bubble); (a.bubble.material as THREE.SpriteMaterial).map?.dispose(); a.bubble.material.dispose(); a.bubble = null; }
          if (text) { a.bubble = bubble(text); a.bubble.position.y = 2.45; a.group.add(a.bubble); }
          a.said = text;
        }
      }
      for (const [id, a] of avatars) if (!seen.has(id)) drop(id, a);
      for (const a of avatars.values()) {
        // glide towards where they said they are (updates come a few times a second)
        const k = reduced ? 1 : Math.min(1, dt * 8);
        const far = Math.hypot(a.tx - a.x, a.tz - a.z) > 4;
        a.x += far ? a.tx - a.x : (a.tx - a.x) * k;
        a.z += far ? a.tz - a.z : (a.tz - a.z) * k;
        a.yaw += wrapPi(a.tyaw - a.yaw) * Math.min(1, dt * 10);
        const going = a.moving || Math.hypot(a.tx - a.x, a.tz - a.z) > 0.05;
        a.walkT = going ? a.walkT + dt * 9 : 0;
        a.group.position.set(a.x, reduced || !going ? 0 : Math.abs(Math.sin(a.walkT)) * 0.05, a.z);
        a.body.rotation.y = a.yaw;
      }
    },
    positions: () => [...avatars.entries()].map(([id, a]) => ({ id, x: a.x, z: a.z })),
    dispose() {
      for (const [id, a] of avatars) drop(id, a);
      shadowTex.dispose(); shadowMat.dispose(); shadowGeo.dispose();
    },
  };
}
