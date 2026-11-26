// Command-line entry (v3 R3). Bundled into bin/haunted-pipeline.mjs by scripts/build-tools.mjs.
//   node bin/haunted-pipeline.mjs file.s [--input "1 2 3"] [--input-file lines.txt] [--no-forwarding] [--branch MEM]
//                                         [--delayed-branching] [--json]
// --input gives one input line per value; --input-file gives one input line per line of the file (for
// syscalls 8 and 12, which read text), as MARS reads standard input.
// --lang CODE shows ghost sentences and error messages in that language (en, zh-TW, zh-CN, ja, ko, es, vi).
// Exit code 0 on normal exit, 1 on any assembly or runtime error, missing file or bad option.
import { readFileSync } from 'node:fs';
import { parseInputLines } from '../ui/parseInput';
import { isValidEntries, type PredictorConfig } from '../core/pipeline/predictor';
import { analyse, exitCode, formatErrors, formatText, type BranchResolution } from './report';
import { grade } from './grade';
import { parseLang, useLang } from './lang';
const USAGE = 'Usage: haunted-pipeline file.s [--input "1 2 3"] [--input-file lines.txt] [--no-forwarding] [--branch ID|MEM] [--delayed-branching] [--predictor none|1bit|2bit] [--predictor-entries N] [--lang CODE] [--json]';
interface Args {
  file: string;
  input: string[];
  forwarding: boolean;
  branch: BranchResolution;
  json: boolean;
  delayed: boolean;
  inputFile: string | null;
  predictor: PredictorConfig;
  lang: string | null;
}
export function parseArgs(argv: readonly string[]): Args | string {
  let file: string | null = null;
  let input: string[] = [];
  let forwarding = true;
  let branch: BranchResolution = 'ID';
  let json = false;
  let delayed = false;
  let inputFile: string | null = null;
  let lang: string | null = null;
  const predictor: PredictorConfig = { kind: 'none', entries: 16 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--no-forwarding') forwarding = false;
    else if (a === '--json') json = true;
    else if (a === '--delayed-branching') delayed = true;
    else if (a === '--predictor' || a === '--predictor-entries') {
      const v = argv[++i];
      if (v === undefined) return `${a} needs a value.`;
      if (a === '--predictor') {
        if (v !== 'none' && v !== '1bit' && v !== '2bit') return `--predictor must be none, 1bit or 2bit, not "${v}".`;
        predictor.kind = v;
      } else {
        const n = Number(v);
        if (!isValidEntries(n)) return `--predictor-entries must be a power of two from 1 to 1024, not "${v}".`;
        predictor.entries = n;
      }
    }
    else if (a === '--lang') {
      const v = argv[++i];
      if (v === undefined) return `${a} needs a value.`;
      const p = parseLang(v);
      if (!p.ok) return p.message;
      lang = p.code;
    } else if (a === '--input-file') {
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
  return file === null ? 'No input file.' : { file, input, forwarding, branch, json, delayed, inputFile, predictor, lang };
}
/** Lines of an input file: CRLF or LF, and a final newline does not add an empty line (like readLine). */
export function inputLines(text: string): string[] {
  const lines = text.split(/\r\n|\n|\r/);
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}
export function main(argv: readonly string[]): number {
  // v4 R6: teacher mode. A file named "grade" can still be run as ./grade.
  if (argv[0] === 'grade') {
    try {
      return grade(argv.slice(1));
    } catch (e) {
      process.stderr.write(`Internal error while grading: ${e instanceof Error ? e.message : 'unknown'}\n`);
      return 2;
    }
  }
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
  useLang(args.lang);
  const report = analyse(source, { input, forwarding: args.forwarding, branch: args.branch, delayed: args.delayed, predictor: args.predictor });
  if (args.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else process.stdout.write(formatText(report, args.file));
  for (const line of formatErrors(report, args.file)) process.stderr.write(`${line}\n`);
  return exitCode(report);
}
