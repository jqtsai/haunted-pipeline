// One deterministic check per real instruction, with operands and results worked out by hand.
// Written for v4 R7 (mutation testing): Stryker showed that with property tests capped at 20 runs, several
// ops (nor, sltu, sub, sub.d, sqrt.d, mov.s, neg.d, cvt.s.w, cvt.w.d, ...) could be replaced by another op
// without any test failing. Each row here pins one op to one value. mips-subset.md, "Real instructions".
import { describe, expect, it } from 'vitest';
import { Machine } from '../../../src/core/cpu/machine';
import { Memory } from '../../../src/core/cpu/memory';
import { kindOf, readStageOf } from '../../../src/core/cpu/trace';
import { readsInput, readsText, syscallReads, syscallWrites } from '../../../src/core/cpu/syscalls';
import { compare, toWord, negBits } from '../../../src/core/cpu/fpu';
import { FCC, fpReg, type Op } from '../../../src/core/isa';
import { assembleOk, runSource } from '../../helpers/run';

const EXIT = '\nli $v0, 10\nsyscall';
const T2 = 10; // $t2
const reg = (src: string, r = T2) => {
  const m = runSource(`${src}${EXIT}`);
  expect(m.error, src).toBeNull();
  return m.registers.get(r);
};
const AB = 'li $t0, 0x0f0f1234\nli $t1, -3\n';

describe('integer instructions, one value each', () => {
  it.each([
    ['add $t2, $t0, $t1', 0x0f0f1231], ['addu $t2, $t0, $t1', 0x0f0f1231],
    ['sub $t2, $t0, $t1', 0x0f0f1237], ['subu $t2, $t0, $t1', 0x0f0f1237],
    ['and $t2, $t0, $t1', 0x0f0f1234 & -3], ['or $t2, $t0, $t1', 0x0f0f1234 | -3],
    ['xor $t2, $t0, $t1', 0x0f0f1234 ^ -3], ['nor $t2, $t0, $t1', ~(0x0f0f1234 | -3)],
    ['slt $t2, $t1, $t0', 1], ['slt $t2, $t0, $t1', 0], ['sltu $t2, $t1, $t0', 0], ['sltu $t2, $t0, $t1', 1],
    ['sll $t2, $t1, 4', -48], ['srl $t2, $t1, 28', 15], ['sra $t2, $t1, 1', -2],
    ['addi $t2, $t0, -4', 0x0f0f1230], ['addiu $t2, $t1, 5', 2], ['andi $t2, $t1, 0xff', 0xfd], ['ori $t2, $t0, 0xf', 0x0f0f123f],
    ['xori $t2, $t1, 0xffff', -3 ^ 0xffff], ['slti $t2, $t1, -2', 1], ['sltiu $t2, $t1, 5', 0], ['lui $t2, 0x8001', -2147418112],
    ['mul $t2, $t0, $t1', Math.imul(0x0f0f1234, -3)],
    ['mult $t0, $t1\nmflo $t2', Math.imul(0x0f0f1234, -3)], ['mult $t0, $t1\nmfhi $t2', -1],
    ['multu $t0, $t1\nmfhi $t2', 0x0f0f1233], ['div $t1, $t0\nmflo $t2', 0], ['div $t0, $t1\nmfhi $t2', 1],
    ['divu $t1, $t0\nmflo $t2', 16], ['div $t2, $t0, $t1', Math.trunc(0x0f0f1234 / -3)], ['rem $t2, $t0, $t1', 0x0f0f1234 % -3],
  ] as [string, number][])('%s', (code, want) => {
    expect(reg(`${AB}${code}`)).toBe(want | 0);
  });

  it('overflow boundaries: -2^31 and 2^31-1 are fine, one past is an overflow naming the op', () => {
    expect(reg('li $t0, -2147483647\naddi $t2, $t0, -1')).toBe(-2147483648);
    expect(reg('li $t0, 2147483646\naddi $t2, $t0, 1')).toBe(2147483647);
    expect(runSource('li $t0, 2147483647\naddi $t2, $t0, 1').error).toMatchObject({ kind: 'overflow', message: 'Arithmetic overflow in addi' });
    expect(runSource('li $t0, -2147483648\nli $t1, 1\nsub $t2, $t0, $t1').error).toMatchObject({ kind: 'overflow', message: 'Arithmetic overflow in sub' });
    expect(runSource('li $t0, 2147483647\nadd $t2, $t0, $t0').error).toMatchObject({ kind: 'overflow', message: 'Arithmetic overflow in add' });
  });

  it('loads, stores and their memory accesses', () => {
    const m = runSource(`.data\nw: .word 0x80000081\n.text\nla $t0, w\nlb $t1, 0($t0)\nlbu $t2, 0($t0)\nlw $t3, 0($t0)\nsb $t2, 1($t0)\nsw $t1, 4($t0)${EXIT}`);
    expect([m.registers.get(9), m.registers.get(10), m.registers.get(11)]).toEqual([-127, 129, 0x80000081 | 0]);
    expect(m.memory.readWord(0x10010000)).toBe(0x80008181 | 0);
    const mem = m.trace.filter((e) => e.mem.length > 0).map((e) => e.mem.map((a) => `${a.size}${a.write ? 'w' : 'r'}`).join());
    expect(mem).toEqual(['1r', '1r', '4r', '1w', '4w']);
  });

  it('errors have exact messages', () => {
    expect(runSource('li $t0, 0x10010002\nlw $t1, 0($t0)').error!.message).toBe('Unaligned word access at address 0x10010002');
    expect(runSource('li $t0, 0x10010002\nsw $t1, 0($t0)').error!.message).toBe('Unaligned word access at address 0x10010002');
    expect(runSource('break').error).toMatchObject({ kind: 'break', line: 1, message: 'break instruction executed' });
    expect(runSource('li $t1, 0\ndiv $t2, $t0, $t1').error).toMatchObject({ kind: 'divzero', line: 2, message: 'Divide by zero in "div $t2, $t0, $t1"' });
    expect(runSource('nop').error!.message).toBe('Execution left the program at address 0x00400004 (missing exit syscall?)');
    expect(runSource('li $t0, 0x00400002\njr $t0').error).toMatchObject({ kind: 'memory', line: 2 });
    expect(runSource('li $v0, 9\nli $a0, 0x7ff00000\nsyscall').error!.message).toBe('sbrk request (2146435072) exceeds the available heap (syscall 9)');
    const long = 'x'.repeat(45);
    expect(runSource(`li $v0, 5\nsyscall${EXIT}`, { input: [long] }).error!.message).toBe(`Invalid integer input "${'x'.repeat(40)}..." (syscall 5 reads an integer)`);
    expect(runSource(`li $v0, 7\nsyscall${EXIT}`, { input: ['?'] }).error!.message).toBe('Invalid double input "?" (syscall 7)');
  });
});

