// Built-in example programs (R12.1). Sources are bundled as raw strings by Vite.
import loopSum from './loop-sum.s?raw';
import arrayCopy from './array-copy.s?raw';
import loadUse from './load-use.s?raw';
import fpAverage from './fp-average.s?raw';
import startLoop from './start-loop.s?raw';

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
  { id: 'fp-average', title: 'Average of doubles (floating point)', description: 'l.d, add.d, cvt.d.w and div.d; prints with syscall 3.', source: fpAverage },
];

/** Loaded on first visit (R12.7). */
export const DEFAULT_EXAMPLE_ID = 'loop-sum';

export function findExample(id: string): Example | undefined {
  return EXAMPLES.find((e) => e.id === id);
}

/** v8: the loop sum as 8 lines of real code, shown on the start page (no header comment, no directives). */
export const START_SOURCE: string = startLoop;
