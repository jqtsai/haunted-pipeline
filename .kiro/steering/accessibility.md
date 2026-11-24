---
inclusion: always
---
# Accessibility rules (WCAG 2.2 AA)

Accessibility beats decoration (see `product.md`). Every UI change keeps these rules. The e2e suite (`npm run e2e`, `tests/e2e/`) checks them with axe: zero serious or critical violations on first load, after Run, with the tour open and with a challenge loaded.

## Perceivable
- Text contrast at least 4.5:1, non-text UI (borders, focus rings, icons that carry meaning) at least 3:1 (1.4.3, 1.4.11). Colours come from `src/ui/tokens.ts`; the contrast property test must stay green.
- Never use colour alone. Hazard kinds have a text badge (RAW, LOAD, BRANCH, FLUSH); stall and flush cells say "stall" and "flush" (1.4.1).
- Text can be resized to 200% and the page reflows at 1280 px wide with no page-level horizontal scroll. Wide content (timeline, memory) scrolls inside its own region (1.4.4, 1.4.10).
- Timeline cycle columns have equal width. Long labels wrap or move to a tooltip plus the accessible name; they never widen a column.
- Decorative graphics (ghost sprites, header art, arrows) are `aria-hidden`. A graphic that carries meaning has a text equivalent.
- The accessible name of a control starts with its visible text (2.5.3). A ghost button named "stall, Data hazard: ..." is fine; a name that does not contain the visible label is not.

## Operable
- Everything works with the keyboard alone: no keyboard trap, visible focus, logical order (2.1.1, 2.1.2, 2.4.3, 2.4.7). Skip links come first.
- Single-key shortcuts are not used; shortcuts use Alt or function keys (2.1.4).
- Respect `prefers-reduced-motion: reduce`: no animation, no smooth scrolling. No autoplay audio or video, and no flashing (2.2.2, 2.3.1).
- Touch targets are at least 24 by 24 CSS px (2.5.8).
- The guided tour is a non-modal dialog: Next, Back and Esc work, focus enters on open and returns to the "Take the tour" button on close.

## Understandable
- `<html lang>` matches the UI language (`en` or `zh-Hant`) and changes with the language switch (3.1.1).
- Errors say what is wrong and where (line and column). Status and error changes are announced in the live regions (`role="status"` polite, `role="alert"` assertive) (3.3.1, 4.1.3).
- Labels and instructions are visible text, not placeholders.

## Robust
- Landmarks: one `banner`, one `main`, one `contentinfo`. One `h1`, then an `h2` per panel, no skipped heading levels. Every panel section has an accessible name.
- The timeline is a table with a caption, `scope` on column and row headers, and cell text that includes the stage and any forwarding path.
- Use native elements first (button, label, select, table). Add ARIA only where no native element fits, and keep it valid.

## Workflow
- A change that adds UI adds or updates an e2e check when it adds a new state (new panel, dialog, or language).
- Do not silence an axe rule to get green. Fix the markup, or record the gap in `docs/acceptance.md`.
