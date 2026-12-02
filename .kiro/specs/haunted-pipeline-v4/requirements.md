# Requirements: Haunted Pipeline v4
## Introduction
v3 passed external acceptance (52 test files, 453 tests, 89 properties, 24 e2e tests, axe clean in English and Chinese). v4 makes the simulator useful for a whole course and gives the project evidence that it is correct. It adds time-travel debugging, the floating-point subset of coprocessor 1, MARS 4.5 compatibility with a differential test against the real MARS jar, a data cache model, branch prediction, a teacher mode for grading, mutation testing, one Kiro custom agent, and demo support.
All steering rules still apply. `src/core` stays free of DOM code and deterministic. There are no runtime network calls (the only download is the MARS jar for a developer-only tool). WCAG AA beats decoration; axe reports zero serious or critical violations in English and Chinese; the page has no horizontal scroll at 375 px. Requirement numbers follow the owner's priority order. Nothing is pushed; the owner pushes after review.
`mips-subset.md` is updated first for the new instructions, directives, syscalls and the delayed-branching setting (an allowed steering change). The cache and the branch predictor are optional models with defaults that leave every v3 result unchanged; they are specified here and in `design.md`, not in steering.
## Glossary
- **Cycle n state** ("the machine at cycle n"): the architectural state after every instruction whose WB cycle is at most n has retired, and no later instruction has. Registers, HI, LO, FP registers, memory and console all show that state. Cycle 0 is the reset state; the last cycle is the final state.
- **Retired count** `retired(n)`: the number of instructions whose WB cycle is at most n.
- **Checkpoint**: a copy of the functional machine state taken every K retired instructions. Replay restores the nearest checkpoint at or before the target and runs forward.
- **FP register**: one of `$f0` to `$f31`, 32 bits each. A double uses an even register for the low word and the next odd register for the high word (little-endian, like MARS).
- **Differential test**: running the same program in MARS 4.5 (command line) and in this simulator and comparing console output and final registers.
- **Pack**: a folder containing `assignment.json` that describes an assignment for teacher mode.
- **Ghost**: a visible record of a lost cycle or a miss. v4 adds mispredict ghosts and cache-miss ghosts to the stall and flush ghosts.
## Requirement 1: Time-travel debugging
**User story:** As a student, I want to step backwards and jump to any cycle so that I can watch how a hazard developed instead of rerunning from the start.
1. When a program has been run or stepped, the system shall offer a time-travel control with Back one cycle, Forward one cycle, Start, End, a cycle slider and a "Go to cycle" number field.
2. When the user moves to cycle n, the system shall show the cycle n state in the registers, FP registers, memory and console panels.
3. When the user moves to cycle n, the system shall mark cycle n in the timeline, shall dim cells after cycle n, and shall list only the ghosts whose first cycle is at most n.
4. When the user moves to cycle n, the system shall show which instruction (source line) is in IF, ID, EX, MEM and WB at that cycle.
5. While focus is inside the time-travel control, the system shall move one cycle on Left and Right and jump to the first or last cycle on Home and End, without adding any document-level single-key shortcut.
6. The system shall define the cycle n state for the current forwarding and branch settings, and shall recompute it when a setting changes, keeping the user's cycle number when it is still in range.
7. If the user steps, runs, resets or edits the program while viewing an earlier cycle, then the system shall leave time-travel and show the live machine.
8. The system shall keep the number of checkpoints at most 64 for any run, and shall replay at most one checkpoint interval of instructions per jump.
9. The system shall announce the viewed cycle in the polite live region, and the slider shall have an accessible name that starts with its visible label.
10. Where the 800-instruction Shell sort fixture (`tests/fixtures/shell-sort.s`) is run, the system shall support a jump to any cycle in under 200 ms in the Node test environment.
## Requirement 2: Floating point (coprocessor 1 course subset)
**User story:** As a student whose homework uses `l.d`, `mul.d` and syscall 3, I want my program to assemble and run instead of being rejected.
1. The assembler shall accept `l.s`, `s.s`, `l.d`, `s.d` (and the real `lwc1`, `swc1`, `ldc1`, `sdc1`), `add`, `sub`, `mul`, `div`, `abs`, `neg`, `mov` with `.s` and `.d`, `sqrt.s`, `sqrt.d`, `cvt.s.d`, `cvt.s.w`, `cvt.d.s`, `cvt.d.w`, `cvt.w.s`, `cvt.w.d`, `trunc.w`, `round.w`, `ceil.w`, `floor.w` with `.s` and `.d`, `mtc1`, `mfc1`, `c.eq`, `c.lt`, `c.le` with `.s` and `.d`, and `bc1t`, `bc1f`.
2. The assembler shall accept `.float` and `.double` directives with decimal, exponent and signed literals, and shall align them to 4 and 8 bytes.
3. When a program uses an even-register-only double instruction with an odd register, the assembler shall report the line and column and the words "even-numbered register".
4. The simulator shall implement syscalls 2 (print float from `$f12`), 3 (print double from `$f12`/`$f13`), 6 (read float into `$f0`) and 7 (read double into `$f0`/`$f1`). Printing shall use the same text as Java's `Float.toString` and `Double.toString`, as MARS does.
5. When a double load or store address is not a multiple of 8, or a single-precision address is not a multiple of 4, the simulator shall stop with an alignment error that names the line.
6. The system shall show a "Floating-point registers" panel with, for every `$f0` to `$f31`, the hex value and the value as a single-precision float, and for every even register also the value of the pair as a double, plus the condition flag.
7. In the pipeline model, FP arithmetic shall take one cycle in EX, FP loads shall have the load-use rule, `bc1t` and `bc1f` shall read the condition flag in ID, and `c.xx` shall write it. The Limitations section of the README and the UI shall say that FP operations are single-cycle.
8. The input box shall accept decimal numbers for syscalls 6 and 7, and the error for a non-integer given to syscall 5 shall name the syscall.
9. The error "Floating point is not supported in this simulator" shall no longer be produced.
10. The file `tests/fixtures/fp-smooth.s` shall be a from-scratch program that reads n and then n doubles, smooths them with a 3-point weighted moving average (`.align 3`, `.space`, `l.d`, `s.d`, `mul.d`, `add.d`, syscalls 5, 7 and 3, a procedure called with `jal`, a nested loop, loads followed by a dependent use) and prints the averages. A test shall assemble it, run it on a hand-checked input and compare the console with a hand-checked expected output, and another shall compare an inexact result with a reference summed in IEEE doubles.
## Requirement 3: MARS compatibility and differential test
**User story:** As an instructor who knows MARS, I want the simulator to behave like MARS on the programs students write, with evidence.
1. The assembler shall accept `.word`, `.half`, `.byte`, `.ascii`, `.asciiz`, `.space`, `.align`, `.globl` and `.eqv`, with MARS alignment rules (`.half` to 2, `.word` and `.float` to 4, `.double` to 8, `.align 0` turns automatic alignment off for the rest of the current data segment, until the next `.data`).
2. When `.eqv NAME tokens` appears, the assembler shall replace every later occurrence of the identifier NAME by those tokens before parsing the line.
3. The simulator shall implement syscalls 1 to 12 and 17: 8 (read string, `$a0` buffer, `$a1` length, MARS semantics), 9 (sbrk, heap from `0x10040000`, word-aligned), 12 (read char) and 17 (exit with the value of `$a0`).
4. The input box and `--input` shall feed reads one line at a time, as MARS does: syscalls 5, 6, 7 and 12 each consume one value or line, and syscall 8 consumes a whole line.
5. The system shall offer a "Delayed branching" setting, off by default. When it is on, the instruction after a branch or jump (the delay slot) executes before the transfer takes effect, and `jal` stores `PC + 8` in `$ra`.
6. When delayed branching is on, the pipeline model shall charge one cycle less for each taken branch or jump than the same setting without delayed branching (0 flushed instructions when decided in ID, 2 when decided in MEM).
7. The command `npm run mars-diff` shall run every program in `src/examples` and `tests/fixtures` and 20 programs generated by `arbProgram` in MARS 4.5 command-line mode and in this simulator, and shall compare console output and final registers (the 32 general registers and, for programs that use floating point, `$f0` to `$f31`). It shall exit non-zero on a mismatch.
8. The MARS jar shall be downloaded from the official Missouri State MARS page chain, kept under `tools/mars/`, excluded by `.gitignore`, and its URL and SHA-256 shall be recorded in `docs/mars-differential.md`.
9. `npm run mars-diff` shall not be part of `npm test` or of CI.
10. The file `docs/mars-differential.md` shall contain a results table. Every mismatch shall be fixed or explained there; none shall be hidden by skipping the program.
## Requirement 4: Haunted Cache
**User story:** As a student learning caches, I want to see why my memory accesses miss.
1. The system shall offer a data-cache model with ways 1 (direct-mapped), 2 or 4, total size 64 to 4096 bytes, block size 4 to 64 bytes, write-back with write-allocate or write-through with no-write-allocate, and LRU replacement. It shall be off by default.
2. The cache shall be driven by the load and store addresses of the program's dynamic instruction stream (`lw`, `lb`, `lbu`, `sw`, `sb`, `lwc1`, `swc1`, `ldc1` and `sdc1` as two word accesses). It shall not change registers, memory, console, the trace or pipeline cycles.
3. For every miss, the system shall show a ghost that names the source line, the address, and the reason: compulsory (first reference to the block), capacity (a fully associative LRU cache of the same size would also miss) or conflict (otherwise).
4. The system shall show the number of accesses, hits, misses, the hit rate, the number of write-backs or write-through writes, and the average memory access time AMAT = hit time + miss rate x miss penalty, where hit time (default 1) and miss penalty (default 20) are configurable cycle counts.
5. The cache panel shall show every set with its ways (valid, dirty, tag) at the cycle being viewed, using the retired instructions of Requirement 1.
6. The system shall provide 2 cache challenge levels. Each level starts with correct output and too many misses, and its stored reference solution reaches the target.
7. While the cache panel is not enabled, no cache computation shall run.
## Requirement 5: Branch prediction
**User story:** As a student, I want to see what a better branch predictor does to the flush ghosts.
1. The system shall offer a branch predictor setting: none (default, predict not-taken, exactly the v3 behaviour), 1-bit, or 2-bit saturating counters, with a table of 1 to 1024 entries (power of two), indexed by `(pc >> 2)` modulo the table size.
2. When a predictor is selected, the pipeline model shall charge the flush penalty of the branch-resolution setting only for a mispredicted conditional branch (predicted taken but not taken, or predicted not-taken but taken). A correctly predicted taken branch costs no flush (the model assumes the target is always available). `j`, `jal` and `jr` are not predicted and always flush.
3. The system shall show a different ghost for a mispredict flush, with its own text badge (MISPREDICT), a sentence that names the branch line, the predictor and the table entry, and a Chinese translation.
4. The system shall show a predictor table view: for each entry its state, and for the cycle being viewed the branches that updated it.
5. The 1-bit predictor starts at not-taken and the 2-bit predictor starts at weakly not-taken.
6. Every pipeline invariant of the MVP and v2 (totals formula, forwarding on at most off, stall bounds, hazard records, identical final state in every configuration) shall hold for each predictor and for both branch-resolution settings.
## Requirement 6: Teacher mode
**User story:** As an instructor, I want to grade a folder of submissions against an assignment in a script or in CI.
1. A pack shall be a folder containing `assignment.json` with `title` (string), `cases` (a non-empty array of `{name, input, expected, cycleLimit?}`) and optional top-level `cycleLimit`, `forwarding` (default true) and `branch` (`"ID"` default or `"MEM"`).
2. The command `node bin/haunted-pipeline.mjs grade <pack> <submissions-dir> [--json|--md]` shall grade every `.s` and `.asm` file in the directory (not recursive), sorted by name, against every case, and write the report to standard output. `--out <file>` shall also write it to a file.
3. A case shall pass when the program exits normally, its console output equals `expected` after normalising line endings and ignoring trailing whitespace on each line and trailing blank lines, and the cycle count (with the pack's forwarding and branch settings) is at most the case's or the pack's cycle limit when one is given.
4. The report shall list for every submission and case: pass or fail, the reason (assembly error with line and column, runtime error, wrong output with the first differing line, cycle limit exceeded, missing input), the cycle count, and a score (cases passed over cases).
5. If the pack is missing, `assignment.json` is invalid, or a path is wrong, then the command shall print one message that names the problem and its location in the JSON, and exit with code 2. The command shall never crash on bad input.
6. The exit code shall be 0 when every case of every submission passes and 1 otherwise.
7. The repository shall contain an example pack and sample submissions under `docs/examples/`, and a GitHub Actions workflow template under `docs/` for course autograding.
## Requirement 7: Test quality evidence
**User story:** As a reviewer, I want evidence that the tests catch real defects.
1. The repository shall run mutation testing with Stryker on `src/core` with `npm run mutate`, with Stryker as a dev dependency, outside `npm test` and CI.
2. `docs/acceptance.md` shall record the mutation score, the surviving mutants that were fixed (with the test that now kills each) and the ones left, with the reason.
3. The section "A real bug a property test caught" shall list only defects that this round's history shows (a failing property before a fix, with the commit), and shall say "none" when there is none.
## Requirement 8: Use more of Kiro
1. The project shall read Kiro's current documentation on Powers and custom agents and record what it supports in `docs/acceptance.md`.
2. If custom agents are supported, the project shall contain one custom agent in `.kiro/agents/` (a pipeline reviewer that checks hazard explanations against `mips-subset.md`), shall use it to review the v4 changes, and shall save its findings in `docs/acceptance.md`.
3. At the end of the round the final report shall print the exact `mcp.json` snippet for the project's MCP server. Nothing shall be written under `.kiro/settings`.
## Requirement 9: Demo and video support
1. The guided tour shall gain stops for time travel, floating point, the cache and branch prediction.
2. When the URL has `?record=1`, the page shall use a fixed 1280 by 720 layout, enlarged fonts (at least 20 px body text), and hide the non-essential UI (file buttons, share link, challenges, examples list, shortcut list, footer).
3. The README shall describe the features, the limitations (FP single-cycle, cache is an overlay that does not change cycles, assembler and runtime messages in English), the MARS differential results, teacher mode, and the "How Kiro was used" section shall be updated.
4. `docs/acceptance.md` shall get an entry at each v4 checkpoint.
## Cross-cutting rules
1. Property tests shall be written in the same task as the code they verify and shall name their design property (`V4-n`).
2. Every UI addition shall exist in English and Traditional Chinese, keep axe at zero serious or critical violations, have touch targets of at least 24 px and keep the 375 px layout free of page-level horizontal scroll.
3. `src/core` shall not reference `document`, `window` or other DOM globals.
4. `npm test`, `npm run build` and `npm run e2e` shall pass after every top-level task.
