// Field Notes color tokens: the single source for CSS properties and contrast tests (v7 R2).
// Warm paper, dark ink and one brick-red accent replace the old purple/orange theme.
// accessibility.md: text >= 4.5:1 and meaningful non-text UI >= 3:1.

export const TOKENS = {
  bg: '#f5f1e8', // warm page paper
  surface: '#fffdf8', // working surfaces
  surface2: '#e9e3d8', // quiet diagram and input fill
  text: '#18212a', // ink
  muted: '#555f66', // secondary ink
  accent: '#a82f24', // annotations, focus, selection, and the Run action
  onAccent: '#fffdf8', // text on the accent
  danger: '#941f30', // errors, always accompanied by text
  ok: '#1f653d', // success, always accompanied by text
  ghost: '#18212a', // retained compatibility token for tests and old selectors
  border: '#69716f', // controls and table rules
  stall: '#d5cec2', // stripe ink for stall cells
  flush: '#ddd4c7', // dashed flush inset
  highlight: '#f3d4ce', // selected source and hazard row
  current: '#d6e1e2', // current source line and cycle
  changed: '#eadcb8', // changed registers and bytes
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
  ['surface', 'text'], // v10: the Possessed band, light text on the dark band
  ['text', 'stall'], ['text', 'flush'], ['text', 'highlight'], ['text', 'current'], ['text', 'changed'],
  ['accent', 'changed'], ['accent', 'highlight'],
];

/** Borders, focus rings and ghost drawings against what they sit on. Must be >= 3:1. */
export const NON_TEXT_PAIRS: readonly [TokenName, TokenName][] = [
  ['border', 'surface'], ['border', 'bg'], ['border', 'surface2'],
  ['accent', 'bg'], ['accent', 'surface'], ['accent', 'surface2'],
  ['accent', 'stall'], ['accent', 'flush'], ['accent', 'highlight'], ['accent', 'current'],
  ['ghost', 'stall'], ['ghost', 'flush'], ['ghost', 'surface'],
  ['ok', 'surface2'], ['danger', 'surface2'],
  ['surface', 'text'], // v10: the ghost and the scribbles on the dark Possessed band
];

/** Writes the tokens as CSS custom properties (--bg, --surface, ...). */
export function applyTokens(root: HTMLElement): void {
  for (const [name, value] of Object.entries(TOKENS)) {
    root.style.setProperty(`--${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, value);
  }
}
