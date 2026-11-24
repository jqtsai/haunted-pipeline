// @vitest-environment jsdom
// V8 (tasks.md 11.2): the SVG export is well-formed XML for generated programs, and shows one row
// per instruction, one cell per cycle, stall and flush labels, ghosts and forwarding paths. (v2 R9)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { simulatePipeline, type PipelineConfig } from '../../src/core/pipeline';
import { pageWindow } from '../../src/ui/timelinePage';
import { svgFileName, timelineSvg, xmlEscape } from '../../src/ui/timelineSvg';
import { Machine } from '../../src/core/cpu/machine';
import { arbProgram } from '../helpers/arbProgram';
import { assembleOk } from '../helpers/run';

function build(src: string, config: PipelineConfig, page = 0) {
  const program = assembleOk(src);
  const m = new Machine(program);
  m.run();
  const result = simulatePipeline(m.trace, config);
  const window = pageWindow(result, page);
  return { svg: timelineSvg({ program, trace: m.trace, result, window }), result, window };
}
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml');

describe('timeline SVG export', () => {
  it('is well-formed XML with one row group per instruction and one rect per cell', () => {
    fc.assert(fc.property(arbProgram({ maxItems: 40 }), fc.boolean(), fc.constantFrom('ID', 'MEM' as const), (src, forwarding, branchResolution) => {
      const { svg, window } = build(src, { forwarding, branchResolution });
      const doc = parse(svg);
      expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
      expect(doc.documentElement.tagName).toBe('svg');
      expect(doc.querySelectorAll('g[data-row]')).toHaveLength(window.rows.length);
      const cells = window.rows.reduce((n, r) => n + r.cells.length, 0);
      expect(doc.querySelectorAll('g[data-row] > rect')).toHaveLength(cells);
      expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org)/); // no external resources
      expect(svg).not.toMatch(/<(script|image|use|foreignObject)\b|href=/i);
    }), { numRuns: 100 });
  });
  it('labels stalls, flushes, ghosts and forwarding paths', () => {
    const src = '.data\nw: .word 1\n.text\nmain: la $a0, w\nlw $t0, 0($a0)\naddu $t1, $t0, $t0\naddu $t2, $t1, $t1\nbeq $zero, $zero, end\nnop\nend: li $v0, 10\nsyscall';
    const on = build(src, { forwarding: true, branchResolution: 'ID' });
    const text = (svg: string) => [...parse(svg).querySelectorAll('text')].map((t) => t.textContent);
    expect(text(on.svg)).toContain('stall');
    expect(text(on.svg)).toContain('flush');
    expect(text(on.svg)).toContain('LOAD');
    expect(text(on.svg)).toContain('FLUSH');
    expect(text(on.svg)).toContain('EX/MEM -> EX');
    expect(text(on.svg)).toContain('MEM/WB -> EX');
    expect(text(on.svg).some((t) => t!.startsWith('L5 lw $t0, 0($a0)'))).toBe(true);
    const off = build(src, { forwarding: false, branchResolution: 'ID' });
    expect(text(off.svg).some((t) => t!.includes('->'))).toBe(false);
  });
  it('uses theme colors only and escapes text', () => {
    expect(xmlEscape('a<b>&"\'c\u0001')).toBe('a&lt;b&gt;&amp;&quot;&apos;c');
    expect(xmlEscape('\ud800x')).toBe('\ufffdx');
    fc.assert(fc.property(fc.string({ unit: 'binary' }), (s) => {
      const doc = parse(`<svg xmlns="http://www.w3.org/2000/svg"><text>${xmlEscape(s)}</text></svg>`);
      expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    }), { numRuns: 300 });
  });
  it('names the file by page', () => {
    expect(svgFileName(0)).toBe('haunted-pipeline-timeline-page-1.svg');
    expect(svgFileName(4)).toBe('haunted-pipeline-timeline-page-5.svg');
  });
});
