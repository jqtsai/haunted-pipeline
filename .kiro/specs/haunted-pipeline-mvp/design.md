# Design: Haunted Pipeline MVP

Rules come from `.kiro/steering/mips-subset.md` (source of truth), `tech.md`, `structure.md` and `product.md`. Requirement numbers (R1..R14) refer to `requirements.md`.

## 1. Architecture

Three pure TypeScript modules form the core. The UI is a thin layer on top. Data flows in one direction.

```
source text
   │  assemble()                      src/core/assembler/
   ▼
Program (real instructions + data image + line map)
   │  Machine.step()/run()            src/core/cpu/
   ▼
Trace (dynamic real instructions with reads/writes/branch outcome)
   │  simulatePipeline(trace, config) src/core/pipeline/
   ▼
PipelineResult (per-instruction stage cycles, Hazards, totals)
   │
   ▼  src/ui/  (editor, controls, panels, timeline, ghosts)
```

Rules that keep the core testable:

- No DOM, `window`, `Date`, `Math.random` or framework imports under `src/core/` (R14.4). Core is deterministic (R5.4).
- The Pipeline Model takes a `Trace` and a `PipelineConfig`. It receives no `Machine`, no register values and no memory, so it cannot re-implement ALU semantics (R8.1, structure.md).
- Each module that implements a rule has a header comment such as `// mips-subset.md: "Load-use hazard: 1 stall even with forwarding."` (R14.9).
- The UI is plain DOM with small modules and a tiny store. No UI framework (tech.md).

## 2. Directory layout

```
src/core/
  isa.ts                    opcode tables, register names (incl. HI/LO), instruction shape
  assembler/                lexer.ts, parser.ts, directives.ts, pseudo.ts, resolve.ts, errors.ts, index.ts
  cpu/                      registers.ts, memory.ts, alu.ts, execute.ts, syscalls.ts, machine.ts, trace.ts
  pipeline/                 timing.ts, hazards.ts, explain.ts (data only), index.ts
src/ui/
  main.ts, store.ts, theme.css, tokens.ts, contrast.ts
  editor.ts, controls.ts, registersPanel.ts, memoryPanel.ts, consolePanel.ts
  timeline.ts, timelinePage.ts (pure paging), runner.ts (chunked Run), hazardList.ts, ghostText.ts, ghosts.ts, announcer.ts, shortcuts.ts
src/examples/               loop-sum.s, array-copy.s, load-use.s, index.ts
tests/                      mirrors src/, plus tests/helpers/arbProgram.ts and tests/fixtures/*.s
                            (fast-power.s, shell-sort.s, fp-smooth.s: from-scratch course-style programs, R15 and v4 R2.10)
```

`ghostText.ts` is a pure function and lives in `src/ui/` per structure.md. It has no DOM access so it is property-testable.

## 3. Core data types

```ts
// isa.ts
export type Reg = number;                       // 0..31 general, 32 = HI, 33 = LO
export const HI = 32, LO = 33;
export type Op = 'add'|'addu'|'sub'|'subu'|'and'|'or'|'xor'|'nor'|'slt'|'sltu'
  |'sll'|'srl'|'sra'|'jr'|'mult'|'multu'|'div'|'divu'|'mfhi'|'mflo'|'mul'
  |'addi'|'addiu'|'andi'|'ori'|'xori'|'slti'|'sltiu'|'lui'
  |'lw'|'sw'|'lb'|'lbu'|'sb'|'beq'|'bne'|'blez'|'bgtz'|'bltz'|'bgez'|'j'|'jal'|'syscall';

export interface Instr {
  op: Op;
  rd?: Reg; rs?: Reg; rt?: Reg;
  imm?: number;          // already sign- or zero-extended per op; branch offset in words
  shamt?: number;
  target?: number;       // absolute byte address for j/jal
  pc: number;            // byte address of this instruction
  line: number;          // 1-based source line (the pseudo's line for expansions)
  fromPseudo?: string;   // e.g. "blt $t0, $t1, loop" for expanded rows
}

// assembler/index.ts
export interface AsmError { line: number; column: number; message: string }
export interface Program {
  text: Instr[]; textBase: number;
  data: { base: number; bytes: Uint8Array };
  labels: Map<string, number>;
  entry: number;                                 // byte address
  sourceLines: string[];
}
export type AsmResult = { ok: true; program: Program } | { ok: false; errors: AsmError[] };
export function assemble(source: string): AsmResult;   // never throws
```

