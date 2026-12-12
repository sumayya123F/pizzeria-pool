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
    generateBundle(_, bundle) {
      files = Object.keys(bundle)
        .filter((f) => f !== 'index.html' && !f.endsWith('.map'))
        .filter((f) => !f.endsWith('.woff') || !bundle[f + '2']) // every browser that runs the game reads .woff2
        .sort();
    },
    closeBundle() {
      const sw = join(outDir, 'sw.js');
      if (!existsSync(sw)) return;
      const all = [...files, 'privacy.html', 'support.html'].filter((f) => f.includes('/') || existsSync(join(outDir, f)));
      const version = createHash('sha256').update(all.join('\n')).digest('hex').slice(0, 10);
      const src = readFileSync(sw, 'utf8');
      const out = src.replace("const BUILD = { version: 'dev', files: [] };", `const BUILD = ${JSON.stringify({ version, files: all })};`);
      if (out === src) throw new Error('offline-list: BUILD line not found in sw.js');
      writeFileSync(sw, out);
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineList()],
  test: { include: ['tests/**/*.test.ts'] },
} as never);
