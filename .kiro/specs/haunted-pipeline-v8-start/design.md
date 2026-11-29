# Design: Haunted Pipeline v8 start view

## Modules (all in `src/ui/start/`, DOM-free unless noted)
- `analysis.ts`: assembles and runs a program with the real core, simulates the pipeline with forwarding on and off,
  groups hazards (`hazardGroups.ts`) and keeps the 2 groups that lose the most cycles. Finds the first loop pass
  (the rows from the target of the first taken backward branch to the row after the branch, where its flush shows).
- `gate.ts`: pure decision of start view or full simulator from the address, the stored choice, recording mode and a
  share link. `?start=1` wins over the stored choice; `?record=1` wins over everything but `?full=1`.
- `copy.ts`: the start view's text in seven languages. Browser-only like `i18n/uiCopy.ts`, so the CLI and MCP
  catalogues do not change. English is the fallback.
- `view.ts` (DOM): renders the start view and owns its small state (ran, forwarding off). Exposes `run`, `setForwardingOff`
  and `snapshot`/`restore` for the tour.

## Page wiring (`main.ts`)
`html.start-mode` hides the full layout and the header tools the start view does not need. The start `<main>` and its
skip link are created by script, so the full simulator's page keeps one `main` and its own skip links. Opening the
full simulator removes them, stores the choice and builds the v7 panels with the start program.

## Ghost sentences
A group whose producer and consumer are the same line is a pseudo-instruction waiting on its own first half
(`ble` = `slt` + `beq`). Its sentence names both real instructions, matching the two timeline rows.

## Tour
`createTour` takes the steps, a text lookup and an optional finish action. The start view tour has 5 steps whose
setups call the start view (`start-run`, `start-forwarding-on`, `start-forwarding-off`). Its last step's main button is
"Continue the tour", which opens the full simulator and its 11-step tour.
