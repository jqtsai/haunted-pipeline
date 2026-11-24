// v2 R3: floating point gets one clear error per line.
import { describe, expect, it } from 'vitest';
import { assemble } from '../../../src/core/assembler';
import { FP_MESSAGE } from '../../../src/core/assembler/fp';

const errorsOf = (src: string) => {
  const r = assemble(src);
  return r.ok ? [] : r.errors;
};

describe('floating point', () => {
  it('reports l.d once, at the mnemonic, not "Unknown register"', () => {
    expect(errorsOf('.text\nmain: l.d $f2, 0($t0)')).toEqual([{ line: 2, column: 7, message: FP_MESSAGE }]);
  });
  it('reports an FP register used with a normal mnemonic at the register', () => {
    expect(errorsOf('mtc1 $t0, $f12')).toEqual([{ line: 1, column: 1, message: FP_MESSAGE }]);
    expect(errorsOf('addu $f1, $t0, $t1')).toEqual([{ line: 1, column: 6, message: FP_MESSAGE }]);
  });
  it.each(['l.d $f0, 0($t0)', 's.d $f0, 0($t0)', 'l.s $f0, 0($t0)', 's.s $f0, 0($t0)', 'add.d $f0, $f2, $f4',
    'mul.d $f0, $f2, $f4', 'mov.d $f0, $f2', 'sub.s $f0, $f2, $f4', 'div.d $f0, $f2, $f4', 'lwc1 $f0, 0($t0)',
    'cvt.d.w $f0, $f2', 'c.eq.d $f0, $f2', 'bc1t done', 'li.s $f0, 1.5', 'mfc1 $t0, $f0'])('%s', (line) => {
    const e = errorsOf(`.text\nmain: nop\n${line}`);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ line: 3, message: FP_MESSAGE });
  });
  it('reports one error per FP line and keeps other lines independent', () => {
    const e = errorsOf('l.d $f0, 0($t0)\nadd.d $f2, $f0, $f0\nfoo $t0');
    expect(e.map((x) => [x.line, x.message])).toEqual([[1, FP_MESSAGE], [2, FP_MESSAGE], [3, 'Unknown instruction "foo"']]);
  });
  it('does not treat $fp or normal code as floating point', () => {
    expect(errorsOf('addu $fp, $sp, $zero\nmove $t0, $fp\nlw $t0, 4($fp)')).toEqual([]);
  });
  it('still reports an unknown register that merely starts with f', () => {
    expect(errorsOf('move $t0, $f32')[0]!.message).toBe('Unknown register "$f32"');
  });
});
