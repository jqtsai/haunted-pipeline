import { describe, expect, it } from 'vitest';
import {
  HI, LO, OPS, REGISTER_NAMES, isRealOp, parseRegister, registerName,
  fits32, fitsSigned16, fitsUnsigned16, signExtend16,
} from '../../src/core/isa';

describe('register table', () => {
  it('maps every conventional name to its index', () => {
    const expected: Record<string, number> = {
      zero: 0, at: 1, v0: 2, v1: 3, a0: 4, a1: 5, a2: 6, a3: 7,
      t0: 8, t1: 9, t2: 10, t3: 11, t4: 12, t5: 13, t6: 14, t7: 15,
      s0: 16, s1: 17, s2: 18, s3: 19, s4: 20, s5: 21, s6: 22, s7: 23,
      t8: 24, t9: 25, k0: 26, k1: 27, gp: 28, sp: 29, fp: 30, ra: 31,
    };
    for (const [name, n] of Object.entries(expected)) {
      expect(parseRegister(`$${name}`)).toBe(n);
    }
    expect(REGISTER_NAMES).toHaveLength(32);
  });

  it('maps every number $0..$31 to itself', () => {
    for (let n = 0; n < 32; n++) expect(parseRegister(`$${n}`)).toBe(n);
  });

  it('accepts upper case and the $s8 alias', () => {
    expect(parseRegister('$T0')).toBe(8);
    expect(parseRegister('$s8')).toBe(30);
  });

  it('returns undefined for unknown registers', () => {
    for (const bad of ['$t10', '$32', '$', 't0', '$zer', '$-1', '$08', '$1.5', '$hi', '$lo', '']) {
      expect(parseRegister(bad)).toBeUndefined();
    }
  });

  it('names registers, including HI and LO', () => {
    expect(registerName(8)).toBe('$t0');
    expect(registerName(0)).toBe('$zero');
    expect(registerName(HI)).toBe('$hi');
    expect(registerName(LO)).toBe('$lo');
  });
});

describe('opcode table', () => {
  // Copied from mips-subset.md, "Real instructions".
  const steeringList = [
    'add', 'addu', 'sub', 'subu', 'and', 'or', 'xor', 'nor', 'slt', 'sltu', 'sll', 'srl', 'sra', 'jr',
    'mult', 'multu', 'div', 'divu', 'mfhi', 'mflo', 'mul',
    'addi', 'addiu', 'andi', 'ori', 'xori', 'slti', 'sltiu', 'lui', 'lw', 'sw', 'lb', 'lbu', 'sb',
    'beq', 'bne', 'blez', 'bgtz', 'bltz', 'bgez', 'j', 'jal', 'syscall', 'break',
    // Coprocessor 1 (v4)
    'lwc1', 'swc1', 'ldc1', 'sdc1', 'mtc1', 'mfc1', 'bc1t', 'bc1f',
    ...['add', 'sub', 'mul', 'div', 'sqrt', 'abs', 'neg', 'mov'].flatMap((o) => [`${o}.s`, `${o}.d`]),
    'cvt.s.d', 'cvt.s.w', 'cvt.d.s', 'cvt.d.w', 'cvt.w.s', 'cvt.w.d',
    ...['trunc', 'round', 'ceil', 'floor'].flatMap((o) => [`${o}.w.s`, `${o}.w.d`]),
    ...['eq', 'lt', 'le'].flatMap((c) => [`c.${c}.s`, `c.${c}.d`]),
  ];

  it('has an operand shape for every real instruction in the steering file, and nothing else', () => {
    for (const m of steeringList) {
      expect(isRealOp(m), m).toBe(true);
      expect(OPS[m as keyof typeof OPS].shape, m).toBeTruthy();
    }
    expect(Object.keys(OPS).sort()).toEqual([...steeringList].sort());
  });

  it('zero-extends only andi, ori, xori and lui', () => {
    const unsigned = Object.values(OPS).filter((o) => o.imm === 'unsigned16').map((o) => o.op).sort();
    expect(unsigned).toEqual(['andi', 'lui', 'ori', 'xori']);
  });

  it('does not treat pseudo-instructions or prototype keys as real', () => {
    for (const m of ['li', 'la', 'move', 'blt', 'nop', 'rem', 'toString', 'constructor', '__proto__']) {
      expect(isRealOp(m), m).toBe(false);
    }
  });
});

describe('immediate helpers', () => {
  it('checks ranges at the boundaries', () => {
    expect(fitsSigned16(-32768)).toBe(true);
    expect(fitsSigned16(32767)).toBe(true);
    expect(fitsSigned16(32768)).toBe(false);
    expect(fitsUnsigned16(65535)).toBe(true);
    expect(fitsUnsigned16(-1)).toBe(false);
    expect(fits32(0xffffffff)).toBe(true);
    expect(fits32(-0x80000000)).toBe(true);
    expect(fits32(0x100000000)).toBe(false);
    expect(fitsSigned16(1.5)).toBe(false);
  });

  it('sign-extends 16-bit values', () => {
    expect(signExtend16(0x7fff)).toBe(32767);
    expect(signExtend16(0x8000)).toBe(-32768);
    expect(signExtend16(0xffff)).toBe(-1);
    expect(signExtend16(0x12345)).toBe(0x2345);
  });
});
