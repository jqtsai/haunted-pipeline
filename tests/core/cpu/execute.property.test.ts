// Execution-level property tests (tasks.md 9.2a, 9.3-9.7):
// arbProgram sanity; P7 $zero; P8 immediate extension; P4 li; P5/P25 branches;
// P23 label addressing; P24 multiply/divide at CPU level.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { assemble } from '../../../src/core/assembler';
import { Machine } from '../../../src/core/cpu/machine';
import { HI, LO } from '../../../src/core/isa';
import { arbProgram } from '../../helpers/arbProgram';
import { assembleOk, runSource } from '../../helpers/run';

const int32 = fc.oneof(
  fc.integer({ min: -0x80000000, max: 0x7fffffff }),
  fc.constantFrom(-0x80000000, -1, 0, 1, 0x7fffffff, 32767, 32768, -32768, -32769, 65535, 65536),
);
const imm16 = fc.integer({ min: -32768, max: 32767 });
const uimm16 = fc.integer({ min: 0, max: 0xffff });
const EXIT = '\nli $v0, 10\nsyscall';
const asI32 = (b: bigint) => Number(BigInt.asIntN(32, b));

describe('arbProgram (9.2a)', () => {
  it('safe programs always assemble and exit normally', () => {
    fc.assert(fc.property(arbProgram(), (src) => {
      const r = assemble(src);
      expect(r.ok, src).toBe(true);
      const m = runSource(src);
      expect(m.status, `${src}\n${JSON.stringify(m.error)}`).toBe('exited');
    }), { numRuns: 300 });
  });

  it('unsafe programs exit or stop with overflow or divide by zero only', () => {
    fc.assert(fc.property(arbProgram({ unsafe: true }), (src) => {
      const m = runSource(src);
      if (m.status !== 'exited') {
        expect(m.status).toBe('error');
        expect(['overflow', 'divzero']).toContain(m.error!.kind);
      }
    }), { numRuns: 300 });
  });
});

describe('P7: $zero is 0 after every instruction', () => {
  it('for generated programs that write to $zero', () => {
    fc.assert(fc.property(arbProgram(), (src) => {
      const m = new Machine(assembleOk(src));
      while (!m.isStopped) {
        m.step();
        expect(m.registers.get(0)).toBe(0);
      }
    }), { numRuns: 200 });
  });

  it('for direct writes of every kind', () => {
    fc.assert(fc.property(int32, uimm16, (v, u) => {
      const m = runSource(`.data\nw: .word ${v}\n.text\nli $t0, ${v}\nlui $zero, ${u}\nlw $zero, w\naddu $zero, $t0, $t0
ori $zero, $t0, ${u}\nmflo $zero\nli $zero, ${v}\nmove $zero, $t0${EXIT}`);
      expect(m.status).toBe('exited');
      expect(m.registers.get(0)).toBe(0);
    }), { numRuns: 200 });
  });
});

describe('P8: immediate extension against a BigInt reference', () => {
  it('andi/ori/xori zero-extend; addiu/slti/sltiu sign-extend', () => {
    fc.assert(fc.property(int32, uimm16, imm16, (a, u, s) => {
      const m = runSource(`li $t0, ${a}\nandi $t1, $t0, ${u}\nori $t2, $t0, ${u}\nxori $t3, $t0, ${u}
addiu $t4, $t0, ${s}\nslti $t5, $t0, ${s}\nsltiu $t6, $t0, ${s}${EXIT}`);
      const A = BigInt.asUintN(32, BigInt(a));
      const U = BigInt(u); // zero-extended
      const S = BigInt(s); // sign-extended
      expect(m.registers.get(9)).toBe(asI32(A & U));
      expect(m.registers.get(10)).toBe(asI32(A | U));
      expect(m.registers.get(11)).toBe(asI32(A ^ U));
      expect(m.registers.get(12)).toBe(asI32(BigInt(a) + S));
      expect(m.registers.get(13)).toBe(BigInt(a) < S ? 1 : 0);
      expect(m.registers.get(14)).toBe(A < BigInt.asUintN(32, S) ? 1 : 0);
    }), { numRuns: 1000 });
  });

  it('lw/sw offsets sign-extend', () => {
    fc.assert(fc.property(fc.integer({ min: -8192, max: 8191 }).map((k) => k * 4), int32, (off, v) => {
      // base + off stays inside a valid word-aligned area around 0x10020000
      const m = runSource(`li $s0, 0x10020000\nli $t0, ${v}\nsw $t0, ${off}($s0)\nlw $t1, ${off}($s0)${EXIT}`);
      expect(m.registers.get(9)).toBe(v);
      expect(m.memory.readWord((0x10020000 + off) >>> 0)).toBe(v);
    }), { numRuns: 500 });
  });
});

