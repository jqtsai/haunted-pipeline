// v3 R7.4: the built manifest and service worker respect the Vite base, and every precache entry exists.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { build, resolveConfig } from 'vite';
import { validatePrecache } from '../../src/pwa/precache';
let dir = '';
let base = '';
beforeAll(async () => {
  base = (await resolveConfig({}, 'build')).base;
  dir = mkdtempSync(join(tmpdir(), 'haunted-pipeline-pwa-'));
  await build({ mode: 'production', logLevel: 'silent', build: { outDir: dir, emptyOutDir: true } });
}, 60_000);
afterAll(() => {
  if (dir !== '') rmSync(dir, { recursive: true, force: true });
});
describe('offline app build', () => {
  it('uses the GitHub Pages base', () => {
    expect(base).toBe('/haunted-pipeline/');
  });
  it('manifest: start_url, scope and icons are under the base and the icons exist', () => {
    const m = JSON.parse(readFileSync(join(dir, 'manifest.webmanifest'), 'utf8'));
    expect(m.start_url).toBe(base);
    expect(m.scope).toBe(base);
    expect(m.display).toBe('standalone');
    for (const icon of m.icons) {
      expect(icon.src.startsWith(base)).toBe(true);
      expect(existsSync(join(dir, icon.src.slice(base.length)))).toBe(true);
    }
    expect(m.icons.some((i: { sizes: string }) => i.sizes === '192x192')).toBe(true);
    expect(m.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true);
  });
  it('index.html links the manifest under the base and the page registers sw.js with that scope', () => {
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    expect(html).toContain(`href="${base}manifest.webmanifest"`);
    const js = readdirSync(join(dir, 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(dir, 'assets', f), 'utf8')).join('\n');
    expect(js).toContain('serviceWorker');
    expect(js).toContain(`${base}`);
    expect(js).toMatch(/serviceWorker\.register\(`\$\{\w+\}sw\.js`,\{scope:\w+\}\)/);
  });
  it('sw.js: base, cache name and every precache entry under the base and present in dist', () => {
    const sw = readFileSync(join(dir, 'sw.js'), 'utf8');
    expect(sw).toContain(`const BASE = '${base}';`);
    expect(sw).not.toMatch(/__(VERSION|BASE|PRECACHE)__/);
    const list = JSON.parse(sw.match(/const PRECACHE = (\[[\s\S]*?\]);/)![1]!) as string[];
    expect(list).toContain(base);
    expect(list).toContain(`${base}index.html`);
    expect(list).toContain(`${base}manifest.webmanifest`);
    expect(list.some((u) => /assets\/index-.*\.js$/.test(u))).toBe(true);
    expect(validatePrecache(list, base, (rel) => existsSync(join(dir, rel)))).toEqual([]);
    expect(list).not.toContain(`${base}sw.js`);
  });
});
