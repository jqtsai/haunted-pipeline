// Integer list parser for syscall 5 input. DOM-free: shared by the input box, the CLI and the MCP server.
import { t } from './i18n';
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

