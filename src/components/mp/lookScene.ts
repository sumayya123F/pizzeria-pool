// Your character as the toy person you are at home (and round town), on a little stage of its own: for choosing
// your look when you sign in or sign up. Turns gently from side to side so you see your hair from the back too.

import * as THREE from 'three';
import type { Look } from '../../game/shop';
import type { GearId } from '../../game/gear';
import { softDot, toon } from '../drive/three/kit';
import { buildYou } from '../drive/three/walker';

export interface LookScene {
  set(look: Look, gear: readonly GearId[]): void;
  dispose(): void;
}

export function createLookScene(canvas: HTMLCanvasElement, o: { look: Look; gear: readonly GearId[]; spin: boolean; reduced: boolean; close?: boolean }): LookScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#D8C7A6', 1.8));
  const sun = new THREE.DirectionalLight('#FFF3D6', 1.5);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  // close: just your head and shoulders (the little picture on the button)
  const camera = new THREE.PerspectiveCamera(o.close ? 24 : 28, 1, 0.1, 30);
  if (o.close) { camera.position.set(0, 1.62, 2.7); camera.lookAt(0, 1.42, 0); } else { camera.position.set(0, 1.3, 4.5); camera.lookAt(0, 1.0, 0); }

  const mat = toon();
  const dot = softDot(64, 0.15);
  const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({ map: dot, color: '#000000', transparent: true, opacity: 0.25, depthWrite: false });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.005;
  scene.add(shadow);

  let you: ReturnType<typeof buildYou> | null = null;
  const build = (look: Look, gear: readonly GearId[]) => {
    if (you) { scene.remove(you.group); you.geos.forEach((g) => g.dispose()); you.dispose(); }
    you = buildYou(look, mat, { gear });
    // a wave of the hand
    you.arms[0].rotation.set(0, 0, -0.25);
    you.arms[1].rotation.set(0, 0, 0.25);
    scene.add(you.group);
  };
  build(o.look, o.gear);

  let w = 0, h = 0;
  const fit = () => {
    const cw = canvas.clientWidth || 150, ch = canvas.clientHeight || 200;
    if (cw === w && ch === h) return;
    w = cw; h = ch;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  let raf = 0, dead = false;
  const t0 = performance.now();
  const draw = () => {
    fit();
    const t = (performance.now() - t0) / 1000;
    if (you) you.group.rotation.y = o.spin && !o.reduced ? Math.sin(t * 0.7) * 0.9 : -0.35;
    renderer.render(scene, camera);
  };
  const loop = () => { if (dead) return; draw(); raf = requestAnimationFrame(loop); };
  if (o.spin && !o.reduced) loop(); else draw();
  const ro = new ResizeObserver(() => { if (!o.spin || o.reduced) draw(); });
  ro.observe(canvas);

  return {
    set(look, gear) { build(look, gear); if (!o.spin || o.reduced) draw(); },
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (you) { you.geos.forEach((g) => g.dispose()); you.dispose(); }
      shadowGeo.dispose(); shadowMat.dispose(); dot.dispose(); mat.dispose();
      renderer.dispose();
    },
  };
}
