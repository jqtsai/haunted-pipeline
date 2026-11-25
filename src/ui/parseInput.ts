// Integer list parser for syscall 5 input. DOM-free: shared by the input box, the CLI and the MCP server.
import { t } from './i18n';
import { parseJavaNumber } from '../core/cpu/javaFormat';
export type ParsedInput = { ok: true; values: number[] } | { ok: false; message: string };

export function parseIntegers(text: string): ParsedInput {
  const parts = text.trim().split(/[\s,]+/).filter((p) => p !== '');
  if (parts.length === 0) return { ok: false, message: t('input.empty') };
  const values: number[] = [];
  for (const p of parts) {
    if (!/^[+-]?\d+$/.test(p)) return { ok: false, message: t('input.notInteger', { text: p }) };
    const v = Number(p);
    if (v < -2147483648 || v > 2147483647) {
      return { ok: false, message: t('input.range', { text: p }) };
    }
    values.push(v);
  }
  return { ok: true, values };
}

export type ParsedLines = { ok: true; values: string[] } | { ok: false; message: string };
/**
 * v4 R2.8: input for syscalls 5, 6 and 7. Each value becomes one input line (mips-subset.md: reads come
 * one line at a time, as in MARS). A value must be a number in Java syntax (42, -7, 2.5, 1e-3); whether
 * it suits the syscall that reads it is decided at run time, so syscall 5 can name the bad value.
 */
export function parseInputLines(text: string): ParsedLines {
  const parts = text.trim().split(/[\s,]+/).filter((p) => p !== '');
  if (parts.length === 0) return { ok: false, message: t('input.empty') };
  for (const p of parts) if (parseJavaNumber(p) === null) return { ok: false, message: t('input.notNumber', { text: p }) };
  return { ok: true, values: parts };
}
