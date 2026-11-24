// Color tokens: the single source for the CSS custom properties (applied at startup) and for
// the contrast test (P20). product.md: dark background, pumpkin-orange accents, small ghost
// sprites; the theme must never reduce contrast. R13.2: text >= 4.5:1, non-text >= 3:1.

export const TOKENS = {
  bg: '#12091a', // page background
  surface: '#1c1028', // panels
  surface2: '#2a1a3a', // table headers, inputs
  text: '#f3ecf9', // body text
  muted: '#c9bad9', // secondary text
  accent: '#ff8a1f', // pumpkin: headings, focus ring, primary button
  onAccent: '#1a0d00', // text on the accent color
  danger: '#ff9aa8', // errors (always with an icon and text)
  ok: '#8be3a0', // success status
  ghost: '#e8e4ff', // ghost sprites
  border: '#8f7ca8', // control and table borders
  stall: '#4a2468', // stall cells
  flush: '#5c1f33', // flush cells
  highlight: '#3b2a12', // editor lines of a selected hazard
  current: '#16384a', // editor line of the next instruction
  changed: '#3a2a10', // changed registers and bytes
} as const;

export type TokenName = keyof typeof TOKENS;

/** Every text color on every background it is used on. Must be >= 4.5:1. */
export const TEXT_PAIRS: readonly [TokenName, TokenName][] = [
  ['text', 'bg'], ['text', 'surface'], ['text', 'surface2'],
  ['muted', 'bg'], ['muted', 'surface'], ['muted', 'surface2'],
  ['accent', 'bg'], ['accent', 'surface'], ['accent', 'surface2'],
  ['danger', 'bg'], ['danger', 'surface'], ['danger', 'surface2'], ['ok', 'surface'], ['ok', 'bg'],
  ['muted', 'current'], ['muted', 'highlight'],
  ['onAccent', 'accent'],
  ['text', 'stall'], ['text', 'flush'], ['text', 'highlight'], ['text', 'current'], ['text', 'changed'],
  ['accent', 'changed'],
  // v2: the "x9" count and challenge text on a selected (highlighted) list row
  ['accent', 'highlight'],
];

/** Borders, focus rings and ghost sprites against what they sit on. Must be >= 3:1. */
export const NON_TEXT_PAIRS: readonly [TokenName, TokenName][] = [
  ['border', 'surface'], ['border', 'bg'], ['border', 'surface2'],
  ['accent', 'bg'], ['accent', 'surface'], ['accent', 'surface2'],
  // focus ring and selected-row outline on colored cells and lines
  ['accent', 'stall'], ['accent', 'flush'], ['accent', 'highlight'], ['accent', 'current'],
  ['ghost', 'stall'], ['ghost', 'flush'], ['ghost', 'surface'],
  ['ok', 'surface2'], ['danger', 'surface2'], // status line edge marks
];

/** Writes the tokens as CSS custom properties (--bg, --surface, ...). */
export function applyTokens(root: HTMLElement): void {
  for (const [name, value] of Object.entries(TOKENS)) {
    root.style.setProperty(`--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value);
  }
}
