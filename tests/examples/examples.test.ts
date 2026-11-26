// Built-in examples (tasks.md 16.2) and course-style fixtures (16.3-16.6).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EXAMPLES, DEFAULT_EXAMPLE_ID, findExample } from '../../src/examples';
import { simulatePipeline, type HazardKind } from '../../src/core/pipeline';
import { INITIAL_SP } from '../../src/core/cpu/registers';
import { assembleOk, runSource } from '../helpers/run';
import { runProgram } from '../helpers/runProgram';

const ON = { forwarding: true, branchResolution: 'ID' } as const;
const OFF = { forwarding: false, branchResolution: 'ID' } as const;
const fixture = (name: string) => readFileSync(join(__dirname, '../fixtures', name), 'utf8');
const source = (id: string) => findExample(id)!.source;

describe('built-in examples (R12)', () => {
  it('there are three, loop sum is the default, and each assembles and exits', () => {
    expect(EXAMPLES.map((e) => e.id)).toEqual(['loop-sum', 'array-copy', 'load-use', 'fp-average']);
    expect(DEFAULT_EXAMPLE_ID).toBe('loop-sum');
    for (const e of EXAMPLES) {
      expect(runSource(e.source).status, e.id).toBe('exited');
    }
  });

  it('loop sum prints 55', () => {
    expect(runSource(source('loop-sum')).consoleText).toBe('55');
    // (1.5 + 2.25 + 4.0 + 3.75) / 4 = 11.5 / 4 = 2.875, exact in binary.
    expect(runSource(source('fp-average')).consoleText).toBe('2.875');
  });

  it('array copy ends with dst equal to src', () => {
    const p = assembleOk(source('array-copy'));
    const m = runSource(source('array-copy'));
    const src = p.labels.get('src')!;
    const dst = p.labels.get('dst')!;
    const words = (base: number) => Array.from({ length: 8 }, (_, k) => m.memory.readWord(base + 4 * k));
    expect(words(dst)).toEqual([3, 1, 4, 1, 5, 9, 2, 6]);
    expect(words(dst)).toEqual(words(src));
    expect(m.consoleText).toBe('Copied 8 words.\n');
  });

  it('load-use demo: exactly one 1-cycle load-use ghost with forwarding, on the line its comment names', () => {
    const src = source('load-use');
    const m = runSource(src);
    expect(m.consoleText).toBe('42');
    const r = simulatePipeline(m.trace, ON);
    expect(r.hazards.map((h) => [h.kind, h.cyclesLost, h.consumerLine, h.producerLine])).toEqual([['load-use', 1, 18, 17]]);
    expect(src.split('\n')[17]).toMatch(/^\s*add\s+\$t2/);
    expect(src).toMatch(/add` on line 18/);
  });

  it('load-use demo: the reordering in its comments removes the ghost and saves at least 1 cycle', () => {
    const src = source('load-use');
    const lines = src.split('\n');
    const li = lines.findIndex((l) => /^\s*li\s+\$t3, 100/.test(l));
    const add = lines.findIndex((l) => /^\s*add\s+\$t2/.test(l));
    const reordered = [...lines];
    const [moved] = reordered.splice(li, 1);
    reordered.splice(add, 0, moved!);
    const before = runSource(src);
    const after = runSource(reordered.join('\n'));
    expect(after.consoleText).toBe(before.consoleText);
    const t0 = simulatePipeline(before.trace, ON);
    const t1 = simulatePipeline(after.trace, ON);
    expect(t1.hazards).toEqual([]);
    expect(t1.totalCycles).toBeLessThanOrEqual(t0.totalCycles - 1);
  });
});

describe('course-style fixtures (R15)', () => {
  const fact = fixture('fact-comb.s');
  const qs = fixture('quicksort.s');

  it('fact-comb prints C(n, k), exits, and leaves $sp unchanged', () => {
    for (const [n, k, want] of [[10, 3, '120'], [5, 0, '1'], [12, 12, '1'], [12, 6, '924']] as const) {
      const m = runSource(fact, { input: [n, k] });
      expect([m.status, m.consoleText], `${n} ${k}`).toEqual(['exited', want]);
      expect(m.registers.get(29) >>> 0).toBe(INITIAL_SP);
    }
  });

  it('fact-comb uses jal, the stack, mul, 3-operand div and blez', () => {
    const ops = new Set(runSource(fact, { input: [6, 2] }).trace.map((e) => e.op));
    for (const op of ['jal', 'jr', 'sw', 'lw', 'mul', 'div', 'mflo', 'blez']) expect(ops.has(op as never), op).toBe(true);
    expect(fact).toMatch(/^\s*div\s+\$s4, \$s2, \$t0/m);
  });

  it('quicksort prints the sorted array', () => {
    expect(runSource(qs, { input: [8, 5, 3, 9, -1, 0, 3, 7, 2] }).consoleText).toBe('-1 0 2 3 3 5 7 9 ');
    expect(runSource(qs, { input: [0] })).toMatchObject({ consoleText: '', status: 'exited' });
    expect(runSource(qs, { input: [1, 42] }).consoleText).toBe('42 ');
  });

  it('quicksort uses beqz, bgt, ble, bare-label lw/sw, .align and .space', () => {
    for (const re of [/beqz/, /\bbgt\b/, /\bble\b/, /lw\s+\$t0, count/, /sw\s+\$v0, count/, /\.align 2/, /\.space/]) {
      expect(qs).toMatch(re);
    }
  });

  it('P26: fact-comb is correct for every 0 <= k <= n <= 12', () => {
    const fac = (n: number): bigint => (n <= 1 ? 1n : BigInt(n) * fac(n - 1));
    for (let n = 0; n <= 12; n++) {
      for (let k = 0; k <= n; k++) {
        const m = runSource(fact, { input: [n, k] });
        expect([m.status, m.consoleText], `${n} ${k}`).toEqual(['exited', String(fac(n) / (fac(k) * fac(n - k)))]);
      }
    }
  });

  it('P26: quicksort sorts any int32 array of length 0 to 40 within the step limit', () => {
    const value = fc.oneof(
      fc.integer({ min: -0x80000000, max: 0x7fffffff }),
      fc.constantFrom(-0x80000000, 0x7fffffff, 0, -1, 1),
      fc.integer({ min: -3, max: 3 }), // duplicates
    );
    fc.assert(fc.property(fc.array(value, { maxLength: 40 }), (xs) => {
      const m = runSource(qs, { input: [xs.length, ...xs] });
      expect(m.status, JSON.stringify(m.error)).toBe('exited');
      const sorted = [...xs].sort((a, b) => a - b);
      expect(m.consoleText).toBe(sorted.map((x) => `${x} `).join(''));
    }), { numRuns: 200 });
  });

  it('16.6: fixtures and examples keep the P18 invariant and the totals formula, and show every hazard kind', () => {
    const programs: [string, number[]][] = [
      [fact, [9, 4]], [qs, [8, 5, 3, 9, -1, 0, 3, 7, 2]],
      ...EXAMPLES.map((e): [string, number[]] => [e.source, []]),
    ];
    const kinds = new Set<HazardKind>();
    for (const [src, input] of programs) {
      const p = assembleOk(src);
      const alone = runProgram(p, null, input);
      const on = runProgram(p, ON, input);
      const off = runProgram(p, OFF, input);
      expect(alone.state.status).toBe('exited');
      expect(on.state).toEqual(alone.state);
      expect(off.state).toEqual(alone.state);
      expect(on.trace).toEqual(alone.trace);
      for (const r of [on.pipeline!, off.pipeline!]) {
        const lost = r.hazards.reduce((s, h) => s + h.cyclesLost, 0);
        expect(r.totalCycles).toBe(r.instructions + 4 + lost);
      }
      if (src === fact || src === qs) for (const h of [...on.pipeline!.hazards, ...off.pipeline!.hazards]) kinds.add(h.kind);
    }
    expect([...kinds].sort()).toEqual(['branch-data', 'control', 'load-use', 'raw']);
  });
});
