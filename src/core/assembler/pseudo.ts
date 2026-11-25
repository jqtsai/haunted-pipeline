// Instruction expansion: one source instruction -> one or more real-instruction templates.
//
// mips-subset.md, "Pseudo-instructions (expand to real instructions; the pipeline sees the expansion)":
//   "Expansions are MARS 4.5's (its PseudoOps.txt), so $at, addresses and the pipeline match MARS exactly."
//   b = bgez $zero; div/rem rd, rs, rt = bne rt, $zero, +1 (+ nop with delayed branching) + break + div + mflo/mfhi;
//   div/rem/mul with an immediate load it into $at; blt/bge/bgt/ble with an immediate use slti/addi forms (16 bits)
//   or lui+ori+slt (32 bits, i + 1 for bgt and ble); loads and stores use ori $at for a 16-bit unsigned address.
//   For `lw/sw rt, label`, `hi` must be adjusted (+1) when the signed low half is negative.
//   Checked by `npm run mars-diff` (docs/mars-differential.md).
// mips-subset.md, Pseudo-instructions (v4): l.s, s.s, l.d, s.d are aliases of lwc1, swc1, ldc1, sdc1 with the
//   same label forms as lw/sw. Coprocessor 1: "Double operations need even register numbers (an odd one is an
//   assembly error)"; c.xx and bc1t/bc1f accept an optional condition code 0..7.
// mips-subset.md, "Assembler": Addressing: `offset($reg)` and `label($reg)` / `label` for loads and stores.
// mips-subset.md, "Semantics": immediates sign-extended for arithmetic/branch/load-store offsets,
//   zero-extended for andi/ori/xori.
//
// Label references stay symbolic here (see LabelRef) and are filled in by resolve.ts, after every
// instruction has an address. Expansion size never depends on a label's value, so addresses are
// known as soon as expansion finishes (R2.7).

import {
  AT, OPS, ZERO, fits32, fitsSigned16, fitsUnsigned16, fpOperandWidths, isRealOp, signExtend16,
  type Op, type Reg, type Shape,
} from '../isa';
import { asmError, quote, type AsmError } from './errors';
import type { Token } from './lexer';
import type { InstrStatement, Operand } from './parser';

/**
 * How a label's address is used:
 *   branch  - PC-relative word offset: (target - (pc + 4)) / 4
 *   jump    - absolute target for j/jal
 *   hi, lo  - plain halves for `lui` + `ori` (ori zero-extends, so no adjustment)
 *   hiAdj, loMem - halves for `lui` + a sign-extended memory offset (hi + 1 when lo is negative)
 */
export type RefKind = 'branch' | 'jump' | 'hi' | 'lo' | 'hiAdj' | 'loMem';

export interface LabelRef {
  name: string;
  kind: RefKind;
  line: number;
  column: number;
}

export interface InstrTemplate {
  op: Op;
  rd?: Reg;
  rs?: Reg;
  rt?: Reg;
  /** Already extended per op: signed for signed16 ops, 0..65535 for unsigned16 ops. */
  imm?: number;
  shamt?: number;
  fd?: number;
  fs?: number;
  ft?: number;
  cc?: number;
  /** Set when imm (or the j/jal target) comes from a label. */
  ref?: LabelRef;
  line: number;
  fromPseudo?: string;
}

export const PSEUDO_MNEMONICS: readonly string[] = [
  'li', 'la', 'move', 'b', 'blt', 'bgt', 'ble', 'bge', 'beqz', 'bnez', 'nop', 'rem', 'l.s', 's.s', 'l.d', 's.d',
  // `div` is both a real instruction (2 operands) and a pseudo (3 operands).
];

export function isKnownMnemonic(m: string): boolean {
  return isRealOp(m) || PSEUDO_MNEMONICS.includes(m);
}

/**
 * Splits a 32-bit address for `lui` + a sign-extended 16-bit offset.
 * (hi << 16) + signExtend16(lo) === addr (mod 2^32).
 */
