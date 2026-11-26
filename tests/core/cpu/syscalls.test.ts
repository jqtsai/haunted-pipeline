import { describe, expect, it } from 'vitest';
import { Machine } from '../../../src/core/cpu/machine';
import { MAX_STRING_BYTES } from '../../../src/core/cpu/syscalls';
import { assembleOk, runSource } from '../../helpers/run';

const EXIT = '\nli $v0, 10\nsyscall';

describe('syscall services (R7)', () => {
  it('1 prints $a0 as a signed decimal', () => {
    expect(runSource(`li $a0, -42\nli $v0, 1\nsyscall\nli $a0, 0x7fffffff\nsyscall${EXIT}`).consoleText).toBe('-422147483647');
  });

  it('4 prints the NUL-terminated string at $a0, decoding escapes and UTF-8', () => {
    const m = runSource(`.data\nmsg: .asciiz "Boo!\\n👻 ok"\n.text\nla $a0, msg\nli $v0, 4\nsyscall${EXIT}`);
    expect(m.consoleText).toBe('Boo!\n👻 ok');
  });

  it('4 stops after the string cap when there is no NUL', () => {
    const m = runSource(`.data\ns: .ascii "${'a'.repeat(100)}"\n.text\nla $a0, s\nli $t0, 0x61616161\nli $t1, 0x10010064
fill: sw $t0, 0($t1)\naddiu $t1, $t1, 4\nli $t2, 0x10020068\nbne $t1, $t2, fill
li $v0, 4\nsyscall${EXIT}`);
    expect(m.status).toBe('exited');
    expect(m.consoleText).toHaveLength(MAX_STRING_BYTES);
  });

  it('11 prints the character in the low byte of $a0', () => {
    expect(runSource(`li $a0, 0x141\nli $v0, 11\nsyscall\nli $a0, 10\nsyscall${EXIT}`).consoleText).toBe('A\n');
  });

  it('5 reads queued integers into $v0', () => {
    const m = runSource(`li $v0, 5\nsyscall\nmove $s0, $v0\nli $v0, 5\nsyscall\nmove $s1, $v0${EXIT}`, { input: [7, -3] });
    expect([m.registers.get(16), m.registers.get(17), m.status]).toEqual([7, -3, 'exited']);
  });

  it('5 with an empty queue pauses without advancing, then resumes at the same syscall', () => {
    const m = new Machine(assembleOk(`li $v0, 5\nsyscall\nmove $s0, $v0\nli $a0, 1${EXIT}`));
    const first = m.run();
    expect(first).toMatchObject({ status: 'awaiting-input', executed: 1 });
    const pc = m.registers.pc;
    expect(m.currentLine).toBe(2);
    expect(m.run()).toMatchObject({ status: 'awaiting-input', executed: 0 });
    expect(m.step()).toMatchObject({ status: 'awaiting-input', executed: 0 });
    expect([m.registers.pc, m.trace.length]).toEqual([pc, 1]);
    m.provideInput(99);
    expect(m.status).toBe('running');
    m.run();
    expect([m.status, m.registers.get(16)]).toEqual(['exited', 99]);
  });

  it('10 exits normally', () => {
    const m = runSource(`li $v0, 10\nsyscall\nli $t0, 1`);
    expect([m.status, m.error, m.registers.get(8)]).toEqual(['exited', null, 0]);
  });

  it('other services stop with an unsupported-syscall error naming the line', () => {
    for (const service of [0, 13, 99, -1]) {
      const m = runSource(`li $t0, 5\nli $v0, ${service}\nsyscall${EXIT}`);
      expect(m.error).toMatchObject({
        kind: 'syscall',
        line: 3,
        message: `Unsupported syscall service ${service} (supported: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 17)`,
      });
      expect(m.trace).toHaveLength(2);
    }
  });
});

describe('syscall trace entries', () => {
  it('read $v0 in EX, plus $a0 for services 1, 4 and 11; service 5 writes $v0', () => {
    const m = runSource(`.data\ns: .asciiz "x"\n.text
li $v0, 1\nsyscall\nla $a0, s\nli $v0, 4\nsyscall\nli $v0, 11\nsyscall\nli $v0, 5\nsyscall${EXIT}`, { input: [1] });
    const sys = m.trace.filter((e) => e.op === 'syscall').map((e) => [e.reads, e.writes, e.readStage, e.kind]);
    expect(sys).toEqual([
      [[2, 4], [], 'EX', 'syscall'],
      [[2, 4], [], 'EX', 'syscall'],
      [[2, 4], [], 'EX', 'syscall'],
      [[2], [2], 'EX', 'syscall'],
      [[2], [], 'EX', 'syscall'],
    ]);
  });
});
