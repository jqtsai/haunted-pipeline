// MCP server over stdio (v3 R4). Tools: assemble, run_program, explain_hazards.
// Built on src/core through src/cli/report.ts; bundled with the official SDK into mcp/server.mjs.
// Nothing is written to disk and nothing touches the network.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { parseInputLines } from '../ui/parseInput';
import { analyse, assembleOnly } from '../cli/report';
import { useLang } from '../cli/lang';
import { LANGS } from '../ui/i18n';
const options = {
  source: z.string().describe('MIPS assembly source text'),
  input: z.union([z.string(), z.array(z.union([z.number(), z.string()]))]).optional().describe('Input for syscalls 5, 6 and 7, one value per read, as "1 2.5 3" or [1, 2.5, 3]'),
  forwarding: z.boolean().optional().describe('Forwarding on (default true)'),
  branch: z.enum(['ID', 'MEM']).optional().describe('Where conditional branches are decided (default ID); j, jal and jr are always decided in ID'),
  delayedBranching: z.boolean().optional().describe('Delayed branching (default false, as in MARS)'),
  predictor: z.enum(['none', '1bit', '2bit']).optional().describe('Branch predictor (default none: predict not taken)'),
  lang: z.enum(LANGS as [string, ...string[]]).optional().describe(`Language of ghost sentences and error messages (default en): ${LANGS.join(', ')}`),
  predictorEntries: z.number().int().min(1).max(1024).optional().describe('Predictor table size, a power of two (default 16)'),
};
type Args = { source: string; input?: string | (number | string)[]; forwarding?: boolean; branch?: 'ID' | 'MEM'; delayedBranching?: boolean; predictor?: 'none' | '1bit' | '2bit'; predictorEntries?: number; lang?: string };
const json = (value: unknown, isError = false) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }], isError });
function run(a: Args) {
  useLang(a.lang);
  let input: (number | string)[] = [];
  if (typeof a.input === 'string') {
    if (a.input.trim() !== '') {
      const p = parseInputLines(a.input);
      if (!p.ok) return { bad: p.message } as const;
      input = p.values;
    }
  } else if (a.input !== undefined) input = a.input;
  const entries = a.predictorEntries ?? 16;
  if ((entries & (entries - 1)) !== 0) return { bad: 'predictorEntries must be a power of two from 1 to 1024' } as const;
  return { report: analyse(a.source, { caller: 'mcp', input, forwarding: a.forwarding ?? true, branch: a.branch ?? 'ID', delayed: a.delayedBranching ?? false, predictor: { kind: a.predictor ?? 'none', entries } }) } as const;
}
export function createServer(): McpServer {
  const server = new McpServer({ name: 'haunted-pipeline', version: '0.1.0' });
  server.registerTool('assemble', {
    description: 'Assemble MIPS source. Returns instruction count, data size and labels, or errors with line and column.',
    inputSchema: { source: options.source, lang: options.lang },
  }, async ({ source, lang }) => {
    useLang(lang);
    return json(assembleOnly(source));
  });
  server.registerTool('run_program', {
    description: 'Assemble and run a MIPS program on the 5-stage pipeline model. Returns console output, outcome, cycle totals and grouped hazards (ghosts).',
    inputSchema: options,
  }, async (a) => {
    const r = run(a);
    return 'bad' in r ? json({ error: r.bad }, true) : json(r.report);
  });
  server.registerTool('explain_hazards', {
    description: 'Run a MIPS program and explain each group of pipeline hazards in one sentence (source lines, register, cycles lost, whether forwarding fixes it).',
    inputSchema: options,
  }, async (a) => {
    const r = run(a);
    if ('bad' in r) return json({ error: r.bad }, true);
    const { outcome, settings, errors, runtimeError, totals, ghosts } = r.report;
    return json({ outcome, settings, errors, runtimeError, totals, ghosts });
  });
  return server;
}
const server = createServer();
await server.connect(new StdioServerTransport());
