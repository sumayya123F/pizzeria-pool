// The 3D delivery drive: three.js renderer, sky and light for the weather, the town, the cars, the people,
// effects and the camera rig. Loaded lazily (with three.js) by DeliveryDrive.tsx; the game logic stays in
// game/drive.ts and the React shell, which hand over a DriveFrame each frame.

import * as THREE from 'three';
import { CAR_HL, NPC_HL, TOP_SPEED, type Npc } from '../../../game/drive';
import type { CreateRenderer, DriveEvent, DriveFrame, DriveRenderer, DriveSetup, MapView } from '../driveView';
import { CameraRig } from './camera';
import { HATCH, SPORT, buildCar, buildCockpit, type CarModel } from './car';
import { createBeacon, createConfetti, createPuffs, createRain, createSkids } from './fx';
import { S, textSprite, yawOf } from './kit';
import { buildCustomer, buildWalkers } from './people';
import { buildTown, disposeTree } from './town';

interface Look {
  sky: string; horizon: string; fog: string; fogNear: number; fogFar: number;
  sun: string; sunI: number; sunDir: [number, number, number];
  hemiSky: string; hemiGround: string; hemiI: number; exposure: number;
}

const LOOKS: Record<DriveSetup['weather'], Look> = {
  clear: {
    sky: '#7CC4EC', horizon: '#D3F0FB', fog: '#DCEFF8', fogNear: 110, fogFar: 460,
    sun: '#FFF1D6', sunI: 2.3, sunDir: [-0.55, 0.68, 0.48], hemiSky: '#CFEFFF', hemiGround: '#D9C9A3', hemiI: 1.15, exposure: 1,
  },
  rain: {
    sky: '#5A6777', horizon: '#7A8694', fog: '#7C8896', fogNear: 30, fogFar: 190,
    sun: '#C5D0DC', sunI: 0.75, sunDir: [-0.3, 0.8, 0.5], hemiSky: '#9AA6B6', hemiGround: '#5E5A52', hemiI: 1.45, exposure: 1,
  },
  night: {
    sky: '#0A1029', horizon: '#1E2A4E', fog: '#141C36', fogNear: 45, fogFar: 260,
    sun: '#AFC3E8', sunI: 0.45, sunDir: [0.35, 0.8, -0.45], hemiSky: '#4A5C8E', hemiGround: '#1A1A22', hemiI: 0.6, exposure: 1,
  },
};

