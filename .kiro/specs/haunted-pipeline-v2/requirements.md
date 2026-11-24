# Requirements: Haunted Pipeline v2

## Introduction
v2 follows the external acceptance review of the MVP (25 tasks, 297 tests, 61 properties, 62 KB JS, no network calls). It closes three gaps (a missing document, noisy ghost lists, a misleading floating-point error), adds teaching features that show *why* a stall goes away, adds sharing and presentation features for the demo video, and updates the README.

All steering rules still apply (`.kiro/steering/*.md`). In particular: `src/core` stays free of DOM code and deterministic; the pipeline consumes the functional simulator's trace and does not re-implement ALU semantics; there are no runtime network calls; the contrast rules (WCAG AA) beat decoration. The steering files are not edited by this spec.

Requirement numbers follow the priority order of the review. "Hazard" means the `Hazard` record from `mips-subset.md`.

## Glossary
- **Ghost group**: all hazards with the same kind, producer line, consumer line, register and cycles lost.
- **Forwarding path**: `EX/MEM -> EX` or `MEM/WB -> EX` (and `EX/MEM -> ID` for a branch or `jr` resolved in ID).
- **Basic block**: a run of consecutive instructions with no branch, jump, `jr` or `syscall` inside it, and no label on any instruction after the first.

## Requirement 1: Acceptance record
**User story:** As a reviewer, I want one document that records what each checkpoint verified, so that I can audit the project without re-running it.

### Acceptance criteria
1. `docs/acceptance.md` has one entry per MVP checkpoint (tasks 7, 12, 15, 25) and one per v2 checkpoint. Each entry lists the tasks covered, test-file count, test count, property count, build result and known gaps.
2. Counts for the MVP checkpoints come from checking out the checkpoint commit and running `npm test` and `npm run build`. Property count is the number of `fc.assert(` calls.
3. A "How Kiro was used" section covers specs, steering, the two hooks, property-based tests, and one real bug a property test caught, taken from git history. If history shows none, the file says "none found". It never invents one.
4. The file is updated at every v2 checkpoint.

## Requirement 2: Grouped ghost list
**User story:** As a student with a loop that stalls 9 times, I want one entry with "x9" instead of nine identical lines.

### Acceptance criteria
1. The ghost list groups hazards by (kind, producer line, consumer line, register, cycles lost) and shows a count ("x9") when the count is above 1.
2. Each group keeps per-instance navigation: previous and next buttons select the individual hazards of the group, move the timeline to the right page, and highlight the two source lines. The buttons are keyboard operable and have accessible names that include the position ("3 of 9").
3. The cycle totals and the timeline still count and draw every instance.
4. Property: the sum of the group counts equals the hazard count, every hazard index appears in exactly one group, and groups are ordered by first occurrence.

## Requirement 3: Floating-point error
**User story:** As a student pasting a program that uses `l.d`, I want to be told floating point is unsupported, not that a register is unknown.

### Acceptance criteria
1. A source line that uses a floating-point register (`$f0`..`$f31`) or a floating-point mnemonic (`l.d`, `s.d`, `l.s`, `s.s`, `add.d`, `sub.d`, `mul.d`, `div.d`, `mov.d` and the `.s` forms, `lwc1`, `swc1`, `ldc1`, `sdc1`, `mtc1`, `mfc1`, `cvt.*`, `c.*.s/d`, `bc1t`, `bc1f`, `li.s`, `li.d`, and any mnemonic ending in `.s` or `.d`) reports exactly one error: "Floating point is not supported in this simulator".
2. The error is reported at the first FP token on the line (column of the mnemonic or register). No other error is reported for that line.
3. `$fp` is still the frame pointer and is not treated as FP.
4. Property: for any line built from FP mnemonics and registers, `assemble` reports exactly one error with that message for that line, and never throws.

## Requirement 4: Forwarding paths on the timeline
**User story:** As a student, I want to see which forwarding path delivered a value, so that I learn how forwarding works.

### Acceptance criteria
1. When forwarding is on and a consumer receives a register value from a pipeline register instead of the register file, the pipeline result records the path per register on the consumer's row.
2. The timeline marks the consumer's EX cell (ID cell for the `EX/MEM -> ID` path) with the path name as visible text and a small arrow. The accessible name of the cell includes the path and register.
3. Nothing is marked with forwarding off, and nothing is marked when the value comes from the register file.
4. Path rules: consumer EX in the same cycle as the producer's MEM gives `EX/MEM -> EX`; consumer EX in the producer's WB cycle gives `MEM/WB -> EX`.
5. Property: forward records exist only with forwarding on; each recorded path matches the cycle gap between producer and consumer; every forwarded dependency would have caused extra stall cycles with forwarding off.

## Requirement 5: Exorcism coach
**User story:** As a student, I want a hint on how to remove a load-use stall by reordering my code, without the tool touching my code.

