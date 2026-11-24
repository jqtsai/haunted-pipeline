// ISA tables shared by the assembler, CPU and pipeline model.
//
// mips-subset.md, "Real instructions":
//   R-type: add, addu, sub, subu, and, or, xor, nor, slt, sltu, sll, srl, sra, jr,
//           mult, multu, div, divu, mfhi, mflo
//   MIPS32: mul rd, rs, rt (rd = low 32 bits of the signed product; also sets HI and LO)
//   I-type: addi, addiu, andi, ori, xori, slti, sltiu, lui, lw, sw, lb, lbu, sb,
//           beq, bne, blez, bgtz, bltz, bgez
//   J-type: j, jal
//   syscall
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

/** Display name: `$t0`, or `$hi` / `$lo` for 32 / 33. */
export function registerName(r: Reg): string {
  if (r === HI) return '$hi';
  if (r === LO) return '$lo';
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
  | 'j' | 'jal' | 'syscall';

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
  | 'none';        // syscall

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
};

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
