/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// GitHub Pages project page: https://<user>.github.io/haunted-pipeline/
// Change `base` if the repository is renamed (design.md §12, decision 8).
export default defineConfig({
  base: '/haunted-pipeline/',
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
