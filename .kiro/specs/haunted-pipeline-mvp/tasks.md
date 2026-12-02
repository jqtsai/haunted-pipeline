# Implementation Plan: Haunted Pipeline MVP

Conventions for every task:

- It leaves `npm test` and `npm run build` green, and is a small reviewable commit.
- Modules that implement an ISA or pipeline rule cite the rule from `mips-subset.md` in a comment.
- Property-based tests (fast-check) are written in the same task as the code they verify. They are marked **PBT** and carry the property number from `design.md` §9.
- Test files mirror `src/` under `tests/`.
- Requirement references are in parentheses.
- Sub-tasks marked with `*` after the checkbox (`- [ ]*`) are optional: the jsdom UI tests and the Devpost docs. Every PBT and every core unit test is required.

## Tasks

- [x] 1. Scaffold the project
  - Create `package.json` with Vite, TypeScript (strict), Vitest, fast-check, jsdom. Scripts: `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`), `preview`.
  - Add `tsconfig.json` (strict), `vite.config.ts` with `base: '/haunted-pipeline/'`, Vitest config (node by default, jsdom for `tests/ui/**`).
  - Create the directory layout from `structure.md` and a placeholder `index.html` and `src/ui/main.ts`.
  - Add a README skeleton (run, test, build, deploy) and a GitHub Pages workflow `.github/workflows/pages.yml` that runs `npm ci`, `npm test`, `npm run build` and publishes `dist/`.
  - Confirm `LICENSE` is MIT and `.gitignore` does not ignore `.kiro/`.
  - Add one smoke test so `npm test` is non-empty.
  - _Requirements: 14.1, 14.5, 14.6, 14.7, 14.8_

- [x] 2. ISA tables and shared types
  - [x] 2.1 Write `src/core/isa.ts`: `Op`, `Instr`, register name/number table (`$zero`..`$ra`, `$0`..`$31`), the `HI = 32` and `LO = 33` register ids, instruction formats and operand shapes for every real instruction, including `mult`, `multu`, `div`, `divu`, `mfhi`, `mflo`, `mul`, `blez`, `bgtz`, `bltz`, `bgez`.
    - Cite the "Real instructions" rule from `mips-subset.md`.
    - _Requirements: 1.5, 1.6, 4.11_
  - [x] 2.2 Unit tests: every register name and number maps to the expected index; unknown names return nothing; every mnemonic in the steering "Real instructions" list has an operand shape.
    - _Requirements: 1.5, 1.6_

- [x] 3. Assembler: lexer and parser
  - [x] 3.1 Implement `lexer.ts` and `parser.ts` producing statements and collected errors (labels, comments, sections, directives, mnemonics, operands, `offset($reg)` and `label($reg)`).
    - _Requirements: 1.1, 1.2, 1.4, 1.5, 1.7, 3.1_
  - [x] 3.2 Unit tests for each token and statement form, including a label alone on a line, a comment containing `#` inside a string, and CRLF line endings.
    - _Requirements: 1.4_
  - [x] 3.3 **PBT (P1):** `assemble(anyString)` never throws; every error has `1 <= line <= lineCount` and `column >= 1`. Use `fc.string()`, `fc.string({ unit: 'binary' })` (fast-check 4 removed `fullUnicodeString`), very long lines and strings built from MIPS-like fragments.
    - _Requirements: 3.1, 3.4_

- [x] 4. Assembler: data directives
  - [x] 4.1 Implement `directives.ts`: `.word`, `.byte`, `.asciiz`, `.ascii`, `.space`, `.align`, `.globl`; data labels; little-endian layout.
    - Cite the "Directives" and "Byte order" rules.
    - _Requirements: 1.2, 1.3, 1.10_
  - [x] 4.2 Unit tests for each directive, escapes (`\n`, `\t`, `\"`, `\\`), and the malformed-string error.
    - _Requirements: 3.2_
  - [x] 4.3 **PBT (P3):** for arbitrary int32 lists, `.word` bytes equal the little-endian bytes of each value; `.asciiz` occupies length + 1 bytes ending in 0; `.align n` leaves the next address a multiple of 2^n.
    - _Requirements: 1.10_

