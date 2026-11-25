// V3 (tasks.md 5.2): forwarding paths recorded on the consumer's row. (v2 R4)
// mips-subset.md: forwarding is EX/MEM -> EX and MEM/WB -> EX; the register file writes in the
// first half of WB and reads in the second half of ID, so a value read before the producer's WB
// cycle can only have come from a pipeline register.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { simulatePipeline, type PipelineConfig, type PipelineResult } from '../../../src/core/pipeline';
import { arbProgram } from '../../helpers/arbProgram';
import { PIPELINE_SETTINGS } from '../../helpers/settings';
import { runSource } from '../../helpers/run';

const ON = { forwarding: true, branchResolution: 'ID' } as const;
const OFF = { forwarding: false, branchResolution: 'ID' } as const;
const cycleOf = (r: PipelineResult, seq: number, stage: string) => r.rows[seq]!.cells.find((c) => c.stage === stage)!.cycle;
const forwardsOf = (src: string, cfg: PipelineConfig = ON) => simulatePipeline(runSource(src).trace, cfg).rows.map((r) => r.forwards);

describe('forwarding paths (unit)', () => {
  it('ALU result used by the next instruction: EX/MEM -> EX', () => {
    const f = forwardsOf('addu $t0, $t1, $t2\naddu $t3, $t0, $t4');
    expect(f[1]).toEqual([{ register: 8, producerSeq: 0, path: 'EX/MEM -> EX', cycle: 4 }]);
    expect(f[0]).toEqual([]);
  });
  it('ALU result used two instructions later: MEM/WB -> EX', () => {
    const f = forwardsOf('addu $t0, $t1, $t2\nnop\naddu $t3, $t0, $t4');
    expect(f[2]!.map((u) => [u.register, u.path])).toEqual([[8, 'MEM/WB -> EX']]);
  });
  it('three instructions later the value comes from the register file: no mark', () => {
    expect(forwardsOf('addu $t0, $t1, $t2\nnop\nnop\naddu $t3, $t0, $t4').every((x) => x.length === 0)).toBe(true);
  });
  it('load-use: the stall remains but the value arrives by MEM/WB -> EX', () => {
    const f = forwardsOf('lw $t0, 0($sp)\naddu $t1, $t0, $t0');
    expect(f[1]!.map((u) => u.path)).toEqual(['MEM/WB -> EX']);
  });
  it('two operands forwarded by different paths are both recorded', () => {
    const f = forwardsOf('addu $t0, $t1, $t2\naddu $t5, $t1, $t2\naddu $t3, $t0, $t5');
    expect(f[2]!.map((u) => [u.register, u.path])).toEqual([[8, 'MEM/WB -> EX'], [13, 'EX/MEM -> EX']]);
  });
  it('a branch that reads in ID gets EX/MEM -> ID after an ALU result', () => {
    const f = forwardsOf('addu $t0, $t1, $t2\nbeq $t0, $zero, done\ndone: nop');
    expect(f[1]!.map((u) => u.path)).toEqual(['EX/MEM -> ID']);
  });
  it('is empty with forwarding off', () => {
    expect(forwardsOf('addu $t0, $t1, $t2\naddu $t3, $t0, $t4', OFF).every((x) => x.length === 0)).toBe(true);
  });
});

describe('V3: forward records', () => {
  it('exist only with forwarding on; match the cycle gap; cover every early read', () => {
    fc.assert(fc.property(arbProgram({ maxItems: 60 }), (src) => {
      const trace = runSource(src).trace;
      for (const { mode, predictor } of PIPELINE_SETTINGS) {
      const OFF = { forwarding: false, branchResolution: mode, predictor } as const;
      const ON = { forwarding: true, branchResolution: mode, predictor } as const;
      const off = simulatePipeline(trace, OFF);
      expect(off.rows.every((r) => r.forwards.length === 0)).toBe(true);
      const on = simulatePipeline(trace, ON);
      const lastWriter = new Map<number, number>();
      trace.forEach((e, i) => {
        // Independent derivation of the expected set from the cell cycles.
        const expected: number[] = [];
        for (const r of e.reads) {
          const p = lastWriter.get(r);
          if (p !== undefined && cycleOf(on, i, 'ID') < cycleOf(on, p, 'WB')) expected.push(r);
        }
        const got = on.rows[i]!.forwards;
        expect(got.map((u) => u.register).sort()).toEqual(expected.sort());
        for (const u of got) {
          expect(lastWriter.get(u.register)).toBe(u.producerSeq);
          const readCycle = u.path.endsWith('EX') ? cycleOf(on, i, 'EX') : cycleOf(on, i, 'ID');
          expect(u.cycle).toBe(readCycle);
          if (u.path.startsWith('EX/MEM')) expect(readCycle).toBe(cycleOf(on, u.producerSeq, 'MEM'));
          else expect(readCycle).toBe(cycleOf(on, u.producerSeq, 'WB'));
          if (u.path.endsWith('ID')) {
            expect(e.readStage).toBe('ID');
            expect(mode).toBe('ID');
          }
        }
        for (const w of e.writes) lastWriter.set(w, i);
      });
      }
    }), { numRuns: 200 });
  });
});
