// P10 (tasks.md 8.4): sw then lw round-trips; sw then four lbu returns the little-endian bytes;
// lb sign-extends and lbu zero-extends every byte value 0..255. (R4.5, R4.6)
// The lb/lbu extension is defined in execute.ts (task 9); here it is checked on the raw byte that
// memory returns, using the same extension expressions execute.ts uses.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Memory } from '../../../src/core/cpu/memory';
import { Fault } from '../../../src/core/cpu/errors';
import { Registers } from '../../../src/core/cpu/registers';
import { HI, LO } from '../../../src/core/isa';

const int32 = fc.integer({ min: -0x80000000, max: 0x7fffffff });
const wordAddr = fc.integer({ min: 0, max: 0x3fffffff }).map((w) => (w * 4) >>> 0);
const anyAddr = fc.integer({ min: 0, max: 0xffffffff });

describe('P10: memory byte order and round trips', () => {
  it('sw then lw returns the stored word at any aligned address', () => {
    fc.assert(fc.property(wordAddr, int32, (a, v) => {
      const m = new Memory();
      m.writeWord(a, v);
      expect(m.readWord(a)).toBe(v);
    }), { numRuns: 2000 });
  });

  it('sw then four lbu reads give the little-endian bytes', () => {
    fc.assert(fc.property(wordAddr, int32, (a, v) => {
      const m = new Memory();
      m.writeWord(a, v);
      const u = v >>> 0;
      expect([0, 1, 2, 3].map((k) => m.readByte(a + k))).toEqual([u & 0xff, (u >>> 8) & 0xff, (u >>> 16) & 0xff, u >>> 24]);
    }), { numRuns: 2000 });
  });

  it('four sb writes then lw assemble the word little-endian', () => {
    fc.assert(fc.property(wordAddr, fc.array(fc.integer({ min: 0, max: 255 }), { minLength: 4, maxLength: 4 }), (a, bs) => {
      const m = new Memory();
      bs.forEach((b, k) => m.writeByte(a + k, b));
      expect(m.readWord(a) >>> 0).toBe((bs[0]! | (bs[1]! << 8) | (bs[2]! << 16) | (bs[3]! << 24)) >>> 0);
    }), { numRuns: 2000 });
  });

  it('a byte store changes exactly one byte', () => {
    fc.assert(fc.property(wordAddr, int32, fc.integer({ min: 0, max: 3 }), fc.integer({ min: 0, max: 255 }), (a, v, k, b) => {
      const m = new Memory();
      m.writeWord(a, v);
      const before = [0, 1, 2, 3].map((i) => m.readByte(a + i));
      m.writeByte(a + k, b);
      const after = [0, 1, 2, 3].map((i) => m.readByte(a + i));
      before[k] = b;
      expect(after).toEqual(before);
    }), { numRuns: 1000 });
  });

  it('lb sign-extends and lbu zero-extends every byte value', () => {
    const m = new Memory();
    for (let b = 0; b <= 255; b++) {
      m.writeByte(0x10010000 + b, b);
      const raw = m.readByte(0x10010000 + b);
      expect(raw).toBe(b); // lbu
      expect((raw << 24) >> 24).toBe(b < 128 ? b : b - 256); // lb
    }
  });

  it('unaligned word access raises an alignment fault and does not write', () => {
    fc.assert(fc.property(anyAddr.filter((a) => a % 4 !== 0), int32, (a, v) => {
      const m = new Memory();
      expect(() => m.writeWord(a, v)).toThrow(Fault);
      expect(() => m.readWord(a)).toThrow(Fault);
      expect(m.entries()).toEqual([]);
    }), { numRuns: 500 });
  });

  it('unwritten memory reads as 0, including high addresses', () => {
    const m = new Memory();
    expect(m.readWord(0xfffffffc)).toBe(0);
    m.writeWord(0xfffffffc, -1);
    expect(m.readWord(0xfffffffc)).toBe(-1);
    expect(m.readByte(0xffffffff)).toBe(255);
  });
});

describe('registers', () => {
  it('ignores writes to $zero and wraps values to int32', () => {
    const r = new Registers();
    r.set(0, 5);
    r.set(8, 0xffffffff);
    r.set(HI, 7);
    r.set(LO, -2);
    expect([r.get(0), r.get(8), r.hi, r.lo]).toEqual([0, -1, 7, -2]);
  });

  it('starts with MARS $sp and $gp', () => {
    const r = Registers.initial(0x00400000);
    expect([r.get(29) >>> 0, r.get(28) >>> 0, r.pc]).toEqual([0x7fffeffc, 0x10008000, 0x00400000]);
  });
});
