// The CLI and MCP bundles reuse these UI modules, so they must stay free of DOM access.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
const FILES = ['src/teacher/pack.ts', 'src/teacher/grade.ts', 'src/teacher/report.ts', 'src/cli/report.ts', 'src/ui/hazardGroups.ts', 'src/ui/ghostText.ts', 'src/ui/parseInput.ts'];
describe('modules shared with the CLI', () => {
  it.each(FILES)('%s has no DOM references', (f) => {
    const text = readFileSync(resolve(__dirname, '../..', f), 'utf8').replace(/\/\/.*$/gm, '');
    expect(text).not.toMatch(/\b(document|window|navigator|localStorage|HTMLElement)\b/);
  });
});
