// V4-12 to V4-17 (design.md section 10): MARS compatibility properties.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assemble } from '../../../src/core/assembler';
import { Machine } from '../../../src/core/cpu/machine';
import { doubleToRawPair, singleToRawBits } from '../../../src/core/cpu/fpu';
import { simulatePipeline } from '../../../src/core/pipeline';
import { TimeTravel } from '../../../src/core/timetravel';
import { arbProgram } from '../../helpers/arbProgram';
import { assembleOk, machineState } from '../../helpers/run';

const EXIT = '\nli $v0, 10\nsyscall';
const TRANSFERS = /^(\s*\w+:)?\s*(beq|bne|blez|bgtz|bltz|bgez|beqz|bnez|blt|bgt|ble|bge|b|j|jal|jr|bc1t|bc1f)\b/;
/** A nop after every branch and jump: with delayed branching on, the program then means the same. */
export function withDelayNops(src: string): string {
  return src.split('\n').flatMap((l) => (TRANSFERS.test(l) ? [l, '  nop'] : [l])).join('\n');
}
const isTransfer = (k: string) => k === 'branch' || k === 'jump' || k === 'jr';

describe('MARS compatibility properties', () => {
  it('V4-12: .eqv is textual: same text, data and labels as substituting by hand', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -30000, max: 30000 }), { minLength: 1, maxLength: 5 }),
        fc.array(fc.tuple(fc.nat(), fc.constantFrom('li $t0, X', 'addiu $t1, $t1, X', 'sw $t1, X($s7)', 'li X2, X'), fc.nat()), { maxLength: 12 }),
        (values, uses) => {
          const name = (k: number) => `C${k % values.length}`;
          const lines = uses.map(([k, tpl, r]) => tpl.replace('X2', `R${r % 3}`).replace('X', name(k)));
          const defs = [...values.map((v, k) => `.eqv C${k} ${v}`), '.eqv R0 $t2', '.eqv R1 $t3', '.eqv R2 $s0'];
          const data = ['.data', 'w: .word C0, C0', '.text', 'main: la $s7, w'];
          const withEqv = [...defs, ...data, ...lines].join('\n');
          const regs: Record<string, string> = { R0: '$t2', R1: '$t3', R2: '$s0' };
          const sub = (l: string) => l.replace(/\bC(\d+)\b/g, (_, k) => String(values[Number(k)])).replace(/\bR[0-2]\b/g, (r) => regs[r]!);
          const byHand = [...defs.map(() => ''), ...data.map(sub), ...lines.map(sub)].join('\n');
          const a = assemble(withEqv);
          const b = assemble(byHand);
          expect(a.ok && b.ok).toBe(true);
          if (!a.ok || !b.ok) return;
          expect(a.program.text).toEqual(b.program.text);
          expect([...a.program.data.bytes]).toEqual([...b.program.data.bytes]);
          expect([...a.program.labels]).toEqual([...b.program.labels]);
        },
      ),
      { numRuns: 200 },
    );
  });

  it('V4-13: data layout equals a little-endian reference with MARS alignment (.align 0 lasts until the next .data)', () => {
    type D = { d: '.byte' | '.half' | '.word' | '.float' | '.double'; v: number } | { d: '.ascii'; s: string } | { d: '.space'; n: number } | { d: '.align'; n: number };
    const item: fc.Arbitrary<D> = fc.oneof(
      fc.integer({ min: -128, max: 255 }).map((v) => ({ d: '.byte' as const, v })),
      fc.integer({ min: -32768, max: 65535 }).map((v) => ({ d: '.half' as const, v })),
      fc.integer({ min: -0x80000000, max: 0xffffffff }).map((v) => ({ d: '.word' as const, v })),
      fc.integer({ min: -1000, max: 1000 }).map((v) => ({ d: '.float' as const, v: v / 8 })),
      fc.integer({ min: -1000, max: 1000 }).map((v) => ({ d: '.double' as const, v: v / 16 })),
      fc.stringMatching(/^[a-z ]{0,6}$/).map((s) => ({ d: '.ascii' as const, s })),
      fc.integer({ min: 0, max: 9 }).map((n) => ({ d: '.space' as const, n })),
      fc.integer({ min: 0, max: 3 }).map((n) => ({ d: '.align' as const, n })),
    );
    fc.assert(
      fc.property(fc.array(item, { minLength: 1, maxLength: 15 }), (items) => {
        const bytes: number[] = [];
        const labels: number[] = [];
        const pad = (unit: number) => { while (bytes.length % unit !== 0) bytes.push(0); };
        const word = (v: number) => { for (let k = 0; k < 4; k++) bytes.push((v >>> (8 * k)) & 0xff); };
        let auto = true;
        const src: string[] = ['.data'];
        items.forEach((it, i) => {
          const label = `L${i}`;
          const lit = (v: number) => (Number.isInteger(v) && (it.d === '.float' || it.d === '.double') ? `${v}.0` : String(v));
          if (it.d === '.align') {
            src.push(`${label}: .align ${it.n}`);
            if (it.n === 0) { auto = false; labels.push(-1); return; }
            pad(2 ** it.n);
          } else {
            const size = { '.byte': 1, '.half': 2, '.word': 4, '.float': 4, '.double': 8, '.ascii': 1, '.space': 1 }[it.d];
            if (auto) pad(size);
            src.push(`${label}: ${it.d} ${'v' in it ? lit(it.v) : 's' in it ? JSON.stringify(it.s) : it.n}`);
          }
          labels.push(bytes.length);
          if (it.d === '.byte') bytes.push(it.v & 0xff);
          else if (it.d === '.half') bytes.push(it.v & 0xff, (it.v >> 8) & 0xff);
          else if (it.d === '.word') word(it.v);
          else if (it.d === '.float') word(singleToRawBits(it.v));
          else if (it.d === '.double') { const p = doubleToRawPair(it.v); word(p.lo); word(p.hi); }
          else if (it.d === '.ascii') for (const c of it.s) bytes.push(c.charCodeAt(0));
          else if (it.d === '.space') for (let k = 0; k < it.n; k++) bytes.push(0);
        });
        src.push('.text', 'nop');
        const p = assembleOk(src.join('\n'));
        expect([...p.data.bytes]).toEqual(bytes);
        items.forEach((it, i) => {
          // A label on `.align 0` names the next free byte; it is not checked here.
          if (labels[i] !== -1 && it.d !== '.align') expect(p.labels.get(`L${i}`)! - p.data.base, `L${i}`).toBe(labels[i]);
        });
      }),
      { numRuns: 300 },
    );
  });

  it('V4-14: a program reading n integers gets exactly the lines supplied, whatever the run chunking', () => {
    const src = `main: li $v0, 5
syscall
move $s0, $v0
loop: blez $s0, done
li $v0, 5
syscall
move $a0, $v0
li $v0, 1
syscall
li $v0, 11
li $a0, 10
syscall
addiu $s0, $s0, -1
j loop
done: li $v0, 10
syscall`;
    const p = assembleOk(src);
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -0x80000000, max: 0x7fffffff }), { maxLength: 12 }), fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 5 }), (values, chunks) => {
        const m = new Machine(p, { input: [String(values.length), ...values.map((v) => ` ${v} `)] });
        let k = 0;
        while (!m.isStopped) m.run(chunks[k++ % chunks.length]);
        expect(m.consoleText).toBe(values.map((v) => `${v}\n`).join(''));
      }),
      { numRuns: 200 },
    );
  });

  it('V4-15: sbrk blocks are word-aligned, increasing and never overlap', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 5000 }), { minLength: 1, maxLength: 12 }), (sizes) => {
        const body = sizes.map((n, k) => `li $a0, ${n}\nli $v0, 9\nsyscall\nsw $v0, ${4 * k}($s7)`).join('\n');
        const m = new Machine(assembleOk(`.data\nr: .space ${4 * sizes.length}\n.text\nmain: la $s7, r\n${body}${EXIT}`));
        m.run();
        const got = sizes.map((_, k) => m.memory.readWord(0x10010000 + 4 * k) >>> 0);
        expect(got[0]).toBe(0x10040000);
        got.forEach((a, k) => {
          expect(a % 4).toBe(0);
          if (k > 0) expect(a).toBeGreaterThanOrEqual(got[k - 1]! + sizes[k - 1]!);
        });
      }),
      { numRuns: 200 },
    );
  });

  it('V4-16: nops after every branch and jump, with delayed branching on, mean the same as the original with it off', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 25, fp: true }), (src) => {
        const off = new Machine(assembleOk(src));
        off.run();
        const on = new Machine(assembleOk(withDelayNops(src), { delayedBranching: true }));
        on.run();
        const a = machineState(off);
        const b = machineState(on);
        expect(b.status).toBe(a.status);
        expect(b.console).toBe(a.console);
        expect(b.memory).toEqual(a.memory);
        expect(b.fp).toEqual(a.fp);
        expect(b.regs.filter((_, r) => r !== 31)).toEqual(a.regs.filter((_, r) => r !== 31));
      }),
      { numRuns: 200 },
    );
  });

  it('V4-17: with delayed branching, flushes are (penalty - 1) per taken transfer and the totals formula holds', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 25 }), fc.boolean(), fc.constantFrom('ID' as const, 'MEM' as const), (src, forwarding, branch) => {
        const m = new Machine(assembleOk(withDelayNops(src), { delayedBranching: true }));
        m.run();
        const r = simulatePipeline(m.trace, { forwarding, branchResolution: branch, delayed: true });
        const taken = m.trace.filter((e, i) => isTransfer(e.kind) && e.taken && i + 2 < m.trace.length + 1 && i + 1 < m.trace.length).length;
        const flushedAfter = m.trace.filter((e, i) => isTransfer(e.kind) && e.taken && i + 2 < m.trace.length).length;
        expect(taken).toBeGreaterThanOrEqual(flushedAfter);
        // Only conditional branches decided in MEM still flush (2); jumps are decided in ID (1 - 1 = 0).
        const branchesAfter = m.trace.filter((e, i) => e.kind === 'branch' && e.taken && i + 2 < m.trace.length).length;
        expect(r.flushCycles).toBe(branchesAfter * (branch === 'ID' ? 0 : 2));
        expect(r.totalCycles).toBe(r.instructions + 4 + r.stallCycles + r.flushCycles);
        // Time travel replays with the same setting.
        expect(new TimeTravel(m).seek(m.stepCount).digest()).toBe(m.digest());
      }),
      { numRuns: 200 },
    );
  });
});
