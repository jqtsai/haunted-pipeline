# Implementation Plan: Haunted Pipeline v5
Conventions for every task:
- One commit per top-level task, on the `v5` branch. Each leaves `npm test` and `npm run build` green. Never push `main`.
- Full e2e, mutation and the MARS differential run on GitHub (`tech.md`), never locally.
- The save hooks run only related tests; run the full `npm test` once at the end of a task.
- Commit messages and docs are in English. The new languages are AI translations without native review, and every document says so.

## Tasks
- [x] 0. Spec, steering and hooks
  - Hooks run related tests only; acceptance.md records why. _Requirements: 0_
- [x] 1. Language architecture
  - [x] 1.1 Registry, lookup with fallback and warning, plural and number formatting, detection, select; property tests V5-1 to V5-3.
  - _Requirements: 1_
- [x] 2. New languages
  - [x] 2.1 `zh-CN` and `ja` with glossaries.
  - [x] 2.2 `ko`, `es` and `vi` with glossaries.
  - [x] 2.3 README and acceptance.md say "AI translation, no native review".
  - _Requirements: 2_
- [x] 3. Text that was English only
  - [x] 3.1 Error codes and arguments in the core, `errorText`, translations, property V5-5.
  - [x] 3.2 Teacher report, CLI and MCP `--lang`.
  - _Requirements: 3_
- [x] 4. Per-language verification
  - [x] 4.1 `tests/e2e/i18n.spec.ts`: four states with axe, 375 px and 640 px, button overflow.
  - [x] 4.2 Layout fixes.
  - [x] 4.3 Run on a Codespace and fix what it finds.
  - _Requirements: 4_
- [ ] 5. (optional) Surviving mutants in `coach.ts` and `lexer.ts`; run `npm run mutate` on GitHub.
- [ ] 6. Final checkpoint
  - README (languages, how to add one), acceptance.md v5 entry, MARS 57/57 on GitHub, report the branch state.
