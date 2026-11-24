# Haunted Pipeline

A zero-install, browser-only MIPS simulator for computer-organization courses. Paste the program you wrote for class, press Run, and see every pipeline hazard as a ghost on a 5-stage timeline, with a one-sentence explanation that names the two source lines and the register. Turn forwarding on, or reorder your code, and watch the ghosts disappear and the cycle count drop.

It brings back the MARS/SPIM style of teaching tool without an install: everything runs client-side and works offline once loaded. No accounts, no backend, no analytics.

Built for Kiroween 2026 (Resurrection category).

## Using it

1. The loop sum example is loaded on first visit. Pick another from **Example program** and press **Load example**, or paste your own program into the editor.
2. Press **Run** to assemble and run, or **Step** to go one instruction at a time. **Reset** starts over.
3. Read the ghosts on the **Pipeline timeline** and in the **Ghosts** list. Activating a ghost highlights both source lines in the editor.
4. Flip **Forwarding** to compare. The **Cycles** panel shows both settings side by side.

Programs that use syscall 5 read integers from the input box under the console. You can type several values at once, separated by spaces, before or while the program runs.

### Keyboard shortcuts

| Action | Keys |
|---|---|
| Assemble | Ctrl+Enter (⌘+Enter on macOS) |
| Step one instruction | F10 or Alt+S |
| Run / Pause | F5 or Alt+R |
| Reset | Shift+F5 or Alt+E |
| Forwarding on/off | Alt+F |

Tab is never captured by the editor, so keyboard focus can always leave it. In the timeline, the arrow keys move between cells, and Enter on a ghost explains it.

## Supported MIPS subset

The source of truth is [`.kiro/steering/mips-subset.md`](.kiro/steering/mips-subset.md). It covers the programs an intro course assigns (summation loops, string reverse, Fibonacci arrays, bubble sort, recursive factorial, quicksort) without edits.

- **Sections and directives:** `.data`, `.text`, `.word`, `.byte`, `.asciiz`, `.ascii`, `.space`, `.align`, `.globl` (accepted, ignored). Execution starts at `main:` if it exists, otherwise at the first instruction.
- **Registers:** by name (`$t0`) or number (`$8`).
- **Addressing:** `offset($reg)`, `label($reg)` and bare `label` for loads and stores.
- **Real instructions:** `add addu sub subu and or xor nor slt sltu sll srl sra jr mult multu div divu mfhi mflo mul addi addiu andi ori xori slti sltiu lui lw sw lb lbu sb beq bne blez bgtz bltz bgez j jal syscall`.
- **Pseudo-instructions:** `li la move b blt bgt ble bge beqz bnez nop`, plus 3-operand `div rd, rs, rt` and `rem rd, rs, rt`. `blt/bgt/ble/bge` also accept an immediate second operand. Expansions use `$at` exactly as MARS does, and the timeline shows the expanded instructions, marked "(from …)".
- **Syscalls:** `$v0` = 1 (print int), 4 (print string), 5 (read int), 10 (exit), 11 (print char).
- **Semantics:** `add`, `sub` and `addi` raise an overflow error, and the `u` forms wrap. Divide by zero is a runtime error that names the line. Memory is little-endian, as in MARS. There are no delayed branches. The memory map is the MARS default: text at `0x00400000`, data at `0x10010000`, `$sp` at `0x7fffeffc`.
- **Limits:** a run stops after 100,000 instructions ("step limit reached"). Run executes in chunks so the page stays responsive. Source is limited to 200 KB.
- **Out of scope:** floating point (`l.d`, syscalls 3 and 7) and any instruction or syscall not listed above.

Assembly errors report the line, the column and a short message. The assembler never crashes on bad input.

## Pipeline conventions

This is the classic textbook 5-stage pipeline: IF, ID, EX, MEM, WB.

- The register file is written in the first half of WB and read in the second half of ID.
- **Forwarding** (toggle): EX/MEM → EX and MEM/WB → EX.
- **Load-use:** 1 stall even with forwarding. A store that needs a just-loaded value also waits 1 cycle, because store data is read in EX.
- **Without forwarding,** a dependent instruction waits until the producer reaches WB, which costs up to 2 stalls.
- **Branches** (`beq bne blez bgtz bltz bgez` and the pseudo-branches) and **`jr`** read their registers and resolve in ID, predict not-taken, and flush 1 instruction when taken. With forwarding, they wait 1 cycle after an ALU result and 2 after a load.
- **`j`, `jal`, `jr`** flush 1 instruction.
- **`syscall`** reads `$v0` (and `$a0` for services 1, 4 and 11) in EX, like an ALU instruction.
- **`mult`, `div`, `mul`, `mfhi`, `mflo`** take 1 cycle in EX in this model. That is a simplification. HI and LO are tracked as registers for hazards.

Total cycles = instructions + 4 + stall cycles + flush cycles. Forwarding changes only timing. Final registers, memory and output are identical with forwarding on, with forwarding off, and in the functional simulator alone, and property-based tests check this.

## Run locally

Requires Node.js 22 or later.

```sh
npm install
npm run dev       # starts the Vite dev server
```

## Test and build

```sh
npm test          # all unit and property-based tests, headless (Vitest + fast-check)
npm run build     # type-check, then build static files into dist/
npm run preview   # serve the built dist/ locally
```

The tests include property-based tests over randomly generated MIPS programs, a scan of the built site for network calls, and a structural accessibility audit.

## Deploy to GitHub Pages

1. Push the repository to GitHub as `haunted-pipeline`. If you use another name, change `base` in `vite.config.ts` to `/<repo-name>/`.
2. In the repository settings, open **Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/pages.yml`, which tests, builds and publishes `dist/`.

## Project layout

```
src/core/assembler/   lexer, parser, directives, pseudo-instruction expansion, label resolution
src/core/cpu/         functional simulator: registers, memory, ALU, syscalls, Machine
src/core/pipeline/    5-stage timing model and hazard records (sees only the trace)
src/ui/               editor, controls, panels, timeline, ghosts (plain DOM)
src/examples/         built-in example programs
tests/                unit and property-based tests, mirroring src/
```

## Kiro artifacts

- Steering: [`.kiro/steering/`](.kiro/steering/). `mips-subset.md` is the source of truth for the ISA and pipeline rules.
- Spec: [`.kiro/specs/haunted-pipeline-mvp/`](.kiro/specs/haunted-pipeline-mvp/) (requirements in EARS format, design, tasks).
- Hooks: [`.kiro/hooks/`](.kiro/hooks/) run `npm test` when files under `src/` or `tests/` are saved, and update this README when steering or specs change.

## License

MIT, see [`LICENSE`](LICENSE).
