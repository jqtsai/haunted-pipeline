// Coprocessor 1 instructions (v4): register access and execution.
//
// mips-subset.md, "Real instructions", Coprocessor 1 (see isa.ts for the op list), and
// "Pipeline timing model": FP registers and the flag are tracked as registers for hazards (ids 34..65
// and 66); a double reads and writes both registers of its pair. ldc1/sdc1 need an 8-byte aligned
// address. Arithmetic follows MARS 4.5 (fpu.ts).
import type { Instr } from '../isa';
export { fpAccess } from '../fpAccess';
import { Fault } from './errors';
import * as fpu from './fpu';
import type { FpRegisters } from './fpregs';
import type { Memory } from './memory';
import type { Registers } from './registers';

export interface FpContext {
  regs: Registers;
  fp: FpRegisters;
  mem: Memory;
}
export interface FpOutcome {
  taken: boolean;
  stored: { addr: number; size: number } | null;
}
const hex = (a: number): string => `0x${(a >>> 0).toString(16).padStart(8, '0')}`;

/** Executes one FP instruction. Throws a Fault before changing any state. */
export function executeFp(i: Instr, s: FpContext): FpOutcome {
  const { fp, mem, regs } = s;
  const addr = (): number => (regs.get(i.rs ?? 0) + (i.imm ?? 0)) >>> 0;
  const dword = (a: number): void => {
    if (a % 8 !== 0) throw new Fault('alignment', `Unaligned doubleword access at address ${hex(a)} (ldc1/sdc1 need a multiple of 8)`);
  };
  const S = (n: number | undefined): number => fp.get(n!);
  const D = (n: number | undefined): fpu.Pair => fp.getPair(n!);
  const setD = (p: fpu.Pair): void => fp.setPair(i.fd!, p.lo, p.hi);
  const none: FpOutcome = { taken: false, stored: null };
  const op = i.op;
  switch (op) {
    case 'lwc1': fp.set(i.ft!, mem.readWord(addr())); return none;
    case 'ldc1': {
      const a = addr();
      dword(a);
      fp.setPair(i.ft!, mem.readWord(a), mem.readWord(a + 4));
      return none;
    }
    case 'swc1': {
      const a = addr();
      mem.writeWord(a, fp.get(i.ft!));
      return { taken: false, stored: { addr: a, size: 4 } };
    }
    case 'sdc1': {
      const a = addr();
      dword(a);
      const p = fp.getPair(i.ft!);
      mem.writeWord(a, p.lo);
      mem.writeWord(a + 4, p.hi);
      return { taken: false, stored: { addr: a, size: 8 } };
    }
    case 'mtc1': fp.set(i.fs!, regs.get(i.rt!)); return none;
    case 'mfc1': regs.set(i.rt!, fp.get(i.fs!)); return none;
    case 'bc1t': return { taken: fp.flag(i.cc ?? 0), stored: null };
    case 'bc1f': return { taken: !fp.flag(i.cc ?? 0), stored: null };
    case 'add.s': {
      const r = fpu.single('add', S(i.fs), S(i.ft));
      // MARS: add.s (only add.s) reports an infinite result as an arithmetic overflow.
      if (!Number.isFinite(fpu.bitsToSingle(r)) && !Number.isNaN(fpu.bitsToSingle(r))) throw new Fault('overflow', 'Arithmetic overflow in add.s (the result is infinite)');
      fp.set(i.fd!, r);
      return none;
    }
    case 'sub.s': fp.set(i.fd!, fpu.single('sub', S(i.fs), S(i.ft))); return none;
    case 'mul.s': fp.set(i.fd!, fpu.single('mul', S(i.fs), S(i.ft))); return none;
    case 'div.s': fp.set(i.fd!, fpu.single('div', S(i.fs), S(i.ft))); return none;
    case 'add.d': setD(fpu.double('add', D(i.fs), D(i.ft))); return none;
    case 'sub.d': setD(fpu.double('sub', D(i.fs), D(i.ft))); return none;
    case 'mul.d': setD(fpu.double('mul', D(i.fs), D(i.ft))); return none;
    case 'div.d': setD(fpu.double('div', D(i.fs), D(i.ft))); return none;
    case 'sqrt.s': fp.set(i.fd!, fpu.sqrtSingle(S(i.fs))); return none;
    case 'sqrt.d': setD(fpu.sqrtDouble(D(i.fs))); return none;
    case 'abs.s': fp.set(i.fd!, fpu.absBits(S(i.fs))); return none;
    case 'neg.s': fp.set(i.fd!, fpu.negBits(S(i.fs))); return none;
    case 'mov.s': fp.set(i.fd!, S(i.fs)); return none;
    case 'abs.d': { const p = D(i.fs); setD({ lo: p.lo, hi: fpu.absBits(p.hi) }); return none; }
    case 'neg.d': { const p = D(i.fs); setD({ lo: p.lo, hi: fpu.negBits(p.hi) }); return none; }
    case 'mov.d': setD(D(i.fs)); return none;
    case 'cvt.s.d': fp.set(i.fd!, fpu.singleToBits(Math.fround(fpu.pairToDouble(D(i.fs))))); return none;
    case 'cvt.s.w': fp.set(i.fd!, fpu.singleToBits(Math.fround(S(i.fs)))); return none;
    case 'cvt.d.s': setD(fpu.doubleToPair(fpu.bitsToSingle(S(i.fs)))); return none;
    case 'cvt.d.w': setD(fpu.doubleToPair(S(i.fs))); return none;
    case 'cvt.w.s': fp.set(i.fd!, fpu.javaIntCast(fpu.bitsToSingle(S(i.fs)))); return none;
    case 'cvt.w.d': fp.set(i.fd!, fpu.javaIntCast(fpu.pairToDouble(D(i.fs)))); return none;
    case 'trunc.w.s': case 'round.w.s': case 'ceil.w.s': case 'floor.w.s':
      fp.set(i.fd!, fpu.toWord(fpu.bitsToSingle(S(i.fs)), op.split('.')[0] as fpu.Rounding, true));
      return none;
    case 'trunc.w.d': case 'round.w.d': case 'ceil.w.d': case 'floor.w.d':
      fp.set(i.fd!, fpu.toWord(fpu.pairToDouble(D(i.fs)), op.split('.')[0] as fpu.Rounding, false));
      return none;
    case 'c.eq.s': case 'c.lt.s': case 'c.le.s':
      fp.setFlag(i.cc ?? 0, fpu.compare(op.split('.')[1] as fpu.Compare, fpu.bitsToSingle(S(i.fs)), fpu.bitsToSingle(S(i.ft))));
      return none;
    case 'c.eq.d': case 'c.lt.d': case 'c.le.d':
      fp.setFlag(i.cc ?? 0, fpu.compare(op.split('.')[1] as fpu.Compare, fpu.pairToDouble(D(i.fs)), fpu.pairToDouble(D(i.ft))));
      return none;
    default:
      throw new Error(`not an FP op: ${op}`);
  }
}
