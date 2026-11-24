// v2 R5: exorcism coach, hand-written cases.
import { describe, expect, it } from 'vitest';
import { moveLineAfter, suggestionsFor } from '../../helpers/coach';

const head = '.data\narr: .word 268500992, 6, 7, 8\n.text\nmain: la $a0, arr\n';
const tail = '\nj end\nend: li $v0, 10\nsyscall';
const only = (body: string) => suggestionsFor(head + body + tail);

describe('suggestExorcism', () => {
  it('moves an independent instruction between the load and its use', () => {
    const src = head + 'lw $t0, 0($a0)\naddu $t1, $t0, $t0\naddiu $s0, $s0, 1' + tail;
    const [s] = suggestionsFor(src);
    expect(s!.suggestion).toMatchObject({ moveLine: 7, afterLine: 5, beforeLine: 6, moveText: 'addiu $s0, $s0, 1' });
    expect(s!.suggestion!.text).toContain('line 7');
    expect(s!.suggestion!.text.endsWith('.')).toBe(true);
    expect(moveLineAfter(src, 7, 5).split('\n').slice(4, 7)).toEqual(['lw $t0, 0($a0)', 'addiu $s0, $s0, 1', 'addu $t1, $t0, $t0']);
  });
  it('picks the nearest qualifying line and skips dependent ones', () => {
    const [s] = only('lw $t0, 0($a0)\naddu $t1, $t0, $t0\naddu $t2, $t1, $t1\naddiu $s0, $s0, 1');
    expect(s!.suggestion!.moveLine).toBe(8);
  });
  it('gives nothing when every later instruction depends on the use or the load', () => {
    expect(only('lw $t0, 0($a0)\naddu $t1, $t0, $t0\naddu $t2, $t1, $t1')[0]!.suggestion).toBeNull();
    expect(only('lw $t0, 0($a0)\naddu $t1, $t0, $t0\naddu $t2, $t0, $t0')[0]!.suggestion).toBeNull();
  });
  it('does not move an instruction that writes what the use reads, or reads what the use writes', () => {
    expect(only('lw $t0, 0($a0)\naddu $t1, $t0, $t5\naddiu $t5, $t5, 1')[0]!.suggestion).toBeNull();
    expect(only('lw $t0, 0($a0)\naddu $t1, $t0, $t5\naddu $t6, $t1, $t5')[0]!.suggestion).toBeNull();
  });
  it('does not move a branch, a jump or a syscall', () => {
    expect(only('lw $t0, 0($a0)\naddu $t1, $t0, $t0\nbeq $s0, $s1, next\nnext: nop')[0]!.suggestion).toBeNull();
    expect(only('lw $t0, 0($a0)\naddu $t1, $t0, $t0\nsyscall')[0]!.suggestion).toBeNull();
  });
  it('does not cross a label (the label starts another basic block)', () => {
    expect(only('lw $t0, 0($a0)\naddu $t1, $t0, $t0\nhere: addiu $s0, $s0, 1')[0]!.suggestion).toBeNull();
    expect(only('lw $t0, 0($a0)\nhere: addu $t1, $t0, $t0\naddiu $s0, $s0, 1')[0]!.suggestion).toBeNull();
  });
  it('keeps stores and loads in order (no alias analysis)', () => {
    expect(only('lw $t0, 0($a0)\nlw $t1, 0($t0)\nsw $s0, 8($a0)')[0]!.suggestion).toBeNull();
    expect(only('lw $t0, 0($a0)\nsw $t0, 4($a0)\nlw $s0, 8($a0)')[0]!.suggestion).toBeNull();
  });
  it('may move a load over a load', () => {
    const r = only('lw $t0, 0($a0)\naddu $t1, $t0, $t0\nlw $s0, 8($a0)\naddu $s1, $s0, $s0');
    expect(r[0]!.suggestion).toMatchObject({ moveLine: 7 });
  });
  it('does not split a pseudo-instruction: a two-instruction line is never the moved line', () => {
    const [s] = only('lw $t0, 0($a0)\naddu $t1, $t0, $t0\nli $s0, 100000\naddiu $s1, $s1, 1');
    expect(s!.suggestion!.moveLine).toBe(8);
  });
  it('does not suggest a move that only shifts the stall to the next instruction', () => {
    // Before: L, U(load), X, Y(uses U): 1 stall (U on L). After: L, X, U, Y: 1 stall (Y on U).
    expect(only('lw $t0, 0($a0)\nlw $t1, 0($t0)\naddiu $s0, $s0, 1\naddu $s2, $t1, $t1')[0]!.suggestion).toBeNull();
  });
  it('gives nothing with forwarding off', () => {
    const r = suggestionsFor(head + 'lw $t0, 0($a0)\naddu $t1, $t0, $t0\naddiu $s0, $s0, 1' + tail, { forwarding: false, branchResolution: 'ID' });
    expect(r.every((x) => x.suggestion === null)).toBe(true);
  });
});
