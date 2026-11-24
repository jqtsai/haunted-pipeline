// Built-in example programs (R12.1). Sources are bundled as raw strings by Vite.
import loopSum from './loop-sum.s?raw';
import arrayCopy from './array-copy.s?raw';
import loadUse from './load-use.s?raw';

export interface Example {
  id: string;
  title: string;
  description: string;
  source: string;
}

export const EXAMPLES: readonly Example[] = [
  { id: 'loop-sum', title: 'Loop sum (1 to 10)', description: 'A counting loop; shows branch and control ghosts.', source: loopSum },
  { id: 'array-copy', title: 'Array copy', description: 'Copies an array with lw and sw; shows a load-use ghost.', source: arrayCopy },
  { id: 'load-use', title: 'Load-use hazard demo', description: 'One load-use ghost and how to exorcise it by reordering.', source: loadUse },
];

/** Loaded on first visit (R12.7). */
export const DEFAULT_EXAMPLE_ID = 'loop-sum';

export function findExample(id: string): Example | undefined {
  return EXAMPLES.find((e) => e.id === id);
}
