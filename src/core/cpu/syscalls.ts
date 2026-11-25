// syscall services.
//
// mips-subset.md, "Real instructions": `syscall` with $v0 = 1 (print int), 2 (print float, $f12),
//   3 (print double, $f12/$f13), 4 (print string), 5 (read int), 6 (read float, to $f0),
//   7 (read double, to $f0/$f1), 10 (exit), 11 (print char). "Reads come from the input box one line at
//   a time, as in MARS. Float and double text is the text of Java's Float.toString / Double.toString."
// mips-subset.md, "Pipeline timing model": syscall reads $v0 (and $a0 for 1, 4, 11) in EX.
//
// Strings are stored as UTF-8 by the assembler, so service 4 decodes UTF-8.
// Service 11 prints the character whose code is the low byte of $a0 (R7.3).
// Input parsing follows MARS (mars/util/SystemIO.java): the line is trimmed and parsed like Java's
// Integer / Float / Double; a bad line stops the program with an error that names the service.
import { A0, V0, fpReg, type Reg } from '../isa';
import { Fault } from './errors';
import type { FpRegisters } from './fpregs';
import { doubleToRawPair, singleToRawBits } from './fpu';
import { formatDouble, formatFloat, parseJavaNumber } from './javaFormat';
import type { Memory } from './memory';
import type { Registers } from './registers';

/** Print-string stops after this many bytes so a missing NUL cannot flood the console. */
export const MAX_STRING_BYTES = 64 * 1024;
export const SERVICES: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 10, 11];

export interface InputQueue {
  /** Every input line provided so far (kept across reset so a rerun is identical). */
  values: string[];
  /** Index of the next line to read. */
  next: number;
}
export interface SyscallContext {
  regs: Registers;
  fp: FpRegisters;
  mem: Memory;
  console: string[];
  input: InputQueue;
}
export type SyscallOutcome = 'continue' | 'exit' | 'await-input';

/** Registers a syscall reads, given the service number in $v0. */
export function syscallReads(service: number): Reg[] {
  switch (service) {
    case 1: case 4: case 11: return [V0, A0];
    case 2: return [V0, fpReg(12)];
    case 3: return [V0, fpReg(12), fpReg(13)];
    default: return [V0];
  }
}
export function syscallWrites(service: number): Reg[] {
  switch (service) {
    case 5: return [V0];
    case 6: return [fpReg(0)];
    case 7: return [fpReg(0), fpReg(1)];
    default: return [];
  }
}
/** True for services that read a line of input. */
export const readsInput = (service: number): boolean => service === 5 || service === 6 || service === 7;

const decoder = new TextDecoder('utf-8');
function readString(mem: Memory, addr: number): string {
  const bytes: number[] = [];
  for (let i = 0; i < MAX_STRING_BYTES; i++) {
    const b = mem.readByte(addr + i);
    if (b === 0) break;
    bytes.push(b);
  }
  return decoder.decode(Uint8Array.from(bytes));
}

/** Throws Fault('syscall') for unknown services, before any state changes. */
export function checkService(service: number): void {
  if (!SERVICES.includes(service)) {
    throw new Fault('syscall', `Unsupported syscall service ${service} (supported: ${SERVICES.join(', ')})`);
  }
}
const shown = (line: string): string => JSON.stringify(line.length > 40 ? `${line.slice(0, 40)}...` : line);
/** Java Integer.parseInt after trim: optional sign, decimal digits, 32-bit range. */
export function parseJavaInt(line: string): number | null {
  const t = line.trim();
  if (!/^[+-]?\d+$/.test(t)) return null;
  const v = Number(t);
  return v >= -2147483648 && v <= 2147483647 ? v : null;
}

export function runSyscall(ctx: SyscallContext): SyscallOutcome {
  const service = ctx.regs.get(V0);
  checkService(service);
  const a0 = ctx.regs.get(A0);
  if (readsInput(service)) {
    if (ctx.input.next >= ctx.input.values.length) return 'await-input';
    const line = ctx.input.values[ctx.input.next]!;
    if (service === 5) {
      const v = parseJavaInt(line);
      if (v === null) throw new Fault('syscall', `Invalid integer input ${shown(line)} (syscall 5 reads an integer)`);
      ctx.regs.set(V0, v);
    } else {
      const v = parseJavaNumber(line);
      if (v === null) throw new Fault('syscall', `Invalid ${service === 6 ? 'float' : 'double'} input ${shown(line)} (syscall ${service})`);
      if (service === 6) ctx.fp.set(0, singleToRawBits(Math.fround(v)));
      else {
        const p = doubleToRawPair(v);
        ctx.fp.setPair(0, p.lo, p.hi);
      }
    }
    ctx.input.next += 1;
    return 'continue';
  }
  switch (service) {
    case 1: ctx.console.push(String(a0)); return 'continue';
    case 2: ctx.console.push(formatFloat(ctx.fp.get(12))); return 'continue';
    case 3: ctx.console.push(formatDouble(ctx.fp.getPair(12))); return 'continue';
    case 4: ctx.console.push(readString(ctx.mem, a0 >>> 0)); return 'continue';
    case 11: ctx.console.push(String.fromCharCode(a0 & 0xff)); return 'continue';
    default: return 'exit'; // 10
  }
}
