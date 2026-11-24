// Hazard record details (tasks.md 14.2).
import { describe, expect, it } from 'vitest';
import { simulatePipeline, type Hazard } from '../../../src/core/pipeline';
import { runSource } from '../../helpers/run';

const ON = { forwarding: true, branchResolution: 'ID' } as const;
const OFF = { forwarding: false, branchResolution: 'ID' } as const;
const hazards = (src: string, fwd: boolean): Hazard[] => simulatePipeline(runSource(src).trace, fwd ? ON : OFF).hazards;

describe('kind selection', () => {
  it('raw, load-use, branch-data and control', () => {
    expect(hazards('addiu $t0, $zero, 1\naddu $t1, $t0, $t0', false)[0]!.kind).toBe('raw');
    expect(hazards('lw $t0, 0($sp)\naddu $t1, $t0, $t0', true)[0]!.kind).toBe('load-use');
    expect(hazards('lw $t0, 0($sp)\naddu $t1, $t0, $t0', false)[0]!.kind).toBe('load-use');
    expect(hazards('addiu $t0, $zero, 1\nbne $t0, $t0, L\nL: nop', true)[0]!.kind).toBe('branch-data');
    expect(hazards('lw $t0, 0($sp)\nbne $t0, $zero, L\nL: nop', false)[0]!.kind).toBe('branch-data');
    expect(hazards('j L\nnop\nL: nop', true)[0]!.kind).toBe('control');
  });

  it('a syscall waiting on a load is load-use; on an ALU result without forwarding it is raw', () => {
    expect(hazards('lw $a0, 0($sp)\nli $v0, 1\nsyscall', false).map((h) => [h.kind, h.register, h.consumerOp])).toEqual([
      ['raw', 2, 'syscall'],
    ]);
    expect(hazards('li $v0, 1\nlw $a0, 0($sp)\nsyscall', true).map((h) => [h.kind, h.register])).toEqual([['load-use', 4]]);
  });
});

describe('wouldForwardingFix', () => {
  it('is true only when forwarding would remove every stall for the pair', () => {
    expect(hazards('addiu $t0, $zero, 1\naddu $t1, $t0, $t0', false)[0]!.wouldForwardingFix).toBe(true);
    expect(hazards('lw $t0, 0($sp)\nnop\naddu $t1, $t0, $t0', false)[0]!.wouldForwardingFix).toBe(true); // load two back
    expect(hazards('lw $t0, 0($sp)\naddu $t1, $t0, $t0', false)[0]!.wouldForwardingFix).toBe(false);
    expect(hazards('addiu $t0, $zero, 1\nbne $t0, $t0, L\nL: nop', false)[0]!.wouldForwardingFix).toBe(false); // still 1 stall
    expect(hazards('addiu $t0, $zero, 1\nnop\nbne $t0, $t0, L\nL: nop', false)[0]!.wouldForwardingFix).toBe(true);
  });

  it('is always false with forwarding on and for control hazards', () => {
    for (const h of [...hazards('lw $t0, 0($sp)\naddu $t1, $t0, $t0', true), ...hazards('j L\nL: nop', false)]) {
      expect(h.wouldForwardingFix).toBe(false);
    }
  });
});

describe('fields', () => {
  it('control: producer is the transfer, consumer is the next executed instruction, no register', () => {
    const [h] = hazards('beq $zero, $zero, far\nnop\nnop\nfar: addiu $t0, $zero, 1', true);
    expect(h).toEqual({
      kind: 'control', producerLine: 1, consumerLine: 4, register: null, producerOp: 'beq', consumerOp: 'addiu',
      cyclesLost: 1, wouldForwardingFix: false, atCycle: 2, producerSeq: 0, consumerSeq: 1,
    });
  });

  it('data: lines, opcodes, seq indexes and the first stall cycle', () => {
    const [h] = hazards('nop\nlw $t0, 0($sp)\nsw $t0, 4($sp)', true);
    expect(h).toEqual({
      kind: 'load-use', producerLine: 2, consumerLine: 3, register: 8, producerOp: 'lw', consumerOp: 'sw',
      cyclesLost: 1, wouldForwardingFix: false, atCycle: 4, producerSeq: 1, consumerSeq: 2,
    });
  });

  it('with two waiting registers, the one that is ready later is named', () => {
    // Forwarding off: $t0 from a load 2 back is ready 1 cycle after base, $t1 from the
    // instruction right before is ready 2 cycles after base, so $t1 sets the stall.
    const hs = hazards('lw $t0, 0($sp)\naddiu $t1, $zero, 1\naddu $t2, $t0, $t1', false);
    expect(hs.map((h) => [h.register, h.cyclesLost, h.producerLine])).toEqual([[9, 2, 2]]);
  });

  it('a register read twice (rs = rt) gives one hazard', () => {
    expect(hazards('addiu $t0, $zero, 1\naddu $t2, $t0, $t0', false)).toHaveLength(1);
  });

  it('an exact tie between rs and rt names rs', () => {
    // Forwarding on, branch reads in ID: a load at cycle k is ready at k+3 and an ALU result at
    // k+1 is also ready at k+3, so both registers set the same 1-cycle stall.
    const tie = (src: string) => hazards(src, true).filter((h) => h.kind === 'branch-data');
    expect(tie('lw $t0, 0($sp)\naddiu $t1, $zero, 1\nbne $t0, $t1, L\nL: nop').map((h) => [h.register, h.cyclesLost]))
      .toEqual([[8, 1]]);
    expect(tie('lw $t0, 0($sp)\naddiu $t1, $zero, 1\nbne $t1, $t0, L\nL: nop').map((h) => [h.register, h.cyclesLost]))
      .toEqual([[9, 1]]);
  });

  it('a taken jump as the last instruction records no control hazard', () => {
    expect(hazards('nop\nj end\nend:', true)).toEqual([]);
  });
});