- [x] 5. Assembler: pseudo-instruction expansion
  - [x] 5.1 Implement `pseudo.ts` as a table (see `design.md` §4), tagging every expansion with the source line and `fromPseudo` text. Cover `li`, `la`, `move`, `b`, `nop`, `beqz`, `bnez`, `blt/bgt/ble/bge` (register and immediate second operand), and three-operand `div`/`rem`. `la` and 32-bit `li` use `lui $at,hi` + `ori rd,$at,lo`. Expand bare `lw/sw/lb/lbu/sb label` and `label($reg)` with the `hi + 1` adjustment when the signed low half is negative.
    - Cite the "Pseudo-instructions" rule.
    - _Requirements: 1.7, 1.7a, 2.1..2.10_
  - [x] 5.2 Unit tests: exact expansion for every pseudo, the three `li` size cases (signed16, unsigned16, 32-bit using `$at`), `la` using `$at`, immediate-operand branches for 16-bit and 32-bit immediates, `div`/`rem` expansion, and `lw rt,label` for a label whose low half is `0x7fff`, `0x8000` and `0xffff`.
    - _Requirements: 1.7a, 2.4, 2.5, 2.6, 2.8, 2.9, 2.10_
  - [x] 5.3 **PBT (P23, assembler level):** for any data-segment address in the 64 KB area `0x10010000..0x1001ffff`, the emitted `hi` and `lo` satisfy `(hi << 16) + signExtend16(lo) = address`, with the `+1` adjustment applied exactly when bit 15 of the address is set.
    - _Requirements: 1.7a_

- [x] 6. Assembler: label resolution, entry point, errors
  - [x] 6.1 Implement `resolve.ts` and `errors.ts`: address assignment after expansion, forward references, PC-relative branch offsets with range check, `j/jal` targets, entry selection (`main` or first instruction), duplicate and undefined labels, immediate range checks, and the 50-error cap.
    - Cite the "Branch targets" rule.
    - _Requirements: 1.8, 1.9, 1.11, 2.7, 3.2, 3.3, 3.5_
  - [x] 6.2 Unit tests: one test per error type in R3.2 asserting exact line, column and message, and an error inside a pseudo-instruction reporting the pseudo's line.
    - _Requirements: 3.1, 3.2, 3.5_
  - [x] 6.3 **PBT (P2):** take a known-valid program, replace one token on a random line k with a bad one (unknown mnemonic, bad register, undefined label), and assert an error is reported on line k.
    - _Requirements: 3.1_
  - [x] 6.4 **PBT (P6):** for generated programs with branches over varying distances, every resolved branch satisfies `target = (pc + 4) + offset * 4` and points to the labeled instruction.
    - _Requirements: 1.11, 2.7_

- [x] 7. Checkpoint: assembler
  - Run `npm test` and `npm run build`. Ask the user if questions arise.

- [x] 8. Functional simulator: registers, memory, ALU
  - [x] 8.1 Implement `registers.ts` (`$zero` write ignored, plus `hi` and `lo`), `memory.ts` (sparse, little-endian, alignment checks), and `alu.ts` (checked and wrapping add/sub, shifts, slt/sltu, and BigInt-based `mult`, `multu`, `div`, `divu` with truncation toward zero, `-2^31 / -1` handling, and a typed divide-by-zero error).
    - Cite the "Semantics to property-test" rules and the HI/LO line of the "Real instructions" rule.
    - _Requirements: 4.1, 4.3, 4.4, 4.5, 4.6, 4.12, 4.14, 4.15_
  - [x] 8.1a **PBT (P24, ALU level):** `mult/multu` HI:LO and `div/divu` quotient and remainder match a BigInt reference for any operands (including `-2^31`, `-1`, `0x7fffffff`); a zero divisor raises the divide-by-zero error.
    - _Requirements: 4.12, 4.14, 4.15_
  - [x] 8.2 **PBT (P9):** `add/sub/addi` overflow exactly when the BigInt result is outside int32; `addu/subu/addiu` equal the BigInt result mod 2^32.
    - _Requirements: 4.3, 4.4_
  - [x] 8.3 **PBT (P11):** `sll/srl/sra` for shift amounts 0..31 and `slt/sltu` match BigInt reference implementations.
    - _Requirements: 4_
  - [x] 8.4 **PBT (P10):** `sw` then `lw` round-trips; `sw` then four `lbu` returns the little-endian bytes; `lb` sign-extends and `lbu` zero-extends every byte value 0..255.
    - _Requirements: 4.5, 4.6_

