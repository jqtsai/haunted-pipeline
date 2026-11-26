// The --lang option of the CLI and the lang argument of the MCP tools (v5 R3.3).
// The language changes human text only: ghost sentences, error messages and teacher reports.
// JSON field names, PASS/FAIL, hazard badges, MIPS text and exit codes never change.
import { codeFromText } from '../ui/i18n/detect';
import { LANGS, setLang } from '../ui/i18n';
/** The registered code written in `value` (any case), or an error message that lists the choices. */
export function parseLang(value: string): { ok: true; code: string } | { ok: false; message: string } {
  const code = codeFromText(value);
  return code === null ? { ok: false, message: `--lang must be one of ${LANGS.join(', ')}, not "${value}".` } : { ok: true, code };
}
/** Sets the language for the rest of the run; null means English. */
export function useLang(code: string | null | undefined): void {
  setLang(code ?? 'en');
}
