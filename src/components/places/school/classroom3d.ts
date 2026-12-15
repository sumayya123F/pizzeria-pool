// Your classroom in 3D, seen from your own chair: your desk in front of you (with whatever you took out of your
// bag), your bag on the floor beside it, classmates at their desks, the teacher at the whiteboard, windows down one
// side and the clock on the wall. Drag to look round. Friends who are in the same class sit in the empty seats.

import * as THREE from 'three';
import type { Look } from '../../../game/shop';
import { COLS, MY_SEAT, SEATS, type SchoolClass } from '../../../game/schoolDay';
import { clockLabel, townHour } from '../../../game/clock';
import { Merge, SHAPES, canvasTexture, mix, rng, textSprite, toon } from '../../drive/three/kit';
import { buildYou } from '../../drive/three/walker';

export interface DeskThing { kind: 'pencils' | 'maths-book' | 'writing-book' | 'bottle' | 'lunchbox' | 'reading'; colour?: string }
export interface ClassMate { seat: number; name: string; look: Look }

export interface ClassroomScene {
  /** What's written on the whiteboard (a few short lines). */
  setBoard(lines: string[]): void;
  /** What's on your desk. */
  setDesk(things: DeskThing[]): void;
  /** Lunch on your desk: the dish's emoji (or null), and how much is left (0–1). */
  setLunch(food: string | null, left?: number): void;
  /** The teacher asks a question: hands go up. */
  setAsking(on: boolean): void;
  /** Friends in this class (by seat). */
  setFriends(f: ClassMate[]): void;
  /** Turn to look at something: the board, your desk or your bag. */
  lookAt(what: 'board' | 'desk' | 'bag'): void;
  resize(): void;
  dispose(): void;
}

export interface ClassroomOptions {
  cls: SchoolClass;
  teacher: Look;
  kids: Look[];
  reduced: boolean;
  lowPower: boolean;
  onBag(): void;
  onDesk(): void;
}

const W = 10, D = 9.5, H = 3.1;
const Z0 = -4.2, Z1 = Z0 + D;
const colX = (c: number) => (c - (COLS - 1) / 2) * 2.05;
const rowZ = (r: number) => -1.2 + r * 1.65;
export const seatPos = (seat: number) => ({ x: colX(seat % COLS), z: rowZ(Math.floor(seat / COLS)) });

