// P1 (design.md §9): the assembler never throws, and every error has
// 1 <= line <= number of source lines and column >= 1, for any string. (R3.1, R3.4)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { assemble } from '../../../src/core/assembler';
import { splitLines } from '../../../src/core/assembler/lexer';

/** Fragments that look like MIPS so the generator reaches deep parser paths, not just the lexer. */
const fragment = fc.constantFrom(
  'add', 'addi', 'lw', 'sw', 'beq', 'blt', 'li', 'la', 'div', 'rem', 'mul', 'jal', 'jr', 'syscall', 'nop',
  '.data', '.text', '.word', '.byte', '.asciiz', '.ascii', '.space', '.align', '.globl',
  '$t0', '$t1', '$zero', '$sp', '$31', '$32', '$t10', '$', 'main', 'loop', 'main:', 'x:',
  ',', '(', ')', ':', '#', '"', "'", '\\', '"hi\\n"', "'a'", '0', '-1', '0x7fff', '0x8000', '0xffffffff',
  '99999999999999999999', '4($sp)', 'arr($t1)', '\n', '\r\n', '\t', ' ', '👻', '\u0000',
);

const mipsLike = fc.array(fragment, { maxLength: 60 }).map((parts) => parts.join(' '));

function checkResult(source: string): void {
  const result = assemble(source);
  const lineCount = splitLines(source).length;
  if (result.ok) {
    expect(result.program.sourceLines).toHaveLength(lineCount);
    return;
  }
  expect(result.errors.length).toBeGreaterThan(0);
  expect(result.errors.length).toBeLessThanOrEqual(50);
  for (const e of result.errors) {
    expect(Number.isInteger(e.line)).toBe(true);
    expect(e.line).toBeGreaterThanOrEqual(1);
    expect(e.line).toBeLessThanOrEqual(lineCount);
    expect(e.column).toBeGreaterThanOrEqual(1);
    expect(e.message.length).toBeGreaterThan(0);
  }
  for (let i = 1; i < result.errors.length; i++) {
    const a = result.errors[i - 1]!;
    const b = result.errors[i]!;
    expect(a.line < b.line || (a.line === b.line && a.column <= b.column)).toBe(true);
  }
}

describe('P1: assemble never throws', () => {
  it('for arbitrary strings', () => {
    fc.assert(fc.property(fc.string({ maxLength: 300 }), checkResult), { numRuns: 500 });
  });

  it('for arbitrary full-Unicode strings', () => {
    fc.assert(fc.property(fc.string({ unit: 'binary', maxLength: 300 }), checkResult), { numRuns: 300 });
  });

  it('for MIPS-like token soup', () => {
    fc.assert(fc.property(mipsLike, checkResult), { numRuns: 1000 });
  });

  it('for very long lines and many lines', () => {
    fc.assert(
      fc.property(fc.constantFrom('a', '$t0,', '"', '9', '(', '👻'), fc.integer({ min: 1000, max: 20000 }), (unit, n) => {
        checkResult(unit.repeat(n));
      }),
      { numRuns: 20 },
    );
    checkResult('bad\n'.repeat(500));
  });

  it('caps the error list at 50 in source order', () => {
    const r = assemble('add $t99\n'.repeat(200));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors).toHaveLength(50);
      expect(r.errors[49]!.line).toBe(50);
    }
  });
});
