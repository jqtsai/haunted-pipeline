# Haunted Pipeline

A zero-install, browser-only MIPS simulator for computer-organization courses. Paste the program you wrote for class, press Run, and see every pipeline hazard as a ghost on a 5-stage timeline, with a one-sentence explanation that names the two source lines and the register. Turn forwarding on, or reorder your code, and watch the ghosts disappear and the cycle count drop.

It brings back the MARS/SPIM style of teaching tool without an install: everything runs client-side and works offline once loaded. No accounts, no backend, no analytics.

Built for Kiroween 2026 (Resurrection category).

## Why this exists
MARS 4.5 is from 2014 and is no longer maintained, and SPIM/QtSpim needs a desktop install. Haunted Pipeline runs in any browser with nothing to install, works offline once loaded, and makes the 5-stage pipeline visible: every stall is a ghost with a one-sentence explanation.
## Rooms
After the start view's one move, three small rooms teach that a program can be fast and wrong. Each room has one list of lines. The first and the last line stay put; you move the others.
- **Three states.** *Haunted*: the answer is right but ticks are wasted (a ghost). *Possessed*: the answer changed, even if the ghost is gone (dark band, large ghost, the word, and the sentence that says which line needs what). *Clear*: the answer is right and no tick is wasted.
- **How to play.** Select a line (one radio per movable line, "Select line 6"), then press **Move up** or **Move down**. The two buttons stay in one place above the list and the line stays selected while it moves. **Undo** and **Start over** are under the list. Three tiles above the list show ticks and ghosts against their goals and the answer register ("Answer $t3 = 24", or "should be 24, now 0" when possessed). Nothing above the list changes height between states.
- **Numbers.** Room 1 has 120 orders of its movable lines, rooms 2 and 3 have 720 each. A test runs every one of them through the real assembler, simulator and pipeline model. For every possessed order it checks the sentence "Line 4 uses $t2, but $t2 is not ready until line 5." (the register is written by the late line and read by the early line), the wrong value, and the count of other reversed pairs. The goals (12 ticks, 0 ghosts in rooms 2 and 3) come from evaluating all orders, not from literals.
- **Try it for recording:** `?record=1&room=2` or `&room=3`.
## Using it

1. A first visit opens the start view; press **Open the full simulator** (or use `?full=1`) for the full simulator. It opens with the start example; with `?full=1` the loop sum example is loaded. Pick another from **Example program** and press **Load example**, or paste your own program into the editor.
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

## New in v7: Field Notes

![Haunted Pipeline after running Loop sum](docs/screenshots/haunted-pipeline-v7-after-run-1280x720.png)

- **The timeline is the lesson.** Stage columns read like a timing diagram, while one hand-drawn SVG ghost changes pose for stalls, flushes, load-use hazards and cache misses.
- **One visual hierarchy.** Warm paper, dark ink and one brick-red accent replace the purple card grid. Run is the only filled action; code and machine state alone use monospace.
- **Less reading before learning.** Visible first-screen prose after Run fell from 129 to 59 words. Longer pipeline details sit behind keyboard-operable `?` disclosures or in the tour.
- **Same simulator.** The v6 order, closed sections, recording mode, keyboard paths, 375 px layout and all seven languages remain. See the [mobile](docs/screenshots/haunted-pipeline-v7-mobile-375x812.png) and [recording-mode](docs/screenshots/haunted-pipeline-v7-recording-1280x720.png) captures.

## New in v8 and v9: start view
- **A short start page (v9: plain words).** A first visit opens the title "See where your program makes the computer wait.", 5 stations (fetch, decode, math, memory, save, with IF to WB in small type), one line on what a ghost is, a 7-line example with a caption on every line and one **Run** button. After Run it says how many ticks the program took and how many were wasted (one ghost per wasted tick), names the line that waits and the line it waits for, and shows every tick of the run as a timeline in the same plain words. **Move line 5 up** really swaps two lines and runs the simulator again (12 ticks became 11); **Put it back** undoes it. Every number comes from the simulator.
- **Open the full simulator** carries the program into the full simulator and remembers the choice. **Back to the start page** in the header returns. `?full=1` or a share link skips the start page.

![Start view after Run at 1280 x 720](docs/screenshots/v9-r3-en-1280-2-after-run.png)

