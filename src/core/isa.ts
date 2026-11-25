// ISA tables shared by the assembler, CPU and pipeline model.
//
// mips-subset.md, "Real instructions":
//   R-type: add, addu, sub, subu, and, or, xor, nor, slt, sltu, sll, srl, sra, jr,
//           mult, multu, div, divu, mfhi, mflo
//   MIPS32: mul rd, rs, rt (rd = low 32 bits of the signed product; also sets HI and LO)
//   I-type: addi, addiu, andi, ori, xori, slti, sltiu, lui, lw, sw, lb, lbu, sb,
//           beq, bne, blez, bgtz, bltz, bgez
//   J-type: j, jal
//   syscall, break (v4: MARS uses it in the div/rem expansion)
//   Coprocessor 1 (v4): lwc1 swc1 ldc1 sdc1 mtc1 mfc1 bc1t bc1f, add/sub/mul/div/sqrt/abs/neg/mov .s/.d,
//   cvt.s.d cvt.s.w cvt.d.s cvt.d.w cvt.w.s cvt.w.d, trunc/round/ceil/floor.w .s/.d, c.eq/c.lt/c.le .s/.d.
//   "FP registers and the flag are tracked as registers for hazards (ids 34..65 and 66)."
// mips-subset.md, "Assembler": registers by name ($t0) and number ($8).
// mips-subset.md, "Pipeline timing model": HI and LO are tracked as registers for hazards.

/** General registers are 0..31. HI and LO get ids 32 and 33 so the Trace can name them. */
export type Reg = number;
export const HI: Reg = 32;
export const LO: Reg = 33;
export const ZERO: Reg = 0;
export const AT: Reg = 1;
export const V0: Reg = 2;
export const A0: Reg = 4;
export const SP: Reg = 29;
export const RA: Reg = 31;
/** $f0 has id 34, $f31 has id 65 (mips-subset.md, pipeline timing model). */
export const FP_BASE: Reg = 34;
/** The FP condition flag(s), one id for hazards. */
export const FCC: Reg = 66;
export const fpReg = (n: number): Reg => FP_BASE + n;
export const isFpRegId = (r: Reg): boolean => r >= FP_BASE && r < FP_BASE + 32;

/** Conventional names, indexed by register number. */
export const REGISTER_NAMES: readonly string[] = [
  'zero', 'at', 'v0', 'v1', 'a0', 'a1', 'a2', 'a3',
  't0', 't1', 't2', 't3', 't4', 't5', 't6', 't7',
  's0', 's1', 's2', 's3', 's4', 's5', 's6', 's7',
  't8', 't9', 'k0', 'k1', 'gp', 'sp', 'fp', 'ra',
];

const NAME_TO_REG: ReadonlyMap<string, Reg> = new Map<string, Reg>([
  ...REGISTER_NAMES.map((name, i): [string, Reg] => [name, i]),
  ['s8', 30], // MARS accepts $s8 as an alias of $fp
]);

/**
 * Parses a register token such as `$t0`, `$T0`, `$8` or `$zero`.
 * Returns undefined for anything that is not one of the 32 general registers.
 */
export function parseRegister(text: string): Reg | undefined {
  if (!text.startsWith('$')) return undefined;
  const body = text.slice(1).toLowerCase();
  if (/^(0|[1-9][0-9]?)$/.test(body)) {
    const n = Number(body);
    return n <= 31 ? n : undefined;
  }
  return NAME_TO_REG.get(body);
}

/** Parses `$f0` .. `$f31` (case-insensitive). `$fp` is the frame pointer, not an FP register. */
export function parseFpRegister(text: string): number | undefined {
  const m = /^\$f(0|[1-9][0-9]?)$/i.exec(text);
  if (m === null) return undefined;
  const n = Number(m[1]);
  return n <= 31 ? n : undefined;
}
/** Display name: `$t0`, `$hi` / `$lo` for 32 / 33, `$f0`..`$f31` for 34..65, `$fcc` for 66. */
export function registerName(r: Reg): string {
  if (r === HI) return '$hi';
  if (r === LO) return '$lo';
  if (isFpRegId(r)) return `$f${r - FP_BASE}`;
  if (r === FCC) return '$fcc';
  const name = REGISTER_NAMES[r];
  return name === undefined ? `$?${r}` : `$${name}`;
}

