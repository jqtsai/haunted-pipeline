// v9 plain start view, design properties P1 to P3 (.kiro/specs/haunted-pipeline-v9-plain-start/design.md).
// The page's numbers come from analyze(); these tests count the same ticks without analyze(), from the functional
// simulator's trace and the textbook rule in mips-subset.md: one instruction issues per tick, the pipeline needs 4
// more ticks to drain, and with forwarding on only a load followed at once by a reader of its result waits (1 tick).
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { assemble } from '../../../src/core/assembler';
import { Machine } from '../../../src/core/cpu/machine';
import type { TraceEntry } from '../../../src/core/cpu/trace';
import { simulatePipeline } from '../../../src/core/pipeline';
import { START_SOURCE } from '../../../src/examples';
import { analyze, swapLines } from '../../../src/ui/start/analysis';
import { planFix } from '../../../src/ui/start/view';
function trace(source: string): readonly TraceEntry[] {
  const asm = assemble(source);
  if (!asm.ok) throw new Error('does not assemble');
  const m = new Machine(asm.program, { delayedBranching: false });
  m.run(10_000);
  return m.trace;
}
/** Ticks and wasted ticks of a program with no branches or jumps, forwarding on, counted by hand. */
function handCount(t: readonly TraceEntry[]): { cycles: number; ghosts: number } {
  let ghosts = 0;
  for (let i = 1; i < t.length; i++) {
    const p = t[i - 1]!;
    const c = t[i]!;
    if (p.kind === 'load' && c.reads.some((r) => p.writes.includes(r))) ghosts++;
  }
  return { cycles: t.length + 4 + ghosts, ghosts };
}
const ok = (source: string) => {
  const r = analyze(source);
  if (!r.ok) throw new Error(r.message);
  return r.value;
};
describe('P1: the ticks and ghosts of both orders come from analyze() and match a count that does not use it', () => {
  const plan = planFix(START_SOURCE);
  if (!plan.ok) throw new Error(plan.message);
  const orders = { original: START_SOURCE, moved: plan.value.fix!.source };
  for (const [name, source] of Object.entries(orders)) {
    it(`${name} order`, () => {
      const a = ok(source);
      const t = trace(source);
      const hand = handCount(t);
      const core = simulatePipeline(t, { forwarding: true, branchResolution: 'ID' });
      expect({ cycles: a.on.cycles, ghosts: a.on.ghosts }).toEqual(hand);
      expect(a.on.cycles).toBe(core.totalCycles);
      expect(a.ideal).toBe(t.length + 4);
    });
  }
  it('the page offers the move because it saves ticks: 1 ghost before, none after, same instructions', () => {
    const p = plan.value;
    expect(p.base.on.ghosts).toBe(handCount(trace(START_SOURCE)).ghosts);
    expect(p.fix!.after.on.ghosts).toBe(handCount(trace(p.fix!.source)).ghosts);
    expect(p.fix!.after.on.cycles).toBeLessThan(p.base.on.cycles);
    expect(p.fix!.after.instructions).toBe(p.base.instructions);
  });
  // Straight-line programs from a few typical lines: analyze() agrees with the hand count for every order.
  const LINE = fc.constantFrom('li $t0, 5', 'li $t1, 9', 'lw $t0, 0($sp)', 'lw $t1, 4($sp)', 'sw $t0, 0($sp)', 'sw $t1, 4($sp)',
    'add $t2, $t0, $t1', 'add $t1, $t1, $t1', 'addi $t0, $t0, 1', 'sub $t3, $t2, $t0');
  it('random straight-line programs: analyze() ticks and ghosts equal the hand count', () => {
    fc.assert(fc.property(fc.array(LINE, { minLength: 1, maxLength: 12 }), (body) => {
      const source = ['main: addi $sp, $sp, -8', ...body.map((l) => `  ${l}`), '  li $v0, 10', '  syscall'].join('\n');
      const a = ok(source);
      const hand = handCount(trace(source));
      return a.on.cycles === hand.cycles && a.on.ghosts === hand.ghosts && a.ideal === hand.cycles - hand.ghosts;
    }), { numRuns: 150 });
  });
});
describe('P2: moving and putting back restores the same result', () => {
  it('the start program', () => {
    const p = planFix(START_SOURCE);
    if (!p.ok) throw new Error(p.message);
    const f = p.value.fix!;
    const back = swapLines(f.source, f.line - 1, f.line);
    expect(back).toBe(START_SOURCE);
    const a = ok(back!);
    expect([a.on.cycles, a.on.ghosts, a.trace.map((e) => e.line)]).toEqual([p.value.base.on.cycles, p.value.base.on.ghosts, p.value.base.trace.map((e) => e.line)]);
  });
  it('any two neighbouring lines of a random program', () => {
    const LINE = fc.constantFrom('li $t0, 5', 'lw $t0, 0($sp)', 'sw $t0, 0($sp)', 'add $t2, $t0, $t0', 'addi $t1, $t1, 1');
    fc.assert(fc.property(fc.array(LINE, { minLength: 2, maxLength: 8 }), fc.nat(), (body, k) => {
      const source = ['main: addi $sp, $sp, -4', ...body.map((l) => `  ${l}`), '  li $v0, 10', '  syscall'].join('\n');
      const i = 2 + (k % (body.length - 1)); // 1-based, never the labelled first line
      const once = swapLines(source, i, i + 1);
      if (once === null) return false;
      const twice = swapLines(once, i, i + 1);
      if (twice !== source) return false;
      const a = ok(source);
      const b = ok(twice);
      return a.on.cycles === b.on.cycles && a.on.ghosts === b.on.ghosts && a.off.cycles === b.off.cycles;
    }), { numRuns: 100 });
  });
  it('a labelled line never moves', () => {
    expect(swapLines(START_SOURCE, 1, 2)).toBeNull();
  });
});
describe('P3: a move is offered only when the real simulator says it helps', () => {
  it('no move for a program with no ghost', () => {
    const p = planFix('main: li $t0, 1\n  li $t1, 2\n  li $v0, 10\n  syscall\n');
    expect(p.ok && p.value.fix).toBe(null);
  });
  it('no move when the next line also needs the value', () => {
    const p = planFix('main: lw $t0, 0($sp)\n  add $t1, $t0, $t0\n  add $t2, $t0, $t1\n  li $v0, 10\n  syscall\n');
    expect(p.ok && p.value.fix).toBe(null);
  });
});
