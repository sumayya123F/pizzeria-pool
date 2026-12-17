// The 3D delivery drive: three.js renderer, sky and light for the weather, the town, the cars, the people,
// effects and the camera rig. Loaded lazily (with three.js) by DeliveryDrive.tsx; the game logic stays in
// game/drive.ts and the React shell, which hand over a DriveFrame each frame.

import * as THREE from 'three';
import { CAR_HL, HOUSE_BY, NPC_HL, TOP_SPEED, type Npc } from '../../../game/drive';
import type { CreateRenderer, DriveEvent, DriveFrame, DriveRenderer, DriveSetup, MapView } from '../driveView';
import { CameraRig } from './camera';
import { HATCH, PLAYER_SHAPES, SPORT, buildCar, buildCockpit, buildNpcCar, carHeadPoses, type CarModel } from './car';
import { between, stopsFor } from '../look';
import { createBeacon, createConfetti, createFireworks, createPuffs, createRain, createSkids, createSnow } from './fx';
import { S, softDot, textSprite, toon, yawOf } from './kit';
import { FOOT_EYE, FOOT_LOOK, buildFootModel, type FootModel } from './onFoot';
import { createPetPack } from '../../pets/pet3d';
import { playerLook } from '../walkIn';

/** On foot, looking round is just turning your head. */
const FOOT_HEAD = { front: { move: [0, 0, 0], pitch: 0 }, left: { move: [0, 0, 0], pitch: -0.05 }, right: { move: [0, 0, 0], pitch: -0.05 }, back: { move: [0, 0, 0], pitch: -0.1 }, hatch: { move: [0, 0, 0], pitch: 0 } } as const;
import { skyTexture } from './textures';
import { buildCustomer, buildWalkers } from './people';
import { createRemoteCars } from './remoteCars';
import { buildTown, disposeTree } from './town';
import { buildSignals3D } from './lights3d';
import { lightClock } from '../../../game/lights';
import { VAN, VAN_HEAD, buildIceVan, buildVanPeople, createVanFx, type VanModel } from './van';
import { createWalkInFx, type WalkInFx } from './walker';
import { buildRideCar, type RideCar } from './riders';
import { getGear } from '../../../state/gear';

interface Look {
  sky: string; horizon: string; fog: string; fogNear: number; fogFar: number;
  sun: string; sunI: number; sunDir: [number, number, number];
  hemiSky: string; hemiGround: string; hemiI: number; exposure: number;
}

// Toy-town light: a bright soft sun and a clear candy-blue sky by day; a lilac overcast in the rain;
// a deep blue-violet night with a big moon.
const LOOKS: Record<DriveSetup['weather'], Look> = {
  clear: {
    sky: '#5FA8DC', horizon: '#D6E7F2', fog: '#D0E2EE', fogNear: 90, fogFar: 460,
    sun: '#FFF4E0', sunI: 2.2, sunDir: [-0.5, 0.75, 0.45], hemiSky: '#DDF0FF', hemiGround: '#A8C68E', hemiI: 1.25, exposure: 1.0,
  },
  rain: {
    sky: '#9AA6B2', horizon: '#D3D9DE', fog: '#C3CBD2', fogNear: 35, fogFar: 230,
    sun: '#F2F0FF', sunI: 1.0, sunDir: [-0.3, 0.8, 0.5], hemiSky: '#E1E5E9', hemiGround: '#A9C99A', hemiI: 1.6, exposure: 1.0,
  },
  // sunset (and sunrise): a low orange sun, a lilac sky warming to peach at the horizon, the lamps coming on
  dusk: {
    sky: '#5A4E98', horizon: '#FFB07A', fog: '#E9A98C', fogNear: 80, fogFar: 420,
    sun: '#FFB078', sunI: 1.7, sunDir: [-0.85, 0.24, 0.35], hemiSky: '#FFD0B4', hemiGround: '#8C8A6A', hemiI: 1.0, exposure: 1.0,
  },
  night: {
    sky: '#0F1A2C', horizon: '#2E3E58', fog: '#1C2840', fogNear: 50, fogFar: 300,
    sun: '#B9C4FF', sunI: 0.75, sunDir: [0.35, 0.8, -0.45], hemiSky: '#5A6A86', hemiGround: '#2E3A5A', hemiI: 0.9, exposure: 1.0,
  },
};

