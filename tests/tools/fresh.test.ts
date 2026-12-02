// The committed bundles (bin/haunted-pipeline.mjs, mcp/server.mjs and the Kiro Power's copy power/mcp/server.mjs)
// must match what the sources build, and so must the THIRD_PARTY_LICENSES.txt files next to the bundles that contain
// npm packages (the MIT, ISC and BSD-3-Clause licenses require the notice to travel with the code).
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { build } from 'esbuild';
// @ts-expect-error plain .mjs build script without types
import { bundleAll, bundledPackages } from '../../scripts/build-tools.mjs';
describe('committed tool bundles', () => {
  it('are up to date (run `npm run build:tools` if this fails)', async () => {
    const root = resolve(__dirname, '../..');
    const built = (await bundleAll(root)) as Record<string, string>;
    for (const [out, text] of Object.entries(built)) {
      expect(readFileSync(resolve(root, out), 'utf8') === text, `${out} is stale`).toBe(true);
    }
  }, 60_000);
  it('has a license file for every bundle that contains npm packages, and none for the others', async () => {
    const root = resolve(__dirname, '../..');
    const built = (await bundleAll(root)) as Record<string, string>;
    expect(Object.keys(built).filter((k) => k.endsWith('THIRD_PARTY_LICENSES.txt')).sort()).toEqual(['mcp/THIRD_PARTY_LICENSES.txt', 'power/mcp/THIRD_PARTY_LICENSES.txt']);
    expect(existsSync(resolve(root, 'bin/THIRD_PARTY_LICENSES.txt')), 'the CLI bundle has no npm package').toBe(false);
    expect(readFileSync(resolve(root, 'power/mcp/THIRD_PARTY_LICENSES.txt'), 'utf8') === readFileSync(resolve(root, 'mcp/THIRD_PARTY_LICENSES.txt'), 'utf8')).toBe(true);
  }, 60_000);
  it('names in mcp/THIRD_PARTY_LICENSES.txt exactly the packages esbuild bundles into mcp/server.mjs', async () => {
    const root = resolve(__dirname, '../..');
    const r = await build({
      bundle: true, platform: 'node', format: 'esm', target: 'node20', logLevel: 'silent', legalComments: 'none', loader: { '.s': 'text' },
      absWorkingDir: root, entryPoints: ['src/mcp/server.ts'], outfile: 'mcp/server.mjs', write: false, metafile: true,
    });
    const bundled = (bundledPackages(r.metafile, root) as { name: string; version: string }[]).map((p) => `${p.name} ${p.version}`);
    const text = readFileSync(resolve(root, 'mcp/THIRD_PARTY_LICENSES.txt'), 'utf8');
    const named = [...text.matchAll(/^={72}\n(\S+ \S+)\nLicense: /gm)].map((m) => m[1]);
    expect(named).toEqual(bundled);
    expect(bundled.length).toBeGreaterThan(0);
  }, 60_000);
});