export function splitSigned(addr: number): { hi: number; lo: number } {
  const lo = signExtend16(addr);
  const hi = ((addr >>> 16) + (lo < 0 ? 1 : 0)) & 0xffff;
  return { hi, lo };
}

/** Splits a 32-bit value for `lui` + `ori` (zero-extended low half). */
export function splitUnsigned(value: number): { hi: number; lo: number } {
  const u = value >>> 0;
  return { hi: u >>> 16, lo: u & 0xffff };
}

class ExpandError extends Error {
  constructor(readonly error: AsmError) {
    super(error.message);
  }
}

// A function declaration (not an arrow const) so TypeScript narrows types after calls.
function fail(at: { line: number; column: number }, message: string): never {
  throw new ExpandError(asmError(at.line, at.column, message));
}

const ORDINAL = ['first', 'second', 'third', 'fourth'];

type Want = 'reg' | 'imm' | 'label' | 'mem';

const WANT_TEXT: Record<Want, string> = {
  reg: 'a register',
  imm: 'an immediate value',
  label: 'a label',
  mem: 'a memory address such as 4($sp) or a label',
};

function checkCount(s: InstrStatement, n: number): void {
  if (s.operands.length !== n) {
    const extra = s.operands[n];
    fail(extra?.tok ?? s, `${s.mnemonic} expects ${n} operand${n === 1 ? '' : 's'}, found ${s.operands.length}`);
  }
}

function operand(s: InstrStatement, i: number): Operand {
  return s.operands[i]!;
}

function reg(s: InstrStatement, i: number): Reg {
  const o = operand(s, i);
  if (o.kind !== 'reg') fail(o.tok, `The ${ORDINAL[i]} operand of ${s.mnemonic} must be ${WANT_TEXT.reg}`);
  return o.reg;
}

/** An FP register operand; a double operand must be even (the pair is $fN, $fN+1). */
function freg(s: InstrStatement, i: number, width: 's' | 'd' | 'w' | undefined): number {
  const o = operand(s, i);
  if (o.kind !== 'freg') fail(o.tok, `The ${ORDINAL[i]} operand of ${s.mnemonic} must be a floating-point register ($f0 to $f31)`);
  if (width === 'd' && o.reg % 2 === 1) {
    fail(o.tok, `${s.mnemonic} needs an even-numbered register for a double, found ${o.tok.text}`);
  }
  return o.reg;
}
/** Optional leading condition code (c.xx and bc1t/bc1f): returns the code and how many operands it used. */
function conditionCode(s: InstrStatement, total: number): { cc: number; shift: number } {
  if (s.operands.length === total + 1 && s.operands[0]!.kind === 'imm') {
    const { value, tok } = immediate(s, 0);
    if (!Number.isInteger(value) || value < 0 || value > 7) fail(tok, `Condition code ${tok.text} must be 0 to 7`);
    return { cc: value, shift: 1 };
  }
  checkCount(s, total);
  return { cc: 0, shift: 0 };
}
function label(s: InstrStatement, i: number): { name: string; tok: Token } {
  const o = operand(s, i);
  if (o.kind !== 'label') fail(o.tok, `The ${ORDINAL[i]} operand of ${s.mnemonic} must be ${WANT_TEXT.label}`);
  return { name: o.name, tok: o.tok };
}

function immediate(s: InstrStatement, i: number): { value: number; tok: Token } {
  const o = operand(s, i);
  if (o.kind !== 'imm') fail(o.tok, `The ${ORDINAL[i]} operand of ${s.mnemonic} must be ${WANT_TEXT.imm}`);
  return { value: o.value, tok: o.tok };
}

function ref(name: string, kind: RefKind, tok: Token): LabelRef {
  return { name, kind, line: tok.line, column: tok.column };
}

function checkSigned16(v: number, tok: Token): number {
  if (!fitsSigned16(v)) fail(tok, `Immediate ${tok.text} does not fit in 16 bits (signed range -32768 to 32767)`);
  return v;
}

