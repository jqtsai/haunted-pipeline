// Does a program use floating point? (v6 R2.3, design.md section 4.) Static and pure: any instruction of
// coprocessor 1, or `$v0` set to a floating-point syscall service (2 print float, 3 print double, 6 and 7 read).
// mips-subset.md lists the services; `li $v0, n` assembles to addiu/ori/addi on `$zero`, which is what is matched.
import type { Program } from '../core/assembler';
import { OPS, V0, type FpOp, type Instr } from '../core/isa';
const FP_SHAPES: ReadonlySet<string> = new Set(['ft,mem', 'fd,fs,ft', 'fd,fs', 'rt,fs', 'cc,fs,ft', 'cc,label']);
export const FP_SERVICES: ReadonlySet<number> = new Set([2, 3, 6, 7]);
export const isFpInstr = (i: Pick<Instr, 'op'>): boolean => FP_SHAPES.has(OPS[i.op as FpOp].shape);
export function usesFloatingPoint(program: Pick<Program, 'text'> | null): boolean {
  if (program === null) return false;
  for (const i of program.text) {
    if (isFpInstr(i)) return true;
    if ((i.op === 'addiu' || i.op === 'addi' || i.op === 'ori') && i.rt === V0 && i.rs === 0 && i.imm !== undefined && FP_SERVICES.has(i.imm)) return true;
  }
  return false;
}