```ts
// cpu/trace.ts
export type Kind = 'alu'|'load'|'store'|'branch'|'jump'|'jr'|'syscall';
export interface TraceEntry {
  seq: number;                 // 0-based dynamic index
  pc: number; line: number; instr: Instr;
  kind: Kind;
  reads: Reg[];                // registers read, in tie-break order; $zero excluded; may include HI/LO
  readStage: 'EX' | 'ID';      // where the pipeline needs them (see §6)
  writes: Reg[];               // registers written; empty if none; $zero excluded; mult/div/mul include HI and LO
  taken: boolean;              // branches, jumps and jr: control transfer happened
}
```

```ts
// cpu/machine.ts
export type Status = 'ready'|'running'|'awaiting-input'|'exited'|'error'|'limit';
export class Machine {
  constructor(program: Program, opts?: { stepLimit?: number });  // default 100_000 total instructions
  step(): StepOutcome;           // executes one real instruction
  run(budget?: number): StepOutcome;  // executes up to `budget` instructions (default: until stopped).
                                      // Status stays 'running' when the budget ran out, so a caller can chunk.
  reset(): void;                 // back to post-assembly state, input queue kept
  provideInput(n: number): void; // for syscall 5
  readonly status: Status;
  readonly trace: readonly TraceEntry[];
  snapshot(): MachineSnapshot;   // regs[32], pc, memory view, console, changed sets
}
export interface RuntimeError { line: number; message: string; kind: 'overflow'|'alignment'|'divzero'|'syscall'|'limit'|'memory' }
```

```ts
// pipeline/index.ts
export interface PipelineConfig { forwarding: boolean; branchResolution: 'ID' }  // 'ID' is the only value in the MVP (R8.12)
export type Stage = 'IF'|'ID'|'EX'|'MEM'|'WB';
export type HazardKind = 'raw'|'load-use'|'branch-data'|'control';
export interface Hazard {
  kind: HazardKind;
  producerLine: number; consumerLine: number;
  register: Reg | null;          // may be HI or LO (shown as $hi / $lo)
  producerOp: Op; consumerOp: Op; // for naming the consumer in the ghost sentence
  cyclesLost: number;
  wouldForwardingFix: boolean;
  atCycle: number;               // first cycle where the stall/flush shows
  consumerSeq: number;           // index into the Trace, for highlighting
  producerSeq: number;
}
export interface RowTiming {
  seq: number;
  cells: { cycle: number; stage: Stage | 'stall' | 'flush' }[];
}
export interface PipelineResult {
  rows: RowTiming[]; hazards: Hazard[];
  totalCycles: number; instructions: number; stallCycles: number; flushCycles: number;
}
export function simulatePipeline(trace: readonly TraceEntry[], cfg: PipelineConfig): PipelineResult;
```

## 4. Assembler design (R1, R2, R3)

Pipeline of passes, each pure:

1. **Lexer** (`lexer.ts`): splits each line into tokens with `{kind, text, line, column}`. Strips `#` comments (but not inside string literals). Token kinds: label-def, ident, register, number, string, comma, lparen, rparen, colon. Never throws; bad characters become an `error` token that the parser reports.
2. **Parser** (`parser.ts`): per line, reads optional label(s), then a directive or a mnemonic with operands. Output is a list of `Statement` objects (`{section, label?, directive|mnemonic, operands, line}`), plus errors. Errors are collected and parsing continues on the next line, up to 50 (R3.3).
3. **Directives** (`directives.ts`): builds the data image. `.word` aligns to 4 first; `.byte`, `.asciiz`, `.ascii`, `.space n`, `.align n` (2^n) follow MARS. Little-endian writes (R1.10). Data labels get their address here.
4. **Pseudo expansion** (`pseudo.ts`): table-driven. Each pseudo maps `(operands) → Instr-template[]` with unresolved label references. All templates carry the source line and `fromPseudo` text (R2.3).

   | Pseudo | Expansion |
   |---|---|
   | `nop` | `sll $zero,$zero,0` |
   | `move rd,rs` | `addu rd,$zero,rs` |
   | `li rd,imm` | signed16: `addiu rd,$zero,imm`; unsigned16: `ori rd,$zero,imm`; else `lui $at,hi` then `ori rd,$at,lo` (as MARS) |
   | `la rd,label` | `lui $at,hi(label)` then `ori rd,$at,lo(label)` (`ori` zero-extends, so plain `hi = addr >>> 16`, `lo = addr & 0xffff`) |
   | `b label` | `beq $zero,$zero,label` |
   | `beqz rs,L` / `bnez rs,L` | `beq rs,$zero,L` / `bne rs,$zero,L` |
   | `blt rs,rt,L` | `slt $at,rs,rt` ; `bne $at,$zero,L` |
   | `bgt rs,rt,L` | `slt $at,rt,rs` ; `bne $at,$zero,L` |
   | `ble rs,rt,L` | `slt $at,rt,rs` ; `beq $at,$zero,L` |
   | `bge rs,rt,L` | `slt $at,rs,rt` ; `beq $at,$zero,L` |
   | `blt/bgt/ble/bge rs,imm,L` | load `imm` into `$at` (`addiu`, `ori`, or `lui $at`+`ori $at,$at`), then `slt $at,rs,$at` (blt, bge) or `slt $at,$at,rs` (bgt, ble), then the same `bne`/`beq` as the register form |
   | `div rd,rs,rt` | `div rs,rt` ; `mflo rd` |
   | `rem rd,rs,rt` | `div rs,rt` ; `mfhi rd` |

   **Label addressing for loads and stores** (R1.7, R1.7a). For `lw/sw/lb/lbu/sb rt,label` the assembler computes `lo = signExtend16(addr & 0xffff)` and `hi = (addr >>> 16) + (lo < 0 ? 1 : 0)`, then emits `lui $at,hi` ; `op rt,lo($at)`. The `+1` is needed because the memory offset is sign-extended, so a label whose low half is `0x8000` or above would otherwise resolve 64 KB too low. The `label($reg)` form emits `lui $at,hi` ; `addu $at,$at,$reg` ; `op rt,lo($at)`. This split applies only to memory operands; `la` and 32-bit `li` use `ori`, which zero-extends.
