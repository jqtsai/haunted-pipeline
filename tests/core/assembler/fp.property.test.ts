// V2 (tasks.md 3.2): any line with an FP mnemonic or FP register gives exactly one FP error,
// and the assembler never throws. $fp is never FP. (v2 R3)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { assemble } from '../../../src/core/assembler';
import { FP_MESSAGE } from '../../../src/core/assembler/fp';

const fpMnemonic = fc.constantFrom('l.d', 's.d', 'l.s', 's.s', 'add.d', 'sub.d', 'mul.d', 'div.d', 'mov.d', 'add.s', 'mul.s',
  'lwc1', 'swc1', 'ldc1', 'sdc1', 'mtc1', 'mfc1', 'cvt.s.d', 'c.lt.d', 'bc1t', 'bc1f', 'li.d', 'li.s');
const fpReg = fc.integer({ min: 0, max: 31 }).map((n) => `$f${n}`);
const intReg = fc.constantFrom('$t0', '$s1', '$zero', '$fp', '$a0', '$8');
const operand = fc.oneof(fpReg, intReg, fc.integer({ min: -9, max: 99 }).map(String), fc.constant('0($t0)'), fc.constant('lbl'));
const operands = fc.array(operand, { maxLength: 3 }).map((o) => o.join(', '));

describe('V2: floating point lines', () => {
  it('FP mnemonic with any operands: exactly one FP error on that line', () => {
    fc.assert(fc.property(fpMnemonic, operands, fc.boolean(), (m, ops, labelled) => {
      const r = assemble(`.text\nmain: nop\n${labelled ? 'x: ' : ''}${m} ${ops}\nnop`);
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.errors).toHaveLength(1);
      expect(r.errors[0]).toMatchObject({ line: 3, message: FP_MESSAGE });
    }), { numRuns: 300 });
  });
  it('FP register with an integer mnemonic: exactly one FP error', () => {
    fc.assert(fc.property(fc.constantFrom('addu', 'move', 'lw', 'sw', 'li', 'beq', 'jr'), fpReg, operands, (m, f, ops) => {
      const r = assemble(`${m} ${f}${ops === '' ? '' : ', ' + ops}`);
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.errors).toHaveLength(1);
      expect(r.errors[0]!.message).toBe(FP_MESSAGE);
    }), { numRuns: 300 });
  });
  it('never throws and never reports the FP message for programs without FP tokens', () => {
    fc.assert(fc.property(fc.string(), (s) => {
      const r = assemble(s);
      if (!r.ok && !/\$f\d|\.[sd]\b|c1|cvt|mtc1|mfc1/i.test(s)) {
        expect(r.errors.some((e) => e.message === FP_MESSAGE)).toBe(false);
      }
    }), { numRuns: 300 });
  });
});
