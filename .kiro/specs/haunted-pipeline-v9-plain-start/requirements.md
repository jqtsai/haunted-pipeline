# Requirements: Haunted Pipeline v9 plain start view
## Introduction
The v8 start view still used course words (cycles, forwarding, stall) and a 10-pass loop. v9 rewrites the start view
for a student who finds MIPS complicated: one picture of 5 stations, a 7-line example with a caption on every line,
one Run button, two plain sentences, a timeline of the whole run and one button that really moves a line. The full
simulator does not change, and neither do `src/core`, the CLI, the MCP server or `power/`. The rules in
`accessibility.md` and `mips-subset.md` apply. Non-English text is machine-translated and marked as such.
Gate, recording and tour wiring are the v8 ones (`haunted-pipeline-v8-start`, requirements 1, 5 and 6).
## Requirement 1: Before Run
1. THE SYSTEM SHALL show the title, one lead sentence, 5 stations with a plain word each (fetch, decode, math, memory,
   save; one or two characters in Chinese) and the stage name (IF..WB) as small type under it.
2. THE SYSTEM SHALL show one line with the ghost sprite under the stations, saying what a ghost is: a tick wasted
   because a line needs a value that is not ready.
3. THE SYSTEM SHALL show the example (`src/examples/start-plain.s`) as a numbered list with one caption per line; a
   caption that wraps stays in its own column, under its own line.
4. THE SYSTEM SHALL show one button, Run, as the filled (primary) button.
## Requirement 2: After Run
1. THE SYSTEM SHALL say how many lines ran, how many ticks the program would take with no waiting, how many it took
   ("This program took ...") and how many ticks were wasted.
2. THE SYSTEM SHALL name the line that waits and the line it waits for, tag the waiting line "ghost 1" and mark the
   sending line with an arrow and its text equivalent.
3. THE SYSTEM SHALL show a timeline table of the whole run whose cells hold the same plain words as the stations;
   IF..WB appear only in the stations. A waiting cell says "wait"; the line held behind it says "in line" (muted, not a
   ghost, not counted) and has an accessible name.
4. WHEN the viewport is 1280 x 720, normal or `?record=1`, THE SYSTEM SHALL show every tick of the timeline without
   horizontal scrolling, before and after the move, in all seven languages, with cell text of 12 px or more.
5. WHILE the viewport is narrower than the timeline, THE SYSTEM SHALL scroll the timeline region (not the page) so the
   first ghost is visible next to the row labels.
6. THE SYSTEM SHALL make "Move line N up" the one filled button and Run secondary.
## Requirement 3: The move
1. WHEN the waiting line can swap with the next line, and the real simulator says the swap saves ticks and runs the
   same number of instructions, THE SYSTEM SHALL offer "Move line N up".
2. WHEN the student presses it, THE SYSTEM SHALL swap the two lines, run the simulator again and say what changed
   first ("12 ticks became 11. The ghost is gone.") and why second ("The line you moved did not need the value, so it
   used the tick that was wasted."), with every number taken from the two analyses.
3. THE SYSTEM SHALL mark the moved line "moved" in the code and in the timeline.
4. WHILE the timeline scrolls inside its region, THE SYSTEM SHALL scroll it so the moved line's cells are visible.
5. WHEN the student presses "Put it back", THE SYSTEM SHALL show exactly the result of the first run. "Put it back" and
   Run are secondary.
## Requirement 4: Wording
1. THE SYSTEM SHALL choose each count sentence by the count (1 or not 1), never by the plural category, so languages
   with one plural form never say "these are ghosts" for 1 tick.
2. THE SYSTEM SHALL NOT name a school, a course, a person, an assignment or another product on the start view, and
   SHALL NOT compare itself with other tools.
3. THE SYSTEM SHALL use 鬼 for "ghost" on the Traditional Chinese start view; Simplified Chinese keeps 幽灵.
## Requirement 5: Tour
1. THE SYSTEM SHALL keep 5 tour stops on the start view (stations, Run, the result, the move, the full simulator) with
   no mention of a forwarding switch or a line count, and continue in the full simulator's tour as in v8.
2. WHEN the tour closes, THE SYSTEM SHALL put the start view back as it was, including a moved program.
## Requirement 6: Verification
1. THE SYSTEM SHALL have unit and property tests for requirements 2 to 4 and e2e checks for 2.4, 2.5, 3.4, the
   recording frame and axe (0 serious or critical) in seven languages.
