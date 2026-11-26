// Hand-computed timelines from the steering file (tasks.md 13.2).
// Programs here have no exit syscall on purpose: the machine stops when it runs off the end,
// and the trace is complete, without an extra `li $v0, 10; syscall` hazard at the end.
import { describe, expect, it } from 'vitest';
import { simulatePipeline, type PipelineResult } from '../../../src/core/pipeline';
import { HI, LO, AT, RA, V0 } from '../../../src/core/isa';
import { runSource } from '../../helpers/run';

const ON = { forwarding: true, branchResolution: 'ID' } as const;
const OFF = { forwarding: false, branchResolution: 'ID' } as const;

function pipe(src: string, forwarding: boolean): PipelineResult {
  return simulatePipeline(runSource(src).trace, forwarding ? ON : OFF);
}

/** [kind, register, cyclesLost, producerLine, consumerLine] for each hazard. */
const hz = (r: PipelineResult) => r.hazards.map((h) => [h.kind, h.register, h.cyclesLost, h.producerLine, h.consumerLine]);
const stage = (r: PipelineResult, seq: number) => r.rows[seq]!.cells.map((c) => `${c.cycle}:${c.stage}`).join(' ');

describe('data hazards', () => {
  it('no hazard: N + 4 cycles, classic staircase', () => {
    const r = pipe('addiu $t0, $zero, 1\naddiu $t1, $zero, 2\naddiu $t2, $zero, 3', true);
    expect([r.totalCycles, r.hazards]).toEqual([7, []]);
    expect(stage(r, 0)).toBe('1:IF 2:ID 3:EX 4:MEM 5:WB');
    expect(stage(r, 2)).toBe('3:IF 4:ID 5:EX 6:MEM 7:WB');
  });

  it('ALU result used by the next instruction: 2 stalls without forwarding, 0 with', () => {
    const src = 'addiu $t0, $zero, 1\naddu $t1, $t0, $t0';
    const off = pipe(src, false);
    expect(hz(off)).toEqual([['raw', 8, 2, 1, 2]]);
    expect(off.hazards[0]!.wouldForwardingFix).toBe(true);
    expect(stage(off, 1)).toBe('2:IF 3:stall 4:stall 5:ID 6:EX 7:MEM 8:WB'); // ID shares WB cycle 5
    expect(off.totalCycles).toBe(2 + 4 + 2);
    expect(hz(pipe(src, true))).toEqual([]);
  });

  it('one instruction in between: 1 stall without forwarding', () => {
    const src = 'addiu $t0, $zero, 1\naddiu $t5, $zero, 9\naddu $t1, $t0, $t0';
    expect(hz(pipe(src, false))).toEqual([['raw', 8, 1, 1, 3]]);
    expect(hz(pipe(src, true))).toEqual([]);
  });

  it('two in between: no stall even without forwarding', () => {
    expect(hz(pipe('addiu $t0, $zero, 1\nnop\nnop\naddu $t1, $t0, $t0', false))).toEqual([]);
  });

  it('load-use: 1 stall with forwarding, 2 without (forwarding does not fix it)', () => {
    const src = 'lw $t0, 0($sp)\naddu $t1, $t0, $t0';
    const on = pipe(src, true);
    expect(hz(on)).toEqual([['load-use', 8, 1, 1, 2]]);
    expect(stage(on, 1)).toBe('2:IF 3:stall 4:ID 5:EX 6:MEM 7:WB');
    const off = pipe(src, false);
    expect(hz(off)).toEqual([['load-use', 8, 2, 1, 2]]);
    expect(off.hazards[0]!.wouldForwardingFix).toBe(false);
  });

  it('a store of the loaded register stalls 1 cycle with forwarding (data read in EX)', () => {
    const r = pipe('lw $t0, 0($sp)\nsw $t0, 4($sp)', true);
    expect(hz(r)).toEqual([['load-use', 8, 1, 1, 2]]);
    expect(r.hazards[0]!.consumerOp).toBe('sw');
  });

  it('li $v0 then syscall: no hazard with forwarding, 2 stalls without', () => {
    const src = 'li $v0, 11\nsyscall';
    expect(hz(pipe(src, true))).toEqual([]);
    expect(hz(pipe(src, false))).toEqual([['raw', V0, 2, 1, 2]]);
  });

  it('div then mflo: register LO; mult then mfhi: register HI', () => {
    const div = 'addiu $t0, $zero, 7\naddiu $t1, $zero, 2\nnop\nnop\ndiv $t0, $t1\nmflo $t2';
    expect(hz(pipe(div, true))).toEqual([]);
    expect(hz(pipe(div, false))).toEqual([['raw', LO, 2, 5, 6]]);
    const mult = 'addiu $t0, $zero, 7\nnop\nnop\nmult $t0, $t0\nmfhi $t2';
    expect(hz(pipe(mult, false))).toEqual([['raw', HI, 2, 4, 5]]);
  });

  it('la: lui $at then ori rd, $at is 2 stalls without forwarding, 0 with', () => {
    const src = '.data\nx: .word 1\n.text\nla $a0, x';
    expect(hz(pipe(src, false))).toEqual([['raw', AT, 2, 4, 4]]);
    expect(hz(pipe(src, true))).toEqual([]);
  });
});

