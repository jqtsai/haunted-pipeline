// Runtime errors of the functional simulator.
//
// mips-subset.md, "Semantics": add/sub/addi raise an overflow error.
// mips-subset.md, "Pseudo-instructions": divide by zero is a runtime error naming the line.
// Every runtime error names the source line of the failing instruction (R4.3, R4.9, R4.15, R5.5, R7.8).

import { coded, type Coded, type MessageCode, type MsgArgs } from '../messages';
export type RuntimeErrorKind = 'overflow' | 'alignment' | 'divzero' | 'syscall' | 'limit' | 'memory' | 'delay-slot' | 'break';

export interface RuntimeError {
  kind: RuntimeErrorKind;
  /** 1-based source line of the instruction that failed (or was about to run). */
  line: number;
  /** English text. */
  message: string;
  /** v5 R3.1: stable code and arguments, so a UI can show the message in another language. */
  code?: MessageCode;
  args?: MsgArgs;
}

/** Thrown inside the CPU before any state changes; the Machine adds the source line. */
export class Fault extends Error {
  readonly code: MessageCode;
  readonly args: MsgArgs;
  constructor(readonly kind: RuntimeErrorKind, message: Coded) {
    super(message.message);
    this.code = message.code;
    this.args = message.args;
  }
}

export function formatRuntimeError(e: RuntimeError): string {
  return coded('rt.line', { line: String(e.line), message: e.message }).message;
}
