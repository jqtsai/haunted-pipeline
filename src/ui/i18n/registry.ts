// The only list of languages (v5 R1.1). To add one: create langs/<code>.ts that exports a
// LanguageDefinition and add one line here. English comes first and is the fallback.
import type { LanguageDefinition } from './types';
import { english } from './langs/en';
import { zhTW } from './langs/zh-TW';
import { zhCN } from './langs/zh-CN';
import { ja } from './langs/ja';
import { ko } from './langs/ko';
import { es } from './langs/es';
import { vi } from './langs/vi';
export const LANGUAGES: readonly LanguageDefinition[] = [english, zhTW, zhCN, ja, ko, es, vi];
export type Lang = string;
export const DEFAULT_LANG: Lang = 'en';
export const LANGS: readonly Lang[] = LANGUAGES.map((l) => l.code);
export const findLanguage = (code: unknown): LanguageDefinition | undefined => LANGUAGES.find((l) => l.code === code);
export const isLang = (v: unknown): v is Lang => findLanguage(v) !== undefined;
