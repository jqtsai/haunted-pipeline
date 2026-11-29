# Implementation Plan: Haunted Pipeline v8 start view
Conventions for every task:
- Work on local branch `v8-start`; do not push.
- One commit per numbered top-level task. Each commit leaves `npm test` and `npm run build` green.
- Do not change `src/core`, the CLI, MCP server, or `power/`. The full simulator (v7) keeps every feature.
- Non-English strings remain marked machine-translated. Tests run with `--reporter=dot`.

## Tasks
- [x] 1. Start view
  - [x] 1.1 Analysis, gate, copy and view modules; start program as 8 lines; wiring in `main.ts`; back link in the full view.
  - [x] 1.2 Unit tests: numbers equal the simulator's, gate cases, sentences in every language without open placeholders, key parity, glossary terms.
  - [x] 1.3 Existing e2e specs keep testing the full simulator (stored choice in the Playwright config).
  - _Requirements: 1, 2, 3, 4.1_
- [x] 2. Recording mode uses the start view
  - [x] 2.1 `?record=1` shows the start view at 1280 x 720; `?record=1&full=1` keeps the v7 recording layout.
  - [x] 2.2 Update the recording e2e checks and README.
  - _Requirements: 5_
- [x] 3. Tour starts from the start view
  - [x] 3.1 Start tour steps and copy in seven languages; finish action opens the full simulator and its tour.
  - [x] 3.2 Unit tests for the steps.
  - _Requirements: 6_
- [x] 4. Verification
  - [x] 4.1 e2e: start view flows, numbers from the simulator, axe in seven languages (before Run, after Run, forwarding off, tour open), 375 px.
  - [x] 4.2 Screenshots in `docs/screenshots/`, acceptance notes in `docs/acceptance.md`.
  - _Requirements: 4.2, all_