export const createRenderer3D: CreateRenderer = (canvas: HTMLCanvasElement, setup: DriveSetup, onLost: () => void): DriveRenderer => {
  const { weather, reducedMotion: reduced, house, lowPower } = setup;
  const night = weather === 'night', rain = weather === 'rain', dusk = weather === 'dusk';
  /** headlights, lamps and lit windows: at night and at sunset */
  const lit = night || dusk;
  const L = LOOKS[weather];

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false });
  const maxRatio = lowPower ? 1.5 : 2;
  let ratio = Math.min(window.devicePixelRatio || 1, maxRatio);
  renderer.setPixelRatio(ratio);
  // bright toy colours, straight through
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = L.exposure;
  if (!lowPower) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  const lost = (e: Event) => { e.preventDefault(); onLost(); };
  canvas.addEventListener('webglcontextlost', lost);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(L.horizon);
  scene.fog = new THREE.Fog(L.fog, L.fogNear, L.fogFar);
  // nothing past the fog can be seen: stop drawing there (the sky dome sits just inside)
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, L.fogFar + 60);

  // ----- sky: a dome painted with the gradient, haze and clouds; the sun's glare or the moon; stars at night -----
  const sky = new THREE.Group();
  const skyTex = skyTexture(weather, L.sky, L.horizon, lowPower);
  const DOME = L.fogFar + 30, DK = DOME / 800;
  const domeGeo = new THREE.SphereGeometry(DOME, 32, 16);
  const dome = new THREE.Mesh(domeGeo, new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false }));
  // drawn before everything (the ground doesn't write depth, so nothing may be drawn over it afterwards)
  dome.renderOrder = -10;
  sky.add(dome);
  const sunDir = new THREE.Vector3(...L.sunDir).normalize();
  if (!rain) {
    const glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(128, 0.3), color: night ? '#B8B0FF' : dusk ? '#FFB27A' : '#FFF0B0', transparent: true, opacity: night ? 0.35 : dusk ? 0.85 : 0.7, fog: false, depthWrite: false, toneMapped: false }));
    glare.position.copy(sunDir).multiplyScalar(740 * DK);
    glare.scale.setScalar((night ? 110 : dusk ? 230 : 150) * DK);
    glare.renderOrder = -9;
    sky.add(glare);
    const disc = new THREE.Mesh(new THREE.CircleGeometry((night ? 22 : 26) * DK, 40), new THREE.MeshBasicMaterial({ color: night ? '#FFF6D8' : dusk ? '#FF8A4C' : '#FFE873', fog: false, depthWrite: false, toneMapped: false }));
    disc.renderOrder = -8;
    disc.position.copy(sunDir).multiplyScalar(745 * DK);
    disc.lookAt(0, 0, 0);
    sky.add(disc);
  }
  if (night) {
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = 0.18 + Math.random() * 1.3;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * 760 * DK; pos[i * 3 + 1] = Math.sin(e) * 760 * DK; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 760 * DK;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#FFF4D0', size: 2, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true, opacity: 0.85 }));
    stars.renderOrder = -9;
    sky.add(stars);
  }
  scene.add(sky);

  // ----- light -----
  const hemi = new THREE.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI);
  const sun = new THREE.DirectionalLight(L.sun, L.sunI);
  sun.position.copy(sunDir).multiplyScalar(100);
  scene.add(hemi, sun, sun.target);
  // real shadows (not on phones) in a box that follows the view, snapped to whole shadow texels so edges don't crawl
  const SHADOW_R = 42, SHADOW_MAP = 2048;
  if (!lowPower) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(SHADOW_MAP, SHADOW_MAP);
    const sc = sun.shadow.camera;
    sc.left = -SHADOW_R; sc.right = SHADOW_R; sc.top = SHADOW_R; sc.bottom = -SHADOW_R; sc.near = 1; sc.far = 260;
    sc.updateProjectionMatrix();
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 2.5;
  }
  const sunBasis = new THREE.Matrix4().lookAt(sunDir, new THREE.Vector3(), new THREE.Vector3(0, 1, 0));
  const sunInv = sunBasis.clone().invert();
  const sunAt = new THREE.Vector3();
  const placeSun = (x: number, z: number) => {
    const texel = (SHADOW_R * 2) / SHADOW_MAP;
    const p = sunAt.set(x, 0, z).applyMatrix4(sunInv);
    p.x = Math.round(p.x / texel) * texel; p.y = Math.round(p.y / texel) * texel;
    p.applyMatrix4(sunBasis);
    sun.target.position.copy(p);
    sun.position.copy(p).addScaledVector(sunDir, 120);
    sun.target.updateMatrixWorld();
  };

  // ----- the town -----
  const town = buildTown(weather, lowPower);
  scene.add(town.group);
  const signals = buildSignals3D(lit, lowPower);
  scene.add(signals.group);
  const castShadows = (o: THREE.Object3D) => { if (!lowPower) o.traverse((c) => { if ((c as THREE.Mesh).isMesh) c.castShadow = true; }); };

  // ----- the player's car (or the ice cream van) -----
  const isVan = setup.vehicle === 'van';
  // on foot (no car): you walk, with your pets along
  const onFoot = setup.vehicle === 'foot';
  const fast = setup.car.fast && !isVan && !onFoot;
  const shape = isVan ? VAN : PLAYER_SHAPES[setup.car.model ?? ''] ?? (fast ? SPORT : HATCH);
  const vanModel: VanModel | null = isVan ? buildIceVan() : null;
  const footModel: FootModel | null = onFoot ? buildFootModel(playerLook(), getGear(), rain) : null;
  const player: CarModel = vanModel ?? footModel ?? buildCar(shape, { paint: setup.car.color, roofSign: setup.car.roofSign, work: setup.car.work, stripes: fast, wing: fast, scale: fast ? 0.98 : 1, outline: true });
  castShadows(player.root);
  scene.add(player.root);
  const work = setup.car.work ?? 'pizza';
  const cockpit = onFoot
    ? { group: new THREE.Group(), update() { /* no dashboard on foot */ }, dispose() { /* nothing */ } }
    : buildCockpit(shape, isVan ? '#8FE3CF' : setup.car.color, isVan || work === 'icecream' ? 'cone' : work === 'bakery' ? 'cake' : work === 'pizza' && house.id !== 'market' && house.id !== 'pizzeria', isVan ? 'icecream' : work, !isVan);
  player.root.add(cockpit.group);
  // your pets, out for a walk with you (the puppy on its lead)
  const petMat = toon();
  const pets = onFoot && setup.pets?.length ? createPetPack(setup.pets, petMat, { lead: true, beside: true, tagHeight: 0.11 }) : null;
  if (pets) { castShadows(pets.group); scene.add(pets.group); }
  const handAt = new THREE.Vector3();
  const head = new THREE.SpotLight('#FFF1D0', night ? 60 : dusk ? 40 : 25, 55, 0.55, 0.55, 1.2);
  head.position.set(0, 0.8, 1.6);
  head.target.position.set(0, 0, 14);
  player.root.add(head, head.target);
  head.visible = (lit || rain) && !onFoot;
  const seatEye = new THREE.Vector3(...(onFoot ? FOOT_EYE : shape.eye)), seatLook = new THREE.Vector3(...(onFoot ? FOOT_LOOK : shape.look));
  const rig = new CameraRig(camera, player.root, seatEye, seatLook);
  rig.walls = town.walls;
  // the van is taller: the chase camera sits higher and further back
  if (isVan) rig.cfg = { back: 8.2, height: 3.9, lookY: 1.7 };
  // on foot: closer behind you, at about head height
  if (onFoot) rig.cfg = { back: 3.6, height: 2.2, lookY: 1.2 };
  rig.intro = reduced ? 0 : 1;
  // riding in someone else's car (police, taxi, a friend's): their car stands in for yours, with see-through
  // glass so the camera above and behind looks in at the driver in front and you in your seat
  const ownSeat = { eye: seatEye.clone(), look: seatLook.clone(), cfg: rig.cfg };
  let ride: { key: string; car: RideCar } | null = null;
  const ownParts = () => player.root.children.filter((c) => c !== head && c !== head.target);
  const setRide = (v: DriveFrame['ride']) => {
    if ((v?.key ?? '') === (ride?.key ?? '')) return;
    if (ride) { scene.remove(ride.car.model.root); ride.car.dispose(); ride = null; }
    for (const c of ownParts()) c.visible = !v;
    if (v) {
      const car = buildRideCar(v);
      castShadows(car.model.root);
      scene.add(car.model.root);
      ride = { key: v.key, car };
      seatEye.copy(car.eye); seatLook.copy(car.look);
      rig.cfg = { back: 4.2, height: 3.9, lookY: 0.9 };
    } else {
      seatEye.copy(ownSeat.eye); seatLook.copy(ownSeat.look);
      rig.cfg = ownSeat.cfg;
    }
  };
  // looking round from the seat (look.ts): each stop's eye position and tilt, blended between neighbours
  const lookStops = stopsFor(isVan);
  const heads = isVan ? VAN_HEAD : onFoot ? FOOT_HEAD : carHeadPoses(shape);
  // `lift`: tilt up this much at the van's hatch (a tall phone serving: the panel covers the bottom of the screen)
  const placeHead = (yaw: number, lift: number) => {
    const { a, b, t } = between(lookStops, yaw);
    const s = t * t * (3 - 2 * t);
    const A = heads[lookStops[a].id], B = heads[lookStops[b].id];
    const atHatch = (lookStops[a].id === 'hatch' ? 1 - s : 0) + (lookStops[b].id === 'hatch' ? s : 0);
    rig.head.yaw = yaw;
    rig.head.pitch = A.pitch + (B.pitch - A.pitch) * s + lift * atHatch;
    rig.head.move.set(A.move[0] + (B.move[0] - A.move[0]) * s, A.move[1] + (B.move[1] - A.move[1]) * s, A.move[2] + (B.move[2] - A.move[2]) * s);
  };

  // ----- traffic: one model per NPC, built when first seen -----
  const npcModels = new Map<number, { model: CarModel; react: number; bang: THREE.Sprite; last: number; yaw: number }>();
  const npcModel = (n: Npc) => {
    let o = npcModels.get(n.id);
    if (!o) {
      const model = buildNpcCar(n.model, n.color, NPC_HL / CAR_HL, lowPower);
      const bang = textSprite('!', { fg: '#E63B2E', height: 0.9 });
      bang.position.y = 2.6;
      bang.visible = false;
      model.root.add(bang);
      castShadows(model.root);
      scene.add(model.root);
      o = { model, react: 0, bang, last: n.v, yaw: yawOf(n.a) };
      npcModels.set(n.id, o);
    }
    return o;
  };

  // ----- other players driving round town (multiplayer) -----
  const remotes = createRemoteCars(scene, { lowPower, castShadows });

  // ----- people -----
  // (a van round has no customer at a door: its people come from the round itself)
  const customer = isVan ? null : buildCustomer(house, setup.customerName);
  if (customer) { castShadows(customer.group); scene.add(customer.group); }
  const walkers = buildWalkers(isVan ? (lowPower ? 4 : 8) : lowPower ? 8 : 14);
  castShadows(walkers.group);
  scene.add(walkers.group);

  const vanPeople = isVan ? buildVanPeople(24) : null;
  if (vanPeople) scene.add(vanPeople.group);
  let vanFx: ReturnType<typeof createVanFx> | null = null;
  // phone orders: a beacon over each house that rang
  const calls = new Map<string, ReturnType<typeof createBeacon>>();

  // getting out and walking into a shop (built the first time it's needed)
  let walkIn: WalkInFx | null = null;

  // ----- effects -----
  const beacon = isVan ? null : createBeacon(house);
  if (beacon) scene.add(beacon.group);
  const skids = createSkids(lowPower ? 240 : 420);
  const puffs = createPuffs(lowPower ? 48 : 90);
  const confetti = createConfetti(lowPower ? 90 : 160);
  scene.add(skids.object, puffs.object, confetti.object);
  const rainFx = rain && !setup.snow ? createRain(lowPower ? 450 : 1000) : null;
  if (rainFx) scene.add(rainFx.object);
  const snowFx = rain && setup.snow ? createSnow(lowPower ? 500 : 1100) : null;
  if (snowFx) scene.add(snowFx.object);
  const fireFx = setup.fireworks ? createFireworks(lowPower ? 4 : 6, lowPower ? 50 : 80) : null;
  if (fireFx) scene.add(fireFx.object);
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
  if (lit) for (let k = 0; k < (lowPower ? 2 : 4); k++) {
    const l = new THREE.PointLight('#FFC870', night ? 40 : 22, 18, 1.6);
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
        const fv = [Math.cos(house.facing), Math.sin(house.facing)];
        const ux = -fv[1], uz = fv[0];
        const side = Math.sign((C.x - house.door.x) * ux + (C.y - house.door.y) * uz) || 1;
        const cx = house.curb.x * S, cz = house.curb.y * S;
        rig.showcase = {
          pos: new THREE.Vector3(cx + fv[0] * 6.5 + ux * side * 5, 3.2, cz + fv[1] * 6.5 + uz * side * 5),
          look: new THREE.Vector3(house.door.x * S * 0.6 + cx * 0.4, 1.3, house.door.y * S * 0.6 + cz * 0.4),
        };
        if (!reduced) confetti.burst(house.door.x * S, 3.2, house.door.y * S);
      } else if (ev.kind === 'walkIn') {
        if (!walkIn) {
          walkIn = createWalkInFx({ shape, paint: isVan ? '#8FE3CF' : setup.car.color, chassis: player.chassis, castShadows });
          scene.add(walkIn.group);
        }
        walkIn.start(ev, C, camera.position, W / H);
      }
    }
    sinceBump += dt;
    rig.intro = f.phase === 'count' && !reduced ? Math.max(0, Math.min(1, (f.clock < 0.3 ? 1 : 1 - (f.clock - 0.3) / 2.1))) : Math.max(0, rig.intro - dt * 2);

    // ----- the player's car -----
    const speed = Math.hypot(C.vx, C.vy) * S;
    player.root.position.set(C.x * S, 0, C.y * S);
    player.root.rotation.y = yawOf(C.a);
    player.pose(dt, C.steer, vF * S, reduced ? 0 : THREE.MathUtils.clamp(-latAcc * 0.012, -0.07, 0.07), reduced ? 0 : THREE.MathUtils.clamp(-longAcc * 0.006, -0.05, 0.05));
    player.lights(lit || rain, f.braking && vF > 1, false);
    setRide(f.ride);
    if (ride) {
      const m = ride.car.model;
      m.root.position.copy(player.root.position);
      m.root.rotation.y = player.root.rotation.y;
      m.pose(dt, C.steer, vF * S, reduced ? 0 : THREE.MathUtils.clamp(-latAcc * 0.012, -0.07, 0.07), reduced ? 0 : THREE.MathUtils.clamp(-longAcc * 0.006, -0.05, 0.05));
      m.lights(lit || rain, f.braking && vF > 1, false);
      ride.car.flash(reduced ? 0 : t);
    }
    if (pets && footModel) pets.step(dt, { x: C.x * S, z: C.y * S, yaw: yawOf(C.a) }, 0, { reduced, speed: Math.abs(vF) * S, hand: footModel.hand(handAt) });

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
      o.model.lights(lit || rain, acc < -40 || n.v < 12, blink);
      o.bang.visible = o.react > 0;
    }
    for (const [id, o] of npcModels) if (!seen.has(id)) { scene.remove(o.model.root); o.model.dispose(); npcModels.delete(id); }
    remotes.update(f.others ?? [], dt, { camera, lights: lit || rain, reduced });

    // ----- people, the beacon, the town -----
    customer?.update(dt, t, { carX: C.x * S, carZ: C.y * S, arrived: celebrate, reduced });
    walkers.update(dt, t, reduced);
    if (beacon) {
      const camDist = camera.position.distanceTo(v3.set(house.cx * S, 0, house.cy * S));
      beacon.update(t, f.phase === 'arrived' || f.phase === 'result', reduced, camDist);
    }
    if (isVan) {
      const V = f.van;
      if (V && !vanFx) { vanFx = createVanFx(V.spots); scene.add(vanFx.group); }
      vanModel!.setHatch(!!V?.hatch);
      vanPeople!.update(V, t, dt, { x: C.x * S, z: C.y * S }, reduced);
      vanFx?.update(V, t, { x: C.x * S, z: C.y * S, yaw: yawOf(C.a) }, reduced);
      const want = new Set((V?.calls ?? []).map((c) => c.houseId));
      for (const [id, b] of calls) if (!want.has(id)) { scene.remove(b.group); b.dispose(); calls.delete(id); }
      for (const id of want) {
        let b = calls.get(id);
        const h = HOUSE_BY[id];
        if (!h) continue;
        if (!b) { b = createBeacon(h); calls.set(id, b); scene.add(b.group); }
        b.update(t, false, reduced, camera.position.distanceTo(v3.set(h.cx * S, 0, h.cy * S)));
      }
    }
    town.update(t, reduced);
    signals.update(lightClock());
    puffs.update(dt, camera.quaternion);
    confetti.update(dt);
    if (!reduced) dome.rotation.y += dt * 0.002;

    // ----- floating words -----
    beep.visible = f.horn > 0 && !rig.inside;
    if (beep.visible) beep.position.set(C.x * S + fx * 1.6 + fy * 1.2, 3.3 + (0.5 - f.horn) * 0.8, C.y * S + fy * 1.6 - fx * 1.2);
    bump.visible = f.bumpText > 0 && !rig.inside;
    if (bump.visible) {
      bump.position.set(C.x * S, 2.6 + (reduced ? 0 : (0.8 - f.bumpText) * 1.6), C.y * S);
      (bump.material as THREE.SpriteMaterial).opacity = Math.min(1, f.bumpText * 2);
    }

    // ----- camera -----
    // while you walk into a shop the camera steps out of the car to watch
    rig.walk = walkIn ? walkIn.update(dt, C, reduced) : null;
    rig.view = rig.walk ? 'chase' : f.view;
    placeHead(f.look ?? 0, isVan && f.van?.hatch && W / H < 0.8 ? 0.22 : 0);
    rig.update(dt > 0 ? dt : 1 / 60, { x: C.x * S, z: C.y * S, heading: yawOf(C.a), yawRate, speed: vF * S, top: (TOP_SPEED * S) * (fast ? 1.28 : 1) },
      { reduced, aspect: W / H, boost: f.boost > 0 ? Math.min(1, f.boost) * Math.max(0, 1 - (t - lastBoost) * 0.4) : 0 });
    const inside = rig.inside;
    cockpit.group.visible = rig.blend > 0.35 && !ride;
    cockpit.update(dt, { steer: C.steer, kmh: Math.abs(vF) * S * 3.6, horn: f.horn > 0.25, lat: latAcc, bump: sinceBump, wipers: rain, t, reduced });
    head.visible = (lit || rain) && !onFoot;
    // from inside, the roof sign and the outline would get in the way
    player.setInside(inside);
    ride?.car.model.setInside(inside);
    ride?.car.inside(inside);

    // night lamps: move the few real lights to the lamps closest to the car
    if (lampLights.length) {
      const near = town.lamps.map((p) => ({ p, d: (p.x - C.x * S) ** 2 + (p.z - C.y * S) ** 2 })).sort((a, b) => a.d - b.d);
      lampLights.forEach((l, i) => { const p = near[i]?.p; if (p) l.position.set(p.x, p.y - 0.4, p.z); });
    }
    if (rainFx) rainFx.update(dt, camera.position, reduced);
    if (snowFx) snowFx.update(dt, camera.position, reduced);
    if (fireFx) fireFx.update(dt, camera, reduced);
    if (night) fill.position.copy(camera.position).add(v3.set(0, 1.5, 0));
    sky.position.copy(camera.position);
    // shadows where the camera is looking: a little ahead of it
    if (!lowPower) { camera.getWorldDirection(v3); const k = 16 / Math.max(0.3, Math.hypot(v3.x, v3.z)); placeSun(camera.position.x + v3.x * k, camera.position.z + v3.z * k); }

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
      customer?.dispose(); walkers.dispose(); beacon?.dispose(); vanPeople?.dispose(); vanFx?.dispose();
      for (const b of calls.values()) b.dispose(); skids.dispose(); puffs.dispose(); confetti.dispose(); rainFx?.dispose(); snowFx?.dispose(); fireFx?.dispose();
      walkIn?.dispose(); cockpit.dispose(); player.dispose(); ride?.car.dispose(); pets?.dispose(); petMat.dispose(); remotes.dispose();
      for (const o of npcModels.values()) o.model.dispose();
      for (const s of [beep, bump]) { (s.material as THREE.SpriteMaterial).map?.dispose(); s.material.dispose(); }
      disposeTree(town.group); disposeTree(signals.group); disposeTree(sky);
      renderer.dispose();
      // a real unmount (not React's strict-mode rehearsal): give the GPU context back now
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
};

export default createRenderer3D;