export function createClassroom(canvas: HTMLCanvasElement, o: ClassroomOptions): ClassroomScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !o.lowPower, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, o.lowPower ? 1.25 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#BFE3F2');
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 60);
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#E6DDCB', 1.7));
  const sun = new THREE.DirectionalLight('#FFF4DE', 1.2);
  sun.position.set(-8, 10, 3);
  scene.add(sun);
  const mat = toon();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [mat];
  const texs: THREE.Texture[] = [];
  const r = rng(o.cls.id.length * 31 + 7);
  const { wall, trim } = o.cls;

  /* ---------- the room ---------- */
  const m = new Merge();
  // floor: big tiles, two tones
  for (let x = -W / 2, i = 0; x < W / 2; x += 1, i++) for (let z = Z0, j = 0; z < Z1; z += 1, j++) m.box(x + 0.5, -0.02, z + 0.5, 0.99, 0.02, 0.99, (i + j) % 2 ? '#D9CDB8' : '#E6DCCA');
  // walls and ceiling
  m.box(0, 0, Z0 - 0.1, W, H, 0.2, wall);                // front (the board)
  m.box(0, 0, Z1 + 0.1, W, H, 0.2, wall);                // back
  m.box(W / 2 + 0.1, 0, (Z0 + Z1) / 2, 0.2, H, D, wall); // right (the door)
  // left: the windows, with wall between them
  const winZ = [-2.6, 0.4, 3.2];
  m.box(-W / 2 - 0.1, 0, (Z0 + Z1) / 2, 0.2, 0.9, D, wall);
  m.box(-W / 2 - 0.1, 2.5, (Z0 + Z1) / 2, 0.2, H - 2.5, D, wall);
  let zPrev = Z0;
  for (const wz of winZ) { m.box(-W / 2 - 0.1, 0.9, (zPrev + wz - 0.9) / 2, 0.2, 1.6, wz - 0.9 - zPrev, wall); zPrev = wz + 0.9; }
  m.box(-W / 2 - 0.1, 0.9, (zPrev + Z1) / 2, 0.2, 1.6, Z1 - zPrev, wall);
  for (const wz of winZ) {
    m.box(-W / 2 - 0.12, 0.85, wz, 0.24, 0.06, 1.9, '#FFFFFF');
    m.box(-W / 2 - 0.12, 2.48, wz, 0.24, 0.06, 1.9, '#FFFFFF');
    m.box(-W / 2 - 0.12, 0.9, wz, 0.24, 1.6, 0.06, '#FFFFFF');
    m.box(-W / 2 - 0.08, 0.86, wz, 0.3, 0.05, 2, '#F5F0E6'); // the sill
  }
  m.box(0, H, (Z0 + Z1) / 2, W + 0.4, 0.1, D + 0.4, '#F6F3EC');
  // ceiling lights
  for (const lz of [-1.8, 1.6]) for (const lx of [-2.4, 2.4]) { m.box(lx, H - 0.08, lz, 1.6, 0.08, 0.36, '#FFFFFF'); }
  // skirting and a painted band in the class colour
  for (const [x, z, w, d] of [[0, Z0 + 0.01, W, 0.02], [0, Z1 - 0.01, W, 0.02], [W / 2 - 0.01, (Z0 + Z1) / 2, 0.02, D]] as const) {
    m.box(x, 0, z, w, 0.12, d, mix(trim, '#000000', 0.25));
    m.box(x, 1.05, z, w, 0.1, d, trim);
  }
  // the whiteboard, and the teacher's desk
  m.box(0, 0.95, Z0 + 0.02, 4.4, 1.75, 0.06, '#9AA3AD');
  m.box(0, 0.88, Z0 + 0.12, 3.6, 0.06, 0.14, '#9AA3AD');
  for (const [k, c] of ['#E8304A', '#3B6FB6', '#2F8F46'].entries()) m.add(SHAPES.cyl8, -1.2 + k * 0.16, 0.94, Z0 + 0.13, 0.04, 0.12, 0.04, c, 0, 0, Math.PI / 2);
  m.box(2.6, 0, Z0 + 1.0, 1.7, 0.76, 0.8, '#8B5A2B');
  m.box(2.6, 0.76, Z0 + 1.0, 1.8, 0.05, 0.9, '#A0703E');
  m.add(SHAPES.ball, 2.2, 0.9, Z0 + 0.9, 0.09, 0.09, 0.09, '#E8304A');        // an apple
  m.box(2.9, 0.81, Z0 + 1.0, 0.4, 0.06, 0.3, '#3B6FB6');                         // a book
  // the alphabet along the top of the front wall
  const ABC = ['#E8304A', '#F28C1E', '#F2C230', '#5AAE5E', '#3B6FB6', '#7D3F98'];
  for (let i = 0; i < 13; i++) m.box(-4.2 + i * 0.7, 2.62, Z0 + 0.02, 0.56, 0.36, 0.03, ABC[i % 6]);
  // the door on the right
  m.box(W / 2 - 0.02, 0, 3.4, 0.06, 2.1, 1.0, '#8B5A2B');
  m.add(SHAPES.ball, W / 2 - 0.08, 1.0, 3.05, 0.05, 0.05, 0.05, '#E0B84A');
  // a pin board on the right wall
  m.box(W / 2 - 0.03, 1.2, -1.0, 0.04, 1.2, 2.6, '#C79A62');
  // the back: cubbies with bags, and a bookshelf
  for (let i = 0; i < 6; i++) {
    const x = -3.75 + i * 1.5;
    m.box(x, 0, Z1 - 0.3, 1.4, 1.1, 0.5, '#B07A45');
    m.box(x, 0.55, Z1 - 0.06, 1.3, 0.04, 0.5, '#8B5A2B');
    m.add(SHAPES.ball, x - 0.3, 0.78, Z1 - 0.32, 0.2, 0.2, 0.14, ABC[(i + 2) % 6]);
    m.add(SHAPES.ball, x + 0.3, 0.25, Z1 - 0.32, 0.2, 0.2, 0.14, ABC[(i + 4) % 6]);
  }
  // the class's own things
  if (o.cls.id === 'sunflowers') {
    m.add(SHAPES.cyl24, -3.3, 0, 3.9, 2.2, 0.02, 1.6, '#F2C230');                 // the reading rug
    m.box(-3.7, 0, Z1 - 1.0, 0.5, 0.4, 0.5, '#5AAE5E');                              // beanbag-ish
    m.box(3.9, 0.76, -2.9, 0.6, 0.35, 0.4, '#DDEFF5');                               // the hamster cage
    m.add(SHAPES.ball, 3.9, 0.85, -2.9, 0.09, 0.07, 0.11, '#E0A060');
    for (let i = 0; i < 5; i++) m.add(SHAPES.cyl8, -4.6, 0.9, -3.4 + i * 0.12, 0.04, 0.4 + r() * 0.3, 0.04, '#3E8A4A'), m.add(SHAPES.ball, -4.6, 1.35 + r() * 0.2, -3.4 + i * 0.12, 0.08, 0.08, 0.03, '#F2C230');
  } else if (o.cls.id === 'dolphins') {
    m.box(3.9, 0, -2.9, 0.9, 0.76, 0.5, '#8B5A2B');
    m.box(3.9, 0.76, -2.9, 0.9, 0.5, 0.45, '#7FCFE8');                               // the fish tank
    for (let i = 0; i < 4; i++) m.add(SHAPES.ball, 3.6 + r() * 0.6, 0.9 + r() * 0.3, -2.8, 0.05, 0.04, 0.02, ['#F28C1E', '#F2C230', '#E8304A'][i % 3]);
  } else if (o.cls.id === 'rockets') {
    for (const [x, z, s, c] of [[-2, 0, 0.35, '#F28C1E'], [1.5, -1.5, 0.22, '#3BA7C9'], [3, 2, 0.3, '#E8304A'], [-3.5, 2.5, 0.18, '#C9A27A']] as const) m.add(SHAPES.ball, x, H - 0.5, z, s, s, s, c);
    m.add(SHAPES.cyl12, 3.8, 0, -2.9, 0.1, 1.3, 0.1, '#2B2118');
    m.add(SHAPES.cyl12, 3.8, 1.3, -2.9, 0.16, 0.8, 0.16, '#E0E0E0', 0, 0.7, 0);   // the telescope
  } else {
    for (let i = 0; i < 6; i++) { m.add(SHAPES.cyl12, -4.6, 0.9, -3.6 + i * 0.5 + (i > 2 ? 4.6 : 0), 0.24, 0.22, 0.24, '#C2603E'); m.add(SHAPES.ball, -4.6, 1.25, -3.6 + i * 0.5 + (i > 2 ? 4.6 : 0), 0.2, 0.18, 0.2, '#4A9A56'); }
    m.box(3.9, 0, -2.9, 0.9, 0.76, 0.6, '#8B5A2B');
    for (const [k, c] of ['#7FCFE8', '#F2C230', '#9BFF7A'].entries()) m.add(SHAPES.cyl12, 3.65 + k * 0.25, 0.76, -2.9, 0.12, 0.22, 0.12, c); // jars
  }
  // desks and chairs
  for (let s = 0; s < SEATS; s++) {
    const { x, z } = seatPos(s);
    m.box(x, 0.7, z, 1.1, 0.05, 0.6, '#D9A066');
    for (const [dx, dz] of [[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]]) m.box(x + dx, 0, z + dz, 0.05, 0.7, 0.05, '#7A7F86');
    m.box(x, 0.55, z - 0.05, 1.0, 0.13, 0.45, mix('#D9A066', '#000000', 0.12));       // the drawer
    const cz = z + 0.55;
    m.box(x, 0.42, cz, 0.46, 0.05, 0.42, trim);
    m.box(x, 0.45, cz + 0.2, 0.46, 0.45, 0.04, trim);
    for (const [dx, dz] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) m.box(x + dx, 0, cz + dz, 0.04, 0.42, 0.04, '#7A7F86');
    if (s !== MY_SEAT) { m.box(x - 0.2 + r() * 0.2, 0.75, z, 0.28, 0.02, 0.36, '#FFFFFF'); m.add(SHAPES.cyl6, x + 0.25, 0.76, z - 0.1, 0.02, 0.18, 0.02, '#F2C230', 0.5, 0, Math.PI / 2); }
  }
  const roomGeo = m.build(); geos.push(roomGeo);
  scene.add(new THREE.Mesh(roomGeo, mat));

  // the sky through the windows, and the playground
  const skyGeo = new THREE.PlaneGeometry(40, 14); geos.push(skyGeo);
  const skyMat = new THREE.MeshBasicMaterial({ color: '#BFE3F2' }); mats.push(skyMat);
  const sky = new THREE.Mesh(skyGeo, skyMat); sky.position.set(-W / 2 - 6, 4, 0); sky.rotation.y = Math.PI / 2; scene.add(sky);
  const out = new Merge();
  out.box(-W / 2 - 4, -0.5, 0, 8, 0.5, 30, '#8FBF6A');
  for (let i = 0; i < 6; i++) { const z = -12 + i * 5 + r() * 2, x = -W / 2 - 2.5 - r() * 3; out.add(SHAPES.cyl8, x, 0, z, 0.25, 1.4, 0.25, '#7A5230'); out.add(SHAPES.ball, x, 2, z, 1, 0.9, 1, '#4A9A56'); }
  out.box(-W / 2 - 3, 0, 1, 0.1, 1.4, 2, '#E8304A'); // the slide
  const outGeo = out.build(); geos.push(outGeo);
  scene.add(new THREE.Mesh(outGeo, mat));

  /* ---------- textures: the board, the clock, the class sign, your art on the pin board ---------- */
  const board = canvasTexture(1024, 400, () => {});
  texs.push(board);
  const boardMat = new THREE.MeshBasicMaterial({ map: board, toneMapped: false }); mats.push(boardMat);
  const boardGeo = new THREE.PlaneGeometry(4.2, 1.64); geos.push(boardGeo);
  const boardMesh = new THREE.Mesh(boardGeo, boardMat);
  boardMesh.position.set(0, 1.825, Z0 + 0.06);
  scene.add(boardMesh);
  const drawBoard = (lines: string[]) => {
    const cv = board.image as HTMLCanvasElement, c = cv.getContext('2d')!;
    c.fillStyle = '#FBFCFD'; c.fillRect(0, 0, cv.width, cv.height);
    c.strokeStyle = 'rgba(60,80,100,.08)'; c.lineWidth = 2;
    for (let y = 50; y < cv.height; y += 50) { c.beginPath(); c.moveTo(0, y); c.lineTo(cv.width, y); c.stroke(); }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const ls = lines.slice(0, 4);
    ls.forEach((l, i) => {
      let px = i === 0 ? 64 : 48;
      c.font = `700 ${px}px "Comic Sans MS", Fredoka, sans-serif`;
      while (c.measureText(l).width > cv.width - 60 && px > 20) { px -= 2; c.font = `700 ${px}px "Comic Sans MS", Fredoka, sans-serif`; }
      c.fillStyle = i === 0 ? '#1F3A8A' : ['#C8321F', '#2F8F46', '#2B2E33'][(i - 1) % 3];
      c.fillText(l, cv.width / 2, (cv.height / (ls.length + 1)) * (i + 1));
    });
    board.needsUpdate = true;
  };

  const clock = canvasTexture(256, 256, () => {});
  texs.push(clock);
  const clockMat = new THREE.MeshBasicMaterial({ map: clock, transparent: true, toneMapped: false }); mats.push(clockMat);
  const clockGeo = new THREE.PlaneGeometry(0.6, 0.6); geos.push(clockGeo);
  const clockMesh = new THREE.Mesh(clockGeo, clockMat);
  clockMesh.position.set(3.1, 2.4, Z0 + 0.03);
  scene.add(clockMesh);
  let clockShown = '';
  const drawClock = () => {
    const h = townHour(), label = clockLabel(h);
    if (label === clockShown) return;
    clockShown = label;
    const cv = clock.image as HTMLCanvasElement, c = cv.getContext('2d')!;
    c.clearRect(0, 0, 256, 256);
    c.fillStyle = '#FFFFFF'; c.strokeStyle = '#2B2E33'; c.lineWidth = 14;
    c.beginPath(); c.arc(128, 128, 116, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#2B2E33';
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.beginPath(); c.arc(128 + Math.sin(a) * 92, 128 - Math.cos(a) * 92, i % 3 ? 4 : 8, 0, Math.PI * 2); c.fill(); }
    const hand = (a: number, len: number, w: number) => { c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.sin(a) * len, 128 - Math.cos(a) * len); c.stroke(); };
    hand(((h % 12) / 12) * Math.PI * 2, 56, 12);
    hand(((h % 1)) * Math.PI * 2, 84, 7);
    clock.needsUpdate = true;
  };

  const sign = textSprite(`${o.cls.name}`, { bg: trim, fg: '#FFFFFF', height: 0.32, px: 56 });
  sign.position.set(-3.6, 2.2, Z0 + 0.1);
  scene.add(sign);
  texs.push((sign.material as THREE.SpriteMaterial).map!); mats.push(sign.material);

  // your art on the pin board (from your gallery)
  const pins = new THREE.Group();
  scene.add(pins);
  try {
    const gal = JSON.parse(localStorage.getItem('pp-art-gallery') || '[]') as { img: string }[];
    gal.slice(0, 4).forEach((a, i) => {
      const img = new Image();
      img.onload = () => {
        const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; texs.push(t);
        const mm = new THREE.MeshBasicMaterial({ map: t, toneMapped: false }); mats.push(mm);
        const g = new THREE.PlaneGeometry(0.58, 0.4); geos.push(g);
        const p = new THREE.Mesh(g, mm);
        p.position.set(W / 2 - 0.06, 1.5 + (i % 2) * -0.55 + 0.25, -1.65 + Math.floor(i / 2) * 1.2);
        p.rotation.y = -Math.PI / 2;
        pins.add(p);
      };
      if (typeof a?.img === 'string' && a.img.startsWith('data:image/')) img.src = a.img;
    });
  } catch { /* no art yet */ }

  /* ---------- people ---------- */
  type Kid = { g: THREE.Group; arms: THREE.Group[]; legs: THREE.Group[]; seat: number; phase: number; hand: number; label?: THREE.Sprite; friend: boolean; geos: THREE.BufferGeometry[] };
  const kids: Kid[] = [];
  const seatKid = (seat: number, look: Look, friend: string | null): Kid => {
    const p = buildYou(look, mat, { hat: false });
    const { x, z } = seatPos(seat);
    p.group.position.set(x, 0.02, z + 0.58);
    p.group.rotation.y = Math.PI;
    p.group.scale.setScalar(0.72);
    for (const l of p.legs) l.rotation.x = -1.4;
    for (const a of p.arms) a.rotation.x = -0.9;
    scene.add(p.group);
    const k: Kid = { g: p.group, arms: p.arms, legs: p.legs, seat, phase: r() * 6, hand: 0, friend: !!friend, geos: p.geos };
    if (friend) {
      const lab = textSprite(friend, { bg: 'rgba(43,33,24,.8)', fg: '#FFFFFF', height: 0.22, px: 40 });
      lab.position.set(0, 2.2, 0);
      p.group.add(lab);
      k.label = lab;
    }
    return k;
  };
  const removeKid = (k: Kid) => {
    scene.remove(k.g);
    for (const g of k.geos) g.dispose();
    if (k.label) { (k.label.material as THREE.SpriteMaterial).map?.dispose(); k.label.material.dispose(); }
  };
  // classmates: most seats taken, a couple empty for friends
  const empty = new Set([MY_SEAT, 6, 11]);
  const seatAll = (friends: ClassMate[]) => {
    const by = new Map<number, ClassMate>();
    const order = [6, 11, ...Array.from({ length: SEATS }, (_, k) => k)];
    for (const fr of friends.slice(0, SEATS - 1)) {
      const seat = fr.seat >= 0 && fr.seat < SEATS && fr.seat !== MY_SEAT && !by.has(fr.seat) ? fr.seat : order.find((k) => k !== MY_SEAT && !by.has(k));
      if (seat !== undefined) by.set(seat, fr);
    }
    for (let s = 0; s < SEATS; s++) {
      if (s === MY_SEAT) continue;
      const fr = by.get(s);
      if (fr) kids.push(seatKid(s, fr.look, fr.name));
      else if (!empty.has(s)) kids.push(seatKid(s, o.kids[s % o.kids.length], null));
    }
  };
  seatAll([]);

  const teacher = buildYou(o.teacher, mat, { hat: false });
  teacher.group.position.set(1.2, 0, Z0 + 1.0);
  scene.add(teacher.group);

  /* ---------- your desk: things from your bag, your lunch, your bag ---------- */
  const me = seatPos(MY_SEAT);
  const desk = new THREE.Group();
  desk.position.set(me.x, 0.725, me.z);
  scene.add(desk);
  let deskGeo: THREE.BufferGeometry | null = null;
  const lunch = new THREE.Group();
  lunch.position.set(me.x - 0.08, 0.735, me.z + 0.12);
  scene.add(lunch);
  let lunchFood: { g: THREE.BufferGeometry; m: THREE.Material } | null = null;

  const bagM = new Merge();
  bagM.add(SHAPES.ball, 0, 0.22, 0, 0.2, 0.24, 0.12, trim);
  bagM.box(0, 0.12, 0.1, 0.24, 0.16, 0.04, mix(trim, '#FFFFFF', 0.3));
  bagM.add(SHAPES.torus, 0, 0.46, 0, 0.06, 0.1, 0.03, '#2B2E33', 0, Math.PI / 2);
  const bagGeo = bagM.build(); geos.push(bagGeo);
  const bag = new THREE.Mesh(bagGeo, mat);
  bag.position.set(me.x + 0.75, 0, me.z + 0.45);
  scene.add(bag);

  /* ---------- the camera: you, sitting at your desk ---------- */
  const eye = new THREE.Vector3(me.x, 1.24, me.z + 0.62);
  let yaw = 0, pitch = -0.16, wantYaw = 0, wantPitch = -0.16;
  let aspect = 1;
  const resize = () => {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.fov = aspect < 0.9 ? 78 : 62;
    camera.updateProjectionMatrix();
  };
  resize();

  // drag to look round; a tap on your bag or desk opens it
  let drag: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const onDown = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, yaw: wantYaw, pitch: wantPitch, moved: false }; canvas.setPointerCapture(e.pointerId); };
  const onMove = (e: PointerEvent) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 6) drag.moved = true;
    const k = 2.2 / (canvas.clientWidth || 600);
    wantYaw = Math.max(-1.25, Math.min(1.25, drag.yaw + dx * k * 1.4));
    wantPitch = Math.max(-0.9, Math.min(0.35, drag.pitch + dy * k));
  };
  const onUp = (e: PointerEvent) => {
    const d = drag;
    drag = null;
    if (!d || d.moved) return;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (ray.intersectObject(bag).length) { o.onBag(); return; }
    if (ray.intersectObjects([desk, lunch], true).length) o.onDesk();
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', () => { drag = null; });

  let asking = false;
  let raf = 0, lastT = performance.now(), t = 0, dead = false, clockT = 0;
  const look = new THREE.Vector3();
  const frame = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    t += dt;
    const k = o.reduced ? 1 : Math.min(1, dt * 6);
    yaw += (wantYaw - yaw) * k; pitch += (wantPitch - pitch) * k;
    camera.position.copy(eye);
    look.set(eye.x - Math.sin(yaw) * Math.cos(pitch), eye.y + Math.sin(pitch), eye.z - Math.cos(yaw) * Math.cos(pitch));
    camera.lookAt(look);

    // the class: a little fidget, and hands up when the teacher asks
    for (const kd of kids) {
      const up = asking && !kd.friend && Math.sin(kd.phase * 3.1) > -0.2 ? 1 : 0;
      kd.hand += (up - kd.hand) * Math.min(1, dt * 5);
      kd.arms[1].rotation.x = -0.9 - kd.hand * 2.2;
      if (!o.reduced) kd.g.rotation.y = Math.PI + Math.sin(t * 0.6 + kd.phase) * 0.08;
    }
    // the teacher walks along the board, and faces the class
    if (!o.reduced) {
      teacher.group.position.x = 1.2 + Math.sin(t * 0.25) * 1.6;
      const sw = Math.sin(t * 3) * 0.3 * Math.abs(Math.cos(t * 0.25));
      teacher.legs[0].rotation.x = sw; teacher.legs[1].rotation.x = -sw;
      teacher.arms[0].rotation.x = asking ? -2.6 : -sw * 0.6;
    }
    clockT -= dt;
    if (clockT <= 0) { drawClock(); clockT = 2; }
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(frame);
  const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else if (!dead) { lastT = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', onVis);
  drawBoard([`Welcome, ${o.cls.name}!`]);
  drawClock();

  const BOOK_COL: Record<string, string> = { 'maths-book': '#3B6FB6', 'writing-book': '#2F8F46', reading: '#C8321F' };
  return {
    setBoard: drawBoard,
    setDesk(things) {
      if (deskGeo) { desk.clear(); deskGeo.dispose(); deskGeo = null; }
      const dm = new Merge();
      let bx = -0.38, books = 0;
      for (const th of things) {
        if (th.kind === 'pencils') { dm.box(-0.3, 0, -0.18, 0.32, 0.06, 0.1, '#E0508A'); dm.add(SHAPES.cyl6, -0.05, 0.015, -0.2, 0.025, 0.2, 0.025, '#F2C230', 0.2, 0, Math.PI / 2); }
        else if (th.kind === 'bottle') { dm.add(SHAPES.cyl12, 0.45, 0, -0.18, 0.09, 0.24, 0.09, '#7FCFE8'); dm.add(SHAPES.cyl12, 0.45, 0.24, -0.18, 0.06, 0.04, 0.06, '#2B2E33'); }
        else if (th.kind === 'lunchbox') { dm.box(0.2, 0, -0.15, 0.3, 0.1, 0.2, '#5AAE5E'); dm.box(0.2, 0.1, -0.15, 0.32, 0.02, 0.22, '#3E8A4A'); }
        else { dm.box(bx + 0.15, books * 0.025, 0.05, 0.3, 0.022, 0.22, th.colour ?? BOOK_COL[th.kind] ?? '#8B5A2B', -0.15 + books * 0.2); dm.box(bx + 0.15, books * 0.025 + 0.022, 0.05, 0.28, 0.004, 0.2, '#FFFFFF', -0.15 + books * 0.2); books++; bx += 0.02; }
      }
      if (dm.empty) return;
      deskGeo = dm.build();
      desk.add(new THREE.Mesh(deskGeo, mat));
    },
    setLunch(food, left = 1) {
      lunch.clear();
      if (lunchFood) { lunchFood.g.dispose(); lunchFood.m.dispose(); lunchFood = null; }
      if (!food) return;
      const plateGeo = new THREE.CylinderGeometry(0.16, 0.14, 0.02, 24); geos.push(plateGeo);
      const plateMat = new THREE.MeshLambertMaterial({ color: '#FFFFFF' }); mats.push(plateMat);
      lunch.add(new THREE.Mesh(plateGeo, plateMat));
      if (left > 0) {
        // the food: a little mound in a colour of its own, getting smaller with each bite
        let h = 0;
        for (let i = 0; i < food.length; i++) h = (h * 31 + food.charCodeAt(i)) >>> 0;
        const g = new THREE.SphereGeometry(0.11, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
        const m = new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL((h % 360) / 360, 0.55, 0.6) });
        lunchFood = { g, m };
        const mesh = new THREE.Mesh(g, m);
        const k = 0.45 + left * 0.55;
        mesh.scale.set(k, k * 0.8, k);
        mesh.position.set(0, 0.01, 0);
        lunch.add(mesh);
      }
    },
    setAsking(on) { asking = on; },
    setFriends(f) {
      // everyone sits down again: friends in their seats (or an empty one), classmates in the rest
      for (const kd of kids) removeKid(kd);
      kids.length = 0;
      seatAll(f);
    },
    lookAt(what) {
      if (what === 'board') { wantYaw = 0; wantPitch = -0.08; }
      else if (what === 'desk') { wantYaw = 0; wantPitch = -0.75; }
      else { wantYaw = -0.75; wantPitch = -0.85; }
    },
    resize,
    dispose() {
      dead = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      for (const kd of kids) removeKid(kd);
      for (const g of teacher.geos) g.dispose();
      if (deskGeo) deskGeo.dispose();
      if (lunchFood) { lunchFood.g.dispose(); lunchFood.m.dispose(); }
      for (const g of geos) g.dispose();
      for (const mm of mats) mm.dispose();
      for (const tx of texs) tx.dispose();
      renderer.dispose();
    },
  };
}
