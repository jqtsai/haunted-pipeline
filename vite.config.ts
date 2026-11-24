/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest, precacheList } from './src/pwa/precache';
// GitHub Pages project page: https://<user>.github.io/haunted-pipeline/
// Change `base` if the repository is renamed (design.md §12, decision 8).
const BASE = '/haunted-pipeline/';
/**
 * v3 R7: after the build, writes manifest.webmanifest and a hand-written service worker (sw.js)
 * whose precache list is every built file under the base. The worker is scripts/sw-template.js.
 */
function offlineApp(): Plugin {
  let outDir = '';
  let base = BASE;
  const walk = (d: string, out: string[] = []): string[] => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p, out);
      else out.push(relative(outDir, p).split('\\').join('/'));
    }
    return out;
  };
  return {
    name: 'haunted-pipeline-offline-app',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      base = config.base;
    },
    closeBundle() {
      writeFileSync(join(outDir, 'manifest.webmanifest'), JSON.stringify(buildManifest(base, { background: '#12091a', theme: '#12091a' }), null, 2));
      const files = walk(outDir).sort();
      const list = precacheList(files, base);
      const version = createHash('sha256')
        .update(files.filter((f) => f !== 'sw.js').map((f) => f + readFileSync(join(outDir, f)).toString('base64')).join('|'))
        .digest('hex')
        .slice(0, 12);
      const template = readFileSync(fileURLToPath(new URL('./scripts/sw-template.js', import.meta.url)), 'utf8');
      writeFileSync(
        join(outDir, 'sw.js'),
        template.replace('__VERSION__', version).replace('__BASE__', base).replace('__PRECACHE__', JSON.stringify(list, null, 2)),
      );
    },
  };
}
export default defineConfig({
  base: BASE,
  plugins: [offlineApp()],
  build: {
    outDir: 'dist',
    // Everything is bundled; no runtime network calls (tech.md).
    assetsInlineLimit: 0,
    // One bundle, no preloads: the modulepreload polyfill (which calls fetch) is not needed.
    modulePreload: { polyfill: false },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // Core tests run in node. UI tests opt into jsdom with a
    // `// @vitest-environment jsdom` comment at the top of the file.
    environment: 'node',
    // Property tests run hundreds of generated programs; the 5 s default is too tight when
    // test files run in parallel on a slow machine.
    testTimeout: 30_000,
  },
});
