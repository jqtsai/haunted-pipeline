// Message lookup for the UI (v3 R8). DOM-free, so the CLI and the MCP server can import the
// modules that use it; they never call setLang, so they always answer in English.
//   - t(key, params) fills {name} placeholders.
//   - tn(base, n, params) picks `${base}.one` or `${base}.other` and fills {n}.
//   - A missing key falls back to English, then to the key itself. t never throws.
import { en, type MessageKey } from './en';
import { zhTW } from './zhTW';
export type Lang = 'en' | 'zh-TW';
export const LANGS: readonly Lang[] = ['en', 'zh-TW'];
export const DEFAULT_LANG: Lang = 'en';
export const LANG_STORAGE_KEY = 'haunted-pipeline.lang';
export const CATALOGS: Readonly<Record<Lang, Readonly<Record<string, string>>>> = { en, 'zh-TW': zhTW };
/** Value of the `lang` attribute for each UI language. */
export const HTML_LANG: Readonly<Record<Lang, string>> = { en: 'en', 'zh-TW': 'zh-Hant' };
let current: Lang = DEFAULT_LANG;
const listeners = new Set<(lang: Lang) => void>();
export const isLang = (v: unknown): v is Lang => v === 'en' || v === 'zh-TW';
export const getLang = (): Lang => current;
export function setLang(lang: Lang): void {
  if (lang === current) return;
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
export function t(key: MessageKey | (string & {}), params?: Params): string {
  const template = CATALOGS[current][key] ?? en[key as MessageKey] ?? key;
  return format(template, params);
}
/** "1 cycle" / "2 cycles": `base` has `.one` and `.other` messages that use {n}. */
export function tn(base: string, n: number, params?: Params): string {
  return t(`${base}.${n === 1 ? 'one' : 'other'}`, { ...params, n: n.toLocaleString('en-US') });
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
export function saveLang(storage: StorageLike | null, lang: Lang): void {
  try {
    storage?.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    /* private mode or quota: the choice just does not persist */
  }
}
export type { MessageKey } from './en';
