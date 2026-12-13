// The camera rig: a damped chase camera behind the car that swings a little
// wider in turns and pulls in when a building gets between it and the car, and the driver's seat view,
// with a half-second glide between them. Plus a crane shot during the countdown, a FOV kick with speed and
// a shake on bumps (both off with reduced motion).

import * as THREE from 'three';
import type { Wall } from './town';

const AHEAD = 3;
const SWITCH_SECONDS = 0.5;

export interface RigCar {
  /** World position (m) and heading (rotation.y: forward is (sin h, cos h)). */
  x: number; z: number; heading: number;
  /** rad/s, + turning left (towards +X from +Z). */
  yawRate: number;
  /** Forward speed m/s, and the top speed. */
  speed: number; top: number;
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private heading = 0;
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private out = new THREE.Vector3();
  private reach = 1;
  private ready = false;
  private k = 0;
  private shakeAmt = 0;
  private fovNow = 60;
  private eyeW = new THREE.Vector3();
  private lookW = new THREE.Vector3();
  private tmp = new THREE.Vector3();
  cfg = { back: 6.0, height: 2.5, lookY: 1.1 };
  walls: Wall[] = [];
  view: 'chase' | 'driver' = 'chase';
  /** 0..1 of the countdown's crane shot still to go. */
  intro = 0;
  /** After the delivery: a shot of the car and the customer at their door. */
  showcase: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private show = 0;
  /** Getting out and walking into a shop: a shot of you and the door (moves as you walk). */
  walk: { pos: THREE.Vector3; look: THREE.Vector3 } | null = null;
  private walkK = 0;
  private walkPos = new THREE.Vector3();
  private walkLook = new THREE.Vector3();
  /**
   * Turning your head in the driver's seat (look.ts): yaw (+ left) and tilt (+ up) added to the seat's own
   * line of sight, and how far the eye moves from the seat (car-local metres: leaning round to the back seat,
   * or getting up to stand at the van's hatch).
   */
  head = { yaw: 0, pitch: 0, move: new THREE.Vector3() };
  private eyeL = new THREE.Vector3();
  private lookL = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, private root: THREE.Object3D, private eye: THREE.Vector3, private lookAt: THREE.Vector3) {
    this.camera = camera;
  }

  /** 0..1 eased blend; > 0.6 means the camera is inside the car. */
  get blend() { const k = this.k; return k * k * (3 - 2 * k); }
  get inside() { return this.blend > 0.6; }

  shake(m: number) { this.shakeAmt = Math.max(this.shakeAmt, m); }

  /** Where the camera looks (map heading a: 0 = +x), for the minimap and the HUD arrow. */
  get mapHeading() {
    const d = this.camera.getWorldDirection(this.tmp);
    return Math.atan2(d.z, d.x);
  }

  update(dt: number, car: RigCar, o: { reduced: boolean; aspect: number; boost: number }) {
    // ----- chase camera -----
    const target = car.heading - car.yawRate * 0.22;
    if (!this.ready) this.heading = target;
    let d = target - this.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.heading += d * (1 - Math.exp(-5 * dt));
    const hx = Math.sin(this.heading), hz = Math.cos(this.heading);
    // a phone held upright sees less to the sides: sit a little higher and further back
    const tall = Math.max(0, Math.min(1, (1.2 - o.aspect) / 0.6));
    const back = this.cfg.back + tall * 1.2, height = this.cfg.height + tall * 0.9;
    const wantPos = new THREE.Vector3(car.x - hx * back, height, car.z - hz * back);
    const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
    const wantLook = new THREE.Vector3(car.x + fx * AHEAD, this.cfg.lookY, car.z + fz * AHEAD);
    if (!this.ready) { this.pos.copy(wantPos); this.look.copy(wantLook); this.ready = true; }
    this.pos.lerp(wantPos, 1 - Math.exp(-8 * dt));
    this.look.lerp(wantLook, 1 - Math.exp(-12 * dt));

    // buildings between the car and the camera: slide in quickly, ease back out
    const P = this.tmp.set(car.x, this.cfg.lookY, car.z);
    const D = new THREE.Vector3().subVectors(this.pos, P);
    let hit = 1;
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      const x = P.x + D.x * t, y = P.y + D.y * t, z = P.z + D.z * t;
      if (this.walls.some((w) => {
        if (y >= w.h) return false;
        const dx = x - w.cx, dz = z - w.cz;
        return Math.abs(dx * w.ux + dz * w.uz) < w.hw && Math.abs(-dx * w.uz + dz * w.ux) < w.hd;
      })) { hit = Math.max(0.25, (i - 1) / 10); break; }
    }
    this.reach = hit < this.reach ? this.reach + (hit - this.reach) * (1 - Math.exp(-20 * dt)) : this.reach + (hit - this.reach) * (1 - Math.exp(-2.5 * dt));
    this.out.copy(P).addScaledVector(D, this.reach);
    this.out.y = Math.max(this.out.y, 0.6);

    // ----- the countdown's crane shot: from high above the road behind the car, down to the chase position -----
    if (this.intro > 0) {
      const e = this.intro * this.intro * (3 - 2 * this.intro);
      const crane = new THREE.Vector3(car.x - fx * 9, 17, car.z - fz * 9);
      this.out.lerp(crane, e);
      this.look.lerp(new THREE.Vector3(car.x + fx * 10, 0, car.z + fz * 10), e);
    }

    // ----- driver's seat -----
    const step = dt / SWITCH_SECONDS;
    this.k += Math.max(-step, Math.min(step, (this.view === 'driver' ? 1 : 0) - this.k));
    this.root.updateMatrixWorld();
    // the seat's line of sight, turned by the head
    const dx = this.lookAt.x - this.eye.x, dy = this.lookAt.y - this.eye.y, dz = this.lookAt.z - this.eye.z;
    const yaw = Math.atan2(dx, dz) + this.head.yaw, pitch = Math.atan2(dy, Math.hypot(dx, dz)) + this.head.pitch;
    this.eyeL.copy(this.eye).add(this.head.move);
    this.lookL.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(10).add(this.eyeL);
    this.eyeW.copy(this.eyeL).applyMatrix4(this.root.matrixWorld);
    this.lookW.copy(this.lookL).applyMatrix4(this.root.matrixWorld);

    const e = this.blend;
    const cam = this.camera;
    cam.position.copy(this.out).lerp(this.eyeW, e);
    const lookAt = this.look.clone().lerp(this.lookW, e);
    if (this.showcase) {
      this.show = o.reduced ? 1 : Math.min(1, this.show + dt / 1.1);
      const s = this.show * this.show * (3 - 2 * this.show);
      cam.position.lerp(this.showcase.pos, s);
      lookAt.lerp(this.showcase.look, s);
    }
    // the walk-in shot eases in over the rest (and back out when the walk is over)
    if (this.walk) { this.walkPos.copy(this.walk.pos); this.walkLook.copy(this.walk.look); }
    const wantWalk = this.walk ? 1 : 0;
    this.walkK = o.reduced ? wantWalk : this.walkK + Math.max(-dt / 0.6, Math.min(dt / 0.6, wantWalk - this.walkK));
    if (this.walkK > 0) {
      const s = this.walkK * this.walkK * (3 - 2 * this.walkK);
      cam.position.lerp(this.walkPos, s);
      lookAt.lerp(this.walkLook, s);
    }
    cam.lookAt(lookAt);
    if (this.shakeAmt > 0.003 && !o.reduced) {
      const a = this.shakeAmt * (1 - 0.7 * e);
      cam.position.x += (Math.random() - 0.5) * a; cam.position.y += (Math.random() - 0.5) * a * 0.7; cam.position.z += (Math.random() - 0.5) * a;
      this.shakeAmt *= Math.exp(-9 * dt);
    } else this.shakeAmt = 0;

    // field of view: wider in the seat, wider still for a narrow (portrait) screen; a kick with speed and boosts
    const minH = (deg: number) => (2 * Math.atan(Math.tan((deg * Math.PI) / 360) / o.aspect) * 180) / Math.PI;
    const base = Math.max(60, minH(52)) * (1 - e) + Math.max(58, minH(78)) * e;
    const kick = o.reduced ? 0 : 9 * Math.min(1, Math.max(0, car.speed) / car.top) ** 2 * (1 - e * 0.5) + 7 * Math.min(1, o.boost);
    const fov = Math.min(100, base + kick);
    this.fovNow += (fov - this.fovNow) * (1 - Math.exp(-6 * dt));
    const near = e > 0.5 ? 0.04 : 0.1;
    if (Math.abs(cam.fov - this.fovNow) > 0.01 || cam.near !== near) { cam.fov = this.fovNow; cam.near = near; cam.updateProjectionMatrix(); }
  }
}
