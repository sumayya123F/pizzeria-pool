// The sky: a soft cartoon gradient with round, flat-bottomed clouds by day, a lilac overcast in the rain,
// and a deep blue-violet night with twinkly stars. Painted once on a canvas (no photo textures anywhere).

import * as THREE from 'three';
import { rng } from './kit';

/** The sky dome's texture (equirectangular, top half is the sky). */
export function skyTexture(weather: 'clear' | 'rain' | 'night' | 'dusk', top: string, horizon: string, lowPower: boolean): THREE.CanvasTexture {
  const w = lowPower ? 512 : 1024, h = w / 2;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  const R = rng(weather === 'rain' ? 41 : weather === 'night' ? 7 : weather === 'dusk' ? 77 : 1234);
  const g = c.createLinearGradient(0, 0, 0, h / 2);
  const mid = '#' + new THREE.Color(top).lerp(new THREE.Color(horizon), 0.5).getHexString();
  g.addColorStop(0, top); g.addColorStop(0.6, mid); g.addColorStop(1, horizon);
  c.fillStyle = g; c.fillRect(0, 0, w, h / 2);
  c.fillStyle = horizon; c.fillRect(0, h / 2, w, h / 2);

  /** A cartoon cloud: a row of round puffs on a flat bottom, a lighter top; wraps round; widened near the top of the dome. */
  const cloud = (cx: number, cy: number, size: number, body: string, light: string, under: string) => {
    const lat = (0.5 - cy / h) * Math.PI, sx = 1 / Math.max(0.3, Math.cos(lat));
    const n = 3 + Math.floor(R() * 3);
    const puffs = Array.from({ length: n }, (_, k) => {
      const t = n === 1 ? 0.5 : k / (n - 1);
      return { x: (t - 0.5) * size * 2.2, r: size * (0.45 + Math.sin(t * Math.PI) * 0.45 + R() * 0.15) };
    });
    for (const rep of [-w, 0, w]) {
      c.save();
      c.translate(cx + rep, cy);
      c.scale(sx, 1);
      c.beginPath(); c.rect(-size * 4, -size * 4, size * 8, size * 4.3); c.clip();
      // a soft shadow along the bottom, then the cloud, then its sunny top
      for (const [col, dy, k] of [[under, size * 0.12, 1], [body, 0, 1], [light, -size * 0.12, 0.7]] as const) {
        c.fillStyle = col;
        c.beginPath();
        for (const p of puffs) { c.moveTo(p.x + p.r * k, dy - p.r * 0.2); c.arc(p.x, dy - p.r * 0.2, p.r * k, 0, Math.PI * 2); }
        c.fill();
        c.fillRect(puffs[0].x, dy - size * 0.2, puffs[n - 1].x - puffs[0].x, size * 0.2);
      }
      c.restore();
    }
  };

  if (weather === 'clear') {
    for (let k = 0; k < 14; k++) {
      const y = h * (0.2 + R() * 0.24);
      const s = w * (0.018 + R() * 0.02) * (1 - (y / h - 0.2));
      cloud(R() * w, y, s, '#FFFFFF', '#FFFFFF', '#DCE8FF');
    }
  } else if (weather === 'dusk') {
    // a few long clouds lit pink and gold from below, and the first stars high up
    for (let k = 0; k < 10; k++) {
      const y = h * (0.26 + R() * 0.2);
      cloud(R() * w, y, w * (0.02 + R() * 0.018), '#F39BA0', '#FFD0A0', '#B7709E');
    }
    for (let k = 0; k < 40; k++) {
      c.fillStyle = `rgba(255,248,220,${0.3 + R() * 0.4})`;
      c.beginPath(); c.arc(R() * w, R() * h * 0.14, (0.5 + R()) * (w / 1024), 0, Math.PI * 2); c.fill();
    }
  } else if (weather === 'rain') {
    for (let k = 0; k < 40; k++) {
      const y = h * (0.06 + R() * 0.42);
      cloud(R() * w, y, w * (0.03 + R() * 0.03), '#B9B4D8', '#CAC6E6', '#9C97C2');
    }
  } else {
    // stars: little round dots and a few four-point twinkles
    for (let k = 0; k < (lowPower ? 140 : 260); k++) {
      const x = R() * w, y = R() * h * 0.46, r = 0.6 + R() * 1.4;
      c.fillStyle = `rgba(255,248,220,${0.5 + R() * 0.5})`;
      c.beginPath(); c.arc(x, y, r * (w / 1024), 0, Math.PI * 2); c.fill();
    }
    for (let k = 0; k < 18; k++) {
      const x = R() * w, y = R() * h * 0.36, s = (3 + R() * 4) * (w / 1024);
      c.fillStyle = '#FFF4C8';
      c.beginPath();
      c.moveTo(x, y - s * 2); c.quadraticCurveTo(x, y, x + s * 2, y); c.quadraticCurveTo(x, y, x, y + s * 2); c.quadraticCurveTo(x, y, x - s * 2, y); c.quadraticCurveTo(x, y, x, y - s * 2);
      c.fill();
    }
    for (let k = 0; k < 6; k++) cloud(R() * w, h * (0.3 + R() * 0.15), w * 0.025, '#3A3478', '#463F8C', '#2E2A64');
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
