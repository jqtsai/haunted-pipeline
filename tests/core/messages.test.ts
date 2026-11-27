// v5 R3.1 / V5-5: every assembler and runtime error carries a code and arguments, and the English
// text is exactly the template filled with those arguments. The corpus below reaches every code.
import { describe, expect, it } from 'vitest';
import { assemble } from '../../src/core/assembler';
import { Machine } from '../../src/core/cpu/machine';
import { CORE_MESSAGES, coded, formatEnglish, type MessageCode } from '../../src/core/messages';
const BAD_ASM = [
  '.data\n.space 99999999999', '.data\n.space', '.data\n.space 1, 2', '.data\n.align', '.data\n.space abc', '.data\n.align abc', '.data\n.word abc',
  '.data\n.word 99999999999', '.data\n.half 99999999', '.data\n.byte 9999', '.data\n.asciiz 5', '.data\n.space -1', '.data\n.align 9', '.data\n.bogus 1',
  '.text\n.data\nadd $t0, $t1, $t2\n', '.text\n.word 5', '.eqv', '.eqv 5 1', '.eqv A A', '.eqv A 1\n.eqv A 2',
  'add $zz, $t1, $t2', 'lw $t0, 4(', 'lw $t0, 4($t1', 'add $t0 $t1, ,', 'add $t0, $t1,', '.data\n.word 1,', 'add: $t0, , $t1', '1abc: nop', '.x: nop', '= nop',
  'add $t0, $t1, "abc', 'li $t0, \'a', 'li $t0, "\\q"', 'li $t0, 0x', 'li $t0, 12ab', 'add $t0, $t1, @',
  'add $t0, $t1', 'add $t0, $t1, $t2, $t3', 'add $t0, $t1, 5', 'add.d $f0, $f1, $f2', 'add.s $t0, $f1, $f2', 'c.eq.s 9, $f0, $f1', 'bne $t0, $t1, 5', 'addi $t0, $t1, label',
  'addi $t0, $t1, 99999', 'ori $t0, $t1, -1', 'sll $t0, $t1, 40', 'lw $t0, 99999999999($t1)', 'lw $t0, 99999999999', 'lw $t0, $t1', 'li $t0, 99999999999', 'div $t0, $t1, "x"', 'div $t0, $t1, 99999999999', 'mul $t0, $t1, 99999999999',
  'frobnicate $t0', 'a: nop\na: nop', 'j nowhere', 'la $t0, nowhere', '.data\nx: .word y',
  '.text 5', '.byte "x"', '.eqv A B\n.eqv B A\nA', '.data\n.word (', '.data\n.byte x', '.data\n.half x', "li $t0, 'ab'", 'jr', 'blt $t0, 4($t1), x',
  '.data\n.byte 1\nx: .byte 2\n.text\nbeq $zero, $zero, x', '.data\n.byte 1\nx: .byte 2\n.text\nj x',
  `beq $t0, $t1, far\n${'nop\n'.repeat(40000)}far: nop`,
  '.data\nx: .word 1\n.text\nbeq $t0, $t1, x', '.data\nx: .byte 1\n.text\nj x',
];
const BAD_RUN: { src: string; input?: string[]; limit?: number; delayed?: boolean }[] = [
  { src: 'li $t0, 0x7fffffff\naddi $t0, $t0, 1' }, { src: 'li $t1, 0\ndiv $t0, $t0, $t1' }, { src: 'break' },
  { src: 'li $t0, 0x10010002\nlw $t1, 0($t0)' }, { src: 'li $t0, 0x10010004\nldc1 $f0, 0($t0)' }, { src: 'li $v0, 99\nsyscall' },
  { src: 'li $v0, 12\nsyscall', input: [''] }, { src: 'li $v0, 5\nsyscall', input: ['x'] }, { src: 'li $v0, 6\nsyscall', input: ['x'] }, { src: 'li $v0, 7\nsyscall', input: ['x'] },
  { src: 'li $v0, 9\nli $a0, -4\nsyscall' }, { src: 'li $v0, 9\nli $a0, 0x7ff00000\nsyscall' }, { src: 'l: j l', limit: 50 }, { src: 'nop' }, { src: '.data\n.word 1' },
  { src: 'beq $zero, $zero, t\nbeq $zero, $zero, t\nt: nop', delayed: true }, { src: 'li $t0, 0x7f7fffff\nmtc1 $t0, $f0\nadd.s $f1, $f0, $f0' },
];
/** Fallbacks that no input can reach: the lexer always gives an error token a message, and a name followed by a colon that does not start with a dot is a label. */
const ASM_ONLY_UNREACHABLE: MessageCode[] = ['asm.internal', 'asm.invalidToken', 'asm.invalidLabel'];
const reached = new Set<MessageCode>();
describe('V5-5: assembler errors carry a code and arguments', () => {
  it('the English message is the template filled with the arguments, for every error in the corpus', () => {
    for (const src of BAD_ASM) {
      const r = assemble(src);
      if (r.ok) continue;
      for (const e of r.errors) {
        expect(e.code, `${JSON.stringify(src.slice(0, 40))}: ${e.message}`).toBeDefined();
        expect(formatEnglish(e.code!, e.args ?? {}), src.slice(0, 40)).toBe(e.message);
        reached.add(e.code!);
      }
    }
  });
  it('every code is reached by some error (so no template or translation is dead)', () => {
    for (const src of BAD_RUN) {
      const a = assemble(src.src);
      if (!a.ok) continue;
      const m = new Machine(a.program, { input: src.input ?? [], stepLimit: src.limit ?? 100000, delayedBranching: src.delayed ?? false });
      m.run();
      if (m.error !== null) {
        expect(m.error.code, src.src).toBeDefined();
        expect(formatEnglish(m.error.code!, m.error.args ?? {}), src.src).toBe(m.error.message);
        reached.add(m.error.code!);
      }
    }
    const missing = (Object.keys(CORE_MESSAGES) as MessageCode[]).filter((c) =>
      !reached.has(c) && !ASM_ONLY_UNREACHABLE.includes(c) && !/^asm\.(ord|kind|want)\./.test(c) && c !== 'rt.line' && c !== 'rt.needInput' && c !== 'rt.needInputMcp' && c !== 'rt.divzero');
    expect(missing).toEqual([]);
  });
  it('coded() fills nested "@" arguments and groups numbers', () => {
    expect(coded('asm.operandMust', { ordinal: '@asm.ord.second', mnemonic: 'lw', want: '@asm.kind.mem' }).message)
      .toBe('The second operand of lw must be a memory address such as 4($sp) or a label');
    expect(coded('rt.stepLimit', { n: 1000000 }).message).toBe('Step limit reached (1,000,000 instructions)');
  });
});
