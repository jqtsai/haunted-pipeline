# Design: Haunted Pipeline v6, first look
Only changes and additions to v5. No change in `src/core`.
## 1. Module map
| Req | Files |
|---|---|
| R1 | `index.html` (order), `theme.css` (grid), `src/ui/resultCard.ts` (new, pure `summarizeGhosts` + view), `src/ui/app.ts` (render, scroll after a run) |
| R2 | `src/ui/disclosure.ts` (new, pure `disclosureOpen` + DOM binding), `src/ui/usesFp.ts` (new, pure), `index.html` (`<details>`), `src/ui/app.ts`, `src/ui/tour/tour.ts` (open the target) |
| R3 | `src/ui/friendly.ts` (new, pure: error code to category), `errorsList.ts`, `app.ts` (status), the seven `langs/*.ts`, `docs/i18n/*.md` |
| R4 | `src/ui/main.ts`, `src/ui/record.ts`, `theme.css` |
| R5 | `tests/e2e/*.spec.ts`, `tests/ui/*.test.ts`, `scripts/measure-page.mjs`, README |
## 2. Page order (R1)
Grid areas, wide screens (two columns `1.25fr 1fr`):
```
editor    controls          (the result card is inside the controls panel, under the Run row)
timeline  timeline
hazards   hazards
totals    timetravel
registers console
fpregisters fpregisters ... memory, predictor, cache, challenges (each a closed disclosure)
```
`index.html` lists the sections in this order, so reading order equals visual order. The editor is capped (`max-height` with its own scroll) so the timeline starts inside a 720 px viewport. The 960 px breakpoint and below uses one column in the same order. The skip link "Skip to the pipeline timeline" is unchanged.
## 3. Result card (R1.4 to R1.6)
`summarizeGhosts(hazards): { total, raw, loadUse, branchStall, flush, mispredict }` counts the instances of the same five kinds shown by the grouped ghost list: RAW, LOAD, BRANCH, FLUSH and MISPREDICT. A group with `x10` contributes 10, so the result strip and list always reconcile. Cache misses are not pipeline hazards and are not counted. The text comes from browser-only v7 strings keyed by kind; the card remains a `<div>` in the controls panel, not a live region, and `app.ts` announces the same sentence through `announcer.status` when a run ends.
After a run ends by a user action (`run()` called by the Run button or the shortcut, not by the tour), `app.ts` calls `ensureVisible(timelineSection)`: if the section's top is below the viewport bottom, or its top is above the viewport top, `scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })`. "See why" calls `hazards heading.focus({ preventScroll: false })` (the heading gets `tabindex="-1"`).
## 4. Disclosures (R2)
```ts
disclosureOpen(matters: boolean, userChoice: boolean | null): boolean  // userChoice ?? matters
```
`createDisclosure(details, ...)` keeps `userChoice` per section. On `toggle`, when `details.open` differs from what the code last set, `userChoice = details.open`. When `matters` changes, `userChoice` is cleared and the section follows `matters` again. The code never closes a section the user opened, and never opens one the user closed, until `matters` changes.
`usesFloatingPoint(program, serviceSeen)` is true when any instruction of `program.text` has an FP mnemonic (the `c.xx`, `.s`/`.d`, `lwc1`/`swc1`/`ldc1`/`sdc1`, `mtc1`/`mfc1`, `bc1t`/`bc1f` families), or the run executed a syscall with service 2, 3, 6 or 7. The trace records syscall services, so no re-implementation of the CPU is needed.
Advanced settings matters when `branchResolution !== 'ID'`, `delayed`, or `predictor.kind !== 'none'` (entries alone do not matter while the kind is none, because the entries select is disabled then).
Markup: `<section class="panel panel-memory" aria-labelledby="h-memory"><details><summary><h2 id="h-memory">Memory</h2></summary><div id="memory-mount"></div></details></section>`. The tour opens the target's `<details>` before it scrolls (restoring the user's choice when the tour ends is not needed: opened sections stay as the tour left them, but only through `userChoice = null` so that `matters` rules again at the next render).
## 5. Friendly errors (R3)
`friendlyOf(code): { ghost: string, next: string, args: string[] }` is a pure table from error code to a category key (`unknownInstruction`, `unknownRegister`, `undefinedLabel`, `duplicateLabel`, `operands`, `number`, `directive`, `text` (quotes and characters), `label`, `target`, `data`, `overflow`, `divide`, `align`, `syscall`, `input`, `loop`, `exit`, `generic`). Messages: `ghost.<category>` and `next.<category>`, filled with `line`, `column` and the error's own args. A category whose next step uses an argument is only chosen for codes that always carry it (checked by property V6-6). The UI shows: the v5 text with line and column (unchanged), then the ghost line, then the next step. Runtime errors are added to the status line and the alert live region the same way.
Empty states: `tot.none`, `tl.emptyRun`, `tl.emptyNone`, `hl.empty`, `console.empty`, `tt.empty` and the register note are rewritten as a friendly line plus the next action; `hl.none` names the next step.
## 6. Recording mode (R4)
`main.ts` ignores the share hash when `parseRecordMode` is true. CSS under `html.record` hides the items of R4.2 and shows the controls row compactly; the result card and the timeline come right after. The v4 rule (fixed 1280 x 720, 20 px text) stays.
## 7. Correctness properties
- **V6-1** (`disclosureOpen`): with no user choice the section is open exactly when it matters; with a user choice it equals the choice, whatever `matters` is.
- **V6-2** (disclosure binding): for any sequence of "user toggles" and "matters changes", the open state after each step equals `userChoice ?? matters`, and a change of `matters` clears the choice.
- **V6-3** (`usesFloatingPoint`): true for any program containing an FP mnemonic or an FP syscall service; false for any program of the integer generator `arbProgram`.
- **V6-4** (`summarizeGhosts`): total equals the number of hazards; RAW, load-use, branch-stall, flush and mispredict counts match the same `HazardKind` partition used by the grouped ghost list, add up to total, and do not change when hazards are reordered.
- **V6-5** (result card text): for any counts the sentence names the total and every non-zero kind, and in every language it keeps the same placeholders as English.
- **V6-6** (friendly errors): every code in `CORE_MESSAGES` that starts with `asm.` or `rt.` maps to a category; for every such code, the ghost line and the next step in every language have no unresolved `{placeholder}` when filled with `line`, `column` and the args that code carries (for `asm.` codes: the args the assembler produces; the test builds them by assembling a source per code, as `tests/core/messages.test.ts` does).
- **V6-7** (catalogues): every language has the same keys and placeholders as English (the v5 property V5-1 covers the new keys).
- **V6-8** (layout order): in the built page, the DOM order of the main sections equals their order by `getBoundingClientRect().top` on one column and, on two columns, their reading order (e2e).
- **V6-9** (first look, e2e): at 1280 x 720, after Run on the default example, the timeline's first row and the result card are inside the viewport.
- **V6-10** (recording mode): `record=1` with a share hash loads the default example; the hidden items are hidden and the Run button is visible and in the first screen.
