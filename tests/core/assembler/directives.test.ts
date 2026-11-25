import { describe, expect, it } from 'vitest';
import { assemble, DATA_BASE, type Program } from '../../../src/core/assembler';

function ok(src: string): Program {
  const r = assemble(src);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.program;
}

function errorsOf(src: string) {
  const r = assemble(src);
  if (r.ok) throw new Error('expected errors');
  return r.errors.map((e) => [e.line, e.column, e.message]);
}

const bytes = (p: Program) => [...p.data.bytes];

describe('data directives', () => {
  it('.word stores values little-endian', () => {
    const p = ok('.data\nw: .word 1, -1, 0x12345678, 0xffffffff');
    expect(bytes(p)).toEqual([1, 0, 0, 0, 255, 255, 255, 255, 0x78, 0x56, 0x34, 0x12, 255, 255, 255, 255]);
    expect(p.labels.get('w')).toBe(DATA_BASE);
  });

  it('.byte stores bytes, accepting -128..255', () => {
    expect(bytes(ok('.data\n.byte 1, -1, 255, -128, \'A\''))).toEqual([1, 255, 255, 128, 65]);
  });

  it('.asciiz adds a NUL; .ascii does not', () => {
    expect(bytes(ok('.data\n.asciiz "hi"'))).toEqual([104, 105, 0]);
    expect(bytes(ok('.data\n.ascii "hi"'))).toEqual([104, 105]);
    expect(bytes(ok('.data\n.asciiz "a", "b"'))).toEqual([97, 0, 98, 0]);
  });

  it('decodes escapes in strings', () => {
    expect(bytes(ok('.data\n.asciiz "a\\nb\\t\\"\\\\"'))).toEqual([97, 10, 98, 9, 34, 92, 0]);
  });

  it('.space reserves zero bytes', () => {
    expect(bytes(ok('.data\n.byte 7\n.space 3\n.byte 8'))).toEqual([7, 0, 0, 0, 8]);
  });

  it('.word aligns to 4 automatically and moves a label that is directly before it', () => {
    const p = ok('.data\nc: .byte 1\nw:\n.word 5');
    expect(p.labels.get('c')).toBe(DATA_BASE);
    expect(p.labels.get('w')).toBe(DATA_BASE + 4);
    expect(bytes(p)).toEqual([1, 0, 0, 0, 5, 0, 0, 0]);
  });

  it('.align n pads to 2^n and .align 0 disables auto-alignment until the next .data (MARS)', () => {
    expect(ok('.data\n.byte 1\n.align 3\nd: .byte 2').labels.get('d')).toBe(DATA_BASE + 8);
    expect(ok('.data\n.byte 1\n.align 1\nh: .byte 2').labels.get('h')).toBe(DATA_BASE + 2);
    const p = ok('.data\n.byte 1\n.align 0\nu: .word 9\nv: .word 9');
    expect(p.labels.get('u')).toBe(DATA_BASE + 1);
    expect(p.labels.get('v')).toBe(DATA_BASE + 5); // MARS 4.5 puts v at +5 too
    const q = ok('.data\n.byte 1\n.align 0\n.text\nnop\n.data\nx: .byte 1\ny: .word 2');
    expect(q.labels.get('y')).toBe(DATA_BASE + 4); // a new .data turns it back on
  });

  it('a label with .align 2 and .space, as course programs write arrays', () => {
    const p = ok('.data\nmsg: .asciiz "abc"\n.align 2\narr: .space 40\nn: .word 0');
    expect(p.labels.get('arr')).toBe(DATA_BASE + 4);
    expect(p.labels.get('n')).toBe(DATA_BASE + 44);
  });

  it('.word label stores the address of a data label, including forward references', () => {
    const p = ok('.data\nptr: .word target\ntarget: .word 1');
    expect(bytes(p).slice(0, 4)).toEqual([4, 0, 0x01, 0x10]);
  });

  it('accepts .globl anywhere and starts in .text', () => {
    expect(assemble('.globl main\n.text\n.globl main\n.data\n.globl x\n').ok).toBe(true);
  });

  it('reports a malformed string literal with its column', () => {
    expect(errorsOf('.data\ns: .asciiz "abc')).toEqual([[2, 12, 'Unterminated string literal']]);
    expect(errorsOf('.data\n.asciiz abc')).toEqual([[2, 9, '.asciiz expects a string in double quotes, found "abc"']]);
  });

  it('reports unknown directives, wrong argument counts and out-of-range values', () => {
    expect(errorsOf('.data\n.foo 3')).toEqual([[2, 1, 'Unknown directive ".foo"']]);
    expect(errorsOf('.data\n.word')).toEqual([[2, 1, '.word expects at least 1 argument, found 0']]);
    expect(errorsOf('.data\n.space 1, 2')).toEqual([[2, 11, '.space expects 1 argument, found 2']]);
    expect(errorsOf('.data\n.byte 256')).toEqual([[2, 7, 'Value 256 does not fit in a byte']]);
    expect(errorsOf('.data\n.word 0x100000000')).toEqual([[2, 7, 'Value 0x100000000 does not fit in 32 bits']]);
    expect(errorsOf('.data\n.align 4')).toEqual([[2, 8, '.align amount must be 0, 1, 2 or 3, found 4']]);
    expect(errorsOf('.data\n.space -1')).toEqual([[2, 8, '.space size must be a non-negative integer, found -1']]);
    expect(errorsOf('.data\n.word nowhere')).toEqual([[2, 7, 'Undefined label "nowhere"']]);
  });

  it('reports data directives in .text and instructions in .data', () => {
    expect(errorsOf('.text\n.word 1')).toEqual([[2, 1, '.word is only allowed in .data']]);
    expect(errorsOf('.data\nadd $t0, $t1, $t2')).toEqual([[2, 1, 'Instruction "add" is outside .text']]);
  });

  it('rejects a data segment that is too large instead of running out of memory', () => {
    expect(errorsOf('.data\n.space 999999999')[0]![2]).toMatch(/Data segment is larger than/);
  });

  it('keeps going after an error and reports later errors too', () => {
    expect(errorsOf('.data\n.byte 300\n.word 1\n.foo 2').map((e) => e[0])).toEqual([2, 4]);
  });
});
