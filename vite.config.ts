import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Tells the offline worker (public/sw.js) every file of this build, so the first visit saves the whole game,
 * including the parts that only load when needed (multiplayer, the 3D drive). The list's hash is the version,
 * so every new build reaches players the next time they're online.
 */
function offlineList(): Plugin {
  let outDir = 'dist';
  let files: string[] = [];
  return {
    name: 'offline-list',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    // writeBundle, not generateBundle: Vite drops CSS-only chunks (a JS file that would just load a .css) late in
    // generateBundle, so only the bundle as written is the real list. A file named here that isn't on the server
    // would stop the whole game being saved for offline.
    writeBundle(_, bundle) {
      files = Object.keys(bundle)
        .filter((f) => f !== 'index.html' && !f.endsWith('.map'))
        .filter((f) => !f.endsWith('.woff') || !bundle[f + '2']) // every browser that runs the game reads .woff2
        .sort();
    },
    closeBundle() {
      const sw = join(outDir, 'sw.js');
      if (!existsSync(sw)) return;
      const all = [...files, 'privacy.html', 'support.html'].filter((f) => existsSync(join(outDir, f)));
      const version = createHash('sha256').update(all.join('\n')).digest('hex').slice(0, 10);
      const src = readFileSync(sw, 'utf8');
      const out = src.replace("const BUILD = { version: 'dev', files: [] };", `const BUILD = ${JSON.stringify({ version, files: all })};`);
      if (out === src) throw new Error('offline-list: BUILD line not found in sw.js');
      writeFileSync(sw, out);
    },
  };
}

/**
 * The website's public address: SITE_URL if set, else the production domain Vercel gives the build
 * (a custom domain, once there is one), else the project's vercel.app address.
 */
const SITE_URL = (() => {
  const raw = process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || 'slice-street.vercel.app';
  return (/^https?:\/\//.test(raw) ? raw : 'https://' + raw).replace(/\/+$/, '');
})();

/** Pages search engines should list: the game (the home page) and Pizzeria Pool's site. Add the privacy and help pages once they have a real contact email. */
const PAGES = ['/', '/pizzeria'];

/** For search engines: the site's address in index.html, and robots.txt and sitemap.xml next to it. */
function seo(): Plugin {
  return {
    name: 'seo',
    // before Vite reads the page's links
    transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE_URL%', SITE_URL) },
    generateBundle() {
      const day = new Date().toISOString().slice(0, 10);
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n` });
      const urls = PAGES.map((p) => `  <url><loc>${SITE_URL}${p === '/' ? '/' : p}</loc><lastmod>${day}</lastmod><priority>${p === '/' ? '1.0' : '0.6'}</priority></url>`).join('\n');
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n` });
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineList(), seo()],
  define: { __SITE_URL__: JSON.stringify(SITE_URL) },
  test: { include: ['tests/**/*.test.ts'] },
} as never);
