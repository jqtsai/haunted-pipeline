// Mutation runs only (vitest.stryker.config.ts aliases `fast-check` to this file): the same library, but
// every property is capped at 20 runs, so ~4,700 mutants finish in reasonable time. `npm test` keeps the
// full run counts. The real package is imported by its file path so the alias does not loop.
import * as real from '../../node_modules/fast-check/lib/fast-check.js';
import type * as FC from 'fast-check';
const lib = real as unknown as typeof FC;
export const MUTATION_NUM_RUNS = 20;
const assert = ((property: Parameters<typeof FC.assert>[0], params?: Parameters<typeof FC.assert>[1]) =>
  lib.assert(property, { ...params, numRuns: Math.min(params?.numRuns ?? 100, MUTATION_NUM_RUNS) })) as typeof FC.assert;
const capped = { ...lib, assert } as typeof FC;
export default capped;
export * from '../../node_modules/fast-check/lib/fast-check.js';
