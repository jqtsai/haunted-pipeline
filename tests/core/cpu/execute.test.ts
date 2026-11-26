import { describe, expect, it } from 'vitest';
import { runSource } from '../../helpers/run';
import { HI, LO, RA } from '../../../src/core/isa';

const EXIT = '\nli $v0, 10\nsyscall';
const reg = (m: ReturnType<typeof runSource>, n: number) => m.registers.get(n);

describe('instruction groups (hand-checked)', () => {
  it('R-type arithmetic and logic', () => {
    const m = runSource(`li $t1, 12\nli $t2, -5
add $t3, $t1, $t2\naddu $t4, $t1, $t2\nsub $t5, $t1, $t2\nsubu $t6, $t2, $t1
and $s0, $t1, $t2\nor $s1, $t1, $t2\nxor $s2, $t1, $t2\nnor $s3, $t1, $t2
slt $s4, $t2, $t1\nsltu $s5, $t2, $t1${EXIT}`);
    expect(m.status).toBe('exited');
    expect([8 + 3, 12, 13, 14, 16, 17, 18, 19, 20, 21].map((r) => reg(m, r))).toEqual([7, 7, 17, -17, 12 & -5, 12 | -5, 12 ^ -5, ~(12 | -5), 1, 0]);
  });

  it('shifts', () => {
    const m = runSource(`li $t0, -16\nsll $t1, $t0, 2\nsrl $t2, $t0, 28\nsra $t3, $t0, 2${EXIT}`);
    expect([reg(m, 9), reg(m, 10), reg(m, 11)]).toEqual([-64, 15, -4]);
  });

  it('immediates: sign-extended for arithmetic, zero-extended for logic', () => {
    const m = runSource(`li $t0, 0x0000f0f0\naddi $t1, $t0, -1\naddiu $t2, $zero, -1
andi $t3, $t0, 0xff00\nori $t4, $zero, 0xffff\nxori $t5, $t0, 0xffff
slti $t6, $t2, 0\nsltiu $t7, $zero, -1\nlui $s0, 0x8000${EXIT}`);
    expect([9, 10, 11, 12, 13, 14, 15, 16].map((r) => reg(m, r))).toEqual([0xf0ef, -1, 0xf000, 0xffff, 0x0f0f, 1, 1, -0x80000000]);
  });

  it('multiply, divide, mfhi, mflo, mul', () => {
    const m = runSource(`li $t0, -7\nli $t1, 2\ndiv $t0, $t1\nmflo $t2\nmfhi $t3
mult $t0, $t1\nmflo $t4\nmfhi $t5\nmul $t6, $t0, $t0${EXIT}`);
    expect([10, 11, 12, 13, 14].map((r) => reg(m, r))).toEqual([-3, -1, -14, -1, 49]);
    expect([reg(m, HI), reg(m, LO)]).toEqual([0, 49]); // mul also sets HI and LO
  });

  it('loads and stores, little-endian, with sign and zero extension', () => {
    // w = 0x80ff7f01 is stored as bytes 01 7f ff 80 (little-endian).
    const m = runSource(`.data\nw: .word 0x80ff7f01\nout: .space 8\n.text
la $s0, w\nlw $t0, 0($s0)\nlb $t1, 0($s0)\nlb $t2, 2($s0)\nlbu $t3, 3($s0)\nlb $t4, 3($s0)
sw $t0, out\nli $t5, 0x7a\nsb $t5, 9($s0)${EXIT}`);
    expect([8, 9, 10, 11, 12].map((r) => reg(m, r))).toEqual([0x80ff7f01 | 0, 1, -1, 0x80, -128]);
    expect(m.memory.readWord(0x10010004) >>> 0).toBe(0x80ff7f01); // out
    expect(m.memory.readWord(0x10010008) >>> 0).toBe(0x7a00); // byte 1 of out+4
  });

  it('taken and not-taken branches, PC-relative, no delay slot', () => {
    const m = runSource(`li $t0, 0
beq $zero, $zero, skip
addiu $t0, $t0, 1
skip: bne $zero, $zero, never
addiu $t0, $t0, 10
blez $t0, never\nbgtz $t0, ok\nnever: addiu $t0, $t0, 1000
ok: bltz $t0, never\nbgez $t0, end\naddiu $t0, $t0, 1000
end: nop${EXIT}`);
    expect(reg(m, 8)).toBe(10);
    const taken = m.trace.filter((e) => e.kind === 'branch').map((e) => [e.op, e.taken]);
    expect(taken).toEqual([['beq', true], ['bne', false], ['blez', false], ['bgtz', true], ['bltz', false], ['bgez', true]]);
  });

  it('jal writes PC+4 to $ra and jr returns', () => {
    const m = runSource(`main: li $a0, 5\njal double\nmove $s0, $v0${EXIT}
double: add $v0, $a0, $a0\njr $ra`);
    expect(reg(m, 16)).toBe(10);
    const jal = m.trace.find((e) => e.op === 'jal')!;
    expect(reg(m, RA)).toBe(jal.pc + 4);
    expect(m.trace.map((e) => e.op)).toEqual(['addiu', 'jal', 'add', 'jr', 'addu', 'addiu', 'syscall']);
  });

  it('j jumps to the absolute target', () => {
    const m = runSource(`j over\nli $t0, 1\nover: li $t1, 2${EXIT}`);
    expect([reg(m, 8), reg(m, 9)]).toEqual([0, 2]);
  });
});

