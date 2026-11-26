// `haunted-pipeline grade <pack> <submissions-dir> [--json|--md] [--out file]` (v4 R6.2, R6.5, R6.6).
// The only part of teacher mode that touches the file system. Exit codes: 0 every case of every
// submission passed, 1 something failed, 2 the pack, the directory or an option is wrong.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseLang, useLang } from './lang';
import { gradeAll } from '../teacher/grade';
import { parsePack } from '../teacher/pack';
import { formatJson, formatMarkdown, formatText } from '../teacher/report';

export const GRADE_USAGE = 'Usage: haunted-pipeline grade <pack-folder> <submissions-dir> [--json|--md] [--lang CODE] [--out report-file]';
const fail = (message: string): number => {
  process.stderr.write(`${message}\n${GRADE_USAGE}\n`);
  return 2;
};
export function grade(argv: readonly string[]): number {
  const positional: string[] = [];
  let format: 'text' | 'json' | 'md' = 'text';
  let out: string | null = null;
  let lang: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--json') format = 'json';
    else if (a === '--md') format = 'md';
    else if (a === '--lang') {
      const v = argv[++i];
      if (v === undefined) return fail('--lang needs a language code.');
      const p = parseLang(v);
      if (!p.ok) return fail(p.message);
      lang = p.code;
    } else if (a === '--out') {
      const v = argv[++i];
      if (v === undefined) return fail('--out needs a file name.');
      out = v;
    } else if (a.startsWith('--')) return fail(`Unknown option ${a}.`);
    else positional.push(a);
  }
  if (positional.length !== 2) return fail('grade needs a pack folder and a submissions directory.');
  const [packDir, subDir] = positional as [string, string];
  const packFile = join(packDir, 'assignment.json');
  let packText: string;
  try {
    packText = readFileSync(packFile, 'utf8');
  } catch {
    return fail(`Cannot read ${packFile}: the pack folder must contain assignment.json.`);
  }
  const parsed = parsePack(packText);
  if (!parsed.ok) return fail(`${packFile}: ${parsed.message}`);
  let names: string[];
  try {
    if (!statSync(subDir).isDirectory()) return fail(`${subDir} is not a directory.`);
    names = readdirSync(subDir).filter((f) => /\.(s|asm)$/i.test(f) && statSync(join(subDir, f)).isFile());
  } catch {
    return fail(`Cannot read the submissions directory ${subDir}.`);
  }
  const files: { file: string; source: string }[] = [];
  for (const file of names) {
    try {
      files.push({ file, source: readFileSync(join(subDir, file), 'utf8') });
    } catch {
      files.push({ file, source: '' }); // graded as an assembly error ("The program has no instructions")
    }
  }
  useLang(lang);
  const report = gradeAll(parsed.pack, files);
  const text = format === 'json' ? formatJson(report) : format === 'md' ? formatMarkdown(report) : formatText(report);
  process.stdout.write(text);
  if (out !== null) {
    try {
      writeFileSync(out, text);
    } catch {
      return fail(`Cannot write ${out}.`);
    }
  }
  return report.allPassed ? 0 : 1;
}
