# Implementation Plan: Haunted Pipeline v7 design

Conventions for every task:

- Work on local branch `v7-design`; do not push.
- One commit per numbered top-level task. Each implementation commit leaves `npm test` and `npm run build` green.
- Do not change `src/core`, the CLI, MCP server, or `power/`.
- Keep every v6 feature, order, disclosure rule, recording mode, keyboard path, and language.
- Non-English strings remain marked machine-translated.

## Tasks

- [ ] 1. Timeline hero and ghost character system
  - [ ] 1.1 Add one reusable hand-made SVG ghost with guide, stall, flush, load-use, and cache-miss poses.
  - [ ] 1.2 Render hazard poses in timeline cells without removing visible or accessible hazard text.
  - [ ] 1.3 Restyle the timeline as the dominant teaching diagram with equal cycle columns and internal scrolling.
  - _Requirements: 1_

- [ ] 2. Field Notes visual hierarchy
  - [ ] 2.1 Replace purple/orange tokens with the accessible paper, ink, neutral, and brick-red palette.
  - [ ] 2.2 Replace equal-weight cards and pill controls with section rules, spacing, square controls, and a real type scale.
  - [ ] 2.3 Keep Run as the only filled button; verify keyboard focus, reduced motion, 200% zoom, and 375 px reflow.
  - _Requirements: 2_

- [ ] 3. Focused controls and measured copy
  - [ ] 3.1 Reduce visible helper text to one short line per control group and move details to `?` disclosures or the tour.
  - [ ] 3.2 Add a reproducible first-screen word-count measurement and record v6 and v7 counts in `docs/acceptance.md`.
  - _Requirements: 3_

- [ ] 4. Seven-language microcopy
  - [ ] 4.1 Revise English wording with brief useful mischief while retaining all message keys and placeholders.
  - [ ] 4.2 Update Spanish, Japanese, Korean, Vietnamese, Simplified Chinese, and Traditional Chinese; retain machine-translation notices.
  - [ ] 4.3 Keep catalogue parity and accessible-name rules green.
  - _Requirements: 4_

- [ ] 5. Verification and handoff
  - [ ] 5.1 Update e2e layout, ghost-pose, recording, narrow-width, and axe language checks.
  - [ ] 5.2 Capture 1280 by 720 after Run, 375 px, and recording-mode screenshots in `docs/screenshots/`.
  - [ ] 5.3 Add the Field Notes selection to `docs/kiro-story.md`; update README screenshot references if present.
  - [ ] 5.4 Run `npm test`, `npm run build`, and the full e2e suite; record counts and remaining work.
  - _Requirements: 5_
