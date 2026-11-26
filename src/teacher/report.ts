// Teacher-mode reports: text, JSON and Markdown (v4 R6.2, R6.4). Pure.
import type { GradeReport } from './grade';
import { t } from '../ui/i18n';

const pct = (x: number): string => `${Math.round(x * 100)}%`;
export function formatJson(r: GradeReport): string {
  return `${JSON.stringify(r, null, 2)}\n`;
}
const limitText = (r: GradeReport): string => (r.settings.cycleLimit === null ? '' : t('grade.limit', { n: r.settings.cycleLimit }));
const stateText = (r: GradeReport): string => t(r.settings.forwarding ? 'state.on' : 'state.off');
export function formatText(r: GradeReport): string {
  const out = [`${r.title}`, t('grade.settings', { state: stateText(r), branch: r.settings.branch, limit: limitText(r) }), ''];
  if (r.submissions.length === 0) out.push(t('grade.noFiles'));
  for (const s of r.submissions) {
    out.push(t('grade.file', { file: s.file, passed: s.passed, total: s.total, pct: pct(s.score) }));
    for (const c of s.cases) out.push(`  ${c.pass ? 'PASS' : 'FAIL'} ${c.name}: ${c.detail}`);
  }
  out.push('', t('grade.summary', { n: r.submissions.filter((s) => s.passed === s.total).length, total: r.submissions.length }));
  return `${out.join('\n')}\n`;
}
const cell = (s: string): string => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
export function formatMarkdown(r: GradeReport): string {
  const out = [
    `# ${cell(r.title)}`,
    '',
    t('grade.mdLine', { state: stateText(r), branch: r.settings.branch, limit: limitText(r) }),
    '',
    `| ${t('grade.mdSubmission')} | ${t('grade.mdScore')} | ${t('grade.mdPassed')} |`,
    '|---|---|---|',
    ...r.submissions.map((s) => `| ${cell(s.file)} | ${pct(s.score)} | ${s.passed}/${s.total} |`),
    '',
  ];
  for (const s of r.submissions) {
    out.push(`## ${cell(s.file)}`, '', `| ${t('grade.mdCase')} | ${t('grade.mdResult')} | ${t('grade.mdCycles')} | ${t('grade.mdDetail')} |`, '|---|---|---|---|');
    for (const c of s.cases) out.push(`| ${cell(c.name)} | ${c.pass ? t('grade.mdPass') : `**${t('grade.mdFail')}** (${c.reason})`} | ${c.cycles ?? '–'} | ${cell(c.detail)} |`);
    out.push('');
  }
  if (r.submissions.length === 0) out.push(t('grade.noFiles'), '');
  return out.join('\n');
}
