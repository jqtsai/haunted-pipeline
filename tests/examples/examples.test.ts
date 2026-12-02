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
  const pow = fixture('fast-power.s');
  const sort = fixture('shell-sort.s');
  const smooth = fixture('fp-smooth.s');

  it('fast-power prints b^e, exits, and leaves $sp unchanged', () => {
    // Hand values: 2^10 = 1024, 5^0 = 1, (-2)^3 = -8, 7^1 = 7, 2^31 wraps to -2^31, 2^32 wraps to 0,
    // 3^20 = 3486784401 = 4294967296 - 808182895, so it wraps to -808182895.
    for (const [b, e, want] of [[2, 10, '1024'], [5, 0, '1'], [-2, 3, '-8'], [7, 1, '7'], [2, 31, '-2147483648'], [2, 32, '0'], [3, 20, '-808182895']] as const) {
      const m = runSource(pow, { input: [b, e] });
      expect([m.status, m.consoleText], `${b} ${e}`).toEqual(['exited', want]);
      expect(m.registers.get(29) >>> 0).toBe(INITIAL_SP);
    }
  });

  it('fast-power uses jal, the stack, mul, 3-operand div and blez', () => {
    const ops = new Set(runSource(pow, { input: [3, 13] }).trace.map((e) => e.op));
    for (const op of ['jal', 'jr', 'sw', 'lw', 'mul', 'div', 'mflo', 'blez']) expect(ops.has(op as never), op).toBe(true);
    expect(pow).toMatch(/^\s*div\s+\$a1, \$a1, \$t0/m);
  });

  it('shell-sort prints the sorted array', () => {
    // Hand: 5 -3 9 0 5 2 in ascending order is -3 0 2 5 5 9.
    expect(runSource(sort, { input: [6, 5, -3, 9, 0, 5, 2] }).consoleText).toBe('-3 0 2 5 5 9 ');
    expect(runSource(sort, { input: [0] })).toMatchObject({ consoleText: '', status: 'exited' });
    expect(runSource(sort, { input: [1, 42] }).consoleText).toBe('42 ');
  });

  it('shell-sort uses beqz, bgt, ble, bare-label lw/sw, .align and .space', () => {
    for (const re of [/beqz/, /\bbgt\b/, /\bble\b/, /lw\s+\$s0, count/, /sw\s+\$v0, count/, /lw\s+\$t1, arr\(\$t0\)/, /\.align 2/, /\.space/]) {
      expect(sort).toMatch(re);
    }
  });

  it('P26: fast-power equals BigInt exponentiation modulo 2^32 for any int32 base and exponent 0 to 64', () => {
    const base = fc.oneof(
      fc.integer({ min: -0x80000000, max: 0x7fffffff }),
      fc.constantFrom(-0x80000000, 0x7fffffff, 0, -1, 1, 2, -2),
      fc.integer({ min: -5, max: 5 }),
    );
    fc.assert(fc.property(base, fc.integer({ min: 0, max: 64 }), (b, e) => {
      const m = runSource(pow, { input: [b, e] });
      expect(m.status, JSON.stringify(m.error)).toBe('exited');
      expect(m.consoleText).toBe(String(BigInt.asIntN(32, BigInt(b) ** BigInt(e))));
    }), { numRuns: 300 });
  });

  it('P26: shell-sort sorts any int32 array of length 0 to 40 within the step limit', () => {
    const value = fc.oneof(
      fc.integer({ min: -0x80000000, max: 0x7fffffff }),
      fc.constantFrom(-0x80000000, 0x7fffffff, 0, -1, 1),
      fc.integer({ min: -3, max: 3 }), // duplicates
    );
    fc.assert(fc.property(fc.array(value, { maxLength: 40 }), (xs) => {
      const m = runSource(sort, { input: [xs.length, ...xs] });
      expect(m.status, JSON.stringify(m.error)).toBe('exited');
      const sorted = [...xs].sort((a, b) => a - b);
      expect(m.consoleText).toBe(sorted.map((x) => `${x} `).join(''));
    }), { numRuns: 200 });
  });

  it('16.6: fixtures and examples keep the P18 invariant and the totals formula, and show every hazard kind', () => {
    const programs: [string, number[]][] = [
      [pow, [9, 4]], [sort, [8, 5, 3, 9, -1, 0, 3, 7, 2]], [smooth, [5, 1, 2, 4, 8, 16]],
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
      if (src === pow || src === sort) for (const h of [...on.pipeline!.hazards, ...off.pipeline!.hazards]) kinds.add(h.kind);
    }
    expect([...kinds].sort()).toEqual(['branch-data', 'control', 'load-use', 'raw']);
  });
});
