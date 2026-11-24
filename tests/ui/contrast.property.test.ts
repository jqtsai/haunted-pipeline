// P20 (tasks.md 17.2): the contrast function matches known WCAG values, and every declared
// token pair meets AA: text >= 4.5:1, non-text >= 3:1. (R13.2)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { contrastRatio, relativeLuminance } from '../../src/ui/contrast';
import { NON_TEXT_PAIRS, TEXT_PAIRS, TOKENS } from '../../src/ui/tokens';

const hexColor = fc.integer({ min: 0, max: 0xffffff }).map((n) => `#${n.toString(16).padStart(6, '0')}`);

describe('P20: contrast', () => {
  it('matches known values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2); // the classic "just fails AA" grey
    expect(contrastRatio('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(relativeLuminance('#fff')).toBeCloseTo(1, 5);
    expect(relativeLuminance('#000')).toBe(0);
  });

  it('is symmetric and between 1 and 21 for any two colors', () => {
    fc.assert(fc.property(hexColor, hexColor, (a, b) => {
      const r = contrastRatio(a, b);
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(21);
      expect(contrastRatio(b, a)).toBeCloseTo(r, 10);
    }), { numRuns: 1000 });
  });

  it('every declared text pair is at least 4.5:1', () => {
    fc.assert(fc.property(fc.constantFrom(...TEXT_PAIRS), ([fg, bg]) => {
      expect(contrastRatio(TOKENS[fg], TOKENS[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }), { numRuns: TEXT_PAIRS.length * 4 });
    for (const [fg, bg] of TEXT_PAIRS) expect(contrastRatio(TOKENS[fg], TOKENS[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
  });

  it('every declared non-text pair is at least 3:1', () => {
    for (const [fg, bg] of NON_TEXT_PAIRS) expect(contrastRatio(TOKENS[fg], TOKENS[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(3);
  });

  it('every token is used in at least one declared pair', () => {
    const used = new Set([...TEXT_PAIRS, ...NON_TEXT_PAIRS].flat());
    expect(Object.keys(TOKENS).filter((t) => !used.has(t as never))).toEqual([]);
  });
});
