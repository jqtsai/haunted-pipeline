// Export of one timeline page as a standalone SVG file (v2 R9). Pure string building: no DOM, no
// libraries, no external resources. All text is XML-escaped, colors are the literal theme tokens, so
// the file looks the same outside the app (in a report or a slide).
import type { Program } from '../core/assembler';
import type { TraceEntry } from '../core/cpu/trace';
import type { PipelineResult } from '../core/pipeline';
import { forwardPathsText } from './forwardText';
import { disassemble, labelsByAddress, pseudoMnemonic } from './format';
import { BODY } from './ghosts';
import { KIND_BADGE } from './ghostText';
import { TOKENS } from './tokens';
import type { PageWindow } from './timelinePage';

export interface SvgView {
  program: Program | null;
  trace: readonly TraceEntry[];
  result: PipelineResult;
  window: PageWindow;
}

const CELL_W = 80;
const ROW_H = 34;
const HEAD_H = 30;
const PAD = 12;
const CHAR_W = 7.4;

/** Escapes XML special characters and drops characters XML 1.0 cannot contain. */
export function xmlEscape(text: string): string {
  return text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const f = (n: number): string => String(Math.round(n * 100) / 100);

export function timelineSvg(view: SvgView): string {
  const { result, window: w, trace } = view;
  const labelAt = view.program === null ? new Map<number, string>() : labelsByAddress(view.program.labels);
  const labels = w.rows.map((row) => {
    const e = trace[row.seq]!;
    const pseudo = pseudoMnemonic(e.instr);
    return `L${e.line} ${disassemble(e.instr, labelAt)}${pseudo === null ? '' : ` (from ${pseudo})`}`;
  });
  const labelW = Math.max(200, Math.ceil(Math.max(0, ...labels.map((l) => l.length)) * CHAR_W) + 2 * PAD);
  const cycles: number[] = [];
  for (let c = w.firstCycle; c <= w.lastCycle; c++) cycles.push(c);
  const width = labelW + cycles.length * CELL_W + PAD;
  const height = HEAD_H + w.rows.length * ROW_H + 2 * PAD + 20;
  const x0 = labelW;
  const y0 = PAD + HEAD_H;
  const ghostAt = new Map<string, number>();
  result.hazards.forEach((hz, i) => ghostAt.set(`${hz.consumerSeq}:${hz.atCycle}`, i));
  const setting = `forwarding ${result.config.forwarding ? 'on' : 'off'}, branches decided in ${result.config.branchResolution}`;
  const title = `Haunted Pipeline timeline, rows ${w.firstRow + 1} to ${w.lastRow + 1} of ${result.rows.length}`;
  const desc = `Pipeline timeline with ${setting}. Cycles ${w.firstCycle} to ${w.lastCycle}, ${w.rows.length} instructions. Total cycles for the run: ${result.totalCycles}.`;

  const out: string[] = [];
  out.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${f(width)}" height="${f(height)}" viewBox="0 0 ${f(width)} ${f(height)}" role="img" aria-labelledby="t d" font-family="ui-monospace, Menlo, Consolas, monospace" font-size="12">`);
  out.push(`<title id="t">${xmlEscape(title)}</title>`);
  out.push(`<desc id="d">${xmlEscape(desc)}</desc>`);
  out.push(`<rect width="100%" height="100%" fill="${TOKENS.bg}"/>`);
  out.push(`<text x="${PAD}" y="${PAD + 14}" fill="${TOKENS.accent}" font-weight="700" font-size="14">${xmlEscape(`Haunted Pipeline: ${setting}`)}</text>`);
  out.push(`<text x="${f(x0 - PAD)}" y="${f(y0 - 8)}" fill="${TOKENS.muted}" text-anchor="end">Cycle</text>`);
  cycles.forEach((c, ci) => {
    out.push(`<text x="${f(x0 + ci * CELL_W + CELL_W / 2)}" y="${f(y0 - 8)}" fill="${TOKENS.muted}" text-anchor="middle">${c}</text>`);
  });
  w.rows.forEach((row, ri) => {
    const y = y0 + ri * ROW_H;
    out.push(`<g data-row="${row.seq}">`);
    out.push(`<text x="${PAD}" y="${f(y + ROW_H / 2 + 4)}" fill="${TOKENS.text}">${xmlEscape(labels[ri]!)}</text>`);
    const byCycle = new Map(row.cells.map((c) => [c.cycle, c.stage]));
    const fwdAt = new Map<number, typeof row.forwards>();
    for (const u of row.forwards) fwdAt.set(u.cycle, [...(fwdAt.get(u.cycle) ?? []), u]);
    cycles.forEach((cycle, ci) => {
      const stage = byCycle.get(cycle);
      if (stage === undefined) return;
      const x = x0 + ci * CELL_W;
      const fill = stage === 'stall' ? TOKENS.stall : stage === 'flush' ? TOKENS.flush : TOKENS.surface2;
      out.push(`<rect x="${f(x)}" y="${f(y)}" width="${CELL_W}" height="${ROW_H}" fill="${fill}" stroke="${TOKENS.border}"/>`);
      const uses = fwdAt.get(cycle);
      const hz = ghostAt.get(`${row.seq}:${cycle}`);
      const textX = hz === undefined ? x + CELL_W / 2 : x + CELL_W / 2 + 8;
      out.push(`<text x="${f(textX)}" y="${f(y + (uses === undefined ? ROW_H / 2 + 4 : 14))}" fill="${TOKENS.text}" text-anchor="middle">${xmlEscape(stage)}</text>`);
      if (uses !== undefined) {
        // Forwarding path as text, with a small arrow in front of it.
        const label = forwardPathsText(uses);
        const ax = x + 6;
        const ay = y + 24;
        out.push(`<path d="M${f(ax)} ${f(ay)}h8m-3 -3l3 3l-3 3" fill="none" stroke="${TOKENS.muted}" stroke-width="1.2"/>`);
        out.push(`<text x="${f(ax + 11)}" y="${f(ay + 3)}" fill="${TOKENS.muted}" font-size="9">${xmlEscape(label)}</text>`);
      }
      if (hz !== undefined) {
        const kind = result.hazards[hz]!.kind;
        out.push(`<g transform="translate(${f(x + 4)} ${f(y + 5)}) scale(0.5)" aria-label="${xmlEscape(KIND_BADGE[kind])} ghost"><path d="${BODY}" fill="${TOKENS.ghost}"/><circle cx="9" cy="10" r="1.8" fill="${TOKENS.stall}"/><circle cx="15" cy="10" r="1.8" fill="${TOKENS.stall}"/></g>`);
        out.push(`<text x="${f(x + 5)}" y="${f(y + ROW_H - 4)}" fill="${TOKENS.ghost}" font-size="8" font-weight="700">${xmlEscape(KIND_BADGE[kind])}</text>`);
      }
    });
    out.push(`</g>`);
  });
  out.push(`</svg>`);
  return out.join('\n');
}

/** The download name for page `page` (0-based). */
export function svgFileName(page: number): string {
  return `haunted-pipeline-timeline-page-${page + 1}.svg`;
}

/** Offers the text as a file download. Browser only. */
export function downloadSvg(fileName: string, svg: string): void {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
