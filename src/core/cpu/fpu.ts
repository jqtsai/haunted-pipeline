// Floating-point arithmetic on raw bit patterns (v4). Pure.
//
// mips-subset.md, "Semantics to property-test": FP single results are rounded with Math.fround; NaN
// results are canonical (0x7fc00000, 0x7ff8000000000000). Behaviour follows MARS 4.5
// (mars/mips/instructions/InstructionSet.java), which is the oracle of the differential test:
//   - abs, neg and mov are bit operations on the sign bit (no NaN canonicalisation).
//   - cvt.w.s / cvt.w.d are a Java (int) cast: toward zero, NaN gives 0, out of range saturates.
//   - trunc/ceil/floor/round.w give 0x7fffffff for NaN, infinity or out of range; round.w rounds half to even.
//   - add.s whose result is infinite raises "arithmetic overflow" (only add.s does, as in MARS).
//   - c.eq/c.lt/c.le with a NaN operand are false.
const buf = new ArrayBuffer(8);
const f32 = new Float32Array(buf);
const f64 = new Float64Array(buf);
const i32 = new Int32Array(buf);
export const CANONICAL_NAN_S = 0x7fc00000;
export const CANONICAL_NAN_D_HI = 0x7ff80000;
export interface Pair { lo: number; hi: number }

export function bitsToSingle(bits: number): number {
  i32[0] = bits;
  return f32[0]!;
}
/** Bits of a single, with NaN canonicalised (Java Float.floatToIntBits). */
export function singleToBits(x: number): number {
  if (Number.isNaN(x)) return CANONICAL_NAN_S;
  f32[0] = x;
  return i32[0]!;
}
export function pairToDouble(p: Pair): number {
  i32[0] = p.lo;
  i32[1] = p.hi;
  return f64[0]!;
}
/** Bits of a double, with NaN canonicalised (Java Double.doubleToLongBits). Little-endian host order: [lo, hi]. */
export function doubleToPair(x: number): Pair {
  if (Number.isNaN(x)) return { lo: 0, hi: CANONICAL_NAN_D_HI };
  f64[0] = x;
  return { lo: i32[0]!, hi: i32[1]! };
}
/** Raw bits without canonicalising (Java floatToRawIntBits), for syscalls 6 and 7. */
export function singleToRawBits(x: number): number {
  f32[0] = x;
  return i32[0]!;
}
export function doubleToRawPair(x: number): Pair {
  f64[0] = x;
  return { lo: i32[0]!, hi: i32[1]! };
}

export type Binary = 'add' | 'sub' | 'mul' | 'div';
const apply = (op: Binary, a: number, b: number): number =>
  op === 'add' ? a + b : op === 'sub' ? a - b : op === 'mul' ? a * b : a / b;
/** Single-precision a op b. For float operands the double result rounded once with fround is exact IEEE single rounding. */
export function single(op: Binary, a: number, b: number): number {
  return singleToBits(Math.fround(apply(op, bitsToSingle(a), bitsToSingle(b))));
}
export function double(op: Binary, a: Pair, b: Pair): Pair {
  return doubleToPair(apply(op, pairToDouble(a), pairToDouble(b)));
}
/** MARS: sqrt of a negative number is NaN. */
export const sqrtSingle = (a: number): number => singleToBits(Math.fround(Math.sqrt(bitsToSingle(a))));
export const sqrtDouble = (a: Pair): Pair => doubleToPair(Math.sqrt(pairToDouble(a)));
export const absBits = (hiOrSingle: number): number => hiOrSingle & 0x7fffffff;
export const negBits = (hiOrSingle: number): number => (hiOrSingle < 0 ? hiOrSingle & 0x7fffffff : hiOrSingle | 0x80000000) | 0;

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;
/** Java (int) cast of a float or double: toward zero, NaN is 0, saturating. */
export function javaIntCast(x: number): number {
  if (Number.isNaN(x)) return 0;
  if (x >= INT_MAX) return INT_MAX;
  if (x <= INT_MIN) return INT_MIN;
  return Math.trunc(x) | 0;
}
export type Rounding = 'trunc' | 'round' | 'ceil' | 'floor';
/** trunc/round/ceil/floor.w: 0x7fffffff when NaN, infinite or outside the int range (MARS). */
export function toWord(x: number, mode: Rounding, single: boolean): number {
  const lim = single ? Math.fround(INT_MIN) : INT_MIN;
  const lmax = single ? Math.fround(INT_MAX) : INT_MAX;
  if (Number.isNaN(x) || !Number.isFinite(x) || x < lim || x > lmax) return INT_MAX;
  switch (mode) {
    case 'trunc': return javaIntCast(x);
    case 'ceil': return javaIntCast(Math.ceil(x));
    case 'floor': return javaIntCast(Math.floor(x));
    case 'round': {
      // Half to even (MARS 3.5+). Otherwise Java Math.round: floor(x + 0.5).
      const below = Math.floor(x);
      const diff = x - below;
      if (diff === 0.5) return javaIntCast(below % 2 === 0 ? below : below + 1);
      return javaIntCast(Math.floor(x + 0.5));
    }
  }
}
export type Compare = 'eq' | 'lt' | 'le';
/** JS comparisons are false whenever an operand is NaN, as IEEE and MARS require. */
export function compare(c: Compare, a: number, b: number): boolean {
  return c === 'eq' ? a === b : c === 'lt' ? a < b : a <= b;
}
