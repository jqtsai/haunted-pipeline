// v8 start view: every number on the page comes from the real core (requirements 3.5).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { assemble } from '../../../src/core/assembler';
import { Machine } from '../../../src/core/cpu/machine';
import { simulatePipeline } from '../../../src/core/pipeline';
import { analyze, firstPass, ghostCells, GROUPS_SHOWN } from '../../../src/ui/start/analysis';
const START = readFileSync(resolve(__dirname, '../../../src/examples/start-loop.s'), 'utf8');
function core(source: string) {
  const asm = assemble(source);
  if (!asm.ok) throw new Error('does not assemble');
  const m = new Machine(asm.program, { delayedBranching: false });
  m.run(100_000);
  return { trace: m.trace, on: simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID' }), off: simulatePipeline(m.trace, { forwarding: false, branchResolution: 'ID' }) };
}
const ok = (source: string) => {
  const r = analyze(source);
  if (!r.ok) throw new Error(r.message);
  return r.value;
};
describe('start program', () => {
  it('is 8 lines of real code with no comments or directives', () => {
    const lines = START.replace(/\n+$/, '').split('\n');
    expect(lines.length).toBeGreaterThanOrEqual(6);
    expect(lines.length).toBeLessThanOrEqual(8);
    for (const l of lines) {
      expect(l).not.toContain('#');
      expect(l.trim().startsWith('.')).toBe(false);
    }
  });
});
describe('analyze', () => {
  it('reports the pipeline model’s cycles and ghosts for both settings', () => {
    const a = ok(START);
    const c = core(START);
    expect(a.on.cycles).toBe(c.on.totalCycles);
    expect(a.off.cycles).toBe(c.off.totalCycles);
    expect(a.instructions).toBe(c.trace.length);
    // Forwarding only changes timing (mips-subset.md invariant): off is never faster.
    expect(a.off.cycles).toBeGreaterThanOrEqual(a.on.cycles);
  });
  it('counts 10 loop passes for 1..10 (ble is two trace entries, so lines are not counted)', () => {
    expect(ok(START).loops).toBe(10);
  });
  it('keeps the groups that lose the most cycles, at most GROUPS_SHOWN, with counts that match the hazards', () => {
    const a = ok(START);
    for (const s of [a.on, a.off]) {
      expect(s.groups.length).toBeLessThanOrEqual(GROUPS_SHOWN);
      const lost = s.groups.map((g) => g.lost);
      expect([...lost].sort((x, y) => y - x)).toEqual(lost);
      for (const g of s.groups) {
        const same = s.result.hazards.filter((h) => h.kind === g.kind && h.producerLine === g.producerLine && h.consumerLine === g.consumerLine && h.register === g.register);
        expect(same.length).toBeGreaterThanOrEqual(g.count);
        expect(g.lost).toBeGreaterThanOrEqual(g.count);
      }
    }
  });
  it('names the pseudo-instruction and both real halves of a self-wait (ble = slt + beq)', () => {
    const g = ok(START).on.groups.find((x) => x.producerLine === x.consumerLine && x.kind === 'branch-data');
    expect(g).toMatchObject({ pseudo: 'ble', producerOp: 'slt', consumerOp: 'beq' });
  });
  it('reports assembly and runtime problems instead of throwing', () => {
    expect(analyze('main: frob $t0').ok).toBe(false);
    expect(analyze('main: li $t0, 1\n').ok).toBe(false); // runs off the end
  });
});
describe('ghost count = wasted cycles (stall plus flush), not hazards', () => {
  const read = (name: string) => readFileSync(resolve(__dirname, `../../../src/examples/${name}`), 'utf8');
  const programs: Record<string, string> = {
    'start-loop.s': START,
    'loop-sum.s': read('loop-sum.s'),
    'load-use.s': read('load-use.s'),
    'array-copy.s': read('array-copy.s'),
  };
  const wastedCells = (s: { result: { rows: { cells: { stage: string }[] }[] } }) =>
    s.result.rows.reduce((n, r) => n + r.cells.filter((c) => c.stage === 'stall' || c.stage === 'flush').length, 0);
  for (const [name, source] of Object.entries(programs)) {
    it(`${name}: ghosts equal stall plus flush cycles for both settings`, () => {
      const a = ok(source);
      for (const s of [a.on, a.off]) expect(s.ghosts).toBe(s.result.stallCycles + s.result.flushCycles);
    });
    it(`${name}: ghosts(off) - ghosts(on) equals cycles(off) - cycles(on)`, () => {
      const a = ok(source);
      expect(a.off.ghosts - a.on.ghosts).toBe(a.off.cycles - a.on.cycles);
    });
    it(`${name}: the ghost cells of every row of the whole run add up to ghosts`, () => {
      const a = ok(source);
      expect(wastedCells(a.on)).toBe(a.on.ghosts);
      expect(wastedCells(a.off)).toBe(a.off.ghosts);
    });
  }
  it('start-loop.s gives 19 on and 52 off (43 stall + 9 flush)', () => {
    const a = ok(START);
    expect([a.on.ghosts, a.off.ghosts]).toEqual([19, 52]);
    expect([a.off.result.stallCycles, a.off.result.flushCycles]).toEqual([43, 9]);
  });
});
describe('ghostCells (numbers shown in the timeline)', () => {
  for (const [name, setting] of [['on', 'on'], ['off', 'off']] as const) {
    it(`forwarding ${name}: numbered cells are real stall or flush cells and add up to the lost cycles of the named groups`, () => {
      const a = ok(START);
      const s = a[setting];
      const cells = ghostCells(s);
      expect(cells.size).toBe(s.groups.reduce((n, g) => n + g.lost, 0));
      const wasted = new Set<string>();
      for (const r of s.result.rows) for (const c of r.cells) if (c.stage === 'stall' || c.stage === 'flush') wasted.add(`${r.seq}:${c.cycle}`);
      for (const key of cells.keys()) expect(wasted.has(key), key).toBe(true);
      expect([...new Set(cells.values())].sort()).toEqual(s.groups.map((_, i) => i + 1));
    });
  }
});
describe('firstPass', () => {
  it('covers the loop body from its label to the row after the branch', () => {
    const a = ok(START);
    const rows = a.trace.slice(a.pass.from, a.pass.to + 1).map((e) => e.line);
    expect(rows).toEqual([4, 5, 6, 6, 4]);
  });
  it('falls back to the first rows when there is no loop', () => {
    const a = ok('main: li $t0, 1\n li $v0, 10\n syscall\n');
    expect(firstPass(a.trace)).toEqual({ from: 0, to: a.trace.length - 1 });
  });
});
