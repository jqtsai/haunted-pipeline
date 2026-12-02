# Requirements: Haunted Pipeline v10 rooms
## Introduction
The start view becomes a small puzzle for people who do not know MIPS. Moving a line can chase a ghost out, but it
can also change the answer: the program is then fast and wrong. The player has to tell the difference, and the page
says why in one sentence. Three rooms: "One ghost" (today's guided demo), "Two ghosts" and "The trap". `src/core`, the
CLI, the MCP server, `power/` and the full simulator do not change. `accessibility.md` and `mips-subset.md` apply.
Non-English text is machine-translated and marked as such. Progress is not stored.
Terms: an order is the sequence of the movable lines of a room; the first line (`main:`) and the last (`syscall`)
never move. The original order is the room as written. Wasted ticks are stall plus flush cycles with forwarding on and
branches resolved in ID. The result is the final registers, memory and console text.
## Requirement 1: Rooms and states
1. THE SYSTEM SHALL offer three rooms, each starting with `main:` and ending with `li $v0, 10` and `syscall`; room 1
   is `src/examples/start-plain.s` unchanged.
2. WHEN an order is shown, THE SYSTEM SHALL run it with the real assembler, `Machine` and `simulatePipeline`.
3. IF the result differs from the result of the room's original order, THEN THE SYSTEM SHALL call the order
   "possessed", whatever the number of wasted ticks.
4. IF the result is the same and wasted ticks are above 0, THEN THE SYSTEM SHALL call the order "haunted".
5. IF the result is the same and wasted ticks are 0, THEN THE SYSTEM SHALL call the order "clear".
6. THE SYSTEM SHALL start the rooms at 12, 14 and 13 ticks with 1, 2 and 1 ghosts, a clear order shall exist at 11, 12
   and 12 ticks, and the fewest neighbour swaps to a clear order shall be 1, 1 and 2.
## Requirement 2: Why it is possessed
1. WHEN an order is possessed, THE SYSTEM SHALL name two lines that the new order has reversed and that touch the
   same register or memory address in the original trace, using the new line numbers.
2. THE SYSTEM SHALL say it in one sentence: "Line A now runs before line B, but it needs what line B makes.", or "...
   and erases what line B still needs.", or that both lines write to the same place and the last one wins.
3. THE SYSTEM SHALL add one concrete value taken from the two runs: "$t3 should be 24. Now it is 0."
4. WHERE several pairs are reversed, THE SYSTEM SHALL choose one by the fixed rule in design.md (property P6).
## Requirement 3: The move offered in room 1
1. THE SYSTEM SHALL offer a move in room 1 only when the ticks drop, the instruction count is equal and the result is
   the same as before the move.
## Requirement 4: The page
1. THE SYSTEM SHALL keep room 1 as the guided demo exactly as before. After its move the one filled button is "Next room:
   two ghosts".
2. WHILE the player is in room 2 or 3, THE SYSTEM SHALL replace the code and result cards by one list of line cards:
   line number, code, plain caption and one native radio per movable line (accessible name "Select line N"), and no
   timeline. One fixed pair of native buttons "Move up" and "Move down" (24 px or more) sits above the list, in one place,
   and acts on the selected line.
3. WHEN a line moves, THE SYSTEM SHALL keep that line selected and keep focus on the Move button that was pressed.
   IF that button becomes disabled because the line reached an edge, THEN THE SYSTEM SHALL move focus to the Move button
   of the other direction.
4. THE SYSTEM SHALL put the ghost sprite on the line that waits, with the text "waits for line N".
5. WHILE the order is possessed, THE SYSTEM SHALL mark the two lines of the sentence with text and with a different
   ghost pose, not colour alone.
6. THE SYSTEM SHALL show above the list a row of three text tiles (ticks, ghosts, answer register), a state band and, in a
   live region, the state in words and the sentence. Nothing above the list changes height between states.
7. THE SYSTEM SHALL offer Undo and Start over; WHEN the order is clear, THE SYSTEM SHALL make the next room (or "Open
   the full simulator" after room 3) the one filled button.
8. WHEN room 3 has no move yet, THE SYSTEM SHALL say only "Careful: the nearest line is not always the right one."
9. THE SYSTEM SHALL show the exact texts of the brief for clear, possessed without a ghost and possessed with ghosts,
   and, before room 2, "A fast program that gives the wrong answer is not fixed. Make it fast and keep the answer."
   Sentences are chosen by the count (1 or not 1), never by a plural category.
10. WHERE the address holds `?record=1&room=2` or `&room=3`, THE SYSTEM SHALL open that room directly.
11. THE SYSTEM SHALL fit the room inside 1280 x 720, and at 375 px not scroll the page sideways. Known limits: at
   1280 x 720 in normal mode the two-line page footer is below the fold (up to 109 px of scroll); at 375 px the list starts
   about 600 to 740 px below the title; `?record=1` shows room text at 16 px.
12. THE SYSTEM SHALL animate nothing by itself and respect `prefers-reduced-motion`.
## Requirement 5: Wording
1. THE SYSTEM SHALL name no school, course, person, assignment or other product, and claim to be neither first nor only.