5. **Resolve** (`resolve.ts`): assigns `pc` to every instruction (size is known after expansion, so there is no relaxation problem, R2.7), resolves label references, computes branch offsets `(target - (pc + 4)) / 4` and checks 16-bit range, and checks `j/jal` targets. Picks the entry point (R1.9).
6. **Errors** (`errors.ts`): `AsmError` factory. Every error is created with the token's line and column. Errors raised during expansion or resolution use the pseudo's source line and the column of the operand token (R3.5). The top-level `assemble` wraps all passes in a `try/catch` that turns an unexpected exception into one internal error at line 1, so it never throws (R3.4).

Error messages are short, for example `Unknown register "$t10"`, `Undefined label "loop"`, `Immediate 70000 does not fit in 16 bits`.

## 5. Functional simulator design (R4, R5, R6, R7)

- **Registers** (`registers.ts`): `Int32Array(32)` plus `pc`. A `write(r, v)` helper ignores writes to register 0, which gives the `$zero` invariant by construction. Values are stored as signed 32-bit; unsigned view is `>>> 0`.
- **Memory** (`memory.ts`): sparse `Map<number, number>` of bytes with little-endian `readWord/writeWord/readByte/writeByte`. Text is not stored in memory (programs are not self-modifying in this subset). Layout follows MARS defaults: text at `0x00400000`, data at `0x10010000`, stack pointer `$sp` = `0x7fffeffc`. Reads of unwritten bytes return 0. See the assumptions section.
- **ALU** (`alu.ts`): pure functions on 32-bit values. `addChecked` throws a typed overflow error; `addWrap` wraps with `| 0`. Shifts use `>>>` and `>>`. `slt` compares signed, `sltu` compares `>>> 0`.
- **Registers** also hold `hi` and `lo` (exposed as register ids 32 and 33 in the Trace). They are written only by `mult`, `multu`, `div`, `divu` and `mul`.
- **Execute** (`execute.ts`): `execute(instr, state) → TraceEntry` using a table keyed by op. It computes the next PC, performs the effects, and builds `reads`, `writes`, `kind`, `readStage`, `taken`. `readStage` is `'ID'` only for `beq`, `bne`, `blez`, `bgtz`, `bltz`, `bgez` and `jr`; it is `'EX'` for everything else, including `syscall`, `mult`/`div`/`mul`, `mfhi`/`mflo`, and stores (stores read `rt` in EX because the steering file only defines forwarding into EX). Read/write lists:

  | Instruction | reads | writes |
  |---|---|---|
  | `mult/multu/div/divu rs,rt` | rs, rt | HI, LO |
  | `mul rd,rs,rt` | rs, rt | rd, HI, LO |
  | `mfhi rd` / `mflo rd` | HI / LO | rd |
  | `blez/bgtz/bltz/bgez rs,L` | rs | none |
  | `syscall` | `$v0` (+ `$a0` for 1, 4, 11) | `$v0` for service 5, else none |

  Multiply and divide use BigInt internally: `mult` uses signed 64-bit, `multu` unsigned; `div` truncates toward zero with the remainder taking the dividend's sign; `-2^31 / -1` gives LO `-2^31`, HI 0. A zero divisor in `div` or `divu` throws a `divide by zero` runtime error before any state changes (R4.15). In the Trace, writes to `$zero` are omitted (so `mul $zero,...` still records HI and LO).
