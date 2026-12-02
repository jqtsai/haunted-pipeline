# Requirements: Haunted Pipeline MVP

Source of truth for ISA and pipeline rules: `.kiro/steering/mips-subset.md`. Where this document and that file disagree, the steering file wins and this document must be corrected.

## Introduction

Haunted Pipeline is a browser-only MIPS simulator for computer-organization students. The MVP lets a student assemble a program, execute it, and see every pipeline hazard as a "ghost" on a 5-stage timeline, each with a one-sentence explanation. It ships with three examples and accepts pasted course programs. The UI is Halloween-themed, WCAG AA readable, and fully keyboard operable.

Terms used below:

- **Assembler**: turns source text into a `Program` or a list of errors.
- **Machine**: the functional (single-cycle) simulator.
- **Trace**: the ordered list of dynamically executed real instructions produced by the Machine.
- **Pipeline Model**: the timing model that consumes the Trace and never computes ALU results.
- **Hazard**: `{kind, producerLine, consumerLine, register, cyclesLost, wouldForwardingFix}` plus the producer and consumer opcodes.
- **HI / LO**: the multiply/divide result registers, numbered 32 and 33 in the Trace.
- **Ghost**: the visual marker and explanation shown on the timeline for one Hazard.
- **App**: the whole browser application.

## Requirement 1: Assemble the supported subset

**User story:** As a student, I want to paste the program I wrote for class and have it assemble without edits, so that I can start learning from it immediately.

### Acceptance criteria

1. WHEN the user submits source text, THE Assembler SHALL return either a `Program` or a non-empty list of errors, and never both.
2. THE Assembler SHALL accept the `.data` and `.text` sections.
3. THE Assembler SHALL accept the directives `.word`, `.byte`, `.asciiz`, `.ascii`, `.space`, `.align` and `.globl`, and SHALL ignore `.globl`.
4. THE Assembler SHALL accept `#` comments and `name:` labels, including a label alone on its line and a label followed by an instruction or directive on the same line.
5. THE Assembler SHALL accept registers by name (for example `$t0`, `$zero`, `$sp`) and by number (for example `$8`).
6. THE Assembler SHALL accept every real instruction listed in the steering file: add, addu, sub, subu, and, or, xor, nor, slt, sltu, sll, srl, sra, jr, mult, multu, div, divu, mfhi, mflo, mul (MIPS32, three operands), addi, addiu, andi, ori, xori, slti, sltiu, lui, lw, sw, lb, lbu, sb, beq, bne, blez, bgtz, bltz, bgez, j, jal, and syscall.
7. WHEN a load or store operand is written as `offset($reg)`, `label($reg)` or `label`, THE Assembler SHALL encode it as a base register plus a signed 16-bit offset. FOR the bare `label` form THE Assembler SHALL emit `lui $at, hi` followed by the memory instruction with offset `lo` on base `$at`, and FOR the `label($reg)` form it SHALL emit `lui $at, hi`, `addu $at, $at, $reg`, then the memory instruction with offset `lo` on `$at`.
7a. WHEN the signed 16-bit low half `lo` of a label address is negative, THE Assembler SHALL increment `hi` by 1 so that `(hi << 16) + signExtend(lo)` equals the label address, for every label in the data segment.
8. THE Assembler SHALL resolve labels that are defined after their first use.
9. WHEN `main:` is defined, THE Assembler SHALL set the entry point to `main`. IF `main:` is not defined, THEN THE Assembler SHALL set the entry point to the first `.text` instruction.
10. THE Assembler SHALL lay out `.word` data in little-endian byte order and SHALL align `.word` to 4 bytes unless an explicit `.align` says otherwise.
11. WHEN a branch target label is assigned, THE Assembler SHALL encode the offset as PC-relative: target = (PC + 4) + offset * 4.

## Requirement 2: Expand pseudo-instructions

**User story:** As a student, I want pseudo-instructions to work and show up as the real instructions they become, so that I can see what the pipeline actually executes.

### Acceptance criteria