## New in v6: first look
- **Ghosts first.** After Run, the page shows a result strip right under the controls ("19 ghosts: 10 branch stalls, 9 flushes.") with a **See why** button, then the pipeline timeline and the ghost list. Registers, console and the rest come after. At 1280 x 720 the timeline and the first ghost are on screen after Run (the page scrolls a little by itself when needed).
- **Simple by default.** Floating-point registers, memory, branch predictor, Haunted Cache, exorcism challenges and **Advanced settings** (branch decided in, delayed branching, predictor and table size) are closed sections. A section opens by itself only when it matters (the program uses `$f` registers or an FP syscall, a predictor is chosen, the cache is on, a challenge is loaded, an advanced setting is not at its default), and it keeps your choice if you open or close it yourself. Page height at 1280 px wide after Run: 5,229 px in v5, 2,811 px in v6 (see `docs/acceptance.md`).
- **Friendly errors.** Every assembler and runtime error keeps its line and column and adds a short ghost line and one next step ("Next: on line 2, column 7, fix the spelling of the instruction ... then press Run"). The empty panels say what to press. The CLI, teacher report and MCP server keep the plain messages.
- **`?record=1`** always loads the default example (a share link in the address is ignored) and shows only the title, the program, Run, the result card and the ghosts.
- The tour keeps its 11 steps and opens the collapsed section a step talks about.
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
The **Language** selector in the header is a native `select`; each option is written in its own language. The page starts in the language of `?lang=` (for example `?lang=ja`), else your last choice (stored in `localStorage`, key `haunted-pipeline.lang`), else your browser's language, else English. `<html lang>` follows the choice. Numbers, percentages and plural forms use the browser's `Intl` support for the chosen language. A message missing in one language falls back to English (and warns in the development build).

| Language | Code | `<html lang>` | Translation status |
|---|---|---|---|
| English | `en` | `en` | source text |
| 繁體中文 | `zh-TW` | `zh-Hant` | **AI translation, not reviewed by a native speaker** |
| 简体中文 | `zh-CN` | `zh-Hans` | **AI translation, not reviewed by a native speaker** |
| 日本語 | `ja` | `ja` | **AI translation, not reviewed by a native speaker** |
| 한국어 | `ko` | `ko` | **AI translation, not reviewed by a native speaker** |
| Español | `es` | `es` | **AI translation, not reviewed by a native speaker** |
| Tiếng Việt | `vi` | `vi` | **AI translation, not reviewed by a native speaker** |

All six non-English languages were translated by an AI model (Kiro; Traditional Chinese first, in v3) with a glossary per language in `docs/i18n/`. No native speaker has checked them, so expect wrong word choices. Corrections are welcome: edit the language file and the glossary together.

The v6 strings (result card, "Advanced settings", the friendly ghost line and next step under every error, and the rewritten empty states) are machine-translated in all six non-English languages, **including Traditional Chinese**, and have had no native review. The shorter v7 browser microcopy is also machine-translated and unreviewed; it lives in `src/ui/i18n/uiCopy.ts` so CLI and MCP wording stays unchanged.

MIPS mnemonics, register names, code, the RAW, LOAD, BRANCH and FLUSH badges and the stage names IF, ID, EX, MEM and WB are never translated.

**Adding a language** takes one file and one line:
1. Copy `src/ui/i18n/langs/en.ts` to `src/ui/i18n/langs/<code>.ts`, translate every value (keep the `{placeholders}`, add nothing, remove nothing) and export a `LanguageDefinition` with the code, the `<html lang>` value, the Intl locale, the native name and the browser tags that should select it (see `ja.ts`).
2. Add one line to `LANGUAGES` in `src/ui/i18n/registry.ts`.
3. Write `docs/i18n/<code>.md` (copy another glossary; the table is checked against your messages).
4. Run `npm test`. The property tests fail if a key or a placeholder differs from English.

