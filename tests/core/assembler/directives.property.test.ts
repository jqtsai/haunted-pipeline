// P3 (design.md §9): `.word` data is stored little-endian; `.asciiz` occupies length + 1
// bytes ending in 0; `.align n` leaves the next address a multiple of 2^n. (R1.10)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { assemble, DATA_BASE, type Program } from '../../../src/core/assembler';

function ok(src: string): Program {
  const r = assemble(src);
  if (!r.ok) throw new Error(`${src}\n${JSON.stringify(r.errors)}`);
  return r.program;
}

const leBytes = (v: number) => {
  const u = v >>> 0;
  return [u & 0xff, (u >>> 8) & 0xff, (u >>> 16) & 0xff, u >>> 24];
};

/** Printable ASCII without the quote and backslash, so the literal needs no escaping. */
const plainChar = fc.integer({ min: 0x20, max: 0x7e })
  .filter((c) => c !== 0x22 && c !== 0x5c)
  .map((c) => String.fromCharCode(c));
const plainString = fc.array(plainChar, { maxLength: 40 }).map((cs) => cs.join(''));

describe('P3: data layout', () => {
  it('.word stores any int32 or uint32 list little-endian', () => {
    const word = fc.oneof(fc.integer({ min: -0x80000000, max: 0x7fffffff }), fc.integer({ min: 0, max: 0xffffffff }));
    fc.assert(
      fc.property(fc.array(word, { minLength: 1, maxLength: 30 }), fc.boolean(), (values, hex) => {
        const lit = (v: number) => (hex && v >= 0 ? `0x${v.toString(16)}` : `${v}`);
        const p = ok(`.data\nw: .word ${values.map(lit).join(', ')}`);
        expect([...p.data.bytes]).toEqual(values.flatMap(leBytes));
      }),
      { numRuns: 300 },
    );
  });

  it('.asciiz occupies length + 1 bytes ending in 0 and preserves the characters', () => {
    fc.assert(
      fc.property(plainString, (s) => {
        const p = ok(`.data\ns: .asciiz "${s}"\nafter: .byte 1`);
        expect(p.labels.get('after')! - p.labels.get('s')!).toBe(s.length + 1);
        const b = [...p.data.bytes];
        expect(b[s.length]).toBe(0);
        expect(String.fromCharCode(...b.slice(0, s.length))).toBe(s);
      }),
      { numRuns: 300 },
    );
  });

  it('.align n makes the next address a multiple of 2^n after any prefix of bytes', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 64 }), fc.integer({ min: 1, max: 3 }), (prefix, n) => {
        const pre = prefix > 0 ? `.space ${prefix}\n` : '';
        const p = ok(`.data\n${pre}.align ${n}\nx: .byte 1`);
        const addr = p.labels.get('x')!;
        expect(addr % 2 ** n).toBe(0);
        // Padding is minimal: never a full extra unit.
        expect(addr - (DATA_BASE + prefix)).toBeLessThan(2 ** n);
        expect(addr).toBeGreaterThanOrEqual(DATA_BASE + prefix);
      }),
      { numRuns: 300 },
    );
  });

  it('.word is always 4-aligned after any mix of bytes and strings', () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(plainString.map((s) => `.asciiz "${s}"`), fc.integer({ min: 0, max: 255 }).map((b) => `.byte ${b}`)), { maxLength: 8 }), (lines) => {
        const p = ok(`.data\n${lines.join('\n')}\nw: .word 7`);
        expect(p.labels.get('w')! % 4).toBe(0);
      }),
      { numRuns: 200 },
    );
  });
});
