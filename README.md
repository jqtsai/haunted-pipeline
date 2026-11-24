# Haunted Pipeline

A zero-install, browser-only MIPS simulator for computer-organization courses. Paste the program you wrote for class, press Run, and see every pipeline hazard as a ghost on a 5-stage timeline, with a one-sentence explanation that names the two source lines and the register. Turn forwarding on, or reorder your code, and watch the ghosts disappear and the cycle count drop.

It brings back the MARS/SPIM style of teaching tool without an install: everything runs client-side and works offline once loaded. No accounts, no backend, no analytics.

Built for Kiroween 2026 (Resurrection category).

## Why this exists
MARS 4.5 is from 2014 and is no longer maintained, and SPIM/QtSpim needs a desktop install. Haunted Pipeline runs in any browser with nothing to install, works offline once loaded, and makes the 5-stage pipeline visible: every stall is a ghost with a one-sentence explanation.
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

## New in v2
- **Grouped ghosts.** Identical ghosts (same kind, lines, register and cycles) are one entry with a count such as "x9". The arrow buttons step through the individual ghosts and move the timeline. Totals and the timeline still count every one.
- **Forwarding paths.** With forwarding on, the cell where an instruction receives a forwarded value shows the path, `EX/MEM -> EX` or `MEM/WB -> EX`, with a small arrow.
- **Exorcism coach.** For a load-use ghost with forwarding on, the ghost list can name one later independent line (same basic block) to move between the load and its use. It only checks dependences it can prove, confirms on the real run that the move saves at least a cycle, and never edits your code.
- **Branch decided in ID / MEM** next to the forwarding switch, for courses that resolve branches in MEM.
- **Exorcism challenges.** Five short levels (load-use, branch data, loops). Edit the code, press Check, and the level passes when the output matches and the cycle count (forwarding on, branches in ID) is at or under the target. Progress is kept in your browser's local storage only.
- **Share link.** Puts your program in the URL hash (deflate-compressed, no server). Open the link to load it. Very long links may be cut by chat apps.
- **Export page as SVG** saves the visible timeline page as a standalone `.svg` file for reports and slides.
- Ghosts float in and fade out when a setting removes them. This is turned off when your system asks for reduced motion.
## New in v3
### Guided tour
Press **Take the tour** in the header. Seven steps highlight one panel each, with one short caption: pick or paste a program, Run, read a ghost, turn forwarding on, the coach hint, a challenge, the share link. The tour loads the examples it needs and puts your own program and forwarding setting back when it ends.
- **Next** and **Back** are buttons, and also the Right and Left arrow keys. **Esc** closes it, and focus returns to the "Take the tour" button.
- It is a non-modal dialog: the page stays readable behind it. Captions are 18 px or larger so they read at 1280x720.
- With "reduce motion" set in your system, nothing scrolls smoothly or animates. There is no audio.
### Language
The **Language** selector in the header switches between English (default) and 繁體中文. The choice is stored in your browser (`localStorage`, key `haunted-pipeline.lang`) and sets `<html lang>`. It covers labels, buttons, status messages, ghost sentences, coach hints, challenge text, example titles and the tour. MIPS mnemonics, register names and the RAW, LOAD, BRANCH and FLUSH badges stay as they are.
Switching keeps your program and the forwarding and branch settings, drops a finished run (press Run again), and closes the tour if it is open. Assembler and runtime error text, the SVG export, the CLI and the MCP server are English only.
### Open and save files
**Open .s/.asm** picks a file, and you can also drop a file on the editor. Only text files up to 200 KB are accepted (`.s`, `.asm`, `.txt` or no extension). **Download .s** saves the editor text as `program.s`. Files are read in your browser and never uploaded.
### Install and use offline
The site is an installable web app. After one visit a service worker (`sw.js`, hand-written, no libraries) has cached every built file, so it loads and runs with no network. In Chrome or Edge, use the install icon in the address bar. The manifest and worker use the same base path as the site (`/haunted-pipeline/`). If you rename the repository, change `base` in `vite.config.ts` and nothing else. After a new deploy, the next visit while online installs the new version, and it takes effect on the following reload.
### Command line
```sh
node bin/haunted-pipeline.mjs file.s [--input "1 2 3"] [--no-forwarding] [--branch ID|MEM] [--json]
```
It assembles and runs the program with the same engine as the web app, then prints the console output, the cycle totals (forwarding on and off) and the grouped ghosts. `--input` feeds syscall 5, `--no-forwarding` and `--branch MEM` pick the pipeline setting, and `--json` prints one JSON document instead of text.
Exit code **0** means the program exited normally. Exit code **1** means an assembly error (`file:line:column: message` on stderr), a runtime error, the step limit, missing input for syscall 5, an unreadable file or a bad option. That makes it usable in a course autograder:
```sh
node bin/haunted-pipeline.mjs tests/fixtures/quicksort.s --input "8 5 3 9 -1 0 3 7 2"   # prints -1 0 2 3 3 5 7 9
```
The file is a committed single-file bundle that needs only Node.js 20 or later. Rebuild it with `npm run build:tools` after changing `src/core`, `src/cli` or `src/ui`. A test fails if the committed bundle is stale.
### MCP server
`mcp/server.mjs` is a Model Context Protocol server over stdio with three tools, built on the same engine:
| Tool | Input | Returns |
|---|---|---|
| `assemble` | `source` | instruction count, data size and labels, or errors with line and column |
| `run_program` | `source`, optional `input` (`"1 2 3"` or `[1, 2, 3]`), `forwarding`, `branch` | outcome, console output, cycle totals, grouped ghosts |
| `explain_hazards` | same as `run_program` | the same report, to read the ghost sentences |
To use it in Kiro, add this to `.kiro/settings/mcp.json` (workspace) or `~/.kiro/settings/mcp.json` (all workspaces), with the absolute path to your clone:
```json
{
  "mcpServers": {
    "haunted-pipeline": {
      "command": "node",
      "args": ["/absolute/path/to/haunted-pipeline/mcp/server.mjs"]
    }
  }
}
```
The official `@modelcontextprotocol/sdk` is a dev dependency bundled into the script, so the server runs without `npm install`. It writes no files and makes no network calls.
### Accessibility
The page is tested against WCAG 2.2 AA with axe in a real browser (see below). The rules are in [`.kiro/steering/accessibility.md`](.kiro/steering/accessibility.md).
## Limitations
- No floating point (`$f` registers, `l.d`, `add.d`, syscalls 3 and 7).
- `mult`, `div`, `mul`, `mfhi` and `mflo` take 1 cycle in EX, a simplification. Real hardware takes longer.
- No delayed branches (the MARS default). Branches are predicted not-taken.
- The coach has no memory alias analysis, so it never moves a store past a load or store.
- A run stops after 100,000 instructions, and the editor is limited to 200 KB.
- The Chinese text was not reviewed by a native reader, and error messages from the assembler and the simulator are English only.
- The accessibility checks are automated (axe, keyboard and structure tests). A manual pass with a screen reader has not been done.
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
- **Out of scope:** floating point and any instruction or syscall not listed above. A line that uses `$f` registers or an FP mnemonic (`l.d`, `add.d`, ...) is reported as "Floating point is not supported in this simulator".

