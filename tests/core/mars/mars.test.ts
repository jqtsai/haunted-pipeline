// v4 R3.1 to R3.6: MARS directives, syscalls and delayed branching (unit tests).
import { describe, expect, it } from 'vitest';
import { assemble } from '../../../src/core/assembler';
import { Machine } from '../../../src/core/cpu/machine';
import { simulatePipeline } from '../../../src/core/pipeline';
import { assembleOk, runSource } from '../../helpers/run';

const EXIT = '\nli $v0, 10\nsyscall';
const errorsOf = (src: string) => {
  const r = assemble(src);
  return r.ok ? [] : r.errors.map((e) => [e.line, e.column, e.message]);
};

describe('.eqv and .half (R3.1, R3.2)', () => {
  it('substitutes later uses, including inside another .eqv and in directives', () => {
    const m = runSource(`.eqv N 4
.eqv TWO_N N + N
.eqv R $t3
.data
a: .space N
b: .word N
.text
main: li R, N
lw $t4, b
li $v0, 1
move $a0, R
syscall${EXIT}`);
    expect(m.consoleText).toBe('4');
    expect(m.registers.get(12)).toBe(4);
    expect(m.program.labels.get('b')! - m.program.labels.get('a')!).toBe(4);
  });
  it('reports MARS errors: too few operands, self reference, redefinition', () => {
    expect(errorsOf('.eqv X')).toEqual([[1, 1, 'Too few operands for .eqv (write .eqv NAME value)']]);
    expect(errorsOf('.eqv X X')).toEqual([[1, 1, 'Cannot substitute X for itself in .eqv']]);
    expect(errorsOf('.eqv X 1\n.eqv X 2')).toEqual([[2, 6, '"X" is already defined by .eqv']]);
    expect(errorsOf('.eqv X 1\n.eqv X 1')).toEqual([]);
  });
  it('lays out .half aligned to 2, little-endian, with range checks', () => {
    const p = assembleOk('.data\na: .byte 1\nh: .half -2, 0x1234\n.text\nnop');
    expect(p.labels.get('h')! - p.data.base).toBe(2);
    expect([...p.data.bytes.slice(2, 6)]).toEqual([0xfe, 0xff, 0x34, 0x12]);
    expect(errorsOf('.data\n.half 70000')[0]![2]).toMatch(/does not fit in 16 bits/);
    const off = assembleOk('.data\na: .byte 1\n.align 0\nh: .half 7\n.text\nnop');
    expect(off.labels.get('h')! - off.data.base).toBe(1);
  });
});

describe('syscalls 8, 9, 12 and 17 (R3.3, R3.4)', () => {
  const readString = (len: number) => `.data\nbuf: .space 16\n.text\nmain: la $a0, buf\nli $a1, ${len}\nli $v0, 8\nsyscall\nla $a0, buf\nli $v0, 4\nsyscall${EXIT}`;
  it('read string stores at most $a1 - 1 characters, a newline when the line is shorter, then NUL (MARS)', () => {
    expect(runSource(readString(10), { input: ['hi there'] }).consoleText).toBe('hi there\n');
    expect(runSource(readString(5), { input: ['hello world'] }).consoleText).toBe('hell');
    expect(runSource(readString(1), { input: ['abc'] }).consoleText).toBe('');
    const m = runSource(readString(4), { input: ['ab'] });
    expect([...[0, 1, 2, 3].map((k) => m.memory.readByte(0x10010000 + k))]).toEqual([97, 98, 10, 0]);
  });
  it('read char takes the first character of a line; an empty line is an error naming syscall 12', () => {
    const src = `li $v0, 12\nsyscall\nmove $a0, $v0\nli $v0, 1\nsyscall${EXIT}`;
    expect(runSource(src, { input: ['xyz'] }).consoleText).toBe('120');
    expect(runSource(src, { input: [''] }).error).toMatchObject({ kind: 'syscall', line: 2, message: expect.stringContaining('syscall 12') });
  });
  it('sbrk returns word-aligned blocks from 0x10040000', () => {
    const m = runSource(`li $a0, 10\nli $v0, 9\nsyscall\nmove $t0, $v0\nli $a0, 5\nli $v0, 9\nsyscall\nmove $t1, $v0${EXIT}`);
    expect([m.registers.get(8), m.registers.get(9)]).toEqual([0x10040000, 0x1004000c]);
    expect(runSource(`li $a0, -1\nli $v0, 9\nsyscall${EXIT}`).error).toMatchObject({ kind: 'syscall', line: 3 });
  });
  it('exit2 stops with the value of $a0 as the exit code', () => {
    const m = runSource('li $a0, 3\nli $v0, 17\nsyscall\nli $v0, 1\nsyscall');
    expect(m.status).toBe('exited');
    expect(m.exitCode).toBe(3);
    expect(m.consoleText).toBe('');
    expect(runSource(EXIT).exitCode).toBeNull();
  });
  it('a reading syscall waits for input and tells which service it is waiting on', () => {
    const m = runSource('li $v0, 8\nli $a1, 4\nsyscall');
    expect(m.status).toBe('awaiting-input');
    expect(m.waitingService).toBe(8);
  });
});

describe('delayed branching (R3.5, R3.6)', () => {
  const src = `main: li $t0, 0
beq $zero, $zero, skip
addiu $t0, $t0, 1
addiu $t0, $t0, 10
skip: jal f
addiu $t0, $t0, 100
li $v0, 1
move $a0, $t0
syscall${EXIT}
f: jr $ra
nop`;
  it('is off by default (MARS): the instruction after a taken branch does not run', () => {
    const m = new Machine(assembleOk(src));
    m.run();
    expect(m.consoleText).toBe('100');
  });
  it('when on, the delay slot runs and jal stores PC + 8', () => {
    const m = new Machine(assembleOk(src), { delayedBranching: true });
    m.run();
    // The slot of the beq adds 1, the slot of the jal adds 100, and jr $ra returns to jal + 8.
    expect(m.consoleText).toBe('101');
    expect(m.registers.get(31)).toBe(0x00400018);
  });
  it('a branch in a delay slot is a runtime error naming the line', () => {
    const m = new Machine(assembleOk('main: j a\nj a\na: li $v0, 10\nsyscall'), { delayedBranching: true });
    m.run();
    expect(m.error).toMatchObject({ kind: 'delay-slot', line: 2 });
  });
  it('the pipeline flushes 0 instructions in ID mode and 2 in MEM mode per taken transfer', () => {
    const m = new Machine(assembleOk(src), { delayedBranching: true });
    m.run();
    const taken = m.trace.filter((e) => (e.kind === 'branch' || e.kind === 'jump' || e.kind === 'jr') && e.taken).length;
    expect(taken).toBe(3);
    const id = simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID', delayed: true });
    const mem = simulatePipeline(m.trace, { forwarding: true, branchResolution: 'MEM', delayed: true });
    expect(id.flushCycles).toBe(0);
    expect(id.hazards.filter((h) => h.kind === 'control')).toEqual([]);
    // Only the beq flushes in MEM mode (3 - 1); jal and jr are decided in ID, so their delay slot covers them.
    expect(mem.flushCycles).toBe(2);
  });
});
