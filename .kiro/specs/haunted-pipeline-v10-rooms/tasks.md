# Tasks: Haunted Pipeline v10 rooms
Rules for the round: no commit, push, merge, branch switch, stash, reset, checkout or restore; keep all uncommitted work;
no change to `src/core`, the CLI, MCP, `power/` or the full simulator; tests with `--reporter=dot | tail -n 30`.
## Step 1
- [ ] 1. Failing test for `planFix` (P10), then the fix: an offered move must keep the result.
- [ ] 2. `src/ui/start/rooms.ts`: room sources, `evaluate`, `swapNeighbours`, `roomFromSearch`, reasons (P1 to P9).
- [ ] 3. `tests/ui/start/rooms.property.test.ts`: every order of the movable lines of each room (P1 to P9).
- [ ] 4. `src/ui/start/roomsCopy.ts`: texts in seven languages, same placeholders; test for the brief's exact sentences.
- [ ] 5. `src/ui/start/roomsView.ts`: line cards, status region, buttons, focus; unit tests for buttons, focus and live region.
- [ ] 6. `view.ts`: room 1 "Next room: two ghosts" (own class, filled look); `main.ts`: `?record=1&room=N`; CSS.
- [ ] 7. `npx tsc --noEmit`, `npm test`, `npm run build`, `tests/e2e/v8.spec.ts --workers=2`.
- [ ] 8. Screenshots `docs/screenshots/v10-*.png`: English and Traditional Chinese, 1280x720, 375 px and `?record=1`.
- [ ] 9. Report and stop for approval of the screenshots.
## Step 2 (only after approval)
- [x] 10. e2e and axe for the rooms in seven languages; one tour stop.
- [x] 11. README and `docs/acceptance.md`.
