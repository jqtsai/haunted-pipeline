// V4-6 to V4-11 (design.md section 10): floating point.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assemble } from '../../../src/core/assembler';
import { javaDoubleToString, javaFloatToString } from '../../../src/core/cpu/javaFormat';
import { Machine } from '../../../src/core/cpu/machine';
import { simulatePipeline } from '../../../src/core/pipeline';
import { arbProgram } from '../../helpers/arbProgram';
import { assembleOk, machineState, runSource } from '../../helpers/run';

const EXIT = '\nli $v0, 10\nsyscall';
// An independent reference: DataView, not the fpu.ts helpers.
const view = new DataView(new ArrayBuffer(8));
const f32 = (bits: number): number => (view.setInt32(0, bits), view.getFloat32(0));
const bitsOfF32 = (x: number): number => (Number.isNaN(x) ? 0x7fc00000 : (view.setFloat32(0, x), view.getInt32(0)));
const f64 = (lo: number, hi: number): number => (view.setInt32(0, hi), view.setInt32(4, lo), view.getFloat64(0));
const wordsOfF64 = (x: number): [number, number] => {
  if (Number.isNaN(x)) return [0, 0x7ff80000];
  view.setFloat64(0, x);
  return [view.getInt32(4), view.getInt32(0)];
};
const word = fc.integer({ min: -0x80000000, max: 0x7fffffff });
/** Memory word at a data label, after running. */
const wordAt = (m: Machine, label: string, k = 0): number => m.memory.readWord(m.program.labels.get(label)! + 4 * k);

