// Message lookup for the UI (v3 R8, v5 R1). DOM-free, so the CLI and the MCP server can import the
// modules that use it; they choose a language with setLang (the --lang option) and answer in English otherwise.
//   - t(key, params) fills {name} placeholders.
//   - tn(base, n, params) picks the plural form with Intl.PluralRules and fills {n}.
//   - A missing key falls back to English, then to the key itself. t never throws.
//   - Numbers, decimals and percentages use Intl.NumberFormat for the current language.
import { en, type MessageKey } from './langs/en';
import { DEFAULT_LANG, LANGS, LANGUAGES, findLanguage, isLang, type Lang } from './registry';
export { DEFAULT_LANG, LANGS, LANGUAGES, findLanguage, isLang };
export type { Lang };
export const LANG_STORAGE_KEY = 'haunted-pipeline.lang';
export const CATALOGS: Readonly<Record<Lang, Readonly<Record<string, string>>>> = Object.fromEntries(LANGUAGES.map((l) => [l.code, l.messages]));
/** Value of the `lang` attribute of <html> for a language code. */
export const htmlLangOf = (lang: Lang): string => findLanguage(lang)?.htmlLang ?? 'en';
const localeOf = (lang: Lang): string => findLanguage(lang)?.locale ?? 'en-US';
let current: Lang = DEFAULT_LANG;
const listeners = new Set<(lang: Lang) => void>();
export const getLang = (): Lang => current;
/** Switches the language. An unregistered code is ignored. */
export function setLang(lang: Lang): void {
  if (lang === current || !isLang(lang)) return;
  current = lang;
  for (const l of listeners) l(lang);
}
export function onLangChange(fn: (lang: Lang) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export type Params = Readonly<Record<string, string | number>>;
export function format(template: string, params?: Params): string {
  if (params === undefined) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}
// ---- missing keys (v5 R1.2) ----
type MissingHandler = (lang: Lang, key: string) => void;
const warned = new Set<string>();
const devBuild = (): boolean => (import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV === true;
const defaultMissing: MissingHandler = (lang, key) => {
  if (!devBuild()) return;
  const id = `${lang}\u0000${key}`;
  if (warned.has(id)) return;
  warned.add(id);
  console.warn(`[i18n] "${lang}" has no message for "${key}"; using English.`);
};
let onMissing: MissingHandler = defaultMissing;
/** Replaces the missing-key reporter (tests use it). Pass null to restore the default (a dev-only console warning). */
export function setMissingKeyHandler(fn: MissingHandler | null): void {
  onMissing = fn ?? defaultMissing;
}
export function t(key: MessageKey | (string & {}), params?: Params): string {
  const own = CATALOGS[current]?.[key];
  if (own !== undefined) return format(own, params);
  const fallback = en[key as MessageKey];
  if (current !== DEFAULT_LANG && fallback !== undefined) onMissing(current, key);
  return format(fallback ?? key, params);
}
// ---- numbers and plurals (v5 R1.5) ----
const numberFormats = new Map<string, Intl.NumberFormat>();
function numberFormat(locale: string, min: number, max: number, style: 'decimal' | 'percent'): Intl.NumberFormat {
  const id = `${locale}|${min}|${max}|${style}`;
  let f = numberFormats.get(id);
  if (f === undefined) {
    f = new Intl.NumberFormat(locale, { style, minimumFractionDigits: min, maximumFractionDigits: max });
    numberFormats.set(id, f);
  }
  return f;
}
/** 1234 -> "1,234" (English), "1.234" (Spanish). */
export const formatNumber = (n: number): string => numberFormat(localeOf(current), 0, 0, 'decimal').format(n);
/** A fixed number of fraction digits: formatDecimal(1.5, 2) -> "1.50" (English), "1,50" (Spanish). */
export const formatDecimal = (x: number, digits: number): string => numberFormat(localeOf(current), digits, digits, 'decimal').format(x);
/** formatPercent(0.875, 1) -> "87.5%". The argument is a fraction, not a percentage. */
export const formatPercent = (fraction: number, digits = 1): string => numberFormat(localeOf(current), digits, digits, 'percent').format(fraction);
const pluralRules = new Map<string, Intl.PluralRules>();
/** The plural category ("one", "other", "few"...) of n in the current language. */
export function pluralCategory(n: number): string {
  const locale = localeOf(current);
  let r = pluralRules.get(locale);
  if (r === undefined) {
    r = new Intl.PluralRules(locale);
    pluralRules.set(locale, r);
  }
  return r.select(n);
}
/** "1 cycle" / "2 cycles": `base` has `.one` and `.other` messages that use {n}. A category a language lacks falls back to `.other`. */
export function tn(base: string, n: number, params?: Params): string {
  const category = pluralCategory(n);
  const key = CATALOGS[current]?.[`${base}.${category}`] !== undefined ? `${base}.${category}` : `${base}.other`;
  return t(key, { ...params, n: formatNumber(n) });
}
/** Placeholder names used by a template, in sorted order. */
export function placeholders(template: string): string[] {
  return [...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))].sort();
}
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
/** The stored language, or English when nothing is stored, the value is unknown or storage throws. */
export function loadLang(storage: StorageLike | null): Lang {
  try {
    const v = storage?.getItem(LANG_STORAGE_KEY);
    return isLang(v) ? v : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}
/** The raw stored value (not checked), or null. Used by detectLang. */
export function storedLang(storage: StorageLike | null): string | null {
  try {
    return storage?.getItem(LANG_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}
export function saveLang(storage: StorageLike | null, lang: Lang): void {
  try {
    storage?.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* private mode or quota: the choice just does not persist */
  }
}
export type { MessageKey } from './langs/en';
