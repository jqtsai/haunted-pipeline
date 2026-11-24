// Assembler entry point.
//
// mips-subset.md, "Assembler": errors report line number, column and a short message;
// never crash on bad input. assemble() returns a Program or a non-empty error list, never both (R1.1),
// and never throws (R3.4).
//
// Passes so far: parse (task 3). Data directives, pseudo expansion and label resolution
// are added in tasks 4-6.

import type { Instr } from '../isa';
import { asmError, finalizeErrors, type AsmError } from './errors';
import { parse } from './parser';

export type { AsmError } from './errors';

/** MARS default memory map (design.md §12, decision 1). */
export const TEXT_BASE = 0x00400000;
export const DATA_BASE = 0x10010000;

export interface Program {
  text: Instr[];
  textBase: number;
  data: { base: number; bytes: Uint8Array };
  labels: Map<string, number>;
  /** Byte address of the first instruction to execute. */
  entry: number;
  sourceLines: string[];
}

export type AsmResult = { ok: true; program: Program } | { ok: false; errors: AsmError[] };

export function assemble(source: string): AsmResult {
  try {
    const parsed = parse(source);
    if (parsed.errors.length > 0) return { ok: false, errors: finalizeErrors(parsed.errors) };
    return {
      ok: true,
      program: {
        text: [],
        textBase: TEXT_BASE,
        data: { base: DATA_BASE, bytes: new Uint8Array(0) },
        labels: new Map(),
        entry: TEXT_BASE,
        sourceLines: parsed.sourceLines,
      },
    };
  } catch {
    return { ok: false, errors: [asmError(1, 1, 'Internal assembler error')] };
  }
}