- **Syscalls** (`syscalls.ts`): services 1, 4, 5, 10, 11. Print string reads bytes until NUL, with a cap of 64 KB to avoid runaway output. Service 5 pops from an input queue; an empty queue sets status `awaiting-input` and returns without advancing PC or recording a trace entry. For hazard purposes, `syscall` reads `$v0`, plus `$a0` for services 1, 4 and 11, using the dynamic service number, in EX (R8.10).
- **Machine** (`machine.ts`): holds state, status, trace and a step counter. `step()` fetches `program.text[(pc - textBase) / 4]`. A PC outside the text range yields a runtime error "ran off the end of the program" (line of the last instruction). `reset()` rebuilds state from the `Program`. The console is an array of strings so that the UI can announce only new output. `run(budget)` executes at most `budget` instructions and leaves status `running` if it stopped only because the budget ran out.
- **Runtime errors** carry the source line of the failing instruction (R4.3, R4.9, R4.15, R5.5, R7.8). The failing instruction is not added to the trace and does not change registers (R4.3).
- **Chunked Run** (`src/ui/runner.ts`): the UI calls `machine.run(2000)` in a loop, yields to the browser between chunks (`setTimeout(0)` through an injectable scheduler, so tests can drive it synchronously), refreshes console and status each chunk, and stops on a terminal status, `awaiting-input`, or Pause. The step limit is 100,000 total instructions, so a runaway loop ends after about 50 chunks. The chunk size cannot change results because `run(budget)` only decides where to pause (R5.9, P21).

Determinism (R5.4): no clocks or randomness. Input comes from an explicit queue.

## 6. Pipeline model design (R8, R9, R10)

The model is a closed-form scheduler over the Trace, so there are no cycle-by-cycle latches to keep consistent.

Notation: `id[i]` is the cycle in which instruction `i` last occupies ID (the cycle it moves on from ID). With no further stalls it then occupies EX at `id+1`, MEM at `id+2`, WB at `id+3`. No stalls occur after ID in this model, so the rest of the row is fixed by `id[i]`.

**Base issue slot.** `base[i] = id[i-1] + 1 + flush[i-1]`, where `flush[i-1]` is 1 if the previous entry is a transfer with `taken = true`, else 0. The first instruction has `id[0] = 2` (IF at cycle 1).

**Data readiness.** For each register `r` in `reads[i]`, find the producer `p` = the latest earlier entry with `writes = r`. The earliest cycle `id[i]` may take, `ready(p, i)`:

| Forwarding | Consumer reads in | Producer is non-load (ALU, `jal`, `mult`/`div`/`mul`, `mfhi`/`mflo`) | Producer is load |
|---|---|---|---|
| off | EX or ID | `id[p] + 3` | `id[p] + 3` |
| on | EX (everything except the row below, including `syscall`, stores, `mult`, `mfhi`) | `id[p] + 1` | `id[p] + 2` |
| on | ID (`beq`, `bne`, `blez`, `bgtz`, `bltz`, `bgez`, `jr` only) | `id[p] + 2` | `id[p] + 3` |

HI and LO are ordinary registers in this table. `mult`/`div` produce HI and LO in EX (single-cycle simplification, R8.13), so `mflo` right after `div` stalls 2 cycles without forwarding and 0 with forwarding. The timeline shows a note: "mult/div take 1 cycle in EX in this model."

The off row follows "write in first half of WB, read in second half of ID" (the consumer's ID may share a cycle with the producer's WB). The on rows follow "EX/MEM→EX and MEM/WB→EX"; for ID readers they follow the textbook rule in the steering file: 1 stall after an ALU result and 2 after a load.

Then `id[i] = max(base[i], max over r of ready(p_r, i))` and `stalls[i] = id[i] - base[i]`.

Checks against the steering file:

- No forwarding, producer immediately before: `id[i] = id[p]+3`, base is `id[p]+1`, so 2 stalls. One instruction between: 1 stall. Two between: 0. Matches "up to 2".
- Forwarding on, `lw` then a user in EX: `ready = id[p]+2`, base `= id[p]+1`, so 1 stall. Matches.
- Forwarding on, ALU then a branch: 1 stall; load then a branch: 2 stalls. Matches.

**Hazard recording.**

