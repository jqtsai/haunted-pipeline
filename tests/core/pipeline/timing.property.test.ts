// P13 (13.3): totalCycles = N + 4 + Σ cyclesLost for any non-empty trace and either setting. (R10.5)
// P14 (13.4): total(forwarding on) <= total(forwarding off). (R10.7)
// P15 (13.5): stall bounds. Off: <= 2. On: <= 1 for EX readers, <= 2 for ID readers. (R8.5..R8.8, R8.11)
// P27 (13.6): HI/LO hazards appear exactly when distance and setting require a stall; li $v0
//             right before syscall never stalls with forwarding on. (R8.10, R8.13)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { simulatePipeline } from '../../../src/core/pipeline';
import { HI, LO } from '../../../src/core/isa';
import { arbProgram } from '../../helpers/arbProgram';
import { PIPELINE_SETTINGS } from '../../helpers/settings';
import { runSource } from '../../helpers/run';

// v2 R6 (V6): every property below runs with branches decided in ID (default) and in MEM.
// v4 V4-26: and for each branch predictor (tests/helpers/settings.ts).
describe.each(PIPELINE_SETTINGS)('branch decided in $mode, predictor $name', ({ mode, predictor }) => {
const ON = { forwarding: true, branchResolution: mode, predictor } as const;
const OFF = { forwarding: false, branchResolution: mode, predictor } as const;
const programs = fc.oneof(arbProgram({ maxItems: 60 }), arbProgram({ unsafe: true, maxItems: 60 }));

describe('P13: cycle total formula', () => {
  it('holds for generated traces with forwarding on and off', () => {
    fc.assert(fc.property(programs, (src) => {
      const trace = runSource(src).trace;
      for (const cfg of [ON, OFF]) {
        const r = simulatePipeline(trace, cfg);
        const lost = r.hazards.reduce((s, h) => s + h.cyclesLost, 0);
        expect(r.instructions).toBe(trace.length);
        expect(r.totalCycles).toBe(trace.length === 0 ? 0 : trace.length + 4 + lost);
        expect(r.totalCycles).toBe(trace.length === 0 ? 0 : trace.length + 4 + r.stallCycles + r.flushCycles);
        // Every row ends with WB on or before the last cycle, and the last row ends exactly on it.
        expect(r.rows[r.rows.length - 1]!.cells.at(-1)).toEqual({ cycle: r.totalCycles, stage: 'WB' });
      }
    }), { numRuns: 300 });
  });
});

describe('P14: forwarding never makes it slower', () => {
  it('total(on) <= total(off)', () => {
    fc.assert(fc.property(programs, (src) => {
      const trace = runSource(src).trace;
      const on = simulatePipeline(trace, ON);
      const off = simulatePipeline(trace, OFF);
      expect(on.totalCycles).toBeLessThanOrEqual(off.totalCycles);
      expect(on.flushCycles).toBe(off.flushCycles); // flushes do not depend on forwarding
    }), { numRuns: 300 });
  });
});

describe('P15: stall bounds', () => {
  it('per consumer, by read stage and setting', () => {
    fc.assert(fc.property(programs, (src) => {
      const trace = runSource(src).trace;
      for (const cfg of [ON, OFF]) {
        for (const h of simulatePipeline(trace, cfg).hazards) {
          if (h.kind === 'control' || h.kind === 'mispredict') continue; // flushes, not stalls
          // With MEM resolution branches and jr read in EX like any ALU instruction.
          const stage = mode === 'MEM' ? 'EX' : trace[h.consumerSeq]!.readStage;
          const max = !cfg.forwarding ? 2 : stage === 'EX' ? 1 : 2;
          expect(h.cyclesLost).toBeGreaterThanOrEqual(1);
          expect(h.cyclesLost).toBeLessThanOrEqual(max);
          if (cfg.forwarding && stage === 'EX') expect(h.kind).toBe('load-use');
        }
      }
    }), { numRuns: 300 });
  });

  it('rows are well formed: one cell per cycle, stages in order, one instruction per stage per cycle', () => {
    fc.assert(fc.property(programs, fc.boolean(), (src, fwd) => {
      const r = simulatePipeline(runSource(src).trace, fwd ? ON : OFF);
      const busy = new Map<string, number>();
      for (const row of r.rows) {
        const cycles = row.cells.map((c) => c.cycle);
        cycles.forEach((c, k) => k > 0 && expect(c).toBe(cycles[k - 1]! + 1));
        const order = row.cells.map((c) => c.stage).filter((s) => s !== 'stall' && s !== 'flush');
        expect(order.filter((s) => s !== 'IF')).toEqual(['ID', 'EX', 'MEM', 'WB']);
        for (const c of row.cells) {
          if (c.stage === 'IF' || c.stage === 'flush') continue;
          const key = `${c.cycle}:${c.stage === 'stall' ? 'ID' : c.stage}`;
          expect(busy.has(key), key).toBe(false);
          busy.set(key, row.seq);
        }
      }
    }), { numRuns: 200 });
  });
});

describe('P27: HI/LO hazards and syscall reads', () => {
  const producer = fc.constantFrom('mult $t0, $t1', 'multu $t0, $t1', 'div $t0, $t1', 'divu $t0, $t1', 'mul $t2, $t0, $t1');
  const consumer = fc.constantFrom('mfhi', 'mflo');

  it('mfhi/mflo stall exactly when distance and setting require it', () => {
    fc.assert(fc.property(producer, fc.integer({ min: 0, max: 3 }), consumer, fc.boolean(), (p, gap, c, fwd) => {
      // Operands are set long before, so only the HI/LO dependency can stall.
      const src = `li $t0, 7\nli $t1, 3\nnop\nnop\nnop\n${p}\n${'nop\n'.repeat(gap)}${c} $s0`;
      const r = simulatePipeline(runSource(src).trace, fwd ? ON : OFF);
      const expected = fwd ? 0 : Math.max(0, 2 - gap);
      const onMf = r.hazards.filter((h) => h.consumerOp === c);
      if (expected === 0) {
        expect(onMf).toEqual([]);
      } else {
        expect(onMf).toHaveLength(1);
        expect(onMf[0]).toMatchObject({ kind: 'raw', register: c === 'mfhi' ? HI : LO, cyclesLost: expected });
      }
      expect(r.hazards.filter((h) => h.consumerOp !== c)).toEqual([]);
    }), { numRuns: 300 });
  });

  it('li $v0, n directly before syscall never stalls with forwarding on', () => {
    const prefix = fc.array(fc.constantFrom('lw $a0, 0($sp)', 'addiu $a0, $zero, 65', 'lw $t0, 0($sp)', 'nop', 'mult $a0, $a0', 'mflo $a0'), { maxLength: 6 });
    fc.assert(fc.property(prefix, fc.constantFrom(1, 11), (lines, service) => {
      const src = `${lines.join('\n')}\nli $v0, ${service}\nsyscall`;
      const r = simulatePipeline(runSource(src).trace, ON);
      expect(r.hazards.filter((h) => h.consumerOp === 'syscall')).toEqual([]);
    }), { numRuns: 300 });
  });
});
});
