# Requirements: Haunted Pipeline v8 start view

## Introduction
A first-time user said: "I open it and I don't know what this is doing." v8 adds a short start view in front of the
full simulator. The full simulator (v7) stays exactly as it is. All steering rules apply. `src/core`, the CLI, the MCP
server and `power/` do not change. Non-English wording is marked machine-translated.

## Requirement 1: When the start view is shown
1. WHEN a visitor opens the page with no share link, no `?full=1` and no stored choice for the full simulator,
   THE SYSTEM SHALL show the start view.
2. WHEN the address has `?full=1` or a share link, or the stored choice is the full simulator, THE SYSTEM SHALL show the
   full simulator.
3. WHEN the address has `?start=1` (the "Back to the start page" link), THE SYSTEM SHALL show the start view, forget the
   stored choice and remove `start=1` from the address.
4. WHEN the visitor presses "Open the full simulator", THE SYSTEM SHALL open the full simulator with the start program
   in the editor and store that choice.

## Requirement 2: Before Run
1. THE SYSTEM SHALL show one sentence saying what the tool is, one plain line on the 5-step assembly line and ghosts,
   a diagram of IF, ID, EX, MEM and WB with one plain word under each, the loop-sum example as 8 lines of real code,
   and one Run button.
2. THE SYSTEM SHALL NOT show Assemble, Step, Reset, file tools, the forwarding switch, registers or empty panels.

## Requirement 3: After Run
1. THE SYSTEM SHALL say in one sentence how many loop passes ran, how many cycles they took and how many ghosts there were.
2. THE SYSTEM SHALL describe the 2 biggest ghost groups (by cycles lost) as plain sentences that name the lines, and
   highlight those lines in the code with a text tag (not colour alone).
3. THE SYSTEM SHALL show a small timeline of the first loop pass with the ghosts visible; at 375 px the timeline
   scrolls inside its own region to the first ghost.
4. THE SYSTEM SHALL offer one "Try this" button that turns forwarding off and shows how the ghost count and cycles
   change, then one line on what forwarding is.
5. Every number SHALL come from the real assembler, functional simulator and pipeline model.

## Requirement 4: Languages and accessibility
1. THE SYSTEM SHALL show the start view in all seven languages, using each language's glossary terms.
2. THE SYSTEM SHALL keep zero serious or critical axe violations on the start view in all seven languages, before Run,
   after Run, with forwarding off and with the tour open, and at 375 px with no page-level horizontal scroll.

## Requirement 5: Recording mode
1. WHEN the address has `?record=1`, THE SYSTEM SHALL show the start view at the fixed 1280 x 720 recording size,
   ignoring a stored choice and a share link, and one click on Run SHALL show the result, the ghosts and the timeline
   on the first screen.
2. WHEN the address has `?record=1&full=1`, THE SYSTEM SHALL show the v7 recording layout of the full simulator.

## Requirement 6: Guided tour
1. THE SYSTEM SHALL start the guided tour from the start view: the five steps, Run, the ghosts, Try this, and Open the
   full simulator.
2. WHEN the visitor chooses to continue on the last start step, THE SYSTEM SHALL open the full simulator and its tour.
3. The tour SHALL keep the existing rules: a non-modal dialog, Next, Back and Esc work, focus enters on open and returns
   to the "Take the tour" button on close, and the start view's state is put back on close.
