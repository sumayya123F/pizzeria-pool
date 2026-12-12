/* Pizzeria Pool offline support.
 *
 * On the first visit it saves the whole game: the page, every built JS/CSS file (also the parts that only load
 * when needed, like multiplayer and the 3D driving), the fonts, the icons and the help pages. After that the game
 * opens and plays with no connection at all.
 *
 * The build fills in BUILD below (see vite.config.ts), so each new build gets a new version and players pick up
 * your update the next time they're online.
 */
const BUILD = { version: 'dev', files: [] };
const CACHE = `pizzeria-pool-${BUILD.version}`;
const BASE = new URL('./', self.location).href;
const HOME = new URL('./', BASE).href;
const SHELL = ['./', 'manifest.webmanifest', 'favicon.svg', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];
/** how long a page load waits for the network before using the saved copy (for a weak signal) */
const NET_WAIT_MS = 3500;

async function precache() {
  const cache = await caches.open(CACHE);
  const urls = [...new Set([...SHELL, ...BUILD.files])].map((p) => new URL(p, BASE).href);
  // reuse files the last version already saved (hashed files never change), fetch the rest
  await Promise.all(urls.map(async (u) => {
    const old = u.includes('/assets/') ? await caches.match(u) : undefined;
    if (old) return cache.put(u, old);
    const res = await fetch(u, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${u}: ${res.status}`);
    return cache.put(u, res);
  }));
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    // Keep the newest older copy too: a tab still running the last version may yet ask for its files.
    const ours = (await caches.keys()).filter((k) => k.startsWith('pizzeria-pool-') && k !== CACHE);
    await Promise.all(ours.slice(0, -1).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

const fromCache = async (req) => (await caches.match(req, { ignoreSearch: true })) || caches.match(HOME);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // sign-in and online rooms: straight to the network

  // Pages: the newest version when online, the saved one when offline (or the signal is too weak).
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(url.origin + url.pathname, copy)); }
        return res;
      });
      net.catch(() => {}); // handled below; this just keeps a late failure quiet
      const slow = new Promise((r) => setTimeout(r, NET_WAIT_MS));
      try {
        const first = await Promise.race([net, slow]);
        if (first) return first;
        return (await fromCache(req)) || await net;
      } catch {
        return (await fromCache(req)) || Response.error();
      }
    })());
    return;
  }

  // Our own files (hashed JS/CSS, fonts, icons): saved copy first, else fetch and save.
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })),
  );
});
