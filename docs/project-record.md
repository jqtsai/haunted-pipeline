# Haunted Pipeline project record

[Back to the project overview](../README.md).

This page keeps the detailed Kiro evidence, recorded verification scope and provenance disclosure previously shown in the README. Results below retain their original commits and dates.

Documentation and artwork update (4 December 2026): an AI tool outside Kiro helped shorten the README and organize the detailed documentation. ChatGPT generated the [cover artwork](banner.png).

Configuration organization (4 December 2026): an AI tool outside Kiro helped move the three testing configurations into `scripts/config/` and update their paths, npm commands and the e2e save hook. The application and simulator code were unchanged. The original commits and dated development records remain in the history.

## Kiro evidence
Full record with commits: [`docs/kiro-story.md`](kiro-story.md). Per-checkpoint results: [`docs/acceptance.md`](acceptance.md).
- **Specs.** 10 specs in [`.kiro/specs/`](../.kiro/specs): `haunted-pipeline-mvp`, `-v2` to `-v5`, `-v6-first-look`, `-v7-design`, `-v8-start`, `-v9-plain-start` and `-v10-rooms`. Each has requirements, a design and a task list. v4 has 9 requirements in EARS form, 32 numbered properties (V4-1 to V4-32) and 16 tasks; each property-based test names its property.
- **Steering.** [`.kiro/steering/`](../.kiro/steering) holds five always-included files. `mips-subset.md` is the source of truth for the ISA and pipeline rules. It was corrected three times when evidence showed it wrong: the MARS source (`cvt.w`), the MARS differential test (pseudo-instruction expansions) and a property test (`.align 0`). `accessibility.md` holds the WCAG rules.
- **Hooks.** Three files in [`.kiro/hooks/`](../.kiro/hooks), all on file save: related tests only (`vitest run --changed`) for `src/` and `tests/`, changed Playwright specs only (one worker) for `tests/e2e/`, and an agent prompt to refresh the README when steering or spec markdown changes. Both command hooks run through `bash -o pipefail` with `tail -n 15`, so output stays short and a failure keeps its exit code. The full test and e2e runs are not on save.
- **Custom agent.** [`.kiro/agents/pipeline-reviewer.md`](../.kiro/agents/pipeline-reviewer.md), a read-only reviewer for hazard explanations, timing, predictor and cache rules. It reviewed v4 and found a real cache bug (write-through misses called compulsory), now guarded by a property test.
- **MCP and Power.** The project ships its own [MCP server](guide.md#mcp-server) and a Kiro Power in [`power/`](../power).
- **What Kiro got wrong.** The story file lists the mistakes and how each was caught, for example jumps charged the MEM penalty, a 4,080 px wide page after Run, and a v10 offer to "Move line 5 up" that changed the answer.

## Verification summary
Recorded results, each with the commit and what was not run (details in [`docs/acceptance.md`](acceptance.md)):
- **Unit and property tests:** `npm test` passed at `481e114` on 3 December 2026 (86 files, 1,134 tests), and `npm run build` passed. Earlier passes at `bb9c143` and `8f094f7` remain recorded in the acceptance history.
- **End to end:** the full `npm run e2e` passed **166 of 166** in a Linux Codespace at `33b48a6` (Chromium, 2 workers, 2026-12-03). The earlier run was **161 of 161** at `cc5c2bd` (Chromium, one worker). It had been 157 of 161 at `bb9c143`; the four failures were Spanish room height and a Vietnamese label, fixed in CSS. axe reported 0 serious or critical violations on the start page (seven languages) and on the haunted, possessed and clear rooms when they were checked.
- **Time-travel replay flow (`de9627e`, `8f094f7`):** `npm test` passed at `8f094f7` (86 files, 1,134 tests) and `tsc --noEmit` passed. On macOS (Chromium, 1280 x 720 and 375 px) these e2e specs passed: the new `v11-replay.spec.ts` plus `v4`, `v6`, `v7`, `v8`, `v10`, `keyboard`, `structure`, `axe`, `i18n`, `language`, `files` and `offline`. One `language.spec.ts` axe test (Chinese) failed once and passed when run again. The full Linux e2e result for later commits is the 166 of 166 at `33b48a6` above. Screenshots: `docs/screenshots/v11-replay-*`.
- **MARS 4.5 differential:** 59 of 59 programs identical at `bb9c143` (the simulator did not change after that).
- **Not rerun after 30 November 2026** (three fixtures were replaced): mutation scores, the 626-program MARS run and the MARS self-test. Those older numbers are marked as such where they appear.
- **Not done:** a screen-reader session, a real phone, Safari and Firefox.

## Pre-existing code and outside help
Everything here was written for Kiroween 2026 during the submission period. The first commit is from 24 November 2026, and no code from earlier projects is included.

The only outside code is the open-source npm packages listed in `package.json`. Eight of them are bundled into the MCP server (`mcp/server.mjs`, copied to `power/mcp/server.mjs`): `@modelcontextprotocol/sdk`, `ajv`, `ajv-formats`, `fast-deep-equal`, `json-schema-traverse` and `zod` (MIT), `zod-to-json-schema` (ISC) and `fast-uri` (BSD-3-Clause). Their license texts are in [`mcp/THIRD_PARTY_LICENSES.txt`](../mcp/THIRD_PARTY_LICENSES.txt), and the Power carries an identical copy. The CLI bundle contains no npm package. The MARS 4.5 jar used by `npm run mars-diff` is downloaded separately and is not in this repository.

The project concept, design direction and final decisions are mine. Kiro was used to develop the application, specs, steering, hooks and tests. I also used AI tools other than Kiro for planning, review, running the Linux validation and preparing the video. Later documentation and configuration work is described at the top of this page. The demo narration was generated with Gemini text-to-speech.

The application code, specs and tests were written in Kiro; later configuration, steering-path and hook updates are documented above. Some early files were first written by AI tools other than Kiro and later rewritten in Kiro: `.gitignore`, the first versions of four steering files, and one README paragraph and one `docs/kiro-story.md` sentence (in `ad94069`), whose early versions are still visible in the git history; and `LICENSE`, the standard MIT text, which the Kiro rewrite on 2 December reproduced word for word, so the history shows no change. Before publication, a script run outside Kiro rewrote the git history to unify author names, remove personal data and three course example files, and update the commit hashes quoted in the docs.
