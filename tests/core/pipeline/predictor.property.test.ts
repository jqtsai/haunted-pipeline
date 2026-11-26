// V4-24, V4-25, V4-27 (design.md section 10): branch predictors.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  ENTRY_CHOICES, PredictorTable, indexOf, initialState, nextState, predictsTaken, simulatePipeline, tableAt,
  type PredictorKind,
} from '../../../src/core/pipeline';
import { arbProgram } from '../../helpers/arbProgram';
import { runSource } from '../../helpers/run';

// Reference transition tables, written out by hand (not computed from the implementation).
// 2-bit: 0 strongly not taken, 1 weakly not taken, 2 weakly taken, 3 strongly taken.
const NEXT: Record<'1bit' | '2bit', Record<number, [number, number]>> = {
  '1bit': { 0: [0, 1], 1: [0, 1] }, // [after not taken, after taken]
  '2bit': { 0: [0, 1], 1: [0, 2], 2: [1, 3], 3: [2, 3] },
};
const PREDICT: Record<'1bit' | '2bit', Record<number, boolean>> = {
  '1bit': { 0: false, 1: true },
  '2bit': { 0: false, 1: false, 2: true, 3: true },
};
const kind = fc.constantFrom<'1bit' | '2bit'>('1bit', '2bit');

describe('branch predictor properties', () => {
  it('V4-24: the automata equal the reference tables; states stay in range; the index is below the table size', () => {
    fc.assert(
      fc.property(kind, fc.constantFrom(...ENTRY_CHOICES), fc.array(fc.tuple(fc.integer({ min: 0, max: 0xfffff }), fc.boolean()), { maxLength: 200 }), (k, entries, branches) => {
        const table = new PredictorTable({ kind: k, entries });
        const ref = new Map<number, number>();
        for (const [w, taken] of branches) {
          const pc = 0x00400000 + 4 * w;
          const idx = (pc >>> 2) % entries;
          const before = ref.get(idx) ?? (k === '2bit' ? 1 : 0);
          const p = table.predictAndUpdate(0, pc, 1, taken);
          expect(p.index).toBe(idx);
          expect(p.index).toBeLessThan(entries);
          expect(p.before).toBe(before);
          expect(p.predicted).toBe(PREDICT[k][before]);
          expect(p.after).toBe(NEXT[k][before]![taken ? 1 : 0]);
          expect(p.mispredicted).toBe(p.predicted !== taken);
          ref.set(idx, p.after);
        }
      }),
      { numRuns: 300 },
    );
    for (const k of ['1bit', '2bit'] as PredictorKind[]) {
      for (let s = 0; s <= (k === '2bit' ? 3 : 1); s++) {
        for (const tk of [false, true]) {
          const n = nextState(k, s, tk);
          expect(n).toBeGreaterThanOrEqual(0);
          expect(n).toBeLessThanOrEqual(k === '2bit' ? 3 : 1);
        }
      }
    }
    expect([initialState('1bit'), initialState('2bit'), predictsTaken('2bit', initialState('2bit'))]).toEqual([0, 1, false]);
    expect(indexOf({ kind: '2bit', entries: 8 }, 0x0040001c)).toBe(7);
    expect(() => new PredictorTable({ kind: '1bit', entries: 3 })).toThrow(/power of two/);
  });

  it('V4-25: predictor none is exactly the v3 schedule', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 40 }), fc.boolean(), fc.constantFrom('ID' as const, 'MEM' as const), fc.constantFrom(...ENTRY_CHOICES), (src, forwarding, mode, entries) => {
        const trace = runSource(src).trace;
        const v3 = simulatePipeline(trace, { forwarding, branchResolution: mode });
        const none = simulatePipeline(trace, { forwarding, branchResolution: mode, predictor: { kind: 'none', entries } });
        expect({ ...none, config: null }).toEqual({ ...v3, config: null });
        expect(none.predictions).toEqual([]);
        expect(none.hazards.some((h) => h.kind === 'mispredict')).toBe(false);
        // Steering rule: a taken conditional branch flushes the setting's penalty, a taken jump 1.
        expect(none.flushCycles).toBe(trace.reduce((n, e, i) => n + (i + 1 < trace.length && e.taken
          ? (e.kind === 'branch' ? (mode === 'ID' ? 1 : 3) : e.kind === 'jump' || e.kind === 'jr' ? 1 : 0) : 0), 0));
      }),
      { numRuns: 300 },
    );
  });

  it('V4-27: branch flush cycles = mispredicts x penalty; jumps still flush; the table view replays the predictions', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 40 }), kind, fc.constantFrom(1, 4, 64), fc.constantFrom('ID' as const, 'MEM' as const), (src, k, entries, mode) => {
        const trace = runSource(src).trace;
        const r = simulatePipeline(trace, { forwarding: true, branchResolution: mode, predictor: { kind: k, entries } });
        const penalty = mode === 'ID' ? 1 : 3;
        expect(r.predictions).toHaveLength(trace.filter((e) => e.kind === 'branch').length);
        const last = trace.length - 1;
        const mispredicts = r.predictions.filter((p) => p.mispredicted && p.seq < last).length;
        const jumps = trace.filter((e, i) => i < last && (e.kind === 'jump' || e.kind === 'jr')).length;
        expect(r.hazards.filter((h) => h.kind === 'mispredict').reduce((n, h) => n + h.cyclesLost, 0)).toBe(mispredicts * penalty);
        expect(r.flushCycles).toBe(mispredicts * penalty + jumps); // jumps are always decided in ID: 1 each
        const final = tableAt(r.predictions, r.predictions.length);
        for (const p of r.predictions) expect(final.has(p.index)).toBe(true);
      }),
      { numRuns: 300 },
    );
  });

  it('V4-27: a counted loop of n >= 1 iterations mispredicts at most twice with a 2-bit predictor', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 60 }), (n) => {
        const trace = runSource(`main: li $t0, ${n}\nloop: addiu $t0, $t0, -1\nbgtz $t0, loop\nli $v0, 10\nsyscall`).trace;
        const two = simulatePipeline(trace, { forwarding: true, branchResolution: 'ID', predictor: { kind: '2bit', entries: 64 } });
        const one = simulatePipeline(trace, { forwarding: true, branchResolution: 'ID', predictor: { kind: '1bit', entries: 64 } });
        const none = simulatePipeline(trace, { forwarding: true, branchResolution: 'ID' });
        const miss = (r: typeof two) => r.predictions.filter((p) => p.mispredicted).length;
        expect(miss(two)).toBeLessThanOrEqual(2);
        expect(miss(one)).toBeLessThanOrEqual(2);
        // Predict not-taken flushes every taken iteration (n - 1); a 2-bit predictor never does worse after 2 iterations.
        expect(none.flushCycles).toBe(n - 1);
        if (n >= 3) expect(two.totalCycles).toBeLessThanOrEqual(none.totalCycles);
      }),
      { numRuns: 60 },
    );
  });
});
