# Design: Haunted Pipeline v5
Only changes and additions to v4.

## 1. Module map
| Req | Files |
|---|---|
| R1 | `src/ui/i18n/registry.ts`, `index.ts` (lookup, fallback, plural, number format), `detect.ts` (pure language choice), `apply.ts` (select), `langs/*.ts` |
| R2 | `src/ui/i18n/langs/{zh-CN,ja,ko,es,vi}.ts`, `docs/i18n/*.md`, `README.md` |
| R3 | `src/core/assembler/errors.ts` and `src/core/cpu/errors.ts` (error `code` and `args`), `src/ui/errorText.ts`, `src/teacher/report.ts`, `src/cli/*`, `src/mcp/server.ts` |
| R4 | `tests/e2e/i18n.spec.ts`, `theme.css` |

## 2. Language definition and registry
```ts
interface LanguageDefinition {
  code: string;          // 'ja', 'zh-CN'
  htmlLang: string;      // value of <html lang>: 'ja', 'zh-Hans'
  locale: string;        // Intl locale: 'ja-JP'
  nativeName: string;    // shown in the switch
  tags: readonly string[]; // lowercase browser tags that choose it ('zh-hans', 'zh-cn', 'zh')
  messages: Readonly<Record<MessageKey, string>>;
}
```
`registry.ts` exports `LANGUAGES` (English first). `Lang` is the code string. `en` is the source of the key set; every other file is typed against `MessageKey`, so a missing key is a compile error, and the property test checks the same at run time.

## 3. Lookup
`t(key, params)`: current catalogue, then English, then the key. A fallback in a non-English language calls `onMissingKey` (default: `console.warn` in development builds only, once per language and key). `tn(base, n, params)`: category = `new Intl.PluralRules(locale).select(n)`; the key `base.category` if it exists, else `base.other`; `{n}` is filled with `formatNumber(n)`. Languages without singular and plural forms (ja, ko, vi, zh) still carry both keys so the key sets stay equal; both texts are the same.
`formatNumber`, `formatPercent(x, digits)` and `formatDecimal(x, digits)` use `Intl.NumberFormat(locale)`; the DOM-free CLI uses English.

## 4. Language choice
`detectLang({ search, stored, browser })` is pure: the `?lang=` value when it is a registered code (case-insensitive), else the stored code, else the first browser tag that maps to a language (exact tag match, then the tag with its last subtag removed, repeatedly), else `en`. `main.ts` calls it once; the switch stores the choice and rewrites `?lang=` with `history.replaceState` when the parameter is present.

## 5. Errors from the core
`AsmError` and `RuntimeError` keep `message` (English) and gain optional `code` (for example `asm.undefinedLabel`) and `args`. `errorText(e)` returns `t(code, args)` when the catalogue has the code, else `e.message`. Property: for every code in the core, every language has the key with the same placeholders as the args.

## 6. Layout
Buttons, labels and table headers wrap (`white-space: normal`, `overflow-wrap: anywhere` on controls with long text) and grow in height. The font size stays. Toolbars use `flex-wrap`. The e2e checks scroll width at 375 and 640 px and that no button's text overflows its box.

## 7. Properties
- V5-1: every language has the same keys and placeholders as English.
- V5-2: `detectLang` returns a registered language for any input, and `?lang=` wins over storage over the browser.
- V5-3: `tn` for every language and count returns text with no unfilled placeholder.
- V5-4: untranslated terms (mnemonics, stage names, badges) appear unchanged in every language where English has them.
- V5-5: every core error code has a message in every language with matching placeholders.
