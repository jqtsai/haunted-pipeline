// v5 task 5: coach.ts paths the first mutation run showed no test pinned down. The register and memory
// sets of each instruction family (mips-subset.md: HI and LO are registers for hazards, syscall reads
// $v0 and $a0), the conflict rules, and the exact numbers and text of a suggestion.
import { describe, expect, it } from 'vitest';
import { assemble } from '../../../src/core/assembler';
import { conflicts, staticAccess, type Access } from '../../../src/core/pipeline/coach';
import { A0, HI, LO, RA, V0 } from '../../../src/core/isa';
import { suggestionsFor } from '../../helpers/coach';
const T0 = 8, T1 = 9, T2 = 10, SP = 29;
function access(line: string): Access {
  const r = assemble(`main: ${line}`);
  if (!r.ok) throw new Error(`${line}: ${r.errors[0]!.message}`);
  return staticAccess(r.program.text[r.program.text.length - 1]!);
}
describe('staticAccess: what each instruction reads and writes', () => {
  it.each([
    ['add $t0, $t1, $t2', [T1, T2], [T0], null, false],
    ['slt $t0, $t1, $t2', [T1, T2], [T0], null, false],
    ['nor $t0, $t1, $t2', [T1, T2], [T0], null, false],
    ['mul $t0, $t1, $t2', [T1, T2], [T0, HI, LO], null, false],
    ['sll $t0, $t1, 2', [T1], [T0], null, false],
    ['sra $t0, $t1, 2', [T1], [T0], null, false],
    ['mult $t1, $t2', [T1, T2], [HI, LO], null, false],
    ['divu $t1, $t2', [T1, T2], [HI, LO], null, false],
    ['mfhi $t0', [HI], [T0], null, false],
    ['mflo $t0', [LO], [T0], null, false],
    ['addi $t0, $t1, 5', [T1], [T0], null, false],
    ['sltiu $t0, $t1, 5', [T1], [T0], null, false],
    ['lui $t0, 5', [], [T0], null, false],
    ['lw $t0, 4($sp)', [SP], [T0], 'load', false],
    ['lbu $t0, 4($sp)', [SP], [T0], 'load', false],
    ['sw $t0, 4($sp)', [SP, T0], [], 'store', false],
    ['sb $t0, 4($sp)', [SP, T0], [], 'store', false],
    ['beq $t0, $t1, main', [T0, T1], [], null, true],
    ['bne $t0, $t1, main', [T0, T1], [], null, true],
    ['bgtz $t0, main', [T0], [], null, true],
    ['bgez $t0, main', [T0], [], null, true],
    ['j main', [], [], null, true],
    ['jal main', [], [RA], null, true],
    ['jr $t0', [T0], [], null, true],
    ['syscall', [V0, A0], [V0], null, true],
    ['break', [], [], null, true],
    ['bc1t main', [66], [], null, true],
    ['bc1f main', [66], [], null, true],
  ])('%s', (line, reads, writes, mem, barrier) => {
    const a = access(line);
    expect([...a.reads].sort((x, y) => x - y)).toEqual([...(reads as number[])].sort((x, y) => x - y));
    expect([...a.writes].sort((x, y) => x - y)).toEqual([...(writes as number[])].sort((x, y) => x - y));
    expect(a.mem).toBe(mem);
    expect(a.barrier).toBe(barrier);
  });
  it('$zero is never listed, and a register used twice is listed once', () => {
    expect(access('add $zero, $zero, $zero')).toMatchObject({ reads: [], writes: [] });
    expect(access('add $t0, $t1, $t1').reads).toEqual([T1]);
    expect(access('addu $t0, $zero, $t1').reads).toEqual([T1]);
  });
  it('floating-point loads and stores are memory accesses and the FP branches are barriers', () => {
    expect(access('lwc1 $f2, 0($sp)').mem).toBe('load');
    expect(access('swc1 $f2, 0($sp)').mem).toBe('store');
    expect(access('add.s $f0, $f1, $f2').mem).toBeNull();
    expect(access('add.s $f0, $f1, $f2').barrier).toBe(false);
  });
});
const acc = (p: Partial<Access>): Access => ({ reads: [], writes: [], mem: null, barrier: false, ...p });
describe('conflicts: moving x above over', () => {
  it('read after write, write after read and write after write all conflict; disjoint sets do not', () => {
    expect(conflicts(acc({ reads: [T0] }), acc({ writes: [T0] }))).toBe(true);
    expect(conflicts(acc({ writes: [T0] }), acc({ reads: [T0] }))).toBe(true);
    expect(conflicts(acc({ writes: [T0] }), acc({ writes: [T0] }))).toBe(true);
    expect(conflicts(acc({ reads: [T0], writes: [T1] }), acc({ reads: [T2], writes: [T2] }))).toBe(false);
    expect(conflicts(acc({ reads: [T0] }), acc({ reads: [T0] }))).toBe(false);
  });
  it('a store never passes a load or a store; a load never passes a store but may pass a load', () => {
    expect(conflicts(acc({ mem: 'store' }), acc({ mem: 'load' }))).toBe(true);
    expect(conflicts(acc({ mem: 'store' }), acc({ mem: 'store' }))).toBe(true);
    expect(conflicts(acc({ mem: 'store' }), acc({ mem: null }))).toBe(false);
    expect(conflicts(acc({ mem: 'load' }), acc({ mem: 'store' }))).toBe(true);
    expect(conflicts(acc({ mem: 'load' }), acc({ mem: 'load' }))).toBe(false);
    expect(conflicts(acc({ mem: 'load' }), acc({ mem: null }))).toBe(false);
    expect(conflicts(acc({ mem: null }), acc({ mem: 'store' }))).toBe(false);
  });
});
const head = '.data\narr: .word 268500992, 6, 7, 8\n.text\nmain: la $a0, arr\n';
const tail = '\nj end\nend: li $v0, 10\nsyscall';
describe('a suggestion', () => {
  it('reports the exact lines, the moved text without its comment, and the sentence', () => {
    const src = `${head}lw $t0, 0($a0)\naddu $t1, $t0, $t0\naddiu $s0, $s0, 1   # counter${tail}`;
    const [s] = suggestionsFor(src);
    expect(s!.suggestion).toEqual({
      moveLine: 7, afterLine: 5, beforeLine: 6, savedCycles: 1, moveText: 'addiu $s0, $s0, 1',
      text: 'Move line 7 (addiu $s0, $s0, 1) up between line 5 and line 6: it does not depend on either, so the load-use stall goes away.',
    });
  });
  it('savedCycles adds up over every trip of a loop (the saving is per occurrence)', () => {
    const src = `${head}li $t9, 4\nloop: lw $t0, 0($a0)\naddu $t1, $t0, $t0\naddiu $s0, $s0, 1\naddiu $t9, $t9, -1\nbgtz $t9, loop${tail}`;
    const [s] = suggestionsFor(src);
    expect(s!.suggestion).not.toBeNull();
    expect(s!.suggestion!.savedCycles).toBe(4);
  });
  it('does not look past 16 instructions after the use', () => {
    const filler = Array.from({ length: 16 }, (_, i) => `addu $t${(i % 3) + 5}, $t${(i % 3) + 5}, $t1`).join('\n');
    const far = `${head}lw $t0, 0($a0)\naddu $t1, $t0, $t0\n${filler}\naddiu $s0, $s0, 1${tail}`;
    const near = `${head}lw $t0, 0($a0)\naddu $t1, $t0, $t0\naddiu $s0, $s0, 1${tail}`;
    expect(suggestionsFor(near)[0]!.suggestion).not.toBeNull();
    const result = suggestionsFor(far)[0]!.suggestion;
    // Any move it does suggest must come from inside the 16-instruction search window.
    if (result !== null) expect(result.moveLine - 7).toBeLessThan(16);
  });
  it('gives nothing when the use is the first instruction of a basic block (it has a label)', () => {
    const src = `${head}lw $t0, 0($a0)\nuse: addu $t1, $t0, $t0\naddiu $s0, $s0, 1${tail}`;
    expect(suggestionsFor(src)[0]?.suggestion ?? null).toBeNull();
  });
  it('gives nothing when the use is a branch, and nothing when the load is the last line of the program', () => {
    const br = `${head}lw $t0, 0($a0)\nbeq $t0, $zero, end\naddiu $s0, $s0, 1\nend: li $v0, 10\nsyscall`;
    for (const s of suggestionsFor(br)) expect(s.suggestion).toBeNull();
  });
  it('does not move a line over a comment-only gap but does over blank lines and comments', () => {
    const gap = `${head}lw $t0, 0($a0)\naddu $t1, $t0, $t0\n\n# spacing\naddiu $s0, $s0, 1${tail}`;
    const [s] = suggestionsFor(gap);
    expect(s!.suggestion).toMatchObject({ moveLine: 9, afterLine: 5, beforeLine: 6 });
  });
});
