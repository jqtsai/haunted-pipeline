// P16, P17 (tasks.md 14.3): one Hazard per stall or flush; Σ cyclesLost = stallCycles + flushCycles;
//   producer precedes consumer; the named register is read by the consumer and written by the producer.
// P18 (tasks.md 14.4), the invariant from mips-subset.md: "for any program, final registers and
//   memory are identical with forwarding on and off, and identical to the functional simulator.
//   Only cycle counts differ."
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { simulatePipeline } from '../../../src/core/pipeline';
import { arbProgram } from '../../helpers/arbProgram';
import { PIPELINE_SETTINGS } from '../../helpers/settings';
import { assembleOk, runSource } from '../../helpers/run';
import { runProgram } from '../../helpers/runProgram';

// v2 R6 (V6): every property below runs with branches decided in ID (default) and in MEM.
// v4 V4-26: and for each branch predictor (tests/helpers/settings.ts).
describe.each(PIPELINE_SETTINGS)('branch decided in $mode, predictor $name', ({ mode, predictor }) => {
const ON = { forwarding: true, branchResolution: mode, predictor } as const;
const OFF = { forwarding: false, branchResolution: mode, predictor } as const;

describe('P16, P17: hazard records match the stalls and flushes', () => {
  it('for generated programs, both settings', () => {
    fc.assert(fc.property(fc.oneof(arbProgram({ maxItems: 60 }), arbProgram({ unsafe: true, maxItems: 60 })), (src) => {
      const trace = runSource(src).trace;
      for (const cfg of [ON, OFF]) {
        const r = simulatePipeline(trace, cfg);
        // P16: the hazards account for every lost cycle, and each stall/flush has exactly one.
        const isFlush = (k: string) => k === 'control' || k === 'mispredict';
        const stalls = r.hazards.filter((h) => !isFlush(h.kind));
        const flushes = r.hazards.filter((h) => isFlush(h.kind));
        expect(stalls.reduce((s, h) => s + h.cyclesLost, 0)).toBe(r.stallCycles);
        expect(flushes.reduce((n, h) => n + h.cyclesLost, 0)).toBe(r.flushCycles);
        // mips-subset.md: conditional branches follow the setting; j/jal/jr are resolved in ID (1 instruction).
        for (const f of flushes) expect(f.cyclesLost).toBe(mode === 'MEM' && trace[f.producerSeq]!.kind === 'branch' ? 3 : 1);
        expect(new Set(stalls.map((h) => h.consumerSeq)).size).toBe(stalls.length);
        const stalledRows = r.rows.filter((row) => row.cells.some((c) => c.stage === 'stall')).map((row) => row.seq);
        expect(stalls.map((h) => h.consumerSeq)).toEqual(stalledRows);
        for (const h of stalls) {
          expect(r.rows[h.consumerSeq]!.cells.filter((c) => c.stage === 'stall')).toHaveLength(h.cyclesLost);
          expect(r.rows[h.consumerSeq]!.cells.find((c) => c.stage === 'stall')!.cycle).toBe(h.atCycle);
        }
        // P17: producer before consumer; register really links them; lines and ops match the trace.
        for (const h of r.hazards) {
          expect(h.producerSeq).toBeLessThan(h.consumerSeq);
          const p = trace[h.producerSeq]!;
          const c = trace[h.consumerSeq]!;
          expect([h.producerLine, h.consumerLine, h.producerOp, h.consumerOp]).toEqual([p.line, c.line, p.op, c.op]);
          if (h.kind === 'control') {
            expect(h.register).toBeNull();
            expect(h.consumerSeq).toBe(h.producerSeq + 1);
            expect(p.taken).toBe(true);
            // With a predictor, only j, jal and jr flush without a prediction.
            if (predictor.kind !== 'none') expect(p.kind).not.toBe('branch');
          } else if (h.kind === 'mispredict') {
            // v4 V4-26: a mispredicted conditional branch, in either direction.
            expect(predictor.kind).not.toBe('none');
            expect(h.register).toBeNull();
            expect(h.consumerSeq).toBe(h.producerSeq + 1);
            expect(p.kind).toBe('branch');
            expect(h.prediction!.mispredicted).toBe(true);
            expect(h.prediction!.taken).toBe(p.taken);
          } else {
            expect(c.reads).toContain(h.register);
            expect(p.writes).toContain(h.register);
            // No instruction between them writes that register (p is the latest writer).
            for (let k = h.producerSeq + 1; k < h.consumerSeq; k++) expect(trace[k]!.writes).not.toContain(h.register);
          }
        }
        // Hazards are listed in timeline order.
        r.hazards.forEach((h, k) => k > 0 && expect(h.atCycle).toBeGreaterThanOrEqual(r.hazards[k - 1]!.atCycle));
      }
    }), { numRuns: 300 });
  });
});

describe('P18: forwarding on, forwarding off and the functional simulator end in identical state', () => {
  it('for generated programs (mul/mult/div/mfhi/mflo, all branch forms, loops, jal/jr)', () => {
    fc.assert(fc.property(arbProgram({ maxItems: 60 }), (src) => {
      const program = assembleOk(src);
      const alone = runProgram(program, null);
      const on = runProgram(program, ON);
      const off = runProgram(program, OFF);
      expect(alone.state.status).toBe('exited');
      expect(on.state).toEqual(alone.state);
      expect(off.state).toEqual(alone.state);
      expect(on.trace).toEqual(alone.trace);
      expect(off.trace).toEqual(alone.trace);
      // Only timing differs.
      expect(on.pipeline!.instructions).toBe(off.pipeline!.instructions);
      expect(on.pipeline!.totalCycles).toBeLessThanOrEqual(off.pipeline!.totalCycles);
    }), { numRuns: 200 });
  });

  it('for programs that may overflow or divide by zero: the same error everywhere', () => {
    fc.assert(fc.property(arbProgram({ unsafe: true, maxItems: 60 }), (src) => {
      const program = assembleOk(src);
      const alone = runProgram(program, null);
      expect(runProgram(program, ON).state).toEqual(alone.state);
      expect(runProgram(program, OFF).state).toEqual(alone.state);
      if (alone.state.status === 'error') expect(['overflow', 'divzero']).toContain(alone.state.error!.kind);
    }), { numRuns: 200 });
  });
});
});
