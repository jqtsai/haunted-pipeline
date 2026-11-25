import { describe, expect, it } from 'vitest';
import { assemble, DATA_BASE, TEXT_BASE, type Program } from '../../../src/core/assembler';

function ok(src: string): Program {
  const r = assemble(src);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.program;
}

function errs(src: string): [number, number, string][] {
  const r = assemble(src);
  if (r.ok) throw new Error('expected errors');
  return r.errors.map((e) => [e.line, e.column, e.message]);
}

describe('R3.2: one test per error type, with exact line, column and message', () => {
  it('unknown mnemonic', () => {
    expect(errs('.text\n  addd $t0, $t1, $t2')).toEqual([[2, 3, 'Unknown instruction "addd"']]);
  });
  it('unknown register', () => {
    expect(errs('add $t0, $t1, $t8x')).toEqual([[1, 15, 'Unknown register "$t8x"']]);
  });
  it('wrong operand count', () => {
    expect(errs('nop\naddi $t0, $t1')).toEqual([[2, 1, 'addi expects 3 operands, found 2']]);
  });
  it('operand of the wrong kind', () => {
    expect(errs('lw $t0, $t1')).toEqual([[1, 9, 'The second operand of lw must be a memory address such as 4($sp) or a label']]);
  });
  it('immediate out of range', () => {
    expect(errs('andi $t0, $t0, 0x10000')).toEqual([[1, 16, 'Immediate 0x10000 does not fit in 16 bits (unsigned range 0 to 65535)']]);
  });
  it('undefined label', () => {
    expect(errs('main:\n  j mian')).toEqual([[2, 5, 'Undefined label "mian"']]);
  });
  it('duplicate label', () => {
    expect(errs('loop: nop\n\nloop: nop')).toEqual([[3, 1, 'Duplicate label "loop" (first defined on line 1)']]);
    expect(errs('.data\nx: .word 1\n.text\nx: nop')).toEqual([[4, 1, 'Duplicate label "x" (first defined on line 2)']]);
  });
  it('unknown directive', () => {
    expect(errs('.data\n  .dword 1')).toEqual([[2, 3, 'Unknown directive ".dword"']]);
  });
  it('malformed string literal', () => {
    expect(errs('.data\nm: .asciiz "oops\\q"')).toEqual([[2, 12, 'Unknown escape sequence "\\q"']]);
  });
  it('instruction outside .text', () => {
    expect(errs('.data\n  li $v0, 10')).toEqual([[2, 3, 'Instruction "li" is outside .text']]);
  });
});

describe('R3.5: errors inside pseudo-instructions report the pseudo line', () => {
  it('undefined label in an expanded branch, la and bare-label lw', () => {
    expect(errs('nop\nblt $t0, 5, nowhere\nla $a0, msgg\nlw $t0, cnt')).toEqual([
      [2, 13, 'Undefined label "nowhere"'],
      [3, 9, 'Undefined label "msgg"'],
      [4, 9, 'Undefined label "cnt"'],
    ]);
  });
});

describe('R3.3: several errors, in source order, capped at 50', () => {
  it('reports independent errors from different passes in source order', () => {
    const src = 'add $t0\n.data\n.foo 1\n.text\nfoo $t0\nj nowhere\nx: nop\nx: nop';
    expect(errs(src).map((e) => e[0])).toEqual([1, 3, 5, 6, 8]);
  });
  it('caps at 50', () => {
    expect(errs('j nowhere\n'.repeat(120))).toHaveLength(50);
  });
});

describe('addresses, labels and entry point', () => {
  it('assigns consecutive addresses after expansion and resolves forward references', () => {
    const p = ok('main:\n  li $t0, 0x12345678\n  b end\n  nop\nend:\n  li $v0, 10\n  syscall');
    expect(p.text.map((i) => [i.op, i.pc, i.line])).toEqual([
      ['lui', TEXT_BASE, 2], ['ori', TEXT_BASE + 4, 2], ['bgez', TEXT_BASE + 8, 3],
      ['sll', TEXT_BASE + 12, 4], ['addiu', TEXT_BASE + 16, 6], ['syscall', TEXT_BASE + 20, 7],
    ]);
    expect(p.labels.get('end')).toBe(TEXT_BASE + 16);
    // bgez $zero (MARS's `b`) at +8: target = (pc + 4) + offset * 4 = +16, so offset = 1
    expect(p.text[2]!.imm).toBe(1);
  });

  it('encodes backward branches with a negative offset', () => {
    const p = ok('loop: addi $t0, $t0, 1\n  bne $t0, $t1, loop');
    expect(p.text[1]!.imm).toBe(-2);
  });

  it('sets j/jal targets to the absolute address', () => {
    const p = ok('j f\nnop\nf: jal f');
    expect(p.text[0]!.target).toBe(TEXT_BASE + 8);
    expect(p.text[2]!.target).toBe(TEXT_BASE + 8);
  });

  it('fills la with plain halves and label loads with adjusted halves', () => {
    const p = ok('.data\npad: .space 0x8000\nv: .word 7\n.text\nla $a0, v\nlw $t0, v\nsw $t0, v($t1)');
    const v = DATA_BASE + 0x8000;
    expect(p.labels.get('v')).toBe(v);
    const [lui1, ori, lui2, lw, lui3, addu, sw] = p.text;
    expect([lui1!.imm, ori!.imm]).toEqual([0x1001, 0x8000]);
    expect([lui2!.imm, lw!.imm, lw!.rs]).toEqual([0x1002, -0x8000, 1]);
    expect([lui3!.imm, addu!.op, sw!.imm]).toEqual([0x1002, 'addu', -0x8000]);
  });

  it('marks expanded instructions with the pseudo text', () => {
    const p = ok('  bge $a0, $a1, L   # x\nL: nop');
    expect(p.text.map((i) => i.fromPseudo)).toEqual(['bge $a0, $a1, L', 'bge $a0, $a1, L', 'nop']);
  });

  it('enters at main when defined, else at the first .text instruction', () => {
    expect(ok('helper: nop\nmain: nop').entry).toBe(TEXT_BASE + 4);
    expect(ok('start: nop\nnop').entry).toBe(TEXT_BASE);
    expect(ok('.data\nmain: .word 1\n.text\nnop').entry).toBe(TEXT_BASE);
  });

  it('stores text-label addresses for .word label', () => {
    const p = ok('.data\ntable: .word handler\n.text\nnop\nhandler: nop');
    expect([...p.data.bytes]).toEqual([0x04, 0x00, 0x40, 0x00]);
  });

  it('reports branches that are too far away', () => {
    const r = errs(`beq $t0, $t1, far\n${'nop\n'.repeat(40000)}far: nop`);
    expect(r).toEqual([[1, 15, 'Branch target "far" is too far away (40000 instructions)']]);
  });

  it('reports branches and jumps to unaligned data labels', () => {
    expect(errs('.data\n.byte 1\nb1: .byte 2\n.text\nbeq $t0, $t0, b1')).toEqual([[5, 15, 'Branch target "b1" is not word-aligned']]);
    expect(errs('.data\n.byte 1\nb1: .byte 2\n.text\nj b1')).toEqual([[5, 3, 'Jump target "b1" is not word-aligned']]);
  });

  it('assembles an empty program', () => {
    const p = ok('');
    expect(p.text).toEqual([]);
    expect(p.entry).toBe(TEXT_BASE);
  });
});
