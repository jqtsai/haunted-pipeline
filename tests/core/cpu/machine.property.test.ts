// P12 (tasks.md 11.3): run, reset, run again gives identical trace, registers, memory, console. (R5.3, R5.4)
// P21 (tasks.md 11.4): any sequence of run(budget) calls gives the same result as one run(),
//      including when the step limit is hit. (R5.5, R5.9)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Machine } from '../../../src/core/cpu/machine';
import { arbProgram } from '../../helpers/arbProgram';
import { assembleOk, machineState } from '../../helpers/run';

const full = (m: Machine) => ({ ...machineState(m), trace: [...m.trace] });

describe('P12: determinism across reset', () => {
  it('for safe and unsafe generated programs', () => {
    fc.assert(fc.property(fc.oneof(arbProgram(), arbProgram({ unsafe: true })), (src) => {
      const m = new Machine(assembleOk(src));
      m.run();
      const first = full(m);
      m.reset();
      m.run();
      expect(full(m)).toEqual(first);
      // A fresh machine agrees too.
      const other = new Machine(assembleOk(src));
      other.run();
      expect(full(other)).toEqual(first);
    }), { numRuns: 200 });
  });
});

describe('P21: chunked runs equal one uninterrupted run', () => {
  const budgets = fc.array(fc.integer({ min: 1, max: 50 }), { minLength: 1, maxLength: 20 });

  function chunked(src: string, sizes: number[], stepLimit?: number): Machine {
    const m = new Machine(assembleOk(src), stepLimit === undefined ? {} : { stepLimit });
    let i = 0;
    while (!m.isStopped) {
      const out = m.run(sizes[i % sizes.length]!);
      expect(out.executed).toBeLessThanOrEqual(sizes[i % sizes.length]!);
      i += 1;
    }
    return m;
  }

  it('for generated programs and any budget sequence', () => {
    fc.assert(fc.property(fc.oneof(arbProgram(), arbProgram({ unsafe: true })), budgets, (src, sizes) => {
      const whole = new Machine(assembleOk(src));
      whole.run();
      expect(full(chunked(src, sizes))).toEqual(full(whole));
    }), { numRuns: 200 });
  });

  it('for an infinite loop that hits the step limit', () => {
    const src = 'li $t0, 0\nloop: addiu $t0, $t0, 1\nsw $t0, 0($sp)\nj loop';
    fc.assert(fc.property(budgets, fc.integer({ min: 1, max: 500 }), (sizes, limit) => {
      const whole = new Machine(assembleOk(src), { stepLimit: limit });
      whole.run();
      expect(whole.status).toBe('limit');
      expect(full(chunked(src, sizes, limit))).toEqual(full(whole));
    }), { numRuns: 200 });
  });
});