function checkUnsigned16(v: number, tok: Token): number {
  if (!fitsUnsigned16(v)) fail(tok, `Immediate ${tok.text} does not fit in 16 bits (unsigned range 0 to 65535)`);
  return v;
}

/** Real instruction with a plain operand shape. */
function expandReal(s: InstrStatement, op: Op, shape: Shape): InstrTemplate[] {
  const line = s.line;
  const imm16 = (i: number): number => {
    const { value, tok } = immediate(s, i);
    return OPS[op].imm === 'unsigned16' ? checkUnsigned16(value, tok) : checkSigned16(value, tok);
  };
  switch (shape) {
    case 'rd,rs,rt':
      checkCount(s, 3);
      return [{ op, rd: reg(s, 0), rs: reg(s, 1), rt: reg(s, 2), line }];
    case 'rd,rt,sa': {
      checkCount(s, 3);
      const rd = reg(s, 0);
      const rt = reg(s, 1);
      const { value, tok } = immediate(s, 2);
      if (!Number.isInteger(value) || value < 0 || value > 31) fail(tok, `Shift amount ${tok.text} must be 0 to 31`);
      return [{ op, rd, rt, shamt: value, line }];
    }
    case 'rs':
      checkCount(s, 1);
      return [{ op, rs: reg(s, 0), line }];
    case 'rs,rt':
      checkCount(s, 2);
      return [{ op, rs: reg(s, 0), rt: reg(s, 1), line }];
    case 'rd':
      checkCount(s, 1);
      return [{ op, rd: reg(s, 0), line }];
    case 'rt,rs,imm':
      checkCount(s, 3);
      return [{ op, rt: reg(s, 0), rs: reg(s, 1), imm: imm16(2), line }];
    case 'rt,imm':
      checkCount(s, 2);
      return [{ op, rt: reg(s, 0), imm: imm16(1), line }];
    case 'rs,rt,label': {
      checkCount(s, 3);
      const rs = reg(s, 0);
      const rt = reg(s, 1);
      const l = label(s, 2);
      return [{ op, rs, rt, ref: ref(l.name, 'branch', l.tok), line }];
    }
    case 'rs,label': {
      checkCount(s, 2);
      const rs = reg(s, 0);
      const l = label(s, 1);
      return [{ op, rs, ref: ref(l.name, 'branch', l.tok), line }];
    }
    case 'label': {
      checkCount(s, 1);
      const l = label(s, 0);
      return [{ op, ref: ref(l.name, 'jump', l.tok), line }];
    }
    case 'none':
      checkCount(s, 0);
      return [{ op, line }];
    case 'rt,mem':
    case 'ft,mem':
      return expandMemory(s, op);
    case 'fd,fs,ft': {
      checkCount(s, 3);
      const w = fpOperandWidths(op);
      return [{ op, fd: freg(s, 0, w.fd), fs: freg(s, 1, w.fs), ft: freg(s, 2, w.ft), line }];
    }
    case 'fd,fs': {
      checkCount(s, 2);
      const w = fpOperandWidths(op);
      return [{ op, fd: freg(s, 0, w.fd), fs: freg(s, 1, w.fs), line }];
    }
    case 'rt,fs':
      checkCount(s, 2);
      return [{ op, rt: reg(s, 0), fs: freg(s, 1, 's'), line }];
    case 'cc,fs,ft': {
      const { cc, shift } = conditionCode(s, 2);
      const w = fpOperandWidths(op);
      return [{ op, cc, fs: freg(s, shift, w.fs), ft: freg(s, shift + 1, w.ft), line }];
    }
    case 'cc,label': {
      const { cc, shift } = conditionCode(s, 1);
      const l = label(s, shift);
      return [{ op, cc, ref: ref(l.name, 'branch', l.tok), line }];
    }
  }
}

