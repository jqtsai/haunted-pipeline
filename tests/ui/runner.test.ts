// tasks.md 18.1a: chunked Run with a fake scheduler (node, no DOM).
import { describe, expect, it } from 'vitest';
import { Machine } from '../../src/core/cpu/machine';
import { Runner, type DoneReason } from '../../src/ui/runner';
import { assembleOk, machineState } from '../helpers/run';

function fakeScheduler() {
  const queue: (() => void)[] = [];
  return {
    schedule: (fn: () => void) => queue.push(fn),
    get pending() {
      return queue.length;
    },
    runNext() {
      queue.shift()?.();
    },
    drain() {
      let n = 0;
      while (queue.length > 0) {
        queue.shift()!();
        n += 1;
      }
      return n;
    },
  };
}

const LOOP = 'li $t0, 0\nloop: addiu $t0, $t0, 1\n  j loop';

describe('Runner', () => {
  it('a runaway loop runs in about 50 chunks and ends at the step limit', () => {
    const sched = fakeScheduler();
    const m = new Machine(assembleOk(LOOP));
    let chunks = 0;
    let done: [string, DoneReason] | null = null;
    const runner = new Runner(m, {
      schedule: sched.schedule,
      onChunk: () => (chunks += 1),
      onDone: (o, reason) => (done = [o.error?.message ?? '', reason]),
    });
    runner.start();
    expect(chunks).toBe(1); // the first chunk runs at once
    expect(sched.pending).toBe(1); // the next one is scheduled, not run
    const scheduled = sched.drain();
    expect(chunks).toBe(51); // 50 full chunks of 2,000, then one that hits the limit
    expect(scheduled).toBe(50); // the scheduler ran between every pair of chunks
    expect(done).toEqual(['Step limit reached (100,000 instructions)', 'stopped']);
    expect(m.status).toBe('limit');
    expect(runner.running).toBe(false);
  });

  it('pause stops after the current chunk', () => {
    const sched = fakeScheduler();
    const m = new Machine(assembleOk(LOOP));
    let reason: DoneReason | null = null;
    const runner = new Runner(m, { schedule: sched.schedule, onDone: (_, r) => (reason = r) });
    runner.start();
    sched.runNext();
    sched.runNext();
    expect(m.trace).toHaveLength(6000);
    runner.pause();
    expect(runner.running).toBe(true); // still waiting for the scheduled tick
    sched.drain();
    expect(m.trace).toHaveLength(6000);
    expect([reason, runner.running, m.status]).toEqual(['paused', false, 'running']);
    // It can resume.
    runner.start();
    expect(m.trace).toHaveLength(8000);
  });

  it('stops when the program waits for input', () => {
    const sched = fakeScheduler();
    const m = new Machine(assembleOk('li $v0, 5\nsyscall\nli $v0, 10\nsyscall'));
    let reason: DoneReason | null = null;
    new Runner(m, { schedule: sched.schedule, onDone: (_, r) => (reason = r) }).start();
    expect([reason, m.status, sched.pending]).toEqual(['input', 'awaiting-input', 0]);
  });

  it('gives the same result as an uninterrupted run, for any chunk size', () => {
    const src = `.data\nv: .word 9\n.text\nlw $t0, v\nli $t1, 0\nl: addu $t1, $t1, $t0\naddiu $t0, $t0, -1\nbgtz $t0, l
move $a0, $t1\nli $v0, 1\nsyscall\nli $v0, 10\nsyscall`;
    const whole = new Machine(assembleOk(src));
    whole.run();
    for (const size of [1, 3, 7, 2000]) {
      const sched = fakeScheduler();
      const m = new Machine(assembleOk(src));
      new Runner(m, { schedule: sched.schedule, chunkSize: size }).start();
      sched.drain();
      expect(machineState(m)).toEqual(machineState(whole));
      expect(m.trace).toEqual(whole.trace);
    }
  });
});