### Acceptance criteria
1. With forwarding on, for each load-use ghost group the app looks for a later instruction in the same basic block that can move between the load and its use.
2. A candidate qualifies only if it is not a branch, jump, `jr` or `syscall`, is not a label target, has no register dependence (read-after-write, write-after-read, write-after-write, including HI and LO) with the load's use or with any instruction it moves over, does not read the loaded register, has no memory dependence (a store never passes a load or store; a load never passes a store), and comes from a source line that holds exactly one instruction.
3. The coach only suggests a move after the pipeline model confirms, on the real trace, that the move saves at least 1 cycle and never costs one.
4. The hint is one sentence that names the line to move and the two lines it goes between. It is shown in the ghost list. The coach never edits the editor text.
5. Property: for generated programs, applying each suggested move to the source (moving that one line) gives identical final registers, memory and console output, and at least 1 fewer cycle with forwarding on.

## Requirement 6: Branch resolution setting
**User story:** As a student whose course resolves branches in MEM, I want a setting for it.

### Acceptance criteria
1. The controls offer "Branch decided in: ID (default) / MEM", backed by `PipelineConfig.branchResolution`.
2. With MEM, a taken branch, `j`, `jal` or `jr` flushes 3 instructions (3 cycles lost, 3 flush cells), and a branch or `jr` reads its registers in EX like an ALU instruction: no branch-data stalls beyond the normal EX forwarding rules.
3. ID stays the default and its results are unchanged.
4. The totals panel, timeline, ghost sentences and coach use the selected setting. The setting is not remembered across page loads.
5. The pipeline properties (totals formula, on <= off, stall bounds, hazard records, invariant that final state is identical with forwarding on and off and equal to the functional simulator) are run for both settings.

## Requirement 7: Exorcism challenges
**User story:** As a student, I want short levels that make me remove ghosts myself.

### Acceptance criteria
1. There are 5 levels. Each has a program with too many ghosts, a reference output and a target cycle count with forwarding on and branches decided in ID. One level targets load-use reordering, one branch-data, one a loop.
2. The student edits the code in the normal editor. A level passes when assembling and running the current text ends with status `exited`, the console output equals the reference output, and total cycles <= target.
3. The UI shows per-level status, the current and target cycles, and overall progress ("2 of 5 exorcised"). Progress is stored in `localStorage` only, survives a reload, and a storage failure never breaks the app.
4. Test: every level starts failing the target (output correct, cycles above target) and is solved by its stored reference solution (output equal, cycles <= target).
5. Level results use forwarding on and ID, regardless of the toolbar settings.

## Requirement 8: Share link
**User story:** As a student, I want to send my program as a link.

### Acceptance criteria
1. A "Share link" action encodes the editor text into the URL hash with `CompressionStream('deflate')` and base64url. No server is involved.
2. Opening a URL with that hash loads the text into the editor. An invalid or oversized hash shows a status message and loads the default example.
3. Decoding never produces more than 1 MiB.
4. Property: encode then decode returns the exact text for any string up to 200 KB, including lone surrogates.
5. If the browser lacks `CompressionStream`, the action reports that links are unavailable.

## Requirement 9: SVG export
**User story:** As a student, I want to put the timeline in my report.

### Acceptance criteria
1. "Export page as SVG" downloads the current timeline page as a standalone `.svg` file, with no external libraries or resources.
2. The file is well-formed XML, escapes all text, and contains one row per instruction on the page, one cell per cycle, stall and flush cells with text labels, ghost marks, and forwarding path labels.
3. Colors are literal values taken from the theme tokens, so the file reads the same outside the app.

## Requirement 10: Visual polish
**User story:** As the author recording a demo video, I want the app to look alive and clean on a phone.

### Acceptance criteria
1. Ghosts float gently into stall and flush cells when they first appear, and a ghost fades out on the row where it was exorcised when a setting change removes it.
2. All motion is disabled under `prefers-reduced-motion: reduce`. No information is shown only by animation.
3. A small haunted header illustration in inline SVG, decorative (`aria-hidden`), with no external requests.
4. At 375 px viewport width the page has no horizontal page scroll, and every panel is usable.
5. After any color change, the contrast property test passes. New text or non-text color pairs are added to it.

## Requirement 11: README
### Acceptance criteria
1. "Why this exists" (MARS 4.5 is from 2014 and unmaintained; this runs in any browser).
2. "Limitations": no floating point, single-cycle `mult`/`div`, no delayed branches.
3. A short guide to the v2 features: grouped ghosts, forwarding paths, the coach, branch setting, challenges, share link, SVG export.
4. The README statements about the pipeline and the unsupported features stay consistent with `mips-subset.md`.

## Requirement 12: Delivery rules
1. One commit per top-level task, each with `npm test` and `npm run build` green. Never push.
2. Optional sub-tasks (jsdom UI tests, screenshots) are skipped.
3. Every module that implements an ISA or pipeline rule cites the rule from `mips-subset.md`.
4. `src/core` has no DOM code (the purity test stays green). The same program and settings always give the same trace.
