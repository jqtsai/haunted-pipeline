# Design: Haunted Pipeline v7, Field Notes

Only UI presentation, UI wording, tests, and requested documentation change. Simulator and tool behavior remain untouched.

## 1. Selected direction

`docs/design/direction-a-field-notes-*.png` is the visual reference. The implementation uses:

- warm paper background and white working surfaces;
- charcoal text and code slate;
- one brick-red accent for Run, focus, selection, and annotations;
- square corners, thin rules, restrained shadows, and no gradients or glass effects;
- sans-serif prose, monospace code and machine state;
- a small hand-drawn ghost as the only playful motif.

The interface keeps the current two-column first row and DOM order. At 960 px and below it becomes one column without reordering. The timeline spans the page and visually outweighs the remaining sections.

## 2. Module and file map

| Requirement | Files |
|---|---|
| R1 | `src/ui/ghosts.ts`, `src/ui/timeline.ts`, `src/ui/cachePanel.ts`, `src/ui/theme.css`, `index.html` |
| R2 | `src/ui/tokens.ts`, `src/ui/theme.css`, `index.html`, UI modules that assign button classes |
| R3 | `src/ui/controls.ts`, panel modules, tour wording, `scripts/measure-first-screen.mjs`, `docs/acceptance.md` |
| R4 | seven `src/ui/i18n/langs/*.ts` catalogues and six `docs/i18n/*.md` glossaries |
| R5 | `tests/e2e/*.spec.ts`, UI unit tests, `docs/screenshots/`, `docs/kiro-story.md`, README if screenshot references change |

## 3. Hand-made ghost system

`ghostSprite(pose)` remains the single SVG factory. `pose` is one of `guide`, `stall`, `flush`, `load-use`, or `cache-miss`. Every pose uses the same body silhouette, uneven ink outline, two eyes, and a small red annotation mark. Pose differences come from the body tilt and mark: waiting lines for stall, a swept tail for flush, a downward arrow for load-use, and a block pattern for cache miss.

Timeline hazard buttons continue to expose visible text (`stall` or `flush`) and an accessible name that starts with that visible label. The SVG is decorative and `aria-hidden`. Hazard explanations remain in the ghost list. Cache misses use the same asset in the cache miss list, not in the CPU pipeline unless a cache event is rendered there.

## 4. Page hierarchy

The header becomes a thin masthead. The editor and controls lose their containing card appearance and use headings, whitespace, and a code-slate edge. The result becomes a ruled strip directly below Run. The timeline begins after a strong horizontal rule and gets the largest heading and vertical budget. Ghosts, totals, time travel, registers, and console use section rules; only regions that need containment, such as code, output, tables, and dialogs, retain borders.

Run is the only `.primary` filled button. Active switches use an outline and a small red indicator rather than a filled pill. Secondary buttons are square outlined controls. Links appear as underlined text actions.

## 5. Timeline diagram

The HTML table remains for accessibility and equal cycle widths. Styling changes it into a timing diagram:

- the instruction column is sticky with a paper background;
- cycle headings form clear vertical columns;
- stage cells use ink type and a quiet neutral fill;
- forwarding paths remain text below the stage;
- stall cells use a stripe pattern plus `stall` and the stall ghost;
- flush cells use a dashed inset plus `flush` and the flush ghost;
- selected rows use red top and bottom rules;
- wide timelines scroll inside `.timeline-wrap` only.

## 6. Copy and explanation disclosure

Existing message keys are retained. Long always-visible model descriptions become one short line. Existing `Advanced settings`, closed sections, and the tour carry the detailed explanations. Where a detailed visible explanation has no existing home, a native `<details class="help-disclosure"><summary aria-label="…">?</summary>…</details>` is used. The summary has a visible `?`, a descriptive accessible label, a 24 px target, and keyboard-native behavior.

A Playwright measurement script sets 1280 by 720, runs the default example, gathers visible rendered text intersecting the viewport, removes duplicated descendant text, and counts Unicode word-like tokens. `docs/acceptance.md` records the v6 baseline and v7 result with the same script and state.

## 7. Responsive and recording behavior

At 375 px the masthead simplifies, program and Run remain first, and the timeline becomes an internally scrolling diagram. Touch targets remain at least 24 px. Recording mode keeps its fixed 1280 by 720 canvas and hidden utility controls, but uses the Field Notes theme and keeps Run, result, timeline, ghost character, and tour visible.

## 8. Verification

Unit tests cover ghost pose SVG structure and translation catalogue parity. E2e tests assert the v6 order, first-screen visibility, only one filled primary action, timeline SVG poses, 375 px page width, recording mode, and screenshot states. The axe language matrix checks all seven languages. Final screenshots are produced from the production build with reduced motion and a deterministic completed Loop sum run.
