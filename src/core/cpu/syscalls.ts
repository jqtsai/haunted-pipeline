// syscall services.
//
// mips-subset.md, "Real instructions": `syscall` with $v0 = 1 (print int), 4 (print string),
//   5 (read int, from an input box), 10 (exit), 11 (print char).
// mips-subset.md, "Pipeline timing model": syscall reads $v0 (and $a0 for services 1, 4, 11) in EX.
//
// Strings are stored as UTF-8 by the assembler, so service 4 decodes UTF-8.
// Service 11 prints the character whose code is the low byte of $a0 (R7.3).

import { A0, V0, type Reg } from '../isa';
import { Fault } from './errors';
import type { Memory } from './memory';
import type { Registers } from './registers';

/** Print-string stops after this many bytes so a missing NUL cannot flood the console. */
export const MAX_STRING_BYTES = 64 * 1024;

export interface InputQueue {
  /** Every value provided so far (kept across reset so a rerun is identical). */
  values: number[];
  /** Index of the next value to read. */
  next: number;
}

export interface SyscallContext {
  regs: Registers;
  mem: Memory;
  console: string[];
  input: InputQueue;
}

export type SyscallOutcome = 'continue' | 'exit' | 'await-input';

/** Registers a syscall reads, given the service number in $v0. */
export function syscallReads(service: number): Reg[] {
  return service === 1 || service === 4 || service === 11 ? [V0, A0] : [V0];
}

export function syscallWrites(service: number): Reg[] {
  return service === 5 ? [V0] : [];
}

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
  if (![1, 4, 5, 10, 11].includes(service)) {
    throw new Fault('syscall', `Unsupported syscall service ${service} (supported: 1, 4, 5, 10, 11)`);
  }
}

export function runSyscall(ctx: SyscallContext): SyscallOutcome {
  const service = ctx.regs.get(V0);
  checkService(service);
  const a0 = ctx.regs.get(A0);
  switch (service) {
    case 1:
      ctx.console.push(String(a0));
      return 'continue';
    case 4:
      ctx.console.push(readString(ctx.mem, a0 >>> 0));
      return 'continue';
    case 11:
      ctx.console.push(String.fromCharCode(a0 & 0xff));
      return 'continue';
    case 5: {
      if (ctx.input.next >= ctx.input.values.length) return 'await-input';
      const v = ctx.input.values[ctx.input.next]!;
      ctx.input.next += 1;
      ctx.regs.set(V0, v);
      return 'continue';
    }
    default: // 10
      return 'exit';
  }
}
