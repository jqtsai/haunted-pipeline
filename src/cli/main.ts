// Command-line entry (v3 R3). Bundled into bin/haunted-pipeline.mjs by scripts/build-tools.mjs.
//   node bin/haunted-pipeline.mjs file.s [--input "1 2 3"] [--input-file lines.txt] [--no-forwarding] [--branch MEM]
//                                         [--delayed-branching] [--json]
// --input gives one input line per value; --input-file gives one input line per line of the file (for
// syscalls 8 and 12, which read text), as MARS reads standard input.
// Exit code 0 on normal exit, 1 on any assembly or runtime error, missing file or bad option.
import { readFileSync } from 'node:fs';
import { parseInputLines } from '../ui/parseInput';
import { analyse, exitCode, formatErrors, formatText, type BranchResolution } from './report';
const USAGE = 'Usage: haunted-pipeline file.s [--input "1 2 3"] [--input-file lines.txt] [--no-forwarding] [--branch ID|MEM] [--delayed-branching] [--json]';
interface Args {
  file: string;
  input: string[];
  forwarding: boolean;
  branch: BranchResolution;
  json: boolean;
  delayed: boolean;
  inputFile: string | null;
}
export function parseArgs(argv: readonly string[]): Args | string {
  let file: string | null = null;
  let input: string[] = [];
  let forwarding = true;
  let branch: BranchResolution = 'ID';
  let json = false;
  let delayed = false;
  let inputFile: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--no-forwarding') forwarding = false;
    else if (a === '--json') json = true;
    else if (a === '--delayed-branching') delayed = true;
    else if (a === '--input-file') {
      const v = argv[++i];
      if (v === undefined) return `${a} needs a value.`;
      inputFile = v;
    } else if (a === '--input' || a === '--branch') {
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
  return file === null ? 'No input file.' : { file, input, forwarding, branch, json, delayed, inputFile };
}
/** Lines of an input file: CRLF or LF, and a final newline does not add an empty line (like readLine). */
export function inputLines(text: string): string[] {
  const lines = text.split(/\r\n|\n|\r/);
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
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
  let input: string[] = args.input;
  if (args.inputFile !== null) {
    try {
      input = [...args.input, ...inputLines(readFileSync(args.inputFile, 'utf8'))];
    } catch (e) {
      process.stderr.write(`Cannot read ${args.inputFile}: ${e instanceof Error ? e.message : 'unknown error'}\n`);
      return 1;
    }
  }
  const report = analyse(source, { input, forwarding: args.forwarding, branch: args.branch, delayed: args.delayed });
  if (args.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else process.stdout.write(formatText(report, args.file));
  for (const line of formatErrors(report, args.file)) process.stderr.write(`${line}\n`);
  return exitCode(report);
}
