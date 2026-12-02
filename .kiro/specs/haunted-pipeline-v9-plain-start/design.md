# Design: Haunted Pipeline v9 plain start view
## Modules
- `src/examples/start-plain.s`: 7 lines. `lw $t1` is followed at once by `add` that reads `$t1` (a load-use wait of
  1 tick); the next line `li $t3, 7` does not need it, so moving it up fills the wasted tick.
- `src/ui/start/analysis.ts` (unchanged API, DOM-free): `analyze(source)` runs the assembler, the functional simulator
  and `simulatePipeline` (forwarding on and off, branches in ID) and returns ticks, wasted ticks (stall plus flush),
  `ideal` (ticks minus wasted ticks) and ghost groups. `swapLines(source, a, b)` refuses a labelled line.
- `src/ui/start/view.ts`:
  - `planFix(source)`: `analyze` on the source; if the first group is a data wait, swaps the waiting line with the
    next one and keeps the move only if `analyze` on the result has fewer ticks and the same instruction count.
  - `plainResult`, `waitSentence`, `movedSentences(before, after)`, `ticks(n)`: sentence builders that choose the
    template by `n === 1`.
  - `mountStartView`: draws the page from a plan; the timeline cells use `stage.<IF..WB>` words; a cell whose stage
    repeats the cell before, in a tick where the line ahead waits, is drawn as "in line" (`td.is-held`).
- `src/ui/start/copy.ts`: seven catalogues with the same keys and placeholders.
- `src/ui/tour/steps.ts`: `START_TOUR_STEPS` = start-line, start-run, start-ghosts, start-move, start-open; the only
  setup is `start-run`.
## Layout
- The timeline is `table-layout: fixed; width: 100%` with a `min-width` of 5.5rem + ticks x 3.1rem, so it fills the
  result column at 1280 px (714 px for 12 ticks, 52 px a tick) and scrolls inside `.start-scroll` when narrower.
- The row label shows `L4 add` only; the whole line is in a visually hidden span and the `title`.
- Station and cell words are short enough for a 52 px cell at 12 px: English "math" replaces "compute", Spanish uses
  "analizar" and "datos". Cells may wrap to two lines (`white-space: normal`), but at 1280 px every word fits one
  line in all seven languages, so no language needed a legend line.
- After Run, and after the move, `scrollToFirstGhost` sets the region's `scrollLeft` (instant) so the first ghost, or
  the moved line's first cell, sits right of the sticky row labels.
## Properties
- **P1 (ticks from the core):** for both orders of the start program, and for random straight-line programs,
  `analyze().on.cycles` = instructions + 4 + wasted ticks and `analyze().on.ghosts` = the number of loads followed
  at once by a reader of their result, counted from the trace without `analyze()`. `ideal` = instructions + 4.
- **P2 (put back):** swapping two neighbouring unlabelled lines twice gives the same source and the same ticks and
  ghosts, forwarding on and off; on the page, Put it back draws exactly what a fresh Run draws.
- **P3 (move offered only when it helps):** `planFix` returns a move only when the moved program has fewer ticks and the
  same instruction count; a program with no ghost, or whose next line also needs the value, gets none.
- **P4 (count, not category):** for n = 1 and n = 2, in all seven languages, every count sentence equals its `.one`
  or `.other` template filled with n, and no placeholder is left.
- **P5 (fit):** at 1280 x 720, normal and recording, before and after the move, in all seven languages, the timeline
  does not scroll, every tick header is inside the region and the viewport, no cell text is under 12 px and no cell
  text spills out of its cell.
## Replaced v8 checks
v8 assertions about the forwarding switch, the two biggest ghost groups, the first-pass timeline and the glossary
words for stall and flush in the timeline note have no meaning on this page; `tasks.md` lists what replaced each.
