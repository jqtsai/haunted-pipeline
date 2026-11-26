// Shows an assembler or runtime error in the current language (v5 R3.1). DOM-free: the CLI and the
// teacher report use it too. An error without a code (a message made elsewhere) is shown as it is.
import type { MsgArgs } from '../core/messages';
import type { RuntimeError } from '../core/cpu/errors';
import { CATALOGS, formatNumber, getLang, t } from './i18n';
interface Coded {
  message: string;
  code?: string | undefined;
  args?: MsgArgs | undefined;
}
export function messageText(e: Coded): string {
  if (e.code === undefined || CATALOGS[getLang()]?.[e.code] === undefined) return e.message;
  const args: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(e.args ?? {})) {
    args[k] = typeof v === 'number' ? formatNumber(v) : v;
  }
  // "@asm.ord.second" and similar: a nested message that uses the same arguments.
  for (const [k, v] of Object.entries(args)) {
    if (typeof v === 'string' && v.startsWith('@')) args[k] = t(v.slice(1), args);
  }
  return t(e.code, args);
}
/** "Line 3: Arithmetic overflow in add", in the current language. */
export function runtimeErrorText(e: RuntimeError): string {
  return t('rt.line', { line: e.line, message: messageText(e) });
}
