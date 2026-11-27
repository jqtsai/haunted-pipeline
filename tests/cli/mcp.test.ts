// v3 R4.4: start the server, list the tools and call run_program on loop-sum.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
const root = resolve(__dirname, '../..');
const loopSum = readFileSync(resolve(root, 'src/examples/loop-sum.s'), 'utf8');
let client: Client;
const textOf = (r: unknown): string => ((r as { content: { text: string }[] }).content[0]!.text);
beforeAll(async () => {
  client = new Client({ name: 'test', version: '0.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [resolve(root, 'mcp/server.mjs')] }));
});
afterAll(async () => {
  await client.close();
});
describe('MCP server', () => {
  it('lists assemble, run_program and explain_hazards', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['assemble', 'explain_hazards', 'run_program']);
  });
  it('run_program on loop-sum prints 55 with the expected totals', async () => {
    const r = JSON.parse(textOf(await client.callTool({ name: 'run_program', arguments: { source: loopSum } })));
    expect(r.outcome).toBe('exited');
    expect(r.console).toBe('55');
    expect(r.totals.forwardingOn).toBe(71);
    expect(r.totals.forwardingOff).toBe(106);
    expect(r.ghosts.groups.length).toBe(2);
  });
  it('honours forwarding, branch and input options', async () => {
    const off = JSON.parse(textOf(await client.callTool({ name: 'run_program', arguments: { source: loopSum, forwarding: false, branch: 'MEM' } })));
    expect(off.settings).toEqual({ forwarding: false, branch: 'MEM', delayed: false, predictor: { kind: 'none', entries: 16 } });
    const src = '.text\nmain: li $v0, 5\nsyscall\nmove $a0, $v0\nli $v0, 1\nsyscall\nli $v0, 10\nsyscall\n';
    for (const input of ['7', [7]]) {
      const r = JSON.parse(textOf(await client.callTool({ name: 'run_program', arguments: { source: src, input } })));
      expect(r.console).toBe('7');
    }
  });
  it('a missing input names the tools\' "input" argument, not the CLI flags', async () => {
    const src = '.text\nmain: li $v0, 5\nsyscall\nli $v0, 10\nsyscall\n';
    for (const name of ['run_program', 'explain_hazards']) {
      const r = JSON.parse(textOf(await client.callTool({ name, arguments: { source: src } })));
      expect(r.outcome).toBe('input');
      expect(r.runtimeError).toEqual({ line: 3, message: 'The program asked for input (syscall 5) but no more input lines were given. Pass them in the "input" argument.' });
    }
    const zh = JSON.parse(textOf(await client.callTool({ name: 'run_program', arguments: { source: src, lang: 'zh-TW' } })));
    expect(zh.runtimeError.message).toContain('"input"');
    expect(zh.runtimeError.message).not.toContain('--input');
  });
  it('assemble reports errors with line and column, and explain_hazards gives sentences', async () => {
    const bad = JSON.parse(textOf(await client.callTool({ name: 'assemble', arguments: { source: '.text\nmain: nope $t0\n' } })));
    expect(bad.ok).toBe(false);
    expect(bad.errors[0]).toMatchObject({ line: 2 });
    const good = JSON.parse(textOf(await client.callTool({ name: 'assemble', arguments: { source: loopSum } })));
    expect(good.ok).toBe(true);
    const ex = JSON.parse(textOf(await client.callTool({ name: 'explain_hazards', arguments: { source: loopSum } })));
    expect(ex.ghosts.groups[0].sentence).toMatch(/hazard/i);
    const badInput = await client.callTool({ name: 'run_program', arguments: { source: loopSum, input: 'x' } });
    expect(badInput.isError).toBe(true);
  });
});
