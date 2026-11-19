/* Pizzeria Pool offline support.
 *
 * On install it saves the page, the built JS/CSS it links to, the icons and the
 * Google Fonts, so after one visit the whole game works with no connection.
 * Bump VERSION when you need every visitor to drop their old saved copy.
 */
const VERSION = 'v8';
const CACHE = `pizzeria-pool-${VERSION}`;
const FONTS = 'pizzeria-pool-fonts';
const BASE = new URL('./', self.location).href;
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'favicon.svg', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

const isFont = (url) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

/** Saves the page plus every /assets/ file and font stylesheet it references. */
async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map((p) => new URL(p, BASE).href));
  const html = await (await cache.match(new URL('./', BASE).href)).text();
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => new URL(m[1], BASE));
  const assets = refs.filter((u) => u.origin === self.location.origin && u.pathname.includes('/assets/'));
  await cache.addAll(assets.map((u) => u.href));
  // the stylesheets point at the font files; save those too so text looks right offline
  for (const css of assets.filter((u) => u.pathname.endsWith('.css'))) {
    const text = await (await cache.match(css.href)).text();
    const fonts = [...text.matchAll(/url\(([^)]+\.woff2?)\)/g)].map((m) => new URL(m[1].replace(/["']/g, ''), css.href).href);
    await cache.addAll([...new Set(fonts)]);
  }
  // Fonts are nice to have: never let them block going offline-ready.
  try {
    const fonts = await caches.open(FONTS);
    for (const css of refs.filter(isFont).filter((u) => u.pathname.startsWith('/css'))) {
      const res = await fetch(css.href, { mode: 'cors' });
      if (!res.ok) continue;
      await fonts.put(css.href, res.clone());
      const files = [...(await res.text()).matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]);
      await Promise.all(files.map((f) => fetch(f, { mode: 'cors' }).then((r) => r.ok && fonts.put(f, r))));
    }
  } catch { /* offline during install: fonts get saved on a later visit */ }
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pizzeria-pool-') && k !== CACHE && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Pages: try the network for the newest version, fall back to the saved page.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(new URL('./', BASE).href, res.clone()));
          return res;
        })
        .catch(() => caches.match(new URL('./', BASE).href)),
    );
    return;
  }

  // Fonts: saved copy first, refresh in the background.
  if (isFont(url)) {
    e.respondWith(
      caches.open(FONTS).then(async (c) => {
        const hit = await c.match(req.url);
        const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') c.put(req.url, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      }),
    );
    return;
  }

  // Our own files (hashed JS/CSS, icons): saved copy first, else fetch and save.
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        return res;
      })),
    );
  }
});
