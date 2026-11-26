// Layout pass: walks parsed statements, builds the data image and collects .text items.
//
// mips-subset.md, "Assembler":
//   - Sections: `.data`, `.text`.
//   - Directives: `.word`, `.half`, `.byte`, `.float`, `.double`, `.asciiz`, `.ascii`, `.space`, `.align`, `.globl` (accepted, ignored).
//   - Alignment as in MARS: `.half` 2, `.word` and `.float` 4, `.double` 8; `.align 0` turns it off for the next directive.
// mips-subset.md, "Semantics": Byte order: little-endian (MARS default).
//
// MARS conventions followed here:
//   - The assembler starts in .text.
//   - `.half`, `.word`, `.float` and `.double` are aligned automatically; `.align 0` turns that off for the rest
//     of the current data segment, until the next `.data` (MARS Assembler.java: "for remainder of current data
//     segment"). Found by property V4-13 and checked against MARS 4.5 in v4; before v4 it lasted one directive.
//   - A label that is followed directly by an aligned directive gets the aligned address.
//   - Strings are stored as UTF-8 bytes (ASCII programs are unaffected).

import { fits32 } from '../isa';
import { doubleToRawPair, singleToRawBits } from '../cpu/fpu';
import { asmError, quote, type AsmError } from './errors';
import type { Token } from './lexer';
import type { DirectiveStatement, InstrStatement, LabelStatement, Statement } from './parser';
import { coded, type Coded } from '../messages';

/** Hard cap on the data image, so `.space 999999999` is an error instead of an out-of-memory crash. */
export const MAX_DATA_BYTES = 4 * 1024 * 1024;

export type TextItem = LabelStatement | InstrStatement;

export interface WordFixup {
  /** Byte offset in the data image. */
  offset: number;
  name: string;
  line: number;
  column: number;
}

export interface LabelDef {
  name: string;
  line: number;
  column: number;
  section: 'text' | 'data';
}

export interface LayoutResult {
  dataBytes: Uint8Array;
  /** Data label -> byte offset from the start of the data segment. */
  dataLabels: Map<string, number>;
  /** Every label definition in source order, for duplicate checks. */
  labelDefs: LabelDef[];
  textItems: TextItem[];
  /** `.word label` entries, resolved once all label addresses are known. */
  wordFixups: WordFixup[];
  errors: AsmError[];
}

class DirectiveError extends Error {
  constructor(readonly error: AsmError) {
    super(error.message);
  }
}

const err = (t: { line: number; column: number }, message: Coded): never => {
  throw new DirectiveError(asmError(t.line, t.column, message));
};

class DataImage {
  private buf = new Uint8Array(1024);
  size = 0;

  private ensure(extra: number, at: { line: number; column: number }): void {
    const need = this.size + extra;
    if (need > MAX_DATA_BYTES) err(at, coded('asm.dataTooLarge', { max: String(MAX_DATA_BYTES) }));
    if (need <= this.buf.length) return;
    let cap = this.buf.length;
    while (cap < need) cap *= 2;
    const next = new Uint8Array(Math.min(cap, MAX_DATA_BYTES));
    next.set(this.buf.subarray(0, this.size));
    this.buf = next;
  }

  pushByte(v: number, at: { line: number; column: number }): void {
    this.ensure(1, at);
    this.buf[this.size++] = v & 0xff;
  }

  /** Little-endian (mips-subset.md, "Byte order"). */
  pushWord(v: number, at: { line: number; column: number }): void {
    this.ensure(4, at);
    const u = v >>> 0;
    this.buf[this.size++] = u & 0xff;
    this.buf[this.size++] = (u >>> 8) & 0xff;
    this.buf[this.size++] = (u >>> 16) & 0xff;
    this.buf[this.size++] = (u >>> 24) & 0xff;
  }

  zeros(n: number, at: { line: number; column: number }): void {
    this.ensure(n, at);
    this.size += n; // new bytes are already 0
  }

  alignTo(pow: number, at: { line: number; column: number }): void {
    const unit = 2 ** pow;
    const pad = (unit - (this.size % unit)) % unit;
    this.zeros(pad, at);
  }

  bytes(): Uint8Array {
    return this.buf.slice(0, this.size);
  }
}

function requireArgs(d: DirectiveStatement, min: number, max: number): void {
  const n = d.args.length;
  if (n < min || n > max) {
    const want = min === max ? '@asm.want.exactly' : max === Infinity ? '@asm.want.atLeast' : '@asm.want.range';
    const largest = max === Infinity ? min : max;
    err(d.args[max] ?? d, coded(largest === 1 ? 'asm.directiveArgs.one' : 'asm.directiveArgs.other', { name: d.name, want, n: min, min, max: max === Infinity ? 0 : max, found: n }));
  }
}

function numberArg(t: Token, what: '.space size' | '.align amount' | string): number {
  if (t.kind !== 'number') {
    err(t, what === '.space size' ? coded('asm.numberSize', { found: quote(t.text) })
      : what === '.align amount' ? coded('asm.numberAmount', { found: quote(t.text) })
      : coded('asm.numberValue', { name: what.replace(/ value$/, ''), found: quote(t.text) }));
  }
  return t.value!;
}

