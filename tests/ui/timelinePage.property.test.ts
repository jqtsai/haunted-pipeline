// P22 (tasks.md 20.2a): timeline paging. (R11.8, R11.9)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { simulatePipeline } from '../../src/core/pipeline';
import type { TraceEntry } from '../../src/core/cpu/trace';
import { PAGE_SIZE, pageWindow, pageOfRow } from '../../src/ui/timelinePage';
import { arbProgram } from '../helpers/arbProgram';
import { runSource } from '../helpers/run';

/** A synthetic trace of `n` entries: dependent loads and taken jumps keep stalls and flushes frequent. */
function syntheticTrace(n: number, pattern: number[]): TraceEntry[] {
  return Array.from({ length: n }, (_, i): TraceEntry => {
    const k = pattern[i % pattern.length]!;
    const kind = k === 0 ? 'load' : k === 1 ? 'jump' : 'alu';
    return {
      seq: i, pc: 0x400000 + 4 * i, line: i + 1, op: kind === 'load' ? 'lw' : kind === 'jump' ? 'j' : 'addu',
      instr: { op: 'addu', pc: 0x400000 + 4 * i, line: i + 1 },
      kind, reads: kind === 'jump' ? [] : [8], readStage: 'EX', writes: kind === 'jump' ? [] : [8], taken: kind === 'jump', mem: [],
    };
  });
}

describe('P22: pageWindow', () => {
  it('pages partition the rows in order, at most 200 per page, with cells inside the column range', () => {
    fc.assert(fc.property(
      fc.integer({ min: 1, max: 1000 }), fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 1, maxLength: 7 }), fc.boolean(),
      (n, pattern, fwd) => {
        const result = simulatePipeline(syntheticTrace(n, pattern), { forwarding: fwd, branchResolution: 'ID' });
        const first = pageWindow(result, 0);
        expect(first.pageCount).toBe(Math.ceil(n / PAGE_SIZE));
        const seen: number[] = [];
        for (let p = 0; p < first.pageCount; p++) {
          const w = pageWindow(result, p);
          expect(w.page).toBe(p);
          expect(w.rows.length).toBeGreaterThan(0);
          expect(w.rows.length).toBeLessThanOrEqual(PAGE_SIZE);
          expect([w.firstRow, w.lastRow]).toEqual([w.rows[0]!.seq, w.rows.at(-1)!.seq]);
          for (const r of w.rows) {
            expect(pageOfRow(r.seq)).toBe(p);
            seen.push(r.seq);
            for (const c of r.cells) {
              expect(c.cycle).toBeGreaterThanOrEqual(w.firstCycle);
              expect(c.cycle).toBeLessThanOrEqual(w.lastCycle);
            }
          }
        }
        expect(seen).toEqual(Array.from({ length: n }, (_, i) => i));
        // Out-of-range pages clamp.
        expect(pageWindow(result, -5).page).toBe(0);
        expect(pageWindow(result, 1e9).page).toBe(first.pageCount - 1);
      }), { numRuns: 100 });
  });

  it('works on real traces too', () => {
    fc.assert(fc.property(arbProgram({ maxItems: 60 }), (src) => {
      const r = simulatePipeline(runSource(src).trace, { forwarding: false, branchResolution: 'ID' });
      const w = pageWindow(r, 0);
      expect(w.rows).toEqual(r.rows.slice(0, PAGE_SIZE));
    }), { numRuns: 50 });
  });

  it('a 100,000-row result yields pages of at most 200 rows spanning under 1,000 cycles', () => {
    const result = simulatePipeline(syntheticTrace(100_000, [0, 2, 1]), { forwarding: false, branchResolution: 'ID' });
    expect(result.rows).toHaveLength(100_000);
    for (const p of [0, 1, 250, 499]) {
      const w = pageWindow(result, p);
      expect(w.rows).toHaveLength(200);
      expect(w.lastCycle - w.firstCycle + 1).toBeLessThan(1000);
    }
    expect(pageWindow(result, 0).pageCount).toBe(500);
  });

  it('an empty result has no pages', () => {
    expect(pageWindow({ rows: [] }, 0)).toMatchObject({ pageCount: 0, rows: [] });
  });
});
