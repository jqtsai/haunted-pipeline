# Requirements: Haunted Pipeline v6, first look
## Introduction
v5 is live on Pages, and every check passed. Judges asked for "simple, focused", "a clean interface" and "scare me, then make it easy: if I smile and still know what to tap next, you've won me over". At v5 a first-time visitor presses Run and sees nothing new: at 1280 x 720 the pipeline timeline starts 3,198 px down the page (the whole page is 5,229 px high after Run), below the registers, the floating-point registers, the memory and the console. v6 changes the first 30 seconds only. It adds no feature; every v5 feature stays and is reachable.
All steering rules still apply (`product.md`, `tech.md`, `accessibility.md`, `mips-subset.md`, `structure.md`). `src/core` stays free of DOM code and deterministic, and the core's error text does not change (the CLI, the teacher report and the MCP server use it). No runtime network calls. WCAG AA beats decoration. Work happens on local `main`; nothing is pushed until the owner has reviewed it.
## Glossary
- **Result card**: a short block directly under the Run button that says how many ghosts appeared and of which kinds, with a "See why" button.
- **Disclosure**: a native `<details>` section. **Closed by default** means no `open` attribute at first load.
- **Matters**: the condition under which a disclosure opens by itself (Requirement 2.3).
- **Ghost line**: one short, friendly sentence in a message. **Next step**: one sentence that names the line, the fix or the button to use.
- **Machine-translated**: the text of the six non-English languages is an AI translation that no native speaker has reviewed (v5 convention).
## Requirement 0: Clean-up
1. The repository shall not contain the three untracked Finder copies `.kiro/specs/haunted-pipeline-v5/{design,requirements,tasks} 2.md`.
## Requirement 1: Ghosts first
1. The page order shall be: header, program and controls, result card, pipeline timeline, ghost list, cycle totals, time travel, registers, console, then the disclosures of Requirement 2. The DOM order, the visual order and the keyboard order shall be the same.
2. When the program has run to its end on the default example at a 1280 x 720 viewport, the pipeline timeline (its heading and its first rows) and the result card shall be inside the viewport.
3. When a run stops (exit, error or waiting for input) because the user pressed Run or used its shortcut, and the timeline is not fully above or inside the viewport, the system shall scroll it into view with `block: 'nearest'`, using `behavior: 'auto'` when the user prefers reduced motion.
4. When a run ends, the result card shall say how many ghosts appeared and how many of each ghost-list kind, for example "19 ghosts: 10 branch stalls, 9 flushes." The card shall hold a "See why" button that moves focus to the ghost list heading and scrolls it into view.
5. When no ghost appeared, the card shall say so and name the next step (turn forwarding off, or load a built-in example). Before the first run it shall say what to press.
6. The result card shall be announced through the existing `role="status"` live region and shall not be a second live region.
7. At 375 px the order in Requirement 1.1 shall hold in one column, and the result card shall be directly under the Run button.
## Requirement 2: Simple by default
1. The floating-point registers, the memory, the branch predictor panel, the Haunted Cache and the Exorcism challenges shall each be a disclosure that is closed at first load. Each keeps its `<h2>` inside the `<summary>`, and each section keeps its accessible name.
2. The branch decided in setting, delayed branching, the predictor kind and the predictor table entries shall sit in one "Advanced settings" disclosure under the controls, closed by default. The forwarding switch shall stay visible.
3. A disclosure shall open by itself only when it matters: the floating-point registers when the assembled program uses a floating-point instruction or a floating-point syscall service (2, 3, 6 or 7); the predictor panel when a predictor other than None is chosen; the Haunted Cache when the cache is on; the challenges when a challenge level is loaded; Advanced settings when any advanced setting is not at its default.
4. When the user opens or closes a disclosure, the system shall keep that choice until the condition that matters changes, and shall not override it.
5. The system shall not remove any v5 feature. The tour shall open the disclosure of the panel it highlights.
6. `docs/acceptance.md` shall record the total page height at 1280 x 720 on the default example, before the change (v5) and after it, before and after Run.
## Requirement 3: Friendly errors and empty states
1. Every assembler error and every runtime error shown in the UI shall have a ghost line and a next step. The line and column (or the line, for a runtime error) and the v5 message shall stay in the text.
2. The next step shall name the line (and the column when the error has one), the fix to try, and the button or control to use (the error entry, Run, Reset, the Input box). It shall contain no placeholder that has no value.
3. Every empty state of the first-look panels (cycle totals, timeline, ghost list, console, time travel, registers before a run) shall tell the reader what to do next.
4. The core error messages, `CORE_MESSAGES`, the CLI, the teacher report and the MCP server shall not change.
5. The new strings shall exist in all seven languages with the same placeholders. The six non-English languages shall be marked machine-translated in their file header, their glossary and the README.
## Requirement 4: First 15 seconds of the video
1. When the URL has `record=1`, the system shall load the default example, ignoring a share link in the address, so the first frame is always the same.
2. In recording mode the first 1280 x 720 screen shall show only the title, the program, the controls with Run and the forwarding switch, the result card, and after Run the timeline and the ghosts. The tagline, the examples picker, the language switch, the file buttons, the share link, the shortcut list and the Advanced settings shall be hidden.
3. In recording mode, one click on Run shall leave the timeline with its ghosts in the viewport.
4. Recording mode shall keep the tour button, and the panels the tour highlights shall still exist (below the first screen).
## Requirement 5: Tests and verification
1. The e2e suite shall be updated for the new order and the closed disclosures, and shall add a test that the timeline is inside the viewport after Run at 1280 x 720.
2. axe shall report zero serious or critical violations in all seven languages in the four states of v5 (first load, after Run, tour open, challenge loaded), and in recording mode.
3. At 375 px and at 640 px there shall be no page-level horizontal scroll and no clipped control text in all seven languages.
4. `npm test`, `npm run build` and `npm run e2e` shall pass, one commit per top-level task.
5. The README screenshots and the tour text shall match the new order.
