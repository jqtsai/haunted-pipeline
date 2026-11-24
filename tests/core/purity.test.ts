// tasks.md 23.3 / tech.md: the simulator core (assembler, CPU, pipeline) is pure and
// framework-free, and deterministic: no UI imports, no DOM or browser globals, no clocks,
// no randomness, no timers. (R14.4, R5.4)
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(__dirname, '../../src/core');

function tsFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? tsFiles(p) : p.endsWith('.ts') ? [p] : [];
  });
}

/** Removes comments and string/template contents, so only code is checked. */
function codeOnly(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1')
    .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, '""');
}

const FORBIDDEN: readonly [string, RegExp][] = [
  ['document', /\bdocument\b/],
  ['window', /\bwindow\b/],
  ['globalThis', /\bglobalThis\b/],
  ['navigator', /\bnavigator\b/],
  ['localStorage', /\blocalStorage\b/],
  ['Math.random', /\bMath\.random\b/],
  ['Date', /\bDate\b/],
  ['performance', /\bperformance\b/],
  ['setTimeout', /\bset(?:Timeout|Interval)\b/],
  ['crypto', /\bcrypto\b/],
];

const files = tsFiles(root);

describe('simulator core purity', () => {
  it('has files to check', () => {
    expect(files.length).toBeGreaterThanOrEqual(15);
  });

  it.each(files.map((f) => relative(root, f)))('%s uses no browser globals, clocks or randomness', (rel) => {
    const code = codeOnly(readFileSync(join(root, rel), 'utf8'));
    for (const [name, re] of FORBIDDEN) expect(re.test(code), `${rel} uses ${name}`).toBe(false);
  });

  it.each(files.map((f) => relative(root, f)))('%s does not import the UI', (rel) => {
    const src = readFileSync(join(root, rel), 'utf8');
    for (const m of src.matchAll(/\bfrom\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
      const spec = m[1] ?? m[2]!;
      expect(spec, `${rel} imports ${spec}`).not.toMatch(/(^|\/)ui(\/|$)/);
      expect(spec.startsWith('.') || spec.startsWith('node:') === false, `${rel} imports package ${spec}`).toBe(true);
    }
  });

  it('the checker itself catches violations', () => {
    expect(FORBIDDEN.find(([n]) => n === 'Date')![1].test(codeOnly('const t = Date.now();'))).toBe(true);
    expect(FORBIDDEN.find(([n]) => n === 'Date')![1].test(codeOnly('// Date is not used\nconst s = "Date";'))).toBe(false);
  });
});