export type Op =
  | 'add' | 'addu' | 'sub' | 'subu' | 'and' | 'or' | 'xor' | 'nor' | 'slt' | 'sltu'
  | 'sll' | 'srl' | 'sra' | 'jr'
  | 'mult' | 'multu' | 'div' | 'divu' | 'mfhi' | 'mflo' | 'mul'
  | 'addi' | 'addiu' | 'andi' | 'ori' | 'xori' | 'slti' | 'sltiu' | 'lui'
  | 'lw' | 'sw' | 'lb' | 'lbu' | 'sb'
  | 'beq' | 'bne' | 'blez' | 'bgtz' | 'bltz' | 'bgez'
  | 'j' | 'jal' | 'syscall' | 'break'
  | FpOp;
/** Coprocessor 1 ops (v4). */
export type FpOp =
  | 'lwc1' | 'swc1' | 'ldc1' | 'sdc1' | 'mtc1' | 'mfc1' | 'bc1t' | 'bc1f'
  | 'add.s' | 'add.d' | 'sub.s' | 'sub.d' | 'mul.s' | 'mul.d' | 'div.s' | 'div.d'
  | 'abs.s' | 'abs.d' | 'neg.s' | 'neg.d' | 'mov.s' | 'mov.d' | 'sqrt.s' | 'sqrt.d'
  | 'cvt.s.d' | 'cvt.s.w' | 'cvt.d.s' | 'cvt.d.w' | 'cvt.w.s' | 'cvt.w.d'
  | 'trunc.w.s' | 'trunc.w.d' | 'round.w.s' | 'round.w.d' | 'ceil.w.s' | 'ceil.w.d' | 'floor.w.s' | 'floor.w.d'
  | 'c.eq.s' | 'c.eq.d' | 'c.lt.s' | 'c.lt.d' | 'c.le.s' | 'c.le.d';

/**
 * Operand shape as written in source. Field names follow the MIPS encoding:
 * I-type destinations go in `rt`, bases and sources in `rs`.
 */
export type Shape =
  | 'rd,rs,rt'     // add $t0, $t1, $t2
  | 'rd,rt,sa'     // sll $t0, $t1, 4
  | 'rs'           // jr $ra
  | 'rs,rt'        // mult $t0, $t1
  | 'rd'           // mflo $t0
  | 'rt,rs,imm'    // addi $t0, $t1, -5
  | 'rt,imm'       // lui $t0, 0x1001
  | 'rt,mem'       // lw $t0, 4($sp)
  | 'rs,rt,label'  // beq $t0, $t1, loop
  | 'rs,label'     // blez $t0, done
  | 'label'        // j loop
  | 'none'         // syscall
  | 'ft,mem'       // lwc1 $f0, 4($sp)
  | 'fd,fs,ft'     // add.d $f0, $f2, $f4
  | 'fd,fs'        // mov.s $f0, $f1 / cvt.d.w $f0, $f2
  | 'rt,fs'        // mtc1 $t0, $f0 / mfc1 $t0, $f0
  | 'cc,fs,ft'     // c.lt.s [cc,] $f0, $f1
  | 'cc,label';    // bc1t [cc,] label

/** signed16: -32768..32767, sign-extended. unsigned16: 0..65535, zero-extended (andi/ori/xori, lui). */
export type ImmKind = 'signed16' | 'unsigned16';

export interface OpInfo {
  readonly op: Op;
  readonly format: 'R' | 'I' | 'J';
  readonly shape: Shape;
  readonly imm?: ImmKind;
}

function info(op: Op, format: OpInfo['format'], shape: Shape, imm?: ImmKind): OpInfo {
  return imm === undefined ? { op, format, shape } : { op, format, shape, imm };
}