describe('branch data hazards (branches and jr read in ID)', () => {
  it('ALU then beq: 1 stall with forwarding', () => {
    const r = pipe('addiu $t0, $zero, 1\nbeq $t0, $zero, L\nL: nop', true);
    expect(hz(r)).toEqual([['branch-data', 8, 1, 1, 2]]);
    expect(r.hazards[0]!.wouldForwardingFix).toBe(false);
  });

  it('lw then beq: 2 stalls with forwarding', () => {
    // Unwritten memory reads 0, so bne $t0, $zero is not taken and only the data hazard shows.
    expect(hz(pipe('lw $t0, 0($sp)\nbne $t0, $zero, L\nL: nop', true))).toEqual([['branch-data', 8, 2, 1, 2]]);
  });

  it('ALU then blez: 1 stall with forwarding; ALU two back: none', () => {
    expect(hz(pipe('addiu $t0, $zero, 1\nblez $t0, L\nL: nop', true))).toEqual([['branch-data', 8, 1, 1, 2]]);
    expect(hz(pipe('addiu $t0, $zero, 1\nnop\nblez $t0, L\nL: nop', true))).toEqual([]);
  });

  it('load two back from a branch: 1 stall with forwarding', () => {
    expect(hz(pipe('lw $t0, 0($sp)\nnop\nbne $t0, $zero, L\nL: nop', true))).toEqual([['branch-data', 8, 1, 1, 3]]);
  });

  it('blt expansion: slt $at then bne $at stalls 1 cycle with forwarding', () => {
    const r = pipe('addiu $t0, $zero, 1\nnop\nnop\nblt $t0, $zero, L\nL: nop', true);
    expect(hz(r)).toEqual([['branch-data', AT, 1, 4, 4]]);
  });

  it('jr $ra right after lw $ra: 2 stalls, then 1 flush', () => {
    const src = 'main: jal f\nnop\nj end\nf: sw $ra, 0($sp)\nlw $ra, 0($sp)\njr $ra\nend: nop';
    const r = pipe(src, true);
    // Trace: jal(1) sw(4) lw(5) jr(6) nop(2) j(3) nop(7)
    expect(hz(r)).toEqual([
      ['control', null, 1, 1, 4], // jal f
      ['branch-data', RA, 2, 5, 6], // jr reads $ra in ID, right after the load
      ['control', null, 1, 6, 2], // jr returns to line 2
      ['control', null, 1, 3, 7], // j end
    ]);
  });
});

describe('control hazards', () => {
  it('a taken beq flushes 1 instruction; not taken costs nothing', () => {
    const taken = pipe('beq $zero, $zero, L\nnop\nL: nop', true);
    expect(hz(taken)).toEqual([['control', null, 1, 1, 3]]);
    expect([taken.totalCycles, taken.flushCycles]).toEqual([2 + 4 + 1, 1]);
    expect(stage(taken, 1)).toBe('2:flush 3:IF 4:ID 5:EX 6:MEM 7:WB');
    expect(hz(pipe('bne $zero, $zero, L\nnop\nL: nop', true))).toEqual([]);
  });

  it('j, jal and jr flush 1 instruction each', () => {
    const r = pipe('j a\na: jal f\nj end\nf: jr $ra\nend: nop', true);
    expect(r.hazards.map((h) => [h.kind, h.producerOp, h.cyclesLost])).toEqual([
      ['control', 'j', 1], ['control', 'jal', 1], ['control', 'jr', 1], ['control', 'j', 1],
    ]);
  });

  it('a taken transfer as the last trace entry charges no flush', () => {
    const r = pipe('li $v0, 10\nnop\nnop\nj done\ndone: syscall', true);
    expect(r.flushCycles).toBe(1);
    expect(simulatePipeline(runSource('j x\nx:').trace, ON).flushCycles).toBe(0);
  });
});

