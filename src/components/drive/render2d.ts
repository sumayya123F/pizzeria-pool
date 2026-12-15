// The top-down 2D drive: the town drawn on a canvas, the camera following the car from above.
// This is the "satellite" world style (the town painted like an aerial photo, in satellite.ts); it is also what you
// get when WebGL or three.js isn't available (the cartoon town is in three/scene.ts).

import { ARRIVE_R, BOOST_PADS, CAR_HL, CAR_HW, NPC_HL, NPC_HW, TOWN, type Rect } from '../../game/drive';
import { shade as shadeHex, type CreateRenderer, type DriveEvent, type DriveFrame, type DriveRenderer, type DriveSetup, type MapView } from './driveView';
import { FONT, LAMPS, drawCarTop, footPath, inView, rr } from './paint2d';
import { carShadow, createSatellite, drawPondLife, makeVignette } from './satellite';
import { drawOtherCars, drawOtherTags } from './others2d';
import { drawSignalHeads, drawStopLines } from './lights2d';
import { lightClock } from '../../game/lights';
import { drawJingle, drawVanCalls, drawVanPeople, drawVanSpots, drawVanTop } from './van2d';
import { WalkIn, playerLook, type WalkPose } from './walkIn';
import { drawCarDoor2D, drawShopDoor2D, drawWalker2D } from './walk2d';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------------------------
// Drawing (world units, called with the camera transform set)

type Ctx = CanvasRenderingContext2D;

