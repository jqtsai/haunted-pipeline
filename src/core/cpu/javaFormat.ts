// Java Float.toString / Double.toString (v4).
//
// mips-subset.md: "Float and double text is the text of Java's Float.toString / Double.toString, as MARS
// prints it." Rules (JDK 19 and later, the JDK MARS runs on here):
//   - Digits: the shortest decimal that rounds back to the same value; when that has 1 digit, the closest
//     decimal of length 2 is used instead (it may equal the 1-digit one, e.g. "2.0").
//   - Layout: for 1e-3 <= |x| < 1e7 plain decimal with at least one digit after the point ("100.0",
//     "0.001"); otherwise d.ddddE<exp> with at least one digit after the point ("1.0E7", "1.5E-4").
//   - NaN, Infinity, -Infinity, 0.0, -0.0.
// Pure; also used by the FP register panel.
import { bitsToSingle, pairToDouble, type Pair } from './fpu';

/** Decimal digits (no leading zeros, no trailing zeros, at least one digit) and exponent e with x = 0.d1d2.. x 10^e. */
interface Decimal { digits: string; exp: number }
function parseExponential(s: string): Decimal {
  // s is like "1.2345e-7" or "5e+3"
  const [mant, e] = s.split('e') as [string, string];
  let digits = mant.replace('.', '').replace('-', '');
  digits = digits.replace(/0+$/, '') || '0';
  return { digits, exp: Number(e) + 1 };
}
/** Exact value of a finite positive double as num / den. */
function exact(x: number): { num: bigint; den: bigint } {
  const v = new DataView(new ArrayBuffer(8));
  v.setFloat64(0, x);
  const bits = v.getBigUint64(0);
  const e = Number((bits >> 52n) & 0x7ffn);
  let m = bits & 0xfffffffffffffn;
  let exp = e - 1075;
  if (e === 0) exp = -1074;
  else m |= 1n << 52n;
  return exp >= 0 ? { num: m << BigInt(exp), den: 1n } : { num: m, den: 1n << BigInt(-exp) };
}
/** digits x 10^(exp - digits.length) as num / den. */
function decimalValue(digits: bigint, scale: number): { num: bigint; den: bigint } {
  return scale >= 0 ? { num: digits * 10n ** BigInt(scale), den: 1n } : { num: digits, den: 10n ** BigInt(-scale) };
}
function shortest(x: number, roundTrips: (text: string) => boolean, maxDigits: number): Decimal {
  let found: number | null = null;
  for (let p = 1; p <= maxDigits; p++) {
    if (roundTrips(x.toPrecision(p))) {
      found = p;
      break;
    }
  }
  const p = Math.max(2, found ?? maxDigits);
  const d = parseExponential(x.toExponential(p - 1));
  // toExponential rounds a tie away from zero; Java picks the even last digit. Check for an exact tie.
  const full = BigInt(d.digits.padEnd(p, '0'));
  const scale = d.exp - p;
  const up = decimalValue(full, scale);
  const down = decimalValue(full - 1n, scale);
  const a = exact(x);
  // 2a == up + down  <=>  2 * a.num * up.den * down.den == (up.num * down.den + down.num * up.den) * a.den
  const tie = 2n * a.num * up.den * down.den === (up.num * down.den + down.num * up.den) * a.den;
  if (tie && full % 2n === 1n) {
    const evenDigits = (full - 1n).toString();
    const candidate = `${evenDigits[0]}.${evenDigits.slice(1)}e${scale + evenDigits.length - 1}`;
    if (evenDigits.length === p && roundTrips(candidate)) return { digits: evenDigits.replace(/0+$/, '') || '0', exp: d.exp };
  }
  return d;
}
function layout(neg: boolean, d: Decimal): string {
  const { digits, exp } = d;
  const sign = neg ? '-' : '';
  // value = 0.digits x 10^exp; scientific exponent is exp - 1
  if (exp - 1 >= -3 && exp - 1 < 7) {
    if (exp <= 0) return `${sign}0.${'0'.repeat(-exp)}${digits}`;
    if (digits.length <= exp) return `${sign}${digits}${'0'.repeat(exp - digits.length)}.0`;
    return `${sign}${digits.slice(0, exp)}.${digits.slice(exp)}`;
  }
  const frac = digits.length > 1 ? digits.slice(1) : '0';
  return `${sign}${digits[0]}.${frac}E${exp - 1}`;
}
function special(x: number): string | null {
  if (Number.isNaN(x)) return 'NaN';
  if (x === Infinity) return 'Infinity';
  if (x === -Infinity) return '-Infinity';
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0';
  return null;
}
export function javaDoubleToString(x: number): string {
  const s = special(x);
  if (s !== null) return s;
  const a = Math.abs(x);
  return layout(x < 0, shortest(a, (t) => Number(t) === a, 17));
}
export function javaFloatToString(x: number): string {
  const s = special(x);
  if (s !== null) return s;
  const a = Math.abs(Math.fround(x));
  return layout(x < 0, shortest(a, (t) => Math.fround(Number(t)) === a, 9));
}
export const formatFloat = (bits: number): string => javaFloatToString(bitsToSingle(bits));
export const formatDouble = (p: Pair): string => javaDoubleToString(pairToDouble(p));

/** Java Float.valueOf / Double.valueOf syntax for the input box and syscalls 6 and 7 (decimal only, no hex floats). */
const JAVA_NUMBER = /^[+-]?(?:NaN|Infinity|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?[fFdD]?)$/;
export function parseJavaNumber(text: string): number | null {
  const t = text.trim();
  if (!JAVA_NUMBER.test(t)) return null;
  return Number(t.replace(/[fFdD]$/, ''));
}