/** lw/sw/lb/lbu/sb rt, <address> and lwc1/swc1/ldc1/sdc1 ft, <address> in every addressing form. */
function expandMemory(s: InstrStatement, op: Op, fromAlias = false): InstrTemplate[] {
  checkCount(s, 2);
  const fp = OPS[op].shape === 'ft,mem';
  // The data register goes in `rt` for integer ops and in `ft` for FP ops (same encoding field).
  const dest: { rt?: Reg; ft?: number } = fp ? { ft: freg(s, 0, fpOperandWidths(op).ft) } : { rt: reg(s, 0) };
  const o = operand(s, 1);
  const line = s.line;
  const pseudo = { line, fromPseudo: s.text };
  const simple = fromAlias ? pseudo : { line };
  switch (o.kind) {
    case 'mem': {
      if (o.offset === null) return [{ op, ...dest, rs: o.base, imm: 0, ...simple }];
      if (o.offset.kind === 'imm') {
        const v = o.offset.value;
        // MARS: the pseudo names l.s, s.s, l.d, s.d have no 16-bit offset($reg) form, so even 0($t0) takes
        // lui $at + addu + the real op. The real lwc1/ldc1 keep the 1-instruction form.
        if (fitsSigned16(v) && !fromAlias) return [{ op, ...dest, rs: o.base, imm: v, ...simple }];
        // MARS: a 16-bit unsigned offset (integer ops only) is ori $at; else lui $at, hi. Then addu $at, $at, base.
        if (!fits32(v)) fail(o.tok, `Offset ${o.tok.text} does not fit in 32 bits`);
        if (!fp && fitsUnsigned16(v)) {
          return [
            { op: 'ori', rt: AT, rs: ZERO, imm: v, ...pseudo },
            { op: 'addu', rd: AT, rs: AT, rt: o.base, ...pseudo },
            { op, ...dest, rs: AT, imm: 0, ...pseudo },
          ];
        }
        const { hi, lo } = splitSigned(v);
        return [
          { op: 'lui', rt: AT, imm: hi, ...pseudo },
          { op: 'addu', rd: AT, rs: AT, rt: o.base, ...pseudo },
          { op, ...dest, rs: AT, imm: lo, ...pseudo },
        ];
      }
      // label($reg): lui $at, hi ; addu $at, $at, $reg ; op rt, lo($at)
      const name = o.offset.name;
      return [
        { op: 'lui', rt: AT, ref: ref(name, 'hiAdj', o.tok), ...pseudo },
        { op: 'addu', rd: AT, rs: AT, rt: o.base, ...pseudo },
        { op, ...dest, rs: AT, ref: ref(name, 'loMem', o.tok), ...pseudo },
      ];
    }
    case 'label':
      // label: lui $at, hi ; op rt, lo($at)
      return [
        { op: 'lui', rt: AT, ref: ref(o.name, 'hiAdj', o.tok), ...pseudo },
        { op, ...dest, rs: AT, ref: ref(o.name, 'loMem', o.tok), ...pseudo },
      ];
    case 'imm': {
      // Absolute address.
      if (!fits32(o.value)) fail(o.tok, `Address ${o.tok.text} does not fit in 32 bits`);
      if (fitsSigned16(o.value)) return [{ op, ...dest, rs: ZERO, imm: o.value, ...simple }];
      if (!fp && fitsUnsigned16(o.value)) {
        return [
          { op: 'ori', rt: AT, rs: ZERO, imm: o.value, ...pseudo },
          { op, ...dest, rs: AT, imm: 0, ...pseudo },
        ];
      }
      const { hi, lo } = splitSigned(o.value);
      return [
        { op: 'lui', rt: AT, imm: hi, ...pseudo },
        { op, ...dest, rs: AT, imm: lo, ...pseudo },
      ];
    }
    default:
      return fail(o.tok, `The second operand of ${s.mnemonic} must be ${WANT_TEXT.mem}`);
  }
}