describe('totals', () => {
  it('empty trace has zero cycles', () => {
    expect(simulatePipeline([], ON)).toMatchObject({ totalCycles: 0, instructions: 0, hazards: [] });
  });
});
// v2 R6: branches decided in MEM (the textbook alternative that mips-subset.md asks to offer as a setting).
describe('branch decided in MEM', () => {
  const MEM_ON = { forwarding: true, branchResolution: 'MEM' } as const;
  const MEM_OFF = { forwarding: false, branchResolution: 'MEM' } as const;
  const memPipe = (src: string, forwarding = true) => simulatePipeline(runSource(src).trace, forwarding ? MEM_ON : MEM_OFF);
  it('a taken branch flushes 3 instructions: 3 flush cells, base advances by 3', () => {
    const src = 'beq $zero, $zero, L\nnop\nL: nop';
    const id = pipe(src, true);
    const mem = memPipe(src);
    expect(hz(id)).toEqual([['control', null, 1, 1, 3]]);
    expect(hz(mem)).toEqual([['control', null, 3, 1, 3]]);
    expect(mem.flushCycles).toBe(3);
    expect(mem.totalCycles).toBe(id.totalCycles + 2);
    expect(mem.totalCycles).toBe(2 + 4 + 3);
    // Row 1 (the branch target): branch is in ID at cycle 2, so flush cells at 2, 3, 4 and IF at 5.
    expect(stage(mem, 1)).toBe('2:flush 3:flush 4:flush 5:IF 6:ID 7:EX 8:MEM 9:WB');
  });
  it('j, jal and jr are still resolved in ID: 1 flushed instruction each (mips-subset.md)', () => {
    expect(memPipe('j L\nnop\nL: nop').flushCycles).toBe(1);
    expect(hz(memPipe('j L\nnop\nL: nop'))).toEqual([['control', null, 1, 1, 3]]);
    // jal f, jr $ra back, j end: three taken jumps, 1 each.
    expect(memPipe('main: jal f\nj end\nf: jr $ra\nend: nop').flushCycles).toBe(3);
  });
  it('jr still reads in ID: a jr right after the instruction that writes $ra waits 1 cycle with forwarding', () => {
    const src = 'main: la $ra, L\njr $ra\nnop\nL: nop';
    const r = memPipe(src);
    expect(r.hazards.find((h) => h.kind === 'branch-data')).toMatchObject({ register: 31, cyclesLost: 1 });
    expect(r.rows[2]!.forwards.map((f) => f.path)).toEqual(['EX/MEM -> ID']);
    expect(r.totalCycles).toBe(pipe(src, true).totalCycles);
  });
  it('not taken costs nothing', () => {
    expect(memPipe('bne $zero, $zero, L\nL: nop').hazards).toEqual([]);
  });
  it('a branch reads in EX: no branch-data stall after an ALU result, with forwarding', () => {
    const src = 'addiu $t0, $zero, 1\nbeq $t0, $zero, L\nL: nop';
    expect(hz(pipe(src, true))).toEqual([['branch-data', 8, 1, 1, 2]]);
    expect(memPipe(src).hazards).toEqual([]);
  });
  it('a branch right after a load is a normal load-use stall of 1 with forwarding', () => {
    const r = memPipe('lw $t0, 0($sp)\nbne $t0, $zero, L\nL: nop');
    expect(hz(r)).toEqual([['load-use', 8, 1, 1, 2]]);
  });
  it('without forwarding the normal wait applies (2 after an ALU result)', () => {
    const r = memPipe('addiu $t0, $zero, 1\nbeq $t0, $zero, L\nL: nop', false);
    expect(hz(r)).toEqual([['raw', 8, 2, 1, 2]]);
  });
  it('records forwarding as EX/MEM -> EX for the branch', () => {
    const r = memPipe('addiu $t0, $zero, 1\nbeq $t0, $zero, L\nL: nop');
    expect(r.rows[1]!.forwards.map((f) => f.path)).toEqual(['EX/MEM -> EX']);
  });
});
