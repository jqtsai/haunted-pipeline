# Implementation Plan: Haunted Pipeline v9 plain start view
Work stays uncommitted on branch `v8-start` until the owner approves it.
## Tasks
- [x] 1. Plain start view (Step 1, reviewed in three rounds)
  - 7-line example with captions, stations with plain words, ghost line, timeline in plain words with "in line" cells,
    the move with "moved" marks, count-based sentences, seven catalogues. Requirements 1 to 4.
- [x] 2. Fit at 1280 x 720 and scroll at narrow widths
  - Fixed table layout, `L4 add` row labels, shorter words (en "math", es "analizar", "datos"); scroll to the first
    ghost after Run and to the moved line after the move. Requirements 2.4, 2.5, 3.4.
- [x] 3. Tour stops for this page
  - start-line, start-run, start-ghosts, start-move, start-open; only setup `start-run`; v8 `setForwardingOff` and
    the forwarding setups removed from the view and `main.ts`. Requirement 5.
- [x] 4. Unit and property tests (design P1 to P4)
  - `tests/ui/start/plain.test.ts` (P1 to P3), `copy.test.ts` (P4), `view.test.ts`, `tour.test.ts`,
    `tests/ui/tour/steps.test.ts`.
- [x] 5. e2e (design P5)
  - `tests/e2e/v8.spec.ts`: every tick inside the viewport at 1280 x 720 (normal and recording, before and after the
    move, seven languages), no code line wraps, first ghost and moved line in view at 375, 800 and 1023 px, the
    recording frame, axe 0 serious or critical in seven languages.
- [ ] 6. Owner review, then commit.
## v8 assertions replaced
| v8 assertion | Why it no longer applies | Replaced by |
| --- | --- | --- |
| Title "See why your MIPS code makes the CPU wait." | New title | view.test: "See where your program makes the computer wait." |
| Stations show IF..WB as the bold word | Plain words lead, IF..WB are small type | view.test: words and `.start-code-name` checked separately |
| 8 code lines | 7-line example | view.test, e2e: count equals the lines of `START_SOURCE` |
| Sentence has "N cycles", "N ghosts", "N times" | No loop, plain words | view.test: lines, ideal ticks, "This program took N ticks", wasted ticks, all from `planFix` |
| The 2 biggest groups listed in `.start-groups` | One wait, named by one sentence | view.test: `.start-wait` names consumer and producer; ghost tag and arrow in the code |
| Group sentence explains ble = slt + beq | No pseudo-branch in the example | none on the page; `groupSentence` is still filled in seven languages (copy.test) |
| Timeline rows = first loop pass; stall/flush text; `.start-gn` numbers | Whole run, no loop, no flush | view.test: rows = instructions, headers = ticks + 1, "wait" + "ghost 1", plain words only |
| Try this turns forwarding off, compare sentence, focus on `#start-try` | No forwarding switch | view.test and e2e: the move, its two sentences, focus on `#start-fix`, Put it back |
| Glossary words for forwarding, stall, flush in the forwarding keys and timeline note | Those words are not on the page | copy.test: the ghost tag word is the glossary "ghost" (zh-TW 鬼) and appears in the ghost line, the timeline note and the count sentences |
| Tour: setForwardingOff setups, "Turn forwarding back on" after restore | No forwarding switch | tour.test: snapshot/restore of a moved page; steps.test: ids incl. `start-move`, no "forwarding" or "8 lines" |
| e2e: note fits, region does not overflow with forwarding on | Replaced by a stricter check | e2e: every tick inside region and viewport, 12 px minimum, no spill, before and after the move |
| e2e: recording with forwarding off fits the frame | No forwarding switch | e2e: recording after Run and after the move fits the frame |
| e2e: zh-TW title "看看你的 MIPS 程式為什麼讓 CPU 等待。" | New title | e2e: 「看看你的程式在哪裡白等」 |
