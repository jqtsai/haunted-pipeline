// v5 R3.3: --lang on the CLI, the grade subcommand and the MCP tools. Human text follows the language;
// JSON field names, PASS/FAIL, badges and exit codes do not.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LANGUAGES } from '../../src/ui/i18n';
import { cli } from '../helpers/cliRun';
const root = resolve(__dirname, '../..');
const loop = resolve(root, 'src/examples/loop-sum.s');
const PACK = resolve(root, 'docs/examples/sum-pack');
const SUBS = resolve(root, 'docs/examples/submissions');
const others = LANGUAGES.filter((l) => l.code !== 'en');
const bad = (() => {
  const p = join(mkdtempSync(join(tmpdir(), 'hp-lang-')), 'bad.s');
  writeFileSync(p, 'main:\n  addi $t0, $t0, 5\n  j nowhere\n');
  return p;
})();
describe('CLI --lang', () => {
  it('English is the default and --lang en gives the same text', () => {
    expect(cli([loop, '--lang', 'en']).out).toBe(cli([loop]).out);
  });
  it.each(others.map((l) => l.code))('%s: ghost sentences and labels are translated, program output and badges are not', (code) => {
    const en = cli([loop]);
    const r = cli([loop, '--lang', code]);
    expect(r.code).toBe(0);
    expect(r.out).not.toBe(en.out);
    expect(r.out.startsWith('55\n')).toBe(true);
    expect(r.out).toMatch(/\[BRANCH\]/);
    expect(r.out).toMatch(/71/);
    expect(r.out).not.toMatch(/Instructions:|Ghosts:/);
  });
  it.each(others.map((l) => l.code))('%s: an assembly error on stderr is translated and keeps line and column', (code) => {
    const r = cli([bad, '--lang', code]);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/bad\.s:3:5: /);
    expect(r.err).not.toMatch(/Undefined label/);
    expect(r.err).toContain('nowhere');
  });
  it('--json keeps its field names and gets the message in the language, with the code', () => {
    const j = JSON.parse(cli([bad, '--json', '--lang', 'ja']).out);
    expect(Object.keys(j)).toEqual(Object.keys(JSON.parse(cli([bad, '--json']).out)));
    expect(j.errors[0].code).toBe('asm.undefinedLabel');
    expect(j.errors[0].message).not.toMatch(/Undefined label/);
  });
  it('rejects an unknown language and names the choices', () => {
    const r = cli([loop, '--lang', 'klingon']);
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/--lang must be one of en, zh-TW, zh-CN, ja, ko, es, vi/);
    expect(cli([loop, '--lang']).code).toBe(1);
  });
  it('is not case sensitive', () => {
    expect(cli([loop, '--lang', 'ZH-tw']).out).toBe(cli([loop, '--lang', 'zh-TW']).out);
  });
});
describe('grade --lang', () => {
  it('translates the text report and keeps PASS and FAIL', () => {
    const en = cli(['grade', PACK, SUBS]).out;
    for (const l of others) {
      const r = cli(['grade', PACK, SUBS, '--lang', l.code]);
      expect(r.code).toBe(1);
      expect(r.out).not.toBe(en);
      expect(r.out).toMatch(/PASS /);
      expect(r.out).toMatch(/FAIL /);
      expect(r.out).not.toMatch(/submissions passed every case/);
    }
  });
  it('translates the Markdown headings, and JSON keeps its keys and reason codes', () => {
    const md = cli(['grade', PACK, SUBS, '--md', '--lang', 'es']).out;
    expect(md).toContain('| Entrega | Puntuación | Aprobados |');
    const j = JSON.parse(cli(['grade', PACK, SUBS, '--json', '--lang', 'ko']).out);
    expect(j.submissions[1].cases.map((c: { reason: string }) => c.reason)).toEqual(['wrong-output', 'pass', 'wrong-output']);
    expect(j.submissions[3].cases[0].detail).toMatch(/5.*20/);
  });
  it('rejects an unknown language with exit code 2', () => {
    expect(cli(['grade', PACK, SUBS, '--lang', 'xx']).code).toBe(2);
  });
});
describe('MCP lang argument', () => {
  let client: Client;
  const textOf = (r: unknown): string => (r as { content: { text: string }[] }).content[0]!.text;
  beforeAll(async () => {
    client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [resolve(root, 'mcp/server.mjs')] }));
  });
  afterAll(async () => {
    await client.close();
  });
  it('run_program and assemble answer in the language asked, and go back to English when it is left out', async () => {
    const source = 'main:\n  j nowhere\n';
    const ja = JSON.parse(textOf(await client.callTool({ name: 'assemble', arguments: { source, lang: 'ja' } })));
    expect(ja.errors[0].message).toContain('未定義のラベル');
    const en = JSON.parse(textOf(await client.callTool({ name: 'assemble', arguments: { source } })));
    expect(en.errors[0].message).toBe('Undefined label "nowhere"');
    const run = JSON.parse(textOf(await client.callTool({ name: 'run_program', arguments: { source: 'li $v0, 1\nli $a0, 7\nsyscall\nli $v0, 10\nsyscall\nlw $t0, 0($t1)', lang: 'es' } })));
    expect(run.console).toBe('7');
  });
  it('explain_hazards sentences follow the language', async () => {
    const src = 'main:\n  lw $t0, 0($sp)\n  addi $t1, $t0, 1\n  li $v0, 10\n  syscall\n';
    const es = JSON.parse(textOf(await client.callTool({ name: 'explain_hazards', arguments: { source: src, lang: 'es' } })));
    const en = JSON.parse(textOf(await client.callTool({ name: 'explain_hazards', arguments: { source: src } })));
    expect(es.ghosts.groups[0].sentence).not.toBe(en.ghosts.groups[0].sentence);
    expect(es.ghosts.groups[0].sentence).toMatch(/pipeline/);
  });
  it('rejects a language that is not registered', async () => {
    const r = await client.callTool({ name: 'assemble', arguments: { source: 'nop', lang: 'xx' } });
    expect((r as { isError?: boolean }).isError).toBe(true);
  });
});
