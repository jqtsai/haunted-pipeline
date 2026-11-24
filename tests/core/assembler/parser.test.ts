import { describe, expect, it } from 'vitest';
import { parse, type InstrStatement } from '../../../src/core/assembler/parser';

const instrs = (src: string) => parse(src).statements.filter((s): s is InstrStatement => s.kind === 'instr');

describe('parser', () => {
  it('parses sections, labels, directives and instructions with line numbers', () => {
    const r = parse('.data\nnums: .word 1, 2, 3\n.text\nmain:\n  addi $t0, $zero, 5\n');
    expect(r.errors).toEqual([]);
    expect(r.statements.map((s) => [s.kind, s.line])).toEqual([
      ['directive', 1], ['label', 2], ['directive', 2], ['directive', 3], ['label', 4], ['instr', 5],
    ]);
  });

  it('accepts a label alone on a line and a label before an instruction', () => {
    const r = parse('loop:\nend: done: j loop');
    expect(r.errors).toEqual([]);
    expect(r.statements.map((s) => (s.kind === 'label' ? s.name : s.kind))).toEqual(['loop', 'end', 'done', 'instr']);
  });

  it('parses every operand form', () => {
    const [i] = instrs('lw $t0, 8($sp)');
    expect(i!.operands.map((o) => o.kind)).toEqual(['reg', 'mem']);
    expect(i!.operands[1]).toMatchObject({ kind: 'mem', base: 29, offset: { kind: 'imm', value: 8 } });

    const [j] = instrs('lw $t0, arr($t1)');
    expect(j!.operands[1]).toMatchObject({ kind: 'mem', base: 9, offset: { kind: 'label', name: 'arr' } });

    const [k] = instrs('sw $t0, ($a0)');
    expect(k!.operands[1]).toMatchObject({ kind: 'mem', base: 4, offset: null });

    const [l] = instrs('lw $t0, value');
    expect(l!.operands[1]).toMatchObject({ kind: 'label', name: 'value' });
  });

  it('accepts registers by name and number, and lower-cases mnemonics', () => {
    const [i] = instrs('ADD $8, $T1, $10');
    expect(i!.mnemonic).toBe('add');
    expect(i!.operands.map((o) => (o.kind === 'reg' ? o.reg : -1))).toEqual([8, 9, 10]);
  });

  it('accepts whitespace-separated operands as MARS does', () => {
    const [i] = instrs('add $t0 $t1 $t2');
    expect(i!.operands).toHaveLength(3);
  });

  it('records the statement text without label or comment', () => {
    const [i] = instrs('top: blt $t0, $t1, top   # loop');
    expect(i!.text).toBe('blt $t0, $t1, top');
  });

  it('handles CRLF input and a comment line containing # in a string', () => {
    const r = parse('.data\r\ns: .asciiz "#not a comment"\r\n# whole-line comment\r\n.text\r\nnop\r\n');
    expect(r.errors).toEqual([]);
    expect(r.statements.filter((s) => s.kind === 'instr')).toHaveLength(1);
    expect(r.statements.find((s) => s.kind === 'instr')!.line).toBe(5);
  });

  it('reports errors with line and column and continues with the next line', () => {
    const r = parse('add $t0, $t10, $t1\nnop\nlw $t0, 4($t0\n  ,x\nsub $t0, $t1,');
    expect(r.errors.map((e) => [e.line, e.column, e.message])).toEqual([
      [1, 10, 'Unknown register "$t10"'],
      [3, 14, 'Expected ")" after "$t0"'], // column right after "$t0" (columns 11-13)
      [4, 3, 'Expected a label, directive or instruction, found ","'],
      [5, 13, 'Expected an operand after ","'],
    ]);
    expect(instrs('add $t0, $t10, $t1\nnop').map((i) => i.mnemonic)).toEqual(['nop']);
  });

  it('keeps labels from a line that has an error, to avoid cascading undefined-label errors', () => {
    const r = parse('loop: add $t0, $bad, $t1');
    expect(r.errors).toHaveLength(1);
    expect(r.statements).toEqual([{ kind: 'label', name: 'loop', line: 1, column: 1 }]);
  });

  it('rejects label names that start with a dot', () => {
    expect(parse('.foo: nop').errors[0]).toMatchObject({ line: 1, column: 1 });
  });

  it('accepts empty input', () => {
    expect(parse('')).toMatchObject({ statements: [], errors: [], sourceLines: [''] });
  });
});