describe('floating-point instructions, one value each', () => {
  // $f2/$f3 = 6.5, $f4/$f5 = 2.0, $f1 = 6.5f, $f6 = 2.0f
  const pre = '.data\nd: .double 6.5, 2.0\nf: .float 6.5, 2.0\n.text\nmain: la $t0, d\nl.d $f2, 0($t0)\nl.d $f4, 8($t0)\nla $t1, f\nl.s $f1, 0($t1)\nl.s $f6, 4($t1)\n';
  const dbl = (code: string, r = 8) => {
    const m = runSource(`${pre}${code}${EXIT}`);
    expect(m.error, code).toBeNull();
    const v = new DataView(new ArrayBuffer(8));
    v.setInt32(0, m.fpRegisters.get(r + 1));
    v.setInt32(4, m.fpRegisters.get(r));
    return v.getFloat64(0);
  };
  const sgl = (code: string, r = 8) => {
    const m = runSource(`${pre}${code}${EXIT}`);
    expect(m.error, code).toBeNull();
    return new Float32Array(new Int32Array([m.fpRegisters.get(r)]).buffer)[0];
  };
  const word = (code: string) => runSource(`${pre}${code}\nmfc1 $t5, $f8${EXIT}`).registers.get(13);
  it.each([
    ['add.d $f8, $f2, $f4', 8.5], ['sub.d $f8, $f2, $f4', 4.5], ['mul.d $f8, $f2, $f4', 13], ['div.d $f8, $f2, $f4', 3.25],
    ['sqrt.d $f8, $f4', Math.SQRT2], ['abs.d $f8, $f2', 6.5], ['neg.d $f8, $f2', -6.5], ['mov.d $f8, $f4', 2],
    ['neg.d $f10, $f2\nabs.d $f8, $f10', 6.5], ['neg.d $f10, $f2\nneg.d $f8, $f10', 6.5],
    ['cvt.d.s $f8, $f1', 6.5], ['li $t2, -7\nmtc1 $t2, $f9\ncvt.d.w $f8, $f9', -7],
  ] as [string, number][])('%s', (code, want) => {
    expect(dbl(code)).toBe(want);
  });
  it.each([
    ['add.s $f8, $f1, $f6', 8.5], ['sub.s $f8, $f1, $f6', 4.5], ['mul.s $f8, $f1, $f6', 13], ['div.s $f8, $f1, $f6', 3.25],
    ['sqrt.s $f8, $f6', Math.fround(Math.SQRT2)], ['abs.s $f8, $f1', 6.5], ['neg.s $f8, $f1', -6.5], ['mov.s $f8, $f6', 2],
    ['cvt.s.d $f8, $f2', 6.5], ['li $t2, 7\nmtc1 $t2, $f9\ncvt.s.w $f8, $f9', 7],
  ] as [string, number][])('%s', (code, want) => {
    expect(sgl(code)).toBe(want);
  });
  it.each([
    ['cvt.w.s $f8, $f1', 6], ['cvt.w.d $f8, $f2', 6], ['round.w.s $f8, $f1', 6], ['round.w.d $f8, $f2', 6],
    ['trunc.w.s $f8, $f1', 6], ['trunc.w.d $f8, $f2', 6], ['ceil.w.s $f8, $f1', 7], ['ceil.w.d $f8, $f2', 7],
    ['floor.w.s $f8, $f1', 6], ['floor.w.d $f8, $f2', 6], ['neg.d $f10, $f2\nround.w.d $f8, $f10', -6],
  ] as [string, number][])('%s', (code, want) => {
    expect(word(code)).toBe(want);
  });
  it('compares set the chosen condition flag, and bc1t/bc1f read the chosen flag', () => {
    const flags = (code: string) => runSource(`${pre}${code}${EXIT}`).fpRegisters.flags;
    expect(flags('c.lt.d 3, $f4, $f2')).toBe(8);
    expect(flags('c.le.s 5, $f6, $f1')).toBe(32);
    expect(flags('c.eq.d 2, $f2, $f2')).toBe(4);
    expect(flags('c.lt.s 1, $f1, $f6')).toBe(0);
    expect(flags('c.le.d $f2, $f4')).toBe(0);
    const taken = (br: string) => runSource(`${pre}c.lt.d 3, $f4, $f2\n${br} yes\nli $a0, 0\nj out\nyes: li $a0, 1\nout: li $v0, 1\nsyscall${EXIT}`).consoleText;
    expect([taken('bc1t 3,'), taken('bc1f 3,'), taken('bc1t'), taken('bc1f')]).toEqual(['1', '0', '0', '1']);
  });
  it('ldc1 and sdc1 are two word accesses, swc1 one', () => {
    const m = runSource(`${pre}sdc1 $f2, 0($t0)\nswc1 $f1, 0($t1)`);
    expect(m.trace.slice(-2).map((e) => e.mem.length)).toEqual([2, 1]);
  });
  it('fpu boundaries (MARS): saturation, half to even, NaN compares', () => {
    expect(toWord(2147483647, 'trunc', false)).toBe(2147483647);
    expect(toWord(-2147483648, 'trunc', false)).toBe(-2147483648);
    expect(toWord(2147483648, 'trunc', false)).toBe(2147483647);
    expect(toWord(-2147483649, 'trunc', false)).toBe(2147483647);
    expect(toWord(Infinity, 'floor', true)).toBe(2147483647);
    expect(toWord(-Infinity, 'ceil', false)).toBe(2147483647);
    expect(toWord(Number.NaN, 'round', true)).toBe(2147483647);
    expect([toWord(2.5, 'round', false), toWord(3.5, 'round', false), toWord(-2.5, 'round', false), toWord(2.4, 'round', false), toWord(-2.6, 'round', false)]).toEqual([2, 4, -2, 2, -3]);
    expect([toWord(-1.5, 'trunc', true), toWord(-1.5, 'ceil', true), toWord(-1.5, 'floor', true)]).toEqual([-1, -1, -2]);
    expect([compare('eq', 1, 1), compare('lt', 1, 1), compare('le', 1, 1), compare('lt', 1, 2), compare('le', 2, 1)]).toEqual([true, false, true, true, false]);
    expect([compare('eq', Number.NaN, Number.NaN), compare('le', Number.NaN, 1)]).toEqual([false, false]);
    expect([negBits(0), negBits(-1), negBits(0x3f800000)]).toEqual([0x80000000 | 0, 0x7fffffff, 0xbf800000 | 0]);
  });
});