### Open and save files
**Open .s/.asm** picks a file, and you can also drop a file on the editor. Only text files up to 200 KB are accepted (`.s`, `.asm`, `.txt` or no extension). **Download .s** saves the editor text as `program.s`. Files are read in your browser and never uploaded.
### Install and use offline
The site is an installable web app. After one visit a service worker (`sw.js`, hand-written, no libraries) has cached every built file, so it loads and runs with no network. In Chrome or Edge, use the install icon in the address bar. The manifest and worker use the same base path as the site (`/haunted-pipeline/`). If you rename the repository, change `base` in `vite.config.ts` and nothing else. After a new deploy, the next visit while online installs the new version, and it takes effect on the following reload.
### Command line
```sh
node bin/haunted-pipeline.mjs file.s [--input "1 2.5 3"] [--input-file lines.txt] [--no-forwarding] [--branch ID|MEM]
                               [--delayed-branching] [--predictor none|1bit|2bit] [--predictor-entries N] [--lang CODE] [--json]
node bin/haunted-pipeline.mjs grade <pack-folder> <submissions-dir> [--json|--md] [--lang CODE] [--out report-file]
```
It assembles and runs the program with the same engine as the web app, then prints the console output, the cycle totals (forwarding on and off) and the grouped ghosts. `--input` gives one input line per value (read by syscalls 5, 6 and 7), `--input-file` gives one input line per line of a file (for syscalls 8 and 12, which read text), `--no-forwarding`, `--branch MEM`, `--delayed-branching` and `--predictor` pick the pipeline setting, and `--json` prints one JSON document instead of text. `--lang CODE` (en, zh-TW, zh-CN, ja, ko, es, vi) shows ghost sentences, error messages and teacher reports in that language; JSON field names, PASS and FAIL, badges and exit codes stay the same, and error objects also carry `code` and `args`. The MCP tools take the same choice as a `lang` argument. `grade` is teacher mode (below).
Exit code **0** means the program exited normally. Exit code **1** means an assembly error (`file:line:column: message` on stderr), a runtime error, the step limit, missing input, an unreadable file or a bad option. That makes it usable in a course autograder:
```sh
node bin/haunted-pipeline.mjs tests/fixtures/shell-sort.s --input "8 5 3 9 -1 0 3 7 2"   # prints -1 0 2 3 3 5 7 9
```
The file is a committed single-file bundle that needs only Node.js 20 or later. Rebuild it with `npm run build:tools` after changing `src/core`, `src/cli` or `src/ui`. A test fails if the committed bundle is stale.
### MCP server
`mcp/server.mjs` is a Model Context Protocol server over stdio with three tools, built on the same engine:
| Tool | Input | Returns |
|---|---|---|
| `assemble` | `source` | instruction count, data size and labels, or errors with line and column |
| `run_program` | `source`, optional `input` (`"1 2.5 3"` or `[1, 2.5, 3]`), `forwarding`, `branch`, `delayedBranching`, `predictor`, `predictorEntries` | outcome, console output, cycle totals, grouped ghosts |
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
## New in v4
### Time-travel debugging
After Run or Step, the **Time travel** panel moves through the run cycle by cycle: Start, Back one cycle, Forward one cycle, End, a cycle slider and "Go to cycle". Registers, floating-point registers, memory, console, the timeline (the viewed column is marked, later cells are dimmed), the ghost list (only ghosts that have appeared), the cache and the predictor table all show that moment, with the instruction in each of IF, ID, EX, MEM and WB. With focus on the panel's buttons or slider, Left and Right move one cycle and Home and End jump to the ends; no single-key shortcut is bound to the page. It keeps a checkpoint every 256 instructions (at most 64, the interval doubles when needed) and replays from the nearest one, so a jump replays less than one interval. An instruction's results appear when it reaches WB.
### Floating point
The course part of coprocessor 1: `l.s s.s l.d s.d lwc1 swc1 ldc1 sdc1 mtc1 mfc1`, `add sub mul div sqrt abs neg mov` (`.s` and `.d`), `cvt.s.d cvt.s.w cvt.d.s cvt.d.w cvt.w.s cvt.w.d`, `trunc/round/ceil/floor.w`, `c.eq c.lt c.le` with `bc1t bc1f`, `.float` and `.double`, and syscalls 2, 3, 6 and 7. Numbers print exactly as MARS prints them (Java's `Float.toString` / `Double.toString`). The **Floating-point registers** panel shows each `$f` register in hex and as a float, and each even/odd pair as a double, plus the condition flags. A double instruction with an odd register is an assembly error with line and column.
### MARS compatibility
`.half`, `.eqv`, `.align 0` (until the next `.data`, as in MARS), syscalls 8 (read string), 9 (sbrk), 12 (read char) and 17 (exit with a code). Input is read one line per read syscall, as MARS reads it; while the program waits for syscall 8 or 12 the whole input box is one line. **Delayed branching** is a setting (off by default, as in MARS): the delay slot always runs, `jal` stores PC + 8, and a taken branch flushes one instruction fewer. Pseudo-instructions expand exactly as in MARS 4.5's `PseudoOps.txt`, so `$at` and every address match.
**Differential test against MARS 4.5.** `npm run mars-diff` runs every example, fixture, challenge level and 30 generated programs in the real MARS jar (command-line mode) and in Haunted Pipeline and compares console output, exit status and all 32 registers (and `$f0` to `$f31` for FP programs). Latest default run, 2026-12-02 (Linux Codespace, commit `bb9c143`): **59 of 59 programs identical**. The larger run of 626 programs (626 identical) and the self-test were measured before the fixtures were replaced on 30 November 2026 and have not been rerun. Five differences found on the way were real expansion and alignment differences and are fixed; the details, the jar's URL and SHA-256, and the remaining known differences are in [`docs/mars-differential.md`](docs/mars-differential.md). It needs Java and the jar (not committed) and is not part of `npm test` or CI.
### Haunted Cache
Turn on **Simulate a data cache**: direct-mapped, 2-way or 4-way, 64 to 4096 bytes, blocks of 4 to 64 bytes, write-back (write-allocate) or write-through (no write-allocate), LRU. Every miss is a ghost with its reason: compulsory (first use of the block), capacity (a fully associative cache of the same size would also miss) or conflict. The panel shows hits, misses, hit rate, writes to memory and AMAT = hit time + miss rate x miss penalty (both configurable), and the sets and ways at the viewed cycle. The cache is an overlay: it never changes results or the pipeline's cycle counts. Two **cache challenges** (walk a matrix in memory order; stop a copy from fighting over sets) count misses with their own cache.
### Branch prediction
**Branch predictor**: none (predict not taken, the default), 1-bit, or 2-bit saturating counters, with 1 to 1024 table entries indexed by `(PC >> 2) mod size`. Only a wrong guess flushes; it is a **MISPREDICT** ghost with its own shape and a sentence naming the branch, the predictor and the table entry. Jumps always flush. The predictor table panel shows each used entry's state, next prediction, branch lines and wrong guesses, at the viewed cycle.
### Teacher mode
```sh
node bin/haunted-pipeline.mjs grade docs/examples/sum-pack docs/examples/submissions --md
```
A pack is a folder with `assignment.json` (title, cases with input lines and expected output, optional cycle limits and pipeline settings). Every `.s`/`.asm` file is graded against every case, with a reason for each failure (assembly error with line and column, runtime error, missing input, first differing output line, cycles over the limit) and a score. Text, JSON or Markdown report; exit code 0 when everything passes, 1 when something fails, 2 for a bad pack. See [`docs/teacher-mode.md`](docs/teacher-mode.md) and the GitHub Actions template [`docs/autograde-workflow.yml`](docs/autograde-workflow.yml).
### Demo and recording
The tour starts on the start view with 6 stops (the 5 stations, Run, the result, the move, the rooms, the full simulator). On the last one, **Continue the tour in the full simulator** opens the full simulator and its 11 stops, including time travel, branch prediction, floating point and the cache. Open the page with **`?record=1`** for screen recording: a fixed 1280 x 720 layout that always starts on the start view (a stored choice or a share link is ignored). Before Run the frame holds the title, the 5 stations, the example and Run; after Run, and after the move, the result sentences, the whole timeline and the buttons are on the first screen. **Open the full simulator** keeps the recording layout and stores nothing. **`?record=1&full=1`** records the full simulator as in v7: 20 px text, and no tagline, language switch, file buttons, share link, examples list, advanced settings, shortcut list, challenges or footer, starting from the default example with the timeline and ghosts on the first screen after Run.
## Limitations
- `mult`, `div`, `mul`, `mfhi`, `mflo` and all floating-point operations take 1 cycle in EX, a simplification. Real hardware takes longer.
- The cache is an overlay: misses are counted and explained, and AMAT is reported, but they add no cycles to the pipeline timeline.
- A branch predictor assumes the target address is always ready, so a correctly predicted taken branch costs nothing.
- Time travel shows memory and console effects when an instruction reaches WB.
- MARS behaviours copied on purpose: `bgt rs, 2147483647` always branches and `ble rs, 2147483647` never does; `ble rs, i` with a 16-bit `i` overflows when `rs` is -2^31; an infinite `add.s` result is an overflow error; `cvt.w` truncates. See [`docs/mars-differential.md`](docs/mars-differential.md).
- Not supported: address expressions such as `label+4`, `la rd, 100($t2)`, the kernel segment, exceptions other than the runtime errors listed, more FP than the list above.
- The coach has no memory alias analysis, so it never moves a store past a load or store.
- A run stops after 100,000 instructions, and the editor is limited to 200 KB.
- No native speaker has reviewed any translation (see the language table). Assembler and simulator errors, the CLI, the MCP server and teacher reports follow the chosen language; the English text stays in the core data.
- The accessibility checks are automated (axe, keyboard and structure tests). A manual pass with a screen reader has not been done. axe cannot scan a 200-row timeline page with about 220 cycle columns in headless Chromium (it runs out of memory), so that one view is not scanned.
## Supported MIPS subset

The source of truth is [`.kiro/steering/mips-subset.md`](.kiro/steering/mips-subset.md). It covers the programs an intro course assigns (summation loops, string reverse, Fibonacci arrays, bubble sort, recursive exponentiation, Shell sort) without edits.

- **Sections and directives:** `.data`, `.text`, `.word`, `.half`, `.byte`, `.float`, `.double`, `.asciiz`, `.ascii`, `.space`, `.align`, `.globl` (accepted, ignored), `.eqv`. Execution starts at `main:` if it exists, otherwise at the first instruction.
- **Registers:** by name (`$t0`) or number (`$8`).
- **Addressing:** `offset($reg)`, `label($reg)` and bare `label` for loads and stores.
- **Real instructions:** `add addu sub subu and or xor nor slt sltu sll srl sra jr mult multu div divu mfhi mflo mul addi addiu andi ori xori slti sltiu lui lw sw lb lbu sb beq bne blez bgtz bltz bgez j jal syscall break`, and the floating-point instructions listed under "New in v4".
- **Pseudo-instructions:** `li la move b blt bgt ble bge beqz bnez nop l.s s.s l.d s.d`, plus 3-operand `div rd, rs, rt` and `rem rd, rs, rt`, and `div/rem/mul rd, rs, imm`. `blt/bgt/ble/bge` also accept an immediate second operand. Expansions are MARS 4.5's, and the timeline shows the expanded instructions, marked "(from …)".
- **Syscalls:** `$v0` = 1 (print int), 2 (print float), 3 (print double), 4 (print string), 5 (read int), 6 (read float), 7 (read double), 8 (read string), 9 (sbrk), 10 (exit), 11 (print char), 12 (read char), 17 (exit with code).
- **Semantics:** `add`, `sub` and `addi` raise an overflow error, and the `u` forms wrap. A 3-operand `div`/`rem` by zero stops at MARS's `break`, a runtime error that names the line; a real `div` by zero leaves HI and LO unchanged, as in MARS. Memory is little-endian, as in MARS. Delayed branching is off by default and is a setting. The memory map is the MARS default: text at `0x00400000`, data at `0x10010000`, `$sp` at `0x7fffeffc`.
- **Limits:** a run stops after 100,000 instructions ("step limit reached"). Run executes in chunks so the page stays responsive. Source is limited to 200 KB.
- **Out of scope:** any instruction, directive or syscall not listed above.

Assembly errors report the line, the column and a short message. The assembler never crashes on bad input.

## Pipeline conventions

This is the classic textbook 5-stage pipeline: IF, ID, EX, MEM, WB.

- The register file is written in the first half of WB and read in the second half of ID.
- **Forwarding** (toggle): EX/MEM → EX and MEM/WB → EX.
- **Load-use:** 1 stall even with forwarding. A store that needs a just-loaded value also waits 1 cycle, because store data is read in EX.
- **Without forwarding,** a dependent instruction waits until the producer reaches WB, which costs up to 2 stalls.
- **Branches** (`beq bne blez bgtz bltz bgez` and the pseudo-branches) and **`jr`** read their registers and resolve in ID, predict not-taken, and flush 1 instruction when taken. With forwarding, they wait 1 cycle after an ALU result and 2 after a load.
- **`j`, `jal`, `jr`** are always resolved in ID and flush 1 instruction, whatever the setting below. With **delayed branching** on, every taken branch or jump flushes one instruction fewer (so a jump costs nothing).
- **Branch predictor** (setting): with 1-bit or 2-bit counters, only a mispredicted conditional branch flushes.
- **Floating point:** single-cycle in EX; FP loads follow the load-use rule; `c.xx` writes the condition flag and `bc1t`/`bc1f` read it in ID like a branch.
- **Branch decided in** (setting, conditional branches only): ID is the default above. MEM flushes 3 instructions on a taken conditional branch, and the branch reads its registers in EX like an ALU instruction, so there are no branch-data stalls beyond the normal EX forwarding rules. `jr` keeps reading `$ra` in ID.
- **`syscall`** reads `$v0` (and the argument registers of its service, such as `$a0` for 1, 4 and 11, or `$f12` for 2 and 3) in EX, like an ALU instruction.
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
npm run e2e       # Playwright + axe end-to-end tests (Chromium), not part of npm test
npm run mars-diff # differential test against MARS 4.5 (needs Java and tools/mars/Mars4_5.jar)
npm run mutate    # Stryker mutation testing of src/core (slow; reports in reports/mutation/; last scores date from before 30 November 2026)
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
src/core/pipeline/    5-stage timing model, hazard records, branch predictor (sees only the trace)
src/core/cache/       data cache model (overlay on the trace's memory accesses)
src/core/timetravel/  checkpoints and replay for time travel
src/teacher/          assignment packs, grading and reports
src/ui/               editor, controls, panels, timeline, ghosts (plain DOM)
src/examples/         built-in example programs
src/cli/              report used by the CLI and the MCP server
src/mcp/              MCP server source
src/pwa/              manifest and precache helpers
src/ui/i18n/          language registry, lookup, detection; langs/ has one file per language
bin/, mcp/            committed single-file bundles (CLI and MCP server)
scripts/              tool bundler, service worker template, icon generator
tests/e2e/            Playwright tests
tests/                unit and property-based tests, mirroring src/
```

## How Kiro was used
- **Specs.** Every version was built from a spec in [`.kiro/specs/`](.kiro/specs/): requirements, a design with numbered correctness properties, and a task list where each top-level task is one commit. v4 ([`haunted-pipeline-v4`](.kiro/specs/haunted-pipeline-v4/)) has 9 requirements in EARS form, 32 properties (V4-1 to V4-32) and 16 tasks. Each property-based test names its property.
- **Steering.** [`.kiro/steering/`](.kiro/steering/) holds five always-included files. `mips-subset.md` is the source of truth for the ISA and pipeline rules; it was updated first for every new instruction, and twice more when the MARS differential test and a property test showed it was wrong (pseudo-instruction expansions, `.align 0`). `accessibility.md` holds the WCAG rules.
- **Hooks.** [`.kiro/hooks/`](.kiro/hooks/) run `npm test` when files under `src/` or `tests/` are saved, run `npm run e2e` when a file under `tests/e2e/` is saved, and ask for a README update when steering or specs change.
- **Custom agent.** [`.kiro/agents/pipeline-reviewer.md`](.kiro/agents/pipeline-reviewer.md) is a read-only reviewer that checks hazard explanations, timing, predictor and cache rules against `mips-subset.md`. It reviewed all of v4 and found a real cache bug (write-through misses called compulsory), now fixed and guarded by a property test. Its findings are in [`docs/acceptance.md`](docs/acceptance.md).
- **MCP.** The project ships its own MCP server (above), so a Kiro agent can assemble and run MIPS with the same engine.
- **Acceptance record:** [`docs/acceptance.md`](docs/acceptance.md) has one entry per checkpoint, with test counts, axe results and gaps.
## Pre-existing code and outside help
Everything here was written for Kiroween 2026 during the submission period. The first commit is from 24 November 2026, and no code from earlier projects is included.

The only outside code is the open-source npm packages listed in `package.json`. Eight of them are bundled into the MCP server (`mcp/server.mjs`, copied to `power/mcp/server.mjs`): `@modelcontextprotocol/sdk`, `ajv`, `ajv-formats`, `fast-deep-equal`, `json-schema-traverse` and `zod` (MIT), `zod-to-json-schema` (ISC) and `fast-uri` (BSD-3-Clause). Their license texts are in [`mcp/THIRD_PARTY_LICENSES.txt`](mcp/THIRD_PARTY_LICENSES.txt), and the Power carries an identical copy. The CLI bundle contains no npm package. The MARS 4.5 jar used by `npm run mars-diff` is downloaded separately and is not in this repository.

All code, specs, hooks and tests in this repository were written in Kiro. Claude was used outside Kiro to help plan the prompts and double-check each round.

## License

MIT, see [`LICENSE`](LICENSE).
