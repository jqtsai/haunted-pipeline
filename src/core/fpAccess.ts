// Static register access of coprocessor 1 instructions (v4), shared by the CPU trace and the coach.
//
// mips-subset.md, "Pipeline timing model": FP registers and the flag are tracked as registers for hazards
// (ids 34..65 and 66); a double reads and writes both registers of its pair. Pure ISA data: it lives outside
// src/core/cpu so the pipeline model can use it without importing CPU code (structure.md).
import { FCC, OPS, fpOperandWidths, fpReg, type FpWidth, type Instr, type Reg } from './isa';

const pair = (n: number | undefined, w: FpWidth | undefined): Reg[] =>
  n === undefined ? [] : w === 'd' ? [fpReg(n), fpReg(n + 1)] : [fpReg(n)];
function list(...groups: (Reg | undefined | Reg[])[]): Reg[] {
  const out: Reg[] = [];
  for (const g of groups) for (const r of Array.isArray(g) ? g : [g]) if (r !== undefined && r !== 0 && !out.includes(r)) out.push(r);
  return out;
}
/** Registers an FP instruction reads and writes, from its operands alone (also used by the coach). */
export function fpAccess(i: Instr): { reads: Reg[]; writes: Reg[] } {
  const w = fpOperandWidths(i.op);
  switch (i.op) {
    case 'lwc1': case 'ldc1': return { reads: list(i.rs), writes: list(pair(i.ft, w.ft)) };
    case 'swc1': case 'sdc1': return { reads: list(i.rs, pair(i.ft, w.ft)), writes: [] };
    case 'mtc1': return { reads: list(i.rt), writes: list(fpReg(i.fs!)) };
    case 'mfc1': return { reads: list(fpReg(i.fs!)), writes: list(i.rt) };
    case 'bc1t': case 'bc1f': return { reads: [FCC], writes: [] };
    default:
      if (OPS[i.op].shape === 'cc,fs,ft') return { reads: list(pair(i.fs, w.fs), pair(i.ft, w.ft)), writes: [FCC] };
      return { reads: list(pair(i.fs, w.fs), pair(i.ft, w.ft)), writes: list(pair(i.fd, w.fd)) };
  }
}

/** Memory role of an FP op, for the coach (lwc1/ldc1 load, swc1/sdc1 store). */
export function fpMemRole(op: Instr['op']): 'load' | 'store' | null {
  return op === 'lwc1' || op === 'ldc1' ? 'load' : op === 'swc1' || op === 'sdc1' ? 'store' : null;
}
