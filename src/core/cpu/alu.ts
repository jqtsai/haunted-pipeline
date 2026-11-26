// Pure 32-bit arithmetic.
//
// mips-subset.md, "Semantics to property-test":
//   - add/sub/addi raise an overflow error; addu/subu/addiu wrap modulo 2^32.
// mips-subset.md, "Real instructions":
//   - mult/multu: HI:LO = 64-bit product (signed / unsigned).
//   - div/divu: LO = quotient (truncated toward zero), HI = remainder (sign of the dividend).
//   - mul rd, rs, rt: rd = low 32 bits of the signed product; like MARS it also sets HI and LO.
// mips-subset.md, "Pseudo-instructions": divide by zero is a runtime error naming the line.
//
// All inputs and outputs are signed 32-bit numbers (values from Registers.get).

import { Fault } from './errors';
import { coded } from '../messages';

const INT32_MIN = -0x80000000;
const INT32_MAX = 0x7fffffff;

export function addChecked(a: number, b: number, op = 'add'): number {
  const r = a + b; // exact: |a + b| < 2^33
  if (r < INT32_MIN || r > INT32_MAX) throw new Fault('overflow', coded('rt.overflow', { op }));
  return r;
}

export function subChecked(a: number, b: number, op = 'sub'): number {
  const r = a - b;
  if (r < INT32_MIN || r > INT32_MAX) throw new Fault('overflow', coded('rt.overflow', { op }));
  return r;
}

export const addWrap = (a: number, b: number): number => (a + b) | 0;
export const subWrap = (a: number, b: number): number => (a - b) | 0;

export const and = (a: number, b: number): number => a & b;
export const or = (a: number, b: number): number => a | b;
export const xor = (a: number, b: number): number => a ^ b;
export const nor = (a: number, b: number): number => ~(a | b);

export const sll = (v: number, s: number): number => v << (s & 31);
export const srl = (v: number, s: number): number => (v >>> (s & 31)) | 0;
export const sra = (v: number, s: number): number => v >> (s & 31);

export const slt = (a: number, b: number): number => ((a | 0) < (b | 0) ? 1 : 0);
export const sltu = (a: number, b: number): number => ((a >>> 0) < (b >>> 0) ? 1 : 0);

export interface HiLo {
  hi: number;
  lo: number;
}

function split64(p: bigint): HiLo {
  return { hi: Number(BigInt.asIntN(32, p >> 32n)), lo: Number(BigInt.asIntN(32, p)) };
}

export function mult(a: number, b: number): HiLo {
  return split64(BigInt(a | 0) * BigInt(b | 0));
}

export function multu(a: number, b: number): HiLo {
  return split64(BigInt(a >>> 0) * BigInt(b >>> 0));
}

/** Signed division. -2^31 / -1 gives LO = -2^31 and HI = 0 without error (R4.14). */
export function div(a: number, b: number): HiLo {
  if ((b | 0) === 0) throw new Fault('divzero', coded('rt.divzero'));
  // JS division of two int32 values is exact enough: truncate, then wrap (only -2^31/-1 overflows).
  return { lo: Math.trunc((a | 0) / (b | 0)) | 0, hi: ((a | 0) % (b | 0)) | 0 };
}

export function divu(a: number, b: number): HiLo {
  const ua = a >>> 0;
  const ub = b >>> 0;
  if (ub === 0) throw new Fault('divzero', coded('rt.divzero'));
  return { lo: Math.trunc(ua / ub) | 0, hi: ua % ub | 0 };
}
