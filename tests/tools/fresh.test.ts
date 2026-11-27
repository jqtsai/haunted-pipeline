// The committed bundles (bin/haunted-pipeline.mjs, mcp/server.mjs and the Kiro Power's copy power/mcp/server.mjs)
// must match what the sources build.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs build script without types
import { bundleAll } from '../../scripts/build-tools.mjs';
describe('committed tool bundles', () => {
  it('are up to date (run `npm run build:tools` if this fails)', async () => {
    const root = resolve(__dirname, '../..');
    const built = (await bundleAll(root)) as Record<string, string>;
    for (const [out, text] of Object.entries(built)) {
      expect(readFileSync(resolve(root, out), 'utf8') === text, `${out} is stale`).toBe(true);
    }
  }, 60_000);
});
