// V4-1 to V4-5 (design.md section 10): time travel is history-independent and bounded.
import { readFileSync } from 'node:fs';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { Machine } from '../../../src/core/cpu/machine';
import { simulatePipeline, type PipelineConfig } from '../../../src/core/pipeline';
import { ghostsAt, retiredBy, stagesAt, wbCycle } from '../../../src/core/pipeline/moment';
import { MAX_CHECKPOINTS, TimeTravel } from '../../../src/core/timetravel';
import { arbProgram } from '../../helpers/arbProgram';
import { assembleOk } from '../../helpers/run';

const config = fc.record({ forwarding: fc.boolean(), branchResolution: fc.constantFrom('ID' as const, 'MEM' as const) });
const prepared = (src: string, cfg: PipelineConfig) => {
  const m = new Machine(assembleOk(src));
  m.run();
  const result = simulatePipeline(m.trace, cfg);
  return { m, result, tt: new TimeTravel(m) };
};
const at = (tt: TimeTravel, result: ReturnType<typeof simulatePipeline>, cycle: number): string =>
  tt.seek(retiredBy(result, cycle)).digest();
/** Reference: no checkpoints, reset and run k instructions on a fresh machine. */
const reference = (src: string, k: number, input: number[] = []): string => {
  const m = new Machine(assembleOk(src), { input });
  m.run(k);
  return m.digest();
};
const SORT_INPUT = [10, 31, -4, 15, 9, 0, 22, -4, 7, 18, 3];

describe('time travel', () => {
  it('V4-1: stepping back one cycle and forward again returns an identical state', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 20 }), config, fc.nat(), (src, cfg, pick) => {
        const { result, tt } = prepared(src, cfg);
        const c = 1 + (pick % result.totalCycles);
        const first = at(tt, result, c);
        at(tt, result, c - 1);
        expect(at(tt, result, c)).toBe(first);
      }),
      { numRuns: 100 },
    );
  });

  it('V4-2: jumping to cycle n equals running the retired instructions from reset, in any order of jumps', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 20 }), config, fc.array(fc.nat(), { minLength: 1, maxLength: 6 }), (src, cfg, picks) => {
        const { result, tt } = prepared(src, cfg);
        for (const p of picks) {
          const n = p % (result.totalCycles + 1);
          expect(at(tt, result, n)).toBe(reference(src, retiredBy(result, n)));
        }
      }),
      { numRuns: 80 },
    );
  });

  it('V4-2 (long run): with checkpoints in use, jumps still equal a fresh replay', () => {
    const src = readFileSync('tests/fixtures/shell-sort.s', 'utf8');
    const m = new Machine(assembleOk(src), { input: SORT_INPUT });
    m.run();
    const result = simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID' });
    // The jumps below (up to cycle 401) only mean something if the run is longer than that.
    expect(result.totalCycles).toBeGreaterThan(401);
    const tt = new TimeTravel(m);
    for (const n of [result.totalCycles, 5, 400, 399, 401, 0, 123, result.totalCycles - 1, 77]) {
      const k = retiredBy(result, n);
      expect(tt.seek(k).digest()).toBe(reference(src, k, SORT_INPUT));
    }
  });

  it('V4-3: cycle 0 is the reset state, the last cycle is the final state, retired rises by at most 1 per cycle', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 20 }), config, (src, cfg) => {
        const { m, result, tt } = prepared(src, cfg);
        expect(retiredBy(result, 0)).toBe(0);
        expect(at(tt, result, 0)).toBe(new Machine(assembleOk(src)).digest());
        expect(at(tt, result, result.totalCycles)).toBe(m.digest());
        let prev = 0;
        for (let c = 1; c <= result.totalCycles; c++) {
          const r = retiredBy(result, c);
          expect(r - prev).toBeGreaterThanOrEqual(0);
          expect(r - prev).toBeLessThanOrEqual(1);
          prev = r;
        }
        expect(prev).toBe(result.instructions);
      }),
      { numRuns: 60 },
    );
  });

  it('V4-4: with 800 or more instructions there are at most 64 checkpoints and a jump replays less than one interval', () => {
    const src = readFileSync('tests/fixtures/shell-sort.s', 'utf8');
    const input = [40, ...Array.from({ length: 40 }, (_, i) => ((i * 37) % 101) - 50)];
    const m = new Machine(assembleOk(src), { input });
    m.run();
    expect(m.trace.length).toBeGreaterThan(800);
    const tt = new TimeTravel(m);
    tt.seek(m.trace.length);
    expect(tt.checkpointCount).toBeLessThanOrEqual(MAX_CHECKPOINTS);
    const started = Date.now();
    for (let k = m.trace.length; k > 0; k -= 97) {
      tt.seek(k);
      tt.seek(Math.max(0, k - 50));
      expect(tt.lastReplayed).toBeLessThan(tt.interval);
    }
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('V4-4: the checkpoint count stays at most 64 for a very long run, and the state is still exact', () => {
    const long = 'main: li $t0, 30000\nloop: addiu $t0, $t0, -1\n bgtz $t0, loop\n li $v0, 10\n syscall';
    const m = new Machine(assembleOk(long));
    m.run();
    const tt = new TimeTravel(m);
    tt.seek(m.stepCount);
    expect(tt.checkpointCount).toBeLessThanOrEqual(MAX_CHECKPOINTS);
    expect(tt.interval).toBeGreaterThan(256);
    expect(tt.seek(50_000).digest()).toBe(reference(long, 50_000));
  });

  it('V4-5: ghosts at cycle n are the hazards starting by n, and every stage holds at most one instruction', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 25 }), config, (src, cfg) => {
        const { result } = prepared(src, cfg);
        for (let n = 0; n <= result.totalCycles; n++) {
          const want = result.hazards.map((hz, i) => (hz.atCycle <= n ? i : -1)).filter((i) => i >= 0);
          expect(ghostsAt(result, n)).toEqual(want);
        }
        const owners = new Map<string, number>();
        for (const row of result.rows) {
          for (const cell of row.cells) {
            if (cell.stage === 'flush' || cell.stage === 'IF') continue;
            const stage = cell.stage === 'stall' ? 'ID' : cell.stage;
            const key = `${cell.cycle}:${stage}`;
            expect(owners.has(key) && owners.get(key) !== row.seq).toBe(false);
            owners.set(key, row.seq);
          }
        }
        for (let n = 1; n <= result.totalCycles; n++) {
          const wbRow = result.rows.find((r) => wbCycle(r) === n);
          expect(stagesAt(result, n)[4]!.seq).toBe(wbRow === undefined ? null : wbRow.seq);
        }
      }),
      { numRuns: 40 },
    );
  });
});
