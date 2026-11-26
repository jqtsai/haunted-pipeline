// V4 (tasks.md 6.2): staticAccess matches what the functional simulator records in the trace.
// V5: applying a suggested move to the source gives identical final state and at least 1 fewer
//     cycle with forwarding on. (v2 R5)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { NO_PREDICTOR, simulatePipeline, staticAccess, type PredictorConfig } from '../../../src/core/pipeline';
import { PIPELINE_SETTINGS } from '../../helpers/settings';
import { Machine } from '../../../src/core/cpu/machine';
import { arbProgram } from '../../helpers/arbProgram';
import { assembleOk, machineState } from '../../helpers/run';
import { moveLineAfter, suggestionsFor } from '../../helpers/coach';
import type { PipelineConfig } from '../../../src/core/pipeline';

const sorted = (xs: readonly number[]) => [...xs].sort((a, b) => a - b);

describe('V4: static register access equals the trace', () => {
  it('for every executed instruction (syscall: a superset)', () => {
    fc.assert(fc.property(fc.oneof(arbProgram({ maxItems: 60 }), arbProgram({ unsafe: true, maxItems: 60 })), (src) => {
      const m = new Machine(assembleOk(src));
      m.run();
      for (const e of m.trace) {
        const a = staticAccess(e.instr);
        if (e.op === 'syscall') {
          for (const r of e.reads) expect(a.reads).toContain(r);
          for (const r of e.writes) expect(a.writes).toContain(r);
        } else {
          expect(sorted(a.reads), `${e.op} reads`).toEqual(sorted(e.reads));
          expect(sorted(a.writes), `${e.op} writes`).toEqual(sorted(e.writes));
        }
        expect(a.barrier).toBe(e.kind === 'branch' || e.kind === 'jump' || e.kind === 'jr' || e.kind === 'syscall');
        expect(a.mem).toBe(e.kind === 'load' ? 'load' : e.kind === 'store' ? 'store' : null);
      }
    }), { numRuns: 200 });
  });
});

/** Loops with a load-heavy body, so that suggestions are common (arbProgram rarely makes them). */
const reg = fc.constantFrom('$t0', '$t1', '$t2', '$t3', '$s0');
const bodyLine = fc.oneof(
  { weight: 4, arbitrary: fc.tuple(reg, fc.integer({ min: 0, max: 15 })).map(([r, k]) => `lw ${r}, ${k * 4}($s7)`) },
  { weight: 4, arbitrary: fc.tuple(fc.constantFrom('addu', 'subu', 'xor', 'and', 'slt', 'mul'), reg, reg, reg).map(([o, d, a, b]) => `${o} ${d}, ${a}, ${b}`) },
  { weight: 2, arbitrary: fc.tuple(fc.constantFrom('addiu', 'andi', 'ori'), reg, reg, fc.integer({ min: 0, max: 99 })).map(([o, d, a, i]) => `${o} ${d}, ${a}, ${i}`) },
  { weight: 2, arbitrary: fc.tuple(reg, fc.integer({ min: 0, max: 15 })).map(([r, k]) => `sw ${r}, ${k * 4}($s7)`) },
  { weight: 1, arbitrary: fc.tuple(fc.constantFrom('mult', 'multu'), reg, reg).map(([o, a, b]) => `${o} ${a}, ${b}`) },
  { weight: 1, arbitrary: fc.tuple(fc.constantFrom('mfhi', 'mflo'), reg).map(([o, d]) => `${o} ${d}`) },
  { weight: 1, arbitrary: fc.tuple(reg, fc.integer({ min: 0, max: 63 })).map(([r, k]) => `lbu ${r}, ${k}($s7)`) },
  { weight: 1, arbitrary: fc.tuple(reg, fc.integer({ min: 100000, max: 900000 })).map(([r, v]) => `li ${r}, ${v}`) },
  { weight: 1, arbitrary: fc.constant('nop') },
);
const arbLoop = fc.tuple(fc.array(fc.integer({ min: -1000, max: 1000 }), { minLength: 16, maxLength: 16 }), fc.array(bodyLine, { minLength: 3, maxLength: 12 }), fc.integer({ min: 1, max: 6 }), fc.boolean())
  .map(([words, body, n, loop]) => [
    '.data', ...words.map((w, k) => `w${k}: .word ${w}`), '.text', 'main: la $s7, w0', `li $s6, ${n}`,
    ...(loop ? ['top: nop'] : []), ...body, 'addiu $s6, $s6, -1', ...(loop ? ['bgtz $s6, top'] : []),
    'li $v0, 10', 'syscall',
  ].join('\n'));

describe('V5: applying a suggestion', () => {
  // v4 V4-26: for each predictor too (a move stays inside one basic block, so branch PCs do not change).
  function check(src: string, mode: PipelineConfig['branchResolution'], predictor: PredictorConfig = NO_PREDICTOR): number {
    const ON = { forwarding: true, branchResolution: mode, predictor } as const;
    const before = new Machine(assembleOk(src));
    before.run();
    const cyclesBefore = simulatePipeline(before.trace, ON).totalCycles;
    let n = 0;
    for (const { suggestion } of suggestionsFor(src, ON)) {
      if (suggestion === null) continue;
      n += 1;
      const moved = moveLineAfter(src, suggestion.moveLine, suggestion.afterLine);
      const after = new Machine(assembleOk(moved));
      after.run();
      expect(machineState(after)).toEqual(machineState(before));
      expect(simulatePipeline(after.trace, ON).totalCycles, `moving line ${suggestion.moveLine}\n${src}`).toBeLessThanOrEqual(cyclesBefore - 1);
    }
    return n;
  }
  it('keeps the final state and saves at least 1 cycle (load-heavy loops)', () => {
    let suggested = 0;
    let runs = 0;
    fc.assert(fc.property(arbLoop, (src) => {
      runs += 1;
      for (const s of PIPELINE_SETTINGS) suggested += check(src, s.mode, s.predictor);
    }), { numRuns: 250 });
    // The coach must actually suggest something: more than 20 suggestions per 250 programs (scaled when the
    // mutation-testing config caps the number of runs).
    expect(suggested).toBeGreaterThan((20 * runs) / 250);
  });
  it('keeps the final state and saves at least 1 cycle (general programs, branches, calls)', () => {
    fc.assert(fc.property(arbProgram({ maxItems: 60 }), (src) => {
      for (const s of PIPELINE_SETTINGS) check(src, s.mode, s.predictor);
    }), { numRuns: 250 });
  });
});
