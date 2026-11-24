// Exorcism summary text (R10.4). Pure, no DOM.
import { describe, expect, it } from 'vitest';
import { simulatePipeline } from '../../src/core/pipeline';
import { exorcismSummary } from '../../src/ui/totals';
import { runSource } from '../helpers/run';

const both = (src: string) => {
  const t = runSource(src).trace;
  return [simulatePipeline(t, { forwarding: true, branchResolution: 'ID' }), simulatePipeline(t, { forwarding: false, branchResolution: 'ID' })] as const;
};

describe('exorcismSummary', () => {
  it('reports ghosts removed and cycles saved, in the tense of the current setting', () => {
    const [on, off] = both('addiu $t0, $zero, 1\naddu $t1, $t0, $t0\naddu $t2, $t1, $t1');
    expect(exorcismSummary(on, off, true)).toBe('Forwarding exorcised 2 ghosts and saved 4 cycles.');
    expect(exorcismSummary(on, off, false)).toBe('Turn forwarding on to exorcise 2 ghosts and save 4 cycles.');
  });

  it('says when forwarding makes no difference', () => {
    const [on, off] = both('addiu $t0, $zero, 1\nnop\nnop\naddu $t1, $t0, $t0');
    expect(exorcismSummary(on, off, true)).toBe('Forwarding makes no difference for this program.');
  });

  it('uses singular forms', () => {
    const [on, off] = both('addiu $t0, $zero, 1\nnop\naddu $t1, $t0, $t0');
    expect(exorcismSummary(on, off, true)).toBe('Forwarding exorcised 1 ghost and saved 1 cycle.');
  });
});
