# Implementation Plan: Haunted Pipeline v6, first look
Conventions for every task:
- One commit per top-level task, on local `main`. Each leaves `npm test` and `npm run build` green. **Do not push**; the owner reviews first.
- The owner's `tech.md` says heavy runs belong on GitHub; because pushing is not allowed this round, the e2e suite runs locally with `--workers=1`, and the full suite once at the end.
- Commit messages and docs are in English. Non-English strings are machine-translated and say so.
## Tasks
- [x] 0. Spec, clean-up and baseline
  - Delete the three Finder copies in the v5 spec; write this spec; `scripts/measure-page.mjs`; record the v5 page height. _Requirements: 0, 2.6_
- [ ] 1. Ghosts first
  - [ ] 1.1 Reorder `index.html` and the grid; cap the editor height.
  - [ ] 1.2 `resultCard.ts`, the card in the controls panel, scroll after a user run, "See why"; property V6-4, V6-5.
  - _Requirements: 1_
- [ ] 2. Simple by default
  - [ ] 2.1 `disclosure.ts`, `usesFp.ts`; properties V6-1 to V6-3.
  - [ ] 2.2 `<details>` for five panels; "Advanced settings"; tour opens the target.
  - [ ] 2.3 Measure the page height and write both numbers into `docs/acceptance.md`.
  - _Requirements: 2_
- [ ] 3. Friendly errors and empty states
  - [ ] 3.1 `friendly.ts`, errors list, status line; property V6-6.
  - [ ] 3.2 Empty states.
  - [ ] 3.3 Strings in seven languages, marked machine-translated.
  - _Requirements: 3_
- [ ] 4. Recording mode
  - _Requirements: 4_
- [ ] 5. Tests, tour, README and checkpoint
  - [ ] 5.1 Update the e2e specs; add the viewport test (V6-9) and the order test (V6-8).
  - [ ] 5.2 Tour text and order; README screenshots.
  - [ ] 5.3 Full `npm test`, build, e2e, axe per language; acceptance.md entry.
  - _Requirements: 5_