describe('P4 and P5/P25: li and branch pseudo-instructions', () => {
  it('P4: li rd, n leaves rd = n for any 32-bit n', () => {
    fc.assert(fc.property(int32, (n) => {
      expect(runSource(`li $t0, ${n}${EXIT}`).registers.get(8)).toBe(n);
    }), { numRuns: 1000 });
    expect(runSource(`li $t0, 0xffffffff${EXIT}`).registers.get(8)).toBe(-1);
  });

  const takes = (src: string): boolean => {
    const m = runSource(`${src}\nli $s0, 1\nj end\nT: li $s0, 2\nend: nop${EXIT}`);
    expect(m.status).toBe('exited');
    return m.registers.get(16) === 2;
  };

  it('P5: blt/bgt/ble/bge with a register second operand', () => {
    fc.assert(fc.property(int32, int32, (a, b) => {
      const pre = `li $t0, ${a}\nli $t1, ${b}\n`;
      expect(takes(`${pre}blt $t0, $t1, T`)).toBe(a < b);
      expect(takes(`${pre}bgt $t0, $t1, T`)).toBe(a > b);
      expect(takes(`${pre}ble $t0, $t1, T`)).toBe(a <= b);
      expect(takes(`${pre}bge $t0, $t1, T`)).toBe(a >= b);
    }), { numRuns: 300 });
  });

  it('P25: blt/bgt/ble/bge with an immediate second operand, as MARS expands them', () => {
    // MARS 4.5 (PseudoOps.txt) compares bgt and ble against i + 1 for a 32-bit immediate, so i = 2^31 - 1 wraps;
    // and its 16-bit ble starts with addi $at, rs, -1, which overflows for rs = -2^31. Both are reproduced.
    const fits16 = (b: number) => b >= -32768 && b <= 32767;
    fc.assert(fc.property(int32, int32, (a, b) => {
      const pre = `li $t0, ${a}\n`;
      expect(takes(`${pre}blt $t0, ${b}, T`)).toBe(a < b);
      expect(takes(`${pre}bge $t0, ${b}, T`)).toBe(a >= b);
      expect(takes(`${pre}bgt $t0, ${b}, T`)).toBe(!fits16(b) && b === 0x7fffffff ? true : a > b);
      if (fits16(b) && a === -0x80000000) {
        expect(runSource(`${pre}ble $t0, ${b}, T\nT: nop${EXIT}`).error?.kind).toBe('overflow');
      } else {
        expect(takes(`${pre}ble $t0, ${b}, T`)).toBe(!fits16(b) && b === 0x7fffffff ? false : a <= b);
      }
    }), { numRuns: 300 });
  });

  it('P25: blez/bgtz/bltz/bgez compare with 0; beqz/bnez match beq/bne $zero', () => {
    fc.assert(fc.property(int32, (a) => {
      const pre = `li $t0, ${a}\n`;
      expect(takes(`${pre}blez $t0, T`)).toBe(a <= 0);
      expect(takes(`${pre}bgtz $t0, T`)).toBe(a > 0);
      expect(takes(`${pre}bltz $t0, T`)).toBe(a < 0);
      expect(takes(`${pre}bgez $t0, T`)).toBe(a >= 0);
      expect(takes(`${pre}beqz $t0, T`)).toBe(takes(`${pre}beq $t0, $zero, T`));
      expect(takes(`${pre}bnez $t0, T`)).toBe(a !== 0);
    }), { numRuns: 300 });
  });
});

