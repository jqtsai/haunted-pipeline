# Design: Haunted Pipeline v10 rooms
## Files
- `src/ui/start/rooms.ts`: pure, no DOM. Room sources, `evaluate`, `swapNeighbours`, `roomFromSearch`, the reasons.
- `src/ui/start/roomsCopy.ts`: text in seven languages (own catalogue, so `copy.ts` and its tests stay as they are).
- `src/ui/start/roomsView.ts`: the list of line cards for rooms 2 and 3.
- `src/ui/start/view.ts`: `planFix` checks the result; room 1 gets the next-room button and hands over to the rooms.
## Model
An order is an array `order[i]` = the original line number shown at line `i + 1`. Line 1 and the last line stay put.
`evaluate(room, order)` builds the source, runs `assemble`, `Machine` (delayed branching off) and `simulatePipeline`
(forwarding on, branches in ID), and returns ticks, wasted ticks (stall plus flush cycles), the result (registers,
memory words, console text), the waiting lines (consumer line, producer line, new numbering), the state and the reason.
Accesses of each original line come from the original trace: registers read and written, and the bytes of each memory
access. Two original lines `a < b` conflict when one of: RAW (`a` writes what `b` reads), WAR (`a` reads what `b`
writes), WAW (both write). A pair is reversed when `b` now sits above `a`. Then `b` is the early line, `a` the late one.
## Properties
- P1 Ticks and wasted ticks of every order equal an independent count: instructions + 4 + one stall for each `lw` whose
  next line reads its register (text-level register parsing in the test, not this module).
- P2 State: possessed iff the result differs from the original's; else haunted iff wasted > 0; else clear.
- P3 An order is possessed if and only if at least one conflicting pair is reversed.
- P4 Every possessed order has a reason, and the value shown (should / now) differs in the two final states.
- P5 Each room has a clear order (and the fewest neighbour swaps to one are 1, 1 and 2).
- P6 Choice of the pair, fixed: among the reversed pairs, first those whose damaged place changes in the final result
  (damaged place: for RAW and WAR the places written by the line that reads; for WAW the shared places), then the
  smallest new line number of the early line, then of the late line. The value shown is the first differing damaged
  place (registers by number, then memory by address). If no pair explains a value, the first differing place of the
  final states is shown with the first pair.
- P7 Room 3 has a neighbour swap that removes the ghost and is possessed (line 5 moved up once).
- P8 Moving a line and moving it back gives the same order, so the same state.
- P9 The first and last lines never move; `swapNeighbours` returns null at an edge.
- P10 `planFix` offers a move only when the result is the same (the 7-line program with `add $t3` that offered
  "move line 5 up" now offers none).
- P11 The sentence for count 1 and for any other count differ only by the count (ghosts, ticks); never by plural category.
## Page
Rooms 2 and 3: heading, status region (`role="status"`, polite) with the state and the sentence,
three text tiles, a state band, one fixed pair of buttons "Move up" and "Move down" and one `<ol>` of line cards
(number, code, caption, one native radio "Select line N" on each movable line, ghost sprite and "waits for line N",
marks "runs too early" / "runs too late" with a second ghost pose when possessed), then Undo, Start over, next room.
A click on a movable row also selects it. The selected line stays selected while it moves; the buttons are disabled at
an edge. The tiles and the band carry a hidden copy of their longest texts (found by evaluating every order) in the same
grid cell, so nothing above the list changes height. Nothing moves by itself.
Progress is not stored; `?record=1&room=N` opens room N.