1. THE Assembler SHALL accept the pseudo-instructions `li`, `la`, `move`, `b`, `blt`, `bgt`, `ble`, `bge`, `beqz`, `bnez`, `nop`, and the three-operand forms `div rd, rs, rt` and `rem rd, rs, rt`.
2. WHEN a pseudo-instruction is assembled, THE Assembler SHALL expand it into real instructions only, using `$at` for temporaries as MARS does.
3. THE Assembler SHALL tag every expanded instruction with the source line of the pseudo-instruction that produced it.
4. WHEN `li` has an immediate that fits a signed 16-bit value, THE Assembler SHALL emit one `addiu`. WHEN the immediate fits an unsigned 16-bit value, it SHALL emit one `ori`. Otherwise it SHALL emit `lui $at, hi` followed by `ori rd, $at, lo`.
5. WHEN `la rd, label` is assembled, THE Assembler SHALL emit `lui $at, hi` followed by `ori rd, $at, lo`, where `hi` and `lo` are the upper and lower 16 bits of the label address (`ori` zero-extends, so no adjustment applies).
6. WHEN `blt`, `bgt`, `ble` or `bge` is assembled with a register second operand, THE Assembler SHALL emit an `slt` into `$at` followed by `bne` or `beq` on `$at` and `$zero`, so that the resulting branch is taken exactly when the signed comparison holds.
7. THE Assembler SHALL compute label addresses and branch offsets after expansion, so that expansion size does not shift targets.
8. WHEN `blt`, `bgt`, `ble` or `bge` has an immediate as second operand, THE Assembler SHALL first load the immediate into `$at` (one `addiu` or `ori` when it fits 16 bits, otherwise `lui $at` and `ori $at, $at`), then emit `slt $at` and the branch as in 2.6.
9. WHEN `beqz rs, L` or `bnez rs, L` is assembled, THE Assembler SHALL emit `beq rs, $zero, L` or `bne rs, $zero, L`.
10. WHEN `div rd, rs, rt` is assembled, THE Assembler SHALL emit `div rs, rt` followed by `mflo rd`. WHEN `rem rd, rs, rt` is assembled, it SHALL emit `div rs, rt` followed by `mfhi rd`. The two-operand `div rs, rt` remains the real instruction.

## Requirement 3: Report line-accurate errors

**User story:** As a student, I want an error that names the exact line and column, so that I can fix my typo quickly.

### Acceptance criteria

1. WHEN source text contains an error, THE Assembler SHALL report each error with a 1-based line number, a 1-based column, and a short message.
2. THE Assembler SHALL report errors for at least: unknown mnemonic, unknown register, wrong operand count, operand of the wrong kind, immediate out of range, undefined label, duplicate label, unknown directive, malformed string literal, and instruction outside `.text`.
3. IF the source contains several independent errors, THEN THE Assembler SHALL report all of them in source order, up to a maximum of 50.
4. THE Assembler SHALL NOT throw an exception for any input string, including empty input, binary garbage and very long lines.
5. WHEN the error is on a line that came from a pseudo-instruction, THE Assembler SHALL report the pseudo-instruction's source line, not a generated one.
6. WHEN assembly fails, THE App SHALL show the errors in a list and SHALL move the editor cursor to the first error when the user activates that error.

## Requirement 4: Execute instructions correctly

**User story:** As a student, I want the simulator to compute exactly what real MIPS would, so that I can trust the results.

### Acceptance criteria

