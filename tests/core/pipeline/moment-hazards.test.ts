// Hazard record fields, the stage view at a cycle, and time-travel checkpoint eviction, with values worked
// out by hand (v4 R7: mutation testing). design.md sections 2 and 6.
import { describe, expect, it } from 'vitest';
import { Machine } from '../../../src/core/cpu/machine';
import { simulatePipeline } from '../../../src/core/pipeline';
import { cycleOfRetire, ghostsAt, retiredBy, stagesAt } from '../../../src/core/pipeline/moment';
import { BASE_INTERVAL, MAX_CHECKPOINTS, TimeTravel } from '../../../src/core/timetravel';
import { assembleOk } from '../../helpers/run';

const run = (src: string) => {
  const m = new Machine(assembleOk(src));
  m.run();
  return m;
};
describe('hazard fields', () => {
  it('records the pseudo-instruction of producer and consumer, and the prediction of a mispredict', () => {
    const m = run('main: li $t0, 9\nli $t1, 3\naddu $t1, $t1, $zero\ndiv $t2, $t0, $t1\nli $v0, 10\nsyscall');
    const r = simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID' });
    const data = r.hazards.find((h) => h.kind === 'branch-data')!;
    expect(data.consumerPseudo).toBe('div');
    expect(data.producerPseudo).toBeUndefined();
    const flush = r.hazards.find((h) => h.kind === 'control')!;
    expect(flush.producerPseudo).toBe('div');
    expect(flush.prediction).toBeUndefined();
    const p = simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID', predictor: { kind: '2bit', entries: 4 } });
    const mis = p.hazards.find((h) => h.kind === 'mispredict')!;
    expect(mis.prediction).toMatchObject({ kind: '2bit', predicted: false, taken: true, mispredicted: true });
    const plain = run('main: addu $t0, $t1, $t2\naddu $t3, $t0, $t0\nli $v0, 10\nsyscall');
    const off = simulatePipeline(plain.trace, { forwarding: false, branchResolution: 'ID' }).hazards[0]!;
    expect(off).toMatchObject({ kind: 'raw', cyclesLost: 2, wouldForwardingFix: true, register: 8 });
    expect('producerPseudo' in off || 'consumerPseudo' in off || 'prediction' in off).toBe(false);
  });
});
describe('the pipeline at a cycle', () => {
  // lw then a dependent addu: the addu stalls 1 cycle in ID; the next instruction waits in IF.
  const m = run('main: lw $t0, 0($sp)\naddu $t1, $t0, $t0\naddu $t2, $t1, $t1\nj end\naddu $t3, $t3, $t3\nend: li $v0, 10\nsyscall');
  const r = simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID' });
  const slots = (c: number) => stagesAt(r, c).map((s) => `${s.stage}:${s.seq ?? '-'}${s.stalled ? 's' : ''}${s.flushed ? 'f' : ''}`).join(' ');
  it('shows stalls in ID, the held fetch in IF, bubbles and flushes', () => {
    // Cells: lw 1IF 2ID 3EX 4MEM 5WB; addu 2IF 3stall 4ID ...; next addu 3IF 4IF 5ID ...; j 5IF 6ID ...;
    // the instruction fetched behind j is flushed in cycle 6, and the target (li) is fetched in cycle 7.
    expect(slots(1)).toBe('IF:0 ID:- EX:- MEM:- WB:-');
    expect(slots(3)).toBe('IF:2s ID:1s EX:0 MEM:- WB:-');
    expect(slots(4)).toBe('IF:2s ID:1 EX:- MEM:0 WB:-');
    expect(slots(5)).toBe('IF:3 ID:2 EX:1 MEM:- WB:0');
    expect(slots(6)).toBe('IF:-f ID:3 EX:2 MEM:1 WB:-');
    expect(slots(8)).toBe('IF:5 ID:4 EX:- MEM:3 WB:2');
  });
  it('retired counts and the cycle of the k-th retirement', () => {
    expect([retiredBy(r, 0), retiredBy(r, 4), retiredBy(r, 5), retiredBy(r, 6), retiredBy(r, 7)]).toEqual([0, 0, 1, 1, 2]);
    expect([cycleOfRetire(r, 0), cycleOfRetire(r, -1), cycleOfRetire(r, 1), cycleOfRetire(r, 2), cycleOfRetire(r, 99)]).toEqual([0, 0, 5, 7, 12]);
    expect([ghostsAt(r, 2), ghostsAt(r, 3)]).toEqual([[], [0]]); // the load-use ghost sits on its stall cell, cycle 3
    expect(ghostsAt(r, r.totalCycles)).toEqual(r.hazards.map((_, i) => i));
  });
});
describe('time-travel checkpoints', () => {
  it('doubles the interval and keeps only checkpoints on the new grid', () => {
    const m = run('main: li $t0, 20000\nloop: addiu $t0, $t0, -1\nbgtz $t0, loop\nli $v0, 10\nsyscall');
    const tt = new TimeTravel(m);
    expect([tt.interval, tt.checkpointCount]).toEqual([BASE_INTERVAL, 1]);
    tt.seek(BASE_INTERVAL * MAX_CHECKPOINTS - 1);
    expect([tt.interval, tt.checkpointCount]).toEqual([BASE_INTERVAL, MAX_CHECKPOINTS]);
    tt.seek(BASE_INTERVAL * MAX_CHECKPOINTS);
    expect(tt.interval).toBe(2 * BASE_INTERVAL);
    expect(tt.checkpointCount).toBe(MAX_CHECKPOINTS / 2 + 1);
    expect(tt.lastReplayed).toBe(1);
    tt.seek(1000);
    expect(tt.lastReplayed).toBe(1000 - 512);
    // Past the end: stops where the program stops.
    expect(tt.seek(10 ** 7).stepCount).toBe(m.stepCount);
  });
});