export function layout(statements: readonly Statement[]): LayoutResult {
  const data = new DataImage();
  const dataLabels = new Map<string, number>();
  const labelDefs: LabelDef[] = [];
  const textItems: TextItem[] = [];
  const wordFixups: WordFixup[] = [];
  const errors: AsmError[] = [];

  let section: 'text' | 'data' = 'text';
  let pending: LabelStatement[] = [];
  let autoAlign = true;

  const placePending = (): void => {
    // Keep the first definition; duplicates are reported by resolve.ts.
    for (const l of pending) if (!dataLabels.has(l.name)) dataLabels.set(l.name, data.size);
    pending = [];
  };

  const dataDirective = (d: DirectiveStatement): void => {
    switch (d.name) {
      case '.word': {
        requireArgs(d, 1, Infinity);
        if (autoAlign) data.alignTo(2, d);
        placePending();
        for (const a of d.args) {
          if (a.kind === 'ident') {
            wordFixups.push({ offset: data.size, name: a.text, line: a.line, column: a.column });
            data.pushWord(0, a);
          } else {
            const v = numberArg(a, '.word value');
            if (!fits32(v)) err(a, coded('asm.fits32', { text: a.text }));
            data.pushWord(v, a);
          }
        }
        break;
      }
      case '.float':
      case '.double': {
        requireArgs(d, 1, Infinity);
        const isDouble = d.name === '.double';
        if (autoAlign) data.alignTo(isDouble ? 3 : 2, d);
        placePending();
        for (const a of d.args) {
          const v = numberArg(a, `${d.name} value`);
          if (isDouble) {
            const p = doubleToRawPair(v);
            data.pushWord(p.lo, a);
            data.pushWord(p.hi, a);
          } else {
            data.pushWord(singleToRawBits(Math.fround(v)), a);
          }
        }
        break;
      }
      case '.half': {
        requireArgs(d, 1, Infinity);
        if (autoAlign) data.alignTo(1, d);
        placePending();
        for (const a of d.args) {
          const v = numberArg(a, '.half value');
          if (!Number.isInteger(v) || v < -32768 || v > 65535) err(a, coded('asm.fits16', { text: a.text }));
          data.pushByte(v & 0xff, a);
          data.pushByte((v >> 8) & 0xff, a);
        }
        break;
      }
      case '.byte': {
        requireArgs(d, 1, Infinity);
        placePending();
        for (const a of d.args) {
          const v = numberArg(a, '.byte value');
          if (!Number.isInteger(v) || v < -128 || v > 255) err(a, coded('asm.fitsByte', { text: a.text }));
          data.pushByte(v, a);
        }
        break;
      }
      case '.ascii':
      case '.asciiz': {
        requireArgs(d, 1, Infinity);
        placePending();
        const encoder = new TextEncoder();
        for (const a of d.args) {
          if (a.kind !== 'string') err(a, coded('asm.expectsString', { name: d.name, found: quote(a.text) }));
          for (const b of encoder.encode(a.str!)) data.pushByte(b, a);
          if (d.name === '.asciiz') data.pushByte(0, a);
        }
        break;
      }
      case '.space': {
        requireArgs(d, 1, 1);
        const a = d.args[0]!;
        const n = numberArg(a, '.space size');
        if (!Number.isInteger(n) || n < 0) err(a, coded('asm.spaceSize', { text: a.text }));
        placePending();
        data.zeros(n, a);
        break;
      }
      case '.align': {
        requireArgs(d, 1, 1);
        const a = d.args[0]!;
        const n = numberArg(a, '.align amount');
        if (!Number.isInteger(n) || n < 0 || n > 3) err(a, coded('asm.alignAmount', { text: a.text }));
        if (n === 0) {
          autoAlign = false; // until the next .data (MARS)
          return;
        }
        data.alignTo(n, a);
        placePending();
        break;
      }
      default:
        err(d, coded('asm.unknownDirective', { name: quote(d.name) }));
    }
  };

  for (const s of statements) {
    try {
      if (s.kind === 'label') {
        labelDefs.push({ name: s.name, line: s.line, column: s.column, section });
        if (section === 'data') pending.push(s);
        else textItems.push(s);
        continue;
      }
      if (s.kind === 'instr') {
        if (section !== 'text') err(s, coded('asm.outsideText', { name: quote(s.mnemonic) }));
        textItems.push(s);
        continue;
      }
      // Directives
      if (s.name === '.text' || s.name === '.data') {
        requireArgs(s, 0, 0);
        if (section === 'data') placePending();
        section = s.name === '.text' ? 'text' : 'data';
        if (s.name === '.data') autoAlign = true;
        continue;
      }
      if (s.name === '.globl') {
        requireArgs(s, 1, Infinity);
        continue; // accepted, ignored
      }
      if (section === 'text') {
        const known = ['.word', '.half', '.byte', '.float', '.double', '.ascii', '.asciiz', '.space', '.align'].includes(s.name);
        err(s, known ? coded('asm.dataOnly', { name: s.name }) : coded('asm.unknownDirective', { name: quote(s.name) }));
      }
      dataDirective(s);
    } catch (e) {
      if (!(e instanceof DirectiveError)) throw e;
      errors.push(e.error);
    }
  }
  placePending();

  return { dataBytes: data.bytes(), dataLabels, labelDefs, textItems, wordFixups, errors };
}
