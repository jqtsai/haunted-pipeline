// Command-line entry (v3 R3). Bundled into bin/haunted-pipeline.mjs by scripts/build-tools.mjs.
//   node bin/haunted-pipeline.mjs file.s [--input "1 2 3"] [--no-forwarding] [--branch MEM] [--json]
// Exit code 0 on normal exit, 1 on any assembly or runtime error, missing file or bad option.
import { readFileSync } from 'node:fs';
import { parseInputLines } from '../ui/parseInput';
import { analyse, exitCode, formatErrors, formatText, type BranchResolution } from './report';
const USAGE = 'Usage: haunted-pipeline file.s [--input "1 2 3"] [--no-forwarding] [--branch ID|MEM] [--json]';
interface Args {
  file: string;
  input: string[];
  forwarding: boolean;
  branch: BranchResolution;
  json: boolean;
}
export function parseArgs(argv: readonly string[]): Args | string {
  let file: string | null = null;
  let input: string[] = [];
  let forwarding = true;
  let branch: BranchResolution = 'ID';
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--no-forwarding') forwarding = false;
    else if (a === '--json') json = true;
    else if (a === '--input' || a === '--branch') {
      const v = argv[++i];
      if (v === undefined) return `${a} needs a value.`;
      if (a === '--input') {
        const p = parseInputLines(v);
        if (!p.ok) return `--input: ${p.message}`;
        input = p.values;
      } else {
        const up = v.toUpperCase();
        if (up !== 'ID' && up !== 'MEM') return `--branch must be ID or MEM, not "${v}".`;
        branch = up;
      }
    } else if (a.startsWith('--')) return `Unknown option ${a}.`;
    else if (file === null) file = a;
    else return `Unexpected argument "${a}".`;
  }
  return file === null ? 'No input file.' : { file, input, forwarding, branch, json };
}
export function main(argv: readonly string[]): number {
  const args = parseArgs(argv);
  if (typeof args === 'string') {
    process.stderr.write(`${args}\n${USAGE}\n`);
    return 1;
  }
  let source: string;
  try {
    source = readFileSync(args.file, 'utf8');
  } catch (e) {
    process.stderr.write(`Cannot read ${args.file}: ${e instanceof Error ? e.message : 'unknown error'}\n`);
    return 1;
  }
  const report = analyse(source, { input: args.input, forwarding: args.forwarding, branch: args.branch });
  if (args.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else process.stdout.write(formatText(report, args.file));
  for (const line of formatErrors(report, args.file)) process.stderr.write(`${line}\n`);
  return exitCode(report);
}
