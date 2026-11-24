// Chunked Run (design.md §5, R5.2, R5.8, R5.9).
//
// Runs the machine in chunks of 2,000 instructions and yields to the browser between chunks,
// so the page stays responsive and Pause works. The first chunk runs at once; every following
// chunk is scheduled. machine.run(budget) only decides where to pause, so the result never
// depends on the chunk size (P21).

import type { Machine, StepOutcome } from '../core/cpu/machine';

export type Scheduler = (fn: () => void) => void;

export const defaultScheduler: Scheduler = (fn) => {
  setTimeout(fn, 0);
};

export const DEFAULT_CHUNK = 2000;

export type DoneReason = 'stopped' | 'input' | 'paused';

export interface RunnerOptions {
  chunkSize?: number;
  schedule?: Scheduler;
  onChunk?: (outcome: StepOutcome) => void;
  onDone?: (outcome: StepOutcome, reason: DoneReason) => void;
}

export class Runner {
  private readonly chunkSize: number;
  private readonly schedule: Scheduler;
  private active = false;
  private pauseRequested = false;
  private last: StepOutcome;

  constructor(private readonly machine: Machine, private readonly opts: RunnerOptions = {}) {
    this.chunkSize = opts.chunkSize ?? DEFAULT_CHUNK;
    this.schedule = opts.schedule ?? defaultScheduler;
    this.last = { status: machine.status, executed: 0, error: machine.error };
  }

  get running(): boolean {
    return this.active;
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.pauseRequested = false;
    this.tick();
  }

  /** Stops before the next chunk. */
  pause(): void {
    if (this.active) this.pauseRequested = true;
  }

  private tick = (): void => {
    if (!this.active) return;
    if (this.pauseRequested) {
      this.finish('paused');
      return;
    }
    this.last = this.machine.run(this.chunkSize);
    this.opts.onChunk?.(this.last);
    if (this.last.status === 'running') {
      this.schedule(this.tick);
    } else {
      this.finish(this.last.status === 'awaiting-input' ? 'input' : 'stopped');
    }
  };

  private finish(reason: DoneReason): void {
    this.active = false;
    this.pauseRequested = false;
    this.opts.onDone?.(this.last, reason);
  }
}