1. THE Machine SHALL keep `$zero` equal to 0 after every instruction.
2. THE Machine SHALL sign-extend immediates for arithmetic, set-less-than, branch offsets and load/store offsets, and SHALL zero-extend immediates for `andi`, `ori` and `xori`.
3. WHEN `add`, `sub` or `addi` overflows signed 32-bit range, THE Machine SHALL stop with an overflow error naming the source line, and SHALL NOT modify the destination register.
4. THE Machine SHALL wrap `addu`, `subu` and `addiu` modulo 2^32 without error.
5. WHEN `lb` executes, THE Machine SHALL sign-extend the byte. WHEN `lbu` executes, THE Machine SHALL zero-extend it.
6. THE Machine SHALL use little-endian byte order for `lw` and `sw`.
7. WHEN a branch is taken, THE Machine SHALL set the next PC to (PC + 4) + offset * 4. THE Machine SHALL NOT use delayed branches.
8. WHEN `jal` executes, THE Machine SHALL write the address of the next instruction (PC + 4) into `$ra`.
9. IF `lw` or `sw` uses an address that is not a multiple of 4, THEN THE Machine SHALL stop with an alignment error naming the source line.
10. THE Machine SHALL treat all arithmetic as 32-bit two's complement and SHALL expose register values as both signed and unsigned in the UI.
11. THE Machine SHALL keep two extra registers, HI and LO, and SHALL record them as registers 32 and 33 in the `reads` and `writes` of every Trace entry that uses them.
12. WHEN `mult` executes, THE Machine SHALL store the 64-bit signed product of `rs` and `rt` in HI (upper half) and LO (lower half). WHEN `multu` executes, it SHALL do the same with the unsigned product.
13. WHEN `mul rd, rs, rt` executes, THE Machine SHALL write the low 32 bits of the signed product to `rd` and, as MARS does, SHALL also set HI and LO to the 64-bit product.
14. WHEN `div rs, rt` executes, THE Machine SHALL set LO to the quotient truncated toward zero and HI to the remainder (same sign as the dividend). WHEN `divu` executes, it SHALL do the same on unsigned values. FOR `div` of -2^31 by -1, THE Machine SHALL set LO to -2^31 and HI to 0 without error.
15. IF `div` or `divu` has a divisor of 0, THEN THE Machine SHALL stop with a "divide by zero" error naming the source line (the pseudo-instruction's line when expanded), and SHALL NOT modify HI, LO or any register.
16. WHEN `mfhi rd` or `mflo rd` executes, THE Machine SHALL copy HI or LO into `rd`.
17. WHEN `blez`, `bgtz`, `bltz` or `bgez` executes, THE Machine SHALL compare `rs` with zero as a signed value and, when the condition holds, branch PC-relative as in 4.7.

## Requirement 5: Control execution: step, run, reset

**User story:** As a student, I want to step one instruction at a time, run to the end, and start over, so that I can follow my program.

### Acceptance criteria

1. WHEN the user presses Step, THE Machine SHALL execute exactly one real instruction and THE App SHALL highlight the source line of the next instruction to execute.
2. WHEN the user presses Run, THE App SHALL execute the program in chunks and yield to the browser between chunks, until the program exits, an error occurs, input is needed, the step limit is reached, or the user presses Pause.
3. WHEN the user presses Reset, THE Machine SHALL restore registers, memory, console, PC and trace to the state right after assembly.
4. THE Machine SHALL be deterministic: the same program, input values and settings SHALL always produce the same Trace.
5. IF the program runs for more than 100,000 instructions, THEN THE Machine SHALL stop with a "step limit reached" message that names the source line being executed, so that an infinite loop ends instead of running forever.
6. WHILE the Machine has stopped (exited, errored or limit reached), THE App SHALL disable Step and Run and keep Reset enabled.
7. WHEN the user edits the source, THE App SHALL discard the previous Machine and Trace and require assembly again before Step or Run.
8. WHILE Run is in progress, THE App SHALL stay responsive to input, SHALL replace the Run button with a keyboard-operable Pause button, and SHALL update the console and status between chunks, so that Run never freezes the page.
9. THE result of running a program SHALL NOT depend on the chunk size used.

## Requirement 6: Show registers and memory

**User story:** As a student, I want to see registers and memory change as I step, so that I can check my understanding.

### Acceptance criteria

1. THE App SHALL show all 32 general registers with name, number and value, plus PC, HI and LO, in decimal and hexadecimal.
2. WHEN a register changes during a Step, THE App SHALL mark it as changed until the next Step, using a visible text or shape cue in addition to color.
3. THE App SHALL show the data segment as address, word value and bytes, and SHALL state "little-endian" in the memory panel.
4. WHEN a store changes memory, THE App SHALL mark the affected bytes as changed until the next Step.
5. THE App SHALL let the user view memory starting at any address typed into an input, defaulting to the start of the data segment.

## Requirement 7: Syscalls and console

**User story:** As a student, I want print and input syscalls to work, so that my class programs behave like they do in MARS.

### Acceptance criteria

1. WHEN `syscall` executes with `$v0` = 1, THE Machine SHALL append the signed decimal value of `$a0` to the console.
2. WHEN `$v0` = 4, THE Machine SHALL append the NUL-terminated string at address `$a0`.
3. WHEN `$v0` = 11, THE Machine SHALL append the character whose code is the low byte of `$a0`.
4. WHEN `$v0` = 5, THE Machine SHALL read the next integer from the input box queue and place it in `$v0`.
5. IF `$v0` = 5 and no integer is queued, THEN THE Machine SHALL pause in an "awaiting input" state without advancing, and THE App SHALL move focus to the input box. WHEN the user submits an integer, execution SHALL be resumable from the same instruction.
6. IF the input is not a valid signed 32-bit integer, THEN THE App SHALL reject it with a message next to the input box and SHALL NOT change Machine state.
7. WHEN `$v0` = 10, THE Machine SHALL stop normally and THE App SHALL show "Program exited".
8. IF `$v0` holds any other service number, THEN THE Machine SHALL stop with an "unsupported syscall" error naming the source line.
9. THE App SHALL announce new console output to screen readers through a polite live region.

## Requirement 8: Pipeline timing model

**User story:** As a student, I want the timeline to follow the textbook 5-stage pipeline, so that it matches what my course teaches.

### Acceptance criteria

1. THE Pipeline Model SHALL consume only the Trace and SHALL NOT compute register or memory values.
2. THE Pipeline Model SHALL use the stages IF, ID, EX, MEM, WB and issue one instruction per cycle when no Hazard occurs.
3. THE Pipeline Model SHALL assume the register file is written in the first half of WB and read in the second half of ID.
4. WHILE forwarding is on, THE Pipeline Model SHALL forward EX/MEM to EX and MEM/WB to EX.
5. WHILE forwarding is on, WHEN an instruction that reads a register in EX uses the result of the immediately preceding `lw`, `lb` or `lbu`, THE Pipeline Model SHALL insert 1 stall.
6. WHILE forwarding is off, WHEN an instruction reads a register written by an earlier instruction that has not yet reached WB, THE Pipeline Model SHALL stall it in ID until the producer is in WB, which is at most 2 stalls.
7. THE Pipeline Model SHALL resolve `beq`, `bne`, `blez`, `bgtz`, `bltz`, `bgez` and the expanded pseudo-branches in ID with a predict-not-taken policy, and WHEN the branch is taken it SHALL flush 1 instruction.
8. WHILE forwarding is on, WHEN a branch or `jr` reads a register written by the immediately preceding ALU instruction, THE Pipeline Model SHALL insert 1 stall. WHEN it reads a register written by the immediately preceding load, THE Pipeline Model SHALL insert 2 stalls.
9. THE Pipeline Model SHALL resolve `j`, `jal` and `jr` in ID and flush 1 instruction for each.
10. THE Pipeline Model SHALL treat `syscall` as an instruction that reads `$v0` (and `$a0` for services 1, 4 and 11) in EX, like an ALU instruction, so that `li $v0, n` followed by `syscall` produces no Hazard while forwarding is on.
11. THE Pipeline Model SHALL read registers in ID only for `beq`, `bne`, `blez`, `bgtz`, `bltz`, `bgez` and `jr`, and SHALL read registers in EX for every other instruction, including `syscall`, `mult`, `div`, `mul`, `mfhi`, `mflo` and the store data register.
12. THE Pipeline Model SHALL schedule the expanded real instructions of a pseudo-instruction individually.
13. THE Pipeline Model SHALL treat `mult`, `multu`, `div`, `divu`, `mul`, `mfhi` and `mflo` as single-cycle in EX, SHALL treat HI and LO as registers for hazard detection (a producer writing HI or LO and a consumer reading it follow the same rules as any other register), and THE App SHALL state this simplification next to the timeline.
14. THE Pipeline Model SHALL expose a `PipelineConfig` object so that a different branch-resolution convention can be added later, and SHALL default to the rules above without change.

## Requirement 9: Hazard records and ghost explanations

**User story:** As a student, I want each stall or flush explained in one plain sentence naming the two lines and the register, so that I learn why it happened.

### Acceptance criteria

1. WHEN the Pipeline Model inserts a stall or flush, THE Pipeline Model SHALL record exactly one Hazard with `kind`, `producerLine`, `consumerLine`, `register`, `cyclesLost` and `wouldForwardingFix`.
2. THE Pipeline Model SHALL use these kinds: `raw` (a non-load result needed in EX, including HI and LO), `load-use` (load result needed in EX, including by a store or `syscall`), `branch-data` (result needed by a branch or `jr` in ID), and `control` (taken branch or jump flush). THE Hazard SHALL also record the producer and consumer opcodes.
3. WHEN a consumer waits on more than one register, THE Pipeline Model SHALL record the Hazard for the register that determines the stall length, and SHALL break ties in the order of the consumer's `reads` list (`rs` before `rt`, `$v0` before `$a0`).
4. FOR a `control` Hazard, THE Pipeline Model SHALL set `producerLine` to the line of the branch or jump, `consumerLine` to the line of the instruction fetched next after the transfer, and `register` to none.
5. WHILE forwarding is off, THE Pipeline Model SHALL set `wouldForwardingFix` to true WHEN turning forwarding on would remove all stalls for that pair. In every other case it SHALL set it to false.
6. FOR every Hazard, THE App SHALL generate one sentence that names the kind in plain words, both line numbers, the register (when there is one), and the cycles lost. THE sentence SHALL name the consumer by what it is: "the branch" for `beq`, `bne`, `blez`, `bgtz`, `bltz` and `bgez`, "the jr" for `jr`, "the store" for `sw` and `sb`, "the syscall" for `syscall`, and "line N" otherwise. WHEN the consumer is a store waiting on a load, the sentence SHALL say the store needs the loaded value in EX. WHEN `wouldForwardingFix` is true, the sentence SHALL also say that forwarding would fix it.
7. THE App SHALL show the Ghost for a Hazard on the timeline at the cycle where the stall or flush occurs, and SHALL show the Hazard's sentence in a text list that does not require hovering.
8. WHEN the user activates a Ghost or a list entry, THE App SHALL highlight the producer and consumer lines in the editor.

## Requirement 10: Forwarding toggle and cycle totals

**User story:** As a student, I want to turn forwarding on and off and watch the cycle count change, so that I can see the ghosts leave.

### Acceptance criteria

1. THE App SHALL provide a forwarding toggle operable by keyboard, with an accessible name and a visible on/off state.
2. WHEN the user changes the toggle, THE App SHALL recompute the timeline from the existing Trace without re-running the program.
3. THE App SHALL show total cycles, instruction count (real instructions executed), stall cycles, flush cycles, and CPI.
4. THE App SHALL show the total cycles for both forwarding settings and the difference between them.
5. FOR any non-empty Trace, THE Pipeline Model SHALL report total cycles equal to instruction count + 4 + the sum of `cyclesLost` over all Hazards.
6. FOR any program, THE final registers and memory SHALL be identical with forwarding on, with forwarding off, and in the Machine run on its own. Only cycle counts and Hazards SHALL differ.
7. FOR any Trace, total cycles with forwarding on SHALL be less than or equal to total cycles with forwarding off.

## Requirement 11: Pipeline timeline view

**User story:** As a student, I want a cycle-by-cycle diagram, so that I can see each instruction move through the stages.

### Acceptance criteria

1. THE App SHALL render the timeline as a grid with one row per executed instruction and one column per cycle, with each cell showing the stage name (IF, ID, EX, MEM, WB) as text.
2. THE App SHALL label each row with its source line number and instruction text, and SHALL mark rows produced by a pseudo-instruction expansion.
3. WHEN an instruction is stalled, THE App SHALL show a stall cell with the text "stall" in the stalled cycles.
4. WHEN a flush occurs, THE App SHALL show a bubble cell with the text "flush".
5. WHILE a page is wider than the visible area, THE App SHALL scroll the timeline horizontally without losing the row labels and SHALL let the user focus any cell by keyboard.
6. WHILE the user steps through the program, THE App SHALL extend the timeline with the executed instructions so far and SHALL show the page that contains the newest row.
7. THE App SHALL render the timeline as a semantic table (or grid role) so that screen readers can read row, column and cell content.
8. THE App SHALL render the timeline in pages of 200 rows, SHALL render only the cycle columns spanned by the rows of the current page, and SHALL provide keyboard-operable Previous and Next page controls and a text indicator such as "Rows 201-400 of 1,532".
9. THE totals (cycles, stalls, flushes, CPI) and the hazard counts SHALL cover the whole Trace regardless of the current page. THE hazard list SHALL list the Hazards whose consumer row is on the current page and SHALL state the total Hazard count.
10. WHEN the user activates a Hazard whose rows are on another page, THE App SHALL switch to that page.

## Requirement 12: Built-in examples and pasted programs

**User story:** As a student, I want ready-made examples and the freedom to paste my own program, so that I can try the tool right away.

### Acceptance criteria

1. THE App SHALL include three built-in examples: loop sum, array copy, and a load-use hazard demo.
2. WHEN the user selects an example, THE App SHALL load its source into the editor and reset the Machine and Trace.
3. THE loop sum example SHALL compute the sum of 1 through 10 and print 55.
4. THE array copy example SHALL copy a word array in `.data` to another array using `lw` and `sw`, and SHALL end with the destination equal to the source.
5. THE load-use demo SHALL produce at least one `load-use` Hazard of 1 cycle with forwarding on, and SHALL be shorter by at least 1 cycle with the reordering shown in its comments.
6. WHEN the user pastes or types any program into the editor, THE App SHALL accept it up to 200 KB of text.
7. THE App SHALL show the first-run state with the loop sum example loaded and a hint on how to run it.
8. THE built-in examples SHALL assemble without errors and SHALL run to a normal exit in an automated test.

## Requirement 13: Halloween theme, accessibility and keyboard use

**User story:** As a student, I want a spooky look that is still easy to read and works without a mouse.

### Acceptance criteria

1. THE App SHALL use a dark background with pumpkin-orange accents and small ghost sprites.
2. THE App SHALL give every text and its background a contrast ratio of at least 4.5:1 (3:1 for large text), and every meaningful non-text element (borders of controls, focus rings, Ghost icons) at least 3:1 against adjacent colors.
3. THE App SHALL NOT use color as the only carrier of information. Hazard kinds, changed registers, stalls and errors SHALL also have a text label or a distinct shape.
4. THE App SHALL make every control reachable and operable by keyboard in a logical tab order, with a visible focus indicator on each.
5. THE App SHALL provide keyboard shortcuts for Assemble, Step, Run, Reset and the forwarding toggle, SHALL list them in the UI, and SHALL NOT trap focus in the editor (an Escape-then-Tab route out SHALL work or the editor SHALL leave Tab for navigation).
6. WHERE the user's system sets `prefers-reduced-motion`, THE App SHALL disable ghost animations.
7. THE Ghost sprites SHALL be decorative or labeled: decorative sprites SHALL be hidden from assistive technology, and Ghosts that mark Hazards SHALL expose the Hazard sentence as their accessible name.
8. THE App SHALL use landmarks and headings so that each panel (editor, controls, registers, memory, console, timeline, hazards) can be reached by screen reader navigation.
9. THE App SHALL remain usable at 200% browser zoom without horizontal scrolling of the page body.
10. THE App SHALL display errors and status changes (assembled, exited, error, awaiting input) in an `aria-live` region.

## Requirement 14: Static, offline and deterministic delivery

**User story:** As a student, I want to open the page with no install and no account, and have it keep working offline.

### Acceptance criteria

1. THE App SHALL build to static files that can be served from a GitHub Pages project page, with Vite `base` configured for the repository name.
2. THE App SHALL make no network requests at runtime and SHALL bundle all fonts, images and scripts.
3. THE App SHALL NOT use accounts, a backend, analytics or paid AI APIs.
4. THE assembler, Machine and Pipeline Model SHALL be free of DOM and framework imports.
5. WHEN `npm test` runs, THE test suite SHALL run all unit and property-based tests headless and exit non-zero on any failure.
6. WHEN `npm run build` runs on a clean checkout after `npm install`, THE build SHALL succeed.
7. THE README SHALL explain how to run locally, test, build and deploy.
8. THE repository SHALL contain an MIT LICENSE file at its root.
9. EACH module that implements an ISA or pipeline rule SHALL cite the matching rule from `mips-subset.md` in a comment.

## Requirement 15: Course-style programs run without edits

**User story:** As a student, I want programs written the way my course writes them to assemble and run as they are.

### Acceptance criteria

1. THE Assembler and Machine SHALL assemble and run to a normal exit a recursive exponentiation-by-squaring program (`tests/fixtures/fast-power.s`) that uses `jal`, `jr`, the stack, `mul`, three-operand `div` and `blez`, and SHALL print the correct answer.
2. THE Assembler and Machine SHALL assemble and run to a normal exit a Shell sort program (`tests/fixtures/shell-sort.s`) that reads its array with syscall 5 and uses `beqz`, `bgt`, `ble`, bare-label `lw`/`sw`, `.align` and `.space`, and SHALL print the array in sorted order.
3. THE two programs SHALL be written from scratch as test fixtures and SHALL also pass the forwarding on/off invariant in requirement 10.6.

## Out of scope for the MVP

- Delayed branches, floating point (`l.d`, syscalls 3 and 7), coprocessors, multi-cycle mult/div latency, and any instruction or syscall not listed above.
- Branch resolution in MEM or other conventions (the `PipelineConfig` hook exists, only the ID convention is implemented).
- Caches, branch predictors, multiple issue, and structural hazards.
- Saving programs to a server, sharing links, and accounts.
