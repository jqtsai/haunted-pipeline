# Requirements: Haunted Pipeline v5

## Introduction
v4 ended at 65 test files, 724 tests, 32 e2e tests, MARS differential 57/57, English and Traditional Chinese. v5 makes the simulator usable in more languages. It replaces the two-language switch with a language registry, adds five languages (Simplified Chinese, Japanese, Korean, Spanish, Vietnamese), translates the text that was still English only, and proves each language with axe and layout checks.

All steering rules still apply. `src/core` stays free of DOM code and deterministic. No runtime network calls. WCAG AA beats decoration. Work happens on the `v5` branch; pushing `v5` is allowed, pushing `main` needs the owner's approval (it deploys Pages). Heavy runs (full e2e, mutation, MARS differential) run on GitHub, not on the owner's laptop (`tech.md`).

## Glossary
- **Language definition**: one TypeScript file in `src/ui/i18n/langs/` that exports the code, the `<html lang>` value, the native name, the matching tags and the complete message catalogue of one language.
- **Registry**: `src/ui/i18n/registry.ts`, the only list of languages. Adding a language is one file plus one line there.
- **Untranslated terms**: MIPS mnemonics, register names, code, hazard badges (RAW, LOAD, BRANCH, FLUSH) and the stage names IF, ID, EX, MEM, WB.
- **Glossary file**: `docs/i18n/<code>.md`, the agreed translation of the terms stall, forwarding, hazard, flush, branch delay slot, cache hit and miss, and the other course terms of one language.

## Requirement 0: Lighter save hooks
1. The test-on-save hook shall run only the tests related to uncommitted changes. The full `npm test` runs once at the end of each task.
2. The e2e-on-save hook shall run only the e2e specs changed since HEAD, with one worker.
3. `docs/acceptance.md` shall record why the hooks changed.

## Requirement 1: Language architecture
1. The system shall load every language from the registry. Adding a language shall need one new file in `langs/` and one line in the registry.
2. When a key is missing in the current language, `t` shall return the English text. In development builds it shall also warn once per language and key.
3. The language switch shall be a native `select` whose options are written in each language's own name (for example 日本語).
4. At start the system shall choose the language from, in this order: the `?lang=` parameter, the stored choice, the browser languages (matching `zh-Hant`, `zh-HK` and `zh-TW` to Traditional Chinese, `zh` and `zh-Hans` to Simplified Chinese, and the primary subtag for the others), then English. A choice made in the switch shall be stored. `<html lang>` shall always equal the current language's value.
5. Numbers, cycle counts and percentages shall be formatted with `Intl.NumberFormat` for the current language. Messages that depend on a count shall pick the form with `Intl.PluralRules`.
6. A property test shall check, for every registered language, that its key set and the placeholders of every message equal the English ones.

## Requirement 2: New languages
1. The system shall offer 简体中文 (`zh-CN`), 日本語 (`ja`), 한국어 (`ko`), Español (`es`) and Tiếng Việt (`vi`) besides English and 繁體中文.
2. Untranslated terms shall stay as they are in every language.
3. Each language shall have a glossary file in `docs/i18n/`, and its messages shall use the glossary terms. A test shall check that the glossary terms appear in the matching messages.
4. The README and `docs/acceptance.md` shall say that the five new languages are AI translations that no native speaker has reviewed. They shall not claim a review.

## Requirement 3: Text that was English only
1. Assembler error messages and runtime error messages shall be translated in the UI, keeping the English message in the core data.
2. The ghost sentences, the coach, the tour and the challenge text shall exist in every language.
3. The teacher-mode report shall accept a language. The CLI and the MCP server shall accept `--lang` (and a `lang` argument for the MCP tools).

## Requirement 4: Per-language verification
1. For every language the e2e suite shall check the first load, the state after Run, the open tour and a loaded challenge, with zero serious or critical axe violations.
2. For every language the page shall have no horizontal scroll at 375 px and at 640 CSS px.
3. Text shall not overflow or be clipped inside buttons. Layout shall change when needed; the font size shall not shrink to fit.

## Requirement 5 (optional): Surviving mutants
1. The surviving mutants of `pipeline/coach.ts` and `assembler/lexer.ts` shall be examined, and each assertion added shall check a real behaviour.
