// Assembler entry point.
//
// mips-subset.md, "Assembler": errors report line number, column and a short message;
// never crash on bad input. assemble() returns a Program or a non-empty error list, never both (R1.1),
// and never throws (R3.4).
//
// Passes so far: parse (task 3), data layout (task 4), expansion (task 5). Label
// resolution and the text segment are added in task 6.

import type { Instr } from '../isa';
import { layout } from './directives';
import { asmError, finalizeErrors, quote, type AsmError } from './errors';
import { parse } from './parser';
import { expand, type InstrTemplate } from './pseudo';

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
    const laid = layout(parsed.statements);
    const errors: AsmError[] = [...parsed.errors, ...laid.errors];

    const labels = new Map<string, number>();
    for (const [name, offset] of laid.dataLabels) labels.set(name, DATA_BASE + offset);

    const bytes = laid.dataBytes;
    for (const f of laid.wordFixups) {
      const addr = labels.get(f.name);
      if (addr === undefined) {
        errors.push(asmError(f.line, f.column, `Undefined label ${quote(f.name)}`));
        continue;
      }
      bytes[f.offset] = addr & 0xff;
      bytes[f.offset + 1] = (addr >>> 8) & 0xff;
      bytes[f.offset + 2] = (addr >>> 16) & 0xff;
      bytes[f.offset + 3] = (addr >>> 24) & 0xff;
    }

    const templates: InstrTemplate[] = [];
    for (const item of laid.textItems) {
      if (item.kind !== 'instr') continue;
      const r = expand(item);
      if (r.ok) templates.push(...r.templates);
      else errors.push(r.error);
    }

    if (errors.length > 0) return { ok: false, errors: finalizeErrors(errors) };
    return {
      ok: true,
      program: {
        text: [],
        textBase: TEXT_BASE,
        data: { base: DATA_BASE, bytes },
        labels,
        entry: TEXT_BASE,
        sourceLines: parsed.sourceLines,
      },
    };
  } catch {
    return { ok: false, errors: [asmError(1, 1, 'Internal assembler error')] };
  }
}
