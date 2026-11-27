# Requirements: Haunted Pipeline v7 design

## Introduction

v7 applies the selected **Field Notes** direction from `docs/design/`: a warm teaching-workbench interface with dark ink, one red accent, square controls, a compact code slate, and a pipeline timeline that reads as the main teaching diagram. This redesign changes presentation and UI wording only. Every v6 feature, simulator behavior, page order, disclosure rule, recording mode, keyboard flow, language, and narrow layout remains available.

All steering rules apply. Changes are limited to `src/ui`, `index.html`, styles, assets, i18n wording, UI tests, and requested documentation/screenshots. `src/core`, the CLI, MCP server, and `power/` shall not change. Non-English wording remains marked machine-translated.

## Requirement 1: Timeline as the hero

1. WHEN a completed run has a pipeline trace, THE SYSTEM SHALL present the timeline as the dominant teaching diagram with clear instruction rows, equal-width cycle columns, and legible IF, ID, EX, MEM, and WB stages.
2. WHEN a hazard occupies a timeline cell, THE SYSTEM SHALL draw one consistent hand-made SVG ghost character in the pose for that hazard: stall, flush, load-use, or cache miss where applicable.
3. THE SYSTEM SHALL keep the text equivalents `stall`, `flush`, and the hazard kind in the cell or accessible name, so color and the ghost drawing are never the only cue.
4. WHEN a ghost is selected, THE SYSTEM SHALL retain the existing explanation, source-line navigation, keyboard operation, and reduced-motion behavior.
5. THE SYSTEM SHALL keep the v6 order: program and Run, result, timeline, ghosts, then cycle totals, time travel, registers, console, and closed-by-default sections.

## Requirement 2: Field Notes hierarchy

1. THE SYSTEM SHALL use the selected Field Notes direction: a warm light background, dark ink, and one red accent with defined jobs for the primary Run action, focus, current selection, and teaching annotations.
2. THE SYSTEM SHALL use spacing, type scale, and thin rules for hierarchy instead of equal-weight rounded cards.
3. THE SYSTEM SHALL use monospace type only for code, registers, addresses, console output, pipeline data, and key labels; prose and controls shall use the sans-serif stack.
4. THE SYSTEM SHALL make Run the only filled action button; all other actions shall be outlined or text actions.
5. THE SYSTEM SHALL preserve 24 by 24 CSS pixel targets, visible focus, 200% zoom reflow, keyboard order, and no page-level horizontal scrolling at 375 px.
6. IF both themes remain, THE SYSTEM SHALL keep both accessible. OTHERWISE the selected Field Notes theme may replace the previous theme.

## Requirement 3: Focused controls and measured copy

1. THE SYSTEM SHALL show at most one short helper line per visible control group.
2. WHEN an explanation needs more than one short line, THE SYSTEM SHALL place it behind a `?` disclosure or in the guided tour without removing the explanation.
3. THE SYSTEM SHALL keep labels and instructions as visible text rather than placeholders.
4. BEFORE and AFTER the redesign, THE SYSTEM SHALL measure visible words in the first 1280 by 720 screen for the default Loop sum example after Run and record the method and both counts in `docs/acceptance.md`.

## Requirement 4: Useful mischief in seven languages

1. THE SYSTEM SHALL keep all existing message keys while revising English UI wording to be shorter, lightly humorous, and paired with a useful next step where action is needed.
2. THE SYSTEM SHALL update the same wording in Spanish, Japanese, Korean, Vietnamese, Simplified Chinese, and Traditional Chinese with the same placeholders and meaning.
3. THE SYSTEM SHALL keep all six non-English catalogues and glossaries marked machine-translated.
4. THE SYSTEM SHALL keep `<html lang>` synchronized with the selected language and preserve labels whose accessible names begin with the visible text.

## Requirement 5: Verification and handoff

1. THE SYSTEM SHALL update e2e coverage for the new layout, ghost SVG poses, first-screen hierarchy, recording mode, and narrow layout.
2. axe SHALL report zero serious or critical violations in English, Spanish, Japanese, Korean, Vietnamese, Simplified Chinese, and Traditional Chinese for first load, after Run, the tour, a loaded challenge, and recording mode.
3. THE SYSTEM SHALL save README-ready screenshots under `docs/screenshots/` for 1280 by 720 after Run, 375 px, and recording mode.
4. `docs/kiro-story.md` SHALL record that Field Notes was selected over Night Shift and why.
5. `npm test`, `npm run build`, and `npm run e2e` SHALL pass. Work shall remain on local branch `v7-design` and shall not be pushed.