Assembly errors report the line, the column and a short message. The assembler never crashes on bad input.

## Pipeline conventions

This is the classic textbook 5-stage pipeline: IF, ID, EX, MEM, WB.

- The register file is written in the first half of WB and read in the second half of ID.
- **Forwarding** (toggle): EX/MEM → EX and MEM/WB → EX.
- **Load-use:** 1 stall even with forwarding. A store that needs a just-loaded value also waits 1 cycle, because store data is read in EX.
- **Without forwarding,** a dependent instruction waits until the producer reaches WB, which costs up to 2 stalls.
- **Branches** (`beq bne blez bgtz bltz bgez` and the pseudo-branches) and **`jr`** read their registers and resolve in ID, predict not-taken, and flush 1 instruction when taken. With forwarding, they wait 1 cycle after an ALU result and 2 after a load.
- **`j`, `jal`, `jr`** flush 1 instruction.
- **Branch decided in** (setting): ID is the default above. MEM flushes 3 instructions on a taken branch or jump, and branches read their registers in EX like an ALU instruction, so there are no branch-data stalls beyond the normal EX forwarding rules.
- **`syscall`** reads `$v0` (and `$a0` for services 1, 4 and 11) in EX, like an ALU instruction.
- **`mult`, `div`, `mul`, `mfhi`, `mflo`** take 1 cycle in EX in this model. That is a simplification. HI and LO are tracked as registers for hazards.

Total cycles = instructions + 4 + stall cycles + flush cycles. Forwarding changes only timing. Final registers, memory and output are identical with forwarding on, with forwarding off, and in the functional simulator alone, and property-based tests check this.

## Run locally

Requires Node.js 22 or later (the CLI and MCP bundles need only Node.js 20).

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
3. Every push to `main` runs `.github/workflows/pages.yml`: `build` (tests and build) and `e2e` (Playwright) run first, and `deploy` publishes `dist/` only if both pass.

## Project layout

```
src/core/assembler/   lexer, parser, directives, pseudo-instruction expansion, label resolution
src/core/cpu/         functional simulator: registers, memory, ALU, syscalls, Machine
src/core/pipeline/    5-stage timing model and hazard records (sees only the trace)
src/ui/               editor, controls, panels, timeline, ghosts (plain DOM)
src/examples/         built-in example programs
src/cli/              report used by the CLI and the MCP server
src/mcp/              MCP server source
src/pwa/              manifest and precache helpers
src/ui/i18n/          English and Traditional Chinese messages
bin/, mcp/            committed single-file bundles (CLI and MCP server)
scripts/              tool bundler, service worker template, icon generator
tests/e2e/            Playwright tests
tests/                unit and property-based tests, mirroring src/
```

## Kiro artifacts

- Steering: [`.kiro/steering/`](.kiro/steering/). `mips-subset.md` is the source of truth for the ISA and pipeline rules, and `accessibility.md` holds the WCAG rules.
- Specs: [`.kiro/specs/haunted-pipeline-mvp/`](.kiro/specs/haunted-pipeline-mvp/) [`haunted-pipeline-v2`](.kiro/specs/haunted-pipeline-v2/) and [`haunted-pipeline-v3`](.kiro/specs/haunted-pipeline-v3/) (requirements, design, tasks).
- Acceptance record: [`docs/acceptance.md`](docs/acceptance.md).
- Hooks: [`.kiro/hooks/`](.kiro/hooks/) run `npm test` when files under `src/` or `tests/` are saved, run `npm run e2e` when a file under `tests/e2e/` is saved, and update this README when steering or specs change.

## License

MIT, see [`LICENSE`](LICENSE).
