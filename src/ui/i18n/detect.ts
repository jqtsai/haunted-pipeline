// Which language to start in (v5 R1.4). Pure: the caller passes the inputs.
// Order: ?lang= parameter, stored choice, browser languages, English.
import { DEFAULT_LANG, LANGUAGES, findLanguage, type Lang } from './registry';
export interface DetectInput {
  /** window.location.search, e.g. "?lang=ja". */
  search?: string | undefined;
  /** The stored code, if any (not yet checked). */
  stored?: string | null | undefined;
  /** navigator.languages, most preferred first. */
  browser?: readonly string[] | undefined;
}
/** Code of the language that a browser tag such as "zh-Hant-TW" or "es-MX" selects, or null. */
export function matchBrowserTag(tag: string): Lang | null {
  let parts = tag.toLowerCase().replace(/_/g, '-').split('-').filter((p) => p !== '');
  while (parts.length > 0) {
    const probe = parts.join('-');
    const hit = LANGUAGES.find((l) => l.tags.includes(probe));
    if (hit !== undefined) return hit.code;
    parts = parts.slice(0, -1);
  }
  return null;
}
/** The registered code written in `value` (any case), or null. */
export function codeFromText(value: string | null | undefined): Lang | null {
  if (value === null || value === undefined) return null;
  const lower = value.trim().toLowerCase();
  return LANGUAGES.find((l) => l.code.toLowerCase() === lower)?.code ?? null;
}
export function detectLang(input: DetectInput): Lang {
  let fromUrl: string | null = null;
  try {
    fromUrl = new URLSearchParams(input.search ?? '').get('lang');
  } catch {
    fromUrl = null;
  }
  const url = codeFromText(fromUrl);
  if (url !== null) return url;
  const stored = codeFromText(input.stored);
  if (stored !== null) return stored;
  for (const tag of input.browser ?? []) {
    const m = matchBrowserTag(tag);
    if (m !== null) return m;
  }
  return findLanguage(DEFAULT_LANG) !== undefined ? DEFAULT_LANG : LANGUAGES[0]!.code;
}
