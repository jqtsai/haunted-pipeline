// Vitest configuration for mutation testing only (`npm run mutate`, v4 R7). Not used by `npm test`.
// Leaves out tests that read source files or committed bundles, because Stryker runs them on an
// instrumented copy of the code (they would fail for every mutant, or never see the mutant at all):
// the bundle-freshness, purity, module-boundary, DOM-free, offline-scan and build tests, and the tests that
// spawn the bundled CLI and MCP server.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
export default defineConfig({
  // Every property runs at most 20 times during mutation testing (tests/helpers/fast-check-capped.ts).
  resolve: { alias: [{ find: /^fast-check$/, replacement: fileURLToPath(new URL('../../tests/helpers/fast-check-capped.ts', import.meta.url)) }] },
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: [
      'tests/tools/fresh.test.ts',
      'tests/core/purity.test.ts',
      'tests/core/pipeline/boundary.test.ts',
      'tests/cli/dom-free.test.ts',
      'tests/cli/cli.test.ts',
      'tests/cli/mcp.test.ts',
      'tests/teacher/grade-cli.test.ts',
      'tests/offline.test.ts',
      'tests/pwa/build.test.ts',
    ],
    environment: 'node',
    testTimeout: 60_000,
  },
});
