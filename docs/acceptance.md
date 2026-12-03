# Acceptance record

One entry per checkpoint. The MVP numbers were reconstructed by checking out each checkpoint commit in a clean worktree and running `npx vitest run` and `npm run build`. "Properties" is the number of `fc.assert(` calls under `tests/` at that commit. This file is updated at every v2 checkpoint.

## MVP (spec `haunted-pipeline-mvp`)

### Checkpoint, task 7: assembler complete (commit `a57f491`)
- **Tasks covered:** 1 to 6 (scaffold, ISA tables, lexer and parser, data directives, pseudo-instruction expansion, label resolution and error reporting).
- **Tests:** 11 test files, 99 tests, 15 properties (assembler never throws, `.word` and `.asciiz` layout, `la`/`lw label` hi/lo adjustment, branch ranges).
- **Build:** passes. The bundle is still the placeholder page (0.73 kB JS).
- **Gaps:** no CPU or UI yet.

### Checkpoint, task 12: functional simulator complete (commit `5921e8f`)
- **Tasks covered:** 8 to 11 (registers, memory, ALU, instruction execution and trace, syscalls and console, machine control).
- **Tests:** 18 test files, 166 tests, 45 properties (ALU against BigInt references, overflow and wrapping, shifts, memory round trips, `$zero`, determinism, chunked run equals single run).
- **Build:** passes (placeholder bundle, 0.73 kB JS).
- **Gaps:** no pipeline model or UI yet.

### Checkpoint, task 15: core complete (commit `bb375c5`)
- **Tasks covered:** 13 and 14 (5-stage timing model and totals, hazard records, forwarding invariant, module boundary).
- **Tests:** 23 test files, 209 tests, 54 properties (cycle total formula, forwarding on <= off, stall bounds, HI/LO hazards, hazard records, final state identical with forwarding on, off and in the functional simulator).
- **Build:** passes (placeholder bundle, 0.73 kB JS).
- **Gaps:** no UI yet. Branches resolve in ID only.

### Checkpoint, task 25: final MVP checkpoint (commit `d595b52`)
- **Tasks covered:** 16 to 24 (examples and course-style fixtures, theme and contrast, editor and controls, registers/memory/console panels, timeline and ghosts, forwarding switch and totals, examples picker, accessibility and offline pass, README and deployment).
- **Tests:** 32 test files, 297 tests, 61 properties. Includes the contrast property test, ghost sentence properties, timeline paging properties, a scan of the built site for network calls, a core purity check and a structural accessibility audit.
- **Build:** passes. JS 61.85 kB (21.35 kB gzip), CSS 9.07 kB.
- **External review:** clean `npm ci`, all tests, no runtime network requests, no console errors. The two course-style fixtures of that time (a recursive program and a sort; both replaced on 30 November 2026) assembled, ran and printed the right answers in the UI.
- **Gaps:**
  - A manual pass in a real browser with a screen reader and at 200% zoom had not been done (noted in tasks.md, task 23).
  - Floating point is out of scope, and the assembler reported it as "Unknown register" (fixed in v2).
  - `mult`, `div` and `mul` are single-cycle in EX, a documented simplification.
  - The ghost list repeated identical ghosts (fixed in v2).

## v2 (spec `haunted-pipeline-v2`)

### Checkpoint, task 4: fixes
- **Tasks covered:** 1 (this file), 2 (ghost list grouping), 3 (floating-point error).
- **Tests:** 35 test files, 324 tests, 65 properties. New: grouping (V1: counts add up, indices partition the hazards, first-occurrence order) and floating point (V2: one error per FP line, `$fp` is not FP, never throws).
- **Build:** passes. JS 63.09 kB (21.84 kB gzip).
- **Gaps:** syscalls 3 and 7 (print float, print double) are runtime syscalls and are still reported as an unsupported service at run time, not at assembly time. `.float` and `.double` directives are not given the FP message.

### Checkpoint, task 9: teaching features
- **Tasks covered:** 5 (forwarding paths), 6 (exorcism coach), 7 (branch resolution setting), 8 (exorcism challenges).
- **Tests:** 40 test files, 393 tests, 71 properties. New or extended:
  - V3: forward records exist only with forwarding on, match the cycle gap between producer and consumer, and cover every value read before the producer's WB cycle (both branch settings).
  - V4: the coach's static register access equals what the simulator records in the trace.
  - V5: applying a suggested move to the source gives identical registers, memory, console and status, and at least 1 fewer cycle (load-heavy loops and general programs, both branch settings; about 1,000 generated programs per run across both branch settings; 25 repeated runs with new seeds found no counterexample).
  - V6: the totals formula, on <= off, stall bounds, hazard records and the forwarding invariant now run for branches decided in ID and in MEM. MEM unit tests cover 3 flush cells, `j`/`jal`/`jr`, no branch-data stalls, and the forward path of a branch.
  - V9: each of the 5 challenge levels starts with correct output and too many cycles, and its stored reference solution passes. Progress storage tests cover corrupt data and storage that throws.
- **Build:** passes. JS 76.89 kB (25.96 kB gzip), CSS 10.11 kB.
- **Gaps:**
  - The coach has no memory alias analysis, so a store never moves past a load or store, and it only looks inside one basic block. It checks the move on the real trace, so it can say nothing when the program has not run far enough to show the load-use pair.
  - Equivalence of a suggested move is claimed for runs that end without a runtime error (the order of an overflow and an unaligned access could change).
  - In MEM mode a branch is treated as an EX reader. A course that forwards branch operands differently needs another setting.
  - The new panels are covered by jsdom checks of the pure logic only. They have not been looked at in a real browser yet (planned for task 12).

### Checkpoint, task 14: final v2 checkpoint
- **Tasks covered:** 10 (share link), 11 (SVG export), 12 (visual polish), 13 (README), and everything before.
- **Tests:** clean `npm ci`, then 42 test files, 405 tests, 73 properties. New: V7 share round trip (any string up to 200,000 UTF-16 units, including lone surrogates, a 1 MiB decode limit and damaged links), V8 SVG export (well-formed XML for generated programs in both branch settings, labels for stall, flush, ghosts and forwarding paths), and the contrast property test with one new pair (accent on highlight).
- **Build:** passes. JS 85.15 kB (29.14 kB gzip), CSS 11.02 kB. The offline scan of the build still finds no network calls.
- **Checked in headless Chrome (CDP script, not part of `npm test`):** at 375 px and at 1280 px the page has no horizontal scroll before or after Run, and no console errors. A share link made after loading level 2 reopens with the level 2 program, a damaged link falls back to the default example with a message, and the challenge check reports "8 over the target of 43" for the unedited level 2. This check found a bug present since the MVP: after Run, hidden text inside the wide timeline table made the page 4080 px wide, because `.timeline-wrap` was not a positioned container. Fixed in task 12.
- **Gaps:**
  - The animations (ghost float-in, fade-out on exorcism) were written for `prefers-reduced-motion` but were not watched in a browser. The reduced-motion rules were not exercised.
  - No screenshots were added to `docs/` (optional sub-task 12.3 skipped).
  - The screen reader and 200% zoom pass from the MVP is still not done.
  - Forwarding labels widen some timeline columns, so column widths are uneven on pages with many forwards.
  - Share links for large programs are long (the text is compressed but not shortened below its entropy). Chat apps may cut links over about 8,000 characters, and the UI says so.

