import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_CAPTION, nextIndex, prevIndex, TOUR_STEPS } from '../../../src/ui/tour/steps';
describe('tour steps', () => {
  it('has 11 steps (v4 R9.1 adds time travel, predictor, floating point, cache) with short captions and unique ids', () => {
    expect(TOUR_STEPS.map((s) => s.id)).toEqual(['program', 'run', 'ghost', 'forwarding', 'timetravel', 'predictor', 'fp', 'cache', 'coach', 'challenge', 'share']);
    expect(new Set(TOUR_STEPS.map((s) => s.id)).size).toBe(TOUR_STEPS.length);
    for (const s of TOUR_STEPS) expect(s.caption.length).toBeLessThanOrEqual(MAX_CAPTION);
  });
  // T1: for any sequence of Next and Back the index stays within 0..N-1.
  it('T1 / V4-31: index stays in range for any Next/Back sequence (11 steps and any other count)', () => {
    fc.assert(fc.property(fc.array(fc.boolean(), { maxLength: 200 }), fc.integer({ min: 1, max: 12 }), (moves, n) => {
      let i = 0;
      for (const next of moves) {
        i = next ? nextIndex(i, n) : prevIndex(i);
        if (i < 0 || i > n - 1) return false;
      }
      return true;
    }));
  });
});