describe('trace classification and syscall tables', () => {
  it('every branch and jr reads in ID; everything else in EX', () => {
    const id: Op[] = ['beq', 'bne', 'blez', 'bgtz', 'bltz', 'bgez', 'jr', 'bc1t', 'bc1f'];
    for (const op of id) expect(readStageOf(op), op).toBe('ID');
    for (const op of ['add', 'lw', 'sw', 'j', 'jal', 'syscall', 'c.eq.d', 'mtc1'] as Op[]) expect(readStageOf(op), op).toBe('EX');
    const kinds: [Op, string][] = [['lw', 'load'], ['lb', 'load'], ['lbu', 'load'], ['lwc1', 'load'], ['ldc1', 'load'],
      ['sw', 'store'], ['sb', 'store'], ['swc1', 'store'], ['sdc1', 'store'], ['bc1t', 'branch'], ['bc1f', 'branch'], ['bgez', 'branch'],
      ['j', 'jump'], ['jal', 'jump'], ['jr', 'jr'], ['syscall', 'syscall'], ['add.d', 'alu'], ['break', 'alu']];
    for (const [op, k] of kinds) expect(kindOf(op), op).toBe(k);
  });
  it('syscall reads, writes and input classes', () => {
    expect([2, 3, 6, 7, 8].map(syscallReads)).toEqual([[2, fpReg(12)], [2, fpReg(12), fpReg(13)], [2], [2], [2, 4, 5]]);
    expect([5, 6, 7, 9, 12, 1].map(syscallWrites)).toEqual([[2], [fpReg(0)], [fpReg(0), fpReg(1)], [2], [2], []]);
    expect([1, 5, 6, 7, 8, 12, 10].map(readsInput)).toEqual([false, true, true, true, true, true, false]);
    expect([5, 6, 7, 8, 12, 4].map(readsText)).toEqual([false, false, false, true, true, false]);
    expect(FCC).toBe(66);
  });
});