export const createRenderer3D: CreateRenderer = (canvas: HTMLCanvasElement, setup: DriveSetup, onLost: () => void): DriveRenderer => {
  const { weather, reducedMotion: reduced, house, lowPower } = setup;
  const night = weather === 'night', rain = weather === 'rain';
  const L = LOOKS[weather];

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
  const maxRatio = lowPower ? 1.5 : 2;
  let ratio = Math.min(window.devicePixelRatio || 1, maxRatio);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = THREE.NoToneMapping;
  const lost = (e: Event) => { e.preventDefault(); onLost(); };
  canvas.addEventListener('webglcontextlost', lost);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(L.horizon);
  scene.fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);

  // ----- sky: a dome with vertex colours, the sun or the moon, stars at night, clouds -----
  const sky = new THREE.Group();
  const domeGeo = new THREE.SphereGeometry(800, 24, 12);
  {
    const p = domeGeo.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    const top = new THREE.Color(L.sky), hor = new THREE.Color(L.horizon), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const t = Math.pow(THREE.MathUtils.clamp(p.getY(i) / 800, 0, 1), 0.45);
      c.copy(hor).lerp(top, t);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    domeGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
  sky.add(new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
  const sunDir = new THREE.Vector3(...L.sunDir).normalize();
  if (!rain) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(night ? 18 : 30, 24), new THREE.MeshBasicMaterial({ color: night ? '#E8EEF8' : '#FFE27A', fog: false, depthWrite: false }));
    disc.position.copy(sunDir).multiplyScalar(740);
    disc.lookAt(0, 0, 0);
    sky.add(disc);
  }
  if (night) {
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = 0.12 + Math.random() * 1.3;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * 760; pos[i * 3 + 1] = Math.sin(e) * 760; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 760;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sky.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#FFFFFF', size: 2, sizeAttenuation: false, fog: false, depthWrite: false })));
  }
  scene.add(sky);
  const clouds = new THREE.Group();
  if (!night) {
    const cm = new THREE.MeshLambertMaterial({ color: rain ? '#6A7584' : '#FFFFFF', flatShading: true, fog: false, emissive: rain ? '#2A323C' : '#9AA8B5' });
    const cg = new THREE.IcosahedronGeometry(1, 0);
    for (let k = 0; k < (rain ? 16 : 9); k++) {
      const c = new THREE.Group();
      for (let j = 0; j < 4; j++) {
        const m = new THREE.Mesh(cg, cm);
        m.scale.set(9 + Math.random() * 8, 5 + Math.random() * 3, 7 + Math.random() * 5);
        m.position.set(j * 10 - 15, Math.random() * 3, Math.random() * 6);
        c.add(m);
      }
      const a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 260;
      c.position.set(110 + Math.cos(a) * d, (rain ? 55 : 80) + Math.random() * 25, 77 + Math.sin(a) * d);
      clouds.add(c);
    }
    scene.add(clouds);
  }

  // ----- light -----
  const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI);
  const sun = new THREE.DirectionalLight(L.sun, L.sunI);
  sun.position.copy(sunDir).multiplyScalar(100);
  scene.add(hemi, sun, sun.target);

  // ----- the town -----
  const town = buildTown(weather, lowPower);
  scene.add(town.group);

  // ----- the player's car -----
  const fast = setup.car.fast;
  const shape = fast ? SPORT : HATCH;
  const player = buildCar(shape, { paint: setup.car.color, roofSign: setup.car.roofSign, stripes: fast, wing: fast, scale: fast ? 0.98 : 1 });
  scene.add(player.root);
  const cockpit = buildCockpit(shape, house.id !== 'market' && house.id !== 'pizzeria');
  player.root.add(cockpit.group);
  const head = new THREE.SpotLight('#FFF1D0', night ? 60 : 25, 55, 0.55, 0.55, 1.2);
  head.position.set(0, 0.8, 1.6);
  head.target.position.set(0, 0, 14);
  player.root.add(head, head.target);
  head.visible = night || rain;
  const rig = new CameraRig(camera, player.root, new THREE.Vector3(...shape.eye), new THREE.Vector3(...shape.look));
  rig.walls = town.walls;
  rig.intro = reduced ? 0 : 1;

  // ----- traffic: one model per NPC, built when first seen -----
  const npcModels = new Map<number, { model: CarModel; react: number; bang: THREE.Sprite; last: number; yaw: number }>();
  const npcModel = (n: Npc) => {
    let o = npcModels.get(n.id);
    if (!o) {
      const model = buildCar(n.id % 3 === 2 ? SPORT : HATCH, { paint: n.color, scale: (NPC_HL / CAR_HL) * (n.id % 3 === 2 ? 0.97 : 1) });
      const bang = textSprite('!', { fg: '#E63B2E', height: 0.9 });
      bang.position.y = 2.6;
      bang.visible = false;
      model.root.add(bang);
      scene.add(model.root);
      o = { model, react: 0, bang, last: n.v, yaw: yawOf(n.a) };
      npcModels.set(n.id, o);
    }
    return o;
  };

  // ----- people -----
  const customer = buildCustomer(house, setup.customerName);
  scene.add(customer.group);
  const walkers = buildWalkers(lowPower ? 8 : 14);
  scene.add(walkers.group);

  // ----- effects -----
  const beacon = createBeacon(house);
  scene.add(beacon.group);
  const skids = createSkids(lowPower ? 240 : 420);
  const puffs = createPuffs(lowPower ? 48 : 90);
  const confetti = createConfetti(lowPower ? 90 : 160);
  scene.add(skids.object, puffs.object, confetti.object);
  const rainFx = rain ? createRain(lowPower ? 450 : 1000) : null;
  if (rainFx) scene.add(rainFx.object);
  const beep = textSprite('BEEP!', { bg: '#FFFFFF', height: 0.75 });
  const bump = textSprite('Bump!', { fg: '#E63B2E', height: 0.8 });
  beep.visible = bump.visible = false;
  scene.add(beep, bump);

  // night: a soft fill light near the camera so your car isn't a silhouette
  const fill = new THREE.PointLight('#C8D4FF', night ? 14 : 0, 16, 1.4);
  fill.visible = night;
  scene.add(fill);

  // night: a few real lights that hop to the lamps nearest the car
  const lampLights: THREE.PointLight[] = [];
  if (night) for (let k = 0; k < (lowPower ? 2 : 4); k++) {
    const l = new THREE.PointLight('#FFC870', 40, 18, 1.6);
    scene.add(l);
    lampLights.push(l);
  }

  // ----- state carried between frames -----
  let W = 1, H = 1;
  let prevA: number | null = null, yawRate = 0, prevVF = 0, prevVR = 0, latAcc = 0, longAcc = 0;
  let skidTimer = 0, dustTimer = 0, sinceBump = 9, celebrate = false;
  let frames = 0, slowTime = 0, lastBoost = 0;
  const v3 = new THREE.Vector3();

  const resize = (w: number, h: number) => {
    W = Math.max(1, w); H = Math.max(1, h);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  };

  const render = (f: DriveFrame, events: readonly DriveEvent[]) => {
    const dt = f.dt, t = f.clock;
    const C = f.car;
    const fx = Math.cos(C.a), fy = Math.sin(C.a);
    const vF = C.vx * fx + C.vy * fy, vR = -C.vx * fy + C.vy * fx;   // map units/s; vR + = to the car's right
    if (dt > 0) {
      if (prevA !== null) { let d = C.a - prevA; d = Math.atan2(Math.sin(d), Math.cos(d)); yawRate += (-d / dt - yawRate) * Math.min(1, dt * 10); }
      latAcc += (((vR - prevVR) / dt) * S + vF * S * yawRate * -1 - latAcc) * Math.min(1, dt * 6);
      longAcc += (((vF - prevVF) / dt) * S - longAcc) * Math.min(1, dt * 6);
    }
    prevA = C.a; prevVF = vF; prevVR = vR;

    // ----- events -----
    for (const ev of events) {
      if (ev.kind === 'bump') {
        sinceBump = 0;
        rig.shake(Math.min(0.45, 0.12 + ev.hit / 500));
        player.hop(1.2);
        for (let k = 0; k < 6; k++) puffs.emit(C.x * S + fx * 2, 0.4, C.y * S + fy * 2, { color: '#E9E2D4', vy: 1.2, s0: 0.2, s1: 0.7, life: 0.7, spread: 1.4 });
      } else if (ev.kind === 'honk') {
        walkers.honk(C.x * S, C.y * S);
        for (const o of npcModels.values()) {
          if (o.model.root.position.distanceTo(player.root.position) < 28) { o.react = 1.4; o.model.hop(1.6); }
        }
      } else if (ev.kind === 'boost') {
        lastBoost = t;
        for (let k = 0; k < 10; k++) puffs.emit(C.x * S - fx * 2, 0.3, C.y * S - fy * 2, { color: '#7FE6F5', vx: -fx * 4, vz: -fy * 4, vy: 0.6, s0: 0.25, s1: 0.6, life: 0.6, spread: 1.6 });
      } else if (ev.kind === 'arrive') {
        celebrate = true;
        // swing round to watch the customer: from across the street, a little to one side
        const fv = house.facing === 'n' ? [0, -1] : house.facing === 's' ? [0, 1] : house.facing === 'w' ? [-1, 0] : [1, 0];
        const side = (house.facing === 'n' || house.facing === 's' ? Math.sign(C.x - house.door.x) : Math.sign(C.y - house.door.y)) || 1;
        const ux = fv[1] === 0 ? 0 : 1, uz = fv[1] === 0 ? 1 : 0;
        const cx = house.curb.x * S, cz = house.curb.y * S;
        rig.showcase = {
          pos: new THREE.Vector3(cx + fv[0] * 6.5 + ux * side * 5, 3.2, cz + fv[1] * 6.5 + uz * side * 5),
          look: new THREE.Vector3(house.door.x * S * 0.6 + cx * 0.4, 1.3, house.door.y * S * 0.6 + cz * 0.4),
        };
        if (!reduced) confetti.burst(house.door.x * S, 3.2, house.door.y * S);
      }
    }
    sinceBump += dt;
    rig.intro = f.phase === 'count' && !reduced ? Math.max(0, Math.min(1, (f.clock < 0.3 ? 1 : 1 - (f.clock - 0.3) / 2.1))) : Math.max(0, rig.intro - dt * 2);

    // ----- the player's car -----
    const speed = Math.hypot(C.vx, C.vy) * S;
    player.root.position.set(C.x * S, 0, C.y * S);
    player.root.rotation.y = yawOf(C.a);
    player.pose(dt, C.steer, vF * S, reduced ? 0 : THREE.MathUtils.clamp(-latAcc * 0.012, -0.07, 0.07), reduced ? 0 : THREE.MathUtils.clamp(-longAcc * 0.006, -0.05, 0.05));
    player.lights(night || rain, f.braking && vF > 1, false);

    // skids: sliding sideways, braking hard, or spinning up off the line
    // (one dash every half metre, so the marks join up)
    skidTimer -= speed * dt; dustTimer -= dt;
    const sliding = Math.abs(vR) > 28 || (f.braking && vF > 90) || (f.boost > 1.3);
    if (!sliding) skidTimer = 0;
    if (dt > 0 && sliding && skidTimer <= 0 && !C.offroad) {
      skidTimer = 0.5;
      const yaw = yawOf(C.a);
      for (const s of [-1, 1]) {
        const lx = s * shape.wheel.x, lz = shape.wheel.zr;
        const wx = C.x * S + Math.sin(yaw) * lz + Math.cos(yaw) * lx, wz = C.y * S + Math.cos(yaw) * lz - Math.sin(yaw) * lx;
        skids.add(wx, wz, Math.atan2(C.vx, C.vy), 0.018);
        if (!lowPower && Math.random() < 0.25) puffs.emit(wx, 0.2, wz, { color: rain ? '#C9D3DE' : '#E4E4E4', vy: 0.5, s0: 0.15, s1: 0.45, life: 0.8 });
      }
    }
    // dust off the park grass, spray in the rain
    if (dt > 0 && dustTimer <= 0 && speed > 4 && (C.offroad || rain)) {
      dustTimer = lowPower ? 0.09 : 0.05;
      const bx = C.x * S - fx * 2.1, bz = C.y * S - fy * 2.1;
      if (C.offroad) puffs.emit(bx, 0.25, bz, { color: '#C8B48A', vx: -fx * speed * 0.15, vz: -fy * speed * 0.15, vy: 0.9, s0: 0.15, s1: 0.75, life: 0.7, spread: 1.4 });
      else puffs.emit(bx, 0.15, bz, { color: '#A9B4C0', vx: -fx * speed * 0.08, vz: -fy * speed * 0.08, vy: 0.4, s0: 0.1, s1: 0.28, life: 0.45, spread: 1.4 });
    }

    // ----- traffic -----
    const seen = new Set<number>();
    for (const n of f.npcs) {
      seen.add(n.id);
      const o = npcModel(n);
      o.react = Math.max(0, o.react - dt);
      const r = o.model.root;
      r.position.set(n.x * S, 0, n.y * S);
      const want = yawOf(n.a);
      let d = want - o.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      o.yaw += d;
      r.rotation.y = o.yaw;
      const acc = dt > 0 ? (n.v - o.last) / dt : 0;
      o.last = n.v;
      o.model.pose(dt, THREE.MathUtils.clamp(-d / Math.max(dt, 1e-3) * 0.25, -1, 1), n.v * S, reduced ? 0 : THREE.MathUtils.clamp(d / Math.max(dt, 1e-3) * n.v * S * 0.004, -0.05, 0.05), reduced ? 0 : THREE.MathUtils.clamp(-acc * S * 0.01, -0.04, 0.04));
      const blink = o.react > 0 && Math.sin(t * 18) > 0;
      o.model.lights(night || rain, acc < -40 || n.v < 12, blink);
      o.bang.visible = o.react > 0;
    }
    for (const [id, o] of npcModels) if (!seen.has(id)) { scene.remove(o.model.root); o.model.dispose(); npcModels.delete(id); }

    // ----- people, the beacon, the town -----
    customer.update(dt, t, { carX: C.x * S, carZ: C.y * S, arrived: celebrate, reduced });
    walkers.update(dt, t, reduced);
    const camDist = camera.position.distanceTo(v3.set((house.x + house.w / 2) * S, 0, (house.y + house.h / 2) * S));
    beacon.update(t, f.phase === 'arrived' || f.phase === 'result', reduced, camDist);
    town.update(t, reduced);
    puffs.update(dt, camera.quaternion);
    confetti.update(dt);
    if (!reduced) clouds.rotation.y += dt * 0.004;

    // ----- floating words -----
    beep.visible = f.horn > 0 && !rig.inside;
    if (beep.visible) beep.position.set(C.x * S + fx * 1.6 + fy * 1.2, 3.3 + (0.5 - f.horn) * 0.8, C.y * S + fy * 1.6 - fx * 1.2);
    bump.visible = f.bumpText > 0 && !rig.inside;
    if (bump.visible) {
      bump.position.set(C.x * S, 2.6 + (reduced ? 0 : (0.8 - f.bumpText) * 1.6), C.y * S);
      (bump.material as THREE.SpriteMaterial).opacity = Math.min(1, f.bumpText * 2);
    }

    // ----- camera -----
    rig.view = f.view;
    rig.update(dt > 0 ? dt : 1 / 60, { x: C.x * S, z: C.y * S, heading: yawOf(C.a), yawRate, speed: vF * S, top: (TOP_SPEED * S) * (fast ? 1.28 : 1) },
      { reduced, aspect: W / H, boost: f.boost > 0 ? Math.min(1, f.boost) * Math.max(0, 1 - (t - lastBoost) * 0.4) : 0 });
    const inside = rig.inside;
    cockpit.group.visible = rig.blend > 0.35;
    cockpit.update(dt, { steer: C.steer, kmh: Math.abs(vF) * S * 3.6, horn: f.horn > 0.25, lat: latAcc, bump: sinceBump, wipers: rain, t, reduced });
    head.visible = (night || rain);
    // from inside, the roof sign would get in the way
    player.chassis.children.forEach((c, i) => { if (i > 2) c.visible = !inside; });

    // night lamps: move the few real lights to the lamps closest to the car
    if (lampLights.length) {
      const near = town.lamps.map((p) => ({ p, d: (p.x - C.x * S) ** 2 + (p.z - C.y * S) ** 2 })).sort((a, b) => a.d - b.d);
      lampLights.forEach((l, i) => { const p = near[i]?.p; if (p) l.position.set(p.x, p.y - 0.4, p.z); });
    }
    if (rainFx) rainFx.update(dt, camera.position, reduced);
    if (night) fill.position.copy(camera.position).add(v3.set(0, 1.5, 0));
    sky.position.copy(camera.position);

    renderer.render(scene, camera);

    // frame time watch: drop the pixel ratio if a phone can't keep up
    frames++;
    if (dt > 0.028 && frames > 60) slowTime += dt; else slowTime = Math.max(0, slowTime - dt * 0.5);
    if (slowTime > 2 && ratio > 1) {
      ratio = Math.max(1, ratio - 0.5);
      renderer.setPixelRatio(ratio);
      renderer.setSize(W, H, false);
      slowTime = 0;
    }
  };

  return {
    kind: '3d',
    resize,
    render,
    mapView: (): MapView => ({ kind: 'eye', x: camera.position.x / S, y: camera.position.z / S, a: rig.mapHeading }),
    dispose() {
      canvas.removeEventListener('webglcontextlost', lost);
      customer.dispose(); walkers.dispose(); beacon.dispose(); skids.dispose(); puffs.dispose(); confetti.dispose(); rainFx?.dispose();
      cockpit.dispose(); player.dispose();
      for (const o of npcModels.values()) o.model.dispose();
      for (const s of [beep, bump]) { (s.material as THREE.SpriteMaterial).map?.dispose(); s.material.dispose(); }
      disposeTree(town.group); disposeTree(sky); disposeTree(clouds);
      renderer.dispose();
      // a real unmount (not React's strict-mode rehearsal): give the GPU context back now
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
};

export default createRenderer3D;
