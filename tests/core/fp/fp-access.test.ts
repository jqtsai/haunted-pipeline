// Operand widths and register access of every coprocessor 1 instruction, written out by hand (v4 R7:
// mutation testing showed these tables were only checked indirectly). mips-subset.md, Coprocessor 1:
// "a double is an even/odd pair"; "FP registers and the flag are tracked as registers for hazards
// (ids 34..65 and 66)".
import { describe, expect, it } from 'vitest';
import { fpAccess, fpMemRole } from '../../../src/core/fpAccess';
import { FCC, fpOperandWidths, fpReg, type Instr, type Op } from '../../../src/core/isa';

const WIDTHS: [Op, ReturnType<typeof fpOperandWidths>][] = [
  ['lwc1', { ft: 's' }], ['swc1', { ft: 's' }], ['ldc1', { ft: 'd' }], ['sdc1', { ft: 'd' }],
  ['mtc1', { fs: 's' }], ['mfc1', { fs: 's' }],
  ['cvt.s.d', { fd: 's', fs: 'd' }], ['cvt.s.w', { fd: 's', fs: 'w' }], ['cvt.d.s', { fd: 'd', fs: 's' }], ['cvt.d.w', { fd: 'd', fs: 'w' }],
  ...(['cvt', 'trunc', 'round', 'ceil', 'floor'] as const).flatMap((o): [Op, ReturnType<typeof fpOperandWidths>][] => [
    [`${o}.w.s` as Op, { fd: 'w', fs: 's' }], [`${o}.w.d` as Op, { fd: 'w', fs: 'd' }]]),
  ...(['add', 'sub', 'mul', 'div'] as const).flatMap((o): [Op, ReturnType<typeof fpOperandWidths>][] => [
    [`${o}.s` as Op, { fd: 's', fs: 's', ft: 's' }], [`${o}.d` as Op, { fd: 'd', fs: 'd', ft: 'd' }]]),
  ...(['abs', 'neg', 'mov', 'sqrt'] as const).flatMap((o): [Op, ReturnType<typeof fpOperandWidths>][] => [
    [`${o}.s` as Op, { fd: 's', fs: 's' }], [`${o}.d` as Op, { fd: 'd', fs: 'd' }]]),
  ...(['eq', 'lt', 'le'] as const).flatMap((c): [Op, ReturnType<typeof fpOperandWidths>][] => [
    [`c.${c}.s` as Op, { fs: 's', ft: 's' }], [`c.${c}.d` as Op, { fs: 'd', ft: 'd' }]]),
  ['bc1t', {}], ['bc1f', {}], ['add', {}], ['lw', {}], ['syscall', {}],
];
const I = (op: Op, f: Partial<Instr> = {}): Instr => ({ op, pc: 0, line: 1, ...f });
const F = fpReg;

describe('coprocessor 1 tables', () => {
  it.each(WIDTHS)('%s operand widths', (op, want) => {
    expect(fpOperandWidths(op)).toEqual(want);
  });
  it.each([
    [I('lwc1', { ft: 3, rs: 8 }), [8], [F(3)]],
    [I('ldc1', { ft: 4, rs: 8 }), [8], [F(4), F(5)]],
    [I('swc1', { ft: 3, rs: 8 }), [8, F(3)], []],
    [I('sdc1', { ft: 4, rs: 8 }), [8, F(4), F(5)], []],
    [I('mtc1', { rt: 9, fs: 7 }), [9], [F(7)]],
    [I('mfc1', { rt: 9, fs: 7 }), [F(7)], [9]],
    [I('mtc1', { rt: 0, fs: 7 }), [], [F(7)]],
    [I('bc1t', {}), [FCC], []], [I('bc1f', {}), [FCC], []],
    [I('c.lt.d', { fs: 2, ft: 4 }), [F(2), F(3), F(4), F(5)], [FCC]],
    [I('c.eq.s', { fs: 1, ft: 6 }), [F(1), F(6)], [FCC]],
    [I('add.d', { fd: 0, fs: 2, ft: 4 }), [F(2), F(3), F(4), F(5)], [F(0), F(1)]],
    [I('add.s', { fd: 0, fs: 1, ft: 1 }), [F(1)], [F(0)]],
    [I('mov.d', { fd: 6, fs: 2 }), [F(2), F(3)], [F(6), F(7)]],
    [I('cvt.s.d', { fd: 1, fs: 2 }), [F(2), F(3)], [F(1)]],
    [I('cvt.d.w', { fd: 2, fs: 5 }), [F(5)], [F(2), F(3)]],
    [I('cvt.w.s', { fd: 5, fs: 1 }), [F(1)], [F(5)]],
  ] as [Instr, number[], number[]][])('%o reads and writes', (instr, reads, writes) => {
    expect(fpAccess(instr)).toEqual({ reads, writes });
  });
  it('memory roles', () => {
    expect((['lwc1', 'ldc1', 'swc1', 'sdc1', 'add.d', 'mtc1', 'bc1t'] as Op[]).map(fpMemRole)).toEqual(['load', 'load', 'store', 'store', null, null, null]);
  });
});
