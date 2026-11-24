// P9  (tasks.md 8.2): add/sub/addi overflow exactly when the BigInt result is outside int32;
//     addu/subu/addiu equal the BigInt result mod 2^32. (R4.3, R4.4)
// P11 (tasks.md 8.3): sll/srl/sra for shift amounts 0..31 and slt/sltu match BigInt references.
// P24 ALU level (tasks.md 8.1a): mult/multu HI:LO and div/divu quotient and remainder match a
//     BigInt reference; a zero divisor raises the divide-by-zero error. (R4.12, R4.14, R4.15)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import * as alu from '../../../src/core/cpu/alu';
import { Fault } from '../../../src/core/cpu/errors';

const int32 = fc.oneof(
  fc.integer({ min: -0x80000000, max: 0x7fffffff }),
  fc.constantFrom(-0x80000000, -1, 0, 1, 0x7fffffff, -0x7fffffff),
);
const imm16 = fc.integer({ min: -32768, max: 32767 });
const shamt = fc.integer({ min: 0, max: 31 });

const asI32 = (b: bigint) => Number(BigInt.asIntN(32, b));
const inRange = (b: bigint) => b >= -(2n ** 31n) && b < 2n ** 31n;
const u = (n: number) => BigInt(n >>> 0);

function faultKind(f: () => unknown): string | null {
  try {
    f();
    return null;
  } catch (e) {
    if (e instanceof Fault) return e.kind;
    throw e;
  }
}

describe('P9: checked and wrapping add/sub', () => {
  it('add and addi overflow exactly when the true sum is outside int32', () => {
    fc.assert(fc.property(int32, fc.oneof(int32, imm16), (a, b) => {
      const exact = BigInt(a) + BigInt(b);
      if (inRange(exact)) expect(alu.addChecked(a, b)).toBe(Number(exact));
      else expect(faultKind(() => alu.addChecked(a, b))).toBe('overflow');
    }), { numRuns: 3000 });
  });

  it('sub overflows exactly when the true difference is outside int32', () => {
    fc.assert(fc.property(int32, int32, (a, b) => {
      const exact = BigInt(a) - BigInt(b);
      if (inRange(exact)) expect(alu.subChecked(a, b)).toBe(Number(exact));
      else expect(faultKind(() => alu.subChecked(a, b))).toBe('overflow');
    }), { numRuns: 3000 });
  });

  it('addu, addiu and subu wrap modulo 2^32', () => {
    fc.assert(fc.property(int32, fc.oneof(int32, imm16), (a, b) => {
      expect(alu.addWrap(a, b)).toBe(asI32(BigInt(a) + BigInt(b)));
      expect(alu.subWrap(a, b)).toBe(asI32(BigInt(a) - BigInt(b)));
    }), { numRuns: 3000 });
  });

  it('names the instruction in the overflow message', () => {
    expect(() => alu.addChecked(0x7fffffff, 1, 'addi')).toThrow('Arithmetic overflow in addi');
  });
});

describe('P11: shifts and set-less-than', () => {
  it('sll, srl, sra match BigInt for every shift amount', () => {
    fc.assert(fc.property(int32, shamt, (v, s) => {
      const sb = BigInt(s);
      expect(alu.sll(v, s)).toBe(asI32(BigInt(v) << sb));
      expect(alu.srl(v, s)).toBe(asI32(u(v) >> sb));
      expect(alu.sra(v, s)).toBe(asI32(BigInt(v) >> sb));
    }), { numRuns: 3000 });
  });

  it('slt compares signed and sltu compares unsigned', () => {
    fc.assert(fc.property(int32, int32, (a, b) => {
      expect(alu.slt(a, b)).toBe(BigInt(a) < BigInt(b) ? 1 : 0);
      expect(alu.sltu(a, b)).toBe(u(a) < u(b) ? 1 : 0);
    }), { numRuns: 3000 });
  });

  it('and, or, xor, nor are bitwise on 32 bits', () => {
    fc.assert(fc.property(int32, int32, (a, b) => {
      expect(alu.and(a, b)).toBe(asI32(u(a) & u(b)));
      expect(alu.or(a, b)).toBe(asI32(u(a) | u(b)));
      expect(alu.xor(a, b)).toBe(asI32(u(a) ^ u(b)));
      expect(alu.nor(a, b)).toBe(asI32(~(u(a) | u(b))));
    }), { numRuns: 1000 });
  });
});

describe('P24 (ALU level): multiply and divide', () => {
  it('mult and multu produce the 64-bit product in HI:LO', () => {
    fc.assert(fc.property(int32, int32, (a, b) => {
      const s = BigInt(a) * BigInt(b);
      expect(alu.mult(a, b)).toEqual({ hi: asI32(s >> 32n), lo: asI32(s) });
      const p = u(a) * u(b);
      expect(alu.multu(a, b)).toEqual({ hi: asI32(p >> 32n), lo: asI32(p) });
    }), { numRuns: 3000 });
  });

  it('div truncates toward zero with the remainder taking the dividend sign', () => {
    fc.assert(fc.property(int32, int32.filter((b) => b !== 0), (a, b) => {
      const A = BigInt(a);
      const B = BigInt(b);
      // BigInt division truncates toward zero, as MIPS does. Wrap covers -2^31 / -1.
      expect(alu.div(a, b)).toEqual({ lo: asI32(A / B), hi: asI32(A % B) });
    }), { numRuns: 3000 });
  });

  it('divu divides unsigned values', () => {
    fc.assert(fc.property(int32, int32.filter((b) => b !== 0), (a, b) => {
      expect(alu.divu(a, b)).toEqual({ lo: asI32(u(a) / u(b)), hi: asI32(u(a) % u(b)) });
    }), { numRuns: 3000 });
  });

  it('a zero divisor raises divide by zero for div and divu', () => {
    fc.assert(fc.property(int32, (a) => {
      expect(faultKind(() => alu.div(a, 0))).toBe('divzero');
      expect(faultKind(() => alu.divu(a, 0))).toBe('divzero');
    }), { numRuns: 200 });
  });

  it('handles -2^31 / -1 without error', () => {
    expect(alu.div(-0x80000000, -1)).toEqual({ lo: -0x80000000, hi: 0 });
  });
});
