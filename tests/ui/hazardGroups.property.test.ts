// V1 (tasks.md 2.2): ghost grouping. (v2 R2)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { simulatePipeline } from '../../src/core/pipeline';
import { groupHazards, groupKey } from '../../src/ui/hazardGroups';
import { arbProgram } from '../helpers/arbProgram';
import { runSource } from '../helpers/run';

describe('V1: hazard groups', () => {
  it('counts add up, indices partition the hazards, order is by first occurrence', () => {
    fc.assert(fc.property(arbProgram({ maxItems: 60 }), fc.boolean(), (src, fwd) => {
      const r = simulatePipeline(runSource(src).trace, { forwarding: fwd, branchResolution: 'ID' });
      const groups = groupHazards(r.hazards);
      expect(groups.reduce((s, g) => s + g.indices.length, 0)).toBe(r.hazards.length);
      const all = groups.flatMap((g) => g.indices).sort((a, b) => a - b);
      expect(all).toEqual(r.hazards.map((_, i) => i));
      for (const g of groups) {
        expect(g.indices).toEqual([...g.indices].sort((a, b) => a - b));
        for (const i of g.indices) expect(groupKey(r.hazards[i]!)).toBe(g.key);
        expect(g.first).toBe(r.hazards[g.indices[0]!]);
      }
      const firsts = groups.map((g) => g.indices[0]!);
      expect(firsts).toEqual([...firsts].sort((a, b) => a - b));
      expect(new Set(groups.map((g) => g.key)).size).toBe(groups.length);
    }), { numRuns: 200 });
  });
  it('groups the nine identical ghosts of a loop into one', () => {
    const src = '.data\nw: .word 1,2,3,4,5,6,7,8,9\n.text\nmain: la $a0, w\nli $t9, 9\nloop: lw $t0, 0($a0)\naddu $t1, $t1, $t0\naddiu $a0, $a0, 4\naddiu $t9, $t9, -1\nbgtz $t9, loop\nli $v0, 10\nsyscall';
    const r = simulatePipeline(runSource(src).trace, { forwarding: true, branchResolution: 'ID' });
    const g = groupHazards(r.hazards).find((x) => x.first.kind === 'load-use')!;
    expect(g.indices).toHaveLength(9);
  });
});
