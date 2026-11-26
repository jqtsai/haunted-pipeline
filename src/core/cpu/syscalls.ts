// syscall services.
//
// mips-subset.md, "Real instructions": `syscall` with $v0 = 1 (print int), 2 (print float, $f12),
//   3 (print double, $f12/$f13), 4 (print string), 5 (read int), 6 (read float, to $f0),
//   7 (read double, to $f0/$f1), 8 (read string: $a0 buffer, $a1 length), 9 (sbrk: $a0 bytes, heap from
//   0x10040000, word aligned), 10 (exit), 11 (print char), 12 (read char), 17 (exit with the value of $a0). "Reads come from the input box one line at
//   a time, as in MARS. Float and double text is the text of Java's Float.toString / Double.toString."
// mips-subset.md, "Pipeline timing model": syscall reads $v0 (and $a0 for 1, 4, 9, 11, 17; $a0 and $a1 for 8;
//   $f12 for 2; $f12/$f13 for 3) in EX, and writes $v0 for 5, 9, 12 and $f0 ($f1) for 6 (7).
//
// Strings are stored as UTF-8 by the assembler, so service 4 decodes UTF-8.
// Service 11 prints the character whose code is the low byte of $a0 (R7.3).
// Input parsing follows MARS (mars/util/SystemIO.java): the line is trimmed and parsed like Java's
// Integer / Float / Double; a bad line stops the program with an error that names the service.
import { A0, V0, fpReg, type Reg } from '../isa';
const A1: Reg = 5;
/** MARS default heap start (mips-subset.md, syscall 9). */
export const HEAP_BASE = 0x10040000;
/** MARS: the heap may not reach the stack segment's limit (0x7fffffff data segment limit; kept simple). */
export const HEAP_LIMIT = 0x7fff0000;
import { Fault } from './errors';
import type { FpRegisters } from './fpregs';
import { doubleToRawPair, singleToRawBits } from './fpu';
import { formatDouble, formatFloat, parseJavaNumber } from './javaFormat';
import type { Memory } from './memory';
import type { Registers } from './registers';

/** Print-string stops after this many bytes so a missing NUL cannot flood the console. */
export const MAX_STRING_BYTES = 64 * 1024;
export const SERVICES: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 17];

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
  /** Next sbrk address (syscall 9). */
  heap: number;
  /** $a0 of syscall 17, or null. */
  exitCode: number | null;
}
export type SyscallOutcome = 'continue' | 'exit' | 'await-input';
export interface SyscallResult {
  outcome: SyscallOutcome;
  /** Bytes written to memory (syscall 8). */
  stored: { addr: number; size: number } | null;
}

/** Registers a syscall reads, given the service number in $v0. */
export function syscallReads(service: number): Reg[] {
  switch (service) {
    case 1: case 4: case 9: case 11: case 17: return [V0, A0];
    case 8: return [V0, A0, A1];
    case 2: return [V0, fpReg(12)];
    case 3: return [V0, fpReg(12), fpReg(13)];
    default: return [V0];
  }
}
export function syscallWrites(service: number): Reg[] {
  switch (service) {
    case 5: case 9: case 12: return [V0];
    case 6: return [fpReg(0)];
    case 7: return [fpReg(0), fpReg(1)];
    default: return [];
  }
}
/** True for services that read a line of input. */
export const readsInput = (service: number): boolean => [5, 6, 7, 8, 12].includes(service);
/** Services that read a whole line of text rather than a number. */
export const readsText = (service: number): boolean => service === 8 || service === 12;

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

const go = (stored: SyscallResult['stored'] = null): SyscallResult => ({ outcome: 'continue', stored });
export function runSyscall(ctx: SyscallContext): SyscallResult {
  const service = ctx.regs.get(V0);
  checkService(service);
  const a0 = ctx.regs.get(A0);
  if (readsInput(service)) {
    if (ctx.input.next >= ctx.input.values.length) return { outcome: 'await-input', stored: null };
    const line = ctx.input.values[ctx.input.next]!;
    if (service === 8) {
      // MARS SyscallReadString: at most $a1 - 1 characters, then '\n' when the line is shorter, then NUL
      // (no NUL when $a1 < 1). Characters are stored as their low byte.
      const buf = a0 >>> 0;
      let max = ctx.regs.get(A1) - 1;
      const addNul = max >= 0;
      if (max < 0) max = 0;
      const text = line.length > max ? line.slice(0, max) : line;
      const bytes = Array.from({ length: text.length }, (_, i) => text.charCodeAt(i) & 0xff); // UTF-16 units, like Java charAt
      if (bytes.length < max) bytes.push(10);
      if (addNul) bytes.push(0);
      bytes.forEach((b, i) => ctx.mem.writeByte(buf + i, b));
      ctx.input.next += 1;
      return go(bytes.length > 0 ? { addr: buf, size: bytes.length } : null);
    }
    if (service === 12) {
      if (line.length === 0) throw new Fault('syscall', 'Invalid char input: the line is empty (syscall 12)');
      ctx.regs.set(V0, line.charCodeAt(0));
      ctx.input.next += 1;
      return go();
    }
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
    return go();
  }
  switch (service) {
    case 1: ctx.console.push(String(a0)); return go();
    case 2: ctx.console.push(formatFloat(ctx.fp.get(12))); return go();
    case 3: ctx.console.push(formatDouble(ctx.fp.getPair(12))); return go();
    case 4: ctx.console.push(readString(ctx.mem, a0 >>> 0)); return go();
    case 11: ctx.console.push(String.fromCharCode(a0 & 0xff)); return go();
    case 9: {
      // MARS Memory.allocateBytesFromHeap: the old pointer, then round the new one up to a multiple of 4.
      if (a0 < 0) throw new Fault('syscall', `sbrk request (${a0}) is a negative heap amount (syscall 9)`);
      let next = ctx.heap + a0;
      if (next % 4 !== 0) next += 4 - (next % 4);
      if (next >= HEAP_LIMIT) throw new Fault('syscall', `sbrk request (${a0}) exceeds the available heap (syscall 9)`);
      ctx.regs.set(V0, ctx.heap);
      ctx.heap = next;
      return go();
    }
    case 17:
      ctx.exitCode = a0;
      return { outcome: 'exit', stored: null };
    default: return { outcome: 'exit', stored: null }; // 10
  }
}
