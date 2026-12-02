// Field Notes ghost drawings (v7 design R1).
// One hand-made character uses a few poses. The SVG is decorative: visible cell text and the
// enclosing control's accessible name still carry the hazard kind, so shape and colour are never
// the only cues (accessibility.md 1.4.1, 2.5.3).

import type { HazardKind } from '../core/pipeline';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag: string, attrs: Record<string, string>): SVGElement {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
}

/** The deliberately uneven outline shared by every pose, in a 32 by 36 drawing box. */
export const BODY = 'M5.5 31.5V16.4C5.5 8.4 9.7 3.5 16 3.5s10.5 4.9 10.5 12.9v15.1l-4.1-3.6-3.3 3.6-3.6-3.5-3.7 3.5-3.2-3.4-3.1 3.4Z';

export type GhostPose = 'guide' | 'stall' | 'flush' | 'load-use' | 'cache-miss' | 'possessed';
/** Old call sites may still name a pipeline kind; they map onto the five visual poses. */
export type SpriteKind = HazardKind | GhostPose | 'decorative' | 'miss';

export function ghostPose(kind: SpriteKind): GhostPose {
  switch (kind) {
    case 'load-use': return 'load-use';
    case 'control':
    case 'mispredict':
    case 'flush': return 'flush';
    case 'miss':
    case 'cache-miss': return 'cache-miss';
    case 'possessed': return 'possessed';
    case 'raw':
    case 'branch-data':
    case 'stall': return 'stall';
    default: return 'guide';
  }
}

function face(): SVGElement[] {
  return [
    svg('circle', { cx: '12', cy: '15', r: '1.45', class: 'ghost-eye' }),
    svg('circle', { cx: '20.5', cy: '15.3', r: '1.45', class: 'ghost-eye' }),
  ];
}

function poseMarks(pose: GhostPose): SVGElement[] {
  const common = face();
  switch (pose) {
    case 'stall':
      return [...common,
        svg('path', { d: 'M10.2 22.5h11.5M12.5 25.5h7', class: 'ghost-mark', fill: 'none' }),
        svg('path', { d: 'M5.8 11.2 3.3 9.7M26.2 10.6l2.5-1.8', class: 'ghost-scribble', fill: 'none' }),
      ];
    case 'flush':
      return [...common,
        svg('path', { d: 'M10.2 24.7c3.2-4.6 7.2-1.1 11-5.4M18.4 17.7l3.1 1.5-1.2 3.2', class: 'ghost-mark', fill: 'none' }),
        svg('path', { d: 'M4.4 24.2C2.2 22.8 2 19.8 3.1 18', class: 'ghost-scribble', fill: 'none' }),
      ];
    case 'load-use':
      return [...common,
        svg('path', { d: 'M16.2 19v7.2M12.9 23l3.3 3.5 3.3-3.5', class: 'ghost-mark', fill: 'none' }),
        svg('path', { d: 'M8.3 21.2v5.5h3', class: 'ghost-scribble', fill: 'none' }),
      ];
    case 'cache-miss':
      return [...common,
        svg('rect', { x: '10.2', y: '20.4', width: '4.2', height: '4.2', class: 'ghost-mark', fill: 'none' }),
        svg('rect', { x: '17.4', y: '20.4', width: '4.2', height: '4.2', class: 'ghost-mark', fill: 'none' }),
        svg('path', { d: 'M11 27.5h10', class: 'ghost-scribble', fill: 'none' }),
      ];
    case 'possessed':
      // v10: wide-open eyes, a jagged mouth, wisps over the head and rays around it. The band says "Possessed" in text too.
      return [
        svg('circle', { cx: '12', cy: '15', r: '2.3', class: 'ghost-eye' }),
        svg('circle', { cx: '20.5', cy: '15.3', r: '2.3', class: 'ghost-eye' }),
        svg('path', { d: 'M9.4 22.4l2.4 3 2.5-3 2.5 3 2.5-3 2.4 3', class: 'ghost-mark', fill: 'none' }),
        svg('path', { d: 'M11 3.2C9.6 1.6 10.6.2 12.2.2M21 3.2c1.4-1.6.4-3-1.2-3M3.6 9.4 6 11M28.4 9.4 26 11M2.2 16.5h3.2M29.8 16.5h-3.2', class: 'ghost-scribble', fill: 'none' }),
      ];
    case 'guide':
      return [...common, svg('path', { d: 'M11.5 22.2c2.8 1.8 6.2 1.8 9 0', class: 'ghost-mark', fill: 'none' })];
  }
}

export function ghostSprite(kind: SpriteKind): SVGElement {
  const pose = ghostPose(kind);
  const root = svg('svg', {
    viewBox: '0 0 32 36',
    class: `ghost-sprite ghost-pose-${pose}`,
    'data-ghost-pose': pose,
    'aria-hidden': 'true',
    focusable: 'false',
  });
  root.append(svg('path', { d: BODY, class: 'ghost-body' }), ...poseMarks(pose));
  return root;
}
