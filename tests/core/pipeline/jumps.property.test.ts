// V4-33 (design.md section 10): j, jal and jr are resolved in ID whatever the branch-decision setting.
// mips-subset.md, "Pipeline timing model": "j/jal/jr: resolved in ID, 1 flushed instruction." The
// "Branch decided in" setting (ID or MEM) applies to conditional branches only. With delayed branching
// a taken transfer flushes one fewer, so a jump then costs nothing in either setting.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Machine } from '../../../src/core/cpu/machine';
import type { TraceEntry } from '../../../src/core/cpu/trace';
import { simulatePipeline } from '../../../src/core/pipeline';
import { arbProgram } from '../../helpers/arbProgram';
import { PREDICTORS } from '../../helpers/settings';
import { assembleOk, runSource } from '../../helpers/run';

const isJump = (e: TraceEntry): boolean => e.kind === 'jump' || e.kind === 'jr';
const withDelayNops = (src: string): string =>
  src.split('\n').flatMap((l) => (/^(\s*\w+:)?\s*(beq|bne|blez|bgtz|bltz|bgez|beqz|bnez|blt|bgt|ble|bge|b|j|jal|jr)\b/.test(l) ? [l, '  nop'] : [l])).join('\n');

describe('V4-33: jumps are resolved in ID in both branch-decision settings', () => {
  it('every jump flush costs 1 (0 with delayed branching); every branch flush costs the setting\'s penalty', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 40 }), fc.boolean(), fc.boolean(), fc.constantFrom(...PREDICTORS), (src, forwarding, delayed, { predictor }) => {
        const m = new Machine(assembleOk(delayed ? withDelayNops(src) : src, { delayedBranching: delayed }));
        m.run();
        const trace = m.trace;
        for (const mode of ['ID', 'MEM'] as const) {
          const r = simulatePipeline(trace, { forwarding, branchResolution: mode, delayed, predictor });
          const flushes = r.hazards.filter((h) => h.kind === 'control' || h.kind === 'mispredict');
          for (const f of flushes) {
            const producer = trace[f.producerSeq]!;
            const want = (isJump(producer) ? 1 : mode === 'MEM' ? 3 : 1) - (delayed ? 1 : 0);
            expect(f.cyclesLost).toBe(want);
          }
          // With delayed branching every jump's flush is covered by its delay slot.
          if (delayed) expect(flushes.every((f) => !isJump(trace[f.producerSeq]!))).toBe(true);
          // Every taken jump that has a next instruction is flushed (when not delayed).
          if (!delayed) {
            const takenJumps = trace.filter((e, i) => isJump(e) && i + 1 < trace.length).map((e) => e.seq);
            expect(flushes.filter((f) => isJump(trace[f.producerSeq]!)).map((f) => f.producerSeq)).toEqual(takenJumps);
          }
          // jr reads in ID in both settings: a stall on a jr is a branch-data stall.
          for (const h of r.hazards) if (h.consumerOp === 'jr' && h.kind !== 'control' && h.kind !== 'mispredict') expect(h.kind).toBe('branch-data');
          expect(r.totalCycles).toBe(trace.length === 0 ? 0 : trace.length + 4 + r.stallCycles + r.flushCycles);
        }
      }),
      { numRuns: 300 },
    );
  });

  it('a trace with no conditional branch is timed identically with branches decided in ID and in MEM', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 40 }), fc.boolean(), (src, forwarding) => {
        // Keep the jumps (j, jal, jr) and everything else; drop only conditional branches.
        const trace = runSource(src).trace.filter((e) => e.kind !== 'branch');
        const id = simulatePipeline(trace, { forwarding, branchResolution: 'ID' });
        const mem = simulatePipeline(trace, { forwarding, branchResolution: 'MEM' });
        expect({ ...mem, config: null }).toEqual({ ...id, config: null });
      }),
      { numRuns: 300 },
    );
  });
});