describe('trace entries', () => {
  it('records reads, writes, read stage and kind', () => {
    const m = runSource(`.data\nv: .word 3\n.text
lw $t0, v\nsw $t0, 0($sp)\nadd $t1, $t0, $t0\nmult $t1, $t0\nmflo $t2\nmul $t3, $t1, $t2
beq $t3, $zero, done\njal f\ndone:${EXIT}\nf: jr $ra`);
    const rows = m.trace.map((e) => [e.op, e.kind, e.reads, e.writes, e.readStage]);
    expect(rows).toEqual([
      ['lui', 'alu', [], [1], 'EX'],
      ['lw', 'load', [1], [8], 'EX'],
      ['sw', 'store', [29, 8], [], 'EX'],
      ['add', 'alu', [8], [9], 'EX'],
      ['mult', 'alu', [9, 8], [HI, LO], 'EX'],
      ['mflo', 'alu', [LO], [10], 'EX'],
      ['mul', 'alu', [9, 10], [11, HI, LO], 'EX'],
      ['beq', 'branch', [11], [], 'ID'],
      ['jal', 'jump', [], [RA], 'EX'],
      ['jr', 'jr', [RA], [], 'ID'],
      ['addiu', 'alu', [], [2], 'EX'],
      ['syscall', 'syscall', [2], [], 'EX'],
    ]);
  });

  it('omits $zero from reads and writes', () => {
    const m = runSource(`addu $zero, $zero, $t0\nmul $zero, $t0, $t1${EXIT}`);
    expect(m.trace[0]).toMatchObject({ reads: [8], writes: [] });
    expect(m.trace[1]).toMatchObject({ reads: [8, 9], writes: [HI, LO] });
  });
});

describe('runtime errors', () => {
  it('overflow stops on the line and leaves the destination unchanged', () => {
    const m = runSource(`li $t0, 0x7fffffff\nli $t1, 7\nadd $t1, $t0, $t0${EXIT}`);
    expect(m.status).toBe('error');
    expect(m.error).toMatchObject({ kind: 'overflow', line: 3, message: 'Arithmetic overflow in add' });
    expect(reg(m, 9)).toBe(7);
    expect(m.trace).toHaveLength(3); // the failing add is not traced
  });

  it('unaligned lw and sw stop with an alignment error on the line', () => {
    const lw = runSource(`li $t0, 0x10010001\n\nlw $t1, 0($t0)${EXIT}`);
    expect(lw.error).toMatchObject({ kind: 'alignment', line: 3 });
    const sw = runSource(`li $t0, 0x10010002\nsw $t0, 0($t0)${EXIT}`);
    expect(sw.error).toMatchObject({ kind: 'alignment', line: 2 });
    expect(sw.memory.entries()).toEqual([]);
  });

  it('running off the end of the program is an error', () => {
    const m = runSource('li $t0, 1');
    expect(m.error).toMatchObject({ kind: 'memory', line: 1 });
    expect(m.error!.message).toMatch(/left the program/);
  });
});
