// P23, assembler level (design.md §9; tasks.md 5.3): for any data-segment address in the
// 64 KB area 0x10010000..0x1001ffff, the emitted hi and lo satisfy
// (hi << 16) + signExtend16(lo) = address, with the +1 adjustment applied exactly when
// bit 15 of the address is set. (R1.7a)
//
// The execution-level half of P23 (lw/sw actually reaching the address) is task 9.6.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { splitSigned, splitUnsigned } from '../../../src/core/assembler/pseudo';

const dataAddress = fc.integer({ min: 0x10010000, max: 0x1001ffff });

describe('P23 (assembler level): hi/lo split for label loads and stores', () => {
  it('reconstructs every address in the 64 KB data area', () => {
    fc.assert(
      fc.property(dataAddress, (addr) => {
        const { hi, lo } = splitSigned(addr);
        expect(lo).toBeGreaterThanOrEqual(-32768);
        expect(lo).toBeLessThanOrEqual(32767);
        expect(hi).toBeGreaterThanOrEqual(0);
        expect(hi).toBeLessThanOrEqual(0xffff);
        expect(((hi << 16) + lo) >>> 0).toBe(addr);
        const adjusted = hi !== addr >>> 16;
        expect(adjusted).toBe((addr & 0x8000) !== 0);
        if (adjusted) expect(hi).toBe((addr >>> 16) + 1);
      }),
      { numRuns: 2000 },
    );
  });

  it('also holds for any 32-bit address, modulo 2^32', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 0xffffffff }), (addr) => {
        const { hi, lo } = splitSigned(addr);
        expect(((hi << 16) + lo) >>> 0).toBe(addr);
      }),
      { numRuns: 2000 },
    );
  });

  it('the la/li split (lui + ori) reconstructs any 32-bit value without adjustment', () => {
    fc.assert(
      fc.property(fc.integer({ min: -0x80000000, max: 0xffffffff }), (v) => {
        const { hi, lo } = splitUnsigned(v);
        expect(((hi << 16) | lo) >>> 0).toBe(v >>> 0);
      }),
      { numRuns: 2000 },
    );
  });
});
