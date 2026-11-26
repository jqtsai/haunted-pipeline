// mips-subset.md, "Assembler": Errors: report line number, column and a short message;
// never crash on bad input.
import type { Coded, MessageCode, MsgArgs } from '../messages';

export interface AsmError {
  /** 1-based source line. */
  line: number;
  /** 1-based column (UTF-16 code units). */
  column: number;
  /** English text. */
  message: string;
  /** v5 R3.1: stable code and arguments, so a UI can show the message in another language. */
  code?: MessageCode;
  args?: MsgArgs;
}

/** R3.3: at most this many errors are reported. */
export const MAX_ERRORS = 50;

export function asmError(line: number, column: number, message: string | Coded): AsmError {
  if (typeof message === 'string') return { line, column: Math.max(1, column), message };
  return { line, column: Math.max(1, column), message: message.message, code: message.code, args: message.args };
}

/** Sorts errors into source order and applies the 50-error cap (R3.3). */
export function finalizeErrors(errors: readonly AsmError[]): AsmError[] {
  return [...errors]
    .sort((a, b) => a.line - b.line || a.column - b.column)
    .slice(0, MAX_ERRORS);
}

/** Quotes user text in a message, shortened so a huge token cannot flood the error list. */
export function quote(text: string): string {
  const short = text.length > 40 ? `${text.slice(0, 40)}...` : text;
  return `"${short}"`;
}