## v3 (spec `haunted-pipeline-v3`)
### Checkpoint, task 3: demo and judging
- **Tasks covered:** 1 (guided tour: 7 steps, Next/Back/Esc, focus returns to the button, reduced motion respected, 18 px+ captions), 2 (accessibility pass, Playwright e2e, `e2e` job before deploy).
- **Tests:** 43 test files, 407 tests, 78 properties (new: T1, the tour index stays in range under any Next/Back sequence). e2e: 15 Chromium tests (`npm run e2e`, not part of `npm test`).
- **axe (serious or critical):** 0 violations on first load, after Run, with forwarding off, with the tour open (step 1 and step 3), and with a challenge loaded.
- **Found and fixed by axe:** `label-content-name-mismatch` on every ghost button in the timeline (the accessible name did not start with the visible "stall"/"flush"). The name now starts with the visible text.
- **Timeline:** fixed table layout, equal 3.5 rem cycle columns (tested), forwarding shown as a short label ("MEM", "WB") with the full path in the tooltip and the accessible text.
- **Zoom:** at a 640 CSS px viewport (1280 px at 200%), no page-level horizontal scroll on first load, after Run and with the tour open.
- **Build:** passes. JS 90.25 kB (30.83 kB gzip).
- **Gaps:** no manual run with a real screen reader (VoiceOver/NVDA). The screen reader pass is structural: landmarks, heading order, live regions, table captions and header scopes are asserted by e2e tests.
### Checkpoint, task 7: beyond the browser
- **Tasks covered:** 4 (CLI), 5 (MCP server), 6 (steering file and hook).
- **Tests:** 48 test files, 427 tests, 81 properties (new: C1, the CLI report never throws and group counts add up to the ghost total; C2, exit code 0 iff the program exited). e2e: 15 Chromium tests, all passing.
- **CLI:** `node bin/haunted-pipeline.mjs file.s [--input "1 2 3"] [--no-forwarding] [--branch ID|MEM] [--json]`, 62 kB bundle. Tests run it on `loop-sum`, the course-style fixtures and the other examples, plus assembly errors (`file:line:column`), a divide-by-zero, missing input, a missing file and bad options (all exit 1).
- **MCP server:** `node mcp/server.mjs` (1.4 MB, official SDK bundled). A test starts it over stdio, lists `assemble`, `run_program`, `explain_hazards`, and calls `run_program` on loop-sum (output `55`, 71 cycles with forwarding, 106 without). Nothing is written under `.kiro/settings`; the README gives the `mcp.json` snippet.
- **Freshness:** `tests/tools/fresh.test.ts` rebuilds both bundles in memory and fails if the committed files differ from the sources.
- **New Kiro artifacts:** steering file `.kiro/steering/accessibility.md` (`inclusion: always`, WCAG 2.2 AA rules) and hook `.kiro/hooks/e2e-on-save.json` (runs `npm run e2e` when a file under `tests/e2e/` is saved). The existing `test-on-save` hook also matches `tests/e2e/`, so such a save runs `npm test` as well.
- **Build:** passes. JS 90.25 kB (30.83 kB gzip).
- **Gaps:** the CLI and MCP always answer in English. The MCP server was tested with the SDK client, not inside Kiro itself.
### Checkpoint, task 11: students' daily use
- **Tasks covered:** 8 (open, drag-and-drop and download `.s` files), 9 (installable offline app), 10 (Traditional Chinese UI).
- **Tests:** 52 test files, 453 tests, 89 properties. New: F1 (`validateFile`: over 200 KB or a NUL byte is rejected, valid text comes back unchanged), P1 (every precache entry starts with the base and exists in the build; manifest `start_url`, `scope` and icons are under the base), I1 (both languages have the same message keys), I2 (every message, ghost sentence templates included, keeps the same placeholders in both languages), I3 (`t` with an unknown key returns the key and never throws). Also: every literal `t('...')` key in `src/ui` exists in the catalogue, example and challenge text exists in both languages, and every Chinese ghost sentence is complete (no unfilled placeholder).
- **e2e:** 24 Chromium tests, all passing (`npm run e2e`): axe, structure, keyboard, files, language, offline.
- **axe (serious or critical):** 0 violations in English (first load, after Run, forwarding off, tour open, challenge loaded) and in Chinese (first load, after Run, forwarding off, tour open, challenge loaded).
- **Offline:** the build writes `manifest.webmanifest` and `sw.js` under `/haunted-pipeline/`. An e2e test loads the site once, cuts the network, reloads, runs loop-sum and gets `55`. This found a real bug: cache lookups missed for module scripts because of the `Vary` header, so the offline page had no JavaScript. The worker now matches with `ignoreVary`. The no-network scan still passes, with one narrow allowance for `fetch(event.request)` in `sw.js` only.
- **Language:** English default, 繁體中文 on request. The choice is stored in `localStorage` and sets `<html lang>` (`en` or `zh-Hant`). Switching rebuilds the panels at once: the program text, forwarding and branch settings stay, a finished run is dropped, and focus returns to the switch. An open tour is closed first.
- **Build:** passes. JS 122.94 kB (42.65 kB gzip), CSS 12.11 kB. The JS grew by about 30 kB, mostly the two message catalogues.
- **Gaps:**
  - Assembler and runtime error text from `src/core` stays in English, as does the SVG export, the CLI and the MCP server.
  - A language switch drops a finished run, so the student presses Run again.
  - The Chinese wording was written by the assistant and has not been reviewed by a native reader.
  - Still no manual pass with a real screen reader.
### Checkpoint, task 12: final v3 checkpoint
- **Tasks covered:** 1 to 12 (tour, accessibility and e2e, CLI, MCP server, steering and hook, files, offline app, Traditional Chinese, README).
- **Clean clone:** `git clone`, `npm ci`, `npm test` (52 files, 453 tests), `npm run build` and `npm run e2e` (24 tests) all pass, and `node bin/haunted-pipeline.mjs src/examples/loop-sum.s` prints `55`.
- **Counts:** 52 test files, 453 tests, 89 `fc.assert(` properties, 24 e2e tests (6 files in `tests/e2e/`).
- **axe:** 0 serious or critical violations in every tested state, in English and in Chinese.
- **Build:** JS 122.94 kB (42.65 kB gzip), CSS 12.11 kB. `bin/haunted-pipeline.mjs` 106 kB, `mcp/server.mjs` 1.47 MB (SDK bundled).
- **Defects found by the new checks:** axe found ghost buttons whose accessible name did not start with their visible text. The offline e2e found that the page had no JavaScript offline, because cache lookups for module scripts missed on the `Vary` header. Both are fixed.
- **Gaps:** see the task 3 and task 11 entries. Not done by hand: a screen reader pass, a native-speaker review of the Chinese text, and installing the app from Chrome's install prompt.
## v4 (spec `haunted-pipeline-v4`)
### Checkpoint, task 3: time travel and floating point
- **Tasks covered:** 0 (spec, steering update), 1 (time-travel debugging), 2 (floating point).
- **Tests:** 53 test files, 475 tests, 101 `fc.assert(` properties. New:
  - V4-1 to V4-5 (time travel): back one cycle and forward again gives an identical state; a jump to cycle n equals a fresh machine run for the instructions retired by n, for any order of jumps; cycle 0 is the reset state and the last cycle is the final state; at most 64 checkpoints and less than one interval replayed per jump (checked on a sorting fixture with 41 values, more than 800 instructions, and on a 90,000-instruction loop); ghosts at cycle n are exactly the hazards that start by n.
  - V4-6 to V4-11 (floating point): `add/sub/mul/div/sqrt/abs/neg .s/.d` bit-exact against a DataView reference; `mtc1`/`mfc1` and `s.d`/`l.d` are identities (NaN payloads included); `cvt.d.s` then `cvt.s.d` returns every non-NaN single; `c.eq/c.lt/c.le` and `bc1t/bc1f` follow the JS comparison (false with NaN); Java text reads back to the same value with the right layout; generated FP programs end in the same state in every pipeline setting; the assembler never throws on FP-flavoured text.
  - A fixture of 400 values printed by a real JVM (`tests/fixtures/java-tostring.txt`) checks `Double.toString` and `Float.toString` text exactly. A one-off check against 20,000 doubles and 20,000 floats found 41 mismatches first: exact decimal ties, where Java keeps the even digit and JS `toPrecision` rounds up. Fixed with an exact BigInt tie test; 0 mismatches after the fix. This was found by the Java comparison script, not by a property test.
- **Floating-point fixture:** the fixture of that time assembled and ran, with hand-checked output in its test. MARS 4.5 printed the same text for its inputs. That was measured before the fixtures were replaced on 30 November 2026; it has not been repeated for the new `fp-smooth.s`.
- **MARS source consulted:** the jar ships its Java source. It showed three behaviours the first draft of the steering file got wrong or left out, now in `mips-subset.md`: `cvt.w` truncates like a Java `(int)` cast (the draft said round to nearest even), `abs`/`neg` are sign-bit operations, and an infinite `add.s` result (only `add.s`) is an arithmetic overflow.
- **e2e:** 27 Chromium tests, all passing. New: time travel with the keyboard (Home, Left/Right, End on the buttons and the slider, Go to cycle, a single key outside the group does nothing), axe at an earlier cycle in English and Chinese, the floating-point fixture in the page with the FP panel, axe with the FP panel in both languages, 375 px. The Playwright timeout was raised to 90 s because axe on a full 200-row timeline page takes 20 to 30 s; no rule was disabled.
- **axe (serious or critical):** 0 in every tested state, English and Chinese.
- **Build:** JS 146.37 kB (50.42 kB gzip), CSS 13.1 kB.
- **Gaps:**
  - Time travel shows memory and console effects when an instruction reaches WB (a simplification, said in the panel help).
  - A program waiting for input can be viewed at earlier cycles, but the replay stops where the input ran out.
  - `.float` literals are parsed as a double and then rounded to single, so a literal exactly between two floats after double rounding could differ from Java's direct `Float.parseFloat` (not seen in tests).
  - An odd register in a double instruction is an assembly error here; MARS reports it when the instruction runs.
### Checkpoint, task 6: MARS compatibility and differential test
- **Tasks covered:** 4 (`.half`, `.eqv`, syscalls 8, 9, 12, 17, input one line per read, delayed branching in the machine, the pipeline, the UI, the CLI and the MCP server), 5 (differential test against MARS 4.5).
- **Tests:** 55 test files, 496 tests, 107 `fc.assert(` properties. New: V4-12 (`.eqv` equals substituting by hand), V4-13 (data layout of `.byte .half .word .float .double .ascii .space .align` equals a little-endian reference with MARS alignment), V4-14 (a program reading n integers gets exactly the lines given, for any run chunking), V4-15 (sbrk blocks are word-aligned, increasing, never overlap), V4-16 (a nop after every branch and jump with delayed branching on means the same as the original with it off), V4-17 (with delayed branching, flush cycles are (penalty - 1) per taken transfer, the totals formula holds, and time travel replays with the setting).
- **Differential test (`npm run mars-diff`, not in `npm test` or CI; counts measured before the fixtures were replaced on 30 November 2026):** default run 56 of 56 programs identical (examples, fixtures with 1 to 3 inputs each, the 10 challenge programs, 10 integer, 10 FP, 5 delayed-branching and 5 unsafe generated programs). A larger run of 626 programs: 626 identical. `--self-test` corrupts our side of every case and all 56 are detected. Jar URL and SHA-256 are in `docs/mars-differential.md`; `tools/mars/` is gitignored.
- **Defects found by the differential test and fixed:** the expansions of `blt/bgt/ble/bge` with an immediate, 3-operand `div`/`rem` (MARS adds a zero check and a `break`), `b` (`bgez $zero`), and `l.d/s.d/l.s/s.s` with an offset all differed from MARS's `PseudoOps.txt`, which changed `$at` or every later address. Real `div` by zero now leaves HI and LO unchanged (MARS: no exception). Each is described in `docs/mars-differential.md`.
- **Defect found by a property test:** V4-13 failed on its first run with the counterexample `.space 1`, `.align 0`, `.align 1`, `.word 0`. The cause was a rule present since the MVP: `.align 0` turned automatic alignment off for one directive only, while MARS keeps it off until the next `.data` (`Assembler.java`, and checked with the MARS jar: labels at +1, +5 and, after a new `.data`, +12). Fixed in commit `e2d9031`, with a comment in `directives.ts`.
- **e2e:** 28 Chromium tests, all passing. New: delayed-branching switch and a line of text for syscall 8, axe in both languages.
- **Build:** JS 154.25 kB (52.80 kB gzip), CSS 13.10 kB.
- **Gaps:** an odd register in a double instruction is an assembly error here and a runtime error in MARS; address expressions such as `label+100` are not supported; a read syscall with no input left waits here, while MARS command-line mode crashes or reads "0". All are listed in `docs/mars-differential.md`.
### Checkpoint, task 9: cache and branch prediction
- **Tasks covered:** 7 (Haunted Cache), 8 (branch prediction).
- **Tests:** 58 test files, 557 tests, 116 `fc.assert(` properties. New:
  - V4-18 to V4-22 (cache): hits + misses = accesses = the trace's memory accesses, one reason per miss, AMAT formula; turning the cache on or changing any setting leaves registers, memory, console, trace and cycles identical; compulsory misses = distinct blocks, fully associative misses never rise with capacity and have no conflict misses, a cache that holds everything has only compulsory misses; write-through writes every store and write-back never more; the cache at instruction k rebuilt from events equals a fresh simulation of the first k instructions.
  - V4-23: both cache levels start with the right output and too many misses (64 misses, target 16; 32 misses of which 24 conflict, target 12), and their stored solutions pass (16 and 11).
  - V4-24 to V4-27 (prediction): 1-bit and 2-bit automata equal hand-written transition tables, the index is below the table size; predictor none gives exactly the v3 schedule; branch flush cycles = mispredicts x penalty and jumps still flush; a counted loop mispredicts at most twice.
  - V4-26: the timing, hazard-record, forwarding-invariant, forward-path and coach properties now run for 6 settings (branches decided in ID and MEM, each with no predictor, a 1-bit predictor of 4 entries and a 2-bit predictor of 16 entries). P19 (ghost sentences) covers mispredict ghosts.
