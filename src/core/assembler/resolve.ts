// Resolve pass: addresses, labels, branch offsets, jump targets, entry point.
//
// mips-subset.md, "Assembler": `main:` is the entry point (fall back to first `.text` instruction).
// mips-subset.md, "Semantics": Branch targets are PC-relative (PC+4 + offset*4); delayed branches are OFF.
// mips-subset.md, "Pseudo-instructions": for `lw/sw rt, label`, `hi` is adjusted (+1) when the signed
//   low half is negative; `la` and 32-bit `li` use `lui $at, hi` + `ori rd, $at, lo`.
//
// Addresses are assigned after expansion, so expansion size never shifts a target (R2.7).

import { fitsSigned16, type Instr } from '../isa';
import { asmError, quote, type AsmError } from './errors';
import { coded } from '../messages';
import type { LabelDef, TextItem, WordFixup } from './directives';
import { expand, splitSigned, splitUnsigned, type InstrTemplate, type LabelRef } from './pseudo';

export interface ResolveInput {
  textBase: number;
  textItems: readonly TextItem[];
  dataLabels: ReadonlyMap<string, number>;
  labelDefs: readonly LabelDef[];
  dataBytes: Uint8Array;
  wordFixups: readonly WordFixup[];
  delayedBranching?: boolean;
}

export interface ResolveResult {
  text: Instr[];
  labels: Map<string, number>;
  entry: number;
  errors: AsmError[];
}

function writeWordLE(bytes: Uint8Array, offset: number, value: number): void {
  const u = value >>> 0;
  bytes[offset] = u & 0xff;
  bytes[offset + 1] = (u >>> 8) & 0xff;
  bytes[offset + 2] = (u >>> 16) & 0xff;
  bytes[offset + 3] = (u >>> 24) & 0xff;
}

export function resolve(input: ResolveInput): ResolveResult {
  const errors: AsmError[] = [];

  // Duplicate labels: report every definition after the first.
  const firstDef = new Map<string, LabelDef>();
  for (const d of input.labelDefs) {
    const first = firstDef.get(d.name);
    if (first === undefined) firstDef.set(d.name, d);
    else errors.push(asmError(d.line, d.column, coded('asm.duplicateLabel', { name: quote(d.name), first: String(first.line) })));
  }

  // Expand and assign addresses; text labels point at the next instruction.
  const placed: { t: InstrTemplate; pc: number }[] = [];
  const textLabels = new Map<string, number>();
  let pc = input.textBase;
  for (const item of input.textItems) {
    if (item.kind === 'label') {
      if (!textLabels.has(item.name)) textLabels.set(item.name, pc);
      continue;
    }
    const r = expand(item, { delayedBranching: input.delayedBranching ?? false });
    if (!r.ok) {
      errors.push(r.error);
      continue;
    }
    for (const t of r.templates) {
      placed.push({ t, pc });
      pc += 4;
    }
  }

  // The first definition wins (later duplicates are already reported). Both section maps
  // keep their first definition, so looking up the first definition's section is enough.
  const labels = new Map<string, number>();
  for (const [name, def] of firstDef) {
    const addr = def.section === 'text' ? textLabels.get(name) : input.dataLabels.get(name);
    if (addr !== undefined) labels.set(name, addr);
  }

  // One source reference can appear in several expanded instructions (la: lui + ori),
  // so report each undefined reference once.
  const reported = new Set<string>();
  const lookup = (r: LabelRef): number | undefined => {
    const addr = labels.get(r.name);
    const key = `${r.line}:${r.column}`;
    if (addr === undefined && !reported.has(key)) {
      reported.add(key);
      errors.push(asmError(r.line, r.column, coded('asm.undefinedLabel', { name: quote(r.name) })));
    }
    return addr;
  };

  const text: Instr[] = [];
  for (const { t, pc: at } of placed) {
    const instr: Instr = { op: t.op, pc: at, line: t.line };
    if (t.rd !== undefined) instr.rd = t.rd;
    if (t.rs !== undefined) instr.rs = t.rs;
    if (t.rt !== undefined) instr.rt = t.rt;
    if (t.imm !== undefined) instr.imm = t.imm;
    if (t.shamt !== undefined) instr.shamt = t.shamt;
    if (t.fd !== undefined) instr.fd = t.fd;
    if (t.fs !== undefined) instr.fs = t.fs;
    if (t.ft !== undefined) instr.ft = t.ft;
    if (t.cc !== undefined) instr.cc = t.cc;
    if (t.fromPseudo !== undefined) instr.fromPseudo = t.fromPseudo;

    if (t.ref !== undefined) {
      const r = t.ref;
      const addr = lookup(r);
      if (addr !== undefined) {
        switch (r.kind) {
          case 'branch': {
            const delta = addr - (at + 4);
            const offset = delta / 4;
            if (delta % 4 !== 0) {
              errors.push(asmError(r.line, r.column, coded('asm.branchAlign', { name: quote(r.name) })));
            } else if (!fitsSigned16(offset)) {
              errors.push(asmError(r.line, r.column, coded('asm.branchFar', { name: quote(r.name), offset: String(offset) })));
            } else {
              instr.imm = offset;
            }
            break;
          }
          case 'jump':
            if (addr % 4 !== 0) {
              errors.push(asmError(r.line, r.column, coded('asm.jumpAlign', { name: quote(r.name) })));
            } else if (((at + 4) & 0xf0000000) !== (addr & 0xf0000000)) {
              errors.push(asmError(r.line, r.column, coded('asm.jumpRegion', { name: quote(r.name) })));
            } else {
              instr.target = addr;
            }
            break;
          case 'hi':
            instr.imm = splitUnsigned(addr).hi;
            break;
          case 'lo':
            instr.imm = splitUnsigned(addr).lo;
            break;
          case 'hiAdj':
            instr.imm = splitSigned(addr).hi;
            break;
          case 'loMem':
            instr.imm = splitSigned(addr).lo;
            break;
        }
      }
    }
    text.push(instr);
  }

  for (const f of input.wordFixups) {
    const addr = labels.get(f.name);
    if (addr === undefined) errors.push(asmError(f.line, f.column, coded('asm.undefinedLabel', { name: quote(f.name) })));
    else writeWordLE(input.dataBytes, f.offset, addr);
  }

  // Entry: `main` when it labels an instruction address, else the first .text instruction.
  const main = textLabels.get('main');
  const entry = main !== undefined && labels.get('main') === main ? main : input.textBase;

  return { text, labels, entry, errors };
}