describe('machine bookkeeping', () => {
  it('pendingInput, waitingService and isStopped', () => {
    const m = new Machine(assembleOk(`li $v0, 5\nsyscall\nli $v0, 5\nsyscall${EXIT}`), { input: ['1', '2', '3'] });
    expect(m.waitingService).toBeNull();
    m.step();
    m.step();
    expect(m.pendingInput).toBe(2);
    const w = new Machine(assembleOk('li $v0, 12\nsyscall'));
    w.run();
    expect(w.waitingService).toBe(12);
    const e = new Machine(assembleOk('break\nnop'));
    e.run();
    expect(e.isStopped).toBe(true);
    expect(e.step().executed).toBe(0);
    expect(e.currentLine).toBe(1);
    const out = new Machine(assembleOk('nop'));
    out.run();
    expect(out.currentLine).toBeNull();
  });
  it('checkpoint and restore bring back console and trace; a replica keeps no trace', () => {
    const m = new Machine(assembleOk(`li $v0, 1\nli $a0, 7\nsyscall\nsyscall\nsyscall${EXIT}`));
    m.run(3);
    const cp = m.checkpoint();
    m.run();
    expect(m.consoleText).toBe('777');
    m.restore(cp);
    expect(m.consoleText).toBe('7');
    expect(m.trace).toHaveLength(3);
    const r = m.replica();
    r.run();
    expect(r.trace).toHaveLength(0);
    expect(r.consoleText).toBe('777');
    expect(r.delayedBranching).toBe(false);
  });
  it('changedFp marks exactly the FP registers the instruction wrote', () => {
    const m = new Machine(assembleOk(`li $t0, 5\nmtc1 $t0, $f7\nmtc1 $t0, $f7${EXIT}`));
    m.run(2);
    expect([...m.snapshot().changedFp]).toEqual([7]);
    m.step();
    expect([...m.snapshot().changedFp]).toEqual([]);
  });
  it('a jr in a delay slot is an error with a message', () => {
    const m = new Machine(assembleOk('main: j a\njr $ra\na: li $v0, 10\nsyscall', { delayedBranching: true }));
    m.run();
    expect(m.error).toMatchObject({ kind: 'delay-slot', line: 2, message: 'A branch or jump in a delay slot is not supported (delayed branching is on)' });
  });
  it('memory entries are the non-zero words in address order', () => {
    const mem = new Memory();
    mem.writeWord(0x20, 5);
    mem.writeWord(0x10, 6);
    mem.writeWord(0x30, 7);
    mem.writeWord(0x30, 0);
    expect(mem.entries()).toEqual([[0x10, 6], [0x20, 5]]);
    expect(mem.wordCount).toBe(2);
  });
});