- **e2e:** 30 Chromium tests, all passing. New: the cache panel (a level, miss ghosts with reasons, contents at an earlier cycle, the challenge check, changing a setting leaves the cycle totals unchanged) and branch prediction (mispredict ghosts, the predictor table at cycle 0 and at the end), axe in both languages and 375 px.
- **Found and fixed by axe:** `landmark-unique` (moderate, so it never failed the serious/critical check): the scrolling tables of the registers and timeline panels had the same accessible name as their panel. They now have their own names. The language switch also dropped the cache and predictor settings; they are now carried like forwarding.
- **Build:** JS 184.07 kB (61.69 kB gzip).
- **Gaps:**
  - axe cannot scan a full 200-row timeline page of about 220 cycle columns (55,000 DOM nodes): headless Chromium runs out of memory and the page crashes. The cache e2e runs axe on the live page before moving to that page; axe at an earlier cycle is covered by the time-travel test on loop-sum. The page size of 200 rows is an MVP requirement and was not changed.
  - The cache adds no cycles to the pipeline (an overlay, said in the panel); AMAT is reported separately.
  - Cache challenge progress is not stored (the pipeline levels' progress is).
  - A predictor assumes the branch target is known in time, so a correctly predicted taken branch costs nothing.
### Task 13: custom agent and its review of v4
- **Kiro documentation read (2026-11-25):** `kiro.dev/docs/powers/` (Powers are installable packages with a `plugin.json` manifest, optional `skills/` and `mcp.json`, activated by keywords; creating them is supported in the IDE and CLI v3) and `kiro.dev/docs/custom-agents/` with its configuration reference (workspace agents are Markdown or JSON files in `.kiro/agents/`; front matter `name`, `description`, `tools`, `permissions.rules` with `capability`/`match`/`effect`, `resources`, `welcomeMessage`; the body is the system prompt).
- **Supported here:** yes. This Kiro IDE session lists the workspace agent as an invocable sub-agent. A Power was not created: the project's only tool integration is its own MCP server, and the owner adds its `mcp.json` entry by hand (snippet in the README and the final report).
- **The agent:** `.kiro/agents/pipeline-reviewer.md`, written with Kiro's built-in custom-agent-creator and then corrected by hand: its first `permissions` block used a guessed `tool`/`allow`/`deny` shape, replaced with the documented `capability`/`match`/`effect` rules. Tools `read` and `shell`; shell allowed only for `git diff/log/show`, `npx vitest run` and the CLI; `git push/commit/reset` and `rm` denied; writes denied outside `/tmp`. Resources: `mips-subset.md`, `accessibility.md`, the v4 requirements and design.
- **Review run:** range `9f0d975..HEAD`, paths `src/core`, `src/ui/ghostText.ts`, `src/ui/i18n`, `src/cli`, `src/teacher`. The agent read the code and ran small programs through the CLI. Its 13 findings and what was done:
  1. **Bug, fixed.** Cache miss classification called every miss to a never-filled block "compulsory": with write-through (no-write-allocate) a store miss does not fill, so a later load miss to the same block was also called a first touch. design.md section 5 says compulsory means "never referenced before". Fixed in `src/core/cache/index.ts` (a `referenced` set updated on every access). New property **V4-20b** (compulsory misses = distinct blocks under both write policies) fails on the old code with a 2-access counterexample and passes now. V4-20 had only checked write-back.
  2. **Inaccuracy, fixed.** The conflict-miss sentence said "the cache had room elsewhere", which the classifier never checks. Now: "another block mapped to the same set pushed it out; a fully associative cache of the same size would still hold it" (both languages).
  3. **Spec reading, decided by the owner after the review: follow the steering (fixed after task 15, see "After the final checkpoint" below).** Steering says "j/jal/jr: resolved in ID, 1 flushed instruction", while the v2 "Branch decided in MEM" setting (v2 design and the UI help text: "MEM: 3 flushed instructions on a taken branch or jump") also moves jumps to MEM. Behaviour unchanged since v2; the owner decides whether jumps should always cost 1.
  4. **Documentation, fixed.** Steering listed syscall reads only for services 1, 4 and 11; it now lists the reads and writes of the new services (8, 9, 17, 2, 3, 5, 6, 7, 12), matching `syscalls.ts`.
  5. **Wording, fixed.** Under a predictor, a mispredicted `div`/`rem` zero check got the generic sentence about "the branch on line N" (a branch the student never wrote). New sentence `g.mispredictDivCheck` names the divide.
  6. **Wording, fixed.** The branch-data ghost on the zero check now says "the zero check of the div on line N", and the control ghost says the divide ran on that line instead of "continued at line N".
  7. **Wording, not changed.** A branch-data stall without forwarding has no "forwarding would shorten this" hint, unlike load-use. Changing it needs a new hazard field; left as a suggestion.
  8. **Design mismatch, fixed.** design.md now quotes the mispredict sentence as implemented.
  9 to 13. **Confirmed correct:** stall and flush counts in every setting (including delayed branching: 0 in ID, 2 in MEM), predictor initial states, transitions and indexing, every MARS pseudo-instruction expansion (one program cross-checked with MARS: 18 words both), 398 message keys with matching placeholders in both languages, and the cache model's LRU, write policies and AMAT.
- **Not reviewed by the agent:** accessible names in the UI, `ldc1`/`sdc1` alignment errors, teacher mode and the forwarding invariant (all covered by tests).
### Task 11: mutation testing (Stryker)
- **Measured before the fixtures were replaced on 30 November 2026.** Every mutation score and mutant count in this document was measured with the old fixtures and has not been recomputed.
- **Setup:** `@stryker-mutator/core` and `@stryker-mutator/vitest-runner` 10.1.1 (dev dependencies), `stryker.config.json`, `npm run mutate`. Not part of `npm test` or CI. Reports in `reports/mutation/` (gitignored), with an incremental file so an interrupted run resumes.
- **Adjustments needed to run at all, all recorded in the config comments:**
  - TypeScript 7 (the native compiler) has no JavaScript API, which Stryker uses to rewrite `tsconfig.json`. `tsconfigFile` points at a file that does not exist, so that step is skipped; Vitest compiles TypeScript itself.
  - `vitest.stryker.config.ts` leaves out the 9 test files that read source files or committed bundles, or spawn the bundled CLI and MCP server (they cannot see an in-memory mutant).
  - Every fast-check property runs at most 20 times during mutation testing (`tests/helpers/fast-check-capped.ts`, aliased only in that config). With the full counts the first estimate was over 35 hours. `npm test` keeps the full counts. The coach property that requires "more than 20 suggestions in 250 programs" now scales its threshold with the number of runs, because at 20 runs it could not be met.
  - 4 workers, not 7: with 7 the machine stopped answering shell commands.
- **Scope:** all of `src/core` (31 files, 4,715 mutants).
- **Score before and after the fixes:**
| Module | Before | After |
|---|---|---|
| assembler | 82.99% | 83.14% |
| cpu | 80.48% | 89.76% |
| pipeline | 75.94% | 81.14% |
| cache | 75.49% | 92.61% |
| timetravel | 66.07% | 85.71% |
| isa.ts | 68.14% | 89.82% |
| fpAccess.ts | 37.66% | 98.70% |
| **all of src/core** | **78.99%** (3,599 killed, 104 timeout, 829 survived, 156 no coverage) | **85.96%** (3,961 killed, 85 timeout, 578 survived, 83 no coverage; 87.50% of covered code) |
  A few mutants switch between "timeout" and "survived" from run to run (the pipeline and assembler scores moved by 0.1 between two runs with no code change); the totals above are from the last run.
- **Surviving mutants that were fixed, and the test that now kills them:**
  - Ops that could be swapped for another op with no test failing (for example `nor` emptied, `sltu` removed, `sub` with the wrong message, `sub.d`, `sqrt.d`, `mov.s`, `neg.d`, `cvt.s.w`, `cvt.w.d` removed, `bc1t`/`bc1f` reading the wrong condition code), `bgtz`/`bgez`/`bc1f` dropped from the ID readers, store and branch kinds, the byte size of `lbu`/`sb`, the exact runtime error messages, `Memory.entries()` order, `pendingInput`, `changedFp`, checkpoint restore of the console, a jump in a delay slot: `tests/core/cpu/semantics-table.test.ts` (one hand-worked value per instruction, 78 checks).
  - Rounding boundaries of `trunc/round/ceil/floor.w` (`<` vs `<=` at -2^31 and 2^31-1, half to even, NaN and infinity), `compare`, `negBits` of 0: the same file.
  - The exact-tie branch of the Java number formatter could be disabled with no test failing: `tests/fixtures/java-tostring-ties.txt`, 120 values picked from 200,000 printed by a real JVM because each one is an exact decimal tie (checked: disabling the branch fails the test).
  - Every entry of the FP operand-width and register-access tables (an entry could be removed or set to a wrong width): `tests/core/fp/fp-access.test.ts`.
  - Hazard fields `producerPseudo`, `consumerPseudo`, `prediction`; the stalled and flushed flags of the stage view; `cycleOfRetire`; checkpoint eviction when the interval doubles: `tests/core/pipeline/moment-hazards.test.ts`.
  - Cache: write-back dirty eviction and end-of-run counts (only bounded before), validation boundaries, the shadow cache's capacity (`>` vs `>=`), the tag value, no-write-allocate in `cacheAt`: `tests/core/cache/cache-exact.test.ts`.
- **Survivors left, by kind (578):** 218 conditional-expression, 91 string-literal, 77 equality-operator and 42 logical-operator mutants make up most of them. By file: `pipeline/coach.ts` 88 (the v2 coach: removing one of its safety checks only makes it suggest fewer moves, and its property V5 checks that every suggestion is correct, not that every possible one is found), `assembler/lexer.ts` 79 and `directives.ts` 64 (error branches whose exact message or column is not asserted, and checks that a later pass repeats), `assembler/pseudo.ts` 64, `cpu/javaFormat.ts` 33 (mostly equivalent: lengths and loops that give the same digits), `cpu/syscalls.ts` 32 and `cache/index.ts` 19 (validation messages, which the UI never shows because it offers only valid choices). Not fixed in this round; the HTML report in `reports/mutation/` lists each one.
### Checkpoint, task 12: teacher mode and mutation testing
- **Tasks covered:** 10 (teacher mode), 11 (mutation testing), and 13 (custom agent, done before this checkpoint; its entry is above).
- **Tests at commit `7941ada`:** 64 test files, 723 tests, 123 `fc.assert(` properties. New since task 9: V4-28 to V4-30 (teacher mode: pack parsing never throws and names a JSON path, `compareOutput` ignores only line endings, trailing whitespace and trailing blank lines, the score is passed over cases and the JSON report parses back), V4-20b (compulsory misses under both write policies), the semantics table, the FP table tests, the stage-view and checkpoint tests, the exact cache tests and the JVM tie fixture. Measured in a separate worktree of that commit; the only failure there was the bundle-freshness test, because the worktree's `node_modules` is a symlink and esbuild writes its path into comments of the MCP bundle (the CLI bundle and, in the main checkout, both bundles are fresh).
- **Teacher mode:** `node bin/haunted-pipeline.mjs grade docs/examples/sum-pack docs/examples/submissions` grades 4 sample submissions: `alice.s` 3/3, `bob.s` 1/3 (wrong output, first differing line named), `carol.asm` 2/3 (279 cycles over the limit of 100), `dave.s` 0/3 (assembly error at line 5, column 20). Exit codes 0, 1 and 2 are tested.
- **Mutation score of `src/core`:** 78.99% before, 85.96% after (details in the task 11 entry; measured before the fixtures were replaced on 30 November 2026).
- **e2e:** 30 Chromium tests, all passing on an idle machine. While Stryker ran with 7 workers, 4 e2e tests timed out; the same tests pass when it is not running.
- **Build:** passes. The JS size was not measured at this commit (teacher mode and the mutation tooling are not part of the page; task 13 changed a few UI sentences). The final checkpoint gives the size.
- **Gaps:** 578 mutants survive (listed by kind and file in the task 11 entry). Teacher-mode reports are English only.
### Checkpoint, task 15: final v4 checkpoint
- **Tasks covered:** 0 to 15 (spec and steering, time travel, floating point, MARS compatibility, MARS differential test, Haunted Cache, branch prediction, teacher mode, mutation testing, custom agent, demo and README).
- **Clean clone:** `git clone`, `npm ci`, `npm test` (65 files, 724 tests), `npm run build` and `npm run e2e` (32 tests) all pass. `node bin/haunted-pipeline.mjs src/examples/loop-sum.s` prints `55` and `src/examples/fp-average.s` prints `2.875`. The MARS jar is not in the clone (`tools/mars/` is gitignored).
- **Counts:** 65 test files, 724 tests, 125 `fc.assert(` properties, 32 e2e tests in 7 files. v3 ended at 52 files, 453 tests, 89 properties and 24 e2e tests.
- **axe (serious or critical):** 0 violations in every tested state, in English and in Chinese: first load, after Run, forwarding off, tour open, challenge loaded, an earlier cycle (time travel), the FP panel, delayed branching, the cache panel with miss ghosts, branch prediction, and recording mode. No page-level horizontal scroll at 375 px with the new panels, nor at 640 CSS px (1280 px at 200%). One known gap: axe runs out of memory on a full 200-row timeline page with about 220 cycle columns, so that single view is not scanned (task 9 entry).
- **MARS differential (final run, `npm run mars-diff`; measured before the fixtures were replaced on 30 November 2026):** 57 of 57 programs identical (examples, fixtures with 1 to 3 inputs, 10 challenge programs, 10 integer, 10 FP, 5 delayed-branching and 5 unsafe generated programs); self-test detects all 57 corrupted cases. Largest run: 626 of 626 identical.
- **Mutation score of `src/core`:** 85.96% (87.50% of covered code), up from 78.99% (task 11 entry; measured before the fixtures were replaced on 30 November 2026).
- **Build:** JS 189.88 kB (63.35 kB gzip), CSS 14.20 kB (3.82 kB gzip). v3 ended at 122.94 kB. `bin/haunted-pipeline.mjs` 181 kB, `mcp/server.mjs` 1.53 MB (SDK bundled).
- **e2e note:** the floating-point e2e test runs axe twice on a full timeline page and is marked `test.slow()` (Playwright's 3x timeout); it passed in 52 s alone and timed out once at 90 s with 4 parallel workers.
- **Open decision for the owner:** with "Branch decided in MEM", `j`, `jal` and `jr` also flush 3 instructions (since v2), while the steering file says jumps are resolved in ID (pipeline-reviewer finding 3). Decided and fixed afterwards: see the next entry.
- **Not done by hand:** a screen reader pass, a native-speaker review of the Chinese text, installing the app from Chrome's prompt, and watching the demo in recording mode on a real screen.
### After the final checkpoint: jumps in MEM mode follow the steering
- **Decision (owner):** `j`, `jal` and `jr` are resolved in ID and flush 1 instruction whatever "Branch decided in" says; only conditional branches follow the setting. This closes pipeline-reviewer finding 3. Since v2 the MEM setting had also charged jumps 3 cycles and made `jr` read in EX.
- **Change:** `src/core/pipeline/timing.ts` takes the flush penalty per transfer (`flushPenalty` in `types.ts`: the setting for a conditional branch, 1 for a jump), and in MEM mode only conditional branches read in EX; `jr` keeps reading `$ra` in ID, with branch-data stalls and `EX/MEM -> ID` forwarding. With delayed branching a jump now costs 0 in both settings. No CPU behaviour changed, so registers, memory and output are identical; only MEM-mode cycle counts of programs with jumps drop.
- **Tests:** new property **V4-33** (`tests/core/pipeline/jumps.property.test.ts`; fails on the old scheduler, passes now). Updated to the rule: P16 (flush size per producer kind), V4-17, V4-25, V4-27, the MEM unit tests (`j L` flushes 1, `jal`/`jr`/`j` flush 3 in total instead of 9, `jr` waits 1 cycle after `la $ra` in MEM mode), and the delayed-branching unit test (MEM mode now flushes 2, only for the `beq`).
- **Text:** the branch setting's help, its status message and the footer (both languages), the README pipeline conventions and the MCP tool description now say the setting is for conditional branches. Ghost sentences already used each hazard's real flush count, and the coach has no flush count, so neither needed a change.
## v5 (spec `haunted-pipeline-v5`)
### Task 0: lighter save hooks
- **Why:** with the v4 hooks every save under `src/` or `tests/` started the full `npm test` (65 files, 724 tests) and every save under `tests/e2e/` started the full `npm run e2e` (32 tests with a production build). Saving several files in a row stacked these runs and overloaded the owner's laptop. `tech.md` now says heavy runs belong on GitHub.
- **Change:** `test-on-save.json` runs `npx vitest run --changed` (only the tests related to uncommitted changes). `e2e-on-save.json` runs `npx playwright test --only-changed --workers=1` (only specs changed since HEAD, one worker). The full `npm test` runs once at the end of each task; the full e2e runs on GitHub Actions or the Codespace.
### Task 1: language architecture
- **Registry:** `src/ui/i18n/registry.ts` lists the languages; `langs/<code>.ts` holds one language each (code, `<html lang>` value, Intl locale, native name, browser tags, messages). `t` falls back to English and warns once per language and key in a development build. `tn` uses `Intl.PluralRules`; `formatNumber`, `formatDecimal` and `formatPercent` use `Intl.NumberFormat`. `detectLang` chooses `?lang=`, then the stored choice, then the browser languages, then English. The switch is a native select with each option in its own language.
- **Tests:** the i18n property tests loop over every registered language (same keys, same placeholders, not empty, mostly different from English, untranslated terms kept, ghost sentences complete); `tests/ui/i18n.detect.property.test.ts` covers language detection.
### Task 2: new languages
- **Added:** 简体中文 (`zh-CN`), 日本語 (`ja`), 한국어 (`ko`), Español (`es`) and Tiếng Việt (`vi`), each with a glossary in `docs/i18n/` that `tests/ui/i18n.glossary.test.ts` checks against the messages.
- **Not reviewed:** these five translations were written by an AI model (Kiro). **No native speaker has reviewed any of them.** The Traditional Chinese text (v3) was also written by an AI model and has not been reviewed either (corrected 2026-11-27: an earlier version of this line said the project author wrote it; the owner confirmed it was AI-written). Do not describe any of them as reviewed.
- **Known weakness:** the Korean and Japanese ghost sentences are assembled from pieces (a subject phrase, a reason phrase, a count), and the pieces were written to read naturally for the common cases; unusual combinations may read stiffly. Spanish has no separate form for exact millions ("1.000.000 ciclos" instead of "1 millón de ciclos"). Vietnamese keeps the English words stall, flush, forwarding, hazard and cache on purpose (see `docs/i18n/vi.md`).
### Task 3: text that was English only
- **Errors:** every assembler and runtime error carries a `code` and `args` (`src/core/messages.ts`); the English `message` stays in the core data. The UI, the CLI and the teacher report show it through `src/ui/errorText.ts` in the chosen language. `tests/core/messages.test.ts` reaches every code and checks the English text equals the template filled with the arguments.
- **CLI, teacher mode, MCP:** `--lang CODE` on the CLI and on `grade`, and a `lang` argument on the three MCP tools (`tests/cli/lang.test.ts`). Only human text changes; JSON field names, PASS/FAIL, badges and exit codes do not.
- **Gaps:** the coach sentence, ghost sentences and tour text were already in the catalogues (v3, v4). The share-link error text comes from the browser-only code and is translated. The CLI usage line and option errors stay English.
### Task 4: per-language verification
- **e2e (`tests/e2e/i18n.spec.ts`):** for each of the seven languages: `?lang=` selects it (`<html lang>`, native name in the switch), axe in four states (first load, after Run, tour open, challenge loaded), and at 375 and 640 CSS px no page-level horizontal scroll and no control whose text is wider or taller than its box, truncated with an ellipsis, or past the viewport (first load, after Run, tour, challenge). Also: stored choice, `?lang=` over storage, browser language, unknown value, every option written in its own language.
- **Found and fixed by this test:** at 375 px, Spanish (the branch predictor select) and Vietnamese (the examples select) made the page 15 to 21 px too wide, because a select is as wide as its longest option. Fix in `theme.css`: selects get `max-width: 100%`, `.switch` wraps, and header items get `max-width: 100%; min-width: 0`. No font size was reduced.
- **Run on:** GitHub Codespace, not the owner's laptop (`tech.md`).
### Task 5: surviving mutants in `lexer.ts` and `coach.ts`
- **Run on:** the Codespace, `npx stryker run --mutate <file>`, one file per run (two `--mutate` flags only keep the last). Mutants whose behaviour a user can see got an assertion; defensive branches were left alone.
- **`assembler/lexer.ts`:** 76.37% before (235 killed, 30 timeout, 75 survived, 7 not covered), **88.76%** after (280 killed, 28 timeout, 39 survived, 0 not covered). New: `tests/core/assembler/lexer.behaviour.test.ts` (35 tests): signs and bases of integer literals, which text is a float, the exact malformed-number text and its 40-character cut, how a control character is shown (`U+001F`), BMP and astral code points keeping the next column, and the unterminated and escape messages with their codes.
- **`pipeline/coach.ts`:** 67.96% before (245 killed, 1 timeout, 88 survived, 28 not covered), **80.66%** after (291 killed, 1 timeout, 65 survived, 5 not covered). New: `tests/core/pipeline/coach.behaviour.test.ts` (38 tests): the register and memory sets of every instruction family (including HI and LO for `mul`, `mult`, `mfhi` and `mflo`, `$ra` for `jal`, `$v0` and `$a0` for `syscall`, the condition flag for `bc1t`), the conflict truth table, and the exact lines, saved cycles and sentence of a suggestion.
- **Left alone:** the 65 coach and 39 lexer survivors are mostly defensive checks (`=== undefined` guards after an index, a label check that a second guard repeats), string literals of `case` labels, and fast-check runs capped at 20 during mutation (so a property cannot reach some branches). Killing them would need tests that restate the code, not tests of behaviour.
- **Caveat:** a first "after" run for coach was started before the new test file had reached the Codespace (252 tests in both runs) and gave 68.23% against 67.96%; that pair shows the run-to-run noise, not an effect of the tests. The 80.66% run ran 290 tests at commit `c638d2b`.
### Checkpoint, task 6: final v5 checkpoint
- **Counts:** 72 test files, 902 tests, 130 `fc.assert(` properties, 64 e2e tests in 8 files. v4 ended at 65 files, 724 tests, 125 properties, 32 e2e tests.
- **e2e (Codespace, branch `v5`):** 64 of 64 pass when run with one worker. With 3 workers the Codespace ran out of memory: axe on the timeline page crashed or timed out in 3 tests (the Chinese axe test, the floating-point test and the cache test), all of which pass alone (the same limit as in the v4 note). Use `--workers=1` for the full suite on a Codespace.
- **axe (serious or critical), every language:** 0 violations in English, 繁體中文, 简体中文, 日本語, 한국어, Español and Tiếng Việt, in four states each: first load, after Run, tour open, challenge loaded. The older English and Traditional Chinese checks in `axe.spec.ts`, `language.spec.ts` and `v4.spec.ts` still pass.
- **Layout:** no page-level horizontal scroll and no clipped control text at 375 px and 640 px in all seven languages, in the same four states.
- **MARS differential (Codespace, `npm run mars-diff`; measured before the fixtures were replaced on 30 November 2026):** 57 of 57 programs identical. The jar was downloaded in the Codespace and its SHA-256 is checked by the script; the Codespace's copy of `docs/mars-differential.md` was restored, nothing changed.
- **Build:** JS 393.36 kB (122.34 kB gzip), CSS 14.32 kB. v4 ended at 189.88 kB (63.35 kB gzip). All seven catalogues, and the error templates, are in the main bundle. `bin/haunted-pipeline.mjs` 487 kB, `mcp/server.mjs` 1.83 MB.
- **Known gaps:**
  - **No translation has been reviewed by a native speaker.** The five new languages are AI translations; the Traditional Chinese text was also written by an AI model (corrected 2026-11-27, see above) and has not been reviewed.
  - Japanese and Korean ghost sentences are assembled from phrase pieces and may read stiffly in unusual combinations. Spanish uses digits grouped by `Intl` (1.000.000), not words.
  - The CLI usage line and option error messages stay English.
  - No screen reader pass in any language; the accessible names were checked with axe and the structural audit only.
  - Each language's strings are in the main bundle (about 200 kB more JavaScript than v4). Loading a language on demand would shrink it but needs an asynchronous language switch.
  - The new e2e specs add about 4 minutes on a Codespace with one worker.
## v6 (spec `haunted-pipeline-v6-first-look`)
### Task 2: simple by default, page height
- **Measured with** `node scripts/measure-page.mjs` (Chromium, 1280 x 720, English, default example "Loop sum", `npm run build` + `vite preview`). Total page height is `document.documentElement.scrollHeight`.
- **Before (v5, commit `390bf08`):** 4,379 px before Run, **5,229 px after Run**. The timeline started 3,198 px down.
- **After (v6 task 2):** 2,117 px before Run, **2,811 px after Run**. The timeline starts 527 px down and is in the first screen after Run. After task 1 alone (panels reordered, nothing collapsed) it was 3,781 px and 4,476 px.
- **Closed by default:** floating-point registers, memory, branch predictor, Haunted Cache, Exorcism challenges, Advanced settings (branch decided in, delayed branching, predictor kind and entries), and the keyboard shortcut list. Each opens itself only when it matters (FP instruction or FP syscall service in the program, predictor not None, cache on, a challenge level loaded, an advanced setting off its default) and never against a choice the user made while the condition stays the same.
- **Memory** has no condition that opens it; it is one click away.
- **Tests:** V6-1 to V6-3 in `tests/ui/disclosure.property.test.ts`.

### Tasks 3 to 5 and checkpoint: v6 first look
- **Counts:** 75 test files, 921 tests, 138 `fc.assert(` properties (v5: 72, 902, 130), 74 e2e tests in 9 files (v5: 64 in 8). New: `resultCard.property` (V6-4, V6-5), `disclosure.property` (V6-1 to V6-3), `friendly.property` (V6-6), `tests/e2e/v6.spec.ts` (10 tests: V6-8, V6-9, 375 px order, See why, live region, closed sections, friendly errors, empty states, recording mode, tour).
- **e2e:** 74 of 74 pass locally, one worker, 4.0 minutes (`npx playwright test --workers=1`). It was run on the owner's laptop because pushing was not allowed this round; it was not run on GitHub.
- **axe (serious or critical), per language:** 0 violations in English, 繁體中文, 简体中文, 日本語, 한국어, Español and Tiếng Việt in four states (first load, after Run, tour open, challenge loaded; `i18n.spec.ts`), plus recording mode and the open-sections state in English (`v6.spec.ts`). No axe rule was silenced.
- **Layout:** no page-level horizontal scroll and no clipped control text at 375 and 640 px in all seven languages (`i18n.spec.ts`, unchanged checks, all pass).
- **First look at 1280 x 720:** after Run on the default example the result card, the timeline heading, its first rows and the first ghost cell are on screen (the page scrolls up to about 190 px by itself). Page height: see task 2.
- **Fixed on the way:** the first version of the e2e check found that the first ghost cell was 830 px down (below the fold). The scroll after Run now also brings the first ghost into view while keeping the result card visible.
- **Recording mode:** `?record=1` ignores a share link, hides the tagline, language switch, advanced settings, file and share tools; program, Run, result card, timeline and a ghost fit in the first 1280 x 720 screen.
- **Known gaps:** the README has no screenshots, so none were updated. The tour text was not changed (its 11 steps already follow the new order); the tour opens a collapsed section when a step targets it. All new strings in the six non-English languages are machine-translated, including Traditional Chinese, and unreviewed. Memory has no condition that opens it. In recording mode the status line is hidden, so an error there is only shown in the result card and the errors list. Nothing was pushed.

## v7 (spec `haunted-pipeline-v7-design`)
### Task 3: focused first-screen copy
- **State:** Chromium at 1280 x 720, English, default Loop sum after Run, forwarding on, reduced motion, and the automatic post-run scroll left in place. The count includes rendered prose and control labels intersecting the viewport. It excludes the program editor, timeline/table data, visually hidden and `aria-hidden` text, live regions, and content inside closed disclosures. Words are `Intl.Segmenter('en', { granularity: 'word' })` segments whose `isWordLike` value is true.
- **Before (v6 commit `dd51a38`): 129 visible words.** The long editor instruction, forwarding explanation, and complete pipeline limitation were always visible.
- **After (v7 Field Notes polish): 59 visible words**, a reduction of 70 words (54%). The editor, forwarding, and timeline each use one short line; single-page pagination controls stay hidden. The mult/div/floating-point limitation moved behind the timeline's keyboard-operable `?` disclosure; detailed predictor behavior moved behind the same native disclosure pattern.
- **Reproduction:** build the target revision, serve it with `vite preview`, run Loop sum, walk visible text nodes with a DOM `TreeWalker`, reject the excluded regions above and text ranges outside the viewport, then segment the joined text with `Intl.Segmenter`. Closed `<details>` descendants other than their `<summary>` are rejected explicitly because Chromium reports geometry for them.

### Task 5 and checkpoint: v7 Field Notes
- **Counts:** 77 unit-test files, **932 unit tests**, 80 e2e tests in 10 files. The v7 additions cover five ghost poses, seven-language browser-copy parity, grouped result counts, recording-code framing, video-size ghost visibility and conditional pagination.
- **Build:** production build passed; JavaScript 456.46 kB (146.99 kB gzip), CSS 24.33 kB (5.83 kB gzip). The CLI, MCP source and generated tool bundles remained byte-for-byte current; `tests/tools/fresh.test.ts` passed.
- **e2e:** **80 of 80 passed** with one worker in 10.0 minutes in the existing GitHub Codespace. The unpushed working tree was copied to a temporary Codespace directory, so no branch or commit was pushed.
- **axe (serious or critical), per language:** **0** in English, 繁體中文, 简体中文, 日本語, 한국어, Español and Tiếng Việt. Each language was checked on first load, after Run, with the tour open, with a challenge loaded, and in recording mode. English also keeps the focused forwarding, time-travel, floating-point, cache and open-section checks. No axe rule was disabled.
- **Layout:** all seven languages passed the existing 375 px and 640 px checks in first-load, after-Run, tour and challenge states. The v7 check also confirms 24 px touch targets, no page-level horizontal scroll, and timeline-only horizontal scrolling at 375 px. The 200% zoom and equal cycle-column checks passed.
- **Merge polish:** Loop sum now reports `19 ghosts: 10 branch stalls, 9 flushes`, matching the BRANCH and FLUSH groups. Normal and recording frames keep the first three 30–35 px ghost drawings fully visible at 1280 x 720 without reducing the 13.6 px stage labels; the 50% captures were checked at 640 x 360. Recording starts at source line 11 (`main: li`) with every visible code line fitting its editor. Single-page traces hide both row-navigation buttons and the page indicator; a 244-instruction trace proves they return on page 2.
- **Screenshots:** `docs/screenshots/haunted-pipeline-v7-after-run-1280x720.png`, `docs/screenshots/haunted-pipeline-v7-mobile-375x812.png`, and `docs/screenshots/haunted-pipeline-v7-recording-1280x720.png`.
- **Known gap:** all six non-English v7 microcopy sets are machine-translated and have not been reviewed by native speakers. No screen-reader session was run; axe, keyboard e2e and the structural accessibility audit passed.

## v8 (spec `haunted-pipeline-v8-start`)
### Start view checkpoint
The numbers, buttons and layout below describe the v8 start view. v9 replaced that page; see the v9 section after this one.
- **Why:** a first-time user said "I open it and I don't know what this is doing." A first visit now opens a short start view; the v7 simulator is unchanged behind **Open the full simulator**, `?full=1`, a share link or the stored choice.
- **Numbers (from the core, not literals):** the 8-line loop sum runs 10 passes in **68 cycles with 19 ghosts**; with forwarding off **101 cycles and 52 ghosts** (43 stall + 9 flush; 101 - 68 = 33 = 52 - 19). The start view counts a ghost per wasted cycle (stall plus flush), as its text says; an earlier build counted hazards and showed 31, because one hazard can waste 2 cycles. Unit tests check ghosts = stall + flush cycles, ghosts(off) - ghosts(on) = cycles(off) - cycles(on), and the ghost cells of all rows = ghosts, on `start-loop.s`, `loop-sum.s`, `load-use.s` and `array-copy.s`. The unit tests and the e2e spec compute these with `analyze()` on `src/examples/start-loop.s` and compare them with `simulatePipeline`. The v7 example (with its print lines) gives 71 and 106; the start program leaves out the print so it fits in 8 lines.
- **Counts:** 82 unit-test files, **1002 unit tests**. `tests/e2e/v8.spec.ts` has **51 e2e tests** (7 from the first review: code and result on screen together, first column not cut off, per language; 19 from the second: the first ghost cell in the viewport at 375 x 812, 800 x 600 and 1023 x 700, no code line wraps in normal and recording mode with forwarding on and off, and per language the timeline note inside the visible region, no overflow with forwarding on, and the compare sentence and both buttons inside the recording frame).
- **Build:** production build passed; JavaScript 492.92 kB (161.01 kB gzip), CSS 29.58 kB (6.81 kB gzip).
- **e2e run locally (not the full suite):** `v8.spec.ts` 51 of 51 with `--workers=2` (after the second-review layout fixes; the other specs listed here were not run again); `keyboard`, `structure`, `v7` and `language` specs 26 of 26; the edited recording tests in `v4`, `v6` and `v7` 5 of 5; the `i18n` axe test for 日本語 1 of 1. The existing specs keep testing the full simulator through a stored choice in `playwright.config.ts`. **Not run yet:** the rest of `axe`, `files`, `i18n`, `offline`, `v4` and `v6` (the full suite is meant to run on GitHub, and this branch is not pushed).
- **axe (serious or critical), start view:** **0** in English, 繁體中文, 简体中文, 日本語, 한국어, Español and Tiếng Việt, each before Run, after Run, with forwarding off, with the tour open, and at 375 px after Run; also in recording mode. No axe rule was disabled.
- **375 px:** in all seven languages no page-level horizontal scroll before and after Run, all 8 code lines fit, the timeline scrolls inside its own region to the first ghost, and every start-view button is at least 24 px.
- **Recording:** `?record=1` opens the start view whatever is stored or in the hash. Before Run, Run ends at 608 px; after Run the tagged code lines, the result, both ghost sentences, the first-pass timeline and both buttons fit the 720 px frame. `?record=1&full=1` keeps the v7 recording layout.
- **Ghost numbers and layout (after the first v8 review):** the timeline cells of ghost 1 and ghost 2 show the number as text and say "ghost N" to screen readers. After Run at 1280 x 720 the code (with its ghost tags) and the result sentence are on screen together, in normal and recording mode: from 64rem (1024 px) up the code card sits left of the result and Run scrolls the two to the top together. Below 64rem the code is above the result, and Run focuses the result and lets the browser scroll it into view, so the first ghost cell is on the first screen; the code is then above the fold. The timeline's first column wraps instead of cutting "(from ble)" off, in all seven languages.
- **Layout fixes (after the second v8 review):** an earlier build of this round scrolled the code to the top on every screen width, which pushed the timeline below the fold under 64rem. After Run the first ghost cell is now at 630 to 697 px on a 375 x 812 screen, 467 to 514 px at 800 x 600 and 479 to 519 px at 1023 x 700 (timeline tops 390, 284 and 317). In the side-by-side layout the code column is 22.5rem and code never wraps (`white-space: pre`); ghost tags that do not fit go under the line. The timeline note is the table's caption, sized to the visible width of its scroll region (`100cqw`, sticky): at 1280 x 720 the caption and the region both span 409 to 1243 px in all seven languages, with forwarding on or off, and with forwarding on the region does not overflow (834 of 834 px). "Try this" and "Open the full simulator" now share one row above the compare sentence; in recording mode with forwarding off the compare sentence ends at 708 px and both buttons end at 649 to 677 px, in all seven languages.
- **Two ghost numbers:** the full simulator still counts hazards as ghosts (start-loop.s with forwarding off: 31 there, 52 on the start view). A user sees both in the result card ("31 ghosts"), the ghost list total, the Ghosts column of the totals table (next to "Cycles lost" 52), the exorcism summary ("12 ghosts" against 33 cycles), and the CLI and MCP `ghosts.total`. Not changed in this round.
- **Tour:** 5 stops on the start view, then **Continue the tour in the full simulator** opens the 11-stop tour. Esc and Close put the start view back and return focus to **Take the tour**.
- **Screenshots:** `docs/screenshots/haunted-pipeline-v8-start-1280x720.png`, `-after-run-1280x720.png`, `-forwarding-off-1280x720.png`, `-mobile-375x812.png`, `-recording-1280x720.png`, `-recording-after-run-1280x720.png`, `-tour-1280x720.png` (all `haunted-pipeline-v8-*`).
- **Known gaps:** the six non-English start-view texts are machine-translated and not reviewed by native speakers. No screen-reader session was run. At 1280 x 720 the tour card covers the bottom of the page, as in v7.
## v9 (spec `haunted-pipeline-v9-plain-start`, committed in `ad94069`)
### Plain start view
- **Page:** 7-line example (`src/examples/start-plain.s`), stations and timeline cells in plain words, one ghost line, the move ("Move line 5 up") and "Put it back". The v8 forwarding switch, ghost groups and first-pass timeline are gone from the start view; the full simulator is unchanged.
- **Numbers (from `analyze()`, checked against a hand count from the trace):** 12 ticks with 1 wasted (load-use); after the move 11 ticks with none.
- **Fit at 1280 x 720:** the timeline region is 714 px and the table 714 px in all seven languages, normal and `?record=1`, before (12 ticks, 52 px each) and after the move (11 ticks, 57 px each); no horizontal scroll, no cell text under 12 px, no word on two lines.
- **Narrow screens:** at 375, 800 and 1023 px the first ghost and, after the move, the moved line's first cell are inside the timeline region next to the row labels.
- **axe (serious or critical), start view:** 0 in all seven languages before Run, after Run, after the move and with the tour open, and at 375 px after Run; also in recording mode. No axe rule was disabled.
- **Screenshots:** `docs/screenshots/v9-r3-*.png` (en and zh-TW at 1280 x 720, `?record=1` and 375 px).
- **Known gaps:** the six non-English start-view sets are machine-translated and not reviewed by native speakers, except the Traditional Chinese sentences the owner supplied (title, wait.load, the two sentences after the move, openNote). No screen-reader session was run.
## Fixtures replaced (30 November 2026)
- Three fixtures were replaced on 30 November 2026 because they solved problems from a course assignment. They are now `tests/fixtures/fast-power.s`, `shell-sort.s` and `fp-smooth.s`, written from scratch, with hand-calculated expected output in the tests.
- Numbers measured with the old fixtures (the MARS differential counts, the mutation scores, and the Power session rows that used them) were not recomputed. They are marked "measured before the fixtures were replaced" where they remain, and the Power session rows that used a replaced fixture were removed.
- Run after the replacement: `npm test`, `npm run build`, `npx tsc --noEmit`, and the e2e tests `v4.spec.ts -g "floating point"` and `v8.spec.ts`. The full e2e suite, the mutation run and the full `mars-diff` were not run.

## Kiro Power (`power/`)
### Installed and used from a Kiro chat (2026-11-27)
- **Install (owner):** Kiro IDE, Powers panel, Add Custom Power, Import power from a folder, `power/`. The panel shows "haunted-pipeline by jqtsai". Kiro copied the folder to `~/.kiro/powers/installed/power/` (byte-identical to `power/` at commit `aa8e0bf`, checked with `diff -r`), created an empty `~/.kiro/powers/data/power/` (the plugin data directory), and wrote no `~/.kiro/settings/mcp.json`.
- **Session:** a Kiro IDE chat in this workspace. The session's resource list offered the Power as plugin `power` with skill `mips-pipeline` and the tools `assemble`, `run_program` and `explain_hazards` under server `haunted-pipeline`. The agent loaded the skill and the three tools by ID and called them with the full file text as `source`, as the skill says. The server started with `node` from `~/.local/bin`; no PATH setting was needed.
- **Requests and results.** Each request was a tool call from the chat; the CLI (`node bin/haunted-pipeline.mjs ... --json`) gives the same totals, ghost counts and line numbers for every call.

| Asked | Tool and arguments | Came back |
|---|---|---|
| Does `src/examples/loop-sum.s` assemble? | `assemble` (source only) | `ok: true`, 12 instructions, 0 data bytes, labels `main` 0x00400000, `loop` 0x0040000c |
| What does loop-sum print and how many cycles? | `run_program` (defaults: forwarding on, branch ID, no predictor) | `exited`, console `55`; 48 instructions, 71 cycles (106 without forwarding), 10 stall and 9 flush cycles; 19 ghosts in 2 groups: BRANCH line 16 needs `$at` from line 16 (x10, 1 cycle) and FLUSH taken branch on line 16 back to line 14 (x9) |
| Why is loop-sum slower without forwarding? | `explain_hazards` with `forwarding: false` | `exited`, 106 cycles, 45 stall and 9 flush cycles, 32 ghosts in 6 groups: RAW `$t1` 12 to 14 (1 cycle), RAW `$t1` 15 to 16 (x10, 2 cycles), BRANCH `$at` on 16 (x10, 2 cycles), FLUSH on 16 (x9), RAW `$v0` 19 to 20 and 21 to 22 (2 cycles each); every RAW group says "forwarding would fix this" |

- **What did not work as expected:**
  - **The agent's first loop-sum calls used the wrong text.** It typed loop-sum from an earlier listing instead of reading the file, and dropped its two blank lines, so every line number came back one too low (ble on line 15 instead of 16). The totals were the same. The calls were repeated with the exact file text; the table shows those. The skill already says to read the file first.
  - **The missing-input message names CLI options.** Through MCP it says "Use --input or --input-file", which are CLI flags; an MCP caller passes the `input` argument. The message comes from the shared report module (`src/cli/report.ts`). Not changed in this session; fixed afterwards: the MCP server now gets `rt.needInputMcp` ("Pass them in the "input" argument.") and the CLI keeps its text (`tests/cli/mcp.test.ts`, `tests/cli/cli.test.ts`).
- **Departures from the Kiro documentation:**
  - **The installed name is the folder name.** `kiro.dev/docs/powers/create/` says the manifest `name` is the "Plugin identifier ... Used internally by Kiro to identify the power". `~/.kiro/powers/installed.json` registers this Power as `{"name": "power", "registryId": "user-added"}`, the name of the imported folder, not `haunted-pipeline` from `plugin.json`, and the chat's resource IDs use the same prefix (`plugin::power::tool::haunted-pipeline::run_program`). The panel shows the manifest name. A second Power imported from another folder named `power` would get the same identifier; renaming the folder (for example to `haunted-pipeline-power`) avoids that.
  - **Server namespacing could not be checked.** The docs say server names are namespaced on install (`supabase-local` becomes `power-supabase-supabase-local`). The chat shows the server as `haunted-pipeline` inside plugin `power`; the internal name Kiro uses is not visible from here.
  - **A folder import is a copy.** The docs do not say what happens to later edits of an imported folder. The installed files are a copy, so a change to `power/` (for example a rebuilt `server.mjs`) reaches Kiro only after the Power is reinstalled or updated.
- **Not checked:** keyword activation on its own (the agent loaded the skill and tools by ID), the "Try power" onboarding, installing from the GitHub URL (the repository is not public yet), and Kiro CLI.

## How Kiro was used

- **Specs.** The project is built from specs in `.kiro/specs/`: `haunted-pipeline-mvp` (14 requirements, a design with 27 numbered properties, 25 tasks), `haunted-pipeline-v2`, `haunted-pipeline-v3` (9 requirements, 12 tasks; its CLI and MCP server were built as tasks 4 and 5) and `haunted-pipeline-v4` (9 requirements in EARS form, a design with 32 numbered properties V4-1 to V4-32, 16 tasks). Each task names the requirements it satisfies, and each property-based test names the design property it checks (P1 to P27, V1 to V9, V4-1 to V4-32). Each top-level task is one commit.
- **Steering.** Five always-included files in `.kiro/steering/` (v3 added `accessibility.md`, the WCAG 2.2 AA rules): `product.md` (audience, non-goals, tone), `tech.md` (TypeScript strict, Vite, no runtime network, pure core, one commit per task), `structure.md` (folder layout; the pipeline consumes the functional trace and does not re-implement ALU semantics) and `mips-subset.md` (the ISA subset and the pipeline rules; every module cites the rule it implements). In v4, `mips-subset.md` was updated first for coprocessor 1, the MARS directives and syscalls and delayed branching, then corrected three times when evidence showed it was wrong: the MARS source in the jar (`cvt.w` truncates, only `add.s` overflows), the differential test (MARS's pseudo-instruction expansions) and property V4-13 (`.align 0`).
- **Hooks.** Three files in `.kiro/hooks/`:
  - `test-on-save.json` (PostFileSave on `src/` and `tests/`) runs `npm test` (v5: `npx vitest run --changed`).  Later: both command hooks run through `bash -o pipefail -c '... | tail -n 15'`, so a failing test or e2e run returns a non-zero exit code while the output stays short (checked with a failing vitest run, see the hooks entry at the end).
  - `e2e-on-save.json` (PostFileSave on `tests/e2e/`) runs `npm run e2e` (v3; v5: only changed specs, one worker).
  - `readme-on-spec-change.json` (PostFileSave on steering and spec markdown) asks the agent to bring the README in line with the changed rule.
- **Custom agent (v4).** `.kiro/agents/pipeline-reviewer.md`, a read-only reviewer written with Kiro's custom-agent-creator and run as a sub-agent on the v4 diff. Its findings and what was done with each are in the task 13 entry.
- **Property-based tests.** fast-check checks the rules that can be stated as laws, over random programs from `tests/helpers/arbProgram.ts` (always-terminating programs with loops, all branch forms, `jal`/`jr`, `mul`/`div`/`mfhi`/`mflo`). The central one is the steering invariant: final registers, memory and output are identical with forwarding on, forwarding off and in the functional simulator alone.
- **A real bug a property test caught.** In MVP to v3: none (the history shows no property failing before a fix). In v4, two, each with the counterexample written down at the commit that fixed it:
  - **V4-13** (data layout), commit `e2d9031` (task 5; recorded in the task 6 entry above): its first run failed with `.space 1`, `.align 0`, `.align 1`, `.word 0`. Since the MVP, `.align 0` had turned automatic alignment off for one directive only; MARS keeps it off until the next `.data`. Confirmed with the MARS jar and fixed.
  - **V4-28** (assignment packs), commit `1b6ed3f` (task 10): its first run failed with the JSON value `{"": {}}`. An unknown field named `""` produced an error with an empty path. Field names that are not plain identifiers are now quoted (comment in `src/teacher/pack.ts`).
  Not counted here: the write-through cache bug (found by the pipeline-reviewer agent; the property V4-20b was written afterwards to guard it), the Java number-text ties (found by a comparison script against a JVM) and the MARS expansion differences (found by the differential test).

## v10 rooms (review round)
Date: 2026-12-02. Commit: `ad94069` ("v9 and v10: plain start view, rooms, new fixtures"). The numbers below were measured on the working tree before that commit and were not rerun at the commit, except where the closing entry says so.
Ran:
- `npx tsc --noEmit`, `npm test` (86 files, all passed), `npm run build`.
- `tests/e2e/v8.spec.ts` and `tests/e2e/v10.spec.ts` with `--workers=2` (78 tests). v10: rooms 1 to 3 by mouse and by keyboard only; Move up twice at the same screen coordinates in room 3; the possessed sentence and tiles; Undo, Start over and a language switch in the middle of a room; the tour stop; in seven languages and both rooms, the distance from the title to the list is equal for haunted, possessed and clear at 1280 x 720 and 375 px; the room is inside 720 px (normal and `?record=1`); no sideways page scroll at 375 px; axe 0 serious or critical for haunted, possessed and clear.
- Property tests over every order of rooms 1 to 3 (120, 720, 720): ticks, state, reason, goals, the shared register, the count of other pairs, the answer tile.
Did not run: the full `npm run e2e` (other specs), `npm run mutate`, `npm run mars-diff`, any test on a real phone or screen reader, and Safari or Firefox.
Known gaps:
- At 1280 x 720 in normal mode the room is inside the viewport, but the page footer (two lines) is below the fold; the page scrolls by up to 109 px to reach it.
- At 375 px the list starts about 600 to 740 px below the title (stacked tiles and the band), so the list is below the first screen.
- Recording mode shows the room text at 16 px, not the 20 px of the other recording layouts, so that the room fits.
- The five non-English rooms texts are machine-translated and not reviewed by native speakers.
- Room texts for "erases" and "overwrites" were removed: no order in these rooms needs them. Adding a room that does needs those texts and tests.
## Steering rewrite and bundle license notices
Date: 2026-12-02. No UI or simulator change (`src/` and the e2e tests are untouched).
Ran:
- `npm run build:tools`: the MCP bundle contains 8 npm packages (found from esbuild's metafile), written with their license texts to `mcp/THIRD_PARTY_LICENSES.txt` and copied byte for byte to `power/mcp/THIRD_PARTY_LICENSES.txt`. The CLI bundle contains none and gets no file. `mcp/server.mjs` changed by one banner comment line only.
- `tests/tools/fresh.test.ts`: fails when a license file is edited or deleted (checked by hand, then restored); a new test checks that the packages named in the file are exactly the bundled ones.
- `npx tsc --noEmit`, `npm test` (86 files), `npm run build`.
- The steering files `product.md`, `tech.md`, `structure.md` and `mips-subset.md` were rewritten with no rule changed; every inline code span and number in them is the same set as before, and `tests/core/isa.test.ts` still matches the "Real instructions" list.
Did not run: `npm run e2e`, `npm run mutate`, `npm run mars-diff`.
## Hooks exit code and v10 documents sync
Date: 2026-12-02. Branch `v8-start`. No change to `src/`, tests or the simulator.
- **Problem:** `test-on-save.json` and `e2e-on-save.json` ended in `| tail -n 15`, so the hook returned the exit code of `tail` (always 0) and hid a failed run.
- **Change:** both commands are now `bash -o pipefail -c '<command> 2>&1 | tail -n 15'`; the vitest hook also passes `--passWithNoTests`, so a save with no related test file is not reported as a failure.
- **v10 documents:** requirements, design and tasks of `haunted-pipeline-v10-rooms` now describe the fixed Move up / Move down pair with one radio per line, mark all tasks done and list the known layout limits.
- **MARS and mutation numbers:** the mutation numbers are unchanged and still dated "measured before the fixtures were replaced on 30 November 2026". The MARS default run was redone in the next entry.
- **Run:** `npm test` (86 files, 1134 tests, all passed) and `npm run build` (passed). A deliberately failing vitest file run through the new hook command returned exit code 1 and was then deleted; a save with no related tests returns 0.
Did not run: `npm run e2e`, `npm run mutate`, `npm run mars-diff`.
## Linux validation of `bb9c143` and layout fixes
Date: 2026-12-02. Validated with an AI tool other than Kiro in a Linux Codespace (Node 22, Playwright 1.65.1, Chromium, one worker) on a clean archive of commit `bb9c143`; its log, probe files and screenshots are outside the repository.
- **MARS differential (`npm run mars-diff`):** 59 of 59 programs identical, exit 0, seed 20261201. This is the first run with the replacement fixtures. `docs/mars-differential.md` has the new table. The larger run (626) and the self-test were not rerun and keep their old date.
- **Full e2e on `bb9c143`:** **157 of 161 passed, 4 failed. Not green.** The failures:
  - `v10.spec.ts` "rooms in es", room 2 and room 3 at 1280 x 720: the room ended at 744.39 px, beyond the 720 px viewport.
  - `v8.spec.ts` "start view in vi", 1280 x 720 normal and recording, after the move: the "đã chuyển" (moved) label spilled past the first column of the timeline (`L4 li $t3, 7đã chuyển`).
- **Fix (CSS only, `src/ui/theme.css`; no text cut, no font size change, the height reserve kept, tests unchanged):**
  - From 64rem up, `.start:has(.room)` may be 68rem wide (was 62rem). The wider container makes the reserved state band wrap less. The Linux probe with this width gave 696.39 px for Spanish room 2.
  - The moved label in the timeline's first column has `max-width: 100%` and wraps (`white-space: normal`, `overflow-wrap: anywhere`) instead of `width: max-content`.
- **Run on the laptop after the fix:** `npm test`, `npm run build`, and only these e2e tests, one worker: `v10.spec.ts` "nothing above the list changes height" and "fits 1280 x 720 when recording" in all seven languages (21 of 21 passed, including es rooms 2 and 3 and the 375 px runs) and `v8.spec.ts` "start view in vi" (4 of 4 passed).
- **Not run:** the full e2e after the fix. The full run stays at 157 of 161 on `bb9c143` until it is rerun on Linux; the laptop results above are macOS Chromium and do not replace it. Mutation testing was not rerun.
## Linux regression of `cc5c2bd`
Date: 2026-12-02. Validated with an AI tool other than Kiro in a Linux Codespace on commit `cc5c2bd` (Chromium, Node 22.23.4, Playwright 1.65.1, one worker). Its logs are outside the repository.
- **Full e2e:** **161 of 161 passed.** The four tests that failed on `bb9c143` (Spanish rooms 2 and 3 at 1280 x 720; Vietnamese start view after the move, normal and recording) pass. The 157 of 161 result in the previous entry stays as the record of `bb9c143`.
- **MARS differential:** not rerun for `cc5c2bd`. The 59 of 59 identical result is from the earlier run on `bb9c143` (previous entry). `cc5c2bd` changed only CSS and documents, not the simulator.
- **Not rerun:** mutation testing (scores still date from before 30 November 2026), the larger MARS run (626) and the self-test.
## Linux regression of `481e114` to `33b48a6`
Date: 2026-12-03. Validated with an AI tool other than Kiro in a GitHub Codespace (Linux, Node 22.23.4, Playwright 1.65.1, Chromium, 2 workers, retries 0). The logs are outside the repository; the numbers below were checked against them.
- **`481e114`:** `npm test` passed (86 files, 1,134 tests) and `npm run build` passed. Full e2e: **165 of 166 passed, 1 failed. Not green.** The failure is `v7.spec.ts` "1280 x 720 keeps three large teaching ghosts visible in normal and recording modes". In recording mode (`?record=1&full=1`) the time-travel controls wrapped to a second row, and the bottom of the third ghost was at 774.48 px (limit 720 px). An earlier run on `481e114` the same day also failed, but its report was not saved.
- **`7abafdf` (CSS: keep recording-mode time-travel controls on one row):** the v7 test run alone still failed. The bottom of the third ghost was at 729.72 px.
- **`e3e8cab` (CSS: tighter recording-mode spacing above the timeline):** the bottom of the third ghost was at 702.1 px (about 18 px to spare) and the v7 test run alone passed. Full e2e: **165 of 166 passed, 1 failed.** `language.spec.ts` "Chinese: no serious or critical axe violations" hit the 90 s test timeout inside `AxeBuilder.analyze` on its fifth scan. This was a timeout, not an axe violation.
- **`33b48a6` (`test.slow()` on that Chinese axe test, as on the five-scan tests in `i18n.spec.ts`; no scans or assertions removed):** `npm run build` passed, the v7 test run alone passed, and the full e2e **passed 166 of 166** in 11.3 minutes.
- **Unit tests:** not rerun at `33b48a6`. After `481e114` only CSS and that test marker changed.
- **Not rerun:** mutation testing, the MARS differential, the larger MARS run (626 programs) and the self-test.