describe('P23 (execution level): labels anywhere in a 64 KB data area', () => {
  it('lw/sw/lb/lbu/sb by label, label($reg) and la reach exactly the label', () => {
    const offset = fc.integer({ min: 0, max: 16383 }).map((k) => k * 4); // 0..65532
    const biased = fc.oneof(offset, fc.constantFrom(0x7ffc, 0x8000, 0x8004, 0xfffc, 0x7ff8));
    fc.assert(fc.property(biased, int32, fc.integer({ min: 0, max: 255 }), (k, v, b) => {
      const src = `.data\n${k > 0 ? `pad: .space ${k}\n` : ''}target: .word 0\nafter: .word 0\n.text
li $t0, ${v}
sw $t0, target
lw $t1, target
la $t2, target
lw $t3, 0($t2)
li $t4, 4
lw $t5, target($t4)
sw $t0, target($t4)
lb $t6, target
lbu $t7, target
li $s1, ${b}
sb $s1, target
lbu $s2, target${EXIT}`;
      const m = runSource(src);
      const addr = 0x10010000 + k;
      expect(m.status).toBe('exited');
      expect(m.registers.get(10) >>> 0).toBe(addr); // la
      expect([m.registers.get(9), m.registers.get(11)]).toEqual([v, v]);
      expect(m.registers.get(13)).toBe(0); // after was 0 before the store
      expect(m.memory.readWord(addr + 4)).toBe(v); // sw target($t4)
      expect(m.registers.get(14)).toBe(((v & 0xff) << 24) >> 24);
      expect(m.registers.get(15)).toBe(v & 0xff);
      expect(m.registers.get(18)).toBe(b);
      expect(m.memory.readByte(addr)).toBe(b);
      expect(m.memory.readWord(addr) >>> 0).toBe(((v & ~0xff) | b) >>> 0);
    }), { numRuns: 300 });
  });
});

describe('P24 (CPU level): multiply and divide', () => {
  it('match a BigInt reference for rd, HI and LO', () => {
    fc.assert(fc.property(int32, int32.filter((x) => x !== 0), (a, b) => {
      const m = runSource(`li $t0, ${a}\nli $t1, ${b}
mult $t0, $t1\nmfhi $s0\nmflo $s1
multu $t0, $t1\nmfhi $s2\nmflo $s3
div $t0, $t1\nmfhi $s4\nmflo $s5
divu $t0, $t1\nmfhi $s6\nmflo $s7
div $t2, $t0, $t1\nrem $t3, $t0, $t1\nmul $t4, $t0, $t1${EXIT}`);
      const A = BigInt(a), B = BigInt(b);
      const UA = BigInt.asUintN(32, A), UB = BigInt.asUintN(32, B);
      const r = (n: number) => m.registers.get(n);
      expect([r(16), r(17)]).toEqual([asI32((A * B) >> 32n), asI32(A * B)]);
      expect([r(18), r(19)]).toEqual([asI32((UA * UB) >> 32n), asI32(UA * UB)]);
      expect([r(20), r(21)]).toEqual([asI32(A % B), asI32(A / B)]);
      expect([r(22), r(23)]).toEqual([asI32(UA % UB), asI32(UA / UB)]);
      expect([r(10), r(11)]).toEqual([asI32(A / B), asI32(A % B)]);
      expect(r(12)).toBe(asI32(A * B));
      expect([r(HI), r(LO)]).toEqual([asI32((A * B) >> 32n), asI32(A * B)]);
    }), { numRuns: 500 });
  });

  it('divide by zero: the pseudo stops at its break on the line and changes nothing; real div and divu do nothing (MARS)', () => {
    for (const code of ['div $t2, $t0, $t1', 'rem $t2, $t0, $t1']) {
      const m = runSource(`li $t0, 9\nli $t2, 77\nli $s0, 3\nmult $s0, $s0\n${code}${EXIT}`);
      expect(m.error).toMatchObject({ kind: 'divzero', line: 5, message: `Divide by zero in "${code}"` });
      expect([m.registers.get(10), m.registers.get(HI), m.registers.get(LO)]).toEqual([77, 0, 9]);
    }
    for (const code of ['div $t0, $t1', 'divu $t0, $t1']) {
      const m = runSource(`li $t0, 9\nli $t2, 77\nli $s0, 3\nmult $s0, $s0\n${code}${EXIT}`);
      expect(m.error).toBeNull();
      expect([m.registers.get(HI), m.registers.get(LO)]).toEqual([0, 9]);
    }
  });
});