- [x] 9. Functional simulator: instruction execution and trace
  - [x] 9.1 Implement `execute.ts` and `trace.ts`: all real instructions including `mult/multu/div/divu/mfhi/mflo/mul` and `blez/bgtz/bltz/bgez`, immediate extension rules, PC-relative branches (no delay slot), `jal` writing `$ra`, alignment and divide-by-zero errors, `TraceEntry` fields (`reads`, `readStage`, `writes` as a list that includes HI and LO where used, `kind`, `taken`). `readStage` is `'ID'` only for `beq/bne/blez/bgtz/bltz/bgez/jr`.
    - Cite the "Real instructions" and "Semantics" rules.
    - Note: `syscalls.ts` and `machine.ts` were written in this task because the execution-level property tests below need a runner; tasks 10 and 11 add their tests.
    - _Requirements: 4.1..4.17, 8.11_
  - [x] 9.2 Unit tests: one program per instruction group with hand-checked register results; `jal`/`jr` round trip; taken and not-taken branches.
    - _Requirements: 4.7, 4.8_
  - [x] 9.2a Create `tests/helpers/arbProgram.ts`, the terminating random-program generator described in `design.md` §9, with a sanity test that every generated program assembles and exits. It is reused by 9.3, 11.3, 13.x and 14.x.
    - _Requirements: 5.4_
  - [x] 9.3 **PBT (P7):** for random programs that include writes to `$zero` (including via `lw`, `jal`-free ops, `lui`), `$zero` is 0 after every step.
    - _Requirements: 4.1_
  - [x] 9.4 **PBT (P8):** `andi/ori/xori` zero-extend and `addiu/slti/sltiu/lw/sw` offsets sign-extend, compared with a BigInt reference over random registers and immediates.
    - _Requirements: 4.2_
  - [x] 9.5 **PBT (P4, P5, P25):** assemble and run `li rd, n` for any int32 `n` (expect `rd = n`); `blt/bgt/ble/bge` with a register and with an immediate second operand for any int32 values (branch taken exactly when the signed comparison holds); `blez/bgtz/bltz/bgez` against the signed comparison with 0; `beqz/bnez` against `beq/bne $zero`.
    - _Requirements: 2.4, 2.6, 2.8, 2.9, 4.17_
  - [x] 9.6 **PBT (P23, execution level):** build a program with `.space k` before a label (any `k` multiple of 4 from 0 to 65532, so the label address covers offsets with bit 15 set and clear), store a generated word at the label, then check that `lw rt,label`, `sw rt,label`, `lb/lbu/sb rt,label`, `lw rt,label($reg)` and `la` reach exactly that address and value.
    - _Requirements: 1.7, 1.7a_
  - [x] 9.7 **PBT (P24, CPU level):** run `mult`, `multu`, `mul`, `div`, `divu`, `mfhi`, `mflo` and the three-operand `div`/`rem` pseudos on random operands against a BigInt reference, checking `rd`, HI and LO. Unit tests: divide by zero stops with a "divide by zero" error naming the line (the pseudo's line when expanded) and leaves HI, LO and registers unchanged; `mul` also sets HI and LO; trace `reads`/`writes` contain ids 32 and 33 where expected.
    - _Requirements: 4.11..4.16_

- [x] 10. Functional simulator: syscalls and console
  - [x] 10.1 Implement `syscalls.ts`: services 1, 4, 5, 10, 11, the input queue, `awaiting-input` state, unsupported-service error, string cap.
    - Cite the "syscall" rule.
    - _Requirements: 7.1..7.8_
  - [x] 10.2 Unit tests: each service, resume after input, invalid service number, and `syscall` trace entry reads (`$v0`, plus `$a0` for 1, 4, 11) with `readStage` `'EX'`.
    - _Requirements: 7.1..7.8_

- [x] 11. Functional simulator: Machine control
  - [x] 11.1 Implement `machine.ts`: `step`, `run(budget?)` (stops after `budget` instructions with status still `running`), `reset`, `provideInput`, `snapshot` (with changed-register and changed-byte sets, HI and LO included), a 100,000-instruction step limit, status transitions, runtime error type with source line.
    - _Requirements: 5.1..5.6, 5.9, 6.2, 6.4_
  - [x] 11.2 Unit tests: step advances one real instruction; status after exit, error and limit; infinite loop stops at 100,000 instructions with a line number; `run(budget)` returns with status `running` when the budget is exhausted; reset restores post-assembly state.
    - _Requirements: 5.1, 5.2, 5.3, 5.5_
  - [x] 11.3 **PBT (P12):** for generated programs, run, reset, run again gives equal traces, registers, memory and console.
    - _Requirements: 5.3, 5.4_
  - [x] 11.4 **PBT (P21):** for generated programs (and for an infinite loop that hits the step limit), repeated `run(budget)` calls with any generated budget sequence produce the same trace, registers, memory, console and final status as one uninterrupted `run()`.
    - _Requirements: 5.5, 5.9_

- [x] 12. Checkpoint: functional simulator
  - Run `npm test` and `npm run build`. Ask the user if questions arise.

- [x] 13. Pipeline model: timing and totals
  - [x] 13.1 Implement `pipeline/timing.ts` and `pipeline/index.ts`: the scheduler from `design.md` §6 (`base`, `ready` table, `id`, row cells, totals) taking only a Trace and `PipelineConfig`.
    - Cite each of the pipeline rules (forwarding, load-use, no-forwarding wait, branch ID resolution, jump flush, syscall reads in EX, mult/div single-cycle with HI/LO as registers).
    - Note: `hazards.ts` was written in this task because hazards are recorded inside the scheduling loop and 13.3/13.6 check them; task 14 adds its tests.
    - _Requirements: 8.1..8.14, 10.3_
  - [x] 13.2 Unit tests with hand-computed timelines from the steering file: no hazard; ALU then dependent with forwarding off (2 stalls) and on (0); one instruction between (1 stall off); `lw` then use (1 stall on, 2 off); `lw` then `sw` of the loaded register (1 stall on); ALU then `beq` (1 stall on); `lw` then `beq` (2 stalls on); ALU then `blez` (1 stall on); `jr $ra` right after `lw $ra` (2 stalls on); taken `beq` (1 flush); `j`, `jal`, `jr` (1 flush each); `li $v0,n` then `syscall` (no Hazard with forwarding on, 2 stalls off); `div` then `mflo` (0 stalls on, 2 off, Hazard register is LO); `mult` then `mfhi` (register HI); `slt $at` then `bne $at` from a `blt` expansion; `lui $at` then `ori rd,$at` from `la` (2 stalls off, 0 on).
    - _Requirements: 8.4..8.13_
  - [x] 13.3 **PBT (P13):** for random traces (generated through the Machine) and both settings, `totalCycles = N + 4 + Σ cyclesLost`.
    - _Requirements: 10.5_
  - [x] 13.4 **PBT (P14):** `total(on) <= total(off)` for random traces.
    - _Requirements: 10.7_
  - [x] 13.5 **PBT (P15):** no data stall exceeds 2 with forwarding off; with forwarding on, none exceeds 1 for EX readers (including `syscall`, stores, `mult/div/mul`, `mfhi/mflo`) and 2 for ID readers (`beq/bne/blez/bgtz/bltz/bgez/jr`).
    - _Requirements: 8.5..8.8, 8.11_
  - [x] 13.6 **PBT (P27):** over generated sequences, a producer of HI or LO followed by `mfhi`/`mflo` yields a Hazard with register 32 or 33 exactly when distance and setting require a stall; `li $v0,n` directly before `syscall` never yields a Hazard with forwarding on.
    - _Requirements: 8.10, 8.13_

- [x] 14. Pipeline model: hazard records and the cross-module invariant
  - [x] 14.1 Implement `pipeline/hazards.ts`: one Hazard per stall or flush with `kind`, lines, register (HI and LO allowed), `producerOp`, `consumerOp`, `cyclesLost`, `wouldForwardingFix`, `atCycle`, seq indexes; tie-breaking in the order of the consumer's `reads`.
    - Cite the "Every stall/flush records a Hazard" rule.
    - _Requirements: 9.1..9.5_
  - [x] 14.2 Unit tests: kind selection (`raw`, `load-use`, `branch-data`, `control`), `wouldForwardingFix` true/false cases, `control` hazard fields, tie on `rs`/`rt`, no flush charged after a final taken jump.
    - _Requirements: 9.2..9.5_
  - [x] 14.3 **PBT (P16, P17):** every stall or flush yields exactly one Hazard; `Σ cyclesLost = stallCycles + flushCycles`; producer precedes consumer; the named register is in the consumer's reads and the producer's writes.
    - _Requirements: 9.1_
  - [x] 14.4 **PBT (P18, the invariant):** implement `runProgram(program, cfg)` in `tests/helpers` and check, for generated programs, that final registers, memory, console and trace are identical with forwarding on, forwarding off, and the Machine run alone, while only cycle counts and Hazards may differ. The generator includes `mul/mult/div/mfhi/mflo`, `blez/bgtz/bltz/bgez`, and `beqz/bnez`, and a second generator allows overflow and divide by zero and compares the reported error. Task 16.6 reuses `runProgram` for the two course-style fixtures.
    - _Requirements: 10.6_
  - [x] 14.5 Boundary test: no file under `src/core/pipeline/` imports `alu`, `execute`, `memory` or `registers` from `src/core/cpu/` (type-only imports from `trace.ts` allowed).
    - _Requirements: 8.1_

- [x] 15. Checkpoint: core complete
  - Run `npm test` and `npm run build`. Ask the user if questions arise. The core (assembler, CPU, pipeline) should be finished and framework-free before UI work starts.

- [x] 16. Built-in examples and course-style fixtures
  - [x] 16.1 Write `src/examples/loop-sum.s`, `array-copy.s`, `load-use.s` (with comments explaining the hazard and the reordering fix) and `index.ts` exporting `{id, title, source}`. Import `.s` files as raw strings through Vite.
    - _Requirements: 12.1, 12.3, 12.4, 12.5_
  - [x] 16.2 Tests: each example assembles, exits normally; loop sum prints `55`; array copy ends with destination words equal to source; load-use demo has exactly one `load-use` Hazard of 1 cycle with forwarding on, and the reordered variant (also stored in the test) takes at least 1 fewer cycle.
    - _Requirements: 12.3, 12.4, 12.5, 12.8_
  - [x] 16.3 Write the fixture `tests/fixtures/fast-power.s` from scratch: read a base and an exponent with syscall 5 and compute the power by recursive squaring with a `power` procedure (`jal`, `jr $ra`, stack frame saving `$ra` and both arguments, `blez` for the base case, `mul` for the squares, the three-operand `div` pseudo for the halving), then print the result with syscall 1 and exit with syscall 10. Test: input `2 10` prints `1024`, `5 0` prints `1`, `-2 3` prints `-8`, `3 20` prints `-808182895` (hand-computed wrap modulo 2^32); it assembles, exits normally, and leaves `$sp` at its initial value.
    - _Requirements: 15.1_
  - [x] 16.4 Write the fixture `tests/fixtures/shell-sort.s` from scratch: read a count `n` and then `n` integers with syscall 5 into an array declared with `.align 2` and `.space`; keep the count in a `.word` variable accessed with bare-label `lw`/`sw`; handle `n = 0` with `beqz`; sort with Shell sort over the gaps n/2, n/4, ..., 1 using `bgt` and `ble`; print the elements separated by spaces and exit with syscall 10. Test: input `6 5 -3 9 0 5 2` prints `-3 0 2 5 5 9 ` (trailing space), `0` prints nothing, `1 42` prints `42 `.
    - _Requirements: 15.2_
  - [x] 16.5 **PBT (P26):** run `fast-power.s` for generated int32 bases and exponents 0..64 against a BigInt reference (`BigInt.asIntN(32, b ** e)`), and `shell-sort.s` for generated int32 arrays (length 0..40, duplicates, extremes `-2^31` and `2^31-1`) against `Array.sort`. Both stay within the 100,000-instruction step limit for these sizes.
    - _Requirements: 15.1, 15.2_
  - [x] 16.6 Run both fixtures (and `fp-smooth.s`) and the three built-in examples through the `runProgram` helper from 14.4 and assert the P18 invariant (identical final state with forwarding on, off, and in the Machine alone); also assert the pipeline totals formula `N + 4 + Σ cyclesLost` and that at least one Hazard of each of `raw`, `load-use`, `branch-data` and `control` appears across the two fixtures `fast-power.s` and `shell-sort.s`.
    - _Requirements: 10.5, 10.6, 15.3_

- [x] 17. UI foundation: theme, tokens, accessibility base
  - [x] 17.1 Create `tokens.ts`, `theme.css`, `contrast.ts`, the page landmarks and headings, skip link, focus-visible style, `announcer.ts` (polite and assertive live regions), and reduced-motion rules. Bundle system font stacks only.
    - _Requirements: 13.1, 13.2, 13.4, 13.6, 13.8, 13.10, 14.2_
  - [x] 17.2 **PBT (P20):** contrast ratio function matches known WCAG values; every declared text/background token pair >= 4.5 and every non-text pair >= 3 (fast-check over the token pair list, plus fixed known-answer tests such as black on white = 21).
    - _Requirements: 13.2_

- [x] 18. UI: editor, assemble, errors, controls
  - [x] 18.1 Implement `store.ts`, `editor.ts` (textarea with line gutter, current-line and highlighted-lines overlay), the errors list (activating an entry moves the cursor), `controls.ts` (Assemble, Step, Run/Pause, Reset with disabled states), `shortcuts.ts`, and the input box for syscall 5 with validation.
    - _Requirements: 3.6, 5.1..5.8, 7.5, 7.6, 12.6, 13.5_
  - [x] 18.1a Implement `src/ui/runner.ts`: chunked Run calling `machine.run(2000)` in a loop, yielding through an injectable scheduler (`setTimeout(0)` by default), refreshing console and status after each chunk, and stopping on a terminal status, `awaiting-input` or Pause. Unit test (node, no jsdom) with a fake scheduler: a 100,000-instruction runaway loop takes about 50 chunks and ends with "step limit reached"; the scheduler is called between every pair of chunks; Pause stops after the current chunk; the result equals an uninterrupted `run()`.
    - _Requirements: 5.2, 5.5, 5.8, 5.9_
  - [ ]* 18.2 jsdom tests: Tab order reaches every control, shortcuts trigger actions, disabled states follow Machine status, Run turns into Pause while running, editing the source invalidates the Machine, an invalid input shows its message and leaves state unchanged.
    - _Requirements: 5.6, 5.7, 5.8, 7.6, 13.4, 13.5_

- [x] 19. UI: registers, memory and console panels
  - [x] 19.1 Implement `registersPanel.ts` (name, number, signed/unsigned and hex, PC, HI, LO, "changed" text tag), `memoryPanel.ts` (address input, word and byte view, "little-endian" caption, changed-byte marker), `consolePanel.ts` (live region).
    - _Requirements: 6.1..6.5, 7.9, 13.3_
  - [ ]* 19.2 jsdom tests: after a step, changed registers (including HI and LO after `mult`) carry the text tag; memory view follows the typed address; console output is in the live region.
    - _Requirements: 6.2, 6.4, 6.5, 7.9_

- [x] 20. UI: timeline, ghosts and hazard list
  - [x] 20.1 Implement `ghostText.ts` (pure, with `consumerName` for "the branch", "the jr", "the store", "the syscall", or "line N"), `ghosts.ts` (SVG sprites with text badges per kind), `timelinePage.ts` (pure `pageWindow`, 200 rows per page, only the columns the page spans), `timeline.ts` (semantic table, stage text in each cell, stall and flush cells, roving tabindex, Previous/Next controls, "Rows 201-400 of N" indicator, follow-newest-row while stepping, the "mult/div take 1 cycle in EX in this model" caption) and `hazardList.ts` (visible sentence list for the page's Hazards plus the total count; activating an entry highlights producer and consumer lines and switches page if needed).
    - _Requirements: 8.13, 9.6, 9.7, 9.8, 11.1..11.10, 13.3, 13.7_
  - [x] 20.2 **PBT (P19):** for arbitrary Hazards and source line arrays, the sentence includes both line numbers, the register name when present (`$hi`/`$lo` for 32/33), the cycle count with correct plural, and "forwarding" when `wouldForwardingFix`; the subject is "the branch" for `beq/bne/blez/bgtz/bltz/bgez`, "the jr" for `jr`, "the store" for `sw/sb`, "the syscall" for `syscall`, and "line N" otherwise; a store waiting on a load says it needs the loaded value in EX; `control` sentences name the producer as branch, jump or jr.
    - _Requirements: 9.6_
  - [x] 20.2a **PBT (P22):** `pageWindow` over generated `PipelineResult`s (1 to 1,000 rows): pages partition the rows exactly once in order, `pageCount = ceil(N / 200)`, no page has more than 200 rows, and every cell of a page's rows lies within `[firstCycle, lastCycle]`. Unit test: a 100,000-row result yields a page of at most 200 rows whose column span is under 1,000 cycles.
    - _Requirements: 11.8, 11.9_
  - [ ]* 20.3 jsdom tests: the timeline is a table with row and column headers; stall and flush cells have text; Previous/Next work by keyboard and the indicator updates; a result above 200 rows renders only 200 rows; ghost accessible name equals the sentence; decorative sprites are `aria-hidden`.
    - _Requirements: 11.1..11.4, 11.7, 11.8, 13.7_

- [x] 21. UI: forwarding toggle, totals and exorcism summary
  - [x] 21.1 Add the forwarding toggle (a labeled switch with visible on/off text) and the totals panel (total cycles, instructions, stalls, flushes, CPI, totals for both settings, difference, and the "exorcised N ghosts, saved M cycles" line). The toggle recomputes from the existing Trace without re-running.
    - _Requirements: 10.1..10.4, 13.6_
  - [ ]* 21.2 jsdom tests: toggling updates the timeline and totals and does not call `Machine.run`; both totals are shown; the summary matches the diff of the two runs.
    - _Requirements: 10.2, 10.4_

- [x] 22. UI: examples picker and first-run state
  - [x] 22.1 Add the example picker (keyboard-operable select), load-on-select with Machine reset, and the first-run state (loop sum loaded plus a "Press Run" hint). Pasting and typing work up to 200 KB.
    - _Requirements: 12.2, 12.6, 12.7_
  - [ ]* 22.2 jsdom tests: selecting each example loads its source and resets state; a pasted program of 200 KB is accepted and assembled without freezing the test.
    - _Requirements: 12.2, 12.6_

- [x] 23. Accessibility and offline pass
  - [x] 23.1 Walk the whole app by keyboard only; fix tab order, focus traps and missing names. Test 200% zoom layout (CSS `min-width` and wrapping), and verify the status live region announces assemble, exit, error and awaiting-input.
    - _Requirements: 13.4, 13.5, 13.9, 13.10_
    - Note: the automated part is `tests/ui/a11y-audit.test.ts` (names, tab stops, headings, live-region announcements). A manual pass in a real browser with a screen reader and at 200% zoom has not been done yet.
  - [x] 23.2 Add a test that scans the built `dist/` (or the source) for `http(s)://` runtime fetches, external `<link>` and `<script>` URLs, and `fetch`/`XMLHttpRequest` use, to enforce "no network at runtime". The scan allow-lists the SVG namespace string `http://www.w3.org/2000/svg` (an identifier used by `createElementNS` and inline SVG, not a request), and a unit test for the scanner proves that string passes while `https://example.com/x.js` fails.
    - _Requirements: 14.2, 14.3_
  - [x] 23.3 Add a test that nothing under `src/core/` imports from `src/ui/` or touches `document`, `window`, `Math.random` or `Date`.
    - _Requirements: 14.4, 5.4_

- [x] 24. Documentation and deployment
  - [x] 24.1 Complete the README: what it is, how to run locally (`npm install`, `npm run dev`), test, build, deploy to GitHub Pages (workflow and the `base` setting), supported subset, pipeline conventions, shortcuts, and a link to the steering and spec files.
    - _Requirements: 14.7_
  - [ ]* 24.2 Add `docs/` notes and screenshots for the Devpost write-up (after the UI exists).
    - _Requirements: product.md hackathon context_

- [x] 25. Final checkpoint
  - Run `npm test` and `npm run build` from a clean install. Verify each requirement in `requirements.md` against the running app. Ask the user if questions arise.

## Agent hooks (created)

Both hooks were approved and created with the `createHook` tool. The tool writes the on-disk format `"version": "v1"` (the earlier draft's "v2" referred to the hook system, not this field).

- `.kiro/hooks/test-on-save.json`: `PostFileSave`, matcher `(^|/)(src|tests)/.*`, command `npm test` (300 s timeout). The `test` script must be `vitest run` so it exits instead of watching (task 1).
- `.kiro/hooks/readme-on-spec-change.json`: `PostFileSave`, matcher `(^|/)\.kiro/(steering|specs)/.*\.md$`, agent prompt that updates only the affected README sections. It edits only `README.md`, which its matcher does not match, so it cannot trigger itself. Both hooks become active on the next session start. Until `package.json` exists (task 1), the test hook fails silently.
