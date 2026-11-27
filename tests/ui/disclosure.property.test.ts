// v6 R2: V6-1 and V6-2 (disclosures), V6-3 (floating-point detection).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { DisclosureState, disclosureOpen } from '../../src/ui/disclosure';
import { usesFloatingPoint } from '../../src/ui/usesFp';
import { EXAMPLES } from '../../src/examples';
import { arbProgram } from '../helpers/arbProgram';
import { assembleOk } from '../helpers/run';
describe('V6-1 disclosureOpen', () => {
  it('with no choice it is open exactly when it matters; a choice wins over matters', () => {
    fc.assert(fc.property(fc.boolean(), fc.option(fc.boolean(), { nil: null }), (matters, choice) => {
      expect(disclosureOpen(matters, choice)).toBe(choice === null ? matters : choice);
    }));
  });
});
describe('V6-2 DisclosureState', () => {
  type Step = { kind: 'matters'; value: boolean } | { kind: 'user' };
  const steps = fc.array(fc.oneof(
    fc.boolean().map((value): Step => ({ kind: 'matters', value })),
    fc.constant<Step>({ kind: 'user' })), { maxLength: 40 });
  it('after every step the open state is userChoice ?? matters, and a change of matters clears the choice', () => {
    fc.assert(fc.property(steps, (list) => {
      const s = new DisclosureState();
      let matters = false;
      let choice: boolean | null = null;
      let shown = s.update(false); // the element as the code last set it
      for (const step of list) {
        if (step.kind === 'matters') {
          if (step.value !== matters) choice = null;
          matters = step.value;
          shown = s.update(step.value);
        } else {
          shown = !shown; // the user flips the element
          choice = shown;
          s.toggled(shown);
        }
        expect(s.open).toBe(choice ?? matters);
        expect(shown).toBe(s.open);
      }
    }));
  });
  it('a toggle that the code itself caused is not taken as a choice', () => {
    const s = new DisclosureState();
    s.toggled(s.update(true)); // the element reports the state we just set
    expect(s.update(false)).toBe(false); // no stored choice: it follows matters again
  });
});
describe('V6-3 usesFloatingPoint', () => {
  it('is false for every program of the integer generator', () => {
    fc.assert(fc.property(arbProgram({ maxItems: 12 }), (src) => {
      expect(usesFloatingPoint(assembleOk(src))).toBe(false);
    }), { numRuns: 60 });
  });
  it('is true for any program with an FP instruction', () => {
    const fp = ['add.d $f2, $f4, $f6', 'mov.s $f1, $f2', 'l.d $f2, w0', 'lwc1 $f0, 0($sp)', 'mtc1 $t0, $f2', 'c.lt.s $f0, $f2', 'cvt.d.w $f2, $f4', 'abs.d $f2, $f4'];
    fc.assert(fc.property(arbProgram({ maxItems: 6 }), fc.constantFrom(...fp), (src, line) => {
      const mixed = src.replace('main:', `main:\n${line}`);
      expect(mixed).not.toBe(src);
      expect(usesFloatingPoint(assembleOk(mixed))).toBe(true);
    }), { numRuns: 40 });
  });
  it('is true when $v0 is set to a floating-point service (2, 3, 6, 7) and false for the others', () => {
    for (const n of [1, 4, 5, 8, 9, 10, 11, 12, 17]) expect(usesFloatingPoint(assembleOk(`.text\nmain: li $v0, ${n}\nsyscall`)), String(n)).toBe(false);
    for (const n of [2, 3, 6, 7]) expect(usesFloatingPoint(assembleOk(`.text\nmain: li $v0, ${n}\nsyscall`)), String(n)).toBe(true);
  });
  it('the built-in examples: only the floating-point one uses it', () => {
    for (const e of EXAMPLES) expect(usesFloatingPoint(assembleOk(e.source)), e.id).toBe(e.id === 'fp-average');
  });
  it('no program means no floating point', () => {
    expect(usesFloatingPoint(null)).toBe(false);
  });
});
