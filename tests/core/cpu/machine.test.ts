import { describe, expect, it } from 'vitest';
import { DEFAULT_STEP_LIMIT, Machine } from '../../../src/core/cpu/machine';
import { HI, LO } from '../../../src/core/isa';
import { assembleOk, machineState } from '../../helpers/run';

const EXIT = '\nli $v0, 10\nsyscall';

describe('Machine control (R5)', () => {
  it('step executes exactly one real instruction and reports the next line', () => {
    const m = new Machine(assembleOk(`main:\n  li $t0, 0x12345678\n  addiu $t1, $t0, 1${EXIT}`));
    expect([m.status, m.currentLine]).toEqual(['ready', 2]);
    expect(m.step()).toEqual({ status: 'running', executed: 1, error: null });
    expect([m.trace.length, m.currentLine]).toEqual([1, 2]); // lui done, ori next (same pseudo line)
    m.step();
    expect([m.registers.get(8), m.currentLine]).toEqual([0x12345678, 3]);
  });

  it('marks changed registers (HI and LO included) and changed bytes for the last step only', () => {
    const m = new Machine(assembleOk(`li $t0, 3\nmult $t0, $t0\nsw $t0, 0($sp)\nnop${EXIT}`));
    m.step();
    expect([...m.snapshot().changedRegs]).toEqual([8]);
    m.step();
    expect([...m.snapshot().changedRegs]).toEqual([LO]); // HI stays 0
    m.step();
    const sp = 0x7fffeffc;
    expect([...m.snapshot().changedBytes]).toEqual([sp, sp + 1, sp + 2, sp + 3]);
    expect([...m.snapshot().changedRegs]).toEqual([]);
    m.step();
    expect(m.snapshot().changedBytes.size).toBe(0);
  });

  it('run stops at exit, error, input, or the end of a budget', () => {
    const m = new Machine(assembleOk(`li $t0, 1\nli $t1, 2\nli $t2, 3${EXIT}`));
    expect(m.run(2)).toEqual({ status: 'running', executed: 2, error: null });
    expect(m.run()).toEqual({ status: 'exited', executed: 3, error: null });
    expect(m.run()).toEqual({ status: 'exited', executed: 0, error: null });
    expect(m.step().executed).toBe(0);
  });

  it('an infinite loop stops at 100,000 instructions naming the line', () => {
    const m = new Machine(assembleOk(`li $t0, 0\nloop: addiu $t0, $t0, 1\n  j loop`));
    expect(DEFAULT_STEP_LIMIT).toBe(100_000);
    const out = m.run();
    expect(out.status).toBe('limit');
    expect(out.executed).toBe(100_000);
    expect(m.trace).toHaveLength(100_000);
    // 1 li + 99,999 loop instructions: 50,000 addiu and 49,999 j. The last one run was an
    // addiu, so the instruction that would have been the 100,001st is the j on line 3.
    expect(out.error).toMatchObject({ kind: 'limit', line: 3, message: 'Step limit reached (100,000 instructions)' });
    expect(m.registers.get(8)).toBe(50_000);
  });

  it('reset restores the post-assembly state', () => {
    const src = `.data\nv: .word 5\n.text\nmain: lw $t0, v\naddiu $t0, $t0, 1\nsw $t0, v\nli $v0, 1\nmove $a0, $t0\nsyscall${EXIT}`;
    const m = new Machine(assembleOk(src));
    const fresh = machineState(m);
    m.run();
    expect(m.consoleText).toBe('6');
    expect(m.memory.readWord(0x10010000)).toBe(6);
    m.reset();
    expect(machineState(m)).toEqual(fresh);
    expect([m.status, m.trace.length, m.snapshot().steps, m.snapshot().changedRegs.size]).toEqual(['ready', 0, 0, 0]);
    expect(m.memory.readWord(0x10010000)).toBe(5);
  });

  it('reset keeps input values and replays them', () => {
    const m = new Machine(assembleOk(`li $v0, 5\nsyscall\nmove $a0, $v0\nli $v0, 1\nsyscall${EXIT}`));
    m.run();
    m.provideInput(41);
    m.run();
    expect(m.consoleText).toBe('41');
    m.reset();
    m.run();
    expect([m.status, m.consoleText]).toEqual(['exited', '41']);
  });

  it('an empty program stops with an error instead of crashing', () => {
    const m = new Machine(assembleOk(''));
    expect(m.run()).toMatchObject({ status: 'error', error: { kind: 'memory', message: 'The program has no instructions' } });
  });

  it('snapshot exposes 34 registers including HI and LO', () => {
    const m = new Machine(assembleOk(`li $t0, -1\nmult $t0, $t0${EXIT}`));
    m.run();
    const s = m.snapshot();
    expect(s.regs).toHaveLength(34);
    expect([s.regs[HI], s.regs[LO]]).toEqual([0, 1]);
  });
});