- Stall: if `stalls[i] > 0`, take the register whose `ready` is largest (tie: first in the consumer's `reads` list, which puts `rs` before `rt` and `$v0` before `$a0`). Kind is `load-use` when the producer is a load and the consumer reads in EX (including a store or `syscall`), `branch-data` when the consumer reads in ID (branch or `jr`), and `raw` otherwise. The Hazard also stores `producerOp` and `consumerOp`. `cyclesLost = stalls[i]`. `wouldForwardingFix` is `true` only when forwarding is off and the forwarding-on `ready(p, i)` for that pair is `<= base[i]`; otherwise `false` (R9.5).
- Flush: for a taken transfer at `i` with a following entry `i+1`, record `control` with `cyclesLost = 1`, `producerLine = line[i]`, `consumerLine = line[i+1]`, `register = null`, `wouldForwardingFix = false`. If the transfer is the last Trace entry, no flush is charged because no next instruction exists. This keeps `total = N + 4 + Σ cyclesLost` exact (R10.5).

**Row timing.** For each instruction: ID cells span from its first ID cycle `base[i]` to `id[i]`; the cells before `id[i]` are labeled `stall`. IF is shown at `base[i] - 1` and, for the instruction after a stalled one, repeated in the stalled cycles (it is held in IF). After a flush the instruction at the transfer target starts IF one cycle later; the empty slot is rendered as a `flush` cell in the transfer's row column at that cycle. EX, MEM and WB follow at `id+1`, `id+2`, `id+3`.

**Totals.** `totalCycles = id[N-1] + 3`. `stallCycles = Σ stalls`. `flushCycles` = number of charged flushes. CPI = `totalCycles / N`.

Alternative on/off totals (R10.4) are computed by calling `simulatePipeline` twice. It is a pure O(N) function, so this is cheap.

**Why one function, not a state machine.** The closed form is short enough to prove the invariants in §9 by property tests, and it makes the "pipeline cannot see values" boundary obvious. The cost is that rows must be re-derived on each toggle, which R10.2 already requires.

## 7. Ghost explanations (R9.6, R9.7)

`ghostText(h: Hazard, src: string[], cfg): string` is pure. It builds one sentence, always containing both line numbers, the register name (when present), the cycle count, and the word "forwarding" when `wouldForwardingFix` is true.

**Naming the consumer** (`consumerName(op, line)`), used as the sentence subject (capitalized at the start of a sentence):

| `consumerOp` | Name |
|---|---|
| `beq bne blez bgtz bltz bgez` | `the branch on line N` |
| `jr` | `the jr on line N` |
| `sw sb` | `the store on line N` |
| `syscall` | `the syscall on line N` |
| anything else | `line N` |

For `control` hazards the subject is the transfer itself, named from `producerOp`: `the branch on line N` for branches, `the jump on line N` for `j`/`jal`, `the jr on line N` for `jr`.

Templates (`$t1` stands for the register, `A`/`B` for lines):

- `raw`: `Line 6 needs $t0 from line 5 before it is written back, so the pipeline waited 2 cycles. Forwarding would fix this.` (subject follows the table, e.g. `The syscall on line 8 needs $v0 from line 7 ...`, and HI/LO read as `$hi`/`$lo`)
- `load-use`: `Line 7 uses $t1 right after line 6 loads it, and even with forwarding the data is not ready, so the pipeline waited 1 cycle.`
- `load-use`, consumer is a store: `The store on line 7 needs the loaded value of $t1 in EX, and line 6 loads it just before, so the pipeline waited 1 cycle.`
- `branch-data`: `The branch on line 9 needs $t2 from line 8 to decide in ID, so the pipeline waited 1 cycle.` (`The jr on line 9 needs $ra from line 8 ...` for `jr`)
- `control`: `The branch on line 9 was taken, so the instruction fetched after it was thrown away (1 cycle lost) and execution continued at line 4.`

When forwarding is off, the clause "even with forwarding the data is not ready" is dropped from `load-use` sentences, and the text says forwarding would shorten but not remove the wait. Numbers are pluralized correctly ("1 cycle", "2 cycles"). Register names use the `$t0` form.

**Ghost sprite.** An inline SVG with a per-kind shape and a text badge (R13.3): `raw` = round ghost "RAW", `load-use` = ghost with a box "LOAD", `branch-data` = ghost with an arrow "BR", `control` = ghost with a slash "FLUSH". The sprite is `role="img"` with `aria-label` equal to the sentence, and the sentence is also in the Hazards list (visible text, R9.7).

**Exorcism feedback.** When the toggle changes, the hazard list and cycle readout update; the summary line says, for example, "Forwarding exorcised 3 ghosts and saved 5 cycles" (computed by diffing the two runs). The animation is a short fade, disabled under `prefers-reduced-motion` (R13.6).

## 8. UI design (R5, R6, R9..R13)

Layout (desktop): header with title and the example picker; left column editor and assemble/error list; right column controls, registers, memory, console; bottom the pipeline timeline and hazard list. Narrow screens stack the same panels in that order (R13.9).

State lives in a small store: `{source, assembleResult, machine, trace, forwarding, selectedHazard, status}`. Panels subscribe and re-render. Actions: `assemble`, `step`, `run`, `reset`, `setForwarding`, `loadExample`, `submitInput`, `selectHazard`.

Controls and shortcuts (R13.5): `Ctrl/Cmd+Enter` assemble, `F10` step, `F5` run (the same button becomes Pause while running, R5.8), `Shift+F5` reset, `Alt+F` toggle forwarding. The editor is a `<textarea>` with line numbers in a synced gutter and a line-highlight overlay; this avoids a code-editor dependency and keeps Tab navigable (Escape-free: Tab moves focus, no indent capture). A small "Insert tab" shortcut is out of scope.

Timeline (`timeline.ts`): `<table>` with `<th scope="row">` for the instruction label and `<th scope="col">` for cycle numbers. Cells contain the stage text. Stall cells read "stall", flush cells read "flush", and Ghost buttons sit in the consumer's stall cell. The table is in a scrollable region with `tabindex="0"` and an accessible label. Roving tabindex gives arrow-key movement across cells. A caption states "mult/div take 1 cycle in EX in this model" (R8.13).

**Paging** (R11.8..R11.10). A full table for 100,000 instructions would need about 100,000 rows by 100,000 columns, which is far too many cells. The timeline therefore renders one page of 200 rows at a time, and only the columns that page needs. `timelinePage.ts` is a pure function:

```ts
pageWindow(result: PipelineResult, page: number, pageSize = 200):
  { pageCount: number; rows: RowTiming[]; firstCycle: number; lastCycle: number; firstRow: number; lastRow: number }
```

`firstCycle` is the smallest cycle in the page's cells and `lastCycle` the largest, so a page is at most about 200 rows by roughly 250 to 650 columns, tens of thousands of cells at most. Controls: Previous and Next buttons (disabled at the ends), a text indicator "Rows 201-400 of 1,532", and the page number in an `aria-live` region. While stepping, the view follows the newest row (last page). Activating a Hazard switches to the page of its consumer row. The hazard list shows the Hazards whose consumer row is on the page plus "N hazards in total". Totals come from `PipelineResult` and cover the whole Trace.

Registers panel: table of 32 rows plus PC, HI and LO; changed rows get a "changed" text tag and a shape marker. Memory panel: address input, 4-byte rows with word value and bytes, with "little-endian" in the caption. Console: `<pre>` inside `aria-live="polite"`; a separate `aria-live="assertive"` region carries errors and status.

**Theme and contrast** (R13.1, R13.2). Tokens in `tokens.ts` are the single source for CSS custom properties and for the contrast test:

| Token | Value | Use |
|---|---|---|
| `--bg` | `#12091a` | page background |
| `--surface` | `#1c1028` | panels |
| `--text` | `#f3ecf9` | body text |
| `--muted` | `#c3b3d4` | secondary text |
| `--accent` | `#ff8a1f` | pumpkin accents, focus ring |
| `--ghost` | `#e8e4ff` | ghost sprites |
| `--danger` | `#ff9aa8` | errors (also with an icon and text) |

Values are starting points; the contrast test is the authority and the values are adjusted until all declared text/background and non-text pairs pass (4.5:1 text, 3:1 non-text). `contrast.ts` implements the WCAG relative luminance formula. Fonts are system monospace and sans-serif stacks, so nothing is fetched (R14.2).

## 9. Correctness properties and where they are tested

Property-based tests use fast-check and live next to the module they check (see tasks.md).

| # | Property | Module | Req |
|---|---|---|---|
| P1 | The assembler never throws, and every error has `line >= 1`, `column >= 1`, `line <= number of source lines` for any string | assembler | R3.4 |
| P2 | A valid program with one injected bad token on line k reports an error on line k | assembler | R3.1 |
| P3 | `.word` data is stored little-endian: bytes equal the value's bytes; `.asciiz` length is string length + 1; `.align n` yields address multiple of 2^n | directives | R1.10 |
| P4 | `li rd, n` for any 32-bit `n` leaves `rd = n` after the expansion runs | pseudo + cpu | R2.4 |
| P5 | `blt/bgt/ble/bge` branch exactly when the signed comparison holds, for any two 32-bit values | pseudo + cpu | R2.6 |
| P6 | Branch/jump offsets resolve so the target equals `(pc + 4) + offset * 4` for any label distance within range | resolve | R1.11 |
| P7 | `$zero` is 0 after every instruction, for random programs that write to `$zero` | cpu | R4.1 |
| P8 | Immediate extension: `andi/ori/xori` zero-extend, `addi/slti/lw` offsets sign-extend, versus a BigInt reference | cpu | R4.2 |
| P9 | `add/sub/addi` raise overflow exactly when the BigInt result is out of int32 range; `addu/subu/addiu` equal the result mod 2^32 | alu | R4.3, R4.4 |
| P10 | `lb` sign-extends and `lbu` zero-extends for every byte; `sw` then `lw` round-trips; `sw` then four `lbu` gives little-endian bytes | memory/cpu | R4.5, R4.6 |
| P11 | `sll/srl/sra`, `slt/sltu` match a BigInt reference | alu | R4 |
| P12 | Running, resetting and running again gives an identical trace and final state | machine | R5.3, R5.4 |
| P13 | `total = N + 4 + Σ cyclesLost` for any non-empty trace and either setting | pipeline | R10.5 |
| P14 | `total(forwarding on) <= total(forwarding off)` for any trace | pipeline | R10.7 |
| P15 | No stall exceeds 2 cycles on data hazards with forwarding off, and none exceeds 1 (consumer reads in EX) or 2 (consumer reads in ID: branches and `jr`) with forwarding on | pipeline | R8.5..R8.8 |
| P16 | Every stall or flush produces exactly one Hazard, and `Σ hazards.cyclesLost = stallCycles + flushCycles` | pipeline | R9.1 |
| P17 | Producer is earlier than consumer: `producerLine`/`producerSeq` precede `consumerSeq`; the named register is in the consumer's `reads` and the producer's `writes` (except `control`) | pipeline | R9.1 |
| P18 | **Invariant:** for any generated program, final registers, memory, console and trace are identical for forwarding on, forwarding off, and the Machine run alone. Only cycles and hazards differ | integration | R10.6 |
| P19 | `ghostText` contains both line numbers, the register name when present, the cycle count and, when `wouldForwardingFix`, the word "forwarding"; its subject is "the branch" for `beq/bne/blez/bgtz/bltz/bgez`, "the jr" for `jr`, "the store" for `sw/sb`, "the syscall" for `syscall`, and "line N" otherwise; a store behind a load says it needs the loaded value in EX | ui | R9.6 |
| P20 | Contrast: every declared text/background token pair >= 4.5:1 and non-text pair >= 3:1 | ui | R13.2 |
| P21 | Running with any chunk size (`run(budget)` repeated) gives the same trace, state and console as one uninterrupted run, including when the step limit is hit | machine | R5.9 |
| P22 | Timeline paging: pages partition the rows exactly once in order; every cell of a page's rows lies within `[firstCycle, lastCycle]`; `pageCount = ceil(N / 200)`; no page has more than 200 rows | ui | R11.8 |
| P23 | Label addressing: for a label at any offset 0..65532 (step 4) in a 64 KB data area, including offsets with bit 15 set, `lw`/`sw`/`lb`/`lbu`/`sb rt,label` and `label($reg)` reach exactly that address, and `(hi << 16) + signExtend16(lo)` equals the address | pseudo + cpu | R1.7, R1.7a |
| P24 | `mult/multu/mul/div/divu/mfhi/mflo` match a BigInt reference for any operands; `div` by 0 raises "divide by zero" with the source line and leaves registers, HI and LO unchanged | alu/cpu | R4.12..R4.16 |
| P25 | `blez/bgtz/bltz/bgez` branch exactly when the signed comparison with 0 holds; `beqz/bnez` expansions match `beq/bne` against `$zero`; `blt/bgt/ble/bge rs,imm` match the signed comparison for any 32-bit `rs` and `imm` | pseudo + cpu | R2.6, R2.8, R2.9, R4.17 |
| P26 | Fixtures: the fast-power program prints b^e wrapped to 32 bits for any int32 base b and 0 <= e <= 64 (BigInt reference), and the Shell sort program prints any generated int32 array (length 0..40, duplicates allowed) in sorted order (`Array.sort` reference) | fixtures | R15.1, R15.2 |
| P27 | HI/LO hazards: a producer of HI or LO followed by `mfhi`/`mflo` is a Hazard with register 32 or 33 exactly when the distance and forwarding setting require a stall, and `li $v0,n` immediately followed by `syscall` has no Hazard with forwarding on | pipeline | R8.10, R8.13 |

About P18: the Pipeline Model receives only a Trace, so the invariant holds by construction. The test is a regression guard. It runs `runProgram(program)` through the three paths, deep-compares state, and adds a boundary test that no file under `src/core/pipeline/` imports from `src/core/cpu/alu.ts`, `execute.ts`, `memory.ts` or `registers.ts` (it may import types from `trace.ts`).

**Program generator** (`tests/helpers/arbProgram.ts`) produces always-terminating programs: a data area with aligned words, a straight-line mix of ALU, load, store, and forward-only branches over a small register set (so hazards are frequent), optional bounded counting loops with a generated iteration count, and a final `li $v0,10; syscall`. Overflow-prone ops use the `u` forms or small constants so most programs reach exit; a second generator allows overflow and checks the error is reported identically across the three paths.

## 10. Error handling summary

| Situation | Behavior |
|---|---|
| Assembly error | Errors list with line/column, no Machine created, status announced |
| Runtime error (overflow, alignment, unsupported syscall, off the end, step limit) | Machine status `error` or `limit`, message with source line, registers unchanged by the failing instruction |
| Awaiting input | Status `awaiting-input`, focus moves to the input box, Run resumes after submit |
| Invalid input text | Message beside the input, state unchanged |
| Divide by zero (`div`, `divu`, or the `div`/`rem` pseudos) | Runtime error "divide by zero" with the source line; HI, LO and registers unchanged |
| Long Trace | Timeline pages of 200 rows with Previous/Next, totals cover the whole Trace |
| Runaway loop | Machine stops at 100,000 instructions with "step limit reached" and the line; Run yields between chunks so the page stays responsive |
| Unexpected exception in core | Caught at the UI boundary, shown as an error message, no crash of the page |

## 11. Testing strategy

- **Unit tests** (Vitest): lexer/parser cases, each pseudo expansion table row, each instruction's semantics, syscall outputs, hand-computed pipeline timelines taken from the steering rules (for example the 2-stall no-forwarding case and the 1-stall load-use case).
- **Property tests** (fast-check): P1..P27 above, placed in the same task as the code they verify. All property tests and core unit tests are required. The jsdom UI tests are optional.
- **Example tests**: each built-in example assembles, exits, produces the expected output, and has the expected hazards (loop sum prints `55`; array copy ends with equal arrays; load-use demo has one `load-use` Hazard of 1 cycle).
- **Fixture tests** (R15): `tests/fixtures/fast-power.s` and `tests/fixtures/shell-sort.s` are written from scratch. The first reads a base and an exponent with syscall 5, computes the power by recursive squaring (`jal`, stack frames, `blez` base case, `mul`, a three-operand `div` for the halving) and prints it. The second reads a count and then the elements with syscall 5 into an array (`.align 2`, `.space`), keeps the count in a bare-label `lw`/`sw` variable, sorts with Shell sort over the gaps n/2, n/4, ..., 1 (`beqz`, `bgt`, `ble`), and prints the elements separated by spaces. Both are run through the assembler, Machine and Pipeline Model, assert normal exit and the right output (hand values: base 2, exponent 10 prints `1024`; 3 and 20 wrap to `-808182895`; input `6 5 -3 9 0 5 2` prints `-3 0 2 5 5 9 `), and are included in the P18 invariant check.
- **UI tests** (Vitest with jsdom): keyboard flow (Tab order, shortcuts, toggle), ARIA structure of the timeline, live-region updates, contrast tokens.
- `npm test` runs `vitest run` headless. `npm run build` runs `tsc --noEmit` then `vite build`.

## 12. Decisions and assumptions

Confirmed at review:

1. **Memory map** follows MARS defaults: text `0x00400000`, data `0x10010000`, `$sp` `0x7fffeffc`.
2. **Step limit** is 100,000 instructions. Run executes in chunks of 2,000 and yields to the browser between chunks.
3. **Branch/jr forwarding in ID.** ALU result two back is free, load two back costs 1 stall (P&H textbook convention).
4. **Store data** (`rt` of `sw`/`sb`) is read in EX, so a load followed by a store of that register stalls 1 cycle even with forwarding. The ghost sentence says the store needs the loaded value in EX.
5. **`syscall`** reads `$v0` (and `$a0` for 1, 4, 11) in EX (changed by the steering update).
6. **One Hazard per stalled consumer**, for the register that sets the stall length.
7. **Control Hazard `consumerLine`** is the line of the next executed instruction.
8. **Vite `base`** is `/haunted-pipeline/`.
9. **Editor** is a plain `<textarea>` with a line gutter.
10. **Timeline** renders pages of 200 rows with only the columns those rows span (replaces the 2,000-row cap).

New assumptions to confirm:

11. **Divide by zero** raises the runtime error for the real `div`/`divu` instructions too, not only for the three-operand pseudos, because the pseudo expands to a plain `div`. (MARS leaves HI/LO unchanged for a real `div` by zero; the steering file only requires the error for the pseudo.)
12. **HI and LO** are register ids 32 and 33 and are shown as `$hi` and `$lo`.
13. **Chunk size** for Run is 2,000 instructions, with `setTimeout(0)` yields.
14. **`mul`** writes HI and LO as well as `rd`, as the steering file states for MARS.