/** Loads a 32-bit constant into rd: addiu, ori, or lui $at + ori rd, $at (MARS). */
function loadImmediate(rd: Reg, value: number, line: number, fromPseudo: string): InstrTemplate[] {
  const p = { line, fromPseudo };
  if (fitsSigned16(value)) return [{ op: 'addiu', rt: rd, rs: ZERO, imm: value, ...p }];
  if (fitsUnsigned16(value)) return [{ op: 'ori', rt: rd, rs: ZERO, imm: value, ...p }];
  const { hi, lo } = splitUnsigned(value);
  return [
    { op: 'lui', rt: AT, imm: hi, ...p },
    { op: 'ori', rt: rd, rs: AT, imm: lo, ...p },
  ];
}

export interface ExpandContext {
  /** MARS adds a nop to the div/rem expansion when delayed branching is on. */
  delayedBranching: boolean;
}
function expandPseudo(s: InstrStatement, ctx: ExpandContext): InstrTemplate[] {
  const line = s.line;
  const p = { line, fromPseudo: s.text };
  switch (s.mnemonic) {
    case 'nop':
      checkCount(s, 0);
      return [{ op: 'sll', rd: ZERO, rt: ZERO, shamt: 0, ...p }];
    case 'move': {
      checkCount(s, 2);
      return [{ op: 'addu', rd: reg(s, 0), rs: ZERO, rt: reg(s, 1), ...p }];
    }
    case 'li': {
      checkCount(s, 2);
      const rd = reg(s, 0);
      const { value, tok } = immediate(s, 1);
      if (!fits32(value)) fail(tok, `Immediate ${tok.text} does not fit in 32 bits`);
      return loadImmediate(rd, value, line, s.text);
    }
    case 'la': {
      checkCount(s, 2);
      const rd = reg(s, 0);
      const l = label(s, 1);
      return [
        { op: 'lui', rt: AT, ref: ref(l.name, 'hi', l.tok), ...p },
        { op: 'ori', rt: rd, rs: AT, ref: ref(l.name, 'lo', l.tok), ...p },
      ];
    }
    case 'b': {
      checkCount(s, 1);
      const l = label(s, 0);
      return [{ op: 'bgez', rs: ZERO, ref: ref(l.name, 'branch', l.tok), ...p }];
    }
    case 'beqz':
    case 'bnez': {
      checkCount(s, 2);
      const rs = reg(s, 0);
      const l = label(s, 1);
      return [{ op: s.mnemonic === 'beqz' ? 'beq' : 'bne', rs, rt: ZERO, ref: ref(l.name, 'branch', l.tok), ...p }];
    }
    case 'blt':
    case 'bgt':
    case 'ble':
    case 'bge': {
      checkCount(s, 3);
      const rs = reg(s, 0);
      const second = operand(s, 1);
      const l = label(s, 2);
      const target = ref(l.name, 'branch', l.tok);
      const br = (op: Op): InstrTemplate => ({ op, rs: AT, rt: ZERO, ref: target, ...p });
      if (second.kind === 'reg') {
        // blt: slt $at, rs, rt ; bne   bge: ... ; beq   bgt: slt $at, rt, rs ; bne   ble: ... ; beq
        const rt = second.reg;
        const swap = s.mnemonic === 'bgt' || s.mnemonic === 'ble';
        return [
          { op: 'slt', rd: AT, rs: swap ? rt : rs, rt: swap ? rs : rt, ...p },
          br(s.mnemonic === 'blt' || s.mnemonic === 'bgt' ? 'bne' : 'beq'),
        ];
      }
      if (second.kind !== 'imm') {
        return fail(second.tok, `The second operand of ${s.mnemonic} must be a register or an immediate value`);
      }
      const v = second.value;
      if (!fits32(v)) fail(second.tok, `Immediate ${second.tok.text} does not fit in 32 bits`);
      if (fitsSigned16(v)) {
        switch (s.mnemonic) {
          case 'blt': return [{ op: 'slti', rt: AT, rs, imm: v, ...p }, br('bne')];
          case 'bge': return [{ op: 'slti', rt: AT, rs, imm: v, ...p }, br('beq')];
          case 'bgt': return [{ op: 'addi', rt: AT, rs: ZERO, imm: v, ...p }, { op: 'slt', rd: AT, rs: AT, rt: rs, ...p }, br('bne')];
          default: return [{ op: 'addi', rt: AT, rs, imm: -1, ...p }, { op: 'slti', rt: AT, rs: AT, imm: v, ...p }, br('bne')];
        }
      }
      // 32-bit: lui/ori into $at, then slt $at, rs, $at. bgt and ble compare with i + 1 (wrapping, as MARS).
      const plusOne = s.mnemonic === 'bgt' || s.mnemonic === 'ble';
      const { hi, lo } = splitUnsigned(plusOne ? (v + 1) | 0 : v);
      return [
        { op: 'lui', rt: AT, imm: hi, ...p },
        { op: 'ori', rt: AT, rs: AT, imm: lo, ...p },
        { op: 'slt', rd: AT, rs, rt: AT, ...p },
        br(s.mnemonic === 'blt' || s.mnemonic === 'ble' ? 'bne' : 'beq'),
      ];
    }
    case 'l.s': return expandMemory(s, 'lwc1', true);
    case 's.s': return expandMemory(s, 'swc1', true);
    case 'l.d': return expandMemory(s, 'ldc1', true);
    case 's.d': return expandMemory(s, 'sdc1', true);
    case 'div':
    case 'rem':
    case 'mul': {
      checkCount(s, 3);
      const rd = reg(s, 0);
      const rs = reg(s, 1);
      const third = operand(s, 2);
      const move: Op = s.mnemonic === 'rem' ? 'mfhi' : 'mflo';
      if (third.kind === 'imm') {
        const v = third.value;
        if (!fits32(v)) fail(third.tok, `Immediate ${third.tok.text} does not fit in 32 bits`);
        const load: InstrTemplate[] = fitsSigned16(v)
          ? [{ op: 'addi', rt: AT, rs: ZERO, imm: v, ...p }]
          : [{ op: 'lui', rt: AT, imm: splitUnsigned(v).hi, ...p }, { op: 'ori', rt: AT, rs: AT, imm: splitUnsigned(v).lo, ...p }];
        if (s.mnemonic === 'mul') return [...load, { op: 'mul', rd, rs, rt: AT, ...p }];
        return [...load, { op: 'div', rs, rt: AT, ...p }, { op: move, rd, ...p }];
      }
      const rt = reg(s, 2);
      if (s.mnemonic === 'mul') return [{ op: 'mul', rd, rs, rt, line }];
      // MARS: bne rt, $zero, over the break (a nop sits in the delay slot when delayed branching is on).
      return [
        { op: 'bne', rs: rt, rt: ZERO, imm: ctx.delayedBranching ? 2 : 1, ...p },
        ...(ctx.delayedBranching ? [{ op: 'sll' as const, rd: ZERO, rt: ZERO, shamt: 0, ...p }] : []),
        { op: 'break', ...p },
        { op: 'div', rs, rt, ...p },
        { op: move, rd, ...p },
      ];
    }
    default:
      return fail(s, `Unknown instruction ${quote(s.mnemonic)}`);
  }
}

export type ExpandResult = { ok: true; templates: InstrTemplate[] } | { ok: false; error: AsmError };

/** Never throws. Errors use the statement's own line (R3.5). */
export function expand(s: InstrStatement, ctx: ExpandContext = { delayedBranching: false }): ExpandResult {
  try {
    const m = s.mnemonic;
    // `div` with 3 operands is the pseudo; with 2 it is the real instruction. `mul rd, rs, imm` is a pseudo.
    if (m === 'div' && s.operands.length === 3) return { ok: true, templates: expandPseudo(s, ctx) };
    if (m === 'mul' && s.operands[2]?.kind === 'imm') return { ok: true, templates: expandPseudo(s, ctx) };
    if (isRealOp(m)) return { ok: true, templates: expandReal(s, m, OPS[m].shape) };
    return { ok: true, templates: expandPseudo(s, ctx) };
  } catch (e) {
    if (e instanceof ExpandError) return { ok: false, error: e.error };
    return { ok: false, error: asmError(s.line, s.column, 'Internal assembler error') };
  }
}
