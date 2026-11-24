# Requirements: Haunted Pipeline v3
## Introduction
v2 passed external acceptance and is live on GitHub Pages (42 test files, 405 tests green in CI). v3 prepares the Kiroween demo and judging (guided tour, finished accessibility pass with end-to-end tests), reaches beyond the browser (CLI, MCP server), and covers students' daily use (open and save files, offline install, Traditional Chinese UI).
All steering rules still apply. `src/core` stays free of DOM code and deterministic. There are no runtime network calls. WCAG AA beats decoration. This spec adds one steering file (R5) at the owner's request and edits no other steering file. Requirement numbers follow the owner's priority order. Nothing is pushed; the owner pushes after review.
## Glossary
- **Tour**: a modal-free walkthrough of 7 steps. Each step highlights one panel and shows one short caption.
- **e2e**: Playwright tests, Chromium only, under `tests/e2e/`. They are not part of `npm test`.
- **Message key**: an identifier in the message catalogue (`src/ui/i18n/`) whose value exists in `en` and `zh-TW`.
## Requirement 1: Guided demo tour
**User story:** As a judge watching a 3-minute video, I want a guided walk through the product so that I see the core promise without reading docs.
1. A "Take the tour" button in the header starts the tour.
2. The tour has 7 steps: (1) pick or paste a program, (2) Run, (3) read a ghost, (4) flip forwarding and watch ghosts leave, (5) coach hint, (6) one challenge, (7) share link. Each step highlights one panel with an outline and shows one caption of at most 160 characters.
3. Steps that need state set it up themselves: step 2 runs the loaded program, step 4 turns forwarding off and then on. Step 5 loads the `load-use` example and runs it. The user's own source is restored when the tour ends or is closed (Esc).
4. Keyboard: Next (Enter or Right arrow), Back (Left arrow), Esc closes. Focus moves into the tour card when it opens and returns to the "Take the tour" button when it closes. The card is a `role="dialog"` that is not modal (the page stays readable); each step is announced in the live region.
5. `prefers-reduced-motion: reduce` disables scrolling animation and the highlight transition. No audio.
6. The caption card is readable at 1280x720: at least 18 px text, contrast at least 4.5:1, and it does not cover the highlighted panel (it is placed in a fixed strip at the bottom or beside the panel).
7. Tour step logic (`tour/steps.ts`) is pure: a list of steps, plus `nextIndex` and `prevIndex` that clamp. Property test: for any sequence of Next and Back the index stays within 0..N-1.
## Requirement 2: Accessibility pass and e2e
**User story:** As a student using a screen reader or 200% zoom, I want every panel to be usable.
1. Landmarks and headings: one `banner`, one `main`, one `contentinfo`; headings in order (one `h1`, then `h2` per panel, no skipped levels); every panel has an accessible name; the live regions announce Run results, forwarding changes and tour steps.
2. The timeline table has a caption, column headers with `scope`, a row header per instruction, and each cycle cell has an accessible name that includes the stage and any forwarding path.
3. At 1280 px viewport width and 200% zoom (an effective 640 CSS px), the page has no page-level horizontal scroll. Wide content (timeline, memory) scrolls inside its own region.
4. Timeline cycle columns have equal width. Forwarding labels wrap or move to a tooltip (`title`) and the accessible name; they never widen a column.
5. Playwright (Chromium only) with `@axe-core/playwright`: zero serious or critical violations on first load, after Run, with the tour open and with a challenge loaded. A keyboard-only test runs the loop-sum example (Tab to controls, Enter or key shortcut, no mouse).
6. `npm run e2e` runs the e2e tests against a production build served by `vite preview`. `npm test` does not include them.
7. The Pages workflow gets an `e2e` job. `deploy` needs both `build` and `e2e`.
## Requirement 3: Command-line tool
**User story:** As a course instructor, I want to run a student's program in an autograder.
1. `node bin/haunted-pipeline.mjs file.s [--input "1 2 3"] [--no-forwarding] [--branch ID|MEM] [--json]`.
2. It assembles, runs, and prints the console output, cycle totals (forwarding on and off, or the chosen setting) and grouped ghosts. `--json` prints one JSON document with the same content.
3. Exit code 0 when the program exits normally. Exit code 1 for an assembly error, a runtime error, the step limit, missing input, a missing file or a bad option. Errors go to stderr with line and column.
4. It reuses `src/core` only; the grouped ghost list uses the same grouping and sentence logic as the UI (shared pure modules, no DOM).
5. `bin/haunted-pipeline.mjs` is a bundled single file produced by `npm run build:tools`, committed so `node bin/...` works on a fresh clone. Tests run it on the fixtures (`tests/fixtures/*.s`, the examples) and on error cases.
## Requirement 4: MCP server
**User story:** As a Kiro user, I want my agent to assemble and analyse MIPS code with the same engine as the web app.
1. `node mcp/server.mjs` speaks MCP over stdio with tools `assemble`, `run_program` and `explain_hazards`. `run_program` and `explain_hazards` accept `source`, `input`, `forwarding`, `branch`. `assemble` accepts `source`. All return JSON text.
2. Built on `src/core` with the official `@modelcontextprotocol/sdk` as a dev dependency, bundled into `mcp/server.mjs` (committed).
3. Nothing is written under `.kiro/settings`. README documents the exact `mcp.json` snippet.
4. A test starts the server, lists the three tools and calls `run_program` on loop-sum.
## Requirement 5: Steering and hook
1. `.kiro/steering/accessibility.md` (`inclusion: always`) lists the WCAG rules this project follows.
2. A hook runs `npm run e2e` on save of files under `tests/e2e/`.
3. `docs/acceptance.md` mentions both.
## Requirement 6: Open and save files
1. An "Open .s/.asm" button opens a file picker; dropping a file on the editor loads it. Text only, at most 200 KB; other files are rejected with a message in the live region and an error line. No network.
2. A "Download .s" button saves the current editor text as `program.s` through a Blob URL.
3. Pure `validateFile(name, size, text)` decides acceptance (size cap, no NUL bytes, extension `.s`, `.asm`, `.txt` or none). Property test: any text over the cap or containing NUL is rejected, any valid text under the cap is returned unchanged.
## Requirement 7: Installable offline app
1. A web app manifest (`manifest.webmanifest`) with name, `start_url` and `scope` equal to the Vite base (`/haunted-pipeline/`), `display: standalone`, theme colours and icons (SVG and PNG 192 and 512 generated into `public/`).
2. A hand-written service worker `sw.js` precaches the built assets (list injected at build time by a small Vite plugin) and serves them cache-first, falling back to `index.html` for navigations. Old caches are deleted on activate.
3. The page registers it only when `serviceWorker` is available, with scope equal to the base.
4. A test builds the site (or reads `dist/`) and checks that the manifest and service worker URLs, `start_url`, `scope`, icon paths and every precache entry begin with the base, and that every precache entry exists in `dist/`.
5. The no-network scan (`tests/offline.test.ts`) still passes: the service worker uses only Cache API and `fetch` on same-origin cache misses, and the scan is updated with a documented, narrow allowance for that one `fetch(event.request)` call.
## Requirement 8: Traditional Chinese UI
1. A language switch (English default, 繁體中文) in the header. The choice is stored in `localStorage` (`haunted-pipeline.lang`), applied to `<html lang>` (`en` or `zh-Hant`), and applies at once without a reload.
2. It covers labels, buttons, status and error messages, ghost sentences, coach hints, challenge text, example titles and the tour. MIPS mnemonics, register names and source code stay untranslated. Assembler and runtime error text from `src/core` stays in English (documented limitation).
3. Property tests: every message key exists in both languages; every ghost sentence template keeps the same set of placeholders in both languages.
4. Falls back to English for a missing key and to English when `localStorage` fails.
## Requirement 9: README and acceptance record
1. README documents the tour, CLI, MCP server (with the `mcp.json` snippet), offline install and language switch.
2. `docs/acceptance.md` gets an entry at each v3 checkpoint.
