// Teacher-mode reports: text, JSON and Markdown (v4 R6.2, R6.4). Pure.
import type { GradeReport } from './grade';

const pct = (x: number): string => `${Math.round(x * 100)}%`;
export function formatJson(r: GradeReport): string {
  return `${JSON.stringify(r, null, 2)}\n`;
}
export function formatText(r: GradeReport): string {
  const out = [`${r.title}`, `Settings: forwarding ${r.settings.forwarding ? 'on' : 'off'}, branches decided in ${r.settings.branch}${r.settings.cycleLimit === null ? '' : `, cycle limit ${r.settings.cycleLimit}`}`, ''];
  if (r.submissions.length === 0) out.push('No .s or .asm files found.');
  for (const s of r.submissions) {
    out.push(`${s.file}: ${s.passed}/${s.total} (${pct(s.score)})`);
    for (const c of s.cases) out.push(`  ${c.pass ? 'PASS' : 'FAIL'} ${c.name}: ${c.detail}`);
  }
  out.push('', `${r.submissions.filter((s) => s.passed === s.total).length} of ${r.submissions.length} submissions passed every case.`);
  return `${out.join('\n')}\n`;
}
const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
export function formatMarkdown(r: GradeReport): string {
  const out = [
    `# ${cell(r.title)}`,
    '',
    `Forwarding ${r.settings.forwarding ? 'on' : 'off'}, branches decided in ${r.settings.branch}${r.settings.cycleLimit === null ? '' : `, cycle limit ${r.settings.cycleLimit}`}. Graded by Haunted Pipeline.`,
    '',
    '| Submission | Score | Passed |',
    '|---|---|---|',
    ...r.submissions.map((s) => `| ${cell(s.file)} | ${pct(s.score)} | ${s.passed}/${s.total} |`),
    '',
  ];
  for (const s of r.submissions) {
    out.push(`## ${cell(s.file)}`, '', '| Case | Result | Cycles | Detail |', '|---|---|---|---|');
    for (const c of s.cases) out.push(`| ${cell(c.name)} | ${c.pass ? 'pass' : `**fail** (${c.reason})`} | ${c.cycles ?? '–'} | ${cell(c.detail)} |`);
    out.push('');
  }
  if (r.submissions.length === 0) out.push('No .s or .asm files found.', '');
  return out.join('\n');
}