function drawPin(ctx: Ctx, x: number, y: number, s: number, label: string) {
  // pin tip at (x, y)
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.25)';
  ctx.beginPath(); ctx.ellipse(3, 1, 9, 4, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#E63B2E';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-6, -14, -18, -22, -18, -36);
  ctx.arc(0, -36, 18, Math.PI, 0);
  ctx.bezierCurveTo(18, -22, 6, -14, 0, 0);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath(); ctx.arc(0, -36, 12.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#B3291B';
  ctx.font = `700 ${label.length > 2 ? 12 : 15}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, -35);
  ctx.restore();
}

/** Boost pads: chevrons pointing both ways along the road, gently pulsing. */
function drawPads(ctx: Ctx, t: number, reduced: boolean) {
  for (const p of BOOST_PADS) {
    ctx.save();
    ctx.translate(p.cx, p.cy);
    ctx.rotate(p.a);
    const L = p.len, A = p.wide;
    ctx.globalAlpha = reduced ? 0.9 : 0.78 + 0.22 * Math.sin(t * 6);
    ctx.fillStyle = '#35C4E0';
    rr(ctx, -L / 2, -A / 2, L, A, 12); ctx.fill();
    ctx.fillStyle = '#E8FCFF';
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const x = s * (4 + k * 12);
      ctx.beginPath(); ctx.moveTo(x + s * 8, 0); ctx.lineTo(x, -A / 2 + 8); ctx.lineTo(x - s * 4, -A / 2 + 8); ctx.lineTo(x + s * 4, 0);
      ctx.lineTo(x - s * 4, A / 2 - 8); ctx.lineTo(x, A / 2 - 8); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

interface Drop { x: number; y: number; l: number; s: number }

export const createRenderer2D: CreateRenderer = (canvas: HTMLCanvasElement, setup: DriveSetup): DriveRenderer => {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No 2D canvas');
  const { house, weather, reducedMotion, car: carLook } = setup;
  const isVan = setup.vehicle === 'van';
  // on foot: you're drawn walking, with your pets trotting behind (the path you took, a little way back)
  const onFoot = setup.vehicle === 'foot';
  const petLooks = (setup.pets ?? []).slice(0, 3).map((p) => ({ kind: p.kind, colour: p.kind === 'kitten' ? '#F08A24' : p.kind === 'bunny' ? '#EDE6DA' : '#C98236' }));
  let trail: { x: number; y: number }[] = [];
  let footStep = 0;
  const mask = document.createElement('canvas');
  const kctx = mask.getContext('2d')!;
  let W = 1, H = 1, dpr = 1;
  let drops: Drop[] = [];
  // set only after dark on fireworks night (even in the rain)
  const fireworks = !!setup.fireworks;
  let booms: { x: number; y: number; t: number; c: string }[] = [];
  let boomIn = 0.5;
  let cam: { x: number; y: number } | null = null;
  let view: Rect = { x: 0, y: 0, w: 1, h: 1 };
  // the town is painted once into tiles; only what moves is drawn each frame
  const sat = createSatellite();
  const vignette = makeVignette();
  // getting out and walking into a shop
  let walk: WalkIn | null = null, walkK = 0;
  const look = playerLook();

  const resize = (w: number, h: number) => {
    dpr = Math.min(3, window.devicePixelRatio || 1);
    W = Math.max(1, w); H = Math.max(1, h);
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
    mask.width = canvas.width; mask.height = canvas.height;
    drops = Array.from({ length: reducedMotion ? 50 : Math.round((W * H) / 7000) }, () => ({ x: Math.random() * W, y: Math.random() * H, l: 10 + Math.random() * 14, s: 500 + Math.random() * 300 }));
  };

  const render = (f: DriveFrame, events: readonly DriveEvent[]) => {
    const dt = f.dt;
    const C = f.car;
    for (const ev of events) if (ev.kind === 'walkIn') walk = new WalkIn(ev.from, ev.door, C);
    if (walk && walk.carMoved(C)) walk = null;
    if (walk) walk.elapsed += dt;
    const wp: WalkPose | null = walk ? walk.pose() : null;
    walkK = reducedMotion ? (walk || onFoot ? 1 : 0) : Math.max(0, Math.min(1, walkK + (walk || onFoot ? dt : -dt) * 2));
    if (onFoot) {
      footStep += Math.hypot(C.vx, C.vy) * dt / 5.5;
      const last = trail[0];
      if (!last || Math.hypot(last.x - C.x, last.y - C.y) > 2) trail.unshift({ x: C.x, y: C.y });
      if (trail.length > 60) trail = trail.slice(0, 60);
    }
    if (!cam) cam = { x: C.x, y: C.y - 60 };
    // camera: follow the car, looking a little ahead (or, walking in, between the car and the shop door)
    const lead = reducedMotion ? 0.25 : 0.45;
    let lx = C.vx * lead, ly = C.vy * lead;
    const ll = Math.hypot(lx, ly);
    if (ll > 130) { lx *= 130 / ll; ly *= 130 / ll; }
    if (walk) { lx = (walk.door.x - C.x) * 0.5; ly = (walk.door.y - C.y) * 0.5; }
    const k = walk && reducedMotion ? 1 : Math.min(1, dt * 3.5);
    cam.x += (C.x + lx - cam.x) * k;
    cam.y += (C.y + ly - cam.y) * k;
    const flake = setup.snow ? 0.12 : 1;
    if (weather === 'rain') for (const d of drops) { d.y += d.s * flake * dt * (reducedMotion ? 0.35 : 1); d.x -= d.s * (setup.snow ? 0.04 : 0.18) * dt * (reducedMotion ? 0.35 : 1); if (d.y > H) { d.y = -d.l; d.x = Math.random() * (W + 100); } }
    // fireworks night: bursts in the sky over the screen
    if (fireworks) {
      boomIn -= dt;
      if (boomIn <= 0) { boomIn = reducedMotion ? 2.2 : 0.8 + Math.random(); booms.push({ x: W * (0.15 + Math.random() * 0.7), y: H * (0.1 + Math.random() * 0.3), t: 0, c: ['#FF5A7A', '#FFD34D', '#6FE3FF', '#9BFF7A', '#C59BFF'][Math.floor(Math.random() * 5)] }); }
      for (const b of booms) b.t += dt;
      booms = booms.filter((b) => b.t < 1.8);
    }

    const baseZoom = Math.max(0.9, Math.min(1.45, Math.min(W, H) / 410, Math.sqrt(W * H) / 640));
    const zoom = baseZoom * (1 + 0.4 * walkK * walkK * (3 - 2 * walkK));
    const vw = W / zoom, vh = H / zoom;
    let cx = cam.x, cy = cam.y;
    const M = 140;
    cx = vw > TOWN.w + 2 * M ? TOWN.w / 2 : Math.max(vw / 2 - M, Math.min(TOWN.w + M - vw / 2, cx));
    cy = vh > TOWN.h + 2 * M ? TOWN.h / 2 : Math.max(vh / 2 - M, Math.min(TOWN.h + M - vh / 2, cy));
    if (f.shake > 0) { const a = 6 * (f.shake / 0.3); cx += (Math.random() - 0.5) * a; cy += (Math.random() - 0.5) * a; }
    view = { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
    const world = (c: Ctx) => c.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * (W / 2 - cx * zoom), dpr * (H / 2 - cy * zoom));
    const t = f.clock;

    // (the tiles keep their sharpness from the usual zoom, so zooming in to walk doesn't repaint them)
    sat.draw(ctx, view, dpr * zoom, dpr * (W / 2 - cx * zoom), dpr * (H / 2 - cy * zoom), dpr * baseZoom);
    world(ctx);
    drawPondLife(ctx, t, reducedMotion);
    drawPads(ctx, t, reducedMotion);
    drawStopLines(ctx, view);
    if (!isVan) {
      // the target: a glowing outline round the house and the place to stop
      ctx.strokeStyle = '#FFC94A'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
      footPath(ctx, house, 8); ctx.stroke();
      const pulse = reducedMotion ? 0 : Math.sin(t * 4) * 4;
      ctx.fillStyle = f.phase === 'arrived' || f.phase === 'result' ? 'rgba(47,143,70,.35)' : 'rgba(255,201,74,.28)';
      ctx.beginPath(); ctx.arc(house.curb.x, house.curb.y, ARRIVE_R - 14 + pulse, 0, TAU); ctx.fill();
      ctx.setLineDash([8, 7]); ctx.strokeStyle = '#FFC94A'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
    } else if (f.van) {
      drawVanSpots(ctx, f.van, t, reducedMotion);
      drawVanCalls(ctx, f.van, t, reducedMotion);
    }
    // NPC cars, then yours
    for (const n of f.npcs) {
      if (n.x < view.x - 40 || n.x > view.x + view.w + 40 || n.y < view.y - 40 || n.y > view.y + view.h + 40) continue;
      carShadow(ctx, n.x, n.y, n.a, NPC_HL, NPC_HW);
      ctx.save(); ctx.translate(n.x, n.y); ctx.rotate(n.a); drawCarTop(ctx, n.color, { hl: NPC_HL, hw: NPC_HW, brake: n.v < 20, npc: n.model }); ctx.restore();
    }
    if (f.others?.length) {
      for (const o of f.others) if (inView({ x: o.x - 30, y: o.y - 30, w: 60, h: 60 }, view)) carShadow(ctx, o.x, o.y, o.a, CAR_HL, CAR_HW);
      drawOtherCars(ctx, f.others, view, f.clock);
    }
    if (onFoot) {
      // your pets: a little way back along the path you walked
      petLooks.forEach((p, i) => {
        const q = trail[Math.min(trail.length - 1, 5 + i * 4)];
        if (!q) return;
        const r = p.kind === 'bunny' ? 3.6 : 4.4;
        ctx.fillStyle = 'rgba(30,40,80,.25)'; ctx.beginPath(); ctx.ellipse(q.x + 1.5, q.y + 2, r * 1.3, r, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = p.colour; ctx.strokeStyle = shadeHex(p.colour, -0.4); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill(); ctx.stroke();
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(q.x + s * r * 0.6, q.y - r * 0.8, r * 0.38, 0, TAU); ctx.fill(); }
        if (p.kind === 'puppy' && i === 0) { ctx.strokeStyle = '#C42F20'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(C.x, C.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
      });
      drawWalker2D(ctx, { x: C.x, y: C.y, a: C.a, visible: true, step: footStep, size: 1, carDoor: 0, shopDoor: 0 }, look, reducedMotion);
    } else carShadow(ctx, C.x, C.y, C.a, CAR_HL, CAR_HW);
    // you, under the car while you're still getting out
    if (wp && walk) { drawShopDoor2D(ctx, walk, wp, reducedMotion); drawWalker2D(ctx, wp, look, reducedMotion); }
    if (!onFoot) { ctx.save(); ctx.translate(C.x, C.y); ctx.rotate(C.a); }
    if (onFoot) { /* drawn above */ } else if (isVan) drawVanTop(ctx, { hl: CAR_HL, hw: CAR_HW, brake: f.braking, hatch: f.van?.hatch });
    else drawCarTop(ctx, carLook.color, { roofSign: carLook.roofSign, work: carLook.work, stripes: carLook.fast, brake: f.braking, hl: CAR_HL, hw: CAR_HW });
    if (!onFoot) ctx.restore();
    if (wp && walk) drawCarDoor2D(ctx, walk, wp, isVan ? '#8FE3CF' : carLook.color);
    if (isVan && f.van) drawVanPeople(ctx, f.van, t, reducedMotion);

    // night (and, softer and warmer, sunset): a dark shade with holes for the lamps, the windows and the headlights
    const shade = weather === 'night' ? 'rgba(16,18,60,.68)' : weather === 'dusk' ? 'rgba(74,38,96,.36)' : '';
    if (shade) {
      kctx.setTransform(1, 0, 0, 1, 0, 0);
      kctx.globalCompositeOperation = 'source-over';
      kctx.clearRect(0, 0, mask.width, mask.height);
      kctx.fillStyle = shade;
      kctx.fillRect(0, 0, mask.width, mask.height);
      kctx.globalCompositeOperation = 'destination-out';
      world(kctx);
      const glow = (x: number, y: number, r: number, a: number) => {
        const gr = kctx.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        kctx.fillStyle = gr; kctx.beginPath(); kctx.arc(x, y, r, 0, TAU); kctx.fill();
      };
      const cone = (x: number, y: number, a: number, r: number, al: number) => {
        const fx = Math.cos(a), fy = Math.sin(a);
        const ox = x + fx * 14, oy = y + fy * 14;
        const gr = kctx.createRadialGradient(ox, oy, 0, ox, oy, r);
        gr.addColorStop(0, `rgba(0,0,0,${al})`); gr.addColorStop(0.7, `rgba(0,0,0,${al * 0.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        kctx.fillStyle = gr;
        kctx.beginPath(); kctx.moveTo(ox - fy * 8, oy + fx * 8); kctx.arc(ox, oy, r, a - 0.42, a + 0.42); kctx.lineTo(ox + fy * 8, oy - fx * 8); kctx.closePath(); kctx.fill();
      };
      for (const l of LAMPS) if (l.x > view.x - 120 && l.x < view.x + view.w + 120 && l.y > view.y - 120 && l.y < view.y + view.h + 120) glow(l.x, l.y, 95, 0.7);
      for (const h of TOWN.houses) if (inView(h, view, 60)) glow(h.door.x, h.door.y, 46, 0.6);
      glow(TOWN.pizzeria.door.x, TOWN.pizzeria.door.y, 110, 0.8);
      for (const n of f.npcs) cone(n.x, n.y, n.a, 150, 0.6);
      glow(C.x, C.y, 48, 0.75);
      cone(C.x, C.y, C.a, 300, 0.95);
      if (!isVan) glow(house.curb.x, house.curb.y, 90, 0.8);
      if (wp && walk) { glow(wp.x, wp.y, 40, 0.8); glow(walk.door.x, walk.door.y, 80, 0.9 * wp.shopDoor); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(mask, 0, 0);
      // the low sun's orange glow over everything
      if (weather === 'dusk') { ctx.fillStyle = 'rgba(255,140,70,.16)'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
      // lit windows and lamp heads glow through the dark
      world(ctx);
      ctx.fillStyle = '#FFD66B';
      // lit windows along the fronts of the houses and shops
      for (const h of [...TOWN.houses, ...TOWN.shops.filter((s) => s.kind !== 'School')]) {
        if (!inView(h, view, 40)) continue;
        const fx = Math.cos(h.facing), fy = Math.sin(h.facing), rx = -fy, ry = fx;
        for (const k of [-0.5, 0.5]) {
          const x = h.cx + fx * (h.hd - 5) + rx * h.hw * k, y = h.cy + fy * (h.hd - 5) + ry * h.hw * k;
          ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.fill();
        }
      }
      for (const l of LAMPS) { ctx.fillStyle = '#FFF1B8'; ctx.beginPath(); ctx.arc(l.x, l.y, 4, 0, TAU); ctx.fill(); }
    }

    // traffic lights, bright whatever the time of day
    world(ctx);
    drawSignalHeads(ctx, view, lightClock(), !!shade);

    // a soft dark edge, like a photo taken from high up
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(vignette, 0, 0, canvas.width, canvas.height);

    // the pin and the arrow stay bright, whatever the weather
    world(ctx);
    const bob = reducedMotion ? 0 : Math.abs(Math.sin(t * 3)) * -8;
    // over a shop the pin stands on its roof, so it doesn't hide the car parked in its bay
    const pinIn = house.bay ? house.hd : 22;
    const pinX = house.door.x - Math.cos(house.facing) * pinIn, pinY = house.door.y - Math.sin(house.facing) * pinIn;
    if (!isVan) drawPin(ctx, pinX, pinY + bob, 1.25 / Math.max(0.9, zoom), house.num ? String(house.num) : house.id === 'market' ? 'M' : 'P');
    if (isVan && f.van) drawJingle(ctx, f.van, C.x, C.y, t, reducedMotion);
    // on a van round the arrow points to a phone order, if there is one
    if (f.others?.length) drawOtherTags(ctx, f.others, view, zoom);
    const goal = f.guide !== undefined ? f.guide : isVan ? f.van?.calls[0]?.curb : house.curb;
    const dx = (goal?.x ?? C.x) - C.x, dy = (goal?.y ?? C.y) - C.y, dist = Math.hypot(dx, dy);
    if (goal && dist > 170 && f.phase === 'drive') {
      const a = Math.atan2(dy, dx);
      ctx.save(); ctx.translate(C.x + Math.cos(a) * 54, C.y + Math.sin(a) * 54); ctx.rotate(a);
      ctx.fillStyle = '#FFC94A'; ctx.strokeStyle = '#3A2600'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-6, -11); ctx.lineTo(-2, 0); ctx.lineTo(-6, 11); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    if (f.horn > 0) {
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#2B2118'; ctx.lineWidth = 2;
      const hx = C.x + Math.cos(C.a) * 34, hy = C.y + Math.sin(C.a) * 34 - 18;
      rr(ctx, hx - 24, hy - 11, 48, 22, 11); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2B2118'; ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('BEEP!', hx, hy + 1);
    }
    if (f.bumpText > 0) {
      const rise = reducedMotion ? 0 : (0.8 - f.bumpText) * 30;
      ctx.globalAlpha = Math.min(1, f.bumpText * 2);
      ctx.fillStyle = '#E63B2E'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 4;
      ctx.font = `700 18px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeText('Bump!', C.x, C.y - 34 - rise); ctx.fillText('Bump!', C.x, C.y - 34 - rise);
      ctx.globalAlpha = 1;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (weather === 'rain' && setup.snow) {
      ctx.fillStyle = 'rgba(230,240,255,.14)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      for (const d of drops) { ctx.beginPath(); ctx.arc(d.x, d.y, 1.6 + (d.l % 3) * 0.5, 0, Math.PI * 2); ctx.fill(); }
    } else if (weather === 'rain') {
      ctx.fillStyle = 'rgba(40,60,90,.16)'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(215,230,255,.5)'; ctx.lineWidth = 1.3;
      ctx.beginPath();
      for (const d of drops) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * 0.18, d.y + d.l); }
      ctx.stroke();
    }
    for (const b of booms) {
      // a burst: streaks flying out from a bright flash, falling a little as they fade
      const grow = 1 - Math.pow(1 - Math.min(1, b.t / 0.9), 3);
      const r = 10 + grow * Math.min(W, H) * 0.16, a = Math.max(0, 1 - b.t / 1.8), drop = b.t * b.t * 16;
      ctx.save();
      ctx.globalAlpha = a; ctx.strokeStyle = b.c; ctx.fillStyle = b.c; ctx.lineCap = 'round';
      ctx.shadowColor = b.c; ctx.shadowBlur = 10;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let k = 0; k < 26; k++) {
        const ang = (k / 26) * Math.PI * 2, x = b.x + Math.cos(ang) * r, y = b.y + Math.sin(ang) * r + drop;
        ctx.moveTo(b.x + Math.cos(ang) * r * 0.62, b.y + Math.sin(ang) * r * 0.62 + drop * 0.6); ctx.lineTo(x, y);
      }
      ctx.stroke();
      for (let k = 0; k < 26; k++) { const ang = (k / 26) * Math.PI * 2; ctx.beginPath(); ctx.arc(b.x + Math.cos(ang) * r, b.y + Math.sin(ang) * r + drop, 3.6, 0, Math.PI * 2); ctx.fill(); }
      if (b.t < 0.25) { ctx.globalAlpha = 1 - b.t / 0.25; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(b.x, b.y, 14, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
  };

  return {
    kind: '2d',
    resize,
    render,
    mapView: (): MapView => ({ kind: 'rect', ...view }),
    dispose: () => { sat.dispose(); },
  };
};

export default createRenderer2D;
