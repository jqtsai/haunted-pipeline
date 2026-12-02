# Tasks: Haunted Pipeline v10 rooms
Status: all tasks done and committed (`ad94069`). Rules of the round: no push, merge, branch switch, stash, reset, checkout or restore;
no change to `src/core`, the CLI, MCP, `power/` or the full simulator; tests with `--reporter=dot | tail -n 30`.
## Step 1
- [x] 1. Failing test for `planFix` (P10), then the fix: an offered move must keep the result.
- [x] 2. `src/ui/start/rooms.ts`: room sources, `evaluate`, `swapNeighbours`, `roomFromSearch`, reasons (P1 to P9).
- [x] 3. `tests/ui/start/rooms.property.test.ts`: every order of the movable lines of each room (P1 to P9).
- [x] 4. `src/ui/start/roomsCopy.ts`: texts in seven languages, same placeholders; test for the brief's exact sentences.
- [x] 5. `src/ui/start/roomsView.ts`: line cards with one radio per movable line, three tiles, state band, one fixed Move up / Move down pair, live region; unit tests for radios, buttons, focus and live region (revised after the first review; the first version had buttons on each card).
- [x] 6. `view.ts`: room 1 "Next room: two ghosts" (own class, filled look); `main.ts`: `?record=1&room=N`; CSS.
- [x] 7. `npx tsc --noEmit`, `npm test`, `npm run build`, `tests/e2e/v8.spec.ts --workers=2`.
- [x] 8. Screenshots `docs/screenshots/v10-*.png`: English and Traditional Chinese, 1280x720, 375 px and `?record=1`.
- [x] 9. Report and stop for approval of the screenshots.
## Step 2 (only after approval)
- [x] 10. e2e and axe for the rooms in seven languages; one tour stop.
- [x] 11. README and `docs/acceptance.md`.
## Known limits (not fixed; feature freeze)
- 1280 x 720, normal mode: the two-line footer is below the fold (up to 109 px of page scroll).
- 375 px: the list starts 600 to 740 px below the title (stacked tiles and band).
- `?record=1`: room text is 16 px, not 20 px.
- The five non-English rooms texts are machine-translated, not reviewed by native speakers.
