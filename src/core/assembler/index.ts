// Assembler entry point.
//
// mips-subset.md, "Assembler": errors report line number, column and a short message;
// never crash on bad input. assemble() returns a Program or a non-empty error list, never both (R1.1),
// and never throws (R3.4).
//
// Passes: parse (parser.ts) -> data layout (directives.ts) -> expansion (pseudo.ts) and
// address/label resolution (resolve.ts).

import type { Instr } from '../isa';
import { layout } from './directives';
import { asmError, finalizeErrors, type AsmError } from './errors';
import { coded } from '../messages';
import { parse } from './parser';
import { resolve } from './resolve';

export type { AsmError } from './errors';

/** MARS default memory map (design.md §12, decision 1). */
export const TEXT_BASE = 0x00400000;
export const DATA_BASE = 0x10010000;

export interface Program {
  text: Instr[];
  textBase: number;
  data: { base: number; bytes: Uint8Array };
  /** Label -> absolute byte address, for both .text and .data labels. */
  labels: Map<string, number>;
  /** Byte address of the first instruction to execute. */
  entry: number;
  sourceLines: string[];
  /** v4: assembled for delayed branching (MARS adds a nop to the div/rem expansion). */
  delayedBranching: boolean;
}
export interface AssembleOptions {
  /** mips-subset.md: "Delayed branching" setting, off by default. */
  delayedBranching?: boolean;
}

export type AsmResult = { ok: true; program: Program } | { ok: false; errors: AsmError[] };

export function assemble(source: string, opts: AssembleOptions = {}): AsmResult {
  const delayedBranching = opts.delayedBranching ?? false;
  try {
    const parsed = parse(source);
    const laid = layout(parsed.statements);

    const dataLabels = new Map<string, number>();
    for (const [name, offset] of laid.dataLabels) dataLabels.set(name, DATA_BASE + offset);

    const resolved = resolve({
      textBase: TEXT_BASE,
      textItems: laid.textItems,
      delayedBranching,
      dataLabels,
      labelDefs: laid.labelDefs,
      dataBytes: laid.dataBytes,
      wordFixups: laid.wordFixups,
    });

    const errors: AsmError[] = [...parsed.errors, ...laid.errors, ...resolved.errors];
    if (errors.length > 0) return { ok: false, errors: finalizeErrors(errors) };
    return {
      ok: true,
      program: {
        text: resolved.text,
        textBase: TEXT_BASE,
        data: { base: DATA_BASE, bytes: laid.dataBytes },
        labels: resolved.labels,
        entry: resolved.entry,
        sourceLines: parsed.sourceLines,
        delayedBranching,
      },
    };
  } catch {
    return { ok: false, errors: [asmError(1, 1, coded('asm.internal'))] };
  }
}