export const OPS: Readonly<Record<Op, OpInfo>> = {
  add: info('add', 'R', 'rd,rs,rt'),
  addu: info('addu', 'R', 'rd,rs,rt'),
  sub: info('sub', 'R', 'rd,rs,rt'),
  subu: info('subu', 'R', 'rd,rs,rt'),
  and: info('and', 'R', 'rd,rs,rt'),
  or: info('or', 'R', 'rd,rs,rt'),
  xor: info('xor', 'R', 'rd,rs,rt'),
  nor: info('nor', 'R', 'rd,rs,rt'),
  slt: info('slt', 'R', 'rd,rs,rt'),
  sltu: info('sltu', 'R', 'rd,rs,rt'),
  sll: info('sll', 'R', 'rd,rt,sa'),
  srl: info('srl', 'R', 'rd,rt,sa'),
  sra: info('sra', 'R', 'rd,rt,sa'),
  jr: info('jr', 'R', 'rs'),
  mult: info('mult', 'R', 'rs,rt'),
  multu: info('multu', 'R', 'rs,rt'),
  div: info('div', 'R', 'rs,rt'),
  divu: info('divu', 'R', 'rs,rt'),
  mfhi: info('mfhi', 'R', 'rd'),
  mflo: info('mflo', 'R', 'rd'),
  mul: info('mul', 'R', 'rd,rs,rt'),
  addi: info('addi', 'I', 'rt,rs,imm', 'signed16'),
  addiu: info('addiu', 'I', 'rt,rs,imm', 'signed16'),
  andi: info('andi', 'I', 'rt,rs,imm', 'unsigned16'),
  ori: info('ori', 'I', 'rt,rs,imm', 'unsigned16'),
  xori: info('xori', 'I', 'rt,rs,imm', 'unsigned16'),
  slti: info('slti', 'I', 'rt,rs,imm', 'signed16'),
  sltiu: info('sltiu', 'I', 'rt,rs,imm', 'signed16'),
  lui: info('lui', 'I', 'rt,imm', 'unsigned16'),
  lw: info('lw', 'I', 'rt,mem', 'signed16'),
  sw: info('sw', 'I', 'rt,mem', 'signed16'),
  lb: info('lb', 'I', 'rt,mem', 'signed16'),
  lbu: info('lbu', 'I', 'rt,mem', 'signed16'),
  sb: info('sb', 'I', 'rt,mem', 'signed16'),
  beq: info('beq', 'I', 'rs,rt,label', 'signed16'),
  bne: info('bne', 'I', 'rs,rt,label', 'signed16'),
  blez: info('blez', 'I', 'rs,label', 'signed16'),
  bgtz: info('bgtz', 'I', 'rs,label', 'signed16'),
  bltz: info('bltz', 'I', 'rs,label', 'signed16'),
  bgez: info('bgez', 'I', 'rs,label', 'signed16'),
  j: info('j', 'J', 'label'),
  jal: info('jal', 'J', 'label'),
  syscall: info('syscall', 'R', 'none'),
  break: info('break', 'R', 'none'),
  lwc1: info('lwc1', 'I', 'ft,mem', 'signed16'),
  swc1: info('swc1', 'I', 'ft,mem', 'signed16'),
  ldc1: info('ldc1', 'I', 'ft,mem', 'signed16'),
  sdc1: info('sdc1', 'I', 'ft,mem', 'signed16'),
  mtc1: info('mtc1', 'R', 'rt,fs'),
  mfc1: info('mfc1', 'R', 'rt,fs'),
  bc1t: info('bc1t', 'I', 'cc,label', 'signed16'),
  bc1f: info('bc1f', 'I', 'cc,label', 'signed16'),
  ...Object.fromEntries((['add', 'sub', 'mul', 'div'] as const).flatMap((b) => (['s', 'd'] as const).map((f) => [`${b}.${f}`, info(`${b}.${f}` as FpOp, 'R', 'fd,fs,ft')]))),
  ...Object.fromEntries(([
    'abs.s', 'abs.d', 'neg.s', 'neg.d', 'mov.s', 'mov.d', 'sqrt.s', 'sqrt.d',
    'cvt.s.d', 'cvt.s.w', 'cvt.d.s', 'cvt.d.w', 'cvt.w.s', 'cvt.w.d',
    'trunc.w.s', 'trunc.w.d', 'round.w.s', 'round.w.d', 'ceil.w.s', 'ceil.w.d', 'floor.w.s', 'floor.w.d',
  ] as const).map((o) => [o, info(o, 'R', 'fd,fs')])),
  ...Object.fromEntries((['eq', 'lt', 'le'] as const).flatMap((c) => (['s', 'd'] as const).map((f) => [`c.${c}.${f}`, info(`c.${c}.${f}` as FpOp, 'R', 'cc,fs,ft')]))),
} as Readonly<Record<Op, OpInfo>>;
/**
 * Width of each FP register operand (v4, mips-subset.md "Double operations need even register numbers"):
 * 's' single (one register), 'w' a 32-bit integer held in an FP register, 'd' a double (an even/odd pair).
 */
