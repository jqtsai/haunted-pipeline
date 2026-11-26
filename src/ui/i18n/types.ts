// A language is one file in langs/ plus one line in registry.ts (v5 R1.1, design section 2).
import type { MessageKey } from './langs/en';
export interface LanguageDefinition {
  /** Code used in `?lang=`, in storage and as the select value, e.g. 'ja', 'zh-CN'. */
  readonly code: string;
  /** Value of the `lang` attribute of <html>, e.g. 'zh-Hans'. */
  readonly htmlLang: string;
  /** Locale for Intl.NumberFormat and Intl.PluralRules, e.g. 'ja-JP'. */
  readonly locale: string;
  /** The language's own name, shown in the switch. */
  readonly nativeName: string;
  /** Lowercase browser language tags that choose this language ('zh-hans', 'zh-cn', 'zh'). */
  readonly tags: readonly string[];
  /** Every message key, as in English. */
  readonly messages: Readonly<Record<MessageKey, string>>;
}
