// Floating-point detection.
//
// mips-subset.md, intro: "Floating point (`l.d`, syscall 3/7) stays out of scope." A program that
// uses it gets one clear error per line ("Floating point is not supported in this simulator")
// instead of "Unknown register $f0".
import type { Token } from './lexer';

export const FP_MESSAGE = 'Floating point is not supported in this simulator';

const FP_REGISTER = /^\$f(?:[0-9]|[12][0-9]|3[01])$/i;
const FP_MNEMONICS: ReadonlySet<string> = new Set([
  'lwc1', 'swc1', 'ldc1', 'sdc1', 'lwxc1', 'swxc1', 'ldxc1', 'sdxc1',
  'mtc1', 'mfc1', 'mthc1', 'mfhc1', 'bc1t', 'bc1f', 'movf', 'movt',
]);

/** True for l.d, s.s, add.d, mov.s, c.eq.d, cvt.s.w, and similar. `mnemonic` is lower-case. */
export function isFpMnemonic(mnemonic: string): boolean {
  if (mnemonic.startsWith('.')) return false; // directives are handled elsewhere
  return FP_MNEMONICS.has(mnemonic) || /\.[sd]$/.test(mnemonic) || mnemonic.startsWith('cvt.');
}

export function isFpRegister(text: string): boolean {
  return FP_REGISTER.test(text);
}

/**
 * The first token on the line (after leading labels, from `start`) that makes it a
 * floating-point line, or undefined. `$fp` (the frame pointer) is not floating point.
 */
export function firstFpToken(tokens: readonly Token[], start: number): Token | undefined {
  for (let i = start; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (i === start && t.kind === 'ident' && isFpMnemonic(t.text.toLowerCase())) return t;
    if (t.kind === 'register' && isFpRegister(t.text)) return t;
  }
  return undefined;
}
