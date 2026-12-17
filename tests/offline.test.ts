import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { build } from 'vite';

// Playing offline: the offline worker (public/sw.js) saves every file the build lists. A listed file that the
// build never wrote is a 404 on the website, and that once stopped the whole game being saved for offline.
describe('offline play', () => {
  it('lists only files the build wrote, and the page and icons', async () => {
    const out = mkdtempSync(join(tmpdir(), 'pp-offline-'));
    try {
      await build({ logLevel: 'silent', build: { outDir: out, emptyOutDir: true } });
      const sw = readFileSync(join(out, 'sw.js'), 'utf8');
      const m = sw.match(/const BUILD = (.*);/);
      expect(m).toBeTruthy();
      const { version, files } = JSON.parse(m![1]) as { version: string; files: string[] };
      expect(version).not.toBe('dev');
      expect(files.length).toBeGreaterThan(20);
      expect(files.filter((f) => !existsSync(join(out, f)))).toEqual([]);
      // the parts that only load when needed are in there too
      expect(files.some((f) => /^assets\/MarketWalk-.*\.js$/.test(f))).toBe(true);
      expect(files.some((f) => f.endsWith('.css'))).toBe(true);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 120_000);
});