describe('floating point properties', () => {
  it('V4-6: single and double arithmetic equal the IEEE reference bit for bit', () => {
    const singleRef: Record<string, (a: number, b: number) => number> = {
      'sub.s': (a, b) => a - b, 'mul.s': (a, b) => a * b, 'div.s': (a, b) => a / b, 'add.s': (a, b) => a + b,
    };
    fc.assert(
      fc.property(fc.constantFrom('add.s', 'sub.s', 'mul.s', 'div.s'), word, word, (op, a, b) => {
        const m = runSource(`.data\na: .word ${a}\nb: .word ${b}\nr: .word 0\n.text\nmain: l.s $f1, a\nl.s $f2, b\n${op} $f3, $f1, $f2\ns.s $f3, r${EXIT}`);
        const exact = Math.fround(singleRef[op]!(f32(a), f32(b)));
        if (op === 'add.s' && !Number.isFinite(exact) && !Number.isNaN(exact)) {
          expect(m.error?.kind).toBe('overflow');
          return;
        }
        expect(m.error).toBeNull();
        expect(wordAt(m, 'r')).toBe(bitsOfF32(exact));
      }),
      { numRuns: 300 },
    );
    const doubleRef: Record<string, (a: number, b: number) => number> = {
      'add.d': (a, b) => a + b, 'sub.d': (a, b) => a - b, 'mul.d': (a, b) => a * b, 'div.d': (a, b) => a / b,
    };
    fc.assert(
      fc.property(fc.constantFrom('add.d', 'sub.d', 'mul.d', 'div.d', 'sqrt.d', 'abs.d', 'neg.d'), word, word, word, word, (op, al, ah, bl, bh) => {
        const unary = !(op in doubleRef);
        const m = runSource(`.data\na: .word ${al}, ${ah}\nb: .word ${bl}, ${bh}\nr: .word 0, 0\n.text\nmain: l.d $f2, a\nl.d $f4, b\n${unary ? `${op} $f6, $f2` : `${op} $f6, $f2, $f4`}\ns.d $f6, r${EXIT}`);
        const x = f64(al, ah);
        let want: [number, number];
        if (op === 'abs.d') want = [al, ah & 0x7fffffff];
        else if (op === 'neg.d') want = [al, (ah ^ 0x80000000) | 0];
        else want = wordsOfF64(unary ? Math.sqrt(x) : doubleRef[op]!(x, f64(bl, bh)));
        expect([wordAt(m, 'r', 0), wordAt(m, 'r', 1)]).toEqual(want);
      }),
      { numRuns: 300 },
    );
    fc.assert(
      fc.property(fc.constantFrom('sqrt.s', 'abs.s', 'neg.s'), word, (op, a) => {
        const m = runSource(`.data\na: .word ${a}\nr: .word 0\n.text\nmain: l.s $f1, a\n${op} $f3, $f1\ns.s $f3, r${EXIT}`);
        const want = op === 'abs.s' ? a & 0x7fffffff : op === 'neg.s' ? (a ^ 0x80000000) | 0 : bitsOfF32(Math.fround(Math.sqrt(f32(a))));
        expect(wordAt(m, 'r')).toBe(want);
      }),
      { numRuns: 200 },
    );
  });

  it('V4-7: mtc1/mfc1 and s.d/l.d are identities; cvt.d.s then cvt.s.d returns every non-NaN single', () => {
    fc.assert(
      fc.property(word, word, word, (v, lo, hi) => {
        const m = runSource(`.data\nsrc: .word ${lo}, ${hi}\ndst: .word 0, 0\n.text\nmain: li $t0, ${v}\nmtc1 $t0, $f7\nmfc1 $t1, $f7\nl.d $f2, src\ns.d $f2, dst${EXIT}`);
        expect(m.registers.get(9)).toBe(v);
        expect([wordAt(m, 'dst', 0), wordAt(m, 'dst', 1)]).toEqual([lo, hi]); // NaN payloads included
        expect([m.fpRegisters.get(2), m.fpRegisters.get(3)]).toEqual([lo, hi]); // low word in the even register
      }),
      { numRuns: 200 },
    );
    fc.assert(
      fc.property(word.filter((b) => !Number.isNaN(f32(b))), (b) => {
        const m = runSource(`.data\nx: .word ${b}\nr: .word 0\n.text\nmain: l.s $f1, x\ncvt.d.s $f2, $f1\ncvt.s.d $f3, $f2\ns.s $f3, r${EXIT}`);
        expect(wordAt(m, 'r')).toBe(b);
      }),
      { numRuns: 200 },
    );
  });

  it('V4-8: c.eq/c.lt/c.le set the flag like the JS comparison (false with NaN), and bc1t/bc1f follow it', () => {
    const cmp: Record<string, (a: number, b: number) => boolean> = { eq: (a, b) => a === b, lt: (a, b) => a < b, le: (a, b) => a <= b };
    fc.assert(
      fc.property(fc.constantFrom('eq', 'lt', 'le'), fc.boolean(), word, word, fc.constantFrom('bc1t', 'bc1f'), (c, dbl, a, b, br) => {
        // A small domain of special values plus random bit patterns.
        const special = [0, 0x80000000 | 0, 0x7f800000, 0x7fc00000, 0x3f800000];
        const av = a % 3 === 0 ? special[Math.abs(a) % 5]! : a;
        const bv = b % 3 === 0 ? special[Math.abs(b) % 5]! : b;
        const src = dbl
          ? `.data\nx: .word 0, ${av}\ny: .word 0, ${bv}\n.text\nmain: l.d $f2, x\nl.d $f4, y\nc.${c}.d $f2, $f4\n${br} yes\nli $a0, 0\nj out\nyes: li $a0, 1\nout: li $v0, 1\nsyscall${EXIT}`
          : `.data\nx: .word ${av}\ny: .word ${bv}\n.text\nmain: l.s $f2, x\nl.s $f4, y\nc.${c}.s $f2, $f4\n${br} yes\nli $a0, 0\nj out\nyes: li $a0, 1\nout: li $v0, 1\nsyscall${EXIT}`;
        const m = runSource(src);
        const flag = dbl ? cmp[c]!(f64(0, av), f64(0, bv)) : cmp[c]!(f32(av), f32(bv));
        expect(m.fpRegisters.flag(0)).toBe(flag);
        expect(m.consoleText).toBe(String(Number(br === 'bc1t' ? flag : !flag)));
      }),
      { numRuns: 300 },
    );
  });

  it('V4-9: Java text reads back to the same value and follows the plain-or-exponent layout', () => {
    const layout = (text: string, x: number): void => {
      const a = Math.abs(x);
      if (a >= 1e-3 && a < 1e7) expect(text).toMatch(/^-?\d+\.\d+$/);
      else expect(text).toMatch(/^-?\d\.\d+E-?\d+$/);
    };
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }).filter((x) => x !== 0), (x) => {
        const t = javaDoubleToString(x);
        expect(Number(t.replace('E', 'e'))).toBe(x);
        layout(t, x);
      }),
      { numRuns: 1000 },
    );
    fc.assert(
      fc.property(fc.float({ noNaN: true, noDefaultInfinity: true }).filter((x) => x !== 0), (x) => {
        const t = javaFloatToString(x);
        expect(Math.fround(Number(t.replace('E', 'e')))).toBe(x);
        layout(t, x);
      }),
      { numRuns: 1000 },
    );
  });

  it('V4-10: FP programs end in the same state with forwarding on, off and in the functional simulator', () => {
    fc.assert(
      fc.property(arbProgram({ fp: true, maxItems: 25 }), fc.constantFrom('ID' as const, 'MEM' as const), (src, branch) => {
        const p = assembleOk(src);
        const m = new Machine(p);
        m.run();
        expect(m.status === 'exited', `${src}\n${JSON.stringify(m.error)}`).toBe(true);
        const ref = machineState(m);
        for (const forwarding of [true, false]) {
          const r = simulatePipeline(m.trace, { forwarding, branchResolution: branch });
          expect(r.instructions).toBe(m.trace.length);
          const again = new Machine(p);
          again.run();
          expect(machineState(again)).toEqual(ref);
        }
      }),
      { numRuns: 200 },
    );
    fc.assert(
      fc.property(arbProgram({ fp: true, unsafe: true, maxItems: 25 }), (src) => {
        const a = runSource(src);
        const b = runSource(src);
        expect(machineState(a)).toEqual(machineState(b));
        expect(['exited', 'error']).toContain(a.status);
      }),
      { numRuns: 100 },
    );
  });

  it('V4-11: the assembler never throws on FP-flavoured text, and never says floating point is unsupported', () => {
    const tok = fc.constantFrom('l.d', 's.s', 'add.d', 'cvt.w.s', 'c.lt.d', 'bc1t', 'mtc1', '$f0', '$f31', '$f32', '$fp', '$f3',
      '1.5', '-2e-3', '.float', '.double', ',', '(', ')', '$t0', 'L', 'L:', '7', '1e', '0x1.8', '.', 'e5', '3.');
    fc.assert(
      fc.property(fc.array(fc.array(tok, { maxLength: 6 }).map((t) => t.join(' ')), { maxLength: 8 }), (lines) => {
        const r = assemble(lines.join('\n'));
        if (!r.ok) for (const e of r.errors) expect(e.message).not.toMatch(/not supported/i);
      }),
      { numRuns: 1000 },
    );
  });
});
