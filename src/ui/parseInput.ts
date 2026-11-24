// Integer list parser for syscall 5 input. DOM-free: shared by the input box, the CLI and the MCP server.
export type ParsedInput = { ok: true; values: number[] } | { ok: false; message: string };

export function parseIntegers(text: string): ParsedInput {
  const parts = text.trim().split(/[\s,]+/).filter((p) => p !== '');
  if (parts.length === 0) return { ok: false, message: 'Type a whole number, for example 42 or -7.' };
  const values: number[] = [];
  for (const p of parts) {
    if (!/^[+-]?\d+$/.test(p)) return { ok: false, message: `"${p}" is not a whole number.` };
    const v = Number(p);
    if (v < -2147483648 || v > 2147483647) {
      return { ok: false, message: `${p} does not fit in 32 bits (use -2147483648 to 2147483647).` };
    }
    values.push(v);
  }
  return { ok: true, values };
}