export type FpWidth = 's' | 'd' | 'w';
export function fpOperandWidths(op: Op): { fd?: FpWidth; fs?: FpWidth; ft?: FpWidth } {
  switch (op) {
    case 'lwc1': case 'swc1': return { ft: 's' };
    case 'ldc1': case 'sdc1': return { ft: 'd' };
    case 'mtc1': case 'mfc1': return { fs: 's' };
    case 'cvt.s.d': return { fd: 's', fs: 'd' };
    case 'cvt.s.w': return { fd: 's', fs: 'w' };
    case 'cvt.d.s': return { fd: 'd', fs: 's' };
    case 'cvt.d.w': return { fd: 'd', fs: 'w' };
    case 'cvt.w.s': case 'trunc.w.s': case 'round.w.s': case 'ceil.w.s': case 'floor.w.s': return { fd: 'w', fs: 's' };
    case 'cvt.w.d': case 'trunc.w.d': case 'round.w.d': case 'ceil.w.d': case 'floor.w.d': return { fd: 'w', fs: 'd' };
    default: {
      if (!op.includes('.')) return {};
      const w: FpWidth = op.endsWith('.d') ? 'd' : 's';
      if (op.startsWith('c.')) return { fs: w, ft: w };
      if (OPS[op].shape === 'fd,fs') return { fd: w, fs: w };
      return { fd: w, fs: w, ft: w };
    }
  }
}

export function isRealOp(mnemonic: string): mnemonic is Op {
  return Object.hasOwn(OPS, mnemonic);
}

/**
 * One real instruction after assembly.
 * `imm` is already sign- or zero-extended per op; for branches it is the offset in words.
 */
export interface Instr {
  op: Op;
  rd?: Reg;
  rs?: Reg;
  rt?: Reg;
  imm?: number;
  shamt?: number;
  /** FP register numbers 0..31 (v4). */
  fd?: number;
  fs?: number;
  ft?: number;
  /** Condition code 0..7 for c.xx and bc1t/bc1f (default 0). */
  cc?: number;
  /** Absolute byte address, j/jal only. */
  target?: number;
  /** Byte address of this instruction. */
  pc: number;
  /** 1-based source line (the pseudo-instruction's line for expansions). */
  line: number;
  /** Source text of the pseudo-instruction this came from, e.g. "blt $t0, $t1, loop". */
  fromPseudo?: string;
}

export const INT16_MIN = -32768;
export const INT16_MAX = 32767;
export const UINT16_MAX = 0xffff;

export function fitsSigned16(v: number): boolean {
  return Number.isInteger(v) && v >= INT16_MIN && v <= INT16_MAX;
}

export function fitsUnsigned16(v: number): boolean {
  return Number.isInteger(v) && v >= 0 && v <= UINT16_MAX;
}

/** Accepts anything a 32-bit register can hold when written as a literal: -2^31 .. 2^32-1. */
export function fits32(v: number): boolean {
  return Number.isInteger(v) && v >= -0x80000000 && v <= 0xffffffff;
}

export function signExtend16(v: number): number {
  return ((v & 0xffff) << 16) >> 16;
}
