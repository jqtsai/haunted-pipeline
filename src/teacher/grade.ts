// Grading (v4 R6.3, R6.4, design.md section 7). Pure; built on the CLI's analyse(), so the engine is the
// one the web app uses (src/core).
import { analyse } from '../cli/report';
import type { Pack, PackCase } from './pack';

import { t } from '../ui/i18n';
export type CaseReason = 'pass' | 'assembly-error' | 'runtime-error' | 'missing-input' | 'step-limit' | 'wrong-output' | 'cycle-limit';
export interface CaseResult {
  name: string;
  pass: boolean;
  reason: CaseReason;
  /** One sentence for the student and the teacher. */
  detail: string;
  cycles: number | null;
  cycleLimit: number | null;
}
export interface SubmissionResult {
  file: string;
  passed: number;
  total: number;
  /** passed / total, 0..1. */
  score: number;
  cases: CaseResult[];
}
/** Normalised output: \r\n and \r become \n, trailing spaces and tabs go, trailing empty lines go. */
export function normalizeOutput(text: string): string[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/[ \t]+$/, ''));
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}
export type Comparison = { equal: true } | { equal: false; line: number; expected: string | null; actual: string | null };
/** Compares console output (R6.3); on a difference, the first differing line (1-based) and both texts. */
export function compareOutput(expected: string, actual: string): Comparison {
  const e = normalizeOutput(expected);
  const a = normalizeOutput(actual);
  const n = Math.max(e.length, a.length);
  for (let i = 0; i < n; i++) {
    if (e[i] !== a[i]) return { equal: false, line: i + 1, expected: e[i] ?? null, actual: a[i] ?? null };
  }
  return { equal: true };
}
const show = (s: string | null): string => (s === null ? t('grade.noLine') : JSON.stringify(s.length > 60 ? `${s.slice(0, 60)}...` : s));

export function gradeCase(source: string, pack: Pack, c: PackCase): CaseResult {
  const cycleLimit = c.cycleLimit ?? pack.cycleLimit;
  const r = analyse(source, { input: c.input, forwarding: pack.forwarding, branch: pack.branch });
  const cycles = r.totals?.cycles ?? null;
  const base = { name: c.name, cycles, cycleLimit };
  if (r.outcome === 'assembly-error') {
    const e = r.errors[0]!;
    return { ...base, pass: false, reason: 'assembly-error', detail: t('grade.asmError', { line: e.line, column: e.column, message: e.message, more: r.errors.length > 1 ? t('grade.more', { n: r.errors.length - 1 }) : '' }) };
  }
  if (r.outcome === 'input') return { ...base, pass: false, reason: 'missing-input', detail: r.runtimeError?.message ?? t('grade.needInput') };
  if (r.outcome === 'limit') return { ...base, pass: false, reason: 'step-limit', detail: r.runtimeError?.message ?? t('grade.stepLimit') };
  if (r.outcome === 'error') return { ...base, pass: false, reason: 'runtime-error', detail: t('grade.runtime', { message: r.runtimeError?.message ?? t('grade.unknown') }) };
  const cmp = compareOutput(c.expected, r.console);
  if (!cmp.equal) {
    return { ...base, pass: false, reason: 'wrong-output', detail: t('grade.wrong', { line: cmp.line, expected: show(cmp.expected), actual: show(cmp.actual) }) };
  }
  if (cycleLimit !== null && cycles !== null && cycles > cycleLimit) {
    return { ...base, pass: false, reason: 'cycle-limit', detail: t('grade.over', { cycles, limit: cycleLimit }) };
  }
  return { ...base, pass: true, reason: 'pass', detail: cycleLimit === null ? t('grade.ok', { cycles: cycles ?? 0 }) : t('grade.okLimit', { cycles: cycles ?? 0, limit: cycleLimit }) };
}
export function gradeSubmission(file: string, source: string, pack: Pack): SubmissionResult {
  const cases = pack.cases.map((c) => gradeCase(source, pack, c));
  const passed = cases.filter((c) => c.pass).length;
  return { file, passed, total: cases.length, score: cases.length === 0 ? 0 : passed / cases.length, cases };
}
export interface GradeReport {
  title: string;
  settings: { forwarding: boolean; branch: 'ID' | 'MEM'; cycleLimit: number | null };
  submissions: SubmissionResult[];
  allPassed: boolean;
}
export function gradeAll(pack: Pack, files: readonly { file: string; source: string }[]): GradeReport {
  const submissions = [...files].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)).map((f) => gradeSubmission(f.file, f.source, pack));
  return {
    title: pack.title,
    settings: { forwarding: pack.forwarding, branch: pack.branch, cycleLimit: pack.cycleLimit },
    submissions,
    allPassed: submissions.length > 0 && submissions.every((s) => s.passed === s.total),
  };
}
