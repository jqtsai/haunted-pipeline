// Ghost sprites (design.md §7). Each hazard kind has its own shape, so kinds never depend on
// color alone (R13.3). Sprites are decorative (aria-hidden); the button or list entry that
// holds a sprite carries the hazard sentence as its accessible name (R13.7).

import type { HazardKind } from '../core/pipeline';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/** Ghost body with a wavy hem, in a 24x24 box. */
export const BODY = 'M12 2c-4.4 0-8 3.6-8 8v12l2.7-2 2.6 2 2.7-2 2.7 2 2.6-2 2.7 2V10c0-4.4-3.6-8-8-8z';

/** Marks that tell the kinds apart by shape: eyes only, a box, an arrow, a slash. */
/** v4: a cache-miss ghost has a hollow circle (an empty slot) for a mouth. */
export type SpriteKind = HazardKind | 'decorative' | 'miss';
function mark(kind: SpriteKind): SVGElement[] {
  const eyes = [svg('circle', { cx: '9', cy: '10', r: '1.6', class: 'mark' }), svg('circle', { cx: '15', cy: '10', r: '1.6', class: 'mark' })];
  switch (kind) {
    case 'raw':
    case 'decorative':
      return eyes;
    case 'load-use':
      return [...eyes, svg('rect', { x: '8.5', y: '13', width: '7', height: '5', class: 'mark' })];
    case 'branch-data':
      return [...eyes, svg('path', { d: 'M8 16h6l-2-2.5M14 16l-2 2.5', class: 'mark', fill: 'none', 'stroke-width': '1.6' })];
    case 'control':
      return [...eyes, svg('path', { d: 'M7 19L17 13', class: 'mark', fill: 'none', 'stroke-width': '2' })];
    case 'mispredict':
      // a zigzag: the guess went the wrong way
      return [...eyes, svg('path', { d: 'M7 17l3-3 2 2 3-3 2 2', class: 'mark', fill: 'none', 'stroke-width': '1.6' })];
    case 'miss':
      return [...eyes, svg('circle', { cx: '12', cy: '15.5', r: '2.4', class: 'mark', fill: 'none', 'stroke-width': '1.6' })];
    default:
      return eyes;
  }
}

export function ghostSprite(kind: SpriteKind): SVGElement {
  const root = svg('svg', { viewBox: '0 0 24 24', class: 'ghost-sprite', 'aria-hidden': 'true', focusable: 'false' });
  root.append(svg('path', { d: BODY, class: 'body' }), ...mark(kind));
  return root;
}
