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
describe('start tour steps (v8 requirement 6, v9 requirement 5)', () => {
  it('has the six start-view steps with short captions and unique ids', async () => {
    const { START_TOUR_STEPS } = await import('../../../src/ui/tour/steps');
    expect(START_TOUR_STEPS.map((s) => s.id)).toEqual(['start-line', 'start-run', 'start-ghosts', 'start-move', 'start-rooms', 'start-open']);
    for (const s of START_TOUR_STEPS) expect(s.caption.length).toBeLessThanOrEqual(MAX_CAPTION);
    // v9: the plain page has no forwarding switch and its example is not 8 lines.
    for (const s of START_TOUR_STEPS) expect(`${s.title} ${s.caption}`, s.id).not.toMatch(/forwarding|8 lines/i);
    expect(new Set([...START_TOUR_STEPS, ...TOUR_STEPS].map((s) => s.id)).size).toBe(START_TOUR_STEPS.length + TOUR_STEPS.length);
  });
  it('the English start copy is the step text, and every language has short captions', async () => {
    const { START_TOUR_STEPS } = await import('../../../src/ui/tour/steps');
    const { START_COPY } = await import('../../../src/ui/start/copy');
    for (const s of START_TOUR_STEPS) {
      expect(START_COPY['en']![`tour.${s.id}.title` as never]).toBe(s.title);
      expect(START_COPY['en']![`tour.${s.id}.caption` as never]).toBe(s.caption);
      for (const [lang, c] of Object.entries(START_COPY)) {
        expect((c[`tour.${s.id}.caption` as never] as string).length, `${lang} ${s.id}`).toBeLessThanOrEqual(MAX_CAPTION);
      }
    }
  });
});
