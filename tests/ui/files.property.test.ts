import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, validateFile } from '../../src/ui/files';
describe('validateFile', () => {
  it('accepts .s, .asm, .txt and extensionless names; rejects others', () => {
    for (const n of ['a.s', 'A.ASM', 'x.txt', 'prog']) expect(validateFile(n, 3, 'abc').ok).toBe(true);
    for (const n of ['a.png', 'b.exe', 'c.pdf']) expect(validateFile(n, 3, 'abc').ok).toBe(false);
  });
  it('size cap is 200 KB inclusive', () => {
    expect(validateFile('a.s', MAX_FILE_BYTES, 'x').ok).toBe(true);
    expect(validateFile('a.s', MAX_FILE_BYTES + 1, 'x').ok).toBe(false);
  });
  // F1: any text over the cap or containing NUL is rejected; any valid text under the cap is returned unchanged.
  it('F1: cap and NUL rule', () => {
    fc.assert(fc.property(fc.string({ maxLength: 500 }), (t) => {
      const r = validateFile('p.s', t.length, t);
      return t.includes('\u0000') ? !r.ok : r.ok && r.text === t;
    }));
    fc.assert(fc.property(fc.string({ maxLength: 50 }), fc.integer({ min: MAX_FILE_BYTES + 1, max: MAX_FILE_BYTES * 3 }), (t, size) => !validateFile('p.s', size, t).ok));
    fc.assert(fc.property(fc.string({ minLength: 1, maxLength: 5 }), fc.integer({ min: 1, max: 5 }), (t, k) => {
      const big = t.replace(/\u0000/g, 'a').repeat(Math.ceil((MAX_FILE_BYTES + k) / t.length));
      return !validateFile('p.s', big.length, big).ok;
    }), { numRuns: 20 });
  });
});
