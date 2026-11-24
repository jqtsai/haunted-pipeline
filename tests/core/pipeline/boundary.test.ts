// tasks.md 14.5 / structure.md: the pipeline model must not re-implement ALU semantics, so no
// file under src/core/pipeline/ may import alu, execute, memory, registers (or machine, syscalls)
// from src/core/cpu/. Type-only imports from trace.ts are allowed.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(__dirname, '../../../src/core/pipeline');
const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));

/** Every import/export-from statement, as [isTypeOnly, specifier]. */
function imports(src: string): [boolean, string][] {
  const out: [boolean, string][] = [];
  const re = /^\s*(import|export)\s+(type\s+)?[^'"]*?from\s+['"]([^'"]+)['"]/gm;
  for (const m of src.matchAll(re)) out.push([m[2] !== undefined, m[3]!]);
  for (const m of src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) out.push([false, m[1]!]);
  return out;
}

describe('pipeline module boundary', () => {
  it('has files to check', () => {
    expect(files.length).toBeGreaterThanOrEqual(3);
  });

  it.each(files)('%s imports only types from the CPU, and only from trace.ts', (file) => {
    for (const [typeOnly, spec] of imports(readFileSync(join(dir, file), 'utf8'))) {
      if (!spec.includes('/cpu/')) continue;
      expect(spec, `${file} imports ${spec}`).toMatch(/\/cpu\/trace$/);
      expect(typeOnly, `${file} must use "import type" for ${spec}`).toBe(true);
    }
  });
});
