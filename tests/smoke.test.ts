import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

describe('toolchain smoke test', () => {
  it('runs a unit test', () => {
    expect(1 + 1).toBe(2);
  });

  it('runs a fast-check property', () => {
    fc.assert(fc.property(fc.integer(), (n) => (n | 0) === n));
  });
});
