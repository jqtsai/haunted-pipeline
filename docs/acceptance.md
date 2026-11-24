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
- **External review:** clean `npm ci`, all tests, no runtime network requests, no console errors. The course programs `fact-comb.s` (mul, div, blez) and `quicksort.s` (beqz, bgt, ble) assemble, run and print the right answers in the UI.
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
  - V5: applying a suggested move to the source gives identical registers, memory, console and status, and at least 1 fewer cycle (load-heavy loops and general programs, both branch settings; several thousand generated programs per run, repeated runs with new seeds found no counterexample).
  - V6: the totals formula, on <= off, stall bounds, hazard records and the forwarding invariant now run for branches decided in ID and in MEM. MEM unit tests cover 3 flush cells, `j`/`jal`/`jr`, no branch-data stalls, and the forward path of a branch.
  - V9: each of the 5 challenge levels starts with correct output and too many cycles, and its stored reference solution passes. Progress storage tests cover corrupt data and storage that throws.
- **Build:** passes. JS 76.89 kB (25.96 kB gzip), CSS 10.11 kB.
- **Gaps:**
  - The coach has no memory alias analysis, so a store never moves past a load or store, and it only looks inside one basic block. It checks the move on the real trace, so it can say nothing when the program has not run far enough to show the load-use pair.
  - Equivalence of a suggested move is claimed for runs that end without a runtime error (the order of an overflow and an unaligned access could change).
  - In MEM mode a branch is treated as an EX reader. A course that forwards branch operands differently needs another setting.
  - The new panels are covered by jsdom checks of the pure logic only. They have not been looked at in a real browser yet (planned for task 12).

## How Kiro was used

- **Specs.** The project is built from specs in `.kiro/specs/`: `haunted-pipeline-mvp` (14 requirements, a design with 27 numbered properties, 25 tasks) and `haunted-pipeline-v2`. Each task names the requirements it satisfies, and each property-based test names the design property it checks (P1 to P27, V1 to V9). Each task is one commit.
- **Steering.** Four always-included files in `.kiro/steering/`: `product.md` (audience, non-goals, tone), `tech.md` (TypeScript strict, Vite, no runtime network, pure core, one commit per task), `structure.md` (folder layout; the pipeline consumes the functional trace and does not re-implement ALU semantics) and `mips-subset.md` (the ISA subset and the pipeline rules; every module cites the rule it implements).
- **Hooks.** Two files in `.kiro/hooks/`:
  - `test-on-save.json` (PostFileSave on `src/` and `tests/`) runs `npm test`.
  - `readme-on-spec-change.json` (PostFileSave on steering and spec markdown) asks the agent to bring the README in line with the changed rule.
- **Property-based tests.** fast-check checks the rules that can be stated as laws, over random programs from `tests/helpers/arbProgram.ts` (always-terminating programs with loops, all branch forms, `jal`/`jr`, `mul`/`div`/`mfhi`/`mflo`). The central one is the steering invariant: final registers, memory and output are identical with forwarding on, forwarding off and in the functional simulator alone.
- **A real bug a property test caught.** None found. The history is one commit per task, with no commit message or diff that attributes a defect to a failing property. The only later edits to `src/core` after a file's first commit are small and additive (task 6 added a `section` field to label definitions and kept the first duplicate data label; later tasks added `Machine.pendingInput` and renamed a private method), and nothing in the history shows a property test failing before them. Two amended commits (tasks 3 and 8) changed only checkboxes in `tasks.md`.
